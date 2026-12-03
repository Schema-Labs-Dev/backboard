// Next steps, overdue first: mine, or everyone's. Tick one off right here.
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckIcon } from '@heroicons/react/24/outline';
import { Avatar, Page, PageHeader, Panel } from '~/common/components/ui';
import { cn } from '~/common/utils/cn';
import { useFollowUpsQuery, useUpdateActivityMutation, type FollowUp } from '../crm.api';
import { personName, relativeDue } from '../components/parts';

const GROUPS = ['Overdue', 'Today', 'This week', 'Later', 'No date'] as const;
type Group = (typeof GROUPS)[number];

function groupOf(f: FollowUp): Group {
  if (!f.dueAt) return 'No date';
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const days = Math.floor((new Date(f.dueAt).setHours(0, 0, 0, 0) - start.getTime()) / 864e5);
  if (days < 0) return 'Overdue';
  if (days === 0) return 'Today';
  if (days < 7) return 'This week';
  return 'Later';
}

export default function CrmFollowUpsPage() {
  const { workspaceId = '' } = useParams<{ workspaceId: string }>();
  const [owner, setOwner] = useState<'me' | 'all'>('me');
  const { data = [], isLoading } = useFollowUpsQuery({ workspaceId, owner });
  const [updateActivity] = useUpdateActivityMutation();
  const groups = useMemo(() => {
    const m = new Map<Group, FollowUp[]>(GROUPS.map((g) => [g, []]));
    for (const f of data) m.get(groupOf(f))!.push(f);
    return m;
  }, [data]);

  return (
    <Page>
      <PageHeader
        title="Follow-ups"
        description={isLoading ? 'Loading…' : data.length ? `${data.length} open, ${groups.get('Overdue')!.length} overdue` : 'Nothing waiting'}
        actions={
          <div className="flex rounded-[12px] border border-border bg-bg-surface p-0.5">
            {(['me', 'all'] as const).map((o) => (
              <button
                key={o}
                type="button"
                onClick={() => setOwner(o)}
                className={cn('h-8 rounded-[10px] px-3 text-sm font-medium', owner === o ? 'bg-bg-overlay text-base' : 'text-subtle hover:text-base')}
              >
                {o === 'me' ? 'Mine' : 'Everyone'}
              </button>
            ))}
          </div>
        }
      />
      <div className="grid gap-5">
        {GROUPS.filter((g) => groups.get(g)!.length).map((g) => (
          <Panel key={g} className={g === 'Overdue' ? 'border-danger/30' : undefined}>
            <div className="flex items-center gap-2 border-b border-border px-5 py-3">
              <h2 className={cn('text-sm font-semibold', g === 'Overdue' ? 'text-danger' : 'text-base')}>{g}</h2>
              <span className="rounded-md bg-bg-sunken px-1.5 py-0.5 text-[11px] font-semibold text-subtle">{groups.get(g)!.length}</span>
            </div>
            <ul className="divide-y divide-border">
              {groups.get(g)!.map((f) => {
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
                    {owner === 'all' && f.owner ? (
                      <span className="flex items-center gap-1.5 text-xs text-muted">
                        <Avatar name={personName(f.owner)} src={f.owner.avatarUrl} size={20} />
                        {personName(f.owner)}
                      </span>
                    ) : null}
                    {due ? (
                      <span className={cn('w-28 shrink-0 text-right text-xs font-semibold', due.tone === 'red' ? 'text-danger' : due.tone === 'amber' ? 'text-warning' : 'text-muted')}>{due.label}</span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </Panel>
        ))}
        {!isLoading && !data.length ? (
          <Panel>
            <div className="px-6 py-16 text-center">
              <p className="text-sm font-semibold text-base">You're all caught up</p>
              <p className="mt-1 text-sm text-subtle">Next steps you log on an organisation show up here.</p>
            </div>
          </Panel>
        ) : null}
      </div>
    </Page>
  );
}
