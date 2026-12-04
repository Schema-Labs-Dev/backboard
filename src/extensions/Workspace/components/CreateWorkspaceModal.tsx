// New workspace: a name, and what it's for. The type decides which sections
// it shows (the CRM, sprints, the roadmap…); admins can change them later.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { CheckCircleIcon } from '@heroicons/react/24/solid';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { useAppDispatch } from '~/hooks/useAppDispatch';
import { useAppSelector } from '~/hooks/useAppSelector';
import { cn } from '~/common/utils/cn';
import {
  createWorkspaceThunk,
  selectCreateWorkspaceInProgress,
  selectCreateWorkspaceError,
} from '../duck/workspaceDuck';
import translations from '../translations/en.json';
import Button from '~/common/components/Button';
import type { WorkspaceType } from '../api';
import { MODULE_INFO, WORKSPACE_TYPES } from '../workspaceTypes';
import { WorkspaceTypeIcon } from './WorkspaceTypeBadge';

interface CreateWorkspaceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function CreateWorkspaceModal({ open, onOpenChange }: CreateWorkspaceModalProps) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const inProgress = useAppSelector(selectCreateWorkspaceInProgress);
  const error = useAppSelector(selectCreateWorkspaceError);

  const [name, setName] = useState('');
  const [type, setType] = useState<WorkspaceType>('company');
  const chosen = WORKSPACE_TYPES.find((t) => t.value === type)!;

  const isBlockedByWorkspaceLimit = error?.code === 'workspace-creation-limit-reached';
  const errorText = isBlockedByWorkspaceLimit
    ? translations['CreateWorkspaceModal.errorUpgradeAllOwnedWorkspaces']
    : error?.message || translations['CreateWorkspaceModal.errorGeneric'];

  const reset = () => {
    setName('');
    setType('company');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const result = await dispatch(createWorkspaceThunk({ name: name.trim(), type }));
    if (createWorkspaceThunk.fulfilled.match(result)) {
      reset();
      onOpenChange(false);
      navigate(`/workspaces/${result.payload.id}/home`);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px]" />
        <Dialog.Content
          className="fixed left-1/2 top-[7vh] z-50 max-h-[86vh] w-[min(720px,94vw)] -translate-x-1/2 overflow-y-auto rounded-2xl border border-border bg-bg-surface shadow-[0_24px_64px_rgba(0,0,0,0.22)] focus:outline-none"
          aria-describedby="create-workspace-description"
        >
          <form onSubmit={handleSubmit} noValidate>
            <div className="flex items-start justify-between border-b border-border px-6 py-5">
              <div>
                <Dialog.Title className="text-lg font-semibold text-base">New workspace</Dialog.Title>
                <p id="create-workspace-description" className="mt-0.5 text-sm text-subtle">
                  A home for one team or one kind of work. Pick what it's for and it shows the right tools.
                </p>
              </div>
              <Dialog.Close className="rounded-lg p-1.5 text-subtle hover:bg-bg-overlay hover:text-base" aria-label="Close">
                <XMarkIcon className="h-5 w-5" />
              </Dialog.Close>
            </div>

            <div className="space-y-6 px-6 py-6">
              <div>
                <label htmlFor="workspace-name" className="mb-1.5 block text-[13px] font-medium text-muted">
                  Name
                </label>
                <input
                  id="workspace-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Engineering, Partnerships"
                  required
                  autoFocus
                  className="h-10 w-full rounded-[10px] border border-border bg-bg-surface px-3 text-sm text-base placeholder:text-subtle focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10"
                />
              </div>

              <div>
                <p className="mb-2 text-[13px] font-medium text-muted">What's it for?</p>
                <div role="radiogroup" aria-label="Workspace type" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {WORKSPACE_TYPES.map((t) => {
                    const selected = t.value === type;
                    return (
                      <button
                        key={t.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setType(t.value)}
                        className={cn(
                          'relative flex flex-col items-start gap-2.5 rounded-xl border p-3.5 text-left transition-colors',
                          selected ? 'border-primary bg-primary/[0.04]' : 'border-border hover:border-border-strong hover:bg-bg-overlay/50'
                        )}
                      >
                        {selected ? <CheckCircleIcon className="absolute right-2.5 top-2.5 h-[18px] w-[18px] text-primary" aria-hidden /> : null}
                        <WorkspaceTypeIcon type={t.value} />
                        <span>
                          <span className="block text-sm font-semibold text-base">{t.label}</span>
                          <span className="mt-0.5 block text-xs leading-snug text-subtle">{t.description}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl bg-bg-overlay/60 px-4 py-3">
                <p className="text-xs font-medium text-muted">Comes with</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-bg-surface px-2.5 py-1 text-xs font-medium text-base ring-1 ring-border">Boards</span>
                  {MODULE_INFO.filter((m) => chosen.modules[m.value]).map((m) => (
                    <span key={m.value} className="rounded-full bg-bg-surface px-2.5 py-1 text-xs font-medium text-base ring-1 ring-border">
                      {m.label}
                    </span>
                  ))}
                </div>
                <p className="mt-2 text-xs text-subtle">Switch sections on or off later in workspace settings.</p>
              </div>

              {error ? (
                <div className="space-y-1">
                  <p className="text-sm text-danger">{errorText}</p>
                  {isBlockedByWorkspaceLimit && error.data?.upgradeUrl ? (
                    <button type="button" onClick={() => navigate(error.data!.upgradeUrl!)} className="text-sm text-primary underline underline-offset-2">
                      {translations['CreateWorkspaceModal.upgradeWorkspaceLink']}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="flex justify-end gap-2 border-t border-border px-6 py-4">
              <Dialog.Close asChild>
                <Button type="button" variant="secondary" size="md" onClick={reset}>
                  Cancel
                </Button>
              </Dialog.Close>
              <Button type="submit" variant="primary" size="md" disabled={inProgress || !name.trim()}>
                {inProgress ? 'Creating…' : 'Create workspace'}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
