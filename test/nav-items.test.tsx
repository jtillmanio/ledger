// Task 1.8: every bar draws from the one NAV_ITEMS list (R1-06). An item with
// `enabled: false` renders nowhere, so a nav never leads to a screen that does
// not exist yet; the task that builds the screen flips the flag. The phone bar,
// the tablet rail and the sidebar are three drawings of the same list.
import { readFileSync } from "node:fs";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { IconSprite } from "../src/components/nav/Icons";
import MediaBar from "../src/components/nav/MediaBar";
import { MediumList } from "../src/components/nav/MediumSheet";
import { SheetCloseProvider } from "../src/components/Sheet";
import NavRail from "../src/components/nav/NavRail";
import Sidebar from "../src/components/nav/Sidebar";
import ShellFrame from "../src/components/nav/ShellFrame";
import {
  currentItem, mediumItems, NAV_ITEMS, progressMedium, progressNavHref, tabRowItems, visibleItems, withLastRun, withProgressMedium, type NavItem,
} from "../src/components/nav/items";

const inGroupGlobal = (items: NavItem[]) => visibleItems(items).filter((i) => i.group === "global");

const nav = vi.hoisted(() => ({ pathname: "/comics" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));

const bars = (items?: NavItem[]) => ({
  "the phone bar": renderToString(<MediaBar items={items} />),
  "the tablet rail": renderToString(<NavRail items={items} inbox={null} />),
  "the sidebar": renderToString(<Sidebar items={items} inbox={null} />),
});
function sheet(items: NavItem[] = NAV_ITEMS, medium: "comics" | "books" | "watch" | "music" | null = null) {
  return renderToString(
    <SheetCloseProvider value={() => {}}>
      <MediumList items={items} medium={medium} pathname={nav.pathname} />
    </SheetCloseProvider>,
  );
}
/** The phone bar's medium button (6.25, D-178): the one button that opens Switch medium. */
const mediumButton = (html: string) => /<button [^>]*class="medbtn"[^>]*>.*?<\/button>/.exec(html)?.[0] ?? "";
const inGroupMedia = (items: NavItem[]) => visibleItems(items).filter((i) => i.group === "media");
const flip = (id: string): NavItem[] => NAV_ITEMS.map((i) => (i.id === id ? { ...i, enabled: false } : i));
const hrefOf = (id: string) => NAV_ITEMS.find((i) => i.id === id)!.href;
/** The books items, in the order every bar draws them. */
const BOOKS_ITEMS = [
  "books-dash", "books-status", "books-library", "books-plan", "books-shelves", "books-series", "books-top", "books-releases", "books-collection", "books-add",
];

describe("NAV_ITEMS (AC-2)", () => {
  beforeEach(() => { nav.pathname = "/comics"; });

  it("has unique ids", () => {
    const ids = NAV_ITEMS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("a disabled item renders in no bar", () => {
    // `watch` is a medium (the rail, the sidebar and, since 6.25, the phone's Switch medium sheet
    // draw it); `comics-status` is a medium item (the rail and the sidebar draw those, and since
    // 2.2i the phone's tab row).
    // Not `comics-runs`: comics Add shares its href until you add to a run (1.19).
    const drawings = (items?: NavItem[]) => ({ ...bars(items), "the switch medium sheet": sheet(items) });
    for (const [id, drawnBy] of [["watch", 3], ["comics-status", 3]] as const) {
      const href = `href="${hrefOf(id)}"`;
      const before = Object.entries(drawings()).filter(([, html]) => html.includes(href));
      expect(before.length, `${id} drawn before the flip`).toBe(drawnBy);
      for (const [name, html] of Object.entries(drawings(flip(id)))) {
        expect(html, `${id} in ${name}`).not.toContain(href);
      }
    }
  });

  it("the books Dashboard is on (task 2.2, AC-4): the Books switch and Dashboard lead to /books, current there", () => {
    const dash = NAV_ITEMS.find((i) => i.id === "books-dash")!;
    expect(dash).toMatchObject({ href: "/books", enabled: true, dash: true });
    expect(visibleItems()).toContain(dash);
    expect(hrefOf("books")).toBe("/books");
    expect(mediumItems(NAV_ITEMS, "books").map((i) => i.id)).toEqual(BOOKS_ITEMS);
    expect(currentItem(mediumItems(NAV_ITEMS, "books"), "/books")?.id).toBe("books-dash");

    nav.pathname = "/books";
    const current = (html: string) => [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>(?:(?!<\/a>).)*<\/a>/g)].map((m) => m[0]);
    // The rail: the well's Books and the Dashboard item, both to /books and both current there. The sidebar:
    // the Dashboard item, under the open Books row (a disclosure, not a link: 6.25, A9). The Library isn't.
    for (const [name, links] of [["the tablet rail", 2], ["the sidebar", 1]] as const) {
      const html = bars()[name];
      expect(current(html).filter((a) => a.includes('href="/books"')), name).toHaveLength(links);
      expect(current(html).filter((a) => a.includes("Library")), name).toHaveLength(0);
    }
    expect(bars()["the sidebar"]).toMatch(/<button [^>]*class="mrow"[^>]*aria-expanded="true"[^>]*>(?:(?!<\/button>).)*>Books</);
    const phone = renderToString(<MediaBar />);
    // The medium button names Books (6.25); the tab row's Dashboard is the current link to /books.
    expect(mediumButton(phone)).toContain(">Books<");
    expect(current(phone).filter((a) => a.includes(">Dashboard<") && a.includes('href="/books"'))).toHaveLength(1);
    expect(current(sheet(NAV_ITEMS, "books")).filter((a) => a.includes('href="/books"'))).toHaveLength(1);
  });

  it("turns on Status for comics and books (task 1.9) and watch (task 8.8)", () => {
    for (const id of ["comics-status", "books-status", "watch-status"]) {
      const item = NAV_ITEMS.find((i) => i.id === id)!;
      expect(item.enabled, id).toBe(true);
      expect(visibleItems(), id).toContain(item);
    }
    const all = bars();
    for (const name of ["the tablet rail", "the sidebar"] as const) {
      expect(all[name], name).toContain('href="/comics/status"');
    }
  });

  it("gives watch Shelves at /watch/shelves, after Franchises and before Add, as B30 draws (task 8.6, TASK-202)", () => {
    const watch = NAV_ITEMS.filter((i) => i.medium === "watch").map((i) => i.id);
    expect(NAV_ITEMS.find((i) => i.id === "watch-shelves")).toMatchObject({ href: "/watch/shelves", enabled: true, group: "medium" });
    expect(watch.indexOf("watch-shelves")).toBe(watch.indexOf("watch-franchises") + 1);
    expect(watch.indexOf("watch-add")).toBe(watch.indexOf("watch-shelves") + 1);
  });

  it("gives music its Dashboard and Add, with Status off until 9.6 and no Artists or Songs yet (task 9.2, TASK-231, AC-5)", () => {
    expect(NAV_ITEMS.find((i) => i.id === "music")).toMatchObject({ label: "Music", href: "/music", icon: "music", enabled: true, group: "media" });
    expect(NAV_ITEMS.filter((i) => i.group === "media").map((i) => i.label)).toEqual(["Comics", "Books", "Watch", "Music"]);
    const music = mediumItems(NAV_ITEMS, "music");
    expect(music.map((i) => [i.label, i.href])).toEqual([["Dashboard", "/music"], ["Add", "/music/add"]]);
    expect(NAV_ITEMS.find((i) => i.id === "music-status")).toMatchObject({ href: "/music/status", enabled: false });
    expect(currentItem(music, "/music")?.id).toBe("music-dash");
    expect(currentItem(music, "/music/add")?.id).toBe("music-add");
    // No rows on /progress until TASK-244, so the nav's Progress opens on All from music.
    expect(progressNavHref("music")).toBe("/progress");
  });

  it("turns on watch Franchises at /watch/franchises, current on a franchise's own page (task 8.5, TASK-194)", () => {
    expect(NAV_ITEMS.find((i) => i.id === "watch-franchises")).toMatchObject({ href: "/watch/franchises", enabled: true, group: "medium" });
    const watch = mediumItems(NAV_ITEMS, "watch");
    expect(visibleItems()).toContain(NAV_ITEMS.find((i) => i.id === "watch-franchises"));
    expect(currentItem(watch, "/watch/franchises")?.id).toBe("watch-franchises");
    expect(currentItem(watch, "/watch/franchise/star-wars")?.id).toBe("watch-franchises");
    // The sheet over the list is still the list's.
    expect(currentItem(watch, "/watch/title/movie-1")?.id).toBe("watch-list");
  });

  it("turns on the Library (task 2.2e): after Status in the rail and the sidebar, current on /books/list", () => {
    const library = NAV_ITEMS.find((i) => i.id === "books-library")!;
    expect(library).toMatchObject({ label: "Library", href: "/books/list", enabled: true, group: "medium", medium: "books" });
    // `library` is Shelves' icon: hue and icon identify, and two items never share one.
    expect(library.icon).not.toBe(NAV_ITEMS.find((i) => i.id === "books-shelves")!.icon);
    const books = mediumItems(NAV_ITEMS, "books").map((i) => i.id);
    expect(books).toEqual(BOOKS_ITEMS);
    expect(currentItem(mediumItems(NAV_ITEMS, "books"), "/books/list")?.id).toBe("books-library");
    expect(currentItem(mediumItems(NAV_ITEMS, "books"), "/books/status")?.id).toBe("books-status");

    nav.pathname = "/books/list";
    const current = (html: string) => [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>(?:(?!<\/a>).)*<\/a>/g)].map((m) => m[0]);
    for (const name of ["the tablet rail", "the sidebar"] as const) {
      const html = bars()[name];
      expect(html, name).toContain(">Library<");
      expect(html.indexOf(">Status<"), name).toBeLessThan(html.indexOf(">Library<"));
      // On the Library the rail and sidebar mark Library, and the Books switch beside them.
      expect(current(html).filter((a) => a.includes("Library")), name).toHaveLength(1);
    }
    // The phone's medium button names Books (6.25), and since 2.2i its tab row lists Library too, marked once.
    const phone = renderToString(<MediaBar />);
    expect(mediumButton(phone)).toContain(">Books<");
    expect(current(phone).filter((a) => a.includes(">Library<"))).toHaveLength(1);
    // The switch opens the dashboard since 2.2; the Library is its own item.
    expect(hrefOf("books")).toBe("/books");
  });

  it("turns on Plan (task 2.10): after the Library, to /books/plan, current there and on nothing else", () => {
    const plan = NAV_ITEMS.find((i) => i.id === "books-plan")!;
    expect(plan).toMatchObject({ label: "Plan", href: "/books/plan", enabled: true, group: "medium", medium: "books" });
    expect(visibleItems()).toContain(plan);
    // Never prefetched: its shell and chunks would ride on every books page (Lighthouse's budgets for /books, the Library and Status).
    expect(plan.noPrefetch).toBe(true);
    expect(currentItem(mediumItems(NAV_ITEMS, "books"), "/books/plan")?.id).toBe("books-plan");
    expect(currentItem(mediumItems(NAV_ITEMS, "books"), "/books/list")?.id).toBe("books-library");
    nav.pathname = "/books/plan";
    for (const name of ["the tablet rail", "the sidebar"] as const) {
      const html = bars()[name];
      expect(html, name).toContain('href="/books/plan"');
      expect(html.match(/<a [^>]*aria-current="page"[^>]*>(?:(?!<\/a>).)*<\/a>/g)?.filter((a) => a.includes(">Plan<")), name).toHaveLength(1);
      expect(html.indexOf(">Library<"), name).toBeLessThan(html.indexOf(">Plan<"));
    }
  });

  it("turns on Top books (task 3.4b): after Plan, to /books/top, *Top* in the rail and tab row, *Top books* in the sidebar", () => {
    const top = NAV_ITEMS.find((i) => i.id === "books-top")!;
    expect(top).toMatchObject({
      label: "Top", sideLabel: "Top books", href: "/books/top", enabled: true, group: "medium", medium: "books", noPrefetch: true,
    });
    expect(visibleItems()).toContain(top);
    expect(currentItem(mediumItems(NAV_ITEMS, "books"), "/books/top")?.id).toBe("books-top");
    nav.pathname = "/books/top";
    const current = (html: string) => [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>(?:(?!<\/a>).)*<\/a>/g)].map((m) => m[0]);
    const { "the tablet rail": rail, "the sidebar": side } = bars();
    expect(current(side).filter((a) => a.includes('href="/books/top"') && a.includes(">Top books<"))).toHaveLength(1);
    expect(current(rail).filter((a) => a.includes('href="/books/top"') && a.includes(">Top<"))).toHaveLength(1);
    expect(side.indexOf(">Plan<")).toBeLessThan(side.indexOf(">Top books<"));
    const phone = renderToString(<MediaBar />);
    expect(current(phone).filter((a) => a.includes('href="/books/top"') && a.includes(">Top<"))).toHaveLength(1);
  });

  it("turns on Coming out (task 5.7, AC-4): after Top, before Add, to /books/releases, current there in every bar", () => {
    const releases = NAV_ITEMS.find((i) => i.id === "books-releases")!;
    expect(releases).toMatchObject({
      label: "Coming out", href: "/books/releases", enabled: true, group: "medium", medium: "books", icon: "calendar-clock",
    });
    expect(visibleItems()).toContain(releases);
    // No two items share an icon: hue and icon identify.
    expect(NAV_ITEMS.filter((i) => i.icon === releases.icon)).toEqual([releases]);
    expect(currentItem(mediumItems(NAV_ITEMS, "books"), "/books/releases")?.id).toBe("books-releases");
    nav.pathname = "/books/releases";
    const current = (html: string) => [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>(?:(?!<\/a>).)*<\/a>/g)].map((m) => m[0]);
    const { "the tablet rail": rail, "the sidebar": side } = bars();
    for (const [name, html] of [["the tablet rail", rail], ["the sidebar", side]] as const) {
      expect(current(html).filter((a) => a.includes('href="/books/releases"') && a.includes(">Coming out<")), name).toHaveLength(1);
      expect(html.indexOf(">Top"), name).toBeLessThan(html.indexOf(">Coming out<"));
      expect(html.indexOf(">Coming out<"), name).toBeLessThan(html.indexOf(">Add<"));
    }
    const phone = renderToString(<MediaBar />);
    expect(current(phone).filter((a) => a.includes('href="/books/releases"') && a.includes(">Coming out<"))).toHaveLength(1);
    // The sprite draws the icon the item names.
    expect(renderToString(<IconSprite />)).toContain('id="i-calendar-clock"');
  });

  it("turns on Collection (task 5.54, TASK-284): after Coming out, before Add, to /books/collection, current there in every bar", () => {
    const collection = NAV_ITEMS.find((i) => i.id === "books-collection")!;
    expect(collection).toMatchObject({
      label: "Collection", href: "/books/collection", enabled: true, group: "medium", medium: "books", icon: "archive",
    });
    expect(visibleItems()).toContain(collection);
    // A neutral icon of its own: no other item draws it.
    expect(NAV_ITEMS.filter((i) => i.icon === collection.icon)).toEqual([collection]);
    expect(currentItem(mediumItems(NAV_ITEMS, "books"), "/books/collection")?.id).toBe("books-collection");
    nav.pathname = "/books/collection";
    const current = (html: string) => [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>(?:(?!<\/a>).)*<\/a>/g)].map((m) => m[0]);
    const { "the tablet rail": rail, "the sidebar": side } = bars();
    for (const [name, html] of [["the tablet rail", rail], ["the sidebar", side]] as const) {
      expect(current(html).filter((a) => a.includes('href="/books/collection"') && a.includes(">Collection<")), name).toHaveLength(1);
      expect(html.indexOf(">Coming out<"), name).toBeLessThan(html.indexOf(">Collection<"));
      expect(html.indexOf(">Collection<"), name).toBeLessThan(html.indexOf(">Add<"));
    }
    const phone = renderToString(<MediaBar />);
    expect(current(phone).filter((a) => a.includes('href="/books/collection"') && a.includes(">Collection<"))).toHaveLength(1);
    expect(renderToString(<IconSprite />)).toContain('id="i-archive"');
  });

  it("turns on Shelves (task 5.1): after Plan, to /books/shelves, current on the list and on a shelf's page", () => {
    const shelves = NAV_ITEMS.find((i) => i.id === "books-shelves")!;
    expect(shelves).toMatchObject({ label: "Shelves", href: "/books/shelves", enabled: true, group: "medium", medium: "books" });
    expect(visibleItems()).toContain(shelves);
    const books = mediumItems(NAV_ITEMS, "books");
    expect(currentItem(books, "/books/shelves")?.id).toBe("books-shelves");
    expect(currentItem(books, "/books/shelves/dark-tower")?.id).toBe("books-shelves");
    const current = (html: string) => [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>(?:(?!<\/a>).)*<\/a>/g)].map((m) => m[0]);
    // The phone bar's tab row (2.2i), the tablet rail and the sidebar each mark Shelves once, on both routes.
    for (const path of ["/books/shelves", "/books/shelves/dark-tower"]) {
      nav.pathname = path;
      for (const [name, html] of Object.entries(bars())) {
        expect(current(html).filter((a) => a.includes('href="/books/shelves"') && a.includes(">Shelves<")), `${name} on ${path}`).toHaveLength(1);
      }
      const side = bars()["the sidebar"];
      expect(side.indexOf(">Plan<")).toBeLessThan(side.indexOf(">Shelves<"));
    }
  });

  it("turns on Series (task 5.9, AC-4): after Shelves, before Top, to /books/series, current there in every bar", () => {
    const series = NAV_ITEMS.find((i) => i.id === "books-series")!;
    expect(series).toMatchObject({
      label: "Series", href: "/books/series", enabled: true, group: "medium", medium: "books", icon: "book-marked",
    });
    expect(visibleItems()).toContain(series);
    // No two items share an icon, and the sprite draws the one this names.
    expect(NAV_ITEMS.filter((i) => i.icon === series.icon)).toEqual([series]);
    expect(renderToString(<IconSprite />)).toContain('id="i-book-marked"');
    const books = mediumItems(NAV_ITEMS, "books");
    expect(currentItem(books, "/books/series")?.id).toBe("books-series");
    // Shelves' own href is not a prefix of it: /books/shelves is never current on /books/series.
    expect(currentItem(books, "/books/shelves")?.id).toBe("books-shelves");
    nav.pathname = "/books/series";
    const current = (html: string) => [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>(?:(?!<\/a>).)*<\/a>/g)].map((m) => m[0]);
    for (const [name, html] of Object.entries(bars())) {
      expect(current(html).filter((a) => a.includes('href="/books/series"') && a.includes(">Series<")), name).toHaveLength(1);
      expect(current(html).filter((a) => a.includes(">Shelves<")), name).toHaveLength(0);
      expect(html.indexOf(">Shelves<"), name).toBeLessThan(html.indexOf(">Series<"));
      expect(html.indexOf(">Series<"), name).toBeLessThan(html.indexOf(">Top"));
    }
  });

  // Task 5.11b (TASK-162): the Universes list has no nav item (6.25 is fitting the rails to five media); the tab
  // on Series reaches it, so Series stays current on it. A universe's own page is not the list.
  it("keeps Series current on the Universes list, in every bar, with no nav item of its own (task 5.11b)", () => {
    const books = mediumItems(NAV_ITEMS, "books");
    expect(NAV_ITEMS.filter((i) => i.href.startsWith("/books/universes"))).toEqual([]);
    expect(currentItem(books, "/books/universes")?.id).toBe("books-series");
    expect(currentItem(books, "/books/universes/cosmere")).toBeUndefined();
    expect(currentItem(books, "/books/universes-and-more")).toBeUndefined();
    nav.pathname = "/books/universes";
    const current = (html: string) => [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>(?:(?!<\/a>).)*<\/a>/g)].map((m) => m[0]);
    for (const [name, html] of Object.entries(bars())) {
      expect(current(html).filter((a) => a.includes('href="/books/series"') && a.includes(">Series<")), name).toHaveLength(1);
      expect(html, name).not.toContain('href="/books/universes"');
    }
    nav.pathname = "/books/universes/cosmere";
    for (const [name, html] of Object.entries(bars())) {
      expect(current(html).filter((a) => a.includes(">Series<")), name).toHaveLength(0);
    }
  });

  it("keeps the unbuilt screens out: Search, Tracks", () => {
    const off = ["search", "comics-tracks"];
    for (const id of off) expect(NAV_ITEMS.find((i) => i.id === id)?.enabled, id).toBe(false);
    for (const [name, html] of Object.entries({ ...bars(), "the switch medium sheet": sheet() })) {
      expect(html, name).not.toMatch(/Tracks|href="\/search"/);
    }
    // Every bar draws search's button once and says why it does nothing until 6.1 (D-178; the rail and the
    // sidebar since TASK-149); the sheet draws none.
    for (const [name, html] of Object.entries(bars())) {
      // Named Search (Ctrl K) where only the magnifier or the word shows; the sidebar's is named by what it
      // shows, *Search Ctrl K*, so its name holds its visible text (axe label-content-name-mismatch).
      const search = [...html.matchAll(/<button [^>]*(?:aria-label="Search \(Ctrl K\)"|class="si side-search")[^>]*>/g)].map((m) => m[0]);
      expect(search, name).toHaveLength(1);
      if (name === "the sidebar") expect(search[0]).not.toContain("aria-label");
      expect(search[0], name).toContain('aria-disabled="true"');
      expect(search[0], name).toContain('title="Search isn&#x27;t built yet"');
    }
    expect(sheet()).not.toMatch(/Ctrl K/);
  });

  it("Settings is on (task 2.0): the foot of the rail and the sidebar, and the phone bar's gear", () => {
    const settings = NAV_ITEMS.find((i) => i.id === "settings")!;
    expect(settings.enabled).toBe(true);
    expect(visibleItems()).toContain(settings);
    for (const [name, html] of Object.entries(bars())) {
      expect(html.match(/href="\/settings"/g), name).toHaveLength(1);
      expect(html, name).toContain("Settings");
    }
    // The gear is a link with a name, 44px (.iconbtn), after the medium button and search (6.25).
    const phone = renderToString(<MediaBar />);
    expect(phone).toMatch(/<a [^>]*class="iconbtn gear"[^>]*href="\/settings"|<a [^>]*href="\/settings"[^>]*class="iconbtn gear"/);
    expect(phone.indexOf('href="/settings"')).toBeGreaterThan(phone.indexOf('aria-label="Search (Ctrl K)"'));
    expect(phone).toMatch(/href="\/settings"[^>]*>(?:(?!<\/a>).)*>Settings<\/span>/);
  });

  it("Settings is the current item on /settings in every bar that draws it, and on no other screen", () => {
    const current = (html: string) => /<a [^>]*href="\/settings"[^>]*aria-current="page"|<a [^>]*aria-current="page"[^>]*href="\/settings"/.test(html);
    nav.pathname = "/settings";
    for (const [name, html] of Object.entries(bars())) expect(current(html), name).toBe(true);
    nav.pathname = "/comics";
    for (const [name, html] of Object.entries(bars())) expect(current(html), name).toBe(false);
  });

  it("under Settings, Settings is the one current item in every bar (6.90, AC-4)", () => {
    const current = (html: string) => [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>/g)].map((m) => m[0]);
    for (const path of ["/settings/calibre", "/settings/calibre/x"]) {
      nav.pathname = path;
      for (const [name, html] of Object.entries(bars())) {
        expect(current(html), `${name} on ${path}`).toHaveLength(1);
        expect(current(html)[0], `${name} on ${path}`).toContain('href="/settings"');
      }
    }
    // A path that only begins with the same letters is not under it.
    nav.pathname = "/settingsx";
    for (const [name, html] of Object.entries(bars())) expect(current(html), name).toHaveLength(0);
  });

  it("on /books/list the dashboard's item isn't marked as well as the Library's (6.90, AC-4)", () => {
    nav.pathname = "/books/list";
    const links = (html: string) => [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>(?:(?!<\/a>).)*<\/a>/g)].map((m) => m[0]);
    const { "the phone bar": phone, "the tablet rail": rail, "the sidebar": side } = bars();
    // The rail's well marks Books too (class rw): that is the medium, not the dashboard's item.
    for (const [name, list] of [
      ["the tablet rail", links(rail).filter((a) => /class="ri"/.test(a))],
      ["the sidebar", links(side).filter((a) => /class="si"/.test(a))],
      ["the tab row", links(tabRow(phone))],
    ] as const) {
      expect(list, name).toHaveLength(1);
      expect(list[0], name).toContain(">Library<");
    }
  });

  it("Export has left the nav: Settings' Export everything is the plain link now (task 2.0)", () => {
    expect(NAV_ITEMS.find((i) => i.id === "export")).toBeUndefined();
    for (const [name, html] of Object.entries(bars())) expect(html, name).not.toContain("/api/export");
    // A <Link> prefetches, and a prefetch of a route handler builds the export (task 0.9).
    const page = readFileSync("src/app/settings/page.tsx", "utf8");
    expect(page).toMatch(/<a href="\/api\/export"/);
    expect(page).not.toContain("next/link");
  });

  it("never prefetches a redirect: / is not prefetched (task 1.8c)", () => {
    for (const file of ["MediaBar", "Sidebar"]) {
      expect(readFileSync(`src/components/nav/${file}.tsx`, "utf8"), file).toMatch(/<Link href="\/" prefetch=\{false\}/);
    }
  });
});

