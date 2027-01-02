// @area: shared
// Task 6.107 (TASK-421, TASK-422, SA-96): a sheet whose code can't be fetched says so where it was pressed. Each control
// that opens one is pressed for the first time with no connection, and most again with only their code's requests blocked.
// The page stays as it was, focus is on the control, one neutral line beside it, in sight, offers *Retry*; once the
// code can be fetched, *Retry* opens the sheet with no reload. Pressing the control again does the same: the controls
// marked `opensBy: "press"` and the last two tests end with that. A finish's toast keeps its *Undo*, whether it is its
// chips that can't load or a sheet one of them opens. The browser's fetch of a chunk that failed is the bundler's own,
// so this is proved on a production build: CI's shards, or `npm run test:e2e:build -- sheet-load`. The helper's own test
// is test/sheet-code.test.tsx.
import { expect, test, type Locator, type Page, type Request, type TestInfo } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { today } from "../../src/lib/finish-date";
import { testSql, type TestSql } from "../db";
import {
  contrastFailures, expectNoAxeViolations, expectNoDanger, expectNoHorizontalScroll, hydrated, screenshot, toastSettled,
} from "./helpers";

// Every test sets its own viewport, or writes: once, in w390-light.
const ONCE = { tag: "@at-w390-light" };
const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria",
  "target-size", "heading-order",
];
/** `ui.viewports` in .claude/kit.json: the line is shot at each. */
const VIEWPORTS = [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]] as const;

const P = "e2e-sl-";
const AUTHOR = `${P}author`;
const SERIES = `${P}series`;
const PARKED = { id: `${P}parked`, title: "E2E Sl Parked" };
const LISTED = { id: `${P}listed`, title: "E2E Sl Listed" };
const FOUND = "E2E Sl Found";
/** This quarter's, which the dashboard's strip draws. */
const NOW = { id: `${P}now`, title: "E2E Sl Now", words: 120_000 };
/** Next year's first quarter: a block, and two small books that are one stack. */
const NEXT = [
  { id: `${P}next`, title: "E2E Sl Next", words: 200_000 },
  { id: `${P}small1`, title: "E2E Sl Small One", words: 40_000 },
  { id: `${P}small2`, title: "E2E Sl Small Two", words: 40_000 },
];
/** The Cycle's second book, which *Finish this series* has left to plan. */
const MORE = { id: `${P}more`, title: "E2E Sl Second" };
/** Read twice, in years no other spec reads in, and not ranked. */
const DONE = { id: `${P}done`, title: "E2E Sl Done" };
const DONE_YEAR = 1972;
/** Two films of a studio no other spec uses. */
const STUDIO = "Ledger Sl Studio";
const FILMS = [
  { id: "movie-879801", tmdbId: 879801, name: "E2E Sl Film One" },
  { id: "movie-879802", tmdbId: 879802, name: "E2E Sl Film Two" },
];
const SHELF = `${P}shelf`;
const FRANCHISE = `${P}franchise`;
const VIEWS = [{ id: `${P}view-a`, name: "E2E Sl Keepers" }, { id: `${P}view-b`, name: "E2E Sl Sunday" }];
const DAY = today();
const YEAR = Number(DAY.slice(0, 4)) + 1;
const THIS_QUARTER = `${YEAR - 1}-Q${Math.floor((Number(DAY.slice(5, 7)) - 1) / 3) + 1}`;

