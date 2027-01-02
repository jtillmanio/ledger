// The one list every bar draws from (R1-06): the phone's media bar, the
// tablet's rail and the desktop sidebar. An item with `enabled: false` is
// rendered nowhere, so the nav never leads to a screen that does not exist
// yet; the task that builds the screen flips the flag (and its check includes
// the flip). Hue identifies data, never navigation: icons are neutral.
import { mediumOf, type Medium } from "@/lib/last-medium";
import { addHref } from "@/lib/last-run";
import { ON_PROGRESS, progressHref } from "@/lib/progress";

export type NavGroup = "media" | "medium" | "global" | "foot";
export type IconName =
  | "layout-dashboard" | "list-checks" | "layers" | "route" | "plus" | "calendar-range" | "library"
  | "list" | "list-ordered" | "calendar-clock" | "book-open" | "book" | "book-copy" | "book-marked" | "tv" | "inbox" | "download" | "search"
  | "settings" | "film" | "music" | "chart-no-axes-gantt" | "archive"
  // The phone's medium button and its Switch medium sheet, the icon rail's switch and the sidebar's media rows (6.25, D-178).
  | "chevron-down" | "chevron-right" | "check";

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: IconName;
  enabled: boolean;
  group: NavGroup;
  /** The medium this item belongs to: a switch entry for itself, a sidebar item for its set. */
  medium?: Medium;
  /** The medium's dashboard: current on its own path only, never on a longer one. */
  dash?: boolean;
  /** The item that holds the medium's pages no other item claims (a run's own pages are under Runs). */
  holdsDetail?: boolean;
  /** A route handler: a plain `<a>`, because a `<Link>` prefetch would run it (task 0.9). */
  plain?: boolean;
  /** Never prefetched: the screen's queries wait for the tap (task 1.3c). */
  noPrefetch?: boolean;
  /** Screens this item is current on besides its own href (comics Add: any run's Add issues). */
  currentOn?: RegExp;
  /** The desktop sidebar's longer name, where it has room: *Top books* (mockup `top`). The tab row and rail keep `label`. */
  sideLabel?: string;
}

