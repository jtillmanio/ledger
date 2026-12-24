// @area: books
// Task 5.26 (TASK-173): plan a reread, in a real browser against the TEST database. A Read book's ⋯ in the
// Library carries *Plan for…*, which opens the plan picker for a reread: the book stays Read, the toast says
// *Reread planned for Q3 2030* and its Undo takes the row back out. The plan page's quarter lists it tagged
// *Reread*, and *Move* to Someday takes the reread off the plan and leaves the book Read. The plan sheet's search
// lists a Read book tagged *Reread* and places it as one. The data rules are test/plan-reread.test.ts. The books
// are made here under a word the rest of the suite doesn't use, and put back before every test.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { today } from "../../src/lib/finish-date";
import { easternYear } from "../../src/lib/settings";
import { testSql, type TestSql } from "../db";
import {
  FEEL, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot,
} from "./helpers";

const AXE = [
  "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role", "aria-prohibited-attr",
  "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria", "target-size", "label",
  "nested-interactive", "aria-dialog-name", "aria-required-children", "aria-required-parent",
];
/** The roadmap Check's browser half: at 390px. */
const AT_390 = { tag: "@at-w390-light" };

/** The last year the picker offers (this year and the four after it), so no other spec plans there. */
const YEAR = easternYear() + 4;
const QUARTER = `${YEAR}-Q3`;
const WORD = "quillreread";
const READ = { id: "e2e-reread-read", title: "E2E Quillreread Read Book" };
const TO_READ = { id: "e2e-reread-to-read", title: "E2E Quillreread To Read Book" };
/** Two To read books already On deck (task 5.39), so a reread put there lands third. */
const DECK = [
  { id: "e2e-reread-deck-a", title: "E2E Quillreread Deck A" },
  { id: "e2e-reread-deck-b", title: "E2E Quillreread Deck B" },
];
/** A second Read book, planned again for the quarter you're in only where a test says so (task 5.32). */
const AGAIN = { id: "e2e-reread-again", title: "E2E Quillreread Read Twice Book" };
const IDS = [READ.id, TO_READ.id, AGAIN.id, ...DECK.map((b) => b.id)];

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
});

test.beforeEach(async () => {
  await clean();
  await db(async (sql) => {
    await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES
      (${READ.id}, ${READ.title}, 100000, 'stated'), (${TO_READ.id}, ${TO_READ.title}, 80000, 'stated'),
      (${DECK[0].id}, ${DECK[0].title}, 70000, 'stated'), (${DECK[1].id}, ${DECK[1].title}, 60000, 'stated'),
      (${AGAIN.id}, ${AGAIN.title}, 90000, 'stated')`;
    for (const b of DECK) {
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${b.id}, 'to_read')`;
    }
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${TO_READ.id}, 'to_read')`;
    await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
      VALUES (${E2E_USER}, ${READ.id}, 'read', '2025-06-01', 'exact'), (${E2E_USER}, ${AGAIN.id}, 'read', '2025-07-01', 'exact')`;
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision)
      VALUES (${E2E_USER}, ${READ.id}, '2025-06-01', 'exact'), (${E2E_USER}, ${AGAIN.id}, '2025-07-01', 'exact')`;
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${TO_READ.id}, ${QUARTER}, 1)`;
    // On deck is ranked (task 5.33): the two books go in at the end of whatever is there.
    for (const b of DECK) {
      await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${b.id}, 'on_deck',
        (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = 'on_deck'))`;
    }
  });
});
test.afterAll(clean);

/** The Read book's plan rows, `[period, ordinal, reread]`. */
const planOf = (id: string) => db(async (sql) => (await sql`SELECT period, ordinal, reread FROM reading_plan
  WHERE user_id = ${E2E_USER} AND book_id = ${id} ORDER BY period`).map((r) => [r.period, r.ordinal, r.reread]));
/** Its status and reads: what planning a reread never changes. */
const readState = () => db(async (sql) => {
  const [s] = await sql`SELECT status, finished_on::text AS finished_on FROM book_status WHERE user_id = ${E2E_USER} AND book_id = ${READ.id}`;
  const reads = await sql`SELECT finished_on::text AS finished_on, year_rank FROM read_events WHERE book_id = ${READ.id} ORDER BY id`;
  return { s, reads: reads.map((r) => [r.finished_on, r.year_rank]) };
});
const STATE = { s: { status: "read", finished_on: "2025-06-01" }, reads: [["2025-06-01", null]] };
const reread = () => db((sql) => sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, reread)
  VALUES (${E2E_USER}, ${READ.id}, ${QUARTER}, 2, true)`);

