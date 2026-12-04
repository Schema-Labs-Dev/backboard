// QA API: qa.evoke.black's actions and agent endpoints, inside a workspace.
//
//   GET    /workspaces/:ws/qa/builds                       the board (counts per build)
//   POST   /workspaces/:ws/qa/builds                       import a qa-template.md (text or { template })
//   GET    /workspaces/:ws/qa/builds/:key                  a build by id or slug, with everything recorded
//   GET    /workspaces/:ws/qa/builds/:key/report           markdown for agents (?format=json for raw data)
//   PATCH  /workspaces/:ws/qa/builds/:id                   { status }
//   DELETE /workspaces/:ws/qa/builds/:id
//   POST   /workspaces/:ws/qa/builds/:id/runs              { tester?, device? } start or continue a run
//   GET    /workspaces/:ws/qa/runs/:id
//   PATCH  /workspaces/:ws/qa/runs/:id                     { notes?, device?, finished? }
//   DELETE /workspaces/:ws/qa/runs/:id
//   PUT    /workspaces/:ws/qa/runs/:id/results/:caseId     { status | null, note?, severity? }
//   POST   /workspaces/:ws/qa/runs/:id/feedback            { kind, title, body?, severity?, caseCode? }
//   DELETE /workspaces/:ws/qa/feedback/:id
//   POST   /workspaces/:ws/qa/runs/:id/uploads             { filename, contentType, size } → presigned PUT
//   POST   /workspaces/:ws/qa/runs/:id/attachments         { key, filename, contentType, size, caseId?, feedbackId? }
//   DELETE /workspaces/:ws/qa/attachments/:id
//   GET    /workspaces/:ws/qa/attachments/:id/file         redirects to the file
//
// The rules are qa.evoke.black's: one run per tester name per build (the same
// name continues it), a severity only on a fail, a note capped at 4000, the
// template capped at 200 KB. What's new: you must be a member of the
// workspace (QA had no sign-in), and a run records who started it.
import { randomUUID } from 'crypto';
import { DeleteObjectsCommand } from '@aws-sdk/client-s3';
import { db } from '../../common/db';
import { authenticate, type AuthenticatedRequest } from '../auth/middlewares/authentication';
import { requireRole, requireWorkspaceMembership, type WorkspaceScopedRequest } from '../../middlewares/permissionManager';
import { readModules } from '../workspace/common/types';
import { presignGetUrl } from '../attachment/common/presign';
import { presignPut } from '../attachment/mods/s3/presignPut';
import { s3Client, s3Config } from '../attachment/common/config/s3';
import { parseTemplate, TemplateError } from '../../../src/extensions/Qa/lib/template';
import { buildSlug, reportMarkdown } from '../../../src/extensions/Qa/lib/report';

const RESULT_STATUSES = ['pass', 'fail', 'blocked', 'skip'];
const BUILD_STATUSES = ['testing', 'needs_fixes', 'passed', 'released'];
const SEVERITIES = ['urgent', 'high', 'medium', 'low'];
const KINDS = ['bug', 'improvement', 'note'];
const MAX_UPLOAD = 300 * 1024 * 1024;

const err = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status });
const clean = (value: unknown, max: number) => String(value ?? '').trim().slice(0, max);
const severityOf = (v: unknown) => (SEVERITIES.includes(v as string) ? (v as string) : null);
const SLUG_SQL = "trim(both '-' from regexp_replace(lower(b.app), '[^a-z0-9]+', '-', 'g')) || '-' || b.version || '-' || b.build_number";

type Access = { userId: string; role: string; name: string };

