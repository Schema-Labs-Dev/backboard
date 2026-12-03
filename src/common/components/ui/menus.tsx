// Custom menus: a popover, a searchable option list (single or multi), a
// select that replaces the browser's, and a filter bar with chips. Keyboard:
// type to search, ↑↓ to move, Enter to pick, Esc to close.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as RP from '@radix-ui/react-popover';
import { CheckIcon, ChevronDownIcon, FunnelIcon, MagnifyingGlassIcon, PlusIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { cn } from '~/common/utils/cn';

// ── Popover ────────────────────────────────────────────────────────────────

export function Popover({
  trigger,
  children,
  open,
  onOpenChange,
  align = 'start',
  width = 260,
}: {
  trigger: ReactNode;
  children: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: 'start' | 'center' | 'end';
  width?: number;
}) {
  return (
    <RP.Root {...(open !== undefined ? { open } : {})} {...(onOpenChange ? { onOpenChange } : {})}>
      <RP.Trigger asChild>{trigger}</RP.Trigger>
      <RP.Portal>
        <RP.Content
          align={align}
          sideOffset={6}
          collisionPadding={12}
          style={{ width }}
          className="z-[70] rounded-xl border border-border bg-bg-surface p-1 shadow-[0_12px_32px_rgba(23,21,59,0.14)] outline-none data-[state=open]:animate-[popIn_120ms_ease-out]"
        >
          {children}
        </RP.Content>
      </RP.Portal>
    </RP.Root>
  );
}

// ── Option list ────────────────────────────────────────────────────────────

export interface Option {
  value: string;
  label: string;
  hint?: string | undefined;
  /** A dot, avatar or icon shown before the label. */
  leading?: ReactNode;
}

export function OptionList({
  options,
  value,
  onChange,
  multiple,
  searchable = true,
  placeholder = 'Search…',
  emptyText = 'Nothing matches',
}: {
  options: Option[];
  value: string[];
  onChange: (value: string[]) => void;
  multiple?: boolean;
  searchable?: boolean;
  placeholder?: string;
  emptyText?: string;
}) {
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const shown = useMemo(
    () => options.filter((o) => `${o.label} ${o.hint ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())),
    [options, q]
  );
  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const pick = (v: string) => {
    if (multiple) onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
    else onChange([v]);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(shown.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const o = shown[active];
      if (o) pick(o.value);
    }
  };

  return (
    <div onKeyDown={onKey}>
      {searchable && options.length > 6 ? (
        <div className="relative mb-1">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={placeholder}
            className="h-9 w-full rounded-lg border-0 bg-bg-overlay pl-8 pr-2 text-sm text-base outline-none placeholder:text-subtle"
          />
        </div>
      ) : (
        // Keeps keyboard focus inside the list when there's no search box.
        <input autoFocus readOnly aria-hidden className="sr-only" />
      )}
      <ul ref={listRef} role="listbox" aria-multiselectable={multiple || undefined} className="max-h-72 overflow-y-auto">
        {shown.map((o, i) => {
          const on = value.includes(o.value);
          return (
            <li key={o.value} role="option" aria-selected={on} data-index={i}>
              <button
                type="button"
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(o.value)}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm text-base',
                  i === active ? 'bg-bg-overlay' : ''
                )}
              >
                {multiple ? (
                  <span className={cn('flex h-4 w-4 shrink-0 items-center justify-center rounded border', on ? 'border-primary bg-primary text-white' : 'border-border-strong')}>
                    {on ? <CheckIcon className="h-3 w-3" strokeWidth={3} /> : null}
                  </span>
                ) : null}
                {o.leading ? <span className="flex shrink-0 items-center">{o.leading}</span> : null}
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{o.label}</span>
                  {o.hint ? <span className="block truncate text-[11px] text-subtle">{o.hint}</span> : null}
                </span>
                {!multiple && on ? <CheckIcon className="h-4 w-4 shrink-0 text-primary" /> : null}
              </button>
            </li>
          );
        })}
        {!shown.length ? <li className="px-2 py-3 text-center text-xs text-subtle">{emptyText}</li> : null}
      </ul>
    </div>
  );
}

// ── Select ─────────────────────────────────────────────────────────────────

/** A dropdown that looks like the rest of the app (not the browser's). */
export function SelectMenu({
  value,
  options,
  onChange,
  placeholder = 'Choose…',
  className,
  size = 'md',
  variant = 'field',
  ariaLabel,
  width,
}: {
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  size?: 'sm' | 'md';
  /** field: bordered like an input. quiet: borderless until hovered, for inline edits. */
  variant?: 'field' | 'quiet';
  ariaLabel?: string;
  width?: number;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      width={width ?? 240}
      trigger={
        <button
          type="button"
          aria-label={ariaLabel}
          aria-haspopup="listbox"
          className={cn(
            'flex w-full min-w-0 items-center gap-2 rounded-lg text-left text-sm text-base outline-none transition-colors',
            size === 'sm' ? 'h-8 px-2' : 'h-9 px-2.5',
            variant === 'field'
              ? 'border border-border bg-bg-surface hover:border-border-strong focus-visible:border-primary data-[state=open]:border-primary'
              : 'border border-transparent hover:border-border data-[state=open]:border-primary',
            className
          )}
        >
          {current?.leading ? <span className="flex shrink-0 items-center">{current.leading}</span> : null}
          <span className={cn('min-w-0 flex-1 truncate', !current && 'text-subtle')}>{current?.label ?? placeholder}</span>
          <ChevronDownIcon className="h-4 w-4 shrink-0 text-subtle" />
        </button>
      }
    >
      <OptionList
        options={options}
        value={value ? [value] : []}
        onChange={(v) => {
          onChange(v[0] ?? '');
          setOpen(false);
        }}
      />
    </Popover>
  );
}

// ── Filter bar ─────────────────────────────────────────────────────────────

export interface FilterField {
  key: string;
  label: string;
  icon: ReactNode;
  options: Option[];
  /** Words for the chip: "is" for one value, "is any of" for several. */
  multiple?: boolean;
}

/**
 * "Filter" opens a list of fields, then the field's values; each active
 * filter shows as a chip ("Type is Venue, Partner") you can reopen or clear.
 */
export function FilterBar({
  fields,
  values,
  onChange,
  children,
}: {
  fields: FilterField[];
  values: Record<string, string[]>;
  onChange: (key: string, value: string[]) => void;
  /** Extra controls on the left (search, quick toggles). */
  children?: ReactNode;
}) {
  const [adding, setAdding] = useState(false);
  const [field, setField] = useState<string | null>(null);
  const activeKeys = fields.filter((f) => (values[f.key] ?? []).length);
  const pickable = fields.filter((f) => !(values[f.key] ?? []).length);
  const chosen = fields.find((f) => f.key === field);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {children}
      {activeKeys.map((f) => (
        <FilterChip key={f.key} field={f} value={values[f.key] ?? []} onChange={(v) => onChange(f.key, v)} />
      ))}
      {pickable.length ? (
        <Popover
          open={adding}
          onOpenChange={(o) => {
            setAdding(o);
            if (!o) setField(null);
          }}
          width={chosen ? 260 : 220}
          trigger={
            <button
              type="button"
              className="flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-border-strong px-2.5 text-sm font-medium text-muted transition-colors hover:border-primary hover:text-base data-[state=open]:border-primary data-[state=open]:text-base"
            >
              {activeKeys.length ? <PlusIcon className="h-4 w-4" /> : <FunnelIcon className="h-4 w-4" />}
              {activeKeys.length ? 'Add filter' : 'Filter'}
            </button>
          }
        >
          {chosen ? (
            <>
              <p className="px-2 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle">{chosen.label}</p>
              <OptionList
                options={chosen.options}
                value={values[chosen.key] ?? []}
                multiple
                onChange={(v) => onChange(chosen.key, v)}
              />
            </>
          ) : (
            <ul>
              {pickable.map((f) => (
                <li key={f.key}>
                  <button type="button" onClick={() => setField(f.key)} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm text-base hover:bg-bg-overlay">
                    <span className="text-subtle">{f.icon}</span>
                    {f.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Popover>
      ) : null}
      {activeKeys.length ? (
        <button
          type="button"
          onClick={() => activeKeys.forEach((f) => onChange(f.key, []))}
          className="h-9 rounded-lg px-2 text-sm font-medium text-subtle hover:text-base"
        >
          Clear
        </button>
      ) : null}
    </div>
  );
}

function FilterChip({ field, value, onChange }: { field: FilterField; value: string[]; onChange: (v: string[]) => void }) {
  const labels = value.map((v) => field.options.find((o) => o.value === v)?.label ?? v);
  const summary = labels.length <= 2 ? labels.join(', ') : `${labels.length} selected`;
  return (
    <span className="flex h-9 items-stretch overflow-hidden rounded-lg border border-primary/30 bg-primary/5 text-sm">
      <Popover
        width={260}
        trigger={
          <button type="button" className="flex items-center gap-1.5 pl-2.5 pr-1.5 hover:bg-primary/10">
            <span className="text-primary">{field.icon}</span>
            <span className="text-muted">{field.label}</span>
            <span className="text-subtle">{value.length > 1 ? 'is any of' : 'is'}</span>
            <span className="max-w-[180px] truncate font-semibold text-base">{summary}</span>
          </button>
        }
      >
        <OptionList options={field.options} value={value} multiple onChange={onChange} />
      </Popover>
      <button type="button" onClick={() => onChange([])} aria-label={`Remove ${field.label} filter`} className="flex items-center border-l border-primary/20 px-1.5 text-subtle hover:bg-primary/10 hover:text-base">
        <XMarkIcon className="h-3.5 w-3.5" />
      </button>
    </span>
  );
}
