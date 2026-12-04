// Displays the list of workspace members with role management and removal actions.
import { useState } from 'react';
import { useAppDispatch } from '~/hooks/useAppDispatch';
import { useAppSelector } from '~/hooks/useAppSelector';
import {
  updateMemberRoleThunk,
  removeMemberThunk,
  removeErrorSelector,
  updateRoleErrorSelector,
} from '../containers/WorkspacePage/WorkspacePage.duck';
import type { WorkspaceMember, Role } from '../api';
import RoleBadge from './RoleBadge';
import Button from '../../../common/components/Button';
import { Avatar, Chip } from '~/common/components/ui';

const ASSIGNABLE_ROLES: Role[] = ['OWNER', 'ADMIN', 'MEMBER', 'VIEWER'];

interface MemberListProps {
  workspaceId: string;
  members: WorkspaceMember[];
  // userId of the currently authenticated user, used to prevent self-removal.
  currentUserId: string;
  canManageMembers: boolean;
}

const MemberList = ({ workspaceId, members, currentUserId, canManageMembers }: MemberListProps) => {
  const dispatch = useAppDispatch();
  const removeError = useAppSelector(removeErrorSelector);
  const updateRoleError = useAppSelector(updateRoleErrorSelector);

  const [confirmRemoveUserId, setConfirmRemoveUserId] = useState<string | null>(null);

  const ownerCount = members.filter((m) => m.role === 'OWNER').length;

  const handleRoleChange = (userId: string, newRole: Role) => {
    dispatch(updateMemberRoleThunk({ workspaceId, userId, role: newRole }));
  };

  const handleRemoveConfirm = (userId: string) => {
    setConfirmRemoveUserId(userId);
  };

  const handleRemove = () => {
    if (confirmRemoveUserId) {
      dispatch(removeMemberThunk({ workspaceId, userId: confirmRemoveUserId }));
      setConfirmRemoveUserId(null);
    }
  };

  const isLastOwner = (member: WorkspaceMember) => member.role === 'OWNER' && ownerCount <= 1;

  const removeErrorMessage = (() => {
    if (!removeError) return null;
    if (removeError.message?.includes('workspace-must-have-owner')) {
      return 'Cannot remove the last owner of the workspace.';
    }
    if (removeError.message?.includes('insufficient-role')) {
      return "You don't have permission to manage members.";
    }
    return 'Action failed. Please try again.';
  })();

  if (members.length === 0) {
    return <p className="px-5 py-10 text-center text-sm text-subtle">No members yet.</p>;
  }

  return (
    <div>
      {(removeErrorMessage || updateRoleError) && (
        <p role="alert" className="border-b border-border bg-danger/5 px-5 py-2.5 text-sm text-danger">
          {removeErrorMessage ?? 'Role update failed. Please try again.'}
        </p>
      )}

      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-bg-overlay/60">
            <th className="px-5 py-2.5 text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle">Person</th>
            <th className="px-5 py-2.5 text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle">Role</th>
            {canManageMembers && <th className="px-5 py-2.5" aria-label="Actions" />}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {members.map((member) => {
            const you = member.userId === currentUserId;
            const name = member.name?.trim() || member.email.split('@')[0] || member.email;
            return (
              <tr key={member.userId} className="transition-colors hover:bg-bg-overlay/50">
                <td className="px-5 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={member.name || member.email} size={34} />
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 truncate font-semibold text-base">
                        {name}
                        {you && <Chip>You</Chip>}
                      </p>
                      <p className="truncate text-xs text-subtle">{member.email}</p>
                    </div>
                  </div>
                </td>
                <td className="px-5 py-3">
                  {canManageMembers && !you ? (
                    <select
                      value={member.role}
                      onChange={(e) => {
                        handleRoleChange(member.userId, e.target.value as Role);
                      }}
                      aria-label={`Change role for ${member.email}`}
                      className="h-8 rounded-lg border border-border bg-bg-surface px-2 text-xs font-medium text-base hover:border-border-strong focus:border-primary focus:outline-none"
                    >
                      {ASSIGNABLE_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r.charAt(0) + r.slice(1).toLowerCase()}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <RoleBadge role={member.role} />
                  )}
                </td>
                {canManageMembers && (
                  <td className="px-5 py-3 text-right">
                    {/* Prevent removing yourself or the last owner */}
                    {!you && !isLastOwner(member) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          handleRemoveConfirm(member.userId);
                        }}
                        aria-label={`Remove ${member.email}`}
                        className="!text-danger hover:!bg-danger/10"
                      >
                        Remove
                      </Button>
                    )}
                    {isLastOwner(member) && <span className="text-xs text-subtle">Only owner</span>}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Remove confirmation dialog */}
      {confirmRemoveUserId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-remove-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
        >
          <div className="w-full max-w-sm rounded-2xl border border-border bg-bg-surface p-6 shadow-[0_12px_32px_rgba(23,21,59,0.16)]">
            <h3 id="confirm-remove-title" className="mb-2 font-semibold">
              Remove member?
            </h3>
            <p className="mb-4 text-sm text-muted">
              Are you sure you want to remove this member from the workspace?
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setConfirmRemoveUserId(null);
                }}
              >
                Cancel
              </Button>
              <Button type="button" variant="danger" onClick={handleRemove}>
                Remove
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MemberList;
