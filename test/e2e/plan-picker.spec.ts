// @area: books
// Task 2.3, part 2 (F-23, D-37, D-38, D-63, R3-08): the plan picker in a real browser, on a Library row's
// ⋯ → *Plan for…*, against the TEST database. The sheet lists the next five years then On deck and
// Someday; a year opens *No quarter yet* and Q1–Q4, each chip carrying its period's current total as
// plan_capacity gives it; a quarter fills the preview with its total after the move before anything is
// written; over capacity the preview is amber with the amount over, never red. Confirming moves the book
// through TASK-063's writes with an Undo. The books are made here under E2E ids the rest of the suite
// doesn't use, and removed after the last test. Add books' side of the picker is
// test/add-book-sheet.test.tsx and book-search.spec.ts. Figures are the fixture's own (D-7).
import { expect, test, type Locator, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { testSql, type TestSql } from "../db";
import { DEFAULT_SETTINGS, easternYear, wordsPerYear } from "../../src/lib/settings";
import { formatWords } from "../../src/lib/format";
import { today } from "../../src/lib/finish-date";
import { closedUntil, DEFAULT_PLAN_OPENS_WEEKS, opensLabel } from "../../src/lib/plan-open";
import {
  FLOOR, computedStyle, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, tokenColour,
} from "./helpers";

const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria",
  "target-size", "label", "aria-dialog-name", "aria-required-children", "aria-required-parent",
];

// The years relative to now, as the chips offer them: Y+1 and Y+2 are the roadmap Check's 2027 and 2028.
const Y = easternYear();
const NEXT = `${Y + 1}-Q1`;
const LATER = `${Y + 2}-Q2`;
/** The quarter you're in: the one quarter open on any day (task 5.34, D-210), where a move's write can land. */
const NOW_Q = Math.floor((Number(today().slice(5, 7)) - 1) / 3) + 1;
const NOW = `${Y}-Q${NOW_Q}`;
/** The quarter `n` after the one you're in: its year, its number and its period. */
const after = (n: number) => {
  const i = Y * 4 + NOW_Q - 1 + n;
  return { year: Math.floor(i / 4), q: (i % 4) + 1, period: `${Math.floor(i / 4)}-Q${(i % 4) + 1}` };
};
/**
 * The quarter after next: closed on every day whatever the setting (12 weeks at most is under a quarter, task 5.34).
 * On 2026-12-05 it is 2027-Q2, and the roadmap Check's *Opens 18 Mar* is what it reads.
 */
const AFTER_NEXT = after(2);
/** The day `period` opens while it is closed, at the default 2 weeks (the settings are put aside below), else null. */
const opensOf = (period: string) => closedUntil(period, today(), DEFAULT_PLAN_OPENS_WEEKS);
/** What a quarter chip's figure reads: its total when it is open, *Opens 18 Mar* when it is not. */
const chipFigure = async (period: string) => {
  const opens = opensOf(period);
  return opens ? `Opens ${opensLabel(opens)}` : formatWords(await totalOf(period));
};

const AUTHOR = { id: "e2e-pk-author", name: "E2E Pk Author" };
const BOOKS = [
  { id: "e2e-pk-a", title: "E2E Pk Alpha", words: 100_000, plan: [NEXT, 1] },
  { id: "e2e-pk-b", title: "E2E Pk Bravo", words: 150_000, plan: [NEXT, 2] },
  { id: "e2e-pk-c", title: "E2E Pk Charlie", words: 80_000, plan: [NEXT, 3] },
  { id: "e2e-pk-d", title: "E2E Pk Delta", words: 120_000, plan: [LATER, 1] },
  { id: "e2e-pk-s", title: "E2E Pk Someday", words: 90_000, plan: null },
  { id: "e2e-pk-g", title: "E2E Pk Giant", words: 900_000, plan: null },
] as const;
const [A, B, C, , S, G] = BOOKS;
const IDS = BOOKS.map((b) => b.id);
// Someday belongs to a universe and a series whose name is long and does not contain the universe's (task 2.2l, D-134):
// its header, and its Add books search row, read author · universe · series #4.
const UNIVERSE = { id: "e2e-pk-universe", name: "E2E Pk Cosmere" };
const SERIES = { id: "e2e-pk-series", name: "The Unreasonably Long Chronicles of Everything and Nothing, Second Cycle", position: 4 };
const PLACE = `${AUTHOR.name} · ${UNIVERSE.name} · ${SERIES.name} #${SERIES.position}`;
/** Add books' search for it: the library answers, and Hardcover's cached answer is empty, so no request leaves. */
const SEARCH = { q: "e2e pk someday", key: "search:e2e pk someday" };

