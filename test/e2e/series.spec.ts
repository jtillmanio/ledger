// @area: books
// Task 5.9, 1 of 2 (TASK-101; D-26, D-90, R1-06): the Series list in a real browser, on the TEST database. A
// row reads `read / total`, its meter fills with --ready, and it names the lowest-position unread book; a
// complete series names none; one with more read than its stated total reads `4 / 3` with a full meter.
// The rows come in progress first, then not started, then complete. Series is current in the tab row, the
// rail and the sidebar. The UX floor: axe, contrast, 24px targets, no sideways scroll, nothing red, the
// empty and error states in place, the loading skeleton at the loaded size, screenshots.
//
// Task 5.9, 3 of 3 (TASK-125; F-38, D-134): a series name in a Library row is a link named by the series to its
// page (the author's to theirs), and so is the book page's Series fact; the Library still meets the floor with
// them. The dashboard's *where the book sits* links are test/e2e/books-dashboard.spec.ts's.
//
// Task 5.9, 2 of 3 (TASK-102; F-38, D-117, D-118, D-127): each row's name links to the series' own page,
// /books/series/<id>, which lists only that series' books in order with their status, marks the next unread,
// draws a grey gap row for each position the series states and the library lacks (its *Add* opens Add books with
// the series' name), and places 2.2c's follow control (a write saves at once, survives a reload, and its Undo
// puts the prior state back; *Not following* is a stored off that series_progress reads as NULL). A series with no
// live books is an empty slate; an unknown id is the not-found page. The same floor, at every width.
//
// Task 5.9b, 3 of 3 (TASK-142; F-38): a gap row's *Add* for #3 opens Add books on By hand with the series named and
// `3` in *#*, focus in the first empty field; saving adds the book at #3 and the page's gap row is gone. Add books
// with no new parameter, or `?q=` alone, opens on Search as before. The form meets the floor as it opens.
//
// Task 5.9c (TASK-161; F-38): the page opens on *Started* (a book read, in hand or DNF, or a follow of Tracking or
// Reading), with *All* a tap away (`?show=`, real links with their counts and `aria-current`); any other value is
// *Started*; with none started a slate names *All*; the Library's *All series* line is gone.
//
// Task 5.63, 2 of 2 (TASK-305; F-65, D-253): *Finish this series* on the page and from a planning row's ⋯: the Check's
// six books, the line moved by keyboard, the accept and its Undo without a reload, and the sheet at every width. The
// words and states are test/finish-series-screen.test.tsx's, the split and the write test/finish-series.test.ts'.
//
// The series and books are made here, under E2E ids no other spec uses, and removed after the last test.
// The database holds real series too, so rows are found by name, never by index on the whole list.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import SeriesDetailError from "../../src/app/books/series/[id]/error";
import SeriesDetailLoading from "../../src/app/books/series/[id]/loading";
import SeriesError from "../../src/app/books/series/error";
import SeriesList from "../../src/components/SeriesList";
import SeriesLoading from "../../src/app/books/series/loading";
import { testSql, type TestSql } from "../db";
import {
  FEEL, FLOOR, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, tokenColour,
} from "./helpers";

const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "list", "listitem", "landmark-unique",
  "duplicate-id-aria", "target-size", "heading-order", "label", "aria-required-children", "aria-required-parent",
];

const AUTHOR = { id: "e2e-se-author", name: "E2E Se Author" };
type Book = { id: string; title: string; pos: number; status: "read" | "reading" | "to_read" | null; deleted?: boolean };
const book = (series: string, n: number, status: Book["status"]): Book =>
  ({ id: `e2e-se-${series}-${n}`, title: `E2E Se ${series} Book ${n}`, pos: n, status });
// 3 of 5 stated, the next one the 4th; nothing read of 2 listed (no stated total); every book read; 4 read of a stated 3.
const PART = { id: "e2e-se-part", name: "E2E Se Part", total: 5 as number | null,
  books: [book("part", 1, "read"), book("part", 2, "read"), book("part", 3, "read"), book("part", 4, "to_read"), book("part", 5, null)] };
const NONE = { id: "e2e-se-none", name: "E2E Se None", total: null, books: [book("none", 1, "to_read"), book("none", 2, null)] };
const DONE = { id: "e2e-se-done", name: "E2E Se Done", total: null, books: [book("done", 1, "read"), book("done", 2, "read")] };
const OVER = { id: "e2e-se-over", name: "E2E Se Over", total: 3 as number | null,
  books: [book("over", 1, "read"), book("over", 2, "read"), book("over", 3, "read"), book("over", 4, "read")] };
const SERIES = [PART, NONE, DONE, OVER];

// The series' own page (TASK-102), under names the list's order test (E2E Se) doesn't see.
const pbook = (series: string, n: number, status: Book["status"], deleted = false): Book =>
  ({ id: `e2e-sp-${series}-${n}`, title: `E2E Sp ${series} Book ${n}`, pos: n, status, deleted });
// Positions 1 (read), 2 (reading) and 4 (no status) of a stated 4: #3 is a gap and #4 the next unread (#2 is in hand).
const GAP = { id: "e2e-sp-gap", name: "E2E Sp Gap", total: 4 as number | null,
  books: [pbook("gap", 1, "read"), pbook("gap", 2, "reading"), pbook("gap", 4, null)] };
// No stated total: positions 1 and 4 draw no gap rows.
const OPEN = { id: "e2e-sp-open", name: "E2E Sp Open", total: null,
  books: [pbook("open", 1, "to_read"), pbook("open", 4, null)] };
// A removed book: its position (2) is a gap and it is on no count.
const SOFT = { id: "e2e-sp-soft", name: "E2E Sp Soft", total: 3 as number | null,
  books: [pbook("soft", 1, "read"), pbook("soft", 2, "read", true), pbook("soft", 3, null)] };
// A stated total and no book at all: the empty state, no gap rows.
const EMPTY = { id: "e2e-sp-empty", name: "E2E Sp Empty", total: 2 as number | null, books: [] as Book[] };
// 1 of 3 read: part-read, so the middle choice reads On hold. The follow tests write to it.
const FOLLOW = { id: "e2e-sp-follow", name: "E2E Sp Follow", total: 3 as number | null,
  books: [pbook("follow", 1, "read"), pbook("follow", 2, null), pbook("follow", 3, null)] };
// A gap row's *Add* writes a book (TASK-142), so it has a series of its own: GAP's tests only read.
const FILL = { id: "e2e-sp-fill", name: "E2E Sp Fill", total: 4 as number | null,
  books: [pbook("fill", 1, "read"), pbook("fill", 2, "reading"), pbook("fill", 4, null)] };
// The Started cut (task 5.9c, TASK-161): one with a read book, one followed Tracking with none read, and one with
// only To-read books. `e2e-sc-*`, so the older tests' order check (E2E Se) never sees them.
const sbook = (series: string, n: number, status: Book["status"]): Book =>
  ({ id: `e2e-sc-${series}-${n}`, title: `E2E Sc ${series} Book ${n}`, pos: n, status });
const SCREAD = { id: "e2e-sc-read", name: "E2E Sc Read", total: 2 as number | null, books: [sbook("read", 1, "read"), sbook("read", 2, null)] };
const SCTRACK = { id: "e2e-sc-track", name: "E2E Sc Track", total: 2 as number | null, books: [sbook("track", 1, null), sbook("track", 2, null)] };
const SCTODO = { id: "e2e-sc-todo", name: "E2E Sc Todo", total: 2 as number | null, books: [sbook("todo", 1, "to_read"), sbook("todo", 2, "to_read")] };
const CUT = [SCREAD, SCTRACK, SCTODO];
// Two series with one name and no books (task 5.19): neither is on the list, and an add that names them can't tell which.
const TWINS = ["e2e-sp-twin", "e2e-sp-twin-x"].map((id) => ({ id, name: "E2E Sp Twin", total: 4 as number | null, books: [] as Book[] }));
const PAGES = [GAP, OPEN, SOFT, EMPTY, FOLLOW, FILL, ...TWINS];
const ALL = [...SERIES, ...PAGES, ...CUT];
const IDS = ALL.flatMap((s) => s.books.map((b) => b.id));

