// Contacts, activities (with follow-ups), pipeline stages, the overview
// summary, and links between cards and organisations.
import { db } from '../../common/db';
import {
  apiError,
  ensureStages,
  guard,
  isoOrNull,
  newId,
  orgInWorkspace,
  people,
  readJson,
  stageOut,
  text,
  workspaceUserIds,
  type StageRow,
} from './common';

// ── Contacts ───────────────────────────────────────────────────────────────

const CONTACT_FIELDS: Record<string, [string, number]> = {
  name: ['name', 200],
  role: ['role', 200],
  phone: ['phone', 80],
  whatsapp: ['whatsapp', 80],
  email: ['email', 200],
  instagram: ['instagram', 200],
  notes: ['notes', 5000],
};

function contactChanges(body: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [key, [column, max]] of Object.entries(CONTACT_FIELDS)) {
    const v = text(body[key], max);
    if (v !== undefined) out[column] = v;
  }
  if (typeof body.isPrimary === 'boolean') out.is_primary = body.isPrimary;
  return out;
}

// POST /workspaces/:id/crm/organisations/:orgId/contacts
export async function createContact(req: Request, workspaceId: string, orgId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'MEMBER');
  if (access instanceof Response) return access;
  if (!(await orgInWorkspace(workspaceId, orgId))) return apiError(404, 'crm-organisation-not-found', 'Organisation not found');
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;
  const fields = contactChanges(body);
  if (!fields.name) return apiError(422, 'validation-error', 'Name is required');
  const id = newId();
  await db.transaction(async (trx) => {
    if (fields.is_primary) await trx('crm_contacts').where({ organisation_id: orgId }).update({ is_primary: false });
    await trx('crm_contacts').insert({ id, workspace_id: workspaceId, organisation_id: orgId, ...fields });
    await trx('crm_organisations').where({ id: orgId }).update({ updated_at: new Date().toISOString() });
  });
  return Response.json({ data: { id } }, { status: 201 });
}

// PATCH /workspaces/:id/crm/contacts/:contactId
export async function updateContact(req: Request, workspaceId: string, contactId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'MEMBER');
  if (access instanceof Response) return access;
  const contact = await db('crm_contacts').where({ id: contactId, workspace_id: workspaceId }).first();
  if (!contact) return apiError(404, 'crm-contact-not-found', 'Contact not found');
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;
  const fields = contactChanges(body);
  if ('name' in fields && !fields.name) return apiError(422, 'validation-error', 'Name is required');
  await db.transaction(async (trx) => {
    if (fields.is_primary) await trx('crm_contacts').where({ organisation_id: contact.organisation_id }).update({ is_primary: false });
    await trx('crm_contacts').where({ id: contactId }).update({ ...fields, updated_at: new Date().toISOString() });
  });
  return Response.json({ data: { id: contactId } });
}

// DELETE /workspaces/:id/crm/contacts/:contactId
export async function deleteContact(req: Request, workspaceId: string, contactId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'MEMBER');
  if (access instanceof Response) return access;
  const deleted = await db('crm_contacts').where({ id: contactId, workspace_id: workspaceId }).delete();
  if (!deleted) return apiError(404, 'crm-contact-not-found', 'Contact not found');
  return new Response(null, { status: 204 });
}

// ── Activities and follow-ups ──────────────────────────────────────────────

const LOGGABLE = ['call', 'whatsapp', 'email', 'meeting', 'visit', 'note'];

// POST /workspaces/:id/crm/organisations/:orgId/activities
export async function createActivity(req: Request, workspaceId: string, orgId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'MEMBER');
  if (access instanceof Response) return access;
  if (!(await orgInWorkspace(workspaceId, orgId))) return apiError(404, 'crm-organisation-not-found', 'Organisation not found');
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;

  const kind = String(body.kind ?? 'note');
  if (!LOGGABLE.includes(kind)) return apiError(422, 'validation-error', 'Unknown activity type');
  const note = text(body.body, 10000) ?? null;
  const nextStep = text(body.nextStep, 2000) ?? null;
  const dueAt = isoOrNull(body.dueAt);
  if (dueAt === undefined && body.dueAt !== undefined) return apiError(422, 'validation-error', 'Invalid due date');
  const occurredAt = isoOrNull(body.occurredAt) ?? new Date().toISOString();
  if (!note && !nextStep) return apiError(422, 'validation-error', 'Say what happened or what comes next');

  let ownerId: string | null = access.userId;
  if (typeof body.ownerId === 'string') {
    const members = await workspaceUserIds(workspaceId);
    if (!members.has(body.ownerId)) return apiError(422, 'validation-error', 'The follow-up owner must be a member');
    ownerId = body.ownerId;
  }
  const contactId = typeof body.contactId === 'string' ? body.contactId : null;

  const id = newId();
  await db.transaction(async (trx) => {
    await trx('crm_activities').insert({
      id,
      workspace_id: workspaceId,
      organisation_id: orgId,
      contact_id: contactId,
      actor_id: access.userId,
      kind,
      body: note,
      occurred_at: occurredAt,
      next_step: nextStep,
      due_at: dueAt ?? null,
      owner_id: nextStep || dueAt ? ownerId : null,
    });
    await trx('crm_organisations').where({ id: orgId }).update({ updated_at: new Date().toISOString() });
  });
  return Response.json({ data: { id } }, { status: 201 });
}

