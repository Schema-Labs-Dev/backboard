// How each organisation is doing, and how each person is doing.
//
// An organisation in an open stage needs a lead and a next step. It's
// "stale" when nobody has been in touch for longer than its stage allows
// (rot_days), and "overdue" when a task on it is late. The team view counts,
// per person, what they own, what's late, and whether they finish on time.
import { db } from '../../common/db';
import { ensureStages, guard, people } from './common';

const LOGGED = ['call', 'whatsapp', 'email', 'meeting', 'visit', 'note'];

const ms = (v: string | Date) => new Date(v).getTime();

export type Health = { flags: ('no_lead' | 'no_next_step' | 'stale' | 'overdue')[]; lastTouchAt: string | null; nextTaskAt: string | null; openTasks: number; overdueTasks: number; daysInStage: number | null };

/** Health for the given organisations (all in one workspace). */
export async function healthFor(workspaceId: string, orgs: { id: string; stage_id: string | null; stage_changed_at: string | null; created_at: string }[]): Promise<Map<string, Health>> {
  const out = new Map<string, Health>();
  if (!orgs.length) return out;
  const ids = orgs.map((o) => o.id);
  const now = new Date().toISOString();
  const [stages, leads, touch, open, overdue] = await Promise.all([
    ensureStages(workspaceId),
    db('crm_assignees').whereIn('organisation_id', ids).where({ is_lead: true }).select('organisation_id'),
    db('crm_activities').whereIn('organisation_id', ids).whereIn('kind', LOGGED).groupBy('organisation_id').select('organisation_id').max('occurred_at as at'),
    db('crm_tasks').whereIn('organisation_id', ids).where({ status: 'open' }).groupBy('organisation_id').select('organisation_id').count('* as n').min('due_at as next'),
    db('crm_tasks').whereIn('organisation_id', ids).where({ status: 'open' }).where('due_at', '<', now).groupBy('organisation_id').select('organisation_id').count('* as n'),
  ]);
  const stageById = new Map(stages.map((s) => [s.id, s as typeof s & { rot_days?: number | null }]));
  const hasLead = new Set(leads.map((r: { organisation_id: string }) => r.organisation_id));
  const lastTouch = new Map((touch as unknown as { organisation_id: string; at: string }[]).map((r) => [r.organisation_id, r.at]));
  const openBy = new Map((open as unknown as { organisation_id: string; n: string; next: string | null }[]).map((r) => [r.organisation_id, { n: Number(r.n), next: r.next }]));
  const lateBy = new Map((overdue as unknown as { organisation_id: string; n: string }[]).map((r) => [r.organisation_id, Number(r.n)]));

  for (const o of orgs) {
    const stage = o.stage_id ? stageById.get(o.stage_id) : undefined;
    const isOpen = !stage || stage.kind === 'open';
    const flags: Health['flags'] = [];
    const openT = openBy.get(o.id);
    const late = lateBy.get(o.id) ?? 0;
    const touched = lastTouch.get(o.id) ?? null;
    if (isOpen) {
      if (!hasLead.has(o.id)) flags.push('no_lead');
      if (!openT?.n) flags.push('no_next_step');
      const rot = stage?.rot_days ?? null;
      const since = new Date(touched ?? o.stage_changed_at ?? o.created_at).getTime();
      if (rot && Date.now() - since > rot * 864e5) flags.push('stale');
    }
    if (late) flags.push('overdue');
    out.set(o.id, {
      flags,
      lastTouchAt: touched,
      nextTaskAt: openT?.next ?? null,
      openTasks: openT?.n ?? 0,
      overdueTasks: late,
      daysInStage: o.stage_changed_at ? Math.floor((Date.now() - new Date(o.stage_changed_at).getTime()) / 864e5) : null,
    });
  }
  return out;
}

