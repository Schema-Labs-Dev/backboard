// CRM tasks: what has to happen next with an organisation, and who answers
// for it. Every task has one owner. Finishing one says what happened (that
// goes on the timeline) and usually sets up the next. Handing one over says
// why. Late tasks remind their owner, then go up to the lead and admins.
import type { Knex } from 'knex';
import { db } from '../../common/db';
import { apiError, guard, isoOrNull, newId, orgInWorkspace, people, readJson, text, workspaceUserIds, type Access } from './common';
import { notify, orgLink } from './notify';

const PRIORITIES = ['high', 'normal', 'low'];
const LOG_KINDS = ['call', 'whatsapp', 'email', 'meeting', 'visit', 'note'];
const ESCALATE_AFTER_MS = 2 * 864e5;

type TaskRow = {
  id: string;
  workspace_id: string;
  organisation_id: string;
  contact_id: string | null;
  title: string;
  notes: string | null;
  due_at: string | null;
  assignee_id: string;
  created_by: string | null;
  priority: string;
  status: 'open' | 'done' | 'cancelled';
  completed_at: string | null;
  completed_by: string | null;
  outcome: string | null;
  escalated_at: string | null;
  created_at: string;
  updated_at: string;
};

/** A line on the organisation's timeline written by Backboard, not a person's log. */
export async function logSystem(
  trx: Knex | Knex.Transaction,
  args: { workspaceId: string; orgId: string; actorId: string | null; body: string; meta?: Record<string, unknown> }
) {
  await trx('crm_activities').insert({
    id: newId(),
    workspace_id: args.workspaceId,
    organisation_id: args.orgId,
    actor_id: args.actorId,
    kind: 'system',
    body: args.body,
    meta: args.meta ? JSON.stringify(args.meta) : null,
    occurred_at: new Date().toISOString(),
  });
}

/** Leads of an organisation (usually one). */
async function leadsOf(orgId: string): Promise<string[]> {
  const rows = await db('crm_assignees').where({ organisation_id: orgId, is_lead: true }).select('user_id');
  return rows.map((r: { user_id: string }) => r.user_id);
}

async function adminsOf(workspaceId: string): Promise<string[]> {
  const rows = await db('memberships').where({ workspace_id: workspaceId }).whereIn('role', ['OWNER', 'ADMIN']).select('user_id');
  return rows.map((r: { user_id: string }) => r.user_id);
}

const isAdmin = (a: Access) => a.role === 'OWNER' || a.role === 'ADMIN';

/** Who may change a task: its owner, whoever set it, the organisation's lead, or an admin. */
async function mayChange(task: TaskRow, access: Access): Promise<boolean> {
  if (task.assignee_id === access.userId || task.created_by === access.userId || isAdmin(access)) return true;
  return (await leadsOf(task.organisation_id)).includes(access.userId);
}

export async function tasksOut(rows: (TaskRow & { organisation_name?: string; organisation_stage_id?: string | null })[]) {
  const who = await people(rows.flatMap((t) => [t.assignee_id, t.created_by ?? '', t.completed_by ?? '']));
  const now = Date.now();
  return rows.map((t) => ({
    id: t.id,
    organisationId: t.organisation_id,
    organisation: t.organisation_name ? { id: t.organisation_id, name: t.organisation_name, stageId: t.organisation_stage_id ?? null } : undefined,
    contactId: t.contact_id,
    title: t.title,
    notes: t.notes,
    dueAt: t.due_at,
    priority: t.priority,
    status: t.status,
    overdue: t.status === 'open' && !!t.due_at && new Date(t.due_at).getTime() < now,
    escalated: !!t.escalated_at,
    assignee: who.get(t.assignee_id) ?? null,
    createdBy: t.created_by ? who.get(t.created_by) ?? null : null,
    completedBy: t.completed_by ? who.get(t.completed_by) ?? null : null,
    completedAt: t.completed_at,
    onTime: t.status === 'done' && t.due_at && t.completed_at ? new Date(t.completed_at) <= new Date(t.due_at) : null,
    outcome: t.outcome,
    createdAt: t.created_at,
  }));
}

/** Validate and create one task (used by the endpoint, logging and stage moves). */
export async function insertTask(
  trx: Knex | Knex.Transaction,
  args: { workspaceId: string; orgId: string; actorId: string; title: string; dueAt: string | null; assigneeId: string; priority?: string; notes?: string | null; contactId?: string | null }
): Promise<string> {
  const id = newId();
  const now = new Date().toISOString();
  await trx('crm_tasks').insert({
    id,
    workspace_id: args.workspaceId,
    organisation_id: args.orgId,
    contact_id: args.contactId ?? null,
    title: args.title,
    notes: args.notes ?? null,
    due_at: args.dueAt,
    assignee_id: args.assigneeId,
    created_by: args.actorId,
    priority: args.priority && PRIORITIES.includes(args.priority) ? args.priority : 'normal',
    created_at: now,
    updated_at: now,
  });
  await trx('crm_organisations').where({ id: args.orgId }).update({ updated_at: now });
  return id;
}

