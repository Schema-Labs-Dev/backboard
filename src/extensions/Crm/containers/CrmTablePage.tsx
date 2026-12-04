// Every organisation in a sortable table, with stage and assignees editable
// in the row. Same filters as the pipeline.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ChevronUpDownIcon } from '@heroicons/react/24/outline';
import { Chip, Panel } from '~/common/components/ui';
import { SelectMenu } from '~/common/components/ui/menus';
import { cn } from '~/common/utils/cn';
import {
  useMembersQuery,
  useOrganisationsQuery,
  useSetAssigneesMutation,
  useStagesQuery,
  useUpdateOrganisationMutation,
  type Organisation,
} from '../crm.api';
import CrmToolbar, { useCrmFilters } from '../components/CrmToolbar';
import NewOrganisationModal from '../components/NewOrganisationModal';
import { AssigneePicker, AssigneeStack, PriorityMark, relativeDue, StageDot, timeAgo, typeLabel } from '../components/parts';
import { HealthBadges, useStageMove } from '../components/tasks';

type SortKey = 'name' | 'stage' | 'type' | 'tier' | 'city' | 'priority' | 'activity' | 'followUp';
const PRIORITY_RANK = { high: 0, medium: 1, low: 2 } as const;

export default function CrmTablePage() {
  const { workspaceId = '' } = useParams<{ workspaceId: string }>();
  const navigate = useNavigate();
  const [filters] = useCrmFilters();
  const { data: stages = [] } = useStagesQuery(workspaceId);
  const { data: members = [] } = useMembersQuery(workspaceId);
  const { data: orgs = [], isLoading } = useOrganisationsQuery({ workspaceId, filters });
  const [update] = useUpdateOrganisationMutation();
  // Cities to filter by: the ones the workspace's organisations are in.
  const { data: everyone = [] } = useOrganisationsQuery({ workspaceId });
  const cities = useMemo(() => [...new Set(everyone.map((o) => o.city).filter((c): c is string => !!c))].sort(), [everyone]);
  const [setAssignees] = useSetAssigneesMutation();
  const { move, dialog } = useStageMove(workspaceId, stages);
  const [creating, setCreating] = useState(false);
  // ⌘K "New …" lands here with ?new=1: open the dialog, then drop the flag.
  const [newParams, setNewParams] = useSearchParams();
  useEffect(() => {
    if (newParams.get('new') === '1') {
      setCreating(true);
      newParams.delete('new');
      setNewParams(newParams, { replace: true });
    }
  }, [newParams, setNewParams]);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'activity', dir: -1 });

  const stagePos = useMemo(() => new Map(stages.map((s) => [s.id, s.position])), [stages]);
  const rows = useMemo(() => {
    const v = (o: Organisation): string | number => {
      switch (sort.key) {
        case 'name':
          return o.name.toLowerCase();
        case 'stage':
          return stagePos.get(o.stageId ?? '') ?? 99;
        case 'type':
          return o.type;
        case 'tier':
          return o.tier ?? 'Z';
        case 'city':
          return (o.city ?? '').toLowerCase();
        case 'priority':
          return PRIORITY_RANK[o.priority];
        case 'activity':
          return o.lastActivityAt ?? o.updatedAt;
        case 'followUp':
          return o.nextFollowUpAt ?? '9999';
      }
    };
    return [...orgs].sort((a, b) => (v(a) < v(b) ? -sort.dir : v(a) > v(b) ? sort.dir : 0));
  }, [orgs, sort, stagePos]);

  const th = (key: SortKey, label: string, className?: string) => (
    <th className={cn('px-4 py-2.5 text-left', className)}>
      <button
        type="button"
        onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : key === 'activity' ? -1 : 1 }))}
        className={cn('inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.06em]', sort.key === key ? 'text-base' : 'text-subtle hover:text-base')}
      >
        {label}
        <ChevronUpDownIcon className="h-3.5 w-3.5" />
      </button>
    </th>
  );

  return (
    <div className="px-6 py-8">
      {dialog}
      <CrmToolbar
        workspaceId={workspaceId}
        title="Organisations"
        description={isLoading ? 'Loading…' : `${orgs.length} organisations`}
        members={members}
        stages={stages}
        cities={cities}
        view="table"
        onNew={() => setCreating(true)}
      />
      <Panel>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-bg-overlay/60">
                {th('name', 'Organisation', 'min-w-[220px]')}
                {th('stage', 'Stage')}
                <th className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle">People</th>
                {th('type', 'Type')}
                {th('tier', 'Tier')}
                {th('priority', 'Priority')}
                {th('city', 'City')}
                {th('followUp', 'Next step')}
                {th('activity', 'Last touch')}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((o) => {
                const due = relativeDue(o.nextFollowUpAt);
                const lead = o.assignees.find((a) => a.isLead)?.userId;
                return (
                  <tr key={o.id} className="group transition-colors hover:bg-bg-overlay/50">
                    <td className="px-4 py-2.5">
                      <Link to={`/workspaces/${workspaceId}/crm/o/${o.id}`} className="font-semibold text-base hover:text-primary">
                        {o.name}
                      </Link>
                      {o.instagram ? <p className="truncate text-xs text-subtle">{o.instagram}</p> : null}
                      <div className="mt-1">
                        <HealthBadges health={o.health} />
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <SelectMenu
                        variant="quiet"
                        size="sm"
                        ariaLabel={`Stage for ${o.name}`}
                        value={o.stageId ?? ''}
                        onChange={(v) => void move(o, v)}
                        options={stages.map((st) => ({ value: st.id, label: st.name, leading: <StageDot stage={st} /> }))}
                        width={220}
                      />
                    </td>
                    <td className="px-4 py-2.5">
                      <AssigneePicker
                        members={members}
                        value={o.assignees.map((a) => a.userId)}
                        lead={lead}
                        onChange={(ids, l) => void setAssignees({ workspaceId, id: o.id, userIds: ids, ...(l ? { leadId: l } : {}) })}
                        trigger={
                          <span className="flex rounded-md px-1 py-0.5 hover:bg-bg-overlay">
                            <AssigneeStack assignees={o.assignees} size={24} />
                          </span>
                        }
                      />
                    </td>
                    <td className="px-4 py-2.5">
                      <Chip>{typeLabel(o.type)}</Chip>
                    </td>
                    <td className="px-4 py-2.5 text-base">{o.tier ?? <span className="text-subtle">—</span>}</td>
                    <td className="px-4 py-2.5">
                      <PriorityMark priority={o.priority} />
                    </td>
                    <td className="px-4 py-2.5 text-muted">{o.city ?? '—'}</td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      {due ? (
                        <span className={cn('text-xs font-medium', due.tone === 'red' ? 'text-danger' : due.tone === 'amber' ? 'text-warning' : 'text-muted')}>{due.label}</span>
                      ) : (
                        <span className={cn('text-xs', o.health?.flags.includes('no_next_step') ? 'font-medium text-warning' : 'text-subtle')}>None planned</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-subtle">{timeAgo(o.lastActivityAt ?? o.updatedAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!isLoading && !rows.length ? (
            <div className="px-6 py-16 text-center">
              <p className="text-sm font-semibold text-base">No organisations here yet</p>
              <p className="mt-1 text-sm text-subtle">Add one, or clear the filters.</p>
            </div>
          ) : null}
        </div>
      </Panel>
      <NewOrganisationModal workspaceId={workspaceId} open={creating} onOpenChange={setCreating} onCreated={(id) => navigate(`/workspaces/${workspaceId}/crm/o/${id}`)} />
    </div>
  );
}
