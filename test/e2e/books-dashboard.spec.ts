// @area: books
// Task 2.2 (F-22; D-37, D-40; STYLE_GUIDE §14.1, §14.2, §14.6): the books dashboard in a real
// browser. The five slots in order, reading, *Between books* with and without a finish, an empty
// plan, the strip's figure against 2.1's and past capacity in amber, *2026 so far*, the primary
// inside the bottom 96px, no sideways scroll, nothing on --danger and no "behind", the 1280 side
// rail and On deck's Plan reveal (fine pointer and touch), the verbs' writes with Undo, the
// loading state's geometry, axe and contrast, and the feel-pass screenshots in every project.
//
// The dashboard reads the whole user, so the books are made here under *E2E Dash* ids and
// removed after each test; any other in-progress book is parked as To read and put back after.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import Loading from "../../src/app/books/loading";
import { today } from "../../src/lib/finish-date";
import { kWords } from "../../src/lib/plan-rail";
import { testSql, type TestSql } from "../db";
import {
  FEEL, atRest, computedStyle, contrastFailures, expectNoAxeViolations, expectNoDanger, expectNoHorizontalScroll, hydrated, routeCovers, screenshot,
  tokenColour,
} from "./helpers";

// A check with no layout in it: runs once, in w390-light.
const ONCE = { tag: "@at-w390-light" };
const DESK = { tag: "@at-w1280-light" };
const TOUCH = { tag: "@at-w390-touch" };

const AXE = [
  "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role", "aria-prohibited-attr",
  "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria", "target-size", "label",
  "heading-order", "list", "listitem", "definition-list", "dlitem",
];

// This quarter and this year, from the Eastern day, as the page has them.
const DAY = today();
const YEAR = Number(DAY.slice(0, 4));
const Q = Math.floor((Number(DAY.slice(5, 7)) - 1) / 3) + 1;
const PERIOD = `${YEAR}-Q${Q}`;
const daysAgo = (n: number) => new Date(Date.parse(`${DAY}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

const HERO = "E2E Dash Hero";
// Long enough to wrap to two lines on a 112px card, as the skeleton draws one.
const ONE = "E2E Dash One and the Long Title";
const TWO = "E2E Dash Two and the Long Title";
const THREE = "E2E Dash Three and the Long Title";
const DECK = ["E2E Dash Deck A", "E2E Dash Deck B", "E2E Dash Deck C", "E2E Dash Deck D"];

async function withSql<T>(work: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

/**
 * The strip's figure as the page draws it: the words planned and, past this quarter's capacity, the amber badge with
 * what is over (`QuarterStrip`). Capacity is what is read plus what the quarter's days left hold (5.21, D-203), so a
 * fixed plan runs over late in a quarter (222k did on 2026-12-09); a test expects what plan_capacity says today.
 */
const figure = (planned: number, capacity: number) =>
  `${kWords(planned)} planned${planned > capacity ? `${kWords(planned - capacity)} over` : ""}`;
/** The strip's name ends as `QuarterStrip` writes it: the plan against capacity, and what is over past it. */
const against = (planned: number, capacity: number) =>
  `${kWords(planned)} of ${kWords(capacity)} words planned${planned > capacity ? `, ${kWords(planned - capacity)} over` : ""}`;
const capacityNow = () => withSql(async (sql) => (await sql<{ capacity: number }[]>`
  SELECT capacity FROM plan_capacity WHERE user_id = ${E2E_USER} AND period = ${PERIOD}`)[0].capacity);

const clean = () => withSql(async (sql) => {
  await sql`DELETE FROM books WHERE id LIKE 'e2e-dash-%'`;
  // 2.2d's series, after its books; its follow goes with it (cascade). 2.2g's subseries go before
  // their series, and its universes after the books in them.
  await sql`DELETE FROM book_subseries WHERE id LIKE 'e2e-dash-%'`;
  await sql`DELETE FROM book_series WHERE id LIKE 'e2e-dash-%'`;
  await sql`DELETE FROM book_universes WHERE id LIKE 'e2e-dash-%'`;
  await sql`DELETE FROM authors WHERE id LIKE 'e2e-dash-%'`;
});

let parked: { book_id: string; status: string }[] = [];
test.beforeAll(async () => {
  await clean();
  parked = await withSql(async (sql) => {
    const rows = await sql<{ book_id: string; status: string }[]>`
      SELECT book_id, status FROM book_status WHERE user_id = ${E2E_USER} AND status IN ('reading', 'listening')`;
    await sql`UPDATE book_status SET status = 'to_read' WHERE user_id = ${E2E_USER} AND status IN ('reading', 'listening')`;
    // Another spec's read or plan would change what these tests count: the suite leaves none behind.
    const [left] = await sql<{ reads: number; planned: number; deck: number }[]>`
      SELECT (SELECT count(*)::int FROM book_reads WHERE user_id = ${E2E_USER}) AS reads,
             (SELECT count(*)::int FROM plan_period WHERE user_id = ${E2E_USER} AND period = ${PERIOD}) AS planned,
             (SELECT count(*)::int FROM to_read_level WHERE user_id = ${E2E_USER} AND level = 'on_deck') AS deck`;
    expect(left, "no read or plan row from another spec").toEqual({ reads: 0, planned: 0, deck: 0 });
    return rows;
  });
});
test.afterAll(async () => {
  await clean();
  await withSql(async (sql) => {
    for (const p of parked) await sql`UPDATE book_status SET status = ${p.status} WHERE user_id = ${E2E_USER} AND book_id = ${p.book_id}`;
  });
});
test.afterEach(clean);

type Seed = { reading?: boolean; between?: boolean };
/** A day `n` back, held inside this year, so *2026 so far* counts it whatever today is. */
const thisYear = (n: number) => (daysAgo(n).startsWith(`${YEAR}-`) ? daysAgo(n) : `${YEAR}-01-01`);

/**
 * The fixture: the quarter holds One (1), Two (2, read) and Three (3); four books are On deck; this
 * year has Two's read (300 pages, nine days) and a listen of *Ear* (200 pages), by two authors new
 * this year. `reading` adds the hero, Reading since 14 days ago (468 pages, 146k words). `between`
 * dates Two's finish two days ago, the latest.
 */
async function seed({ reading = false, between = false }: Seed) {
  await withSql(async (sql) => {
    await sql`INSERT INTO authors (id, name) VALUES ('e2e-dash-a1', 'Dash Author One'), ('e2e-dash-a2', 'Dash Author Two')`;
    const book = (id: string, title: string, words: number | null, pages: number | null, author: string | null = null) =>
      sql`INSERT INTO books (id, title, author_id, word_count, word_count_source, page_count)
          VALUES (${id}, ${title}, ${author}, ${words}, ${words ? "stated" : null}, ${pages})`;
    const status = (id: string, s: string, started: string | null = null) =>
      sql`INSERT INTO book_status (user_id, book_id, status, started_on, started_on_precision)
          VALUES (${E2E_USER}, ${id}, ${s}, ${started}, ${started ? "exact" : "none"})`;
    const plan = (id: string, period: string, ordinal: number | null) =>
      sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${id}, ${period},
        ${period === "on_deck" && ordinal === null ? sql`(SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = 'on_deck')` : ordinal})`;
    const read = async (id: string, on: string, started: string, format: "text" | "audio") => {
      await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, started_on, started_on_precision, format)
                VALUES (${E2E_USER}, ${id}, ${on}, 'exact', ${started}, 'exact', ${format})`;
      await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
                VALUES (${E2E_USER}, ${id}, 'read', ${on}, 'exact')`;
    };

    await book("e2e-dash-1", ONE, 92_000, 304);
    await book("e2e-dash-2", TWO, 30_000, 300, "e2e-dash-a1");
    await book("e2e-dash-3", THREE, 100_000, 372);
    await status("e2e-dash-1", "to_read");
    await status("e2e-dash-3", "to_read");
    // Two's finish: the latest one in Between books, else 20 days back, before the listen.
    const twoOn = between ? daysAgo(2) : thisYear(20);
    await read("e2e-dash-2", twoOn, between ? daysAgo(11) : thisYear(29), "text");
    await plan("e2e-dash-1", PERIOD, 1);
    await plan("e2e-dash-2", PERIOD, 2);
    await plan("e2e-dash-3", PERIOD, 3);

    await book("e2e-dash-ear", "E2E Dash Ear", 60_000, 200, "e2e-dash-a2");
    await read("e2e-dash-ear", between ? daysAgo(5) : thisYear(3), between ? daysAgo(12) : thisYear(10), "audio");

    for (const [i, title] of DECK.entries()) {
      await book(`e2e-dash-deck-${i}`, title, 80_000, 250);
      await status(`e2e-dash-deck-${i}`, "to_read");
      await plan(`e2e-dash-deck-${i}`, "on_deck", null);
    }
    if (reading) {
      await book("e2e-dash-hero", HERO, 146_000, 468);
      await status("e2e-dash-hero", "reading", daysAgo(14));
    }
  });
}

const SAGA_NAME = "E2E Dash Saga";
const SAGA = ["E2E Dash Saga One", "E2E Dash Saga Two", "E2E Dash Saga Three", "E2E Dash Saga Four"];
const sagaId = (n: number) => `e2e-dash-saga-${n}`;
/** 5.42's path, as the roadmap's Check reads it. */
const PATH_UNIVERSE = "Cosmere";
const PATH_SERIES = "The Stormlight Archive";

/**
 * 2.2d's fixture, on top of `seed`: a series followed as Reading, books 1–4 at positions 1–4.
 * One is read (40 days back); Two is read (20 days back), or, `twoInHand`, Reading since 3 days
 * back, the newest start, so the hero; Three and Four are to read. Its reads are older than
 * `seed`'s, so *Between books* still names Two of the quarter. `series` names the series (`SAGA_NAME`
 * by default); `universe` puts the four books in a universe of that name, followed as Reading too (5.42).
 */
async function seedSaga({ twoInHand, universe, series = SAGA_NAME }: { twoInHand: boolean; universe?: string; series?: string }) {
  await withSql(async (sql) => {
    await sql`INSERT INTO book_series (id, name) VALUES ('e2e-dash-saga', ${series})`;
    if (universe) {
      await sql`INSERT INTO book_universes (id, name) VALUES ('e2e-dash-saga-uni', ${universe})`;
      await sql`INSERT INTO universe_follows (user_id, universe_id, state) VALUES (${E2E_USER}, 'e2e-dash-saga-uni', 'reading')`;
    }
    for (const [i, title] of SAGA.entries()) {
      await sql`INSERT INTO books (id, title, series_id, series_position, universe_id, universe_position, page_count)
                VALUES (${sagaId(i + 1)}, ${title}, 'e2e-dash-saga', ${i + 1}, ${universe ? "e2e-dash-saga-uni" : null},
                        ${universe ? i + 1 : null}, 320)`;
    }
    const read = async (n: number, on: string) => {
      await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, format)
                VALUES (${E2E_USER}, ${sagaId(n)}, ${on}, 'exact', 'text')`;
      await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
                VALUES (${E2E_USER}, ${sagaId(n)}, 'read', ${on}, 'exact')`;
    };
    await read(1, daysAgo(40));
    if (twoInHand) {
      await sql`INSERT INTO book_status (user_id, book_id, status, started_on, started_on_precision)
                VALUES (${E2E_USER}, ${sagaId(2)}, 'reading', ${daysAgo(3)}, 'exact')`;
    } else {
      await read(2, daysAgo(20));
    }
    for (const n of [3, 4]) {
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${sagaId(n)}, 'to_read')`;
    }
    await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${E2E_USER}, 'e2e-dash-saga', 'reading')`;
  });
}

const UNIVERSE_NAME = "E2E Dash Universe";
const WSERIES_NAME = "E2E Dash Where Series";
const WSUB_NAME = "E2E Dash Where Subseries";

type Where = {
  universe?: boolean; series?: boolean; subseries?: boolean;
  /** The hero's author (Dash Author One), and how she is followed, if at all. */
  authored?: boolean; author?: "tracking" | "reading" | null; universeName?: string;
};

/**
 * 2.2g's fixture, on top of `seed({ reading: true })`: the hero in a universe, a series (stated 8
 * books) and a subseries, each with a read sibling and two unread: the universe and subseries read
 * 1 / 4, the series 1 / 8. The series is followed as Reading, so the hero has a *Next in* line too.
 */
