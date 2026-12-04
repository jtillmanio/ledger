// @area: books
// Task 1.9b (TASK-167), AC-1 (the roadmap Check, verbatim): in the browser at 390px, light and dark, a book
// Reading with a word count, its position set to 40% through the app, shows words left equal to 60% of its word
// count on its In flight row (`/books/status?tab=inflight`), and after the position moves to 75% it shows 25%;
// the position survives a reload; a Reading book with no position still shows its word count; axe passes.
// The position is set through the row's own control (*Where are you?*, owner at the plan gate). The books are made
// here, under E2E ids the rest of the suite doesn't use, and removed after the last test. The data half (the
// view, the refusals, a finish clearing it) is test/book-position.test.ts.
import { expect, test, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { testSql, type TestSql } from "../db";
import {
  computedStyle, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, tokenColour,
} from "./helpers";

/** It sets its own width and both themes, so it runs in one project. */
const ONCE = { tag: "@at-w390-light" };

const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria",
  "target-size", "label", "svg-img-alt",
];

const SET = { id: "e2e-pos-set", title: "E2E Pos Where I Am", words: 150000 };
const NONE = { id: "e2e-pos-none", title: "E2E Pos Nowhere Yet", words: 80000 };
/** Reading at 40% with no word count: nothing to take the share from, so the row says the percent. */
const BARE = { id: "e2e-pos-bare", title: "E2E Pos No Word Count" };
const BOOKS = [SET, NONE, BARE];