export const NAV_ITEMS: NavItem[] = [
  // The media switch: each medium's dashboard (Books since task 2.2).
  { id: "comics", label: "Comics", href: "/comics", icon: "book-open", enabled: true, group: "media", medium: "comics" },
  { id: "books", label: "Books", href: "/books", icon: "book", enabled: true, group: "media", medium: "books" },
  { id: "watch", label: "Watch", href: "/watch", icon: "tv", enabled: true, group: "media", medium: "watch" },
  { id: "music", label: "Music", href: "/music", icon: "music", enabled: true, group: "media", medium: "music" },

  { id: "comics-dash", label: "Dashboard", href: "/comics", icon: "layout-dashboard", enabled: true, group: "medium", medium: "comics", dash: true },
  { id: "comics-status", label: "Status", href: "/comics/status", icon: "list-checks", enabled: true, group: "medium", medium: "comics" },
  { id: "comics-runs", label: "Runs", href: "/comics/runs", icon: "layers", enabled: true, group: "medium", medium: "comics", holdsDetail: true },
  { id: "comics-tracks", label: "Tracks", href: "/comics/tracks", icon: "route", enabled: false, group: "medium", medium: "comics" },
  // No comics route adds without a run: the shell swaps in the run you last added to (roadmap
  // 1.19, withLastRun), and before any add this lands on the run list.
  {
    id: "comics-add", label: "Add", href: "/comics/runs", icon: "plus", enabled: true, group: "medium", medium: "comics",
    noPrefetch: true, currentOn: /^\/comics\/[^/]+\/add$/,
  },

  // The books dashboard (task 2.2).
  { id: "books-dash", label: "Dashboard", href: "/books", icon: "layout-dashboard", enabled: true, group: "medium", medium: "books", dash: true },
  { id: "books-status", label: "Status", href: "/books/status", icon: "list-checks", enabled: true, group: "medium", medium: "books" },
  // The master list, named and given its own page (task 2.2e, D-110). `library` is Shelves' icon.
  { id: "books-library", label: "Library", href: "/books/list", icon: "book-copy", enabled: true, group: "medium", medium: "books" },
  { id: "books-plan", label: "Plan", href: "/books/plan", icon: "calendar-range", enabled: true, group: "medium", medium: "books", noPrefetch: true },
  // Every books shelf, and each shelf's page under it (task 5.1).
  { id: "books-shelves", label: "Shelves", href: "/books/shelves", icon: "library", enabled: true, group: "medium", medium: "books" },
  // Every series you have books in, with the next one to read (task 5.9). Neutral icon: hue identifies data.
  // The Universes list is its tab, not a nav item (task 5.11b): Series stays current on it. A universe's own page is not.
  {
    id: "books-series", label: "Series", href: "/books/series", icon: "book-marked", enabled: true, group: "medium", medium: "books",
    currentOn: /^\/books\/universes$/,
  },
  // Every year's whole reading list, ranked (task 3.4b, D-122). Never prefetched, as Plan: its chunks would ride on every books page.
  {
    id: "books-top", label: "Top", sideLabel: "Top books", href: "/books/top", icon: "list-ordered", enabled: true,
    group: "medium", medium: "books", noPrefetch: true,
  },
  // The books you want when they come out (task 5.7, D-35). Neutral icon, like every nav icon: hue identifies data.
  { id: "books-releases", label: "Coming out", href: "/books/releases", icon: "calendar-clock", enabled: true, group: "medium", medium: "books" },
  // The copies you want and the ones you own (task 5.54, TASK-284, D-249): after Coming out, before Add. A neutral box icon.
  { id: "books-collection", label: "Collection", href: "/books/collection", icon: "archive", enabled: true, group: "medium", medium: "books" },
  { id: "books-add", label: "Add", href: "/books/add", icon: "plus", enabled: true, group: "medium", medium: "books" },

  { id: "watch-dash", label: "Dashboard", href: "/watch", icon: "layout-dashboard", enabled: true, group: "medium", medium: "watch", dash: true },
  // In flight · Up next · Done for films and shows (task 8.8, TASK-198), the 1.9 screen comics and books have.
  { id: "watch-status", label: "Status", href: "/watch/status", icon: "list-checks", enabled: true, group: "medium", medium: "watch" },
  // Every film and show, with the filters (task 8.3), on its own page since 8.7 made /watch the dashboard (TASK-196, frame B1).
  // It holds the title sheets, which open from its rows (8.4).
  { id: "watch-list", label: "List", href: "/watch/list", icon: "list", enabled: true, group: "medium", medium: "watch", holdsDetail: true },
  // Your franchises, and each one's page under it (task 8.5, TASK-194; B28–B29): /watch/franchise/[id], singular, so
  // `currentOn` claims it (the prefix rule would not: it is not under /watch/franchises).
  {
    id: "watch-franchises", label: "Franchises", href: "/watch/franchises", icon: "film", enabled: true, group: "medium", medium: "watch",
    currentOn: /^\/watch\/franchise\/[^/]+$/,
  },
  // Your title shelves, films and shows together in your order, and each shelf's page under it (task 8.6, TASK-202; B30).
  { id: "watch-shelves", label: "Shelves", href: "/watch/shelves", icon: "library", enabled: true, group: "medium", medium: "watch" },
  { id: "watch-add", label: "Add", href: "/watch/add", icon: "plus", enabled: true, group: "medium", medium: "watch" },

  // Music (task 9.2, TASK-231): /music is the search until 9.6 makes it the dashboard (TASK-241). Status waits for its tabs
  // (TASK-243); *Artists* (9.8's lists) and *Songs* join with their own screens (D-178).
  { id: "music-dash", label: "Dashboard", href: "/music", icon: "layout-dashboard", enabled: true, group: "medium", medium: "music", dash: true },
  { id: "music-status", label: "Status", href: "/music/status", icon: "list-checks", enabled: false, group: "medium", medium: "music" },
  { id: "music-add", label: "Add", href: "/music/add", icon: "plus", enabled: true, group: "medium", medium: "music" },

  { id: "inbox", label: "Inbox", href: "/inbox", icon: "inbox", enabled: true, group: "global" },
  // Everything in the middle of and everything completed, every medium on one page (task 5.12, D-109).
  // Under no medium, as Inbox is: the phone's tab row draws it after Inbox. Neutral icon: hue identifies data.
  { id: "progress", label: "Progress", href: "/progress", icon: "chart-no-axes-gantt", enabled: true, group: "global" },

  // Search is 6.1. Settings (2.0) is the rail's and the sidebar's foot and, on the phone, the gear at
  // the bar's right end; Export moved into it as *Export everything* (a plain <a href="/api/export">
  // there, never a <Link>: owner, 2026-10-19 and 2026-11-04).
  { id: "search", label: "Search", href: "/search", icon: "search", enabled: false, group: "foot" },
  { id: "settings", label: "Settings", href: "/settings", icon: "settings", enabled: true, group: "foot" },
];

