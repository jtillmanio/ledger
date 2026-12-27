// @area: watch
// Task 8.6, part 2 of 2 (TASK-202, F-34; D-229; frames B16, B18 and B30 in design/MR-B2-Watch-screens-*.dc.html):
// watch's title shelves in a real browser, on the TEST database. A shelf holding a film and a show renders both in
// shelf order, each with its note; *Add these 3 to a shelf…* on a list filtered to three titles adds three
// `shelf_titles` rows in list order, Undo removes all three, and a title added to the catalog afterwards does not
// join the shelf (the roadmap's Check, AC-1); *New shelf…* named Nolan makes it with the three (AC-2); a title's
// sheet offers title shelves only (AC-3); a keyboard move survives a reload (AC-4); and the floor at every
// ui.viewports width, light and dark (AC-5). The data half is test/title-shelves.test.ts (TASK-201). Each test
// sets its own widths and themes, so each runs once, at w390-light.
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { testSql, type TestSql } from "../db";
import { contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot } from "./helpers";

const ONCE = { tag: "@at-w390-light" };
const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria",
  "target-size", "heading-order", "label", "list", "listitem", "aria-required-children", "aria-required-parent",
];
/** ui.viewports in .claude/kit.json. */
const VIEWPORTS = [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]] as const;

// Fixtures, not the frames' data (D-7). A studio no other spec uses, so the filter shows only these three, which
// the list orders by name (Insomnia, Memento, Westworld), not in the order they were added.
const STUDIO = "Ledger Test Shelves";
const FILTERED = `/watch/list?studio=${encodeURIComponent(STUDIO)}`;
const WEST = { id: "tv-872001", name: "Westworld" };
const MEMENTO = { id: "movie-872002", name: "Memento" };
const INSOMNIA = { id: "movie-872003", name: "Insomnia" };
const LATER = { id: "movie-872004", name: "Interstellar" };
const TITLES = [WEST, MEMENTO, INSOMNIA, LATER].map((t) => t.id);
const IN_LIST_ORDER = [INSOMNIA.id, MEMENTO.id, WEST.id];

// Your shelves: Pairs (a title shelf: the show, then a film, each with a note), Empty (a title shelf with nothing
// on it) and Reading (a book shelf, which no title picker lists).
const PAIRS = { id: "e2e-ts-pairs", name: "E2E TS Pairs" };
const EMPTY = { id: "e2e-ts-empty", name: "E2E TS Empty" };
const BOOKS = { id: "e2e-ts-books", name: "E2E TS Book shelf" };
const NOLAN = "Nolan"; // AC-2's name: clean() takes every title shelf of yours, so it is free each time
const NOTES = { [WEST.id]: "The one with the maze.", [MEMENTO.id]: "Backwards, on purpose." };