async function withSql<T>(work: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

const clean = () => withSql((sql) => sql`DELETE FROM books WHERE id = ANY(${BOOKS.map((b) => b.id)}::text[])`);

test.beforeAll(async () => {
  await clean();
  await withSql(async (sql) => {
    for (const b of [SET, NONE]) {
      await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${b.id}, ${b.title}, ${b.words}, 'stated')`;
    }
    await sql`INSERT INTO books (id, title) VALUES (${BARE.id}, ${BARE.title})`;
    for (const b of BOOKS) {
      await sql`INSERT INTO book_status (user_id, book_id, status, started_on, started_on_precision, position_percent)
                VALUES (${E2E_USER}, ${b.id}, 'reading', '2026-11-20', 'exact', ${b === BARE ? 40 : null})`;
    }
  });
});
test.afterAll(clean);

const stored = () => withSql(async (sql) =>
  (await sql`SELECT position_percent FROM book_status WHERE user_id = ${E2E_USER} AND book_id = ${SET.id}`)[0].position_percent);
const flightRow = (page: Page, title: string) =>
  page.locator("article.row", { has: page.locator(".row-title", { hasText: title }) });
const toast = (page: Page) => page.locator(".toast");
/** 60% and 25% of 150,000, as the row prints them. */
const left = (share: number) => `${Math.round(SET.words * share).toLocaleString("en-US")} words left`;

/** Set the position through the row's control: open it, type the percent, Save. */
async function setPosition(page: Page, opener: string, percent: number) {
  const row = flightRow(page, SET.title);
  const open = row.getByRole("button", { name: opener, exact: true });
  await hydrated(open);
  await open.click();
  const field = row.getByRole("spinbutton", { name: `Percent through ${SET.title}`, exact: true });
  await expect(field).toBeFocused();
  await field.fill(String(percent));
  await row.getByRole("button", { name: "Save", exact: true }).click();
}

test("In flight shows words left from the position set on the row, 40% then 75%, kept by a reload, at 390px light and dark (AC-1)", ONCE, async ({ page }, info) => {
  for (const colorScheme of ["light", "dark"] as const) {
    const at = `390px ${colorScheme}`;
    await withSql((sql) => sql`UPDATE book_status SET position_percent = NULL WHERE user_id = ${E2E_USER} AND book_id = ${SET.id}`);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme });
    await page.goto("/books/status?tab=inflight");
    const row = flightRow(page, SET.title);
    const none = flightRow(page, NONE.title);

    // No position yet: both rows show their word counts.
    await expect(row.locator(".row-meta"), at).toHaveText("150,000 words");
    await expect(none.locator(".row-meta"), at).toHaveText("80,000 words");

    // 40% through: 60% of the words are left.
    await setPosition(page, `Where are you in ${SET.title}?`, 40);
    await expect(row.locator(".row-meta"), at).toHaveText(left(0.6));
    await expect(toast(page).locator(".toast-label"), at).toHaveText("40% through");
    await expect.poll(stored, at).toBe(40);
    await expect(row.getByRole("button", { name: `40% through ${SET.title}`, exact: true }), at).toBeFocused();

    // Moved to 75%: 25% left.
    await setPosition(page, `40% through ${SET.title}`, 75);
    await expect(row.locator(".row-meta"), at).toHaveText(left(0.25));
    await expect.poll(stored, at).toBe(75);

    // A reload keeps it, and the row with no position still shows its word count.
    await page.reload();
    await expect(row.locator(".row-meta"), at).toHaveText(left(0.25));
    await expect(row.getByRole("button", { name: `75% through ${SET.title}`, exact: true }), at).toBeVisible();
    await expect(none.locator(".row-meta"), at).toHaveText("80,000 words");
    await expect(none.getByRole("button", { name: `Where are you in ${NONE.title}?`, exact: true }), at).toBeVisible();

    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, AXE);
    expect(await contrastFailures(page), at).toEqual([]);
    await screenshot(page, info, `book-position-${colorScheme}`);

    // Open, the control meets the floor too: named, 44px on a phone, nothing on --danger, axe.
    const opener = row.getByRole("button", { name: `75% through ${SET.title}`, exact: true });
    await hydrated(opener);
    await opener.click();
    const field = row.getByRole("spinbutton", { name: `Percent through ${SET.title}`, exact: true });
    await expect(field, at).toHaveValue("75");
    for (const c of [field, row.getByRole("button", { name: "Save", exact: true }),
      row.getByRole("button", { name: "Clear", exact: true }), row.getByRole("button", { name: "Cancel", exact: true })]) {
      const box = (await c.boundingBox())!;
      expect(box.height, `${await c.getAttribute("aria-label") ?? await c.innerText()} ${at}`).toBeGreaterThanOrEqual(44);
      const style = await computedStyle(c, ["background-color", "color", "border-color"]);
      expect(Object.values(style), at).not.toContain(await tokenColour(page, "--danger"));
    }
    await expectNoAxeViolations(page, AXE);
    expect(await contrastFailures(page), at).toEqual([]);
    await screenshot(page, info, `book-position-open-${colorScheme}`);
    // Esc closes it writing nothing, and focus goes back to the opener.
    await page.keyboard.press("Escape");
    await expect(field, at).toHaveCount(0);
    await expect(opener, at).toBeFocused();
    expect(await stored(), at).toBe(75);
  }
});

test("Undo puts the position before back, Clear shows the word count again, a number out of range is refused on the row, and a book with no word count shows its percent", ONCE, async ({ page }) => {
  await withSql((sql) => sql`UPDATE book_status SET position_percent = 40 WHERE user_id = ${E2E_USER} AND book_id = ${SET.id}`);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/books/status?tab=inflight");
  const row = flightRow(page, SET.title);
  await expect(row.locator(".row-meta")).toHaveText(left(0.6));
  // A position with no word count to take the share from: the row says the percent.
  await expect(flightRow(page, BARE.title).locator(".row-meta")).toHaveText("40% through");

  await setPosition(page, `40% through ${SET.title}`, 75);
  await expect(row.locator(".row-meta")).toHaveText(left(0.25));
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(row.locator(".row-meta")).toHaveText(left(0.6));
  await expect.poll(stored).toBe(40);

  // Out of range: said on the row, the field kept open, nothing written.
  const open = row.getByRole("button", { name: `40% through ${SET.title}`, exact: true });
  await hydrated(open);
  await open.click();
  const field = row.getByRole("spinbutton", { name: `Percent through ${SET.title}`, exact: true });
  await field.fill("120");
  await row.getByRole("button", { name: "Save", exact: true }).click();
  await expect(row.getByRole("alert")).toHaveText("× Type a whole number from 0 to 100.");
  await expect(field).toHaveValue("120");
  expect(await stored()).toBe(40);

  // Clear: no position, the word count again.
  await row.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(row.locator(".row-meta")).toHaveText("150,000 words");
  await expect(toast(page).locator(".toast-label")).toHaveText("Position cleared");
  await expect.poll(stored).toBeNull();
});