async function guard(req: Request, ws: string, write: boolean): Promise<Access | Response> {
  const authError = await authenticate(req as AuthenticatedRequest);
  if (authError) return authError;
  const scoped = req as WorkspaceScopedRequest;
  const membership = await requireWorkspaceMembership(scoped, ws);
  if (membership) return membership;
  if (scoped.callerRole === 'GUEST') return err(403, 'qa-guest-forbidden', 'Guests do not have access to QA');
  const roleError = requireRole(scoped, write ? 'MEMBER' : 'VIEWER');
  if (roleError) return roleError;
  const row = await db('workspaces').where({ id: ws }).first('type', 'modules');
  if (row && !readModules(row.type, row.modules).qa) return err(403, 'qa-module-off', 'QA is switched off for this workspace');
  const user = (req as AuthenticatedRequest).currentUser!;
  // The tester name defaults to the person's name (the token user carries only id/email).
  const profile = await db('users').where({ id: user.id }).first('name', 'email');
  return { userId: user.id, role: scoped.callerRole ?? 'VIEWER', name: profile?.name || profile?.email || user.email };
}

async function readBody<T>(req: Request): Promise<T | Response> {
  try {
    return (await req.json()) as T;
  } catch {
    return err(400, 'bad-request', 'Invalid JSON body');
  }
}

/** A build in this workspace, by id or by its readable slug ("evoke-host-1.1.0-53"). */
async function findBuildId(ws: string, key: string): Promise<string | null> {
  const row = await db('qa_builds as b')
    .where('b.workspace_id', ws)
    .where((w) => w.where('b.id', key).orWhereRaw(`${SLUG_SQL} = lower(?)`, [key]))
    .first('b.id');
  return row?.id ?? null;
}

const fileUrl = (ws: string, a: { id: string; s3_key: string | null; url: string | null }) => (a.s3_key ? `/api/v1/workspaces/${ws}/qa/attachments/${a.id}/file` : a.url ?? '');
const shapeAttachments = (ws: string, rows: Record<string, unknown>[]) =>
  rows.map((a) => ({
    id: a.id,
    run_id: a.run_id,
    case_id: a.case_id,
    feedback_id: a.feedback_id,
    url: fileUrl(ws, a as { id: string; s3_key: string | null; url: string | null }),
    pathname: a.pathname,
    content_type: a.content_type,
    size: Number(a.size),
    created_at: a.created_at,
  }));

async function getBuild(ws: string, id: string) {
  const build = await db('qa_builds').where({ id, workspace_id: ws }).first();
  if (!build) return null;
  const [sections, cases, runs, results, feedback, attachments] = await Promise.all([
    db('qa_sections').where({ build_id: id }).orderBy('position').select('id', 'code', 'title', 'tags', 'position'),
    db('qa_cases').where({ build_id: id }).orderBy('position').select('id', 'section_id', 'code', 'steps', 'expected', 'position'),
    db('qa_runs').where({ build_id: id }).orderBy('created_at'),
    db('qa_results as x').join('qa_runs as r', 'r.id', 'x.run_id').where('r.build_id', id).select('x.*'),
    db('qa_feedback as f').join('qa_runs as r', 'r.id', 'f.run_id').where('f.build_id', id).orderBy('f.created_at', 'desc').select('f.*', 'r.tester'),
    db('qa_attachments').where({ build_id: id }).orderBy('created_at'),
  ]);
  return { build: { ...build, slug: buildSlug(build) }, sections, cases, runs, results, feedback, attachments: shapeAttachments(ws, attachments) };
}

async function runInWorkspace(ws: string, runId: string) {
  return db('qa_runs as r').join('qa_builds as b', 'b.id', 'r.build_id').where({ 'r.id': runId, 'b.workspace_id': ws }).first('r.*');
}

async function deleteFiles(keys: string[]) {
  if (!keys.length) return;
  await s3Client
    .send(new DeleteObjectsCommand({ Bucket: s3Config.bucket, Delete: { Objects: keys.map((Key) => ({ Key })) } }))
    .catch((e: unknown) => console.error('[qa] file delete failed', e));
}

// ── Handlers ───────────────────────────────────────────────────────────────

