// TimelineZoomControl — Day / Week / Month, as a quiet segmented control.
import translations from './translations/en.json';
import type { TimelineZoomControlProps, ZoomLevel } from './types';

const ZOOM_LABELS: Record<ZoomLevel, string> = {
  day: translations['TimelineView.zoomDay'],
  week: translations['TimelineView.zoomWeek'],
  month: translations['TimelineView.zoomMonth'],
};

const ZOOM_LEVELS: ZoomLevel[] = ['day', 'week', 'month'];

const TimelineZoomControl = ({ zoom, onZoomChange }: TimelineZoomControlProps) => (
  <div
    className="flex h-7 items-center rounded-md bg-bg-sunken p-0.5"
    role="group"
    aria-label={translations['TimelineView.zoomLabel']}
    data-testid="timeline-zoom-control"
  >
    {ZOOM_LEVELS.map((level) => (
      <button
        key={level}
        type="button"
        onClick={() => {
          onZoomChange(level);
        }}
        aria-pressed={zoom === level}
        data-testid={`timeline-zoom-${level}`}
        className={`h-6 rounded px-2.5 text-xs font-medium transition-colors ${
          zoom === level ? 'bg-bg-surface text-base ring-1 ring-border' : 'text-subtle hover:text-base'
        }`}
      >
        {ZOOM_LABELS[level]}
      </button>
    ))}
  </div>
);

export default TimelineZoomControl;
