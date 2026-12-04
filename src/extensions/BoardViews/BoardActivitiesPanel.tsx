// BoardActivitiesPanel — unified chronological timeline of activities and comments for a board.
// The server returns items pre-sorted by created_at DESC so the client renders them as-is.
import { useEffect, useState, useCallback } from 'react';
import { getBoardActivities } from './api';
import type { BoardTimelineItem } from './types';
import ActivityItem, { type Activity } from '~/extensions/Activity/components/ActivityItem';
import Button from '~/common/components/Button';
import { Avatar } from '~/common/components/ui';
import translations from './translations/en.json';

interface Props {
  boardId: string;
  onCardClick?: (cardId: string) => void;
}

function toActivity(entry: BoardTimelineItem & { kind: 'activity' }): Activity {
  return {
    id: entry.data.id,
    entity_type: entry.data.entity_type,
    entity_id: entry.data.entity_id,
    board_id: entry.data.board_id,
    action: entry.data.action,
    actor_id: entry.data.actor_id,
    payload: entry.data.payload,
    created_at: entry.data.created_at,
  };
}

const BoardActivitiesPanel = ({ boardId, onCardClick }: Props) => {
  const [items, setItems] = useState<BoardTimelineItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPage = useCallback(
    async (nextCursor: string | null) => {
      setLoading(true);
      setError(null);
      try {
        const res = await getBoardActivities({ boardId, cursor: nextCursor });
        const payload = res as unknown as {
          data?: unknown;
          metadata?: { cursor?: string | null; hasMore?: boolean };
        };
        const rawItems = Array.isArray(payload.data)
          ? payload.data
          : (payload.data as { data?: unknown } | undefined)?.data;
        const pageItems = Array.isArray(rawItems) ? (rawItems as BoardTimelineItem[]) : [];

        setItems((prev) => (nextCursor ? [...prev, ...pageItems] : pageItems));
        setCursor(res.metadata.cursor);
        setHasMore(res.metadata.hasMore);
      } catch {
        setError(translations['BoardViews.errorLoadActivity']);
        setItems([]);
      } finally {
        setLoading(false);
      }
    },
    [boardId]
  );

  useEffect(() => {
    void loadPage(null);
  }, [loadPage]);

  const visibleItems = Array.isArray(items) ? items : [];

  // Build actor name map for activity items
  const actorNames: Record<string, string> = {};
  for (const item of visibleItems) {
    if (item.kind === 'activity' && item.data.actor_name) {
      actorNames[item.data.actor_id] = item.data.actor_name;
    }
  }

  // Group by day: Today, Yesterday, then dates.
  const dayLabel = (iso: string) => {
    const d = new Date(iso);
    const today = new Date();
    const yesterday = new Date(Date.now() - 864e5);
    if (d.toDateString() === today.toDateString()) return 'Today';
    if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  };
  const groups: { label: string; items: BoardTimelineItem[] }[] = [];
  for (const item of visibleItems) {
    const label = dayLabel(item.data.created_at);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-6">
      <div className="mb-4">
        <h2 className="text-lg font-semibold tracking-[-0.01em] text-base">Activity</h2>
        <p className="mt-0.5 text-sm text-subtle">Everything that happened on this board, newest first.</p>
      </div>
      {error ? <p className="mb-3 rounded-xl border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p> : null}

      {visibleItems.length === 0 && !loading ? (
        <div className="rounded-2xl border border-border bg-bg-surface px-6 py-16 text-center">
          <p className="text-sm font-semibold text-base">No activity yet</p>
          <p className="mt-1 text-sm text-subtle">Cards created, moved and commented on show up here.</p>
        </div>
      ) : null}

      <div className="grid gap-5">
        {groups.map((g) => (
          <section key={g.label}>
            <h3 className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle">{g.label}</h3>
            <div className="divide-y divide-border rounded-2xl border border-border bg-bg-surface px-4">
              {g.items.map((item) => {
                if (item.kind === 'activity') {
                  return (
                    <ActivityItem
                      key={`activity-${item.data.id}`}
                      activity={toActivity(item as BoardTimelineItem & { kind: 'activity' })}
                      actorName={actorNames[item.data.actor_id]}
                      boardId={boardId}
                    />
                  );
                }
                const comment = item.data;
                const authorName = comment.author_name ?? comment.author_email ?? 'Unknown';
                const commentCardTitle = comment.card_title ?? 'Untitled card';
                return (
                  <div key={`comment-${comment.id}`} className="flex items-start gap-3 py-2.5 text-[13px]">
                    <Avatar name={authorName} size={26} />
                    <div className="min-w-0 flex-1 pt-0.5 text-muted">
                      <span className="font-semibold text-base">{authorName}</span> {comment.deleted ? 'deleted a comment on ' : 'commented on '}
                      {onCardClick ? (
                        <button type="button" className="font-semibold text-base hover:text-primary" onClick={() => onCardClick(comment.card_id)}>
                          {commentCardTitle}
                        </button>
                      ) : (
                        <span className="font-semibold text-base">{commentCardTitle}</span>
                      )}
                      {!comment.deleted && comment.content ? (
                        <p className="mt-1.5 line-clamp-3 rounded-lg border border-border bg-bg-overlay/40 px-3 py-2 text-[13px] text-base">{comment.content}</p>
                      ) : null}
                    </div>
                    <time className="shrink-0 pt-0.5 text-xs text-subtle" title={new Date(comment.created_at).toLocaleString()}>
                      {new Date(comment.created_at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                    </time>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {loading ? <p className="mt-3 text-xs text-subtle">Loading…</p> : null}
      {hasMore && !loading ? (
        <div className="mt-4 text-center">
          <Button variant="secondary" size="sm" onClick={() => void loadPage(cursor)}>
            Load more
          </Button>
        </div>
      ) : null}
    </div>
  );
};

export default BoardActivitiesPanel;
