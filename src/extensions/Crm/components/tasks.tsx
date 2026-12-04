// Tasks, the rules around them, and the team conversation:
// - moving an organisation asks for the next step (or why it was lost);
// - finishing a task asks what happened, and offers the next one;
// - handing a task over asks who and why;
// - health badges say what needs attention;
// - the discussion thread, with @mentions.
import { useMemo, useRef, useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ArrowsRightLeftIcon,
  CalendarIcon,
  ChatBubbleLeftEllipsisIcon,
  CheckIcon,
  EllipsisHorizontalIcon,
  EnvelopeIcon,
  ExclamationTriangleIcon,
  MapPinIcon,
  PencilSquareIcon,
  PhoneIcon,
  PlusIcon,
  TrashIcon,
  UserGroupIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import Button from '~/common/components/Button';
import { Avatar } from '~/common/components/ui';
import { Popover, SelectMenu } from '~/common/components/ui/menus';
import { cn } from '~/common/utils/cn';
import { useAppSelector } from '~/hooks/useAppSelector';
import { selectAuthUser } from '~/extensions/Auth/duck/authDuck';
import {
  useCommentsQuery,
  useCreateCommentMutation,
  useCreateTaskMutation,
  useDeleteCommentMutation,
  useDeleteTaskMutation,
  useMembersQuery,
  useUpdateOrganisationMutation,
  useUpdateTaskMutation,
  type Health,
  type HealthFlag,
  type Member,
  type NextStepInput,
  type Stage,
  type Task,
  type TaskPriority,
} from '../crm.api';
import { fieldInput, Label, personName, relativeDue, StageDot, timeAgo } from './parts';

// ── Shared bits ────────────────────────────────────────────────────────────

const toIsoDate = (d: string) => (d ? new Date(`${d}T09:00:00`).toISOString() : null);
const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

export const LOG_KINDS = [
  { value: 'call', label: 'Call', icon: PhoneIcon },
  { value: 'whatsapp', label: 'WhatsApp', icon: ChatBubbleLeftEllipsisIcon },
  { value: 'meeting', label: 'Meeting', icon: UserGroupIcon },
  { value: 'email', label: 'Email', icon: EnvelopeIcon },
  { value: 'visit', label: 'Visit', icon: MapPinIcon },
  { value: 'note', label: 'Other', icon: PencilSquareIcon },
] as const;

const PRIORITY: { value: TaskPriority; label: string; tone: string }[] = [
  { value: 'high', label: 'High', tone: 'bg-danger' },
  { value: 'normal', label: 'Normal', tone: 'bg-primary' },
  { value: 'low', label: 'Low', tone: 'bg-border-strong' },
];

function CrmDialog({ open, onOpenChange, title, description, children, footer, width = 520 }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: ReactNode; children: ReactNode; footer: ReactNode; width?: number }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px]" />
        <Dialog.Content
          className="fixed left-1/2 top-[12vh] z-50 max-h-[80vh] -translate-x-1/2 overflow-y-auto rounded-2xl border border-border bg-bg-surface shadow-[0_24px_64px_rgba(0,0,0,0.22)] focus:outline-none"
          style={{ width: `min(${width}px, 94vw)` }}
        >
          <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
            <div>
              <Dialog.Title className="text-base font-semibold text-base">{title}</Dialog.Title>
              {description ? <Dialog.Description className="mt-0.5 text-[13px] text-subtle">{description}</Dialog.Description> : null}
            </div>
            <Dialog.Close className="rounded-lg p-1.5 text-subtle hover:bg-bg-overlay hover:text-base" aria-label="Close">
              <XMarkIcon className="h-5 w-5" />
            </Dialog.Close>
          </div>
          <div className="grid gap-4 px-5 py-5">{children}</div>
          <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3.5">{footer}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Quick due dates, then a calendar. */