async function withSql<T>(work: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

const clean = () => withSql(async (sql) => {
  await sql`DELETE FROM books WHERE id = ANY(${IDS}::text[])`;
  await sql`DELETE FROM authors WHERE id = ${AUTHOR.id}`;
  await sql`DELETE FROM book_series WHERE id = ${SERIES.id}`;
  await sql`DELETE FROM book_universes WHERE id = ${UNIVERSE.id}`;
  await sql`DELETE FROM hardcover_cache WHERE key = ${SEARCH.key}`;
});

// The E2E user's reading settings, as an earlier spec left them (settings.spec.ts writes them): put
// aside for this file, so every capacity here is the default one (45 min × 185 wpm, a quarter about
// 760k), and put back after. The suite runs one file at a time (workers: 1), so nothing races this.
let savedSettings: Record<string, unknown> | undefined;

test.beforeAll(async () => {
  await clean();
  await withSql(async (sql) => {
    [savedSettings] = await sql`SELECT * FROM reading_settings WHERE user_id = ${E2E_USER}`;
    await sql`DELETE FROM reading_settings WHERE user_id = ${E2E_USER}`;
    await sql`INSERT INTO authors (id, name) VALUES (${AUTHOR.id}, ${AUTHOR.name})`;
    await sql`INSERT INTO book_universes (id, name) VALUES (${UNIVERSE.id}, ${UNIVERSE.name})`;
    await sql`INSERT INTO book_series (id, name) VALUES (${SERIES.id}, ${SERIES.name})`;
    await sql`INSERT INTO hardcover_cache (key, body) VALUES (${SEARCH.key}, ${sql.json({ found: 0, hits: [] })})`;
    for (const b of BOOKS) {
      const placed = b.id === S.id;
      await sql`INSERT INTO books (id, title, author_id, word_count, word_count_source, universe_id, series_id, series_position)
                VALUES (${b.id}, ${b.title}, ${AUTHOR.id}, ${b.words}, 'stated', ${placed ? UNIVERSE.id : null},
                        ${placed ? SERIES.id : null}, ${placed ? SERIES.position : null})`;
    }
  });
});
test.afterAll(async () => {
  await clean();
  await withSql(async (sql) => {
    await sql`DELETE FROM reading_settings WHERE user_id = ${E2E_USER}`;
    if (savedSettings) await sql`INSERT INTO reading_settings ${sql(savedSettings)}`;
  });
});

// Every test starts from the same plan: A, B, C in the next year's Q1, D in the later year's Q2, the rest Someday.
test.beforeEach(async () => {
  await withSql(async (sql) => {
    await sql`DELETE FROM reading_plan WHERE book_id = ANY(${IDS}::text[])`;
    await sql`DELETE FROM book_status WHERE book_id = ANY(${IDS}::text[])`;
    for (const b of BOOKS) {
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${b.id}, 'to_read')`;
      if (b.plan) {
        await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${b.id}, ${b.plan[0]}, ${b.plan[1]})`;
      }
    }
  });
});

const planOf = (id: string) =>
  withSql((sql) => sql`SELECT period, ordinal FROM reading_plan WHERE user_id = ${E2E_USER} AND book_id = ${id} ORDER BY period`)
    .then((rows) => rows.map((r) => [r.period as string, r.ordinal as number | null]));
const quarterOf = (period: string) =>
  withSql((sql) => sql`SELECT book_id, ordinal FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${period}
                       AND book_id = ANY(${IDS}::text[]) ORDER BY ordinal`)
    .then((rows) => rows.map((r) => [r.book_id as string, r.ordinal as number]));
/** The last ordinal in `period` over every book of the E2E user's, 0 when it is empty: a move joins after it. */
const lastOrdinal = (period: string) =>
  withSql((sql) => sql`SELECT COALESCE(MAX(ordinal), 0)::int AS n FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${period}`)
    .then((rows) => Number(rows[0].n));