const libraryRow = (page: Page, title: string) =>
  page.locator("article.book-row").filter({ has: page.locator(".row-title", { hasText: new RegExp(`^${title}$`) }) });
const toast = (page: Page) => page.locator(".toast");
const chip = (sheet: Locator, name: string | number) => sheet.getByRole("button", { name: new RegExp(`^${name}`) });
const primary = (sheet: Locator) => sheet.locator(".pp .btnrow .btn:not(.sec)");

async function openLibrary(page: Page) {
  await page.goto(`/books/list?q=${WORD}`);
  await expect(libraryRow(page, READ.title)).toHaveCount(1);
}

/** Opens the Read row's ⋯ and answers it with the menu. */
async function openMenu(page: Page) {
  const more = libraryRow(page, READ.title).getByRole("button", { name: `More for ${READ.title}` });
  await hydrated(more);
  await more.click();
  return { more, menu: page.getByRole("menu", { name: `More for ${READ.title}` }) };
}

async function openPicker(page: Page) {
  const { more, menu } = await openMenu(page);
  await menu.getByRole("menuitem", { name: "Plan for…" }).click();
  const sheet = page.getByRole("dialog", { name: READ.title });
  await expect(sheet).toBeVisible();
  await expect(sheet.locator(".pp-sum").first()).toBeVisible();
  return { more, sheet };
}

async function openQuarter(page: Page) {
  await page.goto(`/books/plan?year=${YEAR}`);
  const summary = page.locator(`button.plan-sum[data-period="${QUARTER}"]`);
  await hydrated(summary);
  await summary.click();
  const open = page.locator(`.plan-open[data-period="${QUARTER}"]`);
  await expect(open).toBeVisible();
  return open;
}

test("Check: Plan for… is in a Read book's ⋯; it plans a reread, the book stays Read, and Undo takes it back (AC-1, AC-4)", AT_390, async ({ page }) => {
  await openLibrary(page);
  const row = libraryRow(page, READ.title);
  // Read, with its finish date (AC-2).
  await expect(row.getByRole("button", { name: /^Status: / })).toHaveText("Status: read Jun 2025");
  const { menu } = await openMenu(page);
  await expect(menu.getByRole("menuitem", { name: "Plan for…" })).toBeVisible();
  await page.keyboard.press("Escape");

  const { more, sheet } = await openPicker(page);
  await expect(sheet.locator(".bdg")).toHaveText("Read · reread not planned");
  // On deck is offered to a Read book too (task 5.39, D-218): its Check test is below.
  await expect(chip(sheet, "On deck")).toBeVisible();
  await expect(chip(sheet, "Someday")).toBeVisible();
  await chip(sheet, YEAR).click();
  // Q3 isn't open (task 5.34, D-210: a quarter years ahead takes no book until it opens): its chip is closed, with the
  // day it opens (TASK-211), so the reread is planned in the year itself, which always is.
  await expect(chip(sheet.getByRole("group", { name: `Quarter of ${YEAR}` }), "Q3")).toHaveAttribute("aria-disabled", "true");
  await expect(chip(sheet.getByRole("group", { name: `Quarter of ${YEAR}` }), "Q3")).toContainText("Opens");
  await chip(sheet.getByRole("group", { name: `Quarter of ${YEAR}` }), "No quarter yet").click();
  await expect(primary(sheet)).toHaveText(`Move to ${YEAR}`);
  // The preview counts its 100k against the year, beside the 80k already in its Q3.
  await expect(sheet.locator(".pp-figure")).toHaveText(/^180k of /);
  await primary(sheet).click();

  await expect(toast(page).locator(".toast-label")).toHaveText(`Reread planned for ${YEAR}`);
  await expect(sheet).toHaveCount(0);
  // Focus comes back to the ⋯ (AC-5).
  await expect(more).toBeFocused();
  await expect.poll(() => planOf(READ.id)).toEqual([[String(YEAR), null, true]]);
  expect(await readState()).toEqual(STATE);
  await expect(row.getByRole("button", { name: /^Status: / })).toHaveText("Status: read Jun 2025");

  // Undo removes the row it wrote and nothing else (AC-4).
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => planOf(READ.id)).toEqual([]);
  expect(await planOf(TO_READ.id)).toEqual([[QUARTER, 1, false]]);
  expect(await readState()).toEqual(STATE);
});

