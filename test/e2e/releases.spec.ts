// @area: books
// Task 5.7, 1 of 2 (TASK-099; D-35): Coming out in a real browser. A book released yesterday sits under Out now,
// one due next month under its month, one with any status row (the Unlisted book, a read one) never shows;
// Got it moves a book to Someday with no reload and one to_read row, Undo puts the row back and leaves no row;
// the nav item is current on the page in whichever bar the width draws; and the page meets the UX floor.
// The books are test/e2e/global-setup.ts's (two of the Library's, with releases, and the Unlisted book).
import { expect, test, type Locator, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { testSql } from "../db";
import {
  E2E_RELEASE_MONTH_ID, E2E_RELEASE_MONTH_TITLE, E2E_RELEASE_OUT_ID, E2E_RELEASE_OUT_TITLE, E2E_UNLISTED_TITLE,
  FEEL, FLOOR, computedStyle, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, tokenColour,
} from "./helpers";

// Writes: runs once, in w390-light.
const ONCE = { tag: "@at-w390-light" };
const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria",
  "target-size", "heading-order", "label-content-name-mismatch",
];

/** Whatever a test did, both books are as global-setup left them: live (task 5.7b's Remove), with no status row. */
async function reset() {
  const sql = testSql();
  try {
    await sql`DELETE FROM book_status WHERE user_id = ${E2E_USER} AND book_id IN (${E2E_RELEASE_OUT_ID}, ${E2E_RELEASE_MONTH_ID})`;
    await sql`UPDATE books SET deleted_at = NULL WHERE id IN (${E2E_RELEASE_OUT_ID}, ${E2E_RELEASE_MONTH_ID})`;
  } finally {
    await sql.end();
  }
}

test.beforeEach(reset);
test.afterAll(reset);

async function statusRows(id: string) {
  const sql = testSql();
  try {
    return await sql`SELECT status FROM book_status WHERE user_id = ${E2E_USER} AND book_id = ${id}`;
  } finally {
    await sql.end();
  }
}

/** The month heading the month book's stored release date falls under: *December 2026*. */
async function monthHeading() {
  const sql = testSql();
  try {
    const [{ release_date }] = await sql`SELECT release_date FROM releases WHERE book_id = ${E2E_RELEASE_MONTH_ID}`;
    return new Date(`${release_date}T12:00:00Z`).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  } finally {
    await sql.end();
  }
}

const section = (page: Page, heading: string) =>
  page.locator("section", { has: page.getByRole("heading", { level: 2, name: heading }) });
const gotIt = (page: Page, title: string) => page.getByRole("button", { name: `Got it: ${title}` });
const rowTitles = (page: Page) => page.locator(".book-row .row-title");

