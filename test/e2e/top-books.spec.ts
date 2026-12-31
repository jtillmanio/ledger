// @area: books
// Task 3.4b, 2 of 3 (TASK-076; D-101, D-122, R2-08): Top books in a real browser. A past year lists its
// first ten, a divider, then every other book read that year, none collapsed; an unranked read shows
// under *Not ranked yet*; a read with no date under *No year*; the year is in the URL and survives a
// reload; a book moves anywhere with 1.10's reorder controls, across the divider too, and its undo puts
// the order back on screen and in the database. The UX floor: axe, contrast, 44px handles on the
// phone, nothing in --danger, reduced motion, and screenshots at 360, 834 and 1280px, light and dark.
//
// The fixture is 1987, a year no other spec reads, so the list is exactly this file's: twelve reads
// ranked 1–12, two unranked, and one read with no date. Every test starts from that ranking.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import TopError from "../../src/app/books/top/error";
import TopLoading from "../../src/app/books/top/loading";
import TopEmpty from "../../src/components/TopEmpty";
import { testSql, type TestSql } from "../db";
import { FLOOR, atRest, colouredWith, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, tokenColour } from "./helpers";

// Writes or sets its own viewport: runs once, in w390-light.
const ONCE = { tag: "@at-w390-light" };
const YEAR = 1987;
const PAGE = `/books/top?year=${YEAR}`;
const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-prohibited-attr",
  "aria-valid-attr-value", "aria-hidden-focus", "list", "listitem", "landmark-unique", "duplicate-id-aria",
  "target-size", "heading-order", "label", "select-name",
];
// The sorter's sheet, checked on its own: the page under it has the headings and landmarks.
const SHEET_AXE = AXE.filter((r) => r !== "landmark-unique" && r !== "heading-order" && r !== "select-name");

const pad = (n: number) => String(n).padStart(2, "0");
const RANKED = Array.from({ length: 12 }, (_, i) => `e2e-top-${pad(i + 1)}`);
const UNRANKED = ["e2e-top-u1", "e2e-top-u2"];
const UNDATED = "e2e-top-undated";
// TASK-077 (This or that): 1986, three ranked reads; a book finished in the Library to rank there, one
// finished with no date, and one 1986 read left unranked for the sorter's floor.
const SORT_YEAR = 1986;
const SORT_RANKED = ["e2e-top-s1", "e2e-top-s2", "e2e-top-s3"];
const SORT_UNRANKED = "e2e-top-su";
const FIN = "e2e-top-fin";
const FIN_UNDATED = "e2e-top-fin-nodate";
const SORT_ALL = [...SORT_RANKED, SORT_UNRANKED, FIN, FIN_UNDATED];
const ALL = [...RANKED, ...UNRANKED, UNDATED, ...SORT_ALL];
const titleOf = (id: string) => `Top ${id.slice("e2e-top-".length)}`;

