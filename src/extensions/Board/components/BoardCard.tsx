// BoardCard — summary tile for a single board in the board list.
import { useState } from 'react';
import { EllipsisHorizontalIcon } from '@heroicons/react/24/outline';
import type { Board } from '../api';
import BoardStateChip from './BoardStateChip';
import VisibilityBadge from './VisibilityBadge';
import translations from '../translations/en.json';

interface Props {
  board: Board;
  onClick: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onStar?: () => void;
  onUnstar?: () => void;
}

const StarIcon = ({ filled }: { filled: boolean }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill={filled ? 'currentColor' : 'none'}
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
);

// Evoke-palette gradients for board covers. [theme-exception] fixed brand tints
const COVERS = [
  'linear-gradient(135deg, #2747d8 0%, #4f68f2 100%)',
  'linear-gradient(135deg, #17153b 0%, #2a2758 100%)',
  'linear-gradient(135deg, #4f68f2 0%, #8a9bff 100%)',
  'linear-gradient(135deg, #f45a84 0%, #f6c76f 100%)',
  'linear-gradient(135deg, #0ea5a4 0%, #4f68f2 100%)',
  'linear-gradient(135deg, #8b5cf6 0%, #2747d8 100%)',
];

const BoardCard = ({
  board,
  onClick,
  onArchive,
  onDelete,
  onDuplicate,
  onStar,
  onUnstar,
}: Props) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const handleStarClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (board.isStarred) {
      onUnstar?.();
    } else {
      onStar?.();
    }
  };

  // [why] role="link" semantics: links activate on Enter only; Space is reserved for buttons/scrolling.
  const handleCardKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      onClick();
    }
  };

  // A colour per board, fixed by its title, for boards without a background.
  const tone = COVERS[(Array.from(board.title).reduce((h, c) => (h * 33) ^ c.charCodeAt(0), 5381) >>> 0) % COVERS.length];

  return (
    <div
      className="group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-border bg-bg-surface transition-shadow hover:border-border-strong hover:shadow-[0_4px_16px_rgba(23,21,59,0.08)]"
      onClick={onClick}
      onKeyDown={handleCardKeyDown}
      role="link"
      tabIndex={0}
      aria-label={`${translations.Board.openBoard} ${board.title}`}
    >
      {board.background ? (
        <div className="relative h-24 w-full overflow-hidden">
          <img src={board.background} alt="" className="h-full w-full object-cover" aria-hidden="true" />
        </div>
      ) : (
        <div className="relative h-24 w-full overflow-hidden" style={{ background: tone }} aria-hidden="true">
          <img src="/brand/backboard-mark.svg" alt="" className="absolute -bottom-3 right-3 h-14 w-14 rotate-6 opacity-25 mix-blend-luminosity" />
        </div>
      )}

      <div className="flex items-start justify-between gap-2 px-4 py-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-base">{board.title}</h3>
          <div className="mt-1.5 flex items-center gap-1.5">
            <VisibilityBadge visibility={board.visibility} />
            {board.state === 'ARCHIVED' ? <BoardStateChip state={board.state} /> : null}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
          <button
            aria-label={board.isStarred ? 'Unstar board' : 'Star board'}
            onClick={handleStarClick}
            className={`rounded-md p-1.5 transition-colors hover:bg-bg-overlay ${board.isStarred ? 'text-warning' : 'text-subtle opacity-0 group-hover:opacity-100'}`}
          >
            <StarIcon filled={!!board.isStarred} />
          </button>
          <div className="relative">
            <button
              aria-label="Board actions"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
              className="rounded-md p-1.5 text-subtle hover:bg-bg-overlay hover:text-base"
            >
              <EllipsisHorizontalIcon className="h-4 w-4" />
            </button>
            {menuOpen ? (
              <div role="menu" className="absolute right-0 top-full z-20 mt-1 w-40 rounded-xl border border-border bg-bg-surface p-1 shadow-[0_12px_32px_rgba(23,21,59,0.14)]" onMouseLeave={() => setMenuOpen(false)}>
                <button role="menuitem" className="w-full rounded-lg px-2.5 py-1.5 text-left text-sm text-base hover:bg-bg-overlay" onClick={() => { setMenuOpen(false); onDuplicate(); }}>
                  Duplicate
                </button>
                <button role="menuitem" className="w-full rounded-lg px-2.5 py-1.5 text-left text-sm text-base hover:bg-bg-overlay" onClick={() => { setMenuOpen(false); onArchive(); }}>
                  {board.state === 'ARCHIVED' ? 'Unarchive' : 'Archive'}
                </button>
                <button role="menuitem" className="w-full rounded-lg px-2.5 py-1.5 text-left text-sm text-danger hover:bg-danger/10" onClick={() => { setMenuOpen(false); onDelete(); }}>
                  Delete
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};

export default BoardCard;