describe("comics Add remembers the last run (1.19, AC-2)", () => {
  beforeEach(() => { nav.pathname = "/comics"; });
  const others = (items: NavItem[]) => items.filter((i) => i.id !== "comics-add").map((i) => [i.id, i.href]);
  const addLinks = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]*)"[^>]*>(?:(?!<\/a>).)*Add</g)].map((m) => m[1]);

  it("is on, and out of the unbuilt screens", () => {
    const add = NAV_ITEMS.find((i) => i.id === "comics-add")!;
    expect(add.enabled).toBe(true);
    expect(visibleItems()).toContain(add);
  });

  it("links to the remembered run's Add issues in every bar that draws comics' items", () => {
    const all = bars(withLastRun(NAV_ITEMS, "A"));
    for (const name of ["the phone bar", "the tablet rail", "the sidebar"] as const) {
      expect(addLinks(all[name]), name).toEqual(["/comics/A/add"]);
    }
  });

  it("links to the run list before any add, and a run id is encoded", () => {
    for (const [run, href] of [[null, "/comics/runs"], ["a b/c", "/comics/a%20b%2Fc/add"]] as const) {
      const all = bars(withLastRun(NAV_ITEMS, run));
      for (const name of ["the tablet rail", "the sidebar"] as const) {
        expect(addLinks(all[name]), `${run} in ${name}`).toEqual([href]);
      }
    }
  });

  it("changes no other item's href", () => {
    expect(others(withLastRun(NAV_ITEMS, "A"))).toEqual(others(NAV_ITEMS));
    expect(others(withLastRun(NAV_ITEMS, null))).toEqual(others(NAV_ITEMS));
  });

  it("is the current item only on an Add issues screen", () => {
    const items = withLastRun(NAV_ITEMS, "A");
    const current = (html: string) => addLinks(html.replace(/<a (?![^>]*aria-current)[^>]*>(?:(?!<\/a>).)*<\/a>/g, ""));
    for (const [path, on] of [["/comics/A/add", true], ["/comics/B/add", true], ["/comics/A", false], ["/comics/runs", false], ["/comics", false]] as const) {
      nav.pathname = path;
      for (const name of ["the tablet rail", "the sidebar"] as const) {
        expect(current(bars(items)[name]).length, `${path} in ${name}`).toBe(on ? 1 : 0);
      }
    }
  });

  it("is never prefetched: the add screen's queries wait for the tap (task 1.3c)", () => {
    expect(NAV_ITEMS.find((i) => i.id === "comics-add")?.noPrefetch).toBe(true);
    expect(readFileSync("src/components/nav/NavLink.tsx", "utf8")).toMatch(/prefetch=\{item\.noPrefetch \? false : undefined\}/);
  });
});