async function db<T>(fn: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

const clean = () => db(async (sql) => {
  await sql`DELETE FROM watch_views WHERE id LIKE ${P + "%"}`;
  await sql`DELETE FROM shelves WHERE id = ${SHELF}`;
  await sql`DELETE FROM franchises WHERE id = ${FRANCHISE}`;
  await sql`DELETE FROM titles WHERE id = ANY(${FILMS.map((f) => f.id)}::text[])`;
  await sql`DELETE FROM read_events WHERE book_id LIKE ${P + "%"}`;
  await sql`DELETE FROM books WHERE id LIKE ${P + "%"}`;
  await sql`DELETE FROM series_follows WHERE series_id = ${SERIES}`;
  await sql`DELETE FROM author_follows WHERE author_id = ${AUTHOR}`;
  await sql`DELETE FROM book_series WHERE id = ${SERIES}`;
  await sql`DELETE FROM authors WHERE id = ${AUTHOR}`;
});

test.beforeAll(async () => {
  await clean();
  await db(async (sql) => {
    await sql`INSERT INTO authors (id, name) VALUES (${AUTHOR}, 'Sl Author')`;
    await sql`INSERT INTO book_series (id, name, author_id) VALUES (${SERIES}, 'Sl Cycle', ${AUTHOR})`;
    await sql`INSERT INTO books (id, title) VALUES (${PARKED.id}, ${PARKED.title})`;
    await sql`INSERT INTO books (id, title, author_id, series_id, series_position)
      VALUES (${LISTED.id}, ${LISTED.title}, ${AUTHOR}, ${SERIES}, 1)`;
    await sql`INSERT INTO book_status (user_id, book_id, status, parked_on) VALUES (${E2E_USER}, ${PARKED.id}, 'parked', '2026-08-01')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${LISTED.id}, 'to_read')`;
    for (const [n, b] of [NOW, ...NEXT].entries()) {
      await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${b.id}, ${b.title}, ${b.words}, 'stated')`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${b.id}, 'to_read')`;
      await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal)
        VALUES (${E2E_USER}, ${b.id}, ${n === 0 ? THIS_QUARTER : `${YEAR}-Q1`}, ${n + 1})`;
    }
    await sql`INSERT INTO books (id, title, author_id, series_id, series_position)
      VALUES (${MORE.id}, ${MORE.title}, ${AUTHOR}, ${SERIES}, 2)`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${MORE.id}, 'to_read')`;
    await sql`INSERT INTO books (id, title) VALUES (${DONE.id}, ${DONE.title})`;
    await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
      VALUES (${E2E_USER}, ${DONE.id}, 'read', ${`${DONE_YEAR}-05-10`}, 'exact')`;
    for (const on of [`${DONE_YEAR - 1}-05-10`, `${DONE_YEAR}-05-10`]) {
      await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision)
        VALUES (${E2E_USER}, ${DONE.id}, ${on}, 'exact')`;
    }
    for (const f of FILMS) {
      await sql`INSERT INTO titles (id, tmdb_id, kind, name, release_year, runtime, studios)
        VALUES (${f.id}, ${f.tmdbId}, 'movie', ${f.name}, 2020, 100, ARRAY[${STUDIO}])`;
    }
    await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES (${SHELF}, 'E2E Sl Shelf', ${E2E_USER}, 'titles')`;
    await sql`INSERT INTO franchises (id, name) VALUES (${FRANCHISE}, 'E2E Sl Franchise')`;
    for (const v of VIEWS) await sql`INSERT INTO watch_views (id, name) VALUES (${v.id}, ${v.name})`;
  });
});
test.afterAll(clean);

test.beforeEach(async ({ page }) => {
  // An invented search, answered here: one result, and its series to open whole.
  await page.route("**/api/books/search/list", (route) => route.fulfill({ json: {
    status: "ok", name: "Sl Saga", books: [], extras: [], more: false, wordsPerPage: 275,
  } }));
  await page.route("**/api/books/search", (route) => route.fulfill({ json: {
    query: "found", status: "ok", library: [], wordsPerPage: 275,
    offers: { series: [{ id: 444101, name: "Sl Saga" }], authors: [] },
    hardcover: [{
      hardcoverId: 444102, title: FOUND, subtitle: null, authors: ["Sl Writer"], authorIds: [444103], series: "Sl Saga",
      seriesId: 444101, position: 1, year: 2019, releaseDate: null, pages: 300, coverUrl: null,
    }],
  } }));
});

/** The line beside the control that couldn't open its sheet. */
const line = (page: Page) => page.locator(".load-failed");
const retry = (page: Page) => line(page).getByRole("button", { name: "Retry" });

/** The `⋯` of the Library's row, and one of its items. */
const fromMenu = (item: string) => async (page: Page) => {
  await page.getByRole("button", { name: `More for ${LISTED.title}` }).click();
  await page.getByRole("menuitem", { name: item }).click();
};

/** Add books' sheet over the Library, with a search answered: its own code is here before anything is blocked. */
async function addBooks(page: Page) {
  await page.getByRole("button", { name: "Add books", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Add books" });
  await sheet.getByLabel("Title or author").fill("found");
  await sheet.getByRole("listitem", { name: FOUND }).waitFor();
}

type Control = {
  name: string; path: string; says: string;
  /** What must be done first, with everything reachable. */
  first?: (page: Page) => Promise<void>;
  /** The dialogs up while it says so: the ones `first` left open. One with a `first`, unless said. */
  dialogs?: number;
  /** A step inside a sheet: another width draws the sheet anew, which asks for the code, and says so, again. */
  redrawn?: boolean;
  /** Where focus is, and the line beside it. */
  control: (page: Page) => Locator;
  /** Pressing it, when that isn't one click on `control`. */
  press?: (page: Page) => Promise<void>;
  /** Something only the opened sheet holds. */
  opened: (page: Page) => Locator;
  /** One line of each place is looked at, at every width (AC-6): the name of its screenshots. */
  look?: string;
  /** The page before this one. Its sheet is up before its code is, so *Retry* fails once too, and then Back is pressed. */
  from?: string;
  /**
   * What opens it at last: *Retry*, after a second press that fails too; or that second press, for a control that shares
   * its line and its opening with one that proves *Retry*. A failed press costs up to a second, and a PR has a minute.
   */
  opensBy?: "press";
};

const LIBRARY = "/books/list?q=E2E%20Sl%20Listed";
const PLAN = `/books/plan?year=${YEAR}`;
const DONE_ROW = `/books/list?q=${encodeURIComponent(DONE.title)}`;
const WATCH = `/watch/list?studio=${encodeURIComponent(STUDIO)}`;
const picker = (page: Page) => page.getByRole("dialog").locator(".pp");
const named = (name: string | RegExp) => (page: Page) => page.getByRole("button", { name, exact: true });
const dialog = (name: string | RegExp) => (page: Page) => page.getByRole("dialog", { name });
const menuItem = (of: string, item: string) => async (page: Page) => {
  await page.getByRole("button", { name: of, exact: true }).click();
  await page.getByRole("menuitem", { name: item, exact: true }).click();
};

/** The Library's row of the Read book, opened: its reads are here, its list's code isn't. */
async function openRow(page: Page) {
  const toggle = page.locator(".book-row", { hasText: DONE.title }).locator(".status-toggle");
  await hydrated(toggle);
  await toggle.click();
  await page.getByRole("button", { name: "All reads (2)" }).waitFor();
}

/** The first film's sheet over the watch list. */
async function openFilm(page: Page) {
  const film = page.getByRole("link", { name: FILMS[0].name, exact: true });
  await hydrated(film);
  await film.click();
  await page.getByRole("button", { name: "Add to franchise…" }).waitFor();
}

/** This quarter's sheet, with its search answered: the match's ⋯ has *Finish this series*. */
const planSheet = (page: Page) => page.getByRole("dialog");
const match = (page: Page) => planSheet(page).getByRole("button", { name: `More for ${MORE.title}` });
async function searchPlan(page: Page) {
  await planSheet(page).getByRole("searchbox").fill(MORE.title);
  await match(page).waitFor();
}
/** The whole way to the step each time: out of it if it is up, then the match's ⋯ and its item. */
async function finishFromPlan(page: Page) {
  const back = planSheet(page).getByRole("button", { name: "Back to planning" });
  if (await back.count()) await back.click();
  await planSheet(page).getByRole("searchbox").waitFor();
  if (!(await match(page).count())) await searchPlan(page);
  await match(page).click();
  await page.getByRole("menuitem", { name: "Finish this series" }).click();
}
const CONTROLS: Control[] = [
  {
    name: "Parked's Plan…", look: "parked", path: "/parked", says: "the plan picker",
    control: (page) => page.getByRole("button", { name: `Plan ${PARKED.title}` }), opened: picker,
  },
  {
    name: "the Library's Add books", from: "/settings", path: LIBRARY, says: "Add books",
    control: (page) => page.getByRole("button", { name: "Add books", exact: true }),
    opened: (page) => page.getByRole("dialog", { name: "Add books" }).getByLabel("Title or author"),
  },
  {
    name: "a Library row's Plan for…", path: LIBRARY, says: "the plan picker",
    control: (page) => page.getByRole("button", { name: `More for ${LISTED.title}` }), press: fromMenu("Plan for…"), opened: picker,
  },
  {
    name: "a Library row's Follow…", look: "library", opensBy: "press", path: LIBRARY, says: "Follow",
    control: (page) => page.getByRole("button", { name: `More for ${LISTED.title}` }), press: fromMenu("Follow…"),
    opened: (page) => page.getByRole("dialog", { name: LISTED.title }).getByRole("radiogroup").first(),
  },
  {
    name: "the bar's medium button", look: "bar", path: LIBRARY, says: "the media list",
    control: (page) => page.getByRole("button", { name: /, switch medium$/ }),
    opened: (page) => page.getByRole("dialog", { name: "Switch medium" }).getByRole("link", { name: "Comics" }),
  },
  {
    name: "Add to's Year or quarter…", path: LIBRARY, says: "the plan picker", first: addBooks,
    control: (page) => page.getByRole("button", { name: "Year or quarter…", exact: true }), opened: picker,
  },
  {
    name: "a result's Year or quarter…", look: "add", opensBy: "press", path: LIBRARY, says: "the plan picker", first: addBooks,
    control: (page) => page.getByRole("button", { name: `Year or quarter…: ${FOUND}` }), opened: picker,
  },
  {
    name: "Whole series", path: LIBRARY, says: "Sl Saga", first: addBooks,
    control: (page) => page.getByRole("button", { name: "Whole series: Sl Saga" }),
    opened: (page) => page.locator(".wl-back"),
  },
  {
    name: "a block of the dashboard's strip", look: "strip", opensBy: "press", path: "/books", says: "the plan picker",
    control: (page) => page.locator(`.strip [data-book="${NOW.id}"]`), opened: picker,
  },
  {
    name: "a block of the plan rail", path: PLAN, says: "the plan picker",
    control: (page) => page.locator(`.planrail [data-book="${NEXT[0].id}"]`), opened: picker,
  },
  {
    name: "a stack of the plan rail", look: "rail", opensBy: "press", path: PLAN, says: "the list of books",
    control: (page) => page.locator(`.planrail [data-stack="${NEXT[1].id}"]`),
    opened: (page) => page.getByRole("dialog").locator(`.rss-row[data-book="${NEXT[2].id}"]`),
  },
  {
    name: "a quarter row's Move", look: "move", path: PLAN, says: "the plan picker",
    control: (page) => page.getByRole("button", { name: `Move ${NEXT[0].title}`, exact: true }), opened: picker,
  },
  // TASK-422's: Plan's step, a book, a series, the ranking and Watch.
  {
    name: "Finish this series in planning", look: "finish-step", redrawn: true,
    path: `/books/plan?year=${YEAR - 1}&plan=${THIS_QUARTER}`, says: "what's left of the series", first: searchPlan,
    control: (page) => page.locator("[data-sheet-heading]"), press: finishFromPlan, opened: (page) => page.locator(".fs"),
  },
  {
    name: "a series page's Finish this series", look: "series", path: `/books/series/${SERIES}`,
    says: "what's left of the series", control: named("Finish this series"), opened: dialog("Finish Sl Cycle"),
  },
  {
    name: "a Library row's Add a past read", look: "reads", path: DONE_ROW, says: "the past read form", first: openRow,
    dialogs: 0, control: named("Add a past read"), opened: (page) => page.locator(".past-read"),
  },
  {
    name: "a Library row's All reads", opensBy: "press", path: DONE_ROW, says: "this book's reads", first: openRow,
    dialogs: 0, control: named("All reads (2)"), opened: (page) => page.locator(".read-item"),
  },
  {
    name: "Top books' Rank it", look: "top", path: `/books/top?year=${DONE_YEAR}`, says: "the ranking",
    control: named(new RegExp(`^Rank it ?: ${DONE.title}$`)), opened: dialog(`Rank ${DONE.title} in ${DONE_YEAR}`),
  },
  {
    name: "a film sheet's Add to shelf…", look: "film", path: WATCH, says: "your shelves", first: openFilm,
    control: named("Add to shelf…"), opened: dialog(`Add ${FILMS[0].name} to a shelf`),
  },
  {
    name: "a film sheet's Add to franchise…", path: WATCH, says: "your franchises", first: openFilm,
    control: named("Add to franchise…"), opened: dialog(`Add ${FILMS[0].name} to a franchise`),
  },
  {
    name: "the watch list's Add these 2 to a shelf…", look: "watch-list", opensBy: "press", path: WATCH,
    says: "your shelves", control: named("Add these 2 to a shelf…"), opened: dialog(/ to a shelf$/),
  },
  {
    name: "Save view", look: "views", path: WATCH, says: "the name field", control: named("Save view"),
    opened: dialog("Save view"),
  },
  {
    name: "a view's Rename…", opensBy: "press", path: `/watch/list?view=${VIEWS[0].id}`, says: "the name field",
    control: named(`Options for ${VIEWS[0].name}`), press: menuItem(`Options for ${VIEWS[0].name}`, "Rename…"),
    opened: dialog(`Rename ${VIEWS[0].name}`),
  },
  {
    name: "a watch row's Add to view…", look: "film-row", path: WATCH, says: "your views",
    control: named(`More for ${FILMS[0].name}`), press: menuItem(`More for ${FILMS[0].name}`, "Add to view…"),
    opened: dialog(`Add ${FILMS[0].name} to a view`),
  },
];

const CODE = "**/_next/static/**/*.js";
const pressing = (page: Page, c: Control) => (c.press ? c.press(page) : c.control(page).click());

/** The whole line and its Retry are on the screen, with nothing drawn over them. */
const expectInSight = (page: Page) => expect.poll(() => line(page).evaluate((el) =>
  [el, el.querySelector("button")!].every((part) => {
    const r = part.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= window.innerHeight
      && [r.top + 2, r.bottom - 2].every((y) => el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
  })), "the line is in sight").toBe(true);

/** Waits until no request is out and none has started or ended for 150 ms: `networkidle` waits 500, at every page load. */
function watchRequests(page: Page) {
  const out = new Set<Request>();
  let last = Date.now();
  page.on("request", (r) => { out.add(r); last = Date.now(); });
  for (const end of ["requestfinished", "requestfailed"] as const) {
    page.on(end as "requestfinished", (r) => { out.delete(r); last = Date.now(); });
  }
  return () => expect.poll(() => out.size === 0 && Date.now() - last >= 150, { message: "the page is quiet", intervals: [50] }).toBe(true);
}

/** Opens the page, ready to press, with a mark on `window` that a reload would take away. */
async function open(page: Page, { path, first, control, from }: Control) {
  if (from) await page.goto(from);
  const quiet = watchRequests(page);
  await page.goto(path);
  await hydrated(page.getByRole("button", { name: /, switch medium$/ }));
  await first?.(page);
  await hydrated(control(page));
  // What the page fetches ahead is here, so what is blocked next is the press's own.
  await quiet();
  await page.evaluate(() => { (window as { kept?: boolean }).kept = true; });
}
const kept = (page: Page) => page.evaluate(() => (window as { kept?: boolean }).kept === true);

test.describe("a control whose sheet can't load", () => {
  for (const c of CONTROLS) {
    test(`${c.name}: the page stays, a line in sight says so, ${c.opensBy === "press" ? "and pressing again opens it" : "pressing again asks again, and Retry opens it"} (AC-1, AC-2, AC-3${c.look ? "; the line meets the UX floor, AC-6" : ""}${c.from ? "; a Retry that fails says so again, and one Back leaves" : ""})`, ONCE, async ({ page }, info) => {
      test.slow();
      await open(page, c);
      const control = c.control(page);
      const was = { url: page.url(), h1: await page.locator("h1").textContent() };
      const saysSo = async () => {
        // Waited for by itself: an expectation looks again less and less often, up to a second late.
        await line(page).waitFor();
        await expect(line(page)).toHaveText(`× Couldn't load ${c.says}.Retry`);
        await expect(line(page)).toHaveCount(1);
        await expect(control).toBeFocused();
        await expectInSight(page);
        await expect(page.locator("h1")).toHaveText(was.h1!);
        await expect(page.locator(".bar .tabrow")).toBeAttached();
        expect(page.url()).toBe(was.url);
        // Nothing it opened is left behind: only a sheet that was there already.
        await expect(page.getByRole("dialog")).toHaveCount(c.dialogs ?? (c.first ? 1 : 0));
      };

      // As low as it goes, where a line under it is out of sight unless it brings itself in.
      await control.evaluate((el) => el.scrollIntoView({ block: "end" }));
      await page.context().setOffline(true);
      try {
        await pressing(page, c);
        await saysSo();
        if (c.look) await meetsFloor(page, info, c.look);
        if (c.redrawn) {
          await page.locator(".sheet .load-failed").waitFor();
          await saysSo();
        }
      } finally {
        await page.context().setOffline(false);
      }

      if (c.opensBy === "press") {
        await pressing(page, c);
      } else {
        let asked = 0;
        await page.route(CODE, (route) => { asked += 1; return route.abort(); });
        await pressing(page, c);
        await expect.poll(() => asked, "its code is asked for again").toBeGreaterThan(0);
        await saysSo();
        if (c.from) {
          const before = asked;
          await retry(page).click();
          await expect.poll(() => asked, "Retry asks for it again").toBeGreaterThan(before);
          await saysSo();
        }
        await page.unroute(CODE);
        await retry(page).click();
      }
      await expect(c.opened(page).first()).toBeVisible();
      await expect(line(page)).toHaveCount(0);
      expect(await kept(page), "no reload").toBe(true);
      if (!c.from) return;
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await page.goBack();
      await expect(page, "one Back leaves the page: no failed press left a step behind").toHaveURL(c.from);
    });
  }

});

