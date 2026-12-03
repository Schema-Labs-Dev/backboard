// The CRM's header and filter row, shared by the pipeline and the table.
// Filters live in the URL (comma-separated values), so a view can be shared.
import { useMemo } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  BuildingStorefrontIcon,
  FlagIcon,
  MagnifyingGlassIcon,
  MapPinIcon,
  PlusIcon,
  Squares2X2Icon,
  StarIcon,
  TableCellsIcon,
  UserIcon,
  ViewColumnsIcon,
} from '@heroicons/react/24/outline';
import Button from '~/common/components/Button';
import { Avatar } from '~/common/components/ui';
import { FilterBar, type FilterField } from '~/common/components/ui/menus';
import { cn } from '~/common/utils/cn';
import { useAppSelector } from '~/hooks/useAppSelector';
import { selectAuthUser } from '~/extensions/Auth/duck/authDuck';
import type { Member, OrganisationFilters, Stage } from '../crm.api';
import { personName, PriorityMark, StageDot, TYPES } from './parts';

const KEYS = ['q', 'stageId', 'assignee', 'type', 'tier', 'priority', 'city'] as const;
type Key = (typeof KEYS)[number];

export function useCrmFilters(): [OrganisationFilters & { city?: string }, (patch: Partial<Record<Key, string | undefined>>) => void] {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => {
    const f: Record<string, string> = {};
    for (const k of KEYS) {
      const v = params.get(k);
      if (v) f[k] = v;
    }
    return f as OrganisationFilters & { city?: string };
  }, [params]);
  const set = (patch: Partial<Record<Key, string | undefined>>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };
  return [filters, set];
}

const list = (v: string | undefined) => (v ? v.split(',').filter(Boolean) : []);
const icon = (C: typeof UserIcon) => <C className="h-4 w-4" />;

export default function CrmToolbar({
  workspaceId,
  title,
  description,
  members,
  stages,
  cities,
  view,
  onNew,
}: {
  workspaceId: string;
  title: string;
  description: string;
  members: Member[];
  stages: Stage[];
  cities: string[];
  view: 'pipeline' | 'table';
  onNew: () => void;
}) {
  const [filters, setFilter] = useCrmFilters();
  const { search } = useLocation();
  const me = useAppSelector(selectAuthUser);
  const mine = filters.assignee === 'me';

  const fields: FilterField[] = [
    ...(view === 'table'
      ? [
          {
            key: 'stageId',
            label: 'Stage',
            icon: icon(ViewColumnsIcon),
            options: stages.map((s) => ({ value: s.id, label: s.name, leading: <StageDot stage={s} /> })),
          },
        ]
      : []),
    {
      key: 'assignee',
      label: 'Assignee',
      icon: icon(UserIcon),
      options: [
        { value: 'me', label: 'Me', leading: <Avatar name={me?.name ?? 'Me'} size={20} /> },
        { value: 'none', label: 'No one', leading: <span className="h-5 w-5 rounded-full border border-dashed border-border-strong" /> },
        ...members
          .filter((m) => m.userId !== me?.id)
          .map((m) => ({ value: m.userId, label: personName(m), hint: m.email, leading: <Avatar name={personName(m)} src={m.avatarUrl} size={20} /> })),
      ],
    },
    { key: 'type', label: 'Type', icon: icon(BuildingStorefrontIcon), options: TYPES.map((t) => ({ value: t.value, label: t.label })) },
    {
      key: 'tier',
      label: 'Tier',
      icon: icon(StarIcon),
      options: [
        { value: 'A', label: 'Tier A' },
        { value: 'B', label: 'Tier B' },
        { value: 'C', label: 'Tier C' },
        { value: 'none', label: 'No tier' },
      ],
    },
    {
      key: 'priority',
      label: 'Priority',
      icon: icon(FlagIcon),
      options: (['high', 'medium', 'low'] as const).map((p) => ({ value: p, label: p[0]!.toUpperCase() + p.slice(1), leading: <PriorityMark priority={p} /> })),
    },
    { key: 'city', label: 'City', icon: icon(MapPinIcon), options: cities.map((c) => ({ value: c, label: c })) },
  ];

  const values = Object.fromEntries(fields.map((f) => [f.key, list((filters as Record<string, string | undefined>)[f.key])]));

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
                className={cn('flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 text-sm font-medium transition-colors', view === key ? 'bg-bg-overlay text-base' : 'text-subtle hover:text-base')}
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

      <FilterBar fields={fields} values={values} onChange={(key, v) => setFilter({ [key]: v.join(',') || undefined } as Partial<Record<Key, string>>)}>
        <div className="relative w-full max-w-[260px]">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
          <input
            value={filters.q ?? ''}
            onChange={(e) => setFilter({ q: e.target.value || undefined })}
            placeholder="Search name, city, segment"
            className="h-9 w-full rounded-lg border border-border bg-bg-surface pl-8 pr-2.5 text-sm text-base outline-none placeholder:text-subtle focus:border-primary"
          />
        </div>
        <button
          type="button"
          onClick={() => setFilter({ assignee: mine ? undefined : 'me' })}
          aria-pressed={mine}
          className={cn(
            'flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium transition-colors',
            mine ? 'border-primary/30 bg-primary/10 text-primary' : 'border-border bg-bg-surface text-muted hover:text-base'
          )}
        >
          <UserIcon className="h-4 w-4" />
          Mine
        </button>
      </FilterBar>
    </div>
  );
}
