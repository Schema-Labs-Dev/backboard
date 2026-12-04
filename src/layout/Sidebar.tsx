// Sidebar — layout-level collapsible sidebar for all private pages.
// Expanded: w-64 with icons + labels. Collapsed: w-16 icon-only rail with tooltips.
import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PlusIcon,
  RectangleStackIcon,
  HomeIcon,
  Squares2X2Icon,
  FunnelIcon,
  BuildingStorefrontIcon,
  CheckCircleIcon,
  UsersIcon,
  ChartBarIcon,
  BuildingOfficeIcon,
  PuzzlePieceIcon,
  UserPlusIcon,
  CommandLineIcon,
  DocumentTextIcon,
  Cog6ToothIcon,
  BeakerIcon,
  DocumentPlusIcon,
} from '@heroicons/react/24/outline';
import { useAppDispatch } from '~/hooks/useAppDispatch';
import { useAppSelector } from '~/hooks/useAppSelector';
import {
  selectWorkspaces,
  selectActiveWorkspace,
  selectWorkspacesStatus,
  setActiveWorkspace,
} from '~/extensions/Workspace/duck/workspaceDuck';
import { selectIsGuestInActiveWorkspace } from '~/extensions/Workspace/slices/workspaceSlice';
import { selectAuthUser, logoutThunk } from '~/extensions/Auth/duck/authDuck';
import { isPlatformAdmin } from '~/extensions/Auth/utils/isPlatformAdmin';
import { typeInfo, useWorkspaceModules } from '~/extensions/Workspace/workspaceTypes';
import { WorkspaceTypeIcon } from '~/extensions/Workspace/components/WorkspaceTypeBadge';
import { boardShortId, boardTone, boardWorkspaceId } from '~/extensions/Board/api';
import { boardsSelector, fetchBoardsThunk } from '~/extensions/Board/containers/BoardListPage/BoardListPage.duck';
import { StarIcon } from '@heroicons/react/24/solid';
import { selectProfile } from '~/extensions/User/containers/ProfilePage/ProfilePage.duck';
import { selectAdminEmailDomains, selectSubscriptionsEnabled } from '~/slices/featureFlagsSlice';
import { openInviteModal } from '~/extensions/AdminInvite/adminInvite.slice';
import CreateWorkspaceModal from '~/extensions/Workspace/components/CreateWorkspaceModal';
import Button from '~/common/components/Button';
import IconButton from '~/common/components/IconButton';
import translations from '~/extensions/Workspace/translations/en.json';
import layoutTranslations from '~/common/translations/en.json';
import { useSidebarState } from '~/layout/hooks/useSidebarState';
import { Logo, LogoMark } from '~/common/components/Logo';

// Tooltip that only renders when the sidebar is collapsed.
// Uses group-hover on the parent to keep the tooltip purely CSS-driven.
function CollapseTooltip({ label }: { label: string }) {
  return (
    <span
      role="tooltip"
      className="absolute left-full ml-3 top-1/2 -translate-y-1/2 z-50 pointer-events-none whitespace-nowrap rounded bg-bg-base px-2 py-1 text-xs font-medium text-base opacity-0 group-hover:opacity-100 transition-opacity duration-150 shadow border border-border"
    >
      {label}
    </span>
  );
}

/** A small uppercase heading over a group of links, as in the Evoke admin. */
function SectionHeading({ collapsed, children }: { collapsed: boolean; children: React.ReactNode }) {
  if (collapsed) return <li role="separator" className="my-2 border-t border-border" />;
  return (
    <li>
      <p className="px-2.5 pb-1.5 pt-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle first:pt-1">
        {children}
      </p>
    </li>
  );
}

interface NavItemProps {
  to: string;
  icon: React.ReactNode;
  label: string;
  collapsed: boolean;
  end?: boolean | undefined;
  badge?: React.ReactNode | undefined;
  'aria-label'?: string | undefined;
  onNavigate?: (() => void) | undefined;
}

