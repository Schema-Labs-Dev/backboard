// The team's conversation about an organisation, apart from the log of what
// happened with them. @mentions (written by the client as @[Name](userId))
// notify the people named.
import { db } from '../../common/db';
import { apiError, guard, newId, orgInWorkspace, people, readJson, text, workspaceUserIds } from './common';
import { notify, orgLink } from './notify';

const MENTION = /@\[([^\]]{1,100})\]\(([A-Za-z0-9-]{8,64})\)/g;

function mentionedIds(body: string): string[] {
  return [...new Set([...body.matchAll(MENTION)].map((m) => m[2] as string))];
}

async function commentsOut(rows: Record<string, unknown>[]) {
  const who = await people(rows.map((r) => r.author_id as string));
  return rows.map((r) => ({
    id: r.id,
    body: r.body,
    author: r.author_id ? who.get(r.author_id as string) ?? null : null,
    mentions: r.mentions,
    createdAt: r.created_at,
    editedAt: r.edited_at,
  }));
}

// GET /crm/organisations/:orgId/comments
export async function listComments(req: Request, workspaceId: string, orgId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'VIEWER');
  if (access instanceof Response) return access;
  if (!(await orgInWorkspace(workspaceId, orgId))) return apiError(404, 'crm-organisation-not-found', 'Organisation not found');
  const rows = await db('crm_comments').where({ organisation_id: orgId }).orderBy('created_at', 'asc').limit(500);
  return Response.json({ data: await commentsOut(rows) });
}

// POST /crm/organisations/:orgId/comments  { body }
export async function createComment(req: Request, workspaceId: string, orgId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'MEMBER');
  if (access instanceof Response) return access;
  const org = await orgInWorkspace(workspaceId, orgId);
  if (!org) return apiError(404, 'crm-organisation-not-found', 'Organisation not found');
  const payload = await readJson<{ body?: unknown }>(req);
  if (payload instanceof Response) return payload;
  const body = text(payload.body, 10000);
  if (!body) return apiError(422, 'validation-error', 'Write something');
  const members = await workspaceUserIds(workspaceId);
  const mentions = mentionedIds(body).filter((id) => members.has(id));
  const id = newId();
  const now = new Date().toISOString();
  await db('crm_comments').insert({ id, workspace_id: workspaceId, organisation_id: orgId, author_id: access.userId, body, mentions: JSON.stringify(mentions), created_at: now });
  await db('crm_organisations').where({ id: orgId }).update({ updated_at: now });
  const plain = body.replace(MENTION, '@$1');
  for (const userId of mentions) {
    await notify({
      userId,
      actorId: access.userId,
      type: 'crm_mention',
      title: `on ${org.name}: ${plain.length > 90 ? `${plain.slice(0, 90)}…` : plain}`,
      link: `${orgLink(workspaceId, orgId)}?tab=discussion`,
      key: `${id}`,
    });
  }
  const [row] = await db('crm_comments').where({ id });
  return Response.json({ data: (await commentsOut([row]))[0] }, { status: 201 });
}

// PATCH /crm/comments/:id  { body } — the author only.
export async function updateComment(req: Request, workspaceId: string, commentId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'MEMBER');
  if (access instanceof Response) return access;
  const row = await db('crm_comments').where({ id: commentId, workspace_id: workspaceId }).first();
  if (!row) return apiError(404, 'crm-comment-not-found', 'Comment not found');
  if (row.author_id !== access.userId) return apiError(403, 'forbidden', 'Only the author can edit a comment');
  const payload = await readJson<{ body?: unknown }>(req);
  if (payload instanceof Response) return payload;
  const body = text(payload.body, 10000);
  if (!body) return apiError(422, 'validation-error', 'Write something');
  await db('crm_comments').where({ id: commentId }).update({ body, edited_at: new Date().toISOString() });
  const [updated] = await db('crm_comments').where({ id: commentId });
  return Response.json({ data: (await commentsOut([updated]))[0] });
}

// DELETE /crm/comments/:id — the author, or an admin.
export async function deleteComment(req: Request, workspaceId: string, commentId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'MEMBER');
  if (access instanceof Response) return access;
  const row = await db('crm_comments').where({ id: commentId, workspace_id: workspaceId }).first();
  if (!row) return apiError(404, 'crm-comment-not-found', 'Comment not found');
  const admin = access.role === 'OWNER' || access.role === 'ADMIN';
  if (row.author_id !== access.userId && !admin) return apiError(403, 'forbidden', 'Only the author or an admin can delete a comment');
  await db('crm_comments').where({ id: commentId }).delete();
  return new Response(null, { status: 204 });
}