async function seedWhere(o: Where = {}) {
  const { universe = true, series = true, subseries = true, authored = false, author = null, universeName = UNIVERSE_NAME } = o;
  await withSql(async (sql) => {
    if (universe) await sql`INSERT INTO book_universes (id, name) VALUES ('e2e-dash-uni', ${universeName})`;
    if (series) await sql`INSERT INTO book_series (id, name, total_books) VALUES ('e2e-dash-wser', ${WSERIES_NAME}, 8)`;
    if (series && subseries) await sql`INSERT INTO book_subseries (id, name, series_id) VALUES ('e2e-dash-wsub', ${WSUB_NAME}, 'e2e-dash-wser')`;
    const uni = universe ? "e2e-dash-uni" : null;
    const ser = series ? "e2e-dash-wser" : null;
    const sub = series && subseries ? "e2e-dash-wsub" : null;
    await sql`UPDATE books SET universe_id = ${uni}, series_id = ${ser}, subseries_id = ${sub},
              author_id = ${authored || author ? "e2e-dash-a1" : null} WHERE id = 'e2e-dash-hero'`;
    if (universe || series) {
      for (const n of [1, 2, 3]) {
        await sql`INSERT INTO books (id, title, universe_id, series_id, subseries_id, page_count)
                  VALUES (${`e2e-dash-w${n}`}, ${`E2E Dash Where ${n}`}, ${uni}, ${ser}, ${sub}, 300)`;
      }
      await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, format)
                VALUES (${E2E_USER}, 'e2e-dash-w1', ${daysAgo(60)}, 'exact', 'text')`;
      await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
                VALUES (${E2E_USER}, 'e2e-dash-w1', 'read', ${daysAgo(60)}, 'exact')`;
      for (const n of [2, 3]) await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${`e2e-dash-w${n}`}, 'to_read')`;
    }
    if (series) await sql`INSERT INTO series_follows (user_id, series_id, state) VALUES (${E2E_USER}, 'e2e-dash-wser', 'reading')`;
    if (author) await sql`INSERT INTO author_follows (user_id, author_id, state) VALUES (${E2E_USER}, 'e2e-dash-a1', ${author})`;
  });
}

/** Never finished, nothing planned: four books On deck and nothing else. */
async function seedEmpty() {
  await withSql(async (sql) => {
    for (const [i, title] of DECK.entries()) {
      await sql`INSERT INTO books (id, title) VALUES (${`e2e-dash-deck-${i}`}, ${title})`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${`e2e-dash-deck-${i}`}, 'to_read')`;
      await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${`e2e-dash-deck-${i}`}, 'on_deck', (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = 'on_deck'))`;
    }
  });
}

const wide = (page: Page) => page.viewportSize()!.width >= 1024;
/** The finish verb's name: the header shows *Finished it*, the thumb bar *✓ finished* (6.86). */
const finishName = (page: Page, title: string) => (wide(page) ? `Finished it, ${title}` : `Finished ${title}`);
/** The verbs on screen: the header's from 1024px, the thumb bar's below. */
const verbs = (page: Page) => page.locator(wide(page) ? ".headverbs" : ".actionbar");
const primary = (page: Page) => verbs(page).locator(wide(page) ? ":scope > :last-child" : ":scope > :first-child");
const shelfTitles = (page: Page) => page.locator('[data-slot="next"] .card-title');

async function open(page: Page) {
  await page.goto("/books");
  await hydrated(primary(page));
}

/** Nothing is red, and nothing says *behind*. */
async function expectCalm(page: Page) {
  await expectNoDanger(page);
  expect(await page.locator("body").innerText()).not.toMatch(/\bbehind\b/i);
}

/** Below 1024px the primary sits inside the bottom 96px of the viewport, on screen. */
async function expectPrimaryInThumbZone(page: Page) {
  if (wide(page)) {
    await expect(primary(page)).toBeVisible();
    return;
  }
  const vh = page.viewportSize()!.height;
  const box = (await primary(page).boundingBox())!;
  expect(box.y, "the primary's top is in the bottom 96px").toBeGreaterThanOrEqual(vh - 96);
  expect(box.y + box.height, "and it is on screen").toBeLessThanOrEqual(vh);
}

/** The UX floor's targets: thumb-bar controls 44px (48 on the tablet), nothing interactive under 24px. */
async function expectTargets(page: Page) {
  if (!wide(page)) {
    for (const c of await page.locator(".actionbar > *").all()) expect((await c.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  for (const c of await page.locator("main a:visible, main button:visible").all()) {
    const box = (await c.boundingBox())!;
    const name = (await c.getAttribute("aria-label")) ?? (await c.textContent());
    expect(box.height, `${name} height`).toBeGreaterThanOrEqual(24);
    expect(box.width, `${name} width`).toBeGreaterThanOrEqual(24);
  }
}

async function floor(page: Page) {
  await expectNoHorizontalScroll(page);
  await expectCalm(page);
  await expectPrimaryInThumbZone(page);
  await expectTargets(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
}

test.describe("reading", () => {
  test.beforeEach(() => seed({ reading: true }));

  test("the five slots in order, Now holding the book in hand, and the UX floor (AC-1, AC-5)", FEEL, async ({ page }, info) => {
    await open(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Books");
    const slots = await page.locator("main [data-slot]").evaluateAll((els) => els.map((el) => el.getAttribute("data-slot")));
    expect(slots).toEqual(["now", "next", "position", "situation", "rollup"]);
    await expect(page.locator(".now-name")).toHaveText(HERO);
    await expect(page.locator(".now-kick")).toHaveText("Reading now");
    await expect(page.locator(".dash-lede")).toHaveText(`Two weeks into ${HERO}.`);
    await expect(page.locator(".now-foot")).toHaveText(/^Started .+ · about 18 evenings at your pace$/);
    await expect(page.locator(".now-pages")).toHaveText("468 pages");
    // No position, no meter, until 2.1b (Q1); Log progress waits, and says why.
    await expect(page.locator(".now-hero meter, .now-hero [role=meter], .now-hero .meter")).toHaveCount(0);
    const log = verbs(page).getByRole("button", { name: wide(page) ? "Log pages" : "Log progress" });
    await expect(log).toHaveAttribute("aria-disabled", "true");
    await expect(log).toHaveAttribute("title", "Logging pages arrives with sessions (2.1b)");
    await floor(page);
    await screenshot(page, info, "books-reading");
  });

  test("Up next in Qn lists the quarter's to-read books in order, skipping the read one (AC-2)", ONCE, async ({ page }) => {
    await open(page);
    await expect(page.locator('[data-slot="next"] h2')).toHaveText(`Up next in Q${Q}`);
    await expect(shelfTitles(page)).toHaveText([`1. ${ONE}`, `3. ${THREE}`]);
  });

  test("Reorder opens 1.9's reorder for this quarter (AC-2)", ONCE, async ({ page }) => {
    await open(page);
    await page.getByRole("link", { name: "Reorder" }).click();
    await page.waitForURL(`**/books/status?tab=next#plan-${PERIOD}`);
    const quarter = page.locator(`section[aria-labelledby="plan-${PERIOD}"]`);
    await expect(quarter).toBeVisible();
    await expect(quarter.locator(".qtitle")).toHaveText([ONE, THREE]);
  });

  test("a Listening hero carries the headphones glyph (AC-2)", ONCE, async ({ page }) => {
    await withSql((sql) => sql`UPDATE book_status SET status = 'listening' WHERE user_id = ${E2E_USER} AND book_id = 'e2e-dash-hero'`);
    await open(page);
    await expect(page.locator(".now-kick")).toHaveText(/^Listening now/);
    await expect(page.locator(".now-kick").getByRole("img", { name: "Listening" })).toBeVisible();
  });

  // Task 1.17b (D-131): the status control on Now. It writes nothing until a test says so.
  const hero = () => withSql(async (sql) => ({
    status: (await sql`SELECT status, started_on::text AS started_on FROM book_status WHERE user_id = ${E2E_USER} AND book_id = 'e2e-dash-hero'`)[0],
    reads: [...await sql`SELECT started_on::text AS started_on, finished_on::text AS finished_on FROM read_events
                         WHERE user_id = ${E2E_USER} AND book_id = 'e2e-dash-hero'`].map((r) => ({ ...r })),
  }));

  test("Now carries the status control: Started opens a picker with 44px options on the phone, focus comes back, the floor holds (1.17b, AC-5, AC-6)", FEEL, async ({ page }, info) => {
    await open(page);
    const now = page.locator(".now-hero");
    const toggle = now.locator(".status-toggle");
    await hydrated(toggle);
    await expect(toggle).toHaveText("Status: reading");
    // No row menu on the dashboard.
    await expect(now.locator(".row-more-btn")).toHaveCount(0);
    await toggle.click();
    await expect(now.getByRole("group", { name: `Status of ${HERO}` })).toBeVisible();
    const started = now.getByRole("button", { name: /^Started / });
    await started.click();
    const group = now.getByRole("group", { name: "Started" });
    await expect(group.getByRole("radio", { name: "Pick a date" })).toBeChecked();
    if (page.viewportSize()!.width < 768) {
      for (const radio of await group.getByRole("radio").all()) {
        // The option is the label around the input, which sits inside its border.
        expect((await radio.locator("xpath=..").boundingBox())!.height, "a picker option").toBeGreaterThanOrEqual(44);
      }
    }
    await floor(page);
    await screenshot(page, info, "books-now-control");
    await page.keyboard.press("Escape");
    await expect(group).toHaveCount(0);
    await expect(started).toBeFocused();
  });

  test("Now: switching to Listening saves and opens nothing; Undo puts Reading back (1.17b, AC-1)", ONCE, async ({ page }) => {
    await open(page);
    const now = page.locator(".now-hero");
    await hydrated(now.locator(".status-toggle"));
    await now.locator(".status-toggle").click();
    await now.getByRole("button", { name: "Listening", exact: true }).click();
    await expect.poll(async () => (await hero()).status.status).toBe("listening");
    expect((await hero()).status.started_on).toBe(daysAgo(14));
    await expect(now.getByRole("group", { name: "Started" })).toHaveCount(0);
    await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
    await expect.poll(async () => (await hero()).status.status).toBe("reading");
  });

  test("Now: Read opens both; a start after the finish is refused and writes nothing; confirming writes one read with both dates (1.17b, AC-1)", ONCE, async ({ page }) => {
    const posts: string[] = [];
    page.on("request", (r) => { if (r.method() === "POST" && r.url().includes("/api/progress/")) posts.push(r.url()); });
    await open(page);
    const now = page.locator(".now-hero");
    await hydrated(now.locator(".status-toggle"));
    await now.locator(".status-toggle").click();
    await now.getByRole("button", { name: "Read", exact: true }).click();
    const finished = now.getByRole("group", { name: "Finished" });
    await expect(now.getByRole("group", { name: "Started" })).toBeVisible();
    await expect(finished.getByRole("radio", { name: "Today" })).toBeChecked();

    await finished.getByRole("radio", { name: "Pick a date" }).check();
    await now.getByLabel("Finished on").fill(daysAgo(20));
    await expect(now.locator(".sheet-reason").first()).toHaveText("That's after the day you finished.");
    const save = now.getByRole("button", { name: "Save" });
    await expect(save).toHaveAttribute("aria-disabled", "true");
    // aria-disabled is not disabled: the click lands, and sends nothing.
    await save.click({ force: true });
    expect(posts).toEqual([]);
    expect(await hero()).toEqual({ status: { status: "reading", started_on: daysAgo(14) }, reads: [] });

    await finished.getByRole("radio", { name: "Today" }).check();
    await save.click();
    await expect.poll(async () => (await hero()).reads).toEqual([{ started_on: daysAgo(14), finished_on: DAY }]);
    expect((await hero()).status.status).toBe("read");
  });

  test("the strip's figure is 2.1's for the quarter, and 2026 so far is three counts, all this year (AC-1, AC-3)", ONCE, async ({ page }) => {
    const [cap] = await withSql((sql) => sql<{ planned_words: number; books: number; read_books: number; capacity: number }[]>`
      SELECT planned_words, books, read_books, capacity FROM plan_capacity WHERE user_id = ${E2E_USER} AND period = ${PERIOD}`);
    await open(page);
    const k = (n: number) => `${Math.round(n / 1000)}k`;
    await expect(page.locator(".qhead")).toHaveText(`Q${Q} ${YEAR}${cap.read_books} of ${cap.books} read · 1 not planned`);
    await expect(page.locator(".qfig")).toHaveText(figure(cap.planned_words, cap.capacity));
    await expect(page.locator(".qfigs > :last-child")).toHaveText(`${k(cap.capacity)} this quarter`);
    // One, Two (read) and Three, 92k + 30k + 100k, and the hero, Reading with no plan row and no position, by its
    // 146k: a book in hand you didn't plan takes room in the quarter you're in (task 5.45, D-224). It counts as a
    // book there, never as read.
    expect(cap.planned_words).toBe(368_000);
    expect([cap.books, cap.read_books]).toEqual([4, 1]);

    // The roadmap Check of 5.45b: four blocks, the hero's first, grey, a link to the book and not a button. The next
    // starts where its words end, and drawing it wrote no plan row.
    const blocks = page.locator(".planrail.strip .qb");
    expect(await blocks.evaluateAll((els) => els.map((el) => el.getAttribute("data-book"))))
      .toEqual(["e2e-dash-hero", "e2e-dash-1", "e2e-dash-2", "e2e-dash-3"]);
    const hand = blocks.first();
    expect(await hand.evaluate((el) => el.tagName)).toBe("A");
    await expect(hand).toHaveAttribute("href", "/book/e2e-dash-hero");
    await expect(hand).toHaveAccessibleName(`${HERO}, 146k words left, not planned, Q${Q} ${YEAR}`);
    expect((await computedStyle(hand, ["background-color"]))["background-color"]).toBe(await tokenColour(page, "--rule-2"));
    const [first, second] = [(await hand.boundingBox())!, (await blocks.nth(1).boundingBox())!];
    // Keyboard focus shows on the grey block, a planned one and a read one: a block's own ring must not hide it.
    const brand = await tokenColour(page, "--brand");
    for (const n of [0, 1, 2]) {
      await blocks.nth(n).focus();
      expect((await computedStyle(blocks.nth(n), ["box-shadow"]))["box-shadow"], `the focus ring on block ${n + 1}`).toContain(`${brand} 0px 0px 0px 4px`);
    }
    expect(Math.abs(second.x - (first.x + first.width))).toBeLessThanOrEqual(1);
    expect(await withSql((sql) => sql`SELECT 1 FROM reading_plan WHERE book_id = 'e2e-dash-hero'`)).toHaveLength(0);

    const year = page.locator('[data-slot="rollup"]');
    await expect(year.locator("h2")).toHaveText(`${YEAR} so far`);
    await expect(year.locator("dt")).toHaveText(["books · 1 listened", "pages", "new authors"]);
    await expect(year.locator("dd")).toHaveText(["2", "500", "2"]);
  });

  // Every project: the badge is the strip's widest content, so it is checked at every width and theme.
  test("past capacity the figure is --blocked amber with what it is over, nothing is --danger, and nothing says behind (AC-3)", FEEL, async ({ page }, info) => {
    // 2M more words this quarter: far past any capacity Settings allows a quarter.
    await withSql(async (sql) => {
      await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES ('e2e-dash-big', 'E2E Dash Big', 2000000, 'stated')`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, 'e2e-dash-big', 'to_read')`;
      await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, 'e2e-dash-big', ${PERIOD}, 4)`;
    });
    await open(page);
    const fig = page.locator(".qfig.over");
    await expect(fig).toBeVisible();
    expect((await computedStyle(fig, ["color"])).color).toBe(await tokenColour(page, "--blocked"));
    await expect(fig.locator(".bdg.bl")).toHaveText(/^[\d.]+[kM] over$/);
    // The strip is the plan rail on its side (task 2.2b): the last block is past the rule and hatched in amber.
    const last = page.locator(".planrail.strip button.qb").last();
    await expect(last).toHaveClass(/\bover\b/);
    const hatch = last.locator(".ov");
    await expect(hatch).toBeVisible();
    const drawn = await hatch.evaluate((el) => {
      const s = getComputedStyle(el);
      return { image: s.backgroundImage, color: s.backgroundColor };
    });
    expect(drawn.image).toContain("repeating-linear-gradient");
    expect(drawn.color).toBe(await tokenColour(page, "--blocked-soft"));
    // A block paints only where it is drawn: a short one's 24px box must not paint over its neighbour's label.
    for (const box of await page.locator(".planrail.strip button.qb").all()) {
      expect(await box.evaluate((el) => getComputedStyle(el).backgroundClip)).toBe("padding-box");
    }
    for (const box of await page.locator(".planrail.strip button.qb").all()) {
      const r = (await box.boundingBox())!;
      expect(r.width, "a strip block is at least 24px wide").toBeGreaterThanOrEqual(24);
      expect(r.height).toBeGreaterThanOrEqual(24);
    }
    await expectCalm(page);
    await expectNoHorizontalScroll(page);
    expect(await contrastFailures(page)).toEqual([]);
    await screenshot(page, info, "books-over-capacity");
  });

  // Task 2.3 (part 3): the strip's blocks open the plan picker, a stack its list.
  const strip = (page: Page) => page.locator(".planrail.strip");
  const stripBlock = (page: Page, n: number) => strip(page).locator(`button.qb[data-book="e2e-dash-${n}"]`);
  /**
   * Three 20k books at the end of the quarter: adjacent, so one stack. The quarter is this one, whose room is its days
   * left (task 5.21, D-203), so the strip's scale is at least its 282k planned and at most a whole quarter: 20k is
   * under 24px at any of them (296 x 20 / 282 = 21px), so the three fold together whatever the day.
   */
  const seedStack = () => withSql(async (sql) => {
    for (const n of [4, 5, 6]) {
      await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${`e2e-dash-${n}`}, ${`E2E Dash Tiny ${n}`}, 20000, 'stated')`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${`e2e-dash-${n}`}, 'to_read')`;
      await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${`e2e-dash-${n}`}, ${PERIOD}, ${n})`;
    }
  });
  const ordersOf = () => withSql((sql) => sql`SELECT book_id, ordinal FROM reading_plan WHERE user_id = ${E2E_USER}
    AND period = ${PERIOD} AND book_id LIKE 'e2e-dash-%' ORDER BY ordinal`).then((rows) => rows.map((r) => [r.book_id, r.ordinal]));

  test("a strip block opens the picker for its book, the URL does not change, the rail has no form, and Esc puts focus back on it (AC-2)", ONCE, async ({ page }) => {
    await open(page);
    const one = stripBlock(page, 1);
    await hydrated(one);
    await expect(strip(page).locator("form")).toHaveCount(0);
    const url = page.url();
    await one.click();
    const sheet = page.getByRole("dialog", { name: ONE });
    await expect(sheet).toBeVisible();
    expect(page.url()).toBe(url);
    await expect(sheet.locator(".pp-chip").first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(one).toBeFocused();
  });

  // Out of the quarter into next year (no quarter yet): since task 5.34 (D-210) next year's quarters take no book
  // until two weeks before each starts.
  test("moving a block out of the quarter redraws the strip with the new total; Undo puts the book and the strip back (AC-4)", ONCE, async ({ page }) => {
    // Moving an unread book out changes what is planned, not what is read, so capacity holds through the test.
    // The hero, Reading with no plan row, counts its 146k and one book here too (task 5.45): it stays as the block moves.
    const capacity = await capacityNow();
    await open(page);
    await expect(page.locator(".qfig")).toHaveText(figure(368_000, capacity));
    await expect(page.locator(".qhead")).toContainText("1 of 4 read");
    const before = await ordersOf();
    expect(before).toEqual([["e2e-dash-1", 1], ["e2e-dash-2", 2], ["e2e-dash-3", 3]]);

    const one = stripBlock(page, 1);
    await hydrated(one);
    await one.click();
    const sheet = page.getByRole("dialog", { name: ONE });
    await sheet.getByRole("button", { name: new RegExp(`^${YEAR + 1}`) }).click();
    await sheet.getByRole("group", { name: `Quarter of ${YEAR + 1}` }).getByRole("button", { name: /^No quarter yet/ }).click();
    await sheet.getByRole("button", { name: `Move to ${YEAR + 1}` }).click();

    await expect(page.locator(".toast-label").first()).toHaveText(`Moved to ${YEAR + 1}`);
    await expect(sheet).toBeHidden();
    // The strip is drawn again without it: 276k of the quarter's 368k, three books, the block gone.
    await expect(page.locator(".qfig")).toHaveText(figure(276_000, capacity));
    await expect(page.locator(".qhead")).toContainText("1 of 3 read");
    await expect(one).toHaveCount(0);
    // The block that held focus is gone: focus lands on the strip, whose name carries the new summary.
    await expect(strip(page)).toBeFocused();
    await expect(strip(page)).toHaveAccessibleName(new RegExp(`: 1 of 3 books read, ${against(276_000, capacity)}$`));
    expect(await ordersOf()).toEqual([["e2e-dash-2", 1], ["e2e-dash-3", 2]]);

    await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
    await expect(page.locator(".qfig")).toHaveText(figure(368_000, capacity));
    await expect(one).toHaveCount(1);
    expect(await ordersOf()).toEqual(before);
  });

  // Every project: the list sheet and the picker it opens, at each width and theme, with the page's floor.
  test("a strip stack opens its list sheet, choosing a book opens its picker, and the floor holds with each open (AC-3, AC-5)", FEEL, async ({ page }, info) => {
    await seedStack();
    await open(page);
    const stack = strip(page).locator("button.stack");
    await expect(stack).toHaveCount(1);
    await hydrated(stack);
    // The strip is scaled to what is left of the quarter, so this stack draws no words early on and does later:
    // its name starts with whatever it draws (6.86).
    const shown = await stack.locator(".ql").allTextContents();
    await expect(stack).toHaveAccessibleName([...shown, "3 books, 60k words"].join(", "));
    await expect(stack).not.toHaveAttribute("aria-disabled", /.*/);
    await expect(page.locator(".qnote")).toHaveCount(0);
    // The strip is laid out in fractions of the card, so a 24px box can measure 23.98 at 360px: whole px, as axe's target-size rounds.
    const box = (await stack.boundingBox())!;
    expect(Math.round(box.height)).toBeGreaterThanOrEqual(24);
    expect(Math.round(box.width)).toBeGreaterThanOrEqual(24);
    await floor(page);

    await stack.click();
    const list = page.getByRole("dialog", { name: "3 books, 60k words" });
    await expect(list).toBeVisible();
    await expect(list.locator("ul button")).toHaveText([/^E2E Dash Tiny 4\s*20k words$/, /^E2E Dash Tiny 5\s*20k words$/, /^E2E Dash Tiny 6\s*20k words$/]);
    for (const row of await list.locator("ul button").all()) expect(Math.round((await row.boundingBox())!.height)).toBeGreaterThanOrEqual(44);
    await expectNoAxeViolations(page, [...AXE, "aria-dialog-name", "label-content-name-mismatch"], ".sheet");
    await expectNoHorizontalScroll(page);
    await expectCalm(page);
    expect(await contrastFailures(page)).toEqual([]);
    await screenshot(page, info, "books-stack-list");

    await list.getByRole("button", { name: "E2E Dash Tiny 5 20k words" }).click();
    const picker = page.getByRole("dialog", { name: "E2E Dash Tiny 5" });
    await expect(picker.locator(".pp-chip").first()).toBeVisible();
    await expectNoAxeViolations(page, [...AXE, "aria-dialog-name", "label-content-name-mismatch"], ".sheet");
    await expectNoHorizontalScroll(page);
    await expectCalm(page);
    await screenshot(page, info, "books-stack-picker");

    await page.keyboard.press("Escape");
    await expect(picker).toBeHidden();
    await expect(stack).toBeFocused();
    expect(await ordersOf()).toHaveLength(6);
  });

  // The UX floor's reduced-motion and reduced-transparency pass for the sheet a stack opens: solid --overlay, no glass.
  test("with reduced motion and reduced transparency the list sheet is solid --overlay, with a screenshot (AC-5)", ONCE, async ({ page, context }, info) => {
    await seedStack();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setEmulatedMedia", { features: [
      { name: "prefers-reduced-transparency", value: "reduce" }, { name: "prefers-reduced-motion", value: "reduce" },
    ] });
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await open(page);
      const stack = strip(page).locator("button.stack");
      await hydrated(stack);
      await stack.click();
      const list = page.getByRole("dialog", { name: "3 books, 60k words" });
      await expect(list).toBeVisible();
      expect(await list.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(await tokenColour(page, "--overlay"));
      expect(await list.evaluate((el) => getComputedStyle(el).backdropFilter)).toBe("none");
      await expectNoHorizontalScroll(page);
      await screenshot(page, info, `books-stack-list-reduced-${width}`);
      await page.keyboard.press("Escape");
      await expect(list).toBeHidden();
    }
  });

  test("✓ finished finishes the book today with Undo; Between books then names it and offers the top of the plan", ONCE, async ({ page }) => {
    await open(page);
    // The hero isn't planned: its grey block goes with the finish and comes back with Undo (task 5.45b, AC-4).
    const hand = page.locator(".planrail.strip .qb.hand");
    await expect(hand).toHaveCount(1);
    await verbs(page).getByRole("button", { name: `Finished ${HERO}` }).click();
    await expect(page.locator(".toast-label").first()).toHaveText(`${HERO}: read`);
    await expect(page.locator(".between-title")).toHaveText("Between books.");
    await expect(page.locator(".between-line")).toContainText(`You finished ${HERO} today, 468 pages in 14 days.`);
    await expect(primary(page)).toHaveAccessibleName(`Start ${ONE}`);
    await expect(hand).toHaveCount(0);
    await expect(page.locator(".qhead")).toHaveText(`Q${Q} ${YEAR}1 of 3 read`);
    await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
    await expect(page.locator(".now-name")).toHaveText(HERO);
    await expect(hand).toHaveCount(1);
    expect(await withSql((sql) => sql`SELECT status FROM book_status WHERE user_id = ${E2E_USER} AND book_id = 'e2e-dash-hero'`))
      .toEqual([{ status: "reading" }]);
  });

  test("Plan moves an On deck book to the end of the quarter, with Undo (Q3)", ONCE, async ({ page }) => {
    await open(page);
    const deck = page.locator('[data-slot="situation"]');
    await expect(deck.locator(".row-title")).toHaveText(DECK.slice(0, 3));
    await expect(deck.getByRole("link", { name: "All 4" })).toHaveAttribute("href", "/books/status?tab=next#plan-deck");
    await deck.getByRole("button", { name: `Plan ${DECK[0]} for Q${Q} ${YEAR}` }).click();
    await expect(page.locator(".toast-label").first()).toHaveText(`${DECK[0]}: planned for Q${Q} ${YEAR}`);
    await expect(shelfTitles(page)).toHaveText([`1. ${ONE}`, `3. ${THREE}`, `4. ${DECK[0]}`]);
    await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
    await expect(shelfTitles(page)).toHaveText([`1. ${ONE}`, `3. ${THREE}`]);
    await expect(deck.locator(".row-title").first()).toHaveText(DECK[0]);
  });

  test("the loading state is the loaded geometry in --sunk (AC-5)", ONCE, async ({ page }) => {
    // Task 2.2j: a card now carries the author's line, which the skeleton draws as one bar. Give the
    // shelf's books an author (a place of one line) so the loaded card is the skeleton's height.
    // The quarter's capacity is what is read plus what its days left hold (D-203), so late in a quarter its unread
    // no longer fits, the card grows an *over* badge the skeleton cannot know, and its height drifts from the
    // skeleton's. The unread is One, Three *and the Reading hero* (146k, which alone broke it from 15 Dec 2026, 17
    // days left), so all three shrink: 6k unread fits even on a quarter's last day (one day at the default 45 min x
    // 185 wpm, 8,325 words), so the card is the same whatever the date.
    await withSql(async (sql) => {
      await sql`UPDATE books SET author_id = 'e2e-dash-a1', word_count = 2000 WHERE id IN ('e2e-dash-1', 'e2e-dash-3')`;
      await sql`UPDATE books SET word_count = 2000 WHERE id = 'e2e-dash-hero'`;
      // Started today: a start in last year prints its year, and the line under the hero wraps once more than the
      // skeleton's (every 1 to 14 January, with the seed's 14 days ago).
      await sql`UPDATE book_status SET started_on = ${DAY} WHERE user_id = ${E2E_USER} AND book_id = 'e2e-dash-hero'`;
    });
    await page.setViewportSize({ width: 360, height: 780 });
    await open(page);
    await expect(page.locator(".shelf .card-sub").first()).toBeVisible();
    const measure = (selector: string) => page.locator(selector).evaluateAll((els) =>
      els.map((el) => { const r = el.getBoundingClientRect(); return { width: Math.round(r.width), height: Math.round(r.height) }; }));
    const parts = [".now-hero", ".shelf .card", ".qcard"];
    const loaded = await Promise.all(parts.map((p) => measure(p)));
    await page.evaluate((html) => { document.querySelector("main")!.outerHTML = html; }, renderToStaticMarkup(createElement(Loading)));
    const skeleton = await Promise.all(parts.map((p) => measure(p)));
    for (const [n, part] of parts.entries()) {
      const want = part === ".shelf .card" ? loaded[n].slice(0, 1) : loaded[n];
      const got = part === ".shelf .card" ? skeleton[n].slice(0, 1) : skeleton[n];
      expect(got.length, part).toBe(want.length);
      got.forEach((b, i) => {
        expect(Math.abs(b.width - want[i].width), `${part} width`).toBeLessThanOrEqual(2);
        expect(Math.abs(b.height - want[i].height), `${part} height`).toBeLessThanOrEqual(2);
      });
    }
    expect((await computedStyle(page.locator(".now-cover .sk"), ["background-color"]))["background-color"])
      .toBe(await tokenColour(page, "--sunk"));
  });
});

