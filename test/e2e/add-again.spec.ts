// @area: comics
// 6.111 (TASK-426) in a real browser: an issue added at the end of a run, taken
// back and added again keeps its number (AC-1, AC-2), and an issue *Search*
// finds in a series the catalog doesn't have asks for its answer before its row
// says *Added* (AC-1, AC-4), with *Drop* to take it out (AC-5) and the UX floor
// (AC-6). And (TASK-427) *Undo* puts back what you typed or chose and gives the
// inbox note back, said once, with focus left where it was. Metron's answer is
// seeded in metron_cache, as issue-search.spec.ts does. This file removes what
// it makes.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { testSql, type TestSql } from "../db";
import { FLOOR, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, routeCovers, screenshot } from "./helpers";

const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-required-children", "aria-required-parent", "aria-valid-attr-value", "aria-hidden-focus",
  "list", "listitem", "landmark-unique", "duplicate-id-aria", "target-size", "heading-order", "label",
];
const RUN = { id: "e2e-add-again", title: "E2E Add Again" };
const issueId = (n: number) => `e2e-add-again-${n}`;
const held = (n: number) => `E2E Again (2031) #${n}`;
// Two volumes of a series only Metron has, both answering one search.
const NEW = "E2E Uncharted (2032) #1";
const OTHER = "E2E Uncharted (2040) #1";
const KEY = "issue/?number=1&series_name=e2e+uncharted";
const metronIssue = (id: number, name: string, year: number) => ({
  id, series: { id: id + 1, name, volume: 1, year_began: year }, number: "1", issue: `${name} (${year}) #1`,
  cover_date: `${year}-08-01`, store_date: null, image: null, cover_hash: "", modified: "2025-01-12T22:42:37-05:00",
});
const BODY = { count: 2, next: null, previous: null,
  results: [metronIssue(990_426_001, "E2E Uncharted", 2032), metronIssue(990_426_003, "E2E Uncharted", 2040)] };
const NOTE = "E2E Again note";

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
    await sql`DELETE FROM inbox WHERE raw_text = ${NOTE}`;
    await sql`DELETE FROM run_issues WHERE run_id = ${RUN.id}`;
    await sql`DELETE FROM runs WHERE id = ${RUN.id}`;
    await sql`DELETE FROM issues WHERE label LIKE 'E2E Again%' OR label LIKE 'E2E Uncharted%'`;
    await sql`DELETE FROM metron_cache WHERE key = ${KEY}`;
  });
}

/** A run of 12, and a number 13 removed long ago. */
async function seed() {
  await clean();
  await withSql(async (sql) => {
    await sql`INSERT INTO metron_cache (key, body) VALUES (${KEY}, ${sql.json(BODY as never)})`;
    await sql`INSERT INTO runs (id, title) VALUES (${RUN.id}, ${RUN.title})`;
    for (let n = 1; n <= 13; n++) {
      await sql`INSERT INTO issues (id, label) VALUES (${issueId(n)}, ${held(n === 13 ? 99 : n)})`;
      await sql`INSERT INTO run_issues (run_id, sequence, issue_id, deleted_at)
        VALUES (${RUN.id}, ${n}, ${issueId(n)}, ${n === 13 ? new Date("2026-01-01") : null})`;
    }
  });
}

test.beforeEach(async ({ page }) => {
  await seed();
  await routeCovers(page, (route) => route.fulfill({
    status: 200, contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="60"/>',
  }));
});
test.afterAll(clean);

const box = (page: Page) => page.getByRole("searchbox", { name: "Series and number" });
const add = (page: Page, label: string) => page.getByRole("button", { name: `Add ${label}`, exact: true });
const selected = (page: Page, label: string) => page.getByRole("button", { name: `Selected ${label}`, exact: true });
const drop = (page: Page, label: string) => page.getByRole("button", { name: `Drop ${label}`, exact: true });
const review = (page: Page) => page.getByRole("list", { name: "Review" });
const asNew = (page: Page, line = 1) =>
  page.getByRole("radiogroup", { name: `Series, line ${line}`, exact: true }).getByRole("radio", { name: "Add as a new series" });
const confirm = (page: Page, text: string) => page.locator(".add-bar").getByRole("button", { name: text, exact: true });

async function search(page: Page) {
  await page.goto(`/comics/${RUN.id}/add`);
  await hydrated(box(page));
  await box(page).fill("e2e uncharted 1");
  await page.keyboard.press("Enter");
  await expect(add(page, NEW)).toBeVisible();
}

