// Small pieces every CRM screen uses: types and their labels, the stage dot,
// stacked assignee avatars, the assignee picker, dates, and the field input.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CheckIcon, StarIcon } from '@heroicons/react/24/outline';
import { StarIcon as StarSolid } from '@heroicons/react/24/solid';
import { Avatar } from '~/common/components/ui';
import { cn } from '~/common/utils/cn';
import type { Assignee, Member, Priority, Stage } from '../crm.api';

export const TYPES: { value: string; label: string }[] = [
  { value: 'partner', label: 'Partner' },
  { value: 'venue', label: 'Venue' },
  { value: 'event_holder', label: 'Event holder' },
  { value: 'creator', label: 'Creator' },
  { value: 'sponsor', label: 'Sponsor' },
  { value: 'media', label: 'Media' },
  { value: 'other', label: 'Other' },
];

export const typeLabel = (t: string) => TYPES.find((x) => x.value === t)?.label ?? t.replace(/_/g, ' ');

export const PRIORITY_LABEL: Record<Priority, string> = { high: 'High', medium: 'Medium', low: 'Low' };

export function PriorityMark({ priority }: { priority: Priority }) {
  const bars = priority === 'high' ? 3 : priority === 'medium' ? 2 : 1;
  return (
    <span className="inline-flex items-end gap-[2px]" title={`${PRIORITY_LABEL[priority]} priority`} aria-label={`${PRIORITY_LABEL[priority]} priority`}>
      {[1, 2, 3].map((i) => (
        <span
          key={i}
          className={cn('w-[3px] rounded-sm', i <= bars ? (priority === 'high' ? 'bg-danger' : 'bg-base/70') : 'bg-border-strong')}
          style={{ height: 4 + i * 3 }}
        />
      ))}
    </span>
  );
}

export function StageDot({ stage, className }: { stage: Pick<Stage, 'color'> | undefined; className?: string }) {
  return <span className={cn('inline-block h-2 w-2 shrink-0 rounded-full', className)} style={{ backgroundColor: stage?.color ?? '#a5a3bc' }} />;
}

export function StagePill({ stage }: { stage: Stage | undefined }) {
  if (!stage) return <span className="text-xs text-subtle">No stage</span>;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-bg-surface px-2 py-0.5 text-xs font-medium text-base">
      <StageDot stage={stage} />
      {stage.name}
    </span>
  );
}

export const personName = (p: { name: string | null; email: string }) => p.name?.trim() || p.email.split('@')[0] || p.email;

/** Faces, overlapping, lead first; "+3" when there are more. */
export function AssigneeStack({ assignees, max = 3, size = 24 }: { assignees: Assignee[]; max?: number; size?: number }) {
  if (!assignees.length) return <span className="text-xs text-subtle">Unassigned</span>;
  const shown = assignees.slice(0, max);
  return (
    <span className="flex items-center" title={assignees.map((a) => personName(a) + (a.isLead ? ' (lead)' : '')).join(', ')}>
      {shown.map((a, i) => (
        <span key={a.userId} className={cn('rounded-full ring-2 ring-bg-surface', i > 0 && '-ml-1.5')}>
          <Avatar name={personName(a)} src={a.avatarUrl} size={size} />
        </span>
      ))}
      {assignees.length > max ? (
        <span className="-ml-1.5 flex items-center justify-center rounded-full bg-bg-overlay text-[10px] font-semibold text-muted ring-2 ring-bg-surface" style={{ width: size, height: size }}>
          +{assignees.length - max}
        </span>
      ) : null}
    </span>
  );
}

/** Closes when clicking outside or pressing Escape. */
export function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return { open, setOpen, ref };
}

/**
 * Pick any number of people; the star marks the lead. Changes are applied as
 * you click (the caller saves them).
 */
