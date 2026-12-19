// @area: books
// Task 1.23 (D-85): a listen in a real browser, at every width, light and dark
// (AC-1, AC-4, AC-6). A master-list row with a listen carries the headphones
// glyph, an image named *Listened*, and its reads and listens counted apart; a
// book only read on the page shows no glyph; one being listened to shows the
// glyph named *Listening*; the status control offers *Listening* beside
// *Reading*; In flight lists a Listening book under its own *Listening* heading.
// The books are made here, under E2E ids the rest of the suite doesn't use, and
// removed after the last test.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { testSql, type TestSql } from "../db";
import {
  FLOOR, computedStyle, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, tokenColour,
} from "./helpers";

const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria",
  "target-size", "label", "svg-img-alt",
];

const BOTH = { id: "e2e-au-both", title: "E2E Au Twice Read Once Heard" };
const HEARD = { id: "e2e-au-heard", title: "E2E Au Heard Once" };
const SEEN = { id: "e2e-au-seen", title: "E2E Au Read Once" };
const NOW = { id: "e2e-au-now", title: "E2E Au Listening Now" };
const EYES = { id: "e2e-au-eyes", title: "E2E Au Reading Now" };
/** The finish's question (task 5.53): under a title the searches above don't match. */
const WHICH = { id: "e2e-aw-which", title: "E2E Aw Two Versions" };
const BOOKS = [BOTH, HEARD, SEEN, NOW, EYES, WHICH];

async function withSql<T>(work: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

const clean = () => withSql((sql) => sql`DELETE FROM books WHERE id = ANY(${BOOKS.map((b) => b.id)}::text[])`);

test.beforeAll(async () => {
  await clean();
  await withSql(async (sql) => {
    for (const b of BOOKS) await sql`INSERT INTO books (id, title) VALUES (${b.id}, ${b.title})`;
    for (const [b, status] of [[BOTH, "read"], [HEARD, "read"], [SEEN, "read"], [NOW, "listening"], [EYES, "reading"]] as const) {
      const done = status === "read";
      await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision, started_on, started_on_precision)
                VALUES (${E2E_USER}, ${b.id}, ${status}, ${done ? "2026-03-17" : null}, ${done ? "exact" : "none"},
                        ${done ? null : "2026-10-21"}, ${done ? "none" : "exact"})`;
    }
    for (const [b, on, format] of [
      [BOTH, "2022-05-01", "text"], [BOTH, "2024-05-01", "audio"], [BOTH, "2026-03-17", "text"],
      [HEARD, "2026-03-17", "audio"], [SEEN, "2026-03-17", "text"],
    ] as const) {
      await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, format)
                VALUES (${E2E_USER}, ${b.id}, ${on}, 'exact', ${format})`;
    }
  });
});
test.afterAll(clean);

const bookRow = (page: Page, title: string) =>
  page.locator(".book-row", { has: page.locator(".row-title", { hasText: title }) });
const glyphs = (scope: Locator) => scope.locator('svg[role="img"].listen');

/** The glyph draws in its text's colour, never a state colour of its own. */
async function inheritsText(page: Page, glyph: Locator) {
  const own = await glyph.evaluate((el) => {
    const s = getComputedStyle(el);
    return { stroke: s.stroke, parent: getComputedStyle(el.parentElement!).color };
  });
  expect(own.stroke).toBe(own.parent);
  for (const token of ["--ready", "--blocked", "--danger"]) expect(own.stroke, token).not.toBe(await tokenColour(page, token));
}

test("the master list: the glyph and the counts, apart (AC-1, AC-4, AC-6)", FLOOR, async ({ page }, info) => {
  await page.goto("/books/list?q=E2E%20Au");
  const both = bookRow(page, BOTH.title);
  await expect(glyphs(both)).toHaveCount(1);
  await expect(glyphs(both)).toHaveAccessibleName("Listened");
  await expect(both.locator(".row-reads")).toHaveText("Read 2× · Listened 1×");

  const heard = bookRow(page, HEARD.title);
  await expect(glyphs(heard)).toHaveAccessibleName("Listened");
  await expect(heard.locator(".row-reads")).toHaveText("Listened 1×");

  // A book only read on the page shows none.
  const seen = bookRow(page, SEEN.title);
  await expect(glyphs(seen)).toHaveCount(0);
  await expect(seen.locator(".row-reads")).toHaveText("Read 1×");

  const now = bookRow(page, NOW.title);
  await expect(glyphs(now)).toHaveAccessibleName("Listening");
  await expect(now.locator(".row-reads")).toHaveCount(0);
  await expect(glyphs(bookRow(page, EYES.title))).toHaveCount(0);

  // An image with a name, never colour alone, in the text's own colour.
  expect(await glyphs(both).evaluate((el) => el.tagName.toLowerCase())).toBe("svg");
  await inheritsText(page, glyphs(both));
  const { color } = await computedStyle(both.locator(".row-reads"), ["color"]);
  for (const token of ["--ready", "--blocked", "--danger"]) expect(color, token).not.toBe(await tokenColour(page, token));

  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "audiobooks-list");
});

