// @area: shared
// Task 5.12, 2 of 2 (TASK-105; F-69, D-108, D-109, D-118, D-119): the /progress page in a real browser, on the TEST
// database. One page beside Inbox with two tabs, *In the middle of · Completed*, and a chip per medium
// (*All · Books · Comics*). A series followed Reading with 2 of 5 read, a shelf followed Reading with 1 of 3 and a run
// with 3 of 10 read are in the middle, each with its kind in words, `read / total` and next thing; the series nests
// inside the universe that holds it, whose own follow is Tracking (task 5.41, D-224); *On hold* is a collapsed button that opens onto the series followed Tracking,
// and *Waiting for the next one* (task 5.43) one below it that opens by keyboard onto a series caught up on its main books;
// *Completed* holds the 5-of-5 series and the 10-of-10 run with the month they finished. The *Books* chip hides the
// run, *Comics* the books rows; the tab and the chip are in the URL and survive a reload; nothing is written. The UX
// floor: axe, contrast, 24px targets, no sideways scroll, nothing red, each tab's empty state, the error state, the
// loading skeleton at the loaded size, the tablist and the chips by keyboard, screenshots. (TASK-104's
// test/progress-page.test.ts proves which rows belong where and their counts; this proves the page.)
//
// The fixtures are made here under E2E ids no other spec uses, and removed after the last test. The database holds
// real rows too, so rows are found by name, never by index on the whole list.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import ProgressError from "../../src/app/progress/error";
import ProgressLoading from "../../src/app/progress/loading";
import { ProgressEmpty } from "../../src/components/ProgressRows";
import { markRead, testSql, type TestSql } from "../db";
import { film, season, show } from "../watch-fixtures";
import {
  FEEL, FLOOR, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, tokenColour,
} from "./helpers";

const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "list", "listitem", "landmark-unique",
  "duplicate-id-aria", "target-size", "heading-order", "label", "aria-required-children", "aria-required-parent",
  "aria-required-attr",
];

const ONCE = { tag: "@at-w390-light" };
// What the page does (rows, chips, On hold, Completed) is checked once; how it fits and looks (D-161) runs at every layout:
// the nesting's indent, the floor, the skeleton's size and the nav's current item are `@floor`, the states `@feel`.
const AUTHOR = { id: "e2e-pg-author", name: "E2E Pg Author" };
// Followed Tracking with 2 of 5 read, on hold by its own follow: it holds PART, followed Reading, so it is the row
// in the middle with PART beneath it (task 5.41, D-224).
const UNI = { id: "e2e-pg-uni", name: "E2E Pg Universe" };

type SeriesFx = { id: string; name: string; total: number; read: number; on: string; follow: "reading" | "tracking" | null; universe?: string };
const title = (id: string, n: number) => `E2E Pg ${id} Book ${n}`;
// 2 of 5 read, followed reading, its five books in the universe: in the middle, nested under it.
const PART: SeriesFx = { id: "e2e-pg-part", name: "E2E Pg Part", total: 5, read: 2, on: "2026-01-10", follow: "reading", universe: UNI.id };
// 2 of 5 read, followed tracking: on hold.
const HOLD: SeriesFx = { id: "e2e-pg-hold", name: "E2E Pg Hold", total: 5, read: 2, on: "2026-01-12", follow: "tracking" };
// 5 of 5 read, never followed: completed, finished in March.
const DONE: SeriesFx = { id: "e2e-pg-done", name: "E2E Pg Done", total: 5, read: 5, on: "2026-03-10", follow: null };
const SERIES = [PART, HOLD, DONE];
// Task 5.43: followed reading at 1, 2, 2.1 and 3, the three main books read and the novella To read, Hardcover
// giving 5 main books, not complete: caught up, so under *Waiting for the next one*, 3 / 5, the novella next.
const WAIT = { id: "e2e-pg-wait", name: "E2E Pg Wait", positions: [1, 2, 2.1, 3], on: "2026-01-16" };
const waitBook = (pos: number) => `${WAIT.id}-${String(pos).replace(".", "-")}`;
const PART_SUB = "e2e-pg-part-sub";
// A shelf of 3 books, 1 read, followed reading.
const SHELF = { id: "e2e-pg-shelf", name: "E2E Pg Shelf", total: 3, read: 1 };
// Runs: 3 of 10 read (in the middle) and 10 of 10 (completed, finished in February).
const RUN = { id: "e2e-pg-run", name: "E2E Pg Run", total: 10, read: 3, at: "2026-02-10T12:00:00Z" };
const RUN_DONE = { id: "e2e-pg-rundone", name: "E2E Pg RunDone", total: 10, read: 10, at: "2026-02-12T12:00:00Z" };
const RUNS = [RUN, RUN_DONE];
// Task 8.8 (TASK-199): watch's rows under ids no other spec uses (a title's TMDB id is the digits of its id). A show
// with 2 of 3 seasons watched is in the middle, a finished one Completed (April), a returning one with every season
// out watched is *Waiting for the next one*; a franchise of three films, one watched, is in the middle, one of two
// films both watched is Completed (March).
const W = {
  mid: { id: "tv-98101", name: "E2E Pg Watch Mid" },
  done: { id: "tv-98102", name: "E2E Pg Watch Done" },
  wait: { id: "tv-98103", name: "E2E Pg Watch Wait" },
  frMid: { id: "e2e-pg-frmid", name: "E2E Pg Franchise Mid", films: ["movie-98104", "movie-98105", "movie-98106"] },
  frDone: { id: "e2e-pg-frdone", name: "E2E Pg Franchise Done", films: ["movie-98107", "movie-98108"] },
};
const WATCH_TITLES = [W.mid.id, W.done.id, W.wait.id, ...W.frMid.films, ...W.frDone.films];
const filmName = (id: string) => `E2E Pg Film ${id.slice(6)}`;

