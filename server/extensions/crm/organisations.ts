// Organisations: list (filtered), create, read in full, update, archive and
// delete, and who looks after each one.
import { db } from '../../common/db';
import {
  apiError,
  ensureStages,
  guard,
  newId,
  ORG_FIELDS,
  orgInWorkspace,
  orgOut,
  people,
  PRIORITIES,
  readJson,
  text,
  workspaceUserIds,
  type OrgRow,
} from './common';
import { healthFor } from './health';
import { insertTask, logSystem, readNextStep, tasksOut } from './tasks';
import { notify, orgLink } from './notify';

type AssigneeRow = { organisation_id: string; user_id: string; is_lead: boolean };

/** Assignees for many organisations at once, lead first, with names. */
async function assigneesFor(orgIds: string[]) {
  if (!orgIds.length) return new Map<string, ReturnType<typeof shapeAssignee>[]>();
  const rows = await db<AssigneeRow>('crm_assignees').whereIn('organisation_id', orgIds);
  const who = await people(rows.map((r) => r.user_id));
  const out = new Map<string, ReturnType<typeof shapeAssignee>[]>();
  for (const r of rows) {
    const p = who.get(r.user_id);
    if (!p) continue;
    const list = out.get(r.organisation_id) ?? [];
    list.push(shapeAssignee(p, r.is_lead));
    out.set(r.organisation_id, list);
  }
  for (const list of out.values()) list.sort((a, b) => Number(b.isLead) - Number(a.isLead));
  return out;
}

function shapeAssignee(p: { id: string; name: string | null; email: string; avatarUrl: string | null }, isLead: boolean) {
  return { userId: p.id, name: p.name, email: p.email, avatarUrl: p.avatarUrl, isLead };
}

// GET /workspaces/:id/crm/organisations?q=&stageId=&assignee=me|none|<id>&type=&tier=&priority=&city=&archived=1
// (every filter but q takes a comma-separated list)
export async function listOrganisations(req: Request, workspaceId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'VIEWER');
  if (access instanceof Response) return access;
  await ensureStages(workspaceId);

  const url = new URL(req.url);
  const q = url.searchParams.get('q')?.trim();
  // Each filter takes one value or several, comma-separated ("any of").
  const many = (k: string) => (url.searchParams.get(k) ?? '').split(',').map((v) => v.trim()).filter(Boolean);
  const stageIds = many('stageId');
  const assigneeFilter = many('assignee');
  const types = many('type');
  const tiers = many('tier');
  const priorities = many('priority');
  const cities = many('city');
  const archived = url.searchParams.get('archived') === '1';

  const query = db<OrgRow>('crm_organisations as o').where('o.workspace_id', workspaceId).select('o.*');
  if (archived) query.whereNotNull('o.archived_at');
  else query.whereNull('o.archived_at');
  if (q) {
    const like = `%${q.replace(/[%_]/g, (m) => `\\${m}`)}%`;
    query.where((w) =>
      w.whereILike('o.name', like).orWhereILike('o.city', like).orWhereILike('o.segment', like).orWhereILike('o.instagram', like)
    );
  }
  if (stageIds.length) query.whereIn('o.stage_id', stageIds);
  if (types.length) query.whereIn('o.type', types);
  if (priorities.length) query.whereIn('o.priority', priorities);
  if (cities.length) query.whereIn('o.city', cities);
  if (tiers.length) {
    const named = tiers.filter((t) => t !== 'none');
    query.where((w) => {
      if (named.length) w.whereIn('o.tier', named);
      if (tiers.includes('none')) w.orWhereNull('o.tier');
    });
  }
  if (assigneeFilter.length) {
    // "Any of these people", where "none" means unassigned and "me" the caller.
    const ids = assigneeFilter.filter((a) => a !== 'none').map((a) => (a === 'me' ? access.userId : a));
    query.where((w) => {
      if (ids.length) w.whereExists(db('crm_assignees as a').whereRaw('a.organisation_id = o.id').whereIn('a.user_id', ids));
      if (assigneeFilter.includes('none')) w.orWhereNotExists(db('crm_assignees as a').whereRaw('a.organisation_id = o.id'));
    });
  }
  query.orderBy([{ column: 'o.updated_at', order: 'desc' }]).limit(2000);

  const orgs = await query;
  const ids = orgs.map((o) => o.id);
  const [assignees, contactCounts, health] = await Promise.all([
    assigneesFor(ids),
    ids.length
      ? db('crm_contacts').whereIn('organisation_id', ids).groupBy('organisation_id').select('organisation_id').count('* as n')
      : [],
    healthFor(workspaceId, orgs),
  ]);
  const count = new Map((contactCounts as { organisation_id: string; n: string | number }[]).map((r) => [r.organisation_id, Number(r.n)]));

  // Health filters: ?health=stale,overdue,no_next_step,no_lead (any of).
  const healthFilter = many('health');
  const rows = healthFilter.length ? orgs.filter((o) => health.get(o.id)?.flags.some((f) => healthFilter.includes(f))) : orgs;

  return Response.json({
    data: rows.map((o) => {
      const h = health.get(o.id);
      return {
        ...orgOut(o),
        assignees: assignees.get(o.id) ?? [],
        contactCount: count.get(o.id) ?? 0,
        lastActivityAt: h?.lastTouchAt ?? null,
        nextFollowUpAt: h?.nextTaskAt ?? null,
        health: h ?? null,
      };
    }),
  });
}

