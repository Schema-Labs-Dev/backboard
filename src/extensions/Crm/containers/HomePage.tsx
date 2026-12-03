// Home: the first thing anyone sees. What's waiting on me, how the pipeline
// stands, what moved this week, and the boards to get to.
import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRightIcon, CheckIcon, RectangleStackIcon } from '@heroicons/react/24/outline';
import { Page, Panel, PanelHeader } from '~/common/components/ui';
import { cn } from '~/common/utils/cn';
import { useAppDispatch } from '~/hooks/useAppDispatch';
import { useAppSelector } from '~/hooks/useAppSelector';
import { selectAuthUser } from '~/extensions/Auth/duck/authDuck';
import { fetchBoardsThunk, visibleBoardsSelector } from '~/extensions/Board/containers/BoardListPage/BoardListPage.duck';
import { boardShortId, boardWorkspaceId } from '~/extensions/Board/api';
import { useFollowUpsQuery, useSummaryQuery, useUpdateActivityMutation } from '../crm.api';
import { relativeDue, StageDot } from '../components/parts';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function Stat({ label, value, hint, tone }: { label: string; value: number | string; hint?: string | undefined; tone?: 'red' }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 px-5 py-4">
      <p className="truncate text-[13px] font-medium text-muted">{label}</p>
      <p className={cn('text-[26px] font-semibold leading-none tabular-nums', tone === 'red' && Number(value) > 0 ? 'text-danger' : 'text-base')}>{value}</p>
      {hint ? <p className="truncate text-xs text-subtle">{hint}</p> : null}
    </div>
  );
}

export default function HomePage() {
  const { workspaceId = '' } = useParams<{ workspaceId: string }>();
  const dispatch = useAppDispatch();
  const me = useAppSelector(selectAuthUser);
  const boards = useAppSelector(visibleBoardsSelector).filter((b) => boardWorkspaceId(b) === workspaceId);
  const { data: summary } = useSummaryQuery(workspaceId);
  const { data: followUps = [] } = useFollowUpsQuery({ workspaceId, owner: 'me' });
  const [updateActivity] = useUpdateActivityMutation();

  useEffect(() => {
    if (workspaceId) void dispatch(fetchBoardsThunk({ workspaceId }));
  }, [dispatch, workspaceId]);

  const firstName = me?.name?.split(' ')[0] ?? '';
  const inPlay = summary?.stages.filter((s) => s.kind === 'open').reduce((n, s) => n + s.count, 0) ?? 0;
  const won = summary?.stages.filter((s) => s.kind === 'won').reduce((n, s) => n + s.count, 0) ?? 0;
  const max = Math.max(1, ...(summary?.stages.map((s) => s.count) ?? [1]));

  return (
    <Page wide>
      <div className="mb-6">
        <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-base">
          {greeting()}
          {firstName ? `, ${firstName}` : ''}
        </h1>
        <p className="mt-1 text-sm text-subtle">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      </div>

      <Panel className="mb-6">
        <div className="grid grid-cols-2 divide-x divide-y divide-border lg:grid-cols-4 lg:divide-y-0">
          <Stat label="My follow-ups" value={summary?.myOpenFollowUps ?? '–'} hint="Open next steps" />
          <Stat label="Overdue" value={summary?.overdueFollowUps ?? '–'} hint="Across the team" tone="red" />
          <Stat label="In the pipeline" value={inPlay} hint={`${won} won so far`} />
          <Stat label="This week" value={summary ? summary.loggedThisWeek : '–'} hint={summary ? `logged, ${summary.movedThisWeek} stage moves` : undefined} />
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <Panel>
          <PanelHeader
            title="My follow-ups"
            hint="Overdue first"
            actions={
              <Link to={`/workspaces/${workspaceId}/crm/follow-ups`} className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                All <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            }
          />
          {followUps.length ? (
            <ul className="divide-y divide-border">
              {followUps.slice(0, 8).map((f) => {
                const due = relativeDue(f.dueAt);
                return (
                  <li key={f.id} className="flex items-center gap-3 px-5 py-3">
                    <button
                      type="button"
                      onClick={() => void updateActivity({ workspaceId, orgId: f.organisation.id, id: f.id, body: { done: true } })}
                      aria-label="Mark as done"
                      className="group flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-border-strong hover:border-success hover:bg-success/10"
                    >
                      <CheckIcon className="h-3 w-3 text-success opacity-0 group-hover:opacity-100" strokeWidth={3} />
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-base">{f.nextStep ?? 'Follow up'}</p>
                      <Link to={`/workspaces/${workspaceId}/crm/o/${f.organisation.id}`} className="text-xs text-subtle hover:text-primary">
                        {f.organisation.name}
                      </Link>
                    </div>
                    {due ? <span className={cn('shrink-0 text-xs font-semibold', due.tone === 'red' ? 'text-danger' : due.tone === 'amber' ? 'text-warning' : 'text-muted')}>{due.label}</span> : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-5 py-10 text-center text-sm text-subtle">Nothing waiting on you.</p>
          )}
        </Panel>

        <div className="grid content-start gap-6">
          <Panel>
            <PanelHeader
              title="Pipeline"
              actions={
                <Link to={`/workspaces/${workspaceId}/crm`} className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                  Open <ArrowRightIcon className="h-3.5 w-3.5" />
                </Link>
              }
            />
            <ul className="grid gap-2.5 px-5 py-4">
              {(summary?.stages ?? []).map((s) => (
                <li key={s.id}>
                  <Link to={`/workspaces/${workspaceId}/crm/table?stageId=${s.id}`} className="group grid grid-cols-[120px_1fr_32px] items-center gap-3 text-sm">
                    <span className="flex items-center gap-2 truncate text-muted group-hover:text-base">
                      <StageDot stage={s} />
                      {s.name}
                    </span>
                    <span className="h-2 overflow-hidden rounded-full bg-bg-sunken">
                      <span className="block h-full rounded-full" style={{ width: `${(s.count / max) * 100}%`, backgroundColor: s.color }} />
                    </span>
                    <span className="text-right font-semibold tabular-nums text-base">{s.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel>
            <PanelHeader
              title="Boards"
              actions={
                <Link to={`/workspaces/${workspaceId}/boards`} className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                  All <ArrowRightIcon className="h-3.5 w-3.5" />
                </Link>
              }
            />
            {boards.length ? (
              <ul className="divide-y divide-border">
                {boards.slice(0, 6).map((b) => (
                  <li key={b.id}>
                    <Link to={`/b/${boardShortId(b)}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-bg-overlay/60">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <RectangleStackIcon className="h-4 w-4" />
                      </span>
                      <span className="truncate text-sm font-medium text-base">{b.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-sm text-subtle">No boards yet.</p>
            )}
          </Panel>
        </div>
      </div>
    </Page>
  );
}
