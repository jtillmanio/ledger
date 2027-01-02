// @area: books
// Task 5.15, part 5 of 5 (TASK-111, F-66, D-105): the parked review in a real browser, on the TEST database.
// Task 8.8 (TASK-200, D-182) adds films and shows at the end: the *Watch* group, *Park* and the watch rollup line.
// `/parked` lists every parked book, the one parked longest first, each with its age; *Plan…* opens 2.3's
// picker and a quarter puts the book at its end and off the review, its Undo back to Parked with no plan
// row; a book parked mid-read offers *Pick it back up* in its place, which puts it back in In flight with
// its start; *Unlisted* writes `unlisted` and its Undo puts back `parked`; *Keep parked* folds the row and
// writes nothing. When the review is due (a monthly cadence, the last review 40 days back) the books
// dashboard's rollup slot reads *Review N parked →* and the Inbox's first row is *Parked review*; *Done
// reviewing* takes both away, and when it isn't due neither shows. Nothing on the dashboard or the review
// resolves to --danger, and the review meets the UX floor (AC-6) at every `ui.viewports` width. The books
// are made here, under ids the rest of the suite doesn't use, and the settings row is put back as found
// after the last test; the browser suite runs one file at a time, so no other spec sees them.
import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import ParkedError from "../../src/app/parked/error";
import ParkedLoading from "../../src/app/parked/loading";
import { addMonths } from "../../src/lib/parked";
import { testSql, type TestSql } from "../db";
import {
  contrastFailures, expectNoAxeViolations, expectNoDanger, expectNoHorizontalScroll, hydrated, screenshot, tokenColour,
} from "./helpers";

// Every test here writes, or sets its own viewport and theme: once, in w390-light.
const ONCE = { tag: "@at-w390-light" };
const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria",
  "target-size", "heading-order",
];
/** `ui.viewports` in .claude/kit.json: the review is shot at each. */
const VIEWPORTS = [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]] as const;

/** Today in Eastern (D-67), as the app reads it, and days before it. */
const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" })
  .format(new Date());
const daysAgo = (n: number) => {
  const [y, m, d] = DAY.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10);
};

const P = "e2e-pr-";
const OLD = { id: `${P}old`, title: "E2E Pr Oldest", parkedOn: addMonths(DAY, -4), age: "Parked 4 months" };
const MID = { id: `${P}mid`, title: "E2E Pr Midread", parkedOn: addMonths(DAY, -3), age: "Parked 3 months", started: addMonths(DAY, -5) };
const NEW = { id: `${P}new`, title: "E2E Pr Newest", parkedOn: daysAgo(14), age: "Parked 2 weeks" };
const PARKED = [OLD, MID, NEW];
/** Planned first in the quarter *Plan…* targets, so the planned book's place is visibly its end. */
const FILLER = { id: `${P}filler`, title: "E2E Pr Filler" };
// The quarter you're in: since task 5.34 (D-210) a later quarter takes no book until it opens.
const YEAR = Number(DAY.slice(0, 4));
const Q = Math.floor((Number(DAY.slice(5, 7)) - 1) / 3) + 1;
const QUARTER = `${YEAR}-Q${Q}`;

async function db<T>(fn: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

/** The settings row as the suite found it, put back after the last test. */
let settingsBefore: { parked_review: string; parked_reviewed_on: string | null } | null = null;

// Task 5.9b, 2 of 3 (TASK-141): NEW is in a series, by an author, in a universe; MID is by the same author alone. OLD keeps no
// place line: the loading skeleton is drawn for a row without one.
const PL = { au: `${P}au`, un: `${P}un`, se: `${P}se` };

const clean = () => db(async (sql) => {
  await sql`DELETE FROM books WHERE id LIKE ${P + "%"}`;
  await sql`DELETE FROM book_series WHERE id = ${PL.se}`;
  await sql`DELETE FROM book_universes WHERE id = ${PL.un}`;
  await sql`DELETE FROM authors WHERE id = ${PL.au}`;
});

/** Every book as the tests start them: the three parked on their days (MID with its start), FILLER last in the quarter. */
const reset = () => db(async (sql) => {
  await sql`DELETE FROM reading_plan WHERE book_id LIKE ${P + "%"}`;
  for (const b of PARKED) {
    await sql`UPDATE book_status SET status = 'parked', parked_on = ${b.parkedOn},
                started_on = ${b === MID ? MID.started : null}, started_on_precision = ${b === MID ? "exact" : "none"}
              WHERE user_id = ${E2E_USER} AND book_id = ${b.id}`;
  }
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${FILLER.id}, ${QUARTER},
    (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${QUARTER}))`;
  // Not due unless a test says so: reviewed today.
  await review("monthly", DAY);
});

/** The review's cadence and last day, in the one settings row. */
const review = (cadence: string, reviewedOn: string | null) => db((sql) => sql`
  INSERT INTO reading_settings (user_id, parked_review, parked_reviewed_on) VALUES (${E2E_USER}, ${cadence}, ${reviewedOn})
  ON CONFLICT (user_id) DO UPDATE SET parked_review = EXCLUDED.parked_review, parked_reviewed_on = EXCLUDED.parked_reviewed_on`);

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await clean();
  settingsBefore = await db(async (sql) => {
    const [found] = await sql`
      SELECT parked_review, parked_reviewed_on::text AS parked_reviewed_on FROM reading_settings WHERE user_id = ${E2E_USER}`;
    return found ? { parked_review: found.parked_review as string, parked_reviewed_on: found.parked_reviewed_on as string | null } : null;
  });
  await db(async (sql) => {
    await sql`INSERT INTO authors (id, name) VALUES (${PL.au}, 'Pr Author')`;
    await sql`INSERT INTO book_universes (id, name) VALUES (${PL.un}, 'Pr World')`;
    await sql`INSERT INTO book_series (id, name, author_id) VALUES (${PL.se}, 'Pr Cycle', ${PL.au})`;
    for (const b of [...PARKED, FILLER]) {
      await sql`INSERT INTO books (id, title) VALUES (${b.id}, ${b.title})`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${b.id}, 'to_read')`;
    }
    await sql`UPDATE books SET author_id = ${PL.au}, series_id = ${PL.se}, series_position = 5, universe_id = ${PL.un} WHERE id = ${NEW.id}`;
    await sql`UPDATE books SET author_id = ${PL.au} WHERE id = ${MID.id}`;
  });
});
test.beforeEach(reset);
test.afterAll(async () => {
  await clean();
  await db(async (sql) => {
    if (settingsBefore === null) {
      await sql`DELETE FROM reading_settings WHERE user_id = ${E2E_USER}`;
    } else {
      await sql`UPDATE reading_settings SET parked_review = ${settingsBefore.parked_review},
                  parked_reviewed_on = ${settingsBefore.parked_reviewed_on} WHERE user_id = ${E2E_USER}`;
    }
  });
});