test("the plan page lists the reread tagged Reread; Move to Someday takes it off and leaves the book Read (AC-3)", AT_390, async ({ page }) => {
  await reread();
  const open = await openQuarter(page);
  const row = open.locator(`li.plan-row[data-book="${READ.id}"]`);
  await expect(row.locator(".plan-reread")).toHaveText("Reread");
  await expect(open.locator(`li.plan-row[data-book="${TO_READ.id}"] .plan-reread`)).toHaveCount(0);

  const move = row.getByRole("button", { name: `Move ${READ.title}` });
  await move.click();
  const sheet = page.getByRole("dialog", { name: READ.title });
  await expect(sheet.locator(".bdg")).toHaveText(`reread · Q3 ${YEAR}`);
  await chip(sheet, "Someday").click();
  await expect(sheet.locator(".pp-preview")).toHaveText("Someday takes the reread off the plan. The book stays Read.");
  await primary(sheet).click();
  await expect(toast(page).locator(".toast-label")).toHaveText("Reread taken off the plan");
  await expect.poll(() => planOf(READ.id)).toEqual([]);
  expect(await readState()).toEqual(STATE);
  expect(await planOf(TO_READ.id)).toEqual([[QUARTER, 1, false]]);
  await expect(page.locator(`li.plan-row[data-book="${READ.id}"]`)).toHaveCount(0);
});

test("the plan sheet's search lists a Read book tagged Reread and places it as a reread", AT_390, async ({ page }) => {
  await page.goto(`/books/plan?year=${YEAR}`);
  // The year's sheet: its quarters aren't open yet (task 5.34), and the bare year takes the reread.
  const opener = page.locator(`button[data-plan-target="${YEAR}"]`).first();
  await hydrated(opener);
  await opener.click();
  const panel = page.locator('.sheet[role="dialog"], aside.plan-side');
  await expect(panel).toBeVisible();
  await panel.getByRole("searchbox", { name: "Title or author" }).fill(WORD);
  const match = panel.locator(`section.ps-matches li.ps-row[data-book="${READ.id}"]`);
  await expect(match.locator(".ps-tag")).toHaveText("Reread");
  await expect(match.locator(".ps-why")).toHaveText("Read");
  await match.locator(`button.ps-chip[data-to="${YEAR}"]`).click();
  await expect(match.locator(".ps-done")).toHaveText(new RegExp(`^✓ In ${YEAR} · Undo`));
  await expect.poll(() => planOf(READ.id)).toEqual([[String(YEAR), null, true]]);
  expect(await readState()).toEqual(STATE);
  await match.locator(".ps-done").getByRole("button", { name: /^Undo/ }).click();
  await expect.poll(() => planOf(READ.id)).toEqual([]);
});

test("the ⋯, the picker and the Reread row meet the floor at every width (AC-5)", FEEL, async ({ page }, info) => {
  await openLibrary(page);
  const { more, menu } = await openMenu(page);
  const item = menu.getByRole("menuitem", { name: "Plan for…" });
  await expect(item).toBeVisible();
  expect(await item.evaluate((el) => el.tagName)).toBe("BUTTON");
  await expectNoAxeViolations(page, AXE);
  await screenshot(page, info, "plan-reread-menu");

  await item.click();
  const sheet = page.getByRole("dialog", { name: READ.title });
  await expect(sheet.locator(".pp-sum").first()).toBeVisible();
  await chip(sheet, YEAR).click();
  // The year's preview: its quarters aren't open yet (task 5.34), each chip says when it opens.
  await chip(sheet.getByRole("group", { name: `Quarter of ${YEAR}` }), "No quarter yet").click();
  await expect(sheet.locator(".pp-figure")).toBeVisible();
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "plan-reread-picker");
  // Closing without a move puts focus back on the ⋯.
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(more).toBeFocused();

  await reread();
  const open = await openQuarter(page);
  await expect(open.locator(`li.plan-row[data-book="${READ.id}"] .plan-reread`)).toBeVisible();
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "plan-reread-plan-row");
});

// ---- Task 5.39 (TASK-221, D-218): a reread On deck, in the picker and on the three screens that list On deck ----