const statusOf = (id: string) =>
  withSql((sql) => sql`SELECT status FROM book_status WHERE user_id = ${E2E_USER} AND book_id = ${id}`).then((rows) => rows[0]?.status);
/** A period's planned words from plan_capacity, which is what the chips and the preview must agree with. */
const totalOf = (period: string) =>
  withSql((sql) => sql`SELECT planned_words FROM plan_capacity WHERE user_id = ${E2E_USER} AND period = ${period}`)
    .then((rows) => Number(rows[0]?.planned_words ?? 0));
const capacityOf = (period: string) =>
  withSql((sql) => sql`SELECT capacity FROM plan_capacity WHERE user_id = ${E2E_USER} AND period = ${period}`)
    .then((rows) => (rows[0] ? Number(rows[0].capacity)
      : wordsPerYear(DEFAULT_SETTINGS, Number(period.slice(0, 4))) / (period.includes("-Q") ? 4 : 1)));

const toast = (page: Page) => page.locator(".toast");
const bookRow = (page: Page, title: string) =>
  page.locator(".book-row", { has: page.locator(".row-title", { hasText: title }) });

async function openLibrary(page: Page) {
  await page.goto("/books/list?q=E2E%20Pk");
  await expect(bookRow(page, S.title)).toHaveCount(1);
}

async function openPlan(page: Page, title: string) {
  const more = page.getByRole("button", { name: `More for ${title}` });
  await hydrated(more);
  await more.click();
  await page.getByRole("menuitem", { name: "Plan for…" }).click();
  const sheet = page.getByRole("dialog", { name: title });
  await expect(sheet).toBeVisible();
  // The chips and the book have loaded.
  await expect(sheet.locator(".pp-sum").first()).toBeVisible();
  return { more, sheet };
}

const chip = (sheet: Locator, name: string | number) => sheet.getByRole("button", { name: new RegExp(`^${name}`) });
const primary = (sheet: Locator) => sheet.locator(".pp .btnrow .btn:not(.sec)");

/** Waits out the chips' colour transitions, so a contrast measurement sees the colours they settle on. */
// A cancelled animation (a chip's colour transition, when the picker re-renders it as its data arrives) is over too:
// `finished` rejects for it, and that is not a failure here.
const settled = (page: Page) => page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));

/** Picks `year` then `quarter` ("Q3", or "No quarter yet"). */
async function pick(sheet: Locator, year: number, quarter?: string) {
  await chip(sheet, year).click();
  if (quarter) await chip(sheet.getByRole("group", { name: `Quarter of ${year}` }), quarter).click();
}

test("Plan for… opens on the next five years then On deck and Someday; a year shows No quarter yet and Q1–Q4, each with its total (AC-2)", async ({ page }) => {
  await openLibrary(page);
  const { sheet } = await openPlan(page, S.title);
  const row = sheet.getByRole("group", { name: "Move to" });
  await expect(row.getByRole("button")).toHaveCount(7);
  const names = await row.getByRole("button").evaluateAll((els) => els.map((el) => el.firstChild?.textContent));
  expect(names).toEqual([0, 1, 2, 3, 4].map((i) => String(Y + i)).concat(["On deck", "Someday"]));
  await expect(sheet.locator(".pp-quarters")).toHaveCount(0);
  // The year chips carry plan_capacity's totals.
  for (let i = 0; i < 5; i++) {
    await expect(row.getByRole("button").nth(i).locator(".pp-sum")).toHaveText(formatWords(await totalOf(String(Y + i))));
  }

  await chip(sheet, Y + 1).click();
  await expect(chip(sheet, Y + 1)).toHaveAttribute("aria-pressed", "true");
  const quarters = sheet.getByRole("group", { name: `Quarter of ${Y + 1}` });
  const labels = await quarters.getByRole("button").evaluateAll((els) => els.map((el) => el.firstChild?.textContent));
  expect(labels).toEqual(["No quarter yet", "Q1", "Q2", "Q3", "Q4"]);
  await expect(quarters.getByRole("button").nth(0).locator(".pp-sum")).toHaveText(formatWords(await totalOf(`${Y + 1}`)));
  // A quarter's chip carries its total, or the day it opens while it is closed (task 5.34).
  for (const q of [1, 2, 3, 4]) {
    await expect(quarters.getByRole("button").nth(q).locator(".pp-sum")).toHaveText(await chipFigure(`${Y + 1}-Q${q}`));
  }
  // Nothing is written by looking.
  expect(await planOf(S.id)).toEqual([]);
});