async function db<T>(fn: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

/** The fixture's reads, ranked as at the start: e2e-top-01 … 12 at 1 … 12, u1 and u2 not, one undated. */
const reset = () => db(async (sql) => {
  await sql`DELETE FROM read_events WHERE user_id = ${E2E_USER} AND book_id = ANY(${ALL})`;
  for (const [i, id] of RANKED.entries()) {
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, year_rank, format)
              VALUES (${E2E_USER}, ${id}, ${`${YEAR}-${pad((i % 12) + 1)}-15`}, 'exact', ${i + 1}, ${i === 1 ? "audio" : "text"})`;
  }
  for (const [i, id] of UNRANKED.entries()) {
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision)
              VALUES (${E2E_USER}, ${id}, ${`${YEAR}-0${i + 1}-20`}, 'exact')`;
  }
  await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision)
            VALUES (${E2E_USER}, ${UNDATED}, NULL, 'none')`;
  // 1986: s1–s3 ranked 1–3, su unranked; fin and fin-nodate back on To read with no reads.
  for (const [i, id] of SORT_RANKED.entries()) {
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, year_rank)
              VALUES (${E2E_USER}, ${id}, ${`${SORT_YEAR}-0${i + 2}-10`}, 'exact', ${i + 1})`;
  }
  await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision)
            VALUES (${E2E_USER}, ${SORT_UNRANKED}, ${`${SORT_YEAR}-08-10`}, 'exact')`;
  await sql`UPDATE book_status SET status = 'to_read', finished_on = NULL, finished_on_precision = 'none',
              started_on = NULL, started_on_precision = 'none'
            WHERE user_id = ${E2E_USER} AND book_id = ANY(${[FIN, FIN_UNDATED]})`;
});

/** 1986's reads as stored: `id:rank`, in rank order, then the unranked as `id:-`. */
const sorted = () => db(async (sql) =>
  (await sql`SELECT book_id, year_rank FROM read_events
             WHERE user_id = ${E2E_USER} AND extract(year FROM finished_on) = ${SORT_YEAR}
             ORDER BY year_rank NULLS LAST, book_id`)
    .map((r) => `${r.book_id}:${r.year_rank ?? "-"}`));

/** 1987's ranking as stored: `id:rank`, in rank order, then the unranked as `id:-`. */
const stored = () => db(async (sql) =>
  (await sql`SELECT book_id, year_rank FROM read_events
             WHERE user_id = ${E2E_USER} AND extract(year FROM finished_on) = ${YEAR}
             ORDER BY year_rank NULLS LAST, book_id`)
    .map((r) => `${r.book_id}:${r.year_rank ?? "-"}`));
const START = [...RANKED.map((id, i) => `${id}:${i + 1}`), ...UNRANKED.map((id) => `${id}:-`)];

// Task 5.9b, 2 of 3 (TASK-141): the first ranked book is in a series, by an author, in a universe; the second is by
// the same author alone.
const PL = { au: "e2e-top-pl-au", un: "e2e-top-pl-un", se: "e2e-top-pl-se" };

test.beforeAll(async () => {
  await db(async (sql) => {
    await sql`INSERT INTO books (id, title) SELECT id, 'Top ' || substr(id, 9) FROM unnest(${ALL}::text[]) id
              ON CONFLICT (id) DO NOTHING`;
    await sql`INSERT INTO authors (id, name) VALUES (${PL.au}, 'Top Author') ON CONFLICT (id) DO NOTHING`;
    await sql`INSERT INTO book_universes (id, name) VALUES (${PL.un}, 'Top World') ON CONFLICT (id) DO NOTHING`;
    await sql`INSERT INTO book_series (id, name, author_id) VALUES (${PL.se}, 'Top Cycle', ${PL.au}) ON CONFLICT (id) DO NOTHING`;
    await sql`UPDATE books SET author_id = ${PL.au}, series_id = ${PL.se}, series_position = 3, universe_id = ${PL.un}
              WHERE id = ${RANKED[0]}`;
    await sql`UPDATE books SET author_id = ${PL.au} WHERE id = ${RANKED[1]}`;
    await sql`INSERT INTO book_status (user_id, book_id, status) SELECT ${E2E_USER}, id, 'read' FROM unnest(${ALL}::text[]) id
              ON CONFLICT (user_id, book_id) DO NOTHING`;
  });
});

test.beforeEach(reset);

test.afterAll(async () => {
  await db(async (sql) => {
    await sql`DELETE FROM read_events WHERE user_id = ${E2E_USER} AND book_id = ANY(${ALL})`;
    await sql`DELETE FROM book_status WHERE user_id = ${E2E_USER} AND book_id = ANY(${ALL})`;
    await sql`DELETE FROM books WHERE id = ANY(${ALL})`;
    await sql`DELETE FROM book_series WHERE id = ${PL.se}`;
    await sql`DELETE FROM book_universes WHERE id = ${PL.un}`;
    await sql`DELETE FROM authors WHERE id = ${PL.au}`;
  });
});

const rows = (page: Page) => page.locator(".top-list ol.queue > li");
const titles = (page: Page) => rows(page).locator(".qtitle");

async function open(page: Page, url = PAGE) {
  await page.goto(url);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

async function floor(page: Page) {
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  // Nothing on the page resolves to --danger: a ranking is not an error.
  const danger = await tokenColour(page, "--danger");
  const red = await page.locator("main").evaluate((main, d) => [...main.querySelectorAll("*")].filter((el) => {
    const s = getComputedStyle(el);
    return [s.color, s.backgroundColor, s.borderTopColor, s.outlineColor].includes(d);
  }).map((el) => el.outerHTML.slice(0, 80)), danger);
  expect(red).toEqual([]);
}

test("a past year lists its first ten, a divider, then every other read, none collapsed; Not ranked yet; No year (AC-1)", FLOOR, async ({ page }, info) => {
  await open(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Best of ${YEAR}`);
  await expect(titles(page)).toHaveText([...RANKED, ...UNRANKED].map(titleOf));
  for (const li of await rows(page).all()) await expect(li).toBeVisible();

  // One divider, heading the eleventh row: the first ten above it.
  await expect(page.locator(".rankdiv")).toHaveCount(1);
  await expect(rows(page).nth(10).locator(".rankdiv")).toBeVisible();
  await expect(rows(page).nth(10).locator(".qtitle")).toHaveText(titleOf(RANKED[10]));
  // The unranked reads under their heading.
  const head = page.getByRole("heading", { level: 2, name: /^Not ranked yet/ });
  await expect(head).toBeVisible();
  await expect(rows(page).nth(12).locator(".rankhead")).toBeVisible();
  await expect(rows(page).nth(12).locator(".qtitle")).toHaveText(titleOf(UNRANKED[0]));
  await expect(page.getByRole("button", { name: `Reorder ${titleOf(UNRANKED[1])}, not ranked yet` })).toBeVisible();
  // A listen is ranked like any read, with its glyph.
  await expect(rows(page).nth(1).getByRole("img", { name: "Listened" })).toBeVisible();
  await floor(page);
  await screenshot(page, info, "top-books-year");

  // No year: the switcher's last option, the read with no date, no handle.
  const year = page.getByRole("combobox", { name: "Year" });
  await hydrated(year);
  await year.selectOption({ label: "No year" });
  await page.waitForURL("**/books/top?year=none");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("No year");
  await expect(titles(page)).toContainText([titleOf(UNDATED)]);
  await expect(page.locator(".top-list button.drag")).toHaveCount(0);
  await floor(page);
  await screenshot(page, info, "top-books-no-year");
});