/**
 * The line that is shown meets the UX floor (AC-6): one live region, 44px Retry on a phone and 32px from the tablet,
 * readable, nothing red, no sideways scroll. Looked at where the page already has it, as every page load costs.
 */
async function meetsFloor(page: Page, info: TestInfo, name: string) {
  const inBar = name === "bar";
  expect(await line(page).evaluate((el) =>
    el.getAttribute("role") === "status" && !el.parentElement!.closest('[role="status"], [aria-live]')), "one live region").toBe(true);
  for (const [width, height] of VIEWPORTS) {
    // From the tablet up the rail takes the bar's place, and its line with it.
    if (inBar && width >= 768) break;
    await page.setViewportSize({ width, height });
    // A step inside a sheet is drawn anew across a breakpoint, so its line is gone for a moment: read until it is back.
    await expect.poll(async () => (await retry(page).boundingBox())?.height ?? 0, { message: `Retry at ${width}` })
      .toBeGreaterThanOrEqual(width < 768 ? 44 : 32);
    await expectNoHorizontalScroll(page);
    if (width === 390) await expectNoDanger(page);
    await looksRight(page, info, name, width);
  }
  await expectNoAxeViolations(page, AXE);
  await page.setViewportSize({ width: 390, height: 844 });
  if (!inBar) return;
  // The bar is taller by its line, so neither the tab row nor the page's heading is under anything.
  await page.setViewportSize({ width: 360, height: 780 });
  await page.evaluate(() => window.scrollTo(0, 0));
  const box = async (at: string) => (await page.locator(at).boundingBox())!;
  const [bar, said, tabs, h1] = [await box(".bar"), await box(".bar .load-failed"), await box(".bar .tabrow"), await box("h1")];
  expect(tabs.y).toBeGreaterThanOrEqual(said.y + said.height);
  expect(bar.y + bar.height).toBeGreaterThanOrEqual(tabs.y + tabs.height);
  expect(h1.y).toBeGreaterThanOrEqual(bar.y + bar.height);
}

