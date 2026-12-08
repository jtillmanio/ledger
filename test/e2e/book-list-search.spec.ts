// @area: books
// Task 1.22: the master list searches as you type, in a real browser, at every
// width, light and dark (AC-1's list half, AC-5, AC-6). Three characters and a
// pause replace ?q= with no history entry per keystroke, and since task 5.24 a
// search runs over the whole Library, setting a chip already chosen aside in
// ?was= until the box is cleared; two characters ask nothing, and going back
// under three after a search shows the list again; a reload reads ?q= on the server. The books are
// made here, under an E2E title the rest of the suite doesn't use, and removed
// after the last test.
import { expect, test, type Page, type Request } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { testSql, type TestSql } from "../db";
import {
  FLOOR, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, tokenColour,
} from "./helpers";

const AXE = [
  "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role", "aria-prohibited-attr",
  "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria", "target-size", "label",
];
/** Two of them match `pir`; the third doesn't. */
const BOOKS = [
  { id: "e2e-list-pirouette", title: "E2E Pirouette Book" },
  { id: "e2e-list-piranesi", title: "E2E Piranesi Book" },
  { id: "e2e-list-quietude", title: "E2E Quietude Book" },
];

async function withSql<T>(work: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

/**
 * Task 5.24's books, all matching `kestrel`: one in each status a search must reach (Read, DNF, Parked,
 * Unlisted), one On deck, one owned on paper in the genre `Kestrelcore`, and one bare (neither).
 */
const GENRE = "Kestrelcore";
const KESTREL = {
  read: { id: "e2e-list-k-read", title: "E2E Kestrel Read Book", status: "read" },
  deck: { id: "e2e-list-k-deck", title: "E2E Kestrel Deck Book", status: "to_read" },
  owned: { id: "e2e-list-k-owned", title: "E2E Kestrel Owned Book", status: "to_read" },
  bare: { id: "e2e-list-k-bare", title: "E2E Kestrel Bare Book", status: "to_read" },
  dnf: { id: "e2e-list-k-dnf", title: "E2E Kestrel Stopped Book", status: "dnf" },
  parked: { id: "e2e-list-k-parked", title: "E2E Kestrel Parked Book", status: "parked" },
  unlisted: { id: "e2e-list-k-unlisted", title: "E2E Kestrel Unlisted Book", status: "unlisted" },
};
/**
 * Task 5.40's series (D-218): its name is in none of its books' titles, nor in `pir` or `kestrel`, so a
 * search for it finds its books by the series alone. Listed here out of position order; one is Read.
 */
const QUILL = { id: "e2e-list-quill-series", name: "E2E Quillwright Saga" };
const QUILL_BOOKS = [
  { id: "e2e-list-quill-3", title: "E2E Inkwell Third", pos: 3, status: "to_read" },
  { id: "e2e-list-quill-1", title: "E2E Inkwell First", pos: 1, status: "to_read" },
  { id: "e2e-list-quill-2", title: "E2E Inkwell Second", pos: 2, status: "read" },
];
const ALL_IDS = [
  ...BOOKS.map((b) => b.id), ...Object.values(KESTREL).map((b) => b.id), ...QUILL_BOOKS.map((b) => b.id),
];

const clean = () => withSql(async (sql) => {
  await sql`DELETE FROM book_genres WHERE book_id = ANY(${ALL_IDS}::text[])`;
  await sql`DELETE FROM books WHERE id = ANY(${ALL_IDS}::text[])`;
  await sql`DELETE FROM book_series WHERE id = ${QUILL.id}`;
});

test.beforeAll(async () => {
  await clean();
  await withSql(async (sql) => {
    for (const b of BOOKS) {
      await sql`INSERT INTO books (id, title) VALUES (${b.id}, ${b.title})`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${b.id}, 'to_read')`;
    }
    for (const b of Object.values(KESTREL)) {
      await sql`INSERT INTO books (id, title) VALUES (${b.id}, ${b.title})`;
      await sql`INSERT INTO book_status (user_id, book_id, status, parked_on)
        VALUES (${E2E_USER}, ${b.id}, ${b.status}, ${b.status === "parked" ? "2026-10-01" : null})`;
    }
    await sql`INSERT INTO book_series (id, name) VALUES (${QUILL.id}, ${QUILL.name})`;
    for (const b of QUILL_BOOKS) {
      await sql`INSERT INTO books (id, title, series_id, series_position) VALUES (${b.id}, ${b.title}, ${QUILL.id}, ${b.pos})`;
      await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
        VALUES (${E2E_USER}, ${b.id}, ${b.status}, ${b.status === "read" ? "2026-03-03" : null}, ${b.status === "read" ? "exact" : "none"})`;
    }
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${KESTREL.deck.id}, 'on_deck', (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = 'on_deck'))`;
    await sql`INSERT INTO owned_copies (book_id, format) VALUES (${KESTREL.owned.id}, 'physical')`;
    await sql`INSERT INTO book_genres (book_id, genre) VALUES (${KESTREL.owned.id}, ${GENRE})`;
  });
});
test.afterAll(clean);

const box = (page: Page) => page.getByRole("searchbox", { name: "Search books" });
const titles = (page: Page) => page.locator(".book-row .row-title");
const ours = (page: Page) => titles(page).filter({ hasText: /^E2E (Pirouette|Piranesi|Quietude) Book$/ });

/** The list's own requests from now on: the navigations a search makes, not a link's prefetch. */
function listRequests(page: Page) {
  const seen: string[] = [];
  const on = (r: Request) => {
    const url = new URL(r.url());
    if (url.pathname === "/books/list" && !r.headers()["next-router-prefetch"]) seen.push(url.search);
  };
  page.on("request", on);
  return seen;
}

async function open(page: Page, path = "/books/list") {
  await page.goto(path);
  await hydrated(box(page));
}

test("typing pir and pausing narrows the list and puts ?q=pir in the URL, without Enter (AC-1, AC-5)", FLOOR, async ({ page }, info) => {
  await open(page);
  await expect(ours(page)).toHaveCount(3);
  await box(page).pressSequentially("pir", { delay: 60 });
  await expect(page).toHaveURL(/\/books\/list\?q=pir$/);
  await expect(ours(page)).toHaveText(["E2E Piranesi Book", "E2E Pirouette Book"]);
  await expect(box(page)).toHaveValue("pir");
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "book-list-search-pir");
});

test("typing pi and pausing makes no request; back under three after a search shows the whole list (AC-1, AC-5)", async ({ page }) => {
  await open(page);
  const requests = listRequests(page);
  await box(page).pressSequentially("pi", { delay: 60 });
  await page.waitForTimeout(900);
  expect(requests).toEqual([]);
  await expect(page).toHaveURL(/\/books\/list$/);

  await box(page).press("r");
  await expect(page).toHaveURL(/\?q=pir$/);
  await expect(ours(page)).toHaveCount(2);
  await box(page).press("Backspace");
  await expect(page).toHaveURL(/\/books\/list$/);
  await expect(ours(page)).toHaveCount(3);
  await expect(box(page)).toHaveValue("pi");
});

test("piranesi typed quickly is one search, not six, and one Back leaves the list (AC-1, AC-5)", async ({ page }) => {
  // The page before the list (/books itself redirects to the list).
  await page.goto("/books/status");
  await open(page);
  const requests = listRequests(page);
  await box(page).pressSequentially("piranesi", { delay: 60 });
  await expect(page).toHaveURL(/\?q=piranesi$/);
  await expect(ours(page)).toHaveText(["E2E Piranesi Book"]);
  await page.waitForTimeout(900);
  expect(requests.filter((s) => s.includes("q="))).toHaveLength(1);
  await page.goBack();
  await expect(page).toHaveURL(/\/books\/status$/);
});

test("a chip chosen before a search moves into ?was=; a reload reads both; clearing the box puts the chip back (AC-5)", async ({ page }) => {
  await open(page, "/books/list?status=to_read");
  await box(page).pressSequentially("pir", { delay: 60 });
  // Task 5.24: the search runs over the whole Library, and remembers what it replaced.
  await expect(page).toHaveURL(/\/books\/list\?q=pir&was=status%3Dto_read$/);
  await expect(ours(page)).toHaveCount(2);
  await expect(page.getByRole("link", { name: "To read" })).toHaveAttribute("aria-current", "false");

  await page.reload();
  await hydrated(box(page));
  await expect(box(page)).toHaveValue("pir");
  await expect(ours(page)).toHaveText(["E2E Piranesi Book", "E2E Pirouette Book"]);
  // Clearing the search puts To read back, and the box follows the URL.
  await box(page).fill("");
  await expect(page).toHaveURL(/\/books\/list\?status=to_read$/);
  await expect(page.getByRole("link", { name: "To read" })).toHaveAttribute("aria-current", "true");
  await expect(box(page)).toHaveValue("");
});

// Task 5.24 (TASK-171): a search finds every book, whatever was chosen; a chip tapped then narrows it, and
// clearing it puts the filters back. These set their own viewport (390 and 1280px): they run in w390-light.
const ONCE = { tag: "@at-w390-light" };
const row = (page: Page, title: string) => page.locator(".book-row").filter({ has: page.locator(".row-title", { hasText: title }) });
const chip = (page: Page, name: string) => page.locator("main a.chip", { hasText: new RegExp(`^${name}$`) });
const current = (page: Page) => page.locator('main a.chip[aria-current="true"]');

for (const [width, height] of [[390, 844], [1280, 800]]) {
  test(`at ${width}px a search with To read → On deck chosen finds a Read book; Read keeps it, To read drops it; clearing brings On deck back (AC-1, AC-5)`, ONCE, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await open(page, "/books/list?status=to_read&level=on_deck");
    await expect(row(page, KESTREL.deck.title)).toHaveCount(1);
    await expect(row(page, KESTREL.read.title)).toHaveCount(0);

    await box(page).pressSequentially("Kestrel Read", { delay: 40 });
    await expect(page).toHaveURL(/[?&]q=Kestrel\+Read&was=status%3Dto_read%26level%3Don_deck$/);
    await expect(row(page, KESTREL.read.title)).toHaveCount(1);
    // Nothing is chosen until a chip is tapped.
    await expect(current(page)).toHaveCount(0);
    await expectNoAxeViolations(page, AXE);
    await screenshot(page, info, `book-list-search-every-${width}`);

    await chip(page, "Read").click();
    await expect(page).toHaveURL(/\?status=read&q=Kestrel\+Read&was=/);
    await expect(row(page, KESTREL.read.title)).toHaveCount(1);
    await expect(chip(page, "Read")).toHaveAttribute("aria-current", "true");
    await expect(box(page)).toHaveValue("Kestrel Read");

    await chip(page, "To read").click();
    await expect(page).toHaveURL(/\?status=to_read&q=Kestrel\+Read&was=/);
    await expect(row(page, KESTREL.read.title)).toHaveCount(0);
    // The empty search result is drawn (AC-5).
    await expect(page.locator(".rows .empty")).toHaveText("Nothing matches. Try a broader filter.");
    await expectNoAxeViolations(page, AXE);

    await box(page).fill("");
    await expect(page).toHaveURL(/\/books\/list\?status=to_read&level=on_deck$/);
    await expect(current(page)).toHaveText(["To read", "On deck"]);
    await expect(row(page, KESTREL.deck.title)).toHaveCount(1);
    await expect(row(page, KESTREL.read.title)).toHaveCount(0);
    await expectNoAxeViolations(page, AXE);
  });
}

test("with Physical and a genre chosen, a search finds a book with neither; clearing puts both back (AC-2)", ONCE, async ({ page }) => {
  await open(page, `/books/list?genre=${GENRE}&owned=physical`);
  await expect(row(page, KESTREL.owned.title)).toHaveCount(1);
  await expect(row(page, KESTREL.bare.title)).toHaveCount(0);

  await box(page).pressSequentially("Kestrel Bare", { delay: 40 });
  await expect(row(page, KESTREL.bare.title)).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Owned: Any" })).toBeVisible();

  await box(page).fill("");
  await expect(page).toHaveURL(new RegExp(`/books/list\\?genre=${GENRE}&owned=physical$`));
  await expect(chip(page, GENRE)).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("button", { name: "Owned: Physical" })).toBeVisible();
  await expect(row(page, KESTREL.owned.title)).toHaveCount(1);
  await expect(row(page, KESTREL.bare.title)).toHaveCount(0);
});

test("a search lists a Parked, an Unlisted and a DNF book, each with its badge (AC-3)", ONCE, async ({ page }) => {
  await open(page, "/books/list?status=reading");
  await box(page).pressSequentially("kestrel", { delay: 40 });
  await expect(page).toHaveURL(/\?q=kestrel&was=status%3Dreading$/);
  for (const [b, badge] of [[KESTREL.parked, /parked/i], [KESTREL.unlisted, /unlisted/i], [KESTREL.dnf, /dnf/i]] as const) {
    await expect(row(page, b.title)).toHaveCount(1);
    await expect(row(page, b.title).locator("button.status-toggle")).toHaveText(badge);
  }
  await expect(row(page, KESTREL.read.title)).toHaveCount(1);
});

test("a reload, and Back from a book's sheet, with a search typed show the same rows (AC-4)", ONCE, async ({ page }) => {
  await open(page, "/books/list?status=to_read&level=on_deck");
  await box(page).pressSequentially("kestrel", { delay: 40 });
  await expect(row(page, KESTREL.read.title)).toHaveCount(1);
  await chip(page, "Read").click();
  await expect(page).toHaveURL(/\?status=read&q=kestrel&was=/);
  const before = await titles(page).allTextContents();
  expect(before).toEqual([KESTREL.read.title]);
  const url = page.url();

  await page.reload();
  await hydrated(box(page));
  await expect(box(page)).toHaveValue("kestrel");
  await expect(titles(page)).toHaveText(before);

  await row(page, KESTREL.read.title).locator(".row-title a").click();
  await expect(page).not.toHaveURL(url);
  await page.goBack();
  await expect(page).toHaveURL(url);
  await expect(titles(page)).toHaveText(before);
  await expect(chip(page, "Read")).toHaveAttribute("aria-current", "true");
});

// Task 5.40 (TASK-222, D-218): a series' name finds its books, in position order, a Read one included. These
// set their own viewport (390 and 1280px): they run in w390-light.
for (const [width, height] of [[390, 844], [1280, 800]]) {
  test(`at ${width}px a series' name lists its books in position order; Read keeps only its read one; the floor holds (AC-1, AC-5)`, ONCE, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await open(page);
    await box(page).pressSequentially(QUILL.name, { delay: 30 });
    await expect(page).toHaveURL(/\/books\/list\?q=E2E\+Quillwright\+Saga$/);
    // Position order, not the order they were inserted in (3, 1, 2).
    await expect(titles(page)).toHaveText(["E2E Inkwell First", "E2E Inkwell Second", "E2E Inkwell Third"]);
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, AXE);
    expect(await contrastFailures(page)).toEqual([]);
    // Nothing in the list resolves to --danger: a page of books is no error.
    const danger = await tokenColour(page, "--danger");
    const red = await page.locator("main").evaluate((main, d) => [...main.querySelectorAll("*")].filter((el) => {
      const s = getComputedStyle(el);
      return [s.color, s.backgroundColor, s.borderTopColor].includes(d);
    }).map((el) => el.outerHTML.slice(0, 80)), danger);
    expect(red).toEqual([]);
    await screenshot(page, info, `book-list-search-series-${width}`);

    await chip(page, "Read").click();
    await expect(page).toHaveURL(/\?status=read&q=E2E\+Quillwright\+Saga/);
    await expect(titles(page)).toHaveText(["E2E Inkwell Second"]);
    await expect(chip(page, "Read")).toHaveAttribute("aria-current", "true");
    await expectNoAxeViolations(page, AXE);
  });
}

