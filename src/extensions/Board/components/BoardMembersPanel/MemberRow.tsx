// MemberRow — renders a single board member row with role selector and remove button.
// The remove button is disabled (with tooltip) when this is the last ADMIN.
import { useState } from 'react';
import type { BoardMember, BoardMemberRole } from '../../slices/boardMembersSlice';
import { Avatar } from '~/common/components/ui';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { initials as toInitials } from '../../../../common/utils/initials';

const ROLES: BoardMemberRole[] = ['ADMIN', 'MEMBER', 'VIEWER'];

function initials(member: BoardMember): string {
  return toInitials(member.display_name ?? member.email);
}

interface Props {
  member: BoardMember;
  /** Whether this row's remove button should be disabled (last-admin guard). */
  isLastAdmin: boolean;
  /** Whether the current viewer is an ADMIN/OWNER (controls can-edit). */
  canEdit: boolean;
  onRoleChange: (userId: string, role: BoardMemberRole) => void;
  onRemove: (userId: string) => void;
}

const MemberRow = ({ member, isLastAdmin, canEdit, onRoleChange, onRemove }: Props) => {
  const label = member.display_name ?? member.email;
  const [avatarFailed, setAvatarFailed] = useState(false);
  const avatarUrl = avatarFailed ? null : member.avatar_url;
  const removeTitle = isLastAdmin ? 'Cannot remove the last board admin' : `Remove ${label}`;

  return (
    <li className="group flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-bg-overlay/60">
      <Avatar name={label} src={avatarUrl ?? null} size={32} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-base">{label}</p>
        {member.display_name && <p className="truncate text-xs text-subtle">{member.email}</p>}
      </div>
      {canEdit ? (
        <select
          value={member.role}
          onChange={(e) => {
            onRoleChange(member.user_id, e.target.value as BoardMemberRole);
          }}
          className="cursor-pointer rounded-md border-0 bg-transparent py-1 pl-2 pr-7 text-xs font-medium text-subtle hover:bg-bg-overlay focus:outline-none focus:ring-2 focus:ring-primary"
          aria-label={`Change role for ${label}`}
        >
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r.charAt(0) + r.slice(1).toLowerCase()}
            </option>
          ))}
        </select>
      ) : (
        <span className="text-xs text-subtle">{member.role.charAt(0) + member.role.slice(1).toLowerCase()}</span>
      )}
      {canEdit && (
        <button
          type="button"
          disabled={isLastAdmin}
          title={removeTitle}
          onClick={() => !isLastAdmin && onRemove(member.user_id)}
          className={`rounded-md p-1 text-subtle transition-opacity ${
            isLastAdmin ? 'invisible' : 'opacity-0 hover:bg-bg-overlay hover:text-danger group-hover:opacity-100 focus:opacity-100'
          }`}
          aria-label={removeTitle}
        >
          <XMarkIcon className="h-4 w-4" />
        </button>
      )}
    </li>
  );
};

export default MemberRow;