/** What the database holds for a book: its status, parked day, start, and each plan row as `period:ordinal`. */
const stored = (id: string) => db(async (sql) => {
  const [s] = await sql`SELECT status, parked_on::text AS parked_on, started_on::text AS started_on
                        FROM book_status WHERE user_id = ${E2E_USER} AND book_id = ${id}`;
  const plan = await sql`SELECT period, ordinal FROM reading_plan WHERE user_id = ${E2E_USER} AND book_id = ${id}`;
  return { status: s?.status as string, parkedOn: s?.parked_on as string | null, started: s?.started_on as string | null,
    plan: plan.map((r) => `${r.period}:${r.ordinal}`) };
});
const lastOrdinal = (period: string) => db(async (sql) => (await sql`
  SELECT max(ordinal)::int AS n FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${period}`)[0].n as number);
const parkedCount = () => db(async (sql) => (await sql`
  SELECT count(*)::int AS n FROM book_status st JOIN books b ON b.id = st.book_id AND b.deleted_at IS NULL
  WHERE st.user_id = ${E2E_USER} AND st.status = 'parked'`)[0].n as number);
const reviewedOn = () => db(async (sql) => (await sql`
  SELECT parked_reviewed_on::text AS d FROM reading_settings WHERE user_id = ${E2E_USER}`)[0]?.d as string | null);

const rows = (page: Page) => page.locator(".parked-row").filter({ hasText: /E2E Pr/ });
const row = (page: Page, title: string) =>
  page.locator(".parked-row", { has: page.locator(".row-title", { hasText: new RegExp(`^${title}$`) }) });
const toast = (page: Page) => page.locator(".toast");
const line = (page: Page) => page.locator('[data-slot="rollup"] .parked-line a');
const chip = (sheet: Locator, name: string | number) => sheet.getByRole("button", { name: new RegExp(`^${name}`) });

test("/parked lists the oldest parked first, each with its age; a book parked mid-read offers Pick it back up, which puts it back in In flight with its start (AC-2)", ONCE, async ({ page }) => {
  await page.goto("/parked");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Parked");
  await expect(rows(page).locator(".row-title")).toHaveText([OLD.title, MID.title, NEW.title]);
  await expect(rows(page).locator(".row-dates")).toHaveText([OLD.age, MID.age, NEW.age]);
  // Plan… on a book parked from To read; Pick it back up in its place on the one parked mid-read.
  await expect(row(page, OLD.title).getByRole("button", { name: `Plan ${OLD.title}`, exact: true })).toHaveCount(1);
  await expect(row(page, MID.title).getByRole("button", { name: `Plan ${MID.title}`, exact: true })).toHaveCount(0);
  const pick = row(page, MID.title).getByRole("button", { name: `Pick it back up: ${MID.title}`, exact: true });
  await hydrated(pick);
  await pick.click();
  await expect(toast(page).locator(".toast-label")).toHaveText(`${MID.title}: reading`);
  await expect(row(page, MID.title)).toHaveCount(0);
  // A mouse press moves no focus (6.106).
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  expect(await stored(MID.id)).toMatchObject({ status: "reading", parkedOn: null, started: MID.started });

  await page.goto("/books/status");
  await expect(page.locator("main").getByText(MID.title, { exact: true })).toBeVisible();
});