test("the chosen year is in the URL and survives a reload (AC-3)", async ({ page }) => {
  await open(page, "/books/top");
  const year = page.getByRole("combobox", { name: "Year" });
  // Newest first, No year last.
  const values = await year.locator("option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
  expect(values.at(-1)).toBe("none");
  const years = values.slice(0, -1).map(Number);
  expect(years).toEqual([...years].sort((a, b) => b - a));
  expect(years).toContain(YEAR);

  await hydrated(year);
  await year.selectOption(String(YEAR));
  await page.waitForURL(`**${PAGE}`);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Best of ${YEAR}`);
  await expect(page.getByRole("combobox", { name: "Year" })).toHaveValue(String(YEAR));
});

test("the keyboard moves rank 11 to rank 4: fourth, in the top ten, the old 10 below the divider; Undo restores it (AC-4)", ONCE, async ({ page }) => {
  await open(page);
  const handle = page.getByRole("button", { name: `Reorder ${titleOf(RANKED[10])}, rank 11` });
  await hydrated(handle);
  await handle.focus();
  await page.keyboard.press("Space");
  for (let k = 0; k < 7; k++) await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Space");

  const moved = [...RANKED.slice(0, 3), RANKED[10], ...RANKED.slice(3, 10), RANKED[11]];
  await expect.poll(stored).toEqual([...moved.map((id, i) => `${id}:${i + 1}`), ...UNRANKED.map((id) => `${id}:-`)]);
  await expect(titles(page)).toHaveText([...moved, ...UNRANKED].map(titleOf));
  await expect(page.getByRole("button", { name: `Reorder ${titleOf(RANKED[10])}, rank 4` })).toBeVisible();
  // The old tenth is now eleventh: the row the divider heads.
  await expect(rows(page).nth(10).locator(".qtitle")).toHaveText(titleOf(RANKED[9]));
  await expect(rows(page).nth(10).locator(".rankdiv")).toBeVisible();
  await expect(page.locator(".toast")).toContainText(`Moved ${titleOf(RANKED[10])}`);
  await expect(page.locator(".toast")).toContainText("rank 4");

  await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
  await expect.poll(stored).toEqual(START);
  await expect(titles(page)).toHaveText([...RANKED, ...UNRANKED].map(titleOf));
});

test("the row menu moves rank 11 to rank 4, and moving an unranked read up ranks it; each undo restores (AC-4)", ONCE, async ({ page }) => {
  await open(page);
  // Rank 11 → 4: seven times Move up from its menu, each one a write.
  for (let rank = 11; rank > 4; rank--) {
    const more = page.getByRole("button", { name: `More for ${titleOf(RANKED[10])}` });
    await hydrated(more);
    await more.click();
    await page.getByRole("menuitem", { name: "Move up" }).click();
    await expect(page.getByRole("button", { name: `Reorder ${titleOf(RANKED[10])}, rank ${rank - 1}` })).toBeVisible();
  }
  const moved = [...RANKED.slice(0, 3), RANKED[10], ...RANKED.slice(3, 10), RANKED[11]];
  await expect.poll(stored).toEqual([...moved.map((id, i) => `${id}:${i + 1}`), ...UNRANKED.map((id) => `${id}:-`)]);
  await expect(rows(page).nth(3).locator(".qtitle")).toHaveText(titleOf(RANKED[10]));
  await expect(rows(page).nth(10).locator(".qtitle")).toHaveText(titleOf(RANKED[9]));
  await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: `Reorder ${titleOf(RANKED[10])}, rank 5` })).toBeVisible();

  // The first unranked read, moved up one place past the heading, lands above rank 12: ranked 12th,
  // the old 12th now 13th.
  await reset();
  await open(page);
  const more = page.getByRole("button", { name: `More for ${titleOf(UNRANKED[0])}` });
  await hydrated(more);
  await more.click();
  await page.getByRole("menuitem", { name: "Move up" }).click();
  await expect.poll(stored).toEqual([
    ...RANKED.slice(0, 11).map((id, i) => `${id}:${i + 1}`), `${UNRANKED[0]}:12`, `${RANKED[11]}:13`, `${UNRANKED[1]}:-`,
  ]);
  await expect(page.getByRole("button", { name: `Reorder ${titleOf(UNRANKED[0])}, rank 12` })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: /^Not ranked yet/ })).toHaveText("Not ranked yet 1");
  // Its undo takes it back out of the ranking: not ranked yet again, not a move to an old rank.
  await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
  await expect.poll(stored).toEqual(START);
  await expect(page.getByRole("button", { name: `Reorder ${titleOf(UNRANKED[0])}, not ranked yet` })).toBeVisible();
});

test("handles are 44px named buttons on the phone; reduced motion stops the move animation (AC-6)", async ({ page }) => {
  await open(page);
  const handle = page.getByRole("button", { name: `Reorder ${titleOf(RANKED[0])}, rank 1` });
  await expect(handle).toHaveClass(/\bdrag\b/);
  const more = page.getByRole("button", { name: `More for ${titleOf(RANKED[0])}, rank 1` });
  await expect(more).toBeAttached();
  const width = page.viewportSize()!.width;
  if (width < 768) {
    // The handle and the ⋯ menu both: the shared row menu is 32px elsewhere.
    for (const button of [handle, more]) {
      const box = (await button.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  }
  if (await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)) {
    const durations = await rows(page).evaluateAll((lis) => lis.map((li) => getComputedStyle(li).transitionDuration));
    expect(durations.every((d) => d.split(",").every((x) => parseFloat(x) === 0))).toBe(true);
  }
});

test("screenshots at 360, 834 and 1280px, light and dark: the floor at each (AC-6)", ONCE, async ({ page }, info) => {
  for (const [width, height] of [[360, 780], [834, 1112], [1280, 800]]) {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme });
      await open(page);
      await floor(page);
      await screenshot(page, info, `top-books-${width}-${colorScheme}`);
    }
  }
  // On the desktop the year control sits in the rail, beside the list.
  const list = (await page.locator(".top-list").boundingBox())!;
  const rail = (await page.locator(".top-ctl").boundingBox())!;
  expect(rail.x).toBeGreaterThan(list.x + list.width - 1);
});

// --- Task 3.4b, 3 of 3 (TASK-077; D-101): This or that, from a finish's toast and from Not ranked yet ---

const [S1, S2, S3] = SORT_RANKED;
/** 1986 as stored with fin read: the given ranks, then whatever is unranked (fin before su, by id). */
const ranks1986 = (ranked: string[], finRanked: boolean) =>
  [...ranked.map((id, i) => `${id}:${i + 1}`), ...(finRanked ? [] : [`${FIN}:-`]), `${SORT_UNRANKED}:-`];

/** Marks a To read book Read in the Library, finished on `on` (a day), or with No date. */
async function finish(page: Page, id: string, on: string | null) {
  await page.goto("/books/list");
  const title = page.locator(".row-title", { hasText: new RegExp(`^${titleOf(id)}$`) });
  const row = page.locator(".book-row", { has: title });
  await hydrated(row.locator(".status-toggle"));
  await row.locator(".status-toggle").click();
  await row.getByRole("button", { name: "Read", exact: true }).click();
  const finished = row.getByRole("group", { name: "Finished" });
  if (on) {
    await finished.getByRole("radio", { name: "Pick a date" }).check();
    await row.getByLabel("Finished on").fill(on);
  } else {
    await finished.getByRole("radio", { name: "No date" }).check();
  }
  await row.getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".toast .toast-label")).toHaveText(`${titleOf(id)}: read`);
}

const sorter = (page: Page, id: string) => page.getByRole("dialog", { name: `Rank ${titleOf(id)} in ${SORT_YEAR}` });
const pair = (page: Page, id: string) => sorter(page, id).getByRole("group", { name: "Which did you like more?" });
const rankChip = (page: Page) => page.locator(".toast").getByRole("button", { name: `Rank it in ${SORT_YEAR}` });
/** A *Not ranked yet* row's *Rank it*, named with its title (*Rank it: Hamnet*). */
const rankItOn = (page: Page, id: string) =>
  page.locator(".top-list").getByRole("button", { name: new RegExp(`^Rank it\\W+${titleOf(id)}$`) });

async function atLeast44(locator: Locator) {
  const box = (await locator.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
}

test("a dated finish offers Rank it in its year, an undated one none; the chip opens the sorter two at a time (AC-3)", ONCE, async ({ page }) => {
  await finish(page, FIN_UNDATED, null);
  await expect(page.locator(".toast").getByRole("button", { name: /^Rank it/ })).toHaveCount(0);

  await finish(page, FIN, `${SORT_YEAR}-05-10`);
  const chip = rankChip(page);
  await chip.click();
  const sheet = sorter(page, FIN);
  await expect(sheet.getByRole("heading", { level: 2 })).toBeFocused();
  // The read being placed beside one of the year's three: the middle one, #2.
  const cards = pair(page, FIN).getByRole("button");
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toHaveAccessibleName(new RegExp(`^${titleOf(FIN)}\\W+Just finished$`));
  await expect(cards.nth(1)).toHaveAccessibleName(new RegExp(`^${titleOf(S2)}\\W+#2$`));
  await expect(sheet.locator(".tot-count")).toHaveText("Pick 1 of at most 2");

  // Esc closes it, writing nothing; focus goes back to the chip, still there because the sheet held its toast.
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(chip).toBeFocused();
  expect(await sorted()).toEqual(ranks1986(SORT_RANKED, false));
});

test("answering the picks places a finished read where the answers say, on Top books too; focus goes to its Undo (AC-4)", ONCE, async ({ page }) => {
  await finish(page, FIN, `${SORT_YEAR}-05-10`);
  await rankChip(page).click();
  const cards = pair(page, FIN).getByRole("button");
  // Better than #2 …
  await cards.nth(0).click();
  await expect(cards.nth(1)).toHaveAccessibleName(new RegExp(`^${titleOf(S1)}\\W+#1$`));
  await expect(sorter(page, FIN).locator(".tot-count")).toHaveText("Pick 2 of at most 2");
  // … worse than #1: second, in two picks.
  await cards.nth(1).click();
  await expect(sorter(page, FIN)).toHaveCount(0);
  await expect.poll(sorted).toEqual(ranks1986([S1, FIN, S2, S3], true));
  const toast = page.locator(".toast");
  await expect(toast.locator(".toast-label")).toHaveText(`Ranked ${titleOf(FIN)}`);
  await expect(toast.locator(".toast-detail")).toHaveText(`rank 2 of 4 in ${SORT_YEAR}`);
  await expect(toast.getByRole("button", { name: "Undo" })).toBeFocused();

  await open(page, `/books/top?year=${SORT_YEAR}`);
  await expect(titles(page)).toHaveText([S1, FIN, S2, S3, SORT_UNRANKED].map(titleOf));
  await expect(page.getByRole("button", { name: `Reorder ${titleOf(FIN)}, rank 2` })).toBeVisible();
});

test("Skip writes no rank and leaves it under Not ranked yet, whose Rank it opens the same sorter; its placement undoes (AC-4)", ONCE, async ({ page }) => {
  await finish(page, FIN, `${SORT_YEAR}-05-10`);
  const chip = rankChip(page);
  await chip.click();
  await sorter(page, FIN).getByRole("button", { name: "Skip" }).click();
  await expect(sorter(page, FIN)).toHaveCount(0);
  await expect(chip).toBeFocused();
  expect(await sorted()).toEqual(ranks1986(SORT_RANKED, false));

  await open(page, `/books/top?year=${SORT_YEAR}`);
  await expect(page.getByRole("heading", { level: 2, name: /^Not ranked yet/ })).toHaveText("Not ranked yet 2");
  await expect(page.getByRole("button", { name: `Reorder ${titleOf(FIN)}, not ranked yet` })).toBeVisible();
  const rankIt = rankItOn(page, FIN);
  await hydrated(rankIt);
  await rankIt.click();
  const sheet = sorter(page, FIN);
  await expect(sheet.getByRole("heading", { level: 2 })).toBeFocused();
  await expect(pair(page, FIN).getByRole("button").nth(0)).toHaveAccessibleName(new RegExp(`^${titleOf(FIN)}\\W+Not ranked yet$`));
  // Back closes it too, and focus goes back to Rank it.
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(rankIt).toBeFocused();
  await expect(page).toHaveURL(new RegExp(`/books/top\\?year=${SORT_YEAR}$`));

  // Worse than #2, worse than #3: fourth.
  await rankIt.click();
  const cards = pair(page, FIN).getByRole("button");
  await expect(cards.nth(1)).toHaveAccessibleName(/#2$/);
  await cards.nth(1).click();
  await expect(cards.nth(1)).toHaveAccessibleName(/#3$/);
  await cards.nth(1).click();
  await expect.poll(sorted).toEqual(ranks1986([S1, S2, S3, FIN], true));
  await expect(page.getByRole("button", { name: `Reorder ${titleOf(FIN)}, rank 4` })).toBeVisible();
  // One undo puts the three back as they were and the read back under Not ranked yet.
  await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
  await expect.poll(sorted).toEqual(ranks1986(SORT_RANKED, false));
  await expect(page.getByRole("button", { name: `Reorder ${titleOf(FIN)}, not ranked yet` })).toBeVisible();
});

test("the sorter and the toast's Rank it meet the floor: 44px named buttons, the toast live above the sheet, axe, contrast, motion, screenshots (AC-5)", ONCE, async ({ page }, info) => {
  // From the toast, on the phone: the chip is a 44px button; the toast stays live and uncovered above the
  // open sheet, whose buttons sit clear of it (D-63, D-144).
  await finish(page, FIN, `${SORT_YEAR}-05-10`);
  const chip = rankChip(page);
  await atLeast44(chip);
  await chip.click();
  const sheet = sorter(page, FIN);
  await expect(sheet.getByRole("heading", { level: 2 })).toBeFocused();
  const toast = page.locator(".toast");
  await expect(toast).toBeVisible();
  const undo = toast.getByRole("button", { name: "Undo" });
  const u = (await undo.boundingBox())!;
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.textContent, [u.x + u.width / 2, u.y + u.height / 2]))
    .toBe("Undo");
  const skip = sheet.getByRole("button", { name: "Skip" });
  const s = (await skip.boundingBox())!;
  expect(s.y + s.height).toBeLessThanOrEqual((await toast.boundingBox())!.y);
  for (const button of [...await pair(page, FIN).getByRole("button").all(), skip]) await atLeast44(button);
  await expectNoAxeViolations(page, SHEET_AXE, ".sheet");
  await page.keyboard.press("Escape");
  await expect(chip).toBeFocused();

  // From Top books, at each width and theme.
  const danger = async () => {
    const d = await tokenColour(page, "--danger");
    return page.locator(".sheet").evaluate((el, d) => [...el.querySelectorAll("*")].filter((n) => {
      const st = getComputedStyle(n);
      return [st.color, st.backgroundColor, st.borderTopColor].includes(d);
    }).length, d);
  };
  for (const [width, height] of [[360, 780], [834, 1112], [1280, 800]]) {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme });
      await open(page, `/books/top?year=${SORT_YEAR}`);
      const rankIt = rankItOn(page, SORT_UNRANKED);
      await hydrated(rankIt);
      await rankIt.click();
      const su = sorter(page, SORT_UNRANKED);
      await expect(su.getByRole("heading", { level: 2 })).toBeFocused();
      await expect(pair(page, SORT_UNRANKED).getByRole("button")).toHaveCount(2);
      await expectNoHorizontalScroll(page);
      await expectNoAxeViolations(page, SHEET_AXE, ".sheet");
      expect(await contrastFailures(page)).toEqual([]);
      expect(await danger()).toBe(0);
      if (width < 768) {
        for (const button of [...await pair(page, SORT_UNRANKED).getByRole("button").all(), su.getByRole("button", { name: "Skip" })]) {
          await atLeast44(button);
        }
        await atLeast44(rankIt);
      }
      await screenshot(page, info, `this-or-that-${width}-${colorScheme}`);
      await page.keyboard.press("Escape");
      await expect(rankIt).toBeFocused();
    }
  }

  // Motion: a new pair fades in, opacity only; under reduced motion nothing moves.
  const fade = async () => page.locator(".tot-in").first().evaluate((el) => getComputedStyle(el).animationName);
  const rankIt = rankItOn(page, SORT_UNRANKED);
  await rankIt.click();
  expect(await fade()).toBe("tot-fade");
  const keyframes = await page.evaluate(() => [...document.styleSheets].flatMap((sh) => {
    try { return [...sh.cssRules]; } catch { return []; }
  }).filter((r): r is CSSKeyframesRule => r instanceof CSSKeyframesRule && r.name === "tot-fade")
    .flatMap((r) => [...r.cssRules].map((k) => (k as CSSKeyframeRule).style.cssText)));
  expect(keyframes.length).toBeGreaterThan(0);
  for (const k of keyframes) expect(k).toMatch(/^opacity: [\d.]+;$/);
  await page.keyboard.press("Escape");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await rankIt.click();
  expect(await fade()).toBe("none");
});

