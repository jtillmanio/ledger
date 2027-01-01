// @area: books
// Task 5.35, part 2 of 2 (TASK-214; F-23, D-210, D-105): closing a quarter in a real browser, against the TEST database.
// The first visit after a quarter ends carries the books in hand and says so in an Undo toast; a grey line on the books
// dashboard and a row in the Inbox open the review's sheet, where each book left behind has four verbs, each with an Undo;
// and when the plan is due for the quarter the books move into, the two are one step: the plan sheet starts with *Left from Q4*.
//
// The browser can't fix the server's day, so the spec works from the real one: the quarter that has just ended is always the
// one before today's (`endedQuarter`), and the books move into the quarter you're in. *Open the next quarter* is set to 0
// weeks, so the quarter you're in is the one *Plan* is due for while nothing records it (D-212), on every day of the year. The
// roadmap's 2027-01-01 numbers are proved at that fixed day in test/quarter-close.test.ts and test/quarter-close-screens.test.ts.
//
// The fixture, under *e2e-qc-* ids: the ended quarter holds A Reading (first), B Listening (second), and To read E and F; the
// quarter you're in holds G. A and B began before it did, so the review lists them as carried.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { today } from "../../src/lib/finish-date";
import { quarterName } from "../../src/lib/format";
import { quarterOf } from "../../src/lib/plan-open";
import { endedQuarter, quarterStart } from "../../src/lib/quarter-close";
import { testSql, type TestSql } from "../db";
import {
  contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, tokenColour,
} from "./helpers";

const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria",
  "target-size", "label", "aria-dialog-name", "aria-required-children", "aria-required-parent",
];

const INTO = quarterOf(today());
const ENDED = endedQuarter(today());
const INTO_NAME = quarterName(INTO);
/** The carried toast's words, written out (not through the helper the page uses). */
const CARRIED = `2 books carried into ${INTO_NAME}`;
const ENDED_NAME = quarterName(ENDED);
const FROM = ENDED.slice(5);
const id = (key: string) => `e2e-qc-${key}`;
const HREF = `/books/plan?year=${INTO.slice(0, 4)}&plan=${INTO}`;
/** Ten days before the quarter you're in began: A and B were started in the quarter that ended. */
const STARTED = (() => {
  const [y, m, d] = quarterStart(INTO).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - 10)).toISOString().slice(0, 10);
})();

async function withSql<T>(work: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

const clean = () => withSql(async (sql) => {
  await sql`DELETE FROM books WHERE id LIKE 'e2e-qc-%'`;
});

let savedSettings: Record<string, unknown> | undefined;
let savedPlanned: { period: string; planned_at: Date }[] = [];
let savedEnded: Record<string, unknown>[] = [];

test.beforeAll(async () => {
  await withSql(async (sql) => {
    [savedSettings] = await sql`SELECT * FROM reading_settings WHERE user_id = ${E2E_USER}`;
    savedPlanned = await sql<{ period: string; planned_at: Date }[]>`SELECT period, planned_at FROM quarter_planned`;
    savedEnded = await sql`SELECT * FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${ENDED}`;
    await sql`DELETE FROM reading_settings WHERE user_id = ${E2E_USER}`;
    await sql`INSERT INTO reading_settings (user_id, minutes_per_day, words_per_minute, plan_opens_weeks)
              VALUES (${E2E_USER}, 60, 185, 0)`;
  });
});
test.afterAll(async () => {
  await clean();
  await withSql(async (sql) => {
    await sql`DELETE FROM reading_settings WHERE user_id = ${E2E_USER}`;
    if (savedSettings) await sql`INSERT INTO reading_settings ${sql(savedSettings)}`;
    await sql`DELETE FROM quarter_planned`;
    for (const row of savedPlanned) await sql`INSERT INTO quarter_planned (period, planned_at) VALUES (${row.period}, ${row.planned_at})`;
    await sql`DELETE FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${ENDED}`;
    for (const row of savedEnded) await sql`INSERT INTO reading_plan ${sql(row)}`;
  });
});

/**
 * Every test starts with the fixture in and the quarter you're in recorded as planned (`planned`), so the review has its own
 * line, or not recorded (so *Plan* is due for it and the review folds into that step).
 */
async function seed(planned: boolean) {
  await clean();
  await withSql(async (sql) => {
    await sql`DELETE FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${ENDED}`;
    await sql`DELETE FROM quarter_planned WHERE period = ${INTO}`;
    if (planned) await sql`INSERT INTO quarter_planned (period) VALUES (${INTO})`;
    const book = async (key: string, status: string, period: string, ordinal: number, started = false) => {
      await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${id(key)}, ${"Close " + key.toUpperCase()}, 50000, 'stated')`;
      await sql`INSERT INTO book_status (user_id, book_id, status, started_on, started_on_precision)
        VALUES (${E2E_USER}, ${id(key)}, ${status}, ${started ? STARTED : null}, ${started ? "exact" : "none"})`;
      await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${id(key)}, ${period}, ${ordinal})`;
    };
    await book("a", "reading", ENDED, 1, true);
    await book("b", "listening", ENDED, 2, true);
    await book("e", "to_read", ENDED, 3);
    await book("f", "to_read", ENDED, 4);
    await book("g", "to_read", INTO, 1);
  });
}