test.describe("between books", () => {
  test.beforeEach(() => seed({ between: true }));

  test("names the last finish, and offers the quarter's lowest-ordinal book still to read, by name (AC-1, AC-5)", FEEL, async ({ page }, info) => {
    await open(page);
    await expect(page.locator(".dash-lede")).toHaveText("No books in progress.");
    await expect(page.locator(".between-title")).toHaveText("Between books.");
    await expect(page.locator(".between-head .bdg")).toHaveText(/^✓ finished · (Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/);
    await expect(page.locator(".between-line")).toHaveText(
      new RegExp(`^You finished ${TWO} on [A-Z][a-z]+day, 300 pages in nine days\\.$`));
    await expect(page.locator(".offer-kick")).toHaveText(`Top of your Q${Q} plan`);
    await expect(page.locator(".offer-title")).toHaveText(ONE);
    await expect(primary(page)).toHaveAccessibleName(`Start ${ONE}`);
    // No finish verb with nothing in hand (§14.6).
    await expect(verbs(page).getByRole("button", { name: /^Finished/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Pick something else" })).toHaveAttribute("href", "/books/status?tab=next");
    await floor(page);
    await screenshot(page, info, "books-between");
  });

  test("the offer skips a read book: with 1 read too, it is 3 (AC-2, D-37)", ONCE, async ({ page }) => {
    await withSql((sql) => sql`UPDATE book_status SET status = 'read' WHERE user_id = ${E2E_USER} AND book_id = 'e2e-dash-1'`);
    await open(page);
    await expect(page.locator(".offer-title")).toHaveText(THREE);
    await expect(primary(page)).toHaveAccessibleName(`Start ${THREE}`);
  });

  test("Start {title} sets the offer to Reading, with Undo", ONCE, async ({ page }) => {
    await open(page);
    await primary(page).click();
    await expect(page.locator(".now-name")).toHaveText(ONE);
    await expect(page.locator(".dash-lede")).toHaveText(`Started ${ONE} today.`);
    await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
    await expect(page.locator(".between-title")).toHaveText("Between books.");
  });
});

// Task 2.2d (F-68, D-108): what is next in what you follow as Reading. Untagged tests run in
// every project (each width, light and dark, reduced motion), so their screenshots are the
// feel pass's; reduced transparency is the describe at the end of this file.
test.describe("next in what you follow as Reading (2.2d)", () => {
  test("between books, Or keep going lists book 3 once, its reason the whole path, and a named, 44px Start (AC-1, AC-4; 5.42 AC-1, AC-4)", FEEL, async ({ page }, info) => {
    await seed({ between: true });
    // 5.42: the universe and the series in it are both followed Reading and both next on book 3.
    await seedSaga({ twoInHand: false, universe: PATH_UNIVERSE, series: PATH_SERIES });
    await open(page);
    const keep = page.locator(".keep-going");
    await expect(keep.locator(".offer-kick")).toHaveText("Or keep going");
    await expect(keep.getByRole("list", { name: "Or keep going" }).getByRole("listitem")).toHaveCount(1);
    await expect(keep.locator(".keep-title")).toHaveText([SAGA[2]]);
    await expect(keep.locator(".keep-why")).toHaveText([`Next in ${PATH_UNIVERSE} › ${PATH_SERIES} · 2 of 4 read`]);
    // 5.9b, 5.42: each name on the path is a link to its page, named by the name alone; Start stays a button.
    const why = keep.locator(".keep-why");
    await expect(why.getByRole("link", { name: PATH_UNIVERSE, exact: true })).toHaveAttribute("href", "/books/universes/e2e-dash-saga-uni");
    await expect(why.getByRole("link", { name: PATH_SERIES, exact: true })).toHaveAttribute("href", "/books/series/e2e-dash-saga");
    await expect(keep.getByRole("link")).toHaveCount(2);
    // The reason wraps rather than truncating, at 360px too: nothing clipped, no ellipsis.
    expect(await why.evaluate((el) => {
      const s = getComputedStyle(el);
      return { clipped: el.scrollWidth > el.clientWidth, nowrap: s.whiteSpace === "nowrap", ellipsis: s.textOverflow === "ellipsis" };
    })).toEqual({ clipped: false, nowrap: false, ellipsis: false });
    const start = keep.getByRole("button", { name: `Start ${SAGA[2]}` });
    await expect(start).toBeVisible();
    expect((await start.boundingBox())!.height, "Start is 44px or more").toBeGreaterThanOrEqual(44);
    // The offer is still the primary, and Pick something else stays.
    await expect(page.locator(".offer-title")).toHaveText(ONE);
    await expect(primary(page)).toHaveAccessibleName(`Start ${ONE}`);
    await expect(page.getByRole("link", { name: "Pick something else" })).toBeVisible();
    // Grey: the reason is --muted, never amber or red (the floor checks --danger and 4.5:1).
    expect((await computedStyle(keep.locator(".keep-why"), ["color"])).color).toBe(await tokenColour(page, "--muted"));
    await floor(page);
    await screenshot(page, info, "books-keep-going");
  });

  test("Start sets book 3 Reading, and Undo restores to_read (AC-1)", ONCE, async ({ page }) => {
    await seed({ between: true });
    await seedSaga({ twoInHand: false });
    await open(page);
    const status = () => withSql((sql) => sql`SELECT status, started_on_precision FROM book_status
      WHERE user_id = ${E2E_USER} AND book_id = ${sagaId(3)}`);
    await page.locator(".keep-going").getByRole("button", { name: `Start ${SAGA[2]}` }).click();
    await expect(page.locator(".now-name")).toHaveText(SAGA[2]);
    expect(await status()).toEqual([{ status: "reading", started_on_precision: "exact" }]);
    // Now, reading book 3, names book 4 as next.
    await expect(page.locator(".now-next-text")).toHaveText(`Next in ${SAGA_NAME}: ${SAGA[3]}`);
    await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
    await expect(page.locator(".between-title")).toHaveText("Between books.");
    await expect(page.locator(".keep-going .keep-title")).toHaveText([SAGA[2]]);
    expect(await status()).toEqual([{ status: "to_read", started_on_precision: "none" }]);
  });

  // The Check names 390 and 1280px: the click-through runs at both.
  test("each name on Or keep going's path opens its page (5.42 AC-1)", { tag: ["@at-w390-light", "@at-w1280-light"] }, async ({ page }) => {
    await seed({ between: true });
    await seedSaga({ twoInHand: false, universe: PATH_UNIVERSE, series: PATH_SERIES });
    await open(page);
    for (const [name, url] of [
      [PATH_UNIVERSE, /\/books\/universes\/e2e-dash-saga-uni$/],
      [PATH_SERIES, /\/books\/series\/e2e-dash-saga$/],
    ] as const) {
      await page.locator(".keep-why").getByRole("link", { name, exact: true }).click();
      await expect(page).toHaveURL(url);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
      await page.goBack();
      await hydrated(primary(page));
    }
  });

  test("reading book 2, Now shows one Next in line: the series' name and book 3's title, two links (AC-1, AC-4; 5.9b)", FEEL, async ({ page }, info) => {
    await seed({ reading: true });
    await seedSaga({ twoInHand: true });
    await open(page);
    await expect(page.locator(".now-name")).toHaveText(SAGA[1]);
    await expect(page.locator(".now-next")).toHaveCount(1);
    await expect(page.locator(".now-next-text")).toHaveText(`Next in ${SAGA_NAME}: ${SAGA[2]}`);
    // The follow's name links to its page and the title to the book's sheet (3.5b); each is named by its text alone.
    const name = page.locator(".now-next").getByRole("link", { name: SAGA_NAME, exact: true });
    const title = page.locator(".now-next").getByRole("link", { name: SAGA[2], exact: true });
    await expect(name).toHaveAttribute("href", "/books/series/e2e-dash-saga");
    await expect(title).toHaveAttribute("href", `/book/${sagaId(3)}`);
    await expect(page.locator(".now-next").getByRole("link")).toHaveCount(2);
    expect((await page.locator(".now-next").boundingBox())!.height, "the line is 44px or more").toBeGreaterThanOrEqual(44);
    for (const link of [name, title]) expect((await link.boundingBox())!.height, "each link is 24px or more").toBeGreaterThanOrEqual(24);
    expect((await computedStyle(page.locator(".now-next-text"), ["color"])).color).toBe(await tokenColour(page, "--ink-2"));
    // Nothing to keep going with while a book is in hand.
    await expect(page.locator(".keep-going")).toHaveCount(0);
    await floor(page);
    await screenshot(page, info, "books-next-in");
  });

  test("Next in's name opens the series, and its title opens the book's sheet, not the series (AC-4; 5.9b)", ONCE, async ({ page }) => {
    await seed({ reading: true });
    await seedSaga({ twoInHand: true });
    await open(page);
    await page.locator(".now-next").getByRole("link", { name: SAGA_NAME, exact: true }).click();
    await expect(page).toHaveURL(/\/books\/series\/e2e-dash-saga$/);
    await page.goBack();
    await hydrated(primary(page));
    await page.locator(".now-next").getByRole("link", { name: SAGA[2], exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/book/${sagaId(3)}$`));
  });

  test("✓ finished puts book 3 On deck and its toast says so: a chip named for the book, which takes it back off (task 5.36, AC-4)", ONCE, async ({ page }) => {
    await seed({ reading: true });
    await seedSaga({ twoInHand: true });
    await open(page);
    await verbs(page).getByRole("button", { name: `Finished ${SAGA[1]}` }).click();
    await expect(page.locator(".toast-label").first()).toHaveText(`${SAGA[1]}: read`);
    const chip = page.locator(".toast").getByRole("button", { name: `Take off On deck: ${SAGA[2]}` });
    await expect(chip).toBeVisible();
    await expect.poll(() => withSql((sql) => sql`SELECT period FROM reading_plan WHERE user_id = ${E2E_USER} AND book_id = ${sagaId(3)}`))
      .toEqual([{ period: "on_deck" }]);
    await chip.click();
    await expect(page.locator(".toast-label").first()).toHaveText(`${SAGA[2]}: off On deck`);
    await expect.poll(() => withSql((sql) => sql`SELECT period FROM reading_plan WHERE user_id = ${E2E_USER} AND book_id = ${sagaId(3)}`))
      .toEqual([]);
  });

  test("with nothing followed as Reading, there is no Next in and no Or keep going", ONCE, async ({ page }) => {
    await seed({ between: true });
    await seedSaga({ twoInHand: false });
    await withSql((sql) => sql`UPDATE series_follows SET state = 'tracking' WHERE user_id = ${E2E_USER} AND series_id = 'e2e-dash-saga'`);
    await open(page);
    await expect(page.locator(".between-title")).toHaveText("Between books.");
    await expect(page.locator(".keep-going, .now-next")).toHaveCount(0);
  });
});

// Task 2.2g (F-72, D-119, D-108): where the book sits, one row per level, read / total from the progress
// views. Task 6.21 (TASK-137, MR-D19) redrew it as frames E1–E6 of design/MR-E-Review-1.dc.html: a mono kind
// key per row, each deeper level stepped in 10px, fixed meter and count columns, inside Now's band (under the
// cover and text on the phone, in the text column from 768px). FEEL tests run at every width, light and dark;
// the 834px frame is set by hand (no project has it).
test.describe("where the book sits (2.2g, 6.21)", () => {
  const rowsOf = (page: Page) => page.locator(".now-where li");
  const names = (page: Page) => page.locator(".now-where-name");
  const keys = (page: Page) => page.locator(".now-where-key");
  const figures = (page: Page) => page.locator(".now-where-n");
  const box = async (selector: string, page: Page, n = 0) => (await page.locator(selector).nth(n).boundingBox())!;
  /** The ladder's geometry (E1–E6): an 84px key column, each deeper key stepped in 10px, 52px meters, one name column, one count column. */
  async function expectLadder(page: Page, depths: number[]) {
    const pad = await keys(page).evaluateAll((els) => els.map((el) => parseFloat(getComputedStyle(el).paddingLeft)));
    expect(pad, "each deeper level steps in 10px").toEqual(depths.map((d) => d * 10));
    const columns = await rowsOf(page).evaluateAll((lis) => lis.map((li) => {
      const r = (sel: string) => li.querySelector(sel)!.getBoundingClientRect();
      return { key: r(".now-where-key").width, name: r(".now-where-name").left, meter: r(".emeter").width,
        meterLeft: r(".emeter").left, count: r(".now-where-n").right };
    }));
    for (const c of columns) {
      expect(c.key, "the key column is 84px").toBeCloseTo(84, 0);
      expect(c.meter, "the meter is 52px at every width").toBeCloseTo(52, 0);
    }
    // One grid: every row's name, meter and count start or end on the same line, whatever its figure's length.
    for (const k of ["name", "meterLeft", "count"] as const) {
      expect(new Set(columns.map((c) => Math.round(c[k]))).size, `the ${k} column lines up`).toBe(1);
    }
  }
  /** The views' figures for the fixture's universe, series and subseries, as the rows write them. */
  const viewFigures = () => withSql(async (sql) => {
    const [u] = await sql`SELECT books_read::int AS r, books_listed::int AS t FROM universe_progress WHERE user_id = ${E2E_USER} AND universe_id = 'e2e-dash-uni'`;
    const [s] = await sql`SELECT books_read::int AS r, total_books::int AS t FROM series_progress WHERE user_id = ${E2E_USER} AND series_id = 'e2e-dash-wser'`;
    const [b] = await sql`SELECT books_read::int AS r, books_listed::int AS t FROM subseries_progress WHERE user_id = ${E2E_USER} AND subseries_id = 'e2e-dash-wsub'`;
    return [u, s, b].map((v) => `${v.r} / ${v.t}`);
  });

  test.beforeEach(() => seed({ reading: true }));

  test("a book in a universe, a series and a subseries draws three rows in order, keyed and stepped in, each read / total its view's, filled with --ready (AC-1, AC-4, AC-5; TASK-137 AC-1, AC-4, AC-5)", FEEL, async ({ page }, info) => {
    await seedWhere();
    await open(page);
    await expect(rowsOf(page)).toHaveCount(3);
    await expect(names(page)).toHaveText([UNIVERSE_NAME, WSERIES_NAME, WSUB_NAME]);
    // The key is a word for a screen reader, drawn in capitals (E1).
    await expect(keys(page)).toHaveText(["Universe", "Series", "Subseries"]);
    await expect(keys(page)).toHaveText(["UNIVERSE", "SERIES", "SUBSERIES"], { useInnerText: true });
    await expectLadder(page, [0, 1, 2]);
    // Each deeper key's elbow is a --rule-2 hairline, left and bottom, before its word (E1).
    await expect(page.locator(".now-where-key .now-where-elbow")).toHaveCount(2);
    const rule2 = await tokenColour(page, "--rule-2");
    for (const elbow of await page.locator(".now-where-elbow").all()) {
      const s = await computedStyle(elbow, ["border-left-color", "border-bottom-color", "border-left-width", "border-bottom-width"]);
      expect(s).toEqual({ "border-left-color": rule2, "border-bottom-color": rule2, "border-left-width": "1px", "border-bottom-width": "1px" });
    }
    const [elbow1, key1] = [await box(".now-where-elbow", page), await box(".now-where-key", page, 1)];
    expect(elbow1.x + elbow1.width, "the elbow sits in the key's step, before its word").toBeLessThanOrEqual(key1.x + 10 + 0.5);
    const want = await viewFigures();
    expect(want).toEqual(["1 / 4", "1 / 8", "1 / 4"]);
    await expect(figures(page)).toHaveText(want);

    // Every meter fills with --ready; the track is outlined in --faint-deco; 1 of 4 is a quarter of it.
    const ready = await tokenColour(page, "--ready");
    const deco = await tokenColour(page, "--faint-deco");
    for (const fill of await page.locator(".now-where .emeter i").all()) {
      expect((await computedStyle(fill, ["background-color"]))["background-color"]).toBe(ready);
    }
    expect((await computedStyle(page.locator(".now-where .emeter").first(), ["box-shadow"]))["box-shadow"]).toContain(deco);
    const track = (await page.locator(".now-where .emeter").first().boundingBox())!;
    const fill = (await page.locator(".now-where .emeter i").first().boundingBox())!;
    expect(Math.abs(fill.width - track.width / 4), "1 / 4 fills a quarter of the track").toBeLessThanOrEqual(1);
    const eighth = (await page.locator(".now-where .emeter i").nth(1).boundingBox())!;
    expect(Math.abs(eighth.width - track.width / 8), "1 / 8 fills an eighth").toBeLessThanOrEqual(1);

    // Inside Now's band, above Next in (the series is followed as Reading). On the phone under the cover and
    // the text, the band's whole width (E1); from 768px in the text column, under the page count, capped at
    // --lens-max (E5, E6).
    await expect(page.locator(".now-band > .now-where")).toHaveCount(1);
    const where = await box(".now-where", page);
    const band = await box(".now-band", page);
    const cover = await box(".now-cover", page);
    const body = await box(".now-body", page);
    const next = await box(".now-next", page);
    expect(where.y + where.height).toBeLessThanOrEqual(band.y + band.height + 1);
    expect(next.y).toBeGreaterThanOrEqual(where.y + where.height - 1);
    if (page.viewportSize()!.width < 768) {
      expect(where.y).toBeGreaterThanOrEqual(Math.max(cover.y + cover.height, body.y + body.height) - 1);
      expect(Math.abs(where.x - cover.x), "the rows start where the cover does").toBeLessThanOrEqual(1);
    } else {
      expect(where.y).toBeGreaterThanOrEqual(body.y + body.height - 1);
      expect(Math.abs(where.x - body.x), "the rows start in the text column").toBeLessThanOrEqual(1);
      expect(where.x).toBeGreaterThanOrEqual(cover.x + cover.width);
      expect(where.width).toBeLessThanOrEqual(480 + 0.5);
    }
    // The rollup's type, not the hero's: 12/16, the key 11px mono.
    const style = (selector: string) => page.locator(selector).first().evaluate((el) => {
      const s = getComputedStyle(el);
      return { size: parseFloat(s.fontSize), line: parseFloat(s.lineHeight), family: s.fontFamily };
    });
    expect(await style(".now-where-name")).toMatchObject({ size: 12, line: 16 });
    const key = await style(".now-where-key");
    expect(key.size).toBe(11);
    expect(key.family).toBe((await style(".now-where-n")).family);
    expect((await style(".now-where-name")).size).toBeLessThan((await style(".now-name")).size);

    // The five slots keep their order.
    const slots = await page.locator("main [data-slot]").evaluateAll((els) => els.map((el) => el.getAttribute("data-slot")));
    expect(slots).toEqual(["now", "next", "position", "situation", "rollup"]);
    await floor(page);
    await screenshot(page, info, "books-where");
  });

  // Task 5.9, 3 of 3 (TASK-125, AC-2) made the names links: the universe's and the series' to their own pages,
  // named by the level; a subseries has no page, so its name stays text. Still no button, the meter still hidden.
  test("the universe and series names link to their pages, the subseries is text, no button, the meter hidden from a screen reader (AC-1; TASK-125 AC-2)", ONCE, async ({ page }) => {
    await seedWhere();
    await open(page);
    const where = page.getByRole("list", { name: "Where this book sits" });
    await expect(where.getByRole("listitem")).toHaveCount(3);
    await expect(where.getByRole("link")).toHaveCount(2);
    await expect(where.getByRole("link", { name: UNIVERSE_NAME, exact: true })).toHaveAttribute("href", "/books/universes/e2e-dash-uni");
    await expect(where.getByRole("link", { name: WSERIES_NAME, exact: true })).toHaveAttribute("href", "/books/series/e2e-dash-wser");
    await expect(names(page).nth(2).locator("a")).toHaveCount(0);
    await expect(page.locator(".now-where button")).toHaveCount(0);
    await expect(page.locator('.now-where .emeter[aria-hidden="true"]')).toHaveCount(3);
    await expect(page.locator(".now-where .emeter:not([aria-hidden])")).toHaveCount(0);
    // The series line opens the series' own page.
    await where.getByRole("link", { name: WSERIES_NAME, exact: true }).click();
    await expect(page).toHaveURL(/\/books\/series\/e2e-dash-wser$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(WSERIES_NAME);
  });

  test("a book in a series alone draws one row (AC-1)", ONCE, async ({ page }) => {
    await seedWhere({ universe: false, subseries: false });
    await open(page);
    await expect(names(page)).toHaveText([WSERIES_NAME]);
    await expect(figures(page)).toHaveText(["1 / 8"]);
  });

  test("a standalone by an author nobody follows draws none, and one at tracking none (AC-1, AC-2)", ONCE, async ({ page }) => {
    await seedWhere({ universe: false, series: false, authored: true });
    await open(page);
    await expect(page.locator(".now-name")).toHaveText(HERO);
    await expect(page.locator(".now-where")).toHaveCount(0);
    await withSql((sql) => sql`INSERT INTO author_follows (user_id, author_id, state) VALUES (${E2E_USER}, 'e2e-dash-a1', 'tracking')`);
    await open(page);
    await expect(page.locator(".now-where")).toHaveCount(0);
  });

  test("a standalone by an author followed Reading draws the author's row (AC-1)", FEEL, async ({ page }, info) => {
    await seedWhere({ universe: false, series: false, author: "reading" });
    await open(page);
    await expect(names(page)).toHaveText(["Dash Author One"]);
    await expect(keys(page)).toHaveText(["AUTHOR"], { useInnerText: true });
    await expectLadder(page, [0]);
    const [a] = await withSql((sql) => sql`SELECT books_read::int AS r, books_listed::int AS t FROM author_progress WHERE user_id = ${E2E_USER} AND author_id = 'e2e-dash-a1'`);
    await expect(figures(page)).toHaveText([`${a.r} / ${a.t}`]);
    await floor(page);
    await screenshot(page, info, "books-where-author");
  });

  test("with a universe, an author followed Reading draws no author row; without one, the author, series, subseries (AC-2)", ONCE, async ({ page }) => {
    await seedWhere({ author: "reading" });
    await open(page);
    await expect(names(page)).toHaveText([UNIVERSE_NAME, WSERIES_NAME, WSUB_NAME]);
    await withSql((sql) => sql`UPDATE books SET universe_id = NULL WHERE id LIKE 'e2e-dash-%'`);
    await open(page);
    await expect(names(page)).toHaveText(["Dash Author One", WSERIES_NAME, WSUB_NAME]);
    // The author stands where the universe would, and the series and subseries step in under it (6.21).
    await expect(keys(page)).toHaveText(["Author", "Series", "Subseries"]);
    await expectLadder(page, [0, 1, 2]);
    await withSql((sql) => sql`UPDATE author_follows SET state = 'tracking' WHERE user_id = ${E2E_USER}`);
    await open(page);
    await expect(names(page)).toHaveText([WSERIES_NAME, WSUB_NAME]);
    // With no outer level, the series is the outermost: it doesn't step in.
    await expect(keys(page)).toHaveText(["Series", "Subseries"]);
    await expectLadder(page, [0, 1]);
  });

  test("a level set to Not following still draws its row, with the same figure (AC-3)", ONCE, async ({ page }) => {
    await seedWhere();
    await withSql(async (sql) => {
      await sql`INSERT INTO universe_follows (user_id, universe_id, state) VALUES (${E2E_USER}, 'e2e-dash-uni', 'off')`;
      await sql`UPDATE series_follows SET state = 'off' WHERE user_id = ${E2E_USER}`;
      await sql`INSERT INTO subseries_follows (subseries_id, state) VALUES ('e2e-dash-wsub', 'off')`;
    });
    await open(page);
    await expect(names(page)).toHaveText([UNIVERSE_NAME, WSERIES_NAME, WSUB_NAME]);
    await expect(figures(page)).toHaveText(["1 / 4", "1 / 8", "1 / 4"]);
  });

  test("a Listening book draws the rows a Reading one does (AC-3)", ONCE, async ({ page }) => {
    await seedWhere();
    await withSql((sql) => sql`UPDATE book_status SET status = 'listening' WHERE user_id = ${E2E_USER} AND book_id = 'e2e-dash-hero'`);
    await open(page);
    await expect(page.locator(".now-kick")).toHaveText(/^Listening now/);
    await expect(names(page)).toHaveText([UNIVERSE_NAME, WSERIES_NAME, WSUB_NAME]);
  });

  test("✓ finished then Undo leaves the rows as they were; Between books draws none (AC-1, AC-4)", ONCE, async ({ page }) => {
    await seedWhere();
    await open(page);
    const before = await rowsOf(page).allInnerTexts();
    expect(before).toHaveLength(3);
    await verbs(page).getByRole("button", { name: `Finished ${HERO}` }).click();
    await expect(page.locator(".between-title")).toHaveText("Between books.");
    await expect(page.locator(".now-where")).toHaveCount(0);
    await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
    await expect(page.locator(".now-name")).toHaveText(HERO);
    expect(await rowsOf(page).allInnerTexts()).toEqual(before);
  });

  test("a long universe name wraps at 360px: every level drawn, no sideways scroll, the key, figure and meter stay whole (AC-5; TASK-137 AC-3)", ONCE, async ({ page }) => {
    const long = `E2E Dash ${"Supercalifragilisticexpialidocious ".repeat(3)}Universe`;
    expect(long.length).toBeGreaterThanOrEqual(40);
    await seedWhere({ universeName: long });
    await page.setViewportSize({ width: 360, height: 780 });
    await open(page);
    await expectNoHorizontalScroll(page);
    await expect(names(page)).toHaveText([long, WSERIES_NAME, WSUB_NAME]);
    await expect(keys(page)).toHaveText(["Universe", "Series", "Subseries"]);
    await expectLadder(page, [0, 1, 2]);
    const hero = await box(".now-hero", page);
    for (const row of await rowsOf(page).all()) {
      const r = (await row.boundingBox())!;
      expect(r.x + r.width).toBeLessThanOrEqual(hero.x + hero.width + 1);
    }
    // The long name wraps rather than pushing its figure out: its link is taller than its one-line 24px box.
    expect((await box(".now-where-name a", page)).height).toBeGreaterThan(24);
    await expect(figures(page).first()).toBeVisible();
    await expect(figures(page).first()).toHaveText("1 / 4");
  });

  test("a full Up next shelf and the rows together: no sideways scroll at 360px (AC-1)", ONCE, async ({ page }) => {
    await seedWhere();
    await withSql(async (sql) => {
      for (let n = 1; n <= 4; n++) {
        await sql`INSERT INTO books (id, title, page_count) VALUES (${`e2e-dash-shelf-${n}`}, ${`E2E Dash Shelf ${n}`}, 250)`;
        await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${`e2e-dash-shelf-${n}`}, 'to_read')`;
        await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${`e2e-dash-shelf-${n}`}, ${PERIOD}, ${3 + n})`;
      }
    });
    await page.setViewportSize({ width: 360, height: 780 });
    await open(page);
    await expect(page.locator(".shelf .card")).toHaveCount(6);
    await expectNoHorizontalScroll(page);
  });

  test("the 834px frame: three rows, no sideways scroll, a screenshot by hand (AC-1)", ONCE, async ({ page }, info) => {
    await seedWhere();
    await page.setViewportSize({ width: 834, height: 1112 });
    await open(page);
    await expect(rowsOf(page)).toHaveCount(3);
    await expectNoHorizontalScroll(page);
    // E5: the ladder in the text column, beside the cover, its meters 52px as on the phone.
    await expectLadder(page, [0, 1, 2]);
    expect((await box(".now-where", page)).x).toBeGreaterThanOrEqual((await box(".now-cover", page)).x + (await box(".now-cover", page)).width);
    await screenshot(page, info, "books-where-834");
  });

  test("Between books draws no rows (AC-1)", ONCE, async ({ page }) => {
    await seedWhere();
    await withSql((sql) => sql`UPDATE book_status SET status = 'to_read' WHERE user_id = ${E2E_USER} AND status IN ('reading', 'listening')`);
    await open(page);
    await expect(page.locator(".between-title")).toHaveText("Between books.");
    await expect(page.locator(".now-where")).toHaveCount(0);
  });
});

// Task 2.2j (D-134, F-75): the author, then the universe, then the series and number, on every
// books row. The same line on On deck, *Up next*, the status tab and the Library.
const COVENANT = "The Chronicles of Thomas Covenant the Unbeliever";
const ALLOY = "The Alloy of Law";
const ALLOY_LINE = "Brandon Sanderson · Cosmere · Mistborn #4";
const COVENANT_LINE = `Stephen R. Donaldson · ${COVENANT} #1`;
const COVENANT_BOOK = "E2E Place Lord Foul's Bane";

/**
 * On top of `seed({ reading: true })`: *The Alloy of Law* (Brandon Sanderson, Cosmere, Mistborn #4)
 * On deck, and *Lord Foul's Bane* (Stephen R. Donaldson, in a series with a long name and no
 * universe) On deck. The four filler On deck books go, so both are among the dashboard's three rows.
 */
async function seedPlace() {
  await withSql(async (sql) => {
    await sql`DELETE FROM books WHERE id LIKE 'e2e-dash-deck-%'`;
    await sql`INSERT INTO authors (id, name) VALUES ('e2e-dash-place-au', 'Brandon Sanderson'), ('e2e-dash-place-sd', 'Stephen R. Donaldson')`;
    await sql`INSERT INTO book_universes (id, name) VALUES ('e2e-dash-place-uni', 'Cosmere')`;
    await sql`INSERT INTO book_series (id, name, author_id) VALUES
              ('e2e-dash-place-mist', 'Mistborn', 'e2e-dash-place-au'), ('e2e-dash-place-cov', ${COVENANT}, 'e2e-dash-place-sd')`;
    await sql`INSERT INTO books (id, title, author_id, series_id, series_position, universe_id, page_count, word_count, word_count_source) VALUES
              ('e2e-dash-place-alloy', ${ALLOY}, 'e2e-dash-place-au', 'e2e-dash-place-mist', 4, 'e2e-dash-place-uni', 330, 100000, 'stated'),
              ('e2e-dash-place-cov1', ${COVENANT_BOOK}, 'e2e-dash-place-sd', 'e2e-dash-place-cov', 1, NULL, 400, 130000, 'stated')`;
    for (const id of ["e2e-dash-place-alloy", "e2e-dash-place-cov1"]) {
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${id}, 'to_read')`;
      await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${id}, 'on_deck', (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = 'on_deck'))`;
    }
  });
}

/** The Alloy and Lord Foul's Bane into the quarter, after the fixture's three: they are *Up next* cards. */
const planPlace = () => withSql(async (sql) => {
  await sql`UPDATE reading_plan SET period = ${PERIOD}, ordinal = CASE book_id WHEN 'e2e-dash-place-alloy' THEN 4 ELSE 5 END
            WHERE user_id = ${E2E_USER} AND book_id IN ('e2e-dash-place-alloy', 'e2e-dash-place-cov1')`;
});

test.describe("the book's place on its row (2.2j)", () => {
  test.beforeEach(async () => {
    await seed({ reading: true });
    await seedPlace();
  });

  const deckLine = (page: Page, title: string) => page.locator(".deck-row", { hasText: title }).locator(".row-sub");
  const cardLine = (page: Page, title: string) => page.locator('[data-slot="next"] .card', { hasText: title }).locator(".card-sub");

  test("On deck and Up next read Author · Universe · Series #n, and the floor holds (AC-1, AC-5)", FEEL, async ({ page }, info) => {
    await open(page);
    await expect(deckLine(page, ALLOY)).toHaveText(ALLOY_LINE);
    await expect(deckLine(page, COVENANT_BOOK)).toHaveText(COVENANT_LINE);
    await floor(page);
    await screenshot(page, info, "2.2j-books-on-deck");

    await planPlace();
    await open(page);
    await expect(cardLine(page, ALLOY)).toHaveText(ALLOY_LINE);
    await expect(cardLine(page, COVENANT_BOOK)).toHaveText(COVENANT_LINE);
    await floor(page);
    await screenshot(page, info, "2.2j-books-up-next");
  });

  // Task 5.9b, 1 of 3 (TASK-140, F-38, AC-1, AC-2, AC-3, AC-5): the Up next cards' names are links.
  const hrefsOf = (line: ReturnType<Page["locator"]>) =>
    line.getByRole("link").evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute("href")]));
  const ALLOY_LINKS = [
    ["Brandon Sanderson", "/books/authors/e2e-dash-place-au"], ["Cosmere", "/books/universes/e2e-dash-place-uni"],
    ["Mistborn", "/books/series/e2e-dash-place-mist"],
  ];

  test("the Up next cards link the author, universe and series; a book with no series draws no series link (AC-1, AC-2, AC-3, AC-5)", FEEL, async ({ page }, info) => {
    // Three is a standalone by an author: its card has the author link and nothing else.
    await withSql((sql) => sql`UPDATE books SET author_id = 'e2e-dash-a1' WHERE id = 'e2e-dash-3'`);
    await planPlace();
    await open(page);
    expect(await hrefsOf(cardLine(page, ALLOY))).toEqual(ALLOY_LINKS);
    // The series link is named by the series alone: the #4 is outside it.
    await expect(cardLine(page, ALLOY).getByRole("link", { name: "Mistborn", exact: true })).toBeVisible();
    expect(await hrefsOf(cardLine(page, COVENANT_BOOK))).toEqual([
      ["Stephen R. Donaldson", "/books/authors/e2e-dash-place-sd"], [COVENANT, "/books/series/e2e-dash-place-cov"],
    ]);
    await expect(cardLine(page, THREE)).toHaveText("Dash Author One");
    expect(await hrefsOf(cardLine(page, THREE))).toEqual([["Dash Author One", "/books/authors/e2e-dash-a1"]]);
    // A book with no author, series or universe has no line at all, as before.
    await expect(page.locator('[data-slot="next"] .card', { hasText: ONE }).locator(".card-sub")).toHaveCount(0);
    // The card's own link is still the title alone, and no place link sits inside it.
    await expect(page.locator('[data-slot="next"] .card', { hasText: ALLOY }).locator("a a")).toHaveCount(0);
    await expect(page.locator('[data-slot="next"] .card', { hasText: ALLOY }).locator(".card-title").getByRole("link"))
      .toHaveAttribute("href", "/book/e2e-dash-place-alloy");
    await floor(page);
    await screenshot(page, info, "5.9b-books-up-next-links");
  });

  test("a place link opens its page and the card's title still opens the book (AC-4)", ONCE, async ({ page }) => {
    await planPlace();
    await open(page);
    const alloy = () => page.locator('[data-slot="next"] .card', { hasText: ALLOY });
    for (const [name, url] of [
      ["Brandon Sanderson", /\/books\/authors\/e2e-dash-place-au$/],
      ["Cosmere", /\/books\/universes\/e2e-dash-place-uni/],
      ["Mistborn", /\/books\/series\/e2e-dash-place-mist$/],
    ] as const) {
      await alloy().locator(".card-sub").getByRole("link", { name, exact: true }).click();
      await expect(page).toHaveURL(url);
      await page.goBack();
      await hydrated(primary(page));
    }
    await alloy().locator(".card-title").getByRole("link").click();
    await expect(page).toHaveURL(/\/book\/e2e-dash-place-alloy$/);
  });

  test("the status tab's Up next rows link their names the same way (AC-1, AC-2, AC-5)", FEEL, async ({ page }, info) => {
    await planPlace();
    await page.goto("/books/status?tab=next");
    const line = page.locator(".qplace", { hasText: "Mistborn" });
    // Visible first: a streamed page holds its content in a hidden node until it swaps in, and a role query skips it.
    await expect(line).toBeVisible();
    await expect(line).toHaveText(ALLOY_LINE);
    expect(await hrefsOf(line)).toEqual(ALLOY_LINKS);
    for (const link of await line.getByRole("link").all()) {
      expect((await link.boundingBox())!.height, "each link is 24px or more").toBeGreaterThanOrEqual(24);
    }
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, AXE);
    expect(await contrastFailures(page)).toEqual([]);
    await screenshot(page, info, "5.9b-status-up-next-links");
  });

  test("the same book reads the same line on its status tab and in the Library (AC-1)", ONCE, async ({ page }) => {
    await page.goto("/books/status?tab=next");
    await expect(page.locator(".row-sub", { hasText: "Mistborn" })).toHaveText(ALLOY_LINE);
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, AXE);

    await page.goto("/books/list?q=Alloy");
    // The Library appends the genre when the book has one; this one has none.
    await expect(page.locator(".row-sub", { hasText: "Mistborn" })).toHaveText(ALLOY_LINE);
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, AXE);
  });

  test("a long series name wraps in full at 360px on every screen: no ellipsis, no sideways scroll (AC-4)", ONCE, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    const wraps = async (where: string, line: ReturnType<Page["locator"]>) => {
      // Visible first: a streamed page holds its content in a hidden node until it swaps in.
      await expect(line).toBeVisible();
      await expect(line).toHaveText(COVENANT_LINE);
      const m = await line.evaluate((el) => {
        const cs = getComputedStyle(el);
        return {
          overflow: cs.textOverflow, nowrap: cs.whiteSpace === "nowrap", clipped: el.scrollWidth > el.clientWidth + 1,
          // `normal` has no number: a line is then about 1.3 × the font size.
          lines: el.getBoundingClientRect().height / (parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3),
        };
      });
      expect(m.overflow, `${where}: no ellipsis`).not.toBe("ellipsis");
      expect(m.nowrap, `${where}: it may wrap`).toBe(false);
      expect(m.clipped, `${where}: nothing cut off sideways`).toBe(false);
      expect(m.lines, `${where}: it wraps to more than one line`).toBeGreaterThan(1.5);
      await expectNoHorizontalScroll(page);
    };
    await open(page);
    await wraps("On deck", deckLine(page, COVENANT_BOOK));
    await planPlace();
    await open(page);
    await wraps("Up next", cardLine(page, COVENANT_BOOK));
    await page.goto("/books/status?tab=next");
    await wraps("status tab", page.locator(".qplace", { hasText: "Covenant" }));
    await page.goto("/books/list?q=Foul");
    await wraps("Library", page.locator(".row-sub", { hasText: "Covenant" }));
  });

  test("the loading skeleton draws the card's place line (AC-5)", ONCE, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await open(page);
    await page.evaluate((html) => { document.querySelector("main")!.outerHTML = html; }, renderToStaticMarkup(createElement(Loading)));
    await expect(page.locator(".shelf .card .sk-card-sub").first()).toBeVisible();
  });
});

