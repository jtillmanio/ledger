// @area: books
// Task 5.54, 3 of 3 (TASK-284, D-249): the Collection page in a real browser (roadmap 5.54's Check, its browser
// half, 0.11). At 390 and 1280px the page is reached from the books nav, the tab and the format survive a reload,
// and *Want it* on a gap moves the book to *Want* (AC-1), the series opening by keyboard (AC-3); the floor holds at
// every layout, light and dark: axe, contrast, no overflow, 44px targets on the phone, nothing --danger, and the
// tablet rail still reaches Settings with the tenth books item (AC-5). What vitest proves (the states, the counts,
// Got it and Remove with Undo) is test/collection-page.test.tsx; the query is test/collection.test.ts.
//
// Each project seeds its own series, so the two widths' writes never meet: *A Collection Saga (<project>)*, five
// books, 1 to 3 owned on paper, 4 wanted on paper, 5 a gap. The name sorts it onto the first page.
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { testSql, type TestSql } from "../db";
import { FLOOR, computedStyle, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, tokenColour } from "./helpers";

const BOTH = { tag: ["@at-w390-light", "@at-w1280-light"] };
const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria",
  "target-size", "heading-order", "label-content-name-mismatch", "list", "listitem",
];
const TITLES = ["First Light", "Second Sun", "Third Tide", "Fourth Wall", "Fifth Season"];

function saga(info: TestInfo) {
  const key = info.project.name.replace(/[^a-z0-9]+/gi, "-");
  const id = `e2e-collection-${key}`;
  return {
    id, name: `A Collection Saga (${info.project.name})`,
    books: TITLES.map((title, i) => ({ id: `${id}-${i + 1}`, title: `${title} (${info.project.name})`, position: i + 1 })),
  };
}

