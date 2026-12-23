// @area: books
// Task 5.34, part 4 of 4 (TASK-212; F-23, D-210, D-105, D-212): the plan reminder in a real browser, against the TEST
// database. When the next quarter opens, a grey line on the books dashboard (*Plan Q1 2027 →*) and a row at the top of
// the Inbox (*Plan Q1 2027*) open the planning sheet on that quarter with *On deck* first; *Done planning* in the
// sheet's foot takes both away and its toast's Undo brings them back.
//
// The browser can't fix the server's day, so the spec fixes the rule's other input: *Open the next quarter* is set to
// 12 weeks and the quarter_planned rows are cleared, and the quarter expected due is `reminderQuarter(today(), 12, ∅)`:
// the next quarter on all but the first six days of a quarter (12 weeks is 84 days, a quarter at least 90), else the
// quarter you're in. Either is an open quarter, so its sheet opens and *Done planning* is offered (D-211: no spec writes
// into a quarter that is closed on its day). The roadmap's 2027-Q1 days (2026-12-17 and 2026-12-18, N = 2) are proved at a
// fixed day in test/plan-reminder.test.ts.
//
// *Look back before you plan* (task 5.62, TASK-303, D-253) opens the same sheet, so its browser half is here: the quarter
// before the due one has a recorded plan and a read made of the days it has had, so the pace is 30 minutes a day whatever
// day the suite runs. The figures are test/quarter-look-back.test.ts', the card's words test/look-back-card.test.tsx'.
//
// The fixture, under *e2e-pr-* ids: On deck ranked B then A, and a followed series whose next book is suggested (so
// *Next in a series you're reading* would lead the sheet but for the reminder). Figures are the fixture's own (D-7).
import { expect, test, type Locator, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { today } from "../../src/lib/finish-date";
import { quarterName } from "../../src/lib/format";
import { quarterDaysTo } from "../../src/lib/look-back";
import { reminderQuarter } from "../../src/lib/plan-open";
import { quarterBefore, quarterStart } from "../../src/lib/quarter-close";
import { testSql, type TestSql } from "../db";
import {
  contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, tokenColour,
} from "./helpers";

const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria",
  "target-size", "label", "aria-dialog-name", "aria-required-children", "aria-required-parent",
];

const WEEKS = 12;
/** The quarter due today with the setting at 12 weeks and nothing recorded: always an open quarter. */
const DUE = reminderQuarter(today(), WEEKS, new Set())!;
const NAME = quarterName(DUE);
const YEAR = DUE.slice(0, 4);
const HREF = `/books/plan?year=${YEAR}&plan=${DUE}`;
const id = (key: string) => `e2e-pr-${key}`;

async function withSql<T>(work: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

const clean = () => withSql(async (sql) => {
  await sql`DELETE FROM books WHERE id LIKE 'e2e-pr-%'`;
  await sql`DELETE FROM book_series WHERE id LIKE 'e2e-pr-%'`;
});

let savedSettings: Record<string, unknown> | undefined;
let savedPlanned: Record<string, unknown>[] = [];

test.beforeAll(async () => {
  await withSql(async (sql) => {
    [savedSettings] = await sql`SELECT * FROM reading_settings WHERE user_id = ${E2E_USER}`;
    savedPlanned = await sql`SELECT * FROM quarter_planned`;
    await sql`DELETE FROM reading_settings WHERE user_id = ${E2E_USER}`;
    // *By reason*: the sheet's On deck first on the reminder's quarter is that view's (task 5.38c, TASK-226, AC-4).
    await sql`INSERT INTO reading_settings (user_id, minutes_per_day, words_per_minute, plan_opens_weeks, plan_view)
              VALUES (${E2E_USER}, 60, 185, ${WEEKS}, 'by_reason')`;
  });
});
test.afterAll(async () => {
  await clean();
  await withSql(async (sql) => {
    await sql`DELETE FROM reading_settings WHERE user_id = ${E2E_USER}`;
    if (savedSettings) await sql`INSERT INTO reading_settings ${sql(savedSettings)}`;
    await sql`DELETE FROM quarter_planned`;
    for (const row of savedPlanned) await sql`INSERT INTO quarter_planned ${sql(row)}`;
  });
});

/** Every test starts with nothing recorded (so the quarter is due) and the fixture in. */
async function seed() {
  await clean();
  await withSql(async (sql) => {
    await sql`DELETE FROM quarter_planned`;
    const book = (key: string, title: string, x: { series?: string; position?: number } = {}) =>
      sql`INSERT INTO books (id, title, series_id, series_position, word_count, word_count_source)
        VALUES (${id(key)}, ${title}, ${x.series ? id(x.series) : null}, ${x.position ?? null}, 50000, 'stated')`;
    const status = (key: string, s: string) =>
      sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${id(key)}, ${s})`;
    const deck = (key: string) =>
      sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${id(key)}, 'on_deck',
        (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = 'on_deck'))`;
    // A book already in the due quarter, so *the quarter's end* below is a position that can be wrong.
    await book("held", "Reminder Held"); await status("held", "to_read");
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${id("held")}, ${DUE},
      (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${DUE}))`;
    // B is ranked ahead of A: the sheet lists B then A, whatever their titles say.
    await book("b", "Reminder Bravo"); await status("b", "to_read"); await deck("b");
    await book("a", "Reminder Alpha"); await status("a", "to_read"); await deck("a");
    await sql`INSERT INTO book_series (id, name) VALUES (${id("s")}, 'Reminder Saga')`;
    await book("s-1", "Reminder Saga 1", { series: "s", position: 1 });
    await book("s-2", "Reminder Saga 2", { series: "s", position: 2 });
    await status("s-1", "read"); await status("s-2", "to_read");
    await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${E2E_USER}, ${id("s")}, 'reading')`;
  });
}