// PATCH /workspaces/:id/crm/activities/:activityId  { done?: boolean, dueAt?, nextStep?, body? }
export async function updateActivity(req: Request, workspaceId: string, activityId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'MEMBER');
  if (access instanceof Response) return access;
  const activity = await db('crm_activities').where({ id: activityId, workspace_id: workspaceId }).first();
  if (!activity) return apiError(404, 'crm-activity-not-found', 'Activity not found');
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;
  const fields: Record<string, unknown> = {};
  if (typeof body.done === 'boolean') fields.done_at = body.done ? new Date().toISOString() : null;
  const dueAt = isoOrNull(body.dueAt);
  if (dueAt !== undefined) fields.due_at = dueAt;
  const nextStep = text(body.nextStep, 2000);
  if (nextStep !== undefined) fields.next_step = nextStep;
  const note = text(body.body, 10000);
  if (note !== undefined) fields.body = note;
  if (!Object.keys(fields).length) return apiError(422, 'validation-error', 'Nothing to update');
  await db('crm_activities').where({ id: activityId }).update(fields);
  return Response.json({ data: { id: activityId } });
}

// DELETE /workspaces/:id/crm/activities/:activityId — your own entries, or any as an admin.
export async function deleteActivity(req: Request, workspaceId: string, activityId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'MEMBER');
  if (access instanceof Response) return access;
  const activity = await db('crm_activities').where({ id: activityId, workspace_id: workspaceId }).first();
  if (!activity) return apiError(404, 'crm-activity-not-found', 'Activity not found');
  const admin = access.role === 'ADMIN' || access.role === 'OWNER';
  if (activity.actor_id !== access.userId && !admin) return apiError(403, 'forbidden', 'Only the author or an admin can delete this');
  if (activity.kind === 'created' || activity.kind === 'stage_change') return apiError(422, 'validation-error', 'History entries stay');
  await db('crm_activities').where({ id: activityId }).delete();
  return new Response(null, { status: 204 });
}

// GET /workspaces/:id/crm/follow-ups?owner=me|all
export async function listFollowUps(req: Request, workspaceId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'VIEWER');
  if (access instanceof Response) return access;
  const owner = new URL(req.url).searchParams.get('owner') ?? 'me';
  const query = db('crm_activities as a')
    .join('crm_organisations as o', 'o.id', 'a.organisation_id')
    .where('a.workspace_id', workspaceId)
    .whereNull('a.done_at')
    .whereNull('o.archived_at')
    .where((w) => w.whereNotNull('a.due_at').orWhereNotNull('a.next_step'))
    .select('a.id', 'a.next_step', 'a.due_at', 'a.kind', 'a.owner_id', 'a.occurred_at', 'o.id as organisation_id', 'o.name as organisation_name', 'o.stage_id')
    .orderByRaw('a.due_at asc nulls last')
    .limit(500);
  if (owner === 'me') query.where('a.owner_id', access.userId);
  const rows = await query;
  const who = await people(rows.map((r: { owner_id: string }) => r.owner_id));
  return Response.json({
    data: rows.map((r: Record<string, unknown>) => ({
      id: r.id,
      nextStep: r.next_step,
      dueAt: r.due_at,
      kind: r.kind,
      loggedAt: r.occurred_at,
      owner: r.owner_id ? who.get(r.owner_id as string) ?? null : null,
      organisation: { id: r.organisation_id, name: r.organisation_name, stageId: r.stage_id },
    })),
  });
}

// ── Pipeline stages ────────────────────────────────────────────────────────