async function withSql<T>(work: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

const clean = () => withSql(async (sql) => {
  // The books a gap row's Add made (TASK-142) are in these series under ids the add chose; the reread test's
  // series (task 5.50) are made by the test itself, one per project. Their reads go with the books (CASCADE).
  const seriesIds = [...ALL.map((s) => s.id), ...REREAD_PROJECTS.map((p) => rereadSeries(p).id)];
  await sql`DELETE FROM book_status WHERE book_id = ANY(${IDS}::text[])
    OR book_id IN (SELECT id FROM books WHERE series_id = ANY(${seriesIds}::text[]))`;
  await sql`DELETE FROM books WHERE id = ANY(${IDS}::text[]) OR series_id = ANY(${seriesIds}::text[])`;
  // Follows go with their series (ON DELETE CASCADE).
  await sql`DELETE FROM book_series WHERE id = ANY(${seriesIds}::text[])`;
  await sql`DELETE FROM books WHERE id LIKE 'e2e-fs-%'`;
  await sql`DELETE FROM book_series WHERE id LIKE 'e2e-fs-%'`;
  await sql`DELETE FROM authors WHERE id = ${AUTHOR.id}`;
});

test.beforeAll(async () => {
  await clean();
  await withSql(async (sql) => {
    await sql`INSERT INTO authors (id, name) VALUES (${AUTHOR.id}, ${AUTHOR.name})`;
    for (const s of ALL) {
      await sql`INSERT INTO book_series (id, name, author_id, total_books) VALUES (${s.id}, ${s.name}, ${AUTHOR.id}, ${s.total})`;
      for (const b of s.books) {
        await sql`INSERT INTO books (id, title, author_id, series_id, series_position, deleted_at)
                  VALUES (${b.id}, ${b.title}, ${AUTHOR.id}, ${s.id}, ${b.pos}, ${b.deleted ? new Date() : null})`;
        if (b.status) await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${b.id}, ${b.status})`;
      }
    }
    await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${E2E_USER}, ${SCTRACK.id}, 'tracking')`;
  });
});
test.afterAll(clean);

const rows = (page: Page) => page.locator(".series-rows > li");
const rowOf = (page: Page, name: string) => rows(page).filter({ has: page.locator(".rt", { hasText: new RegExp(`^${name}$`) }) });

/** The list, on *Started* (the page's own address) or on *All* (`?show=all`; NONE is not started, so its tests open this). */
async function open(page: Page, all = false) {
  await page.goto(all ? "/books/series?show=all" : "/books/series");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Series");
  await expect(rowOf(page, PART.name)).toHaveCount(1);
}

/**
 * Puts a state's static markup in place of the loaded page's <main>, so it gets the real CSS, fonts and width.
 * Swapped before hydration, the markup no longer matches and React regenerates the page over it.
 */
async function swapMain(page: Page, markup: string) {
  await hydrated(rows(page).first());
  await page.evaluate((m) => { document.querySelector("main")!.outerHTML = m; }, markup);
}

async function floor(page: Page, { refused = null as string | null } = {}) {
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  // Nothing in the page's main resolves to --danger: a series is no error. The field `refused` names may be red, and nothing else.
  const danger = await tokenColour(page, "--danger");
  const red = await page.locator("main").evaluate((main, [d, field]) => [...main.querySelectorAll("*")].filter((el) => {
    if (field && el.closest(field)) return false;
    const s = getComputedStyle(el);
    return [s.color, s.backgroundColor, s.borderTopColor].includes(d!);
  }).map((el) => el.outerHTML.slice(0, 80)), [danger, refused]);
  expect(red).toEqual([]);
  // Every control a real, named button or link, at least 24px.
  const small = await page.locator("main").evaluate((main) => [...main.querySelectorAll("a[href], button, input, textarea")]
    .filter((el) => {
      const r = el.getBoundingClientRect();
      return (r.width !== 0 || r.height !== 0) && (r.width < 24 || r.height < 24);
    }).map((el) => el.outerHTML.slice(0, 80)));
  expect(small).toEqual([]);
}

test("a part-read series reads 3 / 5, its meter filled with --ready, and names the lowest-position unread book (AC-1)", FLOOR, async ({ page }) => {
  await open(page);
  const part = rowOf(page, PART.name);
  await expect(part.locator(".rm")).toHaveText("3 / 5");
  await expect(part.locator(".rs").first()).toHaveText(AUTHOR.name);
  await expect(part.locator(".series-next")).toHaveText(`Next up${PART.books[3].title}#4`);
  const fill = part.locator(".meter i");
  await expect(fill).toHaveCSS("background-color", await tokenColour(page, "--ready"));
  const [bar, track] = [(await fill.boundingBox())!, (await part.locator(".meter").boundingBox())!];
  expect(Math.abs(bar.width / track.width - 0.6)).toBeLessThan(0.02);
  // Its name is the row's one link, to the series' page, and the row ends in a chevron (TASK-102).
  await expect(part.getByRole("link")).toHaveCount(1);
  await expect(part.getByRole("link", { name: PART.name, exact: true })).toHaveAttribute("href", `/books/series/${PART.id}`);
  await expect(part.locator(".chev")).toBeVisible();
});

test("a series with no stated total counts its listed books; a complete one names none (AC-1)", FLOOR, async ({ page }) => {
  await open(page, true);
  const none = rowOf(page, NONE.name);
  await expect(none.locator(".rm")).toHaveText("0 / 2");
  await expect(none.locator(".series-next")).toContainText(NONE.books[0].title);
  const done = rowOf(page, DONE.name);
  await expect(done.locator(".rm")).toHaveText("2 / 2");
  await expect(done.locator(".series-next")).toHaveCount(0);
  await expect(done).toContainText("All read");
});

test("in progress first, then not started, then complete, each by name (AC-2)", FLOOR, async ({ page }) => {
  await open(page, true);
  const names = await rows(page).locator(".rt").allTextContents();
  expect(names.filter((n) => n.startsWith("E2E Se "))).toEqual([PART.name, NONE.name, DONE.name, OVER.name]);
});

test("4 read of a stated 3 reads 4 / 3 and the meter is full, not overflowing (AC-3)", FLOOR, async ({ page }) => {
  await open(page);
  const over = rowOf(page, OVER.name);
  await expect(over.locator(".rm")).toHaveText("4 / 3");
  const [bar, track] = [(await over.locator(".meter i").boundingBox())!, (await over.locator(".meter").boundingBox())!];
  expect(Math.abs(bar.width - track.width)).toBeLessThanOrEqual(1);
  expect(bar.x + bar.width).toBeLessThanOrEqual(track.x + track.width + 1);
});

test("Series is current in the tab row, the rail and the sidebar, whichever this width draws (AC-4)", FLOOR, async ({ page }) => {
  await open(page);
  // The nav's item: the *Series · Universes* row in the page (task 5.11b) carries the same href and `aria-current`.
  const current = page.locator('a[aria-current="page"][href="/books/series"]:not(.list-tabs > a)').filter({ visible: true });
  await expect(current).toHaveCount(1);
  await expect(current).toContainText("Series");
  await expect(page.locator('a[aria-current="page"][href="/books/shelves"]').filter({ visible: true })).toHaveCount(0);
});

test("the floor on the list: axe, contrast, 24px targets, nothing red, no sideways scroll; screenshots (AC-6)", FLOOR, async ({ page }, info) => {
  await open(page);
  await floor(page);
  await screenshot(page, info, "series-list");
});

// A state is rendered to static markup and put in place of the loaded page's <main>, so it gets the real CSS,
// fonts and width. An empty state is a feel-pass surface (design § 10): `@feel` runs it at 412px too, so the
// screenshots cover every `ui.viewports` width.
test("the empty state: No series yet and one action, Add a book, to /books/add; the floor; screenshots (AC-6)", FEEL, async ({ page }, info) => {
  await open(page);
  // The shared database always holds series, so the empty list's own markup stands in for the loaded <main>.
  await swapMain(page, renderToStaticMarkup(createElement(SeriesList, { series: [], show: "started", counts: { started: 0, all: 0, universes: 0 } })));
  const slate = page.locator(".slate");
  await expect(slate).toContainText("No series yet");
  await expect(slate.getByRole("link", { name: "Add a book" })).toHaveAttribute("href", "/books/add");
  await expect(page.getByRole("link", { name: "Add a book" })).toHaveCount(1);
  await floor(page);
  await screenshot(page, info, "series-empty");
});

test("the error state: a neutral line and a real Try again; the floor; screenshots (AC-6)", FEEL, async ({ page }, info) => {
  await open(page);
  await swapMain(page, renderToStaticMarkup(SeriesError({ error: new Error("boom"), retry: () => {} })));
  await expect(page.locator("main").getByRole("alert")).toHaveText("× Couldn't load your series.");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await floor(page);
  await screenshot(page, info, "series-error");
});

// The skeleton's first row is measured against a loaded row of the same lines: Done's (the name and count, the
// author, one *All read* line) is two .rs lines, as the skeleton draws.
test("the loading skeleton's row is the loaded row's size, within 2px (AC-6)", FLOOR, async ({ page }) => {
  await open(page, true);
  const loaded = (await rowOf(page, PART.name).boundingBox())!;
  const done = (await rowOf(page, DONE.name).boundingBox())!;
  const chips = (await page.locator(".series-chips").boundingBox())!;
  const firstRow = (await rows(page).first().boundingBox())!;
  await swapMain(page, renderToStaticMarkup(createElement(SeriesLoading)));
  // The chip row (5.9c) is the loaded height too (44px at phone), and the list sits the same distance beneath
  // it: no jump when the page arrives. Measured from the chips, so the title block above them is not in it.
  const skChips = (await page.locator(".series-chips").boundingBox())!;
  expect(Math.abs(skChips.height - chips.height), `skeleton chips ${skChips.height}px, loaded ${chips.height}px`).toBeLessThanOrEqual(2);
  const sk = (await page.locator(".series-rows > li").first().boundingBox())!;
  expect(Math.abs((sk.y - skChips.y) - (firstRow.y - chips.y)),
    `list ${sk.y - skChips.y}px under the chips, loaded ${firstRow.y - chips.y}px`).toBeLessThanOrEqual(2);
  // Part and Done each have a name line, an author line and one more line (Next up / All read): the skeleton's size.
  expect(Math.abs(loaded.height - done.height), "loaded rows differ").toBeLessThanOrEqual(2);
  expect(Math.abs(sk.height - done.height), `skeleton ${sk.height}px, loaded ${done.height}px`).toBeLessThanOrEqual(2);
  expect(Math.abs(sk.width - done.width), "width").toBeLessThanOrEqual(2);
});

// ---------------------------------------------------------------------------------------------------------
// A series' own page (TASK-102)

const ONCE = { tag: "@at-w390-light" };
const href = (id: string) => `/books/series/${id}`;
const bookRows = (page: Page) => page.locator(".sp-rows > li");
const spFollow = () => withSql((sql) => sql<{ state: string }[]>`SELECT state FROM series_follows WHERE series_id = ${FOLLOW.id}`.then((r) => r[0]?.state));
const spProgress = () => withSql((sql) =>
  sql<{ follow_state: string | null }[]>`SELECT follow_state FROM series_progress WHERE series_id = ${FOLLOW.id} AND user_id = ${E2E_USER}`.then((r) => r[0].follow_state));

async function openPage(page: Page, s: { id: string; name: string }) {
  await page.goto(href(s.id));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(s.name);
}

test("a list row's name opens the series' page, which shows only that series' books (AC-1)", ONCE, async ({ page }) => {
  await open(page);
  await rowOf(page, GAP.name).getByRole("link", { name: GAP.name, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${href(GAP.id)}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(GAP.name);
  await expect(page).toHaveTitle(`${GAP.name} · Ledger`); // a tap sets it too (6.93)
  await expect(page.getByRole("link", { name: "‹ Series" })).toHaveAttribute("href", "/books/series");
  // Only this series' three books (and its one gap row): none of another series' titles.
  const titles = await bookRows(page).locator(".book-link").allTextContents();
  expect(titles).toEqual(GAP.books.map((b) => b.title));
  await expect(page.locator(".sp-rows")).toHaveAccessibleName(`Books in ${GAP.name}`);
  await expect(page.getByText(PART.books[0].title)).toHaveCount(0);
});

test("positions 1, 2 and 4 of 4 list #1, #2, a grey gap row for #3 and #4, each with its status, and mark #4 next unread (AC-1, AC-2)", ONCE, async ({ page }) => {
  await openPage(page, GAP);
  const rows = bookRows(page);
  await expect(rows).toHaveCount(4);
  await expect(rows.locator(".sp-pos")).toHaveText(["#1", "#2", "#3", "#4"]);
  await expect(rows.nth(0)).toContainText(GAP.books[0].title);
  await expect(rows.nth(0).locator(".sp-status")).toContainText("✓ Read");
  await expect(rows.nth(1)).toContainText(GAP.books[1].title);
  await expect(rows.nth(1).locator(".sp-status")).toContainText("◐ Reading");
  await expect(rows.nth(2)).toHaveClass(/sp-gap/);
  await expect(rows.nth(2)).toContainText("#3 not in your library");
  await expect(rows.nth(3)).toContainText(GAP.books[2].title);
  await expect(rows.nth(3).locator(".sp-status")).toContainText("Not on your list");
  // #2 is in hand, not unread: the marker names #4, and only #4.
  await expect(page.locator(".sp-tag")).toHaveText("Next up");
  await expect(rows.nth(3).locator(".sp-tag")).toHaveText("Next up");
  await expect(page.locator(".sp-side .mono").first()).toHaveText("1 / 4");
  // A book's title opens its sheet.
  await expect(rows.nth(0).getByRole("link", { name: GAP.books[0].title })).toHaveAttribute("href", `/book/${GAP.books[0].id}`);
});

test("the gap row is grey, never green or red, and its Add is a named link of 24px or more (AC-1, AC-6)", ONCE, async ({ page }) => {
  await openPage(page, GAP);
  const gap = page.locator(".sp-gap");
  await expect(gap).toHaveCount(1);
  await expect(gap.locator(".rt")).toHaveCSS("color", await tokenColour(page, "--faint"));
  const [ready, danger] = [await tokenColour(page, "--ready"), await tokenColour(page, "--danger")];
  const used = await gap.evaluate((li) => [li, ...li.querySelectorAll("*")].flatMap((el) => {
    const s = getComputedStyle(el);
    return [s.color, s.backgroundColor, s.borderTopColor];
  }));
  expect(used).not.toContain(ready);
  expect(used).not.toContain(danger);
  const add = gap.getByRole("link", { name: `Add #3 of ${GAP.name}` });
  await expect(add).toHaveText("Add");
  const box = (await add.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(24);
});

// A gap row's Add opens By hand with the series and the gap's number filled (TASK-142, AC-3). The three-width,
// two-theme floor runs on the form as it opens (AC-5).
const byHandSeg = (page: Page) => page.locator(".seg").getByRole("button", { name: "By hand", exact: true });

async function addFromGap(page: Page, s: { id: string; name: string }) {
  await openPage(page, s);
  const add = page.locator(".sp-gap").getByRole("link", { name: `Add #3 of ${s.name}` });
  await hydrated(add);
  await add.click();
  await expect(page).toHaveURL(new RegExp(`/books/add\\?series=${s.name.replace(/ /g, "(%20|\\+)")}&n=3&id=${s.id}$`));
}

test("Add on the gap row opens By hand with the series named and 3 in #, focus in Title (AC-3, AC-4)", ONCE, async ({ page }) => {
  await addFromGap(page, GAP);
  await expect(byHandSeg(page)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".seg").getByRole("button", { name: "Search", exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#hand-series")).toHaveValue(GAP.name);
  await expect(page.locator("#hand-position")).toHaveValue("3");
  await expect(page.locator("#hand-title")).toHaveValue("");
  // The first field with nothing in it: Title, then Author after it.
  await expect(page.locator("#hand-title")).toBeFocused();
  // Nothing else of the form is filled from the gap (out of scope: author, universe, title).
  await expect(page.locator("#hand-author")).toHaveValue("");
});

test("Add books with no new parameter opens on Search, empty; ?q= alone holds the text (AC-4)", ONCE, async ({ page }) => {
  await page.goto("/books/add");
  await expect(page.locator(".seg").getByRole("button", { name: "Search", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#book-q")).toHaveValue("");
  await page.goto("/books/add?q=Dark%20Tower");
  await expect(page.locator("#book-q")).toHaveValue("Dark Tower");
  await expect(page.locator("#hand-series")).toHaveValue("");
});

test("saving from a gap adds the book at #3 in that series, and the series page's gap row is gone (AC-3)", ONCE, async ({ page }) => {
  await addFromGap(page, FILL);
  await expect(page.locator("#hand-title")).toBeFocused();
  await page.locator("#hand-title").fill("E2E Sp Fill Book 3");
  await page.locator("#hand-author").fill(AUTHOR.name);
  await page.getByRole("button", { name: "Add to Someday", exact: true }).click();
  await expect(page.locator(".toast-label")).toHaveText("Added to Someday");
  const [added] = await withSql((sql) => sql<{ title: string; series_id: string; series_position: number }[]>`
    SELECT title, series_id, series_position::float AS series_position FROM books
    WHERE series_id = ${FILL.id} AND title = 'E2E Sp Fill Book 3' AND deleted_at IS NULL`);
  expect(added).toEqual({ title: "E2E Sp Fill Book 3", series_id: FILL.id, series_position: 3 });
  await page.goto(href(FILL.id));
  await expect(bookRows(page)).toHaveCount(4);
  await expect(page.locator(".sp-gap")).toHaveCount(0);
  await expect(bookRows(page).locator(".sp-pos")).toHaveText(["#1", "#2", "#3", "#4"]);
  await expect(bookRows(page).nth(2)).toContainText("E2E Sp Fill Book 3");
});

test("By hand opened from a gap meets the floor: axe, contrast, 24px targets, no sideways scroll; screenshots (AC-5)", FLOOR, async ({ page }, info) => {
  await addFromGap(page, GAP);
  await expect(page.locator("#hand-title")).toBeFocused();
  await floor(page);
  await screenshot(page, info, "by-hand-from-gap");
});

test("two series with one name refuse a typed one under Series, focus there, everything typed kept; the floor, 44px on the phone; screenshots (5.19 AC-6)", FLOOR, async ({ page }, info) => {
  await page.goto(`/books/add?series=${encodeURIComponent(TWINS[0].name)}&n=3`);
  await hydrated(page.locator("#hand-title"));
  await page.locator("#hand-title").fill("E2E Sp Twin Book 3");
  // Both series are this author's, so the author doesn't say which either.
  await page.locator("#hand-author").fill(AUTHOR.name);
  await page.getByRole("button", { name: "Add to Someday", exact: true }).click();
  const series = page.locator("#hand-series");
  await expect(page.locator("#hand-series-err")).toContainText("You have 2 series called E2E Sp Twin");
  await expect(series).toBeFocused();
  await expect(series).toHaveAttribute("aria-invalid", "true");
  await expect(series).toHaveAccessibleDescription(/2 series called E2E Sp Twin/);
  for (const [field, value] of [["title", "E2E Sp Twin Book 3"], ["author", AUTHOR.name], ["series", TWINS[0].name], ["position", "3"]]) {
    await expect(page.locator(`#hand-${field}`)).toHaveValue(value);
  }
  if ((page.viewportSize()?.width ?? 0) < 768) {
    for (const control of [series, page.getByRole("button", { name: "Add to Someday", exact: true })]) {
      expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
  }
  // The whole reason is on screen, clear of the button bar that sticks to the bottom.
  const bar = page.locator(".byhand .add-bar");
  await expect.poll(async () => {
    const [reason, buttons] = [(await page.locator("#hand-series-err").boundingBox())!, (await bar.boundingBox())!];
    return reason.y + reason.height <= buttons.y && (await series.boundingBox())!.y >= 0;
  }).toBe(true);
  await floor(page, { refused: ".hf-series" });
  await screenshot(page, info, "by-hand-two-series");
  const made = await withSql((sql) => sql`SELECT id FROM books WHERE title = 'E2E Sp Twin Book 3'`);
  expect(made).toHaveLength(0);
});

test("a link's id says which of two series with one name the book joins (5.19 AC-1)", ONCE, async ({ page }) => {
  const [first, second] = TWINS;
  await page.goto(`/books/add?series=${encodeURIComponent(second.name)}&n=3&id=${second.id}`);
  await hydrated(page.locator("#hand-title"));
  await page.locator("#hand-title").fill("E2E Sp Twin By Link");
  await page.locator("#hand-author").fill(AUTHOR.name);
  await page.getByRole("button", { name: "Add to Someday", exact: true }).click();
  await expect(page.locator(".toast-label")).toHaveText("Added to Someday");
  const rows = await withSql((sql) => sql<{ series_id: string; pos: number }[]>`
    SELECT series_id, series_position::float AS pos FROM books WHERE series_id = ANY(${[first.id, second.id]}::text[])`);
  expect([...rows]).toEqual([{ series_id: second.id, pos: 3 }]);
});

test("a series with no stated total draws no gap rows, however its positions run (AC-3)", ONCE, async ({ page }) => {
  await openPage(page, OPEN);
  await expect(bookRows(page)).toHaveCount(2);
  await expect(page.locator(".sp-gap")).toHaveCount(0);
  await expect(bookRows(page).locator(".sp-pos")).toHaveText(["#1", "#4"]);
});

test("a removed book is absent and its position is a gap (AC-3)", ONCE, async ({ page }) => {
  await openPage(page, SOFT);
  await expect(bookRows(page).locator(".sp-pos")).toHaveText(["#1", "#2", "#3"]);
  await expect(bookRows(page).nth(1)).toHaveClass(/sp-gap/);
  await expect(page.getByText(SOFT.books[1].title)).toHaveCount(0);
  // Its read is on no count: 1 of 3.
  await expect(page.locator(".sp-side .mono").first()).toHaveText("1 / 3");
});

// The page streams behind its loading.tsx, so the status is sent before the lookup: the page is the app's not-found page.
test("an unknown series is the not-found page (AC-4)", ONCE, async ({ page }) => {
  await page.goto(href("e2e-sp-nope"));
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  await expect(page.locator(".series-detail")).toHaveCount(0);
});

test("Series is current on a series' page too, whichever nav this width draws (AC-4)", ONCE, async ({ page }) => {
  await openPage(page, GAP);
  await expect(page.locator('a[aria-current="page"][href="/books/series"]').filter({ visible: true })).toHaveCount(1);
});

test("a series with no live books is an empty slate whose one action is Add a book, with no gap rows (AC-6)", FEEL, async ({ page }, info) => {
  await openPage(page, EMPTY);
  const slate = page.locator(".slate");
  await expect(slate).toContainText("No books in this series yet");
  await expect(slate.getByRole("link", { name: "Add a book" })).toHaveAttribute("href", `/books/add?q=${encodeURIComponent(EMPTY.name)}`);
  await expect(page.locator(".sp-gap")).toHaveCount(0);
  await expect(page.locator(".sp-rows")).toHaveCount(0);
  await floor(page);
  await screenshot(page, info, "series-page-empty");
});

test("the series page meets the floor: axe, contrast, 24px targets, nothing red, no sideways scroll; screenshots (AC-6)", FLOOR, async ({ page }, info) => {
  await openPage(page, GAP);
  await expect(bookRows(page)).toHaveCount(4);
  await floor(page);
  await screenshot(page, info, "series-page");
});

test("the error state is a neutral line, a real Try again and a way back to every series; the floor; screenshots (AC-6)", FEEL, async ({ page }, info) => {
  await openPage(page, GAP);
  await expect(bookRows(page)).toHaveCount(4);
  const markup = renderToStaticMarkup(SeriesDetailError({ error: new Error("boom"), retry: () => {} }));
  await hydrated(bookRows(page).first());
  await page.evaluate((m) => { document.querySelector("main")!.outerHTML = m; }, markup);
  await expect(page.locator("main").getByRole("alert")).toHaveText("× Couldn't load this series.");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByRole("link", { name: "‹ Series" })).toHaveAttribute("href", "/books/series");
  await floor(page);
  await screenshot(page, info, "series-page-error");
});

// The skeleton's rows are measured against a loaded row of the same lines: #4's (the title, the status line).
test("the series page's loading skeleton row is a loaded book row's size, within 2px (AC-6)", FLOOR, async ({ page }) => {
  await openPage(page, GAP);
  await expect(bookRows(page)).toHaveCount(4);
  const loaded = (await bookRows(page).nth(3).boundingBox())!;
  await hydrated(bookRows(page).first());
  await page.evaluate((m) => { document.querySelector("main")!.outerHTML = m; }, renderToStaticMarkup(createElement(SeriesDetailLoading)));
  const sk = (await page.locator(".sp-rows > li").first().boundingBox())!;
  expect(Math.abs(sk.height - loaded.height), `skeleton ${sk.height}px, loaded ${loaded.height}px`).toBeLessThanOrEqual(2);
  expect(Math.abs(sk.width - loaded.width), "width").toBeLessThanOrEqual(2);
});

// --- the follow control (AC-5): FOLLOW is 1 of 3 read, so its middle choice reads On hold.
const group = (page: Page) => page.getByRole("radiogroup", { name: `Following ${FOLLOW.name}` });
const resetFollow = () => withSql((sql) => sql`DELETE FROM series_follows WHERE series_id = ${FOLLOW.id}`);
const choose = async (page: Page, label: string) => {
  await hydrated(group(page).locator("input").first());
  await group(page).getByText(label, { exact: true }).click();
};

test("the follow control is 2.2c's: Reading, On hold on a part-read series, Not following, checked as stored (AC-5)", ONCE, async ({ page }) => {
  await resetFollow();
  await openPage(page, FOLLOW);
  await expect(group(page).locator(".opt")).toHaveText(["Reading", "On hold", "Not following"]);
  await expect(group(page).getByRole("radio", { name: "Not following" })).toBeChecked();
});

test("choosing Reading writes one series_follows row, still checked after a reload; Undo puts the prior state back (AC-5)", ONCE, async ({ page }) => {
  await resetFollow();
  await openPage(page, FOLLOW);
  await choose(page, "Reading");
  await expect.poll(spFollow).toBe("reading");
  await expect(page.locator(".toast .toast-label").last()).toHaveText(`Reading ${FOLLOW.name}`);
  expect(await withSql((sql) => sql`SELECT 1 FROM series_follows WHERE series_id = ${FOLLOW.id}`)).toHaveLength(1);
  await page.reload();
  await expect(group(page).getByRole("radio", { name: "Reading" })).toBeChecked();
  // The toast went with the page: change again for an Undo that is live, Reading to Tracking and back.
  await choose(page, "On hold");
  await expect.poll(spFollow).toBe("tracking");
  await page.locator(".toast").last().getByRole("button", { name: "Undo" }).click();
  await expect.poll(spFollow).toBe("reading");
  await expect(group(page).getByRole("radio", { name: "Reading" })).toBeChecked();
});

test("the Undo of a first follow leaves the series not followed (AC-5)", ONCE, async ({ page }) => {
  await resetFollow();
  await openPage(page, FOLLOW);
  await choose(page, "Reading");
  await expect.poll(spFollow).toBe("reading");
  await page.locator(".toast").last().getByRole("button", { name: "Undo" }).click();
  await expect.poll(spProgress).toBeNull();
  await expect(group(page).getByRole("radio", { name: "Not following" })).toBeChecked();
});

test("Not following stores off and series_progress.follow_state reads NULL; its Undo puts Reading back (AC-5)", ONCE, async ({ page }) => {
  await withSql((sql) => sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${E2E_USER}, ${FOLLOW.id}, 'reading')
                              ON CONFLICT (user_id, series_id) DO UPDATE SET state = 'reading'`);
  await openPage(page, FOLLOW);
  await expect(group(page).getByRole("radio", { name: "Reading" })).toBeChecked();
  expect(await spProgress()).toBe("reading");
  await choose(page, "Not following");
  await expect.poll(spFollow).toBe("off");
  expect(await spProgress()).toBeNull();
  await expect(page.locator(".toast .toast-label").last()).toHaveText(`Not following ${FOLLOW.name}`);
  await page.reload();
  await expect(group(page).getByRole("radio", { name: "Not following" })).toBeChecked();
  // Undo is live only in the page that wrote: go back to Reading, then off again, then Undo that.
  await choose(page, "Reading");
  await expect.poll(spFollow).toBe("reading");
  await choose(page, "Not following");
  await expect.poll(spFollow).toBe("off");
  await page.locator(".toast").last().getByRole("button", { name: "Undo" }).click();
  await expect.poll(spFollow).toBe("reading");
});

test.afterAll(resetFollow);

// ---------------------------------------------------------------------------------------------------------
// Every series name links to its page (TASK-125): a Library row's, and the book page's Series fact.

const libraryRow = async (page: Page, b: Book) => {
  await page.goto(`/books/list?q=${encodeURIComponent(b.title)}`);
  const row = page.locator(".book-row").filter({ has: page.locator(".row-title", { hasText: new RegExp(`^${b.title}$`) }) });
  await expect(row).toHaveCount(1);
  return row;
};

test("a Library row's series name is a link named by the series, to its page; its author links to theirs (AC-1, AC-2, AC-4)", ONCE, async ({ page }) => {
  const row = await libraryRow(page, GAP.books[0]);
  const sub = row.locator(".row-sub");
  await expect(sub).toContainText(`${AUTHOR.name} · ${GAP.name} #1`);
  await expect(sub.getByRole("link", { name: GAP.name, exact: true })).toHaveAttribute("href", href(GAP.id));
  await expect(sub.getByRole("link", { name: AUTHOR.name, exact: true })).toHaveAttribute("href", `/books/authors/${AUTHOR.id}`);
  // The `#1` is outside the link: the link's name is the series' name alone.
  await expect(sub.getByRole("link")).toHaveCount(2);
  await sub.getByRole("link", { name: GAP.name, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${href(GAP.id)}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(GAP.name);
  await expect(bookRows(page).locator(".book-link")).toHaveText(GAP.books.map((b) => b.title));
});

test("the Library with its row links meets the floor: axe, contrast, 24px targets, nothing red; screenshots (AC-1)", FLOOR, async ({ page }, info) => {
  const row = await libraryRow(page, GAP.books[0]);
  // Underlined, so a link in a line of text is told apart by more than colour (axe link-in-text-block).
  await expect(row.locator(".row-sub a").first()).toHaveCSS("text-decoration-line", "underline");
  await floor(page);
  await screenshot(page, info, "library-series-link");
});

test("the book page's Series fact names the series as a link to its page (AC-3)", ONCE, async ({ page }) => {
  await page.goto(`/book/${GAP.books[0].id}`);
  const fact = page.locator(".frow").filter({ has: page.locator(".k", { hasText: /^Series$/ }) });
  await expect(fact).toHaveText(`Series${GAP.name} #1`);
  await expect(fact.getByRole("link", { name: GAP.name, exact: true })).toHaveAttribute("href", href(GAP.id));
  await fact.getByRole("link", { name: GAP.name, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${href(GAP.id)}$`));
});

// ---------------------------------------------------------------------------------------------------------
// The Series list opens on what you've started (task 5.9c, TASK-161; F-38)

const chip = (page: Page, name: "Started" | "All") => page.locator(".series-chips").getByRole("link", { name: new RegExp(`^${name},`) });
// The shared database holds real series, so a chip's count is compared with the rows drawn, never with a constant.
const chipCount = async (page: Page, name: "Started" | "All") => Number(await chip(page, name).locator(".n").textContent());

test("Started lists the read and the tracked series, not the to-read one; All lists all three; each chip shows its count (5.9c AC-1)", ONCE, async ({ page }) => {
  await open(page);
  await expect(chip(page, "Started")).toHaveAttribute("aria-current", "true");
  await expect(rowOf(page, SCREAD.name)).toHaveCount(1);
  await expect(rowOf(page, SCTRACK.name)).toHaveCount(1);
  await expect(rowOf(page, SCTODO.name)).toHaveCount(0);
  const started = await rows(page).count();
  expect(await chipCount(page, "Started")).toBe(started);
  await chip(page, "All").click();
  await expect(page).toHaveURL(/\/books\/series\?show=all$/);
  for (const s of CUT) await expect(rowOf(page, s.name)).toHaveCount(1);
  const all = await rows(page).count();
  expect(await chipCount(page, "All")).toBe(all);
  expect(all).toBeGreaterThan(started);
  await expect(chip(page, "All")).toHaveAttribute("aria-current", "true");
});

test("the Library has no All series link, and the nav's Series opens the page on Started (5.9c AC-1)", ONCE, async ({ page }) => {
  await page.goto("/books/list");
  await expect(page.locator(".filters").first()).toBeVisible();
  await expect(page.locator('main a[href="/books/series"]')).toHaveCount(0);
  await expect(page.locator(".list-series-line")).toHaveCount(0);
  await page.locator('a[href="/books/series"]').filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/books\/series$/);
  await expect(chip(page, "Started")).toHaveAttribute("aria-current", "true");
});

test("any other ?show= shows Started; All survives a reload, and Back returns to Started (5.9c AC-2)", ONCE, async ({ page }) => {
  await page.goto("/books/series?show=bogus");
  await expect(chip(page, "Started")).toHaveAttribute("aria-current", "true");
  await expect(chip(page, "All")).not.toHaveAttribute("aria-current");
  await expect(rowOf(page, SCREAD.name)).toHaveCount(1);
  await expect(rowOf(page, SCTODO.name)).toHaveCount(0);
  await open(page);
  await chip(page, "All").click();
  await expect(page).toHaveURL(/show=all$/);
  await page.reload();
  await expect(chip(page, "All")).toHaveAttribute("aria-current", "true");
  await expect(rowOf(page, SCTODO.name)).toHaveCount(1);
  await page.goBack();
  await expect(page).toHaveURL(/\/books\/series$/);
  await expect(chip(page, "Started")).toHaveAttribute("aria-current", "true");
  await expect(rowOf(page, SCTODO.name)).toHaveCount(0);
});

test("the chips are links of 44px at phone widths, with the floor on both cuts; screenshots (5.9c AC-4)", FLOOR, async ({ page }, info) => {
  const phone = page.viewportSize()!.width < 768;
  for (const all of [false, true]) {
    await open(page, all);
    await expect(page.locator(".series-chips [aria-current]")).toHaveCount(1);
    for (const name of ["Started", "All"] as const) {
      const box = (await chip(page, name).boundingBox())!;
      expect(box.height, `${name} chip`).toBeGreaterThanOrEqual(phone ? 44 : 24);
    }
    await floor(page);
    await screenshot(page, info, all ? "series-all" : "series-started");
  }
});

test("nothing started: chips and a slate that names All and its count, never a blank page; the floor; screenshots (5.9c AC-3)", FEEL, async ({ page }, info) => {
  await open(page);
  // The shared database always holds started series, so the empty cut's own markup stands in for the loaded <main>.
  await swapMain(page, renderToStaticMarkup(createElement(SeriesList, { series: [], show: "started", counts: { started: 0, all: 3, universes: 0 } })));
  const slate = page.locator(".slate");
  await expect(slate).toContainText("Nothing started yet");
  await expect(slate.getByRole("link")).toHaveCount(1);
  await expect(slate.getByRole("link", { name: "All 3 series" })).toHaveAttribute("href", "/books/series?show=all");
  await expect(page.locator(".series-chips a")).toHaveCount(2);
  await floor(page);
  await screenshot(page, info, "series-nothing-started");
});

// Task 5.47 (TASK-258, D-227 (2)): the *Sort* dropdown, on *All* (NONE is not started).
test("Sort names In progress first first; Name reorders the rows and puts sort=name in the URL; the default puts them back; by keyboard; the floor (5.47 AC-1, AC-4)",
  { tag: ["@at-w390-light", "@at-w1280-light"] }, async ({ page }, info) => {
    const order = async () => (await rows(page).locator(".rt").allTextContents()).filter((n) => n.startsWith("E2E Se "));
    await open(page, true);
    const sort = page.locator("main").getByRole("group", { name: "Order" }).getByRole("button");
    await expect(sort).toHaveText("Sort: In progress first");
    await expect(sort).toHaveAccessibleName("Sort: In progress first");
    if ((page.viewportSize()?.width ?? 0) < 768) expect((await sort.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await order()).toEqual([PART.name, NONE.name, DONE.name, OVER.name]);

    await hydrated(sort);
    await sort.focus();
    await page.keyboard.press("Enter");
    const menu = page.locator("main").getByRole("group", { name: "Sort" });
    await expect(menu.getByRole("link").first()).toHaveText("In progress first");
    await expect(menu.getByRole("link", { name: "In progress first" })).toBeFocused();
    await floor(page);
    await screenshot(page, info, "series-sort-open");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("link", { name: "Name" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\?show=all&sort=name$/);
    await expect(sort).toHaveAccessibleName("Sort: Name, A to Z");
    expect(await order()).toEqual([DONE.name, NONE.name, OVER.name, PART.name]);
    // The cut's chips keep the order.
    await expect(page.locator(".series-chips").getByRole("link", { name: /^Started/ })).toHaveAttribute("href", "/books/series?sort=name");

    await sort.click();
    await menu.getByRole("link", { name: "In progress first" }).click();
    await expect(page).toHaveURL(/\/books\/series\?show=all&sort=in-progress$/);
    await expect(sort).toHaveText("Sort: In progress first");
    expect(await order()).toEqual([PART.name, NONE.name, DONE.name, OVER.name]);
  });
// Task 5.50 (TASK-261, D-227 (4)): a finished series' page offers *Reread* in its follow control, a real button
// reached by keyboard; it follows the series Reading with a pass from today (Eastern), the control then says
// *Rereading · 0 of 3* in text, and /progress lists the series in the middle as *Rereading · 0 of 3* with book 1
// next. The floor on both pages. One series per project, so the two widths never write the same follow.
const rereadSeries = (project: string) => {
  const id = `e2e-sr-${project}`;
  return {
    id, name: `E2E Sr ${project}`,
    books: [1, 2, 3].map((n) => ({ id: `${id}-${n}`, title: `E2E Sr ${project} Book ${n}`, pos: n, on: `2024-0${n * 3}-01` })),
  };
};
/** The projects the reread test runs in; `clean` removes each one's series. */
const REREAD_PROJECTS = ["w390-light", "w1280-light"];

test("a finished series offers Reread, by keyboard; it follows it Reading from today and /progress shows Rereading · 0 of 3 with book 1 next; the floor (5.50 AC-1, AC-4)",
  { tag: ["@at-w390-light", "@at-w1280-light"] }, async ({ page }, info) => {
    const s = rereadSeries(info.project.name);
    await withSql(async (sql) => {
      await sql`DELETE FROM book_status WHERE book_id IN (SELECT id FROM books WHERE series_id = ${s.id})`;
      await sql`DELETE FROM books WHERE series_id = ${s.id}`;
      await sql`DELETE FROM book_series WHERE id = ${s.id}`;
      await sql`INSERT INTO book_series (id, name, author_id, total_books) VALUES (${s.id}, ${s.name}, ${AUTHOR.id}, 3)`;
      for (const b of s.books) {
        await sql`INSERT INTO books (id, title, author_id, series_id, series_position) VALUES (${b.id}, ${b.title}, ${AUTHOR.id}, ${s.id}, ${b.pos})`;
        await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
                  VALUES (${E2E_USER}, ${b.id}, 'read', ${b.on}, 'exact')`;
      }
      await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${E2E_USER}, ${s.id}, 'tracking')`;
    });
    const today = (await import("../../src/lib/finish-date")).today();

    await openPage(page, s);
    const control = page.locator(".sp-side");
    const reread = control.getByRole("button", { name: `Reread ${s.name}` });
    await expect(reread).toHaveText("Reread");
    await hydrated(reread);
    await floor(page);
    await reread.focus();
    await page.keyboard.press("Enter");

    await expect(page.locator(".toast .toast-label").last()).toHaveText(`Rereading ${s.name}`);
    await expect(control.locator(".follow-pass")).toHaveText("Rereading · 0 of 3");
    await expect(reread).toHaveCount(0);
    // The button is gone, so focus moves to the line in its place, never back to the page (UI walk R1).
    await expect(control.locator(".follow-pass")).toBeFocused();
    await expect(control.getByRole("radiogroup", { name: `Following ${s.name}` }).getByRole("radio", { name: "Reading" })).toBeChecked();
    await expect.poll(() => withSql((sql) => sql<{ state: string; from: string }[]>`
      SELECT state, reread_from::text AS "from" FROM series_follows WHERE series_id = ${s.id}`.then((r) => r[0]))).toEqual({ state: "reading", from: today });
    await floor(page);
    await screenshot(page, info, "series-reread");

    await page.goto("/progress");
    // The loading skeleton streams first and is swapped out: until it goes there are two <main>s, and floor's
    // locator('main') is ambiguous (the rows below are matched in the hidden streamed content before the swap).
    await expect(page.locator("main[aria-busy]")).toHaveCount(0);
    const row = page.locator(".prog-rows[aria-label='In the middle of'] .prog-item").filter({
      has: page.locator(".prog-name", { hasText: new RegExp(`^${s.name}$`) }),
    });
    await expect(row).toHaveCount(1);
    await expect(row.locator(".prog-state")).toHaveText("Rereading · 0 of 3");
    await expect(row.locator(".rm")).toHaveText("0 / 3");
    await expect(row.locator(".prog-next")).toHaveText(`Next: ${s.books[0].title}`);
    await floor(page);
    await screenshot(page, info, "progress-rereading");
  });

// ---------------------------------------------------------------------------------------------------------
// Finish this series (task 5.63, TASK-305)

const FS_NAME = "E2E Fs Saga";
const fsId = (key: string | number) => `e2e-fs-${key}`;
/** The books' plan rows, `period:n`. */
const fsPlan = () => withSql(async (sql) => (await sql<{ r: string }[]>`
  SELECT p.period || ':' || b.series_position::int AS r FROM reading_plan p JOIN books b ON b.id = p.book_id
  WHERE b.series_id = ${fsId("s")} AND p.user_id = ${E2E_USER} ORDER BY b.series_position`).map((x) => x.r));

/**
 * The Check's series: six 100k books, 1 read and 5 planned in the bare year the rest goes in, with 250k of room in the
 * quarter you plan now. The reader's settings are put aside for ones that leave any quarter more room than that, and
 * `work` runs between; the page and the sheet read the same quarter.
 */
async function withSaga(page: Page, work: (at: { period: string; q: string; year: string }) => Promise<void>) {
  const { today } = await import("../../src/lib/finish-date");
  const { openQuarter } = await import("../../src/lib/plan-open");
  const { restYear } = await import("../../src/lib/finish-series");
  const period = openQuarter(today(), 2);
  const year = restYear(period);
  const wipe = (sql: TestSql) => sql`DELETE FROM books WHERE id LIKE 'e2e-fs-%'`.then(() => sql`DELETE FROM book_series WHERE id LIKE 'e2e-fs-%'`);
  const saved = await withSql(async (sql) => {
    await wipe(sql);
    const [row] = await sql`SELECT * FROM reading_settings WHERE user_id = ${E2E_USER}`;
    await sql`DELETE FROM reading_settings WHERE user_id = ${E2E_USER}`;
    await sql`INSERT INTO reading_settings (user_id, minutes_per_day, words_per_minute, plan_opens_weeks, plan_view)
              VALUES (${E2E_USER}, 600, 185, 2, 'by_reason')`;
    await sql`INSERT INTO book_series (id, name, total_books) VALUES (${fsId("s")}, ${FS_NAME}, 6)`;
    for (let n = 1; n <= 6; n++) {
      await sql`INSERT INTO books (id, title, series_id, series_position, word_count, word_count_source)
                VALUES (${fsId(n)}, ${`E2E Fs Book ${n}`}, ${fsId("s")}, ${n}, 100000, 'stated')`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${fsId(n)}, ${n === 1 ? "read" : "to_read"})`;
    }
    await sql`INSERT INTO reading_plan (user_id, book_id, period) VALUES (${E2E_USER}, ${fsId(5)}, ${year})`;
    return row;
  });
  try {
    const res = await page.request.get(`/api/plan/series?series=${fsId("s")}&period=${period}`);
    const { room } = await res.json() as { room: number };
    await withSql(async (sql) => {
      await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${fsId("fill")}, 'E2E Fs Filler', ${room - 250_000}, 'stated')`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${fsId("fill")}, 'to_read')`;
      await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${fsId("fill")}, ${period},
        (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${period}))`;
    });
    await work({ period, q: period.slice(5), year });
  } finally {
    await withSql(async (sql) => {
      await wipe(sql);
      await sql`DELETE FROM reading_settings WHERE user_id = ${E2E_USER}`;
      if (saved) await sql`INSERT INTO reading_settings ${sql(saved)}`;
    });
  }
}
const fsPanel = (page: Page) => page.locator('.sheet[role="dialog"], aside.plan-side');
const figures = (page: Page) => fsPanel(page).locator(".fs-k .n");

test("5.63 Check, AC-5, AC-6: from the series page and from planning, the line moves by keyboard with both figures; the accept shows on the page and one Undo takes it back; Back returns to planning; axe clean",
  { tag: ["@at-w390-light", "@at-w1280-light"] }, async ({ page }, info) => {
    test.setTimeout(90_000); // two ways in
    await withSaga(page, async ({ period, q, year }) => {
      const phone = info.project.name.startsWith("w390");
      const before = [`${year}:5`];
      const after = [`${period}:2`, `${period}:3`, `${year}:4`, `${year}:5`, `${year}:6`];
      const p = fsPanel(page);
      const offered = async () => {
        await expect(p.getByRole("heading", { level: 2, name: `Finish ${FS_NAME}` })).toBeFocused();
        await expect(p.locator(".fs-lede")).toContainText("You’ve read 1 of 6. Left to plan: 4 books, 400k words.");
        await expect(figures(page)).toHaveText([/^2 books · /, "2 books · 200k"]);
        await expect(p.getByRole("button", { name: `Put 2 in ${q} and 2 in ${year}` })).toBeVisible();
      };

      // From the series page.
      await openPage(page, { id: fsId("s"), name: FS_NAME });
      const button = page.getByRole("button", { name: "Finish this series" });
      await hydrated(button);
      await button.focus();
      await page.keyboard.press("Enter");
      await offered();
      const fewer = p.getByRole("button", { name: `Read fewer in ${q}` });
      await fewer.focus();
      await page.keyboard.press("Enter");
      await expect(figures(page)).toHaveText([/^1 book · /, "3 books · 300k"]);
      await expect(p.locator(".fs-said")).toHaveText(`${q} ${period.slice(0, 4)}: 1 book, 100k words. ${year}: 3 books, 300k words.`);
      await expect(fewer).toBeFocused();
      await p.getByRole("button", { name: `Read more in ${q}` }).press("Enter");
      await expect(figures(page)).toHaveText([/^2 books · /, "2 books · 200k"]);
      await expectNoAxeViolations(page, AXE);
      expect(await fsPlan(), "nothing is written yet").toEqual(before);

      await page.evaluate(() => { (window as unknown as { kept: boolean }).kept = true; });
      await p.getByRole("button", { name: `Put 2 in ${q} and 2 in ${year}` }).click();
      await expect(p).toHaveCount(0);
      await expect(button).toBeFocused();
      const status = bookRows(page).locator(".sp-status > span:first-child");
      const name = `${q} ${period.slice(0, 4)}`;
      await expect(status).toHaveText(["✓ Read", name, name, year, year, year]);
      expect(await fsPlan()).toEqual(after);
      await page.locator(".toast").getByRole("button", { name: /^Undo/ }).click();
      await expect(status).toHaveText(["✓ Read", "Someday", "Someday", "Someday", year, "Someday"]);
      expect(await fsPlan()).toEqual(before);
      expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept), "no reload").toBe(true);

      // From planning: a match's ⋯, back with everything as it was, then planned.
      await page.goto(`/books/plan?year=${period.slice(0, 4)}&plan=${period}`);
      const search = p.getByRole("searchbox");
      await expect(search).toBeVisible();
      await search.fill("E2E Fs Book 2");
      await expect(p.locator("section.ps-matches")).toBeVisible();
      const more = p.getByRole("button", { name: "More for E2E Fs Book 2" });
      const back = p.getByRole("button", { name: "Back to planning" });
      const tall = async (control: Locator) =>
        expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(phone ? 44 : 24);
      const enter = async () => {
        await more.press("Enter");
        const item = page.getByRole("menuitem", { name: "Finish this series" });
        await tall(item);
        await item.press("Enter");
        await offered();
      };
      await tall(more);
      await enter();
      await expect(search).toBeHidden();
      await expectNoAxeViolations(page, AXE);
      await screenshot(page, info, "5.63-finish-series-from-planning");
      // The way back is above the heading, and Shift+Tab reaches it.
      await page.keyboard.press("Shift+Tab");
      await expect(back).toBeFocused();
      await tall(back);
      await page.keyboard.press("Enter");
      await expect(more).toBeFocused();
      await expect(search).toHaveValue("E2E Fs Book 2");
      if (phone) {
        // The shared sheet: the browser's Back leaves the step, not the sheet.
        await enter();
        await page.goBack();
        await expect(more).toBeFocused();
      }
      await enter();
      await p.getByRole("button", { name: `Put 2 in ${q} and 2 in ${year}` }).click();
      const line = p.locator(".pd-added");
      await expect(line).toContainText(`Planned 4 books of ${FS_NAME}`);
      await expect(line.getByRole("button", { name: /^Undo/ })).toBeFocused();
      expect(await fsPlan()).toEqual(after);
      await line.getByRole("button", { name: /^Undo/ }).press("Enter");
      await expect(line).toHaveCount(0);
      expect(await fsPlan()).toEqual(before);
      if (phone) {
        // One close leaves the step and the sheet, with no dead Back press.
        await enter();
        await page.keyboard.press("Escape");
        await expect(p).toHaveCount(0);
        await expect(page).toHaveURL(/\/books\/plan/);
      }
    });
  });

test("5.63 AC-3, AC-6: the sheet at every width, light and dark: a book out of order said on its row, named controls, 44px on the phone, no sideways scroll, contrast, nothing red, axe, screenshots",
  { tag: "@at-w390-light" }, async ({ page }, info) => {
    test.setTimeout(120_000); // six widths, two themes
    await withSaga(page, async ({ period, q, year }) => {
      // 5 joins the quarter, ahead of what the split adds; 3 has no count; 6 is in hand.
      await withSql(async (sql) => {
        await sql`UPDATE reading_plan SET period = ${period}, ordinal = (SELECT MAX(ordinal) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${period})
                  WHERE book_id = ${fsId(5)}`;
        await sql`UPDATE books SET word_count = NULL, word_count_source = NULL WHERE id = ${fsId(3)}`;
        await sql`UPDATE book_status SET status = 'reading' WHERE book_id = ${fsId(6)}`;
        // Small: once the quarter you plan is the one you're in, what's left of a book in hand takes its room, and
        // at 100k that leaves none for the book the split puts there (from 1 January 2027).
        await sql`UPDATE books SET word_count = 1000 WHERE id = ${fsId(6)}`;
      });
      await openPage(page, { id: fsId("s"), name: FS_NAME });
      const button = page.getByRole("button", { name: "Finish this series" });
      await hydrated(button);
      await button.click();
      const p = fsPanel(page);
      await expect(p.locator(`[data-book="${fsId(5)}"]`)).toContainText("It would come before E2E Fs Book 2, which is earlier in the series.");
      await expect(p.getByRole("button", { name: `Put 1 in ${q} and 2 in ${year}` })).toBeVisible();
      for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]]) {
        await page.setViewportSize({ width, height });
        for (const scheme of ["light", "dark"] as const) {
          await page.emulateMedia({ colorScheme: scheme });
          const boxes = await p.locator("button").evaluateAll((els) => els.map((el) => ({
            name: (el.textContent ?? "").trim(), height: el.getBoundingClientRect().height, width: el.getBoundingClientRect().width,
          })));
          expect(boxes).toHaveLength(3);
          for (const b of boxes) {
            expect(b.name.length, "a control has a name").toBeGreaterThan(0);
            expect(Math.min(b.height, b.width), `${b.name} at ${width}px`).toBeGreaterThanOrEqual(width < 768 ? 44 : 24);
          }
          await expectNoHorizontalScroll(page);
          expect(await contrastFailures(page), `${width}px ${scheme}`).toEqual([]);
          const danger = await tokenColour(page, "--danger");
          expect(await p.evaluate((el, d) => [el, ...el.querySelectorAll("*")].filter((x) => {
            const s = getComputedStyle(x);
            return [s.color, s.backgroundColor, s.borderTopColor].includes(d);
          }).length, danger)).toBe(0);
          await expectNoAxeViolations(page, AXE);
          await screenshot(page, info, `5.63-finish-series-${width}-${scheme}`);
        }
      }
    });
  });

// ---------------------------------------------------------------------------------------------------------
// The sheet while *Finish this series* is still loading (task 6.90, TASK-400)

const FS_READ = (url: URL) => url.pathname === "/api/plan/series";

/**
 * Holds the sheet's read until the answer is called, which lets it go and stops holding. `withSaga` asks through
 * `page.request`, which isn't held.
 */
async function holdFinish(page: Page) {
  let release!: () => void;
  const gate = new Promise<void>((done) => { release = done; });
  await page.route(FS_READ, async (route) => {
    await gate;
    await route.continue();
  });
  return async () => {
    release();
    await page.unrouteAll({ behavior: "wait" });
  };
}

const fsHeading = (page: Page) => fsPanel(page).getByRole("heading", { level: 2, name: `Finish ${FS_NAME}` });

/** Tab and Shift+Tab, three times each: focus stays on `on`. */
async function held(page: Page, on: Locator) {
  for (const key of ["Tab", "Tab", "Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab"]) {
    await page.keyboard.press(key);
    await expect(on, key).toBeFocused();
  }
}

test("6.90 Check, AC-5: while it loads, Tab and Shift+Tab stay in the sheet and Esc closes it; loaded, Tab reaches its buttons",
  { tag: ["@at-w390-light", "@at-w1280-light"] }, async ({ page }) => {
    await withSaga(page, async ({ q }) => {
      await openPage(page, { id: fsId("s"), name: FS_NAME });
      const button = page.getByRole("button", { name: "Finish this series" });
      await hydrated(button);
      const release = await holdFinish(page);
      const open = async () => {
        await button.focus();
        await page.keyboard.press("Enter");
        await expect(fsHeading(page)).toBeFocused();
        await expect(fsPanel(page).locator(".ps-loading")).toBeVisible();
      };
      await open();
      const url = page.url();
      await held(page, fsHeading(page));
      await expectNoAxeViolations(page, AXE);
      await page.keyboard.press("Escape");
      await expect(fsPanel(page)).toHaveCount(0);
      await expect(button).toBeFocused();
      expect(page.url()).toBe(url);

      await open();
      await release();
      await expect(fsPanel(page).getByRole("button", { name: new RegExp(`^Put .* in ${q}`) })).toBeVisible();
      await expect(fsHeading(page)).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(fsPanel(page).getByRole("button", { name: `Read fewer in ${q}` })).toBeFocused();
    });
  });

test("6.90: while it loads from planning on a phone, Tab reaches Back to planning and stays there, and Esc closes the sheet (AC-1)",
  ONCE, async ({ page }) => {
    await withSaga(page, async ({ period }) => {
      await page.goto(`/books/plan?year=${period.slice(0, 4)}&plan=${period}`);
      const p = fsPanel(page);
      const search = p.getByRole("searchbox");
      await expect(search).toBeVisible();
      await search.fill("E2E Fs Book 2");
      await expect(p.locator("section.ps-matches")).toBeVisible();
      const release = await holdFinish(page);
      await p.getByRole("button", { name: "More for E2E Fs Book 2" }).press("Enter");
      await page.getByRole("menuitem", { name: "Finish this series" }).press("Enter");
      await expect(fsHeading(page)).toBeFocused();
      await expect(p.locator(".ps-loading")).toBeVisible();
      const back = p.getByRole("button", { name: "Back to planning" });
      await page.keyboard.press("Tab");
      await expect(back).toBeFocused();
      await held(page, back);
      await page.keyboard.press("Escape");
      await expect(p).toHaveCount(0);
      await release();
    });
  });

test("6.90 AC-6: the loading sheet at every width, light and dark: no sideways scroll, contrast, axe, screenshots",
  ONCE, async ({ page }, info) => {
    test.setTimeout(120_000); // six widths, two themes
    await withSaga(page, async () => {
      await openPage(page, { id: fsId("s"), name: FS_NAME });
      const button = page.getByRole("button", { name: "Finish this series" });
      await hydrated(button);
      const release = await holdFinish(page);
      await button.click();
      await expect(fsPanel(page).locator(".ps-loading")).toBeVisible();
      for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]]) {
        await page.setViewportSize({ width, height });
        for (const scheme of ["light", "dark"] as const) {
          await page.emulateMedia({ colorScheme: scheme });
          await expectNoHorizontalScroll(page);
          expect(await contrastFailures(page), `${width}px ${scheme}`).toEqual([]);
          await expectNoAxeViolations(page, AXE);
          await screenshot(page, info, `6.90-finish-series-loading-${width}-${scheme}`);
        }
      }
      await release();
    });
  });