async function listBuilds(req: Request, ws: string) {
  const a = await guard(req, ws, false);
  if (a instanceof Response) return a;
  const rows = await db.raw(
    `select b.id, b.app, b.version, b.build_number, b.platform, b.title, b.status, b.created_at,
      (select count(*)::int from qa_cases c where c.build_id = b.id) as case_count,
      (select count(*)::int from qa_runs r where r.build_id = b.id) as run_count,
      (select count(*)::int from qa_results x join qa_runs r on r.id = x.run_id where r.build_id = b.id and x.status = 'pass') as pass,
      (select count(*)::int from qa_results x join qa_runs r on r.id = x.run_id where r.build_id = b.id and x.status = 'fail') as fail,
      (select count(*)::int from qa_results x join qa_runs r on r.id = x.run_id where r.build_id = b.id and x.status = 'blocked') as blocked,
      (select count(*)::int from qa_feedback f where f.build_id = b.id) as feedback_count,
      coalesce((select array_agg(distinct r.tester) from qa_runs r where r.build_id = b.id), '{}') as testers,
      ${SLUG_SQL} as slug
     from qa_builds b where b.workspace_id = ? order by b.created_at desc`,
    [ws]
  );
  return Response.json({ data: rows.rows });
}

async function importBuild(req: Request, ws: string) {
  const a = await guard(req, ws, true);
  if (a instanceof Response) return a;
  const type = req.headers.get('content-type') ?? '';
  const raw = await req.text();
  if (raw.length > 200_000) return err(413, 'too-large', 'Template too large (200 KB max).');
  let text = raw;
  if (type.includes('application/json')) {
    try {
      text = String((JSON.parse(raw) as { template?: unknown }).template ?? '');
    } catch {
      return err(400, 'bad-request', 'Body is not valid JSON.');
    }
  }
  if (!text.trim()) return err(400, 'bad-request', 'Empty template.');
  let t;
  try {
    t = parseTemplate(text);
  } catch (e) {
    if (e instanceof TemplateError) return err(400, 'template-error', e.message);
    throw e;
  }
  const existing = await db('qa_builds').where({ workspace_id: ws, app: t.app, version: t.version, build_number: t.build }).first('id', 'app', 'version', 'build_number');
  if (existing) return Response.json({ data: { id: existing.id, slug: buildSlug(existing), exists: true } });
  const id = randomUUID();
  let cases = 0;
  await db.transaction(async (trx) => {
    await trx('qa_builds').insert({
      id,
      workspace_id: ws,
      app: t.app,
      version: t.version,
      build_number: t.build,
      platform: t.platform,
      api: t.api,
      channel: t.channel,
      commit_sha: t.commit,
      build_date: t.date && /^\d{4}-\d{2}-\d{2}$/.test(t.date) ? t.date : null,
      title: t.title,
      intro: t.intro,
      info: JSON.stringify(t.info),
      template: text,
      created_by: a.userId,
    });
    for (const [i, section] of t.sections.entries()) {
      const sectionId = randomUUID();
      await trx('qa_sections').insert({ id: sectionId, build_id: id, code: section.code, title: section.title, tags: section.tags, position: i });
      for (const c of section.cases) {
        await trx('qa_cases').insert({ id: randomUUID(), build_id: id, section_id: sectionId, code: c.code, steps: c.steps, expected: c.expected, position: cases++ });
      }
    }
  });
  return Response.json({ data: { id, slug: buildSlug({ app: t.app, version: t.version, build_number: t.build }), cases, sections: t.sections.length } }, { status: 201 });
}

async function getBuildHandler(req: Request, ws: string, key: string) {
  const a = await guard(req, ws, false);
  if (a instanceof Response) return a;
  const id = await findBuildId(ws, decodeURIComponent(key));
  const data = id ? await getBuild(ws, id) : null;
  if (!data) return err(404, 'qa-build-not-found', `No build "${key}". GET …/qa/builds lists them; the key looks like evoke-host-1.1.0-53.`);
  return Response.json({ data });
}