/** Parse a { title, dueAt, assigneeId, priority } next step from a request body. */
export async function readNextStep(
  workspaceId: string,
  raw: unknown,
  fallbackAssignee: string
): Promise<{ title: string; dueAt: string | null; assigneeId: string; priority: string } | Response | null> {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const title = text(r.title, 500);
  if (!title) return apiError(422, 'validation-error', 'Say what the next step is');
  const dueAt = isoOrNull(r.dueAt);
  if (dueAt === undefined && r.dueAt !== undefined) return apiError(422, 'validation-error', 'Invalid due date');
  let assigneeId = fallbackAssignee;
  if (typeof r.assigneeId === 'string') {
    if (!(await workspaceUserIds(workspaceId)).has(r.assigneeId)) return apiError(422, 'validation-error', 'The owner must be a member of the workspace');
    assigneeId = r.assigneeId;
  }
  const priority = typeof r.priority === 'string' && PRIORITIES.includes(r.priority) ? r.priority : 'normal';
  return { title, dueAt: dueAt ?? null, assigneeId, priority };
}

// GET /crm/tasks?assignee=me|all|<userId>&status=open|done|all&organisationId=
export async function listTasks(req: Request, workspaceId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'VIEWER');
  if (access instanceof Response) return access;
  const url = new URL(req.url);
  const assignee = url.searchParams.get('assignee') ?? 'me';
  const status = url.searchParams.get('status') ?? 'open';
  const orgId = url.searchParams.get('organisationId');

  const q = db('crm_tasks as t')
    .join('crm_organisations as o', 'o.id', 't.organisation_id')
    .where('t.workspace_id', workspaceId)
    .whereNull('o.archived_at')
    .select('t.*', 'o.name as organisation_name', 'o.stage_id as organisation_stage_id')
    .limit(1000);
  if (assignee === 'me') q.where('t.assignee_id', access.userId);
  else if (assignee !== 'all') q.where('t.assignee_id', assignee);
  if (status !== 'all') q.where('t.status', status === 'done' ? 'done' : 'open');
  if (orgId) q.where('t.organisation_id', orgId);
  if (status === 'done') q.orderBy('t.completed_at', 'desc');
  else q.orderByRaw("t.due_at asc nulls last, case t.priority when 'high' then 0 when 'normal' then 1 else 2 end");
  return Response.json({ data: await tasksOut(await q) });
}

// POST /crm/organisations/:orgId/tasks  { title, dueAt?, assigneeId?, priority?, notes?, contactId? }
export async function createTask(req: Request, workspaceId: string, orgId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'MEMBER');
  if (access instanceof Response) return access;
  const org = await orgInWorkspace(workspaceId, orgId);
  if (!org) return apiError(404, 'crm-organisation-not-found', 'Organisation not found');
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;
  const step = await readNextStep(workspaceId, body, access.userId);
  if (step instanceof Response) return step;
  if (!step) return apiError(422, 'validation-error', 'Say what needs doing');
  const id = await db.transaction(async (trx) => {
    const taskId = await insertTask(trx, {
      workspaceId,
      orgId,
      actorId: access.userId,
      ...step,
      notes: text(body.notes, 5000) ?? null,
      contactId: typeof body.contactId === 'string' ? body.contactId : null,
    });
    if (step.assigneeId !== access.userId) {
      await logSystem(trx, { workspaceId, orgId, actorId: access.userId, body: `asked {user:${step.assigneeId}} to “${step.title}”`, meta: { taskId } });
    }
    return taskId;
  });
  await notify({
    userId: step.assigneeId,
    actorId: access.userId,
    type: 'crm_task_assigned',
    title: `“${step.title}” for ${org.name}`,
    link: orgLink(workspaceId, orgId),
  });
  const [row] = await db('crm_tasks').where({ id });
  return Response.json({ data: (await tasksOut([row]))[0] }, { status: 201 });
}

