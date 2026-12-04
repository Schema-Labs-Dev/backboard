// QA's small pieces, from qa.evoke.black in Backboard's style: result and
// build status colours (kept, so results read the same), severity and kind
// tags, the stacked progress bar, dates in Lusaka time, and the template's
// inline markdown (bold, code) without HTML injection.
import type { BuildStatus, ResultStatus, Severity, FeedbackKind, Attachment } from '../lib/types';
import { cn } from '~/common/utils/cn';

// [theme-exception] QA's result colours, kept from qa.evoke.black.
export const QA_COLORS = { pass: '#00c875', fail: '#e2445c', blocked: '#fdab3d', skip: '#c4c4c4' } as const;

export const RESULT_STYLE: Record<ResultStatus | 'none', { label: string; bg: string; text: string }> = {
  pass: { label: 'Passed', bg: 'bg-[#00c875]', text: 'text-white' },
  fail: { label: 'Failed', bg: 'bg-[#e2445c]', text: 'text-white' },
  blocked: { label: 'Blocked', bg: 'bg-[#fdab3d]', text: 'text-white' },
  skip: { label: 'Skipped', bg: 'bg-[#c4c4c4]', text: 'text-white' },
  none: { label: 'Not run', bg: 'bg-bg-overlay', text: 'text-subtle' },
};

export const BUILD_STATUS: Record<BuildStatus, { label: string; dot: string; column: string }> = {
  testing: { label: 'Testing', dot: 'bg-primary', column: 'In QA' },
  needs_fixes: { label: 'Needs fixes', dot: 'bg-[#e2445c]', column: 'Needs fixes' },
  passed: { label: 'Passed', dot: 'bg-[#00c875]', column: 'Passed QA' },
  released: { label: 'Released', dot: 'bg-[#17153b] dark:bg-white', column: 'Released' },
};

export const SEVERITY_STYLE: Record<Severity, string> = {
  urgent: 'bg-[#fde8eb] text-[#c4314b]',
  high: 'bg-[#fff1df] text-[#c2700a]',
  medium: 'bg-[#e5f4ff] text-[#1f76c2]',
  low: 'bg-bg-overlay text-muted',
};

export const GROUP_COLORS = ['#579bfc', '#a25ddc', '#00c875', '#fdab3d', '#e2445c', '#ff7575', '#66ccff', '#9cd326'];

export function SeverityTag({ severity }: { severity: Severity | null }) {
  if (!severity) return null;
  return <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize', SEVERITY_STYLE[severity])}>{severity}</span>;
}

export function KindTag({ kind }: { kind: FeedbackKind }) {
  const style = { bug: 'bg-[#fde8eb] text-[#c4314b]', improvement: 'bg-[#f1e9fc] text-[#7e3fbf]', note: 'bg-bg-overlay text-muted' }[kind];
  return <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize', style)}>{kind === 'improvement' ? 'idea' : kind}</span>;
}

/** Stacked bar: passed, failed, blocked, skipped, then what's still to do. */
export function ProgressBar({ pass, fail, blocked, skip = 0, total, className }: { pass: number; fail: number; blocked: number; skip?: number; total: number; className?: string }) {
  const pct = (n: number) => (total > 0 ? `${(n / total) * 100}%` : '0%');
  return (
    <div className={cn('flex h-2 w-full overflow-hidden rounded-full bg-bg-sunken', className)}>
      <div style={{ width: pct(pass), background: QA_COLORS.pass }} />
      <div style={{ width: pct(fail), background: QA_COLORS.fail }} />
      <div style={{ width: pct(blocked), background: QA_COLORS.blocked }} />
      <div style={{ width: pct(skip), background: QA_COLORS.skip }} />
    </div>
  );
}

export function formatWhen(iso: string | null) {
  if (!iso) return '';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lusaka' }).format(new Date(iso));
}

/** **bold** and `code` in a line of template text, without HTML injection. */
export function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('**') ? (
          <strong key={i} className="font-semibold text-base">
            {p.slice(2, -2)}
          </strong>
        ) : p.startsWith('`') ? (
          <code key={i} className="rounded bg-bg-overlay px-1 py-0.5 font-mono text-[0.85em] text-base">
            {p.slice(1, -1)}
          </code>
        ) : (
          <span key={i}>{p}</span>
        )
      )}
    </>
  );
}

/** Paragraphs and bullet lists from an info section's markdown. */
export function Markdown({ text }: { text: string }) {
  const blocks: { kind: 'p' | 'ul'; lines: string[] }[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) {
      blocks.push({ kind: 'p', lines: [] });
      continue;
    }
    const bullet = /^[-*]\s+(.*)$/.exec(line);
    const last = blocks[blocks.length - 1];
    if (bullet) {
      if (last?.kind === 'ul') last.lines.push(bullet[1]!);
      else blocks.push({ kind: 'ul', lines: [bullet[1]!] });
    } else if (last?.kind === 'p') last.lines.push(line.replace(/^#+\s*/, ''));
    else blocks.push({ kind: 'p', lines: [line.replace(/^#+\s*/, '')] });
  }
  return (
    <div className="space-y-2 text-sm leading-relaxed text-muted">
      {blocks
        .filter((b) => b.lines.length)
        .map((b, i) =>
          b.kind === 'ul' ? (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {b.lines.map((l, j) => (
                <li key={j}>
                  <Inline text={l} />
                </li>
              ))}
            </ul>
          ) : (
            <p key={i}>
              <Inline text={b.lines.join(' ')} />
            </p>
          )
        )}
    </div>
  );
}

export function AttachmentThumbs({ files, onRemove }: { files: Attachment[]; onRemove?: ((id: string) => void) | undefined }) {
  if (!files.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {files.map((f) => (
        <div key={f.id} className="group relative">
          {f.content_type.startsWith('video/') ? (
            <video src={f.url} controls preload="metadata" className="h-28 rounded-lg border border-border bg-black" />
          ) : (
            <a href={f.url} target="_blank" rel="noreferrer">
              <img src={f.url} alt={f.pathname.split('/').pop() ?? 'attachment'} className="h-28 rounded-lg border border-border object-cover" />
            </a>
          )}
          {onRemove ? (
            <button
              type="button"
              aria-label="Remove file"
              onClick={() => onRemove(f.id)}
              className="absolute right-1 top-1 rounded-md bg-bg-surface/95 px-1.5 py-0.5 text-[11px] font-semibold text-danger opacity-0 transition group-hover:opacity-100"
            >
              Remove
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}

/** Where QA pages live in a workspace. */
export const qaPath = (ws: string, rest = '') => `/workspaces/${ws}/qa${rest}`;