test("Out now holds the book released yesterday, its month the one due next month, and no book with a status", async ({ page }) => {
  await page.goto("/books/releases");
  await expect(page.getByRole("heading", { level: 1, name: "Coming out" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText(/^Out now/);
  await expect(section(page, "Out now").locator(".row-title")).toHaveText([E2E_RELEASE_OUT_TITLE]);
  await expect(section(page, await monthHeading()).locator(".row-title")).toHaveText([E2E_RELEASE_MONTH_TITLE]);
  // The Unlisted book has a release and a status row: not wanted.
  await expect(rowTitles(page).filter({ hasText: E2E_UNLISTED_TITLE })).toHaveCount(0);
  await expect(rowTitles(page)).toHaveCount(2);
});

test("a book that is already read never appears", ONCE, async ({ page }) => {
  const sql = testSql();
  try {
    await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
              VALUES (${E2E_USER}, ${E2E_RELEASE_OUT_ID}, 'read', '2026-01-10', 'exact')`;
  } finally {
    await sql.end();
  }
  await page.goto("/books/releases");
  await expect(rowTitles(page)).toHaveText([E2E_RELEASE_MONTH_TITLE]);
  await expect(page.getByRole("heading", { level: 2, name: /^Out now/ })).toHaveCount(0);
});

test("Coming out is current on its page in whichever bar the width draws", async ({ page }) => {
  await page.goto("/books/releases");
  const current = page.locator('a[href="/books/releases"][aria-current="page"]:visible');
  await expect(current).toHaveCount(1);
  await expect(current).toContainText("Coming out");
});

test("the page meets the floor: Got it is a real, named button of at least 24px (44px on a phone), no overflow, contrast and axe", FLOOR, async ({ page }, info) => {
  await page.goto("/books/releases");
  const button = gotIt(page, E2E_RELEASE_OUT_TITLE);
  await expect(button).toHaveText("Got it");
  expect(await button.evaluate((el) => el.tagName)).toBe("BUTTON");
  const box = await button.boundingBox();
  const phone = (page.viewportSize()?.width ?? 0) < 768;
  expect(box!.height).toBeGreaterThanOrEqual(phone ? 44 : 24);
  expect(box!.width).toBeGreaterThanOrEqual(24);

  // The date is mono, and the verb is the brand's primary colour, never a state colour.
  const date = page.locator(".book-row .row-meta").first();
  expect((await computedStyle(date, ["font-family"]))["font-family"]).toMatch(/mono/i);
  const { "background-color": background } = await computedStyle(button, ["background-color"]);
  for (const token of ["--ready", "--blocked", "--danger"]) expect(background, token).not.toBe(await tokenColour(page, token));

  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "releases");
});

test("Got it removes the row with no reload and writes one to_read row; Undo brings it back and leaves no row", ONCE, async ({ page }, info) => {
  await page.goto("/books/releases");
  const button = gotIt(page, E2E_RELEASE_OUT_TITLE);
  await hydrated(button);
  // A marker on the window: a reload would lose it.
  await page.evaluate(() => { (window as unknown as { stayed: boolean }).stayed = true; });

  // By keyboard: a mouse press takes nobody's focus with it (6.106).
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(rowTitles(page).filter({ hasText: E2E_RELEASE_OUT_TITLE })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 2, name: /^Out now/ })).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);
  expect(await statusRows(E2E_RELEASE_OUT_ID)).toEqual([{ status: "to_read" }]);
  // The month book is untouched, and focus went to a button, not the body.
  await expect(rowTitles(page)).toHaveText([E2E_RELEASE_MONTH_TITLE]);
  await expect(gotIt(page, E2E_RELEASE_MONTH_TITLE)).toBeFocused();
  await expect(page.locator(".toast")).toContainText(`${E2E_RELEASE_OUT_TITLE}: to read`);
  await expect(page.locator(".toast")).toContainText("Was coming out");
  await screenshot(page, info, "releases-got-it");

  await page.locator(".toast-undo").click();
  await expect(section(page, "Out now").locator(".row-title")).toHaveText([E2E_RELEASE_OUT_TITLE]);
  await expect.poll(() => statusRows(E2E_RELEASE_OUT_ID)).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);
});

// Task 5.7, 2 of 2 (TASK-100): the add sheet's Coming out destination, and the dashboard's line.
const ADDED_TITLE = "TASK-100 Waiting Book";

/** The Eastern day (D-67), and the 15th of the month after it: *next month*, as AC-2 says. */
function easternDays() {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  const [y, m] = today.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01-15` : `${y}-${String(m + 1).padStart(2, "0")}-15`;
  const heading = new Date(`${next}T12:00:00Z`).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  return { today, next, heading };
}

/** The book the add test makes, gone whatever happened (test database only). */
async function dropAdded() {
  const sql = testSql();
  try {
    await sql`DELETE FROM books WHERE title = ${ADDED_TITLE}`;
  } finally {
    await sql.end();
  }
}

/** Add books' full page on By hand, with Coming out chosen. */
async function comingOutByHand(page: Page) {
  await page.goto("/books/add");
  const byHand = page.getByRole("button", { name: "By hand" });
  await hydrated(byHand);
  await byHand.click();
  await page.getByRole("group", { name: "Add to" }).getByRole("button", { name: "Coming out" }).click();
}

test("By hand to Coming out with a date next month: the page lists it under that month, and Undo takes it away (AC-2)", ONCE, async ({ page, context }) => {
  await dropAdded();
  try {
    const { next, heading } = easternDays();
    await comingOutByHand(page);
    await page.locator("#hand-title").fill(ADDED_TITLE);
    await page.locator("#hand-author").fill("Hand Author");
    await page.getByLabel("Release date").fill(next);
    await page.getByRole("button", { name: "Add to Coming out" }).click();
    await expect(page.locator(".toast-label")).toHaveText("Added to Coming out");

    const sql = testSql();
    try {
      const rows = await sql`SELECT b.id, r.release_date, (SELECT count(*)::int FROM book_status s WHERE s.book_id = b.id) AS statuses
                             FROM books b JOIN releases r ON r.book_id = b.id WHERE b.title = ${ADDED_TITLE} AND b.deleted_at IS NULL`;
      expect(rows.map((r) => [r.release_date, r.statuses])).toEqual([[next, 0]]);
    } finally {
      await sql.end();
    }
    const list = await context.newPage();
    await list.goto("/books/releases");
    await expect(section(list, heading).locator(".row-title").filter({ hasText: ADDED_TITLE })).toHaveCount(1);

    await page.locator(".toast-undo").click();
    // Undo removed both: the release, and the book it made (soft-deleted).
    await expect.poll(async () => {
      const sql = testSql();
      try {
        return (await sql`SELECT (SELECT count(*)::int FROM releases r WHERE r.book_id = b.id) AS releases, b.deleted_at IS NOT NULL AS removed
                          FROM books b WHERE b.title = ${ADDED_TITLE}`).map((r) => [r.releases, r.removed]);
      } finally {
        await sql.end();
      }
    }).toEqual([[0, true]]);
    await list.reload();
    await expect(list.locator(".row-title").filter({ hasText: ADDED_TITLE })).toHaveCount(0);
  } finally {
    await dropAdded();
  }
});

test("5.7c: a removed book added again on the sheet and undone keeps the date it was removed with", ONCE, async ({ page }) => {
  await dropAdded();
  const sql = testSql();
  try {
    const first = await page.request.post("/api/books", { data: {
      item: { hand: { title: ADDED_TITLE, author: "Hand Author", series: null, position: null, pages: null, words: null } },
      destination: { kind: "release", date: "2031-04-05", source: "hand" },
    } });
    const { bookId } = await first.json();
    expect((await page.request.delete("/api/releases", { data: { bookId } })).status()).toBe(200);

    await comingOutByHand(page);
    await page.locator("#hand-title").fill(ADDED_TITLE);
    await page.locator("#hand-author").fill("Hand Author");
    await page.getByLabel("Release date").fill(easternDays().next);
    await page.getByRole("button", { name: "Add to Coming out" }).click();
    await expect(page.locator(".toast-label")).toHaveText("Added to Coming out");
    await page.locator(".toast-undo").click();
    // The screen sends the restored release back with the undo: the row keeps its old date, the book stays removed.
    await expect.poll(async () => (await sql`SELECT r.release_date::text AS day, b.deleted_at IS NOT NULL AS removed
      FROM books b JOIN releases r ON r.book_id = b.id WHERE b.title = ${ADDED_TITLE}`).map((r) => [r.day, r.removed]))
      .toEqual([["2031-04-05", true]]);
  } finally {
    await sql.end();
    await dropAdded();
  }
});

test("the books dashboard's line counts what the page lists: out now and coming this month, linking there (AC-1, AC-4)", async ({ page }) => {
  await page.goto("/books/releases");
  // The rows, not the loading skeleton (the page streams in behind loading.tsx).
  await expect(rowTitles(page).first()).toBeVisible();
  const count = async (heading: RegExp) => {
    const head = page.getByRole("heading", { level: 2, name: heading });
    return (await head.count()) === 0 ? 0 : Number(await head.locator(".n").textContent());
  };
  const out = await count(/^Out now/);
  // This month's group, as the page heads it (*November 2026*): only books due after today.
  const { today } = easternDays();
  const month = new Date(`${today.slice(0, 7)}-15T12:00:00Z`).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  const thisMonth = await count(new RegExp(`^${month}`));

  await page.goto("/books");
  const line = page.locator('[data-slot="rollup"] .coming-out a');
  const parts = [out > 0 && `${out} out now`, thisMonth > 0 && `${thisMonth} coming this month`].filter(Boolean);
  // global-setup's books: one released yesterday, so the line is there.
  expect(out).toBeGreaterThan(0);
  await expect(line).toHaveText(`${parts.join(" · ")} →`);
  await expect(line).toHaveAttribute("href", "/books/releases");
  await expect(line).toHaveAccessibleName(parts.join(" · "));
});

test("the destination and the line meet the floor: labelled, refused under the field, named, no red, axe and contrast (AC-6)", FLOOR, async ({ page }, info) => {
  await comingOutByHand(page);
  const date = page.getByLabel("Release date");
  await expect(date).toHaveAttribute("type", "date");
  const none = page.getByRole("checkbox", { name: "No date yet" });
  await expect(none).toBeVisible();
  // Keyboard: Space ticks No date yet; typing a day unticks it.
  await none.focus();
  await page.keyboard.press("Space");
  await expect(none).toBeChecked();
  await date.fill("2027-03-04");
  await expect(none).not.toBeChecked();
  await date.fill("");
  await page.locator("#hand-title").fill("Never Sent");
  await page.locator("#hand-author").fill("Hand Author");
  await page.getByRole("button", { name: "Add to Coming out" }).click();
  await expect(date).toHaveAttribute("aria-invalid", "true");
  await expect(date).toBeFocused();
  await expect(page.locator("#release-date-err")).toHaveText("! Pick a release date, or No date yet");
  // Under the field, at its left edge, at every width (ui-verifier, 1024px and up: it sat beside No date yet).
  const field = (await date.boundingBox())!;
  const refusal = (await page.locator("#release-date-err").boundingBox())!;
  expect(Math.abs(refusal.x - field.x)).toBeLessThan(2);
  expect(refusal.y).toBeGreaterThanOrEqual(field.y + field.height);
  const box = await none.boundingBox();
  expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(24);
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "add-coming-out");

  await page.goto("/books");
  const line = page.locator('[data-slot="rollup"] .coming-out a');
  await expect(line).toBeVisible();
  expect(await line.evaluate((el) => el.tagName)).toBe("A");
  const { color } = await computedStyle(line, ["color"]);
  for (const token of ["--ready", "--blocked", "--danger"]) expect(color, token).not.toBe(await tokenColour(page, token));
  expect((await line.boundingBox())!.height).toBeGreaterThanOrEqual(24);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "bdash-coming-out");
});

// --- Task 5.9b, 2 of 3 (TASK-141; F-38, D-134): a row's place line links its names ---------------------------------

test("5.9b AC-1, AC-2, AC-4: a wanted book links its author, universe and series; one with no series or universe links its author only", FLOOR, async ({ page }, info) => {
  const sql = testSql();
  const ids = { au: "e2e-rl-au", un: "e2e-rl-un", se: "e2e-rl-se" };
  const wipe = async () => {
    await sql`DELETE FROM books WHERE id LIKE 'e2e-rl-%'`;
    await sql`DELETE FROM book_series WHERE id = ${ids.se}`;
    await sql`DELETE FROM book_universes WHERE id = ${ids.un}`;
    await sql`DELETE FROM authors WHERE id = ${ids.au}`;
  };
  try {
    await wipe();
    await sql`INSERT INTO authors (id, name) VALUES (${ids.au}, 'Rl Author')`;
    await sql`INSERT INTO book_universes (id, name) VALUES (${ids.un}, 'Rl World')`;
    await sql`INSERT INTO book_series (id, name, author_id) VALUES (${ids.se}, 'Rl Cycle', ${ids.au})`;
    await sql`INSERT INTO books (id, title, author_id, series_id, series_position, universe_id)
              VALUES ('e2e-rl-serial', 'E2E Rl Serial', ${ids.au}, ${ids.se}, 6, ${ids.un})`;
    await sql`INSERT INTO books (id, title, author_id) VALUES ('e2e-rl-lone', 'E2E Rl Lone', ${ids.au})`;
    await sql`INSERT INTO releases (book_id, release_date) VALUES ('e2e-rl-serial', '2020-01-01'), ('e2e-rl-lone', '2020-01-02')`;

    await page.goto("/books/releases");
    const line = (title: string) => page.locator(".book-row", { hasText: title }).locator(".row-sub");
    // Visible first: a streamed page holds its content in a hidden node until it swaps in, and a role query skips it.
    await expect(line("E2E Rl Serial")).toBeVisible();
    await expect(line("E2E Rl Lone")).toBeVisible();
    const hrefs = (title: string) => line(title).getByRole("link").evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute("href")]));
    await expect(line("E2E Rl Serial")).toHaveText("Rl Author · Rl World · Rl Cycle #6");
    expect(await hrefs("E2E Rl Serial")).toEqual([
      ["Rl Author", `/books/authors/${ids.au}`], ["Rl World", `/books/universes/${ids.un}`], ["Rl Cycle", `/books/series/${ids.se}`],
    ]);
    await expect(line("E2E Rl Serial").getByRole("link", { name: "Rl Cycle", exact: true })).toBeVisible();
    expect(await hrefs("E2E Rl Lone")).toEqual([["Rl Author", `/books/authors/${ids.au}`]]);
    for (const link of await line("E2E Rl Serial").getByRole("link").all()) {
      expect((await link.boundingBox())!.height, "each place link is 24px or more").toBeGreaterThanOrEqual(24);
    }
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, AXE);
    expect(await contrastFailures(page)).toEqual([]);
    await screenshot(page, info, "5.9b-releases-links");
  } finally {
    await wipe();
    await sql.end();
  }
});

