// Workspace settings: its name, what it's for, which sections it shows, and
// deleting it. Owners and admins only (the server enforces the same).
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CheckCircleIcon } from '@heroicons/react/24/solid';
import apiClient from '~/common/api/client';
import Button from '~/common/components/Button';
import { Page, PageHeader, Panel, PanelHeader } from '~/common/components/ui';
import { cn } from '~/common/utils/cn';
import { useAppDispatch } from '~/hooks/useAppDispatch';
import { useAppSelector } from '~/hooks/useAppSelector';
import { fetchWorkspacesThunk, selectWorkspaces, workspaceUpdated } from '../duck/workspaceDuck';
import type { Workspace, WorkspaceModule, WorkspaceModules, WorkspaceType } from '../api';
import { MODULE_INFO, typeInfo, WORKSPACE_TYPES } from '../workspaceTypes';
import { WorkspaceTypeIcon } from '../components/WorkspaceTypeBadge';

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cn('relative h-6 w-10 shrink-0 rounded-full transition-colors', on ? 'bg-primary' : 'bg-border-strong')}
    >
      <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-all', on ? 'left-[18px]' : 'left-0.5')} />
    </button>
  );
}

export default function WorkspaceSettingsPage() {
  const { workspaceId = '' } = useParams<{ workspaceId: string }>();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const workspace = useAppSelector(selectWorkspaces).find((w) => w.id === workspaceId);

  const [name, setName] = useState('');
  const [type, setType] = useState<WorkspaceType>('company');
  const [modules, setModules] = useState<WorkspaceModules>(typeInfo('company').modules);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmName, setConfirmName] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!workspace) return;
    setName(workspace.name);
    setType(workspace.type ?? 'company');
    setModules(workspace.modules ?? typeInfo(workspace.type).modules);
  }, [workspace?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!workspace) return <Page><p className="text-sm text-subtle">Loading…</p></Page>;
  const canManage = workspace.callerRole === 'OWNER' || workspace.callerRole === 'ADMIN';
  if (!canManage) {
    return (
      <Page>
        <PageHeader title="Workspace settings" />
        <Panel className="px-5 py-8 text-center text-sm text-subtle">Only owners and admins can change this workspace.</Panel>
      </Page>
    );
  }

  const dirty =
    name.trim() !== workspace.name ||
    type !== (workspace.type ?? 'company') ||
    JSON.stringify(modules) !== JSON.stringify(workspace.modules ?? typeInfo(workspace.type).modules);

  const pickType = (t: WorkspaceType) => {
    setType(t);
    // A new type brings its sections; anything switched on by hand stays on.
    const preset = typeInfo(t).modules;
    setModules((m) => Object.fromEntries(Object.keys(m).map((k) => [k, preset[k as WorkspaceModule] || m[k as WorkspaceModule]])) as WorkspaceModules);
  };

  const save = async () => {
    if (!name.trim()) return setError('Give it a name.');
    setSaving(true);
    setError(null);
    try {
      // The client unwraps the response, so this is the body: { data: workspace }.
      const body = (await apiClient.patch(`/workspaces/${workspace.id}`, { name: name.trim(), type, modules })) as unknown as { data: Workspace };
      dispatch(workspaceUpdated({ ...workspace, ...body.data }));
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
    } catch {
      setError('Could not save. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await apiClient.delete(`/workspaces/${workspace.id}`);
      await dispatch(fetchWorkspacesThunk());
      navigate('/workspaces', { replace: true });
    } catch {
      setDeleting(false);
      setError('Could not delete the workspace.');
    }
  };

  return (
    <Page>
      <PageHeader
        title="Workspace settings"
        description={workspace.name}
        actions={
          <Button variant="primary" size="md" disabled={!dirty || saving} onClick={() => void save()}>
            {saving ? 'Saving…' : saved ? 'Saved' : 'Save changes'}
          </Button>
        }
      />
      {error ? <p className="-mt-3 mb-4 text-sm text-danger">{error}</p> : null}

      <div className="space-y-6">
        <Panel>
          <PanelHeader title="General" />
          <div className="flex items-center gap-4 px-5 py-5">
            <WorkspaceTypeIcon type={type} size={48} />
            <div className="flex-1">
              <label htmlFor="ws-name" className="mb-1.5 block text-[13px] font-medium text-muted">
                Name
              </label>
              <input
                id="ws-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-10 w-full max-w-md rounded-[10px] border border-border bg-bg-surface px-3 text-sm text-base focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10"
              />
            </div>
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="What it's for" hint="Sets the sections and board templates people see first." />
          <div role="radiogroup" aria-label="Workspace type" className="grid grid-cols-1 gap-2.5 p-5 sm:grid-cols-2 lg:grid-cols-3">
            {WORKSPACE_TYPES.map((t) => {
              const selected = t.value === type;
              return (
                <button
                  key={t.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => pickType(t.value)}
                  className={cn(
                    'relative flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors',
                    selected ? 'border-primary bg-primary/[0.04]' : 'border-border hover:border-border-strong hover:bg-bg-overlay/50'
                  )}
                >
                  {selected ? <CheckCircleIcon className="absolute right-2.5 top-2.5 h-[18px] w-[18px] text-primary" aria-hidden /> : null}
                  <WorkspaceTypeIcon type={t.value} />
                  <span className="pr-5">
                    <span className="block text-sm font-semibold text-base">{t.label}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-subtle">{t.description}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Sections" hint="Turn tools on or off for everyone in this workspace. Nothing is deleted when a section is off." />
          <ul className="divide-y divide-border">
            <li className="flex items-center justify-between gap-4 px-5 py-3.5">
              <div>
                <p className="text-sm font-medium text-base">Boards</p>
                <p className="text-xs text-subtle">Always on.</p>
              </div>
              <Toggle on onChange={() => undefined} label="Boards" />
            </li>
            {MODULE_INFO.map((m) => (
              <li key={m.value} className="flex items-center justify-between gap-4 px-5 py-3.5">
                <div>
                  <p className="text-sm font-medium text-base">{m.label}</p>
                  <p className="text-xs text-subtle">{m.description}</p>
                </div>
                <Toggle on={modules[m.value]} onChange={(v) => setModules((x) => ({ ...x, [m.value]: v }))} label={m.label} />
              </li>
            ))}
          </ul>
        </Panel>

        {workspace.callerRole === 'OWNER' ? (
          <Panel className="border-danger/30">
            <PanelHeader title="Delete this workspace" hint="Its boards, cards and CRM records go with it. This can't be undone." />
            <div className="flex flex-wrap items-end gap-3 px-5 py-4">
              <div className="flex-1">
                <label htmlFor="ws-confirm" className="mb-1.5 block text-xs text-muted">
                  Type <span className="font-semibold text-base">{workspace.name}</span> to confirm
                </label>
                <input
                  id="ws-confirm"
                  value={confirmName}
                  onChange={(e) => setConfirmName(e.target.value)}
                  className="h-9 w-full max-w-sm rounded-[10px] border border-border bg-bg-surface px-3 text-sm text-base focus:border-danger focus:outline-none focus:ring-4 focus:ring-danger/10"
                />
              </div>
              <Button
                variant="secondary"
                size="md"
                disabled={confirmName !== workspace.name || deleting}
                onClick={() => void remove()}
                className="!border-danger/40 !text-danger hover:!bg-danger/10"
              >
                {deleting ? 'Deleting…' : 'Delete workspace'}
              </Button>
            </div>
          </Panel>
        ) : null}
      </div>
    </Page>
  );
}
