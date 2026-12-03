// One organisation: what it is, who looks after it, the people there, what
// happened and what's next. Edits save as you leave a field.
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArchiveBoxIcon,
  ArrowLeftIcon,
  ArrowPathIcon,
  ChatBubbleLeftEllipsisIcon,
  CheckIcon,
  EnvelopeIcon,
  MapPinIcon,
  PencilSquareIcon,
  PhoneIcon,
  PlusIcon,
  SparklesIcon,
  TrashIcon,
  UserGroupIcon,
} from '@heroicons/react/24/outline';
import Button from '~/common/components/Button';
import Spinner from '~/common/components/Spinner';
import { Avatar, Chip, Panel, PanelHeader } from '~/common/components/ui';
import { cn } from '~/common/utils/cn';
import { useAppSelector } from '~/hooks/useAppSelector';
import { selectAuthUser } from '~/extensions/Auth/duck/authDuck';
import {
  useCreateContactMutation,
  useDeleteContactMutation,
  useDeleteOrganisationMutation,
  useLogActivityMutation,
  useMembersQuery,
  useOrganisationQuery,
  useSetAssigneesMutation,
  useStagesQuery,
  useUpdateActivityMutation,
  useUpdateOrganisationMutation,
  type Activity,
  type ActivityKind,
  type OrganisationDetail,
  type OrganisationFields,
  type Priority,
} from '../crm.api';
import { AssigneePicker, AssigneeStack, fieldInput, personName, PriorityMark, relativeDue, StageDot, timeAgo, TYPES, typeLabel } from '../components/parts';

const KINDS: { value: ActivityKind; label: string; icon: typeof PhoneIcon }[] = [
  { value: 'note', label: 'Note', icon: PencilSquareIcon },
  { value: 'call', label: 'Call', icon: PhoneIcon },
  { value: 'whatsapp', label: 'WhatsApp', icon: ChatBubbleLeftEllipsisIcon },
  { value: 'email', label: 'Email', icon: EnvelopeIcon },
  { value: 'meeting', label: 'Meeting', icon: UserGroupIcon },
  { value: 'visit', label: 'Visit', icon: MapPinIcon },
];

const kindIcon = (k: ActivityKind) => (k === 'stage_change' ? ArrowPathIcon : k === 'created' ? SparklesIcon : KINDS.find((x) => x.value === k)?.icon ?? PencilSquareIcon);
const kindVerb: Record<ActivityKind, string> = {
  note: 'added a note',
  call: 'logged a call',
  whatsapp: 'logged a WhatsApp',
  email: 'logged an email',
  meeting: 'logged a meeting',
  visit: 'logged a visit',
  stage_change: 'moved it',
  created: 'added this organisation',
};