/** The live placements of a label in the run: its numbers. */
const numbersOf = (label: string) => withSql(async (sql) => (await sql`
  SELECT ri.sequence FROM run_issues ri JOIN issues i ON i.id = ri.issue_id
  WHERE ri.run_id = ${RUN.id} AND i.label = ${label} AND ri.deleted_at IS NULL`).map((r) => r.sequence));

/** The number the run's page draws beside an issue. */
async function expectNumberOnPage(page: Page, label: string, n: number) {
  await page.goto(`/comics/${RUN.id}`);
  await expect(page.locator(".ib", { hasText: label }).locator("xpath=..").locator(".iseq")).toHaveText(String(n));
}

const undo = (page: Page) => page.getByRole("button", { name: "Undo", exact: true });

test("an issue typed at the end, taken back and added again is number 13 both times (AC-1, AC-2)", { tag: "@at-w390-light" }, async ({ page }) => {
  const [{ id: note }] = await withSql((sql) => sql`INSERT INTO inbox (user_id, raw_text, kind) VALUES (${E2E_USER}, ${NOTE}, 'comics') RETURNING id`);
  // Its *Resolve* leads to Add issues on the run touched last, which other specs move: open this run with its query.
  await page.goto("/inbox");
  const query = `q=E2E+Again+note&note=${note}`;
  await expect(page.getByRole("link", { name: `Resolve: ${NOTE}`, exact: true }))
    .toHaveAttribute("href", new RegExp(`^/comics/[^/]+/add\\?${query.replaceAll("+", "\\+")}$`));
  await page.goto(`/comics/${RUN.id}/add?${query}`);
  const typeIt = page.getByRole("button", { name: "Type it", exact: true });
  await hydrated(typeIt);
  await typeIt.click();
  const addIt = async () => {
    await confirm(page, "Add 1 issue").click();
    await expect(page.locator(".toast-label")).toHaveText("1 issue added");
    await expect(page.locator(".toast-detail")).toContainText("inbox note resolved");
  };
  await page.getByRole("textbox").fill(held(13));
  await addIt();
  expect(await numbersOf(held(13))).toEqual([13]);
  await undo(page).click();
  await expect.poll(() => numbersOf(held(13))).toEqual([]);
  // The line is back without typing it again, and the note with it.
  await expect(page.getByRole("textbox")).toHaveValue(held(13));
  await addIt();
  expect(await numbersOf(held(13))).toEqual([13]);
  await expectNumberOnPage(page, held(13), 13);
  await page.goto("/inbox");
  await expect(page.getByRole("link", { name: `Resolve: ${NOTE}`, exact: true })).toHaveCount(0);
});

test("a searched issue in a new series isn't Added until it is answered, then keeps its number when added again (AC-1, AC-4)", { tag: "@at-w390-light" }, async ({ page }) => {
  await search(page);
  await add(page, NEW).click();
  await expect(selected(page, NEW)).toHaveText("✓ Selected");
  await expect(selected(page, NEW)).toHaveAccessibleDescription("needs an answer: new series");
  await expect(page.getByText("0 will be added")).toBeVisible();
  await expect(page.locator("#add-reason")).toHaveText("Resolve 1 line to add");

  await asNew(page).check();
  await expect(add(page, NEW)).toHaveText("✓ Added");
  await confirm(page, "Add 1 issue").click();
  await expect(undo(page)).toBeVisible();
  expect(await numbersOf(NEW)).toEqual([13]);

  await undo(page).click();
  await expect.poll(() => numbersOf(NEW)).toEqual([]);
  // *Undo* puts it back chosen and answered (TASK-427): nothing to press or answer again.
  await expect(asNew(page)).toBeChecked();
  await expect(add(page, NEW)).toHaveText("✓ Added");
  await confirm(page, "Add 1 issue").click();
  await expect(undo(page)).toBeVisible();
  expect(await numbersOf(NEW)).toEqual([13]);

  await undo(page).click();
  await expect.poll(() => numbersOf(NEW)).toEqual([]);
  // The issue stays in the catalog: on a page loaded again, nothing is left to ask.
  await page.reload();
  await search(page);
  await add(page, NEW).click();
  await expect(add(page, NEW)).toHaveText("✓ Added");
  await confirm(page, "Add 1 issue").click();
  await expect(undo(page)).toBeVisible();
  expect(await numbersOf(NEW)).toEqual([13]);
  await expectNumberOnPage(page, NEW, 13);
});