describe("the media bar (6.25, D-178)", () => {
  beforeEach(() => { nav.pathname = "/comics"; });
  // Its accessible name (aria-label), which begins with its visible text.
  const name = (button: string) => {
    const label = /aria-label="([^"]*)"/.exec(button)?.[1] ?? "";
    expect(label.startsWith(button.replace(/<[^>]+>/g, ""))).toBe(true);
    return label;
  };

  it("draws the same bar on every route: only the medium named and aria-current differ", () => {
    // The tab row (2.2i) differs by medium and screen on purpose; its tests are below.
    const norm = (html: string) => html.replace(/ aria-current="page"/g, "").replace(/<nav aria-label="Screens".*?<\/nav>/, "")
      .replace(/<button [^>]*class="medbtn".*?<\/button>/, "<medbtn/>");
    const seen = new Set<string>();
    for (const path of ["/comics", "/comics/runs", "/comics/some-run", "/books/list", "/books/add", "/watch", "/inbox"]) {
      nav.pathname = path;
      seen.add(norm(renderToString(<MediaBar />)));
    }
    expect(seen.size).toBe(1);
  });

  it("reads Ledger · the medium button · search · the gear, with no Media nav of links (AC-1)", () => {
    const html = renderToString(<MediaBar />);
    expect(html).not.toContain('aria-label="Media"');
    // The other media are in the sheet; the bar's only link to /comics is the tab row's Dashboard.
    expect(html.replace(/<nav aria-label="Screens".*?<\/nav>/, "")).not.toMatch(/<a [^>]*href="\/(comics|books|watch)"/);
    const at = (needle: string) => html.indexOf(needle);
    expect(at(">Ledger<")).toBeGreaterThan(-1);
    expect(at(">Ledger<")).toBeLessThan(at('class="medbtn"'));
    expect(at('class="medbtn"')).toBeLessThan(at('aria-label="Search (Ctrl K)"'));
    expect(at('aria-label="Search (Ctrl K)"')).toBeLessThan(at('href="/settings"'));
    expect(html).toMatch(/<button [^>]*class="iconbtn search"/);
    expect(html).not.toContain("⚲"); // the drawn magnifier, never the glyph
  });

  it("the medium button opens a dialog, says whether it is open, and is named by its medium (AC-2)", () => {
    nav.pathname = "/books";
    const button = mediumButton(renderToString(<MediaBar />));
    expect(button).toContain('type="button"');
    expect(button).toContain('aria-haspopup="dialog"');
    expect(button).toContain('aria-expanded="false"');
    expect(button).toContain('data-medium="books"');
    // Its name begins with its visible text: "Books, switch medium".
    expect(name(button)).toBe("Books, switch medium");
    expect(button).toContain('href="#i-chevron-down"');
  });

  it("names the medium you are in, else the one the tab row draws, else Media (AC-3)", () => {
    nav.pathname = "/watch";
    expect(name(mediumButton(renderToString(<MediaBar lastMedium="books" />)))).toBe("Watch, switch medium");
    for (const path of ["/inbox", "/settings", "/progress"]) {
      nav.pathname = path;
      const last = mediumButton(renderToString(<MediaBar lastMedium="books" />));
      expect(name(last), path).toBe("Books, switch medium");
      expect(last, path).toContain('data-medium="books"');
      // A first visit, before any medium is known: no medium's name and no medium's colour.
      const none = mediumButton(renderToString(<MediaBar />));
      expect(name(none), path).toBe("Media, switch medium");
      expect(none, path).not.toContain("data-medium");
    }
  });
});