/** The quarter before the due one, and its days so far: a read of 30 minutes a day at the spec's 185 words a minute. */
const LAST = quarterBefore(DUE);
const PACE = 30;
/** How the last quarter went: 6 books and 600k words planned, 2 carried, and one read. */
const seedLast = () => withSql(async (sql) => {
  await sql`DELETE FROM quarter_planned WHERE period = ${LAST}`;
  await sql`INSERT INTO quarter_planned (period, books, words, carried) VALUES (${LAST}, 6, 600000, 2)`;
  await sql`INSERT INTO books (id, title, word_count, word_count_source)
    VALUES (${id("last")}, 'Reminder Last Quarter', ${PACE * 185 * quarterDaysTo(LAST, today())}, 'stated')`;
  await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
    VALUES (${E2E_USER}, ${id("last")}, 'read', ${quarterStart(LAST)}, 'exact')`;
  await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision)
    VALUES (${E2E_USER}, ${id("last")}, ${quarterStart(LAST)}, 'exact')`;
});
const minutesADay = () => withSql(async (sql) =>
  (await sql`SELECT minutes_per_day FROM reading_settings WHERE user_id = ${E2E_USER}`)[0].minutes_per_day as number);

const planned = () => withSql(async (sql) =>
  (await sql<{ period: string }[]>`SELECT period FROM quarter_planned ORDER BY period`).map((r) => r.period));
const ordinalOf = (key: string) => withSql(async (sql) => {
  const [row] = await sql<{ ordinal: number; last: number }[]>`
    SELECT ordinal, (SELECT MAX(ordinal) FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${DUE}) AS last
    FROM reading_plan WHERE user_id = ${E2E_USER} AND book_id = ${id(key)} AND period = ${DUE}`;
  return row ?? null;
});

/** The sheet, wherever it is drawn: the dialog below 1024px, the side rail from 1024px. */
const panel = (page: Page) => page.locator('.sheet[role="dialog"], aside.plan-side');
const dashLine = (page: Page) => page.locator('[data-slot="rollup"] .plan-line');
const inboxRow = (page: Page) => page.locator("ul.notes > li.plan-reminder");

/** Nothing under `scope` resolves to --danger (a dashboard is never red). */
async function noDanger(page: Page, scope: Locator) {
  const danger = await tokenColour(page, "--danger");
  expect(await scope.locator("*").evaluateAll((els, d) => els.filter((el) => {
    const cs = getComputedStyle(el);
    return [cs.color, cs.backgroundColor, cs.borderTopColor].includes(d);
  }).length, danger)).toBe(0);
}

