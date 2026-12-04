import { EllipsisHorizontalIcon, UserPlusIcon } from '@heroicons/react/24/outline';
// BoardHeader — sticky top bar with editable title, member avatars, share button and ⋯ menu.
import { useState, useRef, useEffect } from 'react';
import type { Board } from '../api';
import MemberAvatarStack from './MemberAvatarStack';
import ConnectionBadge from '~/common/components/ConnectionBadge';
import type { ConnectionState } from '~/common/components/ConnectionBadge';
import PollingIndicator from '~/extensions/Realtime/PollingIndicator';
import AutomationHeaderButton from '~/extensions/Automation/components/AutomationHeaderButton';
import BoardButtonsBar from '~/extensions/Automation/components/BoardButtons/BoardButtonsBar';
import BoardChatButton from '~/extensions/BoardChat/components/BoardChatButton';
import translations from '../translations/en.json';

interface Member {
  id: string;
  display_name: string | null;
  email: string;
  avatar_url?: string | null;
}

interface Props {
  board: Board;
  members?: Member[];
  /** Three-state connection indicator; defaults to 'connected' for backward compat */
  connectionState?: ConnectionState;
  /** When true, show HTTP polling fallback indicator next to connection badge */
  pollingActive?: boolean;
  /** @deprecated use connectionState instead */
  connected?: boolean;
  onTitleSave: (title: string) => Promise<void>;
  onArchive?: () => void;
  onDelete?: () => void;
  onOpenSettings?: () => void;
  onOpenAutomation?: () => void;
  onOpenMembers?: () => void;
  activeAutomationCount?: number;
  /** When true the header sits over a board background image — apply frosted-glass styling. */
  hasBackground?: boolean;
  /** When true, a parent container supplies the glass backdrop — header itself stays transparent. */
  useParentGlass?: boolean;
  /** When true, hides member avatar stack and board settings menu (GUEST workspace role). */
  isGuest?: boolean;
  /** Called when user stars the board */
  onStar?: () => void;
  /** Called when user unstars the board */
  onUnstar?: () => void;
  /** Called when user opens the board chat drawer */
  onOpenBoardChat?: () => void;
}