/** The fixture's books planned in `period`, as `[key, ordinal]` in order. */
const planOf = (period: string) => withSql(async (sql) =>
  (await sql<{ book_id: string; ordinal: number | null }[]>`
    SELECT book_id, ordinal FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${period} AND book_id LIKE 'e2e-qc-%'
    ORDER BY ordinal`).map((r) => [r.book_id.replace("e2e-qc-", ""), r.ordinal] as const));
const statusOf = (key: string) => withSql(async (sql) =>
  (await sql<{ status: string }[]>`SELECT status FROM book_status WHERE user_id = ${E2E_USER} AND book_id = ${id(key)}`)[0]?.status);
const lastIn = (period: string) => withSql(async (sql) =>
  (await sql<{ last: number }[]>`SELECT MAX(ordinal) AS last FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${period}`)[0].last);

/** The sheet, wherever it is drawn: the dialog below 1024px, the side rail from 1024px. */
const panel = (page: Page) => page.locator('.sheet[role="dialog"], aside.plan-side');
const closeLine = (page: Page) => page.locator('[data-slot="rollup"] .close-line');
const planLine = (page: Page) => page.locator('[data-slot="rollup"] .plan-line');
const inboxRow = (page: Page) => page.locator("ul.notes > li.close-review");
const rowOf = (scope: Locator, key: string) => scope.locator(`li[data-book="${id(key)}"]`);
const toastLabel = (page: Page) => page.locator(".toast .toast-label");

/** Nothing under `scope` resolves to --danger (a dashboard is never red). */
async function noDanger(page: Page, scope: Locator) {
  const danger = await tokenColour(page, "--danger");
  expect(await scope.locator("*").evaluateAll((els, d) => els.filter((el) => {
    const cs = getComputedStyle(el);
    return [cs.color, cs.backgroundColor, cs.borderTopColor].includes(d);
  }).length, danger)).toBe(0);
}