// Task 6.104 (TASK-416): a place that didn't save keeps the last pair and is sent again, not asked again; at each
// `ui.viewports` width in both themes.
test("6.104: a ranking that didn't save keeps both cards, and Try again saves it", ONCE, async ({ page }, info) => {
  test.slow(); // twelve rounds of checks and screenshots
  const route = "**/api/progress/book/rank";
  // Each request waits to be let go, then drops.
  let held: (() => void) | null = null;
  await page.route(route, async (r) => {
    await new Promise<void>((resolve) => { held = resolve; });
    await r.abort();
  });
  const letGo = async () => {
    await expect.poll(() => held !== null).toBe(true);
    held!();
    held = null;
  };

  await open(page, `/books/top?year=${SORT_YEAR}`);
  const rankIt = rankItOn(page, SORT_UNRANKED);
  await hydrated(rankIt);
  await rankIt.click();
  const su = sorter(page, SORT_UNRANKED);
  const cards = pair(page, SORT_UNRANKED).getByRole("button");
  // Worse than #2, then worse than #3: the place is 4th.
  await expect(cards.nth(1)).toHaveAccessibleName(/#2$/);
  await cards.nth(1).focus();
  await page.keyboard.press("Enter");
  await expect(cards.nth(1)).toHaveAccessibleName(/#3$/);
  await page.keyboard.press("Enter");

  const lastPair = async () => {
    await expect(cards).toHaveCount(2);
    await expect(su.locator(".tot-or")).toHaveCount(1);
    await expect(cards.nth(1)).toHaveAccessibleName(/#3$/);
  };
  await expect(su.locator(".tot-count")).toHaveText("Saving…");
  await lastPair();
  await expect(cards.nth(1)).toBeFocused();
  await letGo();
  const failed = su.getByRole("alert");
  await expect(failed).toContainText("That didn't save. Check your connection and try again.");
  await lastPair();
  await expect(cards.nth(1)).toBeFocused();

  for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expectNoHorizontalScroll(page);
      await expectNoAxeViolations(page, SHEET_AXE, ".sheet");
      expect(await contrastFailures(page)).toEqual([]);
      expect(await colouredWith(page, ".sheet", "--danger")).toEqual([]);
      await screenshot(page, info, `6.104-ranking-${width}-${colorScheme}`);
    }
  }

  const tryAgain = su.getByRole("button", { name: "Try again" });
  await tryAgain.focus();
  await page.keyboard.press("Enter");
  await expect(su.locator(".tot-count")).toHaveText("Saving…");
  await expect(tryAgain).toBeFocused();
  await letGo();
  await expect(failed).toBeVisible();
  await expect(tryAgain).toBeFocused();

  await page.unroute(route);
  await page.keyboard.press("Enter");
  await expect(su).toHaveCount(0);
  await expect.poll(sorted).toEqual([...SORT_RANKED, SORT_UNRANKED].map((id, i) => `${id}:${i + 1}`));
});

// --- Task 3.5b, 3 of 3 (TASK-120; D-157): a Top books title opens the book's sheet ---

const dialogs = (page: Page) => page.locator('[role="dialog"]');
const titleLink = (page: Page, id: string) => page.locator(".top-list").getByRole("link", { name: titleOf(id), exact: true });

test("a Top books title opens /book/{id} as one sheet headed by the title; Back closes it with the URL and scroll as they were (AC-1, AC-2)", ONCE, async ({ page }) => {
  await open(page);
  // The last row, under *Not ranked yet*: the page is scrolled to reach it.
  const id = UNRANKED[1];
  const link = titleLink(page, id);
  await hydrated(link);
  // Mid-screen, clear of anything fixed, so the click itself scrolls nothing.
  await link.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const before = await page.evaluate(() => window.scrollY);
  expect(before, "the list is scrolled to its last row").toBeGreaterThan(0);
  await link.click();

  await expect(page).toHaveURL(new RegExp(`/book/${id}$`));
  await expect(dialogs(page)).toHaveCount(1);
  await expect(dialogs(page)).toHaveAccessibleName(titleOf(id));
  await expect(dialogs(page).getByRole("heading", { level: 2, name: titleOf(id) })).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(before);

  await page.goBack();
  await expect(dialogs(page)).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/books/top\\?year=${YEAR}$`));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before);
});

test("one link per row, named by its title, holding no button; the handle drags, the menu opens and Rank it opens the sorter, none opening the sheet (AC-3, AC-4)", ONCE, async ({ page }) => {
  await open(page);
  const book = 'a[href^="/book/"]';
  const all = await rows(page).all();
  expect(all.length).toBe(RANKED.length + UNRANKED.length);
  for (const [i, row] of all.entries()) {
    await expect(row.locator(book)).toHaveCount(1);
    await expect(row.locator(book)).toHaveAccessibleName(titleOf([...RANKED, ...UNRANKED][i]));
  }
  await expect(page.locator(`main ${book} button, main a:has(button)`)).toHaveCount(0);

  // The handle drags: rank 2 pulled above rank 1 by the mouse ranks it first, and opens nothing.
  const handle = page.getByRole("button", { name: `Reorder ${titleOf(RANKED[1])}, rank 2` });
  await hydrated(handle);
  const from = (await handle.boundingBox())!;
  const first = (await rows(page).first().boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  for (let k = 1; k <= 8; k++) await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 - (k * (from.y - first.y + 8)) / 8);
  await page.mouse.up();
  await expect.poll(stored).toEqual([
    `${RANKED[1]}:1`, `${RANKED[0]}:2`, ...RANKED.slice(2).map((rid, i) => `${rid}:${i + 3}`), ...UNRANKED.map((u) => `${u}:-`),
  ]);
  await expect(dialogs(page)).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/books/top\\?year=${YEAR}$`));
  await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
  await expect.poll(stored).toEqual(START);

  // The row menu opens its menu, not the sheet.
  const more = page.getByRole("button", { name: `More for ${titleOf(RANKED[0])}` });
  await more.click();
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(dialogs(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  // *Rank it* opens the sorter, the only dialog, and the URL stays the page's.
  const rankIt = rankItOn(page, UNRANKED[0]);
  await rankIt.click();
  await expect(page.getByRole("dialog", { name: `Rank ${titleOf(UNRANKED[0])} in ${YEAR}` })).toBeVisible();
  await expect(dialogs(page)).toHaveCount(1);
  await expect(page).toHaveURL(new RegExp(`/books/top\\?year=${YEAR}$`));
  await page.keyboard.press("Escape");
  await expect(dialogs(page)).toHaveCount(0);
});

test("the title links meet the UX floor at 360 and 1280: a --brand focus ring, 24×24, axe with no nested interactive, a screenshot with a sheet open (AC-5)", ONCE, async ({ page }, info) => {
  await open(page);
  const brand = await tokenColour(page, "--brand");
  for (const [width, height] of [[360, 780], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    // A fresh page: no click yet, so focus() shows the keyboard's ring.
    await open(page);
    for (const id of [RANKED[0], RANKED[1], UNRANKED[0]]) {
      const link = titleLink(page, id);
      await link.focus();
      const ring = await link.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { style: cs.outlineStyle, color: cs.outlineColor, width: cs.outlineWidth };
      });
      expect(ring, `${id} at ${width}`).toEqual({ style: "solid", color: brand, width: "2px" });
      const box = (await link.boundingBox())!;
      expect(box.width, `${id} at ${width}`).toBeGreaterThanOrEqual(24);
      expect(box.height, `${id} at ${width}`).toBeGreaterThanOrEqual(24);
    }
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, ["nested-interactive", "link-name", "target-size"]);
    const link = titleLink(page, RANKED[0]);
    await hydrated(link);
    await link.click();
    await expect(dialogs(page)).toHaveCount(1);
    await atRest(dialogs(page));
    await screenshot(page, info, `top-books-sheet-${width}`);
    await page.goBack();
    await expect(dialogs(page)).toHaveCount(0);
  }
});

