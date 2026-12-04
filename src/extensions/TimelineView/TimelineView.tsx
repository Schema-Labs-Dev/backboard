// TimelineView — root component for the Timeline (Gantt-style) board view.
// One swimlane per list on a scrollable date axis. Every card with a due date is
// on it (overdue ones too); a card without a start date shows as a one-day bar
// on its due date, with its title beside the bar when the bar is too short.
import { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import TimelineHeader from './TimelineHeader';
import TimelineRow from './TimelineRow';
import TimelineZoomControl from './TimelineZoomControl';
import translations from './translations/en.json';
import type { TimelineViewProps, ZoomLevel, Swimlane } from './types';

/** Days to render before today — determines the origin of the date axis. */
const DAYS_BEFORE_TODAY = 90;
/** Total number of days in the timeline window (≈ 1 year). */
const TIMELINE_DAYS = 371;
/** Width in pixels per day at each zoom level. */
const DAY_WIDTH: Record<ZoomLevel, number> = {
  day: 56,
  week: 20,
  month: 5,
};
/** Fixed width of the sticky swimlane label column (px). */
const LABEL_WIDTH = 184;

const iso = (d: Date) =>
  `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const TimelineView = ({ cards, lists, onCardClick, addToast: _addToast }: TimelineViewProps) => {
  const [zoom, setZoom] = useState<ZoomLevel>('week');
  const scrollRef = useRef<HTMLDivElement>(null);

  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  // First day on the axis: 90 days back, moved to a Monday so weeks line up.
  const originDate = useMemo(() => {
    const d = new Date(today);
    d.setDate(d.getDate() - DAYS_BEFORE_TODAY);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  }, [today]);

  const dayWidth = DAY_WIDTH[zoom];
  const todayOffsetDays = Math.round((today.getTime() - originDate.getTime()) / 86400000);

  // Put today a third of the way in, so what's coming has the most room.
  const scrollToToday = useCallback(() => {
    if (!scrollRef.current) return;
    const viewportWidth = scrollRef.current.clientWidth - LABEL_WIDTH;
    scrollRef.current.scrollLeft = Math.max(0, todayOffsetDays * dayWidth - viewportWidth / 3);
  }, [dayWidth, todayOffsetDays]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    scrollToToday();
  }, [zoom]);

  const { swimlanes, dated, undated } = useMemo(() => {
    const first = iso(originDate);
    let datedCount = 0;
    let undatedCount = 0;
    const lanes: Swimlane[] = Object.values(lists).map((list) => {
      const listCards = cards.filter((c) => c.list_id === list.id);
      const scheduled = listCards
        .filter((c) => !!c.due_date && c.due_date.slice(0, 10) >= first)
        .map((c) => {
          const due = c.due_date!.slice(0, 10);
          const start = c.start_date?.slice(0, 10);
          return start && start <= due ? c : { ...c, start_date: due };
        });
      const noDate = listCards.filter((c) => !c.due_date).length;
      datedCount += scheduled.length;
      undatedCount += noDate;
      return {
        listId: list.id,
        listTitle: list.title,
        scheduledCards: scheduled,
        unscheduledCards: [],
        undatedCount: noDate,
      };
    });
    return { swimlanes: lanes, dated: datedCount, undated: undatedCount };
  }, [cards, lists, originDate]);

  const totalWidth = LABEL_WIDTH + TIMELINE_DAYS * dayWidth;

  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-bg-surface" data-testid="timeline-view">
      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        <button
          type="button"
          onClick={scrollToToday}
          data-testid="timeline-today-button"
          className="h-7 rounded-md border border-border px-2.5 text-xs font-medium text-base hover:bg-bg-overlay"
        >
          {translations['TimelineView.todayMarkerLabel']}
        </button>
        <TimelineZoomControl zoom={zoom} onZoomChange={setZoom} />
        <span className="ml-auto text-xs text-subtle">
          {dated} {dated === 1 ? 'card' : 'cards'} with dates
          {undated > 0 ? ` · ${String(undated)} without` : ''}
        </span>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-auto" data-testid="timeline-scroll">
        <div className="relative min-h-full" style={{ width: totalWidth }}>
          <TimelineHeader
            zoom={zoom}
            originDate={originDate}
            totalDays={TIMELINE_DAYS}
            dayWidth={dayWidth}
            labelWidth={LABEL_WIDTH}
            today={today}
          />

          {swimlanes.map((lane) => (
            <TimelineRow
              key={lane.listId}
              swimlane={lane}
              zoom={zoom}
              originDate={originDate}
              totalDays={TIMELINE_DAYS}
              dayWidth={dayWidth}
              labelWidth={LABEL_WIDTH}
              today={today}
              onCardClick={onCardClick}
              {...(_addToast !== undefined ? { addToast: _addToast } : {})}
            />
          ))}

          {/* The label column runs to the bottom so the page never ends in a void. */}
          <div
            aria-hidden
            className="pointer-events-none absolute bottom-0 left-0 top-0 border-r border-border"
            style={{ width: LABEL_WIDTH }}
          />

          {/* Today line, through the header and every lane. */}
          <div
            aria-hidden
            className="pointer-events-none absolute bottom-0 top-0 z-[5] w-px bg-primary opacity-60"
            style={{ left: LABEL_WIDTH + todayOffsetDays * dayWidth + dayWidth / 2 }}
          />

          {dated === 0 && (
            <div className="pointer-events-none absolute inset-x-0 top-40 flex justify-center" style={{ paddingLeft: LABEL_WIDTH }}>
              <p className="rounded-lg border border-border bg-bg-surface px-4 py-3 text-sm text-subtle">
                No dates yet. Give a card a due date and it shows up here.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TimelineView;