test("the Reading chip lists Reading and Listening books both (AC-4)", async ({ page }) => {
  await page.goto("/books/list?status=reading&q=E2E%20Au");
  await expect(page.locator(".book-row .row-title")).toHaveText([NOW.title, EYES.title]);
});

test("the status control offers Listening beside Reading, a real button with its name (AC-4, AC-6)", FLOOR, async ({ page }, info) => {
  await page.goto("/books/list?q=E2E%20Au");
  const row = bookRow(page, NOW.title);
  const toggle = row.locator(".status-toggle");
  await hydrated(toggle);
  await toggle.click();
  const group = row.getByRole("group", { name: `Status of ${NOW.title}` });
  // *Park* follows DNF on a book it can put away, Listening included (task 5.15, TASK-109).
  await expect(group.getByRole("button")).toHaveText(["To read", "Reading", "Listening", "Read", "DNF", "Park"]);
  const listening = group.getByRole("button", { name: "Listening" });
  await expect(listening).toHaveAttribute("aria-pressed", "true");
  expect((await listening.boundingBox())!.height).toBeGreaterThanOrEqual(24);
  await expect(glyphs(row)).toHaveAccessibleName("Listening");
  await inheritsText(page, glyphs(row));

  await expectNoHorizontalScroll(page);
  // The page scrolled to the open control; at the top the sticky bar (and, since 2.2i, its 44px tab
  // row) covers none of the chips, so axe's target-size judges the links, not the bar over them.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "audiobooks-control");
});

test("In flight lists a Listening book under Listening, not Reading (AC-1, AC-6)", FLOOR, async ({ page }, info) => {
  await page.goto("/books/status");
  const reading = page.locator('section[data-flight="reading"]');
  const listening = page.locator('section[data-flight="listening"]');
  await expect(listening.getByRole("heading", { level: 2 })).toHaveText(/^Listening\s*\d+ books?$/);
  await expect(listening.locator(".row-title", { hasText: NOW.title })).toHaveCount(1);
  await expect(reading.locator(".row-title", { hasText: NOW.title })).toHaveCount(0);
  await expect(reading.locator(".row-title", { hasText: EYES.title })).toHaveCount(1);
  // Reading comes first.
  const heads = await page.locator("section[data-flight] h2").allTextContents();
  expect(heads.map((h) => h.split(/\s/)[0])).toEqual(["Reading", "Listening"]);
  const glyph = glyphs(listening.locator(".row", { has: page.locator(".row-title", { hasText: NOW.title }) }));
  await expect(glyph).toHaveAccessibleName("Listening");
  await inheritsText(page, glyph);

  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "audiobooks-in-flight");
});

test("Done: a book with a listen carries the glyph named Listened; one only read, none (AC-6)", FLOOR, async ({ page }, info) => {
  await page.goto("/books/status?tab=done");
  const row = (title: string) => page.locator(".row", { has: page.locator(".row-title", { hasText: title }) });
  await expect(glyphs(row(HEARD.title))).toHaveAccessibleName("Listened");
  await expect(glyphs(row(SEEN.title))).toHaveCount(0);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "audiobooks-done");
});

// --- Task 5.53, 4 of 4 (TASK-281): which copy a listen was ------------------------------------------------

const ASK = "Which one did you listen to?";
/** WHICH being listened to, with these audiobooks and no read. */
const listenTo = (...names: string[]) => withSql(async (sql) => {
  await sql`DELETE FROM read_events WHERE book_id = ${WHICH.id}`;
  await sql`DELETE FROM book_status WHERE book_id = ${WHICH.id}`;
  await sql`DELETE FROM book_copies WHERE book_id = ${WHICH.id}`;
  await sql`INSERT INTO book_status (user_id, book_id, status, started_on, started_on_precision)
            VALUES (${E2E_USER}, ${WHICH.id}, 'listening', '2026-10-21', 'exact')`;
  for (const name of names) await sql`INSERT INTO book_copies (book_id, format, name) VALUES (${WHICH.id}, 'audio', ${name})`;
});
/** The copy each of WHICH's reads names. */
const listens = () => withSql((sql) => sql<{ name: string | null }[]>`
  SELECT c.name FROM read_events r LEFT JOIN book_copies c ON c.id = r.copy_id WHERE r.book_id = ${WHICH.id} ORDER BY r.id`)
  .then((rows) => rows.map((r) => r.name));