test("Drop with the keyboard hands focus to the next Drop, then the heading; a mouse press moves none (AC-5, AC-6)", { tag: "@at-w390-light" }, async ({ page }) => {
  await search(page);
  await add(page, NEW).click();
  await add(page, OTHER).click();
  await drop(page, NEW).focus();
  await page.keyboard.press("Enter");
  await expect(drop(page, OTHER)).toBeFocused();
  await expect(add(page, NEW)).toHaveText("Add");
  await expect(review(page).getByRole("listitem")).toHaveCount(1);
  // Answering keeps the keyboard's place.
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Space");
  await expect(asNew(page)).toBeChecked();
  await expect(asNew(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.locator("#review-head")).toBeFocused();
  await expect(add(page, OTHER)).toHaveText("Add");

  await add(page, NEW).click();
  await drop(page, NEW).click();
  await expect(add(page, NEW)).toHaveText("Add");
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
});

test("Drop follows the last answer on its line when the answers take two (AC-6)", { tag: "@at-w390-light" }, async ({ page }, info) => {
  // A series one letter from one you have: the question offers that one too, in a pill that fills the first line.
  await withSql((sql) => sql`INSERT INTO issues (id, label) VALUES ('e2e-add-again-long', 'E2E Again and Again and Once More Again (2031) #1')`);
  const label = "E2E Again and Again and Once More Agains (2031) #1";
  await page.route("**/api/metron/search", (route) => route.fulfill({ json: {
    query: "e2e agains 1", status: "ok", catalog: [], metron: [{
      key: label.toLowerCase(), label, issueId: null, metronId: 990_426_005, coverDate: null, coverUrl: null,
      runs: 0, runTitles: [], inThisRun: false, unparseable: false, idTaken: false }],
  } }));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/comics/${RUN.id}/add`);
  await hydrated(box(page));
  await box(page).fill("e2e agains 1");
  await page.keyboard.press("Enter");
  await add(page, label).click();
  const answers = page.getByRole("radiogroup", { name: "Series, line 1", exact: true });
  await expect(answers.getByRole("radio")).toHaveCount(3);
  const top = async (l: Locator) => Math.round((await l.boundingBox())!.y);
  expect(await top(answers.locator("label").last())).toBeGreaterThan(await top(answers.locator("label").first()));
  expect(await top(drop(page, label))).toBe(await top(answers.locator("label").last()));
  await screenshot(page, info, "6.111-add-issues-two-answers");
});

test("the waiting issue and its question meet the floor (AC-6)", FLOOR, async ({ page }, info) => {
  await search(page);
  await add(page, NEW).click();
  await expect(selected(page, NEW)).toBeVisible();
  await expect(asNew(page)).toBeVisible();
  const height = (await drop(page, NEW).boundingBox())!.height;
  expect(height).toBeGreaterThanOrEqual(24);
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "6.111-add-issues-waiting");
});

/** An add, then its *Undo* by keyboard: the issue is back as it was chosen, and focus is where it was. */
async function addThenUndo(page: Page) {
  await search(page);
  await add(page, NEW).click();
  await asNew(page).check();
  await confirm(page, "Add 1 issue").click();
  await expect(undo(page)).toBeVisible();
  await box(page).focus();
  await page.keyboard.press("F6");
  await expect(undo(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(add(page, NEW)).toHaveText("✓ Added");
  await expect(box(page)).toBeFocused();
  // Said once.
  await expect(page.locator("[aria-live], [role=status], [role=alert]").filter({ hasText: "Your selected issue is back." })).toHaveCount(1);
}

test("what Undo gave back meets the floor (AC-6, TASK-427)", FLOOR, async ({ page }) => {
  await addThenUndo(page);
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
});

test("what Undo gave back, at every width (AC-6, TASK-427)", { tag: "@at-w390-light" }, async ({ page }, info) => {
  await addThenUndo(page);
  for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    await expectNoHorizontalScroll(page);
    await screenshot(page, info, `6.111-add-issues-back-${width}`);
  }
});

test("the waiting issue, at every width (AC-6)", { tag: "@at-w390-light" }, async ({ page }, info) => {
  await search(page);
  await add(page, NEW).click();
  await expect(asNew(page)).toBeVisible();
  for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    await expectNoHorizontalScroll(page);
    await screenshot(page, info, `6.111-add-issues-waiting-${width}`);
  }
});
