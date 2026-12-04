// BoardArchivedCardsPanel — list of all archived cards in a board with restore option.
import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getArchivedCards } from './api';
import { apiClient } from '~/common/api/client';
import type { ArchivedCard } from './types';
import translations from './translations/en.json';
import Button from '~/common/components/Button';
import { ArchiveBoxIcon, ArrowUturnLeftIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { contrastText } from '~/extensions/Card/components/LabelChip';

interface Props {
  boardId: string;
  /** Called after a card is successfully unarchived, so caller can refresh the board if needed. */
  onCardUnarchived?: () => void;
}

function formatArchivedAt(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString();
}

const BoardArchivedCardsPanel = ({ boardId, onCardUnarchived }: Props) => {
  const [cards, setCards] = useState<ArchivedCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [, setSearchParams] = useSearchParams();

  const loadCards = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getArchivedCards({ boardId });
      const payload = res as unknown as { data?: unknown };
      const rawCards = Array.isArray(payload.data)
        ? payload.data
        : (payload.data as { data?: unknown } | undefined)?.data;
      setCards(Array.isArray(rawCards) ? (rawCards as ArchivedCard[]) : []);
    } catch {
      setError(translations['BoardViews.errorLoadArchivedCards']);
      setCards([]);
    } finally {
      setLoading(false);
    }
  }, [boardId]);

  const visibleCards = Array.isArray(cards) ? cards : [];

  useEffect(() => {
    void loadCards();
  }, [loadCards]);

  const handleRestore = async (cardId: string) => {
    setRestoringId(cardId);
    try {
      await apiClient.patch(`/cards/${cardId}/archive`, {});
      // Optimistically remove from list
      setCards((prev) => prev.filter((c) => c.id !== cardId));
      onCardUnarchived?.();
    } catch {
      setError(translations['BoardViews.errorRestoreCard']);
    } finally {
      setRestoringId(null);
    }
  };

  const handleOpenCard = useCallback(
    (cardId: string) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('card', cardId);
        return next;
      });
    },
    [setSearchParams]
  );

  const q = query.trim().toLowerCase();
  const shown = q ? visibleCards.filter((c) => c.title.toLowerCase().includes(q) || (c.list_title ?? '').toLowerCase().includes(q)) : visibleCards;

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-[-0.01em] text-base">Archived cards</h2>
          <p className="mt-0.5 text-sm text-subtle">{loading ? 'Loading…' : `${visibleCards.length} archived · restore puts a card back in its list`}</p>
        </div>
        {visibleCards.length > 0 ? (
          <label className="relative block w-72">
            <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find an archived card"
              className="h-9 w-full rounded-[10px] border border-border bg-bg-surface pl-9 pr-3 text-sm text-base placeholder:text-subtle focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10"
            />
          </label>
        ) : null}
      </div>

      {error ? <p className="mb-3 rounded-xl border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p> : null}

      <div className="overflow-hidden rounded-2xl border border-border bg-bg-surface">
        {loading && !visibleCards.length ? (
          <div className="divide-y divide-border">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-4">
                <div className="h-3 w-1/3 animate-pulse rounded bg-bg-overlay" />
                <div className="h-3 w-20 animate-pulse rounded bg-bg-overlay" />
              </div>
            ))}
          </div>
        ) : !visibleCards.length ? (
          <div className="px-6 py-16 text-center">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-bg-overlay text-subtle">
              <ArchiveBoxIcon className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-base">Nothing archived</p>
            <p className="mt-1 text-sm text-subtle">Archive a card from its Actions menu and it waits here until you need it.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-bg-overlay/50 text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle">
                <th className="px-5 py-2.5">Card</th>
                <th className="px-4 py-2.5">List</th>
                <th className="px-4 py-2.5">Archived</th>
                <th className="px-5 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {shown.map((card) => (
                <tr key={card.id} className="group hover:bg-bg-overlay/40">
                  <td className="px-5 py-3">
                    {Array.isArray(card.labels) && card.labels.length > 0 ? (
                      <div className="mb-1 flex flex-wrap gap-1">
                        {card.labels.map((label) => (
                          <span key={label.id} className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold" style={{ backgroundColor: label.color, color: contrastText(label.color) }} title={label.name}>
                            {label.name}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    <button type="button" className="text-left font-medium text-base hover:text-primary" onClick={() => handleOpenCard(card.id)}>
                      {card.title}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex rounded-md bg-bg-overlay px-1.5 py-0.5 text-xs font-medium text-muted">{card.list_title}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-subtle" title={formatArchivedAt(card.updated_at)}>
                    {relativeTime(card.updated_at)}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Button variant="secondary" size="sm" disabled={restoringId === card.id} onClick={() => void handleRestore(card.id)} className="gap-1.5">
                      <ArrowUturnLeftIcon className="h-3.5 w-3.5" />
                      {restoringId === card.id ? 'Restoring…' : 'Restore'}
                    </Button>
                  </td>
                </tr>
              ))}
              {!shown.length ? (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-sm text-subtle">
                    No archived card matches “{query}”.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

/** "3h ago", "2d ago", or a date. */
function relativeTime(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export default BoardArchivedCardsPanel;