for (const at of ["w390-light", "w1280-light"]) {
  test(`AC-1, AC-2 (${at}): the first visit carries A and B to the top of the quarter you're in and says so with an Undo; Undo puts them back in the ended quarter and the refresh doesn't carry them again`, { tag: `@at-${at}` }, async ({ page }) => {
    await seed(true);
    await page.goto("/books");
    await hydrated(page.locator("main.books-dash"));
    await expect(toastLabel(page)).toHaveText(CARRIED);
    expect(await planOf(INTO)).toEqual([["a", 1], ["b", 2], ["g", 3]]);
    expect(await planOf(ENDED)).toEqual([["e", 1], ["f", 2]]);
    // The *Up next* shelf lists To read books only: A and B, in hand, were never on it, carried or not (AC-2's shelf clause).
    const shelf = page.locator('[data-slot="next"]');
    await expect(shelf).not.toContainText("Close A");
    await expect(shelf).not.toContainText("Close B");

    await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
    await expect(page).toHaveURL(/carry=off/);
    await expect.poll(() => planOf(ENDED)).toEqual([["a", 1], ["b", 2], ["e", 3], ["f", 4]]);
    expect(await planOf(INTO)).toEqual([["g", 1]]);
    // The render the Undo asked for carried nothing, and a reload of that URL doesn't either.
    await page.reload();
    await hydrated(page.locator("main.books-dash"));
    expect(await planOf(INTO)).toEqual([["g", 1]]);
    await expect(shelf).not.toContainText("Close A");
    await expect(shelf).not.toContainText("Close B");

    // A fresh visit carries them again: a book still Reading in the ended quarter carries (TASK-213).
    await page.goto("/books");
    await hydrated(page.locator("main.books-dash"));
    await expect(toastLabel(page)).toHaveText(CARRIED);
    expect(await planOf(INTO)).toEqual([["a", 1], ["b", 2], ["g", 3]]);
  });
}