const NOW_Q = Math.floor((Number(today().slice(5, 7)) - 1) / 3) + 1;
/** The quarter you're in: the one quarter open on every day (task 5.34), so *Move here* has a target. */
const THIS_QUARTER = `${easternYear()}-Q${NOW_Q}`;
const BOTH = { tag: ["@at-w390-light", "@at-w1280-light"] };

/** The seeded books On deck, `[book, ordinal, reread]`, in rank, and the Read book's among them. */
const deckOf = () => db(async (sql) => (await sql`SELECT book_id, ordinal, reread FROM reading_plan
  WHERE user_id = ${E2E_USER} AND period = 'on_deck' AND book_id = ANY(${IDS}::text[]) ORDER BY ordinal`)
  .map((r) => [r.book_id, r.ordinal, r.reread] as [string, number, boolean]));
const deckIds = () => deckOf().then((rows) => rows.map((r) => r[0]));
const deckRow = (page: Page, title: string) =>
  page.locator("article.deck-row").filter({ has: page.locator(".row-title", { hasText: title }) });
const SEEDED = [DECK[0].id, DECK[1].id];

/** The Read book put On deck behind the two seeded ones, as the picker writes it. */
const readOnDeck = () => db((sql) => sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, reread)
  VALUES (${E2E_USER}, ${READ.id}, 'on_deck', (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan
    WHERE user_id = ${E2E_USER} AND period = 'on_deck'), true)`);

/** Plans the Read book On deck through the Library's ⋯ and the picker; answers the toast. */
async function planOnDeck(page: Page) {
  await openLibrary(page);
  const { sheet } = await openPicker(page);
  await expect(chip(sheet, "On deck")).toBeVisible();
  await chip(sheet, "On deck").click();
  await expect(primary(sheet)).toHaveText("Move to On deck");
  await primary(sheet).click();
  await expect(toast(page).locator(".toast-label")).toHaveText("Reread planned for On deck");
  await expect(sheet).toHaveCount(0);
}

test("Check (5.39): Plan for… on a Read book offers On deck; it lands third, a reread, still Read; the dashboard lists it tagged Reread (AC-1)", BOTH, async ({ page }) => {
  await planOnDeck(page);
  await expect.poll(deckIds).toEqual([...SEEDED, READ.id]);
  const placed = await deckOf();
  expect(placed.map((r) => r[2])).toEqual([false, false, true]);
  expect(placed[2][1]).toBe(placed[1][1] + 1);
  expect(await readState()).toEqual(STATE);
  await expect(libraryRow(page, READ.title).getByRole("button", { name: /^Status: / })).toHaveText("Status: read Jun 2025");

  await page.goto("/books");
  await expect(page.locator("article.deck-row").nth(2).locator(".row-title")).toContainText(READ.title);
  await expect(deckRow(page, READ.title).locator(".bdg")).toHaveText("Reread");
  await expect(deckRow(page, DECK[0].title).locator(".bdg")).toHaveCount(0);

  // The Library's plan order tags it too, and leaves a To read book untagged.
  await page.goto(`/books/list?q=${WORD}&sort=plan`);
  await expect(libraryRow(page, READ.title).locator(".bdg.dn", { hasText: "Reread" })).toBeVisible();
  await expect(libraryRow(page, DECK[0].title).locator(".bdg.dn", { hasText: "Reread" })).toHaveCount(0);
});

test("the toast's Undo takes the reread off On deck and the book stays Read; a To read book's picker is as it was (AC-2)", AT_390, async ({ page }) => {
  await planOnDeck(page);
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => planOf(READ.id)).toEqual([]);
  expect(await deckIds()).toEqual(SEEDED);
  expect(await readState()).toEqual(STATE);

  // A To read book: the same chip, the old words.
  await page.goto(`/books/list?q=${WORD}`);
  const more = libraryRow(page, TO_READ.title).getByRole("button", { name: `More for ${TO_READ.title}` });
  await hydrated(more);
  await more.click();
  await page.getByRole("menu", { name: `More for ${TO_READ.title}` }).getByRole("menuitem", { name: "Plan for…" }).click();
  const sheet = page.getByRole("dialog", { name: TO_READ.title });
  await expect(sheet.locator(".pp-sum").first()).toBeVisible();
  await chip(sheet, "On deck").click();
  await primary(sheet).click();
  await expect(toast(page).locator(".toast-label")).toHaveText("Moved to On deck");
  await expect.poll(deckIds).toEqual([...SEEDED, TO_READ.id]);
});

test("Up next's On deck lists the reread tagged with its handle, ⋯ and a Read status; Move up moves it and the dashboard follows (AC-3)", BOTH, async ({ page }) => {
  await readOnDeck();
  await page.goto("/books/status?tab=next");
  const deck = page.locator('section[data-plan="on_deck"]');
  const row = deck.locator("ol.queue > li").filter({ hasText: READ.title });
  await expect(row.locator(".bdg", { hasText: "Reread" })).toBeVisible();
  await expect(deck.locator("ol.queue > li").filter({ hasText: DECK[0].title }).locator(".bdg", { hasText: "Reread" })).toHaveCount(0);
  await expect(row.getByRole("button", { name: new RegExp(`^Reorder ${READ.title}`) })).toBeVisible();
  // A Read book's control says Read with its finish date, not To read.
  await expect(row.getByRole("button", { name: /^Status: / })).toHaveText("Status: read Jun 2025");

  const more = row.getByRole("button", { name: new RegExp(`^More for ${READ.title}`) });
  await hydrated(more);
  await more.click();
  await page.getByRole("menuitem", { name: "Move up" }).click();
  await expect.poll(deckIds).toEqual([DECK[0].id, READ.id, DECK[1].id]);
  expect(await readState()).toEqual(STATE);

  await page.reload();
  await page.goto("/books");
  await expect(page.locator("article.deck-row").nth(1).locator(".row-title")).toContainText(READ.title);
});

test("the planning sheet's On deck group tags the reread; Move here puts it in the open quarter, and the plan page's row is tagged (AC-4)", AT_390, async ({ page }) => {
  // Put there through the new chip, so this fails where the picker doesn't offer it.
  await planOnDeck(page);
  await expect.poll(() => planOf(READ.id)).toEqual([["on_deck", expect.any(Number), true]]);
  await page.goto(`/books/plan?year=${easternYear()}`);
  const opener = page.locator(`button[data-plan-target="${THIS_QUARTER}"]`).first();
  await hydrated(opener);
  await opener.click();
  const panel = page.locator('.sheet[role="dialog"], aside.plan-side');
  await expect(panel).toBeVisible();
  // Under *On deck* in *By reason*, in the ranked section in *Recommended* (task 5.38c): either is the sheet's view.
  const match = panel.locator(`section.ps-group:is([data-reason="on_deck"], [data-reason="recommended"]) li.ps-row[data-book="${READ.id}"]`);
  await expect(match.locator(".ps-tag")).toHaveText("Reread");
  // Every On deck row's target is On deck (TASK-220), so the verb is Move here.
  await match.getByRole("button", { name: /^Move here/ }).click();
  await expect(match.locator(".ps-done")).toContainText(/^✓ In /);
  await expect.poll(() => planOf(READ.id)).toEqual([[THIS_QUARTER, expect.any(Number), true]]);
  expect(await readState()).toEqual(STATE);
  expect(await deckIds()).toEqual(SEEDED);

  await page.goto(`/books/plan?year=${easternYear()}`);
  // The quarter you're in opens on its own (task 5.22).
  await expect(page.locator(`.plan-open[data-period="${THIS_QUARTER}"] li.plan-row[data-book="${READ.id}"] .plan-reread`)).toHaveText("Reread");
});

/** A book at the end of the quarter you're in: a reread of a Read one, or one to read. */
const inThisQuarter = (id: string, again: boolean) => db((sql) => sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, reread)
  VALUES (${E2E_USER}, ${id}, ${THIS_QUARTER}, (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan
    WHERE user_id = ${E2E_USER} AND period = ${THIS_QUARTER}), ${again})`);