// --- Task 5.7b, 1 of 2 (TASK-159; D-185): a row's ⋯ holds Remove, which soft-deletes the book; Undo brings it back ---

const more = (page: Page, title: string) => page.getByRole("button", { name: `More for ${title}` });

async function removedAt(id: string) {
  const sql = testSql();
  try {
    const [{ removed }] = await sql`SELECT deleted_at IS NOT NULL AS removed FROM books WHERE id = ${id}`;
    return removed as boolean;
  } finally {
    await sql.end();
  }
}

/** The books dashboard's Coming out line, as its two counts (a part it leaves out is 0). */
async function lineCounts(page: Page) {
  await page.goto("/books");
  const line = page.locator('[data-slot="rollup"] .coming-out a');
  await expect(page.locator('[data-slot="rollup"]')).toBeVisible();
  const text = (await line.count()) === 0 ? "" : (await line.textContent()) ?? "";
  const n = (re: RegExp) => Number(text.match(re)?.[1] ?? 0);
  return { out: n(/(\d+) out now/), month: n(/(\d+) coming this month/) };
}

test("5.7b AC-1, AC-4: Remove takes the row off with no reload and soft-deletes the book; focus moves to the next row's ⋯; Undo brings it back and the line with it", ONCE, async ({ page }, info) => {
  const before = await lineCounts(page);
  expect(before.out).toBeGreaterThan(0);

  await page.goto("/books/releases");
  const trigger = more(page, E2E_RELEASE_OUT_TITLE);
  await hydrated(trigger);
  await page.evaluate(() => { (window as unknown as { stayed: boolean }).stayed = true; });
  // By keyboard: a mouse press takes nobody's focus with it (6.106).
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Remove" })).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(rowTitles(page).filter({ hasText: E2E_RELEASE_OUT_TITLE })).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);
  await expect.poll(() => removedAt(E2E_RELEASE_OUT_ID)).toBe(true);
  expect(await statusRows(E2E_RELEASE_OUT_ID)).toEqual([]);
  // The month book is untouched, and focus went to its ⋯: the same control on the next row, never the body.
  await expect(rowTitles(page)).toHaveText([E2E_RELEASE_MONTH_TITLE]);
  await expect(more(page, E2E_RELEASE_MONTH_TITLE)).toBeFocused();
  await expect(page.locator(".toast")).toContainText(`Removed ${E2E_RELEASE_OUT_TITLE} from Coming out`);
  await screenshot(page, info, "5.7b-releases-removed");

  await page.locator(".toast-undo").click();
  await expect(section(page, "Out now").locator(".row-title")).toHaveText([E2E_RELEASE_OUT_TITLE]);
  await expect.poll(() => removedAt(E2E_RELEASE_OUT_ID)).toBe(false);
  expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);
  expect(await lineCounts(page)).toEqual(before);
});

