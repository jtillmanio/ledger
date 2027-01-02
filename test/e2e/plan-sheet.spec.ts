// @area: books
// Task 2.10b, part 2 (TASK-072; F-65, F-68, D-104, D-108, D-7): the planning sheet in a real browser, against the
// TEST database. /books/plan's *Plan 2027…*, *Plan this quarter…* and *Suggest* open it; it lists the suggestions
// grouped by why (TASK-071's plan_suggestions), five a group then *More*; *Put in Q2* is 2.3's write, pushes an
// undo, reads *✓ In Q2 · Undo* and leaves the sheet open; the budget line is the target against its capacity, amber
// with *Accept as a stretch year* past it, never red. Below 1024px it is the shared sheet; from 1024px a side rail.
//
// The fixture is the roadmap Check's, made here under *e2e-ps-* ids in next year (no other spec plans there and
// leaves it planned), and removed after the last test. Figures are the fixture's own (D-7). Since task 5.34 (TASK-211)
// a quarter not open yet offers no *Plan this quarter…*, so the quarter's sheet is the quarter you're in (QT), the one
// quarter open on every day, and the year's sheet is next year's.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { today } from "../../src/lib/finish-date";
import { closedUntil, opensLabel } from "../../src/lib/plan-open";
import { easternYear } from "../../src/lib/settings";
import { kWords } from "../../src/lib/plan-rail";
import { testSql, type TestSql } from "../db";
import {
  computedStyle, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, tokenColour,
} from "./helpers";

const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria",
  "target-size", "label", "aria-dialog-name", "aria-required-children", "aria-required-parent",
];

const Y = easternYear() + 1;
const q = (n: number) => `${Y}-Q${n}`;
/**
 * The quarter the sheet is opened on: the quarter you're in, the one quarter open on every day (task 5.34, D-210),
 * so its *Plan this quarter…* is drawn (TASK-211 draws none on a quarter not open yet). Next year's quarters hold
 * the fixture's planned books, as before.
 */
const THIS = easternYear();
const NOW_Q = Math.floor((Number(today().slice(5, 7)) - 1) / 3) + 1;
const QT = `${THIS}-Q${NOW_Q}`;
const QT_NAME = `Q${NOW_Q} ${THIS}`;
/** The quarter after the one you're in, and whether it takes books with the next quarter opening 12 weeks ahead. */
const NEXT_I = THIS * 4 + NOW_Q;
const QN = `${Math.floor(NEXT_I / 4)}-Q${(NEXT_I % 4) + 1}`;
const id = (key: string) => `e2e-ps-${key}`;
/** The room the target quarter has left once the filler is in. */
const ROOM = 100_000;
/**
 * The pace this file plans at. The quarter you're in counts only its days left (task 5.21), so the filler, what the
 * quarter holds less ROOM, is shortest on its last day. At 1440 minutes a day (about 266k words) it is a long book even
 * then: at 600 it was a short one, which filled the recipe's Short slot (task 5.60) before the test could.
 */
const PACE = { minutes: 1440, wpm: 185 };

async function withSql<T>(work: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

const clean = () => withSql(async (sql) => {
  await sql`DELETE FROM book_genres WHERE book_id LIKE 'e2e-ps-%'`;
  await sql`DELETE FROM books WHERE id LIKE 'e2e-ps-%'`;
  await sql`DELETE FROM book_series WHERE id LIKE 'e2e-ps-%'`;
  await sql`DELETE FROM shelves WHERE id LIKE 'e2e-ps-%'`;
  await sql`DELETE FROM authors WHERE id LIKE 'e2e-ps-%'`;
  await sql`DELETE FROM book_universes WHERE id LIKE 'e2e-ps-%'`;
  await sql`DELETE FROM plan_acceptance WHERE year = ${Y}`;
  // The one recipe (task 5.60) is global: none is left for another spec's sheet to draw.
  await sql`DELETE FROM plan_recipe`;
});

// The E2E user's reading settings, as an earlier spec left them: put aside for this file's PACE (and the default
// 2 weeks before a quarter opens), and put back after. The suite runs one file at a time (workers: 1), so nothing
// races this.
let savedSettings: Record<string, unknown> | undefined;
let savedAcceptance: Record<string, unknown> | undefined;

/**
 * This file's settings: PACE, and `weeks` before the next quarter opens. The sheet opens on *By reason*: the tests
 * written before task 5.38c are about its groups; 5.38c's own tests choose *Recommended* (`setView`).
 */
const setPace = (weeks = 2) => withSql(async (sql) => {
  await sql`DELETE FROM reading_settings WHERE user_id = ${E2E_USER}`;
  await sql`INSERT INTO reading_settings (user_id, minutes_per_day, words_per_minute, plan_opens_weeks, plan_view)
            VALUES (${E2E_USER}, ${PACE.minutes}, ${PACE.wpm}, ${weeks}, 'by_reason')`;
});
/** The sheet's view as `reading_settings` keeps it (task 5.38c). */
const setView = (view: "recommended" | "by_reason") =>
  withSql((sql) => sql`UPDATE reading_settings SET plan_view = ${view} WHERE user_id = ${E2E_USER}`);
const planView = () => withSql(async (sql) =>
  (await sql<{ plan_view: string }[]>`SELECT plan_view FROM reading_settings WHERE user_id = ${E2E_USER}`)[0]?.plan_view);

test.beforeAll(async () => {
  await withSql(async (sql) => {
    [savedSettings] = await sql`SELECT * FROM reading_settings WHERE user_id = ${E2E_USER}`;
    [savedAcceptance] = await sql`SELECT * FROM plan_acceptance WHERE year = ${Y}`;
  });
  await setPace();
});
test.afterAll(async () => {
  await clean();
  await withSql(async (sql) => {
    await sql`DELETE FROM reading_settings WHERE user_id = ${E2E_USER}`;
    if (savedSettings) await sql`INSERT INTO reading_settings ${sql(savedSettings)}`;
    if (savedAcceptance) await sql`INSERT INTO plan_acceptance ${sql(savedAcceptance)}`;
  });
});

/** A period's figures as plan_capacity holds them (zero planned when nothing counts there yet). */
const capacity = (period: string) => withSql(async (sql) => {
  const [row] = await sql<{ planned_words: number; capacity: number }[]>`
    SELECT planned_words, capacity FROM plan_capacity WHERE user_id = ${E2E_USER} AND period = ${period}`;
  return { planned: Number(row?.planned_words ?? 0), capacity: Number(row?.capacity ?? 0) };
});
/** A fixture book's plan rows, `[period, ordinal]`, by period. */
const planOf = (key: string) => withSql(async (sql) => (await sql<{ period: string; ordinal: number | null }[]>`
  SELECT period, ordinal FROM reading_plan WHERE user_id = ${E2E_USER} AND book_id = ${id(key)} ORDER BY period`)
  .map((r) => [r.period, r.ordinal]));
const statusOf = (key: string) => withSql(async (sql) => (await sql<{ status: string }[]>`
  SELECT status FROM book_status WHERE user_id = ${E2E_USER} AND book_id = ${id(key)}`)[0]?.status ?? null);

/**
 * The Check's fixture: a `reading` series with books 1–2 read and 3–4 to read; a shelf followed `reading` whose
 * first book is read; an author followed `reading` with one unread book; On deck books (seven, so the group has
 * *More*); an Unlisted book 3 of another `reading` series whose books 1–2 are read; an unfollowed series with books
 * 1–2 read and 3 to read; a DNF book; and, for *Move here*, a `reading` series whose next book is planned in Q3.
 * Next year's Q1 and Q3 hold a little, and a filler leaves the quarter you're in (QT, the sheet's quarter: since task
 * 5.34, D-210, the one quarter open on every day) exactly 100k of room. Two unfollowed to-read books, 80k and 150k,
 * try *Fits the room left*. `heavy` puts next year over with a bare-year book. `yearRoom` leaves next year itself
 * exactly 100k of room with a bare-year filler, for the year's writes; its quarters aren't open yet, so its *Put in
 * Q2* is refused.
 */
async function seed({ heavy = false, yearRoom = false } = {}) {
  await clean();
  await withSql(async (sql) => {
    const book = (key: string, title: string, x: { words?: number; series?: string; position?: number; author?: string } = {}) =>
      sql`INSERT INTO books (id, title, author_id, series_id, series_position, word_count, word_count_source)
        VALUES (${id(key)}, ${title}, ${x.author ?? null}, ${x.series ? id(x.series) : null}, ${x.position ?? null},
                ${x.words ?? null}, ${x.words == null ? null : "stated"})`;
    const status = (key: string, s: string) =>
      sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${id(key)}, ${s})`;
    const plan = (key: string, period: string, ordinal: number | null = null) =>
      sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${id(key)}, ${period},
        ${period === "on_deck" && ordinal === null ? sql`(SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = 'on_deck')` : ordinal})`;
    const series = async (key: string, name: string, n: number, follow: boolean) => {
      await sql`INSERT INTO book_series (id, name) VALUES (${id(key)}, ${name})`;
      for (let i = 1; i <= n; i++) await book(`${key}-${i}`, `${name} ${i}`, { series: key, position: i });
      if (follow) await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${E2E_USER}, ${id(key)}, 'reading')`;
    };

    await sql`INSERT INTO authors (id, name) VALUES (${id("af")}, 'Sheet Followed Author')`;
    await series("s", "Sheet Saga", 4, true);
    await sql`UPDATE books SET word_count = 60000, word_count_source = 'stated' WHERE id = ${id("s-3")}`;
    await status("s-1", "read"); await status("s-2", "read"); await status("s-3", "to_read"); await status("s-4", "to_read");

    await book("sh-1", "Sheet Shelf One"); await book("sh-2", "Sheet Shelf Two");
    await status("sh-1", "read"); await status("sh-2", "to_read");
    await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES (${id("sh")}, 'Sheet Shelf', ${E2E_USER}, 'books')`;
    await sql`INSERT INTO shelf_books (shelf_id, book_id, ordinal) VALUES (${id("sh")}, ${id("sh-1")}, 1), (${id("sh")}, ${id("sh-2")}, 2)`;
    await sql`INSERT INTO shelf_follows (shelf_id, state) VALUES (${id("sh")}, 'reading')`;

    await book("af-1", "Sheet Author Book", { author: id("af") });
    await status("af-1", "to_read");
    await sql`INSERT INTO author_follows (user_id, author_id, state) VALUES (${E2E_USER}, ${id("af")}, 'reading')`;

    for (let i = 1; i <= 7; i++) {
      const key = i === 1 ? "od" : `od${i}`;
      await book(key, `Sheet On Deck ${i}`); await status(key, "to_read"); await plan(key, "on_deck");
    }

    await series("u", "Sheet Owned", 3, true);
    await sql`UPDATE books SET word_count = 120000, word_count_source = 'stated' WHERE id = ${id("u-3")}`;
    await status("u-1", "read"); await status("u-2", "read"); await status("u-3", "unlisted");

    await series("n", "Sheet Unfollowed", 3, false);
    await status("n-1", "read"); await status("n-2", "read"); await status("n-3", "to_read");

    // An author you haven't followed, read a year ago (task 5.38, TASK-223): book 1 of her series is read, 2 and 3 are
    // to read. *From authors you've read* lists book 2, not book 3 (an earlier unread book of its series holds it).
    await sql`INSERT INTO authors (id, name) VALUES (${id("ra")}, 'Sheet Read Author')`;
    await series("ra", "Sheet Readlately", 3, false);
    await sql`UPDATE books SET author_id = ${id("ra")} WHERE series_id = ${id("ra")}`;
    await status("ra-1", "read"); await status("ra-2", "to_read"); await status("ra-3", "to_read");
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision)
      VALUES (${E2E_USER}, ${id("ra-1")}, (${today()}::date - interval '1 year')::date, 'exact')`;

    await book("dnf", "Sheet Abandoned", { words: 50_000 }); await status("dnf", "dnf");

    await series("m", "Sheet Moving", 2, true);
    await status("m-1", "read"); await status("m-2", "to_read"); await plan("m-2", q(3), 1);

    await book("fit-small", "Sheet Fits Small", { words: 80_000 }); await status("fit-small", "to_read");
    await book("fit-big", "Sheet Fits Big", { words: 150_000 }); await status("fit-big", "to_read");

    await book("q1", "Sheet Q1 Holder", { words: 10_000 }); await status("q1", "to_read"); await plan("q1", q(1), 1);
    await book("q3", "Sheet Q3 Holder", { words: 20_000 }); await status("q3", "to_read"); await plan("q3", q(3), 2);

    // At the end of whatever QT holds already: a quarter's ordinals run 1…N.
    await book("filler", "Sheet Quarter Filler", { words: 1 }); await status("filler", "to_read");
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${id("filler")}, ${QT},
      (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${QT}))`;
    if (heavy) {
      await book("heavy", "Sheet Heavy Year", { words: 1 }); await status("heavy", "to_read"); await plan("heavy", String(Y));
    }
    if (yearRoom) {
      await book("yfill", "Sheet Year Filler", { words: 1 }); await status("yfill", "to_read"); await plan("yfill", String(Y));
    }
  });
  // The filler takes QT to exactly ROOM short of its capacity (whatever else QT holds); heavy fills the year past its own.
  const qt = await capacity(QT);
  await withSql((sql) => sql`UPDATE books SET word_count = ${1 + Math.floor(qt.capacity - qt.planned) - ROOM} WHERE id = ${id("filler")}`);
  if (yearRoom) {
    const year = await capacity(String(Y));
    await withSql((sql) => sql`UPDATE books SET word_count = ${1 + Math.floor(year.capacity - year.planned) - ROOM} WHERE id = ${id("yfill")}`);
  }
  if (heavy) {
    const year = await capacity(String(Y));
    await withSql((sql) => sql`UPDATE books SET word_count = ${Math.ceil(year.capacity - year.planned) + 50_000} WHERE id = ${id("heavy")}`);
  }
}