async function db<T>(fn: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

// Every title shelf of yours goes (their rows cascade), so *no shelves* is drawn; then the book shelf and titles.
const clean = () => db(async (sql) => {
  await sql`DELETE FROM shelves WHERE (user_id = ${E2E_USER} AND kind = 'titles') OR id = ${BOOKS.id}`;
  await sql`DELETE FROM titles WHERE id = ANY(${TITLES}::text[])`;
});

async function seed() {
  await clean();
  await db(async (sql) => {
    await sql`INSERT INTO titles (id, tmdb_id, kind, name, release_year, studios) VALUES
      (${WEST.id}, 872001, 'tv', ${WEST.name}, 2016, ARRAY[${STUDIO}]),
      (${MEMENTO.id}, 872002, 'movie', ${MEMENTO.name}, 2000, ARRAY[${STUDIO}]),
      (${INSOMNIA.id}, 872003, 'movie', ${INSOMNIA.name}, 2002, ARRAY[${STUDIO}])`;
    await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES
      (${PAIRS.id}, ${PAIRS.name}, ${E2E_USER}, 'titles'), (${EMPTY.id}, ${EMPTY.name}, ${E2E_USER}, 'titles'),
      (${BOOKS.id}, ${BOOKS.name}, ${E2E_USER}, 'books')`;
    await sql`INSERT INTO shelf_titles (shelf_id, title_id, ordinal, note) VALUES
      (${PAIRS.id}, ${WEST.id}, 1, ${NOTES[WEST.id]}), (${PAIRS.id}, ${MEMENTO.id}, 2, ${NOTES[MEMENTO.id]})`;
  });
}

test.beforeEach(seed);
test.afterAll(clean);

/** A shelf's titles in shelf order, as the database holds them. */
const onShelf = (shelf: string) => db(async (sql) =>
  (await sql<{ title_id: string }[]>`SELECT title_id FROM shelf_titles WHERE shelf_id = ${shelf} ORDER BY ordinal`)
    .map((r) => r.title_id));
const shelfNamed = (name: string) => db(async (sql) =>
  (await sql<{ id: string }[]>`SELECT id FROM shelves WHERE user_id = ${E2E_USER} AND kind = 'titles' AND name = ${name} AND deleted_at IS NULL`)[0]?.id ?? null);

const rows = (page: Page) => page.locator(".shelf-books ol.queue > li");
const toast = (page: Page) => page.locator(".toast");
const picker = (page: Page, heading: string) => page.getByRole("dialog", { name: heading });

/** A screenshot in each theme: a test tagged `@at-` gets no second theme from `screenshot`, so the dark one is here. */
async function shots(page: Page, info: TestInfo, name: string) {
  await screenshot(page, info, name);
  await page.emulateMedia({ colorScheme: "dark" });
  await screenshot(page, info, `${name}.dark`);
  await page.emulateMedia({ colorScheme: "light" });
}

/** The list filtered to the three, and its *Add these 3 to a shelf…* open. */
async function openAddThese(page: Page) {
  await page.goto(FILTERED);
  await expect(page.locator(".title-row .row-title")).toHaveText([INSOMNIA.name, MEMENTO.name, WEST.name]);
  const button = page.getByRole("button", { name: "Add these 3 to a shelf…" });
  await hydrated(button);
  await button.click();
  const sheet = picker(page, "Add 3 titles to a shelf");
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText("won't follow this filter");
  return sheet;
}

test("a shelf holding a film and a show renders both, in shelf order, each with its note; Shelves counts them (the Check, AC-1)", ONCE, async ({ page }) => {
  await page.goto("/watch/shelves");
  const listed = page.locator(".shelf-rows > li").filter({ has: page.getByRole("link", { name: PAIRS.name, exact: true }) });
  await expect(listed).toContainText("2 titles · 1 film, 1 show");
  await expect(page.getByRole("link", { name: BOOKS.name })).toHaveCount(0);
  await listed.getByRole("link", { name: PAIRS.name }).click();
  await expect(page).toHaveURL(new RegExp(`/watch/shelves/${PAIRS.id}$`));
  await expect(page.getByRole("heading", { level: 1, name: PAIRS.name })).toBeVisible();
  await expect(rows(page).locator(".qtitle")).toHaveText([WEST.name, MEMENTO.name]);
  await expect(rows(page).locator(".qplace")).toHaveText(["show · 2016", "film · 2000"]);
  await expect(rows(page).nth(0)).toContainText(NOTES[WEST.id]);
  await expect(rows(page).nth(1)).toContainText(NOTES[MEMENTO.id]);
});

test("Add these 3 to a shelf… adds three rows in list order, Undo removes all three, and a title added afterwards stays off (the Check, AC-1)", ONCE, async ({ page }) => {
  const sheet = await openAddThese(page);
  // Title shelves only, never the book shelf (D-229).
  await expect(sheet.getByRole("radio")).toHaveCount(3); // Empty, Pairs, New shelf…
  await expect(sheet.getByText(BOOKS.name)).toHaveCount(0);
  await sheet.getByRole("radio", { name: new RegExp(EMPTY.name) }).check();
  await sheet.getByRole("button", { name: `Add 3 to ${EMPTY.name}` }).click();
  await expect(sheet).toHaveCount(0);
  await expect(toast(page)).toContainText(`Added 3 titles to ${EMPTY.name}`);
  await expect.poll(() => onShelf(EMPTY.id)).toEqual(IN_LIST_ORDER);

  await toast(page).getByRole("button", { name: /Undo/ }).click();
  await expect.poll(() => onShelf(EMPTY.id)).toEqual([]);

  // Again, then a title of the same studio joins the catalog: the list shows it, the shelf doesn't take it.
  await (await openAddThese(page)).getByRole("radio", { name: new RegExp(EMPTY.name) }).check();
  await picker(page, "Add 3 titles to a shelf").getByRole("button", { name: `Add 3 to ${EMPTY.name}` }).click();
  await expect.poll(() => onShelf(EMPTY.id)).toEqual(IN_LIST_ORDER);
  await db((sql) => sql`INSERT INTO titles (id, tmdb_id, kind, name, release_year, studios)
    VALUES (${LATER.id}, 872004, 'movie', ${LATER.name}, 2014, ARRAY[${STUDIO}])`);
  await page.goto(FILTERED);
  await expect(page.locator(".title-row .row-title")).toHaveCount(4);
  await page.goto(`/watch/shelves/${EMPTY.id}`);
  await expect(rows(page).locator(".qtitle")).toHaveText([INSOMNIA.name, MEMENTO.name, WEST.name]);
  expect(await onShelf(EMPTY.id)).toEqual(IN_LIST_ORDER);
});

test("New shelf… named Nolan makes the shelf with the three in list order, and Undo removes them (AC-2)", ONCE, async ({ page }) => {
  const sheet = await openAddThese(page);
  await sheet.getByRole("radio", { name: "New shelf…" }).check();
  const name = sheet.getByRole("textbox", { name: "Shelf name" });
  await expect(name).toBeFocused();
  // A name one of your title shelves has is refused under the field, and nothing is written.
  await name.fill(PAIRS.name.toLowerCase());
  await sheet.getByRole("button", { name: `Add 3 to ${PAIRS.name.toLowerCase()}` }).click();
  await expect(sheet.locator(".field-err")).toHaveText(`! You already have a shelf called ${PAIRS.name}.`);
  await expect(name).toHaveAttribute("aria-invalid", "true");
  expect(await onShelf(PAIRS.id)).toEqual([WEST.id, MEMENTO.id]);

  await name.fill(NOLAN);
  await sheet.getByRole("button", { name: `Add 3 to ${NOLAN}` }).click();
  await expect(sheet).toHaveCount(0);
  await expect(toast(page)).toContainText(`Added 3 titles to ${NOLAN}`);
  const made = await shelfNamed(NOLAN);
  expect(made).not.toBeNull();
  expect(await onShelf(made!)).toEqual(IN_LIST_ORDER);

  await toast(page).getByRole("button", { name: /Undo/ }).click();
  await expect.poll(() => shelfNamed(NOLAN)).toBeNull();
  expect(await onShelf(made!)).toEqual([]);
});

test("Add to shelf… on a title's sheet lists title shelves only, and puts the title on the one picked (AC-3)", ONCE, async ({ page }) => {
  await page.goto(FILTERED);
  const link = page.getByRole("link", { name: INSOMNIA.name, exact: true });
  await hydrated(link);
  await link.click();
  const add = page.getByRole("button", { name: "Add to shelf…" });
  await hydrated(add);
  await add.click();
  const sheet = picker(page, `Add ${INSOMNIA.name} to a shelf`);
  await expect(sheet.getByRole("radio")).toHaveCount(3);
  await expect(sheet.getByRole("radio", { name: new RegExp(PAIRS.name) })).toBeVisible();
  await expect(sheet.getByText(BOOKS.name)).toHaveCount(0);
  await sheet.getByRole("radio", { name: new RegExp(PAIRS.name) }).check();
  await sheet.getByRole("button", { name: `Add 1 to ${PAIRS.name}` }).click();
  await expect(sheet).toHaveCount(0);
  await expect(add).toBeFocused();
  await expect.poll(() => onShelf(PAIRS.id)).toEqual([WEST.id, MEMENTO.id, INSOMNIA.id]);
});

test("a keyboard move keeps its new order after a reload (AC-4)", ONCE, async ({ page }) => {
  await page.goto(`/watch/shelves/${PAIRS.id}`);
  const handle = rows(page).locator(".drag").nth(1);
  await hydrated(handle);
  await expect(handle).toHaveAccessibleName(new RegExp(`^Reorder ${MEMENTO.name}, position 2 of 2`));
  await handle.focus();
  await page.keyboard.press("Space");
  await expect(handle).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Space");
  await expect(rows(page).locator(".qtitle")).toHaveText([MEMENTO.name, WEST.name]);
  await expect.poll(() => onShelf(PAIRS.id)).toEqual([MEMENTO.id, WEST.id]);
  await page.reload();
  await expect(rows(page).locator(".qtitle")).toHaveText([MEMENTO.name, WEST.name]);
  // Each title keeps its own note through the move.
  await expect(rows(page).nth(0)).toContainText(NOTES[MEMENTO.id]);
});

test("a note edited in place is saved on its title, and Remove from shelf takes that title alone off", ONCE, async ({ page }) => {
  const held = () => db(async (sql) =>
    (await sql`SELECT title_id, note FROM shelf_titles WHERE shelf_id = ${PAIRS.id} ORDER BY ordinal`).map((r) => ({ ...r })));
  await page.goto(`/watch/shelves/${PAIRS.id}`);
  const note = rows(page).nth(0).getByRole("button", { name: `Note on ${WEST.name}: ${NOTES[WEST.id]}` });
  await hydrated(note);
  await note.click();
  const field = page.getByRole("textbox", { name: `Note on ${WEST.name}` });
  await field.fill("Start with the maze.");
  await field.press("Enter");
  await expect(toast(page)).toContainText(`Saved the note on ${WEST.name}`);
  expect(await held()).toEqual([
    { title_id: WEST.id, note: "Start with the maze." }, { title_id: MEMENTO.id, note: NOTES[MEMENTO.id] },
  ]);

  await page.getByRole("button", { name: `More for ${MEMENTO.name}` }).click();
  await page.getByRole("menuitem", { name: "Remove from shelf" }).click();
  await expect(toast(page)).toContainText(`Removed ${MEMENTO.name} from ${PAIRS.name}`);
  expect(await held()).toEqual([{ title_id: WEST.id, note: "Start with the maze." }]);
});

test("watch shelves meet the floor at every width, light and dark: no shelves, an empty shelf, a shelf and the picker drawn; every control real, named and ≥ 24px; axe and contrast clean (AC-5)", ONCE, async ({ page }, info) => {
  const floor = async (where: string, width: number) => {
    await expectNoHorizontalScroll(page);
    const small = await page.locator("main, [role=dialog]").evaluateAll((roots) => roots.flatMap((root) =>
      [...root.querySelectorAll("a[href], button, input, textarea")].filter((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return false;
        if (el.matches("input[type=radio]")) return false; // the row's 44px label is its target
        return r.width < 24 || r.height < 24;
      }).map((el) => el.outerHTML.slice(0, 80))));
    expect(small, `${where} at ${width}px`).toEqual([]);
    if (width === 360 || width === 768 || width === 1280) {
      await expectNoAxeViolations(page, AXE);
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        expect(await contrastFailures(page), `${where} ${width}px ${scheme}`).toEqual([]);
      }
      await page.emulateMedia({ colorScheme: "light" });
    }
  };
  for (const [width, height] of VIEWPORTS) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: "light" });

    await page.goto("/watch/shelves");
    await hydrated(page.getByRole("button", { name: "+ New shelf" }));
    await floor("Shelves", width);
    await shots(page, info, `watch-shelves-${width}`);

    await page.goto(`/watch/shelves/${PAIRS.id}`);
    await hydrated(rows(page).locator(".drag").first());
    await expect(page.getByRole("link", { name: "+ Add to shelf" })).toHaveAttribute("href", "/watch/list");
    await floor("a shelf", width);
    await shots(page, info, `watch-shelf-${width}`);

    await page.goto(`/watch/shelves/${EMPTY.id}`);
    await expect(page.locator(".slate")).toContainText("Nothing on this shelf yet");
    await expect(page.locator(".slate").getByRole("link", { name: "+ Add to shelf" })).toBeVisible();
    await floor("an empty shelf", width);
    await shots(page, info, `watch-shelf-empty-${width}`);

    const sheet = await openAddThese(page);
    await expect(sheet.getByRole("radio", { name: new RegExp(PAIRS.name) })).toBeVisible();
    await floor("the picker", width);
    await shots(page, info, `watch-shelf-picker-${width}`);
    await sheet.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("button", { name: "Add these 3 to a shelf…" })).toBeFocused();
  }

  // No title shelves at all: an empty slate whose one action is + New shelf.
  await db((sql) => sql`DELETE FROM shelves WHERE user_id = ${E2E_USER} AND kind = 'titles'`);
  for (const [width, height] of [[360, 780], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/watch/shelves");
    await expect(page.locator(".slate")).toContainText("No shelves yet");
    await expect(page.locator(".slate").getByRole("button", { name: "+ New shelf" })).toBeVisible();
    await floor("no shelves", width);
    await shots(page, info, `watch-shelves-none-${width}`);
  }
});
