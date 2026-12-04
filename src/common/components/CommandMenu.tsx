// ⌘K: jump anywhere, find anything, start anything. Opens with places to go,
// this workspace's boards and things to create; typing filters those at once
// and searches cards, boards and CRM organisations as you go.
// After Linear's and Attio's command menus.
import { useEffect, useMemo, useRef, useState, type ComponentType, type SVGProps } from 'react';
import { useNavigate } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ArrowRightIcon,
  BeakerIcon,
  BuildingStorefrontIcon,
  CommandLineIcon,
  CheckCircleIcon,
  Cog6ToothIcon,
  DocumentTextIcon,
  FunnelIcon,
  HomeIcon,
  MagnifyingGlassIcon,
  MoonIcon,
  PlusIcon,
  RectangleStackIcon,
  Squares2X2Icon,
  SparklesIcon,
  SunIcon,
  UsersIcon,
} from '@heroicons/react/24/outline';
import { cn } from '~/common/utils/cn';
import { useAppSelector } from '~/hooks/useAppSelector';
import { useTheme } from '~/common/hooks/useTheme';
import { boardsSelector } from '~/extensions/Board/containers/BoardListPage/BoardListPage.duck';
import { boardShortId, boardTone, boardWorkspaceId } from '~/extensions/Board/api';
import { selectActiveWorkspace } from '~/extensions/Workspace/duck/workspaceDuck';
import { useWorkspaceModules } from '~/extensions/Workspace/workspaceTypes';
import { searchWorkspace, type SearchResult } from '~/extensions/Search/api';
import { useOrganisationsQuery } from '~/extensions/Crm/crm.api';
import { typeLabel } from '~/extensions/Crm/components/parts';

type Icon = ComponentType<SVGProps<SVGSVGElement>>;
type Item = {
  id: string;
  group: string;
  label: string;
  hint?: string | undefined;
  icon?: Icon | undefined;
  swatch?: string | undefined;
  keywords?: string | undefined;
  run: () => void;
};

const matches = (item: Item, q: string) => {
  const hay = `${item.label} ${item.hint ?? ''} ${item.keywords ?? ''}`.toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w));
};