/** The sheet, wherever it is drawn: the dialog below 1024px, the side rail from 1024px. */
const panel = (page: Page) => page.locator('.sheet[role="dialog"], aside.plan-side');
const group = (scope: Locator, reason: string) => scope.locator(`section.ps-group[data-reason="${reason}"]`);
const row = (scope: Locator, key: string) => scope.locator(`li.ps-row[data-book="${id(key)}"]`);
const opener = (page: Page, target: string) => page.locator(`button[data-plan-target="${target}"]`).first();

/** Opens the sheet on `target` from its own year's plan page: the quarter you're in by default, or a year. */
async function open(page: Page, target = QT) {
  await page.goto(`/books/plan?year=${target.slice(0, 4)}`);
  await hydrated(opener(page, target));
  await opener(page, target).click();
  const p = panel(page);
  await expect(p).toBeVisible();
  await expect(p.locator("li.ps-row").first()).toBeVisible();
  return p;
}

async function noDanger(page: Page, scope: Locator) {
  const danger = await tokenColour(page, "--danger");
  expect(await scope.locator("*").evaluateAll((els, d) => els.filter((el) => {
    const cs = getComputedStyle(el);
    return [cs.color, cs.backgroundColor, cs.borderTopColor].includes(d);
  }).length, danger)).toBe(0);
}

