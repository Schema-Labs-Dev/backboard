// CRM tools for agents (Claude, Cursor…) acting for a person. Every tool calls
// the CRM API with that person's token, so the same rules apply as in the app:
// only workspaces they belong to, the role they hold, a next step required to
// move an organisation forward, a reason to lose one, an outcome to finish a
// task, and everything attributed to them on the timeline.
//
// House rules (also in the descriptions agents read): public business contacts
// only; check an organisation's source before first contact; never message
// anyone in bulk or automatically — these tools don't send messages at all.
import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { apiCall } from '../apiClient';

type Json = Record<string, unknown>;
const ok = (data: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(data, null, 1) }] });
const fail = (msg: string) => ({ content: [{ type: 'text' as const, text: `Error: ${msg}` }], isError: true });

async function call(token: string, method: string, path: string, body?: unknown) {
  const res = await apiCall<{ data?: unknown; error?: { code?: string; message?: string } }>({ method, path: `/api/v1${path}`, body, token });
  if ('error' in res) {
    const d = res.error.data as { error?: { code?: string; message?: string } } | null;
    return fail(d?.error?.message ? `${d.error.message} (${d.error.code ?? res.error.name})` : res.error.name);
  }
  return ok((res.data as { data?: unknown })?.data ?? res.data);
}