function NavItem({
  to,
  icon,
  label,
  collapsed,
  end,
  badge,
  'aria-label': ariaLabel,
  onNavigate,
}: NavItemProps) {
  return (
    <li>
      <div className="relative group">
        <NavLink
          to={to}
          {...(end ? { end } : {})}
          {...(collapsed ? { 'aria-label': ariaLabel ?? label } : {})}
          onClick={onNavigate}
          className={({ isActive }) =>
            collapsed
              ? `flex items-center justify-center rounded-lg border p-2.5 transition-colors ${
                  isActive
                    ? 'border-transparent bg-bg-overlay text-primary'
                    : 'border-transparent text-subtle hover:bg-bg-overlay hover:text-base'
                }`
              : `group/nav flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-sm transition-colors ${
                  isActive
                    ? 'border-transparent bg-bg-overlay font-semibold text-base [&_.nav-icon]:text-primary'
                    : 'border-transparent font-medium text-muted hover:bg-bg-overlay/70 hover:text-base'
                }`
          }
        >
          <span className="nav-icon shrink-0 text-subtle">{icon}</span>
          {!collapsed && <span>{label}</span>}
          {!collapsed && badge}
        </NavLink>
        {collapsed && <CollapseTooltip label={label} />}
      </div>
    </li>
  );
}

interface NavButtonProps {
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  collapsed: boolean;
  badge?: React.ReactNode | undefined;
  'aria-label'?: string | undefined;
  onNavigate?: (() => void) | undefined;
}

function NavButton({
  onClick,
  icon,
  label,
  collapsed,
  badge,
  'aria-label': ariaLabel,
  onNavigate,
}: NavButtonProps) {
  const handleClick = () => {
    onClick();
    onNavigate?.();
  };
  return (
    <li>
      <div className="relative group">
        <Button
          variant="ghost"
          onClick={handleClick}
          aria-label={collapsed ? (ariaLabel ?? label) : undefined}
          className={
            collapsed
              ? 'flex w-full justify-center rounded-lg p-2.5 font-normal'
              : 'flex w-full items-center gap-2.5 justify-start rounded-lg px-3 py-2 text-sm font-normal'
          }
        >
          <span className="shrink-0">{icon}</span>
          {!collapsed && <span>{label}</span>}
          {!collapsed && badge}
        </Button>
        {collapsed && <CollapseTooltip label={label} />}
      </div>
    </li>
  );
}

interface SidebarProps {
  // When provided, renders in mobile drawer mode: always expanded, no collapse toggle.
  // Calling onClose signals the parent to close the drawer.
  onClose?: () => void;
}