test("Check, AC-1: the Check's groups, the Unlisted tag, no DNF and no book twice; Put in Q2 refused while it isn't open; a placement in the year, its budget and Undo; Fits the room left", async ({ page }) => {
  await seed({ yearRoom: true });
  // 5.59 (TASK-297): the unfollowed series' book 3, owned on paper (its copy goes with the book in clean()).
  await withSql((sql) => sql`INSERT INTO book_copies (book_id, format) VALUES (${id("n-3")}, 'physical')`);
  let p = await open(page);
  await expect(p.getByRole("heading", { name: `Plan ${QT_NAME}` })).toBeVisible();
  await expect(p.locator(".ps-lede")).toHaveText("Grouped by reason. Tap each book to add it.");
  // A target that is no year or quarter, or a year make_date can't take, is refused.
  for (const bad of ["2027-Q5", "0000", "2027-05"]) {
    expect((await page.request.get(`/api/plan/suggestions?target=${bad}`)).status(), bad).toBe(400);
  }

  // Next in a series: book 3, not book 4; the shelf's second book; the author's book; the On deck book.
  await expect(row(group(p, "next_in_series"), "s-3")).toBeVisible();
  await expect(row(p, "s-4")).toHaveCount(0);
  await expect(row(group(p, "next_on_shelf"), "sh-2")).toBeVisible();
  await expect(row(group(p, "from_author"), "af-1")).toBeVisible();
  await expect(row(group(p, "on_deck"), "od")).toBeVisible();
  // The Unlisted book 3 of the other reading series, tagged.
  await expect(row(group(p, "next_in_series"), "u-3").locator(".ps-tag")).toHaveText("Unlisted");
  await expect(row(p, "s-3").locator(".ps-tag")).toHaveCount(0);
  // The unfollowed series' book 3 under none of the first three groups; the DNF book nowhere; no book twice.
  for (const reason of ["next_in_series", "next_on_shelf", "from_author"]) await expect(row(group(p, reason), "n-3")).toHaveCount(0);
  await expect(row(p, "dnf")).toHaveCount(0);
  const books = await p.locator("li.ps-row").evaluateAll((els) => els.map((el) => el.getAttribute("data-book")));
  expect(new Set(books).size).toBe(books.length);
  // 5.59 AC-6: Owned and unread is an h3 right after On deck; n-3's reason line stands alone, its Put in names it.
  const owned = group(p, "owned_unread");
  await expect(owned.getByRole("heading", { level: 3 })).toHaveText("Owned and unread");
  await expect(row(owned, "n-3").locator(".ps-why")).toHaveText("On your shelf in paper");
  await expect(row(owned, "n-3").getByRole("button", { name: `Put in Q${NOW_Q} : Sheet Unfollowed 3` })).toBeVisible();
  const groups = await p.locator("section.ps-group").evaluateAll((els) => els.map((el) => el.getAttribute("data-reason")));
  expect(groups.indexOf("owned_unread")).toBe(groups.indexOf("on_deck") + 1);

  // With 100k of room, Fits the room left lists no book over 100k: the 80k book is in it, the 150k one is not.
  const answer = await page.request.get(`/api/plan/suggestions?target=${QT}`);
  const all = (await answer.json()).suggestions as { id: string; reason: string; words: number | null }[];
  const fits = all.filter((s) => s.reason === "fits_room");
  expect(fits.map((s) => s.id)).toContain(id("fit-small"));
  expect(fits.filter((s) => (s.words ?? 0) > ROOM)).toEqual([]);
  await expect(row(group(p, "fits_room"), "fit-big")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(p).toHaveCount(0);

  // Next year's sheet. Put in Q2 on book 3: Q2 isn't open yet (task 5.34, D-210), so its chip is drawn as the picker's is
  // (TASK-212): aria-disabled, reading Opens <day>, and pressing it sends nothing and writes nothing.
  p = await open(page, String(Y));
  const sent: string[] = [];
  page.on("request", (req) => { if (req.method() !== "GET") sent.push(req.url()); });
  const closed = row(p, "s-3").locator(`button.ps-chip[data-to="${q(2)}"]`);
  await expect(closed).toHaveAttribute("aria-disabled", "true");
  await expect(closed.locator(".ps-opens")).toHaveText(`Opens ${opensLabel(closedUntil(q(2), today(), 2)!)}`);
  await closed.click({ force: true });
  // Long enough for a stray write or an error line to have shown.
  await page.waitForTimeout(500);
  expect(sent).toEqual([]);
  await expect(row(p, "s-3").getByRole("alert")).toHaveCount(0);
  await expect(row(p, "s-3").locator(".ps-done")).toHaveCount(0);
  expect(await planOf("s-3")).toEqual([]);

  // Book 3 into the year itself, one bare-year row, the row reads ✓ In Y · Undo, the sheet stays, the line moves.
  const before = await capacity(String(Y));
  await row(p, "s-3").locator(`button.ps-chip[data-to="${Y}"]`).click();
  await expect(row(p, "s-3").locator(".ps-done")).toHaveText(new RegExp(`^✓ In ${Y} · Undo`));
  // The tapped button is gone: focus follows to the row's Undo, so Esc and Tab stay in the sheet.
  await expect(row(p, "s-3").locator(".ps-done").getByRole("button", { name: /^Undo/ })).toBeFocused();
  expect(await planOf("s-3")).toEqual([[String(Y), null]]);
  const after = await capacity(String(Y));
  expect(after.planned).toBe(before.planned + 60_000);
  await expect(p.locator(".ps-figure")).toContainText(`${kWords(after.planned)} of ${kWords(after.capacity)}`);
  await expect(p).toBeVisible();

  // Undo removes the row, and the line goes back.
  await row(p, "s-3").locator(".ps-done").getByRole("button", { name: /^Undo/ }).click();
  await expect(row(p, "s-3").locator(`button.ps-chip[data-to="${Y}"]`)).toBeVisible();
  expect(await planOf("s-3")).toEqual([]);
  await expect(p.locator(".ps-figure")).toContainText(`${kWords(before.planned)} of ${kWords(before.capacity)}`);

  // Placing the Unlisted book writes its to_read and its plan row together (Add books' one transaction).
  await row(p, "u-3").locator(`button.ps-chip[data-to="${Y}"]`).click();
  await expect(row(p, "u-3").locator(".ps-done")).toBeVisible();
  expect(await statusOf("u-3")).toBe("to_read");
  expect((await planOf("u-3")).map(([period]) => period)).toEqual([String(Y)]);

  // Nothing on the sheet resolves to --danger, even over capacity (u-3's 120k took the year past its 100k of room).
  await expect(p.locator(".ps-budget")).toHaveAttribute("data-over", "true");
  await noDanger(page, p);
  await screenshot(page, test.info(), `plan-sheet-check-${page.viewportSize()!.width}`);
});

test("AC-2: Plan Y… opens the year with the bare year and four quarter chips; Plan this quarter… its quarter; Suggest the roomiest", async ({ page }) => {
  await seed();
  let p = await open(page, String(Y));
  await expect(p.getByRole("heading", { name: `Plan ${Y}` })).toBeVisible();
  await expect(p.locator(".ps-lede")).toHaveText("Grouped by reason. Add a book to the year or to a specific quarter.");
  const chips = row(p, "s-3").locator("button.ps-chip");
  // Each chip shows its period (the title before it is for screen readers only).
  expect(await chips.evaluateAll((els) => els.map((el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(""))))
    .toEqual([String(Y), "Q1", "Q2", "Q3", "Q4"]);
  // Q2 of next year is closed on every day of this one (TASK-212): disabled, and its name carries the day it opens.
  await expect(chips.nth(2)).toHaveAccessibleName(`Put Sheet Saga 3 in Q2 Opens ${opensLabel(closedUntil(q(2), today(), 2)!)}`);
  await expect(chips.nth(2)).toHaveAttribute("aria-disabled", "true");
  // A chip writes that period: the bare year takes no position.
  await row(p, "s-3").locator(`button.ps-chip[data-to="${Y}"]`).click();
  await expect(row(p, "s-3").locator(".ps-done")).toHaveText(new RegExp(`^✓ In ${Y} · Undo`));
  expect(await planOf("s-3")).toEqual([[String(Y), null]]);
  await page.keyboard.press("Escape");
  await expect(p).toHaveCount(0);

  // Next year's quarters take no book until they open (task 5.34, TASK-211): one not open yet offers no Plan this
  // quarter…, and Suggest names none of them.
  for (const n of [1, 2, 3, 4]) {
    if (closedUntil(q(n), today(), 2)) await expect(page.locator(`button.plan-this[data-plan-target="${q(n)}"]`), q(n)).toHaveCount(0);
  }
  const suggestNext = page.locator("button.plan-suggest");
  if (await suggestNext.count()) expect(closedUntil(await suggestNext.getAttribute("data-plan-target") ?? "", today(), 2)).toBeNull();

  // The quarter you're in: its Plan this quarter… opens it. Suggest opens the open quarter ahead with the most room:
  // the quarter you're in (ROOM left), or, in the two weeks the next quarter of this year is open, that whole quarter.
  p = await open(page, QT);
  await expect(p.getByRole("heading", { name: `Plan ${QT_NAME}` })).toBeVisible();
  await page.keyboard.press("Escape");
  const roomiest = QN.startsWith(String(THIS)) && closedUntil(QN, today(), 2) === null ? QN : QT;
  const suggest = page.locator("button.plan-suggest");
  await expect(suggest).toHaveAttribute("data-plan-target", roomiest);
  await suggest.click();
  await expect(panel(page).getByRole("heading", { name: `Plan Q${roomiest.slice(-1)} ${THIS}` })).toBeVisible();
});

test("AC-3: an over placement turns the line amber with Accept as a stretch year; accepting it settles the line; never behind", async ({ page }) => {
  await seed({ yearRoom: true });
  const p = await open(page, String(Y));
  await expect(p.locator(".ps-budget")).not.toHaveAttribute("data-over");
  await expect(p.getByRole("button", { name: "Accept as a stretch year" })).toHaveCount(0);

  // 120k into the year's 100k of room: amber, its figure over, and the stretch year offered.
  await row(p, "u-3").locator(`button.ps-chip[data-to="${Y}"]`).click();
  const budget = p.locator(".ps-budget");
  await expect(budget).toHaveAttribute("data-over", "true");
  await expect(p.locator(".ps-figure")).toContainText("over 20k");
  expect((await computedStyle(p.locator(".ps-figure"), ["color"])).color).toBe(await tokenColour(page, "--blocked"));
  const accept = p.getByRole("button", { name: "Accept as a stretch year" });
  await expect(accept).toBeVisible();
  await expect(accept).not.toHaveAttribute("aria-disabled");
  // The copy pass (6.27, row 38) cut the note under the offer: the button says it.
  await expect(budget.locator(".ps-stretch .ps-note")).toHaveCount(0);
  await expect(p).not.toContainText(/behind/i);

  await accept.click();
  await expect(budget).not.toHaveAttribute("data-over");
  await expect(budget).toContainText(`${Y} is accepted as a stretch year.`);
  const accepted = await withSql((sql) => sql`SELECT accepted_total FROM plan_acceptance WHERE year = ${Y}`);
  expect(accepted).toHaveLength(1);
  await noDanger(page, p);
});

// A quarter over while its year still fits needs a quarter with time left in its year after it: the next quarter, open
// from 12 weeks before it starts (task 5.34). The quarter you're in won't do in Q4, where it is all the year has left.
// In the first days of a quarter the next one isn't open yet even at 12 weeks, and no open quarter is in this state.
test("AC-3: with the year still fitting, Accept as a stretch year is offered but held, with its reason", async ({ page }) => {
  test.skip(closedUntil(QN, today(), 12) !== null, "the next quarter opens 12 weeks ahead at most: not open in a quarter's first days");
  await seed();
  await setPace(12);
  try {
    // The next quarter 20k over, its year still fitting.
    await withSql(async (sql) => {
      await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${id("over")}, 'Sheet Next Quarter Over', 1, 'stated')`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${id("over")}, 'to_read')`;
      await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${id("over")}, ${QN},
        (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${QN}))`;
    });
    const next = await capacity(QN);
    await withSql((sql) => sql`UPDATE books SET word_count = ${1 + Math.ceil(next.capacity - next.planned) + 20_000} WHERE id = ${id("over")}`);
    const year = await capacity(QN.slice(0, 4));
    expect(year.planned, "the year still fits").toBeLessThan(year.capacity);
    const p = await open(page, QN);
    await expect(p.locator(".ps-budget")).toHaveAttribute("data-over", "true");
    const accept = p.getByRole("button", { name: "Accept as a stretch year" });
    await expect(accept).toHaveAttribute("aria-disabled", "true");
    await expect(accept).toHaveAccessibleDescription(`${QN.slice(0, 4)} still has room. No action is needed.`);
  } finally {
    await setPace();
  }
});

test("AC-4: five then More; Not now hides a row until the sheet closes; a planned book shows its period and Move here", async ({ page }) => {
  await seed();
  let p = await open(page);
  const deck = group(p, "on_deck");
  await expect(deck.locator("li.ps-row")).toHaveCount(5);
  await deck.getByRole("button", { name: /^More/ }).click();
  await expect(deck.locator("li.ps-row")).toHaveCount(7);
  await expect(deck.getByRole("button", { name: /^More/ })).toHaveCount(0);
  await expect(deck.locator("li.ps-row").nth(5).getByRole("button").first()).toBeFocused();

  await row(p, "af-1").getByRole("button", { name: /^Not now/ }).click();
  await expect(row(p, "af-1")).toHaveCount(0);
  // Its group had one book, so the group goes with it, and focus goes to the sheet's heading.
  await expect(group(p, "from_author")).toHaveCount(0);
  await expect(p.getByRole("heading", { name: `Plan ${QT_NAME}` })).toBeFocused();
  await p.getByRole("button", { name: "Done" }).click();
  await expect(p).toHaveCount(0);
  p = await open(page);
  await expect(row(p, "af-1")).toBeVisible();

  // Planned in next year's Q3 (before it was closed, task 5.34): its period, and Move here, into the quarter you're in,
  // which is open; its Undo puts it back in Q3 (an undo is no new placement, so a closed quarter takes it back).
  const moving = row(p, "m-2");
  await expect(moving.locator(".ps-planned")).toHaveText(`planned · Q3 ${Y}`);
  await expect(moving.getByRole("button", { name: /^Put in/ })).toHaveCount(0);
  await moving.getByRole("button", { name: /^Move here/ }).click();
  await expect(moving.locator(".ps-done")).toHaveText(new RegExp(`^✓ In Q${NOW_Q} ·`));
  expect((await planOf("m-2")).map(([period]) => period)).toEqual([QT]);
  await moving.locator(".ps-done").getByRole("button", { name: /^Undo/ }).click();
  await expect.poll(async () => (await planOf("m-2")).map(([period]) => period)).toEqual([q(3)]);
});

test("AC-5: from 1024px the sheet is a side rail beside the plan rail, and a placement lands on the rail without a reload", { tag: "@at-w1280-light" }, async ({ page }) => {
  await seed();
  // The year's sheet: its placement lands on the rail's fifth lane (no quarter of next year is open yet, task 5.34).
  const p = await open(page, String(Y));
  await expect(page.locator("aside.plan-side")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // Beside: the rail's left edge is left of the side rail's, and they share the page's height band.
  const rail = await page.locator(".planrail").boundingBox();
  const side = await p.boundingBox();
  expect(rail!.x + rail!.width).toBeLessThanOrEqual(side!.x);
  await page.evaluate(() => { (window as unknown as { kept: boolean }).kept = true; });
  await expect(page.locator(`button.qb[data-book="${id("s-3")}"]`)).toHaveCount(0);
  await row(p, "s-3").locator(`button.ps-chip[data-to="${Y}"]`).click();
  await expect(page.locator(`.qcol[data-period="${Y}"] button.qb[data-book="${id("s-3")}"]`)).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true);
  // Nothing is trapped: the page behind stays live, and Esc closes it with focus back on the opener.
  await expect(page.locator("main .plan-head h1")).not.toHaveAttribute("inert");
  await page.keyboard.press("Escape");
  await expect(p).toHaveCount(0);
  await expect(opener(page, String(Y))).toBeFocused();

  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await expect(page.getByRole("dialog", { name: `Plan ${QT_NAME}` })).toBeVisible();
  await expect(page.locator("aside.plan-side")).toHaveCount(0);
});

test("AC-6: every control a named button, 44px on the phone; focus on the heading and back on the opener; loading and error drawn", async ({ page }) => {
  await seed();
  const p = await open(page);
  const wide = page.viewportSize()!.width >= 1024;
  await expect(p.getByRole("heading", { name: `Plan ${QT_NAME}` })).toBeFocused();
  const controls = p.locator("button, a[href]");
  const named = await controls.evaluateAll((els) => els.map((el) => ({ tag: el.tagName, name: (el.textContent ?? "").trim() })));
  expect(named.every((c) => c.name.length > 0)).toBe(true);
  const min = page.viewportSize()!.width < 768 ? 44 : 24;
  // A place link (task 5.9b) is a name inside a line of text: the floor's 24px, not a thumb target's 44px.
  const place = p.locator(".ps-sub a");
  const inText = await place.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
  expect(inText.every((h) => h >= 24)).toBe(true);
  const targets = p.locator("button, a[href]:not(.ps-sub a)");
  for (const box of await targets.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))) {
    expect(box.height).toBeGreaterThanOrEqual(min);
  }
  await page.keyboard.press("Escape");
  await expect(p).toHaveCount(0);
  await expect(opener(page, QT)).toBeFocused();
  if (!wide) {
    await opener(page, QT).click();
    await page.goBack();
    await expect(panel(page)).toHaveCount(0);
    await expect(opener(page, QT)).toBeFocused();
  }

  // Loading: the suggestions held, the sheet draws its skeleton; failed, a neutral line with Try again.
  let release: () => void = () => undefined;
  await page.route("**/api/plan/suggestions**", async (route) => {
    await new Promise<void>((r) => { release = r; });
    await route.fulfill({ status: 500, body: "{}" });
  });
  await opener(page, QT).click();
  await expect(panel(page).locator(".ps-loading .ps-sk")).toHaveCount(3);
  release();
  const error = panel(page).locator(".ps-error");
  await expect(error.getByRole("alert")).toHaveText(/^×\s*Couldn’t load the suggestions\.$/);
  await page.unroute("**/api/plan/suggestions**");
  await error.getByRole("button", { name: "Try again" }).click();
  await expect(panel(page).locator("li.ps-row").first()).toBeVisible();
  await noDanger(page, panel(page));
});

test("AC-6: screenshots at 360, 834 and 1280px, light and dark: no horizontal scroll, contrast 4.5:1, axe clean", { tag: "@at-w390-light" }, async ({ page }, info) => {
  await seed();
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const [width, height] of [[360, 780], [834, 1112], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await page.goto(`/books/plan?year=${Y}`);
      await hydrated(opener(page, String(Y)));
      await expectNoHorizontalScroll(page);
      expect(await contrastFailures(page), `plan ${width}px ${scheme}`).toEqual([]);
      await expectNoAxeViolations(page, AXE, "main");
      await screenshot(page, info, `plan-sheet-page-${width}-${scheme}`);

      for (const target of [QT, String(Y)]) {
        const p = await open(page, target);
        await expectNoHorizontalScroll(page);
        expect(await contrastFailures(page), `sheet ${target} ${width}px ${scheme}`).toEqual([]);
        await expectNoAxeViolations(page, AXE);
        await screenshot(page, info, `plan-sheet-${target === QT ? "quarter" : "year"}-${width}-${scheme}`);
        await page.keyboard.press("Escape");
        await expect(p).toHaveCount(0);
      }
    }
  }
});

test("AC-6: the empty state is a panel with one action", async ({ page }) => {
  await seed();
  await page.route("**/api/plan/suggestions**", (route) => route.fulfill({ json: { suggestions: [] } }));
  await page.goto(`/books/plan?year=${THIS}`);
  await hydrated(opener(page, QT));
  await opener(page, QT).click();
  const empty = panel(page).locator(".ps-empty");
  await expect(empty.locator(".ps-empty-line")).toHaveText(`Nothing to suggest for ${QT_NAME}.`);
  await expect(empty.getByRole("link", { name: "Open the Library" })).toHaveAttribute("href", "/books/list");
  // Task 5.38 (TASK-223, AC-4): the line names authors you've read among where suggestions come from.
  await expect(empty.locator(".ps-empty-sub")).toHaveText(
    "Suggestions come from what you follow as Reading, authors you’ve read, On deck, releases and your to-read list.",
  );
});

// --- Task 5.38, 2 of 2 (TASK-223; F-65, D-220): From authors you've read ----------------------------------------------
test("5.38 AC-1, AC-2, AC-6: From authors you've read lists the next book of an unfollowed author read last year, with its reason, after From authors you're reading; Put in places it", async ({ page }) => {
  await seed();
  const p = await open(page);
  const read = group(p, "from_read_author");
  // An h3 like every group's, after From authors you're reading in the page's order.
  await expect(read.getByRole("heading", { level: 3, name: "From authors you’ve read" })).toBeVisible();
  const order = await p.locator("section.ps-group").evaluateAll((els) => els.map((el) => el.getAttribute("data-reason")));
  expect(order.indexOf("from_author")).toBeGreaterThanOrEqual(0);
  expect(order.indexOf("from_read_author")).toBeGreaterThan(order.indexOf("from_author"));
  // Book 2 of her series, not book 3; and it is in no other group.
  await expect(row(read, "ra-2")).toBeVisible();
  await expect(row(p, "ra-3")).toHaveCount(0);
  await expect(row(p, "ra-2")).toHaveCount(1);
  // The reason line: one book read, her name, the year of that read. The year is the fixture's, one before today's.
  const year = Number(today().slice(0, 4)) - 1;
  await expect(row(read, "ra-2").locator(".ps-why")).toHaveText(`You've read 1 by Sheet Read Author · last in ${year}`);
  // The followed author's group still lists only her own book.
  await expect(row(group(p, "from_author"), "af-1")).toBeVisible();
  await expect(row(group(p, "from_author"), "ra-2")).toHaveCount(0);

  // The floor: a real button named for its book, 44px on a phone; nothing resolves to --danger.
  const put = row(read, "ra-2").getByRole("button", { name: /^Put in/ });
  await expect(put).toHaveAccessibleName(new RegExp(`^Put in Q${NOW_Q}\\s*:\\s*Sheet Readlately 2$`));
  if (page.viewportSize()!.width < 768) expect((await put.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await noDanger(page, read);
  await expectNoAxeViolations(page, AXE);

  // Put in Q… places it in the quarter you're in.
  await put.click();
  await expect(row(read, "ra-2").locator(".ps-done")).toHaveText(new RegExp(`^✓ In Q${NOW_Q} ·`));
  expect((await planOf("ra-2")).map(([period]) => period)).toEqual([QT]);
});

// --- Task 5.9b, 1 of 3 (TASK-140; F-38, D-134): the plan screens link a book's names ---------------------------------
// The open quarter's rows, the planning sheet's rows and the picker's header draw their place line through BookPlace,
// as the Library does (5.9): the author, universe and series each a link to their page, the series named by itself.

/** Sheet Saga 3 (suggested in the quarter you're in) and Sheet Moving 2 (planned in Q3) get an author and a universe; af-1 stays a standalone. */
async function placeNames() {
  await withSql(async (sql) => {
    await sql`INSERT INTO book_universes (id, name) VALUES (${id("un")}, 'Sheet Universe')`;
    await sql`UPDATE books SET author_id = ${id("af")}, universe_id = ${id("un")} WHERE id IN (${id("s-3")}, ${id("m-2")})`;
  });
}
const AUTHOR = ["Sheet Followed Author", `/books/authors/${id("af")}`];
const UNIVERSE = ["Sheet Universe", `/books/universes/${id("un")}`];
const hrefsOf = (line: Locator) =>
  line.getByRole("link").evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute("href")]));
async function expectTargets24(line: Locator) {
  for (const link of await line.getByRole("link").all()) {
    expect((await link.boundingBox())!.height, "each place link is 24px or more").toBeGreaterThanOrEqual(24);
  }
}

test("5.9b AC-1, AC-2, AC-3: the planning sheet's rows link the author, universe and series; a standalone has the author link alone", async ({ page }) => {
  await seed();
  await placeNames();
  const p = await open(page);
  const saga = row(p, "s-3").locator(".ps-sub");
  await expect(saga).toHaveText("Sheet Followed Author · Sheet Universe · Sheet Saga #3");
  expect(await hrefsOf(saga)).toEqual([AUTHOR, UNIVERSE, ["Sheet Saga", `/books/series/${id("s")}`]]);
  // The series link is named by the series alone.
  await expect(saga.getByRole("link", { name: "Sheet Saga", exact: true })).toBeVisible();
  const alone = row(p, "af-1").locator(".ps-sub");
  await expect(alone).toHaveText("Sheet Followed Author");
  expect(await hrefsOf(alone)).toEqual([AUTHOR]);
  await expectTargets24(saga);
  await expectTargets24(alone);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
});

test("5.9b AC-4: a place link on a suggestion row opens its page and places nothing", async ({ page }) => {
  await seed();
  await placeNames();
  const p = await open(page);
  await row(p, "s-3").locator(".ps-sub").getByRole("link", { name: "Sheet Saga", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/books/series/${id("s")}$`));
  expect(await planOf("s-3"), "the tap opened the series and wrote no plan row").toEqual([]);
});

test("5.9b AC-1, AC-2, AC-4: the open quarter's rows and the picker's header link the names, and Move still opens the picker", async ({ page }) => {
  await seed();
  await placeNames();
  await page.goto(`/books/plan?year=${Y}`);
  await hydrated(opener(page, String(Y)));
  await page.locator(`button.plan-sum[data-period="${q(3)}"]`).click();
  const line = page.locator(`.plan-row[data-book="${id("m-2")}"] .row-sub`);
  await expect(line).toHaveText("Sheet Followed Author · Sheet Universe · Sheet Moving #2");
  const links = [AUTHOR, UNIVERSE, ["Sheet Moving", `/books/series/${id("m")}`]];
  expect(await hrefsOf(line)).toEqual(links);
  await expectTargets24(line);
  // Move is its own control: it opens the picker, whose header carries the same links.
  await page.getByRole("button", { name: "Move Sheet Moving 2" }).click();
  const by = page.locator(".pp-by");
  await expect(by).toContainText("Sheet Moving #2");
  expect(await hrefsOf(by)).toEqual(links);
  await expectTargets24(by);
  await expectNoAxeViolations(page, AXE);
  await page.keyboard.press("Escape");
  // A row link opens the series page, not the picker.
  await line.getByRole("link", { name: "Sheet Moving", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/books/series/${id("m")}$`));
});

test("5.9b AC-5: the linked place lines at 360 and 1280px, light and dark: no horizontal scroll, contrast 4.5:1, axe clean, screenshots", { tag: "@at-w390-light" }, async ({ page }, info) => {
  await seed();
  await placeNames();
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const [width, height] of [[360, 780], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await page.goto(`/books/plan?year=${Y}`);
      await hydrated(opener(page, String(Y)));
      await page.locator(`button.plan-sum[data-period="${q(3)}"]`).click();
      await expect(page.locator(`.plan-row[data-book="${id("m-2")}"] .row-sub a`)).toHaveCount(3);
      await expectNoHorizontalScroll(page);
      expect(await contrastFailures(page), `plan rows ${width}px ${scheme}`).toEqual([]);
      await expectNoAxeViolations(page, AXE, "main");
      await screenshot(page, info, `5.9b-plan-rows-${width}-${scheme}`);

      const sheet = await open(page, QT);
      await expect(row(sheet, "s-3").locator(".ps-sub a")).toHaveCount(3);
      await expectNoHorizontalScroll(page);
      expect(await contrastFailures(page), `plan sheet ${width}px ${scheme}`).toEqual([]);
      await expectNoAxeViolations(page, AXE);
      await screenshot(page, info, `5.9b-plan-sheet-links-${width}-${scheme}`);
      await page.keyboard.press("Escape");
      await expect(sheet).toHaveCount(0);
    }
  }
});

// --- Task 2.10c, 2 of 2 (TASK-155; F-65): the sheet's search --------------------------------------------------------
// The field is the sheet's first control; two letters and a pause list your books by title or author that can go in
// the target (GET /api/plan/search), in place of the groups, each placed as a suggestion is. Books titled *Qv…*
// (letters no other fixture uses) are added beside the Check's fixture: a To-read book with a place line, a read book
// and an Unlisted book, all matching the same two letters.

const QV = "Qv";
async function searchBooks() {
  await withSql(async (sql) => {
    await sql`INSERT INTO authors (id, name) VALUES (${id("sr-au")}, 'Sheet Search Author')`;
    await sql`INSERT INTO books (id, title, author_id, word_count, word_count_source) VALUES
      (${id("sr-to")}, 'Qv Search Target', ${id("sr-au")}, 40000, 'stated'),
      (${id("sr-rd")}, 'Qv Search Read', ${id("sr-au")}, NULL, NULL),
      (${id("sr-ul")}, 'Qv Search Unlisted', ${id("sr-au")}, NULL, NULL)`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES
      (${E2E_USER}, ${id("sr-to")}, 'to_read'), (${E2E_USER}, ${id("sr-ul")}, 'unlisted')`;
    await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
      VALUES (${E2E_USER}, ${id("sr-rd")}, 'read', '2026-03-01', 'exact')`;
  });
}
const field = (p: Locator) => p.getByRole("searchbox", { name: "Title or author" });
const matchesOf = (p: Locator) => p.locator("section.ps-matches");

test("Check, AC-1 (search): two letters list the book with its place line, and a read book tagged Reread (5.26); a placement in the year writes one row and Undo removes it", async ({ page }) => {
  await seed();
  await searchBooks();
  // The year's sheet: no quarter of next year takes a book until it opens (task 5.34, D-210).
  const p = await open(page, String(Y));
  await field(p).fill(QV);
  const matches = matchesOf(p);
  await expect(row(matches, "sr-to")).toBeVisible();
  await expect(row(matches, "sr-to").locator(".ps-sub")).toHaveText("Sheet Search Author");
  await expect(row(matches, "sr-to").locator(".ps-why")).toHaveText("Someday");
  // A read book is listed since task 5.26 (amending D-189): placing it plans a reread, so it says so.
  await expect(row(matches, "sr-rd").locator(".ps-tag")).toHaveText("Reread");
  await expect(row(matches, "sr-to").locator(".ps-tag")).toHaveCount(0);
  // The matches stand in place of the groups.
  await expect(p.locator("section.ps-group")).toHaveCount(0);

  expect(await planOf("sr-to")).toEqual([]);
  await row(matches, "sr-to").locator(`button.ps-chip[data-to="${Y}"]`).click();
  await expect(row(matches, "sr-to").locator(".ps-done")).toHaveText(new RegExp(`^✓ In ${Y} · Undo`));
  expect(await planOf("sr-to")).toEqual([[String(Y), null]]);
  await row(matches, "sr-to").locator(".ps-done").getByRole("button", { name: /^Undo/ }).click();
  await expect(row(matches, "sr-to").locator(`button.ps-chip[data-to="${Y}"]`)).toBeVisible();
  expect(await planOf("sr-to")).toEqual([]);
});

test("AC-2: the field is the first control, focused only when moved to; it filters as you type; Esc clears it and the groups come back", async ({ page }) => {
  await seed();
  await searchBooks();
  const p = await open(page);
  // The sheet's focus rule is unchanged: the heading has focus at open, and Tab moves to the field first.
  await expect(p.getByRole("heading", { name: `Plan ${QT_NAME}` })).toBeFocused();
  await expect(field(p)).not.toBeFocused();
  await page.keyboard.press("Tab");
  await expect(field(p)).toBeFocused();

  // Typing filters with no Enter.
  await page.keyboard.type(QV);
  await expect(row(matchesOf(p), "sr-to")).toBeVisible();
  await expect(p.locator("section.ps-group")).toHaveCount(0);

  // Esc with text clears the field and the sheet stays open, the groups back.
  await page.keyboard.press("Escape");
  await expect(field(p)).toHaveValue("");
  await expect(p).toBeVisible();
  await expect(matchesOf(p)).toHaveCount(0);
  await expect(group(p, "next_in_series")).toBeVisible();

  // An emptied field shows the groups too.
  await field(p).fill(QV);
  await expect(matchesOf(p)).toBeVisible();
  await field(p).fill("");
  await expect(matchesOf(p)).toHaveCount(0);
  await expect(group(p, "next_in_series")).toBeVisible();

  // Esc in the empty field reaches the sheet, which closes.
  await field(p).focus();
  await page.keyboard.press("Escape");
  await expect(p).toHaveCount(0);
});

test("AC-3: a match that is Unlisted is placed with its to_read in one write, and Undo puts back unlisted and takes the row out", async ({ page }) => {
  await seed();
  await searchBooks();
  // The year's sheet, as above: no quarter of next year is open yet (task 5.34).
  const p = await open(page, String(Y));
  await field(p).fill(QV);
  const hit = row(matchesOf(p), "sr-ul");
  await expect(hit.locator(".ps-tag")).toHaveText("Unlisted");
  await hit.locator(`button.ps-chip[data-to="${Y}"]`).click();
  await expect(hit.locator(".ps-done")).toBeVisible();
  expect(await statusOf("sr-ul")).toBe("to_read");
  expect((await planOf("sr-ul")).map(([period]) => period)).toEqual([String(Y)]);
  await hit.locator(".ps-done").getByRole("button", { name: /^Undo/ }).click();
  await expect(hit.locator(`button.ps-chip[data-to="${Y}"]`)).toBeVisible();
  expect(await statusOf("sr-ul")).toBe("unlisted");
  expect(await planOf("sr-ul")).toEqual([]);
});

test("AC-4: a search with no match says so in one line and keeps the groups below", async ({ page }) => {
  await seed();
  const p = await open(page);
  await field(p).fill("Qvzzq");
  await expect(p.locator(".ps-search-line")).toHaveText("Nothing on your list matches “Qvzzq”.");
  await expect(p.locator(".ps-search-line p")).toHaveCount(1);
  await expect(matchesOf(p)).toHaveCount(0);
  await expect(group(p, "next_in_series")).toBeVisible();
  await expect(row(p, "s-3")).toBeVisible();
});

test("AC-5: the search at every width, light and dark: a labelled field, named 44px controls on the phone, contrast, axe, screenshots", { tag: "@at-w390-light" }, async ({ page }, info) => {
  test.setTimeout(120_000); // six widths, two themes: past 30 s on next dev
  await seed();
  await searchBooks();
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      const p = await open(page);
      await expect(field(p)).toHaveAccessibleName("Title or author");
      expect((await field(p).boundingBox())!.height, "the field is 44px tall").toBeGreaterThanOrEqual(44);
      await field(p).fill(QV);
      const matches = matchesOf(p);
      await expect(row(matches, "sr-to")).toBeVisible();
      const min = width < 768 ? 44 : 24;
      const buttons = await matches.locator("button").evaluateAll((els) =>
        els.map((el) => ({ name: (el.textContent ?? "").trim(), height: el.getBoundingClientRect().height })));
      expect(buttons.length).toBeGreaterThan(0);
      for (const b of buttons) {
        expect(b.name.length, "every match control has a name").toBeGreaterThan(0);
        expect(b.height, `${b.name} at ${width}px`).toBeGreaterThanOrEqual(min);
      }
      await expectNoHorizontalScroll(page);
      expect(await contrastFailures(page), `search ${width}px ${scheme}`).toEqual([]);
      await expectNoAxeViolations(page, AXE);
      await screenshot(page, info, `plan-sheet-search-${width}-${scheme}`);
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
      await expect(p).toHaveCount(0);
    }
  }
});

