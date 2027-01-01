// @area: shared
// Task 1.4f: Add books' *Search* on Hardcover in a real browser (AC-1, AC-6),
// at every width, light and dark. The route asks Hardcover from the server,
// where page.route can't see it, so the recorded answers
// (test/fixtures/hardcover-piranesi.json) are seeded as hardcover_cache rows
// under the keys the route asks, and a 429 is its `hold` row. The server runs
// with a placeholder token (scripts/lib/e2e.mjs), so a search the cache can't
// answer would reach Hardcover, be refused, and show the error state: a
// listing is proof that no request was made. Cover images are answered here.
// This file removes what it makes.
// Task 1.22: it searches as you type (AC-1: `pir` and a pause lists without
// Enter, `pi` asks nothing, `piranesi` typed quickly is one request, counted at
// the browser), and each row's one tag is part of its accessible name (AC-3).
// Task 5.55 (TASK-287): results checked across two searches added together and
// undone, a whole series opened by keyboard with *Select all*, and the floor of
// the choice bar and the list.
import { expect, test, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { testSql, type TestSql } from "../db";
import { easternYear } from "../../src/lib/settings";
import { today } from "../../src/lib/finish-date";
import RECORDED from "../fixtures/hardcover-piranesi.json";
import { FLOOR, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, routeCovers, screenshot, tokenColour } from "./helpers";

// Writes: runs once, in w390-light.
const ONCE = { tag: "@at-w390-light" };
const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-required-children", "aria-required-parent", "aria-valid-attr-value", "aria-hidden-focus",
  "list", "listitem", "landmark-unique", "duplicate-id-aria", "target-size", "heading-order", "label",
];
const SEARCH_KEY = "search:piranesi";
/** What the cache answers `pir` with: the recorded piranesi answer. */
const PIR_KEY = "search:pir";
/** The library book's own search: Hardcover has nothing for it. */
const LIBRARY_KEY = "search:e2e hardcover library";
const ISBN_KEY = "isbn:9781526622426";
/** A search the cache answers with nothing. */
const NOTHING = "zzzz e2e nothing";
/** A library book a rate-limited search still lists. */
const LIBRARY = { id: "e2e-hardcover-library-book", title: "E2E Hardcover Library Book", author: "E2E Hardcover Author" };
const LIBRARY_AUTHOR_ID = "e2e-hardcover-author";
/** A library book in a series and a universe (TASK-142): its names link to their pages; Hardcover has nothing for it. */
const LINKED = { id: "e2e-hardcover-linked-book", title: "E2E Linked Place Book", series: { id: "e2e-hardcover-series", name: "E2E Linked Series" },
  universe: { id: "e2e-hardcover-universe", name: "E2E Linked Universe" }, position: 2 };
const LINKED_KEY = "search:e2e linked place book";
const FIXTURE_IDS = [444001, 444002, 444003, 444004, 444005];
const FIXTURE_AUTHORS = ["susanna-clarke", "luigi-ficacci", "sarah-e-lawrence"];
const PIRANESI_COVER = "https://assets.hardcover.app/edition/444001/piranesi.jpeg";
const recorded = RECORDED as unknown as Record<string, unknown>;

async function withSql<T>(work: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

async function clean() {
  await withSql(async (sql) => {
    await sql`DELETE FROM books WHERE hardcover_id = ANY(${FIXTURE_IDS}::int[]) OR id IN (${LIBRARY.id}, ${LINKED.id})`;
    await sql`DELETE FROM book_series WHERE id = ${LINKED.series.id}`;
    await sql`DELETE FROM book_universes WHERE id = ${LINKED.universe.id}`;
    await sql`DELETE FROM authors a WHERE a.id = ANY(${[...FIXTURE_AUTHORS, LIBRARY_AUTHOR_ID]}::text[])
      AND NOT EXISTS (SELECT 1 FROM books b WHERE b.author_id = a.id)`;
    await sql`DELETE FROM hardcover_cache
      WHERE key IN (${SEARCH_KEY}, ${PIR_KEY}, ${LIBRARY_KEY}, ${LINKED_KEY}, ${ISBN_KEY}, ${`search:${NOTHING}`}, 'hold')`;
  });
}

test.beforeAll(async () => {
  await clean();
  await withSql(async (sql) => {
    // A day old: a request would rewrite fetched_at, so an unchanged one shows none was made.
    const rows = [[SEARCH_KEY, recorded[SEARCH_KEY]], [PIR_KEY, recorded[SEARCH_KEY]], [ISBN_KEY, recorded[ISBN_KEY]],
      [`search:${NOTHING}`, { found: 0, hits: [] }], [LIBRARY_KEY, { found: 0, hits: [] }], [LINKED_KEY, { found: 0, hits: [] }]];
    for (const [key, body] of rows) {
      await sql`INSERT INTO hardcover_cache (key, body, fetched_at)
        VALUES (${key as string}, ${sql.json(body as never)}, now() - interval '1 day')`;
    }
    await sql`INSERT INTO authors (id, name) VALUES (${LIBRARY_AUTHOR_ID}, ${LIBRARY.author})`;
    await sql`INSERT INTO books (id, title, author_id) VALUES (${LIBRARY.id}, ${LIBRARY.title}, ${LIBRARY_AUTHOR_ID})`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${LIBRARY.id}, 'to_read')`;
    await sql`INSERT INTO book_series (id, name, author_id) VALUES (${LINKED.series.id}, ${LINKED.series.name}, ${LIBRARY_AUTHOR_ID})`;
    await sql`INSERT INTO book_universes (id, name) VALUES (${LINKED.universe.id}, ${LINKED.universe.name})`;
    await sql`INSERT INTO books (id, title, author_id, series_id, series_position, universe_id, page_count)
      VALUES (${LINKED.id}, ${LINKED.title}, ${LIBRARY_AUTHOR_ID}, ${LINKED.series.id}, ${LINKED.position}, ${LINKED.universe.id}, 321)`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${LINKED.id}, 'to_read')`;
  });
});
test.afterAll(clean);