export function AssigneePicker({
  members,
  value,
  lead,
  onChange,
  trigger,
}: {
  members: Member[];
  value: string[];
  lead: string | undefined;
  onChange: (userIds: string[], leadId: string | undefined) => void;
  trigger: ReactNode;
}) {
  const { open, setOpen, ref } = usePopover();
  const [q, setQ] = useState('');
  const shown = members.filter((m) => personName(m).toLowerCase().includes(q.toLowerCase()) || m.email.toLowerCase().includes(q.toLowerCase()));
  const toggle = (id: string) => {
    const next = value.includes(id) ? value.filter((x) => x !== id) : [...value, id];
    const nextLead = lead && next.includes(lead) ? lead : next[0];
    onChange(next, nextLead);
  };
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((o) => !o)} className="rounded-lg" aria-haspopup="listbox" aria-expanded={open}>
        {trigger}
      </button>
      {open ? (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-72 rounded-xl border border-border bg-bg-surface p-1.5 shadow-[0_12px_32px_rgba(23,21,59,0.14)]">
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Find a teammate"
            className="mb-1 h-9 w-full rounded-lg border border-border bg-bg-overlay px-2.5 text-sm text-base outline-none placeholder:text-subtle focus:border-primary"
          />
          <ul role="listbox" aria-multiselectable="true" className="max-h-64 overflow-y-auto">
            {shown.map((m) => {
              const on = value.includes(m.userId);
              const isLead = on && lead === m.userId;
              return (
                <li key={m.userId} role="option" aria-selected={on} className="flex items-center gap-1">
                  <button type="button" onClick={() => toggle(m.userId)} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-bg-overlay">
                    <span className={cn('flex h-4 w-4 shrink-0 items-center justify-center rounded border', on ? 'border-primary bg-primary text-white' : 'border-border-strong')}>
                      {on ? <CheckIcon className="h-3 w-3" strokeWidth={3} /> : null}
                    </span>
                    <Avatar name={personName(m)} src={m.avatarUrl} size={24} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-base">{personName(m)}</span>
                      <span className="block truncate text-[11px] text-subtle">{m.email}</span>
                    </span>
                  </button>
                  {on ? (
                    <button
                      type="button"
                      onClick={() => onChange(value, m.userId)}
                      title={isLead ? 'Lead' : 'Make lead'}
                      aria-label={isLead ? `${personName(m)} is the lead` : `Make ${personName(m)} the lead`}
                      className="rounded-md p-1.5 text-subtle hover:bg-bg-overlay hover:text-warning"
                    >
                      {isLead ? <StarSolid className="h-4 w-4 text-warning" /> : <StarIcon className="h-4 w-4" />}
                    </button>
                  ) : null}
                </li>
              );
            })}
            {!shown.length ? <li className="px-2 py-3 text-center text-xs text-subtle">No one matches</li> : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

const DAY = 864e5;

/** "Today", "Tomorrow", "In 3 days", "2 days overdue", or a date. */
export function relativeDue(iso: string | null): { label: string; tone: 'red' | 'amber' | 'neutral' } | null {
  if (!iso) return null;
  const due = new Date(iso);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const days = Math.floor((new Date(due).setHours(0, 0, 0, 0) - start.getTime()) / DAY);
  if (days < 0) return { label: days === -1 ? 'Yesterday' : `${-days} days overdue`, tone: 'red' };
  if (days === 0) return { label: 'Today', tone: 'amber' };
  if (days === 1) return { label: 'Tomorrow', tone: 'neutral' };
  if (days < 7) return { label: `In ${days} days`, tone: 'neutral' };
  return { label: due.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), tone: 'neutral' };
}

export function timeAgo(iso: string | null): string {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: s > 300 * 86400 ? 'numeric' : undefined });
}

export const fieldInput =
  'h-9 w-full rounded-lg border border-border bg-bg-surface px-2.5 text-sm text-base outline-none placeholder:text-subtle focus:border-primary focus:ring-2 focus:ring-primary/15';

export function Label({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-[12px] font-medium text-muted">
      {children}
    </label>
  );
}
