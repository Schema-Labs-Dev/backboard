// ProductTour — a guided tour of Backboard (driver.js) that walks through the
// real pages: Overview, a board, the CRM, QA, search, workspace settings,
// members and connecting an AI agent.
//
// Starts on its own when localStorage `used_before` is empty or "false", and
// sets it to "true" when the tour is finished or closed. Anyone can replay it
// from ⌘K ("Take the tour"), which dispatches `backboard:tour`.
//
// A step with a `route` navigates there first and waits for its element; steps
// for modules this workspace doesn't have (no CRM, no QA, no boards) are left
// out, and an element that never appears falls back to a centred popover.
import { useEffect } from 'react';
import { useNavigate, type NavigateFunction } from 'react-router-dom';
import { driver, type DriveStep, type Driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import { store } from '~/store';
import { selectActiveWorkspace } from '~/extensions/Workspace/duck/workspaceDuck';
import { visibleBoardsSelector } from '~/extensions/Board/containers/BoardListPage/BoardListPage.duck';
import { boardShortId, boardWorkspaceId } from '~/extensions/Board/api';

export const TOUR_KEY = 'used_before';
export const TOUR_EVENT = 'backboard:tour';

const visible = (el: Element | null): el is HTMLElement => {
  if (!(el instanceof HTMLElement)) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};
const first = (selector: string) => Array.from(document.querySelectorAll(selector)).find(visible) ?? null;
const navLink = (suffix: string) => first(`nav a[href$="${suffix}"], aside a[href$="${suffix}"]`);
/** The page's header block (title, description, actions). */
const pageHeader = () => {
  const h1 = first('main h1');
  return h1?.parentElement?.parentElement ?? h1;
};

type Step = { route?: string; find: () => Element | null; title: string; text: string; side?: 'right' | 'bottom' | 'left' | 'top' };

function planSteps(): Step[] {
  const state = store.getState();
  const ws = selectActiveWorkspace(state as never) as { id: string; modules?: Record<string, boolean> } | null;
  if (!ws) return [];
  const modules = ws.modules ?? {};
  const boards = (visibleBoardsSelector(state as never) as { state?: string }[]).filter(
    (b) => boardWorkspaceId(b as never) === ws.id && b.state !== 'ARCHIVED'
  );
  const board = boards[0];
  const home = `/workspaces/${ws.id}/home`;

  const steps: Step[] = [
    {
      route: home,
      find: () => first('[aria-label="Switch workspace"]'),
      title: 'Your workspaces',
      text: 'Each team has its own space: Sales & Partnerships, Engineering, Operations… Switch here, and the sidebar changes with it.',
    },
    {
      route: home,
      find: () => first('[data-tour="overview-tiles"]'),
      title: 'Overview',
      text: "Start here each day: what's on you, what's due or late, and how the work is moving.",
      side: 'bottom',
    },
  ];

  if (board) {
    const path = `/b/${boardShortId(board as never)}`;
    steps.push(
      {
        route: path,
        find: () => first('[role="tablist"][aria-label="Board view"]'),
        title: 'A board, four views',
        text: 'Cards move left to right through lists. See the same cards as a Table, on a Calendar, or on a Timeline.',
        side: 'bottom',
      },
      {
        route: path,
        find: () => first('[aria-label^="Share board"]'),
        title: 'Share',
        text: 'Add people from the workspace, invite a guest, or copy the link.',
        side: 'bottom',
      },
      {
        route: path,
        find: () => first('button[aria-label="Board settings"]'),
        title: 'Board settings',
        text: 'Who can open the board, its labels, custom fields, background and your notifications.',
        side: 'left',
      }
    );
  }

  if (modules['crm']) {
    steps.push(
      {
        route: `/workspaces/${ws.id}/crm`,
        find: pageHeader,
        title: 'The CRM pipeline',
        text: 'Every venue, organiser, creator and partner, each with an owner and a next step. Moving one forward asks for the next step; losing one asks why.',
        side: 'bottom',
      },
      {
        route: `/workspaces/${ws.id}/crm/follow-ups`,
        find: pageHeader,
        title: 'Tasks',
        text: 'Follow-ups with one owner and a due date. Late ones remind the owner, then go to the leads after two days.',
        side: 'bottom',
      },
      {
        route: `/workspaces/${ws.id}/crm/team`,
        find: pageHeader,
        title: 'Workload',
        text: "Who leads what, who's behind, and who follows up on time.",
        side: 'bottom',
      }
    );
  }

  if (modules['qa']) {
    steps.push(
      {
        route: `/workspaces/${ws.id}/qa`,
        find: pageHeader,
        title: 'QA',
        text: 'Every build under test. Open one to test it on your phone; results are tied to your account.',
        side: 'bottom',
      },
      {
        route: `/workspaces/${ws.id}/qa`,
        find: () => first('[data-tour="qa-add-build"]'),
        title: 'Adding a build',
        text: 'Copy this prompt into Claude or Cursor: it writes the build\'s test plan and adds it here for you.',
        side: 'bottom',
      }
    );
  }

  steps.push(
    {
      find: () => first('[data-tour="search"]'),
      title: 'Search and shortcuts',
      text: 'Press ⌘K anywhere to find a card, board or organisation, or to create something without leaving the page.',
      side: 'bottom',
    },
    {
      find: () => first('[data-tour="notifications"]'),
      title: 'Notifications',
      text: 'Mentions, tasks handed to you and anything overdue land here.',
      side: 'bottom',
    },
    {
      route: `/workspaces/${ws.id}/settings`,
      find: pageHeader,
      title: 'Workspace settings',
      text: 'Name, type and which tools this workspace has: CRM, sprints, roadmap, QA. Turn one on and it appears in the sidebar.',
      side: 'bottom',
    },
    {
      route: `/workspace/${ws.id}`,
      find: pageHeader,
      title: 'Members',
      text: 'Who is in this workspace and their role. Invite people from here.',
      side: 'bottom',
    },
    {
      route: '/settings/api-tokens',
      find: pageHeader,
      title: 'Connect your AI',
      text: 'Make a token and connect Claude, Cursor or another agent. It can then update cards, log CRM work and add QA builds for you.',
      side: 'bottom',
    },
    {
      route: home,
      find: () => first('[data-tour="user-menu"]'),
      title: 'Your menu',
      text: 'Your profile, inviting someone, and these settings again.',
      side: 'top',
    }
  );
  return steps;
}

const waitFor = (find: () => Element | null, ms = 5000) =>
  new Promise<void>((done) => {
    const start = Date.now();
    const tick = () => (find() || Date.now() - start > ms ? done() : setTimeout(tick, 100));
    tick();
  });

let active: Driver | null = null;

export function startProductTour(navigate: NavigateFunction) {
  if (active?.isActive()) return;
  const plan = planSteps();
  if (!plan.length) return;

  const toDriveStep = (s: Step): DriveStep => ({
    element: () => s.find() ?? (undefined as unknown as Element),
    popover: { title: s.title, description: s.text, side: s.side ?? 'right', align: 'start' },
  });
  const steps: DriveStep[] = [
    ...plan.map(toDriveStep),
    { popover: { title: "That's the tour", description: 'Take it again any time: press ⌘K and choose "Take the tour".' } },
  ];

  // Go to a step's page (if it has one), wait for its element, then show it.
  const go = async (d: Driver, index: number) => {
    const s = plan[index];
    if (s?.route && window.location.pathname !== s.route) {
      navigate(s.route);
      await waitFor(s.find);
    }
    d.drive(index);
  };

  const tour = driver({
    showProgress: true,
    progressText: '{{current}} of {{total}}',
    nextBtnText: 'Next',
    prevBtnText: 'Back',
    doneBtnText: 'Done',
    overlayOpacity: 0.45,
    stagePadding: 6,
    stageRadius: 10,
    popoverClass: 'bb-tour',
    steps,
    onNextClick: (_el, _step, { driver: d, state }) => {
      const next = (state.activeIndex ?? 0) + 1;
      if (next >= steps.length) return d.destroy();
      void go(d, next);
    },
    onPrevClick: (_el, _step, { driver: d, state }) => {
      const prev = Math.max(0, (state.activeIndex ?? 0) - 1);
      void go(d, prev);
    },
    // Finished or closed, it counts as seen.
    onDestroyed: () => {
      active = null;
      try {
        localStorage.setItem(TOUR_KEY, 'true');
      } catch {
        /* storage blocked */
      }
    },
  });
  active = tour;
  void go(tour, 0);
}

/** Mount once in the app shell. */
export default function ProductTour() {
  const navigate = useNavigate();

  // First visit: wait for the shell to settle (workspace, sidebar, boards).
  useEffect(() => {
    let seen: string | null = null;
    try {
      seen = localStorage.getItem(TOUR_KEY);
    } catch {
      return;
    }
    if (seen === 'true') return;
    const t = setTimeout(() => {
      if (first('[aria-label="Switch workspace"]')) startProductTour(navigate);
    }, 1800);
    return () => clearTimeout(t);
    // Only on the first page the person lands on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const replay = () => startProductTour(navigate);
    window.addEventListener(TOUR_EVENT, replay);
    return () => window.removeEventListener(TOUR_EVENT, replay);
  }, [navigate]);

  return null;
}
