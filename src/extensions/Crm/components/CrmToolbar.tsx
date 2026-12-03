// The CRM's header and filter row, shared by the pipeline and the table.
// Filters live in the URL, so a filtered view can be shared or bookmarked.
import { useMemo } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { MagnifyingGlassIcon, PlusIcon, Squares2X2Icon, TableCellsIcon } from '@heroicons/react/24/outline';
import Button from '~/common/components/Button';
import { cn } from '~/common/utils/cn';
import type { Member, OrganisationFilters } from '../crm.api';
import { personName, TYPES } from './parts';

export function useCrmFilters(): [OrganisationFilters, (patch: Partial<Record<keyof OrganisationFilters, string | undefined>>) => void] {
  const [params, setParams] = useSearchParams();
  const filters = useMemo<OrganisationFilters>(() => {
    const f: OrganisationFilters = {};
    for (const k of ['q', 'stageId', 'assignee', 'type', 'tier', 'priority'] as const) {
      const v = params.get(k);
      if (v) f[k] = v;
    }
    return f;
  }, [params]);
  const set = (patch: Partial<Record<keyof OrganisationFilters, string | undefined>>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };
  return [filters, set];
}

const select =
  'h-9 rounded-lg border border-border bg-bg-surface pl-2.5 pr-7 text-sm text-base outline-none hover:border-border-strong focus:border-primary';

export default function CrmToolbar({
  workspaceId,
  title,
  description,
  members,
  view,
  onNew,
}: {
  workspaceId: string;
  title: string;
  description: string;
  members: Member[];
  view: 'pipeline' | 'table';
  onNew: () => void;
}) {
  const [filters, setFilter] = useCrmFilters();
  const { search } = useLocation();
  const active = Object.values(filters).some(Boolean);

  return (
    <div className="mb-5">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-base">{title}</h1>
          <p className="mt-1 text-sm text-subtle">{description}</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-[12px] border border-border bg-bg-surface p-0.5" role="tablist" aria-label="View">
            {(
              [
                ['pipeline', 'Pipeline', Squares2X2Icon, `/workspaces/${workspaceId}/crm`],
                ['table', 'Table', TableCellsIcon, `/workspaces/${workspaceId}/crm/table`],
              ] as const
            ).map(([key, label, Icon, to]) => (
              <Link
                key={key}
                to={`${to}${search}`}
                role="tab"
                aria-selected={view === key}
                className={cn(
                  'flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 text-sm font-medium transition-colors',
                  view === key ? 'bg-bg-overlay text-base' : 'text-subtle hover:text-base'
                )}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            ))}
          </div>
          <Button variant="primary" size="md" onClick={onNew} className="gap-1.5">
            <PlusIcon className="h-4 w-4" />
            New organisation
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-[280px]">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
          <input
            value={filters.q ?? ''}
            onChange={(e) => setFilter({ q: e.target.value || undefined })}
            placeholder="Search name, city, segment"
            className="h-9 w-full rounded-lg border border-border bg-bg-surface pl-8 pr-2.5 text-sm text-base outline-none placeholder:text-subtle focus:border-primary"
          />
        </div>
        <select aria-label="Assignee" value={filters.assignee ?? ''} onChange={(e) => setFilter({ assignee: e.target.value || undefined })} className={select}>
          <option value="">Everyone's</option>
          <option value="me">Mine</option>
          <option value="none">Unassigned</option>
          {members.map((m) => (
            <option key={m.userId} value={m.userId}>
              {personName(m)}
            </option>
          ))}
        </select>
        <select aria-label="Type" value={filters.type ?? ''} onChange={(e) => setFilter({ type: e.target.value || undefined })} className={select}>
          <option value="">All types</option>
          {TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
        <select aria-label="Tier" value={filters.tier ?? ''} onChange={(e) => setFilter({ tier: e.target.value || undefined })} className={select}>
          <option value="">Any tier</option>
          <option value="A">Tier A</option>
          <option value="B">Tier B</option>
          <option value="C">Tier C</option>
        </select>
        <select aria-label="Priority" value={filters.priority ?? ''} onChange={(e) => setFilter({ priority: e.target.value || undefined })} className={select}>
          <option value="">Any priority</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        {active ? (
          <button
            type="button"
            onClick={() => setFilter({ q: undefined, stageId: undefined, assignee: undefined, type: undefined, tier: undefined, priority: undefined })}
            className="h-9 rounded-lg px-2.5 text-sm font-medium text-primary hover:bg-primary/10"
          >
            Clear
          </button>
        ) : null}
      </div>
    </div>
  );
}
