// BoardListPage — shows all boards in a workspace; supports create, archive, delete, duplicate.
// Sprint 48: adds star/unstar per board tile and a "Starred boards" filter chip.
// Sprint 87: reads navigate state to display success toast after board-deletion redirect.
// Sprint 87 (Iter 4): connects workspace realtime sync to remove boards for all users on delete.
import { useEffect, useState, useCallback } from 'react';
import { boardWorkspaceId } from '../../api';
import { useParams, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { StarIcon } from '@heroicons/react/24/solid';
import { useAppSelector } from '~/hooks/useAppSelector';
import { useAppDispatch } from '~/hooks/useAppDispatch';
import { selectAuthToken } from '../../../Auth/duck/authDuck';
import {
  selectActiveWorkspaceId,
  setActiveWorkspace,
} from '~/extensions/Workspace/duck/workspaceDuck';
import { useWorkspaceSync } from '../../realtime';
import BoardCard from '../../components/BoardCard';
import CreateBoardModal from '../../components/CreateBoardModal';
import ToastRegion from '~/common/components/ToastRegion';
import type { ToastItem } from '~/common/components/ToastRegion';
import Button from '~/common/components/Button';
import { Page, PageHeader } from '~/common/components/ui';
import { apiClient } from '~/common/api/client';
import { MagnifyingGlassIcon, PlusIcon } from '@heroicons/react/24/outline';
import { boardPath } from '~/common/routing/shortUrls';
import {
  visibleBoardsSelector,
  showStarredOnlySelector,
  fetchBoardsInProgressSelector,
  fetchBoardsErrorSelector,
  fetchBoardsThunk,
  createBoardThunk,
  archiveBoardThunk,
  deleteBoardOptimisticThunk,
  duplicateBoardThunk,
  starBoardThunk,
  unstarBoardThunk,
  toggleStarredFilter,
} from './BoardListPage.duck';
import translations from '../../translations/en.json';

const BoardListPage = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { workspaceId } = useParams<{ workspaceId: string }>();

  const allBoards = useAppSelector(visibleBoardsSelector);
  // Only this workspace's boards, so a workspace switch never shows the last one's.
  const boards = allBoards.filter((b) => boardWorkspaceId(b) === workspaceId);
  const showStarredOnly = useAppSelector(showStarredOnlySelector);
  const loading = useAppSelector(fetchBoardsInProgressSelector);
  const error = useAppSelector(fetchBoardsErrorSelector);
  const accessToken = useAppSelector(selectAuthToken);
  const activeWorkspaceId = useAppSelector(selectActiveWorkspaceId);

  // Subscribe to workspace-scoped board_deleted events so remote deletions are
  // reflected immediately for all users without a page reload.
  useWorkspaceSync({ workspaceId: workspaceId ?? '', token: accessToken ?? '' });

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
  const [filterText, setFilterText] = useState('');

  // ── Toast notifications ───────────────────────────────────────────────────
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const addToast = useCallback((message: string, variant: ToastItem['variant'] = 'info') => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { id, message, variant }]);
  }, []);
  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Show one-shot toast passed via navigate state (e.g. after board-deletion redirect).
  // [why] Empty deps: only consume the state once on mount, not on every re-render.
  useEffect(() => {
    const state = location.state as { successToast?: string } | null;
    if (state?.successToast) {
      addToast(state.successToast, 'info');
      // Clear the router state so the toast doesn't reappear if the user navigates back.
      window.history.replaceState({}, '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // [why] Keep sidebar workspace selection aligned with URL workspace on reload/deep-link.
    if (workspaceId && workspaceId !== activeWorkspaceId) {
      dispatch(setActiveWorkspace(workspaceId));
    }
  }, [activeWorkspaceId, dispatch, workspaceId]);

  useEffect(() => {
    if (workspaceId) dispatch(fetchBoardsThunk({ workspaceId }));
  }, [dispatch, workspaceId]);

  // Create the board, then its template's columns in order, then open it.
  const handleCreate = async (title: string, lists: string[] = []) => {
    if (!workspaceId) return;
    setShowCreateModal(false);
    try {
      const board = await dispatch(createBoardThunk({ workspaceId, title })).unwrap();
      for (const listTitle of lists) await apiClient.post(`/boards/${board.id}/lists`, { title: listTitle });
      navigate(boardPath(board));
    } catch {
      // The list refresh below shows whatever did get created.
    }
    void dispatch(fetchBoardsThunk({ workspaceId }));
  };

  const handleArchive = (boardId: string) => dispatch(archiveBoardThunk({ boardId }));

  const handleDelete = (boardId: string) => {
    if (window.confirm('Are you sure you want to delete this board? This cannot be undone.')) {
      dispatch(deleteBoardOptimisticThunk({ boardId }));
    }
  };

  const handleDuplicate = (boardId: string) => dispatch(duplicateBoardThunk({ boardId }));

  const handleStar = (boardId: string) => dispatch(starBoardThunk({ boardId }));
  const handleUnstar = (boardId: string) => dispatch(unstarBoardThunk({ boardId }));

  const filteredBoards = filterText.trim()
    ? boards.filter((b) => b.title.toLowerCase().includes(filterText.toLowerCase()))
    : boards;

  const pageContent = (() => {
    // What's already loaded stays on screen while a refresh runs.
    if (loading && !boards.length) return <p className="text-muted">Loading boards…</p>;
    if (error) return <p className="text-danger">Failed to load boards.</p>;
    if (!boards.length) {
      return (
        <p className="text-muted">
          {showStarredOnly
            ? 'No starred boards. Star a board to add it here.'
            : 'No boards yet. Create your first board to get started.'}
        </p>
      );
    }
    if (!filteredBoards.length) {
      return <p className="text-muted">No boards match your search.</p>;
    }
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {filteredBoards.map((board) => (
          <BoardCard
            key={board.id}
            board={board}
            onClick={() => {
              navigate(boardPath(board));
            }}
            onArchive={() => handleArchive(board.id)}
            onDelete={() => {
              handleDelete(board.id);
            }}
            onDuplicate={() => handleDuplicate(board.id)}
            onStar={() => handleStar(board.id)}
            onUnstar={() => handleUnstar(board.id)}
          />
        ))}
      </div>
    );
  })();

  return (
    <Page wide>
      <PageHeader
        title="Boards"
        description={`${boards.length} ${boards.length === 1 ? 'board' : 'boards'} for engineering, product and everything else`}
        actions={
          <Button variant="primary" size="md" onClick={() => setShowCreateModal(true)} className="gap-1.5">
            <PlusIcon className="h-4 w-4" aria-hidden="true" />
            New board
          </Button>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-[280px]">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" aria-hidden="true" />
          <input
            type="search"
            placeholder="Find a board"
            value={filterText}
            onChange={(e) => {
              setFilterText(e.target.value);
            }}
            className="h-9 w-full rounded-lg border border-border bg-bg-surface pl-8 pr-2.5 text-sm text-base outline-none placeholder:text-subtle focus:border-primary"
            aria-label={translations['BoardListPage.filterAriaLabel']}
          />
        </div>
        <div className="flex rounded-[12px] border border-border bg-bg-surface p-0.5">
          <button
            type="button"
            onClick={() => showStarredOnly && dispatch(toggleStarredFilter())}
            className={`h-8 rounded-[10px] px-3 text-sm font-medium ${!showStarredOnly ? 'bg-bg-overlay text-base' : 'text-subtle hover:text-base'}`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => !showStarredOnly && dispatch(toggleStarredFilter())}
            className={`flex h-8 items-center gap-1.5 rounded-[10px] px-3 text-sm font-medium ${showStarredOnly ? 'bg-bg-overlay text-base' : 'text-subtle hover:text-base'}`}
          >
            <StarIcon className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
            Starred
          </button>
        </div>
      </div>

      {pageContent}
      {showCreateModal && (
        <CreateBoardModal
          onClose={() => {
            setShowCreateModal(false);
          }}
          onCreate={handleCreate}
        />
      )}
      <ToastRegion toasts={toasts} onDismiss={dismissToast} />
    </Page>
  );
};

export default BoardListPage;