// Task 2.2k (D-139): with a full quarter planned, `/books` stays the width of the screen and only the
// Up next shelf scrolls, inside its own box. The bug TASK-051's check found (an absolute `.sr-only`
// ordinal escaping the row's clip and widening the page, 392 to 640px at 360 to 412px with four or more
// cards, and at 768px with seven) was fixed by 2.2g's `.shelf .card{position:relative}` (PR #213), so
// these tests keep it fixed: every card carries what 2.2j draws (two-line title, a long author,
// universe and series line) and a cover, and the shelf is as full as the width allows.
const COVER_HOST = "https://covers.e2e.test";
const COVER_PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64",
);
const FS_AUTHOR = "Dash Author With A Remarkably Long Name";
const FS_UNIVERSE = "E2E Dash Shelf Universe Of The Very Long Name";
const FS_SERIES = "E2E Dash Shelf Series Of The Very Long Name";

/**
 * On top of `seed({ reading: true })`, whose quarter holds One (1) and Three (3) to read: `cards`
 * shelf cards in all (One, Three, then new books at 4, 5, …), each with a two-line title, a cover on
 * the fake host and the long author, universe and series line. The fake host answers every cover.
 */
async function seedFullShelf(page: Page, cards: number) {
  // The covers' small copies come through wsrv.nl (D-192): answered here.
  await routeCovers(page, (route) => route.fulfill({ status: 200, contentType: "image/png", body: COVER_PIXEL }));
  await withSql(async (sql) => {
    await sql`INSERT INTO authors (id, name) VALUES ('e2e-dash-fs-au', ${FS_AUTHOR})`;
    await sql`INSERT INTO book_universes (id, name) VALUES ('e2e-dash-fs-uni', ${FS_UNIVERSE})`;
    await sql`INSERT INTO book_series (id, name) VALUES ('e2e-dash-fs-ser', ${FS_SERIES})`;
    for (const [i, id] of [[1, "e2e-dash-1"], [2, "e2e-dash-3"]] as const) {
      await sql`UPDATE books SET author_id = 'e2e-dash-fs-au', universe_id = 'e2e-dash-fs-uni', series_id = 'e2e-dash-fs-ser',
                series_position = ${i}, cover_url = ${`${COVER_HOST}/${id}.png`} WHERE id = ${id}`;
    }
    for (let n = 3; n <= cards; n++) {
      const id = `e2e-dash-fs-${n}`;
      await sql`INSERT INTO books (id, title, author_id, universe_id, series_id, series_position, page_count, word_count,
                                   word_count_source, cover_url)
                VALUES (${id}, ${`E2E Dash Shelf Card ${n} and a Rather Long Second Line`}, 'e2e-dash-fs-au', 'e2e-dash-fs-uni',
                        'e2e-dash-fs-ser', ${n}, 250, 80000, 'stated', ${`${COVER_HOST}/${id}.png`})`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${id}, 'to_read')`;
      await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${id}, ${PERIOD}, ${n + 1})`;
    }
  });
}