/** Apply the editable fields in `body` to a row, validating each. Returns the update or an error. */
function changes(body: Record<string, unknown>): Record<string, unknown> | Response {
  const out: Record<string, unknown> = {};
  for (const [key, [column, max]] of Object.entries(ORG_FIELDS)) {
    const v = text(body[key], max);
    if (v !== undefined) out[column] = v;
  }
  if ('name' in out && !out.name) return apiError(422, 'validation-error', 'Name is required');
  if ('type' in out && !out.type) out.type = 'partner';
  if (out.tier !== undefined && out.tier !== null && !['A', 'B', 'C'].includes(String(out.tier).toUpperCase())) {
    return apiError(422, 'validation-error', 'Tier must be A, B or C');
  }
  if (typeof out.tier === 'string') out.tier = out.tier.toUpperCase();
  if (body.priority !== undefined) {
    if (!PRIORITIES.includes(String(body.priority))) return apiError(422, 'validation-error', 'Priority must be high, medium or low');
    out.priority = body.priority;
  }
  return out;
}

// POST /workspaces/:id/crm/organisations
export async function createOrganisation(req: Request, workspaceId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'MEMBER');
  if (access instanceof Response) return access;
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;
  if (!text(body.name, 200)) return apiError(422, 'validation-error', 'Name is required');

  const fields = changes(body);
  if (fields instanceof Response) return fields;
  const stages = await ensureStages(workspaceId);
  const stageId = typeof body.stageId === 'string' && stages.some((s) => s.id === body.stageId) ? body.stageId : stages[0]?.id ?? null;
  const members = await workspaceUserIds(workspaceId);
  const assigneeIds = Array.isArray(body.assigneeIds)
    ? [...new Set(body.assigneeIds.filter((x): x is string => typeof x === 'string' && members.has(x)))]
    : [access.userId];

  // The first next step, when given (the form offers it).
  const firstStep = await readNextStep(workspaceId, body.nextStep, assigneeIds[0] ?? access.userId);
  if (firstStep instanceof Response) return firstStep;

  const id = newId();
  const now = new Date().toISOString();
  await db.transaction(async (trx) => {
    await trx('crm_organisations').insert({
      id,
      workspace_id: workspaceId,
      type: 'partner',
      ...fields,
      stage_id: stageId,
      stage_changed_at: now,
      created_by: access.userId,
      created_at: now,
      updated_at: now,
    });
    if (assigneeIds.length) {
      await trx('crm_assignees').insert(assigneeIds.map((userId, i) => ({ organisation_id: id, user_id: userId, is_lead: i === 0 })));
    }
    await trx('crm_activities').insert({
      id: newId(),
      workspace_id: workspaceId,
      organisation_id: id,
      actor_id: access.userId,
      kind: 'created',
      occurred_at: now,
    });
    if (firstStep) await insertTask(trx, { workspaceId, orgId: id, actorId: access.userId, ...firstStep });
  });
  for (const userId of assigneeIds) {
    await notify({ userId, actorId: access.userId, type: 'crm_org_assigned', title: `${String(fields.name)}${userId === assigneeIds[0] ? ' (you lead it)' : ''}`, link: orgLink(workspaceId, id) });
  }
  if (firstStep) {
    await notify({ userId: firstStep.assigneeId, actorId: access.userId, type: 'crm_task_assigned', title: `“${firstStep.title}” for ${String(fields.name)}`, link: orgLink(workspaceId, id) });
  }
  return getOrganisation(new Request(req.url, { headers: req.headers }), workspaceId, id, 201);
}