function DueField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const quick = [
    { label: 'Today', v: inDays(0) },
    { label: 'Tomorrow', v: inDays(1) },
    { label: 'In 3 days', v: inDays(3) },
    { label: 'Next week', v: inDays(7) },
  ];
  return (
    <div>
      <div className="mb-1.5 flex flex-wrap gap-1.5">
        {quick.map((q) => (
          <button
            key={q.label}
            type="button"
            onClick={() => onChange(q.v)}
            className={cn('h-7 rounded-full border px-2.5 text-xs font-medium transition-colors', value === q.v ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted hover:border-border-strong hover:text-base')}
          >
            {q.label}
          </button>
        ))}
      </div>
      <input type="date" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Due date" className={fieldInput} />
    </div>
  );
}

function memberOptions(members: Member[], meId: string | undefined) {
  return members
    .slice()
    .sort((a, b) => Number(b.userId === meId) - Number(a.userId === meId))
    .map((m) => ({ value: m.userId, label: m.userId === meId ? `${personName(m)} (me)` : personName(m) }));
}

/** Title, owner, due date and priority of a task to be created. */
function NextStepFields({ value, onChange, members, autoFocus }: { value: Required<Omit<NextStepInput, 'dueAt'>> & { due: string }; onChange: (v: Required<Omit<NextStepInput, 'dueAt'>> & { due: string }) => void; members: Member[]; autoFocus?: boolean }) {
  const me = useAppSelector(selectAuthUser);
  return (
    <div className="grid gap-3">
      <div>
        <Label htmlFor="next-title">Next step</Label>
        <input id="next-title" autoFocus={autoFocus} value={value.title} onChange={(e) => onChange({ ...value, title: e.target.value })} placeholder="e.g. Send the deck, book a meeting" className={fieldInput} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Owner</Label>
          <SelectMenu ariaLabel="Owner" value={value.assigneeId} onChange={(v) => onChange({ ...value, assigneeId: v })} options={memberOptions(members, me?.id)} />
        </div>
        <div>
          <Label>Priority</Label>
          <SelectMenu
            ariaLabel="Priority"
            value={value.priority}
            onChange={(v) => onChange({ ...value, priority: v as TaskPriority })}
            options={PRIORITY.map((p) => ({ value: p.value, label: p.label, leading: <span className={cn('h-2 w-2 rounded-full', p.tone)} /> }))}
          />
        </div>
      </div>
      <div>
        <Label>Due</Label>
        <DueField value={value.due} onChange={(due) => onChange({ ...value, due })} />
      </div>
    </div>
  );
}

const emptyStep = (meId: string | undefined) => ({ title: '', assigneeId: meId ?? '', priority: 'normal' as TaskPriority, due: inDays(2) });

// ── Health ─────────────────────────────────────────────────────────────────

const FLAG: Record<HealthFlag, { label: string; tone: string; hint: string }> = {
  overdue: { label: 'Overdue', tone: 'bg-danger/10 text-danger', hint: 'A task on it is late' },
  stale: { label: 'Going stale', tone: 'bg-warning/15 text-warning', hint: 'No contact for longer than this stage allows' },
  no_next_step: { label: 'No next step', tone: 'bg-warning/15 text-warning', hint: 'Nothing is planned with them' },
  no_lead: { label: 'No lead', tone: 'bg-bg-overlay text-muted', hint: 'Nobody is responsible for it' },
};

export function HealthBadges({ health, compact }: { health: Health | null | undefined; compact?: boolean }) {
  if (!health?.flags.length) return null;
  const order: HealthFlag[] = ['overdue', 'no_lead', 'stale', 'no_next_step'];
  const flags = order.filter((f) => health.flags.includes(f));
  if (compact) {
    const worst = flags[0]!;
    return <span className={cn('h-2 w-2 shrink-0 rounded-full', worst === 'overdue' ? 'bg-danger' : worst === 'no_lead' ? 'bg-subtle' : 'bg-warning')} title={flags.map((f) => FLAG[f].label).join(', ')} aria-label={flags.map((f) => FLAG[f].label).join(', ')} />;
  }
  return (
    <span className="inline-flex flex-wrap gap-1">
      {flags.map((f) => (
        <span key={f} title={FLAG[f].hint} className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold', FLAG[f].tone)}>
          {f === 'overdue' ? <ExclamationTriangleIcon className="h-3 w-3" /> : null}
          {FLAG[f].label}
        </span>
      ))}
    </span>
  );
}

// ── Moving stages ──────────────────────────────────────────────────────────

/**
 * Move an organisation to a stage, asking for what the stage requires: a next
 * step for open stages (when nothing is planned yet), a reason for lost.
 * Returns `move(org, stageId)` and the dialog to render.
 */
export function useStageMove(workspaceId: string, stages: Stage[]) {
  const me = useAppSelector(selectAuthUser);
  const { data: members = [] } = useMembersQuery(workspaceId);
  const [update, { isLoading }] = useUpdateOrganisationMutation();
  const [pending, setPending] = useState<{ orgId: string; orgName: string; stage: Stage; needs: 'next' | 'reason' } | null>(null);
  const [step, setStep] = useState(emptyStep(me?.id));
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const move = async (org: { id: string; name: string; health?: Health | null; tasks?: Task[] }, stageId: string) => {
    const stage = stages.find((s) => s.id === stageId);
    if (!stage) return;
    const openTasks = org.tasks ? org.tasks.filter((t) => t.status === 'open').length : org.health?.openTasks ?? 0;
    const ask = (needs: 'next' | 'reason') => {
      setStep(emptyStep(me?.id));
      setReason('');
      setError(null);
      setPending({ orgId: org.id, orgName: org.name, stage, needs });
    };
    if (stage.kind === 'lost') return ask('reason');
    if (stage.kind === 'open' && stage.requiresNextStep && openTasks === 0) return ask('next');
    try {
      await update({ workspaceId, id: org.id, body: { stageId } }).unwrap();
    } catch (err) {
      // The server knows best (someone may have closed the last task meanwhile).
      if ((err as { data?: { error?: { code?: string } } }).data?.error?.code === 'crm-next-step-required') ask('next');
    }
  };

  const confirm = async () => {
    if (!pending) return;
    if (pending.needs === 'reason' && !reason.trim()) return setError('Say why, so the team learns from it.');
    if (pending.needs === 'next' && !step.title.trim()) return setError('Say what happens next.');
    setError(null);
    try {
      await update({
        workspaceId,
        id: pending.orgId,
        body: {
          stageId: pending.stage.id,
          ...(pending.needs === 'reason' ? { lostReason: reason.trim() } : {}),
          ...(pending.needs === 'next' ? { nextStep: { title: step.title.trim(), assigneeId: step.assigneeId, priority: step.priority, dueAt: toIsoDate(step.due) } } : {}),
        },
      }).unwrap();
      setPending(null);
    } catch {
      setError('Could not move it. Try again.');
    }
  };

  const dialog = (
    <CrmDialog
      open={!!pending}
      onOpenChange={(o) => !o && setPending(null)}
      title={pending ? `Move ${pending.orgName} to ${pending.stage.name}` : ''}
      description={pending?.needs === 'reason' ? 'Why did we lose it? It goes on the record and into the win/loss report.' : 'Every organisation in play has a next step with an owner.'}
      footer={
        <>
          <Button variant="secondary" size="md" onClick={() => setPending(null)}>
            Cancel
          </Button>
          <Button variant="primary" size="md" onClick={() => void confirm()} disabled={isLoading}>
            {isLoading ? 'Moving…' : 'Move it'}
          </Button>
        </>
      }
    >
      {pending ? (
        <div className="flex items-center gap-2 rounded-xl bg-bg-overlay/60 px-3 py-2 text-[13px] text-muted">
          <StageDot stage={pending.stage} /> Moving to <span className="font-semibold text-base">{pending.stage.name}</span>
        </div>
      ) : null}
      {pending?.needs === 'reason' ? (
        <div>
          <Label htmlFor="lost-reason">Reason</Label>
          <textarea id="lost-reason" autoFocus rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Went with another ticketing platform; budget; no events planned this year" className={cn(fieldInput, 'h-auto py-2')} />
        </div>
      ) : pending ? (
        <NextStepFields value={step} onChange={setStep} members={members} autoFocus />
      ) : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
    </CrmDialog>
  );

  return { move, dialog };
}

// ── Tasks ──────────────────────────────────────────────────────────────────

/** Finish a task: what happened (logged), and optionally the next step. */
function CompleteDialog({ task, workspaceId, onClose }: { task: Task | null; workspaceId: string; onClose: () => void }) {
  const me = useAppSelector(selectAuthUser);
  const { data: members = [] } = useMembersQuery(workspaceId);
  const [update, { isLoading }] = useUpdateTaskMutation();
  const [outcome, setOutcome] = useState('');
  const [logAs, setLogAs] = useState<string>('call');
  const [withNext, setWithNext] = useState(true);
  const [step, setStep] = useState(emptyStep(me?.id));
  const [error, setError] = useState<string | null>(null);
  const [lastId, setLastId] = useState<string | null>(null);
  if (task && task.id !== lastId) {
    setLastId(task.id);
    setOutcome('');
    setLogAs('call');
    setWithNext(true);
    setStep(emptyStep(me?.id));
    setError(null);
  }

  const submit = async () => {
    if (!task) return;
    if (!outcome.trim()) return setError('Say what happened. It goes on the record.');
    if (withNext && !step.title.trim()) return setError('Say what happens next, or untick "Plan the next step".');
    setError(null);
    try {
      await update({
        workspaceId,
        orgId: task.organisationId,
        id: task.id,
        body: {
          status: 'done',
          outcome: outcome.trim(),
          logAs,
          ...(withNext ? { next: { title: step.title.trim(), assigneeId: step.assigneeId, priority: step.priority, dueAt: toIsoDate(step.due) } } : {}),
        },
      }).unwrap();
      onClose();
    } catch (err) {
      setError((err as { data?: { error?: { message?: string } } }).data?.error?.message ?? 'Could not save it.');
    }
  };

  return (
    <CrmDialog
      open={!!task}
      onOpenChange={(o) => !o && onClose()}
      title="Done — what happened?"
      description={task ? `“${task.title}”${task.organisation ? ` for ${task.organisation.name}` : ''}` : undefined}
      width={560}
      footer={
        <>
          <Button variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" size="md" onClick={() => void submit()} disabled={isLoading}>
            {isLoading ? 'Saving…' : 'Mark done'}
          </Button>
        </>
      }
    >
      <div>
        <Label>How did it happen?</Label>
        <div className="flex flex-wrap gap-1.5">
          {LOG_KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              onClick={() => setLogAs(k.value)}
              className={cn('flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[13px] font-medium', logAs === k.value ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted hover:text-base')}
            >
              <k.icon className="h-4 w-4" /> {k.label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <Label htmlFor="outcome">Outcome</Label>
        <textarea id="outcome" autoFocus rows={3} value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="e.g. Spoke to Bwalya, they want a demo next week" className={cn(fieldInput, 'h-auto py-2')} />
      </div>
      <label className="flex items-center gap-2 text-sm font-medium text-base">
        <input type="checkbox" checked={withNext} onChange={(e) => setWithNext(e.target.checked)} className="h-4 w-4 rounded border-border-strong accent-[#2747d8]" />
        Plan the next step
      </label>
      {withNext ? <NextStepFields value={step} onChange={setStep} members={members} /> : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
    </CrmDialog>
  );
}

/** Hand a task to someone else, saying why (it's on the record). */
function HandOverDialog({ task, workspaceId, onClose }: { task: Task | null; workspaceId: string; onClose: () => void }) {
  const me = useAppSelector(selectAuthUser);
  const { data: members = [] } = useMembersQuery(workspaceId);
  const [update, { isLoading }] = useUpdateTaskMutation();
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (!task || !to) return setError('Choose who takes it.');
    try {
      await update({ workspaceId, orgId: task.organisationId, id: task.id, body: { assigneeId: to, ...(reason.trim() ? { reason: reason.trim() } : {}) } }).unwrap();
      setTo('');
      setReason('');
      onClose();
    } catch (err) {
      setError((err as { data?: { error?: { message?: string } } }).data?.error?.message ?? 'Could not hand it over.');
    }
  };
  return (
    <CrmDialog
      open={!!task}
      onOpenChange={(o) => !o && onClose()}
      title="Hand over"
      description={task ? `“${task.title}” — now with ${task.assignee ? personName(task.assignee) : 'nobody'}` : undefined}
      footer={
        <>
          <Button variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" size="md" onClick={() => void submit()} disabled={isLoading}>
            Hand over
          </Button>
        </>
      }
    >
      <div>
        <Label>To</Label>
        <SelectMenu ariaLabel="New owner" value={to} onChange={setTo} options={[{ value: '', label: 'Choose a teammate' }, ...memberOptions(members.filter((m) => m.userId !== task?.assignee?.id), me?.id)]} />
      </div>
      <div>
        <Label htmlFor="handover-reason">Why (optional)</Label>
        <input id="handover-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. She knows the owner" className={fieldInput} />
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
    </CrmDialog>
  );
}

/** Drop a task that no longer needs doing (a reason is required). */
function DropDialog({ task, workspaceId, onClose }: { task: Task | null; workspaceId: string; onClose: () => void }) {
  const [update, { isLoading }] = useUpdateTaskMutation();
  const [reason, setReason] = useState('');
  const submit = async () => {
    if (!task || !reason.trim()) return;
    await update({ workspaceId, orgId: task.organisationId, id: task.id, body: { status: 'cancelled', reason: reason.trim() } }).unwrap().catch(() => undefined);
    setReason('');
    onClose();
  };
  return (
    <CrmDialog
      open={!!task}
      onOpenChange={(o) => !o && onClose()}
      title="Drop this task"
      description="It stays on the record with your reason."
      footer={
        <>
          <Button variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" size="md" onClick={() => void submit()} disabled={isLoading || !reason.trim()}>
            Drop it
          </Button>
        </>
      }
    >
      <div>
        <Label htmlFor="drop-reason">Why doesn't it need doing?</Label>
        <input id="drop-reason" autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. They replied by email instead" className={fieldInput} />
      </div>
    </CrmDialog>
  );
}

function dueTone(task: Task) {
  const due = relativeDue(task.dueAt);
  if (!due) return null;
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1 text-xs font-semibold', task.overdue ? 'text-danger' : due.tone === 'amber' ? 'text-warning' : 'text-muted')}>
      <CalendarIcon className="h-3.5 w-3.5" />
      {due.label}
    </span>
  );
}

/** One task: tick (finish with outcome), title, owner, due, menu. */
export function TaskRow({ task, workspaceId, showOrganisation, onComplete, onHandOver, onDrop }: { task: Task; workspaceId: string; showOrganisation?: boolean | undefined; onComplete: (t: Task) => void; onHandOver: (t: Task) => void; onDrop: (t: Task) => void }) {
  const me = useAppSelector(selectAuthUser);
  const [update] = useUpdateTaskMutation();
  const [del] = useDeleteTaskMutation();
  const [menu, setMenu] = useState(false);
  const done = task.status !== 'open';
  return (
    <li className={cn('group flex items-start gap-3 px-5 py-3', task.escalated && !done && 'bg-danger/[0.03]')}>
      <button
        type="button"
        onClick={() => (done ? void update({ workspaceId, orgId: task.organisationId, id: task.id, body: { status: 'open' } }) : onComplete(task))}
        aria-label={done ? 'Reopen' : 'Mark done'}
        className={cn(
          'mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition-colors',
          done ? 'border-success bg-success text-white' : 'border-border-strong hover:border-success hover:bg-success/10'
        )}
      >
        {done ? <CheckIcon className="h-3 w-3" strokeWidth={3} /> : null}
      </button>
      <div className="min-w-0 flex-1">
        <p className={cn('text-sm font-medium', done ? 'text-subtle line-through' : 'text-base')}>
          {task.priority === 'high' && !done ? <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-danger align-middle" title="High priority" /> : null}
          {task.title}
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-subtle">
          {showOrganisation && task.organisation ? <span className="font-medium text-muted">{task.organisation.name}</span> : null}
          {done ? (
            <span>
              {task.status === 'cancelled' ? 'Dropped' : 'Done'} {timeAgo(task.completedAt)}
              {task.completedBy ? ` by ${personName(task.completedBy)}` : ''}
              {task.status === 'done' && task.onTime === false ? <span className="ml-1 text-danger">· late</span> : null}
            </span>
          ) : task.createdBy && task.createdBy.id !== task.assignee?.id ? (
            <span>from {personName(task.createdBy)}</span>
          ) : null}
          {task.escalated && !done ? <span className="font-semibold text-danger">Escalated</span> : null}
        </p>
        {done && task.outcome ? <p className="mt-1 text-[13px] text-muted">{task.outcome}</p> : null}
      </div>
      {!done ? dueTone(task) : null}
      {task.assignee ? (
        <span title={personName(task.assignee) + (task.assignee.id === me?.id ? ' (you)' : '')}>
          <Avatar name={personName(task.assignee)} src={task.assignee.avatarUrl} size={24} />
        </span>
      ) : null}
      {!done ? (
        <Popover
          open={menu}
          onOpenChange={setMenu}
          align="end"
          width={200}
          trigger={
            <button type="button" aria-label="Task options" className="rounded-md p-1 text-subtle opacity-0 hover:bg-bg-overlay hover:text-base focus:opacity-100 group-hover:opacity-100">
              <EllipsisHorizontalIcon className="h-4 w-4" />
            </button>
          }
        >
          <div className="p-1">
            {[
              { label: 'Hand over…', icon: ArrowsRightLeftIcon, run: () => onHandOver(task) },
              { label: 'Due tomorrow', icon: CalendarIcon, run: () => void update({ workspaceId, orgId: task.organisationId, id: task.id, body: { dueAt: toIsoDate(inDays(1)) } }) },
              { label: 'Due next week', icon: CalendarIcon, run: () => void update({ workspaceId, orgId: task.organisationId, id: task.id, body: { dueAt: toIsoDate(inDays(7)) } }) },
              { label: 'Drop it…', icon: XMarkIcon, run: () => onDrop(task) },
              { label: 'Delete', icon: TrashIcon, run: () => void del({ workspaceId, orgId: task.organisationId, id: task.id }), danger: true },
            ].map((a) => (
              <button
                key={a.label}
                type="button"
                onClick={() => {
                  setMenu(false);
                  a.run();
                }}
                className={cn('flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-bg-overlay', a.danger ? 'text-danger' : 'text-base')}
              >
                <a.icon className="h-4 w-4" /> {a.label}
              </button>
            ))}
          </div>
        </Popover>
      ) : null}
    </li>
  );
}

/** Rows plus the dialogs they open, for any list of tasks. */
export function TaskList({ tasks, workspaceId, showOrganisation, empty }: { tasks: Task[]; workspaceId: string; showOrganisation?: boolean | undefined; empty?: ReactNode }) {
  const [completing, setCompleting] = useState<Task | null>(null);
  const [handing, setHanding] = useState<Task | null>(null);
  const [dropping, setDropping] = useState<Task | null>(null);
  return (
    <>
      {tasks.length ? (
        <ul className="divide-y divide-border">
          {tasks.map((t) => (
            <TaskRow key={t.id} task={t} workspaceId={workspaceId} showOrganisation={showOrganisation} onComplete={setCompleting} onHandOver={setHanding} onDrop={setDropping} />
          ))}
        </ul>
      ) : (
        empty ?? null
      )}
      <CompleteDialog task={completing} workspaceId={workspaceId} onClose={() => setCompleting(null)} />
      <HandOverDialog task={handing} workspaceId={workspaceId} onClose={() => setHanding(null)} />
      <DropDialog task={dropping} workspaceId={workspaceId} onClose={() => setDropping(null)} />
    </>
  );
}

/** The record page's tasks: open first, a quick add, and the recently finished. */
export function TasksPanel({ orgId, tasks, workspaceId }: { orgId: string; tasks: Task[]; workspaceId: string }) {
  const me = useAppSelector(selectAuthUser);
  const { data: members = [] } = useMembersQuery(workspaceId);
  const [create, { isLoading }] = useCreateTaskMutation();
  const [adding, setAdding] = useState(false);
  const [step, setStep] = useState(emptyStep(me?.id));
  const [showDone, setShowDone] = useState(false);
  const open = tasks.filter((t) => t.status === 'open');
  const done = tasks.filter((t) => t.status !== 'open');

  const add = async () => {
    if (!step.title.trim()) return;
    await create({ workspaceId, orgId, body: { title: step.title.trim(), assigneeId: step.assigneeId, priority: step.priority, dueAt: toIsoDate(step.due) } }).unwrap();
    setStep(emptyStep(me?.id));
    setAdding(false);
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-bg-surface">
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-base">Next steps</h2>
          <p className="mt-0.5 text-xs text-subtle">{open.length ? `${open.length} open · each has one owner` : 'Nothing planned. Every organisation in play needs a next step.'}</p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setAdding((a) => !a)} className="gap-1">
          <PlusIcon className="h-4 w-4" /> Task
        </Button>
      </div>
      {adding ? (
        <div className="grid gap-3 border-b border-border bg-bg-overlay/30 px-5 py-4">
          <NextStepFields value={step} onChange={setStep} members={members} autoFocus />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={() => void add()} disabled={isLoading || !step.title.trim()}>
              Add task
            </Button>
          </div>
        </div>
      ) : null}
      <TaskList tasks={open} workspaceId={workspaceId} empty={!adding ? <p className="px-5 py-5 text-sm text-warning">No next step yet. Add one so it doesn't go cold.</p> : null} />
      {done.length ? (
        <div className="border-t border-border">
          <button type="button" onClick={() => setShowDone((s) => !s)} className="w-full px-5 py-2.5 text-left text-xs font-semibold text-subtle hover:text-base">
            {showDone ? 'Hide' : 'Show'} {done.length} finished
          </button>
          {showDone ? <TaskList tasks={done} workspaceId={workspaceId} /> : null}
        </div>
      ) : null}
    </div>
  );
}

// ── Discussion ─────────────────────────────────────────────────────────────

const MENTION = /@\[([^\]]+)\]\(([^)]+)\)/g;

/** Comment text with @mentions shown as names. */
function CommentBody({ body }: { body: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of body.matchAll(MENTION)) {
    if (m.index! > last) parts.push(body.slice(last, m.index));
    parts.push(
      <span key={m.index} className="rounded bg-primary/10 px-1 font-medium text-primary">
        @{m[1]}
      </span>
    );
    last = m.index! + m[0].length;
  }
  parts.push(body.slice(last));
  return <p className="whitespace-pre-wrap text-sm text-base">{parts}</p>;
}

/** The team's conversation about an organisation. Type @ to mention someone. */
export function Discussion({ orgId, workspaceId }: { orgId: string; workspaceId: string }) {
  const me = useAppSelector(selectAuthUser);
  const { data: comments = [], isLoading } = useCommentsQuery({ workspaceId, orgId });
  const { data: members = [] } = useMembersQuery(workspaceId);
  const [create, { isLoading: posting }] = useCreateCommentMutation();
  const [remove] = useDeleteCommentMutation();
  const [text, setText] = useState('');
  const [mentionQ, setMentionQ] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLTextAreaElement>(null);
  // Names picked from the list, so "@Mwila" in the box becomes a real mention on send.
  const [picked, setPicked] = useState<{ name: string; id: string }[]>([]);

  const matches = useMemo(() => (mentionQ === null ? [] : members.filter((m) => personName(m).toLowerCase().includes(mentionQ.toLowerCase())).slice(0, 6)), [mentionQ, members]);

  const onChange = (v: string) => {
    setText(v);
    const caret = ref.current?.selectionStart ?? v.length;
    const m = /(?:^|\s)@([\w.-]*)$/.exec(v.slice(0, caret));
    setMentionQ(m ? m[1]! : null);
    setActive(0);
  };

  const pick = (m: Member) => {
    const el = ref.current;
    const caret = el?.selectionStart ?? text.length;
    const before = text.slice(0, caret).replace(/@([\w.-]*)$/, `@${personName(m)} `);
    setText(before + text.slice(caret));
    setPicked((p) => [...p.filter((x) => x.id !== m.userId), { name: personName(m), id: m.userId }]);
    setMentionQ(null);
    requestAnimationFrame(() => el?.focus());
  };

  const send = async () => {
    let body = text.trim();
    if (!body) return;
    for (const p of picked) body = body.split(`@${p.name}`).join(`@[${p.name}](${p.id})`);
    await create({ workspaceId, orgId, body }).unwrap();
    setText('');
    setPicked([]);
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-bg-surface">
      <div className="border-b border-border px-5 py-3.5">
        <h2 className="text-sm font-semibold text-base">Discussion</h2>
        <p className="mt-0.5 text-xs text-subtle">The team's notes and questions about this organisation. @mention someone to bring them in.</p>
      </div>
      {isLoading ? (
        <p className="px-5 py-6 text-sm text-subtle">Loading…</p>
      ) : comments.length ? (
        <ul className="divide-y divide-border">
          {comments.map((c) => (
            <li key={c.id} className="group flex gap-3 px-5 py-4">
              <Avatar name={c.author ? personName(c.author) : '?'} src={c.author?.avatarUrl ?? null} size={30} />
              <div className="min-w-0 flex-1">
                <p className="mb-1 text-[13px]">
                  <span className="font-semibold text-base">{c.author ? personName(c.author) : 'Someone'}</span>
                  <span className="text-subtle"> · {timeAgo(c.createdAt)}</span>
                </p>
                <CommentBody body={c.body} />
              </div>
              {c.author?.id === me?.id ? (
                <button type="button" onClick={() => void remove({ workspaceId, orgId, id: c.id })} aria-label="Delete comment" className="h-fit rounded-md p-1 text-subtle opacity-0 hover:bg-danger/10 hover:text-danger group-hover:opacity-100">
                  <TrashIcon className="h-4 w-4" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-5 py-6 text-sm text-subtle">No discussion yet.</p>
      )}
      <div className="relative border-t border-border px-5 py-4">
        <textarea
          ref={ref}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (mentionQ !== null && matches.length) {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                return setActive((i) => Math.min(matches.length - 1, i + 1));
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                return setActive((i) => Math.max(0, i - 1));
              }
              if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault();
                return pick(matches[active]!);
              }
              if (e.key === 'Escape') return setMentionQ(null);
            }
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void send();
          }}
          rows={3}
          placeholder="Write a comment… type @ to mention"
          className={cn(fieldInput, 'h-auto py-2')}
        />
        {mentionQ !== null && matches.length ? (
          <ul className="absolute bottom-full left-5 z-20 mb-1 w-64 rounded-xl border border-border bg-bg-surface p-1 shadow-[0_12px_32px_rgba(0,0,0,0.14)]">
            {matches.map((m, i) => (
              <li key={m.userId}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(m)} className={cn('flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm', i === active ? 'bg-bg-overlay' : '')}>
                  <Avatar name={personName(m)} src={m.avatarUrl} size={22} />
                  <span className="truncate text-base">{personName(m)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="mt-2 flex items-center justify-between">
          <span className="text-[11px] text-subtle">⌘↵ to send</span>
          <Button variant="primary" size="sm" onClick={() => void send()} disabled={posting || !text.trim()}>
            Comment
          </Button>
        </div>
      </div>
    </div>
  );
}