async function report(req: Request, ws: string, key: string) {
  const a = await guard(req, ws, false);
  if (a instanceof Response) return a;
  const id = await findBuildId(ws, decodeURIComponent(key));
  const data = id ? await getBuild(ws, id) : null;
  if (!data) return err(404, 'qa-build-not-found', `No build "${key}".`);
  const origin = new URL(req.url).origin;
  const url = `${origin}/workspaces/${ws}/qa/b/${data.build.slug}`;
  const absolute = data.attachments.map((f) => ({ ...f, url: f.url.startsWith('/') ? `${origin}${f.url}` : f.url }));
  if (new URL(req.url).searchParams.get('format') === 'json') {
    const { template: _template, ...build } = data.build as Record<string, unknown>;
    return Response.json({ ...data, attachments: absolute, build: { ...build, url } });
  }
  return new Response(reportMarkdown({ ...(data as unknown as Record<string, unknown>), attachments: absolute, url } as never), { headers: { 'content-type': 'text/markdown; charset=utf-8' } });
}

async function setStatus(req: Request, ws: string, id: string) {
  const a = await guard(req, ws, true);
  if (a instanceof Response) return a;
  const body = await readBody<{ status?: string }>(req);
  if (body instanceof Response) return body;
  if (!BUILD_STATUSES.includes(String(body.status))) return err(422, 'validation-error', 'Status must be testing, needs_fixes, passed or released');
  const n = await db('qa_builds').where({ id, workspace_id: ws }).update({ status: body.status });
  if (!n) return err(404, 'qa-build-not-found', 'Build not found');
  return Response.json({ data: { id, status: body.status } });
}

async function deleteBuild(req: Request, ws: string, id: string) {
  const a = await guard(req, ws, true);
  if (a instanceof Response) return a;
  const keys = (await db('qa_attachments').where({ build_id: id }).whereNotNull('s3_key').select('s3_key')).map((r: { s3_key: string }) => r.s3_key);
  const n = await db('qa_builds').where({ id, workspace_id: ws }).delete();
  if (!n) return err(404, 'qa-build-not-found', 'Build not found');
  await deleteFiles(keys);
  return new Response(null, { status: 204 });
}

async function startRun(req: Request, ws: string, buildId: string) {
  const a = await guard(req, ws, true);
  if (a instanceof Response) return a;
  const body = await readBody<{ tester?: string; device?: string }>(req);
  if (body instanceof Response) return body;
  if (!(await db('qa_builds').where({ id: buildId, workspace_id: ws }).first('id'))) return err(404, 'qa-build-not-found', 'Build not found');
  const tester = clean(body.tester, 80) || a.name;
  const device = clean(body.device, 120);
  // Same name on the same build continues that run: a double tap, or a
  // tester coming back on another phone, never makes a second one.
  const { rows } = await db.raw(
    `insert into qa_runs (id, build_id, tester, user_id, device) values (?, ?, ?, ?, ?)
     on conflict (build_id, lower(tester)) do update
       set device = coalesce(nullif(excluded.device, ''), qa_runs.device),
           user_id = coalesce(qa_runs.user_id, excluded.user_id)
     returning id`,
    [randomUUID(), buildId, tester, a.userId, device]
  );
  return Response.json({ data: { id: rows[0].id } }, { status: 201 });
}