// --- Task 5.9b, 2 of 3 (TASK-141; F-38, D-134): a row's place line links its names ---------------------------------

const place = (page: Page, id: string) => rows(page).filter({ hasText: titleOf(id) }).locator(".qplace");
const linksOf = (line: Locator) => line.getByRole("link").evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute("href")]));

test("5.9b AC-1, AC-2, AC-4: a row links its author, universe and series; a book with no series draws no series link", FLOOR, async ({ page }, info) => {
  await open(page);
  await expect(place(page, RANKED[0])).toHaveText("Top Author · Top World · Top Cycle #3");
  expect(await linksOf(place(page, RANKED[0]))).toEqual([
    ["Top Author", `/books/authors/${PL.au}`], ["Top World", `/books/universes/${PL.un}`], ["Top Cycle", `/books/series/${PL.se}`],
  ]);
  // The series link is named by the series alone: the #3 is outside it.
  await expect(place(page, RANKED[0]).getByRole("link", { name: "Top Cycle", exact: true })).toBeVisible();
  await expect(place(page, RANKED[1])).toHaveText("Top Author");
  expect(await linksOf(place(page, RANKED[1]))).toEqual([["Top Author", `/books/authors/${PL.au}`]]);
  // The row's own links are still the title and the handle, and no place link is inside either.
  await expect(rows(page).first().locator("a a, button a")).toHaveCount(0);
  for (const link of await place(page, RANKED[0]).getByRole("link").all()) {
    expect((await link.boundingBox())!.height, "each place link is 24px or more").toBeGreaterThanOrEqual(24);
  }
  await floor(page);
  await screenshot(page, info, "5.9b-top-books-links");
});