test("5.7b AC-1: the dashboard line's out-now count drops by one while the book is removed, and is back after the undo", ONCE, async ({ page }) => {
  const before = await lineCounts(page);
  expect((await page.request.delete("/api/releases", { data: { bookId: E2E_RELEASE_OUT_ID } })).status()).toBe(200);
  expect(await lineCounts(page)).toEqual({ ...before, out: before.out - 1 });
  expect((await page.request.post("/api/releases", { data: { bookId: E2E_RELEASE_OUT_ID, restore: true } })).status()).toBe(200);
  expect(await lineCounts(page)).toEqual(before);
});

test("5.7b AC-1, AC-4: the ⋯ is a named 44px button, Remove is a 44px item on a phone in no --danger colour, contrast and axe", FLOOR, async ({ page }, info) => {
  await page.goto("/books/releases");
  const trigger = more(page, E2E_RELEASE_OUT_TITLE);
  await hydrated(trigger);
  await expect(trigger).toHaveText("⋯");
  expect(await trigger.evaluate((el) => el.tagName)).toBe("BUTTON");
  await expect(trigger).toHaveAttribute("aria-haspopup", "menu");
  const box = (await trigger.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  // Got it keeps its size beside it.
  const phone = (page.viewportSize()?.width ?? 0) < 768;
  expect((await gotIt(page, E2E_RELEASE_OUT_TITLE).boundingBox())!.height).toBeGreaterThanOrEqual(phone ? 44 : 24);

  await trigger.click();
  const item = page.getByRole("menuitem", { name: "Remove" });
  await expect(item).toBeVisible();
  await expect(item).toBeFocused();
  expect((await item.boundingBox())!.height).toBeGreaterThanOrEqual(phone ? 44 : 24);
  // Grey: neither its text nor its fill is the danger colour, and it carries no danger class.
  const danger = await tokenColour(page, "--danger");
  const { color, "background-color": fill } = await computedStyle(item, ["color", "background-color"]);
  expect(color).not.toBe(danger);
  expect(fill).not.toBe(danger);
  expect(await item.evaluate((el) => el.classList.contains("danger"))).toBe(false);

  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "5.7b-releases-menu");
  // Esc closes it and hands focus back to the ⋯, writing nothing.
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  expect(await removedAt(E2E_RELEASE_OUT_ID)).toBe(false);
});

// --- Task 5.28 (TASK-175): Coming out's own *Add a book*, Add books as a sheet over the page on Coming out ---------

// Writes, and the Check names 390 and 1280px: those two projects only.
const TWO = { tag: ["@at-w390-light", "@at-w1280-light"] };
const ADDS = "TASK-175 ";

/** What these tests add, gone whatever happened (test database only). */
async function dropAdds() {
  const sql = testSql();
  try {
    await sql`DELETE FROM books WHERE title LIKE ${`${ADDS}%`}`;
  } finally {
    await sql.end();
  }
}