describe("the Switch medium sheet (6.25, D-178, AC-1)", () => {
  const links = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/g)]
    .map((m) => ({ href: m[1], a: m[0], text: m[2].replace(/<[^>]+>/g, "") }));

  it("lists every built medium by name, to its dashboard, in nav order", () => {
    const media = inGroupMedia(NAV_ITEMS);
    expect(media.length).toBeGreaterThanOrEqual(3);
    expect(links(sheet()).map((l) => [l.href, l.text])).toEqual(media.map((m) => [m.href, m.label]));
    // An unbuilt medium has no row.
    expect(links(sheet(flip("watch"))).map((l) => l.href)).not.toContain("/watch");
  });

  it("marks the current medium with aria-current and a grey check, and only that one", () => {
    for (const medium of ["comics", "books", "watch", "music"] as const) {
      const rows = links(sheet(NAV_ITEMS, medium));
      const current = rows.filter((l) => l.a.includes("aria-current"));
      expect(current.map((l) => l.href), medium).toEqual([hrefOf(medium)]);
      expect(current[0].a, medium).toContain('href="#i-check"');
      expect(rows.filter((l) => l.a.includes('href="#i-check"')), medium).toHaveLength(1);
    }
    expect(sheet(NAV_ITEMS, null)).not.toContain("aria-current");
  });

  it("says where each medium opens and what / opens, Start on included (A6; TASK-147)", () => {
    const foot = /<p class="medfoot">(.*?)<\/p>/.exec(sheet())![1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    expect(foot).toBe("Opens the last medium you used, unless set in Settings → Start on.");
  });

  it("each row carries its medium's icon, and the sprite draws the chevron, the check and the magnifier", () => {
    for (const m of inGroupMedia(NAV_ITEMS)) expect(sheet(), m.id).toContain(`href="#i-${m.icon}"`);
    const sprite = renderToString(<IconSprite />);
    for (const icon of ["chevron-down", "check", "search"]) expect(sprite, icon).toContain(`id="i-${icon}"`);
  });
});