test.describe("a full Up next shelf (2.2k)", () => {
  test.beforeEach(() => seed({ reading: true }));

  const shelf = (page: Page) => page.locator('[data-slot="next"] ul.shelf');
  /** Scrolls card `i` to the row's start at once (the row smooth-scrolls otherwise), then reads the boxes that matter. */
  async function inBox(page: Page, i: number) {
    const card = shelf(page).locator("li.card").nth(i);
    await card.evaluate((el) => {
      const ul = el.parentElement!;
      const pad = parseFloat(getComputedStyle(ul).paddingLeft);
      ul.scrollTo({ left: el.getBoundingClientRect().left - ul.getBoundingClientRect().left + ul.scrollLeft - pad, behavior: "instant" });
    });
    const [row, c, title, ordinal] = await Promise.all([
      shelf(page).boundingBox(), card.boundingBox(), card.locator(".card-title").boundingBox(), card.locator(".sr-only").boundingBox(),
    ]);
    return { row: row!, card: c!, title: title!, ordinal: ordinal! };
  }

  test("six books (seven from 768px) with long titles and place lines: the page keeps the screen's width, every card sits inside the shelf's box (AC-1, AC-2, AC-5)", FEEL, async ({ page }, info) => {
    const width = page.viewportSize()!.width;
    const count = width >= 768 ? 7 : 6;
    await seedFullShelf(page, count);
    await open(page);
    await expect(shelf(page).locator("li.card")).toHaveCount(count);
    // Every card says what 2.2j draws: the long author, universe and series, all of it, wrapping.
    for (const sub of await shelf(page).locator(".card-sub").all()) {
      await expect(sub).toContainText(`${FS_AUTHOR} · ${FS_UNIVERSE} · ${FS_SERIES} #`);
    }
    await expectNoHorizontalScroll(page);

    for (let i = 0; i < count; i++) {
      const { row, card, title, ordinal } = await inBox(page, i);
      const inside = (b: { x: number; width: number }, what: string) => {
        expect(b.x, `card ${i + 1}: ${what} starts inside the shelf`).toBeGreaterThanOrEqual(row.x - 1);
        expect(b.x + b.width, `card ${i + 1}: ${what} ends inside the shelf`).toBeLessThanOrEqual(row.x + row.width + 1);
      };
      inside(card, "the card");
      inside(title, "the title");
      inside(ordinal, "the hidden ordinal");
      // Not clipped by the page: the card, scrolled into view, is whole in the viewport.
      expect(card.x, `card ${i + 1} starts on screen`).toBeGreaterThanOrEqual(0);
      expect(card.x + card.width, `card ${i + 1} ends on screen`).toBeLessThanOrEqual(width);
      await expectNoHorizontalScroll(page);
    }
    await page.evaluate(() => document.querySelector<HTMLElement>('[data-slot="next"] ul.shelf')!.scrollTo({ left: 0, behavior: "instant" }));
    await floor(page);
    await screenshot(page, info, "2.2k-books-full-shelf");
  });

  test("at 360px the shelf scrolls inside its box and its last card comes into view whole (AC-3)", ONCE, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await seedFullShelf(page, 6);
    await open(page);
    await expect(shelf(page).locator("li.card")).toHaveCount(6);
    const m = await shelf(page).evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
    expect(m.scroll, "the shelf holds more than it shows").toBeGreaterThan(m.client);
    await expectNoHorizontalScroll(page);

    const { row, card } = await inBox(page, 5);
    expect(card.x, "the last card is whole inside the shelf, left").toBeGreaterThanOrEqual(row.x);
    expect(card.x + card.width, "and right").toBeLessThanOrEqual(row.x + row.width);
    expect(card.x + card.width, "and on screen").toBeLessThanOrEqual(360);
    const end = await shelf(page).evaluate((el) => el.scrollLeft + el.clientWidth - el.scrollWidth);
    expect(Math.abs(end), "the shelf is scrolled to its end").toBeLessThanOrEqual(1);
    await expectNoHorizontalScroll(page);
  });

  test("at 1280px ‹ › appear and page the shelf (AC-3)", DESK, async ({ page }) => {
    await seedFullShelf(page, 9);
    await open(page);
    await expect(shelf(page).locator("li.card")).toHaveCount(9);
    const earlier = page.getByRole("button", { name: /^Earlier in Up next/ });
    const later = page.getByRole("button", { name: /^Later in Up next/ });
    await expect(earlier).toHaveAttribute("aria-disabled", "true");
    await hydrated(later);
    await later.click();
    await expect.poll(() => shelf(page).evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    await expect(earlier).not.toHaveAttribute("aria-disabled", "true");
    await earlier.click();
    await expect.poll(() => shelf(page).evaluate((el) => el.scrollLeft)).toBe(0);
    await expectNoHorizontalScroll(page);
  });
});