/** Shot at every width; the colours, which no width changes, are read at one, in both themes. */
async function looksRight(page: Page, info: TestInfo, name: string, width: number) {
  if (width !== 390) return void await screenshot(page, info, `sheet-load-${name}-${width}-light`);
  // Pinned to one project, so the other theme isn't checked by itself.
  for (const colorScheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme });
    expect(await contrastFailures(page), `contrast at ${width}, ${colorScheme}`).toEqual([]);
    await screenshot(page, info, `sheet-load-${name}-${width}-${colorScheme}`);
  }
}

test("a finish's toast whose chips can't load says so, keeps its Undo, and Retry brings the chips (AC-5)", ONCE, async ({ page }, info) => {
  test.slow();
  const toast = page.locator(".toast");
  const status = () => db(async (sql) => (await sql`SELECT status FROM book_status WHERE book_id = ${LISTED.id}`)[0].status);
  const row = page.locator(".book-row", { hasText: LISTED.title });
  const finish = async () => {
    await row.getByRole("group", { name: `Status of ${LISTED.title}` }).getByRole("button", { name: "Read", exact: true }).click();
    await page.waitForLoadState("networkidle");
    await page.route(CODE, (route) => route.abort());
    await row.getByRole("button", { name: "Save" }).click();
    await toast.getByRole("button", { name: "Retry" }).waitFor();
    await expect(toast.locator(".toast-offer")).toHaveText("Couldn't load more choices.Retry");
    await page.unroute(CODE);
  };

  await page.goto(LIBRARY);
  await hydrated(row.locator(".status-toggle"));
  await row.locator(".status-toggle").click();
  await finish();
  // Held, so it can be looked at.
  await toast.hover();
  await toastSettled(page);
  expect((await toast.getByRole("button", { name: "Retry" }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expectNoAxeViolations(page, AXE, ".toast-region");
  for (const [width, height] of VIEWPORTS) {
    await page.setViewportSize({ width, height });
    await toast.hover();
    await expectNoHorizontalScroll(page);
    await looksRight(page, info, "toast", width);
  }
  expect(await status()).toBe("read");
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(toast).toHaveCount(0);
  await expect.poll(status).toBe("to_read");

  // Finished again from the same open row, once the undo is drawn: its code is asked for again, and fails again.
  await expect(row.locator(".status-toggle")).not.toHaveClass(/\bdn\b/);
  await page.setViewportSize({ width: 390, height: 844 });
  await finish();
  await toast.getByRole("button", { name: "Retry" }).click();
  await expect(toast.getByRole("button", { name: /Follow…$/ })).toBeVisible();
  await expect(toast.getByRole("button", { name: "Undo" })).toBeFocused();
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect.poll(status).toBe("to_read");
});

test("a finish's toast whose chips can't open their sheets says so under each, keeps its Undo, and Retry opens them (6.107, AC-2, AC-5)", ONCE, async ({ page }, info) => {
  test.slow();
  const toast = page.locator(".toast");
  const row = page.locator(".book-row", { hasText: LISTED.title });
  const said = toast.locator(".toast-offer", { hasText: "Couldn't load" });
  const rank = toast.getByRole("button", { name: /^Rank it in \d{4}$/ });
  const more = toast.getByRole("button", { name: /Follow…$/ });
  const undo = toast.getByRole("button", { name: "Undo" });

  await page.goto(LIBRARY);
  await hydrated(row.locator(".status-toggle"));
  await row.locator(".status-toggle").click();
  await row.getByRole("group", { name: `Status of ${LISTED.title}` }).getByRole("button", { name: "Read", exact: true }).click();
  await row.getByRole("button", { name: "Save" }).click();
  // The chips are here before anything is blocked: what can't load is the sheet each one opens.
  await expect(rank).toBeVisible();
  await expect(more).toBeVisible();
  await page.waitForLoadState("networkidle");
  await toast.hover();

  await page.route(CODE, (route) => route.abort());
  await rank.click();
  await expect(said).toHaveText("Couldn't load the ranking.Retry");
  await more.click();
  // One at a time: the other chip's line replaces it.
  await expect(said).toHaveText("Couldn't load Follow.Retry");
  await expect(undo).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await toastSettled(page);
  expect((await toast.getByRole("button", { name: "Retry" }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expectNoAxeViolations(page, AXE, ".toast-region");
  for (const [width, height] of VIEWPORTS) {
    await page.setViewportSize({ width, height });
    await toast.hover();
    await expectNoHorizontalScroll(page);
    await looksRight(page, info, "toast-sheet", width);
  }
  await page.setViewportSize({ width: 390, height: 844 });

  await page.unroute(CODE);
  await toast.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("dialog", { name: LISTED.title })).toBeVisible();
  await expect(said).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await rank.click();
  await expect(page.getByRole("dialog", { name: `Rank ${LISTED.title} in ${DAY.slice(0, 4)}` })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await undo.click();
  await expect.poll(() => db(async (sql) => (await sql`SELECT status FROM book_status WHERE book_id = ${LISTED.id}`)[0].status))
    .toBe("to_read");
});

test.describe("the line goes with what it was about", () => {
  test("the rail's line goes with the plan it was about, when its book is moved from the row", ONCE, async ({ page }) => {
    const book = NEXT[0];
    try {
      await open(page, CONTROLS[9]);
      await page.route(CODE, (route) => route.abort());
      await CONTROLS[9].control(page).click();
      await expect(line(page)).toHaveCount(1);
      await page.unroute(CODE);
      // Into the year's own lane, which takes a book whatever the day (D-210): its block is drawn anew there.
      await CONTROLS[11].control(page).click();
      const sheet = page.getByRole("dialog", { name: book.title });
      await sheet.getByRole("button", { name: new RegExp(`^${YEAR}`) }).click();
      await sheet.getByRole("group", { name: `Quarter of ${YEAR}` }).getByRole("button", { name: /^No quarter yet/ }).click();
      await sheet.getByRole("button", { name: `Move to ${YEAR}`, exact: true }).click();
      await expect(page.locator(`.qcol[data-period="${YEAR}"] [data-book="${book.id}"]`)).toBeVisible();
      expect(await kept(page), "the same page, not a reload").toBe(true);
      await expect(line(page)).toHaveCount(0);
      // And pressing the block again opens what couldn't load (AC-3).
      await CONTROLS[9].control(page).click();
      await expect(picker(page)).toBeVisible();
    } finally {
      // Back, last in its quarter: the move closed the gap it left.
      await db((sql) => sql`UPDATE reading_plan SET period = ${`${YEAR}-Q1`}, ordinal = 9 WHERE book_id = ${book.id}`);
    }
  });

  test("the bar's line goes when the page changes, and doesn't come back with it", ONCE, async ({ page }) => {
    await open(page, CONTROLS[4]);
    await page.route(CODE, (route) => route.abort());
    await CONTROLS[4].control(page).click();
    await expect(line(page)).toBeVisible();
    await page.unroute(CODE);
    await page.locator(".tabrow").getByRole("link", { name: "Dashboard" }).or(page.locator(".bar .home")).first().click();
    await expect(page).not.toHaveURL(/books\/list/);
    await expect(line(page)).toHaveCount(0);
    await page.goBack();
    await expect(page).toHaveURL(/books\/list/);
    await expect(line(page)).toHaveCount(0);
    // And pressing the button again opens what couldn't load (AC-3).
    await CONTROLS[4].control(page).click();
    await expect(CONTROLS[4].opened(page)).toBeVisible();
  });
});
