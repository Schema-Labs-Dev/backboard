// TimelineRow — renders one horizontal swimlane for a single list.
// Scheduled cards (with both start_date and due_date) are rendered as
// draggable/resizable TimelineBar components. Unscheduled cards appear as
// clickable chips below the bar area.
import { useMemo } from 'react';
import TimelineBar, { ROW_SLOT_HEIGHT, barGeometry, isOverdue, OVERDUE_TAG } from './TimelineBar';
import Button from '../../common/components/Button';
import { useTimelineDrag } from './useTimelineDrag';
import translations from './translations/en.json';
import type { TimelineRowProps } from './types';
import type { Card } from '../Card/api';

/** Top padding above the first sub-row (must match BAR_TOP in TimelineBar). */
const BAR_TOP = 10;
/** Bottom padding inside the bar area. */
const BAR_BOTTOM_PAD = 10;

// ── Row packing: no two bars (or a bar and the title beside it) overlap ──

function assignRows(cards: Card[], originDate: Date, dayWidth: number, today: Date): Map<string, number> {
  const spans = cards.map((card) => {
    const { left, width } = barGeometry(card.start_date ?? card.due_date!, card.due_date!, originDate, dayWidth, card.title, isOverdue(card.due_date!, today) ? OVERDUE_TAG : 0);
    return { id: card.id, left, right: left + width };
  });
  spans.sort((a, b) => a.left - b.left);
  const rowEnd: number[] = [];
  const result = new Map<string, number>();
  for (const { id, left, right } of spans) {
    let row = rowEnd.findIndex((end) => end + 6 <= left);
    if (row === -1) {
      row = rowEnd.length;
      rowEnd.push(right);
    } else {
      rowEnd[row] = right;
    }
    result.set(id, row);
  }
  return result;
}

const TimelineRow = ({
  swimlane,
  zoom,
  originDate,
  totalDays,
  dayWidth,
  labelWidth,
  today,
  onCardClick,
  addToast,
}: TimelineRowProps) => {
  const totalWidth = totalDays * dayWidth;
  const hasUnscheduled = swimlane.unscheduledCards.length > 0;

  const { dragOverrides, handleMoveStart, handleResizeLeftStart, handleResizeRightStart } =
    useTimelineDrag({
      cards: swimlane.scheduledCards,
      dayWidth,
      ...(addToast !== undefined ? { addToast } : {}),
    });

  // Assign each card a sub-row so overlapping cards don't stack on top of each other.
  // Row assignments are based on the card's persisted dates (not drag overrides) so the
  // layout stays stable during a drag.
  const rowAssignments = useMemo(
    () => assignRows(swimlane.scheduledCards, originDate, dayWidth, today),
    [swimlane.scheduledCards, originDate, dayWidth, today]
  );

  const rowCount = Math.max(1, ...Array.from(rowAssignments.values()).map((r) => r + 1));
  const barAreaHeight = Math.max(52, BAR_TOP + rowCount * ROW_SLOT_HEIGHT + BAR_BOTTOM_PAD);
  // Faint guides: every day when zoomed to days, every week (Mondays) otherwise.
  const step = zoom === 'day' ? dayWidth : zoom === 'week' ? dayWidth * 7 : 0;
  const grid = step
    ? { backgroundImage: `repeating-linear-gradient(to right, transparent 0, transparent ${String(step - 1)}px, var(--border) ${String(step - 1)}px, var(--border) ${String(step)}px)` }
    : {};

  return (
    <div
      className="border-b border-border/70 bg-bg-surface"
      // minWidth must match the header so the border-b extends across the full scrollable width.
      style={{ minWidth: labelWidth + totalWidth }}
      data-testid={`timeline-row-${swimlane.listId}`}
    >
      {/* Bar row: sticky label + scrollable bar area */}
      <div className="flex" style={{ minWidth: labelWidth + totalWidth }}>
        {/* Sticky swimlane label */}
        <div
          className="sticky left-0 z-10 flex shrink-0 flex-col justify-center gap-0.5 border-r border-border bg-bg-surface px-4 py-2"
          style={{ width: labelWidth, minHeight: barAreaHeight }}
          data-testid={`timeline-lane-label-${swimlane.listId}`}
        >
          <span className="truncate text-[13px] font-semibold text-base">{swimlane.listTitle}</span>
          <span className="text-[11px] text-subtle">
            {[
              swimlane.scheduledCards.length > 0 ? `${String(swimlane.scheduledCards.length)} ${translations['TimelineView.scheduledCount']}` : '',
              swimlane.undatedCount ? `${String(swimlane.undatedCount)} undated` : '',
            ]
              .filter(Boolean)
              .join(' · ') || 'Empty'}
          </span>
        </div>

        {/* Bar area — one TimelineBar per scheduled card */}
        <div
          className="relative"
          style={{ width: totalWidth, minHeight: barAreaHeight, ...grid }}
          data-testid={`timeline-bar-area-${swimlane.listId}`}
        >
          {swimlane.scheduledCards.map((card) => (
            <TimelineBar
              key={card.id}
              card={card}
              originDate={originDate}
              dayWidth={dayWidth}
              rowIndex={rowAssignments.get(card.id) ?? 0}
              today={today}
              {...(dragOverrides[card.id] !== undefined
                ? { dragOverride: dragOverrides[card.id] }
                : {})}
              onCardClick={onCardClick}
              onMoveStart={handleMoveStart}
              onResizeLeftStart={handleResizeLeftStart}
              onResizeRightStart={handleResizeRightStart}
            />
          ))}
        </div>
      </div>

      {/* Unscheduled chips row */}
      {hasUnscheduled && (
        <div
          className="flex"
          style={{ minWidth: labelWidth + totalWidth }}
          data-testid={`timeline-unscheduled-row-${swimlane.listId}`}
        >
          {/* Sticky label for unscheduled section */}
          <div
            className="sticky left-0 z-10 shrink-0 border-r border-border bg-bg-surface px-3 py-1"
            style={{ width: labelWidth }}
          >
            <span className="text-xs italic text-muted">
              {translations['TimelineView.unscheduledLabel']}
            </span>
          </div>

          {/* Chips */}
          <div className="flex flex-wrap gap-1 px-2 py-1" style={{ minWidth: totalWidth }}>
            {swimlane.unscheduledCards.map((card) => (
              <Button
                key={card.id}
                variant="ghost"
                className="rounded bg-bg-overlay px-2 py-0.5 text-xs text-subtle hover:bg-bg-sunken"
                onClick={() => {
                  onCardClick(card.id);
                }}
                data-testid={`timeline-unscheduled-chip-${card.id}`}
              >
                {card.title}
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default TimelineRow;