// GET /workspaces/:id/crm/stages
export async function listStages(req: Request, workspaceId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'VIEWER');
  if (access instanceof Response) return access;
  const stages = await ensureStages(workspaceId);
  return Response.json({ data: stages.map(stageOut) });
}

// POST /workspaces/:id/crm/stages  { name, color?, kind? }
export async function createStage(req: Request, workspaceId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'ADMIN');
  if (access instanceof Response) return access;
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;
  const name = text(body.name, 60);
  if (!name) return apiError(422, 'validation-error', 'Name is required');
  const stages = await ensureStages(workspaceId);
  const kind = ['open', 'won', 'lost'].includes(String(body.kind)) ? String(body.kind) : 'open';
  const color = typeof body.color === 'string' && /^#[0-9a-f]{6}$/i.test(body.color) ? body.color : '#7b799a';
  const id = newId();
  await db('crm_stages').insert({ id, workspace_id: workspaceId, name, color, kind, position: stages.length });
  return Response.json({ data: { id } }, { status: 201 });
}

// PATCH /workspaces/:id/crm/stages/:stageId  { name?, color?, kind? }
export async function updateStage(req: Request, workspaceId: string, stageId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'ADMIN');
  if (access instanceof Response) return access;
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;
  const fields: Record<string, unknown> = {};
  const name = text(body.name, 60);
  if (name) fields.name = name;
  if (typeof body.color === 'string' && /^#[0-9a-f]{6}$/i.test(body.color)) fields.color = body.color;
  if (['open', 'won', 'lost'].includes(String(body.kind))) fields.kind = body.kind;
  if (!Object.keys(fields).length) return apiError(422, 'validation-error', 'Nothing to update');
  const n = await db('crm_stages').where({ id: stageId, workspace_id: workspaceId }).update(fields);
  if (!n) return apiError(404, 'crm-stage-not-found', 'Stage not found');
  return Response.json({ data: { id: stageId } });
}

// PUT /workspaces/:id/crm/stages/order  { stageIds: string[] }
export async function reorderStages(req: Request, workspaceId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'ADMIN');
  if (access instanceof Response) return access;
  const body = await readJson<{ stageIds?: unknown }>(req);
  if (body instanceof Response) return body;
  const stages = await ensureStages(workspaceId);
  const ids = Array.isArray(body.stageIds) ? body.stageIds.filter((x): x is string => typeof x === 'string') : [];
  if (ids.length !== stages.length || !stages.every((s) => ids.includes(s.id))) {
    return apiError(422, 'validation-error', 'Send every stage, once, in the new order');
  }
  await db.transaction(async (trx) => {
    for (const [i, id] of ids.entries()) await trx('crm_stages').where({ id }).update({ position: i });
  });
  return Response.json({ data: ids });
}

// DELETE /workspaces/:id/crm/stages/:stageId?moveTo=<stageId> — its organisations move first.
export async function deleteStage(req: Request, workspaceId: string, stageId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'ADMIN');
  if (access instanceof Response) return access;
  const stages = await ensureStages(workspaceId);
  if (stages.length <= 1) return apiError(422, 'validation-error', 'Keep at least one stage');
  const moveTo = new URL(req.url).searchParams.get('moveTo') ?? stages.find((s) => s.id !== stageId)?.id;
  if (!moveTo || moveTo === stageId || !stages.some((s) => s.id === moveTo)) return apiError(422, 'validation-error', 'Choose a stage to move its organisations to');
  await db.transaction(async (trx) => {
    await trx('crm_organisations').where({ workspace_id: workspaceId, stage_id: stageId }).update({ stage_id: moveTo });
    await trx('crm_stages').where({ id: stageId, workspace_id: workspaceId }).delete();
  });
  return new Response(null, { status: 204 });
}

// ── Overview ───────────────────────────────────────────────────────────────