// GET /workspaces/:id/crm/organisations/:orgId — everything about one organisation.
export async function getOrganisation(req: Request, workspaceId: string, orgId: string, status = 200): Promise<Response> {
  const access = await guard(req, workspaceId, 'VIEWER');
  if (access instanceof Response) return access;
  const org = await orgInWorkspace(workspaceId, orgId);
  if (!org) return apiError(404, 'crm-organisation-not-found', 'Organisation not found');

  const [assignees, contacts, activities, cards, tasks, commentCount, health] = await Promise.all([
    assigneesFor([orgId]),
    db('crm_contacts').where({ organisation_id: orgId }).orderBy([{ column: 'is_primary', order: 'desc' }, 'name']),
    db('crm_activities').where({ organisation_id: orgId }).orderBy('occurred_at', 'desc').limit(200),
    db('crm_card_links as l')
      .join('cards as c', 'c.id', 'l.card_id')
      .join('lists as li', 'li.id', 'c.list_id')
      .join('boards as b', 'b.id', 'li.board_id')
      .where('l.organisation_id', orgId)
      .where('b.workspace_id', workspaceId)
      .select('c.id', 'c.title', 'c.due_date', 'c.due_complete', 'c.archived', 'li.title as list_title', 'b.id as board_id', 'b.title as board_title', 'b.short_id as board_short_id', 'c.short_id as card_short_id'),
    db('crm_tasks')
      .where({ organisation_id: orgId })
      .where((w) => w.where('status', 'open').orWhere('completed_at', '>', new Date(Date.now() - 90 * 864e5).toISOString()))
      .orderByRaw("status = 'open' desc, due_at asc nulls last, completed_at desc")
      .limit(100),
    db('crm_comments').where({ organisation_id: orgId }).count('* as n').first(),
    healthFor(workspaceId, [org]),
  ]);
  // System lines name people as {user:id}; resolve them here.
  const mentioned = activities.flatMap((a: { body: string | null }) => [...(a.body ?? '').matchAll(/\{user:([^}]+)\}/g)].map((m) => m[1] as string));
  const who = await people([...activities.flatMap((a: { actor_id: string; owner_id: string }) => [a.actor_id, a.owner_id]), ...mentioned]);
  const named = (s: string | null) => (s ? s.replace(/\{user:([^}]+)\}/g, (_, id: string) => who.get(id)?.name ?? who.get(id)?.email ?? 'someone') : s);
  const stages = await ensureStages(workspaceId);
  const stageName = new Map(stages.map((s) => [s.id, s.name]));

  return Response.json(
    {
      data: {
        ...orgOut(org),
        assignees: assignees.get(orgId) ?? [],
        contacts: contacts.map((c: Record<string, unknown>) => ({
          id: c.id,
          name: c.name,
          role: c.role,
          phone: c.phone,
          whatsapp: c.whatsapp,
          email: c.email,
          instagram: c.instagram,
          notes: c.notes,
          isPrimary: c.is_primary,
        })),
        activities: activities.map((a: Record<string, unknown>) => {
          const body = a.body as string | null;
          return {
            id: a.id,
            kind: a.kind,
            body: a.kind === 'stage_change' && body ? body.replace(/[a-f0-9-]{36}/g, (sid) => stageName.get(sid) ?? 'a removed stage') : named(body),
            meta: a.meta ?? null,
            occurredAt: a.occurred_at,
            nextStep: a.next_step,
            dueAt: a.due_at,
            doneAt: a.done_at,
            contactId: a.contact_id,
            actor: a.actor_id ? who.get(a.actor_id as string) ?? null : null,
            owner: a.owner_id ? who.get(a.owner_id as string) ?? null : null,
          };
        }),
        tasks: await tasksOut(tasks),
        commentCount: Number((commentCount as { n?: string } | undefined)?.n ?? 0),
        health: health.get(orgId) ?? null,
        cards: cards.map((c: Record<string, unknown>) => ({
          id: c.id,
          shortId: c.card_short_id,
          title: c.title,
          dueDate: c.due_date,
          dueComplete: c.due_complete,
          archived: c.archived,
          listTitle: c.list_title,
          boardId: c.board_id,
          boardShortId: c.board_short_id,
          boardTitle: c.board_title,
        })),
      },
    },
    { status }
  );
}

