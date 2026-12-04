// The team: who leads what, who's behind, who finishes on time, and the
// organisations that need someone's attention right now.
import { Link, useParams } from 'react-router-dom';
import { Avatar, Page, PageHeader, Panel, PanelHeader } from '~/common/components/ui';
import { cn } from '~/common/utils/cn';
import { useStagesQuery, useTeamQuery } from '../crm.api';
import { personName, StageDot, timeAgo } from '../components/parts';
import { HealthBadges } from '../components/tasks';

function Num({ value, tone, to }: { value: number | string; tone?: 'red' | 'amber' | 'green' | undefined; to?: string | undefined }) {
  const cls = cn('tabular-nums text-sm font-semibold', tone === 'red' ? 'text-danger' : tone === 'amber' ? 'text-warning' : tone === 'green' ? 'text-success' : 'text-base');
  return to ? (
    <Link to={to} className={cn(cls, 'hover:underline')}>
      {value}
    </Link>
  ) : (
    <span className={cls}>{value}</span>
  );
}

export default function CrmTeamPage() {
  const { workspaceId = '' } = useParams<{ workspaceId: string }>();
  const { data, isLoading } = useTeamQuery(workspaceId);
  const { data: stages = [] } = useStagesQuery(workspaceId);
  const base = `/workspaces/${workspaceId}/crm`;
  const members = data?.members ?? [];
  const attention = data?.attention ?? [];
  const overdue = members.reduce((n, m) => n + m.overdue, 0);

  return (
    <Page wide>
      <PageHeader title="Team" description={isLoading ? 'Loading…' : `${members.length} people · ${overdue} overdue task${overdue === 1 ? '' : 's'} · ${attention.length} organisations need attention`} />

      <Panel className="mb-6">
        <PanelHeader title="Who's doing what" hint="Last 7 days for logged and done; on time over the last 30 days" />
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-bg-overlay/60 text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle">
                <th className="px-5 py-2.5">Person</th>
                <th className="px-4 py-2.5 text-right">Leads</th>
                <th className="px-4 py-2.5 text-right">Open tasks</th>
                <th className="px-4 py-2.5 text-right">Overdue</th>
                <th className="px-4 py-2.5 text-right">Due this week</th>
                <th className="px-4 py-2.5 text-right">Done (7d)</th>
                <th className="px-4 py-2.5 text-right">On time</th>
                <th className="px-4 py-2.5 text-right">Logged (7d)</th>
                <th className="px-4 py-2.5 text-right">Going stale</th>
                <th className="px-5 py-2.5">Last logged</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {members.map((m) => (
                <tr key={m.person?.id ?? m.role} className="hover:bg-bg-overlay/40">
                  <td className="px-5 py-3">
                    <span className="flex items-center gap-2.5">
                      <Avatar name={m.person ? personName(m.person) : '?'} src={m.person?.avatarUrl ?? null} size={28} />
                      <span>
                        <span className="block font-semibold text-base">{m.person ? personName(m.person) : 'Unknown'}</span>
                        <span className="block text-[11px] capitalize text-subtle">{m.role.toLowerCase()}</span>
                      </span>
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Num value={m.leads} to={m.person ? `${base}/table?assignee=${m.person.id}` : undefined} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Num value={m.openTasks} to={m.person ? `${base}/follow-ups?who=${m.person.id}` : undefined} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Num value={m.overdue} tone={m.overdue ? 'red' : undefined} to={m.person ? `${base}/follow-ups?who=${m.person.id}` : undefined} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Num value={m.dueThisWeek} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Num value={m.doneLast7} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Num value={m.onTimeRate == null ? '—' : `${m.onTimeRate}%`} tone={m.onTimeRate == null ? undefined : m.onTimeRate >= 80 ? 'green' : m.onTimeRate >= 50 ? 'amber' : 'red'} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Num value={m.loggedLast7} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Num value={m.staleOrgs} tone={m.staleOrgs ? 'amber' : undefined} />
                  </td>
                  <td className="px-5 py-3 text-xs text-subtle">{m.lastLoggedAt ? timeAgo(m.lastLoggedAt) : 'Never'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel>
        <PanelHeader title="Needs attention" hint="Overdue, no lead, going stale or nothing planned — worst first" />
        {attention.length ? (
          <ul className="divide-y divide-border">
            {attention.map((a) => {
              const stage = stages.find((s) => s.id === a.stageId);
              return (
                <li key={a.id}>
                  <Link to={`${base}/o/${a.id}`} className="flex flex-wrap items-center gap-3 px-5 py-3 hover:bg-bg-overlay/40">
                    <span className="min-w-[180px] flex-1">
                      <span className="block text-sm font-semibold text-base">{a.name}</span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-xs text-subtle">
                        <StageDot stage={stage} /> {stage?.name ?? 'No stage'}
                        {a.lastTouchAt ? ` · last contact ${timeAgo(a.lastTouchAt)}` : ' · never contacted'}
                      </span>
                    </span>
                    <HealthBadges health={a} />
                    <span className="flex w-40 items-center justify-end gap-2 text-xs text-muted">
                      {a.lead ? (
                        <>
                          <Avatar name={personName(a.lead)} src={a.lead.avatarUrl} size={22} />
                          {personName(a.lead)}
                        </>
                      ) : (
                        <span className="text-warning">No lead</span>
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-5 py-10 text-center text-sm text-subtle">Everything in play has a lead, a next step, and recent contact.</p>
        )}
      </Panel>
    </Page>
  );
}