// --- Task 5.38c, 2 of 2 (TASK-226; F-65, D-220): Recommended, or by reason -----------------------------------------
// The sheet opens with a switch, *View*: *Recommended*, one ranked section of what you follow, authors you've read
// lately and On deck (TASK-225's order), then today's other headings; or *By reason*, today's headings. The choice is
// kept in reading_settings.plan_view, so the sheet opens on it after a reload. The fixture is the roadmap Check's, its
// days counted back from today so it holds on any day: series S followed Reading, last read 10 days ago; author A, not
// followed, last read 100 days ago (inside the default 3 years); To read book D put On deck yesterday; and a To read
// book coming out today, which only *Coming out* lists.

const RANKED_AGO = { s: 10, a: 100 };
/** The year of the day `days` before today: A's reason line names it. */
const yearAgo = (days: number) => new Date(Date.parse(`${today()}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 4);

async function seedRanked() {
  await clean();
  await withSql(async (sql) => {
    const book = (key: string, title: string, x: { series?: string; position?: number; author?: string } = {}) =>
      sql`INSERT INTO books (id, title, author_id, series_id, series_position)
        VALUES (${id(key)}, ${title}, ${x.author ? id(x.author) : null}, ${x.series ? id(x.series) : null}, ${x.position ?? null})`;
    const toRead = (key: string) => sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${id(key)}, 'to_read')`;
    const read = (key: string, ago: number) => sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
      VALUES (${E2E_USER}, ${id(key)}, 'read', (${today()}::date - ${ago}::int), 'exact')`;

    await sql`INSERT INTO book_series (id, name) VALUES (${id("rs")}, 'Sheet Ranked Saga')`;
    await book("rs-1", "Sheet Ranked Saga 1", { series: "rs", position: 1 });
    await book("rs-2", "Sheet Ranked Saga 2", { series: "rs", position: 2 });
    await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${E2E_USER}, ${id("rs")}, 'reading')`;
    await read("rs-1", RANKED_AGO.s); await toRead("rs-2");

    await sql`INSERT INTO authors (id, name) VALUES (${id("rau")}, 'Sheet Ranked Author')`;
    await book("ra-1", "Sheet Ranked Author One", { author: "rau" });
    await book("ra-2", "Sheet Ranked Author Two", { author: "rau" });
    await read("ra-1", RANKED_AGO.a); await toRead("ra-2");

    await book("rd", "Sheet Ranked Deck"); await toRead("rd");
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, added_at) VALUES (${E2E_USER}, ${id("rd")}, 'on_deck',
      (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = 'on_deck'),
      now() - interval '1 day')`;

    await book("rrel", "Sheet Ranked Release"); await toRead("rrel");
    await sql`INSERT INTO releases (book_id, release_date) VALUES (${id("rrel")}, ${today()})`;
  });
}
const RANKED_IDS = ["rd", "rs-2", "ra-2"];

/** Opens the sheet on the quarter you're in, on `view`, with the fixture's books loaded. */
async function openRanked(page: Page, view: "recommended" | "by_reason" = "recommended") {
  await setView(view);
  const p = await open(page);
  await expect(p.getByRole("radiogroup", { name: "View" })).toBeVisible();
  return p;
}
/** The *Recommended* section's books, every one (*More* opened if it is there). */
async function rankedBooks(p: Locator) {
  const ranked = group(p, "recommended");
  const more = ranked.getByRole("button", { name: /^More/ });
  if (await more.count()) await more.click();
  return ranked.locator("li.ps-row").evaluateAll((els) => els.map((el) => el.getAttribute("data-book")));
}

test.describe("5.38c: Recommended, or by reason", () => {
  test.beforeEach(async () => { await seedRanked(); });
  // The rest of the file reads By reason (setPace).
  test.afterEach(async () => { await setView("by_reason"); });

  test("Check, AC-2: Recommended lists D, then S's next book, then A's book, each once with its reason line; Coming out stays its own heading below", async ({ page }) => {
    const p = await openRanked(page);
    const ranked = group(p, "recommended");
    await expect(ranked.getByRole("heading", { level: 3, name: "Recommended" })).toBeVisible();
    await expect(p.getByRole("radio", { name: "Recommended" })).toBeChecked();
    // In that order (the E2E user's other books may rank among them), each once on the sheet.
    const ours = RANKED_IDS.map(id);
    expect((await rankedBooks(p)).filter((b) => ours.includes(b!))).toEqual(ours);
    for (const key of RANKED_IDS) await expect(row(p, key)).toHaveCount(1);
    await expect(row(ranked, "rd").locator(".ps-why")).toHaveText("On deck");
    await expect(row(ranked, "rs-2").locator(".ps-why")).toHaveText("Next in Sheet Ranked Saga · you've read 1 of 2");
    await expect(row(ranked, "ra-2").locator(".ps-why"))
      .toHaveText(`You've read 1 by Sheet Ranked Author · last in ${yearAgo(RANKED_AGO.a)}`);
    // Coming out: its own heading, after Recommended, holding the release.
    const coming = group(p, "coming_out");
    await expect(coming.getByRole("heading", { level: 3, name: "Coming out in this period" })).toBeVisible();
    await expect(row(coming, "rrel")).toBeVisible();
    const order = await p.locator("section.ps-group").evaluateAll((els) => els.map((el) => el.getAttribute("data-reason")));
    expect(order[0]).toBe("recommended");
    expect(order.indexOf("coming_out")).toBeGreaterThan(0);
    // The ranked sources have no headings of their own in this view.
    for (const reason of ["next_in_series", "next_on_shelf", "from_author", "from_read_author", "on_deck"]) {
      await expect(group(p, reason)).toHaveCount(0);
    }
  });

  for (const at of ["w390-light", "w1280-light"]) {
    test(`Check, AC-1, AC-3 (${at}): the switch is a labelled group of two that works by keyboard; By reason lists them under today's headings and the sheet opens on it after a reload; nothing red, axe clean`, { tag: `@at-${at}` }, async ({ page }) => {
      let p = await openRanked(page);
      const view = p.getByRole("radiogroup", { name: "View" });
      await expect(view.getByRole("radio")).toHaveCount(2);
      const recommended = view.getByRole("radio", { name: "Recommended" });
      const byReason = view.getByRole("radio", { name: "By reason" });
      await expect(recommended).toBeChecked();
      await noDanger(page, p);
      await expectNoAxeViolations(page, AXE);

      // Focus the group (its checked radio), then the arrow key moves the choice.
      await recommended.focus();
      await page.keyboard.press("ArrowRight");
      await expect(byReason).toBeChecked();
      await expect(byReason).toBeFocused();
      await expect(group(p, "recommended")).toHaveCount(0);
      await expect(row(group(p, "on_deck"), "rd")).toBeVisible();
      await expect(row(group(p, "next_in_series"), "rs-2")).toBeVisible();
      await expect(row(group(p, "from_read_author"), "ra-2")).toBeVisible();
      await expect(row(group(p, "coming_out"), "rrel")).toBeVisible();
      await expect.poll(planView).toBe("by_reason");
      await noDanger(page, p);
      await expectNoAxeViolations(page, AXE);

      // After a reload the sheet opens on By reason.
      await page.reload();
      p = await open(page);
      await expect(p.getByRole("radio", { name: "By reason" })).toBeChecked();
      await expect(row(group(p, "next_in_series"), "rs-2")).toBeVisible();
      await expect(group(p, "recommended")).toHaveCount(0);

      // And back by keyboard.
      await p.getByRole("radio", { name: "By reason" }).focus();
      await page.keyboard.press("ArrowLeft");
      await expect(p.getByRole("radio", { name: "Recommended" })).toBeChecked();
      await expect(row(group(p, "recommended"), "rd")).toBeVisible();
      await expect.poll(planView).toBe("recommended");
    });
  }

  test("AC-6: the switch and Recommended at every width, light and dark: a labelled radio group, 44px options on a phone, an h3, Put in named for its book, contrast, nothing red, axe, screenshots", { tag: "@at-w390-light" }, async ({ page }, info) => {
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]]) {
        await page.setViewportSize({ width, height });
        const p = await openRanked(page);
        const view = p.getByRole("radiogroup", { name: "View" });
        await expect(view.getByRole("radio")).toHaveCount(2);
        await expect(p.locator(".ps-view-label")).toBeVisible();
        const min = width < 768 ? 44 : 24;
        for (const box of await view.locator("label.opt").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))) {
          expect(box, `a View option at ${width}px`).toBeGreaterThanOrEqual(min);
        }
        const ranked = group(p, "recommended");
        await expect(ranked.getByRole("heading", { level: 3, name: "Recommended" })).toBeVisible();
        // Every Put in on the ranked rows names its book (an On deck row's verb is Move here, also named for it).
        const puts = (await ranked.locator("li.ps-row").evaluateAll((els) => els.map((el) => ({
          title: el.querySelector(".ps-title")?.textContent ?? "",
          name: [...el.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Put in"))?.textContent ?? "",
        })))).filter((r) => r.name !== "");
        expect(puts.length).toBeGreaterThanOrEqual(2);
        await expect(row(ranked, "rd").getByRole("button", { name: /^Move here/ }))
          .toHaveAccessibleName(new RegExp(`^Move here\\s*:\\s*Sheet Ranked Deck to Q${NOW_Q} ${THIS}$`));
        for (const { title, name } of puts) expect(name).toMatch(new RegExp(`^Put in Q${NOW_Q}: ${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`));
        await expectNoHorizontalScroll(page);
        expect(await contrastFailures(page), `recommended ${width}px ${scheme}`).toEqual([]);
        await noDanger(page, p);
        await expectNoAxeViolations(page, AXE);
        await screenshot(page, info, `5.38c-plan-sheet-recommended-${width}-${scheme}`);

        await view.getByRole("radio", { name: "By reason" }).check();
        await expect(group(p, "next_in_series")).toBeVisible();
        expect(await contrastFailures(page), `by reason ${width}px ${scheme}`).toEqual([]);
        await noDanger(page, p);
        await screenshot(page, info, `5.38c-plan-sheet-by-reason-${width}-${scheme}`);
        await page.keyboard.press("Escape");
        await expect(p).toHaveCount(0);
      }
    }
  });
});