async function withSql<T>(work: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

const clean = () => withSql(async (sql) => {
  const runs = RUNS.map((r) => r.id);
  await sql`DELETE FROM issue_progress WHERE placement_id IN (SELECT id FROM run_issues WHERE run_id = ANY(${runs}::text[]))`;
  await sql`DELETE FROM run_issues WHERE run_id = ANY(${runs}::text[])`;
  await sql`DELETE FROM issues WHERE id LIKE 'e2e-pg-%'`;
  await sql`DELETE FROM runs WHERE id = ANY(${runs}::text[])`;
  await sql`DELETE FROM book_status WHERE book_id LIKE 'e2e-pg-%'`;
  await sql`DELETE FROM shelf_books WHERE book_id LIKE 'e2e-pg-%'`;
  await sql`DELETE FROM books WHERE id LIKE 'e2e-pg-%'`;
  // Follows go with their series, universe and shelf (ON DELETE CASCADE).
  await sql`DELETE FROM shelves WHERE id = ${SHELF.id}`;
  await sql`DELETE FROM book_subseries WHERE id = ${PART_SUB}`;
  await sql`DELETE FROM book_series WHERE id = ANY(${[...SERIES.map((s) => s.id), WAIT.id, "e2e-pg-aard"]}::text[])`;
  await sql`DELETE FROM book_universes WHERE id = ${UNI.id}`;
  await sql`DELETE FROM authors WHERE id = ${AUTHOR.id}`;
  // Seasons, statuses, watch events and franchise members go with their title (ON DELETE CASCADE).
  await sql`DELETE FROM franchises WHERE id = ANY(${[W.frMid.id, W.frDone.id]}::text[])`;
  await sql`DELETE FROM titles WHERE id = ANY(${WATCH_TITLES}::text[])`;
});

async function read(sql: TestSql, bookId: string, on: string) {
  await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
            VALUES (${E2E_USER}, ${bookId}, 'read', ${on}, 'exact')`;
}

test.beforeAll(async () => {
  await clean();
  await withSql(async (sql) => {
    await sql`INSERT INTO authors (id, name) VALUES (${AUTHOR.id}, ${AUTHOR.name})`;
    await sql`INSERT INTO book_universes (id, name) VALUES (${UNI.id}, ${UNI.name})`;
    await sql`INSERT INTO universe_follows (user_id, universe_id, state) VALUES (${E2E_USER}, ${UNI.id}, 'tracking')`;
    for (const s of SERIES) {
      await sql`INSERT INTO book_series (id, name, author_id, total_books) VALUES (${s.id}, ${s.name}, ${AUTHOR.id}, ${s.total})`;
      for (let n = 1; n <= s.total; n++) {
        const id = `${s.id}-${n}`;
        await sql`INSERT INTO books (id, title, author_id, series_id, series_position, universe_id, universe_position)
                  VALUES (${id}, ${title(s.id.slice(7), n)}, ${AUTHOR.id}, ${s.id}, ${n}, ${s.universe ?? null}, ${s.universe ? n : null})`;
        if (n <= s.read) await read(sql, id, s.on);
      }
      if (s.follow) await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${E2E_USER}, ${s.id}, ${s.follow})`;
    }
    // PART's books are one subseries, unfollowed and part-read, so not a row: PART reads *Series · 1 subseries*,
    // the longest kind text, which the floor's no-sideways-scroll then checks at every width (task 5.41).
    await sql`INSERT INTO book_subseries (id, name, series_id) VALUES (${PART_SUB}, 'E2E Pg Part Sub', ${PART.id})`;
    await sql`UPDATE books SET subseries_id = ${PART_SUB}, subseries_position = series_position WHERE series_id = ${PART.id}`;
    await sql`INSERT INTO book_series (id, name, author_id, hardcover_main_books, hardcover_complete)
              VALUES (${WAIT.id}, ${WAIT.name}, ${AUTHOR.id}, 5, false)`;
    for (const pos of WAIT.positions) {
      await sql`INSERT INTO books (id, title, author_id, series_id, series_position)
                VALUES (${waitBook(pos)}, ${title("wait", pos)}, ${AUTHOR.id}, ${WAIT.id}, ${pos})`;
      if (Number.isInteger(pos)) await read(sql, waitBook(pos), WAIT.on);
      else await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${waitBook(pos)}, 'to_read')`;
    }
    await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${E2E_USER}, ${WAIT.id}, 'reading')`;
    await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES (${SHELF.id}, ${SHELF.name}, ${E2E_USER}, 'books')`;
    for (let n = 1; n <= SHELF.total; n++) {
      const id = `${SHELF.id}-${n}`;
      await sql`INSERT INTO books (id, title, author_id) VALUES (${id}, ${title("shelf", n)}, ${AUTHOR.id})`;
      await sql`INSERT INTO shelf_books (shelf_id, book_id, ordinal) VALUES (${SHELF.id}, ${id}, ${n})`;
      if (n <= SHELF.read) await read(sql, id, "2026-01-14");
    }
    await sql`INSERT INTO shelf_follows (shelf_id, state) VALUES (${SHELF.id}, 'reading')`;
    for (const r of RUNS) {
      await sql`INSERT INTO runs (id, title) VALUES (${r.id}, ${r.name})`;
      for (let n = 1; n <= r.total; n++) {
        await sql`INSERT INTO issues (id, label) VALUES (${`${r.id}-${n}`}, ${`${r.name} (2020) #${n}`})`;
        await sql`INSERT INTO run_issues (run_id, sequence, issue_id) VALUES (${r.id}, ${n}, ${`${r.id}-${n}`})`;
      }
      for (let n = 1; n <= r.read; n++) await markRead(sql, E2E_USER, r.id, `${r.id}-${n}`, { at: r.at });
    }
    await show(sql, W.mid.id, 3, { name: W.mid.name });
    await season(sql, W.mid.id, 1, "watched", { watched: "2026-05-01" });
    await season(sql, W.mid.id, 2, "watched", { watched: "2026-05-20" });
    await show(sql, W.done.id, 2, { name: W.done.name, tmdbStatus: "Ended" });
    await season(sql, W.done.id, 1, "watched", { watched: "2026-04-02" });
    await season(sql, W.done.id, 2, "watched", { watched: "2026-04-10" });
    await show(sql, W.wait.id, 1, { name: W.wait.name, tmdbStatus: "Returning Series" });
    await season(sql, W.wait.id, 1, "watched", { watched: "2026-03-15" });
    for (const [fr, watched] of [[W.frMid, 1], [W.frDone, 2]] as const) {
      await sql`INSERT INTO franchises (id, name, hue) VALUES (${fr.id}, ${fr.name}, 3)`;
      for (const [i, id] of fr.films.entries()) {
        await film(sql, id, { name: filmName(id), year: 2000 + i, ...(i < watched ? { status: "watched", watched: [i === 0 ? "2026-02-14" : "2026-03-14"] } : { status: "to_watch" }) });
        await sql`INSERT INTO franchise_titles (franchise_id, title_id, release_ordinal) VALUES (${fr.id}, ${id}, ${i + 1})`;
      }
    }
  });
});
test.afterAll(clean);

const main = (page: Page) => page.locator("main");
/** A row's own box (`.prog-item`), found by its name: a nested row is not inside its parent's. */
const item = (page: Page, name: string) =>
  page.locator(".prog-item").filter({ has: page.locator(".prog-name", { hasText: new RegExp(`^${name}$`) }) });
const tablist = (page: Page) => main(page).getByRole("tablist", { name: "Progress" });
const chips = (page: Page) => main(page).getByRole("group", { name: "Medium" });

async function open(page: Page, query = "") {
  await page.goto(`/progress${query}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Progress( · \w+)?$/);
  await hydrated(tablist(page).getByRole("tab").first());
}