// PATCH /crm/tasks/:taskId
//   { title?, dueAt?, priority?, notes? }                 edit
//   { assigneeId, reason? }                               hand over
//   { status: 'done', outcome, logAs?, next? }            finish: what happened, and what's next
//   { status: 'open' }                                    reopen
//   { status: 'cancelled', reason }                       drop it, saying why
export async function updateTask(req: Request, workspaceId: string, taskId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'MEMBER');
  if (access instanceof Response) return access;
  const task = (await db('crm_tasks').where({ id: taskId, workspace_id: workspaceId }).first()) as TaskRow | undefined;
  if (!task) return apiError(404, 'crm-task-not-found', 'Task not found');
  if (!(await mayChange(task, access))) {
    return apiError(403, 'crm-task-forbidden', 'Only the owner, whoever set it, the lead or an admin can change this task');
  }
  const body = await readJson<Record<string, unknown>>(req);
  if (body instanceof Response) return body;
  const org = await orgInWorkspace(workspaceId, task.organisation_id);
  if (!org) return apiError(404, 'crm-organisation-not-found', 'Organisation not found');
  const now = new Date().toISOString();
  const fields: Record<string, unknown> = {};
  const after: (() => Promise<void>)[] = [];

  const title = text(body.title, 500);
  if (title) fields.title = title;
  const notes = text(body.notes, 5000);
  if (notes !== undefined) fields.notes = notes;
  if (body.dueAt !== undefined) {
    const dueAt = isoOrNull(body.dueAt);
    if (dueAt === undefined) return apiError(422, 'validation-error', 'Invalid due date');
    fields.due_at = dueAt;
    // A new date resets the reminders, but the history of escalations stays on the timeline.
    fields.overdue_notified_at = null;
    fields.escalated_at = null;
  }
  if (typeof body.priority === 'string') {
    if (!PRIORITIES.includes(body.priority)) return apiError(422, 'validation-error', 'Priority must be high, normal or low');
    fields.priority = body.priority;
  }

  try {
    await db.transaction(async (trx) => {
      // Hand over.
      if (typeof body.assigneeId === 'string' && body.assigneeId !== task.assignee_id) {
        if (!(await workspaceUserIds(workspaceId)).has(body.assigneeId)) throw new HttpError(422, 'The owner must be a member of the workspace');
        const reason = text(body.reason, 500);
        fields.assignee_id = body.assigneeId;
        fields.overdue_notified_at = null;
        fields.escalated_at = null;
        await logSystem(trx, {
          workspaceId,
          orgId: task.organisation_id,
          actorId: access.userId,
          body: `handed “${task.title}” from {user:${task.assignee_id}} to {user:${body.assigneeId}}${reason ? `: ${reason}` : ''}`,
          meta: { taskId, from: task.assignee_id, to: body.assigneeId, reason },
        });
        const to = body.assigneeId;
        after.push(() =>
          notify({ userId: to, actorId: access.userId, type: 'crm_task_assigned', title: `“${task.title}” for ${org.name}${reason ? ` (${reason})` : ''}`, link: orgLink(workspaceId, org.id) })
        );
        after.push(() =>
          notify({ userId: task.assignee_id, actorId: access.userId, type: 'crm_task_reassigned_away', title: `“${task.title}” for ${org.name}`, link: orgLink(workspaceId, org.id) })
        );
      }

      if (body.status === 'done' && task.status !== 'done') {
        const outcome = text(body.outcome, 5000);
        if (!outcome) throw new HttpError(422, 'Say what happened before closing it');
        const logAs = typeof body.logAs === 'string' && LOG_KINDS.includes(body.logAs) ? body.logAs : 'note';
        Object.assign(fields, { status: 'done', completed_at: now, completed_by: access.userId, outcome });
        // What happened goes on the timeline as a real log entry.
        await trx('crm_activities').insert({
          id: newId(),
          workspace_id: workspaceId,
          organisation_id: task.organisation_id,
          contact_id: task.contact_id,
          actor_id: access.userId,
          kind: logAs,
          body: outcome,
          meta: JSON.stringify({ taskId, taskTitle: task.title, late: !!task.due_at && new Date(task.due_at) < new Date(now) }),
          occurred_at: now,
        });
        const next = await readNextStep(workspaceId, body.next, access.userId);
        if (next instanceof Response) throw new HttpError(422, 'The next step needs a title');
        if (next) {
          await insertTask(trx, { workspaceId, orgId: task.organisation_id, actorId: access.userId, ...next, contactId: task.contact_id });
          if (next.assigneeId !== access.userId) {
            const nextOwner = next.assigneeId;
            after.push(() => notify({ userId: nextOwner, actorId: access.userId, type: 'crm_task_assigned', title: `“${next.title}” for ${org.name}`, link: orgLink(workspaceId, org.id) }));
          }
        }
      } else if (body.status === 'open' && task.status !== 'open') {
        Object.assign(fields, { status: 'open', completed_at: null, completed_by: null });
        await logSystem(trx, { workspaceId, orgId: task.organisation_id, actorId: access.userId, body: `reopened “${task.title}”`, meta: { taskId } });
      } else if (body.status === 'cancelled' && task.status === 'open') {
        const reason = text(body.reason, 500);
        if (!reason) throw new HttpError(422, 'Say why it no longer needs doing');
        Object.assign(fields, { status: 'cancelled', completed_at: now, completed_by: access.userId, outcome: reason });
        await logSystem(trx, { workspaceId, orgId: task.organisation_id, actorId: access.userId, body: `dropped “${task.title}”: ${reason}`, meta: { taskId } });
      }

      if (!Object.keys(fields).length) throw new HttpError(422, 'Nothing to update');
      await trx('crm_tasks').where({ id: taskId }).update({ ...fields, updated_at: now });
      await trx('crm_organisations').where({ id: task.organisation_id }).update({ updated_at: now });
    });

  } catch (err) {
    if (err instanceof HttpError) return apiError(err.status, 'validation-error', err.message);
    throw err;
  }

  return finishUpdate(taskId, after);
}