test("Plan… opens 2.3's picker; a quarter puts the book at its end and off the review; Undo puts it back to Parked with no plan row (AC-1, AC-3)", ONCE, async ({ page }) => {
  await page.goto("/parked");
  const plan = row(page, OLD.title).getByRole("button", { name: `Plan ${OLD.title}`, exact: true });
  await hydrated(plan);
  await plan.click();
  const sheet = page.getByRole("dialog", { name: OLD.title });
  await expect(sheet.getByRole("group", { name: "Add to" })).toBeVisible();
  // 2.3's picker: the next five years, then On deck and Someday.
  await expect(sheet.getByRole("group", { name: "Add to" }).getByRole("button")).toHaveCount(7);
  await chip(sheet, YEAR).click();
  await chip(sheet.getByRole("group", { name: `Quarter of ${YEAR}` }), `Q${Q}`).click();
  await sheet.getByRole("button", { name: `Add to Q${Q} ${YEAR}`, exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await expect(toast(page).locator(".toast-label")).toHaveText(`Added to Q${Q} ${YEAR}`);
  await expect(row(page, OLD.title)).toHaveCount(0);
  const placed = await stored(OLD.id);
  expect(placed.status).toBe("to_read");
  expect(placed.plan).toEqual([`${QUARTER}:${await lastOrdinal(QUARTER)}`]);
  // The filler, planned before it, keeps its place: the planned book went after it.
  const filler = (await stored(FILLER.id)).plan;
  expect(filler).toHaveLength(1);
  expect(Number(placed.plan[0].split(":")[1])).toBeGreaterThan(Number(filler[0].split(":")[1]));

  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(row(page, OLD.title)).toHaveCount(1);
  await expect(rows(page).locator(".row-title")).toHaveText([OLD.title, MID.title, NEW.title]);
  expect(await stored(OLD.id)).toMatchObject({ status: "parked", parkedOn: OLD.parkedOn, plan: [] });
});

test("Unlisted writes unlisted and its Undo puts back parked; Keep parked folds the row and writes nothing (AC-1)", ONCE, async ({ page }) => {
  await page.goto("/parked");
  const unlist = row(page, NEW.title).getByRole("button", { name: `Unlisted: ${NEW.title}`, exact: true });
  await hydrated(unlist);
  await unlist.click();
  await expect(toast(page).locator(".toast-label")).toHaveText(`${NEW.title}: unlisted`);
  await expect(toast(page)).toContainText("Was parked");
  await expect(row(page, NEW.title)).toHaveCount(0);
  expect((await stored(NEW.id)).status).toBe("unlisted");
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(row(page, NEW.title)).toHaveCount(1);
  expect(await stored(NEW.id)).toMatchObject({ status: "parked", parkedOn: NEW.parkedOn });

  const keep = row(page, OLD.title).getByRole("button", { name: `Keep parked: ${OLD.title}`, exact: true });
  await hydrated(keep);
  await keep.click();
  const kept = page.locator(".parked-kept", { hasText: OLD.title });
  await expect(kept).toContainText("Kept parked");
  await expect(kept.getByRole("button")).toHaveCount(0);
  expect(await stored(OLD.id)).toMatchObject({ status: "parked", parkedOn: OLD.parkedOn, plan: [] });
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(row(page, OLD.title).getByRole("button", { name: `Keep parked: ${OLD.title}`, exact: true })).toBeVisible();
});

test("due: the dashboard's Review N parked → and the Inbox's first row, Parked review; Done reviewing takes both away; not due shows neither (AC-1, AC-4)", ONCE, async ({ page }) => {
  // Not due: reviewed 10 days ago on a monthly cadence.
  await review("monthly", daysAgo(10));
  await page.goto("/books");
  await expect(page.locator('[data-slot="rollup"]')).toBeVisible();
  await expect(page.locator('a[href="/parked"]')).toHaveCount(0);
  await page.goto("/inbox");
  await expect(page.getByText("Parked review")).toHaveCount(0);

  // Due: 40 days ago.
  await review("monthly", daysAgo(40));
  const n = await parkedCount();
  await page.goto("/books");
  await expect(line(page)).toHaveText(`Review ${n} parked →`);
  await expect(line(page)).toHaveAttribute("href", "/parked");
  const slots = await page.locator("[data-slot]").evaluateAll((els) => els.map((el) => el.getAttribute("data-slot")));
  expect(slots).toEqual(["now", "next", "position", "situation", "rollup"]);
  await expectNoDanger(page);

  await page.goto("/inbox");
  const first = page.getByRole("list", { name: "Unresolved notes" }).getByRole("listitem").first();
  await expect(first.locator(".rt")).toHaveText("Parked review");
  await expect(first).toContainText(`${n} parked`);
  await first.getByRole("link", { name: "Review parked items" }).click();
  await expect(page).toHaveURL(/\/parked$/);

  const done = page.getByRole("button", { name: "Done reviewing", exact: true });
  await hydrated(done);
  await done.click();
  await expect(toast(page).locator(".toast-label")).toHaveText("Review done");
  await expect(page.locator(".parked-last")).toHaveText(/^Last reviewed /);
  expect(await reviewedOn()).toBe(DAY);

  await page.goto("/books");
  await expect(page.locator('[data-slot="rollup"]')).toBeVisible();
  await expect(page.locator('a[href="/parked"]')).toHaveCount(0);
  await page.goto("/inbox");
  await expect(page.getByText("Parked review")).toHaveCount(0);
});

test("the Library's Parked filter carries a grey Review parked → to /parked", ONCE, async ({ page }) => {
  await page.goto("/books/list?status=parked");
  const link = page.locator(".list-parked-line a");
  await expect(link).toHaveText("Review parked →");
  await expect(link).toHaveAttribute("href", "/parked");
  const colour = await link.evaluate((el) => getComputedStyle(el).color);
  expect(colour).toBe(await tokenColour(page, "--muted"));
});

test("the review meets the floor at every width, light and dark: real named buttons ≥ 24px (44px on a phone row), axe and contrast clean, nothing --danger; with nothing parked, the calm empty state (AC-6)", ONCE, async ({ page }, info) => {
  await review("monthly", daysAgo(40));
  for (const [width, height] of VIEWPORTS) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/parked");
    await expect(rows(page)).toHaveCount(3);
    for (const b of PARKED) {
      const verbs = await row(page, b.title).locator(".parked-verbs button").all();
      expect(verbs, b.title).toHaveLength(3);
      for (const verb of verbs) {
        const name = `${await verb.getAttribute("aria-label")} at ${width}px`;
        expect(await verb.evaluate((el) => el.tagName), name).toBe("BUTTON");
        expect(name).toContain(b.title);
        await expect(verb, name).toBeVisible();
        expect((await verb.boundingBox())!.height, name).toBeGreaterThanOrEqual(width < 768 ? 44 : 24);
      }
    }
    await expectNoHorizontalScroll(page);
    await expectNoDanger(page);
    if (width === 360 || width === 1280) {
      await expectNoAxeViolations(page, AXE);
      expect(await contrastFailures(page), `${width}px`).toEqual([]);
    }
    // `screenshot` writes the dark theme beside the light one.
    await screenshot(page, info, `parked-review-${width}`);
  }

  // The dashboard's line meets the floor too: a real link, ≥ 24px, axe and contrast in both themes.
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
    await page.goto("/books");
    await expect(line(page)).toBeVisible();
    expect((await line(page).boundingBox())!.height).toBeGreaterThanOrEqual(24);
    await expectNoAxeViolations(page, AXE, '[data-slot="rollup"]');
    expect(await contrastFailures(page), `/books ${width}px`).toEqual([]);
    await expectNoDanger(page);
    await screenshot(page, info, `parked-line-books-${width}`);
  }

  // Nothing parked: a calm slate with one action, and no Done reviewing.
  await db((sql) => sql`UPDATE book_status SET status = 'to_read', parked_on = NULL WHERE user_id = ${E2E_USER} AND book_id LIKE ${P + "%"}`);
  expect(await parkedCount(), "only this suite's books are parked").toBe(0);
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/parked");
  const slate = page.locator(".slate");
  await expect(slate.locator("b")).toHaveText("Nothing parked.");
  await expect(slate.getByRole("link")).toHaveText("Open the Library");
  await expect(slate.getByRole("link")).toHaveAttribute("href", "/books/list");
  await expect(page.getByRole("button", { name: "Done reviewing" })).toHaveCount(0);
  await expectNoAxeViolations(page, AXE);
  await expectNoDanger(page);
  await screenshot(page, info, "parked-review-empty-360");
});