test("5.9b AC-3: a press on a place link opens its page and starts no drag: the ranking is as it was", ONCE, async ({ page }) => {
  await open(page);
  const link = place(page, RANKED[0]).getByRole("link", { name: "Top Cycle", exact: true });
  await hydrated(rows(page).first().getByRole("button", { name: /^Reorder / }));
  await link.click();
  await expect(page).toHaveURL(new RegExp(`/books/series/${PL.se}$`));
  expect(await stored()).toEqual(START);
  await page.goBack();
  await expect(titles(page)).toHaveText([...RANKED, ...UNRANKED].map(titleOf));
  await expect(page.locator(".toast")).toHaveCount(0);
  expect(await stored()).toEqual(START);
});

// --- Task 6.36 (TASK-178): on the desktop the list starts under the heading, as on a tablet --------------------------

const DESKTOP = [1024, 1280] as const;
const SCHEMES = ["light", "dark"] as const;

/** `under` starts below the heading and no more than 1.5rem from it (AC-1); returns both boxes. */
async function expectUnderHeading(page: Page, under: Locator, where: string) {
  const head = (await page.locator(".top-head").boundingBox())!;
  const box = (await under.boundingBox())!;
  const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  const gap = box.y - (head.y + head.height);
  expect(gap, `${where}: below the heading`).toBeGreaterThanOrEqual(0);
  expect(gap, `${where}: ${gap}px under the heading`).toBeLessThanOrEqual(1.5 * rem);
  return { head, box };
}

