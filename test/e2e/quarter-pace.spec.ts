// @area: books
// Task 5.27 (TASK-174, F-23, D-204): when the quarter you're in holds more words to read than its days left
// hold, one amber line says so under the dashboard's *This quarter* strip and on the plan page's quarter: both
// figures as quarter_pace_on derives them, --blocked and never --danger, never *behind*. *Keep it* settles it
// to grey and a reload keeps it; *Move the rest…* opens the rebalance sheet on the quarter. A quarter that isn't
// the one you're in never draws it. The UX floor and screenshots at every width (FEEL).
//
// The fixture is one book far past any quarter (5M words) planned in the quarter you're in, so it warns on any
// day of any quarter at any pace Settings allows; it, and any keep, is removed after each test.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { today } from "../../src/lib/finish-date";
import { paceText } from "../../src/lib/plan-rail";
import { testSql, type TestSql } from "../db";
import { FEEL, computedStyle, contrastFailures, expectNoAxeViolations, expectNoDanger, expectNoHorizontalScroll, hydrated, screenshot, tokenColour } from "./helpers";

// The interactions, at the Check's two widths.
const BOTH = { tag: ["@at-w390-light", "@at-w1280-light"] };

const AXE = [
  "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role", "aria-prohibited-attr",
  "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria", "target-size", "label",
];

// This quarter, from the Eastern day, as the pages have it.
const DAY = today();
const YEAR = Number(DAY.slice(0, 4));
const PERIOD = `${YEAR}-Q${Math.floor((Number(DAY.slice(5, 7)) - 1) / 3) + 1}`;
const NEXT_YEAR_Q1 = `${YEAR + 1}-Q1`;
/** A quarter of this year that isn't the one you're in: Q2 in Q1, else Q1. */
const OTHER_THIS_YEAR = `${YEAR}-Q${PERIOD.endsWith("Q1") ? 2 : 1}`;