/** The Inbox's floor at 390 and 1280px, in both themes, and its screenshot at every width in both. */
async function inboxLooks(page: Page, info: TestInfo, width: number) {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    if (width === 390 || width === 1280) {
      await expectNoAxeViolations(page, AXE);
      expect(await contrastFailures(page), `${width}px ${colorScheme}`).toEqual([]);
    }
    await screenshot(page, info, `inbox-rows-${width}-${colorScheme}`);
  }
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
}

// Task 6.100 (SA-57): every row's button, not four rows' by name.
test("6.100: every Inbox row's button is 44px on a phone", ONCE, async ({ page }, info) => {
  test.setTimeout(180_000);
  await review("monthly", daysAgo(40));
  for (const [width, height] of VIEWPORTS) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto("/inbox");
    const list = page.getByRole("list", { name: "Unresolved notes" });
    await expect(list.getByRole("link", { name: "Review parked items" })).toBeVisible();
    const resolve = list.locator(".row.note button.btn[aria-expanded]").first();
    await expect(resolve).toContainText("Resolve");
    const least = width < 768 ? 44 : 24;
    const tall = async (selector: string) => {
      const found = await page.locator(selector).all();
      expect(found.length, `${selector} at ${width}px`).toBeGreaterThan(0);
      for (const el of found) {
        expect((await el.boundingBox())!.height, `${await el.textContent()} at ${width}px`).toBeGreaterThanOrEqual(least);
      }
    };
    await tall(".notes .row.note .btn");
    await hydrated(resolve);
    await resolve.click();
    await tall(".notes .resolve-pick .chip");
    await expectNoHorizontalScroll(page);
    await inboxLooks(page, info, width);
  }
});

// Task 6.100 (SA-99).
test("6.100: a note that failed to save, then cleared, shows one message", ONCE, async ({ page }) => {
  await page.route("**/api/inbox", (route) => route.request().method() === "POST"
    ? route.fulfill({ status: 500, contentType: "application/json", body: "{}" })
    : route.continue());
  for (const [width, height] of [[360, 780], [390, 844], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/inbox");
    const note = page.getByRole("textbox", { name: "Note" });
    const save = page.getByRole("button", { name: "Save", exact: true });
    await hydrated(save);
    await note.fill("A note that won't save");
    await save.click();
    const failed = page.locator(".capture-failed");
    await expect(failed).toContainText("Couldn't save it. Your note is still here.");
    await note.fill("");
    await save.click();
    await expect(page.locator("#capture-err")).toContainText("Write something first");
    await expect(failed).toHaveCount(0);
  }
});

/** Puts `markup` where the page's <main> is: a state the shared database can't produce on demand. */
async function swapMain(page: Page, markup: string) {
  // After hydration: a swap before it is a mismatch, and React draws its own tree over it.
  await hydrated(page.locator(".parked-verbs button").first());
  await page.evaluate((m) => { document.querySelector("main")!.outerHTML = m; }, markup);
}

test("the error state: a neutral line and a real Try again, never red; the floor (AC-6)", ONCE, async ({ page }, info) => {
  for (const [width, height] of [[360, 780], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/parked");
    await swapMain(page, renderToStaticMarkup(ParkedError({ error: new Error("boom"), retry: () => {} })));
    await expect(page.locator("main").getByRole("alert")).toHaveText("× Couldn't load what you've parked.");
    const retry = page.getByRole("button", { name: "Try again", exact: true });
    await expect(retry).toBeVisible();
    expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(24);
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, AXE);
    expect(await contrastFailures(page), `${width}px`).toEqual([]);
    await expectNoDanger(page);
    await screenshot(page, info, `parked-review-error-${width}`);
  }
});

test("the loading skeleton's row is the loaded row's size, within 2px, on a phone and the desktop (AC-6)", ONCE, async ({ page }, info) => {
  for (const [width, height] of [[360, 780], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/parked");
    await expect(row(page, OLD.title)).toBeVisible();
    const loaded = (await row(page, OLD.title).boundingBox())!;
    await swapMain(page, renderToStaticMarkup(createElement(ParkedLoading)));
    await expect(page.locator(".parked-sk-row").first()).toBeVisible();
    const sk = (await page.locator(".parked-sk-row").first().boundingBox())!;
    expect(Math.abs(sk.height - loaded.height), `${width}px: skeleton ${sk.height}px, loaded ${loaded.height}px`).toBeLessThanOrEqual(2);
    await screenshot(page, info, `parked-review-loading-${width}`);
  }
});

// --- Task 5.9b, 2 of 3 (TASK-141; F-38, D-134): the review's rows and the Plan… picker's header link their names ---

const placeLine = (page: Page, title: string) => row(page, title).locator(".row-sub").first();
// Visible first: a streamed page holds its content in a hidden node until it swaps in, and a role query skips it.
const hrefsOf = async (l: Locator) => {
  await expect(l).toBeVisible();
  return l.getByRole("link").evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute("href")]));
};

test("5.9b AC-1, AC-2, AC-4: a row links its author, universe and series; a book with no series or universe draws only its author link; every width, light and dark", ONCE, async ({ page }, info) => {
  // Pinned to one project (it sets its own viewport and theme), so each theme is emulated here and its frames named for it.
  for (const [width, height, colorScheme] of VIEWPORTS.flatMap(([w, h]) => (["light", "dark"] as const).map((c) => [w, h, c] as const))) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme });
    await page.goto("/parked");
    await expect(rows(page)).toHaveCount(3);
    await expect(placeLine(page, NEW.title)).toHaveText("Pr Author · Pr World · Pr Cycle #5");
    expect(await hrefsOf(placeLine(page, NEW.title))).toEqual([
      ["Pr Author", `/books/authors/${PL.au}`], ["Pr World", `/books/universes/${PL.un}`], ["Pr Cycle", `/books/series/${PL.se}`],
    ]);
    await expect(placeLine(page, NEW.title).getByRole("link", { name: "Pr Cycle", exact: true })).toBeVisible();
    expect(await hrefsOf(placeLine(page, MID.title))).toEqual([["Pr Author", `/books/authors/${PL.au}`]]);
    for (const link of await placeLine(page, NEW.title).getByRole("link").all()) {
      expect((await link.boundingBox())!.height, `a place link at ${width}px ${colorScheme}`).toBeGreaterThanOrEqual(24);
    }
    await expectNoHorizontalScroll(page);
    await expectNoDanger(page);
    await expectNoAxeViolations(page, AXE);
    expect(await contrastFailures(page), `${width}px ${colorScheme}`).toEqual([]);
    if (width === 360 || width === 1280) await screenshot(page, info, `5.9b-parked-links-${width}-${colorScheme}`);
  }
});