/**
 * Puts static markup in place of the loaded page's <main>, so it gets the real CSS, fonts and width. The page is
 * hydrated first: swapped earlier, React would regenerate the page over it.
 */
async function swapMain(page: Page, element: ReactElement) {
  await hydrated(page.getByRole("combobox", { name: "Year" }));
  await page.evaluate((markup) => { document.querySelector("main")!.outerHTML = markup; }, renderToStaticMarkup(element));
}

test("6.36 AC-1, AC-2: at 1024 and 1280px, light and dark, the first row sits within 1.5rem of the heading in 1987, 1986 and No year; the rail stays right and sticks; the floor", ONCE, async ({ page }, info) => {
  test.slow();
  const years = [
    { name: "more than ten reads", url: PAGE },
    { name: "ten or fewer reads", url: `/books/top?year=${SORT_YEAR}` },
    { name: "No year", url: "/books/top?year=none" },
  ];
  for (const width of DESKTOP) {
    for (const colorScheme of SCHEMES) {
      await page.emulateMedia({ colorScheme });
      for (const year of years) {
        const where = `${year.name} at ${width} ${colorScheme}`;
        // Taller than any of the three lists: the height the page has to spare is what opened the gap.
        await page.setViewportSize({ width, height: 1600 });
        await open(page, year.url);
        await expectUnderHeading(page, rows(page).first(), where);
        const list = (await page.locator(".top-list").boundingBox())!;
        const rail = (await page.locator(".top-ctl").boundingBox())!;
        expect(rail.x, `${where}: the rail is right of the list`).toBeGreaterThan(list.x + list.width - 1);
      }

      // The long year at an ordinary height: the same gap, and the rail holds its offset as the list scrolls.
      await page.setViewportSize({ width, height: 800 });
      await open(page);
      await expectUnderHeading(page, rows(page).first(), `1987 at ${width}x800 ${colorScheme}`);
      await floor(page);
      await screenshot(page, info, `top-books-gap-${width}-${colorScheme}`);
      const stick = await page.locator(".top-ctl").evaluate((el) => {
        const s = getComputedStyle(el);
        return { position: s.position, top: parseFloat(s.top) };
      });
      expect(stick.position).toBe("sticky");
      await page.evaluate(() => window.scrollTo(0, 400));
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(400);
      expect(Math.abs((await page.locator(".top-ctl").boundingBox())!.y - stick.top), `the rail sticks at ${width} ${colorScheme}`)
        .toBeLessThanOrEqual(1);
    }
  }
});

