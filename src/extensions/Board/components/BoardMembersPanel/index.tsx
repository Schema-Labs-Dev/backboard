// BoardMembersPanel — slide-in panel for managing board members and guests.
// Tabs: Members (list/add/change role/remove), Guests (invite by email/list/revoke).
// Only ADMIN/OWNER board members can edit; others see read-only views.
import { useEffect, useMemo, useState } from 'react';
import { CheckIcon, LinkIcon, LockClosedIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { useParams } from 'react-router-dom';
import { useAppSelector } from '~/hooks/useAppSelector';
import { useAppDispatch } from '~/hooks/useAppDispatch';
import { selectAuthUser } from '~/extensions/Auth/duck/authDuck';
import {
  membersSelector,
  membersWorkspaceIdSelector,
  fetchMembersInProgressSelector,
  fetchWorkspaceMembersThunk,
} from '~/extensions/Workspace/containers/WorkspacePage/WorkspacePage.duck';
import { selectCurrentUserWorkspaceRole } from '~/extensions/Workspace/slices/workspaceSlice';
import { selectBoard } from '~/extensions/Board/slices/boardSlice';
import {
  useGetBoardMembersQuery,
  useAddBoardMemberMutation,
  useUpdateBoardMemberMutation,
  useRemoveBoardMemberMutation,
  useJoinBoardMutation,
  type BoardMemberRole,
} from '../../slices/boardMembersSlice';
import MemberRow from './MemberRow';
import AddMemberInput from './AddMemberInput';
import GuestsTab from './GuestsTab';

type Tab = 'members' | 'guests';

interface Props {
  onClose: () => void;
  /** When true, the entire panel is suppressed (workspace GUEST role). */
  isGuest?: boolean;
}

const BoardMembersPanel = ({ onClose, isGuest = false }: Props) => {
  const { boardId } = useParams<{ boardId: string }>();
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector(selectAuthUser);
  const board = useAppSelector(selectBoard);
  const workspaceMembers = useAppSelector(membersSelector);
  const membersWorkspaceId = useAppSelector(membersWorkspaceIdSelector);
  const isMembersLoading = useAppSelector(fetchMembersInProgressSelector);
  const workspaceRole = useAppSelector(selectCurrentUserWorkspaceRole);
  const boardWorkspaceId =
    board?.workspaceId ?? (board as { workspace_id?: string } | null)?.workspace_id;
  const [activeTab, setActiveTab] = useState<Tab>('members');

  // [why] Always refresh member candidates when this panel opens to avoid stale or
  // intermittently missing cache state after hard refresh / route bootstrap races.
  useEffect(() => {
    if (
      boardWorkspaceId &&
      !isMembersLoading &&
      (workspaceMembers.length === 0 || membersWorkspaceId !== boardWorkspaceId)
    ) {
      dispatch(fetchWorkspaceMembersThunk({ workspaceId: boardWorkspaceId }));
    }
  }, [dispatch, boardWorkspaceId, isMembersLoading, workspaceMembers.length, membersWorkspaceId]);

  const handleAddMemberInputFocus = () => {
    if (
      boardWorkspaceId &&
      !isMembersLoading &&
      (workspaceMembers.length === 0 || membersWorkspaceId !== boardWorkspaceId)
    ) {
      dispatch(fetchWorkspaceMembersThunk({ workspaceId: boardWorkspaceId }));
    }
  };

  const { data: boardMembers = [], isLoading } = useGetBoardMembersQuery(boardId ?? '', {
    skip: !boardId,
  });
  const [addMember] = useAddBoardMemberMutation();
  const [updateMember] = useUpdateBoardMemberMutation();
  const [removeMember] = useRemoveBoardMemberMutation();
  const [joinBoard, { isLoading: isJoining }] = useJoinBoardMutation();

  // Whether the current user is already an explicit board member.
  const isSelfMember = useMemo(
    () => boardMembers.some((m) => m.user_id === currentUser?.id),
    [boardMembers, currentUser]
  );

  // Show join button when the caller is a workspace member but not yet in board_members.
  // ADMIN/OWNER can join any board (including PRIVATE); MEMBER/VIEWER only open boards.
  const canSelfJoin =
    !isSelfMember &&
    (workspaceRole === 'ADMIN' || workspaceRole === 'OWNER'
      ? true
      : board?.visibility !== 'PRIVATE') &&
    (workspaceRole === 'MEMBER' ||
      workspaceRole === 'VIEWER' ||
      workspaceRole === 'ADMIN' ||
      workspaceRole === 'OWNER');

  // Determine if the current user can manage board members.
  // [why] Workspace OWNER/ADMIN have authority over all boards even if not explicitly
  // added to board_members — the server checks workspace role for all board write ops.
  const isAdmin = useMemo(() => {
    if (!currentUser) return false;
    if (workspaceRole === 'OWNER' || workspaceRole === 'ADMIN') return true;
    const self = boardMembers.find((m) => m.user_id === currentUser.id);
    return self?.role === 'ADMIN' || self?.role === 'OWNER';
  }, [boardMembers, currentUser, workspaceRole]);

  // Count admins to enforce last-admin guard.
  const adminCount = useMemo(
    () => boardMembers.filter((m) => m.role === 'ADMIN' || m.role === 'OWNER').length,
    [boardMembers]
  );

  // Workspace members eligible to be added: non-GUEST workspace role, not already on the board.
  const boardMemberIds = useMemo(() => new Set(boardMembers.map((m) => m.user_id)), [boardMembers]);

  const candidates = useMemo(
    () =>
      // [why] 'GUEST' is a runtime value returned by the server but not in the static Role union.
      // Cast to string for the comparison to avoid TypeScript false-positive overlap error.
      workspaceMembers.filter(
        (wm) => (wm.role as string) !== 'GUEST' && !boardMemberIds.has(wm.userId)
      ),
    [workspaceMembers, boardMemberIds]
  );

  // [why] GUEST users have no member-management rights — suppress the panel entirely.
  // Must be after all hooks to satisfy the Rules of Hooks.
  if (isGuest) return null;

  const handleAdd = async (userId: string, role: BoardMemberRole) => {
    if (!boardId) return;
    await addMember({ boardId, userId, role });
  };

  const handleJoin = async () => {
    if (!boardId) return;
    await joinBoard(boardId);
  };

  const handleRoleChange = async (userId: string, role: BoardMemberRole) => {
    if (!boardId) return;
    await updateMember({ boardId, userId, role });
  };

  const handleRemove = async (userId: string) => {
    if (!boardId) return;
    await removeMember({ boardId, userId });
  };

  const tabCls = (on: boolean) =>
    `-mb-px border-b-2 px-1 pb-2.5 text-[13px] font-medium transition-colors ${on ? 'border-primary text-base' : 'border-transparent text-subtle hover:text-base'}`;
  const visibilityNote =
    board?.visibility === 'PRIVATE'
      ? 'Private: only the people below, and workspace admins'
      : board?.visibility === 'PUBLIC'
        ? 'Public: anyone with the link can view'
        : 'Workspace: everyone in the workspace can open it';

  return (
    <div className="fixed inset-0 z-30 bg-black/30" onClick={onClose} aria-label="Close members panel">
      <div
        className="absolute right-0 top-0 flex h-full w-[400px] max-w-full flex-col border-l border-border bg-bg-surface"
        onClick={(e) => {
          e.stopPropagation();
        }}
        role="dialog"
        aria-label="Share board"
      >
        <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-4">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-base">Share</h2>
            {board?.title ? <p className="truncate text-xs text-subtle">{board.title}</p> : null}
          </div>
          <div className="flex items-center gap-1">
            <CopyLinkButton />
            <button
              type="button"
              className="rounded-md p-1 text-subtle transition-colors hover:bg-bg-overlay hover:text-base"
              onClick={onClose}
              aria-label="Close members panel"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          </div>
        </div>
        <p className="mx-5 mb-3 flex items-center gap-1.5 rounded-lg bg-bg-overlay px-3 py-2 text-xs text-subtle">
          <LockClosedIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {visibilityNote}
        </p>

        <div className="flex gap-5 border-b border-border px-5" role="tablist">
          <button type="button" onClick={() => setActiveTab('members')} className={tabCls(activeTab === 'members')} aria-selected={activeTab === 'members'} role="tab">
            People
            <span className="ml-1.5 text-xs text-subtle">{boardMembers.length}</span>
          </button>
          <button type="button" onClick={() => setActiveTab('guests')} className={tabCls(activeTab === 'guests')} aria-selected={activeTab === 'guests'} role="tab">
            Guests
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {activeTab === 'members' ? (
            <div className="space-y-4">
              {isAdmin && <AddMemberInput candidates={candidates} onAdd={handleAdd} onFocusInput={handleAddMemberInputFocus} />}

              {canSelfJoin && (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5">
                  <p className="text-xs text-subtle">You're not on this board, so you won't show up in @mentions.</p>
                  <button
                    type="button"
                    disabled={isJoining}
                    onClick={handleJoin}
                    className="shrink-0 rounded-md border border-border px-2.5 py-1 text-xs font-semibold text-base hover:bg-bg-overlay disabled:opacity-50"
                  >
                    {isJoining ? 'Joining…' : 'Join'}
                  </button>
                </div>
              )}

              {isLoading ? (
                <p className="text-sm text-subtle">Loading…</p>
              ) : boardMembers.length === 0 ? (
                <p className="text-sm text-subtle">Nobody has been added yet.</p>
              ) : (
                <ul className="-mx-2">
                  {boardMembers.map((member) => {
                    const isThisLastAdmin = (member.role === 'ADMIN' || member.role === 'OWNER') && adminCount <= 1;
                    return (
                      <MemberRow
                        key={member.user_id}
                        member={member}
                        isLastAdmin={isThisLastAdmin}
                        canEdit={isAdmin}
                        onRoleChange={handleRoleChange}
                        onRemove={handleRemove}
                      />
                    );
                  })}
                </ul>
              )}
            </div>
          ) : (
            <GuestsTab boardId={boardId ?? ''} isAdmin={isAdmin} />
          )}
        </div>
      </div>
    </div>
  );
};

function CopyLinkButton() {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(window.location.href.split('?')[0] ?? window.location.href);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          /* clipboard blocked */
        }
      }}
      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium text-base hover:bg-bg-overlay"
    >
      {copied ? <CheckIcon className="h-3.5 w-3.5 text-success" /> : <LinkIcon className="h-3.5 w-3.5" />}
      {copied ? 'Copied' : 'Copy link'}
    </button>
  );
}

export default BoardMembersPanel;