test("5.9b AC-3: a place link opens its page and fires none of the row's verbs", ONCE, async ({ page }) => {
  await page.goto("/parked");
  const plan = row(page, NEW.title).getByRole("button", { name: `Plan ${NEW.title}`, exact: true });
  await hydrated(plan);
  await placeLine(page, NEW.title).getByRole("link", { name: "Pr Cycle", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/books/series/${PL.se}$`));
  expect(await stored(NEW.id)).toMatchObject({ status: "parked", parkedOn: NEW.parkedOn, plan: [] });
  await page.goBack();
  await expect(row(page, NEW.title)).toHaveCount(1);
  await expect(row(page, NEW.title).locator(".parked-kept")).toHaveCount(0);
  await expect(toast(page)).toHaveCount(0);
});

test("5.9b AC-1, AC-3: Plan…'s picker header links the names too, each 24px, and a link opens its page without planning", ONCE, async ({ page }) => {
  await page.goto("/parked");
  const plan = row(page, NEW.title).getByRole("button", { name: `Plan ${NEW.title}`, exact: true });
  await hydrated(plan);
  await plan.click();
  const sheet = page.getByRole("dialog", { name: NEW.title });
  const by = sheet.locator(".pp-by");
  await expect(by).toContainText("Pr Author · Pr World · Pr Cycle #5");
  expect(await hrefsOf(by)).toEqual([
    ["Pr Author", `/books/authors/${PL.au}`], ["Pr World", `/books/universes/${PL.un}`], ["Pr Cycle", `/books/series/${PL.se}`],
  ]);
  for (const link of await by.getByRole("link").all()) {
    expect((await link.boundingBox())!.height, "a place link in a sheet").toBeGreaterThanOrEqual(24);
  }
  // The open sheet meets the floor in both themes: axe and contrast (AC-4).
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await expectNoAxeViolations(page, AXE);
    expect(await contrastFailures(page), `the picker header, ${colorScheme}`).toEqual([]);
  }
  await by.getByRole("link", { name: "Pr Cycle", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/books/series/${PL.se}$`));
  expect(await stored(NEW.id)).toMatchObject({ status: "parked", plan: [] });
});

// --- Task 8.8, part 3 of 3 (TASK-200; F-66, D-105, D-182, D-213; frames F1–F4): films and shows join the review ---
// The titles are made in each test under ids the rest of the suite doesn't use and removed after it, so the books'
// tests above (three rows, the empty slate) never see them.

const W_FILM = { id: "movie-884001", name: "E2E Pw Arrival", parkedOn: addMonths(DAY, -4), age: "Parked 4 months" };
const W_SHOW = { id: "tv-884002", name: "E2E Pw Twin Peaks" };
const W_IDS = [W_FILM.id, W_SHOW.id];

/** The film (to watch, added first) and the show (two seasons, none started), with no status but what `park` gives. */
const seedTitles = () => db(async (sql) => {
  await sql`INSERT INTO titles (id, tmdb_id, kind, name, release_year, added_at)
            VALUES (${W_FILM.id}, 884001, 'movie', ${W_FILM.name}, 2016, now() - interval '3 years')`;
  await sql`INSERT INTO title_status (title_id, kind, status) VALUES (${W_FILM.id}, 'movie', 'to_watch')`;
  await sql`INSERT INTO titles (id, tmdb_id, kind, name, tmdb_status) VALUES (${W_SHOW.id}, 884002, 'tv', ${W_SHOW.name}, 'Ended')`;
  for (const n of [1, 2]) {
    await sql`INSERT INTO seasons (id, title_id, season_number, episode_count) VALUES (${`${W_SHOW.id}-s${n}`}, ${W_SHOW.id}, ${n}, 8)`;
  }
});
const cleanTitles = () => db(async (sql) => {
  await sql`DELETE FROM title_status WHERE title_id = ANY(${W_IDS})`;
  await sql`DELETE FROM titles WHERE id = ANY(${W_IDS})`;
});
const parkTitle = (id: string, kind: "movie" | "tv", on: string) => db((sql) => sql`
  INSERT INTO title_status (title_id, kind, status, parked_on) VALUES (${id}, ${kind}, 'parked', ${on})
  ON CONFLICT (title_id) DO UPDATE SET status = 'parked', parked_on = EXCLUDED.parked_on`);
const titleRow = (id: string) => db(async (sql) => {
  const [r] = await sql`SELECT ts.status, ts.parked_on::text AS parked_on, t.deleted_at IS NOT NULL AS removed
                        FROM titles t LEFT JOIN title_status ts ON ts.title_id = t.id WHERE t.id = ${id}`;
  return { status: r?.status as string | null, parkedOn: r?.parked_on as string | null, removed: r?.removed as boolean };
});
/** Everything parked, every medium, live: the suite's own rows are all of it. */
const parkedEverywhere = () => db(async (sql) => (await sql`
  SELECT (SELECT count(*)::int FROM book_status st JOIN books b ON b.id = st.book_id AND b.deleted_at IS NULL
          WHERE st.user_id = ${E2E_USER} AND st.status = 'parked')
       + (SELECT count(*)::int FROM title_status ts JOIN titles t ON t.id = ts.title_id AND t.deleted_at IS NULL
          WHERE ts.status = 'parked') AS n`)[0].n as number);