test("6.36 AC-2: the empty state sits under the heading at 1024 and 1280px, light and dark", ONCE, async ({ page }, info) => {
  for (const width of DESKTOP) {
    for (const colorScheme of SCHEMES) {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ colorScheme });
      await open(page);
      // The test user always has reads, so the empty state's frame is drawn in the page's place, holding a line
      // and a button as the page's does.
      await swapMain(page, createElement(TopEmpty, null,
        createElement("p", null, "No finished books yet."),
        createElement("a", { href: "/books/list", className: "btn" }, "Open the Library")));
      const { head, box } = await expectUnderHeading(page, page.locator(".top-empty"), `empty at ${width} ${colorScheme}`);
      expect(Math.abs(box.x - head.x), `empty at ${width}: in the heading's column`).toBeLessThanOrEqual(1);
      await floor(page);
      await screenshot(page, info, `top-books-empty-${width}-${colorScheme}`);
    }
  }
});

test("6.36: the error state sits under the heading at 1024 and 1280px, light and dark, and stacks as before on the phone", ONCE, async ({ page }, info) => {
  const error = createElement(TopError, { error: new Error("e2e"), reset: () => {} });
  const said = page.locator(".top-page .plan-error");
  const retry = page.getByRole("button", { name: "Try again" });
  for (const width of DESKTOP) {
    for (const colorScheme of SCHEMES) {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ colorScheme });
      await open(page);
      await swapMain(page, error);
      const { head, box } = await expectUnderHeading(page, said, `error at ${width} ${colorScheme}`);
      const button = (await retry.boundingBox())!;
      expect(Math.abs(box.x - head.x), `error at ${width}: the message is in the heading's column`).toBeLessThanOrEqual(1);
      expect(Math.abs(button.x - head.x), `error at ${width}: so is Try again`).toBeLessThanOrEqual(1);
      expect(button.y, `error at ${width}: Try again is under the message`).toBeGreaterThanOrEqual(box.y + box.height);
      await floor(page);
      await screenshot(page, info, `top-books-error-${width}-${colorScheme}`);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await swapMain(page, error);
  const head = (await page.locator(".top-head").boundingBox())!;
  const box = (await said.boundingBox())!;
  const button = (await retry.boundingBox())!;
  // The message's own 1rem margins: above it, and below it before the button.
  expect(Math.abs(box.y - (head.y + head.height) - 16), "390: heading to message").toBeLessThanOrEqual(1);
  expect(button.y - (box.y + box.height), "390: message to Try again").toBeGreaterThanOrEqual(15);
  expect(button.width, "390: Try again keeps its own width").toBeLessThan(head.width / 2);
});

test("6.36 AC-3: at 360, 390 and 834px the page stacks as before: heading, controls, list", ONCE, async ({ page }) => {
  for (const [width, height] of [[360, 780], [390, 844], [834, 1112]] as const) {
    await page.setViewportSize({ width, height });
    await open(page);
    expect(await page.locator(".top-page").evaluate((el) => getComputedStyle(el).display), `${width}`).toBe("block");
    const head = (await page.locator(".top-head").boundingBox())!;
    const ctl = (await page.locator(".top-ctl").boundingBox())!;
    const list = (await page.locator(".top-list").boundingBox())!;
    expect(Math.abs(ctl.x - head.x), `${width}: controls under the heading`).toBeLessThanOrEqual(1);
    expect(Math.abs(list.x - head.x), `${width}: list under the heading`).toBeLessThanOrEqual(1);
    // As measured before the fix: 4px under the heading, 16px under the rules line.
    expect(Math.abs(ctl.y - (head.y + head.height) - 4), `${width}: heading to controls`).toBeLessThanOrEqual(1);
    expect(Math.abs(list.y - (ctl.y + ctl.height) - 16), `${width}: controls to list`).toBeLessThanOrEqual(1);
  }
});

test("6.36 AC-4: the loading skeleton's list starts under its heading at 1024px, where the loaded list does", ONCE, async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 1600 });
  await open(page);
  const loaded = (await page.locator(".top-list").boundingBox())!;
  await swapMain(page, createElement(TopLoading));
  const { box } = await expectUnderHeading(page, page.locator(".top-list"), "the skeleton at 1024");
  expect(Math.abs(box.x - loaded.x), "the skeleton's list is in the loaded list's column").toBeLessThanOrEqual(1);
});