// Task 5.51 (TASK-262, D-227 (5)): planning keeps offering what's next in a follow. Placing a *Next in series* book
// lists that series' next book beneath it, and placing that one lists the one after.
/** A followed series of four books, all To read, none planned: *Sheet Book By Book 1…4*. */
const seedBookByBook = () => withSql(async (sql) => {
  await sql`INSERT INTO book_series (id, name) VALUES (${id("bb")}, 'Sheet Book By Book')`;
  for (let i = 1; i <= 4; i++) {
    await sql`INSERT INTO books (id, title, series_id, series_position)
      VALUES (${id(`bb-${i}`)}, ${`Sheet Book By Book ${i}`}, ${id("bb")}, ${i})`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${id(`bb-${i}`)}, 'to_read')`;
  }
  await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${E2E_USER}, ${id("bb")}, 'reading')`;
});
/** `key`'s row listed directly beneath `above`'s, set in (5.51). */
const beneath = (scope: Locator, above: string, key: string) =>
  scope.locator(`li.ps-row[data-book="${id(above)}"] + li.ps-row[data-beneath="true"][data-book="${id(key)}"]`);
const putIn = (scope: Locator, key: string) => row(scope, key).getByRole("button", { name: /^Put in/ }).click();
const undoIn = (scope: Locator, key: string) => row(scope, key).locator(".ps-done").getByRole("button", { name: /^Undo/ });