export default function CommandMenu({
  token,
  isOpen,
  onClose,
  onSelect,
}: {
  workspaceId: string;
  token: string;
  isOpen: boolean;
  onClose: () => void;
  /** Open a card or board search result (the shell knows the links). */
  onSelect: (result: SearchResult) => void;
}) {
  const navigate = useNavigate();
  const ws = useAppSelector(selectActiveWorkspace);
  const wsId = ws?.id ?? '';
  const modules = useWorkspaceModules();
  const canManage = ws?.callerRole === 'OWNER' || ws?.callerRole === 'ADMIN';
  const { theme, cycle: toggleTheme } = useTheme();
  const allBoards = useAppSelector(boardsSelector);
  const boards = useMemo(
    () => allBoards.filter((b) => boardWorkspaceId(b) === wsId && b.state !== 'ARCHIVED').sort((a, b) => Number(!!b.isStarred) - Number(!!a.isStarred)),
    [allBoards, wsId]
  );

  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [remote, setRemote] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setDebounced('');
      setRemote([]);
      setActive(0);
    }
  }, [isOpen]);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 150);
    return () => clearTimeout(t);
  }, [query]);

  // Cards and boards from the server.
  useEffect(() => {
    if (debounced.length < 2 || !wsId) {
      setRemote([]);
      return;
    }
    let cancelled = false;
    setSearching(true);
    searchWorkspace({ workspaceId: wsId, q: debounced, token, limit: 8 })
      .then((r) => !cancelled && setRemote(r.data))
      .catch(() => !cancelled && setRemote([]))
      .finally(() => !cancelled && setSearching(false));
    return () => {
      cancelled = true;
    };
  }, [debounced, wsId, token]);

  // CRM organisations, where the CRM is on.
  const { data: orgs = [], isFetching: orgsLoading } = useOrganisationsQuery(
    { workspaceId: wsId, filters: { q: debounced } },
    { skip: !isOpen || !modules.crm || debounced.length < 2 }
  );

  const go = (to: string) => () => {
    onClose();
    navigate(to);
  };

  const items = useMemo<Item[]>(() => {
    if (!wsId) return [];
    const q = query.trim();
    const nav: Item[] = [
      { id: 'go-home', group: 'Go to', label: 'Overview', icon: HomeIcon, run: go(`/workspaces/${wsId}/home`) },
      { id: 'go-boards', group: 'Go to', label: 'Boards', icon: RectangleStackIcon, run: go(`/workspaces/${wsId}/boards`) },
      ...(modules.crm
        ? [
            { id: 'go-pipeline', group: 'Go to', label: 'Pipeline', icon: FunnelIcon, keywords: 'crm deals stages', run: go(`/workspaces/${wsId}/crm`) },
            { id: 'go-orgs', group: 'Go to', label: 'Organisations', icon: BuildingStorefrontIcon, keywords: 'crm venues partners creators table', run: go(`/workspaces/${wsId}/crm/table`) },
            { id: 'go-followups', group: 'Go to', label: 'Tasks', icon: CheckCircleIcon, keywords: 'crm follow-ups next steps due overdue', run: go(`/workspaces/${wsId}/crm/follow-ups`) },
            { id: 'go-team', group: 'Go to', label: 'Workload', icon: UsersIcon, keywords: 'crm team people workload overdue attention', run: go(`/workspaces/${wsId}/crm/team`) },
          ]
        : []),
      ...(modules.qa
        ? [
            { id: 'go-qa', group: 'Go to', label: 'QA builds', icon: BeakerIcon, keywords: 'qa testing test plan testflight results', run: go(`/workspaces/${wsId}/qa`) },
            { id: 'new-qa', group: 'Create', label: 'Import a QA build', icon: PlusIcon, keywords: 'qa template testflight', run: go(`/workspaces/${wsId}/qa/new`) },
          ]
        : []),
      { id: 'go-members', group: 'Go to', label: 'Members', icon: UsersIcon, keywords: 'people team invite', run: go(`/workspace/${wsId}`) },
      ...(canManage ? [{ id: 'go-settings', group: 'Go to', label: 'Workspace settings', icon: Cog6ToothIcon, keywords: 'type modules sections', run: go(`/workspaces/${wsId}/settings`) }] : []),
      { id: 'go-workspaces', group: 'Go to', label: 'All workspaces', icon: Squares2X2Icon, keywords: 'switch', run: go('/workspaces') },
    ];
    const boardItems: Item[] = boards.map((b) => ({
      id: `board-${b.id}`,
      group: 'Boards',
      label: b.title,
      swatch: boardTone(b.title),
      hint: b.isStarred ? 'Starred' : undefined,
      run: go(`/b/${boardShortId(b)}`),
    }));
    const create: Item[] = [
      { id: 'new-board', group: 'Create', label: 'New board', icon: PlusIcon, keywords: 'create add', run: go(`/workspaces/${wsId}/boards?new=1`) },
      ...(modules.crm
        ? [{ id: 'new-org', group: 'Create', label: 'New organisation', icon: PlusIcon, keywords: 'create add crm venue partner creator', run: go(`/workspaces/${wsId}/crm/table?new=1`) }]
        : []),
      { id: 'new-ws', group: 'Create', label: 'New workspace', icon: PlusIcon, keywords: 'create add', run: go('/workspaces?new=1') },
    ];
    const prefs: Item[] = [
      {
        id: 'theme',
        group: 'Preferences',
        label: theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode',
        icon: theme === 'dark' ? SunIcon : MoonIcon,
        keywords: 'theme appearance',
        run: () => {
          toggleTheme();
          onClose();
        },
      },
      { id: 'profile', group: 'Preferences', label: 'Your profile', icon: DocumentTextIcon, keywords: 'account name avatar', run: go('/settings/profile') },
      { id: 'tour', group: 'Preferences', label: 'Take the tour', icon: SparklesIcon, keywords: 'tutorial help onboarding guide intro', run: () => { onClose(); window.dispatchEvent(new Event('backboard:tour')); } },
      { id: 'agents', group: 'Preferences', label: 'Connect an agent (MCP)', icon: CommandLineIcon, keywords: 'claude cursor api token mcp ai', run: go('/settings/api-tokens') },
    ];

    if (!q) return [...boardItems.slice(0, 6), ...nav, ...create, ...prefs];

    const local = [...nav, ...boardItems, ...create, ...prefs].filter((i) => matches(i, q));
    const seenBoards = new Set(boardItems.filter((i) => matches(i, q)).map((i) => i.id.replace('board-', '')));
    const orgItems: Item[] = orgs.slice(0, 6).map((o) => ({
      id: `org-${o.id}`,
      group: 'Organisations',
      label: o.name,
      hint: [typeLabel(o.type), o.city].filter(Boolean).join(' · '),
      icon: BuildingStorefrontIcon,
      run: go(`/workspaces/${wsId}/crm/o/${o.id}`),
    }));
    const remoteItems: Item[] = remote
      .filter((r) => !(r.type === 'board' && seenBoards.has(r.id)))
      .map((r) => ({
        id: `${r.type}-${r.id}`,
        group: r.type === 'board' ? 'Boards' : 'Cards',
        label: r.title,
        hint: r.archived ? 'Archived' : undefined,
        icon: r.type === 'card' ? DocumentTextIcon : RectangleStackIcon,
        run: () => {
          onClose();
          onSelect(r);
        },
      }));
    // Order: what you can go to, then records, then actions.
    const order = ['Go to', 'Boards', 'Cards', 'Organisations', 'Create', 'Preferences'];
    return [...local, ...remoteItems, ...orgItems].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, wsId, boards, remote, orgs, modules.crm, modules.qa, canManage, theme]);

  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      items[active]?.run();
    }
  };

  const busy = searching || orgsLoading;
  let lastGroup = '';

  return (
    <Dialog.Root open={isOpen} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/25 backdrop-blur-[1px]" />
        <Dialog.Content
          aria-label="Command menu"
          onKeyDown={onKeyDown}
          className="fixed left-1/2 top-[12vh] z-[60] w-[min(640px,94vw)] -translate-x-1/2 overflow-hidden rounded-2xl border border-border bg-bg-surface shadow-[0_24px_80px_rgba(0,0,0,0.28)] focus:outline-none"
        >
          <Dialog.Title className="sr-only">Search and commands</Dialog.Title>
          <div className="flex items-center gap-3 border-b border-border px-4">
            <MagnifyingGlassIcon className="h-5 w-5 shrink-0 text-subtle" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={modules.crm ? 'Search boards, cards, organisations, or type a command…' : 'Search boards and cards, or type a command…'}
              className="h-14 flex-1 bg-transparent text-[15px] text-base placeholder:text-subtle focus:outline-none"
              aria-controls="command-menu-list"
              aria-activedescendant={items[active] ? `cmd-${items[active]!.id}` : undefined}
            />
            {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-primary" aria-label="Searching" /> : null}
          </div>

          <div ref={listRef} id="command-menu-list" role="listbox" className="max-h-[min(440px,60vh)] overflow-y-auto p-2">
            {items.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <p className="text-sm font-medium text-base">{debounced.length >= 2 && !busy ? `Nothing found for “${query.trim()}”` : 'Searching…'}</p>
                <p className="mt-1 text-xs text-subtle">Try a board name, a card title{modules.crm ? ', or an organisation' : ''}.</p>
              </div>
            ) : (
              items.map((item, i) => {
                const header = item.group !== lastGroup ? item.group : null;
                lastGroup = item.group;
                const Icon = item.icon;
                return (
                  <div key={item.id}>
                    {header ? <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle first:pt-1">{header}</p> : null}
                    <button
                      type="button"
                      id={`cmd-${item.id}`}
                      role="option"
                      aria-selected={i === active}
                      data-index={i}
                      onMouseMove={() => setActive(i)}
                      onClick={item.run}
                      className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm', i === active ? 'bg-bg-overlay text-base' : 'text-muted')}
                    >
                      {item.swatch ? (
                        <span className="h-4 w-4 shrink-0 rounded-[4px]" style={{ background: item.swatch }} aria-hidden />
                      ) : Icon ? (
                        <Icon className={cn('h-4 w-4 shrink-0', i === active ? 'text-primary' : 'text-subtle')} aria-hidden />
                      ) : null}
                      <span className="min-w-0 flex-1 truncate font-medium text-base">{item.label}</span>
                      {item.hint ? <span className="shrink-0 truncate text-xs text-subtle">{item.hint}</span> : null}
                      {i === active ? <ArrowRightIcon className="h-3.5 w-3.5 shrink-0 text-subtle" aria-hidden /> : null}
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between border-t border-border bg-bg-overlay/40 px-4 py-2 text-[11px] text-subtle">
            <span className="flex items-center gap-3">
              <span><kbd className="rounded border border-border bg-bg-surface px-1 font-sans">↑</kbd> <kbd className="rounded border border-border bg-bg-surface px-1 font-sans">↓</kbd> move</span>
              <span><kbd className="rounded border border-border bg-bg-surface px-1 font-sans">↵</kbd> open</span>
            </span>
            <span><kbd className="rounded border border-border bg-bg-surface px-1 font-sans">esc</kbd> close</span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