const COVER_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="60"/>';

test.beforeEach(async ({ page }) => {
  // The recorded covers' small copies come through wsrv.nl (D-192): answered here, so no image request leaves the machine.
  await routeCovers(page, (route) => route.fulfill({ status: 200, contentType: "image/svg+xml", body: COVER_SVG }));
});

test("a result's 40-px cover box asks for an image at most 80 px wide, and shows it once it has loaded (task 4.3b AC-1)", ONCE, async ({ page }) => {
  const asked: { url: string; w: number }[] = [];
  await routeCovers(page, (route, cover) => {
    asked.push(cover);
    return route.fulfill({ status: 200, contentType: "image/svg+xml", body: COVER_SVG });
  });
  await search(page, "piranesi");
  await expect(fromHardcover(page).getByRole("listitem")).toHaveCount(3);
  const cv = fromHardcover(page).locator(".cv:has(img)").first();
  await expect(cv.locator("img")).toHaveCount(1);
  await expect(cv).toHaveClass("cv");   // loaded: the placeholder's .none is gone
  expect(await cv.boundingBox()).toMatchObject({ width: 40, height: 60 });
  expect(asked.map((a) => a.url)).toContain(PIRANESI_COVER);
  for (const a of asked) expect(a.w, a.url).toBeLessThanOrEqual(80);
});

async function floor(page: Page) {
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
}

/** Open Add books (Search is selected) and submit a search; `typed`, type it and let the pause search instead. */
async function search(page: Page, q: string, { open = true, typed = false } = {}) {
  if (open) await page.goto("/books/add");
  const box = page.getByRole("searchbox", { name: "Title or author" });
  await hydrated(box);
  if (!typed) {
    await box.fill(q);
    await box.press("Enter");
    return;
  }
  await box.fill("");
  await box.pressSequentially(q, { delay: 40 });
}

/** The browser's requests to the search route from now on. */
function searchRequests(page: Page) {
  const seen: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/api/books/search") seen.push(JSON.parse(r.postData() ?? "{}").q);
  });
  return seen;
}

const fromHardcover = (page: Page) => page.getByRole("list", { name: "From Hardcover" });
const statusLine = (page: Page) => page.locator("#book-search-wait .statusline");
const searchRow = (sql: TestSql) => sql<{ fetched_at: Date }[]>`SELECT fetched_at FROM hardcover_cache WHERE key = ${SEARCH_KEY}`;