// GET /workspaces/:id/crm/summary
export async function summary(req: Request, workspaceId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'VIEWER');
  if (access instanceof Response) return access;
  const stages: StageRow[] = await ensureStages(workspaceId);
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const [byStage, byType, byAssignee, movedThisWeek, loggedThisWeek, overdue, mine] = await Promise.all([
    db('crm_organisations').where({ workspace_id: workspaceId }).whereNull('archived_at').groupBy('stage_id').select('stage_id').count('* as n'),
    db('crm_organisations').where({ workspace_id: workspaceId }).whereNull('archived_at').groupBy('type').select('type').count('* as n'),
    db('crm_assignees as a')
      .join('crm_organisations as o', 'o.id', 'a.organisation_id')
      .where('o.workspace_id', workspaceId)
      .whereNull('o.archived_at')
      .groupBy('a.user_id')
      .select('a.user_id')
      .count('* as n'),
    db('crm_activities').where({ workspace_id: workspaceId, kind: 'stage_change' }).where('occurred_at', '>=', weekAgo).count('* as n').first(),
    db('crm_activities').where({ workspace_id: workspaceId }).whereIn('kind', LOGGABLE).where('occurred_at', '>=', weekAgo).count('* as n').first(),
    db('crm_activities').where({ workspace_id: workspaceId }).whereNull('done_at').where('due_at', '<', new Date().toISOString()).count('* as n').first(),
    db('crm_activities').where({ workspace_id: workspaceId, owner_id: access.userId }).whereNull('done_at').whereNotNull('due_at').count('* as n').first(),
  ]);
  const who = await people((byAssignee as { user_id: string }[]).map((r) => r.user_id));
  const n = (r: unknown) => Number((r as { n?: string | number } | undefined)?.n ?? 0);
  return Response.json({
    data: {
      stages: stages.map((s) => ({
        ...stageOut(s),
        count: n((byStage as { stage_id: string }[]).find((r) => r.stage_id === s.id)),
      })),
      types: (byType as { type: string; n: string }[]).map((r) => ({ type: r.type, count: Number(r.n) })),
      assignees: (byAssignee as { user_id: string; n: string }[]).map((r) => ({ person: who.get(r.user_id) ?? null, count: Number(r.n) })),
      movedThisWeek: n(movedThisWeek),
      loggedThisWeek: n(loggedThisWeek),
      overdueFollowUps: n(overdue),
      myOpenFollowUps: n(mine),
    },
  });
}

// ── Cards ↔ organisations ──────────────────────────────────────────────────

/** The card's workspace, through its list and board (cards carry neither). */
async function cardWorkspace(cardId: string): Promise<string | null> {
  const row = await db('cards as c').join('lists as l', 'l.id', 'c.list_id').join('boards as b', 'b.id', 'l.board_id').where('c.id', cardId).select('b.workspace_id').first();
  return row?.workspace_id ?? null;
}

// POST /workspaces/:id/crm/organisations/:orgId/cards  { cardId }
export async function linkCard(req: Request, workspaceId: string, orgId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'MEMBER');
  if (access instanceof Response) return access;
  if (!(await orgInWorkspace(workspaceId, orgId))) return apiError(404, 'crm-organisation-not-found', 'Organisation not found');
  const body = await readJson<{ cardId?: unknown }>(req);
  if (body instanceof Response) return body;
  if (typeof body.cardId !== 'string') return apiError(422, 'validation-error', 'cardId is required');
  if ((await cardWorkspace(body.cardId)) !== workspaceId) return apiError(404, 'card-not-found', 'Card not found in this workspace');
  await db('crm_card_links').insert({ card_id: body.cardId, organisation_id: orgId, created_by: access.userId }).onConflict(['card_id', 'organisation_id']).ignore();
  return Response.json({ data: { cardId: body.cardId, organisationId: orgId } }, { status: 201 });
}

// DELETE /workspaces/:id/crm/organisations/:orgId/cards/:cardId
export async function unlinkCard(req: Request, workspaceId: string, orgId: string, cardId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'MEMBER');
  if (access instanceof Response) return access;
  if (!(await orgInWorkspace(workspaceId, orgId))) return apiError(404, 'crm-organisation-not-found', 'Organisation not found');
  await db('crm_card_links').where({ card_id: cardId, organisation_id: orgId }).delete();
  return new Response(null, { status: 204 });
}

// GET /workspaces/:id/crm/members — who can be assigned.
export async function listMembers(req: Request, workspaceId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'VIEWER');
  if (access instanceof Response) return access;
  const rows = await db('memberships as m')
    .join('users as u', 'u.id', 'm.user_id')
    .where('m.workspace_id', workspaceId)
    .whereNot('m.role', 'GUEST')
    .select('u.id', 'u.name', 'u.email', 'u.avatar_url', 'm.role')
    .orderBy('u.name');
  return Response.json({
    data: rows.map((u: Record<string, unknown>) => ({ userId: u.id, name: u.name, email: u.email, avatarUrl: u.avatar_url, role: u.role })),
  });
}