/** Puts a state's static markup in place of the loaded page's <main>, so it gets the real CSS, fonts and width. */
async function swapMain(page: Page, markup: string) {
  await page.evaluate((m) => { document.querySelector("main")!.outerHTML = m; }, markup);
}

async function floor(page: Page) {
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  // Nothing in the page's main resolves to --danger: progress is no error.
  const danger = await tokenColour(page, "--danger");
  const red = await main(page).evaluate((m, d) => [...m.querySelectorAll("*")].filter((el) => {
    const s = getComputedStyle(el);
    return [s.color, s.backgroundColor, s.borderTopColor].includes(d);
  }).map((el) => el.outerHTML.slice(0, 80)), danger);
  expect(red).toEqual([]);
  // Every control a real, named button or link, at least 24px.
  const small = await main(page).evaluate((m) => [...m.querySelectorAll("a[href], button, input")]
    .filter((el) => {
      const r = el.getBoundingClientRect();
      return (r.width !== 0 || r.height !== 0) && (r.width < 24 || r.height < 24);
    }).map((el) => el.outerHTML.slice(0, 80)));
  expect(small).toEqual([]);
}

test("opens on In the middle of with the series, the shelf and the run: kind, read / total and next (AC-1, AC-2)", ONCE, async ({ page }) => {
  await open(page);
  await expect(tablist(page).getByRole("tab", { name: /^In the middle of/ })).toHaveAttribute("aria-selected", "true");

  const part = item(page, PART.name);
  await expect(part.locator(".prog-kind")).toHaveText("Series · 1 subseries");
  await expect(part.locator(".rm")).toHaveText("2 / 5");
  await expect(part.locator(".prog-next")).toHaveText(`Next: ${title("part", 3)}`);
  // The meter fills with --ready, to the share read.
  const fill = part.locator(".emeter i");
  await expect(fill).toHaveCSS("background-color", await tokenColour(page, "--ready"));
  const [bar, track] = [(await fill.boundingBox())!, (await part.locator(".emeter").boundingBox())!];
  expect(Math.abs(bar.width / track.width - 0.4)).toBeLessThan(0.02);

  const shelf = item(page, SHELF.name);
  await expect(shelf.locator(".prog-kind")).toHaveText("Shelf");
  await expect(shelf.locator(".rm")).toHaveText("1 / 3");
  await expect(shelf.locator(".prog-next")).toContainText("Next: E2E Pg shelf Book");

  const run = item(page, RUN.name);
  await expect(run.locator(".prog-kind")).toHaveText("Run");
  await expect(run.locator(".rm")).toHaveText("3 / 10");
  await expect(run.locator(".prog-next")).toHaveText(`Next: ${RUN.name} (2020) #4`);

  // Neither the series followed Tracking nor the finished ones are above On hold.
  await expect(item(page, HOLD.name).filter({ visible: true })).toHaveCount(0);
  await expect(item(page, DONE.name)).toHaveCount(0);
  await expect(item(page, RUN_DONE.name)).toHaveCount(0);
});

test("a series followed Reading nests inside the universe holding it at Tracking, each kind in words, indented (AC-1, D-224)", FLOOR, async ({ page }) => {
  await open(page);
  const uni = item(page, UNI.name);
  await expect(uni.locator(".prog-kind")).toHaveText("Universe");
  await expect(uni.locator(".rm")).toHaveText("2 / 5");
  // Its own follow (Tracking) names no next and alone would put it On hold; what it holds puts it in the middle.
  await expect(uni.locator(".prog-next")).toHaveCount(0);
  await expect(page.locator(".prog-rows[aria-label='In the middle of'] > .prog-li > .prog-item .prog-name", { hasText: UNI.name }))
    .toHaveCount(1);
  await expect(page.locator("#hold-rows .prog-name", { hasText: UNI.name })).toHaveCount(0);
  await expect(item(page, PART.name).locator(".prog-kind")).toHaveText("Series · 1 subseries");
  const inside = page.locator(".prog-li").filter({ has: uni }).locator("> .prog-kids").locator(".prog-item");
  await expect(inside.filter({ has: page.locator(".prog-name", { hasText: PART.name }) })).toHaveCount(1);
  // It is a list of its own, named for its parent, and drawn indented from the universe's own row.
  await expect(page.locator(".prog-li").filter({ has: uni }).locator("> .prog-kids")).toHaveAccessibleName(`In ${UNI.name}`);
  const [outer, nested] = [(await uni.boundingBox())!, (await item(page, PART.name).boundingBox())!];
  expect(nested.x - outer.x).toBeGreaterThanOrEqual(20);
  // The long kind never squeezes the name: the name stays on one line, the kind wrapping beneath it if it must.
  const name = (await item(page, PART.name).locator(".prog-name").boundingBox())!;
  expect(name.height).toBeLessThanOrEqual(26);
  // The series is not also a row of its own at the top level.
  await expect(page.locator(".prog-rows > .prog-li > .prog-item .prog-name", { hasText: PART.name })).toHaveCount(0);
});

test("the Books chip hides the run, Comics the books rows; the chip and the tab survive a reload (AC-1, AC-2)", ONCE, async ({ page }) => {
  await open(page);
  await expect(chips(page).getByRole("link", { name: "All" })).toHaveAttribute("aria-current", "true");
  await chips(page).getByRole("link", { name: "Books", exact: true }).click();
  await expect(page).toHaveURL(/\/progress\?medium=books$/);
  await expect(item(page, PART.name)).toHaveCount(1);
  await expect(item(page, RUN.name)).toHaveCount(0);
  await page.reload();
  await expect(chips(page).getByRole("link", { name: "Books", exact: true })).toHaveAttribute("aria-current", "true");
  await expect(item(page, RUN.name)).toHaveCount(0);

  await chips(page).getByRole("link", { name: "Comics", exact: true }).click();
  await expect(page).toHaveURL(/\/progress\?medium=comics$/);
  await expect(item(page, RUN.name)).toHaveCount(1);
  for (const name of [PART.name, SHELF.name, UNI.name]) await expect(item(page, name)).toHaveCount(0);
  // Comics have no Waiting (a run is never still being written here): the empty group is not drawn (TASK-252 AC-4).
  await expect(page.getByRole("button", { name: /^Waiting for the next one/ })).toHaveCount(0);

  // The tab keeps the chip, and the chip keeps the tab.
  await tablist(page).getByRole("tab", { name: /^Completed/ }).click();
  await expect(page).toHaveURL(/\/progress\?tab=completed&medium=comics$/);
  await page.reload();
  await expect(tablist(page).getByRole("tab", { name: /^Completed/ })).toHaveAttribute("aria-selected", "true");
  await expect(chips(page).getByRole("link", { name: "Comics", exact: true })).toHaveAttribute("aria-current", "true");
  await expect(item(page, RUN_DONE.name)).toHaveCount(1);
  await expect(item(page, DONE.name)).toHaveCount(0);
  await chips(page).getByRole("link", { name: "All" }).click();
  await expect(page).toHaveURL(/\/progress\?tab=completed$/);
});

