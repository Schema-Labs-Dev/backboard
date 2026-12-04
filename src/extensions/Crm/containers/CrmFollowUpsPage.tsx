// Tasks: what's next with every organisation, overdue first. Mine, the
// whole team's, or one person's. Finishing one asks what happened.
import { useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Page, PageHeader, Panel } from '~/common/components/ui';
import { SelectMenu } from '~/common/components/ui/menus';
import { cn } from '~/common/utils/cn';
import { useMembersQuery, useTasksQuery, type Task } from '../crm.api';
import { personName } from '../components/parts';
import { TaskList } from '../components/tasks';

const GROUPS = ['Overdue', 'Today', 'This week', 'Later', 'No date'] as const;
type Group = (typeof GROUPS)[number];

function groupOf(t: Task): Group {
  if (!t.dueAt) return 'No date';
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const days = Math.floor((new Date(t.dueAt).setHours(0, 0, 0, 0) - start.getTime()) / 864e5);
  if (days < 0) return 'Overdue';
  if (days === 0) return 'Today';
  if (days < 7) return 'This week';
  return 'Later';
}

export default function CrmFollowUpsPage() {
  const { workspaceId = '' } = useParams<{ workspaceId: string }>();
  const [params, setParams] = useSearchParams();
  const who = params.get('who') ?? 'me';
  const status = params.get('status') === 'done' ? 'done' : 'open';
  const { data: members = [] } = useMembersQuery(workspaceId);
  const { data = [], isLoading } = useTasksQuery({ workspaceId, assignee: who, status });
  const set = (k: string, v: string, fallback: string) => {
    if (v === fallback) params.delete(k);
    else params.set(k, v);
    setParams(params, { replace: true });
  };

  const groups = useMemo(() => {
    const m = new Map<Group, Task[]>(GROUPS.map((g) => [g, []]));
    for (const t of data) m.get(groupOf(t))!.push(t);
    return m;
  }, [data]);
  const overdue = groups.get('Overdue')!.length;

  return (
    <Page>
      <PageHeader
        title="Tasks"
        description={isLoading ? 'Loading…' : status === 'done' ? `${data.length} finished` : `${data.length} open${overdue ? `, ${overdue} overdue` : ''}`}
        actions={
          <>
            <div className="w-52">
              <SelectMenu
                ariaLabel="Whose tasks"
                value={who}
                onChange={(v) => set('who', v, 'me')}
                options={[{ value: 'me', label: 'Mine' }, { value: 'all', label: 'Everyone' }, ...members.map((m) => ({ value: m.userId, label: personName(m) }))]}
              />
            </div>
            <div className="flex rounded-[12px] border border-border bg-bg-surface p-0.5">
              {(['open', 'done'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => set('status', s, 'open')}
                  className={cn('h-8 rounded-[10px] px-3 text-[13px] font-semibold', status === s ? 'bg-bg-overlay text-base' : 'text-subtle hover:text-base')}
                >
                  {s === 'open' ? 'Open' : 'Finished'}
                </button>
              ))}
            </div>
          </>
        }
      />

      {status === 'done' ? (
        <Panel>
          <TaskList tasks={data} workspaceId={workspaceId} showOrganisation empty={<p className="px-5 py-12 text-center text-sm text-subtle">Nothing finished in the last while.</p>} />
        </Panel>
      ) : !isLoading && !data.length ? (
        <Panel className="px-6 py-16 text-center">
          <p className="text-sm font-semibold text-base">Nothing waiting</p>
          <p className="mt-1 text-sm text-subtle">Tasks come from organisations: plan a next step on one, or when you move it along the pipeline.</p>
        </Panel>
      ) : (
        <div className="grid gap-5">
          {GROUPS.filter((g) => groups.get(g)!.length).map((g) => (
            <Panel key={g} className={g === 'Overdue' ? 'border-danger/30' : undefined}>
              <div className="flex items-center justify-between border-b border-border px-5 py-2.5">
                <h2 className={cn('text-[13px] font-semibold', g === 'Overdue' ? 'text-danger' : 'text-base')}>{g}</h2>
                <span className="text-xs text-subtle">{groups.get(g)!.length}</span>
              </div>
              <TaskList tasks={groups.get(g)!} workspaceId={workspaceId} showOrganisation />
            </Panel>
          ))}
        </div>
      )}
    </Page>
  );
}