// The quarter you're in: since task 5.34 a later quarter's chip is closed until it opens, so it can't be chosen to preview.
test("a quarter fills the preview with its total plus the book's words before anything is written; the primary names it (AC-2)", async ({ page }) => {
  await openLibrary(page);
  const { sheet } = await openPlan(page, S.title);
  await expect(primary(sheet)).toHaveAttribute("aria-disabled", "true");
  const before = await totalOf(NOW);
  await pick(sheet, Y, `Q${NOW_Q}`);
  const preview = sheet.locator(".pp-preview");
  await expect(preview.locator(".pp-name")).toHaveText(`Q${NOW_Q} ${Y} after the move`);
  // The quarter you're in counts its days left (task 5.21): its figure starts with the total after the move.
  await expect(preview.locator(".pp-figure")).toHaveText(new RegExp(`^${formatWords(before + S.words)} of `));
  await expect(primary(sheet)).toHaveText(`Move to Q${NOW_Q} ${Y}`);
  await expect(primary(sheet)).not.toHaveAttribute("aria-disabled", "true");
  expect(await planOf(S.id)).toEqual([]);
});

// The move lands in the quarter you're in: since task 5.34 a later quarter takes no book until it opens.
test("moving a 150k book from the next year's Q1 to the quarter you're in: previewed first, both totals move by 150k, it goes last, Undo puts it back (AC-1)", async ({ page }) => {
  const bodies: Record<string, unknown>[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST" && new URL(req.url()).pathname === "/api/plan") bodies.push(req.postDataJSON());
  });
  const before = { q1: await totalOf(NEXT), q2: await totalOf(NOW) };
  const last = await lastOrdinal(NOW);
  await openLibrary(page);
  const { more, sheet } = await openPlan(page, B.title);
  // It opens on the year the book is planned in, with its quarter chosen: that is where it is.
  await expect(chip(sheet, Y + 1)).toHaveAttribute("aria-pressed", "true");
  await expect(primary(sheet)).toHaveAttribute("aria-disabled", "true");
  await expect(sheet.locator(".sheet-reason")).toHaveText("It's already there.");
  await expect(sheet.locator(".bdg")).toHaveText(`planned · Q1 ${Y + 1}`);

  await pick(sheet, Y, `Q${NOW_Q}`);
  // The quarter you're in counts its days left (task 5.21): its figure starts with the total after the move.
  await expect(sheet.locator(".pp-figure")).toHaveText(new RegExp(`^${formatWords(before.q2 + B.words)} of `));
  // The preview is not the move: the plan is as it was.
  expect(await quarterOf(NEXT)).toEqual([[A.id, 1], [B.id, 2], [C.id, 3]]);
  expect(bodies).toEqual([]);

  await primary(sheet).click();
  await expect(toast(page).locator(".toast-label")).toHaveText(`Moved to Q${NOW_Q} ${Y}`);
  await expect(sheet).toHaveCount(0);
  await expect(more).toBeFocused();
  expect(await quarterOf(NEXT)).toEqual([[A.id, 1], [C.id, 2]]);
  expect(await quarterOf(NOW)).toEqual([[B.id, last + 1]]);
  expect(await totalOf(NEXT)).toBe(before.q1 - B.words);
  expect(await totalOf(NOW)).toBe(before.q2 + B.words);
  // The sheet writes one period value, never a year apart from a quarter, never a month.
  expect(bodies).toEqual([{ bookId: B.id, from: NEXT, to: NOW }]);

  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => quarterOf(NEXT)).toEqual([[A.id, 1], [B.id, 2], [C.id, 3]]);
  expect(await quarterOf(NOW)).toEqual([]);
  expect(await totalOf(NEXT)).toBe(before.q1);
  expect(await totalOf(NOW)).toBe(before.q2);
});