for (const at of ["w390-light", "w1280-light"]) {
  test(`Check, AC-1, AC-2, AC-3 (${at}): the dashboard line opens the plan sheet on the due quarter with On deck first, B then A; a book added lands at the quarter's end; nothing is --danger; axe passes`, { tag: `@at-${at}` }, async ({ page }) => {
    await seed();
    await page.goto("/books");
    await hydrated(page.locator("main.books-dash"));
    const line = dashLine(page);
    await expect(line).toHaveCount(1);
    const link = line.getByRole("link", { name: `Plan ${NAME}` });
    await expect(link).toHaveAttribute("href", HREF);
    await expect(link).toHaveText(`Plan ${NAME} →`);
    // Grey: the muted token, like Coming out's line; the five slots keep their order.
    expect(await link.evaluate((el) => getComputedStyle(el).color)).toBe(await tokenColour(page, "--muted"));
    expect(await page.locator("[data-slot]").evaluateAll((els) => els.map((el) => el.getAttribute("data-slot"))))
      .toEqual(["now", "next", "position", "situation", "rollup"]);
    await noDanger(page, page.locator("main.books-dash"));
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(24);

    await link.click();
    const p = panel(page);
    await expect(p).toBeVisible();
    await expect(p.getByRole("heading", { name: `Plan ${NAME}` })).toBeFocused();
    // The link has done its work: a reload doesn't open the sheet again.
    await expect(page).not.toHaveURL(/plan=/);
    const groups = p.locator("section.ps-group");
    await expect(groups.first()).toHaveAttribute("data-reason", "on_deck");
    await expect(p.locator('section.ps-group[data-reason="next_in_series"]')).toHaveCount(1);
    const deck = p.locator('section.ps-group[data-reason="on_deck"] li.ps-row');
    expect(await deck.evaluateAll((els) => els.map((el) => el.getAttribute("data-book")))).toEqual([id("b"), id("a")]);

    await noDanger(page, p);
    await expectNoAxeViolations(page, AXE);

    // Adding a book from the sheet places it at the quarter's end.
    const next = p.locator(`li.ps-row[data-book="${id("s-2")}"]`);
    await next.getByRole("button", { name: /^Put in Q\d/ }).click();
    await expect(next.locator(".ps-done")).toContainText(`In Q${DUE.slice(-1)}`);
    const where = await ordinalOf("s-2");
    expect(where).not.toBeNull();
    expect(where!.ordinal).toBe(where!.last);
    expect(where!.last).toBeGreaterThan(1);
    // The sheet's own controls say the quarter and meet the floor.
    const done = p.getByRole("button", { name: `Done planning ${NAME}` });
    await expect(done).toBeVisible();
    expect((await done.boundingBox())!.height).toBeGreaterThanOrEqual(page.viewportSize()!.width < 768 ? 44 : 24);
  });
}