async function getRun(req: Request, ws: string, runId: string) {
  const a = await guard(req, ws, false);
  if (a instanceof Response) return a;
  const run = await runInWorkspace(ws, runId);
  if (!run) return err(404, 'qa-run-not-found', 'Run not found');
  const build = await db('qa_builds').where({ id: run.build_id }).first();
  const [sections, cases, results, feedback, attachments] = await Promise.all([
    db('qa_sections').where({ build_id: run.build_id }).orderBy('position').select('id', 'code', 'title', 'tags', 'position'),
    db('qa_cases').where({ build_id: run.build_id }).orderBy('position').select('id', 'section_id', 'code', 'steps', 'expected', 'position'),
    db('qa_results').where({ run_id: runId }),
    db('qa_feedback').where({ run_id: runId }).orderBy('created_at', 'desc'),
    db('qa_attachments').where({ run_id: runId }).orderBy('created_at'),
  ]);
  return Response.json({ data: { run, build: { ...(build as Record<string, unknown>), slug: buildSlug(build) }, sections, cases, results, feedback, attachments: shapeAttachments(ws, attachments) } });
}

async function updateRun(req: Request, ws: string, runId: string) {
  const a = await guard(req, ws, true);
  if (a instanceof Response) return a;
  const run = await runInWorkspace(ws, runId);
  if (!run) return err(404, 'qa-run-not-found', 'Run not found');
  const body = await readBody<{ notes?: string; device?: string; finished?: boolean }>(req);
  if (body instanceof Response) return body;
  const fields: Record<string, unknown> = {};
  if (body.notes !== undefined) fields.notes = clean(body.notes, 4000);
  if (body.device !== undefined) fields.device = clean(body.device, 120);
  if (typeof body.finished === 'boolean') fields.finished_at = body.finished ? new Date().toISOString() : null;
  if (!Object.keys(fields).length) return err(422, 'validation-error', 'Nothing to update');
  await db('qa_runs').where({ id: runId }).update(fields);
  return Response.json({ data: { id: runId } });
}

async function deleteRun(req: Request, ws: string, runId: string) {
  const a = await guard(req, ws, true);
  if (a instanceof Response) return a;
  const run = await runInWorkspace(ws, runId);
  if (!run) return err(404, 'qa-run-not-found', 'Run not found');
  const keys = (await db('qa_attachments').where({ run_id: runId }).whereNotNull('s3_key').select('s3_key')).map((r: { s3_key: string }) => r.s3_key);
  await db('qa_runs').where({ id: runId }).delete();
  await deleteFiles(keys);
  return new Response(null, { status: 204 });
}

async function setResult(req: Request, ws: string, runId: string, caseId: string) {
  const a = await guard(req, ws, true);
  if (a instanceof Response) return a;
  const run = await runInWorkspace(ws, runId);
  if (!run) return err(404, 'qa-run-not-found', 'Run not found');
  const body = await readBody<{ status?: string | null; note?: string; severity?: string | null }>(req);
  if (body instanceof Response) return body;
  if (body.status === null) {
    await db('qa_results').where({ run_id: runId, case_id: caseId }).delete();
    return Response.json({ data: { cleared: true } });
  }
  if (!RESULT_STATUSES.includes(String(body.status))) return err(422, 'validation-error', 'Status must be pass, fail, blocked or skip');
  const severity = body.status === 'fail' ? severityOf(body.severity) : null;
  const caseRow = await db('qa_cases').where({ id: caseId, build_id: run.build_id }).first('id');
  if (!caseRow) return err(404, 'qa-case-not-found', 'That case is not on this build');
  await db.raw(
    `insert into qa_results (run_id, case_id, status, note, severity) values (?, ?, ?, ?, ?)
     on conflict (run_id, case_id) do update set status = excluded.status, note = excluded.note, severity = excluded.severity, updated_at = now()`,
    [runId, caseId, body.status, clean(body.note, 4000), severity]
  );
  return Response.json({ data: { run_id: runId, case_id: caseId, status: body.status } });
}