const tabRow = (html: string) => /<nav aria-label="Screens"[^>]*>(.*?)<\/nav>/.exec(html)![1];
const labels = (html: string) => [...html.matchAll(/<a [^>]*>([^<]*)<\/a>/g)].map((m) => m[1]);

describe("the tab row (2.2i, AC-2)", () => {
  it("ends with a divider, then Inbox and Progress, the divider hidden from assistive tech (6.25, D-178, AC-1)", () => {
    nav.pathname = "/books/list";
    const row = tabRow(renderToString(<MediaBar />));
    const divider = /<span class="tabdiv" aria-hidden="true"><\/span>/;
    expect(row).toMatch(divider);
    const at = row.search(divider);
    expect(row.lastIndexOf('href="/books/add"')).toBeLessThan(at);
    expect(row.indexOf('href="/inbox"')).toBeGreaterThan(at);
    expect(row.indexOf('href="/progress"')).toBeGreaterThan(row.indexOf('href="/inbox"'));
    // With no medium yet there is nothing to divide.
    nav.pathname = "/settings";
    expect(tabRow(renderToString(<MediaBar />))).not.toMatch(divider);
  });

  it("draws Inbox's count, in mono, once it streams in (6.25, D-178)", () => {
    nav.pathname = "/comics";
    const row = tabRow(renderToString(<MediaBar inbox={<>6</>} />));
    // Named "Inbox 6": the space keeps the count a word of its own.
    expect(row).toMatch(/href="\/inbox"[^>]*>Inbox <span class="count">6<\/span><\/a>/);
    expect(tabRow(renderToString(<MediaBar />))).not.toContain('class="count"');
  });

  it("lists mediumItems then Inbox and Progress, inside header.bar, for each medium", () => {
    for (const [path, medium] of [["/comics", "comics"], ["/books/list", "books"], ["/watch", "watch"]] as const) {
      nav.pathname = path;
      const html = renderToString(<MediaBar />);
      const row = tabRow(html);
      const expected = [...mediumItems(NAV_ITEMS, medium), ...["inbox", "progress"].map((id) => NAV_ITEMS.find((i) => i.id === id)!)];
      expect(labels(row), medium).toEqual(expected.map((i) => i.label));
      expect([...row.matchAll(/href="([^"]+)"/g)].map((m) => m[1]), medium).toEqual(expected.map((i) => i.href));
      expect(html.indexOf("<header"), medium).toBeLessThan(html.indexOf('aria-label="Screens"'));
      expect(html.indexOf('aria-label="Screens"'), medium).toBeLessThan(html.lastIndexOf("</header>"));
    }
  });

  it("drops a disabled item: comics Status flipped off leaves the row", () => {
    nav.pathname = "/comics";
    expect(labels(tabRow(renderToString(<MediaBar items={NAV_ITEMS} />)))).toContain("Status");
    const row = tabRow(renderToString(<MediaBar items={flip("comics-status")} />));
    expect(row).not.toContain(`href="${hrefOf("comics-status")}"`);
    expect(labels(row)).not.toContain("Status");
  });

  it("marks the current item, Inbox on /inbox, and none on /settings, where the gear is current", () => {
    nav.pathname = "/inbox";
    const inbox = renderToString(<MediaBar lastMedium="books" />);
    expect(labels(tabRow(inbox))).toEqual([...mediumItems(NAV_ITEMS, "books").map((i) => i.label), "Inbox", "Progress"]);
    expect(tabRow(inbox)).toMatch(/href="\/inbox"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/inbox"/);
    expect(tabRow(inbox).match(/aria-current/g)).toHaveLength(1);
    nav.pathname = "/settings";
    const settings = renderToString(<MediaBar lastMedium="comics" />);
    expect(tabRow(settings)).not.toContain("aria-current");
    expect(settings).toMatch(/href="\/settings"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/settings"/);
  });

  it("is the global items alone until the last medium arrives, and the same height class either way", () => {
    nav.pathname = "/settings";
    expect(labels(tabRow(renderToString(<MediaBar />)))).toEqual(["Inbox", "Progress"]);
    expect(tabRowItems(NAV_ITEMS, null).map((i) => i.id)).toEqual(["inbox", "progress"]);
  });

  it("a screen's own medium wins over the last one", () => {
    nav.pathname = "/watch";
    expect(labels(tabRow(renderToString(<MediaBar lastMedium="books" />)))).toContain("Dashboard");
    expect(labels(tabRow(renderToString(<MediaBar lastMedium="books" />)))).not.toContain("Library");
  });
});

// The owner, 2026-12-01, at the books cutover: from Books to Settings on a desktop, the sidebar showed
// Comics' screens. The rail and the sidebar draw the last medium on a screen under none, as the phone bar does.
describe("the rail and the sidebar on a screen under no medium", () => {
  const sets = (lastMedium?: "books" | "watch") => ({
    "the tablet rail": renderToString(<NavRail inbox={null} lastMedium={lastMedium} />),
    "the sidebar": renderToString(<Sidebar inbox={null} lastMedium={lastMedium} />),
  });

  it("draws the last medium's screens on /settings, /progress and /inbox", () => {
    for (const path of ["/settings", "/progress", "/inbox"]) {
      nav.pathname = path;
      for (const [name, html] of Object.entries(sets("books"))) {
        expect(html, `${name} ${path}`).toContain(`href="${hrefOf("books-library")}"`);
        expect(html, `${name} ${path}`).not.toContain('href="/comics/runs"');
      }
    }
  });

  it("is comics before any medium is known, and a screen's own medium wins over the last", () => {
    nav.pathname = "/settings";
    for (const [name, html] of Object.entries(sets())) expect(html, name).toContain('href="/comics/runs"');
    nav.pathname = "/comics/runs";
    for (const [name, html] of Object.entries(sets("books"))) {
      expect(html, name).toContain('href="/comics/runs"');
      expect(html, name).not.toContain(`href="${hrefOf("books-library")}"`);
    }
  });
});

describe("Progress (task 5.12, AC-5)", () => {
  const item = NAV_ITEMS.find((i) => i.id === "progress")!;
  const current = (html: string) => [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>(?:(?!<\/a>).)*<\/a>/g)].map((m) => m[0]);

  it("is an enabled global item to /progress, drawn after Inbox", () => {
    expect(item).toMatchObject({ href: "/progress", group: "global", enabled: true, label: "Progress" });
    const ids = visibleItems().filter((i) => i.group === "global").map((i) => i.id);
    expect(ids).toEqual(["inbox", "progress"]);
  });

  it("is in the rail and the sidebar beside Inbox, and in the phone's tab row", () => {
    nav.pathname = "/books/list";
    for (const [name, html] of Object.entries(bars())) {
      if (name === "the phone bar") expect(labels(tabRow(html)).slice(-2), name).toEqual(["Inbox", "Progress"]);
      else expect(html.indexOf('href="/progress"'), name).toBeGreaterThan(html.indexOf('href="/inbox"'));
      expect(html, name).toContain('href="/progress"');
    }
  });

  it("is current on /progress in the rail, the sidebar and the tab row, and nowhere else", () => {
    nav.pathname = "/progress";
    for (const [name, html] of Object.entries(bars())) {
      const links = current(name === "the phone bar" ? tabRow(html) : html);
      expect(links.filter((a) => a.includes('href="/progress"')), name).toHaveLength(1);
      expect(links.filter((a) => a.includes('href="/inbox"')), name).toHaveLength(0);
    }
    nav.pathname = "/inbox";
    for (const html of Object.values(bars())) expect(current(html).filter((a) => a.includes('href="/progress"'))).toHaveLength(0);
  });

  it("is a neutral icon the sprite defines", () => {
    expect(renderToString(<IconSprite />)).toContain(`id="i-${item.icon}"`);
  });

  it("is in no medium's set: a screen under a medium keeps Progress out of its own items", () => {
    for (const medium of ["comics", "books", "watch"] as const) {
      expect(mediumItems(NAV_ITEMS, medium).map((i) => i.id)).not.toContain("progress");
    }
  });
});

describe("Progress opens on your medium, and says it spans media (task 5.44, TASK-253, D-224)", () => {
  const progress = (items: NavItem[]) => items.find((i) => i.id === "progress")!;
  const current = (html: string) => [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>(?:(?!<\/a>).)*<\/a>/g)].map((m) => m[0]);

  it("the href names books, comics or watch (task 8.8 gave it its chip), and nothing for no medium (AC-2)", () => {
    expect(progressNavHref("books")).toBe("/progress?medium=books");
    expect(progressNavHref("comics")).toBe("/progress?medium=comics");
    expect(progressNavHref(null)).toBe("/progress");
    expect(progressNavHref("watch")).toBe("/progress?medium=watch");
  });

  it("withProgressMedium changes the Progress item's href and no other item (AC-2)", () => {
    for (const [medium, href] of [["books", "/progress?medium=books"], ["comics", "/progress?medium=comics"], ["watch", "/progress?medium=watch"], [null, "/progress"]] as const) {
      const items = withProgressMedium(NAV_ITEMS, medium);
      expect(progress(items).href, String(medium)).toBe(href);
      expect(items.filter((i) => i.id !== "progress"), String(medium)).toEqual(NAV_ITEMS.filter((i) => i.id !== "progress"));
    }
  });

  it("every bar draws the books href, and not the bare one, from a books page (AC-2)", () => {
    nav.pathname = "/books/list";
    for (const [name, html] of Object.entries(bars(withProgressMedium(NAV_ITEMS, "books")))) {
      expect(html, name).toContain('href="/progress?medium=books"');
      expect(html, name).not.toContain('href="/progress"');
    }
  });

  it("the frame hands the page's own medium to all three bars, and none from a screen under none (AC-1, AC-2)", () => {
    for (const [path, href] of [["/books/list", "/progress?medium=books"], ["/comics/runs", "/progress?medium=comics"], ["/watch", "/progress?medium=watch"], ["/inbox", "/progress"]] as const) {
      nav.pathname = path;
      const html = renderToString(<ShellFrame inbox={null}><main>page</main></ShellFrame>);
      expect(html.split(`href="${href}"`).length - 1, path).toBe(3);
    }
  });

  it("opens on this screen's medium, else the last one visited, else the one the cookie named, and on All for a cookie that named none (AC-1)", () => {
    const named = (medium: "comics" | "books" | "watch") => ({ medium, named: true });
    expect(progressMedium("books", "comics", named("comics"))).toBe("books");
    expect(progressMedium(null, "books", named("comics"))).toBe("books");
    expect(progressMedium(null, null, named("books"))).toBe("books");
    // No cookie reads as comics for the tab row, but names no medium: a fresh device opens Progress on All.
    expect(progressMedium(null, null, { medium: "comics", named: false })).toBeNull();
    expect(progressMedium(null, null, null)).toBeNull();
    expect(progressNavHref(progressMedium(null, null, { medium: "comics", named: false }))).toBe("/progress");
  });

  it("is still current on /progress, with the books href, in the tab row, the rail and the sidebar (AC-3)", () => {
    nav.pathname = "/progress";
    const items = withProgressMedium(NAV_ITEMS, "books");
    for (const [name, html] of Object.entries(bars(items))) {
      const links = current(name === "the phone bar" ? tabRow(html) : html);
      expect(links.filter((a) => a.includes('href="/progress?medium=books"')), name).toHaveLength(1);
      expect(links.filter((a) => a.includes('href="/inbox"')), name).toHaveLength(0);
    }
    expect(currentItem(tabRowItems(items, "books"), "/progress")?.id).toBe("progress");
    expect(currentItem(inGroupGlobal(items), "/progress")?.id).toBe("progress");
    nav.pathname = "/inbox";
    for (const html of Object.values(bars(items))) expect(current(html).filter((a) => a.includes("/progress"))).toHaveLength(0);
  });

  it("the tab row names Across media in text before Inbox, as a span that is no link and is not hidden (AC-1, AC-4)", () => {
    const label = '<span class="tabhead">Across media</span>';
    // In a medium: the divider, then the label, then Inbox. With no medium yet there is no divider, and the label still leads.
    for (const [path, last, divider] of [["/books/list", null, true], ["/settings", "books", true], ["/settings", null, false]] as const) {
      nav.pathname = path;
      const row = tabRow(renderToString(<MediaBar lastMedium={last} />));
      expect(row, path).toContain(label);
      expect(row.indexOf(label), path).toBeLessThan(row.indexOf('href="/inbox"'));
      expect(row.replace(/<a [^>]*>.*?<\/a>/g, ""), path).toContain(label);
      expect(row.includes('class="tabdiv"'), path).toBe(divider);
      if (divider) expect(row.indexOf('class="tabdiv"'), path).toBeLessThan(row.indexOf(label));
      expect(row.match(/aria-hidden/g) ?? [], path).toHaveLength(divider ? 1 : 0);
    }
  });

  it("the tablet rail names Across media in text under its rule, a group named by it (AC-1, AC-4)", () => {
    nav.pathname = "/books/list";
    const html = renderToString(<NavRail inbox={null} />);
    const group = /<div role="group" aria-labelledby="([^"]+)" class="rail-group">/.exec(html.slice(html.indexOf('class="rail-rule"')));
    expect(group).not.toBeNull();
    const label = `<span id="${group![1]}" class="rail-across">Across media</span>`;
    expect(html).toContain(label);
    expect(html.indexOf('class="rail-rule"')).toBeLessThan(html.indexOf(label));
    expect(html.indexOf(label)).toBeLessThan(html.indexOf('href="/inbox"'));
    expect(html.slice(html.indexOf(label) - 20, html.indexOf(label))).not.toContain("<a ");
  });
});