// Task 5.34, part 3 of 4 (TASK-211, D-210): the roadmap Check's browser half, at every width (390 and 1280 among them).
test("the quarter after next is disabled and reads its opening day; a press chooses nothing, writes nothing and leaves focus on it; No quarter yet, On deck and Someday stay open (TASK-211 AC-1, AC-2)", async ({ page }) => {
  const posts: unknown[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST" && new URL(req.url()).pathname === "/api/plan") posts.push(req.postDataJSON());
  });
  await openLibrary(page);
  const { sheet } = await openPlan(page, S.title);
  await chip(sheet, AFTER_NEXT.year).click();
  const quarters = sheet.getByRole("group", { name: `Quarter of ${AFTER_NEXT.year}` });
  const closed = chip(quarters, `Q${AFTER_NEXT.q}`);
  const reason = `Opens ${opensLabel(opensOf(AFTER_NEXT.period)!)}`;
  await expect(closed).toHaveAttribute("aria-disabled", "true");
  await expect(closed.locator(".pp-sum")).toHaveText(reason);
  // The reason is visible text, and the chip's description.
  await expect(closed).toHaveAccessibleDescription(reason);
  // Every quarter of that year is disabled exactly when the rule says it is closed.
  for (const q of [1, 2, 3, 4]) {
    const c = chip(quarters, `Q${q}`);
    if (opensOf(`${AFTER_NEXT.year}-Q${q}`)) await expect(c, `Q${q}`).toHaveAttribute("aria-disabled", "true");
    else await expect(c, `Q${q}`).not.toHaveAttribute("aria-disabled", "true");
  }
  for (const open of [chip(quarters, "No quarter yet"), chip(sheet, "On deck"), chip(sheet, "Someday")]) {
    await expect(open).not.toHaveAttribute("aria-disabled", "true");
  }

  // A tap reaches it (Playwright waits on aria-disabled as on disabled, so the click is forced), and so does Enter.
  await closed.click({ force: true });
  await expect(closed).toHaveAttribute("aria-pressed", "false");
  await expect(closed).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(closed).toHaveAttribute("aria-pressed", "false");
  await expect(closed).toBeFocused();
  await expect(primary(sheet)).toHaveAttribute("aria-disabled", "true");
  await expect(sheet.locator(".pp-figure")).toHaveCount(0);
  // The primary is aria-disabled too (no choice yet): pressed anyway, it writes nothing.
  await primary(sheet).click({ force: true });
  await page.waitForTimeout(300);
  expect(posts).toEqual([]);
  expect(await planOf(S.id)).toEqual([]);

  // Grey, never red; the reason keeps its contrast (it is not faded); axe finds nothing.
  const danger = await tokenColour(page, "--danger");
  const painted = await closed.evaluate((el) => [el, ...el.querySelectorAll("*")].flatMap((n) => {
    const s = getComputedStyle(n);
    return [s.color, s.backgroundColor, s.borderTopColor];
  }));
  expect(painted).not.toContain(danger);
  await settled(page);
  expect(await contrastFailures(page)).toEqual([]);
  await expectNoAxeViolations(page, AXE);
});

test("On deck and Someday need no year or quarter: no quarter row, no total; Someday clears the plan row and leaves book_status (AC-1, AC-3)", async ({ page }) => {
  await openLibrary(page);
  let { sheet } = await openPlan(page, B.title);
  await chip(sheet, "On deck").click();
  await expect(sheet.locator(".pp-quarters")).toHaveCount(0);
  await expect(sheet.locator(".pp-figure")).toHaveCount(0);
  await expect(primary(sheet)).toHaveText("Move to On deck");
  await primary(sheet).click();
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => planOf(B.id)).toEqual([["on_deck", expect.any(Number)]]);
  expect(await quarterOf(NEXT)).toEqual([[A.id, 1], [C.id, 2]]);

  ({ sheet } = await openPlan(page, B.title));
  await chip(sheet, "Someday").click();
  await expect(sheet.locator(".pp-quarters")).toHaveCount(0);
  await expect(sheet.locator(".pp-figure")).toHaveCount(0);
  await expect(primary(sheet)).toHaveText("Move to Someday");
  await primary(sheet).click();
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => planOf(B.id)).toEqual([]);
  expect(await statusOf(B.id)).toBe("to_read");

  // From a quarter straight to Someday closes the quarter up too.
  ({ sheet } = await openPlan(page, A.title));
  await chip(sheet, "Someday").click();
  await primary(sheet).click();
  await expect.poll(() => planOf(A.id)).toEqual([]);
  expect(await quarterOf(NEXT)).toEqual([[C.id, 1]]);
  expect(await statusOf(A.id)).toBe("to_read");
});