async function addFeedback(req: Request, ws: string, runId: string) {
  const a = await guard(req, ws, true);
  if (a instanceof Response) return a;
  const run = await runInWorkspace(ws, runId);
  if (!run) return err(404, 'qa-run-not-found', 'Run not found');
  const body = await readBody<{ kind?: string; title?: string; body?: string; severity?: string | null; caseCode?: string | null }>(req);
  if (body instanceof Response) return body;
  if (!KINDS.includes(String(body.kind))) return err(422, 'validation-error', 'Kind must be bug, improvement or note');
  const title = clean(body.title, 200);
  if (!title) return err(422, 'validation-error', 'A title is needed');
  const id = randomUUID();
  await db('qa_feedback').insert({
    id,
    build_id: run.build_id,
    run_id: runId,
    kind: body.kind,
    title,
    body: clean(body.body, 4000),
    severity: body.kind === 'note' ? null : severityOf(body.severity),
    case_code: clean(body.caseCode, 8).toUpperCase() || null,
  });
  return Response.json({ data: { id } }, { status: 201 });
}

async function deleteFeedback(req: Request, ws: string, id: string) {
  const a = await guard(req, ws, true);
  if (a instanceof Response) return a;
  const row = await db('qa_feedback as f').join('qa_builds as b', 'b.id', 'f.build_id').where({ 'f.id': id, 'b.workspace_id': ws }).first('f.id');
  if (!row) return err(404, 'qa-feedback-not-found', 'Not found');
  const keys = (await db('qa_attachments').where({ feedback_id: id }).whereNotNull('s3_key').select('s3_key')).map((r: { s3_key: string }) => r.s3_key);
  await db('qa_feedback').where({ id }).delete();
  await deleteFiles(keys);
  return new Response(null, { status: 204 });
}