for (const at of ["w390-light", "w1280-light"]) {
  test(`5.62 Check (${at}): the look back shows first, its pace moves the budget line and Undo moves it back, and it stays folded after a reload`, { tag: `@at-${at}` }, async ({ page }) => {
    await seed();
    await seedLast();
    await page.goto(HREF);
    const p = panel(page);
    const card = p.locator("section.lb");
    const fold = card.getByRole("button", { name: /^Q\d \d{4}: 6 planned, 1 read( so far)?$/ });
    await expect(fold).toHaveAttribute("aria-expanded", "true");
    // First in the sheet: Tab from its heading lands on it.
    await expect(p.getByRole("heading", { name: `Plan ${NAME}` })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(fold).toBeFocused();
    await noDanger(page, p);
    await expectNoAxeViolations(page, AXE);
    const floor = page.viewportSize()!.width < 768 ? 44 : 24;
    const plan = card.getByRole("button", { name: `Plan at ${PACE} minutes a day` });
    for (const b of [fold, plan, card.getByRole("button", { name: "Keep 60" })]) {
      expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(floor);
    }

    // The budget follows with no reload, and the toast's Undo takes it back.
    await page.evaluate(() => { (window as { stayed?: boolean }).stayed = true; });
    const budget = p.locator(".ps-figure");
    const before = (await budget.textContent())!;
    await plan.click();
    await expect(budget).not.toHaveText(before);
    await expect(plan).toHaveCount(0);
    await expect(fold).toBeFocused();
    expect(await minutesADay()).toBe(PACE);
    await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
    await expect(budget).toHaveText(before);
    await expect(plan).toBeVisible();
    expect(await minutesADay()).toBe(60);
    expect(await page.evaluate(() => (window as { stayed?: boolean }).stayed)).toBe(true);

    await fold.click();
    await expect(fold).toHaveAttribute("aria-expanded", "false");
    await expect(plan).toBeHidden();
    // The link is spent, so a reload closes the sheet: it is opened again as the reader would.
    await page.goto(HREF);
    await expect(fold).toHaveAttribute("aria-expanded", "false");
    await expect(plan).toBeHidden();
  });
}

test("AC-2, AC-4: the Inbox's first row is Plan <quarter>; its Plan link opens the sheet; Done planning with nothing added still records it, and the line and the row are gone", async ({ page }) => {
  await seed();
  await page.goto("/inbox");
  const row = inboxRow(page);
  await expect(row).toHaveCount(1);
  expect(await page.locator("ul.notes > li").first().getAttribute("class")).toContain("plan-reminder");
  await expect(row.locator(".rt")).toHaveText(`Plan ${NAME}`);
  const link = row.getByRole("link", { name: `Plan ${NAME}` });
  await expect(link).toHaveAttribute("href", HREF);
  await noDanger(page, row);

  await hydrated(link);
  await link.click();
  const p = panel(page);
  await expect(p).toBeVisible();
  await expect(p.locator("section.ps-group").first()).toHaveAttribute("data-reason", "on_deck");
  // Nothing was added to the quarter: Done planning records it anyway.
  await p.getByRole("button", { name: `Done planning ${NAME}` }).click();
  await expect(p).toHaveCount(0);
  await expect(page.locator(".toast .toast-label")).toHaveText(`${NAME} planned`);
  expect(await planned()).toContain(DUE);

  await page.goto("/books");
  await expect(page.locator('[data-slot="rollup"]')).toBeVisible();
  await expect(dashLine(page)).toHaveCount(0);
  await page.goto("/inbox");
  await expect(inboxRow(page)).toHaveCount(0);
});

test("AC-4: the toast's Undo takes Done planning back: the dashboard line and the Inbox row return", async ({ page }) => {
  await seed();
  await page.goto(HREF);
  const p = panel(page);
  await expect(p).toBeVisible();
  await p.getByRole("button", { name: `Done planning ${NAME}` }).click();
  await expect(p).toHaveCount(0);
  const toast = page.locator(".toast");
  await expect(toast.locator(".toast-label")).toHaveText(`${NAME} planned`);
  expect(await planned()).toContain(DUE);
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect.poll(planned).not.toContain(DUE);

  await page.goto("/books");
  await expect(dashLine(page)).toHaveCount(1);
  await page.goto("/inbox");
  await expect(inboxRow(page)).toHaveCount(1);
});

test("AC-6: the line, the Inbox row and the sheet's foot at 360, 834 and 1280px, light and dark: no horizontal scroll, contrast 4.5:1, axe clean, screenshots", { tag: "@at-w390-light" }, async ({ page }, info) => {
  await seed();
  // The sheet opens with the look back, unfolded (task 5.62), so its floor is checked here too.
  await seedLast();
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const [width, height] of [[360, 780], [834, 1112], [1280, 800]]) {
      await page.setViewportSize({ width, height });

      await page.goto("/books");
      await expect(dashLine(page)).toHaveCount(1);
      await expectNoHorizontalScroll(page);
      expect(await contrastFailures(page), `books ${width}px ${scheme}`).toEqual([]);
      await expectNoAxeViolations(page, AXE, "main");
      await noDanger(page, page.locator("main.books-dash"));
      await screenshot(page, info, `plan-reminder-books-${width}-${scheme}`);

      await page.goto("/inbox");
      await expect(inboxRow(page)).toHaveCount(1);
      await expectNoHorizontalScroll(page);
      expect(await contrastFailures(page), `inbox ${width}px ${scheme}`).toEqual([]);
      await expectNoAxeViolations(page, AXE, "main");
      const plan = inboxRow(page).getByRole("link", { name: `Plan ${NAME}` });
      expect((await plan.boundingBox())!.height).toBeGreaterThanOrEqual(width < 768 ? 44 : 24);
      await screenshot(page, info, `plan-reminder-inbox-${width}-${scheme}`);

      await page.goto(HREF);
      const p = panel(page);
      await expect(p.getByRole("button", { name: `Done planning ${NAME}` })).toBeVisible();
      await expect(p.getByRole("button", { name: `Plan at ${PACE} minutes a day` })).toBeVisible();
      await expectNoHorizontalScroll(page);
      expect(await contrastFailures(page), `sheet ${width}px ${scheme}`).toEqual([]);
      await expectNoAxeViolations(page, AXE);
      await screenshot(page, info, `plan-reminder-sheet-${width}-${scheme}`);
    }
  }
});