// Task 5.29 (TASK-176; STYLE_GUIDE §14.1, §14.5, §14.6, D-40): more than one book in hand. Now is booksInHand's
// first, the most recent start (2.2), and *Also reading* names the others in its order: each title a link to
// its sheet (3.5b), a Listening one with its headphones glyph (1.23), and *All in flight* to In flight. The verbs
// still act on Now's book. With one in hand there is no row.
test.describe("more than one in hand (5.29)", () => {
  const DEC = "E2E Dash Also December";
  const NOV = "E2E Dash Also November";
  // Long enough to wrap in the row on the phone and in the split footer, so the glyph's place after the last word is tested.
  const EAR = "E2E Dash Also Listen and the Rather Long Title";
  const ALSO = [
    { id: "e2e-dash-also-dec", title: DEC, status: "reading", started: "2026-12-01" },
    { id: "e2e-dash-also-nov", title: NOV, status: "reading", started: "2026-11-20" },
    { id: "e2e-dash-also-ear", title: EAR, status: "listening", started: "2026-11-10" },
  ];
  test.beforeEach(async () => {
    await seed({});
    await withSql(async (sql) => {
      for (const b of ALSO) {
        await sql`INSERT INTO books (id, title, page_count) VALUES (${b.id}, ${b.title}, 320)`;
        await sql`INSERT INTO book_status (user_id, book_id, status, started_on, started_on_precision)
                  VALUES (${E2E_USER}, ${b.id}, ${b.status}, ${b.started}, 'exact')`;
      }
    });
  });

  const also = (page: Page) => page.locator(".now-hero .now-also");
  const allInFlight = (page: Page) => also(page).getByRole("link", { name: "All in flight", exact: true });

  test("Now is the 1 Dec book; Also reading names the 20 Nov book, then the listen with its glyph; the verbs name the 1 Dec book; the floor holds (AC-1, AC-2, AC-4)", FEEL, async ({ page }, info) => {
    await open(page);
    await expect(page.locator(".now-name")).toHaveText(DEC);
    await expect(also(page)).toHaveCount(1);
    await expect(also(page).locator(".now-also-kick")).toHaveText("Also reading");
    // One link per other book, in booksInHand's order, each named by its title (the listen's glyph adds *Listening*).
    const names = also(page).locator('a[href^="/book/"]');
    await expect(names).toHaveCount(2);
    await expect(names.nth(0)).toHaveAccessibleName(NOV);
    await expect(names.nth(0)).toHaveAttribute("href", "/book/e2e-dash-also-nov");
    await expect(names.nth(1)).toHaveAccessibleName(`${EAR} Listening`);
    await expect(names.nth(1)).toHaveAttribute("href", "/book/e2e-dash-also-ear");
    await expect(names.nth(0).getByRole("img")).toHaveCount(0);
    await expect(names.nth(1).getByRole("img", { name: "Listening" })).toBeVisible();
    // The glyph follows the title's last word, on its line, even when the title wraps (not at the box's far edge).
    const gap = await names.nth(1).evaluate((a) => {
      const walk = document.createTreeWalker(a, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent!.trim() ? 1 : 3) });
      const text = walk.nextNode()!;
      const range = document.createRange();
      const end = text.textContent!.trimEnd().length;
      range.setStart(text, end - 1);
      range.setEnd(text, end);
      const last = range.getBoundingClientRect();
      const glyph = a.querySelector("svg")!.getBoundingClientRect();
      const lines = Math.round(a.getBoundingClientRect().height / parseFloat(getComputedStyle(a).lineHeight));
      return { dx: glyph.left - last.right, dy: Math.abs((glyph.top + glyph.bottom) / 2 - (last.top + last.bottom) / 2), lines };
    });
    expect(gap.dx, "the glyph sits just after the last letter").toBeGreaterThanOrEqual(0);
    expect(gap.dx, "the glyph sits just after the last letter").toBeLessThanOrEqual(12);
    expect(gap.dy, "on the last letter's line").toBeLessThanOrEqual(6);
    await expect(allInFlight(page)).toHaveAttribute("href", "/books/status?tab=inflight");
    // The row is grey: no state colour on a name.
    expect((await computedStyle(names.nth(0), ["color"])).color).toBe(await tokenColour(page, "--ink"));
    expect((await computedStyle(also(page).locator(".now-also-kick"), ["color"])).color).toBe(await tokenColour(page, "--muted"));
    // The verbs still act on Now's book (AC-2): the thumb bar's below 1024px, the header's from there.
    await expect(verbs(page).getByRole("button", { name: finishName(page, DEC) })).toBeVisible();
    await expect(verbs(page).getByRole("button", { name: new RegExp(`Finished (it, )?(${NOV}|${EAR})`) })).toHaveCount(0);
    // Targets (AC-4): each name 24px or more; the verb 44px on the phone, the style guide's 32px from the tablet.
    for (const link of await names.all()) expect((await link.boundingBox())!.height, "a name is 24px or more").toBeGreaterThanOrEqual(24);
    const verb = (await allInFlight(page).boundingBox())!;
    expect(verb.height, "All in flight's height").toBeGreaterThanOrEqual(page.viewportSize()!.width < 768 ? 44 : 32);
    expect(verb.width).toBeGreaterThanOrEqual(24);
    await floor(page);
    await screenshot(page, info, "books-also-reading");
  });

  test("at 390 and 1280: a name opens its sheet and Back returns to the dashboard; All in flight opens In flight (AC-1)", ONCE, async ({ page }) => {
    const dialogs = page.locator('[role="dialog"]');
    for (const [width, height] of [[390, 844], [1280, 800]] as const) {
      await page.setViewportSize({ width, height });
      for (const [id, title, name] of [["e2e-dash-also-nov", NOV, NOV], ["e2e-dash-also-ear", EAR, `${EAR} Listening`]]) {
        await open(page);
        const link = also(page).getByRole("link", { name, exact: true });
        await hydrated(link);
        await link.click();
        await expect(page, `${title} at ${width}`).toHaveURL(new RegExp(`/book/${id}$`));
        await expect(dialogs, `${title} at ${width}`).toHaveCount(1);
        await expect(dialogs.getByRole("heading", { level: 2, name: title })).toBeVisible();
        await page.goBack();
        await expect(dialogs, `${title} at ${width}`).toHaveCount(0);
        await expect(page).toHaveURL(/\/books$/);
        await expect(page.locator(".now-name")).toHaveText(DEC);
      }
      await allInFlight(page).click();
      await page.waitForURL("**/books/status?tab=inflight");
      await expect(page.getByRole("tab", { name: /In flight/ })).toHaveAttribute("aria-selected", "true");
    }
  });

  test("Finished finishes the 1 Dec book, not another; then Now is the 20 Nov book and Also reading names the listen; Undo puts all three back (AC-2)", ONCE, async ({ page }) => {
    await open(page);
    await verbs(page).getByRole("button", { name: `Finished ${DEC}` }).click();
    await expect(page.locator(".toast-label").first()).toHaveText(`${DEC}: read`);
    await expect(page.locator(".now-name")).toHaveText(NOV);
    await expect(also(page).locator('a[href^="/book/"]')).toHaveText([EAR]);
    expect(await withSql((sql) => sql`SELECT book_id, status FROM book_status WHERE user_id = ${E2E_USER} AND book_id LIKE 'e2e-dash-also-%' ORDER BY book_id`))
      .toEqual([
        { book_id: "e2e-dash-also-dec", status: "read" },
        { book_id: "e2e-dash-also-ear", status: "listening" },
        { book_id: "e2e-dash-also-nov", status: "reading" },
      ]);
    await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
    await expect(page.locator(".now-name")).toHaveText(DEC);
    await expect(also(page).locator('a[href^="/book/"]')).toHaveText([NOV, EAR]);
  });

  test("6.106 AC-1: with another book in hand, Finished hands focus to that book's Finished, and Undo returns it", ONCE, async ({ page }) => {
    await open(page);
    const dec = verbs(page).getByRole("button", { name: `Finished ${DEC}` });
    await press(page, dec);
    await expect(page.locator(".now-name")).toHaveText(NOV);
    await expect(verbs(page).getByRole("button", { name: `Finished ${NOV}` })).toBeFocused();
    await page.keyboard.press("Control+z");
    await expect(dec).toBeFocused();
  });

  test("with one book in hand, no Also reading is drawn (AC-1)", ONCE, async ({ page }) => {
    await withSql((sql) => sql`DELETE FROM book_status WHERE user_id = ${E2E_USER} AND book_id IN ('e2e-dash-also-nov', 'e2e-dash-also-ear')`);
    await open(page);
    await expect(page.locator(".now-name")).toHaveText(DEC);
    await expect(page.locator(".now-also")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "All in flight" })).toHaveCount(0);
  });
});

