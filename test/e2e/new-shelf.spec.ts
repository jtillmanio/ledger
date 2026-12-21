// @area: shared
// Task 5.1, 3 of 3 (TASK-097; D-139, R1-07): *New shelf…* in Add books' *Shelf…* picker, in a real
// browser on the TEST database. The roadmap's **Check (the new-shelf part):** *New shelf…* with a new
// name writes one `shelves` row and one `shelf_books` row; Undo leaves neither; a name already in use
// writes nothing and says why. From the Library's Add books sheet: the toast names the shelf, Shelves
// lists it `0 / 1`, and Undo takes the place and the shelf off the list (AC-2). A name in use is refused
// under the field, which keeps focus, with no row written (AC-3). The UX floor for the control: a
// labelled field, the refusal announced, axe, contrast in both themes, 24px targets, no sideways scroll,
// screenshots (AC-5).
//
// Task 5.25 (TASK-172): a new shelf opens, and adding to a shelf comes back to it. The roadmap's
// **Check:** in the browser at 390 and 1280px: *+ New shelf*, a name, *Create* lands on
// `/books/shelves/<id>` with its empty state; *+ Add to shelf*, one book added from Search, then
// *Back to <shelf>* lands on the shelf, which lists it; Back from the shelf goes to Shelves; axe passes
// (AC-1). Add books opened from a shelf names it on open (AC-2); *Back to <shelf>* after each of two
// adds, the shelf listing both in order (AC-3); none from anywhere else (AC-4); the floor (AC-5).
// Back is the browser's: *+ Add to shelf* and *Back to <shelf>* replace the history entry (owner, at
// TASK-172's plan gate).
//
// The books, the shelf whose name is taken and the searches' empty Hardcover answers are made here, under
// E2E ids no other spec uses, and removed after the last test.
import { expect, test, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { testSql, type TestSql } from "../db";
import { FLOOR, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot } from "./helpers";

// Writes, and what it checks doesn't change with the width: runs once, in w390-light.
const ONCE = { tag: "@at-w390-light" };
const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "list", "listitem", "landmark-unique",
  "duplicate-id-aria", "target-size", "heading-order", "label", "aria-required-children", "aria-required-parent",
];

const AUTHOR = { id: "e2e-ns-author", name: "E2E Ns Author" };
const BOOK = { id: "e2e-ns-book", title: "E2E Ns Book" };
const QUERY = "e2e ns book";
/** Hardcover's answer for the query, cached: the search never leaves the machine. */
const CACHE_KEY = `search:${QUERY}`;
const TAKEN = { id: "e2e-ns-dark-tower", name: "E2E Ns Dark Tower" };
const NEW_NAME = "E2E Ns Made Here";
/** A second book (task 5.25), found by a search of its own so the first search still answers one book. */
const SECOND = { id: "e2e-ns-second", title: "E2E Ns Second" };
const SECOND_QUERY = "e2e ns second";
const SECOND_KEY = `search:${SECOND_QUERY}`;
/** The shelves 5.25's tests make through *+ New shelf*, or seed: one name per test, and per width. */
const OPENED = (width: number) => `E2E Ns Opened ${width}`;
const WIDTHS = [390, 1280];
const HOME = { id: "e2e-ns-home", name: "E2E Ns Home" };
const UNDONE = "E2E Ns Undone";
const NAMES = [TAKEN.name, NEW_NAME, ...WIDTHS.map(OPENED), HOME.name, UNDONE];