// PATCH /workspaces/:id/crm/organisations/:orgId
export async function updateOrganisation(req: Request, workspaceId: string, orgId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'MEMBER');
  if (access instanceof Response) return access;
  const org = await orgInWorkspace(workspaceId, orgId);
  if (!org) return apiError(404, 'crm-organisation-not-found', 'Organisation not found');
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;

  const fields = changes(body);
  if (fields instanceof Response) return fields;
  const now = new Date().toISOString();

  // A stage move is recorded on the timeline and in the stage history.
  // Moving into an open stage that asks for it needs a next step (unless one
  // is already open); moving into a lost stage needs a reason.
  let stageMove: { from: string | null; to: string; reason: string | null } | null = null;
  let nextStep: Awaited<ReturnType<typeof readNextStep>> = null;
  if (typeof body.stageId === 'string' && body.stageId !== org.stage_id) {
    const stages = await ensureStages(workspaceId);
    const target = stages.find((s) => s.id === body.stageId);
    if (!target) return apiError(422, 'validation-error', 'Unknown stage');
    nextStep = await readNextStep(workspaceId, body.nextStep, access.userId);
    if (nextStep instanceof Response) return nextStep;
    const reason = text(body.lostReason, 1000) ?? null;
    if (target.kind === 'lost' && !reason) return apiError(422, 'crm-lost-reason-required', 'Say why it was lost');
    if (target.kind === 'open' && (target.requires_next_step ?? true) && !nextStep) {
      const open = await db('crm_tasks').where({ organisation_id: orgId, status: 'open' }).first('id');
      if (!open) return apiError(422, 'crm-next-step-required', `Moving to ${target.name} needs a next step`);
    }
    fields.stage_id = body.stageId;
    fields.stage_changed_at = now;
    if (target.kind === 'lost') fields.lost_reason = reason;
    stageMove = { from: org.stage_id, to: body.stageId, reason };
  }
  if (body.archived === true) fields.archived_at = org.archived_at ?? now;
  if (body.archived === false) fields.archived_at = null;
  if (!Object.keys(fields).length) return apiError(422, 'validation-error', 'Nothing to update');

  await db.transaction(async (trx) => {
    await trx('crm_organisations').where({ id: orgId }).update({ ...fields, updated_at: now });
    if (stageMove) {
      await trx('crm_activities').insert({
        id: newId(),
        workspace_id: workspaceId,
        organisation_id: orgId,
        actor_id: access.userId,
        kind: 'stage_change',
        body: `${stageMove.from ?? ''} → ${stageMove.to}${stageMove.reason ? ` · ${stageMove.reason}` : ''}`,
        occurred_at: now,
      });
      await trx('crm_stage_history').insert({
        id: newId(),
        workspace_id: workspaceId,
        organisation_id: orgId,
        from_stage_id: stageMove.from,
        to_stage_id: stageMove.to,
        actor_id: access.userId,
        reason: stageMove.reason,
        at: now,
      });
    }
    if (nextStep) await insertTask(trx, { workspaceId, orgId, actorId: access.userId, ...nextStep });
  });
  if (nextStep && nextStep.assigneeId !== access.userId) {
    await notify({ userId: nextStep.assigneeId, actorId: access.userId, type: 'crm_task_assigned', title: `“${nextStep.title}” for ${org.name}`, link: orgLink(workspaceId, orgId) });
  }
  return getOrganisation(new Request(req.url, { headers: req.headers }), workspaceId, orgId);
}

