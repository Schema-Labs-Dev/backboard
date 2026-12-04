// BoardSettings — slide-in panel for board-level settings: who can open the
// board, how it looks, its labels and fields, and your own notifications.
// (Plugins, the GitHub link and state transitions are gone: none of them work
// in Backboard.)
import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { XMarkIcon } from '@heroicons/react/24/outline';
import type { ReactNode } from 'react';
import { useAppSelector } from '~/hooks/useAppSelector';
import { selectBoard } from '../../slices/boardSlice';
import { apiClient } from '~/common/api/client';
import { patchBoardVisibility } from '../../api';
import VisibilitySelector, { type BoardVisibility } from './VisibilitySelector';
import BoardCustomFieldsPanel from '~/extensions/CustomFields/BoardCustomFieldsPanel';
import BackgroundPicker from './BackgroundPicker';
import BoardLabelsPanel from './BoardLabelsPanel';
import BoardNotificationToggle from './BoardNotificationToggle';
import BoardNotificationTypePreferences from './BoardNotificationTypePreferences';

interface Props {
  onClose: () => void;
  /** When true, the user is a workspace GUEST — cannot change board-level settings (visibility, background, etc.) but can adjust their notifications. */
  isGuest?: boolean;
  /** When true, the user is a VIEWER guest — can only adjust their notification settings. */
  isViewerGuest?: boolean;
  /** When false, the user can see the board but is not a board participant (member/guest) — notification settings are hidden. */
  isBoardParticipant?: boolean;
  /** When true, the user can manage board integrations (e.g., OWNER/ADMIN). */
  canManageIntegrations?: boolean;
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="border-t border-border px-5 py-5 first:border-t-0">
      <h3 className="text-[13px] font-semibold text-base">{title}</h3>
      {hint ? <p className="mt-0.5 text-xs text-subtle">{hint}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

const BoardSettings = ({ onClose, isGuest = false, isViewerGuest = false, isBoardParticipant = true }: Props) => {
  const { boardId } = useParams<{ boardId: string }>();
  const board = useAppSelector(selectBoard);
  const canEdit = !isViewerGuest;

  const [visibility, setVisibility] = useState<BoardVisibility>(
    (board as { visibility?: BoardVisibility } | null)?.visibility ?? 'PRIVATE'
  );
  const [saving, setSaving] = useState(false);
  const [boardNotificationsEnabled, setBoardNotificationsEnabled] = useState(true);

  useEffect(() => {
    const v = (board as { visibility?: BoardVisibility } | null)?.visibility;
    if (v) setVisibility(v);
  }, [board]);

  const handleVisibilityChange = async (next: BoardVisibility) => {
    if (!boardId || next === visibility) return;
    setVisibility(next);
    setSaving(true);
    try {
      await patchBoardVisibility({ api: apiClient, boardId, visibility: next });
    } catch {
      setVisibility((board as { visibility?: BoardVisibility } | null)?.visibility ?? 'PRIVATE');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-30 bg-black/30" onClick={onClose} aria-label="Close settings">
      <div
        className="absolute right-0 top-0 flex h-full w-[400px] max-w-full flex-col border-l border-border bg-bg-surface"
        onClick={(e) => {
          e.stopPropagation();
        }}
        role="dialog"
        aria-label="Board settings"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-base">Board settings</h2>
            {board?.title ? <p className="truncate text-xs text-subtle">{board.title}</p> : null}
          </div>
          <button
            type="button"
            className="rounded-md p-1 text-subtle transition-colors hover:bg-bg-overlay hover:text-base"
            onClick={onClose}
            aria-label="Close settings panel"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {!isGuest && (
            <Section title="Who can open it">
              <VisibilitySelector
                value={visibility}
                onChange={(next) => {
                  void handleVisibilityChange(next);
                }}
                disabled={saving}
              />
            </Section>
          )}

          {canEdit && boardId && (
            <>
              <Section title="Labels" hint="Colour-code cards. They also colour the timeline.">
                <BoardLabelsPanel boardId={boardId} />
              </Section>
              <Section title="Custom fields" hint="Extra details on every card, like a budget or a venue.">
                <BoardCustomFieldsPanel />
              </Section>
              <Section title="Background">
                <BackgroundPicker boardId={boardId} />
              </Section>
            </>
          )}

          {isBoardParticipant && boardId && (
            <Section title="Your notifications" hint="Only for you, on this board.">
              <BoardNotificationToggle boardId={boardId} onMasterEnabledChange={setBoardNotificationsEnabled} />
              <div className="mt-4">
                <BoardNotificationTypePreferences boardId={boardId} disabledByBoardNotifications={!boardNotificationsEnabled} />
              </div>
            </Section>
          )}
        </div>
      </div>
    </div>
  );
};

export default BoardSettings;