test("8.8 AC-3, AC-5: /parked lists Books then Watch, each with its age; the watch verbs meet the floor at every width; To watch returns the film to Up next, with an Undo", ONCE, async ({ page }, info) => {
  await cleanTitles();
  await seedTitles();
  try {
    await parkTitle(W_FILM.id, "movie", W_FILM.parkedOn);
    await review("monthly", daysAgo(40));
    for (const [width, height] of VIEWPORTS) {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme: "light" });
      await page.goto("/parked");
      await expect(page.locator("h2.group-head")).toHaveText([/^Books/, /^Watch/]);
      await expect(row(page, NEW.title).locator(".row-dates")).toHaveText(NEW.age);
      const film = row(page, W_FILM.name);
      await expect(film.locator(".row-dates")).toHaveText(W_FILM.age);
      await expect(film.locator(".row-sub").first()).toHaveText("Film · 2016");
      const verbs = film.locator(".parked-verbs button");
      await expect(verbs).toHaveText(["Keep parked", "To watch", "Off the watchlist"]);
      for (const verb of await verbs.all()) {
        const name = `${await verb.getAttribute("aria-label")} at ${width}px`;
        expect(name).toContain(W_FILM.name);
        expect(await verb.evaluate((el) => el.tagName), name).toBe("BUTTON");
        await expect(verb, name).toBeVisible();
        expect((await verb.boundingBox())!.height, name).toBeGreaterThanOrEqual(width < 768 ? 44 : 24);
      }
      await expectNoHorizontalScroll(page);
      await expectNoDanger(page);
      if (width === 360 || width === 1280) {
        await expectNoAxeViolations(page, AXE);
        expect(await contrastFailures(page), `${width}px`).toEqual([]);
      }
      await screenshot(page, info, `8.8-parked-watch-${width}`);
    }

    // To watch: the row leaves, the film is to_watch; Undo parks it again on its day.
    const toWatch = row(page, W_FILM.name).getByRole("button", { name: `To watch: ${W_FILM.name}`, exact: true });
    await hydrated(toWatch);
    await toWatch.click();
    await expect(toast(page).locator(".toast-label")).toHaveText("Back to watch");
    await expect(row(page, W_FILM.name)).toHaveCount(0);
    expect(await titleRow(W_FILM.id)).toEqual({ status: "to_watch", parkedOn: null, removed: false });
    await toast(page).getByRole("button", { name: "Undo" }).click();
    await expect(row(page, W_FILM.name)).toHaveCount(1);
    expect(await titleRow(W_FILM.id)).toEqual({ status: "parked", parkedOn: W_FILM.parkedOn, removed: false });

    // Again, and the film is back on Up next.
    await hydrated(toWatch);
    await toWatch.click();
    await expect(row(page, W_FILM.name)).toHaveCount(0);
    await page.goto("/watch/status?tab=next");
    await expect(page.getByRole("link", { name: W_FILM.name, exact: true })).toBeVisible();
  } finally {
    await cleanTitles();
  }
});

test("8.8 AC-4: with only a parked show due, the Inbox row counts 1 and the watch rollup reads Review 1 parked →; Done reviewing takes both away", ONCE, async ({ page }, info) => {
  await cleanTitles();
  await seedTitles();
  try {
    await db((sql) => sql`UPDATE book_status SET status = 'to_read', parked_on = NULL WHERE user_id = ${E2E_USER} AND book_id LIKE ${P + "%"}`);
    await parkTitle(W_SHOW.id, "tv", daysAgo(60));
    expect(await parkedEverywhere(), "only this test's show is parked").toBe(1);
    await review("monthly", daysAgo(40));

    await page.goto("/inbox");
    const first = page.getByRole("list", { name: "Unresolved notes" }).getByRole("listitem").first();
    await expect(first.locator(".rt")).toHaveText("Parked review");
    await expect(first.locator(".bdg")).toHaveText(["watch"]);
    await expect(first).toContainText("1 parked");

    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
      await page.goto("/watch");
      const watchLine = line(page);
      await expect(watchLine).toBeVisible();
      await expect(watchLine).toHaveText("Review 1 parked →");
      await expect(watchLine).toHaveAttribute("href", "/parked#parked-watch");
      expect((await watchLine.boundingBox())!.height).toBeGreaterThanOrEqual(24);
      expect(await watchLine.evaluate((el) => getComputedStyle(el).color)).toBe(await tokenColour(page, "--muted"));
      await expectNoAxeViolations(page, AXE, '[data-slot="rollup"]');
      expect(await contrastFailures(page), `/watch ${width}px`).toEqual([]);
      await expectNoDanger(page);
      await screenshot(page, info, `8.8-parked-line-watch-${width}`);
    }
    // The books dashboard has nothing of its own parked: no line.
    await page.goto("/books");
    await expect(page.locator('[data-slot="rollup"]')).toBeVisible();
    await expect(line(page)).toHaveCount(0);

    await page.goto("/parked#parked-watch");
    await expect(page.locator("h2.group-head")).toHaveText([/^Watch/]);
    await expect(row(page, W_SHOW.name).locator(".row-sub").first()).toHaveText("Show · 2 seasons");
    const done = page.getByRole("button", { name: "Done reviewing", exact: true });
    await hydrated(done);
    await done.click();
    await expect(toast(page).locator(".toast-label")).toHaveText("Review done");
    expect(await reviewedOn()).toBe(DAY);

    await page.goto("/watch");
    await expect(page.locator('[data-slot="rollup"]')).toBeVisible();
    await expect(line(page)).toHaveCount(0);
    await page.goto("/inbox");
    await expect(page.getByText("Parked review")).toHaveCount(0);
  } finally {
    await cleanTitles();
  }
});