for (const at of ["w390-light", "w1280-light"]) {
  test(`Check, AC-1, AC-3 (${at}): the dashboard line opens the sheet listing the carried books and E and F with four verbs; each verb's Undo puts the book back in the ended quarter; deciding both takes the line and the row away; axe passes, nothing is --danger`, { tag: `@at-${at}` }, async ({ page }) => {
    await seed(true);
    await page.goto("/books");
    await hydrated(page.locator("main.books-dash"));
    const line = closeLine(page);
    await expect(line).toHaveCount(1);
    await expect(line).toHaveText(`Close ${ENDED_NAME}: 2 books left →`);
    // Grey, a button that opens a dialog; the plan's own line is not drawn (it is recorded); the five slots keep their order.
    const opener = line.getByRole("button");
    expect(await opener.evaluate((el) => getComputedStyle(el).color)).toBe(await tokenColour(page, "--muted"));
    await expect(planLine(page)).toHaveCount(0);
    expect(await page.locator("[data-slot]").evaluateAll((els) => els.map((el) => el.getAttribute("data-slot"))))
      .toEqual(["now", "next", "position", "situation", "rollup"]);
    await noDanger(page, page.locator("main.books-dash"));
    expect((await opener.boundingBox())!.height).toBeGreaterThanOrEqual(24);

    await opener.click();
    const sheet = panel(page);
    await expect(sheet.getByRole("heading", { name: `Close ${ENDED_NAME}` })).toBeFocused();
    await expect(sheet.locator("section.cl-carried li")).toHaveCount(2);
    await expect(sheet.locator("section.cl-carried")).toContainText("Close A");
    await expect(sheet.locator("section.cl-decide li.cl-row")).toHaveCount(2);
    for (const key of ["e", "f"]) {
      const names = await rowOf(sheet, key).getByRole("button").evaluateAll((els) => els.map((el) => el.textContent));
      expect(names).toEqual([
        `Next quarter: Close ${key.toUpperCase()}`, `On deck: Close ${key.toUpperCase()}`,
        `Someday: Close ${key.toUpperCase()}`, `Park: Close ${key.toUpperCase()}`,
      ]);
    }
    const verb = rowOf(sheet, "e").getByRole("button", { name: /^Next quarter/ });
    expect((await verb.boundingBox())!.height).toBeGreaterThanOrEqual(page.viewportSize()!.width < 768 ? 44 : 24);
    await noDanger(page, sheet);
    await expectNoAxeViolations(page, AXE);

    // Each verb's Undo, by the row's own Undo, puts the book back in the ended quarter, To read.
    for (const [name, where] of [["Next quarter", INTO_NAME], ["On deck", "On deck"], ["Someday", "Someday"], ["Park", "Parked"]] as const) {
      const e = rowOf(sheet, "e");
      await e.getByRole("button", { name: new RegExp(`^${name}`) }).click();
      await expect(e.locator(".cl-done")).toContainText(`✓ ${where}`);
      await e.getByRole("button", { name: /^Undo/ }).click();
      await expect(e.getByRole("button", { name: /^Next quarter/ })).toBeVisible();
      await expect.poll(() => planOf(ENDED)).toEqual([["e", 1], ["f", 2]]);
      expect(await statusOf("e")).toBe("to_read");
    }

    // The toast's Undo takes the last decision back too.
    // The row answers before the write lands: wait for the database, not the click.
    await rowOf(sheet, "e").getByRole("button", { name: /^Next quarter/ }).click();
    await expect.poll(() => planOf(INTO)).toEqual([["a", 1], ["b", 2], ["g", 3], ["e", 4]]);
    expect((await lastIn(INTO))).toBe(4);
    await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
    await expect.poll(() => planOf(ENDED)).toEqual([["e", 1], ["f", 2]]);

    // Decide both: the sheet says nothing is left; closing it takes the line and the Inbox row away.
    await rowOf(sheet, "e").getByRole("button", { name: /^On deck/ }).click();
    await rowOf(sheet, "f").getByRole("button", { name: /^Someday/ }).click();
    await expect(sheet.locator(".cl-none")).toHaveText("Nothing left to decide.");
    await expect.poll(async () => (await planOf("on_deck")).map(([k]) => k)).toEqual(["e"]);
    await expect.poll(() => planOf(ENDED)).toEqual([]);
    expect(await planOf("someday")).toEqual([]);
    expect(await statusOf("f")).toBe("to_read");
    await sheet.getByRole("button", { name: "Done" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(closeLine(page)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Books", level: 1 })).toBeFocused();
    await page.goto("/inbox");
    await expect(inboxRow(page)).toHaveCount(0);
  });
}

test("AC-3: the Inbox row is Close <quarter> with a Review button that opens the same sheet; Esc gives focus back to it", async ({ page }) => {
  await seed(true);
  await page.goto("/inbox");
  const row = inboxRow(page);
  await expect(row).toHaveCount(1);
  expect(await page.locator("ul.notes > li").first().getAttribute("class")).toContain("close-review");
  await expect(row.locator(".rt")).toHaveText(`Close ${ENDED_NAME}`);
  await expect(row.locator(".rs")).toContainText("2 books left to decide");
  await noDanger(page, row);
  const review = row.getByRole("button", { name: `Review ${ENDED_NAME}` });
  await hydrated(review);
  await review.click();
  const sheet = panel(page);
  await expect(rowOf(sheet, "e")).toBeVisible();
  await expect(rowOf(sheet, "f")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(review).toBeFocused();
});

// 6.106 (TASK-419): closing the last book of a quarter from the Inbox takes the row away; focus is on the heading.

const capture = (page: Page) => page.getByRole("heading", { level: 1, name: "Capture" });

/** A press made with the keyboard: `locator.click()` is a mouse press. */
async function pressKey(page: Page, button: Locator) {
  await hydrated(button);
  await button.focus();
  await page.keyboard.press("Enter");
}

/** From the Inbox's row: both books left behind decided, and the sheet shut, each press made by `press`. */
async function closeFromInbox(page: Page, press: (page: Page, button: Locator) => Promise<void>) {
  await page.goto("/inbox");
  await press(page, inboxRow(page).getByRole("button", { name: `Review ${ENDED_NAME}` }));
  const sheet = panel(page);
  await press(page, rowOf(sheet, "e").getByRole("button", { name: /^On deck/ }));
  await expect(rowOf(sheet, "e").locator(".cl-done")).toContainText("✓ On deck");
  await press(page, rowOf(sheet, "f").getByRole("button", { name: /^Someday/ }));
  await expect(sheet.locator(".cl-none")).toHaveText("Nothing left to decide.");
  await press(page, sheet.getByRole("button", { name: "Done" }));
  await expect(sheet).toHaveCount(0);
  await expect(inboxRow(page)).toHaveCount(0);
}

test("6.106 AC-2: closing the last book of a quarter from the Inbox leaves focus on Capture; Undo brings the row back and leaves focus there", { tag: "@at-w390-light" }, async ({ page }) => {
  await seed(true);
  await closeFromInbox(page, pressKey);
  await expect(capture(page)).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(inboxRow(page)).toHaveCount(1);
  await expect(capture(page)).toBeFocused();
});

test("6.106 AC-5: the same with the mouse leaves focus on Capture with no ring", { tag: "@at-w390-light" }, async ({ page }) => {
  await seed(true);
  await closeFromInbox(page, async (_, button) => {
    await hydrated(button);
    await button.click();
  });
  await expect(capture(page)).toBeFocused();
  expect(await page.evaluate(() => document.querySelector(":focus-visible")?.outerHTML ?? null)).toBeNull();
});

test("6.106 AC-5: Capture with the keyboard's place on it, at every width, light and dark", { tag: "@at-w390-light" }, async ({ page }, info) => {
  for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]]) {
    await seed(true);
    await page.setViewportSize({ width, height });
    await closeFromInbox(page, pressKey);
    await expect(capture(page)).toBeFocused();
    await screenshot(page, info, `6.106-inbox-capture-${width}`);
  }
});

for (const at of ["w390-light", "w1280-light"]) {
  test(`AC-4 (${at}): with Plan due for the quarter too, one line (Plan <quarter> · 2 left from ${FROM}) opens the plan sheet on Left from ${FROM} first; deciding E Next quarter adds E to the quarter's plan; the Inbox has one row, now 1 left`, { tag: `@at-${at}` }, async ({ page }) => {
    await seed(false);
    // The sheet opens on *Recommended* (task 5.38c, TASK-226, AC-4): Left from comes first there and in *By reason*.
    // The views' switch is drawn only with a book to suggest, so H is On deck: never what another spec happened to leave.
    await withSql(async (sql) => {
      await sql`UPDATE reading_settings SET plan_view = 'recommended' WHERE user_id = ${E2E_USER}`;
      await sql`INSERT INTO books (id, title) VALUES (${id("h")}, 'Close H')`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${id("h")}, 'to_read')`;
      await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal)
        SELECT ${E2E_USER}, ${id("h")}, 'on_deck', COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan
        WHERE user_id = ${E2E_USER} AND period = 'on_deck'`;
    });
    await page.goto("/books");
    await hydrated(page.locator("main.books-dash"));
    await expect(closeLine(page)).toHaveCount(0);
    const line = planLine(page);
    await expect(line).toHaveCount(1);
    await expect(line).toHaveText(`Plan ${INTO_NAME} · 2 left from ${FROM} →`);
    const link = line.getByRole("link");
    await expect(link).toHaveAttribute("href", HREF);
    await noDanger(page, page.locator("main.books-dash"));

    await link.click();
    const sheet = panel(page);
    await expect(sheet.getByRole("heading", { name: `Plan ${INTO_NAME}` })).toBeFocused();
    const first = sheet.locator("section.ps-group").first();
    await expect(first).toHaveAttribute("data-reason", "left_from");
    await expect(first.getByRole("heading", { name: `Left from ${FROM}` })).toBeVisible();
    await expect(first.locator("li.cl-row")).toHaveCount(2);
    const names = await rowOf(first, "e").getByRole("button").evaluateAll((els) => els.map((el) => el.textContent));
    expect(names).toEqual(["Next quarter: Close E", "On deck: Close E", "Someday: Close E", "Park: Close E"]);
    await noDanger(page, sheet);
    await expectNoAxeViolations(page, AXE);
    // Both views (task 5.38c): Recommended's ranked section comes after Left from, and By reason keeps it first too.
    await expect(sheet.getByRole("radio", { name: "Recommended" })).toBeChecked();
    await sheet.getByRole("radio", { name: "By reason" }).check();
    await expect(sheet.getByRole("radio", { name: "By reason" })).toBeChecked();
    await expect(sheet.locator('section.ps-group[data-reason="recommended"]')).toHaveCount(0);
    await expect(first).toHaveAttribute("data-reason", "left_from");

    await rowOf(first, "e").getByRole("button", { name: /^Next quarter/ }).click();
    await expect(rowOf(first, "e").locator(".cl-done")).toContainText(`✓ ${INTO_NAME}`);
    await expect.poll(() => planOf(INTO)).toEqual([["a", 1], ["b", 2], ["g", 3], ["e", 4]]);
    // The group stays after the refresh, with its Undo, though the review is not due until F is decided too.
    await expect(first.locator("li.cl-row")).toHaveCount(2);

    await page.goto("/inbox");
    await expect(page.locator("ul.notes > li.plan-reminder")).toHaveCount(1);
    await expect(inboxRow(page)).toHaveCount(0);
    await expect(page.locator("ul.notes > li.plan-reminder .rs")).toContainText(`1 left from ${FROM}`);
  });
}

