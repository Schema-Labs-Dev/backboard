// TopBar — the bar over every page. 64px, so its line meets the sidebar's.
// Search sits in the middle (⌘K anywhere opens it); theme and notifications
// on the right. On a phone: the menu button, the mark, and the same actions.
import { Bars3Icon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { ThemeToggle } from '~/common/components/ThemeToggle';
import IconButton from '~/common/components/IconButton';
import { LogoMark } from '~/common/components/Logo';
import NotificationContainer from '~/extensions/Notification/containers/NotificationContainer';
import translations from '~/common/translations/en.json';

interface TopBarProps {
  /** Called when the mobile hamburger button is clicked. */
  onOpenDrawer: () => void;
  /** Whether the mobile drawer is currently open — drives aria-expanded. */
  drawerOpen: boolean;
  /** Hide the mobile drawer toggle when the page owns its own navigation. */
  showDrawerToggle?: boolean;
}

/** The command palette listens for ⌘K / Ctrl+K in AppShell; the bar just asks for it. */
function openSearch() {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, ctrlKey: !navigator.platform.includes('Mac'), bubbles: true }));
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

export default function TopBar({ onOpenDrawer, drawerOpen, showDrawerToggle = true }: Readonly<TopBarProps>) {
  return (
    <header className="flex h-16 shrink-0 items-center gap-3 border-b border-border bg-bg-surface px-4 md:px-6">
      {showDrawerToggle ? (
        <IconButton
          onClick={onOpenDrawer}
          icon={<Bars3Icon className="h-5 w-5" aria-hidden="true" />}
          aria-label={translations['Layout.openSidebarAriaLabel']}
          aria-expanded={drawerOpen}
          aria-controls="mobile-sidebar"
          data-testid="mobile-sidebar-toggle"
          className="text-muted hover:bg-bg-overlay hover:text-base md:hidden"
        />
      ) : null}
      <LogoMark className="h-7 w-7 md:hidden" />

      <button
        type="button"
        onClick={openSearch}
        className="group flex h-10 w-full max-w-[520px] items-center gap-2.5 rounded-xl border border-border bg-bg-overlay px-3 text-left text-sm text-subtle transition-colors hover:border-border-strong hover:bg-bg-surface md:mx-auto"
        aria-label="Search Backboard"
        data-tour="search"
      >
        <MagnifyingGlassIcon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
        <span className="flex-1 truncate">Search boards, cards and people</span>
        <kbd className="hidden items-center gap-0.5 rounded-md border border-border bg-bg-surface px-1.5 py-0.5 font-sans text-[11px] font-medium text-subtle sm:inline-flex">
          {isMac ? '⌘' : 'Ctrl'} K
        </kbd>
      </button>

      <div className="ml-auto flex shrink-0 items-center gap-1 md:ml-0">
        <ThemeToggle />
        <NotificationContainer />
      </div>
    </header>
  );
}
