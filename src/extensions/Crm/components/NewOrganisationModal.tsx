// Add an organisation: the essentials up front (name, type, stage, who looks
// after it), the rest on its page.
import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { XMarkIcon } from '@heroicons/react/24/outline';
import Button from '~/common/components/Button';
import { useAppSelector } from '~/hooks/useAppSelector';
import { selectAuthUser } from '~/extensions/Auth/duck/authDuck';
import { useCreateOrganisationMutation, useMembersQuery, useStagesQuery, type Priority } from '../crm.api';
import { SelectMenu } from '~/common/components/ui/menus';
import { AssigneePicker, AssigneeStack, fieldInput, Label, PriorityMark, StageDot, TYPES } from './parts';

export default function NewOrganisationModal({
  workspaceId,
  open,
  onOpenChange,
  defaultStageId,
  onCreated,
}: {
  workspaceId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultStageId?: string | undefined;
  onCreated?: (id: string) => void;
}) {
  const me = useAppSelector(selectAuthUser);
  const { data: stages = [] } = useStagesQuery(workspaceId);
  const { data: members = [] } = useMembersQuery(workspaceId);
  const [create, { isLoading }] = useCreateOrganisationMutation();

  const [name, setName] = useState('');
  const [type, setType] = useState('partner');
  const [stageId, setStageId] = useState<string>('');
  const [city, setCity] = useState('Lusaka');
  const [tier, setTier] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [instagram, setInstagram] = useState('');
  const [assignees, setAssignees] = useState<string[] | null>(null);
  const [lead, setLead] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const chosen = assignees ?? (me?.id ? [me.id] : []);
  const chosenLead = lead ?? chosen[0];

  const reset = () => {
    setName('');
    setType('partner');
    setStageId('');
    setCity('Lusaka');
    setTier('');
    setPriority('medium');
    setInstagram('');
    setAssignees(null);
    setLead(undefined);
    setError(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Give it a name.');
    setError(null);
    try {
      const ordered = chosenLead ? [chosenLead, ...chosen.filter((x) => x !== chosenLead)] : chosen;
      const org = await create({
        workspaceId,
        body: {
          name: name.trim(),
          type,
          stageId: stageId || defaultStageId || stages[0]?.id || null,
          city: city || null,
          tier: tier || null,
          priority,
          instagram: instagram || null,
          assigneeIds: ordered,
        },
      }).unwrap();
      reset();
      onOpenChange(false);
      onCreated?.(org.id);
    } catch {
      setError('Could not add it. Try again.');
    }
  };

  const selectedAssignees = members
    .filter((m) => chosen.includes(m.userId))
    .map((m) => ({ ...m, isLead: m.userId === chosenLead }))
    .sort((a, b) => Number(b.isLead) - Number(a.isLead));

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#17153b]/30 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed left-1/2 top-[12vh] z-50 w-[min(560px,92vw)] -translate-x-1/2 rounded-2xl border border-border bg-bg-surface shadow-[0_24px_64px_rgba(23,21,59,0.22)] focus:outline-none">
          <form onSubmit={submit}>
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <Dialog.Title className="text-base font-semibold text-base">New organisation</Dialog.Title>
                <Dialog.Description className="mt-0.5 text-xs text-subtle">A partner, venue, event holder or creator. The rest goes on its page.</Dialog.Description>
              </div>
              <Dialog.Close className="rounded-lg p-1.5 text-subtle hover:bg-bg-overlay hover:text-base" aria-label="Close">
                <XMarkIcon className="h-5 w-5" />
              </Dialog.Close>
            </div>

            <div className="grid gap-4 px-5 py-5">
              <div>
                <Label htmlFor="org-name">Name</Label>
                <input id="org-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. The Library Shhh" className={fieldInput} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Type</Label>
                  <SelectMenu ariaLabel="Type" value={type} onChange={setType} options={TYPES.map((t) => ({ value: t.value, label: t.label }))} />
                </div>
                <div>
                  <Label>Stage</Label>
                  <SelectMenu ariaLabel="Stage" value={stageId || defaultStageId || stages[0]?.id || ''} onChange={setStageId} options={stages.map((st) => ({ value: st.id, label: st.name, leading: <StageDot stage={st} /> }))} />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label htmlFor="org-city">City</Label>
                  <input id="org-city" value={city} onChange={(e) => setCity(e.target.value)} className={fieldInput} />
                </div>
                <div>
                  <Label>Tier</Label>
                  <SelectMenu ariaLabel="Tier" value={tier} onChange={setTier} options={[{ value: '', label: 'None' }, { value: 'A', label: 'A' }, { value: 'B', label: 'B' }, { value: 'C', label: 'C' }]} />
                </div>
                <div>
                  <Label>Priority</Label>
                  <SelectMenu ariaLabel="Priority" value={priority} onChange={(v) => setPriority(v as Priority)} options={(['high', 'medium', 'low'] as const).map((p) => ({ value: p, label: p[0]!.toUpperCase() + p.slice(1), leading: <PriorityMark priority={p} /> }))} />
                </div>
              </div>
              <div>
                <Label htmlFor="org-ig">Instagram</Label>
                <input id="org-ig" value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@handle" className={fieldInput} />
              </div>
              <div>
                <Label>Looked after by</Label>
                <AssigneePicker
                  members={members}
                  value={chosen}
                  lead={chosenLead}
                  onChange={(ids, l) => {
                    setAssignees(ids);
                    setLead(l);
                  }}
                  trigger={
                    <span className="flex h-9 items-center gap-2 rounded-lg border border-dashed border-border-strong px-2.5 text-sm text-muted hover:border-primary hover:text-base">
                      <AssigneeStack assignees={selectedAssignees} />
                      <span>{chosen.length ? 'Change' : 'Assign people'}</span>
                    </span>
                  }
                />
              </div>
              {error ? <p className="text-sm text-danger">{error}</p> : null}
            </div>

            <div className="flex justify-end gap-2 border-t border-border px-5 py-3.5">
              <Dialog.Close asChild>
                <Button type="button" variant="secondary" size="md">
                  Cancel
                </Button>
              </Dialog.Close>
              <Button type="submit" variant="primary" size="md" disabled={isLoading}>
                {isLoading ? 'Adding…' : 'Add organisation'}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