/** The Library row of WHICH, opened, *Read* pressed. */
async function finishing(page: Page) {
  await page.goto("/books/list?q=E2E%20Aw");
  const row = bookRow(page, WHICH.title);
  await hydrated(row.locator(".status-toggle"));
  await row.locator(".status-toggle").click();
  await row.getByRole("group", { name: `Status of ${WHICH.title}` }).getByRole("button", { name: "Read", exact: true }).click();
  await expect(row.getByRole("group", { name: "Finished", exact: true })).toBeVisible();
  return row;
}

test("finishing a listen of a book with two audiobook copies asks which, by keyboard, with Undo; one copy isn't asked about (5.53 AC-1, AC-2)", { tag: ["@at-w390-light", "@at-w1280-light"] }, async ({ page }) => {
  await listenTo("Jim Dale", "Full cast");
  const row = await finishing(page);
  const ask = row.getByRole("group", { name: ASK, exact: true });
  await expect(ask.getByRole("radio")).toHaveCount(3);
  await expect(ask.getByRole("radio", { name: "Not sure" })).toBeChecked();
  await expectNoAxeViolations(page, AXE, ".which-copy");
  await ask.getByRole("radio", { name: "Not sure" }).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(ask.getByRole("radio", { name: "Full cast" })).toBeChecked();
  await row.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(listens).toEqual(["Full cast"]);
  await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
  await expect.poll(listens).toEqual([]);

  await listenTo("Full cast");
  const single = await finishing(page);
  // The reads, and the copies with them, are in: nothing more is coming to ask with.
  await page.waitForLoadState("networkidle");
  await expect(single.getByRole("group", { name: ASK, exact: true })).toHaveCount(0);
  await single.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(listens).toEqual([null]);
});

// One open row, resized: the question lays out by CSS alone.
test("the question, and All reads' copy, meet the UX floor at every width, light and dark: 44px, axe, contrast, no --danger, screenshots (5.53 AC-4, AC-5)", { tag: "@at-w390-light" }, async ({ page }, info) => {
  await listenTo("Jim Dale", "Full cast");
  const row = await finishing(page);
  const check = async (controls: Locator, name: string) => {
    for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]] as const) {
      await page.setViewportSize({ width, height });
      expect(await controls.count(), name).toBeGreaterThan(0);
      for (const c of await controls.all()) {
        const at = `${await c.textContent()} ${name} ${width}px`;
        const box = (await c.boundingBox())!;
        expect(Math.min(box.width, box.height), at).toBeGreaterThanOrEqual(width < 768 ? 44 : 24);
        const style = await computedStyle(c, ["background-color", "color", "border-color"]);
        for (const token of ["--danger", "--danger-soft"]) expect(Object.values(style), at).not.toContain(await tokenColour(page, token));
      }
      await expectNoHorizontalScroll(page);
      await controls.first().evaluate((el) => el.scrollIntoView({ block: "center" }));
      for (const colorScheme of ["dark", "light"] as const) {
        await page.emulateMedia({ colorScheme });
        expect(await contrastFailures(page), `${name} ${width} ${colorScheme}`).toEqual([]);
        await expectNoAxeViolations(page, colorScheme === "dark" ? ["color-contrast"] : AXE, ".which-copy");
        await screenshot(page, info, `${name}-${width}-${colorScheme}`);
      }
    }
  };
  await check(row.locator(".which-copy label.opt"), "which-copy-finish");

  // *Not sure* never blocks; *All reads* says it later, with Undo.
  await row.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(listens).toEqual([null]);
  await row.getByRole("button", { name: "All reads (1)" }).click();
  const opener = (words: string) => row.getByRole("button", { name: `Listened · ${words}, read 1`, exact: true });
  await opener("not sure").click();
  await expect(row.getByRole("group", { name: "Which one, read 1", exact: true })).toBeVisible();
  await check(row.locator(".reads button, .reads label.opt"), "which-copy-all-reads");
  await row.getByRole("radio", { name: "Jim Dale" }).check();
  await row.locator(".reads").getByRole("button", { name: "Save", exact: true }).click();
  await expect(opener("Jim Dale")).toBeFocused();
  expect(await listens()).toEqual(["Jim Dale"]);
  await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
  await expect(opener("not sure")).toBeVisible();
  expect(await listens()).toEqual([null]);
});