test.describe("never finished, nothing planned", () => {
  test.beforeEach(seedEmpty);

  test("Between books with no finished line, and an empty slate with one primary in Up next (AC-1, AC-5)", FEEL, async ({ page }, info) => {
    await open(page);
    await expect(page.locator(".between-title")).toHaveText("Between books.");
    await expect(page.locator(".between-cover, .between-head .bdg")).toHaveCount(0);
    // Nothing ever finished, so no finished line (the copy pass cut the sentence that stood alone, 6.27).
    await expect(page.locator(".between-line")).toHaveCount(0);
    // With no offer and no cover, the offer line keeps the row; below 768 Pick something else is a row of its own.
    const hero = (await page.locator(".now-hero").boundingBox())!;
    const said = (await page.locator(".between-offer .offer-body").boundingBox())!;
    const pick = (await page.locator(".pick-else").boundingBox())!;
    expect(said.width, "the offer line is not squeezed").toBeGreaterThan(hero.width / 2);
    if (page.viewportSize()!.width < 768) expect(pick.y).toBeGreaterThanOrEqual(said.y + said.height - 1);
    const next = page.locator('[data-slot="next"]');
    await expect(next.locator(".slate")).toBeVisible();
    await expect(next.locator(".slate .btn")).toHaveCount(1);
    await expect(next.locator(".slate .btn")).toHaveText("Add a book");
    await expect(primary(page)).toHaveAccessibleName("Pick a book");
    await expect(primary(page)).toHaveAttribute("href", "/books/status?tab=next");
    await floor(page);
    await screenshot(page, info, "books-empty");
  });
});

test.describe("the side rail and Plan's reveal (FP-D15)", () => {
  test.beforeEach(() => seed({ reading: true }));

  test("at 1280, On deck and 2026 so far are in the side rail, and Plan is hidden at rest, shown on hover and focus (AC-1)", DESK, async ({ page }, info) => {
    await open(page);
    const main = (await page.locator(".dash-main").boundingBox())!;
    const side = page.locator(".dash-side");
    for (const slot of ["situation", "rollup"]) {
      await expect(side.locator(`[data-slot="${slot}"]`)).toBeVisible();
      expect((await side.locator(`[data-slot="${slot}"]`).boundingBox())!.x, slot).toBeGreaterThan(main.x + main.width);
    }
    const row = page.locator(".deck-row").first();
    const plan = row.getByRole("button", { name: /^Plan / });
    const opacity = async () => (await computedStyle(plan, ["opacity"])).opacity;
    await page.mouse.move(0, 0);
    expect(await opacity()).toBe("0");
    await row.hover();
    await expect.poll(opacity).toBe("1");
    await screenshot(page, info, "books-plan-hover");
    await page.mouse.move(0, 0);
    await expect.poll(opacity).toBe("0");
    await plan.focus();
    await expect.poll(opacity).toBe("1");
  });

  test("with touch, Plan is always shown", TOUCH, async ({ page }) => {
    await open(page);
    for (const plan of await page.locator(".deck-row").getByRole("button", { name: /^Plan / }).all()) {
      expect((await computedStyle(plan, ["opacity"])).opacity).toBe("1");
      await expect(plan).toBeVisible();
    }
  });
});

