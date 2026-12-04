// Home: what needs me today, what needs the team's attention, how the
// pipeline stands, and where everyone's work lives. Quick actions up top.
import { useEffect, useMemo, useState } from 'react';
import { apiClient } from '~/common/api/client';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRightIcon,
  BeakerIcon,
  BuildingStorefrontIcon,
  UserIcon,
  CalendarDaysIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  FunnelIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  RectangleStackIcon,
} from '@heroicons/react/24/outline';
import { Avatar } from '~/common/components/ui';
import { cn } from '~/common/utils/cn';
import { useAppDispatch } from '~/hooks/useAppDispatch';
import { useAppSelector } from '~/hooks/useAppSelector';
import { selectAuthUser } from '~/extensions/Auth/duck/authDuck';
import { fetchBoardsThunk, visibleBoardsSelector } from '~/extensions/Board/containers/BoardListPage/BoardListPage.duck';
import { boardShortId, boardTone, boardWorkspaceId } from '~/extensions/Board/api';
import { selectActiveWorkspace } from '~/extensions/Workspace/duck/workspaceDuck';
import { useWorkspaceModules } from '~/extensions/Workspace/workspaceTypes';
import { useStagesQuery, useSummaryQuery, useTasksQuery, useTeamQuery, type Task } from '../crm.api';
import { HealthBadges, TaskList } from '../components/tasks';
import { personName, StageDot, timeAgo } from '../components/parts';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

const startOfDay = (d = new Date()) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x.getTime();
};
const dayOf = (t: Task) => (t.dueAt ? Math.floor((startOfDay(new Date(t.dueAt)) - startOfDay()) / 864e5) : null);

/** A headline number with an icon, a hint, and where it leads. */
function Tile({ icon: Icon, label, value, hint, tone, to }: { icon: typeof FunnelIcon; label: string; value: number | string; hint: string; tone?: 'red' | 'amber' | 'blue' | 'green'; to: string }) {
  const tint = { red: 'bg-danger/10 text-danger', amber: 'bg-warning/15 text-warning', blue: 'bg-primary/10 text-primary', green: 'bg-success/10 text-success' }[tone ?? 'blue'];
  return (
    <Link to={to} className="group flex flex-col rounded-2xl border border-border bg-bg-surface p-4 transition-colors hover:border-border-strong">
      <div className="flex items-center justify-between">
        <span className={cn('flex h-8 w-8 items-center justify-center rounded-[10px]', tint)}>
          <Icon className="h-[18px] w-[18px]" />
        </span>
        <ArrowRightIcon className="h-4 w-4 text-subtle opacity-0 transition-opacity group-hover:opacity-100" />
      </div>
      <p className={cn('mt-3 text-[28px] font-semibold leading-none tabular-nums', tone === 'red' && Number(value) > 0 ? 'text-danger' : 'text-base')}>{value}</p>
      <p className="mt-1.5 text-[13px] font-semibold text-base">{label}</p>
      <p className="mt-0.5 truncate text-xs text-subtle">{hint}</p>
    </Link>
  );
}