/** A text field that saves when you leave it, if it changed. */
function InlineField({
  label,
  value,
  onSave,
  placeholder,
  multiline,
  href,
}: {
  label: string;
  value: string | null;
  onSave: (v: string | null) => void;
  placeholder?: string;
  multiline?: boolean;
  href?: (v: string) => string;
}) {
  const [v, setV] = useState(value ?? '');
  useEffect(() => setV(value ?? ''), [value]);
  const save = () => {
    const next = v.trim() || null;
    if (next !== (value ?? null)) onSave(next);
  };
  return (
    <div className="grid grid-cols-[104px_1fr] items-start gap-2 py-1">
      <span className="pt-1.5 text-[12px] font-medium text-subtle">{label}</span>
      <div className="flex min-w-0 items-center gap-1">
        {multiline ? (
          <textarea
            value={v}
            onChange={(e) => setV(e.target.value)}
            onBlur={save}
            placeholder={placeholder ?? 'Add…'}
            rows={3}
            className="w-full resize-y rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-sm text-base outline-none placeholder:text-subtle hover:border-border focus:border-primary focus:bg-bg-surface"
          />
        ) : (
          <input
            value={v}
            onChange={(e) => setV(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            placeholder={placeholder ?? 'Add…'}
            className="h-8 w-full min-w-0 rounded-lg border border-transparent bg-transparent px-2 text-sm text-base outline-none placeholder:text-subtle hover:border-border focus:border-primary focus:bg-bg-surface"
          />
        )}
        {href && value ? (
          <a href={href(value)} target="_blank" rel="noreferrer" className="shrink-0 rounded px-1 text-xs font-medium text-primary hover:underline">
            Open
          </a>
        ) : null}
      </div>
    </div>
  );
}

function SelectField({ label, value, options, onSave }: { label: string; value: string; options: { value: string; label: string }[]; onSave: (v: string) => void }) {
  return (
    <div className="grid grid-cols-[104px_1fr] items-center gap-2 py-1">
      <span className="text-[12px] font-medium text-subtle">{label}</span>
      <select value={value} onChange={(e) => onSave(e.target.value)} className="h-8 w-full rounded-lg border border-transparent bg-transparent px-1.5 text-sm text-base outline-none hover:border-border focus:border-primary">
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

const igUrl = (v: string) => (v.startsWith('http') ? v : `https://instagram.com/${v.replace(/^@/, '')}`);
const webUrl = (v: string) => (v.startsWith('http') ? v : `https://${v}`);

function Composer({ org, workspaceId }: { org: OrganisationDetail; workspaceId: string }) {
  const me = useAppSelector(selectAuthUser);
  const { data: members = [] } = useMembersQuery(workspaceId);
  const [log, { isLoading }] = useLogActivityMutation();
  const [kind, setKind] = useState<ActivityKind>('note');
  const [body, setBody] = useState('');
  const [nextStep, setNextStep] = useState('');
  const [due, setDue] = useState('');
  const [owner, setOwner] = useState('');
  const [contactId, setContactId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim() && !nextStep.trim()) return setError('Write what happened or what comes next.');
    setError(null);
    try {
      await log({
        workspaceId,
        orgId: org.id,
        body: {
          kind,
          ...(body.trim() ? { body: body.trim() } : {}),
          ...(nextStep.trim() ? { nextStep: nextStep.trim() } : {}),
          ...(due ? { dueAt: new Date(`${due}T09:00:00`).toISOString() } : {}),
          ...(owner ? { ownerId: owner } : {}),
          ...(contactId ? { contactId } : {}),
        },
      }).unwrap();
      setBody('');
      setNextStep('');
      setDue('');
      setContactId('');
    } catch {
      setError('Could not save it. Try again.');
    }
  };

  return (
    <Panel>
      <form onSubmit={submit}>
        <div className="flex flex-wrap gap-1 border-b border-border px-3 py-2">
          {KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              onClick={() => setKind(k.value)}
              className={cn(
                'flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors',
                kind === k.value ? 'bg-primary/10 text-primary' : 'text-muted hover:bg-bg-overlay hover:text-base'
              )}
            >
              <k.icon className="h-4 w-4" />
              {k.label}
            </button>
          ))}
        </div>
        <div className="grid gap-3 px-4 py-3">
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={3}
            placeholder={kind === 'note' ? 'What should the team know?' : 'What happened?'}
            className="w-full resize-y rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm text-base outline-none placeholder:text-subtle focus:border-primary focus:ring-2 focus:ring-primary/15"
          />
          <div className="grid gap-2 sm:grid-cols-[1fr_150px_170px]">
            <input value={nextStep} onChange={(e) => setNextStep(e.target.value)} placeholder="Next step (optional), e.g. Send the deck" className={fieldInput} />
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due" className={fieldInput} />
            <select value={owner} onChange={(e) => setOwner(e.target.value)} aria-label="Who does the next step" className={fieldInput}>
              <option value="">{me ? 'Me' : 'Owner'}</option>
              {members
                .filter((m) => m.userId !== me?.id)
                .map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {personName(m)}
                  </option>
                ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {org.contacts.length ? (
              <select value={contactId} onChange={(e) => setContactId(e.target.value)} aria-label="With" className={cn(fieldInput, 'w-auto')}>
                <option value="">With: no one in particular</option>
                {org.contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    With {c.name}
                  </option>
                ))}
              </select>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-3">
              {error ? <span className="text-xs text-danger">{error}</span> : null}
              <Button type="submit" variant="primary" size="md" disabled={isLoading}>
                {isLoading ? 'Saving…' : 'Log it'}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </Panel>
  );
}

function TimelineItem({ a, workspaceId, orgId, contactName }: { a: Activity; workspaceId: string; orgId: string; contactName?: string | undefined }) {
  const [updateActivity] = useUpdateActivityMutation();
  const Icon = kindIcon(a.kind);
  const due = relativeDue(a.dueAt);
  const who = a.actor ? personName(a.actor) : 'Someone';
  return (
    <li className="relative flex gap-3 pb-5 last:pb-0">
      <span className="absolute left-[15px] top-8 h-[calc(100%-24px)] w-px bg-border last:hidden" aria-hidden="true" />
      <span className={cn('relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full border', a.kind === 'stage_change' || a.kind === 'created' ? 'border-border bg-bg-overlay text-subtle' : 'border-primary/20 bg-primary/10 text-primary')}>
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <p className="text-[13px] text-muted">
          <span className="font-semibold text-base">{who}</span> {kindVerb[a.kind]}
          {a.kind === 'stage_change' && a.body ? <span className="font-medium text-base"> {a.body}</span> : null}
          {contactName ? <span> with {contactName}</span> : null}
          <span className="text-subtle"> · {timeAgo(a.occurredAt)}</span>
        </p>
        {a.body && a.kind !== 'stage_change' ? <p className="mt-1.5 whitespace-pre-wrap rounded-xl border border-border bg-bg-surface px-3 py-2 text-sm text-base">{a.body}</p> : null}
        {a.nextStep || a.dueAt ? (
          <div className={cn('mt-2 flex items-center gap-2 rounded-xl border px-3 py-2 text-sm', a.doneAt ? 'border-border bg-bg-overlay/60 text-subtle' : 'border-warning/30 bg-warning/5 text-base')}>
            <button
              type="button"
              onClick={() => void updateActivity({ workspaceId, orgId, id: a.id, body: { done: !a.doneAt } })}
              aria-label={a.doneAt ? 'Mark as not done' : 'Mark as done'}
              className={cn('flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border', a.doneAt ? 'border-success bg-success text-white' : 'border-border-strong bg-bg-surface hover:border-success')}
            >
              {a.doneAt ? <CheckIcon className="h-3 w-3" strokeWidth={3} /> : null}
            </button>
            <span className={cn('min-w-0 flex-1', a.doneAt && 'line-through')}>{a.nextStep ?? 'Follow up'}</span>
            {a.owner ? <span className="shrink-0 text-xs text-subtle">{personName(a.owner)}</span> : null}
            {due && !a.doneAt ? <span className={cn('shrink-0 text-xs font-semibold', due.tone === 'red' ? 'text-danger' : due.tone === 'amber' ? 'text-warning' : 'text-muted')}>{due.label}</span> : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

function Contacts({ org, workspaceId }: { org: OrganisationDetail; workspaceId: string }) {
  const [create, { isLoading }] = useCreateContactMutation();
  const [remove] = useDeleteContactMutation();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', role: '', phone: '', email: '' });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    await create({ workspaceId, orgId: org.id, body: { name: form.name.trim(), role: form.role || null, phone: form.phone || null, email: form.email || null, isPrimary: !org.contacts.length } });
    setForm({ name: '', role: '', phone: '', email: '' });
    setAdding(false);
  };
  return (
    <Panel>
      <PanelHeader
        title="Contacts"
        hint={org.contacts.length ? `${org.contacts.length} ${org.contacts.length === 1 ? 'person' : 'people'}` : 'Who we talk to there'}
        actions={
          <button type="button" onClick={() => setAdding((a) => !a)} className="rounded-lg p-1.5 text-subtle hover:bg-bg-overlay hover:text-base" aria-label="Add contact">
            <PlusIcon className="h-4 w-4" />
          </button>
        }
      />
      <ul className="divide-y divide-border">
        {org.contacts.map((c) => (
          <li key={c.id} className="group flex items-start gap-3 px-5 py-3">
            <Avatar name={c.name} size={32} />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-base">
                {c.name}
                {c.isPrimary ? <Chip tone="blue">Main</Chip> : null}
              </p>
              {c.role ? <p className="text-xs text-subtle">{c.role}</p> : null}
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
                {c.phone ? (
                  <a href={`tel:${c.phone}`} className="text-primary hover:underline">
                    {c.phone}
                  </a>
                ) : null}
                {c.whatsapp ? (
                  <a href={`https://wa.me/${c.whatsapp.replace(/[^\d]/g, '')}`} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                    WhatsApp
                  </a>
                ) : null}
                {c.email ? (
                  <a href={`mailto:${c.email}`} className="text-primary hover:underline">
                    {c.email}
                  </a>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.confirm(`Remove ${c.name}?`) && void remove({ workspaceId, orgId: org.id, id: c.id })}
              className="rounded-md p-1 text-subtle opacity-0 hover:bg-danger/10 hover:text-danger group-hover:opacity-100"
              aria-label={`Remove ${c.name}`}
            >
              <TrashIcon className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
      {adding ? (
        <form onSubmit={submit} className="grid gap-2 border-t border-border px-5 py-4">
          <input autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name" className={fieldInput} />
          <input value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} placeholder="Role, e.g. Events manager" className={fieldInput} />
          <div className="grid grid-cols-2 gap-2">
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Phone" className={fieldInput} />
            <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Email" className={fieldInput} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={isLoading || !form.name.trim()}>
              Add contact
            </Button>
          </div>
        </form>
      ) : !org.contacts.length ? (
        <p className="px-5 py-4 text-sm text-subtle">No contacts yet.</p>
      ) : null}
    </Panel>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Panel>
      <PanelHeader title={title} />
      <div className="px-3 py-2">{children}</div>
    </Panel>
  );
}

export default function CrmOrganisationPage() {
  const { workspaceId = '', orgId = '' } = useParams<{ workspaceId: string; orgId: string }>();
  const navigate = useNavigate();
  const { data: org, isLoading, isError } = useOrganisationQuery({ workspaceId, id: orgId });
  const { data: stages = [] } = useStagesQuery(workspaceId);
  const { data: members = [] } = useMembersQuery(workspaceId);
  const [update] = useUpdateOrganisationMutation();
  const [setAssignees] = useSetAssigneesMutation();
  const [del] = useDeleteOrganisationMutation();
  const [name, setName] = useState('');
  useEffect(() => setName(org?.name ?? ''), [org?.name]);

  if (isLoading && !org)
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner size="md" className="text-primary" />
      </div>
    );
  if (isError || !org)
    return (
      <div className="px-6 py-16 text-center">
        <p className="text-sm font-semibold text-base">This organisation isn't here</p>
        <Link to={`/workspaces/${workspaceId}/crm`} className="mt-2 inline-block text-sm text-primary hover:underline">
          Back to the pipeline
        </Link>
      </div>
    );

  const save = (body: Partial<OrganisationFields> & { archived?: boolean }) => void update({ workspaceId, id: org.id, body });
  const stage = stages.find((s) => s.id === org.stageId);
  const contactName = (id: string | null) => (id ? org.contacts.find((c) => c.id === id)?.name : undefined);
  const lead = org.assignees.find((a) => a.isLead)?.userId;
  const open = org.activities.filter((a) => (a.nextStep || a.dueAt) && !a.doneAt);

  return (
    <div className="mx-auto w-full max-w-[1280px] px-6 py-8">
      <Link to={`/workspaces/${workspaceId}/crm`} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-subtle hover:text-base">
        <ArrowLeftIcon className="h-4 w-4" />
        Pipeline
      </Link>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && name.trim() !== org.name && save({ name: name.trim() })}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            aria-label="Name"
            className="-ml-2 w-full rounded-lg border border-transparent bg-transparent px-2 text-[26px] font-semibold tracking-[-0.02em] text-base outline-none hover:border-border focus:border-primary"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-2 py-1 text-sm">
              <StageDot stage={stage} />
              <select value={org.stageId ?? ''} onChange={(e) => save({ stageId: e.target.value })} aria-label="Stage" className="cursor-pointer appearance-none bg-transparent font-medium text-base outline-none">
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <Chip>{typeLabel(org.type)}</Chip>
            {org.tier ? <Chip tone="blue">Tier {org.tier}</Chip> : null}
            <span className="inline-flex items-center gap-1.5 text-xs text-subtle">
              <PriorityMark priority={org.priority} /> {org.priority} priority
            </span>
            {org.archivedAt ? <Chip tone="amber">Archived</Chip> : null}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="md" onClick={() => save({ archived: !org.archivedAt })} className="gap-1.5">
            <ArchiveBoxIcon className="h-4 w-4" />
            {org.archivedAt ? 'Restore' : 'Archive'}
          </Button>
          <Button
            variant="ghost"
            size="md"
            onClick={async () => {
              if (!window.confirm(`Delete ${org.name} and its history? This can't be undone. Archive keeps it.`)) return;
              try {
                await del({ workspaceId, id: org.id }).unwrap();
                navigate(`/workspaces/${workspaceId}/crm`);
              } catch {
                window.alert('Only workspace admins can delete. Archive it instead.');
              }
            }}
            className="!text-danger hover:!bg-danger/10"
            aria-label="Delete"
          >
            <TrashIcon className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid content-start gap-6">
          {open.length ? (
            <Panel className="border-warning/30">
              <PanelHeader title="Open follow-ups" hint={`${open.length} to do`} />
              <ul className="divide-y divide-border">
                {open.map((a) => {
                  const due = relativeDue(a.dueAt);
                  return (
                    <li key={a.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                      <span className="min-w-0 flex-1 text-base">{a.nextStep ?? 'Follow up'}</span>
                      {a.owner ? <span className="text-xs text-subtle">{personName(a.owner)}</span> : null}
                      {due ? <span className={cn('text-xs font-semibold', due.tone === 'red' ? 'text-danger' : due.tone === 'amber' ? 'text-warning' : 'text-muted')}>{due.label}</span> : null}
                    </li>
                  );
                })}
              </ul>
            </Panel>
          ) : null}

          <Composer org={org} workspaceId={workspaceId} />

          <Panel>
            <PanelHeader title="History" hint="Everything logged, newest first" />
            <ol className="px-5 py-5">
              {org.activities.map((a) => (
                <TimelineItem key={a.id} a={a} workspaceId={workspaceId} orgId={org.id} contactName={contactName(a.contactId)} />
              ))}
            </ol>
          </Panel>
        </div>

        <div className="grid content-start gap-6">
          <Panel>
            <PanelHeader title="Looked after by" hint="The star is the lead" />
            <div className="px-5 py-4">
              <AssigneePicker
                members={members}
                value={org.assignees.map((a) => a.userId)}
                lead={lead}
                onChange={(ids, l) => void setAssignees({ workspaceId, id: org.id, userIds: ids, ...(l ? { leadId: l } : {}) })}
                trigger={
                  <span className="flex min-h-9 flex-wrap items-center gap-2 rounded-lg border border-dashed border-border-strong px-2.5 py-1.5 text-sm text-muted hover:border-primary hover:text-base">
                    <AssigneeStack assignees={org.assignees} max={5} />
                    <span>{org.assignees.length ? 'Change' : 'Assign people'}</span>
                  </span>
                }
              />
              {org.assignees.length ? (
                <ul className="mt-3 grid gap-1.5">
                  {org.assignees.map((a) => (
                    <li key={a.userId} className="flex items-center gap-2 text-sm">
                      <Avatar name={personName(a)} src={a.avatarUrl} size={22} />
                      <span className="text-base">{personName(a)}</span>
                      {a.isLead ? <Chip tone="amber">Lead</Chip> : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </Panel>

          <Contacts org={org} workspaceId={workspaceId} />

          <Section title="Details">
            <SelectField label="Type" value={org.type} options={TYPES} onSave={(v) => save({ type: v })} />
            <SelectField label="Tier" value={org.tier ?? ''} options={[{ value: '', label: 'None' }, { value: 'A', label: 'A' }, { value: 'B', label: 'B' }, { value: 'C', label: 'C' }]} onSave={(v) => save({ tier: v || null })} />
            <SelectField label="Priority" value={org.priority} options={[{ value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }]} onSave={(v) => save({ priority: v as Priority })} />
            <InlineField label="Segment" value={org.segment} onSave={(v) => save({ segment: v })} />
            <InlineField label="City" value={org.city} onSave={(v) => save({ city: v })} />
            <InlineField label="Region" value={org.region} onSave={(v) => save({ region: v })} />
            <InlineField label="Phone" value={org.phone} onSave={(v) => save({ phone: v })} href={(v) => `tel:${v}`} />
            <InlineField label="Email" value={org.email} onSave={(v) => save({ email: v })} href={(v) => `mailto:${v}`} />
            <InlineField label="Website" value={org.website} onSave={(v) => save({ website: v })} href={webUrl} />
            <InlineField label="Instagram" value={org.instagram} onSave={(v) => save({ instagram: v })} placeholder="@handle" href={igUrl} />
            <InlineField label="Followers" value={org.instagramFollowers} onSave={(v) => save({ instagramFollowers: v })} placeholder="e.g. 12.4K" />
            <InlineField label="TikTok" value={org.tiktok} onSave={(v) => save({ tiktok: v })} />
            <InlineField label="Facebook" value={org.facebook} onSave={(v) => save({ facebook: v })} href={webUrl} />
            <InlineField label="Source" value={org.source} onSave={(v) => save({ source: v })} placeholder="Where we found them" />
          </Section>

          <Section title="Notes">
            <InlineField label="What we found" value={org.whatWeFound} onSave={(v) => save({ whatWeFound: v })} multiline />
            <InlineField label="Public contact" value={org.publicContact} onSave={(v) => save({ publicContact: v })} multiline />
            <InlineField label="Notes" value={org.notes} onSave={(v) => save({ notes: v })} multiline />
          </Section>

          <Panel>
            <PanelHeader title="Linked cards" hint="Work on the boards for this organisation" />
            {org.cards.length ? (
              <ul className="divide-y divide-border">
                {org.cards.map((c) => (
                  <li key={c.id}>
                    <Link to={`/c/${c.shortId ?? c.id}`} className="block px-5 py-2.5 hover:bg-bg-overlay/60">
                      <p className={cn('text-sm font-medium text-base', c.archived && 'line-through opacity-60')}>{c.title}</p>
                      <p className="text-xs text-subtle">
                        {c.boardTitle} · {c.listTitle}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-4 text-sm text-subtle">Link a card from its menu on any board.</p>
            )}
          </Panel>

          <p className="px-1 text-xs text-subtle">
            Added {timeAgo(org.createdAt)} · Updated {timeAgo(org.updatedAt)}
          </p>
        </div>
      </div>
    </div>
  );
}
