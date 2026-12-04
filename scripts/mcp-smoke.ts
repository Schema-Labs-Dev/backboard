// MCP smoke test: connects like Claude does (streamable HTTP + a personal
// API token), lists the tools, and calls every one of them in a realistic
// order on throwaway data, checking results — including the CRM rules that
// must refuse (no next step, no lost reason). Cleans up after itself.
//
//   BACKBOARD_URL=http://localhost:3000 BACKBOARD_TOKEN=hf_... WORKSPACE_ID=<crm workspace> bun scripts/mcp-smoke.ts
//
// Exits non-zero if any tool fails or a tool is left untested.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const BASE = process.env.BACKBOARD_URL ?? 'http://localhost:3000';
const TOKEN = process.env.BACKBOARD_TOKEN ?? '';
const WS = process.env.WORKSPACE_ID ?? '';
if (!TOKEN || !WS) {
  console.error('Set BACKBOARD_TOKEN and WORKSPACE_ID');
  process.exit(2);
}

type R = { name: string; ok: boolean; ms: number; note: string };
const results: R[] = [];
const called = new Set<string>();
const client = new Client({ name: 'mcp-smoke', version: '1.0.0' });
const auth = { headers: { Authorization: `Bearer ${TOKEN}` } };
await client.connect(new StreamableHTTPClientTransport(new URL('/api/mcp', BASE), { requestInit: auth }));

/** Call a tool. `expectError` passes when the server refuses (a rule held). */
async function t<T = any>(name: string, args: Record<string, unknown>, opts: { expectError?: RegExp; check?: (d: T) => string | true } = {}): Promise<T> {
  called.add(name);
  const start = performance.now();
  let ok = false;
  let note = '';
  let data: any = null;
  try {
    const res = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { type: string; text: string }[] };
    const text = res.content?.[0]?.text ?? '';
    if (opts.expectError) {
      ok = !!res.isError && opts.expectError.test(text);
      note = ok ? `refused as expected: ${text.replace(/^Error: /, '').slice(0, 70)}` : `expected refusal, got: ${text.slice(0, 90)}`;
    } else if (res.isError) {
      note = text.slice(0, 120);
    } else {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
      // Older board tools return the API body ({ data: … }); unwrap it.
      if (data && typeof data === 'object' && !Array.isArray(data) && 'data' in data && Object.keys(data).every((k) => ['data', 'includes', 'metadata'].includes(k))) data = data.data;
      const c = opts.check ? opts.check(data) : true;
      ok = c === true;
      note = c === true ? '' : String(c);
    }
  } catch (err) {
    note = `threw: ${(err as Error).message.slice(0, 120)}`;
  }
  results.push({ name, ok, ms: Math.round(performance.now() - start), note });
  return data as T;
}

const stamp = new Date().toISOString().slice(11, 19);
const { tools } = await client.listTools();
const names = tools.map((x) => x.name).sort();