/** Nothing wanted: both global-setup books get a status row (reset() takes them off again). */
async function nothingWanted() {
  const sql = testSql();
  try {
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES
              (${E2E_USER}, ${E2E_RELEASE_OUT_ID}, 'to_read'), (${E2E_USER}, ${E2E_RELEASE_MONTH_ID}, 'to_read')`;
  } finally {
    await sql.end();
  }
}

const addSheet = (page: Page) => page.getByRole("dialog", { name: "Add books" });
const addButton = (page: Page) => page.locator("main").getByRole("button", { name: "Add a book", exact: true });

/** The sheet as *Add a book* opens it: Coming out pressed on Search, where each result has its own date, the page not left. */
async function openOnComingOut(page: Page) {
  const button = addButton(page);
  await hydrated(button);
  await button.click();
  const sheet = addSheet(page);
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("group", { name: "Add to" }).getByRole("button", { name: "Coming out" })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByRole("group", { name: "Add to" }).getByRole("button", { name: "Someday" })).toHaveAttribute("aria-pressed", "false");
  await expect(sheet.getByLabel("Release date")).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe("/books/releases");
  return sheet;
}

/** By hand in the open sheet: a title and author, then the date (or No date yet), then the add. */
async function addByHand(page: Page, title: string, date: string | null) {
  const sheet = addSheet(page);
  await sheet.getByRole("group", { name: "Add by" }).getByRole("button", { name: "By hand" }).click();
  await sheet.locator("#hand-title").fill(title);
  await sheet.locator("#hand-author").fill("Hand Author");
  if (date === null) await sheet.getByRole("checkbox", { name: "No date yet" }).check();
  else await sheet.getByLabel("Release date").fill(date);
  await sheet.getByRole("button", { name: "Add to Coming out" }).click();
  await expect(page.locator(".toast-label")).toHaveText("Added to Coming out");
}

test("5.28 AC-1: Add a book opens the sheet on Coming out; By hand next month lists under that month once it closes, Undo removes it, focus returns", TWO, async ({ page }, info) => {
  const title = `${ADDS}${info.project.name} Next Month`;
  await dropAdds();
  try {
    const { next, heading } = easternDays();
    await page.goto("/books/releases");
    await expect(rowTitles(page).first()).toBeVisible();
    await openOnComingOut(page);
    await page.evaluate(() => { (window as unknown as { stayed: boolean }).stayed = true; });
    await expectNoAxeViolations(page, AXE);
    await addByHand(page, title, next);

    await page.keyboard.press("Escape");
    await expect(addSheet(page)).toHaveCount(0);
    await expect(addButton(page)).toBeFocused();
    // Under next month's heading, with no reload: the page behind refreshed after the add.
    await expect(section(page, heading).locator(".row-title").filter({ hasText: title })).toHaveCount(1);
    expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);
    await screenshot(page, info, "5.28-releases-added");

    await page.locator(".toast-undo").click();
    await expect(rowTitles(page).filter({ hasText: title })).toHaveCount(0);
    await expect.poll(async () => {
      const sql = testSql();
      try {
        return (await sql`SELECT deleted_at IS NOT NULL AS removed FROM books WHERE title = ${title}`).map((r) => r.removed);
      } finally {
        await sql.end();
      }
    }).toEqual([true]);
    expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);
    await expectNoAxeViolations(page, AXE);
  } finally {
    await dropAdds();
  }
});

test("5.28 AC-1: with nothing listed, the empty state's Add a book opens the same sheet, not /books/add, and focus returns to it", TWO, async ({ page }) => {
  await nothingWanted();
  await page.goto("/books/releases");
  await expect(page.locator(".slate b")).toHaveText("Nothing coming out");
  await expect(page.locator(".slate a")).toHaveCount(0);
  await openOnComingOut(page);
  await expectNoAxeViolations(page, AXE);
  await page.keyboard.press("Escape");
  await expect(addSheet(page)).toHaveCount(0);
  await expect(page.locator(".slate").getByRole("button", { name: "Add a book" })).toBeFocused();
  expect(new URL(page.url()).pathname).toBe("/books/releases");
});

test("5.28 AC-2: a book added with No date yet lists under No date yet once the sheet closes, without a reload", TWO, async ({ page }, info) => {
  const title = `${ADDS}${info.project.name} Undated`;
  await dropAdds();
  try {
    await page.goto("/books/releases");
    await expect(rowTitles(page).first()).toBeVisible();
    await openOnComingOut(page);
    await page.evaluate(() => { (window as unknown as { stayed: boolean }).stayed = true; });
    await addByHand(page, title, null);
    await page.keyboard.press("Escape");
    await expect(addSheet(page)).toHaveCount(0);
    await expect(section(page, "No date yet").locator(".row-title").filter({ hasText: title })).toHaveCount(1);
    expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);
  } finally {
    await dropAdds();
  }
});

test("5.28 AC-3: Paste a list in the sheet falls back to Someday, as 5.7 made it, and stays there back on Search", ONCE, async ({ page }) => {
  await page.goto("/books/releases");
  const sheet = await openOnComingOut(page);
  const addTo = sheet.getByRole("group", { name: "Add to" });
  await sheet.getByRole("group", { name: "Add by" }).getByRole("button", { name: "Paste a list" }).click();
  await expect(addTo.getByRole("button", { name: "Coming out" })).toHaveCount(0);
  await expect(addTo.getByRole("button", { name: "Someday" })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByLabel("Release date")).toHaveCount(0);
  await sheet.getByRole("group", { name: "Add by" }).getByRole("button", { name: "Search" }).click();
  await expect(addTo.getByRole("button", { name: "Coming out" })).toHaveAttribute("aria-pressed", "false");
  await expect(addTo.getByRole("button", { name: "Someday" })).toHaveAttribute("aria-pressed", "true");
});

test("5.28 AC-4: Add a book is a real, named button, 44px on a phone; the empty state keeps one primary action; axe and contrast", FLOOR, async ({ page }, info) => {
  const phone = (page.viewportSize()?.width ?? 0) < 768;
  const floor = async (button: ReturnType<typeof addButton>) => {
    expect(await button.evaluate((el) => el.tagName)).toBe("BUTTON");
    await expect(button).toHaveAttribute("aria-haspopup", "dialog");
    await expect(button).toHaveAccessibleName("Add a book");
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(phone ? 44 : 24);
    expect(box.width).toBeGreaterThanOrEqual(24);
  };

  await page.goto("/books/releases");
  await expect(rowTitles(page).first()).toBeVisible();
  await floor(addButton(page));
  // Beside the heading, in the header: above the first group.
  const h1 = (await page.getByRole("heading", { level: 1, name: "Coming out" }).boundingBox())!;
  const first = (await page.getByRole("heading", { level: 2 }).first().boundingBox())!;
  expect((await addButton(page).boundingBox())!.y).toBeLessThan(first.y);
  expect((await addButton(page).boundingBox())!.y).toBeLessThan(h1.y + h1.height);
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "5.28-releases-add");

  await nothingWanted();
  await page.goto("/books/releases");
  await expect(page.locator(".slate b")).toHaveText("Nothing coming out");
  // One action, the slate's: the header's is not drawn beside an empty list.
  await expect(page.locator("main").getByRole("button")).toHaveCount(1);
  await expect(page.locator(".slate .btn")).toHaveCount(1);
  await floor(page.locator(".slate").getByRole("button", { name: "Add a book" }));
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "5.28-releases-empty");
});

/** Whatever in `main` resolves to --danger (a list of books is no error): its markup, empty when none. */
async function dangerIn(page: Page) {
  const danger = await tokenColour(page, "--danger");
  return page.locator("main").evaluate((main, d) => [...main.querySelectorAll("*")].filter((el) => {
    const s = getComputedStyle(el);
    return [s.color, s.backgroundColor, s.borderTopColor].includes(d);
  }).map((el) => el.outerHTML.slice(0, 80)), danger);
}

// Task 5.48 (TASK-259, D-227 (2)): Coming out takes the Library's *Sort*, *Release date* first. A third wanted book,
// next year and first by title, so *Title* is seen to reorder.
test("Sort names Release date first; Title lists one list A–Z with no month headings and sort=title in the URL; Release date puts the groups back; by keyboard; the floor (5.48 AC-1, AC-3)",
  TWO, async ({ page }, info) => {
    const LATE = { id: "e2e-rel-so-late", title: "E2E A Release Later" };
    const sql = testSql();
    try {
      await sql`INSERT INTO books (id, title) VALUES (${LATE.id}, ${LATE.title})`;
      await sql`INSERT INTO releases (book_id, release_date) VALUES (${LATE.id}, ${`${new Date().getUTCFullYear() + 2}-06-01`})`;
      await page.goto("/books/releases");
      const sort = page.locator("main").getByRole("group", { name: "Order" }).getByRole("button");
      await expect(sort).toHaveText("Sort: Release date");
      await expect(sort).toHaveAccessibleName("Sort: Release date");
      if ((page.viewportSize()?.width ?? 0) < 768) expect((await sort.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText(/^Out now/);
      await expect(rowTitles(page)).toHaveText([E2E_RELEASE_OUT_TITLE, E2E_RELEASE_MONTH_TITLE, LATE.title]);

      await hydrated(sort);
      await sort.focus();
      await page.keyboard.press("Enter");
      const menu = page.locator("main").getByRole("group", { name: "Sort" });
      await expect(menu.getByRole("link").first()).toHaveText("Release date");
      await expect(menu.getByRole("link", { name: "Release date" })).toBeFocused();
      await expectNoAxeViolations(page, AXE);
      await screenshot(page, info, "releases-sort-open");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      await expect(menu.getByRole("link", { name: "Title" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/books\/releases\?sort=title$/);
      await expect(sort).toHaveAccessibleName("Sort: Title, A–Z");
      // One list: no Out now, no month, each row keeping its date.
      await expect(page.getByRole("heading", { level: 2 })).toHaveCount(0);
      await expect(rowTitles(page)).toHaveText([LATE.title, E2E_RELEASE_OUT_TITLE, E2E_RELEASE_MONTH_TITLE]);
      await expect(page.locator(".book-row .row-meta")).toHaveCount(3);
      await expectNoHorizontalScroll(page);
      await expectNoAxeViolations(page, AXE);
      expect(await contrastFailures(page)).toEqual([]);
      expect(await dangerIn(page)).toEqual([]);

      await sort.click();
      await menu.getByRole("link", { name: "Release date" }).click();
      await expect(page).toHaveURL(/\/books\/releases\?sort=release-date$/);
      await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText(/^Out now/);
      await expect(rowTitles(page)).toHaveText([E2E_RELEASE_OUT_TITLE, E2E_RELEASE_MONTH_TITLE, LATE.title]);
    } finally {
      await sql`DELETE FROM books WHERE id = ${LATE.id}`;
      await sql.end();
    }
  });

// --- Task 5.57, 2 of 3 (TASK-292, D-252): a Hardcover result brings its release date, or asks for one --------------

/** Coming out in the sheet, with an invented Hardcover answer: a dated result and a dateless one. */
async function searchComingOut(page: Page, of: string) {
  const book = (hardcoverId: number, title: string, releaseDate: string | null) => ({
    hardcoverId, title: `${of} ${title}`, subtitle: null, authors: ["Hand Author"], authorIds: [hardcoverId], series: null,
    seriesId: null, position: null, year: 2097, releaseDate, pages: 300, coverUrl: null,
  });
  await page.route("**/api/books/search", (route) => route.fulfill({ json: {
    query: "invented", status: "ok", library: [], offers: { series: [], authors: [] }, wordsPerPage: 275,
    hardcover: [book(444011, "Dated", "2097-05-04"), book(444012, "Dateless", null)],
  } }));
  await page.goto("/books/releases");
  await expect(rowTitles(page).first()).toBeVisible();
  const sheet = await openOnComingOut(page);
  await sheet.getByLabel("Title or author").fill("invented");
  const result = (title: string) => sheet.getByRole("listitem", { name: `${of} ${title} Hardcover` });
  await expect(result("Dated")).toContainText("Out 4 May 2097 · Hardcover");
  await expect(result("Dateless")).toContainText("No release date on Hardcover");
  return { sheet, dated: result("Dated"), dateless: result("Dateless") };
}

test("5.57 AC-1, AC-2, AC-3: the date shows before the add and is saved as Hardcover's; the dateless result asks, and No date yet adds it undated", TWO, async ({ page }, info) => {
  const of = `${ADDS}${info.project.name}`;
  await dropAdds();
  const sql = testSql();
  const saved = async () => (await sql`SELECT b.title, r.release_date, r.source FROM releases r JOIN books b ON b.id = r.book_id
    WHERE b.title LIKE ${`${of}%`} ORDER BY b.title`).map((r) => [r.title, r.release_date, r.source]);
  try {
    const { dated, dateless } = await searchComingOut(page, of);
    await dated.getByRole("button", { name: /^Add to Coming out/ }).click();
    await expect(page.locator(".toast")).toContainText(`${of} Dated · out 4 May 2097`);
    expect(await saved()).toEqual([[`${of} Dated`, "2097-05-04", "hardcover"]]);

    const add = dateless.getByRole("button", { name: /^Add to Coming out/ });
    await add.click();
    const date = dateless.getByLabel("Release date", { exact: true });
    await expect(date).toBeFocused();
    await expect(date).toHaveAccessibleDescription("No release date on Hardcover");
    await add.click();
    await expect(dateless.locator(".field-err")).toHaveText("! Pick a release date, or No date yet");
    expect(await saved()).toHaveLength(1);
    await dateless.getByRole("checkbox", { name: "No date yet" }).check();
    await add.click();
    await expect(page.locator(".toast")).toContainText(`${of} Dateless · no date yet`);
    expect(await saved()).toEqual([[`${of} Dated`, "2097-05-04", "hardcover"], [`${of} Dateless`, null, null]]);
  } finally {
    await sql.end();
    await dropAdds();
  }
});

test("5.57 AC-6: a result's date and its field, and the bar's list, meet the floor: labelled, 44px on a phone, nothing red, axe and contrast", FLOOR, async ({ page }, info) => {
  const phone = (page.viewportSize()?.width ?? 0) < 768;
  const { sheet, dated, dateless } = await searchComingOut(page, "Never Added");
  const danger = await tokenColour(page, "--danger");
  const floor = async (name: string) => {
    expect(await sheet.evaluate((el, d) => [...el.querySelectorAll("*")].filter((x) => {
      const s = getComputedStyle(x);
      return [s.color, s.backgroundColor, s.borderTopColor].includes(d);
    }).map((x) => x.outerHTML.slice(0, 80)), danger)).toEqual([]);
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, AXE);
    expect(await contrastFailures(page)).toEqual([]);
    await screenshot(page, info, name);
  };
  const tall = async (...controls: ReturnType<Page["locator"]>[]) => {
    for (const c of controls) expect((await c.boundingBox())!.height).toBeGreaterThanOrEqual(phone ? 44 : 24);
  };

  await dateless.getByRole("button", { name: /^Add to Coming out/ }).click();
  await expect(dateless.getByLabel("Release date", { exact: true })).toBeFocused();
  await tall(dateless.getByLabel("Release date", { exact: true }), dateless.locator(".reldate-none"),
    dated.getByRole("button", { name: /^Change date/ }));
  await floor("5.57-add-date");

  for (const row of [dated, dateless]) await row.locator(".res-check input").check();
  const bar = sheet.getByRole("group", { name: "Checked books" });
  await expect(bar.getByText("1 has no release date")).toBeVisible();
  await bar.getByRole("button", { name: "Add 2 to Coming out" }).click();
  await expect(bar.getByLabel("Release date", { exact: true })).toBeFocused();
  await tall(bar.getByLabel("Release date", { exact: true }), bar.locator(".reldate-none"), bar.locator(".choice-add"));
  await floor("5.57-add-date-several");
});

// --- Task 5.57, 3 of 3 (TASK-293, D-252): a moved date, a typed one Hardcover's differs from, and Check dates -----

const CHECKED = { moved: "e2e-rel-moved", typed: "e2e-rel-typed", year: "e2e-rel-year" };
const MOVED_TITLE = "E2E Date Moved";
const TYPED_TITLE = "E2E Date Typed";
const YEAR_TITLE = "E2E Date Year Alone";

/**
 * Three wanted books of this test's own: one Hardcover moved today, one typed whose Hardcover date differs, and one
 * Hardcover knows only the year of (task 5.57b).
 */
async function withDates(run: (sql: ReturnType<typeof testSql>) => Promise<void>) {
  const sql = testSql();
  const drop = async () => {
    await sql`DELETE FROM books WHERE id IN (${CHECKED.moved}, ${CHECKED.typed}, ${CHECKED.year})`;
    await sql`DELETE FROM hardcover_cache WHERE key = 'release:455002'`;
  };
  try {
    await drop();
    await sql`INSERT INTO books (id, title, hardcover_id) VALUES (${CHECKED.moved}, ${MOVED_TITLE}, 455001), (${CHECKED.typed}, ${TYPED_TITLE}, 455002),
      (${CHECKED.year}, ${YEAR_TITLE}, 455003)`;
    await sql`INSERT INTO releases (book_id, release_date, source, was_date, moved_on) VALUES
      (${CHECKED.moved}, '2097-06-01', 'hardcover', '2097-05-04', (now() AT TIME ZONE 'America/New_York')::date),
      (${CHECKED.typed}, '2097-05-04', 'hand', NULL, NULL),
      (${CHECKED.year}, '2097-01-01', 'hardcover', NULL, NULL)`;
    await sql`INSERT INTO hardcover_cache (key, body) VALUES ('release:455002', '{"date":"2097-07-06"}')`;
    await run(sql);
  } finally {
    await drop();
    await sql.end();
  }
}
const rowOf = (page: Page, title: string) => page.locator(".rel-row").filter({ hasText: title });

test("5.57 AC-4: Use Hardcover's date saves it as Hardcover's and moves the row, focus on its Got it; Undo puts yours back, typed; Check dates says busy, done and failed", TWO, async ({ page }, info) => {
  await withDates(async (sql) => {
    const stored = async () => (await sql`SELECT release_date, source FROM releases WHERE book_id = ${CHECKED.typed}`)[0];
    await page.goto("/books/releases");
    const use = page.getByRole("button", { name: `Use Hardcover's date: ${TYPED_TITLE}` });
    await expect(section(page, "May 2097").locator(".row-title")).toHaveText([TYPED_TITLE]);
    // The roadmap's Check at 390 and 1280px: the moved row, nothing red, axe.
    await expect(rowOf(page, MOVED_TITLE).locator(".rel-was")).toHaveText("was 4 May 2097");
    expect(await dangerIn(page)).toEqual([]);
    await expectNoAxeViolations(page, AXE);
    await screenshot(page, info, "5.57-releases-dates-check");
    await hydrated(use);
    await use.focus();
    await page.keyboard.press("Enter");
    await expect(section(page, "July 2097").locator(".row-title")).toHaveText([TYPED_TITLE]);
    await expect(use).toHaveCount(0);
    await expect(gotIt(page, TYPED_TITLE)).toBeFocused();
    expect(await stored()).toEqual({ release_date: "2097-07-06", source: "hardcover" });
    await page.locator(".toast-undo").click();
    await expect(section(page, "May 2097").locator(".row-title")).toHaveText([TYPED_TITLE]);
    expect(await stored()).toEqual({ release_date: "2097-05-04", source: "hand" });

    let answer = () => {};
    let status = 200;
    await page.route("**/api/releases/check", async (route) => {
      await new Promise<void>((resolve) => { answer = resolve; });
      await route.fulfill({ status, json: { status: "done", looked: 2, asked: 2, written: 1, failed: 0, differs: [],
        changed: [{ id: CHECKED.moved, title: MOVED_TITLE, was: "2097-05-04", date: "2097-06-01" }] } });
    });
    const check = page.getByRole("button", { name: "Check dates" });
    const said = page.locator(".rel-check").getByRole("status");
    await check.click();
    await expect(said).toHaveText("Asking Hardcover…");
    await expect(check).toHaveAttribute("aria-busy", "true");
    answer();
    await expect(said).toHaveText("1 date moved.");
    await expect(check).not.toHaveAttribute("aria-busy");
    status = 500;
    await check.click();
    await expect(said).toHaveText("Asking Hardcover…");
    answer();
    await expect(said).toHaveText("Couldn't check the dates. Try again.");
    expect(await dangerIn(page)).toEqual([]);
  });
});