const shelfCard = (page: Page, title: string) =>
  page.locator('[data-slot="next"] li.card').filter({ has: page.getByRole("link", { name: title, exact: true }) });
const quarterRow = (page: Page, title: string) =>
  page.locator('section[data-plan="quarter"] ol.queue > li').filter({ hasText: title });

test("Check (5.32): a reread planned for the quarter you're in is in the dashboard's Up next and Status' Up next, tagged Reread; Move up saves its place (AC-1, AC-5)", AT_390, async ({ page }) => {
  await inThisQuarter(TO_READ.id, false);
  await inThisQuarter(AGAIN.id, true);
  await page.goto("/books");
  await expect(shelfCard(page, AGAIN.title).locator(".plan-reread")).toHaveText("Reread");
  await expect(shelfCard(page, TO_READ.title)).toHaveCount(1);
  await expect(shelfCard(page, TO_READ.title).locator(".plan-reread")).toHaveCount(0);

  await page.goto("/books/status?tab=next");
  const row = quarterRow(page, AGAIN.title);
  await expect(row.locator(".plan-reread")).toHaveText("Reread");
  await expect(quarterRow(page, TO_READ.title).first().locator(".plan-reread")).toHaveCount(0);
  await expect(row.getByRole("button", { name: /^Status: / })).toHaveText("Status: read Jul 2025");

  const at = async (id: string) => (await planOf(id)).find((r) => r[0] === THIS_QUARTER)!;
  const before = (await at(AGAIN.id))[1] as number;
  const more = row.getByRole("button", { name: new RegExp(`^More for ${AGAIN.title}`) });
  await hydrated(more);
  await more.click();
  await page.getByRole("menuitem", { name: "Move up" }).click();
  await expect.poll(() => at(AGAIN.id)).toEqual([THIS_QUARTER, before - 1, true]);
  expect(await at(TO_READ.id)).toEqual([THIS_QUARTER, before, false]);
});