test("5.51 Check, AC-2, AC-4: placing a Next in series book lists the next beneath it, and that one's the one after; Undo on book 1 takes an unplaced book 2 away and leaves a placed one; announced, focus kept, axe clean", async ({ page }) => {
  await seed();
  await seedBookByBook();
  const p = await open(page);
  const series = group(p, "next_in_series");
  await expect(row(series, "bb-1")).toBeVisible();
  await expect(row(p, "bb-2")).toHaveCount(0);
  // Bad follows are refused.
  expect((await page.request.get(`/api/plan/suggestions?target=${QT}&next=bogus`)).status()).toBe(400);

  // Book 1 placed: book 2 beneath it, its own reason line, named in the live region; focus stays on book 1's Undo.
  await putIn(series, "bb-1");
  await expect(beneath(series, "bb-1", "bb-2")).toBeVisible();
  await expect(row(series, "bb-2").locator(".ps-why")).toHaveText("Next in Sheet Book By Book · you've read 0 of 4");
  await expect(p.locator('p.sr-only[role="status"]')).toHaveText("Next: Sheet Book By Book 2, Next in Sheet Book By Book · you've read 0 of 4");
  await expect(undoIn(series, "bb-1")).toBeFocused();
  await expect(row(p, "bb-3")).toHaveCount(0);

  // AC-2: Undo on book 1 takes the unplaced book 2 away.
  await undoIn(series, "bb-1").click();
  await expect(row(series, "bb-1").getByRole("button", { name: /^Put in/ })).toBeVisible();
  await expect(row(p, "bb-2")).toHaveCount(0);
  expect(await planOf("bb-1")).toEqual([]);

  // Book 1 again, then book 2: book 3 beneath book 2.
  await putIn(series, "bb-1");
  await expect(beneath(series, "bb-1", "bb-2")).toBeVisible();
  await putIn(series, "bb-2");
  await expect(beneath(series, "bb-2", "bb-3")).toBeVisible();
  await expect(undoIn(series, "bb-2")).toBeFocused();
  await expect(p.locator('p.sr-only[role="status"]')).toHaveText(/^Next: Sheet Book By Book 3, /);
  expect((await planOf("bb-2")).map(([period]) => period)).toEqual([QT]);

  // AC-2: with book 2 placed, Undo on book 1 leaves book 2's row and its placement as they are.
  await undoIn(series, "bb-1").click();
  await expect(row(series, "bb-1").getByRole("button", { name: /^Put in/ })).toBeVisible();
  await expect(row(series, "bb-2").locator(".ps-done")).toHaveText(new RegExp(`^✓ In Q${NOW_Q} ·`));
  await expect(row(series, "bb-3")).toBeVisible();
  expect((await planOf("bb-2")).map(([period]) => period)).toEqual([QT]);

  // Book 1 placed once more: book 2's placed row, and book 3 beneath it, stay once the next is asked for.
  const asked = page.waitForResponse((r) => r.url().includes("/api/plan/suggestions") && r.url().includes("next="));
  await putIn(series, "bb-1");
  await asked;
  await expect(beneath(series, "bb-1", "bb-2")).toBeVisible();
  await expect(row(series, "bb-2").locator(".ps-done")).toHaveText(new RegExp(`^✓ In Q${NOW_Q} ·`));
  await expect(beneath(series, "bb-2", "bb-3")).toBeVisible();

  await noDanger(page, p);
  await expectNoAxeViolations(page, AXE);
});

test("5.51 Check: at 1280px the side rail lists the next beneath a placed Next in series book, and the one after; axe clean", { tag: "@at-w1280-light" }, async ({ page }) => {
  await seed();
  await seedBookByBook();
  const p = await open(page);
  await expect(page.locator("aside.plan-side")).toBeVisible();
  const series = group(p, "next_in_series");
  await putIn(series, "bb-1");
  await expect(beneath(series, "bb-1", "bb-2")).toBeVisible();
  await putIn(series, "bb-2");
  await expect(beneath(series, "bb-2", "bb-3")).toBeVisible();
  // Set in by its rule, inside the rail: no horizontal scroll.
  const [top, under] = await Promise.all([row(series, "bb-1").boundingBox(), row(series, "bb-2").boundingBox()]);
  expect(under!.x).toBeGreaterThan(top!.x);
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
});

// --- Task 5.58, 3 of 3 (TASK-296; F-65, D-253): the filter controls -------------------------------------------------
// *Filter* opens a panel of five filters with the books each leaves; a genre chosen with nothing typed narrows every
// list and lists *Everything that matches*, the books no group lists. The reads are TASK-295's (test/plan-filters.test.ts
// holds the `npm test` half of the Check); the states, *Clear*, the late answer and *Placed just now* are
// test/plan-filter-controls.test.tsx. This is the browser's half: a real genre, the write and its Undo, and the floor.

const FILTER_GENRE = "E2E Filter Genre";
/**
 * One Unlisted book of a genre that no group lists: Unlisted, so no group of To read books has it (since task 5.59,
 * *Waiting longest* takes the oldest To read books no other group lists), with no copy, no follow and no author, and
 * the genre has a read this year, so only *Everything that matches* has it. Placing it puts it on your list too.
 */
async function seedFilter() {
  await seed();
  await withSql(async (sql) => {
    await sql`INSERT INTO books (id, title) VALUES (${id("flt")}, 'Sheet Filter Book'), (${id("fltr")}, 'Sheet Filter Read')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${id("flt")}, 'unlisted')`;
    await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
      VALUES (${E2E_USER}, ${id("fltr")}, 'read', ${today()}::date, 'exact')`;
    await sql`INSERT INTO book_genres (book_id, genre) VALUES (${id("flt")}, ${FILTER_GENRE}), (${id("fltr")}, ${FILTER_GENRE})`;
  });
}
const filterButton = (p: Locator) => p.getByRole("button", { name: /^Filter/ });
const filterPanel = (p: Locator) => p.locator(".pf-panel");
const genreChip = (p: Locator) => filterPanel(p).locator("fieldset", { hasText: "Genre" }).first().locator("button.chip.dd");

test("5.58 AC-1 (browser): a genre chosen by keyboard with nothing typed lists Everything that matches, placing it writes one reading_plan row with Undo, Clear brings the groups back; axe clean", { tag: ["@at-w390-light", "@at-w1280-light"] }, async ({ page }) => {
  await seedFilter();
  const p = await open(page);
  await expect(group(p, "next_in_series")).toBeVisible();
  await expect(p.locator(".pf-n")).toHaveText("");
  await filterButton(p).click();
  await expect(filterButton(p)).toHaveAttribute("aria-expanded", "true");
  await expect(filterPanel(p).getByRole("group", { name: "Filters" }).or(filterPanel(p))).toBeVisible();

  // By keyboard: ArrowDown opens the menu on a choice, Esc closes the menu alone and keeps focus on the chip; the find
  // field narrows the choices, ArrowDown goes to the first one, Enter chooses it and focus returns to the chip.
  await genreChip(p).focus();
  await page.keyboard.press("ArrowDown");
  await expect(filterPanel(p).locator(".menu .opt:focus")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(filterPanel(p).locator(".menu")).toHaveCount(0);
  await expect(genreChip(p)).toBeFocused();
  await expect(p).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await filterPanel(p).getByRole("searchbox", { name: "Find a genre" }).fill(FILTER_GENRE);
  await page.keyboard.press("ArrowDown");
  await expect(filterPanel(p).locator(".menu .opt:focus")).toContainText(FILTER_GENRE);
  await page.keyboard.press("Enter");
  await expect(filterPanel(p).locator(".menu")).toHaveCount(0);
  await expect(genreChip(p)).toBeFocused();

  // Only the genre's books are anywhere on the sheet: no group, one book under Everything that matches.
  const all = group(p, "everything");
  await expect(all).toBeVisible();
  await expect(all.getByRole("heading", { level: 3 })).toHaveText("Everything that matches 1");
  await expect(all.locator("li.ps-row")).toHaveCount(1);
  await expect(row(all, "flt")).toBeVisible();
  await expect(group(p, "next_in_series")).toHaveCount(0);
  await expect(p.locator("section.ps-group")).toHaveCount(1);
  await expect(p.locator(".pf-force").getByRole("button")).toHaveText([`Take off ${FILTER_GENRE}×`, "Clear the filters"]);
  await expect(p.locator(".pf-n")).toHaveText("1 book matches");

  // A filtered book is placed as any other: one reading_plan row, one Undo.
  await putIn(all, "flt");
  await expect(row(all, "flt").locator(".ps-done")).toHaveText(new RegExp(`^✓ In Q${NOW_Q} ·`));
  expect((await planOf("flt")).map(([period]) => period)).toEqual([QT]);
  await undoIn(all, "flt").click();
  await expect(row(all, "flt").getByRole("button", { name: /^Put in/ })).toBeVisible();
  expect(await planOf("flt")).toEqual([]);

  await noDanger(page, p);
  await expectNoAxeViolations(page, AXE);

  // Clear: the sheet as it opened, and focus on Filter.
  await p.locator(".pf-force").getByRole("button", { name: "Clear the filters" }).click();
  await expect(group(p, "next_in_series")).toBeVisible();
  await expect(all).toHaveCount(0);
  await expect(p.locator(".pf-force")).toHaveCount(0);
  await expect(filterButton(p)).toBeFocused();
  await expect(filterButton(p)).toHaveText("Filter");
});

test("5.58 AC-6: the filters at every width, light and dark: the panel, a menu, a filter in force, nothing matching; named 44px controls on the phone, no sideways scroll, contrast, nothing red, axe, screenshots", { tag: "@at-w390-light" }, async ({ page }, info) => {
  test.setTimeout(180_000); // six widths, four states each, two themes: a contrast walk and an axe run in every one
  await seedFilter();
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      const p = await open(page);
      const min = width < 768 ? 44 : 24;
      const sized = async (scope: Locator, what: string) => {
        const boxes = await scope.evaluateAll((els) => els.map((el) => ({
          name: (el.getAttribute("aria-label") ?? el.textContent ?? "").trim(), height: el.getBoundingClientRect().height,
        })));
        expect(boxes.length, what).toBeGreaterThan(0);
        for (const b of boxes) {
          expect(b.name.length, `${what}: a control has a name`).toBeGreaterThan(0);
          expect(b.height, `${what} ${b.name} at ${width}px`).toBeGreaterThanOrEqual(min);
        }
      };
      const check = async (state: string) => {
        await expectNoHorizontalScroll(page);
        expect(await contrastFailures(page), `${state} ${width}px ${scheme}`).toEqual([]);
        await noDanger(page, p);
        await expectNoAxeViolations(page, AXE);
        // A full-page shot of a page taller than the window captures beyond it, and for that instant Chromium drops the
        // emulated width. At 1024px and up, a render in that instant redraws the rail as the sheet and back, and the
        // filter in force is gone. So the window holds the whole page for the shot: the rail's height follows the
        // window's, so it is made tall enough for all of the rail at once. The width never moves.
        const tall = width < 1024 ? height : 4000;
        await page.setViewportSize({ width, height: tall });
        if (width >= 1024) expect(await page.evaluate(() => document.documentElement.scrollHeight), `${state} ${width}px: the shot's window holds the page`).toBeLessThanOrEqual(tall);
        await screenshot(page, info, `5.58-plan-sheet-${state}-${width}-${scheme}`);
        await page.setViewportSize({ width, height });
      };

      // The panel, then the Genre menu open inside it.
      await filterButton(p).click();
      await expect(filterButton(p)).toHaveAccessibleName(/^Filter/);
      // The counts are read when it opens: the choices are drawn once they are in.
      await expect(filterPanel(p).getByRole("button", { name: /^Short/ })).toBeVisible();
      await sized(p.locator(".pf-row button"), "Filter");
      await sized(filterPanel(p).locator("button"), "the panel");
      await check("panel");
      await genreChip(p).click();
      await expect(genreChip(p)).toHaveAttribute("aria-expanded", "true");
      await expect(filterPanel(p).getByRole("searchbox", { name: "Find a genre" })).toBeVisible();
      await sized(filterPanel(p).locator(".menu .opt, .menu .find"), "the Genre menu");
      await check("menu");

      // A genre in force: in words, removable, the count announced; *Everything that matches* below the groups.
      await filterPanel(p).getByRole("searchbox", { name: "Find a genre" }).fill(FILTER_GENRE);
      await filterPanel(p).locator(".menu .opt").first().click();
      await expect(p.locator(".pf-n")).toHaveText("1 book matches");
      await sized(p.locator(".pf-force button"), "the filters in force");
      await check("filtered");

      // Nothing matching: named, with *Clear the filters*.
      await filterPanel(p).getByRole("button", { name: /^Audiobook/ }).click();
      await expect(p.locator(".pf-none-line")).toHaveText(`Nothing matches ${FILTER_GENRE} and Audiobook.`);
      await sized(p.locator(".pf-none button"), "nothing matches");
      await check("none");
    }
  }
});