class HttpError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

async function finishUpdate(taskId: string, after: (() => Promise<void>)[]): Promise<Response> {
  for (const f of after) await f();
  const [row] = await db('crm_tasks').where({ id: taskId });
  return Response.json({ data: (await tasksOut([row]))[0] });
}

// DELETE /crm/tasks/:taskId — whoever set it or an admin, and only while open.
export async function deleteTask(req: Request, workspaceId: string, taskId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'MEMBER');
  if (access instanceof Response) return access;
  const task = (await db('crm_tasks').where({ id: taskId, workspace_id: workspaceId }).first()) as TaskRow | undefined;
  if (!task) return apiError(404, 'crm-task-not-found', 'Task not found');
  if (task.created_by !== access.userId && !isAdmin(access)) return apiError(403, 'crm-task-forbidden', 'Only whoever set it or an admin can delete a task; drop it instead');
  if (task.status !== 'open') return apiError(422, 'validation-error', 'Finished tasks stay on the record');
  await db('crm_tasks').where({ id: taskId }).delete();
  return new Response(null, { status: 204 });
}

// ── The sweep: reminders and escalation ────────────────────────────────────

/**
 * Overdue tasks remind their owner once. Two days overdue, they go to the
 * organisation's lead and the workspace's admins, and the timeline says so.
 */
export async function sweepOverdue(): Promise<void> {
  const now = new Date();
  const overdue = (await db('crm_tasks as t')
    .join('crm_organisations as o', 'o.id', 't.organisation_id')
    .where('t.status', 'open')
    .whereNull('o.archived_at')
    .where('t.due_at', '<', now.toISOString())
    .where((w) => w.whereNull('t.overdue_notified_at').orWhere((x) => x.whereNull('t.escalated_at').where('t.due_at', '<', new Date(now.getTime() - ESCALATE_AFTER_MS).toISOString())))
    .select('t.*', 'o.name as organisation_name')
    .limit(500)) as (TaskRow & { organisation_name: string; overdue_notified_at: string | null })[];

  for (const t of overdue) {
    const link = orgLink(t.workspace_id, t.organisation_id);
    if (!t.overdue_notified_at) {
      await notify({ userId: t.assignee_id, actorId: t.created_by ?? t.assignee_id, type: 'crm_task_overdue', title: `“${t.title}” for ${t.organisation_name} is overdue`, link, key: t.id });
      await db('crm_tasks').where({ id: t.id }).update({ overdue_notified_at: now.toISOString() });
    }
    if (!t.escalated_at && t.due_at && new Date(t.due_at).getTime() < now.getTime() - ESCALATE_AFTER_MS) {
      const owner = await db('users').where({ id: t.assignee_id }).first('name', 'email');
      const ownerName = owner?.name ?? owner?.email ?? 'its owner';
      const recipients = new Set([...(await leadsOf(t.organisation_id)), ...(await adminsOf(t.workspace_id))]);
      recipients.delete(t.assignee_id);
      for (const userId of recipients) {
        await notify({
          userId,
          actorId: t.assignee_id,
          type: 'crm_task_escalated',
          title: `${ownerName} is 2+ days late on “${t.title}” for ${t.organisation_name}`,
          link,
          key: t.id,
        });
      }
      await logSystem(db, {
        workspaceId: t.workspace_id,
        orgId: t.organisation_id,
        actorId: null,
        body: `escalated: “${t.title}” is more than 2 days overdue (owner {user:${t.assignee_id}})`,
        meta: { taskId: t.id, escalated: true },
      });
      await db('crm_tasks').where({ id: t.id }).update({ escalated_at: now.toISOString() });
    }
  }
}

let sweeping: ReturnType<typeof setInterval> | null = null;
export function startCrmSweep(everyMs = 10 * 60 * 1000): void {
  if (sweeping) return;
  const run = () => void sweepOverdue().catch((err) => console.error('[crm] sweep failed', err));
  setTimeout(run, 15_000);
  sweeping = setInterval(run, everyMs);
}