async function withSql<T>(work: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

// A shelf's rows go with it (ON DELETE CASCADE).
const clean = () => withSql(async (sql) => {
  await sql`DELETE FROM shelves WHERE user_id = ${E2E_USER} AND name IN ${sql(NAMES)}`;
  await sql`DELETE FROM book_status WHERE book_id IN (${BOOK.id}, ${SECOND.id})`;
  await sql`DELETE FROM books WHERE id IN (${BOOK.id}, ${SECOND.id})`;
  await sql`DELETE FROM authors WHERE id = ${AUTHOR.id}`;
  await sql`DELETE FROM hardcover_cache WHERE key IN (${CACHE_KEY}, ${SECOND_KEY})`;
});

test.beforeAll(async () => {
  await clean();
  await withSql(async (sql) => {
    await sql`INSERT INTO authors (id, name) VALUES (${AUTHOR.id}, ${AUTHOR.name})`;
    for (const b of [BOOK, SECOND]) {
      await sql`INSERT INTO books (id, title, author_id) VALUES (${b.id}, ${b.title}, ${AUTHOR.id})`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${b.id}, 'to_read')`;
    }
    for (const key of [CACHE_KEY, SECOND_KEY]) {
      await sql`INSERT INTO hardcover_cache (key, body) VALUES (${key}, ${sql.json({ found: 0, hits: [] })})`;
    }
  });
});
test.afterAll(clean);

// Every test starts with the taken name's shelf and 5.25's home shelf, both empty, and no other.
test.beforeEach(async () => {
  await withSql(async (sql) => {
    await sql`DELETE FROM shelves WHERE user_id = ${E2E_USER} AND name IN ${sql(NAMES)}`;
    await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES (${TAKEN.id}, ${TAKEN.name}, ${E2E_USER}, 'books')`;
    await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES (${HOME.id}, ${HOME.name}, ${E2E_USER}, 'books')`;
  });
});

/** The shelves called `name`, and the books on them. */
const rows = (name: string) => withSql(async (sql) => ({
  shelves: (await sql<{ id: string }[]>`SELECT id FROM shelves WHERE user_id = ${E2E_USER} AND name = ${name}`).map((r) => r.id),
  placed: (await sql<{ book_id: string }[]>`
    SELECT sb.book_id FROM shelf_books sb JOIN shelves s ON s.id = sb.shelf_id
    WHERE s.user_id = ${E2E_USER} AND s.name = ${name}`).map((r) => r.book_id),
}));
/** Every shelf the book is on. */
const shelvesOfBook = () => withSql(async (sql) =>
  (await sql<{ shelf_id: string }[]>`SELECT shelf_id FROM shelf_books WHERE book_id = ${BOOK.id}`).map((r) => r.shelf_id));

const dialog = (page: Page) => page.getByRole("dialog");
const nameField = (page: Page) => dialog(page).getByRole("textbox", { name: "Shelf name" });
const addButton = (page: Page) => dialog(page).locator(".res-add").first();

/** The Library's Add books sheet, the book found, and *Shelf…* → *New shelf…* with `name` typed. */
async function newShelf(page: Page, name: string) {
  await page.goto("/books/list");
  const open = page.getByRole("button", { name: "Add books" });
  await hydrated(open);
  await open.click();
  const box = dialog(page).getByRole("searchbox", { name: "Title or author" });
  await hydrated(box);
  await box.fill(QUERY);
  await box.press("Enter");
  await expect(addButton(page)).toHaveAccessibleName(`Add to Someday: ${BOOK.title}`);
  await dialog(page).getByRole("button", { name: "Shelf…" }).click();
  const choice = dialog(page).getByRole("group", { name: "Your shelves" }).getByRole("button").last();
  await expect(choice).toHaveText("New shelf…");
  await choice.click();
  await expect(choice).toHaveAttribute("aria-pressed", "true");
  await expect(nameField(page)).toBeFocused();
  await nameField(page).fill(name);
  await expect(addButton(page)).toHaveAccessibleName(`Add to ${name}: ${BOOK.title}`);
}

test("a new name writes one shelves row and one shelf_books row; the toast names it, Shelves lists it 0 / 1, and Undo leaves neither (AC-1, AC-2)", ONCE, async ({ page, context }) => {
  await newShelf(page, NEW_NAME);
  await addButton(page).click();
  const toast = page.locator(".toast");
  await expect(toast.locator(".toast-label")).toHaveText(`Added to ${NEW_NAME}`);
  // A library result: the book is reused, and the shelf is new.
  await expect(toast.locator(".toast-detail")).toHaveText(`${BOOK.title} · already in your library · new shelf`);
  const made = await rows(NEW_NAME);
  expect(made).toEqual({ shelves: ["e2e-ns-made-here"], placed: [BOOK.id] });
  // Add to is the shelf it made now.
  await expect(dialog(page).getByRole("button", { name: NEW_NAME, pressed: true }).first()).toBeVisible();

  // Hovering holds the toast while Shelves is read in another tab.
  await toast.hover();
  const shelves = await context.newPage();
  await shelves.goto("/books/shelves");
  const row = shelves.locator(".shelf-rows > li").filter({ has: shelves.getByRole("link", { name: NEW_NAME, exact: true }) });
  await expect(row.locator(".rm")).toHaveText("0 / 1");

  await toast.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => rows(NEW_NAME)).toEqual({ shelves: [], placed: [] });
  expect(await shelvesOfBook()).toEqual([]);
  await shelves.reload();
  await expect(shelves.getByRole("heading", { level: 1 })).toHaveText("Shelves");
  await expect(shelves.getByRole("link", { name: NEW_NAME, exact: true })).toHaveCount(0);
  await shelves.close();
});

test("a name already in use writes nothing and says why under the field, which keeps focus (AC-1, AC-3)", ONCE, async ({ page }) => {
  await newShelf(page, TAKEN.name);
  await addButton(page).click();
  const why = dialog(page).locator("#addto-new-why");
  await expect(why).toHaveText(`! You already have a shelf called ${TAKEN.name}.`);
  await expect(why).toHaveAttribute("role", "alert");
  await expect(nameField(page)).toBeFocused();
  await expect(nameField(page)).toHaveAttribute("aria-invalid", "true");
  await expect(nameField(page)).toHaveAttribute("aria-describedby", "addto-new-why");
  expect(await rows(TAKEN.name)).toEqual({ shelves: [TAKEN.id], placed: [] });
  expect(await shelvesOfBook()).toEqual([]);
  await expect(page.locator(".toast-label")).toHaveCount(0);
  // Typing again clears the reason.
  await nameField(page).press("End");
  await nameField(page).pressSequentially(" 2");
  await expect(why).toHaveCount(0);
});

test("the floor with the field and its refusal: axe, contrast in light and dark, 24px targets, no sideways scroll; screenshots (AC-5)", FLOOR, async ({ page }, info) => {
  await newShelf(page, TAKEN.name);
  await addButton(page).click();
  await expect(dialog(page).locator("#addto-new-why")).toBeVisible();
  // The refusal is written nowhere: this is the floor of the refused state, not a write.
  expect(await rows(TAKEN.name)).toEqual({ shelves: [TAKEN.id], placed: [] });

  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  // The field's label is visible text, not only a name.
  await expect(dialog(page).locator('label[for="addto-new-name"]')).toBeVisible();
  // Every control in the sheet a real, named button, link or input, at least 24px.
  const small = await dialog(page).evaluate((sheet) => [...sheet.querySelectorAll("a[href], button, input, textarea")]
    .filter((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return false;
      return r.width < 24 || r.height < 24;
    }).map((el) => el.outerHTML.slice(0, 80)));
  expect(small).toEqual([]);
  // A long shelf name on the result's primary wraps its row: Year or quarter… stays inside the card, unclipped.
  const card = (await dialog(page).locator(".res").first().boundingBox())!;
  for (const button of await dialog(page).locator(".res").first().locator(".res-btns .btn").all()) {
    const box = (await button.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width);
  }
  await screenshot(page, info, "add-new-shelf-refused");
});

// Task 5.25 (TASK-172).

/** A shelf's books, as its page lists them. */
const shelfTitles = (page: Page) => page.locator(".shelf-books ol.queue > li .qtitle");
/** Every book on the shelf `id`, in shelf order. */
const shelfOrder = (id: string) => withSql(async (sql) =>
  (await sql<{ book_id: string }[]>`SELECT book_id FROM shelf_books WHERE shelf_id = ${id} ORDER BY ordinal`).map((r) => r.book_id));
const backTo = (page: Page, name: string) => page.getByRole("link", { name: `Back to ${name}`, exact: true });
const anyBack = (page: Page) => page.getByRole("link", { name: /^Back to/ });
const shelfPath = (id: string) => `/books/shelves/${encodeURIComponent(id)}`;

/** Shelves, *+ New shelf*, `name`, *Create*: answers the shelf's id, once its page is there. */
async function createShelf(page: Page, name: string) {
  await page.goto("/books/shelves");
  const open = page.getByRole("button", { name: "+ New shelf" });
  await hydrated(open);
  await open.click();
  await page.getByRole("textbox", { name: "Shelf name" }).fill(name);
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  const [id] = (await rows(name)).shelves;
  expect(id).toBeTruthy();
  return id;
}

/** On the full-page Add books: Search for `query`, then the result's *Add to <shelf>* for `title`. */
async function addFromSearch(page: Page, query: string, shelf: string, title: string) {
  const box = page.getByRole("searchbox", { name: "Title or author" });
  await hydrated(box);
  await box.fill(query);
  await box.press("Enter");
  const add = page.getByRole("button", { name: `Add to ${shelf}: ${title}`, exact: true });
  await add.click();
  await expect(page.locator(".toast .toast-label")).toHaveText(`Added to ${shelf}`);
}

/** A shelf's *+ Add to shelf* (its empty slate's, or its header's), on to Add books with it chosen. */
async function openAddFromShelf(page: Page, id: string, name: string) {
  const link = page.getByRole("link", { name: "+ Add to shelf" }).first();
  await hydrated(link);
  await link.click();
  await expect(page).toHaveURL(`/books/add?shelf=${encodeURIComponent(id)}`);
  // AC-2: the shelf is named before anything is added, as Add to's chosen shelf.
  await expect(page.getByRole("group", { name: "Add to" }).getByRole("button", { name, pressed: true })).toBeVisible();
}

test("create a shelf, add a book from its page, Back to it, then Back to Shelves, at 390 and 1280px; axe passes (AC-1, AC-2, AC-5)", ONCE, async ({ page }) => {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 800 });
    const name = OPENED(width);
    const id = await createShelf(page, name);
    // *Create* lands on the shelf's page, its empty state, with focus on its heading.
    await expect(page).toHaveURL(shelfPath(id));
    await expect(page.getByText("Nothing on this shelf yet")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name })).toBeFocused();
    await expectNoAxeViolations(page, AXE);

    await openAddFromShelf(page, id, name);
    // *Back to <shelf>* comes with an add, not before.
    await expect(anyBack(page)).toHaveCount(0);
    await addFromSearch(page, QUERY, name, BOOK.title);
    await expect(backTo(page, name)).toBeVisible();
    // The add scrolled the page: back at the top, so the sticky bar covers none of Add to's chips (target-size
    // counts a covered target; Add to is two rows since task 5.54, which makes the page taller).
    await page.evaluate(() => window.scrollTo(0, 0));
    await expectNoAxeViolations(page, AXE);

    await backTo(page, name).click();
    await expect(page).toHaveURL(shelfPath(id));
    await expect(shelfTitles(page)).toHaveText([BOOK.title]);
    await expectNoAxeViolations(page, AXE);

    // Back from the shelf is Shelves: Add books left no entry of its own behind.
    await page.goBack();
    await expect(page).toHaveURL("/books/shelves");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Shelves");
  }
});

test("two adds from a shelf's Add books: Back to <shelf> after each, and the shelf lists both in the order added (AC-2, AC-3)", ONCE, async ({ page }) => {
  await page.goto(shelfPath(HOME.id));
  await openAddFromShelf(page, HOME.id, HOME.name);
  await addFromSearch(page, QUERY, HOME.name, BOOK.title);
  await expect(backTo(page, HOME.name)).toBeVisible();
  await addFromSearch(page, SECOND_QUERY, HOME.name, SECOND.title);
  await expect(page.locator(".toast .toast-detail")).toContainText(SECOND.title);
  await expect(backTo(page, HOME.name)).toBeVisible();
  await expect(backTo(page, HOME.name)).toHaveAttribute("href", shelfPath(HOME.id));
  expect(await shelfOrder(HOME.id)).toEqual([BOOK.id, SECOND.id]);

  await backTo(page, HOME.name).click();
  await expect(page).toHaveURL(shelfPath(HOME.id));
  await expect(shelfTitles(page)).toHaveText([BOOK.title, SECOND.title]);
});

test("Add books opened from anywhere but a shelf offers no Back to …, even after an add to a shelf (AC-4)", ONCE, async ({ page }) => {
  // The Library's sheet: a shelf chosen through *Shelf…*, and a book added to it.
  await page.goto("/books/list");
  const open = page.getByRole("button", { name: "Add books" });
  await hydrated(open);
  await open.click();
  const box = dialog(page).getByRole("searchbox", { name: "Title or author" });
  await hydrated(box);
  await box.fill(QUERY);
  await box.press("Enter");
  await expect(addButton(page)).toHaveAccessibleName(`Add to Someday: ${BOOK.title}`);
  await dialog(page).getByRole("button", { name: "Shelf…" }).click();
  await dialog(page).getByRole("group", { name: "Your shelves" }).getByRole("button", { name: TAKEN.name }).click();
  await addButton(page).click();
  await expect(page.locator(".toast .toast-label")).toHaveText(`Added to ${TAKEN.name}`);
  expect(await shelfOrder(TAKEN.id)).toEqual([BOOK.id]);
  await expect(anyBack(page)).toHaveCount(0);

  // The full page with no shelf: the same, to another shelf.
  await page.goto("/books/add");
  const shelfChip = page.getByRole("button", { name: "Shelf…" });
  await hydrated(shelfChip);
  await shelfChip.click();
  await page.getByRole("group", { name: "Your shelves" }).getByRole("button", { name: HOME.name }).click();
  await addFromSearch(page, QUERY, HOME.name, BOOK.title);
  expect(await shelfOrder(HOME.id)).toEqual([BOOK.id]);
  await expect(anyBack(page)).toHaveCount(0);
});

test("Undo on the new shelf's own page removes it and goes to Shelves", ONCE, async ({ page }) => {
  await createShelf(page, UNDONE);
  await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
  await expect(page).toHaveURL("/books/shelves");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Shelves");
  await expect.poll(() => rows(UNDONE)).toEqual({ shelves: [], placed: [] });
  await expect(page.getByRole("link", { name: UNDONE, exact: true })).toHaveCount(0);
});

test("the floor with Back to <shelf>: a real link named for the shelf, 44px, axe, contrast in light and dark, no sideways scroll; screenshots (AC-5)", FLOOR, async ({ page }, info) => {
  await page.goto(shelfPath(HOME.id));
  await expect(page.getByText("Nothing on this shelf yet")).toBeVisible();
  await expectNoHorizontalScroll(page);
  await screenshot(page, info, "shelf-new-empty");

  await openAddFromShelf(page, HOME.id, HOME.name);
  await addFromSearch(page, QUERY, HOME.name, BOOK.title);
  const back = backTo(page, HOME.name);
  await expect(back).toBeVisible();
  expect(await back.evaluate((el) => el.tagName)).toBe("A");
  await expect(back).toHaveAttribute("href", shelfPath(HOME.id));
  const box = (await back.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "add-back-to-shelf");
});
