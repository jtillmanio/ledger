// @area: books
// Task 5.36 (TASK-216, D-218; F-68): finishing a book puts the series' next one On deck, and the finish toast
// says so with a chip, *On deck: <title>*, which takes the book back off with its own Undo. In a real browser
// against the TEST database. The placement and the take-back's writes are test/on-deck-next.test.ts (TASK-215);
// this proves the chip: where it sits, that a tap or Enter writes the take-back, that its Undo puts the book
// back On deck last, that a finish that placed nothing draws the toast as before, that In flight's *Finished*
// carries it too (the books dashboard's is in books-dashboard.spec.ts), and the UX floor at 390px. The books are
// made here under a word the rest of the suite doesn't use and put back before every test.
import { expect, test, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { testSql, type TestSql } from "../db";
import {
  FEEL_MOTION, computedStyle, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot,
  toastSettled, tokenColour,
} from "./helpers";

const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria",
  "target-size", "label", "aria-dialog-name", "aria-required-children", "aria-required-parent",
];
const BEHAVIOUR = { tag: "@at-w390-light" };
// The roadmap Check: reachable by keyboard at 390 and 1280px.
const KEYBOARD = { tag: ["@at-w390-light", "@at-w1280-light"] };

const WORD = "quilldeck";
const AUTHOR = { id: "e2e-od-author", name: "E2E Quilldeck Author" };
const SERIES = { id: "e2e-od-series", name: "E2E Quilldeck Series" };
const BOOKS = ["One", "Two", "Three", "Four"].map((n, i) => ({ id: `e2e-od-${i + 1}`, title: `E2E Quilldeck Book ${n}`, n: i + 1 }));
const [, TWO, THREE, FOUR] = BOOKS;
/** Two books already On deck, so book 3 lands behind them. */
const DECK = [{ id: "e2e-od-deck-a", title: "E2E Quilldeck Deck A" }, { id: "e2e-od-deck-b", title: "E2E Quilldeck Deck B" }];
const IDS = [...BOOKS.map((b) => b.id), ...DECK.map((b) => b.id)];

async function db<T>(work: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

const clean = () => db(async (sql) => {
  await sql`DELETE FROM books WHERE id = ANY(${IDS}::text[])`;
  await sql`DELETE FROM book_series WHERE id = ${SERIES.id}`;
  await sql`DELETE FROM authors WHERE id = ${AUTHOR.id}`;
});

// Book One read, Book Two Reading, Three and Four to read; the series not followed; two books On deck.
test.beforeEach(async () => {
  await clean();
  await db(async (sql) => {
    await sql`INSERT INTO authors (id, name) VALUES (${AUTHOR.id}, ${AUTHOR.name})`;
    await sql`INSERT INTO book_series (id, name, author_id, total_books) VALUES (${SERIES.id}, ${SERIES.name}, ${AUTHOR.id}, 4)`;
    for (const b of BOOKS) {
      await sql`INSERT INTO books (id, title, author_id, series_id, series_position) VALUES (${b.id}, ${b.title}, ${AUTHOR.id}, ${SERIES.id}, ${b.n})`;
    }
    for (const b of DECK) await sql`INSERT INTO books (id, title, author_id) VALUES (${b.id}, ${b.title}, ${AUTHOR.id})`;
    await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
              VALUES (${E2E_USER}, ${BOOKS[0].id}, 'read', '2026-03-17', 'exact')`;
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision) VALUES (${E2E_USER}, ${BOOKS[0].id}, '2026-03-17', 'exact')`;
    await sql`INSERT INTO book_status (user_id, book_id, status, started_on, started_on_precision)
              VALUES (${E2E_USER}, ${TWO.id}, 'reading', '2026-11-01', 'exact')`;
    for (const b of [THREE, FOUR, ...DECK]) await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${b.id}, 'to_read')`;
    for (const b of DECK) {
      await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${b.id}, 'on_deck',
        (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = 'on_deck'))`;
    }
  });
});
test.afterAll(clean);

/** Our books On deck, in rank, `[id, ordinal]`. */
const deckOf = () => db(async (sql) => (await sql`SELECT book_id, ordinal FROM reading_plan
  WHERE user_id = ${E2E_USER} AND period = 'on_deck' AND book_id = ANY(${IDS}::text[]) ORDER BY ordinal`)
  .map((r) => [r.book_id, r.ordinal] as [string, number]));