const crm = (ws: string, rest: string) => `/workspaces/${encodeURIComponent(ws)}/crm${rest}`;
const qs = (params: Record<string, string | number | boolean | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

const ws = z.string().describe('Workspace id (from list_workspaces)');
const nextStep = z
  .object({
    title: z.string().describe('What happens next, e.g. "Send the deck"'),
    dueAt: z.string().optional().describe('ISO date-time it is due'),
    assigneeId: z.string().optional().describe('Who owns it (user id from crm_list_members); defaults to you'),
    priority: z.enum(['high', 'normal', 'low']).optional(),
  })
  .describe('A next step: a task with one owner');

const ORG_FIELDS = {
  type: z.enum(['partner', 'venue', 'event_holder', 'creator', 'sponsor', 'media', 'other']).optional(),
  segment: z.string().optional(),
  city: z.string().optional(),
  region: z.string().optional(),
  tier: z.enum(['A', 'B', 'C']).optional().describe('A = work on it this week'),
  priority: z.enum(['high', 'medium', 'low']).optional(),
  website: z.string().optional(),
  instagram: z.string().optional(),
  instagramFollowers: z.string().optional().describe('With the date counted, e.g. "12.4K (1 Dec 2026)"'),
  tiktok: z.string().optional(),
  tiktokFollowers: z.string().optional(),
  x: z.string().optional(),
  facebook: z.string().optional(),
  phone: z.string().optional().describe('Public business number only'),
  email: z.string().optional().describe('Public business email only'),
  publicContact: z.string().optional().describe('Where the public contact is shown'),
  whatWeFound: z.string().optional().describe('Research: what they do, recent events, ticket platform'),
  notes: z.string().optional(),
  source: z.string().optional().describe('Source URL or where they were found; always keep it'),
};

export function registerCrmTools(server: McpServer, token: string): void {
  const tool = (name: string, description: string, inputSchema: z.ZodRawShape, run: (a: Json) => Promise<ReturnType<typeof ok> | ReturnType<typeof fail>>) =>
    server.registerTool(name, { description, inputSchema }, (args) => run(args as Json));

  // ── Context ────────────────────────────────────────────────────────────
  tool('list_workspaces', 'List the workspaces you belong to, with their type and which sections (like the CRM) are on.', {}, async () => call(token, 'GET', '/workspaces'));
  tool('crm_list_members', 'People in a workspace who can own organisations and tasks (user ids for assigneeId/leadId).', { workspaceId: ws }, async (a) =>
    call(token, 'GET', crm(String(a.workspaceId), '/members'))
  );
  tool('crm_list_stages', 'Pipeline stages in order, with kind (open/won/lost), days before an organisation goes stale, and whether moving there needs a next step.', { workspaceId: ws }, async (a) =>
    call(token, 'GET', crm(String(a.workspaceId), '/stages'))
  );
  tool('crm_summary', 'Pipeline counts by stage and type, overdue tasks, your open tasks, and this week\'s logged activity and stage moves.', { workspaceId: ws }, async (a) =>
    call(token, 'GET', crm(String(a.workspaceId), '/summary'))
  );
  tool('crm_team_overview', 'Per person: organisations they lead, open/overdue tasks, done this week, on-time rate; plus organisations that need attention (overdue, no lead, going stale, no next step).', { workspaceId: ws }, async (a) =>
    call(token, 'GET', crm(String(a.workspaceId), '/team'))
  );

  // ── Organisations ──────────────────────────────────────────────────────
  tool(
    'crm_search_organisations',
    'Find organisations (partners, venues, event holders, creators…). Filters take comma-separated lists. Each result includes assignees, next step date, last contact and health flags. Paginate with limit/offset.',
    {
      workspaceId: ws,
      q: z.string().optional().describe('Name, city, segment or Instagram contains'),
      stageId: z.string().optional(),
      type: z.string().optional().describe('e.g. "venue,event_holder"'),
      tier: z.string().optional().describe('e.g. "A" or "A,B" or "none"'),
      priority: z.string().optional(),
      city: z.string().optional(),
      assignee: z.string().optional().describe('"me", "none" or user ids'),
      health: z.string().optional().describe('Any of: overdue, stale, no_next_step, no_lead'),
      archived: z.boolean().optional(),
      limit: z.number().int().min(1).max(100).optional().describe('Default 25'),
      offset: z.number().int().min(0).optional(),
    },
    async (a) => {
      const res = await call(token, 'GET', crm(String(a.workspaceId), `/organisations${qs({ q: a.q as string, stageId: a.stageId as string, type: a.type as string, tier: a.tier as string, priority: a.priority as string, city: a.city as string, assignee: a.assignee as string, health: a.health as string, archived: a.archived ? 1 : undefined })}`));
      if ('isError' in res) return res;
      const all = JSON.parse(res.content[0]!.text) as unknown[];
      const offset = Number(a.offset ?? 0);
      const limit = Number(a.limit ?? 25);
      return ok({ total: all.length, offset, data: all.slice(offset, offset + limit) });
    }
  );
  tool('crm_get_organisation', 'Everything about one organisation: details, research, assignees and lead, contacts, open and recent tasks, the timeline, linked cards, health.', { workspaceId: ws, organisationId: z.string() }, async (a) =>
    call(token, 'GET', crm(String(a.workspaceId), `/organisations/${a.organisationId}`))
  );
  tool(
    'crm_create_organisation',
    'Add an organisation. Keep the source. Contacts must be public business details. Optionally plan the first next step.',
    { workspaceId: ws, name: z.string(), stageId: z.string().optional(), assigneeIds: z.array(z.string()).optional().describe('First is the lead; defaults to you'), nextStep: nextStep.optional(), ...ORG_FIELDS },
    async (a) => {
      const { workspaceId, ...body } = a;
      return call(token, 'POST', crm(String(workspaceId), '/organisations'), body);
    }
  );
  tool('crm_update_organisation', 'Change an organisation\'s details or research. To move stage use crm_move_stage.', { workspaceId: ws, organisationId: z.string(), name: z.string().optional(), ...ORG_FIELDS }, async (a) => {
    const { workspaceId, organisationId, ...body } = a;
    return call(token, 'PATCH', crm(String(workspaceId), `/organisations/${organisationId}`), body);
  });
  tool(
    'crm_move_stage',
    'Move an organisation to another stage. Open stages need a next step unless one is already open; lost stages need a reason. The move is recorded with you as the actor.',
    { workspaceId: ws, organisationId: z.string(), stageId: z.string(), nextStep: nextStep.optional(), lostReason: z.string().optional() },
    async (a) => call(token, 'PATCH', crm(String(a.workspaceId), `/organisations/${a.organisationId}`), { stageId: a.stageId, nextStep: a.nextStep, lostReason: a.lostReason })
  );
  tool('crm_archive_organisation', 'Archive (or restore) an organisation. Archived ones leave the pipeline but keep their history.', { workspaceId: ws, organisationId: z.string(), archived: z.boolean().default(true) }, async (a) =>
    call(token, 'PATCH', crm(String(a.workspaceId), `/organisations/${a.organisationId}`), { archived: a.archived })
  );
  tool('crm_set_assignees', 'Set who looks after an organisation and who leads it. Everyone added is notified; the change is logged.', { workspaceId: ws, organisationId: z.string(), userIds: z.array(z.string()), leadId: z.string().optional() }, async (a) =>
    call(token, 'PUT', crm(String(a.workspaceId), `/organisations/${a.organisationId}/assignees`), { userIds: a.userIds, leadId: a.leadId })
  );

  // ── Contacts ───────────────────────────────────────────────────────────
  const contactFields = { name: z.string().optional(), role: z.string().optional(), phone: z.string().optional(), whatsapp: z.string().optional(), email: z.string().optional(), instagram: z.string().optional(), notes: z.string().optional(), isPrimary: z.boolean().optional() };
  tool('crm_add_contact', 'Add a person at an organisation. Public business details only.', { workspaceId: ws, organisationId: z.string(), ...contactFields, name: z.string() }, async (a) => {
    const { workspaceId, organisationId, ...body } = a;
    return call(token, 'POST', crm(String(workspaceId), `/organisations/${organisationId}/contacts`), body);
  });
  tool('crm_update_contact', 'Change a contact\'s details.', { workspaceId: ws, contactId: z.string(), ...contactFields }, async (a) => {
    const { workspaceId, contactId, ...body } = a;
    return call(token, 'PATCH', crm(String(workspaceId), `/contacts/${contactId}`), body);
  });

  // ── Activity ───────────────────────────────────────────────────────────
  tool(
    'crm_log_activity',
    'Log something that happened with an organisation (a call, WhatsApp, meeting, email, visit or note), optionally with a next step (creates a task). Logging does not send anything to anyone.',
    {
      workspaceId: ws,
      organisationId: z.string(),
      kind: z.enum(['call', 'whatsapp', 'meeting', 'email', 'visit', 'note']),
      body: z.string().describe('What happened'),
      contactId: z.string().optional(),
      occurredAt: z.string().optional().describe('ISO date-time; defaults to now'),
      nextStep: z.string().optional(),
      dueAt: z.string().optional(),
      ownerId: z.string().optional().describe('Owner of the next step; defaults to you'),
    },
    async (a) => {
      const { workspaceId, organisationId, ...body } = a;
      return call(token, 'POST', crm(String(workspaceId), `/organisations/${organisationId}/activities`), body);
    }
  );

  // ── Tasks ──────────────────────────────────────────────────────────────
  tool(
    'crm_list_tasks',
    'Tasks (next steps), overdue first. Each has one owner, a due date, priority, and whether it was escalated.',
    { workspaceId: ws, assignee: z.string().optional().describe('"me" (default), "all", or a user id'), status: z.enum(['open', 'done', 'all']).optional(), organisationId: z.string().optional() },
    async (a) => call(token, 'GET', crm(String(a.workspaceId), `/tasks${qs({ assignee: (a.assignee as string) ?? 'me', status: (a.status as string) ?? 'open', organisationId: a.organisationId as string })}`))
  );
  tool('crm_create_task', 'Plan a next step on an organisation. The owner is notified if it isn\'t you.', { workspaceId: ws, organisationId: z.string(), ...nextStep.shape, notes: z.string().optional(), contactId: z.string().optional() }, async (a) => {
    const { workspaceId, organisationId, ...body } = a;
    return call(token, 'POST', crm(String(workspaceId), `/organisations/${organisationId}/tasks`), body);
  });
  tool(
    'crm_complete_task',
    'Finish a task. An outcome (what happened) is required and goes on the timeline; plan the next step in the same call when there is one.',
    { workspaceId: ws, taskId: z.string(), outcome: z.string(), logAs: z.enum(['call', 'whatsapp', 'meeting', 'email', 'visit', 'note']).optional(), next: nextStep.optional() },
    async (a) => call(token, 'PATCH', crm(String(a.workspaceId), `/tasks/${a.taskId}`), { status: 'done', outcome: a.outcome, logAs: a.logAs, next: a.next })
  );
  tool('crm_hand_over_task', 'Give a task to someone else, with a reason. Both people are notified and the hand-over is logged.', { workspaceId: ws, taskId: z.string(), assigneeId: z.string(), reason: z.string().optional() }, async (a) =>
    call(token, 'PATCH', crm(String(a.workspaceId), `/tasks/${a.taskId}`), { assigneeId: a.assigneeId, reason: a.reason })
  );
  tool('crm_update_task', 'Change a task\'s title, due date, priority or notes. A new due date resets its reminders.', { workspaceId: ws, taskId: z.string(), title: z.string().optional(), dueAt: z.string().nullable().optional(), priority: z.enum(['high', 'normal', 'low']).optional(), notes: z.string().optional() }, async (a) => {
    const { workspaceId, taskId, ...body } = a;
    return call(token, 'PATCH', crm(String(workspaceId), `/tasks/${taskId}`), body);
  });
  tool('crm_drop_task', 'Drop a task that no longer needs doing. A reason is required; it stays on the record.', { workspaceId: ws, taskId: z.string(), reason: z.string() }, async (a) =>
    call(token, 'PATCH', crm(String(a.workspaceId), `/tasks/${a.taskId}`), { status: 'cancelled', reason: a.reason })
  );

  // ── Discussion ─────────────────────────────────────────────────────────
  tool('crm_list_comments', 'The team\'s discussion about an organisation.', { workspaceId: ws, organisationId: z.string() }, async (a) => call(token, 'GET', crm(String(a.workspaceId), `/organisations/${a.organisationId}/comments`)));
  tool(
    'crm_add_comment',
    'Add to the team\'s discussion on an organisation. Mention a teammate with @[Name](userId); they are notified.',
    { workspaceId: ws, organisationId: z.string(), body: z.string() },
    async (a) => call(token, 'POST', crm(String(a.workspaceId), `/organisations/${a.organisationId}/comments`), { body: a.body })
  );

  // ── Boards ↔ CRM ───────────────────────────────────────────────────────
  tool('crm_link_card', 'Link a board card (work for this organisation) to an organisation.', { workspaceId: ws, organisationId: z.string(), cardId: z.string() }, async (a) =>
    call(token, 'POST', crm(String(a.workspaceId), `/organisations/${a.organisationId}/cards`), { cardId: a.cardId })
  );
}