describe("currentItem", () => {
  const medium = mediumItems(NAV_ITEMS, "comics");
  it("is the exact match, and Runs for a run's own pages", () => {
    expect(currentItem(medium, "/comics")?.id).toBe("comics-dash");
    expect(currentItem(medium, "/comics/runs")?.id).toBe("comics-runs");
    expect(currentItem(medium, "/comics/bendis-disassembled")?.id).toBe("comics-runs");
  });
  it("is Add on any run's Add issues screen, whichever run Add points at (1.19)", () => {
    for (const run of [null, "bendis-disassembled", "hickman-ff"]) {
      const set = mediumItems(withLastRun(NAV_ITEMS, run), "comics");
      expect(currentItem(set, "/comics/bendis-disassembled/add")?.id, String(run)).toBe("comics-add");
      expect(currentItem(set, "/comics/bendis-disassembled")?.id, String(run)).toBe("comics-runs");
      expect(currentItem(set, "/comics/runs")?.id, String(run)).toBe("comics-runs");
    }
  });
  it("is nothing outside the medium", () => {
    expect(currentItem(medium, "/inbox")).toBeUndefined();
    expect(currentItem(medium, "/books/list")).toBeUndefined();
  });
});

// 6.25, 3 of 3 (TASK-149, D-178, MR-D4, MR-D5): every medium one tap away where it fits by name (the
// 834px rail, the 1280px sidebar), one switch button away where it doesn't (the 1024px icon rail).
const MEDIA_ITEMS = () => inGroupMedia(NAV_ITEMS);
const between = (html: string, open: RegExp, close: string) => {
  const at = html.search(open);
  expect(at, String(open)).toBeGreaterThan(-1);
  return html.slice(at, html.indexOf(close, at) + close.length);
};
const hrefs = (html: string) => [...html.matchAll(/href="([^"#]+)"/g)].map((m) => m[1]);

describe("the tablet rail (6.25, A8)", () => {
  beforeEach(() => { nav.pathname = "/books"; });
  const rail = (items?: NavItem[]) => renderToString(<NavRail items={items} inbox={<>6</>} />);
  const well = (html: string) => between(html, /<div role="group" aria-label="Medium" class="rail-well">/, "</div>");

  it("names every built medium in its well, in nav order, each a link to its dashboard, Books current on /books (AC-2)", () => {
    const html = well(rail());
    expect(hrefs(html)).toEqual(MEDIA_ITEMS().map((m) => m.href));
    expect([...html.matchAll(/<span class="rl">([^<]+)<\/span>/g)].map((m) => m[1])).toEqual(MEDIA_ITEMS().map((m) => m.label));
    const current = [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>/g)].map((m) => m[0]);
    expect(current).toHaveLength(1);
    expect(current[0]).toContain('href="/books"');
    for (const m of MEDIA_ITEMS()) expect(html, m.id).toContain(`href="#i-${m.icon}"`);
    // An unbuilt medium has no place in the well.
    expect(hrefs(well(rail(flip("watch"))))).not.toContain("/watch");
  });

  it("then the medium's items, a rule, Inbox with its count and Progress; Search and Settings at the foot (AC-2)", () => {
    const html = rail();
    const at = (needle: string) => html.indexOf(needle);
    expect(at('class="rail-well"')).toBeLessThan(at('href="/books/list"'));
    expect(at('href="/books/add"')).toBeLessThan(at('class="rail-rule"'));
    expect(at('class="rail-rule"')).toBeLessThan(at('href="/inbox"'));
    expect(at('href="/inbox"')).toBeLessThan(at('href="/progress"'));
    expect(at('href="/progress"')).toBeLessThan(at('aria-label="Search (Ctrl K)"'));
    expect(at('aria-label="Search (Ctrl K)"')).toBeLessThan(at('href="/settings"'));
    expect(html).toMatch(/href="\/inbox"[^>]*>(?:(?!<\/a>).)*<span class="count">6<\/span><\/a>/);
    // The search button reads like the items around it: an icon in the pill over its name.
    expect(html).toMatch(/<button [^>]*class="ri"[^>]*aria-label="Search \(Ctrl K\)"[^>]*>(?:(?!<\/button>).)*<span class="rl">Search<\/span><\/button>/);
  });
});

describe("the desktop sidebar and icon rail (6.25, A9, A10)", () => {
  beforeEach(() => { nav.pathname = "/books"; });
  const side = (items?: NavItem[]) => renderToString(<Sidebar items={items} inbox={<>6</>} />);
  const media = (html: string) => between(html, /<ul class="side-media"/, "</ul>");

  it("puts Search · Ctrl K under the wordmark, then the switch, then Media (AC-4)", () => {
    const html = side();
    const at = (needle: string) => html.indexOf(needle);
    expect(at(">Ledger<")).toBeLessThan(at('class="si side-search"'));
    // Its name is what it shows, *Search Ctrl K* (the space keeps the two words apart), not a label over it.
    expect(html).toMatch(/<button [^>]*class="si side-search"[^>]*>(?:(?!<\/button>).)*<span class="nl">Search<\/span> <span class="kbd">Ctrl K<\/span><\/button>/);
    expect(/<button [^>]*class="si side-search"[^>]*>/.exec(html)![0]).not.toContain("aria-label");
    expect(at('class="si side-search"')).toBeLessThan(at('class="medswitch"'));
    expect(at('class="medswitch"')).toBeLessThan(at(">Media<"));
    expect(at(">Media<")).toBeLessThan(at('class="side-media"'));
  });

  it("lists every built medium under Media, Books open with its items nested, the others links to their dashboards (AC-4)", () => {
    const list = media(side());
    // Labelled by its visible heading.
    const label = /<ul class="side-media" aria-labelledby="([^"]+)"/.exec(list)![1];
    expect(side()).toContain(`id="${label}">Media</span>`);
    const rows = [...list.matchAll(/<li[^>]*>(?:(?!<\/li>).)*<\/li>/g)].map((m) => m[0]);
    expect(rows).toHaveLength(MEDIA_ITEMS().length);
    MEDIA_ITEMS().forEach((m, n) => {
      expect(rows[n], m.id).toContain(`>${m.label}</span>`);
      if (m.medium === "books") {
        expect(rows[n]).toMatch(/^<li class="side-open" data-open="true">/);
        const button = /<button [^>]*class="mrow"[^>]*>/.exec(rows[n])![0];
        expect(button).toContain('aria-expanded="true"');
        const controls = /aria-controls="([^"]+)"/.exec(button)![1];
        const nest = between(rows[n], new RegExp(`<div id="${controls}" class="side-items">`), "</div>");
        expect(hrefs(nest)).toEqual(BOOKS_ITEMS.map(hrefOf));
        expect(/<button [^>]*class="mrow".*?<\/button>/.exec(rows[n])![0]).toContain('href="#i-chevron-down"');
      } else {
        // A one-line link to its dashboard: no disclosure, no nested items.
        expect(rows[n]).toMatch(new RegExp(`^<li><a [^>]*class="mrow"[^>]*href="${m.href}"|^<li><a [^>]*href="${m.href}"[^>]*class="mrow"`));
        expect(rows[n], m.id).not.toContain("aria-expanded");
        expect(hrefs(rows[n]), m.id).toEqual([m.href]);
        expect(rows[n]).toContain('href="#i-chevron-right"');
      }
    });
    // Another medium opens its own set: on /comics, Comics is the open row and Books a link.
    nav.pathname = "/comics/runs";
    const comics = media(side());
    expect(comics).toMatch(/<li class="side-open" data-open="true"><button [^>]*aria-expanded="true"[^>]*>(?:(?!<\/button>).)*>Comics</);
    expect(comics).toMatch(/<li><a [^>]*href="\/books"/);
    // An unbuilt medium has no row.
    expect(hrefs(media(side(flip("watch"))))).not.toContain("/watch");
  });

  it("has an Across media group: Inbox with its count, then Progress (AC-4)", () => {
    const html = side();
    const group = between(html, /<div role="group" aria-labelledby="[^"]+" class="side-across">/, "</a></div>");
    const label = /aria-labelledby="([^"]+)" class="side-across"/.exec(group)![1];
    expect(group).toContain(`id="${label}">Across media</span>`);
    expect(hrefs(group)).toEqual(["/inbox", "/progress"]);
    expect(group).toMatch(/href="\/inbox"[^>]*>(?:(?!<\/a>).)*<span class="count">6<\/span><\/a>/);
    // After Media, before Settings at the foot.
    expect(html.indexOf('class="side-media"')).toBeLessThan(html.indexOf('class="side-across"'));
    expect(html.indexOf('class="side-across"')).toBeLessThan(html.indexOf('href="/settings"'));
  });

  it("the icon rail's switch names the medium and opens a menu: a 48 × 44 button, its icon and a chevron (AC-3)", () => {
    for (const m of MEDIA_ITEMS()) {
      nav.pathname = m.href;
      const button = /<button [^>]*class="medswitch"[^>]*>(?:(?!<\/button>).)*<\/button>/.exec(side())![0];
      expect(button, m.id).toContain('type="button"');
      expect(button, m.id).toContain(`aria-label="${m.label}, switch medium"`);
      expect(button, m.id).toContain('aria-haspopup="menu"');
      expect(button, m.id).toContain('aria-expanded="false"');
      expect(button, m.id).toContain(`href="#i-${m.icon}"`);
      expect(button, m.id).toContain('href="#i-chevron-down"');
    }
    // The menu is drawn only once opened (shell.spec.ts drives it); the sprite has the chevrons.
    expect(side()).not.toContain('role="menu"');
    const sprite = renderToString(<IconSprite />);
    for (const icon of ["chevron-down", "chevron-right"]) expect(sprite, icon).toContain(`id="i-${icon}"`);
  });
});