const deckIds = () => deckOf().then((rows) => rows.map((r) => r[0]));
const statusOf = (id: string) => db((sql) => sql`SELECT status FROM book_status WHERE user_id = ${E2E_USER} AND book_id = ${id}`)
  .then((rows) => rows[0]?.status);
const seriesFollow = () => db((sql) => sql`SELECT state FROM series_follows WHERE user_id = ${E2E_USER} AND series_id = ${SERIES.id}`)
  .then((rows) => rows[0]?.state);

const toast = (page: Page) => page.locator(".toast");
const deckChip = (page: Page, title = THREE.title) => toast(page).getByRole("button", { name: `Take off On deck: ${title}` });
const more = (page: Page) => toast(page).getByRole("button", { name: /^\+\d+ · Follow…$/ });
const rankChip = (page: Page) => toast(page).getByRole("button", { name: /^Rank it in \d{4}$/ });

async function openLibrary(page: Page) {
  await page.goto(`/books/list?q=${WORD}`);
  await expect(bookRow(page, TWO.title)).toHaveCount(1);
}
const bookRow = (page: Page, title: string) =>
  page.locator(".book-row", { has: page.locator(".row-title", { hasText: title }) });

/** Sets a Reading book to Read from its Library row's status control. */
async function finishInLibrary(page: Page, title = TWO.title) {
  const row = bookRow(page, title);
  const toggle = row.locator(".status-toggle");
  await hydrated(toggle);
  await toggle.click();
  await row.getByRole("group", { name: `Status of ${title}` }).getByRole("button", { name: "Read", exact: true }).click();
  await row.getByRole("button", { name: "Save" }).click();
  await expect(toast(page).locator(".toast-label")).toHaveText(`${title}: read`);
}