// The UX floor's reduced-transparency pass (docs/04-design.md § 10), once, at the phone and at 1280:
// the glass (the phone's bar, the desktop's header band) falls back to --surface in both states.
test.describe("reduced transparency", () => {
  // 2.2d's two states too: reading with *Next in*, and between books with *Or keep going*.
  // And 2.2g's: reading with *where the book sits*.
  for (const [state, seedState, saga] of [
    ["reading", { reading: true }, null], ["between", { between: true }, null],
    ["next-in", { reading: true }, { twoInHand: true }], ["keep-going", { between: true }, { twoInHand: false }],
    ["where", { reading: true }, "where"], ["place", { reading: true }, "place"],
  ] as const) {
    test(`${state}: the glass is solid --surface, with a screenshot at 390 and 1280 (AC-1, AC-5)`, ONCE, async ({ page, context }, info) => {
      await seed(seedState);
      if (saga === "where") await seedWhere();
      else if (saga === "place") { await seedPlace(); await planPlace(); }
      else if (saga) await seedSaga(saga);
      const cdp = await context.newCDPSession(page);
      await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
      for (const [width, glass] of [[390, ".bar"], [1280, ".pagehead"]] as const) {
        await page.setViewportSize({ width, height: 900 });
        await open(page);
        if (saga === "where") await expect(page.locator(".now-where li")).toHaveCount(3);
        const surface = await page.evaluate(() => {
          const probe = document.createElement("i");
          probe.style.backgroundColor = "var(--surface)";
          document.body.append(probe);
          const c = getComputedStyle(probe).backgroundColor;
          probe.remove();
          return c;
        });
        await expect.poll(() => page.locator(glass).first().evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(surface);
        expect(await page.locator(glass).first().evaluate((el) => getComputedStyle(el).backdropFilter)).toBe("none");
        await expectNoHorizontalScroll(page);
        await screenshot(page, info, `books-${state}-reduced-transparency-${width}`);
      }
    });
  }

  // Task 1.17b (AC-6): the status control open on Now, its Started picker showing.
  test("reading, the status control open: the glass is solid --surface, with a screenshot at 390 and 1280 (1.17b, AC-6)", ONCE, async ({ page, context }, info) => {
    await seed({ reading: true });
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
    for (const [width, glass] of [[390, ".bar"], [1280, ".pagehead"]] as const) {
      await page.setViewportSize({ width, height: 900 });
      await open(page);
      const now = page.locator(".now-hero");
      await hydrated(now.locator(".status-toggle"));
      await now.locator(".status-toggle").click();
      await now.getByRole("button", { name: /^Started / }).click();
      await expect(now.getByRole("group", { name: "Started" })).toBeVisible();
      const surface = await page.evaluate(() => {
        const probe = document.createElement("i");
        probe.style.backgroundColor = "var(--surface)";
        document.body.append(probe);
        const c = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return c;
      });
      await expect.poll(() => page.locator(glass).first().evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(surface);
      expect(await page.locator(glass).first().evaluate((el) => getComputedStyle(el).backdropFilter)).toBe("none");
      await expectNoHorizontalScroll(page);
      await screenshot(page, info, `books-now-control-reduced-transparency-${width}`);
    }
  });
});

// Task 3.5b, 3 of 3 (TASK-120; D-157, D-34): the dashboard's book rows open the book's sheet, as the
// Library's do. Now's title, an On deck row's and an *Up next* card's each go to /book/{id} as one
// sheet over the page; Back closes it with the URL and the scroll where they were. Each row has one
// link, named by its title, holding no button; the rows' other controls do what they did.
test.describe("the book rows open the sheet (3.5b)", () => {
  test.beforeEach(() => seed({ reading: true }));

  const dialogs = (page: Page) => page.locator('[role="dialog"]');
  /** Where each row is, its book, and the title its link is named by. */
  const ROWS = [
    { where: "Now", slot: '[data-slot="now"]', id: "e2e-dash-hero", title: HERO },
    { where: "On deck", slot: '[data-slot="situation"]', id: "e2e-dash-deck-0", title: DECK[0] },
    { where: "Up next", slot: '[data-slot="next"]', id: "e2e-dash-1", title: ONE },
  ];
  const linkIn = (page: Page, r: (typeof ROWS)[number]) => page.locator(r.slot).getByRole("link", { name: r.title, exact: true });

  test("each row's title opens /book/{id} as one sheet headed by the title; Back closes it with the URL and scroll as they were (AC-1, AC-2)", ONCE, async ({ page }) => {
    for (const r of ROWS) {
      await open(page);
      const link = linkIn(page, r);
      await hydrated(link);
      // Mid-screen, clear of the thumb bar, so the click itself scrolls nothing; On deck sits below
      // the fold at 390, so the page is scrolled there, and the sheet must not move it.
      await link.evaluate((el) => el.scrollIntoView({ block: "center" }));
      const before = await page.evaluate(() => window.scrollY);
      if (r.where === "On deck") expect(before, "On deck is scrolled to").toBeGreaterThan(0);
      await link.click();

      await expect(page, r.where).toHaveURL(new RegExp(`/book/${r.id}$`));
      await expect(dialogs(page), r.where).toHaveCount(1);
      await expect(dialogs(page), r.where).toHaveAccessibleName(r.title);
      await expect(dialogs(page).getByRole("heading", { level: 2, name: r.title }), r.where).toBeVisible();
      // The dashboard is still drawn behind it, where it was.
      await expect(page.locator("main [data-slot]").first(), r.where).toBeAttached();
      expect(await page.evaluate(() => window.scrollY), r.where).toBe(before);

      await page.goBack();
      await expect(dialogs(page), r.where).toHaveCount(0);
      await expect(page, r.where).toHaveURL(/\/books$/);
      await expect.poll(() => page.evaluate(() => window.scrollY), r.where).toBe(before);
    }
  });

  test("one link per row, named by its title, holding no button; a direct load is the full page; Plan and Reorder do what they did, opening no sheet (AC-3, AC-4)", ONCE, async ({ page }) => {
    await open(page);
    const book = 'a[href^="/book/"]';
    // Now: one link, the title. Each On deck row and each Up next card: one link each, its title.
    const rows = [
      page.locator(".now-hero"),
      ...(await page.locator('[data-slot="situation"] .deck-row').all()),
      ...(await page.locator('[data-slot="next"] .shelf > li').all()),
    ];
    expect(rows.length).toBe(1 + 3 + 2);
    for (const row of rows) {
      await expect(row.locator(book)).toHaveCount(1);
      const title = await row.locator(".now-name, .row-title, .card-title").first().evaluate((el) =>
        [...el.childNodes].filter((n) => !(n instanceof Element && n.classList.contains("sr-only"))).map((n) => n.textContent).join("").trim());
      await expect(row.locator(book)).toHaveAccessibleName(title);
    }
    await expect(page.locator(`main ${book} button, main a:has(button)`)).toHaveCount(0);

    // Plan still plans the book, with its toast, and opens nothing.
    const deck = page.locator('[data-slot="situation"]');
    const plan = deck.getByRole("button", { name: `Plan ${DECK[0]} for Q${Q} ${YEAR}` });
    await hydrated(plan);
    await plan.click();
    await expect(page.locator(".toast-label").first()).toHaveText(`${DECK[0]}: planned for Q${Q} ${YEAR}`);
    await expect(dialogs(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/books$/);
    await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
    await expect(deck.locator(".row-title").first()).toHaveText(DECK[0]);

    // Reorder still goes to Status's reorder, no sheet.
    await page.getByRole("link", { name: "Reorder" }).click();
    await page.waitForURL(`**/books/status?tab=next#plan-${PERIOD}`);
    await expect(dialogs(page)).toHaveCount(0);

    // A direct load of the book's own route is the full page, not the sheet.
    await page.goto("/book/e2e-dash-hero");
    await expect(dialogs(page)).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: HERO })).toBeVisible();
  });

  test("the links meet the UX floor at 360 and 1280: a --brand focus ring, 24×24, axe with no nested interactive, no sideways scroll, a screenshot with a sheet open (AC-5)", ONCE, async ({ page }, info) => {
    const brand = await (async () => { await page.goto("/books"); return tokenColour(page, "--brand"); })();
    for (const [width, height] of [[360, 780], [1280, 800]] as const) {
      await page.setViewportSize({ width, height });
      for (const r of ROWS) {
        // A fresh page each time: no click yet, so focus() shows the keyboard's ring.
        await open(page);
        const link = linkIn(page, r);
        await link.focus();
        const ring = await computedStyle(link, ["outline-style", "outline-color", "outline-width"]);
        expect(ring, `${r.where} at ${width}`).toEqual({ "outline-style": "solid", "outline-color": brand, "outline-width": "2px" });
        const box = (await link.boundingBox())!;
        expect(box.width, `${r.where} at ${width}`).toBeGreaterThanOrEqual(24);
        expect(box.height, `${r.where} at ${width}`).toBeGreaterThanOrEqual(24);
      }
      await expectNoHorizontalScroll(page);
      await expectNoAxeViolations(page, ["nested-interactive", "link-name", "target-size"]);
      const card = linkIn(page, ROWS[2]);
      await hydrated(card);
      await card.click();
      await expect(dialogs(page)).toHaveCount(1);
      await atRest(dialogs(page));
      await expectNoHorizontalScroll(page);
      await screenshot(page, info, `books-sheet-from-up-next-${width}`);
      await page.goBack();
      await expect(dialogs(page)).toHaveCount(0);
    }
  });
});

// --- 6.106 (TASK-420): with the keyboard, a book that leaves its slot hands focus on; Undo gives it back ---

/** A press made with the keyboard: `locator.click()` is a mouse press, which moves no focus. */
async function press(page: Page, button: Locator) {
  await hydrated(button);
  await button.focus();
  await page.keyboard.press("Enter");
}

const deckPlan = (page: Page, title: string) => page.getByRole("button", { name: `Plan ${title} for Q${Q} ${YEAR}`, exact: true });
const deckRows = (page: Page) => page.locator('[data-slot="situation"] .row-title');
const plannedFromDeck = () => withSql(async (sql) => (await sql<{ book_id: string }[]>`
  SELECT book_id FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${PERIOD} AND book_id LIKE 'e2e-dash-deck-%' ORDER BY ordinal`)
  .map((r) => r.book_id));

test("6.106 AC-2, AC-1: Plan after Plan needs no Tab; the last book's Plan hands focus to On deck's heading, and Undo returns it", ONCE, async ({ page }) => {
  await seed({ reading: true });
  await open(page);
  await press(page, deckPlan(page, DECK[0]));
  for (const next of [DECK[1], DECK[2]]) {
    await expect(deckPlan(page, next)).toBeFocused();
    await page.keyboard.press("Enter");
  }
  await expect(deckPlan(page, DECK[3])).toBeFocused();
  expect(await plannedFromDeck()).toEqual(["e2e-dash-deck-0", "e2e-dash-deck-1", "e2e-dash-deck-2"]);
  await page.keyboard.press("Enter");
  await expect(page.locator(".deck-empty")).toBeVisible();
  await expect(page.locator("#deck-head")).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(deckRows(page)).toHaveText([DECK[3]]);
  await expect(deckPlan(page, DECK[3])).toBeFocused();
});

test("6.106 AC-1: on a phone the next Plan is still on screen after the empty shelf fills above it", ONCE, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed({ reading: true });
  await withSql((sql) => sql`DELETE FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${PERIOD} AND book_id LIKE 'e2e-dash-%'`);
  await open(page);
  await press(page, deckPlan(page, DECK[0]));
  const next = deckPlan(page, DECK[1]);
  await expect(next).toBeFocused();
  await expect(shelfTitles(page)).toHaveCount(1);
  await expect.poll(async () => {
    const button = (await next.boundingBox())!;
    const bar = (await page.locator(".actionbar").boundingBox())!;
    const toast = (await page.locator(".toast").first().boundingBox())!;
    return button.y >= 0 && button.y + button.height <= Math.min(bar.y, toast.y);
  }, "the button is on screen, above the thumb bar and the toast").toBe(true);
});

test("6.106 AC-1: a held Enter plans one book only", ONCE, async ({ page }) => {
  let posts = 0;
  page.on("request", (r) => { if (r.method() === "POST" && r.url().includes("/api/plan")) posts++; });
  await seed({});
  await open(page);
  const first = deckPlan(page, DECK[0]);
  await hydrated(first);
  await first.focus();
  await page.keyboard.down("Enter");
  await expect(deckRows(page).first()).toHaveText(DECK[1]);
  // Still held: Playwright sends this as a repeat, onto the row focus moved to.
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(deckPlan(page, DECK[1])).toBeFocused();
  await expect(deckRows(page)).toHaveText(DECK.slice(1));
  expect(posts).toBe(1);
});

test("6.106 AC-1: Finished it hands focus to what its own bar offers next, and Undo returns it, on the bar and in the header", ONCE, async ({ page }) => {
  await seed({ reading: true });
  for (const [width, height] of [[390, 844], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await open(page);
    // The name holds the words shown, before the press and after its Undo (6.86).
    const shown = wide(page) ? "Finished it" : "✓ finished";
    const done = verbs(page).getByRole("button", { name: finishName(page, HERO), exact: true });
    await expect(done).toHaveText(shown);
    await press(page, done);
    await expect(page.locator(".between-title")).toHaveText("Between books.");
    const next = verbs(page).getByRole("button", { name: `Start ${ONE}`, exact: true });
    await expect(next).toBeFocused();
    await expect(next).toHaveText(`Start ${ONE}`);
    await page.keyboard.press("Control+z");
    await expect(done).toBeFocused();
    await expect(done).toHaveText(shown);
  }
});

test("6.106 AC-1: with nothing planned, Finished hands focus to Pick a book, and Undo returns it", ONCE, async ({ page }) => {
  await seed({ reading: true });
  await withSql((sql) => sql`DELETE FROM reading_plan WHERE user_id = ${E2E_USER} AND book_id LIKE 'e2e-dash-%'`);
  await open(page);
  const done = verbs(page).getByRole("button", { name: `Finished ${HERO}` });
  await press(page, done);
  await expect(verbs(page).getByRole("link", { name: "Pick a book" })).toBeFocused();
  // Undo by the other route: F6 to the toast's Undo (D-116).
  await page.keyboard.press("F6");
  await expect(page.locator(".toast button:focus")).toHaveText("Undo");
  await page.keyboard.press("Enter");
  await expect(done).toBeFocused();
});

test("6.106: Start between books still hands focus to Finished", ONCE, async ({ page }) => {
  await seed({});
  await open(page);
  await press(page, verbs(page).getByRole("button", { name: `Start ${ONE}` }));
  await expect(verbs(page).getByRole("button", { name: `Finished ${ONE}` })).toBeFocused();
});

test("6.106 AC-6: a mouse press on Plan moves no focus, shows no ring and scrolls nothing", ONCE, async ({ page }) => {
  await seed({ reading: true });
  await open(page);
  await page.addStyleTag({ content: "*{overflow-anchor:none}" });
  const plan = deckPlan(page, DECK[0]);
  await hydrated(plan);
  await plan.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => window.scrollY);
  await plan.click();
  await expect(deckRows(page).first()).toHaveText(DECK[1]);
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  expect(await page.evaluate(() => document.querySelector(":focus-visible")?.outerHTML ?? null)).toBeNull();
  expect(await page.evaluate(() => window.scrollY)).toBe(y);
});

test("6.106 AC-6: the Plan focus is handed to, at every width, light and dark", ONCE, async ({ page }, info) => {
  for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]] as const) {
    await clean();
    await seed({ reading: true });
    await page.setViewportSize({ width, height });
    await open(page);
    await press(page, deckPlan(page, DECK[0]));
    await expect(deckPlan(page, DECK[1])).toBeFocused();
    // The place shows: a button's ring is its shadow (`--focus-ring`).
    await expect(deckPlan(page, DECK[1])).not.toHaveCSS("box-shadow", "none");
    await screenshot(page, info, `6.106-deck-handed-on-${width}`);
  }
});