// The undo toast stays live above a sheet (D-63). Below 1024px the sheet rises from the bottom, where
// the toast is, so the sheet's own buttons must sit clear of it: the next move is never held up for 8s.
test("the last move's toast never covers the next sheet's buttons (D-63, D-144)", FLOOR, async ({ page }) => {
  await openLibrary(page);
  let { sheet } = await openPlan(page, B.title);
  await chip(sheet, "On deck").click();
  await primary(sheet).click();
  await expect(sheet).toHaveCount(0);
  const toast = page.locator(".toast");
  await expect(toast).toBeVisible();

  ({ sheet } = await openPlan(page, A.title));
  await chip(sheet, "Someday").click();
  // Still showing: the sheet has to make room for it, not wait it out.
  await expect(toast).toBeVisible();
  const buttons = sheet.locator(".btnrow .btn");
  await expect(buttons).toHaveCount(2);
  for (const button of await buttons.all()) {
    // A trial click checks that the button, not something above it, takes the pointer; it presses nothing.
    await button.click({ trial: true, timeout: 1_000 });
  }
  // The toast's own Undo is not covered either.
  await toast.getByRole("button", { name: "Undo" }).click({ trial: true, timeout: 1_000 });
  await primary(sheet).click({ timeout: 1_000 });
  await expect.poll(() => planOf(A.id)).toEqual([]);
});

test("No quarter yet writes a bare year (AC-1)", async ({ page }) => {
  const bodies: Record<string, unknown>[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST" && new URL(req.url()).pathname === "/api/plan") bodies.push(req.postDataJSON());
  });
  await openLibrary(page);
  const { sheet } = await openPlan(page, S.title);
  await pick(sheet, Y + 3, "No quarter yet");
  await expect(primary(sheet)).toHaveText(`Move to ${Y + 3}`);
  await expect(sheet.locator(".pp-name")).toHaveText(`${Y + 3} after the move`);
  await primary(sheet).click();
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => planOf(S.id)).toEqual([[`${Y + 3}`, null]]);
  expect(bodies).toEqual([{ bookId: S.id, from: "someday", to: `${Y + 3}` }]);
});

test("over capacity the preview is amber with the amount over and a disabled Accept, never red (AC-3)", FLOOR, async ({ page }, info) => {
  await openLibrary(page);
  const { sheet } = await openPlan(page, G.title);
  // The quarter you're in, the one quarter open on any day (task 5.34): no quarter holds 900k, so it is over.
  await pick(sheet, Y, `Q${NOW_Q}`);
  const preview = sheet.locator(".pp-preview");
  const planned = (await totalOf(NOW)) + G.words;
  await expect(preview).toHaveAttribute("data-over", "true");
  // It counts its days left (task 5.21), so its capacity is read off the line: the overage is what is past it.
  await expect(preview.locator(".pp-figure")).toHaveText(new RegExp(`^${formatWords(planned)} of [\\d.]+[kM] · over [\\d.]+[kM]$`));
  const [, cap, capUnit, past, pastUnit] = /of ([\d.]+)([kM]) · over ([\d.]+)([kM])/.exec(await preview.locator(".pp-figure").innerText())!;
  const num = (n: string, unit: string) => Number(n) * (unit === "M" ? 1_000_000 : 1000);
  // A figure in millions is rounded to the nearest hundred thousand.
  const slack = capUnit === "M" || pastUnit === "M" ? 100_000 : 1000;
  expect(Math.abs(num(past, pastUnit) - (planned - num(cap, capUnit)))).toBeLessThanOrEqual(slack);
  const accept = preview.getByRole("button", { name: "Accept as a stretch year" });
  await expect(accept).toHaveAttribute("aria-disabled", "true");
  await expect(accept).toHaveAccessibleDescription("Accept the whole year from Rebalance on the plan page.");
  expect((await computedStyle(preview, ["background-color"]))["background-color"]).toBe(await tokenColour(page, "--blocked-soft"));
  expect((await computedStyle(preview.locator(".pp-figure"), ["color"])).color).toBe(await tokenColour(page, "--blocked"));

  // Nothing on the sheet resolves to --danger.
  const danger = await tokenColour(page, "--danger");
  const painted = await sheet.evaluate((el) => [el, ...el.querySelectorAll("*")].flatMap((n) => {
    const s = getComputedStyle(n);
    return [s.color, s.backgroundColor, s.borderTopColor, s.borderLeftColor, s.outlineColor];
  }));
  expect(painted).not.toContain(danger);
  // The one new colour pair, --blocked text on --blocked-soft, measured as drawn (light and dark projects both run this).
  await settled(page);
  expect(await contrastFailures(page)).toEqual([]);
  await expectNoAxeViolations(page, AXE);
  await screenshot(page, info, "plan-picker-over");

  // A target that fits is plain again: the year itself (about 3,040k), as no quarter can hold 900k.
  // Wait for its figure first: while the total is being worked out data-over is unset too, so the
  // flag alone would pass before the answer came back (it did, for Q3, which is over).
  const year = String(Y + 3);
  const yearTotal = (await totalOf(year)) + G.words;
  const yearCapacity = await capacityOf(year);
  expect(yearTotal).toBeLessThan(yearCapacity);
  await pick(sheet, Y + 3, "No quarter yet");
  await expect(preview.locator(".pp-figure")).toHaveText(`${formatWords(yearTotal)} of ${formatWords(yearCapacity)}`);
  await expect(preview).not.toHaveAttribute("data-over", "true");
});

