// GET /api/v1/workspaces/:id/overview — the Overview page for any workspace:
// what's on you, what's due, what's late, what got finished, how each board
// is moving, who carries what, and what just happened. (Sales workspaces add
// the CRM on top of this; engineering ones add QA.)
//
// "Finished" means a card in a done-style list (Done, Shipped, Posted…) or
// one marked complete. Private boards only count for people on them, and for
// workspace admins.
import { db } from '../../../common/db';
import { authenticate, type AuthenticatedRequest } from '../../auth/middlewares/authentication';
import { requireWorkspaceMembership, type WorkspaceScopedRequest } from '../../../middlewares/permissionManager';
import { readModules } from '../common/types';
import { buildSlug } from '../../qa/lib/report';

const DONE_LIST = /\b(done|shipped|posted|joined|released|complete|completed|closed|won|settled)\b/i;
const DAY = 864e5;
const ms = (v: string | Date | null | undefined) => (v ? new Date(v).getTime() : NaN);

type CardRow = { id: string; title: string; list_id: string; due_date: Date | null; due_complete: boolean | null; updated_at: Date; created_at: Date; short_id: string | null };

export async function handleWorkspaceOverview(req: Request, workspaceId: string): Promise<Response> {
  const authError = await authenticate(req as AuthenticatedRequest);
  if (authError) return authError;
  const scoped = req as WorkspaceScopedRequest;
  const membershipError = await requireWorkspaceMembership(scoped, workspaceId);
  if (membershipError) return membershipError;
  const me = (req as AuthenticatedRequest).currentUser!.id;
  const isAdmin = scoped.callerRole === 'ADMIN' || scoped.callerRole === 'OWNER';

  const workspace = await db('workspaces').where({ id: workspaceId }).first('type', 'modules');
  const modules = readModules(workspace?.type, workspace?.modules);

  // Boards this person can see.
  const allBoards = await db('boards').where({ workspace_id: workspaceId }).whereNot('state', 'ARCHIVED').select('id', 'title', 'visibility', 'short_id', 'background');
  const onBoards = new Set(
    (await db('board_members').whereIn('board_id', allBoards.map((b) => b.id)).where({ user_id: me }).select('board_id')).map((r: { board_id: string }) => r.board_id)
  );
  const boards = allBoards.filter((b) => b.visibility !== 'PRIVATE' || isAdmin || onBoards.has(b.id));
  const boardIds = boards.map((b) => b.id);

  const lists = await db('lists').whereIn('board_id', boardIds).where({ archived: false }).select('id', 'board_id', 'title', 'position').orderBy('position');
  const listById = new Map(lists.map((l) => [l.id, l]));
  const cards: CardRow[] = lists.length
    ? await db('cards').whereIn('list_id', lists.map((l) => l.id)).where({ archived: false }).whereNot('is_template', true).select('id', 'title', 'list_id', 'due_date', 'due_complete', 'updated_at', 'created_at', 'short_id')
    : [];
  const members = cards.length ? await db('card_members').whereIn('card_id', cards.map((c) => c.id)).select('card_id', 'user_id') : [];
  const membersOf = new Map<string, string[]>();
  for (const m of members as { card_id: string; user_id: string }[]) membersOf.set(m.card_id, [...(membersOf.get(m.card_id) ?? []), m.user_id]);

  const now = Date.now();
  const weekAgo = now - 7 * DAY;
  const weekAhead = now + 7 * DAY;
  const isDone = (c: CardRow) => !!c.due_complete || DONE_LIST.test(listById.get(c.list_id)?.title ?? '');
  const open = cards.filter((c) => !isDone(c));
  const overdue = open.filter((c) => ms(c.due_date) < now);
  const dueSoon = open.filter((c) => ms(c.due_date) >= now && ms(c.due_date) <= weekAhead);
  const mine = open.filter((c) => membersOf.get(c.id)?.includes(me));
  const finishedThisWeek = cards.filter((c) => isDone(c) && ms(c.updated_at) >= weekAgo);
  const createdThisWeek = cards.filter((c) => ms(c.created_at) >= weekAgo);

  const boardOf = (c: CardRow) => {
    const b = boards.find((x) => x.id === listById.get(c.list_id)?.board_id);
    return b ? { id: b.id, title: b.title, shortId: b.short_id } : null;
  };
  const cardOut = (c: CardRow) => ({
    id: c.id,
    shortId: c.short_id,
    title: c.title,
    dueAt: c.due_date,
    list: listById.get(c.list_id)?.title ?? '',
    board: boardOf(c),
    memberIds: membersOf.get(c.id) ?? [],
  });
  const byDue = (a: CardRow, b: CardRow) => (ms(a.due_date) || Infinity) - (ms(b.due_date) || Infinity);

  // Each board: cards per list (in order), how much is finished, what's late.
  const boardRows = boards.map((b) => {
    const bl = lists.filter((l) => l.board_id === b.id);
    const bc = cards.filter((c) => listById.get(c.list_id)?.board_id === b.id);
    return {
      id: b.id,
      shortId: b.short_id,
      title: b.title,
      cards: bc.length,
      done: bc.filter(isDone).length,
      overdue: bc.filter((c) => !isDone(c) && ms(c.due_date) < now).length,
      lists: bl.map((l) => ({ title: l.title, count: bc.filter((c) => c.list_id === l.id).length, done: DONE_LIST.test(l.title) })),
    };
  });

  // People: who carries the open work.
  const people = await db('memberships as m').join('users as u', 'u.id', 'm.user_id').where('m.workspace_id', workspaceId).select('u.id', 'u.name', 'u.email', 'u.avatar_url', 'm.role');
  const peopleRows = people
    .map((p: { id: string; name: string | null; email: string; avatar_url: string | null; role: string }) => {
      const theirs = open.filter((c) => membersOf.get(c.id)?.includes(p.id));
      return {
        id: p.id,
        name: p.name ?? p.email,
        avatarUrl: p.avatar_url,
        role: p.role,
        open: theirs.length,
        overdue: theirs.filter((c) => ms(c.due_date) < now).length,
        finished: finishedThisWeek.filter((c) => membersOf.get(c.id)?.includes(p.id)).length,
      };
    })
    .sort((a, b) => b.open - a.open || b.finished - a.finished);

  // Recent activity across these boards.
  const recent = boardIds.length
    ? await db('activities as a')
        .leftJoin('users as u', 'u.id', 'a.actor_id')
        .whereIn('a.board_id', boardIds)
        .whereIn('a.action', ['card_created', 'card_moved', 'comment_added', 'card_archived', 'attachment_added'])
        .orderBy('a.created_at', 'desc')
        .limit(12)
        .select('a.id', 'a.action', 'a.entity_id', 'a.board_id', 'a.payload', 'a.created_at', 'u.name as actor_name', 'u.email as actor_email')
    : [];
  const cardTitle = new Map(cards.map((c) => [c.id, c.title]));
  const activity = recent.map((r: { id: string; action: string; entity_id: string; board_id: string; payload: unknown; created_at: Date; actor_name: string | null; actor_email: string | null }) => {
    const p = (typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload) as Record<string, unknown> | null;
    return {
      id: r.id,
      action: r.action,
      at: r.created_at,
      actor: r.actor_name ?? r.actor_email ?? 'Someone',
      card: cardTitle.get(r.entity_id) ?? (typeof p?.['title'] === 'string' ? (p['title'] as string) : typeof p?.['cardTitle'] === 'string' ? (p['cardTitle'] as string) : null),
      cardId: cardTitle.has(r.entity_id) ? r.entity_id : null,
      board: boards.find((b) => b.id === r.board_id)?.title ?? null,
      boardShortId: boards.find((b) => b.id === r.board_id)?.short_id ?? null,
      toList: typeof p?.['toListTitle'] === 'string' ? (p['toListTitle'] as string) : null,
    };
  });

  // QA, when the workspace tests builds.
  let qa: { status: string; count: number }[] | null = null;
  let latestBuild: Record<string, unknown> | null = null;
  if (modules.qa) {
    const rows = await db('qa_builds').where({ workspace_id: workspaceId }).groupBy('status').select('status').count('* as n');
    qa = (rows as unknown as { status: string; n: string }[]).map((r) => ({ status: r.status, count: Number(r.n) }));
    const b = await db('qa_builds').where({ workspace_id: workspaceId }).orderBy('created_at', 'desc').first('id', 'app', 'version', 'build_number', 'status', 'platform');
    if (b) {
      const caseCount = Number((await db('qa_cases').where({ build_id: b.id }).count('* as n').first())?.n ?? 0);
      const res = await db('qa_results as r').join('qa_runs as run', 'run.id', 'r.run_id').where('run.build_id', b.id).groupBy('r.status').select('r.status').count('* as n');
      latestBuild = { ...b, slug: buildSlug(b), caseCount, results: Object.fromEntries((res as unknown as { status: string; n: string }[]).map((x) => [x.status, Number(x.n)])) };
    }
  }

  return Response.json({
    data: {
      modules,
      totals: {
        open: open.length,
        mine: mine.length,
        overdue: overdue.length,
        dueSoon: dueSoon.length,
        finishedThisWeek: finishedThisWeek.length,
        createdThisWeek: createdThisWeek.length,
      },
      mine: mine.sort(byDue).slice(0, 8).map(cardOut),
      dueSoon: [...overdue.sort(byDue), ...dueSoon.sort(byDue)].slice(0, 8).map((c) => ({ ...cardOut(c), late: ms(c.due_date) < now })),
      boards: boardRows,
      people: peopleRows,
      activity,
      qa,
      latestBuild,
    },
  });
}
