// The pipeline: a column per stage, an organisation per card. Drag a card to
// move it to another stage; the move shows at once and is logged on its page.
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { PlusIcon } from '@heroicons/react/24/outline';
import { Chip } from '~/common/components/ui';
import { cn } from '~/common/utils/cn';
import {
  useMembersQuery,
  useOrganisationsQuery,
  useStagesQuery,
  type Organisation,
  type Stage,
} from '../crm.api';
import CrmToolbar, { useCrmFilters } from '../components/CrmToolbar';
import NewOrganisationModal from '../components/NewOrganisationModal';
import { AssigneeStack, PriorityMark, relativeDue, StageDot, typeLabel } from '../components/parts';
import { HealthBadges, useStageMove } from '../components/tasks';

function OrgCard({ org, workspaceId, overlay }: { org: Organisation; workspaceId: string; overlay?: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: org.id, data: { stageId: org.stageId } });
  const due = relativeDue(org.nextFollowUpAt);
  return (
    <div
      ref={overlay ? undefined : setNodeRef}
      {...(overlay ? {} : attributes)}
      {...(overlay ? {} : listeners)}
      className={cn(
        'group rounded-xl border bg-bg-surface p-3 text-left transition-colors',
        org.health?.flags.includes('overdue') ? 'border-danger/30' : org.health?.flags.includes('stale') ? 'border-warning/40' : 'border-border',
        overlay ? 'rotate-[1.5deg] shadow-[0_12px_28px_rgba(0,0,0,0.16)]' : 'hover:border-border-strong',
        isDragging && !overlay && 'opacity-40'
      )}
    >
      <Link to={`/workspaces/${workspaceId}/crm/o/${org.id}`} className="block" draggable={false} onClick={(e) => isDragging && e.preventDefault()}>
        <div className="flex items-start justify-between gap-2">
          <p className="flex min-w-0 items-center gap-1.5 text-sm font-semibold leading-snug text-base">
            <HealthBadges health={org.health} compact />
            <span className="min-w-0">{org.name}</span>
          </p>
          <PriorityMark priority={org.priority} />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-subtle">
          <Chip>{typeLabel(org.type)}</Chip>
          {org.tier ? <Chip tone="blue">Tier {org.tier}</Chip> : null}
          {org.city ? <span className="truncate">{org.city}</span> : null}
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <AssigneeStack assignees={org.assignees} size={22} />
          {due ? (
            <span className={cn('text-[11px] font-medium', due.tone === 'red' ? 'text-danger' : due.tone === 'amber' ? 'text-warning' : 'text-subtle')}>{due.label}</span>
          ) : org.health?.flags.includes('no_next_step') ? (
            <span className="text-[11px] font-medium text-warning">No next step</span>
          ) : null}
        </div>
      </Link>
    </div>
  );
}

function Column({
  stage,
  orgs,
  workspaceId,
  onAdd,
}: {
  stage: Stage;
  orgs: Organisation[];
  workspaceId: string;
  onAdd: (stageId: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });
  return (
    <section className="flex w-[280px] shrink-0 flex-col" aria-label={stage.name}>
      <header className="mb-2 flex items-center justify-between px-1">
        <span className="flex items-center gap-2 text-[13px] font-semibold text-base">
          <StageDot stage={stage} />
          {stage.name}
          <span className="rounded-md bg-bg-sunken px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-subtle">{orgs.length}</span>
        </span>
        <button type="button" onClick={() => onAdd(stage.id)} aria-label={`Add to ${stage.name}`} className="rounded-md p-1 text-subtle hover:bg-bg-overlay hover:text-base">
          <PlusIcon className="h-4 w-4" />
        </button>
      </header>
      <div
        ref={setNodeRef}
        className={cn(
          'flex min-h-[120px] flex-1 flex-col gap-2 rounded-2xl border p-2 transition-colors',
          isOver ? 'border-primary/40 bg-primary/5' : 'border-transparent bg-bg-sunken/70'
        )}
      >
        {orgs.map((o) => (
          <OrgCard key={o.id} org={o} workspaceId={workspaceId} />
        ))}
        {!orgs.length ? <p className="px-2 py-6 text-center text-xs text-subtle">Drop an organisation here</p> : null}
      </div>
    </section>
  );
}

export default function CrmPipelinePage() {
  const { workspaceId = '' } = useParams<{ workspaceId: string }>();
  const navigate = useNavigate();
  const [filters] = useCrmFilters();
  const { data: stages = [] } = useStagesQuery(workspaceId);
  const { data: members = [] } = useMembersQuery(workspaceId);
  const { data: orgs = [], isLoading } = useOrganisationsQuery({ workspaceId, filters });
  // Dropping into a stage asks for what it needs (a next step, or why it was lost).
  const { move, dialog } = useStageMove(workspaceId, stages);
  // Cities to filter by: the ones the workspace's organisations are in.
  const { data: everyone = [] } = useOrganisationsQuery({ workspaceId });
  const cities = useMemo(() => [...new Set(everyone.map((o) => o.city).filter((c): c is string => !!c))].sort(), [everyone]);
  const [newIn, setNewIn] = useState<string | null>(null);
  const [dragging, setDragging] = useState<Organisation | null>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const byStage = useMemo(() => {
    const m = new Map<string, Organisation[]>();
    for (const s of stages) m.set(s.id, []);
    for (const o of orgs) if (o.stageId && m.has(o.stageId)) m.get(o.stageId)!.push(o);
    return m;
  }, [stages, orgs]);

  const onStart = (e: DragStartEvent) => setDragging(orgs.find((o) => o.id === e.active.id) ?? null);
  const onEnd = (e: DragEndEvent) => {
    setDragging(null);
    const to = e.over?.id as string | undefined;
    const org = orgs.find((o) => o.id === e.active.id);
    if (!to || !org || org.stageId === to) return;
    void move(org, to);
  };

  const open = orgs.filter((o) => stages.find((s) => s.id === o.stageId)?.kind === 'open').length;

  return (
    <div className="flex h-full flex-col px-6 py-8">
      {dialog}
      <CrmToolbar
        workspaceId={workspaceId}
        title="Pipeline"
        description={isLoading ? 'Loading…' : `${orgs.length} organisations, ${open} still in play`}
        members={members}
        stages={stages}
        cities={cities}
        view="pipeline"
        onNew={() => setNewIn(stages[0]?.id ?? '')}
      />
      <DndContext sensors={sensors} onDragStart={onStart} onDragEnd={onEnd} onDragCancel={() => setDragging(null)}>
        <div className="-mx-6 flex min-h-0 flex-1 gap-3 overflow-x-auto px-6 pb-4">
          {stages.map((s) => (
            <Column key={s.id} stage={s} orgs={byStage.get(s.id) ?? []} workspaceId={workspaceId} onAdd={(id) => setNewIn(id)} />
          ))}
        </div>
        <DragOverlay dropAnimation={null}>{dragging ? <OrgCard org={dragging} workspaceId={workspaceId} overlay /> : null}</DragOverlay>
      </DndContext>
      <NewOrganisationModal
        workspaceId={workspaceId}
        open={newIn !== null}
        onOpenChange={(o) => !o && setNewIn(null)}
        defaultStageId={newIn ?? undefined}
        onCreated={(id) => navigate(`/workspaces/${workspaceId}/crm/o/${id}`)}
      />
    </div>
  );
}
