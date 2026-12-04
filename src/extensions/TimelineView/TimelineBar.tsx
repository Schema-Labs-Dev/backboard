// TimelineBar — one card as a soft bar from start_date to due_date, tinted with
// its first label's colour. Drag the body to move both dates; the edge handles
// (shown on hover) change one. When the bar is too short for its title (a
// one-day card), the title sits just after it instead of being cut to "Ven…".
import translations from './translations/en.json';
import type { TimelineBarProps } from './types';

const HANDLE_WIDTH = 8;
const BAR_HEIGHT = 26;
const BAR_TOP = 10;
/** Vertical space per sub-row (bar + gap). */
export const ROW_SLOT_HEIGHT = BAR_HEIGHT + 6;
const DEFAULT_COLOR = '#5b7cff';
const MIN_BAR_WIDTH = 14;
/** Widest a bar grows to fit its title; longer titles truncate. */
const MAX_TITLE_BAR = 320;
const BAR_PAD = 20;

let ctx: CanvasRenderingContext2D | null = null;
/** The real rendered width of a title in the bar's font. */
export function titleWidth(title: string): number {
  if (typeof document === 'undefined') return title.length * 6.4;
  if (!ctx) {
    ctx = document.createElement('canvas').getContext('2d');
    if (ctx) ctx.font = `500 11.5px ${getComputedStyle(document.body).fontFamily}`;
  }
  return ctx ? ctx.measureText(title).width : title.length * 6.4;
}

function parseLocalDate(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split('-');
  return new Date(Number(y), Number(m) - 1, Number(d));
}

function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

/** Where a bar sits: its dates' span, widened (never shortened) to hold the whole title. */
export function barGeometry(startStr: string, dueStr: string, originDate: Date, dayWidth: number, title = '', extra = 0) {
  const startDate = parseLocalDate(startStr);
  const durationDays = Math.max(daysBetween(startDate, parseLocalDate(dueStr)) + 1, 1);
  const left = daysBetween(originDate, startDate) * dayWidth + 2;
  const fit = title ? Math.min(MAX_TITLE_BAR, titleWidth(title) + BAR_PAD + extra) : 0;
  const width = Math.max(durationDays * dayWidth - 4, MIN_BAR_WIDTH, fit);
  return { left, width };
}

/** Room for the "Overdue" tag inside a bar. */
export const OVERDUE_TAG = 58;
export const isOverdue = (dueStr: string, today?: Date) => !!today && parseLocalDate(dueStr) < today;

const TimelineBar = ({
  card,
  originDate,
  dayWidth,
  rowIndex,
  today,
  dragOverride,
  onCardClick,
  onMoveStart,
  onResizeLeftStart,
  onResizeRightStart,
}: TimelineBarProps) => {
  const startDateStr = (dragOverride?.start_date ?? card.start_date)!;
  const dueDateStr = (dragOverride?.due_date ?? card.due_date)!;
  const overdue = isOverdue(dueDateStr, today);
  const { left, width } = barGeometry(startDateStr, dueDateStr, originDate, dayWidth, card.title, overdue ? OVERDUE_TAG : 0);
  const color = card.labels?.[0]?.color ?? DEFAULT_COLOR;
  const top = BAR_TOP + rowIndex * ROW_SLOT_HEIGHT;

  return (
    <div
        data-testid={`timeline-bar-${card.id}`}
        title={card.title}
        // [theme-exception] white text on the label's solid colour
        className="group absolute flex select-none items-center overflow-hidden rounded-md text-[11.5px] font-medium text-white"
        style={{ left, width, top, height: BAR_HEIGHT, backgroundColor: color }}
      >
        <div
          data-testid={`timeline-bar-resize-left-${card.id}`}
          onMouseDown={(e) => {
            e.stopPropagation();
            onResizeLeftStart(card.id, e);
          }}
          className="absolute inset-y-0 left-0 z-10 flex cursor-ew-resize items-center justify-center opacity-0 transition-opacity group-hover:opacity-100"
          style={{ width: HANDLE_WIDTH }}
          aria-label={translations['TimelineView.ariaResizeStart']}
        >
          <span className="h-3 w-[2px] rounded-full bg-white/70" />
        </div>
        <div
          onMouseDown={(e) => {
            onMoveStart(card.id, e);
          }}
          onClick={() => {
            onCardClick(card.id);
          }}
          className="flex h-full flex-1 cursor-grab items-center overflow-hidden px-2 active:cursor-grabbing"
          role="button"
          tabIndex={0}
          aria-label={card.title}
        >
          <span className="truncate">{card.title}</span>
          {overdue && <span className="ml-auto shrink-0 rounded bg-white/25 px-1 text-[10px] font-semibold">Overdue</span>}
        </div>
        <div
          data-testid={`timeline-bar-resize-right-${card.id}`}
          onMouseDown={(e) => {
            e.stopPropagation();
            onResizeRightStart(card.id, e);
          }}
          className="absolute inset-y-0 right-0 z-10 flex cursor-ew-resize items-center justify-center opacity-0 transition-opacity group-hover:opacity-100"
          style={{ width: HANDLE_WIDTH }}
          aria-label={translations['TimelineView.ariaResizeDue']}
        >
          <span className="h-3 w-[2px] rounded-full bg-white/70" />
        </div>
      </div>
  );
};

export default TimelineBar;