test("a finish from the Library puts book 3 On deck third and the toast's chip names it; Enter after F6 takes it off, its Undo puts it back last (AC-2)", KEYBOARD, async ({ page }) => {
  await openLibrary(page);
  await finishInLibrary(page);
  await expect.poll(deckIds).toEqual([...DECK.map((b) => b.id), THREE.id]);
  expect(await statusOf(FOUR.id)).toBe("to_read");
  await expect(deckChip(page)).toBeVisible();
  // The chip is on the toast in place of Now reading: no such label, and the follow is behind +N.
  await expect(toast(page).getByRole("group", { name: "Now reading" })).toHaveCount(0);
  await expect(more(page)).toHaveText("+2 · Follow…");

  // F6 into the toast, Tab past Undo and Rank it to the chip; Enter writes the take-back.
  await page.keyboard.press("F6");
  await expect(toast(page).getByRole("button", { name: "Undo" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(rankChip(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(deckChip(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(toast(page).locator(".toast-label")).toHaveText(`${THREE.title}: off On deck`);
  await expect(toast(page).locator(".toast-detail")).toHaveText("back to Someday");
  await expect.poll(deckIds).toEqual(DECK.map((b) => b.id));
  // The follow the finish made stays, and the finish stands.
  expect(await seriesFollow()).toBe("reading");
  expect(await statusOf(TWO.id)).toBe("read");
  expect(await statusOf(THREE.id)).toBe("to_read");

  // Its Undo puts book 3 back On deck behind the other two.
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect.poll(deckIds).toEqual([...DECK.map((b) => b.id), THREE.id]);

  // After a reload, Up next's On deck lists what the last action left, book 3 last of ours.
  await page.goto("/books/status?tab=next");
  await expect(page.locator('section[data-plan="on_deck"] ol.queue > li').filter({ hasText: WORD }))
    .toContainText([DECK[0].title, DECK[1].title, THREE.title]);
});

test("tapping the chip takes book 3 off On deck; the series stays Reading and book 4 was never placed (AC-2)", BEHAVIOUR, async ({ page }) => {
  await openLibrary(page);
  await finishInLibrary(page);
  await deckChip(page).click();
  await expect(toast(page).locator(".toast-label")).toHaveText(`${THREE.title}: off On deck`);
  await expect.poll(deckIds).toEqual(DECK.map((b) => b.id));
  expect(await seriesFollow()).toBe("reading");
  // Taking it back off hands the toast's slot back to Now reading: the series' chip is the toast's again.
  await expect(toast(page).getByRole("group", { name: "Now reading" }).getByRole("button").first())
    .toHaveAccessibleName(`Stop following ${SERIES.name} · series`);
  await page.goto("/books/status?tab=next");
  await expect(page.locator('section[data-plan="on_deck"] ol.queue > li').filter({ hasText: WORD }))
    .toHaveCount(DECK.length);
});

test("a finish that placed nothing draws the toast as before: book 4 of 4, and book 3 already in 2027-Q1 (AC-3)", BEHAVIOUR, async ({ page }) => {
  // Book 3 planned: nothing is placed, and never book 4.
  await db((sql) => sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${THREE.id}, '2027-Q1',
    (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = '2027-Q1'))`);
  await openLibrary(page);
  await finishInLibrary(page);
  await expect.poll(() => seriesFollow()).toBe("reading");
  await expect(toast(page).locator(".toast-chip")).toHaveText([/^Rank it in \d{4}$/, `Stop following ${SERIES.name} · series ×`, "+1 · Follow…"]);
  await expect(toast(page).getByRole("button", { name: /^Take off On deck/ })).toHaveCount(0);
  await expect(toast(page).getByRole("group", { name: "Now reading" })).toBeVisible();
  expect(await deckIds()).toEqual(DECK.map((b) => b.id));

  // Book 4 of 4: nothing left in the series.
  await db(async (sql) => {
    await sql`UPDATE book_status SET status = 'read', finished_on = '2026-11-01', finished_on_precision = 'exact'
              WHERE user_id = ${E2E_USER} AND book_id = ANY(${[TWO.id, THREE.id]}::text[])`;
    await sql`UPDATE book_status SET status = 'reading', started_on = '2026-11-02', started_on_precision = 'exact'
              WHERE user_id = ${E2E_USER} AND book_id = ${FOUR.id}`;
    await sql`DELETE FROM reading_plan WHERE user_id = ${E2E_USER} AND book_id = ${THREE.id}`;
  });
  await openLibrary(page);
  await finishInLibrary(page, FOUR.title);
  await expect(toast(page).getByRole("button", { name: /^Take off On deck/ })).toHaveCount(0);
  expect(await deckIds()).toEqual(DECK.map((b) => b.id));
});

test("In flight's Finished carries the chip too (AC-4)", BEHAVIOUR, async ({ page }) => {
  await page.goto("/books/status");
  const finish = page.getByRole("button", { name: `Finished ${TWO.title}`, exact: true });
  await hydrated(finish);
  await finish.click();
  await expect(toast(page).locator(".toast-label")).toHaveText(`${TWO.title}: read`);
  await expect(deckChip(page)).toBeVisible();
  await expect.poll(deckIds).toEqual([...DECK.map((b) => b.id), THREE.id]);
  await deckChip(page).click();
  await expect(toast(page).locator(".toast-label")).toHaveText(`${THREE.title}: off On deck`);
  await expect.poll(deckIds).toEqual(DECK.map((b) => b.id));
});

test("the chip and its toast meet the floor: a named button 44px tall, contrast, axe, nothing on --danger, no slide under reduced motion (AC-6)", FEEL_MOTION, async ({ page }, info) => {
  await openLibrary(page);
  await finishInLibrary(page);
  const chip = deckChip(page);
  await expect(chip).toBeVisible();
  expect(await chip.evaluate((el) => el.tagName)).toBe("BUTTON");
  await toastSettled(page);
  for (const button of await toast(page).locator(".toast-chip").all()) {
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  const { "border-top-color": border } = await computedStyle(chip, ["border-top-color"]);
  expect(border).not.toBe("");
  for (const token of ["--danger", "--ready"]) expect(border).not.toBe(await tokenColour(page, token));
  for (const el of await toast(page).locator("*").all()) {
    const { color, "background-color": bg } = await computedStyle(el, ["color", "background-color"]);
    expect(color).not.toBe(await tokenColour(page, "--danger"));
    expect(bg).not.toBe(await tokenColour(page, "--danger"));
  }
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE, ".toast-region");
  expect(await contrastFailures(page)).toEqual([]);
  if (await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)) {
    expect((await computedStyle(toast(page), ["animation-name"]))["animation-name"]).toBe("none");
  }
  await screenshot(page, info, "finish-on-deck-chip");
});