test("On hold is a collapsed button with its count; it opens onto the series followed Tracking at 2 / 5 (AC-3)", ONCE, async ({ page }) => {
  await open(page);
  const hold = page.getByRole("button", { name: /^On hold/ });
  await expect(hold).toHaveAttribute("aria-expanded", "false");
  await expect(hold.locator(".n")).not.toHaveText("0");
  // Below In the middle of, closed: its rows are not drawn.
  const [above, below] = [(await item(page, RUN.name).boundingBox())!, (await hold.boundingBox())!];
  expect(below.y).toBeGreaterThan(above.y);
  await expect(item(page, HOLD.name).filter({ visible: true })).toHaveCount(0);

  await hold.click();
  await expect(hold).toHaveAttribute("aria-expanded", "true");
  const held = item(page, HOLD.name);
  await expect(held).toBeVisible();
  await expect(held.locator(".rm")).toHaveText("2 / 5");
  await expect(held.locator(".prog-kind")).toHaveText("Series");
  // The count is the rows it draws, and the series is not above it.
  const shown = await page.locator("#hold-rows .prog-item").count();
  await expect(hold.locator(".n")).toHaveText(String(shown));
  await expect(page.locator(".prog-rows[aria-label='In the middle of'] .prog-name", { hasText: HOLD.name })).toHaveCount(0);

  await hold.click();
  await expect(hold).toHaveAttribute("aria-expanded", "false");
  await expect(held.filter({ visible: true })).toHaveCount(0);
});

test("Waiting for the next one is a collapsed group below On hold; it opens by keyboard onto the caught-up series, 3 / 5, its novella next (TASK-252 AC-1, AC-4)", ONCE, async ({ page }) => {
  await open(page);
  // A real button, its count in its name, closed: the caught-up series is in no list drawn.
  const wait = page.getByRole("button", { name: /^Waiting for the next one \d+$/ });
  await expect(wait).toHaveAttribute("aria-expanded", "false");
  await expect(wait).toHaveAttribute("aria-controls", "waiting-rows");
  const [hold, below] = [(await page.getByRole("button", { name: /^On hold/ }).boundingBox())!, (await wait.boundingBox())!];
  expect(below.y).toBeGreaterThan(hold.y);
  await expect(item(page, WAIT.name).filter({ visible: true })).toHaveCount(0);
  await expect(page.locator(".prog-rows[aria-label='In the middle of'] .prog-name", { hasText: WAIT.name })).toHaveCount(0);

  await wait.focus();
  await page.keyboard.press("Enter");
  await expect(wait).toHaveAttribute("aria-expanded", "true");
  const row = item(page, WAIT.name);
  await expect(row).toBeVisible();
  await expect(row.locator(".rm")).toHaveText("3 / 5");
  // Its state in words, grey, and the unread novella still its next.
  await expect(row.locator(".prog-state")).toHaveText("Waiting for the next one");
  await expect(row.locator(".prog-state")).toHaveCSS("color", await tokenColour(page, "--muted"));
  await expect(row.locator(".prog-next")).toHaveText(`Next: ${title("wait", 2.1)}`);
  const shown = await page.locator("#waiting-rows .prog-item").count();
  await expect(wait.locator(".n")).toHaveText(String(shown));

  await page.keyboard.press("Space");
  await expect(wait).toHaveAttribute("aria-expanded", "false");
  await expect(row.filter({ visible: true })).toHaveCount(0);
});

test("Completed lists the 5-of-5 series and the 10-of-10 run with their finish's month; a row with a page is a link (AC-4)", ONCE, async ({ page }) => {
  await open(page, "?tab=completed");
  const done = item(page, DONE.name);
  await expect(done.locator(".rm")).toHaveText("5 / 5");
  await expect(done.locator(".prog-next")).toHaveText("finished Mar 2026");
  await expect(done.getByRole("link", { name: DONE.name, exact: true })).toHaveAttribute("href", `/books/series/${DONE.id}`);
  const run = item(page, RUN_DONE.name);
  await expect(run.locator(".rm")).toHaveText("10 / 10");
  await expect(run.locator(".prog-next")).toHaveText("finished Feb 2026");
  await expect(run.getByRole("link", { name: RUN_DONE.name, exact: true })).toHaveAttribute("href", `/comics/${RUN_DONE.id}`);
  // The meters are full, and the rows part-read are not here.
  const [bar, track] = [(await done.locator(".emeter i").boundingBox())!, (await done.locator(".emeter").boundingBox())!];
  expect(Math.abs(bar.width - track.width)).toBeLessThanOrEqual(1);
  for (const name of [PART.name, HOLD.name, SHELF.name, RUN.name, WAIT.name]) await expect(item(page, name)).toHaveCount(0);
  // Completed names no next thing.
  await expect(page.locator(".prog-next", { hasText: /^Next:/ })).toHaveCount(0);
});