// Task 6.104 (TASK-416): a dropped connection reads in the app's words, at each `ui.viewports` width in both themes.
test("6.104: Use Hardcover's date and Remove say they couldn't reach the server", ONCE, async ({ page }, info) => {
  test.slow(); // twelve rounds of checks and screenshots
  await withDates(async (sql) => {
    await page.route("**/api/releases", (route) => route.abort());
    await page.goto("/books/releases");
    const row = rowOf(page, TYPED_TITLE);
    const use = page.getByRole("button", { name: `Use Hardcover's date: ${TYPED_TITLE}` });
    await hydrated(use);
    await use.click();
    await expect(row.locator('.rel-theirs [role="status"]')).toHaveText("Not saved: couldn't reach the server");
    await more(page, TYPED_TITLE).click();
    await page.getByRole("menuitem", { name: "Remove" }).click();
    await expect(row.locator('.rel-got [role="status"]')).toHaveText("Not removed: couldn't reach the server");

    await row.scrollIntoViewIfNeeded();
    for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      // On a phone Remove's line wraps under the buttons: a wider column would break the title mid-word.
      if (width < 768) {
        const [column, buttons] = [(await row.locator(".rel-got").boundingBox())!, (await row.locator(".rel-verbs").boundingBox())!];
        expect(column.width).toBeLessThanOrEqual(buttons.width + 1);
      }
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await expectNoHorizontalScroll(page);
        await expectNoAxeViolations(page, AXE);
        expect(await contrastFailures(page)).toEqual([]);
        expect(await dangerIn(page)).toEqual([]);
        await screenshot(page, info, `6.104-releases-${width}-${colorScheme}`);
      }
    }

    // Nothing was written: the date is still yours, and the book is still here.
    expect((await sql`SELECT release_date, source FROM releases WHERE book_id = ${CHECKED.typed}`)[0])
      .toEqual({ release_date: "2097-05-04", source: "hand" });
    expect(await removedAt(CHECKED.typed)).toBe(false);
  });
});