test("searching piranesi lists Hardcover's books under From Hardcover, no compilation, and meets the UX floor (AC-1, AC-6)", FLOOR, async ({ page }, info) => {
  await search(page, "piranesi");
  await expect(page.getByRole("heading", { name: /^From Hardcover/ })).toBeVisible();
  const rows = fromHardcover(page).getByRole("listitem");
  await expect(rows).toHaveCount(3);
  // The recorded compilation is not listed, nor the book with no author.
  await expect(page.getByText("Piranesi & Jonathan Strange and Mr Norrell")).toHaveCount(0);
  await expect(rows.first()).toContainText("Susanna Clarke · 272 pages");
  // A result from Hardcover alone has no ids to link: its names are text (TASK-142, AC-2).
  await expect(fromHardcover(page).locator(".rs a")).toHaveCount(0);
  await expect(rows.first().locator(".tag")).toHaveText(["Hardcover"]);
  await expect(rows.first()).toContainText("est 75k words");
  await expect(rows.nth(2)).toContainText("Sarah E. Lawrence and John Wilton-Ely");
  // The subtitle follows the title, and the add button names the book with it.
  await expect(rows.nth(1).locator(".rsub")).toHaveText("The Complete Etchings");
  // It flows after the title in one run of text and wraps with it: never a column of its own beside the title.
  expect(await rows.nth(1).locator(".rsub").evaluate((el) => ({
    sameParent: el.parentElement === el.parentElement!.querySelector(".rt")!.parentElement,
    flex: getComputedStyle(el.parentElement!).display.includes("flex"),
  }))).toEqual({ sameParent: true, flex: false });
  await expect(page.getByRole("button", { name: "Add to Someday: Piranesi: The Complete Etchings", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to Someday: Piranesi", exact: true })).toBeVisible();
  await expect(page.getByText("Searches your library, then Hardcover.")).toBeVisible();
  for (const target of await page.locator(".pane-search button, .pane-search input").all()) {
    if (!(await target.isVisible())) continue;
    expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(24);
  }
  await expect(statusLine(page)).toHaveCount(0);
  // A search result carries no status control (task 1.17b, D-131): its one verb is the add button.
  await expect(page.locator("main .status-toggle, main .status-group")).toHaveCount(0);
  await floor(page);
  await screenshot(page, info, "book-search-results");
});

test("a recorded 429 shows the rate-limited state while your library's books still list (AC-1, AC-6)", FLOOR, async ({ page }, info) => {
  await withSql((sql) => sql`INSERT INTO hardcover_cache (key, body) VALUES ('hold', ${sql.json({ retryAfter: 600 })})
    ON CONFLICT (key) DO UPDATE SET body = EXCLUDED.body, fetched_at = now()`);
  try {
    // Typed, not entered: the pause meets the 429 the way Enter did (task 1.22, AC-4).
    // Not a query the cache answers: a cached one never meets the hold.
    await search(page, "e2e hardcover library book", { typed: true });
    await expect(statusLine(page)).toContainText(/Hardcover is busy\. Retrying in \d+s\./);
    await expect(page.getByRole("list", { name: "In your library" }).getByRole("listitem")).toContainText([LIBRARY.title]);
    await expect(fromHardcover(page)).toHaveCount(0);
    await floor(page);
    await screenshot(page, info, "book-search-rate-limited");
  } finally {
    await withSql((sql) => sql`DELETE FROM hardcover_cache WHERE key = 'hold'`);
  }
});

test("a search with no results says so, with By hand (AC-6)", FLOOR, async ({ page }, info) => {
  await search(page, NOTHING);
  await expect(statusLine(page)).toContainText(`Nothing in your library or on Hardcover for ${NOTHING}.`);
  await expect(statusLine(page).getByRole("button", { name: "Add it by hand" })).toBeVisible();
  await floor(page);
  await screenshot(page, info, "book-search-nothing");
});

test("an ISBN-13 lists one result (AC-1)", ONCE, async ({ page }) => {
  await search(page, "978-1-5266-2242-6");
  await expect(fromHardcover(page).getByRole("listitem")).toHaveCount(1);
  await expect(fromHardcover(page)).toContainText("Piranesi");
  await expect(fromHardcover(page)).toContainText("Susanna Clarke");
  await expect(statusLine(page)).toHaveCount(0);
});

test("adding one creates one books row with hardcover_id and its cover; adding it again reuses it and says so; the same search again makes no request (AC-1)", { tag: ["@at-w390-light", "@critical"] }, async ({ page }) => {
  const before = await withSql(searchRow);
  await search(page, "piranesi");
  const add = page.getByRole("button", { name: "Add to Someday: Piranesi", exact: true });
  await hydrated(add);
  await add.click();
  await expect(page.getByRole("button", { name: "Added to Someday: Piranesi", exact: true })).toHaveText("✓ Added to Someday");
  const created = await withSql((sql) => sql`
    SELECT b.id, b.title, b.hardcover_id, b.cover_url, b.page_count, b.published_year, s.status
    FROM books b LEFT JOIN book_status s ON s.book_id = b.id AND s.user_id = ${E2E_USER}
    WHERE b.hardcover_id = 444001 AND b.deleted_at IS NULL`);
  expect(created).toEqual([{ id: "piranesi-susanna-clarke", title: "Piranesi", hardcover_id: 444001,
    cover_url: PIRANESI_COVER, page_count: 272, published_year: 2020, status: "to_read" }]);

  // The same search again, typed this time: your copy now, Hardcover's not offered twice, and from the cache (AC-4).
  await search(page, "piranesi", { open: false, typed: true });
  const library = page.getByRole("list", { name: "In your library" });
  await expect(library.getByRole("listitem")).toHaveCount(1);
  await expect(fromHardcover(page).getByRole("listitem")).toHaveCount(2);
  await expect(statusLine(page)).toHaveCount(0);
  await library.getByRole("button", { name: "Add to Someday: Piranesi", exact: true }).click();
  await expect(page.locator(".toast-label")).toHaveText("Already in your library");
  expect(await withSql((sql) => sql`SELECT id FROM books WHERE hardcover_id = 444001`)).toHaveLength(1);

  const after = await withSql(searchRow);
  expect(after).toEqual(before);
  expect(await withSql((sql) => sql`SELECT key FROM hardcover_cache WHERE key LIKE 'search:%' ORDER BY key`))
    .toEqual([{ key: LIBRARY_KEY }, { key: LINKED_KEY }, { key: PIR_KEY }, { key: SEARCH_KEY }, { key: `search:${NOTHING}` }]);
});

test("a result's Year or quarter… adds the book at the end of a quarter, and Undo makes the row addable again (task 2.3, AC-4)", ONCE, async ({ page }) => {
  // The quarter you're in: since task 5.34 (D-210) a later quarter takes no book until it opens.
  const year = easternYear();
  const n = Math.floor((Number(today().slice(5, 7)) - 1) / 3) + 1;
  const period = `${year}-Q${n}`;
  const plan = () => withSql((sql) => sql`SELECT period, ordinal FROM reading_plan WHERE user_id = ${E2E_USER} AND book_id = ${LIBRARY.id}`);
  const status = () => withSql((sql) => sql`SELECT status FROM book_status WHERE user_id = ${E2E_USER} AND book_id = ${LIBRARY.id}`);
  const last = () => withSql((sql) => sql`SELECT COALESCE(MAX(ordinal), 0)::int AS n FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${period}`)
    .then((rows) => rows[0].n as number);
  const placed = await last();

  await search(page, "e2e hardcover library");
  const row = page.getByRole("list", { name: "In your library" }).getByRole("listitem");
  const secondary = row.getByRole("button", { name: `Year or quarter…: ${LIBRARY.title}`, exact: true });
  await hydrated(secondary);
  await secondary.click();
  // A book not planned yet: the sheet has no *currently planned* badge.
  const sheet = page.getByRole("dialog", { name: LIBRARY.title });
  await expect(sheet).toBeVisible();
  await expect(sheet.locator(".bdg")).toHaveCount(0);
  await sheet.getByRole("button", { name: new RegExp(`^${year}`) }).click();
  await sheet.getByRole("group", { name: `Quarter of ${year}` }).getByRole("button", { name: new RegExp(`^Q${n}`) }).click();
  await sheet.getByRole("button", { name: `Add to Q${n} ${year}`, exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await expect(row.getByRole("button", { name: `Added to Q${n} ${year}: ${LIBRARY.title}`, exact: true })).toHaveText(`✓ Added to Q${n} ${year}`);
  await expect(page.locator(".toast-label")).toHaveText(`Added to Q${n} ${year}`);
  // The book is last in the quarter, still to read.
  expect(await plan()).toEqual([{ period, ordinal: placed + 1 }]);
  expect(await status()).toEqual([{ status: "to_read" }]);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(plan).toEqual([]);
  // The row can be added again, to the default, without searching again.
  await expect(row.getByRole("button", { name: `Add to Someday: ${LIBRARY.title}`, exact: true })).not.toHaveAttribute("aria-disabled", "true");
  await expect(row.getByRole("button", { name: `Year or quarter…: ${LIBRARY.title}`, exact: true })).not.toHaveAttribute("aria-disabled", "true");
});

test("a Hardcover result's plan sheet header stays author · words, with no universe (task 2.2l, AC-4)", ONCE, async ({ page }) => {
  await search(page, "piranesi");
  const row = fromHardcover(page).getByRole("listitem", { name: "Piranesi The Complete Etchings Hardcover", exact: true });
  await expect(row.locator(".rs")).toHaveText("Luigi Ficacci · 800 pages");
  const opener = row.getByRole("button", { name: "Year or quarter…: Piranesi: The Complete Etchings", exact: true });
  await hydrated(opener);
  await opener.click();
  const sheet = page.getByRole("dialog", { name: "Piranesi" });
  await expect(sheet.locator(".pp-by")).toHaveText(/^Luigi Ficacci · ~[\d,]+k words$/);
});

test("typing pir and pausing lists results without Enter; pi asks nothing; piranesi typed quickly is one request (task 1.22, AC-1)", async ({ page }, info) => {
  await page.goto("/books/add");
  const box = page.getByRole("searchbox", { name: "Title or author" });
  await hydrated(box);
  const requests = searchRequests(page);
  await box.pressSequentially("pi", { delay: 60 });
  await page.waitForTimeout(900);
  expect(requests).toEqual([]);
  await expect(fromHardcover(page)).toHaveCount(0);

  await box.press("r");
  // Listed without Enter. (Once the add below has run, Piranesi itself is under In your library.)
  await expect(page.getByRole("listitem", { name: "Piranesi The Complete Etchings Hardcover", exact: true })).toBeVisible();
  expect(requests).toEqual(["pir"]);
  await expect(statusLine(page)).toHaveCount(0);
  await screenshot(page, info, "book-search-as-you-type");

  // Two characters again: the list clears, and nothing is asked.
  await box.press("Backspace");
  await expect(fromHardcover(page)).toHaveCount(0);
  await box.fill("");
  await box.pressSequentially("piranesi", { delay: 60 });
  await expect(page.getByRole("listitem", { name: "Piranesi The Complete Etchings Hardcover", exact: true })).toBeVisible();
  await page.waitForTimeout(900);
  expect(requests).toEqual(["pir", "piranesi"]);
});

test("a library row's tag says where it sits and a Hardcover row's says Hardcover, each part of the row's name (task 1.22, AC-3)", FLOOR, async ({ page }, info) => {
  await search(page, "piranesi");
  // Piranesi itself, once the add has run, is yours: Someday, under In your library.
  await expect(page.getByRole("listitem", { name: /^Piranesi (Hardcover|Someday)$/ })).toBeVisible();
  await expect(fromHardcover(page).getByRole("listitem", { name: "Piranesi The Complete Etchings Hardcover", exact: true }))
    .toBeVisible();
  await expect(page.getByRole("heading", { name: /^From Hardcover/ })).toBeVisible();

  await search(page, "e2e hardcover library", { open: false, typed: true });
  const library = page.getByRole("list", { name: "In your library" });
  await expect(library.getByRole("listitem", { name: `${LIBRARY.title} Someday`, exact: true })).toBeVisible();
  await expect(library.getByRole("listitem").locator(".tag")).toHaveText(["Someday"]);
  await expect(page.getByRole("heading", { name: /^In your library/ })).toBeVisible();
  await floor(page);
  await screenshot(page, info, "book-search-library-tag");
});

// Task 5.9b, 3 of 3 (TASK-142; F-38): a library result's author, universe and series names are links to their
// pages, the series' named by the series alone; the `#2` and the pages stay text. A Hardcover-only result's names
// are text (asserted with the piranesi search above).
test("a library result's author, universe and series are links to their pages, and meet the floor (AC-2, AC-5)", FLOOR, async ({ page }, info) => {
  await search(page, "e2e linked place book");
  const row = page.getByRole("list", { name: "In your library" }).getByRole("listitem", { name: `${LINKED.title} Someday`, exact: true });
  await expect(row).toBeVisible();
  const line = row.locator(".rs");
  await expect(line).toHaveText(`${LIBRARY.author} · ${LINKED.universe.name} · ${LINKED.series.name} #${LINKED.position} · 321 pages`);
  await expect(line.getByRole("link", { name: LIBRARY.author, exact: true })).toHaveAttribute("href", `/books/authors/${LIBRARY_AUTHOR_ID}`);
  await expect(line.getByRole("link", { name: LINKED.universe.name, exact: true })).toHaveAttribute("href", `/books/universes/${LINKED.universe.id}`);
  await expect(line.getByRole("link", { name: LINKED.series.name, exact: true })).toHaveAttribute("href", `/books/series/${LINKED.series.id}`);
  await expect(line.getByRole("link")).toHaveCount(3);
  // Underlined, so a link in a line of text is told apart by more than colour (axe link-in-text-block).
  await expect(line.getByRole("link").first()).toHaveCSS("text-decoration-line", "underline");
  for (const link of await line.getByRole("link").all()) {
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(24);
  }
  await floor(page);
  await screenshot(page, info, "book-search-place-links");
});

test("a place link opens the series' page (AC-2)", ONCE, async ({ page }) => {
  await search(page, "e2e linked place book");
  const link = page.getByRole("list", { name: "In your library" }).getByRole("link", { name: LINKED.series.name, exact: true });
  await hydrated(link);
  await link.click();
  await expect(page).toHaveURL(new RegExp(`/books/series/${LINKED.series.id}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(LINKED.series.name);
});

// Task 5.55, 3 of 3 (TASK-287, D-250). Invented cache rows of their own, made and removed by each test, so the
// cache rows the tests above count are as they were.
const LANTERNS = { series: 99100, name: "E2E Lanterns", author: 99200, writer: "E2E Lantern Author" };
const LANTERN_KEYS = ["search:e2e lantern", "search:e2e ember", `series:${LANTERNS.series}`];
/** Three of the series, one novella, and a book of no series. You own the third on paper. */
const LANTERN_IDS = [900001, 900002, 900003, 900004, 900010, ...Array.from({ length: 12 }, (_, i) => 900100 + i)];
const OWNED = { id: "e2e-lantern-three", title: "E2E Lantern Three", hardcover: 900003 };
const lantern = (title: string) => `${title} by ${LANTERNS.writer}`;

const hit = (id: number, title: string, position: number | null) => ({ document: {
  id: String(id), title, author_names: [LANTERNS.writer], compilation: false, users_count: 1_000_000 - id, image: {},
  release_year: 2001, pages: 300, contributions: [{ author: { id: LANTERNS.author, name: LANTERNS.writer } }],
  featured_series: position === null ? {} : { position, series: { id: LANTERNS.series, name: LANTERNS.name } },
} });
const inSeries = (id: number, title: string, position: number) => ({ position, compilation: false, book: {
  id, title, subtitle: null, pages: 300, release_year: 2001, users_count: 100, compilation: false, is_partial_book: false,
  canonical_id: null, image: null, contributions: [{ contribution: "Author", author: { id: LANTERNS.author, name: LANTERNS.writer } }],
  book_series: [],
} });

const LONG_SHELF = { id: "e2e-lantern-shelf", name: "Books to read by lantern light before the long winter evenings are over for another year" };

async function cleanLanterns() {
  await withSql(async (sql) => {
    await sql`DELETE FROM books WHERE hardcover_id = ANY(${LANTERN_IDS}::int[])`;
    await sql`DELETE FROM shelves WHERE id = ${LONG_SHELF.id}`;
    await sql`DELETE FROM book_series WHERE name = ${LANTERNS.name}`;
    await sql`DELETE FROM authors a WHERE a.name = ${LANTERNS.writer} AND NOT EXISTS (SELECT 1 FROM books b WHERE b.author_id = a.id)`;
    await sql`DELETE FROM hardcover_cache WHERE key = ANY(${LANTERN_KEYS}::text[])`;
  });
}

/** `more` adds that many main books to the series, from #4: enough for the opened list to scroll. */
async function seedLanterns(more = 0) {
  await cleanLanterns();
  const rows: [string, unknown][] = [
    [LANTERN_KEYS[0], { hits: [hit(900001, "E2E Lantern One", 1), hit(900002, "E2E Lantern Two", 2)] }],
    [LANTERN_KEYS[1], { hits: [hit(900010, "E2E Ember", null)] }],
    [LANTERN_KEYS[2], { series: [{ id: LANTERNS.series, name: LANTERNS.name, book_series: [
      inSeries(900001, "E2E Lantern One", 1), inSeries(900002, "E2E Lantern Two", 2), inSeries(OWNED.hardcover, OWNED.title, 3),
      inSeries(900004, "E2E Lantern Spark", 1.5),
      ...Array.from({ length: more }, (_, i) => inSeries(900100 + i, `E2E Lantern Extra ${i + 4}`, i + 4)),
    ] }] }],
  ];
  await withSql(async (sql) => {
    for (const [key, body] of rows) await sql`INSERT INTO hardcover_cache (key, body) VALUES (${key}, ${sql.json(body as never)})`;
    await sql`INSERT INTO authors (id, name) VALUES ('e2e-lantern-author', ${LANTERNS.writer}) ON CONFLICT DO NOTHING`;
    await sql`INSERT INTO books (id, title, author_id, hardcover_id) VALUES (${OWNED.id}, ${OWNED.title}, 'e2e-lantern-author', ${OWNED.hardcover})`;
    await sql`INSERT INTO book_copies (book_id, format) VALUES (${OWNED.id}, 'physical')`;
  });
}

const check = (page: Page, title: string) => page.getByRole("checkbox", { name: lantern(title), exact: true });
const bar = (page: Page) => page.getByRole("group", { name: "Checked books" });
const lanternCopies = () => withSql((sql) => sql`
  SELECT b.title FROM books b JOIN book_copies c ON c.book_id = b.id
  WHERE b.hardcover_id = ANY(${LANTERN_IDS}::int[]) AND b.deleted_at IS NULL ORDER BY b.title`);

async function physical(page: Page) {
  const chip = page.getByRole("button", { name: "Physical copy", exact: true });
  await hydrated(chip);
  await chip.click();
}

test("two results checked in one search and one in the next add together and undo together; Whole series then Select all checks only what isn't owned (task 5.55, AC-1, AC-3)",
  { tag: ["@at-w390-light", "@at-w1280-light"] }, async ({ page }) => {
    await seedLanterns();
    try {
      await search(page, "e2e lantern");
      await physical(page);
      await check(page, "E2E Lantern One").check();
      await check(page, "E2E Lantern Two").focus();
      await page.keyboard.press("Space");
      await search(page, "e2e ember", { open: false });
      await check(page, "E2E Ember").check();
      // 44px on the phone, 32px from 768px: the label is the target.
      const size = (page.viewportSize()?.width ?? 0) < 768 ? 44 : 32;
      const target = (await check(page, "E2E Ember").locator("..").boundingBox())!;
      expect(target.height).toBeGreaterThanOrEqual(size);
      expect(target.width).toBeGreaterThanOrEqual(size);
      await bar(page).getByRole("button", { name: "Add 3 to Physical copy", exact: true }).click();
      await expect(page.locator(".toast-label")).toHaveText("Added 3 to Physical copy");
      await expect(bar(page)).toHaveCount(0);
      expect((await lanternCopies()).map((r) => r.title)).toEqual(["E2E Ember", "E2E Lantern One", "E2E Lantern Three", "E2E Lantern Two"]);
      await page.getByRole("button", { name: "Undo" }).click();
      await expect.poll(async () => (await lanternCopies()).map((r) => r.title)).toEqual([OWNED.title]);
      // Undo ticks them again (task 6.111): cleared, so the series below starts with nothing checked.
      await expect(bar(page).getByRole("button", { name: "Add 3 to Physical copy", exact: true })).toBeVisible();
      await bar(page).getByRole("button", { name: "Clear", exact: true }).click();
      await expect(bar(page)).toHaveCount(0);

      await search(page, "e2e lantern", { open: false });
      const offer = page.getByRole("button", { name: `Whole series: ${LANTERNS.name}`, exact: true });
      await expect(page.getByRole("button", { name: `Everything by ${LANTERNS.writer}`, exact: true })).toBeVisible();
      await offer.focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("heading", { name: LANTERNS.name, exact: true })).toBeFocused();
      const all = page.getByRole("button", { name: "Select all", exact: true });
      await expect(all).toHaveAccessibleDescription("2 of 3 · 1 already owned");
      await all.click();
      await expect(check(page, "E2E Lantern One")).toBeChecked();
      await expect(check(page, "E2E Lantern Two")).toBeChecked();
      await expect(check(page, OWNED.title)).not.toBeChecked();
      await expect(check(page, "E2E Lantern Spark")).not.toBeChecked();
      await expect(bar(page).getByRole("button", { name: "Add 2 to Physical copy", exact: true })).toBeVisible();
      await expectNoAxeViolations(page, AXE);
      await page.getByRole("button", { name: "‹ Results" }).click();
      await expect(offer).toBeFocused();

      // From 1024px the Add books sheet fits the window, and its Novellas heading is drawn as the others are.
      if ((page.viewportSize()?.width ?? 0) >= 1024) {
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto("/books/list");
        const opener = page.getByRole("button", { name: "Add books", exact: true });
        await hydrated(opener);
        await opener.click();
        const sheet = page.getByRole("dialog");
        const box = sheet.getByRole("searchbox", { name: "Title or author" });
        await hydrated(box);
        await box.fill("e2e lantern");
        await box.press("Enter");
        await check(page, "E2E Lantern One").check();
        await expect.poll(async () => { const b = await bar(page).boundingBox(); return b!.y + b!.height; }).toBeLessThanOrEqual(800);
        await offer.click();
        const sub = sheet.getByRole("heading", { name: /^Novellas and extras/ });
        const size = (el: Element) => getComputedStyle(el).fontSize;
        expect(await sub.evaluate(size)).toBe(await sheet.locator(".wl-head").evaluate(size));
        expect(await sub.locator(".more").evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
      }
    } finally {
      await cleanLanterns();
    }
  });

test("the choice bar and an opened series meet the UX floor: axe, contrast, nothing on --danger, no row under the bar (task 5.55, AC-6)", FLOOR, async ({ page }, info) => {
  // Twelve more in the series, so the opened list is taller than a phone.
  await seedLanterns(12);
  try {
    await search(page, "e2e lantern");
    await physical(page);
    await check(page, "E2E Lantern One").check();
    await expect(bar(page)).toBeVisible();
    // The bar says how tall it is where the page scrolls, for the toast and the scroll padding (6.96).
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--actionbar-h").trim()))
      .toBe(`${await bar(page).evaluate((el) => (el as HTMLElement).offsetHeight)}px`);
    const view = page.viewportSize()!;
    const phone = view.width < 768;
    const size = phone ? 44 : 32;
    const pane = page.locator(".pane-search");
    const offer = page.getByRole("button", { name: `Whole series: ${LANTERNS.name}`, exact: true });

    /** Nothing in the Search pane is red, the bar is 44px, and at the pane's end the last row is above the bar. */
    async function clear() {
      const colours = await pane.locator("*:visible").evaluateAll((all) => all.flatMap((el) => {
        const s = getComputedStyle(el);
        return [s.color, s.backgroundColor, s.borderTopColor];
      }));
      for (const token of ["--danger", "--danger-soft"]) expect(colours, token).not.toContain(await tokenColour(page, token));
      for (const control of await bar(page).getByRole("button").all()) {
        expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      await pane.evaluate((el) => el.scrollIntoView({ block: "end" }));
      const row = (await pane.locator(".row.res:visible").last().boundingBox())!;
      const foot = (await bar(page).boundingBox())!;
      expect(foot.y + foot.height).toBeLessThanOrEqual(view.height + 1);
      expect(row.y + row.height).toBeLessThanOrEqual(foot.y + 1);
    }
    expect((await offer.boundingBox())!.height).toBeGreaterThanOrEqual(size);
    await clear();
    await floor(page);
    await screenshot(page, info, "book-search-checked");
    // A row with a checkbox lines its cover up with its top.
    const first = fromHardcover(page).locator(".row.res").first();
    expect(Math.abs((await first.locator(".cv").boundingBox())!.y - (await first.locator(".rb").boundingBox())!.y)).toBeLessThanOrEqual(4);

    await offer.click();
    await page.getByRole("button", { name: "Select all", exact: true }).click();
    const label = (await page.locator(".wl-row .res-check").first().boundingBox())!;
    expect(label.height).toBeGreaterThanOrEqual(size);
    expect(label.width).toBeGreaterThanOrEqual(size);
    if (phone) {
      // The list really scrolls under the bar: at its top the bar is stuck to the screen's foot, over the list.
      expect((await pane.boundingBox())!.height).toBeGreaterThan(view.height);
      await page.locator(".wl").evaluate((el) => el.scrollIntoView({ block: "start" }));
      const stuck = (await bar(page).boundingBox())!;
      expect(Math.abs(stuck.y + stuck.height - view.height)).toBeLessThanOrEqual(1);
      expect((await pane.locator(".row.res:visible").last().boundingBox())!.y).toBeGreaterThan(stuck.y);
    }
    await clear();
    await floor(page);
    await screenshot(page, info, "book-search-series");

    // A long shelf's name wraps inside the row's Add to … button, which stays in its card.
    await withSql((sql) => sql`INSERT INTO shelves (id, name, user_id, kind) VALUES (${LONG_SHELF.id}, ${LONG_SHELF.name}, ${E2E_USER}, 'books')`);
    await page.goto(`/books/add?shelf=${LONG_SHELF.id}`);
    await search(page, "e2e lantern", { open: false });
    const add = fromHardcover(page).getByRole("button", { name: `Add to ${LONG_SHELF.name}` }).first();
    const card = (await fromHardcover(page).locator(".row.res").first().boundingBox())!;
    const button = (await add.boundingBox())!;
    expect(button.x + button.width).toBeLessThanOrEqual(card.x + card.width);
  } finally {
    await cleanLanterns();
  }
});

test("two checked books added from an inbox note say it is resolved, once, at every width, and Undo reopens it (task 5.55b, AC-6)", ONCE, async ({ page }, info) => {
  const note = "e2e lantern note";
  const open = () => withSql(async (sql) => (await sql`SELECT resolved_at IS NULL AS open FROM inbox WHERE raw_text = ${note}`)[0].open);
  await seedLanterns();
  try {
    const [{ id }] = await withSql((sql) => sql`INSERT INTO inbox (user_id, raw_text, kind) VALUES (${E2E_USER}, ${note}, 'books') RETURNING id`);
    await page.goto(`/books/add?note=${id}`);
    await search(page, "e2e lantern", { open: false });
    await check(page, "E2E Lantern One").check();
    await check(page, "E2E Lantern Two").check();
    await bar(page).getByRole("button", { name: "Add 2 to Someday", exact: true }).click();
    const toast = page.locator(".toast-region");
    await expect(toast.locator(".toast-detail")).toHaveText("inbox note resolved");
    // One polite region holds the words, so they are read once.
    await expect(page.locator("[aria-live], [role=status], [role=alert]").filter({ hasText: "inbox note resolved" })).toHaveCount(1);
    expect(await open()).toBe(false);
    // Focus on Undo holds the toast while every width is looked at.
    const undo = toast.getByRole("button", { name: "Undo" });
    await undo.focus();
    for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await expectNoHorizontalScroll(page);
      const box = (await toast.locator(".toast-detail").boundingBox())!;
      expect(box.x, `${width}`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${width}`).toBeLessThanOrEqual(width);
      await expectNoAxeViolations(page, AXE);
      await screenshot(page, info, `book-search-note-${width}`);
    }
    await undo.click();
    await expect.poll(open).toBe(true);
  } finally {
    await withSql((sql) => sql`DELETE FROM inbox WHERE raw_text = ${note}`);
    await cleanLanterns();
  }
});