test("8.8 AC-2, AC-5: Park on a title's status control is grey and saves, with an Undo; Off the watchlist removes a parked show and its Undo brings it back", ONCE, async ({ page }, info) => {
  await cleanTitles();
  await seedTitles();
  try {
    for (const [width, height] of VIEWPORTS) {
      await page.setViewportSize({ width, height });
      await page.goto(`/watch/title/${W_FILM.id}`);
      const park = page.getByRole("group", { name: `Status of ${W_FILM.name}` }).getByRole("button", { name: "Park", exact: true });
      await expect(park).toBeVisible();
      await expect(park).toHaveAttribute("aria-pressed", "false");
      expect((await park.boundingBox())!.height, `Park at ${width}px`).toBeGreaterThanOrEqual(24);
      await expectNoDanger(page);
      if (width === 360 || width === 1280) expect(await contrastFailures(page), `${width}px`).toEqual([]);
      await screenshot(page, info, `8.8-park-control-${width}`);
    }
    const park = page.getByRole("group", { name: `Status of ${W_FILM.name}` }).getByRole("button", { name: "Park", exact: true });
    await hydrated(park);
    await park.click();
    await expect(toast(page).locator(".toast-label")).toHaveText(`${W_FILM.name}: parked`);
    await expect(park).toHaveAttribute("aria-pressed", "true");
    expect(await titleRow(W_FILM.id)).toEqual({ status: "parked", parkedOn: DAY, removed: false });
    await expectNoDanger(page);
    await toast(page).getByRole("button", { name: "Undo" }).click();
    await expect(park).toHaveAttribute("aria-pressed", "false");
    expect(await titleRow(W_FILM.id)).toEqual({ status: "to_watch", parkedOn: null, removed: false });

    // Off the watchlist: a parked show is removed, its row kept for the Undo.
    await parkTitle(W_SHOW.id, "tv", daysAgo(30));
    await page.goto("/parked");
    const off = row(page, W_SHOW.name).getByRole("button", { name: `Off the watchlist: ${W_SHOW.name}`, exact: true });
    await hydrated(off);
    await off.click();
    await expect(toast(page).locator(".toast-label")).toHaveText("Off the watchlist");
    await expect(row(page, W_SHOW.name)).toHaveCount(0);
    expect(await titleRow(W_SHOW.id)).toEqual({ status: "parked", parkedOn: daysAgo(30), removed: true });
    await toast(page).getByRole("button", { name: "Undo" }).click();
    await expect(row(page, W_SHOW.name)).toHaveCount(1);
    expect(await titleRow(W_SHOW.id)).toEqual({ status: "parked", parkedOn: daysAgo(30), removed: false });
  } finally {
    await cleanTitles();
  }
});

// --- 6.106 (TASK-419): with the keyboard, a row that leaves the review hands focus on; Undo gives it back ---

/** A press made with the keyboard: `locator.click()` is a mouse press, which moves no focus. */
async function press(page: Page, button: Locator) {
  await hydrated(button);
  await button.focus();
  await page.keyboard.press("Enter");
}

/** The toast's Undo, reached with F6 (D-116). */
async function undoByF6(page: Page) {
  const undo = toast(page).getByRole("button", { name: "Undo" });
  await expect(undo).toBeVisible();
  await page.keyboard.press("F6");
  await expect(undo).toBeFocused();
  await page.keyboard.press("Enter");
}

const verb = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const heading = (page: Page) => page.getByRole("heading", { level: 1, name: "Parked" });

/** *Plan…* on NEW, all by the keyboard, through its sheet to *On deck*. */
async function planOnDeck(page: Page) {
  await press(page, verb(page, `Plan ${NEW.title}`));
  const sheet = page.getByRole("dialog", { name: NEW.title });
  await press(page, sheet.getByRole("button", { name: "On deck", exact: true }));
  await press(page, sheet.getByRole("button", { name: "Add to On deck", exact: true }));
}

/** NEW is the only book left parked. */
const onlyNew = () => db((sql) => sql`UPDATE book_status SET status = 'to_read', parked_on = NULL
  WHERE user_id = ${E2E_USER} AND book_id IN (${OLD.id}, ${MID.id})`);
const noneOfOurs = () => db((sql) => sql`UPDATE book_status SET status = 'to_read', parked_on = NULL
  WHERE user_id = ${E2E_USER} AND book_id LIKE ${P + "%"}`);

test("6.106 AC-1: a row that leaves hands focus to the next row's same button, the bottom row to the one above; Undo returns it", ONCE, async ({ page }) => {
  await page.goto("/parked");

  await press(page, verb(page, `Unlisted: ${OLD.title}`));
  await expect(toast(page).locator(".toast-label")).toHaveText(`${OLD.title}: unlisted`);
  await expect(row(page, OLD.title)).toHaveCount(0);
  await expect(verb(page, `Unlisted: ${MID.title}`)).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(verb(page, `Unlisted: ${OLD.title}`)).toBeFocused();

  // *Pick it back up* is *Plan…*'s kind, and its Undo returns to it, not to *Unlisted*.
  await press(page, verb(page, `Pick it back up: ${MID.title}`));
  await expect(row(page, MID.title)).toHaveCount(0);
  await expect(verb(page, `Plan ${NEW.title}`)).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(verb(page, `Pick it back up: ${MID.title}`)).toBeFocused();

  await press(page, verb(page, `Keep parked: ${NEW.title}`));
  await expect(verb(page, `Keep parked: ${MID.title}`)).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(verb(page, `Keep parked: ${NEW.title}`)).toBeFocused();

  const planned = async () => {
    await planOnDeck(page);
    await expect(toast(page).locator(".toast-label")).toHaveText("Added to On deck");
    await expect(row(page, NEW.title)).toHaveCount(0);
    await expect(verb(page, `Pick it back up: ${MID.title}`)).toBeFocused();
    await page.keyboard.press("Control+z");
    await expect(verb(page, `Plan ${NEW.title}`)).toBeFocused();
  };
  await planned();
  // Again with the add held back: the sheet closing and the row leaving must not land together, which shows only sometimes.
  await page.route("**/api/books/bulk", async (route) => {
    if (route.request().method() === "POST") await new Promise((resolve) => setTimeout(resolve, 400));
    await route.continue();
  });
  await planned();
});