test("5.57 AC-1, AC-6, 5.57b AC-5: a moved book's row reads was 4 May; a year alone has its own heading after its months; the typed one's offer and Check dates meet the floor: 44px on a phone, nothing red, axe and contrast", FEEL, async ({ page }, info) => {
  const least = (page.viewportSize()?.width ?? 0) < 768 ? 44 : 24;
  await withDates(async () => {
    await page.goto("/books/releases");
    await expect(rowOf(page, MOVED_TITLE).locator(".rel-was")).toHaveText("was 4 May 2097");
    await expect(rowOf(page, TYPED_TITLE)).toContainText("Hardcover says 6 Jul 2097");
    await expect(page.locator(".rel-check-line")).toContainText("Dates checked just now");
    // The year alone: a real heading with its count, under every month of its year.
    await expect(page.getByRole("heading", { level: 2 }).filter({ hasText: "2097" })).toHaveText(["May 2097 1", "June 2097 1", "2097 1"]);
    await expect(page.getByRole("region", { name: "2097 1", exact: true }).locator(".row-title")).toHaveText([YEAR_TITLE]);
    for (const name of ["Check dates", `Use Hardcover's date: ${TYPED_TITLE}`]) {
      expect((await page.getByRole("button", { name }).boundingBox())!.height).toBeGreaterThanOrEqual(least);
    }
    expect(await dangerIn(page)).toEqual([]);
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, AXE);
    expect(await contrastFailures(page)).toEqual([]);
    await rowOf(page, TYPED_TITLE).scrollIntoViewIfNeeded();
    await screenshot(page, info, "5.57-releases-dates");
  });
});

// --- 6.106 (TASK-420): with the keyboard, a row that leaves Coming out hands focus on; Undo gives it back -----------

/** A press made with the keyboard: `locator.click()` is a mouse press, which moves no focus. */
async function press(page: Page, button: Locator) {
  await hydrated(button);
  await button.focus();
  await page.keyboard.press("Enter");
}