// --- Task 5.60, 2 of 2 (TASK-299; F-65, D-253): the quarter recipe --------------------------------------------------
// The slots by the budget line and the editor in their place. The states, the saves, Undo and the filters each slot
// sets are test/plan-recipe-screen.test.tsx; this is the browser's half: the keyboard, a real write, and the floor.

const recipeBox = (p: Locator) => p.locator(".pr");
const openSlot = (p: Locator, words: string) =>
  p.getByRole("group", { name: "Open slots" }).getByRole("button", { name: new RegExp(`^${words}.*, open: show books that fill it$`) });
const storedRecipe = () => withSql(async (sql) => (await sql<{ kind: string; value: string | null; count: number }[]>`
  SELECT kind, value, count FROM plan_recipe ORDER BY position`).map((r) => [r.kind, r.value, r.count]));

/** Presses `control` by keyboard. */
async function enter(page: Page, control: Locator) {
  await control.focus();
  await page.keyboard.press("Enter");
}

// A `.pf-quiet` button's words are --brand-ink, which is also the fill a plain .btn hovers to.
test("a quiet button keeps its words readable under the mouse, in both themes", { tag: "@floor" }, async ({ page }) => {
  await seed();
  const p = await open(page);
  const make = p.getByRole("button", { name: "Make a recipe" });
  await make.hover();
  expect(await contrastFailures(page)).toEqual([]);
  expect((await computedStyle(make, ["background-color"]))["background-color"]).toBe(await tokenColour(page, "--raise"));
});

test("5.60 AC-1 (browser): a recipe is made and changed by keyboard, an open slot sets the filters, and Esc closes the editor alone; nothing red, axe clean", { tag: ["@at-w390-light", "@at-w1280-light"] }, async ({ page }) => {
  await seed();
  const p = await open(page);
  await expect(recipeBox(p)).toContainText("No recipe yet. Say the mix you want, like one long and two short.");

  await enter(page, p.getByRole("button", { name: "Make a recipe" }));
  const editor = p.getByRole("region", { name: "Change your recipe" });
  await expect(editor.getByRole("heading", { level: 3 })).toBeFocused();
  await enter(page, editor.getByRole("button", { name: "Short", exact: true }));
  await enter(page, editor.getByRole("button", { name: "Increase short" }));
  await enter(page, editor.getByRole("button", { name: "Increase short" }));
  await enter(page, editor.getByRole("button", { name: "A new author", exact: true }));
  // Moved by its menu: the first item of the second row's is Move to top, and focus stays by the row.
  await enter(page, editor.getByRole("button", { name: "Move or remove: A new author" }));
  await expect(page.getByRole("menuitem", { name: "Move to top" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(editor.locator(".pr-word")).toHaveText(["A new author", "Short"]);
  await expect(editor.getByRole("button", { name: "Move or remove: A new author" })).toBeFocused();
  // A slot's count is named with the number it shows, and its buttons' names hold their words (6.86).
  await expect(editor.getByRole("button", { name: "3, edit short", exact: true })).toHaveText("3");
  await expectNoAxeViolations(page, [...AXE, "label-content-name-mismatch"]);
  await enter(page, editor.getByRole("button", { name: "Save recipe" }));
  await expect(editor).toHaveCount(0);
  await expect(p.getByRole("button", { name: "Change recipe" })).toBeFocused();
  expect(await storedRecipe()).toEqual([["new_author", null, 1], ["length", "short", 3]]);

  // An open slot puts its filter in force, and Clear takes it off.
  await enter(page, openSlot(p, "Short"));
  await expect(p.locator(".pf-force").getByRole("button")).toHaveText(["Take off Short×", "Clear the filters"]);
  await expect(row(group(p, "next_in_series"), "s-3")).toBeVisible();
  await enter(page, p.locator(".pf-force").getByRole("button", { name: "Clear the filters" }));
  await expect(p.locator(".pf-force")).toHaveCount(0);

  // Esc closes the editor, never the sheet.
  await enter(page, p.getByRole("button", { name: "Change recipe" }));
  await page.keyboard.press("Escape");
  await expect(editor).toHaveCount(0);
  await expect(p).toBeVisible();
  await expect(p.getByRole("button", { name: "Change recipe" })).toBeFocused();

  // Changed: a slot removed, saved.
  await page.keyboard.press("Enter");
  await enter(page, editor.getByRole("button", { name: "Move or remove: A new author" }));
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(editor.locator(".pr-word")).toHaveText(["Short"]);
  await enter(page, editor.getByRole("button", { name: "Save recipe" }));
  await expect(editor).toHaveCount(0);
  expect(await storedRecipe()).toEqual([["length", "short", 3]]);
  await noDanger(page, p);
  await expectNoAxeViolations(page, AXE);
});

test("5.60 AC-3, AC-5: a book placed from an open slot's list fills it at once and Undo reopens it; A reread lists Read books, A new author replaces it; the mix is complete once", { tag: "@at-w390-light" }, async ({ page }) => {
  await seed();
  await withSql((sql) => sql`INSERT INTO plan_recipe (position, kind, value, count) VALUES
    (1, 'length', 'short', 1), (2, 'reread', NULL, 1), (3, 'new_author', NULL, 1)`);
  const p = await open(page);
  const force = p.locator(".pf-force").getByRole("button");
  const filled = p.getByRole("list", { name: "Filled slots" }).getByRole("listitem");

  await openSlot(p, "Short").click();
  await expect(force).toHaveText(["Take off Short×", "Clear the filters"]);
  const series = group(p, "next_in_series");
  await putIn(series, "s-3");
  await expect(filled).toHaveText(["✓ Short: Sheet Saga 3"]);
  await expect(openSlot(p, "Short")).toHaveCount(0);
  await undoIn(series, "s-3").click();
  await expect(openSlot(p, "Short")).toBeVisible();
  await expect(filled).toHaveCount(0);

  // The two slots 5.58 has no filter for, each in place of the last.
  await openSlot(p, "A reread").click();
  await expect(force).toHaveText(["Take off A reread×", "Clear the filters"]);
  const rest = group(p, "everything").locator("li.ps-row");
  await expect(rest.first()).toBeVisible();
  expect(await rest.filter({ hasNot: page.getByText("Reread", { exact: true }) }).count(), "every book listed is Read").toBe(0);
  await openSlot(p, "A new author").click();
  await expect(force).toHaveText(["Take off A new author×", "Clear the filters"]);
  await expect(row(group(p, "from_author"), "af-1")).toBeVisible();
  await expect(row(p, "s-3")).toHaveCount(0);

  // One slot, filled: said once, in one line.
  await withSql(async (sql) => {
    await sql`DELETE FROM plan_recipe`;
    await sql`INSERT INTO plan_recipe (position, kind, value, count) VALUES (1, 'new_author', NULL, 1)`;
  });
  await putIn(group(p, "from_author"), "af-1");
  await expect(filled).toHaveText(["✓ A new author: Sheet Author Book"]);
  await expect(p.getByText("The mix is complete.")).toHaveCount(1);
  await expect(p.getByRole("group", { name: "Open slots" })).toHaveCount(0);
  await noDanger(page, p);
});

test("5.60 AC-6: the slots and the editor at every width, light and dark: named controls, 44px on the phone, no sideways scroll, contrast, nothing red, axe, screenshots", { tag: "@at-w390-light" }, async ({ page }, info) => {
  test.setTimeout(180_000); // six widths, two states, two themes
  await seed();
  // Twelve slots' worth is not needed: one of each look, with A reread's line in the editor.
  await withSql((sql) => sql`INSERT INTO plan_recipe (position, kind, value, count) VALUES
    (1, 'length', 'long', 1), (2, 'length', 'short', 3), (3, 'reread', NULL, 1), (4, 'owned_audio', NULL, 1)`);
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      const p = await open(page);
      const min = width < 768 ? 44 : 24;
      const check = async (state: string) => {
        const boxes = await recipeBox(p).locator("button").evaluateAll((els) => els.map((el) => ({
          name: (el.getAttribute("aria-label") ?? el.textContent ?? "").trim(),
          height: el.getBoundingClientRect().height, width: el.getBoundingClientRect().width,
        })));
        expect(boxes.length, state).toBeGreaterThan(0);
        for (const b of boxes) {
          expect(b.name.length, `${state}: a control has a name`).toBeGreaterThan(0);
          expect(b.height, `${state} ${b.name} at ${width}px`).toBeGreaterThanOrEqual(min);
          expect(b.width, `${state} ${b.name} at ${width}px`).toBeGreaterThanOrEqual(24);
        }
        await expectNoHorizontalScroll(page);
        expect(await contrastFailures(page), `${state} ${width}px ${scheme}`).toEqual([]);
        await noDanger(page, p);
        await expectNoAxeViolations(page, AXE);
        await recipeBox(p).scrollIntoViewIfNeeded();
        await screenshot(page, info, `5.60-plan-recipe-${state}-${width}-${scheme}`);
      };
      await expect(openSlot(p, "A reread")).toBeVisible();
      // Open is grey and dashed: nothing about it says late or wrong.
      expect(await computedStyle(openSlot(p, "A reread"), ["color", "border-top-color", "border-top-style"])).toEqual({
        color: await tokenColour(page, "--ink-2"), "border-top-color": await tokenColour(page, "--faint-deco"), "border-top-style": "dashed",
      });
      await check("slots");
      await p.getByRole("button", { name: "Change recipe" }).click();
      await expect(p.getByRole("region", { name: "Change your recipe" })).toBeVisible();
      // The genres are read as the editor opens.
      await expect(p.getByRole("button", { name: "A genre…" })).toHaveAttribute("aria-expanded", "false");
      await check("editor");
    }
  }
});

// ── 5.61, part 2 of 2 (TASK-301; F-65, D-253): Draft my quarter on the sheet. The rules, every verb's answer and what is
// said are test/plan-draft.test.ts' and test/plan-draft-screen.test.tsx'; here is the whole flow against the real routes,
// and the draft at every width.

/** The Check's fixture with books a draft can take, each `words` long: ten more and two of its own, in 100k of room. */
async function seedDraft(words = 20_000) {
  await seed();
  await withSql(async (sql) => {
    await sql`UPDATE books SET word_count = ${words} WHERE id IN (${id("s-3")}, ${id("fit-small")})`;
    for (let i = 1; i <= 10; i++) {
      await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${id(`dr${i}`)}, ${`Sheet Draft ${i}`}, ${words}, 'stated')`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${id(`dr${i}`)}, 'to_read')`;
    }
  });
}
const draftBox = (p: Locator) => p.getByRole("region", { name: `Draft for ${QT_NAME}` });
const draftIds = (p: Locator) => p.locator(".pd-row").evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.book!));
/** The quarter's plan rows, in order. */
const quarterRows = () => withSql(async (sql) => (await sql<{ book_id: string }[]>`
  SELECT book_id FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${QT} ORDER BY ordinal`).map((r) => r.book_id));