/** The items with comics Add aimed at `runId`'s Add issues, or at the run list for none (1.19). */
export function withLastRun(items: NavItem[], runId: string | null): NavItem[] {
  return items.map((i) => (i.id === "comics-add" ? { ...i, href: addHref(runId) } : i));
}

/**
 * Where the nav's Progress opens (task 5.44, D-224 (4), amending D-109's *All*): on the medium you came from,
 * as the page's chip spells it. A medium with no rows there yet (`ON_PROGRESS`) has no chip, so it is *All*, as no
 * medium at all is (a fresh device on /inbox).
 */
export const progressNavHref = (medium: Medium | null): string =>
  progressHref("middle", medium && ON_PROGRESS[medium] ? medium : "all");

/**
 * The medium the nav's Progress opens on (5.44): this screen's own, else the last one visited since the page
 * loaded, else the one the cookie named. A cookie that named none (a fresh device) is no medium, so *All*.
 */
export const progressMedium = (here: Medium | null, visited: Medium | null, cookie: { medium: Medium; named: boolean } | null): Medium | null =>
  here ?? visited ?? (cookie?.named ? cookie.medium : null);

/** The items with Progress aimed at `medium`'s chip (5.44). */
export function withProgressMedium(items: NavItem[], medium: Medium | null): NavItem[] {
  const href = progressNavHref(medium);
  return items.map((i) => (i.id === "progress" ? { ...i, href } : i));
}

/** An item's path: its href without a query, which is what a screen's pathname is compared with. */
export const itemPath = (i: NavItem): string => i.href.split("?")[0];

/**
 * `pathname` is the item's page or one under it, as `/settings/calibre` is under Settings (6.90). For the foot's
 * items alone: a dashboard's path begins every other path of its medium.
 */
export const isOnOrUnder = (i: NavItem, pathname: string): boolean =>
  pathname === itemPath(i) || pathname.startsWith(`${itemPath(i)}/`);

/** What every bar draws: the enabled items, in order. */
export function visibleItems(items: NavItem[] = NAV_ITEMS): NavItem[] {
  return items.filter((i) => i.enabled);
}

export const inGroup = (items: NavItem[], group: NavGroup) => visibleItems(items).filter((i) => i.group === group);

/**
 * The medium a screen is under, else the last one you used (the phone bar's rule, 2.2i), else comics:
 * the rail and sidebar need a set to draw on /inbox, /settings and /progress too.
 */
export const mediumFor = (pathname: string, last: Medium | null = null): Medium => mediumOf(pathname) ?? last ?? "comics";

export const mediumItems = (items: NavItem[], medium: Medium) =>
  inGroup(items, "medium").filter((i) => i.medium === medium);

/**
 * What the phone's tab row draws (2.2i, D-120): the medium's enabled items, then every global item
 * (Inbox, then Progress, task 5.12). With no medium yet (a hard load of /inbox or /settings, before
 * the server's last medium streams in) it is the global items alone, so the row never flashes the
 * wrong medium's screens.
 */
export const tabRowItems = (items: NavItem[], medium: Medium | null): NavItem[] => [
  ...(medium ? mediumItems(items, medium) : []),
  ...inGroup(items, "global"),
];

/**
 * The item `pathname` is on: the exact match, else the item that claims it (`currentOn`), else
 * the longest item it is under (the dashboard excepted: it is every page's prefix), else the item
 * that holds the medium's detail pages.
 */
export function currentItem(list: NavItem[], pathname: string): NavItem | undefined {
  const exact = list.find((i) => itemPath(i) === pathname) ?? list.find((i) => i.currentOn?.test(pathname));
  if (exact) return exact;
  const under = list
    .filter((i) => !i.dash && pathname.startsWith(`${itemPath(i)}/`))
    .sort((a, b) => itemPath(b).length - itemPath(a).length)[0];
  if (under) return under;
  return list.find((i) => i.holdsDetail && mediumOf(pathname) === i.medium);
}