// DELETE /workspaces/:id/crm/organisations/:orgId — admins only; archive is the everyday option.
export async function deleteOrganisation(req: Request, workspaceId: string, orgId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'ADMIN');
  if (access instanceof Response) return access;
  const deleted = await db('crm_organisations').where({ id: orgId, workspace_id: workspaceId }).delete();
  if (!deleted) return apiError(404, 'crm-organisation-not-found', 'Organisation not found');
  return new Response(null, { status: 204 });
}

// PUT /workspaces/:id/crm/organisations/:orgId/assignees  { userIds: string[], leadId?: string }
export async function setAssignees(req: Request, workspaceId: string, orgId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'MEMBER');
  if (access instanceof Response) return access;
  const org = await orgInWorkspace(workspaceId, orgId);
  if (!org) return apiError(404, 'crm-organisation-not-found', 'Organisation not found');
  const body = await readJson<{ userIds?: unknown; leadId?: unknown }>(req);
  if (body instanceof Response) return body;
  if (!Array.isArray(body.userIds)) return apiError(422, 'validation-error', 'userIds must be a list');

  const members = await workspaceUserIds(workspaceId);
  const userIds = [...new Set(body.userIds.filter((x): x is string => typeof x === 'string'))];
  const outsider = userIds.find((u) => !members.has(u));
  if (outsider) return apiError(422, 'validation-error', 'Assignees must be members of the workspace');
  const leadId = typeof body.leadId === 'string' && userIds.includes(body.leadId) ? body.leadId : userIds[0];

  const before = await db<AssigneeRow>('crm_assignees').where({ organisation_id: orgId });
  const beforeIds = before.map((r) => r.user_id);
  const beforeLead = before.find((r) => r.is_lead)?.user_id ?? null;
  const added = userIds.filter((u) => !beforeIds.includes(u));
  const removed = beforeIds.filter((u) => !userIds.includes(u));

  await db.transaction(async (trx) => {
    await trx('crm_assignees').where({ organisation_id: orgId }).delete();
    if (userIds.length) {
      await trx('crm_assignees').insert(userIds.map((u) => ({ organisation_id: orgId, user_id: u, is_lead: u === leadId })));
    }
    await trx('crm_organisations').where({ id: orgId }).update({ updated_at: new Date().toISOString() });
    // Who looks after it is part of the record.
    const parts: string[] = [];
    if (added.length) parts.push(`added ${added.map((u) => `{user:${u}}`).join(', ')}`);
    if (removed.length) parts.push(`removed ${removed.map((u) => `{user:${u}}`).join(', ')}`);
    if ((leadId ?? null) !== beforeLead) parts.push(leadId ? `made {user:${leadId}} the lead` : 'left it without a lead');
    if (parts.length) await logSystem(trx, { workspaceId, orgId, actorId: access.userId, body: parts.join('; '), meta: { added, removed, lead: leadId ?? null } });
  });
  for (const u of added) {
    await notify({ userId: u, actorId: access.userId, type: 'crm_org_assigned', title: `${org.name}${u === leadId ? ' (you lead it)' : ''}`, link: orgLink(workspaceId, orgId) });
  }
  if (leadId && leadId !== beforeLead && !added.includes(leadId)) {
    await notify({ userId: leadId, actorId: access.userId, type: 'crm_org_assigned', title: `${org.name} (you lead it now)`, link: orgLink(workspaceId, orgId) });
  }
  const assignees = await assigneesFor([orgId]);
  return Response.json({ data: assignees.get(orgId) ?? [] });
}
