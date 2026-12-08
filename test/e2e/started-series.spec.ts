// @area: books
// Task 5.37, part 2 of 2 (TASK-218, D-218, F-68): the started-series review in a real browser, on the TEST database.
// The roadmap Check's six series (A: book 1 read last year, books 2–3 To read; B: books 1–2 read, book 3 Unlisted; C:
// book 2 planned; D: all read; E: followed `off`; F: followed `tracking`) list A, B and F. The Inbox's *Series you've
// started* row counts them and opens `/books/started`, where they sit under *This year* and *Last year*; *On deck* on
// A, by keyboard, puts book 2 at the end of On deck and follows A `reading`, its Undo puts back all three; *Skip* on F
// writes no plan or status row and keeps F off after a reload, its Undo lists it again; with every series decided the
// page is caught up and the Inbox row is gone. Nothing resolves to --danger, and the review meets the UX floor (AC-6)
// at every `ui.viewports` width. The series are made here, under ids the rest of the suite doesn't use; series the
// suite's own data lists are marked reviewed for this file's run and put back after the last test. The browser suite
// runs one file at a time, so no other spec sees them.
import { expect, test, type Page } from "@playwright/test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import StartedError from "../../src/app/books/started/error";
import StartedLoading from "../../src/app/books/started/loading";
import { testSql, type TestSql } from "../db";
import {
  contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, tokenColour,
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
/** The Check's two widths (0.11). */
const CHECK_WIDTHS = [[390, 844], [1280, 800]] as const;

/** Today in Eastern (D-67), as the app reads it. */
const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" })
  .format(new Date());
const YEAR = Number(DAY.slice(0, 4));

const P = "e2e-ss-";
const AU = `${P}au`;
const UN = { id: `${P}un`, name: "Ss World" };
const id = (s: string) => `${P}${s}`;
const name = (s: string) => `E2E Ss ${s.toUpperCase()}`;
const title = (s: string, pos: number) => `E2E Ss ${s.toUpperCase()}${pos}`;
/** Each series' books, `[position, status, finished]`. B and F finish this year (F the later), A last year. */
const FIXTURE: [string, [number, string, string?][], string?][] = [
  ["a", [[1, "read", `${YEAR - 1}-05-01`], [2, "to_read"], [3, "to_read"]]],
  ["b", [[1, "read", `${YEAR}-01-05`], [2, "read", `${YEAR}-01-10`], [3, "unlisted"]]],
  ["c", [[1, "read", `${YEAR}-01-08`], [2, "to_read"]]],
  ["d", [[1, "read", `${YEAR - 2}-01-01`], [2, "read", `${YEAR - 2}-02-01`], [3, "read", `${YEAR - 2}-03-01`]]],
  ["e", [[1, "read", `${YEAR}-01-12`], [2, "to_read"]], "off"],
  ["f", [[1, "read", `${YEAR}-01-20`], [2, "to_read"]], "tracking"],
];
/** C's book 2 is placed: a bare year far ahead (no ordinal), which no other spec reads. */
const C_PLAN = String(YEAR + 4);

async function db<T>(fn: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

/**
 * Series the suite's own data lists, marked reviewed for this file's run (so the counts are the Check's), then put back.
 * Their rows carry a day nothing else writes, so a run that died before its afterAll is cleaned up by the next one.
 */
const HIDDEN_ON = "1900-01-01";
const unhide = () => db((sql) => sql`DELETE FROM series_reviewed WHERE reviewed_on = ${HIDDEN_ON}`);

const clean = () => db(async (sql) => {
  await sql`DELETE FROM series_reviewed WHERE series_id LIKE ${P + "%"}`;
  await sql`DELETE FROM series_follows WHERE series_id LIKE ${P + "%"}`;
  await sql`DELETE FROM books WHERE id LIKE ${P + "%"}`;
  await sql`DELETE FROM book_series WHERE id LIKE ${P + "%"}`;
  await sql`DELETE FROM book_universes WHERE id = ${UN.id}`;
  await sql`DELETE FROM authors WHERE id = ${AU}`;
});

/** Every series as the Check starts it: statuses and follows as the fixture says, nothing reviewed, only C's book planned. */
const reset = () => db(async (sql) => {
  await sql`DELETE FROM series_reviewed WHERE series_id LIKE ${P + "%"}`;
  await sql`DELETE FROM series_follows WHERE series_id LIKE ${P + "%"}`;
  await sql`DELETE FROM reading_plan WHERE book_id LIKE ${P + "%"} AND book_id <> ${id("c2")}`;
  for (const [s, books, follow] of FIXTURE) {
    for (const [pos, status] of books) {
      await sql`UPDATE book_status SET status = ${status} WHERE user_id = ${E2E_USER} AND book_id = ${id(`${s}${pos}`)}`;
    }
    if (follow) await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${E2E_USER}, ${id(s)}, ${follow})`;
  }
});

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await clean();
  await unhide();
  await db(async (sql) => {
    await sql`INSERT INTO authors (id, name) VALUES (${AU}, 'Ss Author')`;
    await sql`INSERT INTO book_universes (id, name) VALUES (${UN.id}, ${UN.name})`;
    for (const [s, books] of FIXTURE) {
      await sql`INSERT INTO book_series (id, name, author_id) VALUES (${id(s)}, ${name(s)}, ${AU})`;
      for (const [pos, status, finished] of books) {
        await sql`INSERT INTO books (id, title, author_id, series_id, series_position, universe_id, word_count, word_count_source)
                  VALUES (${id(`${s}${pos}`)}, ${title(s, pos)}, ${AU}, ${id(s)}, ${pos}, ${s === "a" ? UN.id : null}, 120000, 'stated')`;
        await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
                  VALUES (${E2E_USER}, ${id(`${s}${pos}`)}, ${status}, ${finished ?? null}, ${finished ? "exact" : "none"})`;
      }
    }
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${id("c2")}, ${C_PLAN}, NULL)`;
    await sql`
      INSERT INTO series_reviewed (series_id, decision, reviewed_on)
      SELECT s.series_id, 'skip', ${HIDDEN_ON}::date FROM started_series(${DAY}::date) s
      WHERE s.user_id = ${E2E_USER} AND s.series_id NOT LIKE ${P + "%"}`;
  });
});
test.beforeEach(reset);
test.afterAll(async () => {
  await clean();
  await unhide();
});

/** What a decision may write for a series and its next book: its plan rows, its status, its follow, its review. */
const stored = (s: string, book: string) => db(async (sql) => {
  const plan = await sql`SELECT period, ordinal FROM reading_plan WHERE user_id = ${E2E_USER} AND book_id = ${id(book)}`;
  const [st] = await sql`SELECT status FROM book_status WHERE user_id = ${E2E_USER} AND book_id = ${id(book)}`;
  const [f] = await sql`SELECT state FROM series_follows WHERE user_id = ${E2E_USER} AND series_id = ${id(s)}`;
  const [r] = await sql`SELECT decision FROM series_reviewed WHERE series_id = ${id(s)}`;
  return { plan: plan.map((p) => `${p.period}:${p.ordinal}`), status: st?.status as string,
    follow: (f?.state as string | undefined) ?? null, reviewed: (r?.decision as string | undefined) ?? null };
});
const deckEnd = () => db(async (sql) => (await sql`
  SELECT max(ordinal)::int AS n FROM reading_plan WHERE user_id = ${E2E_USER} AND period = 'on_deck'`)[0].n as number);

const rows = (page: Page) => page.locator("li[data-started]");
const row = (page: Page, s: string) => page.locator(`li[data-started="${id(s)}"]`);
const shown = (page: Page) => rows(page).evaluateAll((lis) => lis.map((li) => li.getAttribute("data-started")));
const onDeck = (page: Page, s: string) => page.getByRole("button", { name: `On deck: ${name(s)}`, exact: true });
const skip = (page: Page, s: string) => page.getByRole("button", { name: `Skip: ${name(s)}`, exact: true });
const toast = (page: Page) => page.locator(".toast");
const inboxRow = (page: Page) => page.locator(".row.note.started-review");
const waiting = async (page: Page) => Number(await page.locator("h2.s .more").textContent());

/** Every element's drawn colours: none is --danger's (§12: the review is never red; *Skip* is grey). */
async function expectNoDanger(page: Page) {
  const danger = await tokenColour(page, "--danger");
  const hits = await page.evaluate((red) => {
    const props = ["color", "background-color", "border-top-color", "border-right-color", "border-bottom-color",
      "border-left-color", "outline-color", "fill", "stroke"];
    const out: string[] = [];
    for (const el of document.body.querySelectorAll("*")) {
      const cs = getComputedStyle(el);
      if (cs.display === "none") continue;
      for (const p of props) {
        const v = cs.getPropertyValue(p);
        if (v === red && !(p.startsWith("border") && parseFloat(cs.getPropertyValue(p.replace("color", "width"))) === 0)
          && !(p === "outline-color" && cs.outlineStyle === "none")) out.push(`${el.tagName.toLowerCase()}.${el.className} ${p}`);
      }
    }
    return out;
  }, danger);
  expect(hits, `nothing on ${page.url()} resolves to --danger`).toEqual([]);
}

test("the Inbox row opens the list: A, B and F under This year and Last year, each its name, read X of Y and next book, B's Unlisted (AC-1, AC-2, AC-3)", ONCE, async ({ page }) => {
  for (const [width, height] of CHECK_WIDTHS) {
    await page.setViewportSize({ width, height });
    await page.goto("/inbox");
    await expect(inboxRow(page)).toHaveCount(1);
    await expect(inboxRow(page).locator(".rt")).toHaveText("Series you've started");
    await expect(inboxRow(page).locator(".rs")).toHaveText("books 3 series to decide");
    await expect(inboxRow(page).locator(".bdg")).toHaveText("books");
    await inboxRow(page).getByRole("link", { name: "Review series you've started" }).click();
    await expect(page).toHaveURL(/\/books\/started$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Series you've started");

    await expect(rows(page)).toHaveCount(3);
    expect(await shown(page), `${width}px`).toEqual([id("f"), id("b"), id("a")]);
    await expect(page.getByRole("heading", { level: 2 })).toHaveText(["This year 2", "Last year 1"]);
    await expect(page.locator("section").nth(1).locator("li[data-started]")).toHaveAttribute("data-started", id("a"));

    await expect(row(page, "a").locator(".rm")).toHaveText("read 1 of 3");
    await expect(row(page, "a").locator(".started-next-t")).toHaveText(title("a", 2));
    await expect(row(page, "a").locator(".started-place a")).toHaveText([UN.name, name("a")]);
    await expect(row(page, "b").locator(".rm")).toHaveText("read 2 of 3");
    await expect(row(page, "b").locator(".started-next-t")).toHaveText(title("b", 3));
    await expect(row(page, "b").locator(".bdg")).toHaveText("Unlisted");
    await expect(row(page, "f").locator(".rm")).toHaveText("read 1 of 2");
    await expect(row(page, "f").locator(".bdg")).toHaveCount(0);
    for (const s of ["c", "d", "e"]) await expect(row(page, s)).toHaveCount(0);
    await expectNoDanger(page);
  }
});

test("On deck on A by keyboard, at 390 and 1280px, puts book 2 at the end of On deck and follows A reading; the toast names it, focus moves on, and Undo puts back all three and the row (AC-1, AC-4)", ONCE, async ({ page }) => {
  for (const [width, height] of CHECK_WIDTHS) {
    await reset();
    await page.setViewportSize({ width, height });
    const end = await deckEnd();
    await page.goto("/books/started");
    await hydrated(onDeck(page, "a"));
    await onDeck(page, "a").focus();
    await page.keyboard.press("Enter");

    await expect(toast(page)).toContainText(`${title("a", 2)} On deck`);
    await expect(row(page, "a")).toHaveCount(0);
    // A was the last row: focus goes to the row before it, never to the body.
    await expect(onDeck(page, "b")).toBeFocused();
    expect(await stored("a", "a2")).toEqual({ plan: [`on_deck:${(end ?? 0) + 1}`], status: "to_read", follow: "reading", reviewed: "on_deck" });
    expect(await deckEnd()).toBe((end ?? 0) + 1);

    await toast(page).getByRole("button", { name: "Undo" }).click();
    await expect(row(page, "a")).toHaveCount(1);
    expect(await shown(page)).toEqual([id("f"), id("b"), id("a")]);
    expect(await stored("a", "a2")).toEqual({ plan: [], status: "to_read", follow: null, reviewed: null });
    await page.reload();
    await expect(row(page, "a")).toHaveCount(1);
  }
});

test("Skip on F by keyboard, at 390 and 1280px, writes no plan or status row; focus goes to the next row's On deck; F stays off after a reload, and its Undo lists it again (AC-1, AC-4)", ONCE, async ({ page }) => {
  for (const [width, height] of CHECK_WIDTHS) {
    await reset();
    await page.setViewportSize({ width, height });
    await page.goto("/books/started");
    await hydrated(skip(page, "f"));
    await skip(page, "f").focus();
    await page.keyboard.press("Space");

    await expect(toast(page)).toContainText(`Skipped ${name("f")}`);
    await expect(row(page, "f")).toHaveCount(0);
    await expect(onDeck(page, "b")).toBeFocused();
    expect(await stored("f", "f2")).toEqual({ plan: [], status: "to_read", follow: "tracking", reviewed: "skip" });

    await toast(page).getByRole("button", { name: "Undo" }).click();
    await expect(row(page, "f")).toHaveCount(1);
    expect(await stored("f", "f2")).toEqual({ plan: [], status: "to_read", follow: "tracking", reviewed: null });
    await page.reload();
    await expect(row(page, "f")).toHaveCount(1);
  }

  // Skipped for good: off the list after a reload.
  await hydrated(skip(page, "f"));
  await skip(page, "f").click();
  await expect(row(page, "f")).toHaveCount(0);
  await page.reload();
  await expect(rows(page)).toHaveCount(2);
  await expect(row(page, "f")).toHaveCount(0);
});

test("with every series decided the page is caught up, focus on its heading, and the Inbox row is gone, the waiting count one lower (AC-2, AC-4)", ONCE, async ({ page }) => {
  await page.goto("/inbox");
  await expect(inboxRow(page)).toHaveCount(1);
  const before = await waiting(page);

  await page.goto("/books/started");
  for (const s of ["f", "b"]) {
    await hydrated(skip(page, s));
    await skip(page, s).click();
    await expect(row(page, s)).toHaveCount(0);
  }
  await onDeck(page, "a").click();
  await expect(rows(page)).toHaveCount(0);
  const slate = page.locator(".slate");
  await expect(slate.locator("b")).toHaveText("All caught up.");
  await expect(slate.getByRole("link")).toHaveText("See On deck");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();

  await page.goto("/inbox");
  await expect(inboxRow(page)).toHaveCount(0);
  expect(await waiting(page)).toBe(before - 1);
});

test("the review meets the floor at every width, light and dark: real buttons named for their series, 44px on a phone row, headings as headings, axe and contrast clean, nothing --danger (AC-1, AC-6)", ONCE, async ({ page }, info) => {
  for (const [width, height] of VIEWPORTS) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/books/started");
    await expect(rows(page)).toHaveCount(3);
    for (const s of ["a", "b", "f"]) {
      const verbs = await row(page, s).locator(".started-verbs button").all();
      expect(verbs, s).toHaveLength(2);
      for (const verb of verbs) {
        const label = `${await verb.getAttribute("aria-label")} at ${width}px`;
        expect(await verb.evaluate((el) => el.tagName), label).toBe("BUTTON");
        expect(label).toContain(name(s));
        await expect(verb, label).toBeVisible();
        expect((await verb.boundingBox())!.height, label).toBeGreaterThanOrEqual(width < 768 ? 44 : 24);
      }
    }
    expect(await page.locator("section > h2.group-head").count(), `${width}px`).toBe(2);
    await expectNoHorizontalScroll(page);
    await expectNoDanger(page);
    if (width === 360 || width === 1280) {
      await expectNoAxeViolations(page, AXE);
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        expect(await contrastFailures(page), `${width}px ${scheme}`).toEqual([]);
        await expectNoDanger(page);
      }
      await page.emulateMedia({ colorScheme: "light" });
    }
    // `screenshot` writes the dark theme beside the light one.
    await screenshot(page, info, `started-series-${width}`);
  }

  // The Inbox row and the Series list's line: real links, ≥ 24px (44px for the row on a phone), axe and contrast.
  for (const [width, height] of CHECK_WIDTHS) {
    await page.setViewportSize({ width, height });
    await page.goto("/inbox");
    const review = inboxRow(page).getByRole("link", { name: "Review series you've started" });
    await expect(review).toBeVisible();
    expect((await review.boundingBox())!.height).toBeGreaterThanOrEqual(width < 768 ? 44 : 24);
    await expectNoAxeViolations(page, AXE, ".notes");
    expect(await contrastFailures(page), `/inbox ${width}px`).toEqual([]);
    await expectNoDanger(page);
    await screenshot(page, info, `started-series-inbox-${width}`);

    await page.goto("/books/series");
    const line = page.locator(".series-started-line a");
    await expect(line).toHaveText("Review 3 series you've started →");
    await expect(line).toHaveAttribute("href", "/books/started");
    await expect(line).toBeVisible();
    expect((await line.boundingBox())!.height).toBeGreaterThanOrEqual(24);
    expect(await contrastFailures(page), `/books/series ${width}px`).toEqual([]);
    await screenshot(page, info, `started-series-line-${width}`);
  }

  // Caught up: a calm slate with one action.
  await db((sql) => sql`INSERT INTO series_reviewed (series_id, decision, reviewed_on)
                        VALUES (${id("a")}, 'skip', ${DAY}), (${id("b")}, 'skip', ${DAY}), (${id("f")}, 'skip', ${DAY})`);
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/books/started");
  await expect(page.locator(".slate b")).toHaveText("All caught up.");
  await expect(page.locator(".slate").getByRole("link")).toHaveAttribute("href", "/books/status?tab=next");
  await expectNoAxeViolations(page, AXE);
  await expectNoDanger(page);
  await screenshot(page, info, "started-series-empty-360");
  await page.goto("/books/series");
  await expect(page.locator(".series-started-line")).toHaveCount(0);
});

/** Puts `markup` where the page's <main> is: a state the shared database can't produce on demand. */
async function swapMain(page: Page, markup: string) {
  // After hydration: a swap before it is a mismatch, and React draws its own tree over it.
  await hydrated(page.locator(".started-verbs button").first());
  await page.evaluate((m) => { document.querySelector("main")!.outerHTML = m; }, markup);
}

test("the error state: a neutral line and a real Try again, never red; the floor (AC-6)", ONCE, async ({ page }, info) => {
  for (const [width, height] of [[360, 780], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/books/started");
    await swapMain(page, renderToStaticMarkup(StartedError({ error: new Error("boom"), reset: () => {} })));
    await expect(page.locator("main").getByRole("alert")).toHaveText("× Couldn't load the series you've started.");
    const retry = page.getByRole("button", { name: "Try again", exact: true });
    await expect(retry).toBeVisible();
    expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(24);
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, AXE);
    expect(await contrastFailures(page), `${width}px`).toEqual([]);
    await expectNoDanger(page);
    await screenshot(page, info, `started-series-error-${width}`);
  }
});

test("the loading skeleton's row is the loaded row's size, within 2px, on a phone and the desktop (AC-6)", ONCE, async ({ page }, info) => {
  for (const [width, height] of [[360, 780], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/books/started");
    await expect(row(page, "f")).toBeVisible();
    const loaded = (await row(page, "f").boundingBox())!;
    await swapMain(page, renderToStaticMarkup(createElement(StartedLoading)));
    await expect(page.locator(".started-sk-row").first()).toBeVisible();
    const sk = (await page.locator(".started-sk-row").first().boundingBox())!;
    expect(Math.abs(sk.height - loaded.height), `${width}px: skeleton ${sk.height}px, loaded ${loaded.height}px`).toBeLessThanOrEqual(2);
    await screenshot(page, info, `started-series-loading-${width}`);
  }
});