// GET /crm/team — per person: what they own, what's late, how they finish.
export async function team(req: Request, workspaceId: string): Promise<Response> {
  const access = await guard(req, workspaceId, 'VIEWER');
  if (access instanceof Response) return access;
  const now = new Date();
  const weekAhead = new Date(now.getTime() + 7 * 864e5).toISOString();
  const weekAgo = new Date(now.getTime() - 7 * 864e5).toISOString();
  const monthAgo = new Date(now.getTime() - 30 * 864e5).toISOString();

  const members = await db('memberships').where({ workspace_id: workspaceId }).whereNot('role', 'GUEST').select('user_id', 'role');
  const userIds = members.map((m: { user_id: string }) => m.user_id);
  const stages = await ensureStages(workspaceId);
  const openStageIds = stages.filter((s) => s.kind === 'open').map((s) => s.id);

  const orgs = await db('crm_organisations').where({ workspace_id: workspaceId }).whereNull('archived_at').whereIn('stage_id', openStageIds).select('id', 'name', 'stage_id', 'stage_changed_at', 'created_at');
  const health = await healthFor(workspaceId, orgs);
  const leads = await db('crm_assignees').whereIn('organisation_id', orgs.map((o: { id: string }) => o.id)).where({ is_lead: true }).select('organisation_id', 'user_id');
  const leadOf = new Map(leads.map((l: { organisation_id: string; user_id: string }) => [l.organisation_id, l.user_id]));

  const [openTasks, doneRecent, logged] = await Promise.all([
    db('crm_tasks').where({ workspace_id: workspaceId, status: 'open' }).select('assignee_id', 'due_at'),
    db('crm_tasks').where({ workspace_id: workspaceId, status: 'done' }).where('completed_at', '>=', monthAgo).select('assignee_id', 'completed_by', 'due_at', 'completed_at'),
    db('crm_activities').where({ workspace_id: workspaceId }).whereIn('kind', LOGGED).where('occurred_at', '>=', weekAgo).groupBy('actor_id').select('actor_id').count('* as n').max('occurred_at as last'),
  ]);
  const lastEver = await db('crm_activities').where({ workspace_id: workspaceId }).whereIn('kind', LOGGED).whereIn('actor_id', userIds).groupBy('actor_id').select('actor_id').max('occurred_at as last');
  const who = await people(userIds);

  const rows = members.map((m: { user_id: string; role: string }) => {
    const mine = openTasks.filter((t: { assignee_id: string }) => t.assignee_id === m.user_id);
    // Postgres hands back Dates, not strings: compare times, never Date against ISO text.
    const late = mine.filter((t: { due_at: string | Date | null }) => t.due_at && ms(t.due_at) < now.getTime()).length;
    const dueSoon = mine.filter((t: { due_at: string | Date | null }) => t.due_at && ms(t.due_at) >= now.getTime() && ms(t.due_at) <= ms(weekAhead)).length;
    const done = doneRecent.filter((t: { assignee_id: string }) => t.assignee_id === m.user_id);
    const withDue = done.filter((t: { due_at: string | null }) => t.due_at);
    const onTime = withDue.filter((t: { due_at: string | Date; completed_at: string | Date }) => ms(t.completed_at) <= ms(t.due_at)).length;
    const ledOrgs = orgs.filter((o: { id: string }) => leadOf.get(o.id) === m.user_id);
    const stale = ledOrgs.filter((o: { id: string }) => health.get(o.id)?.flags.includes('stale')).length;
    const noNext = ledOrgs.filter((o: { id: string }) => health.get(o.id)?.flags.includes('no_next_step')).length;
    const l = (logged as unknown as { actor_id: string; n: string }[]).find((x) => x.actor_id === m.user_id);
    const le = (lastEver as unknown as { actor_id: string; last: string }[]).find((x) => x.actor_id === m.user_id);
    return {
      person: who.get(m.user_id) ?? null,
      role: m.role,
      leads: ledOrgs.length,
      openTasks: mine.length,
      overdue: late,
      dueThisWeek: dueSoon,
      doneLast7: done.filter((t: { completed_at: string | Date }) => ms(t.completed_at) >= ms(weekAgo)).length,
      onTimeRate: withDue.length ? Math.round((onTime / withDue.length) * 100) : null,
      loggedLast7: Number(l?.n ?? 0),
      lastLoggedAt: le?.last ?? null,
      staleOrgs: stale,
      noNextStep: noNext,
    };
  });
  rows.sort((a, b) => b.overdue - a.overdue || b.staleOrgs - a.staleOrgs || b.openTasks - a.openTasks);

  // What needs someone's attention, worst first.
  const weight = { overdue: 4, no_lead: 3, stale: 2, no_next_step: 1 } as const;
  const attention = orgs
    .map((o: { id: string; name: string; stage_id: string | null }) => ({ o, h: health.get(o.id)! }))
    .filter((x) => x.h.flags.length)
    .sort((a, b) => b.h.flags.reduce((n, f) => n + weight[f], 0) - a.h.flags.reduce((n, f) => n + weight[f], 0))
    .slice(0, 60)
    .map(({ o, h }) => ({ id: o.id, name: o.name, stageId: o.stage_id, lead: leadOf.get(o.id) ? who.get(leadOf.get(o.id)!) ?? null : null, ...h }));

  return Response.json({ data: { members: rows, attention } });
}