async function withSql<T>(work: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

/** Copies go with their books (ON DELETE CASCADE). */
const clean = (s: ReturnType<typeof saga>) => withSql(async (sql) => {
  await sql`DELETE FROM books WHERE id = ANY(${s.books.map((b) => b.id)}::text[])`;
  await sql`DELETE FROM book_series WHERE id = ${s.id}`;
});

test.beforeEach(async () => {
  const s = saga(test.info());
  await clean(s);
  await withSql(async (sql) => {
    await sql`INSERT INTO book_series (id, name) VALUES (${s.id}, ${s.name})`;
    for (const b of s.books) {
      await sql`INSERT INTO books (id, title, series_id, series_position) VALUES (${b.id}, ${b.title}, ${s.id}, ${b.position})`;
    }
    for (const b of s.books.slice(0, 3)) await sql`INSERT INTO book_copies (book_id, format) VALUES (${b.id}, 'physical')`;
    await sql`INSERT INTO book_copies (book_id, format, state) VALUES (${s.books[3].id}, 'physical', 'want')`;
  });
});
test.afterEach(async () => clean(saga(test.info())));

const tab = (page: Page, name: "Want" | "Own") => page.getByRole("navigation", { name: "Collection" }).getByRole("link", { name: new RegExp(`^${name} \\d+$`) });
const chip = (page: Page, name: string) => page.getByRole("group", { name: "Format" }).getByRole("link", { name, exact: true });

test("the page is reached from the books nav, and the tab and the format survive a reload", BOTH, async ({ page }) => {
  await page.goto("/books");
  await page.locator('a[href="/books/collection"]:visible').first().click();
  await expect(page).toHaveURL(/\/books\/collection$/);
  await expect(page.getByRole("heading", { level: 1, name: "Collection" })).toBeVisible();
  // It opens on Want and Both, and the nav says where you are.
  await expect(tab(page, "Want")).toHaveAttribute("aria-current", "page");
  await expect(chip(page, "Both")).toHaveAttribute("aria-current", "true");
  await expect(page.locator('nav:not(.cp-tabs) a[href="/books/collection"][aria-current="page"]:visible')).toHaveCount(1);

  await tab(page, "Own").click();
  await expect(page).toHaveURL(/\?tab=own$/);
  await chip(page, "Paper").click();
  await expect(page).toHaveURL(/\?tab=own&format=paper$/);
  await page.reload();
  await expect(tab(page, "Own")).toHaveAttribute("aria-current", "page");
  await expect(chip(page, "Paper")).toHaveAttribute("aria-current", "true");
  await expect(tab(page, "Want")).not.toHaveAttribute("aria-current", /.+/);
  // The Check's axe, at 390 and 1280px themselves (the floor test runs at the layouts: 360, 768, 1024, 1280).
  await expectNoAxeViolations(page, AXE);
});

test("Want it on a gap moves it to Want, with no reload; the series opens by keyboard", BOTH, async ({ page }, info) => {
  const s = saga(info);
  await page.goto("/books/collection?tab=own&format=paper");
  const op = page.getByRole("button", { name: `${s.name}, 3 of 5 on paper` });
  await hydrated(op);
  await op.focus();
  await page.keyboard.press("Enter");
  await expect(op).toHaveAttribute("aria-expanded", "true");
  const list = page.getByRole("list", { name: `Books in ${s.name}` });
  await expect(list.locator(":scope > li .rt")).toHaveText(s.books.map((b) => b.title));
  await expect(list.locator(":scope > li").nth(3)).toContainText("Wanted on paper");

  // A marker on the window: a reload would lose it.
  await page.evaluate(() => { (window as unknown as { stayed: boolean }).stayed = true; });
  const fifth = s.books[4];
  await page.getByRole("button", { name: `Want it: ${fifth.title} on paper` }).click();
  await expect(list.locator(":scope > li").nth(4)).toContainText("Wanted on paper");
  await expect(page.getByRole("button", { name: `Got it: ${fifth.title}` })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);
  // Wanting isn't owning: the count stays 3 of 5.
  await expect(op).toHaveAccessibleName(`${s.name}, 3 of 5 on paper`);

  await tab(page, "Want").click();
  const group = page.locator(".cp-row").filter({ hasText: `(${info.project.name})` });
  await expect(group.locator(".rt")).toHaveText([s.books[3].title, fifth.title]);
  await expect(page.getByRole("heading", { level: 2, name: new RegExp(`^${s.name.replace(/[()]/g, "\\$&")} 2$`) })).toBeVisible();
});

test("the page meets the floor in both themes: axe, contrast, no overflow, 44px on a phone, nothing red", FLOOR, async ({ page }, info) => {
  const s = saga(info);
  await page.goto("/books/collection?tab=own&format=paper");
  const op = page.getByRole("button", { name: `${s.name}, 3 of 5 on paper` });
  await hydrated(op);
  await op.click();
  const phone = (page.viewportSize()?.width ?? 0) < 768;
  const targets = [
    tab(page, "Want"), chip(page, "Paper"), op, page.getByRole("button", { name: `Want it: ${s.books[4].title} on paper` }),
    page.getByRole("button", { name: `Got it: ${s.books[3].title}` }), page.getByRole("link", { name: s.name, exact: true }),
  ];
  for (const t of targets) {
    const box = (await t.boundingBox())!;
    expect(box.height, await t.textContent() ?? "").toBeGreaterThanOrEqual(phone ? 44 : 32);
  }
  // A book's title is a link of its own, 24px at every width as the Library's (the UX floor).
  for (const b of s.books) {
    const box = (await page.getByRole("link", { name: b.title, exact: true }).boundingBox())!;
    expect(box.height, b.title).toBeGreaterThanOrEqual(24);
  }
  // The count is words in mono, not a meter, and nothing on the page is --danger.
  expect((await computedStyle(op.locator(".mono"), ["font-family"]))["font-family"]).toMatch(/mono/i);
  await expect(page.locator("main .meter, main [role=progressbar]")).toHaveCount(0);
  const danger = await tokenColour(page, "--danger");
  const colours = await page.locator("main *").evaluateAll((els) => els.flatMap((el) => {
    const c = getComputedStyle(el);
    return [c.color, c.backgroundColor, c.borderTopColor];
  }));
  expect(colours).not.toContain(danger);

  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "collection-own");

  // The tablet's rail has ten books items now (TASK-278): its middle scrolls, and Settings stays reachable.
  const width = page.viewportSize()?.width ?? 0;
  if (width >= 768 && width < 1024) {
    const settings = page.locator('nav.rail a[href="/settings"]');
    await settings.scrollIntoViewIfNeeded();
    await expect(settings).toBeInViewport();
  }

  await page.goto("/books/collection");
  await expect(page.locator(".cp-row").first()).toBeVisible();
  await expectNoAxeViolations(page, AXE);
  await screenshot(page, info, "collection-want");
});
