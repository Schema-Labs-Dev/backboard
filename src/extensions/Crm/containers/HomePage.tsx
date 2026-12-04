// Home: what needs me today, what needs the team's attention, how the
// pipeline stands, and where everyone's work lives. Quick actions up top.
import { useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRightIcon,
  BuildingStorefrontIcon,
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
            : `${ws?.name ?? 'This workspace'}: ${boards.length} ${boards.length === 1 ? 'board' : 'boards'}.`}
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
        <Section title="Boards" hint="Starred first" action={<More to={`/workspaces/${workspaceId}/boards`} />}>
          <BoardsGrid workspaceId={workspaceId} boards={boards} />
        </Section>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1280px] px-6 py-8">
      {header}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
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