test("6.106 AC-1: a held Enter decides one row only", ONCE, async ({ page }) => {
  let posts = 0;
  page.on("request", (r) => { if (r.method() === "POST" && r.url().includes("/api/progress/book")) posts++; });
  await page.goto("/parked");
  const unlist = verb(page, `Unlisted: ${OLD.title}`);
  await hydrated(unlist);
  await unlist.focus();
  await page.keyboard.down("Enter");
  await expect(row(page, OLD.title)).toHaveCount(0);
  // Still held: Playwright sends this as a repeat, onto the row focus moved to.
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(verb(page, `Unlisted: ${MID.title}`)).toBeFocused();
  await expect(page.locator(".parked-kept")).toHaveCount(0);
  expect(posts).toBe(1);
});

test("6.106 AC-3, AC-1: the last row of Parked hands focus to the heading, Keep parked to Done reviewing; Undo returns it to the row", ONCE, async ({ page }) => {
  await onlyNew();
  expect(await parkedEverywhere(), "only NEW is parked").toBe(1);
  await page.goto("/parked");
  const unlist = verb(page, `Unlisted: ${NEW.title}`);

  await press(page, unlist);
  await expect(page.locator(".slate b")).toHaveText("Nothing parked.");
  await expect(heading(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator(".slate").getByRole("link", { name: "Open the Library" })).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(unlist).toBeFocused();

  await press(page, unlist);
  await expect(page.locator(".slate b")).toHaveText("Nothing parked.");
  await undoByF6(page);
  await expect(unlist).toBeFocused();

  await planOnDeck(page);
  await expect(page.locator(".slate b")).toHaveText("Nothing parked.");
  await expect(heading(page)).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(verb(page, `Plan ${NEW.title}`)).toBeFocused();

  const keep = verb(page, `Keep parked: ${NEW.title}`);
  await press(page, keep);
  await expect(verb(page, "Done reviewing")).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(keep).toBeFocused();
});

test("6.106 AC-3, AC-1: a film, the last thing parked, hands focus to the heading, and Undo returns it", ONCE, async ({ page }) => {
  await cleanTitles();
  await seedTitles();
  try {
    await noneOfOurs();
    await parkTitle(W_FILM.id, "movie", W_FILM.parkedOn);
    expect(await parkedEverywhere(), "only the film is parked").toBe(1);
    await page.goto("/parked");
    for (const name of [`To watch: ${W_FILM.name}`, `Off the watchlist: ${W_FILM.name}`]) {
      await press(page, verb(page, name));
      await expect(page.locator(".slate b")).toHaveText("Nothing parked.");
      await expect(heading(page)).toBeFocused();
      await page.keyboard.press("Control+z");
      await expect(verb(page, name)).toBeFocused();
    }
  } finally {
    await cleanTitles();
  }
});

test("6.106 AC-1: a refused decision leaves focus on the button pressed", ONCE, async ({ page }) => {
  await page.goto("/parked");
  await page.route("**/api/progress/book", (route) => route.abort());
  const unlist = verb(page, `Unlisted: ${NEW.title}`);
  await press(page, unlist);
  await expect(row(page, NEW.title).locator(".parked-problem")).toHaveText("Couldn't save that.");
  await expect(unlist).toBeFocused();
});

test("6.106 AC-5: a mouse press on the last row moves no focus and shows no ring; the heading takes a press with no ring", ONCE, async ({ page }) => {
  await onlyNew();
  await page.goto("/parked");
  const ring = () => page.evaluate(() => document.querySelector(":focus-visible")?.outerHTML ?? null);
  const unlist = verb(page, `Unlisted: ${NEW.title}`);
  await hydrated(unlist);
  await unlist.click();
  await expect(page.locator(".slate b")).toHaveText("Nothing parked.");
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  expect(await ring()).toBeNull();

  await heading(page).click();
  await expect(heading(page)).toBeFocused();
  expect(await ring()).toBeNull();
});

test("6.106 AC-5: on a phone the button focus is handed to is scrolled clear of the toast", ONCE, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/parked");
  const mid = verb(page, `Keep parked: ${MID.title}`);
  const newer = verb(page, `Keep parked: ${NEW.title}`);
  await hydrated(newer);
  await page.addStyleTag({ content: "main{padding-top:600px;padding-bottom:1200px}" });
  // MID's button sits at the screen's foot, where the toast will rise; NEW's is below it, so folding NEW moves nothing above.
  await mid.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().bottom - (window.innerHeight - 10)));
  await newer.evaluate((el: HTMLElement) => el.focus({ preventScroll: true }));
  await page.keyboard.press("Enter");
  await expect(mid).toBeFocused();
  await expect.poll(async () => {
    const button = (await mid.boundingBox())!;
    return button.y + button.height - (await toast(page).boundingBox())!.y;
  }, "how far the button reaches under the toast").toBeLessThanOrEqual(0);
});

test("6.106 AC-5: the button focus is handed to, at every width, light and dark", ONCE, async ({ page }, info) => {
  for (const [width, height] of VIEWPORTS) {
    await reset();
    await page.setViewportSize({ width, height });
    await page.goto("/parked");
    await press(page, verb(page, `Unlisted: ${OLD.title}`));
    await expect(row(page, OLD.title)).toHaveCount(0);
    await expect(verb(page, `Unlisted: ${MID.title}`)).toBeFocused();
    // The place shows: a button's ring is its shadow (`--focus-ring`), which a row's own rule mustn't switch off.
    await expect(verb(page, `Unlisted: ${MID.title}`)).not.toHaveCSS("box-shadow", "none");
    await screenshot(page, info, `6.106-parked-handed-on-${width}`);
  }
});

test("6.106 AC-1: Retry goes with its line, and hands focus to Done reviewing", ONCE, async ({ page }) => {
  let posts = 0;
  let answer = () => {};
  await page.route("**/api/parked/review", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    if (++posts === 1) return route.abort();
    await new Promise<void>((resolve) => { answer = resolve; });
    await route.continue();
  });
  await page.goto("/parked");
  await press(page, verb(page, "Done reviewing"));
  await expect(page.locator(".parked-done .neutral-error")).toContainText("Couldn't record the review.");
  await press(page, verb(page, "Retry"));
  // While the save is out the button reads Saving…, and it is the one focused.
  await expect(verb(page, "Saving…")).toBeFocused();
  answer();
  await expect(toast(page).locator(".toast-label")).toHaveText("Review done");
  await expect(verb(page, "Done reviewing")).toBeFocused();
});