function Section({ title, hint, action, children, className }: { title: string; hint?: string | undefined; action?: React.ReactNode; children: React.ReactNode; className?: string | undefined }) {
  return (
    <section className={cn('overflow-hidden rounded-2xl border border-border bg-bg-surface', className)}>
      <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-4">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-base">{title}</h2>
          {hint ? <p className="mt-0.5 text-xs text-subtle">{hint}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

const More = ({ to, label = 'View all' }: { to: string; label?: string }) => (
  <Link to={to} className="flex shrink-0 items-center gap-1 text-xs font-semibold text-primary hover:underline">
    {label} <ArrowRightIcon className="h-3.5 w-3.5" />
  </Link>
);

function QuickAction({ icon: Icon, label, onClick, primary }: { icon: typeof PlusIcon; label: string; onClick: () => void; primary?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-semibold transition-colors',
        primary ? 'bg-gradient-to-b from-[#378EFF] to-[#0062E1] text-white hover:brightness-105' : 'border border-border bg-bg-surface text-base hover:border-border-strong'
      )}
    >
      <Icon className="h-4 w-4" /> {label}
    </button>
  );
}

function BoardsGrid({ workspaceId, boards }: { workspaceId: string; boards: { id: string; title: string; isStarred?: boolean }[] }) {
  return boards.length ? (
    <ul className="grid gap-2.5 px-5 pb-5 pt-2 sm:grid-cols-2">
      {boards.slice(0, 6).map((b) => (
        <li key={b.id}>
          <Link to={`/b/${boardShortId(b as never)}`} className="group flex items-center gap-3 rounded-xl border border-border p-2.5 transition-colors hover:border-border-strong hover:bg-bg-overlay/40">
            <span className="h-9 w-9 shrink-0 rounded-[10px]" style={{ background: boardTone(b.title) }} aria-hidden />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-base">{b.title}</span>
            <ArrowRightIcon className="h-4 w-4 text-subtle opacity-0 transition-opacity group-hover:opacity-100" />
          </Link>
        </li>
      ))}
    </ul>
  ) : (
    <div className="px-5 pb-6 pt-2 text-sm text-subtle">
      No boards yet.{' '}
      <Link to={`/workspaces/${workspaceId}/boards?new=1`} className="font-semibold text-primary hover:underline">
        Create one
      </Link>
    </div>
  );
}

export default function HomePage() {
  const { workspaceId = '' } = useParams<{ workspaceId: string }>();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const me = useAppSelector(selectAuthUser);
  const ws = useAppSelector(selectActiveWorkspace);
  const boards = useAppSelector(visibleBoardsSelector)
    .filter((b) => boardWorkspaceId(b) === workspaceId && b.state !== 'ARCHIVED')
    .sort((a, b) => Number(!!b.isStarred) - Number(!!a.isStarred));
  // Workspaces without the CRM (engineering, product…) get a boards-first Home.
  const crm = useWorkspaceModules().crm;
  const { data: summary } = useSummaryQuery(workspaceId, { skip: !crm });
  const { data: myTasks = [] } = useTasksQuery({ workspaceId, assignee: 'me' }, { skip: !crm });
  const { data: team } = useTeamQuery(workspaceId, { skip: !crm });
  const { data: stages = [] } = useStagesQuery(workspaceId, { skip: !crm });

  useEffect(() => {
    if (workspaceId) void dispatch(fetchBoardsThunk({ workspaceId }));
  }, [dispatch, workspaceId]);

  const firstName = me?.name?.split(' ')[0] ?? '';
  const base = `/workspaces/${workspaceId}/crm`;
  const overdue = myTasks.filter((t) => t.overdue);
  const today = myTasks.filter((t) => !t.overdue && dayOf(t) === 0);
  const upcoming = myTasks.filter((t) => !t.overdue && dayOf(t) !== 0);
  // Mine first: organisations I lead that need attention, then the rest.
  const attention = useMemo(() => {
    const all = team?.attention ?? [];
    return [...all.filter((a) => a.lead?.id === me?.id), ...all.filter((a) => a.lead?.id !== me?.id)];
  }, [team, me?.id]);
  const mineNeeding = attention.filter((a) => a.lead?.id === me?.id).length;
  const inPlay = summary?.stages.filter((s) => s.kind === 'open').reduce((n, s) => n + s.count, 0) ?? 0;
  const won = summary?.stages.filter((s) => s.kind === 'won').reduce((n, s) => n + s.count, 0) ?? 0;
  const openStages = (summary?.stages ?? []).filter((s) => s.kind === 'open');
  const openTotal = Math.max(1, openStages.reduce((n, s) => n + s.count, 0));

  const header = (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-[13px] font-medium text-subtle">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h1 className="mt-1 text-[28px] font-semibold leading-tight tracking-[-0.02em] text-base">
          {greeting()}
          {firstName ? `, ${firstName}` : ''}
        </h1>
        <p className="mt-1 text-sm text-subtle">
          {crm
            ? overdue.length
              ? `${overdue.length} of your tasks ${overdue.length === 1 ? 'is' : 'are'} overdue — start there.`
              : today.length
                ? `${today.length} ${today.length === 1 ? 'thing' : 'things'} due today.`
                : 'Nothing overdue. A good day to move something forward.'
            : `${ws?.name ?? 'This workspace'}: what's on you, what's due and how every board is moving.`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <QuickAction icon={MagnifyingGlassIcon} label="Search ⌘K" onClick={() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }))} />
        <QuickAction icon={RectangleStackIcon} label="New board" onClick={() => navigate(`/workspaces/${workspaceId}/boards?new=1`)} />
        {crm ? <QuickAction icon={PlusIcon} label="New organisation" primary onClick={() => navigate(`${base}/table?new=1`)} /> : null}
      </div>
    </div>
  );

  if (!crm) {
    return (
      <div className="mx-auto w-full max-w-[1280px] px-6 py-8">
        {header}
        <WorkspaceOverview workspaceId={workspaceId} />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1280px] px-6 py-8">
      {header}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4" data-tour="overview-tiles">
        <Tile icon={ExclamationTriangleIcon} label="Overdue" value={overdue.length} hint={overdue.length ? 'Yours, late' : 'Nothing late'} tone="red" to={`${base}/follow-ups`} />
        <Tile icon={CalendarDaysIcon} label="Due today" value={today.length} hint={`${myTasks.length} open in total`} tone="amber" to={`${base}/follow-ups`} />
        <Tile icon={BuildingStorefrontIcon} label="Need attention" value={attention.length} hint={mineNeeding ? `${mineNeeding} you lead` : 'Across the team'} tone="blue" to={`${base}/team`} />
        <Tile icon={FunnelIcon} label="In play" value={inPlay} hint={`${won} won · ${summary?.loggedThisWeek ?? 0} logged this week`} tone="green" to={base} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid content-start gap-6">
          <Section title="My tasks" hint={myTasks.length ? 'Overdue first. Finishing one asks what happened.' : undefined} action={<More to={`${base}/follow-ups`} />}>
            {myTasks.length ? (
              <div>
                {[
                  { label: 'Overdue', items: overdue, red: true },
                  { label: 'Today', items: today },
                  { label: 'Coming up', items: upcoming.slice(0, 6) },
                ]
                  .filter((g) => g.items.length)
                  .map((g) => (
                    <div key={g.label}>
                      <p className={cn('border-t border-border bg-bg-overlay/40 px-5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em]', g.red ? 'text-danger' : 'text-subtle')}>{g.label}</p>
                      <TaskList tasks={g.items} workspaceId={workspaceId} showOrganisation />
                    </div>
                  ))}
              </div>
            ) : (
              <div className="flex items-center gap-3 border-t border-border px-5 py-6">
                <CheckCircleIcon className="h-6 w-6 text-success" />
                <p className="text-sm text-muted">You're clear. Plan next steps from any organisation.</p>
              </div>
            )}
          </Section>

          <Section title="Pipeline" hint={`${inPlay} in play across ${openStages.length} stages`} action={<More to={base} label="Open pipeline" />}>
            <div className="px-5 pb-5 pt-2">
              {/* One bar, a segment per open stage, so the shape of the funnel reads at a glance. */}
              <div className="flex h-3 overflow-hidden rounded-full bg-bg-sunken">
                {openStages.map((s) => (s.count ? <span key={s.id} style={{ width: `${(s.count / openTotal) * 100}%`, backgroundColor: s.color }} title={`${s.name}: ${s.count}`} /> : null))}
              </div>
              <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
                {(summary?.stages ?? []).map((s) => (
                  <li key={s.id}>
                    <Link to={`${base}/table?stageId=${s.id}`} className="flex items-center gap-2 rounded-md py-0.5 text-sm hover:text-primary">
                      <StageDot stage={s} />
                      <span className="min-w-0 flex-1 truncate text-muted">{s.name}</span>
                      <span className="font-semibold tabular-nums text-base">{s.count}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </Section>

          <Section title="Boards" hint="Starred first" action={<More to={`/workspaces/${workspaceId}/boards`} />}>
            <BoardsGrid workspaceId={workspaceId} boards={boards} />
          </Section>
        </div>

        <div className="grid content-start gap-6">
          <Section title="Needs attention" hint="Overdue, no lead, going stale or nothing planned" action={<More to={`${base}/team`} />}>
            {attention.length ? (
              <ul className="divide-y divide-border border-t border-border">
                {attention.slice(0, 6).map((a) => {
                  const stage = stages.find((s) => s.id === a.stageId);
                  return (
                    <li key={a.id}>
                      <Link to={`${base}/o/${a.id}`} className="block px-5 py-3 hover:bg-bg-overlay/40">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold text-base">{a.name}</span>
                          {a.lead ? <Avatar name={personName(a.lead)} src={a.lead.avatarUrl} size={20} /> : null}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-subtle">
                          <span className="flex items-center gap-1">
                            <StageDot stage={stage} /> {stage?.name ?? 'No stage'}
                          </span>
                          <span>· {a.lastTouchAt ? `contact ${timeAgo(a.lastTouchAt)}` : 'never contacted'}</span>
                        </div>
                        <div className="mt-1.5">
                          <HealthBadges health={a} />
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="border-t border-border px-5 py-6 text-sm text-muted">Everything in play has a lead, a next step and recent contact.</p>
            )}
          </Section>

          <Section title="Team" hint="Open and overdue tasks" action={<More to={`${base}/team`} />}>
            <ul className="divide-y divide-border border-t border-border">
              {(team?.members ?? []).slice(0, 5).map((m) => (
                <li key={m.person?.id ?? m.role} className="flex items-center gap-3 px-5 py-2.5">
                  <Avatar name={m.person ? personName(m.person) : '?'} src={m.person?.avatarUrl ?? null} size={26} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-base">{m.person ? personName(m.person) : 'Unknown'}</span>
                  <span className="text-xs tabular-nums text-subtle">{m.openTasks} open</span>
                  <span className={cn('w-16 text-right text-xs font-semibold tabular-nums', m.overdue ? 'text-danger' : 'text-subtle')}>{m.overdue} overdue</span>
                </li>
              ))}
            </ul>
          </Section>

        </div>
      </div>
    </div>
  );
}

// ── Overview for every workspace without the CRM ────────────────────────────

type OvCard = { id: string; shortId: string | null; title: string; dueAt: string | null; list: string; board: { id: string; title: string; shortId: string | null } | null; memberIds: string[]; late?: boolean };
type Overview = {
  modules: Record<string, boolean>;
  totals: { open: number; mine: number; overdue: number; dueSoon: number; finishedThisWeek: number; createdThisWeek: number };
  mine: OvCard[];
  dueSoon: OvCard[];
  boards: { id: string; shortId: string | null; title: string; cards: number; done: number; overdue: number; lists: { title: string; count: number; done: boolean }[] }[];
  people: { id: string; name: string; avatarUrl: string | null; role: string; open: number; overdue: number; finished: number }[];
  activity: { id: string; action: string; at: string; actor: string; card: string | null; cardId: string | null; board: string | null; boardShortId: string | null; toList: string | null }[];
  qa: { status: string; count: number }[] | null;
  latestBuild: { slug: string; app: string; version: string; build_number: string; status: string; platform: string | null; caseCount: number; results: Record<string, number> } | null;
};

const cardHref = (c: { id: string; board: { id: string; shortId: string | null } | null }) => (c.board ? `/b/${c.board.shortId ?? c.board.id}?card=${c.id}` : '#');
const dueLabel = (iso: string | null) => {
  if (!iso) return '';
  const days = Math.floor((startOfDay(new Date(iso)) - startOfDay()) / 864e5);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  if (days < 0) return `${-days} days late`;
  if (days < 7) return new Date(iso).toLocaleDateString(undefined, { weekday: 'short' });
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};
const ACTION: Record<string, string> = {
  card_created: 'added',
  card_moved: 'moved',
  comment_added: 'commented on',
  card_member_assigned: 'assigned someone to',
  card_archived: 'archived',
  attachment_added: 'attached a file to',
  'card.due_date.set': 'set a date on',
};
const LIST_TONES = ['#c7d0f8', '#9fb0f3', '#7a8ff0', '#5b74ea', '#3e5bdf'];

function CardRows({ cards, empty }: { cards: OvCard[]; empty: string }) {
  if (!cards.length) return <p className="px-5 pb-5 pt-1 text-sm text-subtle">{empty}</p>;
  return (
    <ul className="divide-y divide-border pb-1">
      {cards.map((c) => (
        <li key={c.id}>
          <Link to={cardHref(c)} className="flex items-center gap-3 px-5 py-2.5 hover:bg-bg-overlay/40">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-base">{c.title}</span>
              <span className="block truncate text-xs text-subtle">
                {c.board?.title} · {c.list}
              </span>
            </span>
            {c.dueAt ? <span className={cn('shrink-0 text-xs font-medium', c.late ? 'text-danger' : 'text-subtle')}>{dueLabel(c.dueAt)}</span> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function WorkspaceOverview({ workspaceId }: { workspaceId: string }) {
  const [data, setData] = useState<Overview | null>(null);
  useEffect(() => {
    let live = true;
    setData(null);
    // The client's interceptor already returns the response body ({ data }).
    (apiClient.get(`/workspaces/${workspaceId}/overview`) as unknown as Promise<{ data: Overview }>)
      .then((body) => {
        if (live) setData(body.data);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [workspaceId]);

  if (!data) {
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-busy="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[132px] animate-pulse rounded-2xl border border-border bg-bg-surface" />
        ))}
      </div>
    );
  }
  const t = data.totals;
  const boardsHref = `/workspaces/${workspaceId}/boards`;
  const b = data.latestBuild;
  const ran = b ? (b.results['pass'] ?? 0) + (b.results['fail'] ?? 0) + (b.results['blocked'] ?? 0) : 0;
  const peopleWithWork = data.people.filter((p) => p.open || p.finished);

  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4" data-tour="overview-tiles">
        <Tile icon={UserIcon} label="On you" value={t.mine} hint={t.mine ? 'Open cards you are on' : 'Nothing assigned to you'} tone="blue" to={boardsHref} />
        <Tile icon={CalendarDaysIcon} label="Due this week" value={t.dueSoon} hint={`${t.open} open cards in all`} tone="amber" to={boardsHref} />
        <Tile icon={ExclamationTriangleIcon} label="Overdue" value={t.overdue} hint={t.overdue ? 'Past their due date' : 'Nothing late'} tone="red" to={boardsHref} />
        <Tile icon={CheckCircleIcon} label="Finished this week" value={t.finishedThisWeek} hint={`${t.createdThisWeek} added this week`} tone="green" to={boardsHref} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          {data.mine.length ? (
            <Section title="On you" hint="Your open cards, soonest first">
              <CardRows cards={data.mine} empty="" />
            </Section>
          ) : null}
          <Section title="Coming up" hint="Late first, then the next 7 days">
            <CardRows cards={data.dueSoon} empty="Nothing due in the next week." />
          </Section>
          <Section title="Boards" hint="Cards in each list, left to right" action={<More to={boardsHref} />}>
            {data.boards.length ? (
              <ul className="divide-y divide-border pb-1">
                {data.boards.map((bd) => {
                  const pct = bd.cards ? Math.round((bd.done / bd.cards) * 100) : 0;
                  const open = bd.lists.filter((l) => !l.done);
                  return (
                    <li key={bd.id}>
                      <Link to={`/b/${bd.shortId ?? bd.id}`} className="block px-5 py-3 hover:bg-bg-overlay/40">
                        <div className="flex items-center gap-3">
                          <span className="h-8 w-8 shrink-0 rounded-[9px]" style={{ background: boardTone(bd.title) }} aria-hidden />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-base">{bd.title}</span>
                            <span className="block text-xs text-subtle">
                              {bd.cards} cards · {pct}% finished{bd.overdue ? <span className="text-danger"> · {bd.overdue} late</span> : null}
                            </span>
                          </span>
                        </div>
                        {bd.cards ? (
                          <div className="mt-2.5 flex h-1.5 overflow-hidden rounded-full bg-bg-sunken">
                            {bd.lists.map((l, i) =>
                              l.count ? (
                                <span
                                  key={`${l.title}-${i}`}
                                  title={`${l.title}: ${l.count}`}
                                  style={{ width: `${(l.count / bd.cards) * 100}%`, background: l.done ? 'var(--color-success)' : LIST_TONES[Math.min(open.indexOf(l), LIST_TONES.length - 1)] }}
                                />
                              ) : null
                            )}
                          </div>
                        ) : null}
                        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-subtle">
                          {bd.lists.map((l, i) => (
                            <span key={`${l.title}-${i}`}>
                              {l.title} <b className="font-semibold text-muted">{l.count}</b>
                            </span>
                          ))}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <BoardsGrid workspaceId={workspaceId} boards={[]} />
            )}
          </Section>
        </div>

        <div className="space-y-6">
          {b ? (
            <Section title="Latest build in QA" action={<More to={`/workspaces/${workspaceId}/qa`} label="All builds" />}>
              <Link to={`/workspaces/${workspaceId}/qa/b/${b.slug}`} className="block px-5 pb-5 pt-1">
                <div className="flex items-center gap-2">
                  <BeakerIcon className="h-4 w-4 text-subtle" />
                  <span className="text-sm font-semibold text-base">
                    {b.app} {b.version} <span className="font-medium text-subtle">({b.build_number})</span>
                  </span>
                </div>
                <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-bg-sunken">
                  {(['pass', 'fail', 'blocked'] as const).map((k) =>
                    b.results[k] ? <span key={k} style={{ width: `${(b.results[k]! / Math.max(b.caseCount, ran, 1)) * 100}%`, background: k === 'pass' ? 'var(--color-success)' : k === 'fail' ? 'var(--color-danger)' : 'var(--color-warning)' }} /> : null
                  )}
                </div>
                <p className="mt-2 text-xs text-subtle">
                  <b className="text-success">{b.results['pass'] ?? 0}</b> passed · <b className="text-danger">{b.results['fail'] ?? 0}</b> failed · <b className="text-warning">{b.results['blocked'] ?? 0}</b> blocked · {b.caseCount} cases
                </p>
                {data.qa?.length ? (
                  <p className="mt-3 flex flex-wrap gap-1.5">
                    {data.qa.map((q) => (
                      <span key={q.status} className="rounded-md bg-bg-overlay px-2 py-0.5 text-[11px] text-muted">
                        {{ testing: 'In QA', needs_fixes: 'Needs fixes', passed: 'Passed', released: 'Released' }[q.status] ?? q.status} {q.count}
                      </span>
                    ))}
                  </p>
                ) : null}
              </Link>
            </Section>
          ) : null}

          <Section title="Who's on what" hint="Open cards per person; finished in the last 7 days">
            {peopleWithWork.length ? (
              <ul className="space-y-0.5 px-3 pb-3">
                {peopleWithWork.slice(0, 8).map((p) => (
                  <li key={p.id} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
                    <Avatar name={p.name} src={p.avatarUrl} size={26} />
                    <span className="min-w-0 flex-1 truncate text-sm text-base">{p.name}</span>
                    <span className="text-xs tabular-nums text-subtle">
                      <b className="font-semibold text-base">{p.open}</b> open
                      {p.overdue ? <span className="text-danger"> · {p.overdue} late</span> : null}
                      {p.finished ? <span> · {p.finished} done</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 pb-5 pt-1 text-sm text-subtle">Nobody is on a card yet. Add people to cards to see who carries what.</p>
            )}
          </Section>

          <Section title="Recent activity">
            {data.activity.length ? (
              <ul className="space-y-3 px-5 pb-5 pt-1">
                {data.activity.slice(0, 8).map((a) => (
                  <li key={a.id} className="flex gap-2.5 text-[13px] leading-snug">
                    <Avatar name={a.actor} size={22} />
                    <span className="min-w-0 flex-1 text-muted">
                      <b className="font-semibold text-base">{a.actor}</b> {ACTION[a.action] ?? 'updated'}{' '}
                      {a.card ? (
                        a.cardId && a.boardShortId ? (
                          <Link to={`/b/${a.boardShortId}?card=${a.cardId}`} className="font-medium text-base hover:underline">
                            {a.card}
                          </Link>
                        ) : (
                          <span className="font-medium text-base">{a.card}</span>
                        )
                      ) : (
                        'a card'
                      )}
                      {a.action === 'card_moved' && a.toList ? ` to ${a.toList}` : ''}
                      <span className="block text-xs text-subtle">
                        {a.board} · {timeAgo(a.at)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 pb-5 pt-1 text-sm text-subtle">Nothing yet.</p>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}