async function presignUpload(req: Request, ws: string, runId: string) {
  const a = await guard(req, ws, true);
  if (a instanceof Response) return a;
  const run = await runInWorkspace(ws, runId);
  if (!run) return err(404, 'qa-run-not-found', 'Run not found');
  const body = await readBody<{ filename?: string; contentType?: string; size?: number }>(req);
  if (body instanceof Response) return body;
  const contentType = clean(body.contentType, 100);
  const size = Math.round(Number(body.size) || 0);
  if (!/^(image|video)\//.test(contentType)) return err(422, 'validation-error', 'Only screenshots (images) and recordings (videos)');
  if (size <= 0 || size > MAX_UPLOAD) return err(422, 'validation-error', 'Files can be up to 300 MB');
  const safe = clean(body.filename, 200).replace(/[^\w.\-]+/g, '-').slice(-80) || 'file';
  const key = `qa/${ws}/${runId}/${randomUUID()}-${safe}`;
  const uploadUrl = await presignPut({ s3Key: key, mimeType: contentType, sizeBytes: size });
  return Response.json({ data: { uploadUrl, key } });
}

async function addAttachment(req: Request, ws: string, runId: string) {
  const a = await guard(req, ws, true);
  if (a instanceof Response) return a;
  const run = await runInWorkspace(ws, runId);
  if (!run) return err(404, 'qa-run-not-found', 'Run not found');
  const body = await readBody<{ key?: string; filename?: string; contentType?: string; size?: number; caseId?: string | null; feedbackId?: string | null }>(req);
  if (body instanceof Response) return body;
  // Only files uploaded for this run (see uploads), never another key in the bucket.
  if (!body.key || !body.key.startsWith(`qa/${ws}/${runId}/`)) return err(422, 'validation-error', 'Not an upload for this run');
  const caseId = body.caseId ? ((await db('qa_cases').where({ id: body.caseId, build_id: run.build_id }).first('id'))?.id ?? null) : null;
  const feedbackId = body.feedbackId ? ((await db('qa_feedback').where({ id: body.feedbackId, run_id: runId }).first('id'))?.id ?? null) : null;
  const id = randomUUID();
  await db('qa_attachments').insert({
    id,
    build_id: run.build_id,
    run_id: runId,
    case_id: caseId,
    feedback_id: feedbackId,
    s3_key: body.key,
    pathname: clean(body.filename, 500) || body.key.split('/').pop(),
    content_type: clean(body.contentType, 100),
    size: Math.max(0, Math.round(Number(body.size) || 0)),
  });
  const [row] = await db('qa_attachments').where({ id });
  return Response.json({ data: shapeAttachments(ws, [row])[0] }, { status: 201 });
}

async function deleteAttachment(req: Request, ws: string, id: string) {
  const a = await guard(req, ws, true);
  if (a instanceof Response) return a;
  const row = await db('qa_attachments as t').join('qa_builds as b', 'b.id', 't.build_id').where({ 't.id': id, 'b.workspace_id': ws }).first('t.id', 't.s3_key');
  if (!row) return err(404, 'qa-attachment-not-found', 'Not found');
  await db('qa_attachments').where({ id }).delete();
  if (row.s3_key) await deleteFiles([row.s3_key]);
  return new Response(null, { status: 204 });
}

async function attachmentFile(req: Request, ws: string, id: string) {
  const a = await guard(req, ws, false);
  if (a instanceof Response) return a;
  const row = await db('qa_attachments as t').join('qa_builds as b', 'b.id', 't.build_id').where({ 't.id': id, 'b.workspace_id': ws }).first('t.s3_key', 't.url');
  if (!row) return err(404, 'qa-attachment-not-found', 'Not found');
  const target = row.s3_key ? (await presignGetUrl({ s3Key: row.s3_key, ttlSeconds: 600 })).url : row.url;
  return new Response(null, { status: 302, headers: { Location: target, 'Cache-Control': 'private, max-age=300' } });
}

// ── Router ─────────────────────────────────────────────────────────────────

const BASE = /^\/api\/v1\/workspaces\/([^/]+)\/qa(\/.*)?$/;

export async function qaRouter(req: Request, pathname: string): Promise<Response | null> {
  const m = pathname.match(BASE);
  if (!m) return null;
  const ws = m[1] as string;
  const p = (m[2] ?? '/').split('/').filter(Boolean);
  const method = req.method;

  if (p[0] === 'builds') {
    if (p.length === 1 && method === 'GET') return listBuilds(req, ws);
    if (p.length === 1 && method === 'POST') return importBuild(req, ws);
    const key = p[1];
    if (key && p.length === 2) {
      if (method === 'GET') return getBuildHandler(req, ws, key);
      if (method === 'PATCH') return setStatus(req, ws, key);
      if (method === 'DELETE') return deleteBuild(req, ws, key);
    }
    if (key && p[2] === 'report' && p.length === 3 && method === 'GET') return report(req, ws, key);
    if (key && p[2] === 'runs' && p.length === 3 && method === 'POST') return startRun(req, ws, key);
  }
  if (p[0] === 'runs' && p[1]) {
    const runId = p[1];
    if (p.length === 2) {
      if (method === 'GET') return getRun(req, ws, runId);
      if (method === 'PATCH') return updateRun(req, ws, runId);
      if (method === 'DELETE') return deleteRun(req, ws, runId);
    }
    if (p[2] === 'results' && p[3] && p.length === 4 && method === 'PUT') return setResult(req, ws, runId, p[3]);
    if (p[2] === 'feedback' && p.length === 3 && method === 'POST') return addFeedback(req, ws, runId);
    if (p[2] === 'uploads' && p.length === 3 && method === 'POST') return presignUpload(req, ws, runId);
    if (p[2] === 'attachments' && p.length === 3 && method === 'POST') return addAttachment(req, ws, runId);
  }
  if (p[0] === 'feedback' && p[1] && p.length === 2 && method === 'DELETE') return deleteFeedback(req, ws, p[1]);
  if (p[0] === 'attachments' && p[1]) {
    if (p.length === 2 && method === 'DELETE') return deleteAttachment(req, ws, p[1]);
    if (p[2] === 'file' && p.length === 3 && method === 'GET') return attachmentFile(req, ws, p[1]);
  }
  return err(404, 'not-found', 'No such QA route');
}