describe("the frame", () => {
  it("draws no nav on /login, so the sign-in page links (and prefetches) nothing", () => {
    nav.pathname = "/login";
    const html = renderToString(<ShellFrame inbox={null}><main>sign in</main></ShellFrame>);
    expect(html).toContain("<main>sign in</main>");
    expect(html).not.toContain('class="bar"');
    for (const href of ["/comics", "/books/list", "/watch", "/inbox", "/api/export"]) expect(html).not.toContain(`href="${href}"`);
  });

  it("draws the bar, the rail and the sidebar everywhere else, around the content", () => {
    nav.pathname = "/comics";
    const html = renderToString(<ShellFrame inbox={null}><main>page</main></ShellFrame>);
    expect(html).toContain('class="bar"');
    expect(html).toContain('class="rail"');
    expect(html).toContain('class="side"');
    expect(html).toContain('<div class="content"><main>page</main></div>');
  });

  it("a book's own page draws Books in all three bars, from the first paint (6.44)", () => {
    nav.pathname = "/book/x";
    const html = renderToString(<ShellFrame inbox={null}><main>page</main></ShellFrame>);
    expect(html).toMatch(/<div class="app"[^>]*data-medium="books"/);
    expect(mediumButton(html)).toContain(">Books<");
    const well = between(html, /<div role="group" aria-label="Medium" class="rail-well">/, "</div>");
    const current = [...well.matchAll(/<a [^>]*aria-current="page"[^>]*>/g)].map((m) => m[0]);
    expect(current).toHaveLength(1);
    expect(current[0]).toContain('href="/books"');
    expect(html).toMatch(/<button [^>]*class="mrow"[^>]*aria-expanded="true"[^>]*>(?:(?!<\/button>).)*>Books</);
    expect(html).not.toContain('href="/comics/runs"');
  });
});