// The UX floor's screenshots (AC-5): a search typed over a chosen filter, at each ui.viewports width.
test("screenshots at every viewport width with a search typed (AC-5)", ONCE, async ({ page }, info) => {
  await open(page, "/books/list?status=to_read&level=on_deck");
  await box(page).pressSequentially("kestrel", { delay: 40 });
  await expect(row(page, KESTREL.parked.title)).toHaveCount(1);
  for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    await expectNoHorizontalScroll(page);
    await screenshot(page, info, `book-list-search-kestrel-${width}`);
  }
});

test("the box is a named search input, and its searching state is a polite live region (AC-6)", async ({ page }) => {
  await open(page);
  await expect(box(page)).toHaveAttribute("type", "search");
  await expect(page.locator(".list-searching")).toHaveAttribute("role", "status");
  await expect(page.locator(".list-searching")).toHaveAttribute("aria-live", "polite");
  await expect(page.getByRole("search")).toHaveCount(1);
  // Said once a search, not once a keystroke: count the times the region comes to read Searching….
  await page.evaluate(() => {
    const live = document.querySelector(".list-searching")!;
    const w = window as unknown as { said: number };
    w.said = 0;
    let last = live.textContent;
    new MutationObserver(() => {
      if (live.textContent === "Searching…" && last !== "Searching…") w.said++;
      last = live.textContent;
    }).observe(live, { childList: true, subtree: true, characterData: true });
  });
  await box(page).pressSequentially("piranesi", { delay: 60 });
  await expect(page).toHaveURL(/\?q=piranesi$/);
  await expect(page.locator(".list-searching")).toHaveText("");
  expect(await page.evaluate(() => (window as unknown as { said: number }).said)).toBe(1);
});