test("Esc, Back, Cancel and a confirm each close the sheet and return focus to the row's ⋯ (AC-5)", async ({ page }) => {
  await openLibrary(page);
  let { more, sheet } = await openPlan(page, S.title);
  await expect(sheet.getByRole("heading", { name: S.title })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(more).toBeFocused();

  ({ more, sheet } = await openPlan(page, S.title));
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(more).toBeFocused();
  await expect(page).toHaveURL(/\/books\/list\?q=E2E/);

  ({ more, sheet } = await openPlan(page, S.title));
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(more).toBeFocused();
  expect(await planOf(S.id)).toEqual([]);

  ({ more, sheet } = await openPlan(page, S.title));
  await chip(sheet, "On deck").click();
  await primary(sheet).click();
  await expect(sheet).toHaveCount(0);
  await expect(more).toBeFocused();
});

test("Tab stays inside the sheet, every chip is a button with a name and its pressed state, and each target is big enough (AC-5)", FLOOR, async ({ page }) => {
  await openLibrary(page);
  const { sheet } = await openPlan(page, S.title);
  await chip(sheet, Y + 1).click();
  for (let i = 0; i < 30; i++) await page.keyboard.press("Tab");
  expect(await sheet.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  for (let i = 0; i < 30; i++) await page.keyboard.press("Shift+Tab");
  expect(await sheet.evaluate((el) => el.contains(document.activeElement))).toBe(true);

  const chips = sheet.locator(".pp-chip");
  expect(await chips.count()).toBe(12);
  for (const el of await chips.all()) {
    await expect(el).toHaveJSProperty("tagName", "BUTTON");
    expect(await el.getAttribute("aria-pressed")).toMatch(/^(true|false)$/);
    expect((await el.innerText()).trim().length).toBeGreaterThan(0);
  }
  // 44px under 1024px, 32px from there; nothing interactive under 24px.
  const wide = (page.viewportSize()?.width ?? 0) >= 1024;
  for (const box of await chips.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))) {
    expect(box.height).toBeGreaterThanOrEqual(wide ? 32 : 44);
    expect(box.width).toBeGreaterThanOrEqual(24);
  }
  for (const box of await sheet.locator("button").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))) {
    expect(box.height).toBeGreaterThanOrEqual(24);
    expect(box.width).toBeGreaterThanOrEqual(24);
  }
});

test("text is 4.5:1 and the chip outlines 3:1; axe finds nothing; the page does not scroll sideways (AC-5)", FLOOR, async ({ page }, info) => {
  await openLibrary(page);
  const { sheet } = await openPlan(page, S.title);
  await pick(sheet, Y, `Q${NOW_Q}`);
  await expect(sheet.locator(".pp-figure")).toBeVisible();
  await settled(page);
  expect(await contrastFailures(page)).toEqual([]);
  await expectNoAxeViolations(page, AXE);
  await expectNoHorizontalScroll(page);

  // An unpressed chip's outline against the sheet it sits on: WCAG 1.4.11, 3:1.
  const ratio = await sheet.locator(".pp-chip[aria-pressed=false]").first().evaluate((el) => {
    const parse = (css: string) => {
      const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    };
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const edge = parse(getComputedStyle(el).borderTopColor);
    const ground = parse(getComputedStyle(el.closest(".sheet")!).backgroundColor);
    const [hi, lo] = [lum(edge), lum(ground)].sort((a, b) => b - a);
    return (hi + 0.05) / (lo + 0.05);
  });
  expect(ratio).toBeGreaterThanOrEqual(3);
  await screenshot(page, info, "plan-picker");
});