async function withSql<T>(work: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

const clean = () => withSql(async (sql) => {
  await sql`DELETE FROM books WHERE id LIKE 'e2e-pace-%'`;
  await sql`DELETE FROM quarter_keep WHERE period IN (${PERIOD}, ${NEXT_YEAR_Q1}, ${OTHER_THIS_YEAR})`;
});
test.beforeEach(clean);
test.afterEach(clean);

/** A 5M-word book to read, at the end of `period`. */
const planBig = (period: string) => withSql(async (sql) => {
  const id = `e2e-pace-${period.toLowerCase()}`;
  await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${id}, ${`E2E Pace ${period}`}, 5000000, 'stated')`;
  await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${id}, 'to_read')`;
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal)
    SELECT ${E2E_USER}, ${id}, ${period}, COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${period}`;
});

/** What the line must say, as the view derives it today. */
const derived = () => withSql(async (sql) => {
  const [row] = await sql<{ period: string; left: number; fits: number; warn: boolean }[]>`
    SELECT period, left_words AS "left", fits_words AS fits, warn FROM quarter_pace_on(${DAY}::date) WHERE user_id = ${E2E_USER}`;
  return row;
});

const dashLine = (page: Page) => page.locator("section.quarter-slot + .quarter-pace");
const planLine = (page: Page) => page.locator(`.plan-paced .quarter-pace[data-period="${PERIOD}"]`);

/** Nothing is red, and nothing says *behind*. */
async function expectCalm(page: Page) {
  await expectNoDanger(page);
  expect(await page.locator("body").innerText()).not.toMatch(/\bbehind\b/i);
}

/** The line is amber: its border and its glyph resolve to --blocked, never --danger; glyph and text, not colour alone. */
async function expectAmber(page: Page, line: ReturnType<typeof dashLine>) {
  const blocked = await tokenColour(page, "--blocked");
  expect((await computedStyle(line, ["border-top-color"]))["border-top-color"]).toBe(blocked);
  expect((await computedStyle(line.locator(".g"), ["color"])).color).toBe(blocked);
  await expect(line.locator(".g")).toHaveText("?");
  await expect(line).toHaveAttribute("data-state", "warn");
}

/** Its two choices are real buttons with names, 44px tall on a phone. */
async function expectChoices(page: Page, line: ReturnType<typeof dashLine>) {
  const buttons = line.getByRole("button");
  await expect(buttons).toHaveText(["Move the rest…", "Keep it"]);
  if (page.viewportSize()!.width < 768) {
    for (const b of await buttons.all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
}

test("the line under the strip and on the plan page's quarter: both figures, amber, never red or behind, and the floor (AC-1, AC-2, AC-5)", FEEL, async ({ page }, info) => {
  await planBig(PERIOD);
  const pace = await derived();
  expect(pace).toMatchObject({ period: PERIOD, warn: true });
  const text = paceText(pace);

  await page.goto("/books");
  const dash = dashLine(page);
  await expect(dash).toHaveCount(1);
  await expect(dash.locator(".dt-text b")).toHaveText(text);
  await expectAmber(page, dash);
  await expectChoices(page, dash);
  await expectCalm(page);
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "quarter-pace-dash");

  await page.goto("/books/plan");
  const plan = planLine(page);
  await expect(plan).toHaveCount(1);
  await expect(page.locator(".quarter-pace")).toHaveCount(1);
  await expect(plan.locator(".dt-text b")).toHaveText(text);
  await expectAmber(page, plan);
  await expectChoices(page, plan);
  await expectCalm(page);
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "quarter-pace-plan");
});

test("Keep it turns the line grey, a reload keeps it grey on both screens, and Undo makes it amber again (AC-1)", BOTH, async ({ page }, info) => {
  await planBig(PERIOD);
  await page.goto("/books");
  const dash = dashLine(page);
  const keep = dash.getByRole("button", { name: "Keep it" });
  await hydrated(keep);
  await keep.click();
  await expect(dash).toHaveAttribute("data-state", "kept");
  await expect(dash).toHaveClass(/\bsettled\b/);
  const rule = await tokenColour(page, "--rule");
  expect((await computedStyle(dash, ["border-top-color"]))["border-top-color"]).toBe(rule);
  await expect(dash.locator(".dt-text b")).toHaveText(`Kept for the rest of ${PERIOD.slice(5)} ${YEAR}.`);
  await expectCalm(page);
  await screenshot(page, info, "quarter-pace-kept");

  await page.reload();
  await expect(dashLine(page)).toHaveAttribute("data-state", "kept");
  await page.goto("/books/plan");
  await expect(planLine(page)).toHaveAttribute("data-state", "kept");

  const undo = planLine(page).getByRole("button", { name: "Undo" });
  await hydrated(undo);
  await undo.click();
  await expect(planLine(page)).toHaveAttribute("data-state", "warn");
  await expect.poll(() => withSql((sql) => sql`SELECT count(*)::int AS n FROM quarter_keep WHERE period = ${PERIOD}`)
    .then((r) => r[0].n)).toBe(0);
});

test("Move the rest… opens the rebalance sheet on the quarter you're in, writing nothing until a choice (AC-1)", BOTH, async ({ page }) => {
  await planBig(PERIOD);
  await page.goto("/books");
  const move = dashLine(page).getByRole("button", { name: "Move the rest…" });
  await hydrated(move);
  await move.click();
  const sheet = page.getByRole("dialog", { name: `Rebalance ${PERIOD.slice(5)} ${YEAR}` });
  await expect(sheet).toBeVisible();
  await expect(sheet.locator(`.rb[data-period="${PERIOD}"]`)).toBeVisible();
  await expect(sheet.locator(".rb-opt")).toHaveCount(3);
  await expect(sheet.locator(".rb-opt[data-action='next'] .rb-go")).toHaveText(/^Move [\d,]+k$/);
  await expectNoAxeViolations(page, [...AXE, "aria-dialog-name"], ".sheet");
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await expect(sheet).toBeHidden();
  const [row] = await withSql((sql) => sql`SELECT period FROM reading_plan WHERE book_id = ${`e2e-pace-${PERIOD.toLowerCase()}`}`);
  expect(row.period).toBe(PERIOD);
});

test("a quarter that isn't the one you're in never draws the line, on either screen (AC-4)", BOTH, async ({ page }) => {
  // Next year's Q1 and another quarter of this year each hold 5M words, far past what they hold, but neither is
  // the quarter you're in (which holds nothing, so fits).
  await planBig(NEXT_YEAR_Q1);
  await planBig(OTHER_THIS_YEAR);
  await page.goto("/books");
  // The loaded strip (its figures), not the skeleton's, so the line would be drawn by now.
  await expect(page.locator("section.quarter-slot .qfigs")).toHaveCount(1);
  await expect(page.locator(".quarter-pace")).toHaveCount(0);
  await page.goto(`/books/plan?year=${YEAR + 1}`);
  // The loaded quarters (their open one), not the skeleton's.
  await expect(page.locator(".plan-quarters .plan-open")).toHaveCount(1);
  await expect(page.locator(".quarter-pace")).toHaveCount(0);
  await page.goto("/books/plan");
  // The loaded quarters (their open one), not the skeleton's.
  await expect(page.locator(".plan-quarters .plan-open")).toHaveCount(1);
  await expect(page.locator(".quarter-pace")).toHaveCount(0);
});

// --- 6.106 (TASK-420): the line that clears as a book leaves doesn't take the keyboard's place with it ---

/** A press made with the keyboard: `locator.click()` is a mouse press, which moves no focus. */
async function press(page: Page, button: Locator) {
  await hydrated(button);
  await button.focus();
  await page.keyboard.press("Enter");
}

test("6.106 AC-3: a move that clears the warning leaves focus on the next Move; Undo brings the line and the moved book's Move back", { tag: "@at-w390-light" }, async ({ page }) => {
  await planBig(PERIOD);
  // Two books small enough to fit the quarter's last day, so the warning goes with the big one.
  await withSql(async (sql) => {
    for (const n of [1, 2]) {
      const id = `e2e-pace-small-${n}`;
      await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${id}, ${`E2E Pace Small ${n}`}, 100, 'stated')`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${id}, 'to_read')`;
      await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal)
        SELECT ${E2E_USER}, ${id}, ${PERIOD}, COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${PERIOD}`;
    }
  });
  const big = `E2E Pace ${PERIOD}`;
  const move = (title: string) => page.getByRole("button", { name: `Move ${title}`, exact: true });

  await page.goto("/books/plan");
  await expect(planLine(page)).toHaveCount(1);
  await press(page, move(big));
  const sheet = page.getByRole("dialog", { name: big });
  await press(page, sheet.getByRole("button", { name: "Someday", exact: true }));
  await press(page, sheet.getByRole("button", { name: "Move to Someday", exact: true }));
  await expect(page.locator(".quarter-pace")).toHaveCount(0);
  await expect(move("E2E Pace Small 1")).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(planLine(page)).toHaveCount(1);
  await expect(move(big)).toBeFocused();
});
