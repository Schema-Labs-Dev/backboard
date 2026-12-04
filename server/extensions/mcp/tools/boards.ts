// Board tools that let an agent find its way around (list boards, read a
// board with its lists and cards) and change cards fully (title, dates,
// people, labels, archive). Like every tool, they call the API as the person
// whose token it is, so board permissions and guest limits apply.
import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { apiCall } from '../apiClient';

type Json = Record<string, unknown>;
const ok = (data: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(data, null, 1) }] });
const fail = (msg: string) => ({ content: [{ type: 'text' as const, text: `Error: ${msg}` }], isError: true });

async function get(token: string, method: string, path: string, body?: unknown): Promise<{ ok: true; data: unknown; raw: unknown } | { ok: false; msg: string }> {
  const res = await apiCall<Json>({ method, path: `/api/v1${path}`, body, token });
  if ('error' in res) {
    const d = res.error.data as { error?: { code?: string; message?: string } } | null;
    return { ok: false, msg: d?.error?.message ? `${d.error.message} (${d.error.code ?? res.error.name})` : res.error.name };
  }
  const raw = res.data;
  return { ok: true, data: (raw as { data?: unknown })?.data ?? raw, raw };
}
const reply = (r: Awaited<ReturnType<typeof get>>) => (r.ok ? ok(r.data) : fail(r.msg));

export function registerBoardTools(server: McpServer, token: string): void {
  const tool = (name: string, description: string, inputSchema: z.ZodRawShape, run: (a: Json) => Promise<ReturnType<typeof ok> | ReturnType<typeof fail>>) =>
    server.registerTool(name, { description, inputSchema }, (args) => run(args as Json));

  tool('list_workspace_members', 'People in a workspace with their role (user ids for assigning cards).', { workspaceId: z.string() }, async (a) => reply(await get(token, 'GET', `/workspaces/${a.workspaceId}/members`)));

  tool('list_boards', 'Boards in a workspace: id, title, starred, archived.', { workspaceId: z.string(), includeArchived: z.boolean().optional() }, async (a) => {
    const r = await get(token, 'GET', `/workspaces/${a.workspaceId}/boards`);
    if (!r.ok) return fail(r.msg);
    const boards = (Array.isArray(r.data) ? r.data : []) as Json[];
    return ok(
      boards
        .filter((b) => a.includeArchived || b.state !== 'ARCHIVED')
        .map((b) => ({ id: b.id, shortId: b.short_id ?? b.shortId, title: b.title, starred: b.isStarred ?? false, archived: b.state === 'ARCHIVED' }))
    );
  });

  tool('get_board', 'A board with its lists in order and the cards in each (id, title, due date, members, labels). Use list ids for create_card and move_card.', { boardId: z.string(), cardsPerList: z.number().int().min(1).max(200).optional() }, async (a) => {
    const r = await get(token, 'GET', `/boards/${a.boardId}?initialCardsPerList=${Number(a.cardsPerList ?? 50)}`);
    if (!r.ok) return fail(r.msg);
    const board = r.data as Json;
    const inc = ((r.raw as { includes?: Json }).includes ?? {}) as { lists?: Json[]; cards?: Json[] };
    const lists = [...(inc.lists ?? [])].filter((l) => !l.archived).sort((x, y) => String(x.position).localeCompare(String(y.position), undefined, { numeric: true }));
    const cards = (inc.cards ?? []).filter((c) => !c.archived);
    return ok({
      id: board.id,
      title: board.title,
      lists: lists.map((l) => ({
        id: l.id,
        title: l.title,
        cards: cards
          .filter((c) => c.list_id === l.id)
          .map((c) => ({ id: c.id, shortId: c.short_id, title: c.title, dueDate: c.due_date ?? null, members: c.members ?? [], labels: c.labels ?? [] })),
      })),
    });
  });

  tool(
    'update_card',
    'Change a card\'s title, due date or start date (ISO strings; null clears a date). For the description use edit_description.',
    { cardId: z.string(), title: z.string().optional(), dueDate: z.string().nullable().optional(), startDate: z.string().nullable().optional() },
    async (a) => {
      const body: Json = {};
      if (a.title !== undefined) body.title = a.title;
      if (a.dueDate !== undefined) body.due_date = a.dueDate;
      if (a.startDate !== undefined) body.start_date = a.startDate;
      if (!Object.keys(body).length) return fail('Nothing to change');
      return reply(await get(token, 'PATCH', `/cards/${a.cardId}`, body));
    }
  );

  tool('assign_card_member', 'Add a workspace member to a card.', { cardId: z.string(), userId: z.string() }, async (a) => reply(await get(token, 'POST', `/cards/${a.cardId}/members`, { userId: a.userId })));
  tool('remove_card_member', 'Remove a member from a card.', { cardId: z.string(), userId: z.string() }, async (a) => reply(await get(token, 'DELETE', `/cards/${a.cardId}/members/${a.userId}`)));

  tool('list_labels', 'Labels in a workspace, or on one board when boardId is given (ids for add_card_label).', { workspaceId: z.string(), boardId: z.string().optional() }, async (a) =>
    reply(await get(token, 'GET', `/workspaces/${a.workspaceId}/labels${a.boardId ? `?boardId=${a.boardId}` : ''}`))
  );
  tool('create_label', 'Create a label on a board.', { workspaceId: z.string(), boardId: z.string(), name: z.string(), color: z.string().describe('Hex colour, e.g. #2747d8') }, async (a) =>
    reply(await get(token, 'POST', `/workspaces/${a.workspaceId}/labels`, { boardId: a.boardId, name: a.name, color: a.color }))
  );
  tool('add_card_label', 'Put a label on a card.', { cardId: z.string(), labelId: z.string() }, async (a) => reply(await get(token, 'POST', `/cards/${a.cardId}/labels`, { labelId: a.labelId })));
  tool('remove_card_label', 'Take a label off a card.', { cardId: z.string(), labelId: z.string() }, async (a) => reply(await get(token, 'DELETE', `/cards/${a.cardId}/labels/${a.labelId}`)));

  tool('archive_card', 'Archive a card (or restore it with archived=false). Archived cards keep their history and can be restored.', { cardId: z.string(), archived: z.boolean().default(true) }, async (a) => {
    // The API toggles, so read first and only toggle when the state differs.
    const cur = await get(token, 'GET', `/cards/${a.cardId}`);
    if (!cur.ok) return fail(cur.msg);
    const isArchived = Boolean((cur.data as Json).archived);
    if (isArchived === a.archived) return ok({ id: a.cardId, archived: isArchived, unchanged: true });
    return reply(await get(token, 'PATCH', `/cards/${a.cardId}/archive`, {}));
  });
}