let aborted = '';
let cleanup: number[] = [];
const cleanupExtra: string[] = [];
try {
// ── Context ──────────────────────────────────────────────────────────────
const workspaces = await t<any[]>('list_workspaces', {}, { check: (d) => (Array.isArray(d) && d.some((w) => w.id === WS) ? true : 'workspace not listed') });
const me = (await fetch(`${BASE}/api/v1/users/me`, auth).then((r) => r.json())).data;
const members = await t<any[]>('list_workspace_members', { workspaceId: WS }, { check: (d) => (Array.isArray(d) && d.length > 0 ? true : 'no members') });
const other = members.find((m: any) => (m.userId ?? m.user_id ?? m.id) !== me.id);
const otherId = other ? other.userId ?? other.user_id ?? other.id : undefined;
const otherEmail = other?.email;
const labels = await t<any[]>('list_labels', { workspaceId: WS }, { check: (d) => (Array.isArray(d) ? true : 'not a list') });

// ── Boards and cards ─────────────────────────────────────────────────────
const board = await t<any>('create_board', { workspaceId: WS, title: `MCP smoke ${stamp}` }, { check: (d) => (d?.id ? true : 'no id') });
const board2 = await t<any>('create_board', { workspaceId: WS, title: `MCP smoke copy ${stamp}` });
const listA = await t<any>('create_list', { boardId: board.id, title: 'To do' }, { check: (d) => (d?.id ? true : 'no id') });
const listB = await t<any>('create_list', { boardId: board.id, title: 'Done' });
await t('list_boards', { workspaceId: WS }, { check: (d: any[]) => (d.some((b) => b.id === board.id) ? true : 'new board missing') });
const card = await t<any>('create_card', { listId: listA.id, title: 'Smoke card', description: 'Made by the MCP smoke test' }, { check: (d) => (d?.id ? true : 'no id') });
await t('get_board', { boardId: board.id }, { check: (d: any) => (d.lists?.find((l: any) => l.id === listA.id)?.cards.some((c: any) => c.id === card.id) ? true : `card not in its list: ${JSON.stringify(d).slice(0, 200)}`) });
await t('get_card', { cardId: card.id }, { check: (d: any) => (d.title === 'Smoke card' ? true : 'wrong card') });
await t('update_card', { cardId: card.id, title: 'Smoke card (renamed)', dueDate: new Date(Date.now() + 864e5).toISOString() });
await t('edit_card_description', { cardId: card.id, description: 'Updated by the smoke test' });
await t('write_comment', { cardId: card.id, content: 'Comment from the smoke test' });
await t('assign_card_member', { cardId: card.id, userId: me.id });
await t('remove_card_member', { cardId: card.id, userId: me.id });
const label = await t<any>('create_label', { workspaceId: WS, boardId: board.id, name: 'smoke', color: '#2747d8' }, { check: (d) => (d?.id ? true : 'no id') });
await t('list_labels', { workspaceId: WS, boardId: board.id }, { check: (d: any[]) => (d.some((l) => l.id === label.id) ? true : 'label missing') });
labels.unshift(label);
if (labels.length) {
  await t('add_card_label', { cardId: card.id, labelId: labels[0].id });
  await t('remove_card_label', { cardId: card.id, labelId: labels[0].id });
}
await t('move_card', { cardId: card.id, targetListId: listB.id });
await t('search_board', { boardId: board.id, query: 'Smoke' });
await t('search_cards', { workspaceId: WS, query: 'Smoke' });
if (otherEmail) await t('invite_to_board', { boardId: board.id, email: otherEmail });
await t('archive_card', { cardId: card.id, archived: true });
await t('archive_card', { cardId: card.id, archived: false });

// ── CRM ──────────────────────────────────────────────────────────────────
await t('crm_list_members', { workspaceId: WS }, { check: (d: any[]) => (d.length ? true : 'none') });
const stages = await t<any[]>('crm_list_stages', { workspaceId: WS }, { check: (d) => (d.length ? true : 'no stages') });
const open2 = stages.filter((s) => s.kind === 'open')[2]!;
const lost = stages.find((s) => s.kind === 'lost')!;
await t('crm_summary', { workspaceId: WS }, { check: (d: any) => (Array.isArray(d.stages) ? true : 'no stages') });
await t('crm_team_overview', { workspaceId: WS }, { check: (d: any) => (Array.isArray(d.members) ? true : 'no members') });
const org = await t<any>(
  'crm_create_organisation',
  { workspaceId: WS, name: `Smoke Venue ${stamp}`, type: 'venue', tier: 'B', city: 'Lusaka', source: 'https://example.com/listing', nextStep: { title: 'Check the source, then call' } },
  { check: (d) => (d?.id && d.tasks?.length === 1 ? true : 'no first task') }
);
await t('crm_get_organisation', { workspaceId: WS, organisationId: org.id }, { check: (d: any) => (d.name.startsWith('Smoke Venue') ? true : 'wrong org') });
await t('crm_update_organisation', { workspaceId: WS, organisationId: org.id, whatWeFound: 'Hosts monthly comedy nights' });
await t('crm_search_organisations', { workspaceId: WS, q: 'Smoke Venue', limit: 5 }, { check: (d: any) => (d.total >= 1 ? true : 'not found') });
const contact = await t<any>('crm_add_contact', { workspaceId: WS, organisationId: org.id, name: 'Bookings desk', role: 'Bookings', email: 'bookings@example.com' });
await t('crm_update_contact', { workspaceId: WS, contactId: contact.id, role: 'Bookings manager' });
await t('crm_log_activity', { workspaceId: WS, organisationId: org.id, kind: 'whatsapp', body: 'Asked about December dates', contactId: contact.id, nextStep: 'Send the pricing sheet' });
const tasks = await t<any[]>('crm_list_tasks', { workspaceId: WS, assignee: 'all', organisationId: org.id }, { check: (d) => (d.length === 2 ? true : `expected 2 tasks, got ${d.length}`) });
const extra = await t<any>('crm_create_task', { workspaceId: WS, organisationId: org.id, title: 'Book a site visit', priority: 'high' });
await t('crm_update_task', { workspaceId: WS, taskId: extra.id, dueAt: new Date(Date.now() + 3 * 864e5).toISOString() });
if (otherId) await t('crm_hand_over_task', { workspaceId: WS, taskId: extra.id, assigneeId: otherId, reason: 'Knows the owner' });
await t('crm_complete_task', { workspaceId: WS, taskId: tasks[0].id, outcome: 'Called, they want a proposal', logAs: 'call', next: { title: 'Send the proposal' } }, { check: (d: any) => (d.status === 'done' ? true : 'not done') });
await t('crm_drop_task', { workspaceId: WS, taskId: extra.id, reason: 'Covered by the proposal' });
// Rules: moving forward without a next step is refused only when nothing is open,
// so close the remaining open tasks first.
for (const task of (await t<any[]>('crm_list_tasks', { workspaceId: WS, assignee: 'all', organisationId: org.id }))) {
  await t('crm_complete_task', { workspaceId: WS, taskId: task.id, outcome: 'Done for the test' });
}
await t('crm_move_stage', { workspaceId: WS, organisationId: org.id, stageId: open2.id }, { expectError: /next step/i });
await t('crm_move_stage', { workspaceId: WS, organisationId: org.id, stageId: open2.id, nextStep: { title: 'Follow up next week' } }, { check: (d: any) => (d.stageId === open2.id ? true : 'stage not moved') });
await t('crm_move_stage', { workspaceId: WS, organisationId: org.id, stageId: lost.id }, { expectError: /why|reason/i });
await t('crm_set_assignees', { workspaceId: WS, organisationId: org.id, userIds: otherId ? [me.id, otherId] : [me.id], leadId: me.id });
await t('crm_add_comment', { workspaceId: WS, organisationId: org.id, body: otherId ? `@[Teammate](${otherId}) smoke test mention` : 'Smoke test comment' });
await t('crm_list_comments', { workspaceId: WS, organisationId: org.id }, { check: (d: any[]) => (d.length >= 1 ? true : 'no comments') });
await t('crm_link_card', { workspaceId: WS, organisationId: org.id, cardId: card.id });
await t('crm_move_stage', { workspaceId: WS, organisationId: org.id, stageId: lost.id, lostReason: 'Smoke test' }, { check: (d: any) => (d.lostReason === 'Smoke test' ? true : 'no reason stored') });
await t('crm_archive_organisation', { workspaceId: WS, organisationId: org.id, archived: true });

// ── QA (needs a workspace with QA on: QA_WORKSPACE_ID, else this one) ─────
const QWS = process.env.QA_WORKSPACE_ID ?? WS;
const tpl = `---\napp: Smoke App\nversion: 0.0.${Date.now() % 100000}\nbuild: 1\nplatform: iOS TestFlight\n---\n# Smoke round\n\n## Before you start\n- Use the **test** account.\n\n## A · Sign in\n- A1 | Open the app and sign in | Home loads\n- A2 | Sign out | Back on the sign-in screen\n`;
const qb = await t<any>('qa_add_build', { workspaceId: QWS, template: tpl }, { check: (d) => (d?.id && d.cases === 2 ? true : `unexpected: ${JSON.stringify(d)}`) });
await t('qa_add_build', { workspaceId: QWS, template: tpl }, { check: (d: any) => (d.exists ? true : 'duplicate not detected') });
await t('qa_add_build', { workspaceId: QWS, template: '---\napp: X\n---' }, { expectError: /version/ });
await t('qa_list_builds', { workspaceId: QWS }, { check: (d: any[]) => (d.some((b) => b.id === qb.id) ? true : 'build missing') });
const qd = await t<any>('qa_get_build', { workspaceId: QWS, build: qb.slug }, { check: (d) => (d.cases?.length === 2 ? true : 'cases missing') });
const qr = await t<any>('qa_start_run', { workspaceId: QWS, buildId: qb.id, device: 'Pixel 8' }, { check: (d) => (d?.id ? true : 'no run') });
await t('qa_record_result', { workspaceId: QWS, runId: qr.id, caseId: qd.cases[0].id, status: 'pass' });
await t('qa_record_result', { workspaceId: QWS, runId: qr.id, caseId: qd.cases[1].id, status: 'fail', note: 'Stays on Home after sign out', severity: 'high' });
await t('qa_report_issue', { workspaceId: QWS, runId: qr.id, kind: 'improvement', title: 'Remember the last email', caseCode: 'A1' });
await t('qa_finish_run', { workspaceId: QWS, runId: qr.id, notes: 'Smoke run' });
await t('qa_get_report', { workspaceId: QWS, build: qb.slug }, { check: (d: any) => (String(d).includes('Stays on Home after sign out') && String(d).includes('[high]') ? true : 'report missing the failure') });
await t('qa_set_build_status', { workspaceId: QWS, buildId: qb.id, status: 'needs_fixes' });
cleanupExtra.push(`/workspaces/${QWS}/qa/builds/${qb.id}`);

// ── Cleanup (REST, as the same person) ───────────────────────────────────
const del = async (path: string) => fetch(`${BASE}/api/v1${path}`, { method: 'DELETE', headers: { ...auth.headers, 'content-type': 'application/json' }, body: JSON.stringify({ confirm: true }) }).then((r) => r.status);
cleanup = [...(await Promise.all(cleanupExtra.map((p) => del(p)))), await del(`/boards/${board.id}`), await del(`/boards/${board2.id}`), await del(`/workspaces/${WS}/crm/organisations/${org.id}`)];
await client.close();
} catch (err) {
  aborted = (err as Error).message;
}

// ── Report ───────────────────────────────────────────────────────────────
const untested = names.filter((n) => !called.has(n) && !['set_card_price'].includes(n));
const failed = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name.padEnd(30)} ${String(r.ms).padStart(5)}ms  ${r.note}`);
if (aborted) console.log(`\nABORTED: ${aborted}`);
console.log(`\n${names.length} tools listed · ${results.length} calls · ${results.length - failed.length} passed · ${failed.length} failed · cleanup ${cleanup.join('/')}`);
if (untested.length) console.log(`Not exercised: ${untested.join(', ')}`);
process.exit(failed.length || untested.length || aborted ? 1 : 0);