test("a row opens its page where one exists: series, universe, shelf and a run at its resume pointer (AC-4)", ONCE, async ({ page }) => {
  await open(page);
  await expect(item(page, PART.name).getByRole("link", { name: PART.name, exact: true })).toHaveAttribute("href", `/books/series/${PART.id}`);
  await expect(item(page, UNI.name).getByRole("link", { name: UNI.name, exact: true })).toHaveAttribute("href", `/books/universes/${UNI.id}`);
  await expect(item(page, SHELF.name).getByRole("link", { name: SHELF.name, exact: true })).toHaveAttribute("href", `/books/shelves/${SHELF.id}`);
  // In the middle, a run opens at its next issue's row (#p-4 after three read).
  await expect(item(page, RUN.name).getByRole("link", { name: RUN.name, exact: true })).toHaveAttribute("href", `/comics/${RUN.id}#p-4`);
  await item(page, PART.name).getByRole("link", { name: PART.name, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/books/series/${PART.id}$`));
});

// Task 8.8 (TASK-199; D-109, MR-D23, frame E9): the Watch chip.
test("the Watch chip lists the shows and franchises in the middle: kind, read / total, next; a show opens its sheet, a franchise its page; Books and Comics list none (TASK-199 AC-2, AC-4)", ONCE, async ({ page }) => {
  await open(page);
  await expect(chips(page).getByRole("link")).toHaveText(["All", "Books", "Comics", "Watch"]);
  await chips(page).getByRole("link", { name: "Watch", exact: true }).click();
  await expect(page).toHaveURL(/\/progress\?medium=watch$/);
  await expect(chips(page).getByRole("link", { name: "Watch", exact: true })).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Progress · Watch");

  const mid = item(page, W.mid.name);
  await expect(mid.locator(".prog-kind")).toHaveText("Show");
  await expect(mid.locator(".rm")).toHaveText("2 / 3");
  await expect(mid.locator(".prog-next")).toHaveText("Next: season 3");
  await expect(mid.getByRole("link", { name: W.mid.name, exact: true })).toHaveAttribute("href", `/watch/title/${W.mid.id}`);
  await expect(mid.locator(".sr-only")).toHaveText("Watch");
  const fill = mid.locator(".emeter i");
  await expect(fill).toHaveCSS("background-color", await tokenColour(page, "--ready"));

  const fr = item(page, W.frMid.name);
  await expect(fr.locator(".prog-kind")).toHaveText("Franchise");
  await expect(fr.locator(".rm")).toHaveText("1 / 3");
  await expect(fr.locator(".prog-next")).toHaveText(`Next: ${filmName(W.frMid.films[1])}`);
  await expect(fr.getByRole("link", { name: W.frMid.name, exact: true })).toHaveAttribute("href", `/watch/franchise/${W.frMid.id}`);

  // A finished show and a returning one are not in the middle.
  for (const name of [W.done.name, W.wait.name, W.frDone.name]) await expect(item(page, name).filter({ visible: true })).toHaveCount(0);
  for (const name of [PART.name, RUN.name, SHELF.name]) await expect(item(page, name)).toHaveCount(0);

  // Books and Comics list no watch row; All lists them beside the rest.
  for (const medium of ["books", "comics"]) {
    await open(page, `?medium=${medium}`);
    for (const name of [W.mid.name, W.frMid.name]) await expect(item(page, name)).toHaveCount(0);
  }
  await open(page);
  await expect(item(page, W.mid.name)).toHaveCount(1);
  await expect(item(page, RUN.name)).toHaveCount(1);
});

test("the Watch chip's Completed holds the finished show and franchise with their month; the returning show waits, its state in words (TASK-199 AC-3)", ONCE, async ({ page }) => {
  await open(page, "?tab=completed&medium=watch");
  const done = item(page, W.done.name);
  await expect(done.locator(".rm")).toHaveText("2 / 2");
  await expect(done.locator(".prog-next")).toHaveText("finished Apr 2026");
  await expect(done.getByRole("link", { name: W.done.name, exact: true })).toHaveAttribute("href", `/watch/title/${W.done.id}`);
  const fr = item(page, W.frDone.name);
  await expect(fr.locator(".rm")).toHaveText("2 / 2");
  await expect(fr.locator(".prog-next")).toHaveText("finished Mar 2026");
  for (const name of [W.mid.name, W.frMid.name, W.wait.name]) await expect(item(page, name)).toHaveCount(0);

  await open(page, "?medium=watch");
  const wait = page.getByRole("button", { name: /^Waiting for the next one \d+$/ });
  await expect(item(page, W.wait.name).filter({ visible: true })).toHaveCount(0);
  await wait.focus();
  await page.keyboard.press("Enter");
  await expect(wait).toHaveAttribute("aria-expanded", "true");
  const row = item(page, W.wait.name);
  await expect(row).toBeVisible();
  await expect(row.locator(".rm")).toHaveText("1 / 1");
  await expect(row.locator(".prog-state")).toHaveText("Waiting for a new season");
  await expect(row.locator(".prog-state")).toHaveCSS("color", await tokenColour(page, "--muted"));
  await expect(row.locator(".prog-next")).toHaveCount(0);
});

test("the nav's Progress opens on the Watch chip from a Watch screen (TASK-199)", ONCE, async ({ page }) => {
  await page.goto("/watch");
  await hydrated(navProgress(page));
  await expect(navProgress(page)).toHaveAttribute("href", "/progress?medium=watch");
  await navProgress(page).click();
  await expect(page).toHaveURL(/\/progress\?medium=watch$/);
  await expect(chips(page).getByRole("link", { name: "Watch", exact: true })).toHaveAttribute("aria-current", "true");
});

test("opening the page writes nothing: every follow and progress table is as it was (AC-1)", ONCE, async ({ page }) => {
  const counts = () => withSql(async (sql) => {
    const out: Record<string, number> = {};
    for (const t of ["series_follows", "universe_follows", "author_follows", "shelf_follows", "book_status", "issue_progress", "reading_plan",
      "title_status", "season_status", "watch_events", "franchise_titles"]) {
      out[t] = Number((await sql.unsafe(`SELECT count(*)::int AS n FROM ${t}`))[0].n);
    }
    return out;
  });
  const before = await counts();
  for (const query of ["", "?tab=completed", "?medium=books", "?tab=completed&medium=comics", "?medium=watch", "?tab=completed&medium=watch"]) {
    await open(page, query);
    // Opening On hold is a client toggle, not a write; it is checked where it is drawn.
    if (query === "") await page.getByRole("button", { name: /^On hold/ }).click();
  }
  expect(await counts()).toEqual(before);
});

test("Progress is current on /progress in the tab row, the rail and the sidebar, whichever this width draws (AC-5)", FLOOR, async ({ page }) => {
  await open(page);
  const current = page.locator('a[aria-current="page"][href^="/progress"]').filter({ visible: true });
  await expect(current).toHaveCount(1);
  await expect(current).toContainText("Progress");
  await expect(page.locator('a[aria-current="page"][href="/inbox"]').filter({ visible: true })).toHaveCount(0);
  // Beside Inbox, after it.
  const links = await page.locator('nav[aria-label="Screens"] a, nav[aria-label="Main"] a').and(page.locator('[href="/inbox"], [href^="/progress"]')).filter({ visible: true }).evaluateAll((els) => els.map((e) => e.getAttribute("href")?.split("?")[0]));
  // The path: the nav's Progress opens on the medium the cookie names (5.44), so its href may carry a query.
  expect(links).toEqual(["/inbox", "/progress"]);
});

// Task 5.44 (TASK-253, D-224 (4)): the nav's Progress opens on the medium you came from, and the nav says in words that
// Inbox and Progress are for every medium. The nav this width draws is the one clicked: the phone's tab row (360), the
// tablet's rail (768), the 64px icon rail (1024: a bare rule, its group named *Across media* for screen readers) or the
// sidebar (1280, which keeps its heading).
const navProgress = (page: Page) => page.locator('nav[aria-label="Screens"] a[href^="/progress"], nav[aria-label="Main"] a[href^="/progress"]').filter({ visible: true });
const navInbox = (page: Page) => page.locator('nav[aria-label="Screens"] a[href="/inbox"], nav[aria-label="Main"] a[href="/inbox"]').filter({ visible: true });
const heading = (page: Page) => page.getByRole("heading", { level: 1 });

test("the nav's Progress opens on your medium: from Books, from Comics and from Inbox after a books page; the heading names it; the nav says Across media (AC-1, AC-4)", FLOOR, async ({ page }, info) => {
  const width = page.viewportSize()!.width;
  await page.goto("/books");
  await hydrated(navProgress(page));
  await expect(navProgress(page)).toHaveAttribute("href", "/progress?medium=books");
  await navProgress(page).click();
  await expect(page).toHaveURL(/\/progress\?medium=books$/);
  await expect(chips(page).getByRole("link", { name: "Books", exact: true })).toHaveAttribute("aria-current", "true");
  await expect(heading(page)).toHaveText("Progress · Books");
  // Still current on it, with a query (AC-3), and its link keeps naming Books.
  await expect(navProgress(page)).toHaveAttribute("aria-current", "page");

  await page.goto("/comics");
  await hydrated(navProgress(page));
  await navProgress(page).click();
  await expect(page).toHaveURL(/\/progress\?medium=comics$/);
  await expect(chips(page).getByRole("link", { name: "Comics", exact: true })).toHaveAttribute("aria-current", "true");
  await expect(heading(page)).toHaveText("Progress · Comics");

  // Inbox is under no medium: Progress there opens on the one you came from. A client navigation, so the shell keeps it.
  await page.goto("/books");
  await hydrated(navInbox(page));
  await navInbox(page).click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(navProgress(page)).toHaveAttribute("href", "/progress?medium=books");
  await navProgress(page).click();
  await expect(page).toHaveURL(/\/progress\?medium=books$/);
  await expect(heading(page)).toHaveText("Progress · Books");
  // The chips stay: All is one tap away, and the heading follows it.
  await chips(page).getByRole("link", { name: "All" }).click();
  await expect(page).toHaveURL(/\/progress$/);
  await expect(heading(page)).toHaveText("Progress");

  // Across media, in words, where this width draws the pages that span media (AC-1, AC-4).
  await page.goto("/books");
  const nav = width < 768 ? "header.bar" : width < 1024 ? "nav.rail" : "nav.side";
  await hydrated(navProgress(page));
  if (width < 1024) {
    const label = page.locator(width < 768 ? ".tabrow .tabhead" : ".rail-across");
    await expect(label).toHaveText("Across media");
    await expect(label).toBeVisible();
    // Text, not a link or an image: no link or image holds it or is it, and it is not hidden from screen readers.
    expect(await label.evaluate((el) => ({ link: !!el.closest("a"), img: !!el.closest("img, svg"), hidden: !!el.closest("[aria-hidden='true']"), tag: el.tagName }))).toEqual({ link: false, img: false, hidden: false, tag: "SPAN" });
    expect(await label.evaluate((el) => getComputedStyle(el).color)).toBe(await tokenColour(page, "--faint"));
    if (width < 768) {
      // The row scrolls sideways inside itself and shows no scrollbar; the label comes before Inbox and Progress.
      const row = page.locator("header.bar nav.tabrow");
      await row.evaluate((r) => { r.scrollLeft = r.scrollWidth; });
      const box = async (l: Locator) => (await l.boundingBox())!;
      expect((await box(label)).x).toBeLessThan((await box(navInbox(page))).x);
      expect((await box(navInbox(page))).x).toBeLessThan((await box(navProgress(page))).x);
      expect(await row.evaluate((r) => ({ wider: r.scrollWidth > r.clientWidth, bar: (r as HTMLElement).offsetHeight - r.clientHeight, width: getComputedStyle(r).scrollbarWidth }))).toEqual({ wider: true, bar: 0, width: "none" });
    } else {
      const box = async (l: Locator) => (await l.boundingBox())!;
      expect((await box(page.locator(".rail-rule"))).y).toBeLessThan((await box(label)).y);
      expect((await box(label)).y).toBeLessThan((await box(navInbox(page))).y);
      await expect(page.locator("nav.rail").getByRole("group", { name: "Across media" })).toHaveCount(1);
    }
  } else if (width < 1280) {
    // The 64px icon rail keeps its bare rule: no room for the words; the group is named for screen readers.
    await expect(page.locator("nav.side").getByRole("group", { name: "Across media" })).toHaveCount(1);
    await expect(page.locator("nav.side .side-head").filter({ hasText: "Across media" })).toBeHidden();
  } else {
    await expect(page.locator("nav.side .side-head").filter({ hasText: "Across media" })).toBeVisible();
  }
  await expectNoAxeViolations(page, AXE, nav);
  await expectNoHorizontalScroll(page);
  // The label's own contrast, as a ratio against the colour behind it (4.5:1), in this theme and the other (AC-4).
  expect((await contrastFailures(page)).filter((line) => /\.(tabhead|rail-across)\b|Across media/.test(line))).toEqual([]);
  await screenshot(page, info, "progress-across-media");
});

test("the books and comics dashboards' rollups link to Progress with the chip chosen (AC-5)", ONCE, async ({ page }) => {
  await page.goto("/books");
  const books = page.locator('[data-slot="rollup"] a[href="/progress?medium=books"]');
  await expect(books).toHaveText(/In the middle of · Completed/);
  // Grey, as Coming out's line is, never a state colour.
  await expect(books).toHaveCSS("color", await tokenColour(page, "--muted"));
  await books.click();
  await expect(page).toHaveURL(/\/progress\?medium=books$/);
  await expect(chips(page).getByRole("link", { name: "Books", exact: true })).toHaveAttribute("aria-current", "true");

  await page.goto("/comics");
  const comics = page.locator('main a[href="/progress?medium=comics"]');
  await expect(comics).toHaveText(/In the middle of · Completed/);
  await expect(comics).toHaveCSS("color", await tokenColour(page, "--muted"));
  await comics.click();
  await expect(page).toHaveURL(/\/progress\?medium=comics$/);
  await expect(chips(page).getByRole("link", { name: "Comics", exact: true })).toHaveAttribute("aria-current", "true");
  await expect(item(page, RUN.name)).toHaveCount(1);
});

test("the tablist and the chips work by keyboard, each with a name (AC-6)", ONCE, async ({ page }) => {
  await open(page);
  const middle = tablist(page).getByRole("tab", { name: /^In the middle of/ });
  const completed = tablist(page).getByRole("tab", { name: /^Completed/ });
  await middle.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/\/progress\?tab=completed$/);
  await expect(completed).toBeFocused();
  await expect(completed).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Home");
  await expect(page).toHaveURL(/\/progress$/);
  await expect(middle).toBeFocused();
  await page.keyboard.press("End");
  await expect(completed).toBeFocused();
  // The panel is named for its tab, and only the selected tab has one.
  await expect(main(page).getByRole("tabpanel")).toHaveAccessibleName(/^Completed/);

  // A chip is a link reached by Tab and opened with Enter.
  const books = chips(page).getByRole("link", { name: "Books", exact: true });
  await books.focus();
  await expect(books).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/progress\?tab=completed&medium=books$/);
  await expect(chips(page).getByRole("link", { name: "Books", exact: true })).toHaveAttribute("aria-current", "true");
});

test("each tab's count is the rows it draws under the chip (AC-2)", ONCE, async ({ page }) => {
  await open(page, "?medium=comics");
  const rows = await page.locator(".prog-rows[aria-label='In the middle of'] .prog-item").count();
  await expect(tablist(page).getByRole("tab", { name: /^In the middle of/ }).locator(".n")).toHaveText(String(rows));
  await tablist(page).getByRole("tab", { name: /^Completed/ }).click();
  await expect(page).toHaveURL(/tab=completed/);
  await expect(item(page, RUN_DONE.name)).toBeVisible();
  const completed = await page.locator(".prog-rows[aria-label='Completed'] .prog-item").count();
  await expect(tablist(page).getByRole("tab", { name: /^Completed/ }).locator(".n")).toHaveText(String(completed));
});

test("the floor on In the middle of, On hold and Waiting open: axe, contrast, 24px targets, nothing red, no sideways scroll; screenshots (AC-1, AC-6; TASK-252 AC-1, AC-4)", FLOOR, async ({ page }, info) => {
  await open(page);
  // Both groups open first: one floor pass then covers everything the closed page draws, plus the open buttons and
  // their rows (the waiting row's grey state line among them), without a second contrast pass (D-161's budget).
  await page.getByRole("button", { name: /^On hold/ }).click();
  await expect(item(page, HOLD.name)).toBeVisible();
  // Collapsed, then opened by keyboard, at every floor width (the Check's 1280 among them).
  const wait = page.getByRole("button", { name: /^Waiting for the next one/ });
  await expect(wait).toHaveAttribute("aria-expanded", "false");
  await wait.focus();
  await page.keyboard.press("Enter");
  await expect(wait).toHaveAttribute("aria-expanded", "true");
  await expect(item(page, WAIT.name)).toBeVisible();
  await floor(page);
  await screenshot(page, info, "progress-middle");
});

test("the floor on Completed; screenshots (AC-4, AC-6)", ONCE, async ({ page }, info) => {
  await open(page, "?tab=completed");
  await expect(item(page, DONE.name)).toBeVisible();
  await floor(page);
  await screenshot(page, info, "progress-completed");
});

test("the floor on the Watch chip, In the middle of and Completed: axe, contrast, 24px targets, nothing red, no sideways scroll; screenshots (TASK-199 AC-5)", FLOOR, async ({ page }, info) => {
  await open(page, "?medium=watch");
  await expect(item(page, W.mid.name)).toBeVisible();
  await expect(item(page, W.frMid.name)).toBeVisible();
  // The chip is a real, named link, 24px or more, and the four chips fit their row at this width or scroll inside it.
  const chip = chips(page).getByRole("link", { name: "Watch", exact: true });
  expect((await chip.boundingBox())!.height).toBeGreaterThanOrEqual(24);
  const wait = page.getByRole("button", { name: /^Waiting for the next one/ });
  await wait.focus();
  await page.keyboard.press("Enter");
  await expect(item(page, W.wait.name)).toBeVisible();
  await floor(page);
  await screenshot(page, info, "progress-watch-middle");

  await open(page, "?tab=completed&medium=watch");
  await expect(item(page, W.done.name)).toBeVisible();
  await floor(page);
  await screenshot(page, info, "progress-watch-completed");
});

// A state is rendered to static markup and put in place of the loaded page's <main>, so it gets the real CSS, fonts
// and width. An empty state is a feel-pass surface (design § 10): the first runs `@feel`, at every width including 412px;
// the others, drawn by the same component with other copy, run once (D-161's suite-time budget).
const EMPTIES = [
  { name: "the middle", tab: "middle", medium: "all", title: "Nothing in the middle.", action: "Open the Library", href: "/books/list", tags: FEEL },
  { name: "the middle of Comics", tab: "middle", medium: "comics", title: "Nothing in the middle.", action: "Open Runs", href: "/comics/runs", tags: ONCE },
  { name: "Completed", tab: "completed", medium: "all", title: "Nothing completed yet.", action: "Open the Library", href: "/books/list", tags: ONCE },
  { name: "the middle of Watch", tab: "middle", medium: "watch", title: "Nothing in the middle.", action: "Open Watch", href: "/watch", tags: ONCE },
  { name: "Completed on Watch", tab: "completed", medium: "watch", title: "Nothing completed yet.", action: "Open Watch", href: "/watch", tags: ONCE },
] as const;
for (const e of EMPTIES) {
  test(`the empty state of ${e.name}: calm, one action, ${e.action}; the floor; screenshots (AC-6)`, e.tags, async ({ page }, info) => {
    await open(page);
    // The shared database always holds rows, so the empty state's own markup stands in for the loaded <main>.
    await swapMain(page, renderToStaticMarkup(createElement("main", { className: "progress-page" },
      createElement("div", { className: "series-head" }, createElement("h1", null, "Progress")),
      createElement(ProgressEmpty, { tab: e.tab, medium: e.medium }))));
    const slate = page.locator(".slate");
    await expect(slate).toContainText(e.title);
    await expect(slate.getByRole("link")).toHaveCount(1);
    await expect(slate.getByRole("link", { name: e.action })).toHaveAttribute("href", e.href);
    await floor(page);
    await screenshot(page, info, `progress-empty-${e.tab}-${e.medium}`);
  });
}

test("the error state: a neutral line and a real Try again; the floor; screenshots (AC-6)", ONCE, async ({ page }, info) => {
  await open(page);
  await swapMain(page, renderToStaticMarkup(ProgressError({ error: new Error("boom"), retry: () => {} })));
  await expect(main(page).getByRole("alert")).toHaveText("× Couldn't load your progress.");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await floor(page);
  await screenshot(page, info, "progress-error");
});

test("the loading skeleton's row is the loaded row's size, within 2px (AC-6)", FLOOR, async ({ page }, info) => {
  await open(page);
  const loaded = (await item(page, RUN.name).boundingBox())!;
  const shelf = (await item(page, SHELF.name).boundingBox())!;
  await swapMain(page, renderToStaticMarkup(createElement(ProgressLoading)));
  const sk = (await page.locator(".prog-item").first().boundingBox())!;
  // A run and a shelf each have a name line, the meter and one Next line: the skeleton's size. (PART's longer
  // kind, *Series · 1 subseries*, wraps beneath its name in the nested column at the narrowest widths.)
  expect(Math.abs(loaded.height - shelf.height), "loaded rows differ").toBeLessThanOrEqual(2);
  expect(Math.abs(sk.height - loaded.height), `skeleton ${sk.height}px, loaded ${loaded.height}px`).toBeLessThanOrEqual(2);
  await screenshot(page, info, "progress-loading");
});

// Task 5.47 (TASK-258, D-227 (2)): the *Sort* dropdown. The fixtures' roots in the middle run the same way by date
// and by name, so this test adds one more, oldest read and first by name, and takes it away after.
const AARD = { id: "e2e-pg-aard", name: "E2E Pg Aardvark" };
test("Sort names Recently read first; Name reorders the rows and puts sort=name in the URL; the default puts them back; by keyboard; the floor (5.47 AC-1, AC-4)",
  { tag: ["@at-w390-light", "@at-w1280-light"] }, async ({ page }, info) => {
    await withSql(async (sql) => {
      await sql`INSERT INTO book_series (id, name, author_id) VALUES (${AARD.id}, ${AARD.name}, ${AUTHOR.id})`;
      for (const n of [1, 2]) {
        await sql`INSERT INTO books (id, title, author_id, series_id, series_position)
                  VALUES (${`${AARD.id}-${n}`}, ${title("aard", n)}, ${AUTHOR.id}, ${AARD.id}, ${n})`;
      }
      await read(sql, `${AARD.id}-1`, "2025-12-01");
      await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${E2E_USER}, ${AARD.id}, 'reading')`;
    });
    try {
      const ours = [AARD.name, RUN.name, SHELF.name, UNI.name];
      /** The fixtures' roots in the middle, in the order the page draws them (the database holds real rows too). */
      const order = async () => (await main(page).locator('.prog-rows[aria-label="In the middle of"] > li > .prog-item .prog-name')
        .allTextContents()).filter((n) => ours.includes(n));
      await open(page);
      const sort = main(page).getByRole("group", { name: "Order" }).getByRole("button");
      await expect(sort).toHaveText("Sort: Recently read");
      await expect(sort).toHaveAccessibleName("Sort: Recently read, most recent first");
      if ((page.viewportSize()?.width ?? 0) < 768) expect((await sort.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await order()).toEqual([RUN.name, SHELF.name, UNI.name, AARD.name]);

      // Opened by keyboard, the list's default first, focus on the sort now chosen; the floor with it open.
      await hydrated(sort);
      await sort.focus();
      await page.keyboard.press("Enter");
      const menu = main(page).getByRole("group", { name: "Sort" });
      await expect(menu.getByRole("link").first()).toHaveText("Recently read");
      await expect(menu.getByRole("link", { name: "Recently read" })).toBeFocused();
      await floor(page);
      await screenshot(page, info, "progress-sort-open");
      await page.keyboard.press("ArrowDown");
      await expect(menu.getByRole("link", { name: "Name" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/[?&]sort=name(&|$)/);
      await expect(sort).toHaveAccessibleName("Sort: Name, A to Z");
      expect(await order()).toEqual([AARD.name, RUN.name, SHELF.name, UNI.name]);

      // The medium chip keeps the order.
      await expect(chips(page).getByRole("link", { name: "Books" })).toHaveAttribute("href", "/progress?medium=books&sort=name");

      await sort.click();
      await menu.getByRole("link", { name: "Recently read" }).click();
      await expect(page).toHaveURL(/\/progress\?sort=recent$/);
      await expect(sort).toHaveText("Sort: Recently read");
      expect(await order()).toEqual([RUN.name, SHELF.name, UNI.name, AARD.name]);
    } finally {
      await withSql(async (sql) => {
        await sql`DELETE FROM book_status WHERE book_id LIKE ${`${AARD.id}-%`}`;
        await sql`DELETE FROM books WHERE id LIKE ${`${AARD.id}-%`}`;
        await sql`DELETE FROM book_series WHERE id = ${AARD.id}`;
      });
    }
  });

// Task 6.100 (SA-54): a choice in *Sort* is a link, and focus stays on the chip that opened the menu.
test("6.100: a choice in Sort leaves focus on Sort, with a ring only by keyboard", ONCE, async ({ page }) => {
  test.setTimeout(180_000);
  const sort = main(page).getByRole("group", { name: "Order" }).getByRole("button");
  const ring = () => sort.evaluate((el) => el.matches(":focus-visible"));
  for (const [width, height] of [[360, 780], [390, 844], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await open(page);
    await hydrated(sort);
    await sort.focus();
    await page.keyboard.press("Enter");
    // End is the list's last choice: the default sort's other direction.
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/[?&]dir=asc(&|$)/);
    await expect(sort).not.toHaveAccessibleName("Sort: Recently read, most recent first");
    await expect(sort, `${width}px by keyboard`).toBeFocused();
    expect(await ring(), `${width}px by keyboard`).toBe(true);
    if (width !== 360) {
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await expectNoAxeViolations(page, AXE);
        expect(await contrastFailures(page), `${width}px ${colorScheme}`).toEqual([]);
      }
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    }

    await open(page);
    await hydrated(sort);
    await sort.click();
    await main(page).getByRole("group", { name: "Sort" }).getByRole("link", { name: "Name" }).click();
    await expect(page).toHaveURL(/[?&]sort=name(&|$)/);
    await expect(sort).toHaveAccessibleName("Sort: Name, A to Z");
    await expect(sort, `${width}px by mouse`).toBeFocused();
    expect(await ring(), `${width}px by mouse`).toBe(false);
  }
});
