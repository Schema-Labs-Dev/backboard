// Every workspace you're in: what it's for, who's in it, how much is going on.
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRightIcon, Cog6ToothIcon, PlusIcon, RectangleStackIcon, UsersIcon } from '@heroicons/react/24/outline';
import { useAppDispatch } from '~/hooks/useAppDispatch';
import { useAppSelector } from '~/hooks/useAppSelector';
import { selectActiveWorkspace, selectWorkspaces, selectWorkspacesStatus, setActiveWorkspace } from '../../duck/workspaceDuck';
import CreateWorkspaceModal from '../../components/CreateWorkspaceModal';
import { WorkspaceTypeIcon } from '../../components/WorkspaceTypeBadge';
import { MODULE_INFO, typeInfo } from '../../workspaceTypes';
import Button from '~/common/components/Button';
import { Avatar, Page, PageHeader } from '~/common/components/ui';
import { cn } from '~/common/utils/cn';

const ROLE_LABEL: Record<string, string> = { OWNER: 'Owner', ADMIN: 'Admin', MEMBER: 'Member', VIEWER: 'Viewer', GUEST: 'Guest' };

export default function WorkspaceListPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const workspaces = useAppSelector(selectWorkspaces);
  const active = useAppSelector(selectActiveWorkspace);
  const status = useAppSelector(selectWorkspacesStatus);
  const [showCreateModal, setShowCreateModal] = useState(false);
  // ⌘K "New …" lands here with ?new=1: open the dialog, then drop the flag.
  const [newParams, setNewParams] = useSearchParams();
  useEffect(() => {
    if (newParams.get('new') === '1') {
      setShowCreateModal(true);
      newParams.delete('new');
      setNewParams(newParams, { replace: true });
    }
  }, [newParams, setNewParams]);

  const open = (workspaceId: string, path = 'home') => {
    dispatch(setActiveWorkspace(workspaceId));
    navigate(`/workspaces/${workspaceId}/${path}`);
  };

  return (
    <Page wide>
      <PageHeader
        title="Workspaces"
        description="Each team or kind of work gets its own space, with the tools it needs."
        actions={
          <Button variant="primary" size="md" onClick={() => setShowCreateModal(true)}>
            <PlusIcon className="h-4 w-4" /> New workspace
          </Button>
        }
      />

      {status === 'loading' && workspaces.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[214px] animate-pulse rounded-2xl border border-border bg-bg-surface" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {workspaces.map((ws) => {
            const info = typeInfo(ws.type);
            const modules = ws.modules ?? info.modules;
            const canManage = ws.callerRole === 'OWNER' || ws.callerRole === 'ADMIN';
            const isActive = ws.id === active?.id;
            return (
              <div
                key={ws.id}
                role="link"
                tabIndex={0}
                onClick={() => open(ws.id)}
                onKeyDown={(e) => e.key === 'Enter' && open(ws.id)}
                className={cn(
                  'group flex cursor-pointer flex-col rounded-2xl border bg-bg-surface p-5 transition-all hover:-translate-y-px hover:border-border-strong hover:shadow-[0_8px_24px_rgba(0,0,0,0.06)] focus:outline-none focus-visible:ring-4 focus-visible:ring-primary/15',
                  isActive ? 'border-primary/40' : 'border-border'
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <WorkspaceTypeIcon type={ws.type} size={44} />
                  <div className="flex items-center">
                    {canManage ? (
                      <button
                        type="button"
                        aria-label={`Settings for ${ws.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          open(ws.id, 'settings');
                        }}
                        className="rounded-lg p-1.5 text-subtle opacity-0 transition-opacity hover:bg-bg-overlay hover:text-base group-hover:opacity-100"
                      >
                        <Cog6ToothIcon className="h-[18px] w-[18px]" />
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2">
                  <h2 className="truncate text-[17px] font-semibold tracking-[-0.01em] text-base">{ws.name}</h2>
                  {isActive ? <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">Current</span> : null}
                </div>
                <p className="mt-0.5 text-[13px] text-subtle">
                  {info.label}
                  {ws.callerRole ? ` · ${ROLE_LABEL[ws.callerRole] ?? ws.callerRole}` : ''}
                </p>

                <div className="mb-5 mt-3 flex flex-wrap gap-1.5">
                  <span className="rounded-md bg-bg-overlay px-2 py-0.5 text-[11px] font-medium text-muted">Boards</span>
                  {MODULE_INFO.filter((m) => modules[m.value]).map((m) => (
                    <span key={m.value} className="rounded-md bg-bg-overlay px-2 py-0.5 text-[11px] font-medium text-muted">
                      {m.label}
                    </span>
                  ))}
                </div>

                <div className="mt-auto flex items-center justify-between border-t border-border pt-4">
                  <div className="flex items-center gap-3 text-xs text-subtle">
                    <span className="flex -space-x-1.5">
                      {(ws.members ?? []).slice(0, 4).map((m) => (
                        <Avatar key={m.id} name={m.name ?? m.email} src={m.avatarUrl} size={24} className="ring-2 ring-bg-surface" />
                      ))}
                    </span>
                    <span className="flex items-center gap-1">
                      <UsersIcon className="h-3.5 w-3.5" />
                      {ws.memberCount ?? 1}
                    </span>
                    <span className="flex items-center gap-1">
                      <RectangleStackIcon className="h-3.5 w-3.5" />
                      {ws.boardCount ?? 0} {ws.boardCount === 1 ? 'board' : 'boards'}
                    </span>
                  </div>
                  <ArrowRightIcon className="h-4 w-4 text-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="flex min-h-[214px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border-strong text-sm font-medium text-muted transition-colors hover:border-primary hover:bg-primary/[0.03] hover:text-primary"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-bg-overlay">
              <PlusIcon className="h-5 w-5" />
            </span>
            New workspace
            <span className="text-xs font-normal text-subtle">Engineering, product, sales, operations, marketing</span>
          </button>
        </div>
      )}

      <CreateWorkspaceModal open={showCreateModal} onOpenChange={setShowCreateModal} />
    </Page>
  );
}