test("5.61 Check, AC-1 (browser): draft, keep two, Reshuffle, Swap one, Add these, Undo; announced, focus kept, on the rail behind; axe clean", { tag: ["@at-w390-light", "@at-w1280-light"] }, async ({ page }) => {
  await seedDraft();
  const before = await quarterRows();
  const p = await open(page);
  const said = p.locator(".ps-said");
  const pick = (i: number) => p.locator(".pd-row").nth(i);

  await p.getByRole("button", { name: "Draft my quarter" }).click();
  await expect(draftBox(p)).toBeVisible();
  await expect(p.locator(".pd-row")).not.toHaveCount(0);
  await expect(p.locator("section.ps-group")).toHaveCount(0);
  await expect(said).toHaveText(/^A draft\. \d+ books, \d+k\.$/);
  const first = await draftIds(p);
  expect(first.length).toBeGreaterThanOrEqual(4);
  expect(new Set(first).size).toBe(first.length);

  // Two kept, one of them not the first: both stay in their places while another changes.
  for (const i of [0, 2]) {
    await pick(i).getByRole("button", { name: /^Keep / }).click();
    await expect(pick(i).getByRole("button", { name: /^Keep / })).toHaveAttribute("aria-pressed", "true");
  }
  await p.getByRole("button", { name: "Reshuffle" }).click();
  await expect(said).toHaveText(/^Reshuffled\. New: .+ \d+ books, \d+k\.$/);
  const second = await draftIds(p);
  expect([second[0], second[2]]).toEqual([first[0], first[2]]);
  expect(second.some((b) => !first.includes(b))).toBe(true);
  await expect(p.locator('.pd-verbs [aria-pressed="true"]')).toHaveCount(2);

  await pick(1).getByRole("button", { name: /^Swap / }).focus();
  await page.keyboard.press("Enter");
  await expect(said).toHaveText(/ swapped in for .+ \d+ books, \d+k\.$/);
  const third = await draftIds(p);
  expect(second).not.toContain(third[1]);
  expect(third.filter((_, i) => i !== 1)).toEqual(second.filter((_, i) => i !== 1));
  await expect(pick(1).getByRole("button", { name: /^Swap / })).toBeFocused();
  const swappedIn = (await pick(1).locator(".ps-title").textContent())!;
  await noDanger(page, p);
  await expectNoAxeViolations(page, AXE);
  expect(await quarterRows(), "drafting writes nothing").toEqual(before);

  await p.getByRole("button", { name: `Add these ${third.length}` }).click();
  await expect(p.locator(".pd-added")).toContainText(`Added ${third.length} books to Q${NOW_Q}`);
  await expect(page.locator(".toast-region")).toContainText(`Added ${third.length} books to ${QT_NAME}`);
  expect(await quarterRows()).toEqual([...before, ...third]);
  await expect(draftBox(p)).toHaveCount(0);
  // The page behind follows: the budget line, and the quarter's list (the rail folds books this small into one stack).
  await expect(p.locator(".ps-figure")).toContainText(`${kWords(ROOM - 20_000 * third.length)} room`);
  await expect(page.locator(".plan-main").getByText(swappedIn, { exact: true })).toBeAttached();
  await noDanger(page, p);
  await expectNoAxeViolations(page, AXE);

  const undo = p.locator(".pd-added").getByRole("button", { name: /^Undo/ });
  await expect(undo).toBeFocused();
  await undo.click();
  await expect(p.locator(".pd-added")).toHaveCount(0);
  await expect(p.getByRole("button", { name: "Draft my quarter" })).toBeFocused();
  expect(await quarterRows()).toEqual(before);
  await expect(p.locator(".ps-figure")).toContainText("100k room");
  await expect(page.locator(".plan-main").getByText(swappedIn, { exact: true })).toHaveCount(0);
});

test("5.61 AC-4, AC-6: the draft at every width, light and dark: named controls, 44px on the phone, an open slot's line, no sideways scroll, contrast, nothing red, axe, screenshots", { tag: "@at-w390-light" }, async ({ page }, info) => {
  test.setTimeout(120_000); // six widths, two themes
  // Three of these leave 10k. The quarter's filler is long, so one of two long places is filled and the other can't be.
  await seedDraft(30_000);
  await withSql((sql) => sql`INSERT INTO plan_recipe (position, kind, value, count) VALUES (1, 'length', 'short', 1), (2, 'length', 'long', 2)`);
  // Below 1024px the sheet is one tree and from it another, so the draft is made once in each and the page resized under it.
  for (const widths of [[[360, 780], [390, 844], [412, 915], [768, 1024]], [[1024, 768], [1280, 800]]]) {
    await page.setViewportSize({ width: widths[0][0], height: widths[0][1] });
    const p = await open(page);
    await p.getByRole("button", { name: "Draft my quarter" }).click();
    await p.getByRole("button", { name: /^Keep / }).first().click();
    await expect(p.locator(".pd-open")).toHaveText(/^Long stays open\. No long book fits the 10k left\.$/);
    for (const [width, height] of widths) {
      await page.setViewportSize({ width, height });
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        const boxes = await draftBox(p).locator("button").evaluateAll((els) => els.map((el) => ({
          name: (el.textContent ?? "").trim(), height: el.getBoundingClientRect().height, width: el.getBoundingClientRect().width,
        })));
        expect(boxes.length).toBeGreaterThan(3);
        for (const b of boxes) {
          expect(b.name.length, "a control has a name").toBeGreaterThan(0);
          expect(b.height, `${b.name} at ${width}px`).toBeGreaterThanOrEqual(width < 768 ? 44 : 24);
          expect(b.width, `${b.name} at ${width}px`).toBeGreaterThanOrEqual(24);
        }
        await expectNoHorizontalScroll(page);
        expect(await contrastFailures(page), `${width}px ${scheme}`).toEqual([]);
        await noDanger(page, p);
        await expectNoAxeViolations(page, AXE);
        await draftBox(p).scrollIntoViewIfNeeded();
        await screenshot(page, info, `5.61-plan-draft-${width}-${scheme}`);
      }
    }
  }
});

// ── 5.64 (TASK-306; F-65, D-253): Surprise me on the sheet. The draw is test/plan-draft.test.ts', what the card says and
// where focus goes test/surprise-me.test.tsx'; here is the flow by keyboard against the real routes, and the card's looks.

const surpriseBox = (p: Locator) => p.getByRole("region", { name: "Surprise me" });

test("5.64 Check, AC-1 (browser): Surprise me, Another, Put in, Undo, by keyboard; the pick announced; axe clean", { tag: "@at-w390-light" }, async ({ page }) => {
  await seedDraft();
  const before = await quarterRows();
  const p = await open(page);
  const said = p.locator(".ps-said");
  const title = surpriseBox(p).getByRole("heading", { level: 3 });
  const key = async (b: Locator) => {
    await expect(b).not.toHaveAttribute("aria-disabled", "true");
    await b.focus();
    await page.keyboard.press("Enter");
  };

  await key(p.getByRole("button", { name: "Surprise me" }));
  await expect(title).toHaveText(/\S/);
  const first = (await title.textContent())!;
  await expect(said).toContainText(first);
  await expect(said).toContainText("20k words, fits the 100k left");
  // Its cover, its line and its controls, before anything is pressed: the phone's axe pass.
  await noDanger(page, p);
  await expectNoAxeViolations(page, AXE);

  await key(surpriseBox(p).getByRole("button", { name: "Another" }));
  await expect(title).not.toHaveText(first);
  const second = (await title.textContent())!;
  await expect(said).toContainText(second);
  await expect(surpriseBox(p).getByRole("button", { name: "Another" })).toBeFocused();
  expect(await quarterRows(), "drawing writes nothing").toEqual(before);

  await key(surpriseBox(p).getByRole("button", { name: /^Put in/ }));
  const undo = surpriseBox(p).getByRole("button", { name: /^Undo/ });
  await expect(undo).toBeFocused();
  await expect(page.locator(".toast-region")).toContainText(`Put in ${QT_NAME}`);
  await expect(p.locator(".ps-figure")).toContainText("80k room");
  expect(await quarterRows()).toHaveLength(before.length + 1);
  await noDanger(page, p);
  await expectNoAxeViolations(page, AXE);

  await expect(undo).not.toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Enter");
  await expect(surpriseBox(p).getByRole("button", { name: /^Put in/ })).toBeFocused();
  await expect(p.locator(".ps-figure")).toContainText("100k room");
  expect(await quarterRows()).toEqual(before);
});

test("5.64 AC-6: the card at every width, light and dark: a pick and nothing fitting, named controls, 44px on the phone, no sideways scroll, contrast, nothing red, axe, screenshots", { tag: "@at-w390-light" }, async ({ page }, info) => {
  test.setTimeout(180_000); // six widths, two themes, two states
  await seedDraft();
  // Below 1024px the sheet is one tree and from it another, so the card is opened once in each and the page resized under it.
  for (const state of ["pick", "none"] as const) {
    for (const widths of [[[360, 780], [390, 844], [412, 915], [768, 1024]], [[1024, 768], [1280, 800]]]) {
      await page.setViewportSize({ width: widths[0][0], height: widths[0][1] });
      const p = await open(page);
      if (state === "none") {
        // Every long book there is is past the 100k of room.
        await filterButton(p).click();
        await filterPanel(p).getByRole("button", { name: /^Long/ }).click();
        await filterButton(p).click();
      }
      await p.getByRole("button", { name: "Surprise me" }).click();
      const card = surpriseBox(p);
      await expect(card.getByRole("heading", { level: 3 })).toHaveText(state === "none" ? "Nothing fits." : /Sheet /);
      if (state === "none") await expect(card.getByRole("button", { name: "Take off Long" })).toBeVisible();
      for (const [width, height] of widths) {
        await page.setViewportSize({ width, height });
        for (const scheme of ["light", "dark"] as const) {
          await page.emulateMedia({ colorScheme: scheme });
          const boxes = await card.locator("button").evaluateAll((els) => els.map((el) => ({
            name: (el.textContent ?? "").trim(), height: el.getBoundingClientRect().height, width: el.getBoundingClientRect().width,
          })));
          expect(boxes.length).toBeGreaterThan(1);
          for (const b of boxes) {
            expect(b.name.length, "a control has a name").toBeGreaterThan(0);
            expect(b.height, `${b.name} at ${width}px`).toBeGreaterThanOrEqual(width < 768 ? 44 : 24);
            expect(b.width, `${b.name} at ${width}px`).toBeGreaterThanOrEqual(24);
          }
          await expectNoHorizontalScroll(page);
          expect(await contrastFailures(page), `${state} ${width}px ${scheme}`).toEqual([]);
          await noDanger(page, p);
          await expectNoAxeViolations(page, AXE);
          await card.scrollIntoViewIfNeeded();
          await screenshot(page, info, `5.64-surprise-${state}-${width}-${scheme}`);
        }
      }
    }
  }
});
