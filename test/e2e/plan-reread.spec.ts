// @area: books
// Task 5.26 (TASK-173): plan a reread, in a real browser against the TEST database. A Read book's ⋯ in the
// Library carries *Plan for…*, which opens the plan picker for a reread: the book stays Read, the toast says
// *Reread planned for Q3 2030* and its Undo takes the row back out. The plan page's quarter lists it tagged
// *Reread*, and *Move* to Someday takes the reread off the plan and leaves the book Read. The plan sheet's search
// lists a Read book tagged *Reread* and places it as one. The data rules are test/plan-reread.test.ts. The books
// are made here under a word the rest of the suite doesn't use, and put back before every test.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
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
const IDS = [READ.id, TO_READ.id];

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
      (${READ.id}, ${READ.title}, 100000, 'stated'), (${TO_READ.id}, ${TO_READ.title}, 80000, 'stated')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${TO_READ.id}, 'to_read')`;
    await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
      VALUES (${E2E_USER}, ${READ.id}, 'read', '2025-06-01', 'exact')`;
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision)
      VALUES (${E2E_USER}, ${READ.id}, '2025-06-01', 'exact')`;
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${TO_READ.id}, ${QUARTER}, 1)`;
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
  // A reread goes in a year or a quarter: On deck lists To read books only.
  await expect(chip(sheet, "On deck")).toHaveCount(0);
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