/** The toast's Undo, reached with F6 (D-116). */
async function undoByF6(page: Page) {
  const undo = page.locator(".toast").getByRole("button", { name: "Undo" });
  await expect(undo).toBeVisible();
  await page.keyboard.press("F6");
  await expect(undo).toBeFocused();
  await page.keyboard.press("Enter");
}

/** Remove from the row's ⋯, by keyboard: the menu opens on its one item. */
async function removeByKeys(page: Page, title: string) {
  await press(page, more(page, title));
  await expect(page.getByRole("menuitem", { name: "Remove" })).toBeFocused();
  await page.keyboard.press("Enter");
}

const h1 = (page: Page) => page.getByRole("heading", { level: 1, name: "Coming out" });

test("6.106 AC-1: Got it and Remove hand focus to the same control on the next row, else the one before; Undo returns it", ONCE, async ({ page }) => {
  await page.goto("/books/releases");
  await expect(rowTitles(page)).toHaveText([E2E_RELEASE_OUT_TITLE, E2E_RELEASE_MONTH_TITLE]);

  // The first row's: the next row's, across the month heading.
  await press(page, gotIt(page, E2E_RELEASE_OUT_TITLE));
  await expect(rowTitles(page)).toHaveText([E2E_RELEASE_MONTH_TITLE]);
  await expect(gotIt(page, E2E_RELEASE_MONTH_TITLE)).toBeFocused();
  // The flat button on this row still shows the keyboard's ring.
  expect((await computedStyle(gotIt(page, E2E_RELEASE_MONTH_TITLE), ["box-shadow"]))["box-shadow"]).not.toBe("none");
  await page.keyboard.press("Control+z");
  await expect(rowTitles(page)).toHaveText([E2E_RELEASE_OUT_TITLE, E2E_RELEASE_MONTH_TITLE]);
  await expect(gotIt(page, E2E_RELEASE_OUT_TITLE)).toBeFocused();

  // The last row's: the one before.
  await press(page, gotIt(page, E2E_RELEASE_MONTH_TITLE));
  await expect(rowTitles(page)).toHaveText([E2E_RELEASE_OUT_TITLE]);
  await expect(gotIt(page, E2E_RELEASE_OUT_TITLE)).toBeFocused();
  await undoByF6(page);
  await expect(gotIt(page, E2E_RELEASE_MONTH_TITLE)).toBeFocused();

  await removeByKeys(page, E2E_RELEASE_OUT_TITLE);
  await expect(rowTitles(page)).toHaveText([E2E_RELEASE_MONTH_TITLE]);
  await expect(more(page, E2E_RELEASE_MONTH_TITLE)).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(rowTitles(page)).toHaveText([E2E_RELEASE_OUT_TITLE, E2E_RELEASE_MONTH_TITLE]);
  await expect(more(page, E2E_RELEASE_OUT_TITLE)).toBeFocused();
});

test("6.106 AC-5: the last book gone from Coming out puts focus on the heading, and Undo on the row that came back", ONCE, async ({ page }) => {
  const sql = testSql();
  try {
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${E2E_RELEASE_MONTH_ID}, 'to_read')`;
  } finally {
    await sql.end();
  }
  await page.goto("/books/releases");
  await expect(rowTitles(page)).toHaveText([E2E_RELEASE_OUT_TITLE]);

  for (const take of [
    { press: () => press(page, gotIt(page, E2E_RELEASE_OUT_TITLE)), control: gotIt(page, E2E_RELEASE_OUT_TITLE) },
    { press: () => removeByKeys(page, E2E_RELEASE_OUT_TITLE), control: more(page, E2E_RELEASE_OUT_TITLE) },
  ]) {
    await take.press();
    // The server's redraw draws the empty state: the heading is still the focused one after it.
    await expect(page.locator(".slate b")).toHaveText("Nothing coming out");
    await expect(h1(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator(".slate").getByRole("button", { name: "Add a book" })).toBeFocused();
    await page.keyboard.press("Control+z");
    await expect(rowTitles(page)).toHaveText([E2E_RELEASE_OUT_TITLE]);
    await expect(take.control).toBeFocused();
  }
});

test("6.106 AC-1: a Got it the server refuses keeps the row, says so, and focus stays on it", ONCE, async ({ page }) => {
  await page.route("**/api/progress/book", (route) => route.fulfill({ status: 500, json: { error: "no" } }));
  await page.goto("/books/releases");
  await press(page, gotIt(page, E2E_RELEASE_OUT_TITLE));
  await expect(rowOf(page, E2E_RELEASE_OUT_TITLE).locator('.rel-got [role="status"]')).not.toBeEmpty();
  await expect(gotIt(page, E2E_RELEASE_OUT_TITLE)).toBeFocused();
});

test("6.106: a mouse press on Got it or Remove moves focus nowhere", ONCE, async ({ page }) => {
  // Room below, so a page left shorter by the row can't move the scroll position by itself.
  const room = "*{overflow-anchor:none} main{padding-bottom:1200px}";
  const ring = () => page.evaluate(() => document.querySelector(":focus-visible")?.outerHTML ?? null);
  const scrolled = () => page.evaluate(() => window.scrollY);
  await page.goto("/books/releases");
  await page.addStyleTag({ content: room });
  const first = gotIt(page, E2E_RELEASE_OUT_TITLE);
  await hydrated(first);
  await first.scrollIntoViewIfNeeded();
  let y = await scrolled();
  await first.click();
  await expect(rowTitles(page)).toHaveText([E2E_RELEASE_MONTH_TITLE]);
  await expect(page.locator(".toast")).toBeVisible();
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  expect(await ring()).toBeNull();
  expect(await scrolled()).toBe(y);

  await page.reload();
  await page.addStyleTag({ content: room });
  const trigger = more(page, E2E_RELEASE_MONTH_TITLE);
  await hydrated(trigger);
  await trigger.scrollIntoViewIfNeeded();
  await trigger.click();
  y = await scrolled();
  await page.getByRole("menuitem", { name: "Remove" }).click();
  await expect(page.locator(".slate b")).toHaveText("Nothing coming out");
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  expect(await ring()).toBeNull();
  expect(await scrolled()).toBe(y);
});

test("6.106 AC-6: Coming out after a keyboard Got it, with a next row and with none, at each viewport width", ONCE, async ({ page }, info) => {
  test.slow(); // twelve rounds of checks and screenshots
  for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]]) {
    await reset();
    await page.setViewportSize({ width, height });
    await page.goto("/books/releases");
    await press(page, gotIt(page, E2E_RELEASE_OUT_TITLE));
    await expect(gotIt(page, E2E_RELEASE_MONTH_TITLE)).toBeFocused();
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, AXE);
    await screenshot(page, info, `6.106-releases-handed-on-${width}`);
    await press(page, gotIt(page, E2E_RELEASE_MONTH_TITLE));
    await expect(page.locator(".slate b")).toHaveText("Nothing coming out");
    await expect(h1(page)).toBeFocused();
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, AXE);
    await screenshot(page, info, `6.106-releases-none-left-${width}`);
  }
});