test("AC-6: the sheet draws its loading and error states: skeletons while the review loads, a neutral line with Try again when it can't, never red", async ({ page }) => {
  await seed(true);
  // Every read fails until the spec lets it through (a dev server may ask twice, so no count): slowly, so the skeletons show.
  let failing = true;
  await page.route("**/api/plan/close", async (route) => {
    if (route.request().method() !== "GET" || !failing) return route.continue();
    await new Promise((resolve) => setTimeout(resolve, 600));
    return route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
  });
  await page.goto("/books");
  await hydrated(page.locator("main.books-dash"));
  await closeLine(page).getByRole("button").click();
  const sheet = panel(page);
  await expect(sheet.locator(".ps-sk").first()).toBeVisible();
  await expect(sheet.getByRole("status")).toHaveText("Loading the review");
  const failed = sheet.getByRole("alert");
  await expect(failed).toHaveText(/Couldn’t load the review/);
  await noDanger(page, sheet);
  failing = false;
  await sheet.getByRole("button", { name: "Try again" }).click();
  await expect(rowOf(sheet, "e")).toBeVisible();
});

test("AC-6: the line, the Inbox row and the sheet at 360, 834 and 1280px, light and dark: no horizontal scroll, contrast 4.5:1, axe clean, screenshots", { tag: "@at-w390-light" }, async ({ page }, info) => {
  await seed(true);
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const [width, height] of [[360, 780], [834, 1112], [1280, 800]]) {
      await page.setViewportSize({ width, height });

      await page.goto("/books?carry=off");
      await expect(closeLine(page)).toHaveCount(1);
      await expectNoHorizontalScroll(page);
      expect(await contrastFailures(page), `books ${width}px ${scheme}`).toEqual([]);
      await expectNoAxeViolations(page, AXE, "main");
      await noDanger(page, page.locator("main.books-dash"));
      await screenshot(page, info, `quarter-close-books-${width}-${scheme}`);

      await page.goto("/inbox?carry=off");
      await expect(inboxRow(page)).toHaveCount(1);
      await expectNoHorizontalScroll(page);
      expect(await contrastFailures(page), `inbox ${width}px ${scheme}`).toEqual([]);
      await expectNoAxeViolations(page, AXE, "main");
      const review = inboxRow(page).getByRole("button", { name: `Review ${ENDED_NAME}` });
      expect((await review.boundingBox())!.height).toBeGreaterThanOrEqual(width < 768 ? 44 : 24);
      await screenshot(page, info, `quarter-close-inbox-${width}-${scheme}`);

      await page.goto("/books?carry=off");
      await hydrated(page.locator("main.books-dash"));
      await closeLine(page).getByRole("button").click();
      const sheet = panel(page);
      await expect(rowOf(sheet, "e")).toBeVisible();
      await expectNoHorizontalScroll(page);
      expect(await contrastFailures(page), `sheet ${width}px ${scheme}`).toEqual([]);
      await expectNoAxeViolations(page, AXE);
      await screenshot(page, info, `quarter-close-sheet-${width}-${scheme}`);
    }
  }
});