/** A line wraps: no ellipsis, no clipping, and it is not wider than the sheet it sits in. */
const wraps = (line: Locator) => line.evaluate((el) => {
  const css = getComputedStyle(el);
  return { ellipsis: css.textOverflow === "ellipsis", nowrap: css.whiteSpace === "nowrap" || css.whiteSpace === "pre",
    clipped: el.scrollWidth > el.clientWidth };
});

test("a book in a universe and a long series: the sheet from the Library's ⋯ and from Add books' search read the same line, and it wraps (task 2.2l, AC-1, AC-4, AC-5)", FLOOR, async ({ page }, info) => {
  const header = `${PLACE} · 90k words`;
  const floor = async () => {
    await settled(page);
    expect(await contrastFailures(page)).toEqual([]);
    await expectNoAxeViolations(page, AXE);
    await expectNoHorizontalScroll(page);
  };
  await openLibrary(page);
  const { sheet } = await openPlan(page, S.title);
  await expect(sheet.locator(".pp-by")).toHaveText(header);
  expect(await wraps(sheet.locator(".pp-by"))).toEqual({ ellipsis: false, nowrap: false, clipped: false });
  await floor();
  await screenshot(page, info, "plan-picker-universe-library");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);

  // The same book found in Add books: its row's line, then the same header from its Year or quarter….
  await page.goto("/books/add");
  const box = page.getByRole("searchbox", { name: "Title or author" });
  await hydrated(box);
  await box.fill(SEARCH.q);
  await box.press("Enter");
  const row = page.getByRole("list", { name: "In your library" }).getByRole("listitem");
  await expect(row).toHaveCount(1);
  await expect(row.locator(".rs")).toHaveText(PLACE);
  expect(await wraps(row.locator(".rs"))).toEqual({ ellipsis: false, nowrap: false, clipped: false });
  await floor();
  await screenshot(page, info, "book-search-universe-library");
  const opener = row.getByRole("button", { name: `Year or quarter…: ${S.title}`, exact: true });
  await hydrated(opener);
  await opener.click();
  const fromSearch = page.getByRole("dialog", { name: S.title });
  await expect(fromSearch.locator(".pp-by")).toHaveText(header);
  expect(await wraps(fromSearch.locator(".pp-by"))).toEqual({ ellipsis: false, nowrap: false, clipped: false });
  await floor();
});

// Sets its own viewport and scheme: runs once, in w390-light, and takes each of the three widths in both themes.
test("screenshots at 360, 834 and 1280px, light and dark, with no horizontal scroll and nothing failing contrast (AC-5)", { tag: "@at-w390-light" }, async ({ page }, info) => {
  test.setTimeout(120_000);
  await openLibrary(page);
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const [width, height] of [[360, 780], [834, 1112], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      const { sheet } = await openPlan(page, S.title);
      await pick(sheet, Y, `Q${NOW_Q}`);
      await expect(sheet.locator(".pp-figure")).toBeVisible();
      await expectNoHorizontalScroll(page);
      await settled(page);
      expect(await contrastFailures(page), `${width}px ${scheme}`).toEqual([]);
      await expectNoAxeViolations(page, AXE);
      await screenshot(page, info, `plan-picker-${width}-${scheme}`);
      // The closed chips (task 5.34, TASK-211 AC-6): the year after next, every quarter closed.
      await chip(sheet, Y + 2).click();
      await expect(sheet.locator(".pp-closed")).toHaveCount(4);
      await settled(page);
      expect(await contrastFailures(page), `${width}px ${scheme} closed`).toEqual([]);
      await expectNoAxeViolations(page, AXE);
      await screenshot(page, info, `plan-picker-closed-${width}-${scheme}`);
      await page.keyboard.press("Escape");
      await expect(sheet).toHaveCount(0);
    }
  }
});