export default function Sidebar({ onClose }: SidebarProps = {}) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { collapsed: desktopCollapsed, toggle } = useSidebarState();
  // In mobile drawer mode always show expanded layout — collapse is a desktop-only feature.
  const isMobile = Boolean(onClose);
  const collapsed = isMobile ? false : desktopCollapsed;

  const workspaces = useAppSelector(selectWorkspaces);
  const activeWorkspace = useAppSelector(selectActiveWorkspace);
  const status = useAppSelector(selectWorkspacesStatus);
  const user = useAppSelector(selectAuthUser);
  const profile = useAppSelector(selectProfile);
  const adminEmailDomains = useAppSelector(selectAdminEmailDomains);
  const subscriptionsEnabled = useAppSelector(selectSubscriptionsEnabled);
  const isGuest = useAppSelector(selectIsGuestInActiveWorkspace);

  const userEmail = user?.email ?? '';
  const userDomain = userEmail.split('@')[1]?.toLowerCase() ?? '';
  const isAdminUser =
    userDomain.length > 0 &&
    adminEmailDomains
      .split(',')
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean)
      .includes(userDomain);
  // [why] Platform admin check for the global Plugin Registry — separate from workspace admin.
  const isPlatformAdminUser = isPlatformAdmin(user?.email);

  const modules = useWorkspaceModules();
  const location = useLocation();
  const allBoards = useAppSelector(boardsSelector);
  // Load the active workspace's boards for the nav (cached in the store, shared with the boards page).
  useEffect(() => {
    if (activeWorkspace?.id && !isGuest) void dispatch(fetchBoardsThunk({ workspaceId: activeWorkspace.id }));
  }, [activeWorkspace?.id, isGuest, dispatch]);
  const sidebarBoards = useMemo(
    () =>
      allBoards
        .filter((b) => boardWorkspaceId(b) === activeWorkspace?.id && b.state !== 'ARCHIVED')
        .sort((a, b) => Number(!!b.isStarred) - Number(!!a.isStarred) || a.title.localeCompare(b.title))
        .slice(0, 8),
    [allBoards, activeWorkspace?.id]
  );
  const canManageWorkspace = activeWorkspace?.callerRole === 'OWNER' || activeWorkspace?.callerRole === 'ADMIN';
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const handleSwitchWorkspace = (workspaceId: string) => {
    dispatch(setActiveWorkspace(workspaceId));
    navigate(`/workspaces/${workspaceId}/home`);
    setSwitcherOpen(false);
  };

  const handleLogout = async () => {
    await dispatch(logoutThunk());
    navigate('/login', { replace: true });
  };

  const userInitial = (profile?.name ?? user?.name)?.charAt(0).toUpperCase() ?? '?';
  const userDisplayName = profile?.nickname
    ? `@${profile.nickname}`
    : (profile?.name ?? user?.name ?? translations['Sidebar.unknownUser']);

  const guestBadge = (
    <span className="ml-auto rounded bg-amber-100 dark:bg-amber-900/40 px-1 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
      {' '}
      {/* [theme-exception] amber guest badge is intentional brand colour */}
      {layoutTranslations['Sidebar.guestBadge']}
    </span>
  );

  return (
    <>
      {/* Sidebar panel — transitions width between w-64 (expanded) and w-16 (collapsed) */}
      <nav
        className={`flex h-full flex-col border-r border-border bg-bg-surface overflow-hidden transition-[width] duration-300 ease-in-out ${
          collapsed ? 'w-16' : 'w-[248px]'
        }`}
        aria-label={layoutTranslations['Layout.sidebarAriaLabel']}
        data-testid="sidebar"
        data-collapsed={collapsed}
      >
        {/* Logo row + toggle button */}
        <div className="flex h-16 shrink-0 items-center border-b border-border">
          {collapsed ? (
            // Collapsed, the mark is the way back out: no separate arrow to squeeze in.
            <button
              type="button"
              onClick={toggle}
              aria-label={layoutTranslations['Sidebar.expandAriaLabel']}
              data-testid="sidebar-toggle"
              className="flex flex-1 items-center justify-center"
            >
              <LogoMark className="h-8 w-8" />
            </button>
          ) : (
            <Link
              to={activeWorkspace ? `/workspaces/${activeWorkspace.id}/home` : '/'}
              onClick={onClose}
              aria-label="Overview"
              className="flex flex-1 items-center overflow-hidden px-4"
            >
              <Logo className="h-[20px]" />
            </Link>
          )}
          {/* Toggle collapse/expand button — desktop only */}
          {!isMobile && !collapsed && (
            <IconButton
              onClick={toggle}
              icon={
                collapsed ? (
                  <ChevronRightIcon className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronLeftIcon className="h-4 w-4" aria-hidden="true" />
                )
              }
              aria-label={
                collapsed
                  ? layoutTranslations['Sidebar.expandAriaLabel']
                  : layoutTranslations['Sidebar.collapseAriaLabel']
              }
              data-testid="sidebar-toggle"
              className="mr-1.5 text-subtle hover:bg-bg-overlay hover:text-base"
            />
          )}
        </div>

        {/* Workspace switcher */}
        <div className="border-b border-border px-2 py-2">
          {collapsed ? (
            // Collapsed: show workspace initial as avatar button with tooltip
            <div className="relative group">
              <Button
                variant="ghost"
                onClick={() => {
                  setSwitcherOpen((o) => !o);
                }}
                aria-label={translations['WorkspaceSwitcher.label']}
                aria-expanded={switcherOpen}
                className="flex w-full justify-center rounded-lg p-2 font-normal"
              >
                <WorkspaceTypeIcon type={activeWorkspace?.type} size={30} />
              </Button>
              <CollapseTooltip
                label={
                  status === 'loading'
                    ? translations['WorkspaceSwitcher.loading']
                    : (activeWorkspace?.name ?? translations['WorkspaceSwitcher.noWorkspaces'])
                }
              />
            </div>
          ) : (
            // Expanded: full workspace switcher button
            <div className="relative">
              <Button
                variant="ghost"
                onClick={() => {
                  setSwitcherOpen((o) => !o);
                }}
                aria-expanded={switcherOpen}
                aria-haspopup="listbox"
                aria-label={translations['WorkspaceSwitcher.label']}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-bg-surface px-2 py-1.5 text-sm font-semibold hover:bg-bg-overlay"
              >
                <WorkspaceTypeIcon type={activeWorkspace?.type} size={30} />
                <span className="min-w-0 flex-1 truncate text-left leading-tight">
                  {status === 'loading'
                    ? translations['WorkspaceSwitcher.loading']
                    : (activeWorkspace?.name ?? translations['WorkspaceSwitcher.noWorkspaces'])}
                  {isGuest && (
                    <span className="ml-1.5 rounded bg-amber-100 dark:bg-amber-900/40 px-1 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                      {' '}
                      {/* [theme-exception] amber guest badge */}
                      guest
                    </span>
                  )}
                  <span className="block truncate text-[11px] font-medium text-subtle">{typeInfo(activeWorkspace?.type).label}</span>
                </span>
                <ChevronDownIcon className="h-4 w-4 shrink-0 text-subtle" aria-hidden="true" />
              </Button>
              {switcherOpen && (
                <ul
                  role="listbox"
                  aria-label={translations['WorkspaceSwitcher.label']}
                  className="absolute left-0 top-full z-50 mt-1 w-full rounded-lg border border-border bg-bg-surface py-1 shadow-xl"
                >
                  {workspaces.map((ws) => (
                    <li key={ws.id} role="option" aria-selected={ws.id === activeWorkspace?.id}>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          handleSwitchWorkspace(ws.id);
                        }}
                        className="w-full rounded-none px-3 py-1.5 text-left text-sm font-normal justify-start"
                      >
                        <span className="flex min-w-0 flex-1 items-center gap-2">
                          <WorkspaceTypeIcon type={ws.type} size={22} className="!rounded-md" />
                          <span className="truncate">{ws.name}</span>
                          <span className="ml-auto shrink-0 text-[11px] text-subtle">{typeInfo(ws.type).label}</span>
                        </span>
                      </Button>
                    </li>
                  ))}
                  <li role="separator" className="my-1 border-t border-border" />
                  <li>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setSwitcherOpen(false);
                        navigate('/workspaces');
                        onClose?.();
                      }}
                      className="flex w-full items-center gap-1.5 rounded-none px-3 py-1.5 text-sm font-normal justify-start"
                    >
                      <BuildingOfficeIcon className="h-4 w-4" aria-hidden="true" />
                      {translations['Sidebar.allWorkspaces']}
                    </Button>
                  </li>
                  <li>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setSwitcherOpen(false);
                        setShowCreateModal(true);
                      }}
                      className="flex w-full items-center gap-1.5 rounded-none px-3 py-1.5 text-sm text-primary hover:text-primary font-medium justify-start"
                    >
                      <PlusIcon className="h-4 w-4" aria-hidden="true" />
                      {translations['Sidebar.newWorkspace']}
                    </Button>
                  </li>
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Nav links */}
        <div className={`flex-1 overflow-y-auto overflow-x-hidden py-2 ${collapsed ? 'px-2' : 'px-3'}`}>

          {activeWorkspace ? (
            <ul className="space-y-0.5">
              {!isGuest && (
                <NavItem
                  to={`/workspaces/${activeWorkspace.id}/home`}
                  icon={<Squares2X2Icon className="h-[18px] w-[18px]" />}
                  label="Overview"
                  collapsed={collapsed}
                  onNavigate={onClose}
                />
              )}
              <NavItem
                to={`/workspaces/${activeWorkspace.id}/boards`}
                icon={<RectangleStackIcon className="h-[18px] w-[18px]" />}
                label="Boards"
                collapsed={collapsed}
                badge={isGuest ? guestBadge : undefined}
                onNavigate={onClose}
              />
              {/* This workspace's boards, starred first: the nav changes with the workspace. */}
              {!collapsed && sidebarBoards.length > 0 && (
                <li>
                  <ul className="ml-[19px] space-y-px border-l border-border py-0.5 pl-2">
                    {sidebarBoards.map((b) => {
                      const active = location.pathname.startsWith(`/b/${boardShortId(b)}`);
                      return (
                        <li key={b.id}>
                          <NavLink
                            to={`/b/${boardShortId(b)}`}
                            onClick={onClose}
                            className={`flex items-center gap-2 rounded-md px-2 py-[5px] text-[13px] transition-colors ${
                              active ? 'bg-bg-overlay font-semibold text-base' : 'text-muted hover:bg-bg-overlay/70 hover:text-base'
                            }`}
                          >
                            <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: boardTone(b.title) }} aria-hidden="true" />
                            <span className="truncate">{b.title}</span>
                            {b.isStarred ? <StarIcon className="ml-auto h-3 w-3 shrink-0 text-warning" aria-label="Starred" /> : null}
                          </NavLink>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              )}
              {/* The CRM, only in workspaces that have it switched on. */}
              {!isGuest && modules.crm && (
                <>
                  <SectionHeading collapsed={collapsed}>CRM</SectionHeading>
                  <NavItem
                    to={`/workspaces/${activeWorkspace.id}/crm`}
                    icon={<FunnelIcon className="h-[18px] w-[18px]" />}
                    label="Pipeline"
                    collapsed={collapsed}
                    end
                    onNavigate={onClose}
                  />
                  <NavItem
                    to={`/workspaces/${activeWorkspace.id}/crm/table`}
                    icon={<BuildingStorefrontIcon className="h-[18px] w-[18px]" />}
                    label="Organisations"
                    collapsed={collapsed}
                    onNavigate={onClose}
                  />
                  <NavItem
                    to={`/workspaces/${activeWorkspace.id}/crm/follow-ups`}
                    icon={<CheckCircleIcon className="h-[18px] w-[18px]" />}
                    label="Tasks"
                    collapsed={collapsed}
                    onNavigate={onClose}
                  />
                  <NavItem
                    to={`/workspaces/${activeWorkspace.id}/crm/team`}
                    icon={<ChartBarIcon className="h-[18px] w-[18px]" />}
                    label="Workload"
                    collapsed={collapsed}
                    onNavigate={onClose}
                  />
                </>
              )}
              {/* QA: builds under test, testers' runs and reports. */}
              {!isGuest && modules.qa && (
                <>
                  <SectionHeading collapsed={collapsed}>QA</SectionHeading>
                  <NavItem
                    to={`/workspaces/${activeWorkspace.id}/qa`}
                    icon={<BeakerIcon className="h-[18px] w-[18px]" />}
                    label="Builds"
                    collapsed={collapsed}
                    end
                    onNavigate={onClose}
                  />
                  <NavItem
                    to={`/workspaces/${activeWorkspace.id}/qa/new`}
                    icon={<DocumentPlusIcon className="h-[18px] w-[18px]" />}
                    label="Import a build"
                    collapsed={collapsed}
                    onNavigate={onClose}
                  />
                </>
              )}
              {subscriptionsEnabled && (
                <NavItem
                  to={`/workspace/${activeWorkspace.id}/billing`}
                  icon={<DocumentTextIcon className="h-[18px] w-[18px]" />}
                  label={translations['Sidebar.billing']}
                  collapsed={collapsed}
                  onNavigate={onClose}
                />
              )}
            </ul>
          ) : (
            !collapsed && (
              <Button
                variant="ghost"
                onClick={() => {
                  setShowCreateModal(true);
                }}
                className="mt-2 w-full rounded-lg border border-dashed border-border px-3 py-2 text-sm font-normal text-muted hover:border-border-strong hover:text-subtle"
              >
                {translations['Sidebar.createFirst']}
              </Button>
            )
          )}
        </div>

        {/* The workspace's people and settings, out of the way of the work. */}
        {activeWorkspace && !isGuest ? (
          <ul className={`space-y-0.5 pb-2 ${collapsed ? 'px-2' : 'px-3'}`}>
            <NavItem
              to={`/workspace/${activeWorkspace.id}`}
              icon={<UsersIcon className="h-[18px] w-[18px]" />}
              label="Members"
              collapsed={collapsed}
              end
              onNavigate={onClose}
            />
            {canManageWorkspace && (
              <NavItem
                to={`/workspaces/${activeWorkspace.id}/settings`}
                icon={<Cog6ToothIcon className="h-[18px] w-[18px]" />}
                label="Settings"
                collapsed={collapsed}
                onNavigate={onClose}
              />
            )}
            {isPlatformAdminUser && (
              <NavItem
                to="/developer/api-docs"
                icon={<CommandLineIcon className="h-[18px] w-[18px]" />}
                label="Developers"
                collapsed={collapsed}
                onNavigate={onClose}
              />
            )}
          </ul>
        ) : null}

        {/* User menu */}
        <div className={`border-t border-border py-2 ${collapsed ? 'px-1.5' : 'px-3'}`}>
          <div className="relative">
            {collapsed ? (
              // Collapsed: avatar-only button with tooltip
              <div className="relative group">
                <Button
                  variant="ghost"
                  onClick={() => {
                    setUserMenuOpen((o) => !o);
                  }}
                  aria-expanded={userMenuOpen}
                  aria-haspopup="menu"
                  aria-label={userDisplayName}
                  className="flex w-full justify-center rounded-lg p-2 font-normal"
                >
                  {profile?.avatar_url ? (
                    <img
                      src={profile.avatar_url}
                      alt={layoutTranslations['Common.avatarAlt']}
                      className="h-7 w-7 rounded-full object-cover"
                      aria-hidden="true"
                    />
                  ) : (
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-white"
                      aria-hidden="true"
                    >
                      {userInitial}
                    </span>
                  )}
                </Button>
                <CollapseTooltip label={userDisplayName} />
              </div>
            ) : (
              // Expanded: full user button
              <Button
                variant="ghost"
                onClick={() => {
                  setUserMenuOpen((o) => !o);
                }}
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                data-tour="user-menu"
                className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm font-normal justify-start"
              >
                {profile?.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={layoutTranslations['Common.avatarAlt']}
                    className="h-7 w-7 shrink-0 rounded-full object-cover"
                    aria-hidden="true"
                  />
                ) : (
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-white"
                    aria-hidden="true"
                  >
                    {userInitial}
                  </span>
                )}
                <span className="flex-1 truncate text-left">{userDisplayName}</span>
                <ChevronDownIcon className="h-4 w-4 shrink-0 text-subtle" aria-hidden="true" />
              </Button>
            )}

            {userMenuOpen && (
              <ul
                role="menu"
                // [why] When collapsed the nav is w-16; the menu must escape to the right
                // rather than rendering within the clipped overflow-hidden container.
                className={`absolute ${
                  collapsed ? 'left-full bottom-0 ml-2' : 'bottom-full left-0 mb-1'
                } w-40 rounded-lg border border-border bg-bg-surface py-1 shadow-xl z-50`}
              >
                <li role="none">
                  <NavLink
                    to="/settings/profile"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                    }}
                    className="block w-full px-3 py-1.5 text-left text-sm text-base hover:bg-bg-overlay transition-colors"
                  >
                    {translations['Sidebar.settings']}
                  </NavLink>
                </li>
                <li role="none">
                  <NavLink
                    to="/settings/api-tokens"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                    }}
                    className="block w-full px-3 py-1.5 text-left text-sm text-base hover:bg-bg-overlay transition-colors"
                  >
                    {translations['Sidebar.apiTokens']}
                  </NavLink>
                </li>
                <li role="none">
                  <NavLink
                    to="/settings/webhooks"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                    }}
                    className="block w-full px-3 py-1.5 text-left text-sm text-base hover:bg-bg-overlay transition-colors"
                  >
                    {translations['Sidebar.webhooks']}
                  </NavLink>
                </li>
                {/* Inviting someone from outside: for whoever runs Backboard. */}
                {isAdminUser && (
                  <li role="none">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false);
                        dispatch(openInviteModal());
                      }}
                      className="block w-full px-3 py-1.5 text-left text-sm text-base hover:bg-bg-overlay transition-colors"
                    >
                      Invite someone
                    </button>
                  </li>
                )}
                <li role="separator" className="my-1 border-t border-border" />
                <li role="none">
                  <Button
                    variant="ghost"
                    role="menuitem"
                    onClick={handleLogout}
                    className="w-full rounded-none px-3 py-1.5 text-left text-sm font-normal justify-start"
                  >
                    {translations['Sidebar.logout']}
                  </Button>
                </li>
              </ul>
            )}
          </div>
        </div>
      </nav>

      <CreateWorkspaceModal open={showCreateModal} onOpenChange={setShowCreateModal} />
    </>
  );
}