const BoardHeader = ({
  board,
  members = [],
  connectionState,
  pollingActive = false,
  connected = true,
  onTitleSave,
  onArchive,
  onDelete,
  onOpenSettings,
  onOpenAutomation,
  onOpenMembers,
  activeAutomationCount = 0,
  hasBackground = false,
  useParentGlass = false,
  isGuest = false,
  onStar,
  onUnstar,
  onOpenBoardChat,
}: Props) => {
  // Resolve connection state: prefer explicit connectionState, fall back to legacy connected bool
  const resolvedState: ConnectionState =
    connectionState ?? (connected ? 'connected' : 'reconnecting');
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(board.title);
  const [menuOpen, setMenuOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  // Close the settings menu when user clicks outside it
  useEffect(() => {
    if (!menuOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [menuOpen]);

  const handleTitleClick = () => {
    setTitle(board.title);
    setEditing(true);
    // Auto-focus after state update
    setTimeout(() => inputRef.current?.select(), 0);
  };

  const handleTitleSave = async () => {
    const trimmed = title.trim();
    setEditing(false);
    if (!trimmed || trimmed === board.title) {
      setTitle(board.title);
      return;
    }
    try {
      await onTitleSave(trimmed);
    } catch {
      setTitle(board.title);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') handleTitleSave();
    if (e.key === 'Escape') {
      setTitle(board.title);
      setEditing(false);
    }
  };

  let headerBgClass: string;
  if (useParentGlass) {
    // Parent owns the surface — header is fully transparent, no border
    headerBgClass = '';
  } else if (hasBackground) {
    headerBgClass = ' [backdrop-filter:blur(20px)] border-b border-[#eee]';
  } else {
    headerBgClass = '';
  }

  let starBtnClass: string;
  if (board.isStarred) {
    starBtnClass = 'shrink-0 rounded p-1 transition-colors text-yellow-400 hover:text-yellow-300';
  } else if (hasBackground) {
    starBtnClass = 'shrink-0 rounded p-1 transition-colors text-white/60 hover:text-yellow-300';
  } else {
    starBtnClass = 'shrink-0 rounded p-1 transition-colors text-muted hover:text-yellow-400';
  }

  return (
    <header className={`sticky top-0 z-30 flex items-center gap-3 px-6 pt-4 pb-2${headerBgClass}`}>
      {/* Editable board title */}
      {editing ? (
        <input
          ref={inputRef}
          type="text"
          value={title}
          autoFocus
          onChange={(e) => {
            setTitle(e.target.value);
          }}
          onBlur={handleTitleSave}
          onKeyDown={handleKeyDown}
          className={`bg-bg-overlay font-semibold text-lg rounded px-2 py-0.5 focus:outline-none focus:ring-2 focus:ring-primary min-w-0 max-w-xs${hasBackground ? ' text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.5)]' : ' text-base'}`}
          aria-label="Edit board title"
        />
      ) : (
        <button
          className={`text-[17px] font-semibold rounded px-2 py-0.5 transition-colors${hasBackground ? ' text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.5)] hover:bg-white/20' : ' text-base hover:bg-bg-overlay'}`}
          onClick={handleTitleClick}
          aria-label="Click to edit board title"
        >
          {board.title}
        </button>
      )}

      {/* Favourite star button — visible next to the board title */}
      {(onStar != null || onUnstar != null) && (
        <button
          type="button"
          onClick={() => {
            board.isStarred ? onUnstar?.() : onStar?.();
          }}
          aria-label={board.isStarred ? 'Remove from favourites' : 'Add to favourites'}
          className={starBtnClass}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill={board.isStarred ? 'currentColor' : 'none'}
            stroke="currentColor"
            strokeWidth={1.5}
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.562.562 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z"
            />
          </svg>
        </button>
      )}

      {/* Connection badge (sprint-20) */}
      <ConnectionBadge state={resolvedState} />
      <PollingIndicator active={pollingActive} />

      <div className="ml-auto flex items-center gap-2">
        {/* Member avatar stack + Share button — hidden for workspace GUESTs */}
        {!isGuest && (
          <>
            <MemberAvatarStack members={members} onOpenMembers={onOpenMembers ?? (() => {})} />
            <button
              type="button"
              onClick={onOpenMembers}
              className={
                hasBackground
                  ? 'inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-white/15 px-3 text-[13px] font-semibold text-white backdrop-blur-md hover:bg-white/25'
                  : 'inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-border bg-bg-surface px-3 text-[13px] font-semibold text-base transition-colors hover:border-border-strong hover:bg-bg-overlay/60'
              }
              aria-label={translations['BoardHeader.shareAriaLabel']}
            >
              <UserPlusIcon className="h-4 w-4" aria-hidden="true" />
              Share
            </button>
          </>
        )}

        {/* Action buttons — frosted glass pill when a background image is present so
            icons don't blend into the background noise (glassmorphism). */}
        <div
          className={
            hasBackground
              ? 'flex h-9 items-center gap-0.5 rounded-[10px] border border-white/20 bg-white/15 px-0.5 backdrop-blur-md'
              : 'flex h-9 items-center gap-0.5 rounded-[10px] border border-border bg-bg-surface px-0.5'
          }
        >
          {/* Board buttons bar — left of automation header button */}
          {onOpenAutomation && <BoardButtonsBar boardId={board.id} hasBackground={hasBackground} />}

          {/* Automation button — left of the board chat button */}
          {onOpenAutomation && (
            <AutomationHeaderButton
              activeCount={activeAutomationCount}
              onClick={onOpenAutomation}
              hasBackground={hasBackground}
            />
          )}

          {/* Board chat button — hidden for guests */}
          {!isGuest && onOpenBoardChat && (
            <BoardChatButton onClick={onOpenBoardChat} hasBackground={hasBackground} />
          )}

          {/* Settings menu — visible for all users; destructive actions gated below */}
          <div className="relative" ref={menuContainerRef}>
            <button
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors${hasBackground ? ' text-white/90 hover:bg-white/20 hover:text-white' : ' text-muted hover:bg-bg-overlay hover:text-base'}`}
              onClick={() => {
                setMenuOpen((v) => !v);
              }}
              aria-label={translations['BoardHeader.settingsAriaLabel']}
              aria-haspopup="true"
              aria-expanded={menuOpen}
            >
              <EllipsisHorizontalIcon className="h-5 w-5" aria-hidden="true" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 z-50 mt-2 w-52 rounded-xl border border-border bg-bg-surface p-1 shadow-[0_12px_32px_rgba(0,0,0,0.14)]">
                {onOpenSettings && (
                  <button
                    className="block w-full rounded-lg px-3 py-2 text-left text-sm text-base hover:bg-bg-overlay"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenSettings();
                    }}
                  >
                    Board settings
                  </button>
                )}
                {onArchive && (
                  <button
                    className="block w-full rounded-lg px-3 py-2 text-left text-sm text-base hover:bg-bg-overlay"
                    onClick={() => {
                      setMenuOpen(false);
                      onArchive();
                    }}
                  >
                    {board.state === 'ARCHIVED' ? 'Unarchive' : 'Archive'}
                  </button>
                )}
                {onDelete && (
                  <button
                    className="block w-full rounded-lg px-3 py-2 text-left text-sm text-danger hover:bg-danger/10"
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete();
                    }}
                  >
                    Delete board
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default BoardHeader;