test("the picker's On deck chip, the dashboard's On deck and Up next meet the floor with a reread On deck and one in this quarter (AC-6)", FEEL, async ({ page }, info) => {
  await readOnDeck();
  // Two books in the quarter: a list of one has no ⋯.
  await inThisQuarter(TO_READ.id, false);
  await inThisQuarter(AGAIN.id, true);
  await openLibrary(page);
  const { sheet } = await openPicker(page);
  const onDeck = chip(sheet, "On deck");
  await expect(onDeck).toBeVisible();
  expect(await onDeck.evaluate((el) => el.tagName)).toBe("BUTTON");
  await expect(onDeck).toHaveAttribute("aria-pressed", "false");
  await onDeck.click();
  await expect(onDeck).toHaveAttribute("aria-pressed", "true");
  if ((page.viewportSize()?.width ?? 1280) < 768) expect((await onDeck.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "plan-reread-on-deck-picker");
  await sheet.getByRole("button", { name: "Cancel" }).click();

  await page.goto("/books");
  await expect(deckRow(page, READ.title).locator(".bdg")).toHaveText("Reread");
  // The quarter's reread (task 5.32): its card's tag is whole inside the card.
  const card = shelfCard(page, AGAIN.title);
  const [tag, box] = [await card.locator(".plan-reread").boundingBox(), await card.boundingBox()];
  expect(tag!.x + tag!.width).toBeLessThanOrEqual(box!.x + box!.width);
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  // Nothing on a dashboard is the danger colour (hard rule 6).
  expect(await page.evaluate(() => {
    const probe = document.createElement("i");
    probe.style.color = "var(--danger)";
    document.body.appendChild(probe);
    const danger = getComputedStyle(probe).color;
    probe.remove();
    return [...document.querySelectorAll("main *")].filter((el) => {
      const cs = getComputedStyle(el);
      return [cs.color, cs.backgroundColor, cs.borderTopColor].includes(danger);
    }).length;
  })).toBe(0);
  await screenshot(page, info, "plan-reread-dashboard");

  await page.goto("/books/status?tab=next");
  await expect(page.locator('section[data-plan="on_deck"] .bdg', { hasText: "Reread" })).toBeVisible();
  // The quarter's row (task 5.32): the tag sits on the title's line, whole, and the phone's handle and ⋯ stay 44px.
  const row = quarterRow(page, AGAIN.title);
  const [title, mark, more] = [await row.locator(".qtitle").boundingBox(), await row.locator(".plan-reread").boundingBox(),
    await row.getByRole("button", { name: new RegExp(`^More for ${AGAIN.title}`) }).boundingBox()];
  expect(mark!.y).toBeGreaterThanOrEqual(title!.y);
  expect(mark!.y + mark!.height).toBeLessThanOrEqual(title!.y + title!.height);
  expect(mark!.x + mark!.width).toBeLessThanOrEqual(more!.x);
  if ((page.viewportSize()?.width ?? 1280) < 768) {
    expect(more!.height).toBeGreaterThanOrEqual(44);
    expect((await row.locator(".drag").boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "plan-reread-up-next");
});
