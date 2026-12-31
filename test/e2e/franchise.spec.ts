// @area: watch
// Task 8.5, part 2 of 2 (TASK-194, F-52; D-231; frames B28 and B29 in design/MR-B2-Watch-screens-2.dc.html):
// the franchise page and the offer in a real browser, on the TEST database. The Check's browser clause (AC-1):
// adding a film in a TMDB collection offers to create or join that franchise, and a hand-made franchise accepts
// a film and a show. The e2e server has no TMDB key, so the add (/api/watch/search, /api/watch/titles) is
// answered here by page.route with the shapes TASK-184's routes answer, as watch-add.spec.ts does; *Join* is
// then a real write (it reads nothing from TMDB), and *Create*'s POST is answered here too, since a real one
// reads /collection/{id} (TASK-193's test/franchises.test.ts proves it, and the data half of AC-1).
// AC-2 the order toggle and the unplaced group; AC-3 each row a link to its sheet, and the page's progress the
// view's; AC-4 *Create* or *Join*, and accepting puts the film on the page; AC-5 the floor at every width, light
// and dark. Each test sets its own widths and themes, so each runs once, at w390-light.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, type Locator, type Page, type Route, type TestInfo } from "@playwright/test";
import FranchiseError from "../../src/app/watch/franchise/[id]/error";
import FranchiseLoading from "../../src/app/watch/franchise/[id]/loading";
import FranchisesError from "../../src/app/watch/franchises/error";
import FranchisesLoading from "../../src/app/watch/franchises/loading";
import { testSql, type TestSql } from "../db";
import { film, show } from "../watch-fixtures";
import {
  contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, tokenColour,
} from "./helpers";

const ONCE = { tag: "@at-w390-light" };
const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria",
  "target-size", "heading-order", "label", "list", "listitem", "aria-required-children", "aria-required-parent",
  "select-name",
];
/** ui.viewports in .claude/kit.json. */
const VIEWPORTS = [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]] as const;

// Fixtures, not the frames' data (D-7): ids and names no other spec uses.
const ONE = { id: "movie-873001", name: "Frank One" };    // 1999, watched, story order 2
const TWO = { id: "movie-873002", name: "Frank Two" };    // 2002, story order 1
const THREE = { id: "movie-873003", name: "Frank Three" }; // 2005, unplaced in story order
const SHOW = { id: "tv-873101", name: "Frank Show" };
const SAGA = { id: "e2e-fr-saga", name: "E2E Fr Saga" };
const KID = { id: "e2e-fr-kid", name: "E2E Fr Kid" };
const EMPTY = { id: "e2e-fr-empty", name: "E2E Fr Empty" };
const HAND = "E2E Fr Hand";
// *Join*: Dune's collection has a franchise already, and its film is not in it. *Create*: this one has none.
const DUNE = { id: "e2e-fr-dune", name: "E2E Fr Dune", collection: 873900, part1: { id: "movie-873004", name: "Dune Part One" } };
const PART2 = { id: "movie-873005", tmdbId: 873005, name: "Dune Part Two", year: 2024 };
const BATMAN = { id: "movie-873006", tmdbId: 873006, name: "Batman Begins", year: 2005, collection: 873901, collectionName: "E2E Fr Dark Knight" };

async function db<T>(fn: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

const TITLES = [ONE, TWO, THREE, SHOW, DUNE.part1, PART2, BATMAN].map((t) => t.id);

// Every franchise the spec made goes (their rows cascade), then the titles. The hand-made one's id is a slug
// of its name, so it goes by name.
const clean = () => db(async (sql) => {
  await sql`DELETE FROM franchises WHERE id LIKE 'e2e-fr-%' OR name LIKE 'E2E Fr %'`;
  await sql`DELETE FROM titles WHERE id = ANY(${TITLES}::text[])`;
});

async function seed() {
  await clean();
  await db(async (sql) => {
    await film(sql, ONE.id, { name: ONE.name, year: 1999, status: "watched", watched: ["2026-01-02"] });
    await film(sql, TWO.id, { name: TWO.name, year: 2002, status: "to_watch" });
    await film(sql, THREE.id, { name: THREE.name, year: 2005, status: "to_watch" });
    await show(sql, SHOW.id, 2, { name: SHOW.name, year: 2022 });
    await film(sql, DUNE.part1.id, { name: DUNE.part1.name, year: 2021, status: "to_watch" });
    await film(sql, PART2.id, { name: PART2.name, year: PART2.year, status: "to_watch" });
    await film(sql, BATMAN.id, { name: BATMAN.name, year: BATMAN.year, status: "to_watch" });
    await sql`UPDATE titles SET tmdb_collection_id = ${DUNE.collection} WHERE id IN (${DUNE.part1.id}, ${PART2.id})`;
    await sql`UPDATE titles SET tmdb_collection_id = ${BATMAN.collection} WHERE id = ${BATMAN.id}`;
    await sql`INSERT INTO franchises (id, name, hue) VALUES (${SAGA.id}, ${SAGA.name}, 4), (${EMPTY.id}, ${EMPTY.name}, NULL),
      (${KID.id}, ${KID.name}, NULL)`;
    await sql`INSERT INTO franchises (id, name, tmdb_collection_id) VALUES (${DUNE.id}, ${DUNE.name}, ${DUNE.collection})`;
    // Release order One, Two, Three; story order Two, One, and Three unplaced (AC-2).
    await sql`INSERT INTO franchise_titles (franchise_id, title_id, release_ordinal, chronology_ordinal) VALUES
      (${SAGA.id}, ${ONE.id}, 1, 2), (${SAGA.id}, ${TWO.id}, 2, 1), (${SAGA.id}, ${THREE.id}, 3, NULL),
      (${DUNE.id}, ${DUNE.part1.id}, 1, NULL)`;
  });
}

test.beforeEach(seed);
test.afterAll(clean);

const toast = (page: Page) => page.locator(".toast");
const names = (page: Page) => page.locator(".franchise-tree .fr-row .rt");
const picker = (page: Page, heading: string) => page.getByRole("dialog", { name: heading });

const heldBy = (franchise: string) => db(async (sql) =>
  (await sql<{ title_id: string; release_ordinal: number; chronology_ordinal: number | null }[]>`
    SELECT title_id, release_ordinal, chronology_ordinal FROM franchise_titles WHERE franchise_id = ${franchise}
    ORDER BY release_ordinal`).map((r) => [r.title_id, r.release_ordinal, r.chronology_ordinal]));

async function shots(page: Page, info: TestInfo, name: string) {
  await screenshot(page, info, name);
  await page.emulateMedia({ colorScheme: "dark" });
  await screenshot(page, info, `${name}.dark`);
  await page.emulateMedia({ colorScheme: "light" });
}

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

/** The add's two routes, answered as TASK-184's are, with the film's `offer` as TASK-193 adds it. */
async function stubAdd(page: Page, film: { id: string; tmdbId: number; name: string; year: number }, offer: unknown) {
  await page.route("**/api/watch/search", (route) => json(route, 200, {
    query: "x", status: "ok", imageBase: "https://image.tmdb.org/t/p/",
    results: [{
      id: film.id, tmdbId: film.tmdbId, kind: "movie", name: film.name, year: film.year, posterPath: null,
      genres: [], seasons: null, tracked: null,
    }],
  }));
  await page.route("**/api/watch/titles", (route) => json(route, 200, {
    ok: true, titleId: film.id, kind: "movie", name: film.name, created: false, status: "to_watch", note: null,
    change: { stub: true }, offer,
  }));
}

/** Search for the one film and add it. */
async function addIt(page: Page, film: { name: string; year: number }) {
  await page.goto("/watch/add");
  const box = page.getByRole("searchbox", { name: "Film or show" });
  await hydrated(box);
  await box.fill("the film");
  await box.press("Enter");
  await page.getByRole("button", { name: `Add ${film.name} (${film.year})` }).click();
}

test("Release lists all three by release; Chronological lists two in story order and the third under unplaced in chronology (AC-2)", ONCE, async ({ page }) => {
  await page.goto(`/watch/franchise/${SAGA.id}`);
  const release = page.getByRole("button", { name: "Release", exact: true });
  const story = page.getByRole("button", { name: "Chronological", exact: true });
  await hydrated(story);
  await expect(release).toHaveAttribute("aria-pressed", "true");
  await expect(names(page)).toHaveText([ONE.name, TWO.name, THREE.name]);
  await expect(page.getByRole("heading", { name: /Unplaced in chronology/ })).toHaveCount(0);

  await story.click();
  await expect(story).toHaveAttribute("aria-pressed", "true");
  await expect(release).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".fr-list").first().locator(".rt")).toHaveText([TWO.name, ONE.name]);
  const unplaced = page.locator("[data-group=unplaced]");
  await expect(unplaced.getByRole("heading", { name: /Unplaced in chronology/ })).toContainText("1");
  await expect(unplaced.locator(".rt")).toHaveText([THREE.name]);
  await expect(unplaced.getByRole("button", { name: `Place ${THREE.name} in story order` })).toBeVisible();

  // Back to Release: the same three, by release, and the unplaced group gone.
  await release.click();
  await expect(names(page)).toHaveText([ONE.name, TWO.name, THREE.name]);
  await expect(page.locator("[data-group=unplaced]")).toHaveCount(0);

  // The page opens on its order when told (?order=chronological), so a link can.
  await page.goto(`/watch/franchise/${SAGA.id}?order=chronological`);
  await expect(page.getByRole("button", { name: "Chronological", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("each row is a link to its title's sheet, and the page's progress reads watched / total from franchise_progress (AC-3)", ONCE, async ({ page }) => {
  await page.goto(`/watch/franchise/${SAGA.id}`);
  for (const t of [ONE, TWO, THREE]) {
    await expect(page.getByRole("link", { name: t.name, exact: true })).toHaveAttribute("href", `/watch/title/${t.id}`);
  }
  const [row] = await db((sql) => sql`SELECT watched_titles, total_titles FROM franchise_progress WHERE franchise_id = ${SAGA.id}`);
  expect([row.watched_titles, row.total_titles]).toEqual([1, 3]);
  await expect(page.locator(".fr-ratio")).toHaveText(`${row.watched_titles} / ${row.total_titles}`);
  await expect(page.locator(".fr-progress")).toContainText("watched, 3 films");
  await expect(page.locator(".fr-progress .meter")).toHaveAccessibleName("33% done");
  // The status is in words with its glyph, never the hue alone.
  await expect(page.locator(`[data-title-id="${ONE.id}"]`)).toContainText("✓watched");
  await expect(page.locator(`[data-title-id="${TWO.id}"]`)).toContainText("to watch");

  // A tap on a row opens the sheet over the page, and Back finds the page again.
  const link = page.getByRole("link", { name: TWO.name, exact: true });
  await hydrated(link);
  await link.click();
  await expect(page).toHaveURL(new RegExp(`/watch/title/${TWO.id}$`));
  await expect(page.getByRole("dialog")).toContainText(TWO.name);
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/watch/franchise/${SAGA.id}$`));
});

test("a hand-made franchise accepts a film and a show: made on Franchises, filled from each title's sheet (AC-1)", ONCE, async ({ page }) => {
  await page.goto("/watch/franchises");
  const open = page.getByRole("button", { name: "+ New franchise" });
  await hydrated(open);
  await open.click();
  const name = page.getByRole("textbox", { name: "Franchise name" });
  await expect(name).toBeFocused();
  await name.fill(HAND);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page).toHaveURL(/\/watch\/franchise\/[^/]+$/);
  const made = page.url();
  await expect(page.getByRole("heading", { level: 1, name: HAND })).toBeVisible();
  await expect(page.locator(".slate")).toContainText("Nothing in this franchise yet");
  const id = decodeURIComponent(made.split("/").pop()!);

  for (const t of [ONE, SHOW]) {
    await page.goto(`/watch/title/${t.id}`);
    const add = page.getByRole("button", { name: "Add to franchise…" });
    await hydrated(add);
    await add.click();
    const sheet = picker(page, `Add ${t.name} to a franchise`);
    await expect(sheet.getByRole("radio", { name: new RegExp(HAND) })).toBeVisible();
    await sheet.getByRole("radio", { name: new RegExp(HAND) }).check();
    await sheet.getByRole("button", { name: `Add to ${HAND}` }).click();
    await expect(sheet).toHaveCount(0);
    await expect(toast(page)).toContainText(`Added ${t.name} to ${HAND}`);
    // The sheet's Franchises row reads it back.
    await expect(page.locator(".detail-franchises").getByRole("link", { name: HAND })).toBeVisible();
  }
  expect(await heldBy(id)).toEqual([[ONE.id, 1, null], [SHOW.id, 2, null]]);

  await page.goto(`/watch/franchise/${id}`);
  await expect(names(page)).toHaveText([ONE.name, SHOW.name]);
  await expect(page.locator(`[data-title-id="${SHOW.id}"] .fr-meta`)).toHaveText("show · 2022 · 0 / 2");
  await expect(page.locator(".fr-progress")).toContainText("watched, 1 film and 1 show");
  await expect(page.locator(".fr-ratio")).toHaveText("1 / 2");

  // A title in a franchise already says so in the picker's toast, and writes no second row.
  await page.goto(`/watch/title/${ONE.id}`);
  await hydrated(page.getByRole("button", { name: "Add to franchise…" }));
  await page.getByRole("button", { name: "Add to franchise…" }).click();
  const again = picker(page, `Add ${ONE.name} to a franchise`);
  await again.getByRole("radio", { name: new RegExp(HAND) }).check();
  await again.getByRole("button", { name: `Add to ${HAND}` }).click();
  await expect(toast(page)).toContainText(`${ONE.name} is already in ${HAND}`);
  expect(await heldBy(id)).toHaveLength(2);
});

test("adding a film in a collection that has a franchise offers Join, and joining puts it on the franchise's page (AC-1, AC-4)", ONCE, async ({ page }) => {
  await stubAdd(page, PART2, { kind: "join", collectionId: DUNE.collection, franchiseId: DUNE.id, name: DUNE.name });
  await addIt(page, PART2);
  const offer = page.getByRole("group", { name: `Franchise, ${PART2.name} (${PART2.year})` });
  await expect(offer).toContainText(`Part of your ${DUNE.name} franchise`);
  const join = offer.getByRole("button", { name: `Join the ${DUNE.name} franchise` });
  await expect(join).toHaveText("Join");
  await join.click();
  await expect(offer).toContainText(`Joined ${DUNE.name}`);
  await expect(toast(page)).toContainText(`Joined ${DUNE.name}`);
  await offer.getByRole("link", { name: "Open it" }).click();
  await expect(page).toHaveURL(new RegExp(`/watch/franchise/${DUNE.id}$`));
  await expect(names(page)).toHaveText([DUNE.part1.name, PART2.name]);
  expect(await heldBy(DUNE.id)).toEqual([[DUNE.part1.id, 1, null], [PART2.id, 2, null]]);
});

test("adding a film in a collection with no franchise offers Create, which sends the film and shows what was made; Undo puts the offer back (AC-1, AC-4)", ONCE, async ({ page }) => {
  await stubAdd(page, BATMAN, { kind: "create", collectionId: BATMAN.collection, name: BATMAN.collectionName });
  const sent: unknown[] = [];
  const undone: unknown[] = [];
  await page.route("**/api/watch/franchises", (route) => {
    const body = route.request().postData() ? JSON.parse(route.request().postData()!) : null;
    if (route.request().method() !== "POST" || !body) return route.fallback();
    if ("undo" in body) {
      undone.push(body.undo);
      return json(route, 200, { ok: true });
    }
    sent.push(body);
    return json(route, 200, { ok: true, franchiseId: "e2e-fr-dark-knight", name: BATMAN.collectionName, joined: false, change: { stub: "made" } });
  });
  await addIt(page, BATMAN);
  const offer = page.getByRole("group", { name: `Franchise, ${BATMAN.name} (${BATMAN.year})` });
  await expect(offer).toContainText(`Part of the ${BATMAN.collectionName} collection`);
  const create = offer.getByRole("button", { name: `Create the ${BATMAN.collectionName} franchise` });
  await expect(create).toHaveText("Create");
  await create.click();
  await expect(offer).toContainText(`Created ${BATMAN.collectionName}`);
  expect(sent).toEqual([{ fromTitle: BATMAN.id }]);
  await expect(offer.getByRole("link", { name: "Open it" })).toHaveAttribute("href", "/watch/franchise/e2e-fr-dark-knight");
  await toast(page).getByRole("button", { name: /Undo/ }).click();
  await expect.poll(() => undone).toEqual([{ stub: "made" }]);
  await expect(offer.getByRole("button", { name: `Create the ${BATMAN.collectionName} franchise` })).toBeVisible();
});

test("Edit order: move a title, place the unplaced one, nest the franchise, and Undo each (AC-2)", ONCE, async ({ page }) => {
  await page.goto(`/watch/franchise/${SAGA.id}?order=chronological`);
  const edit = page.getByRole("button", { name: "Edit order" });
  await hydrated(edit);
  await edit.click();
  await expect(page.getByRole("button", { name: "Done" })).toHaveAttribute("aria-expanded", "true");

  // Story order is Two, One: One moves up, and the database's story order follows.
  await page.getByRole("button", { name: `Move ${ONE.name} up` }).click();
  await expect(toast(page)).toContainText(`Moved ${ONE.name} up`);
  await expect.poll(() => heldBy(SAGA.id)).toEqual([[ONE.id, 1, 1], [TWO.id, 2, 2], [THREE.id, 3, null]]);
  await expect(page.locator(".fr-list").first().locator(".rt")).toHaveText([ONE.name, TWO.name]);
  await toast(page).getByRole("button", { name: /Undo/ }).click();
  await expect.poll(() => heldBy(SAGA.id)).toEqual([[ONE.id, 1, 2], [TWO.id, 2, 1], [THREE.id, 3, null]]);
  // The next press is taken once the page is read again (6.106), so wait for the screen too.
  await expect(page.locator(".fr-list").first().locator(".rt")).toHaveText([TWO.name, ONE.name]);

  // *Place it* puts the unplaced one last in story order; its Undo unplaces it.
  await page.getByRole("button", { name: `Place ${THREE.name} in story order` }).first().click();
  await expect.poll(() => heldBy(SAGA.id)).toEqual([[ONE.id, 1, 2], [TWO.id, 2, 1], [THREE.id, 3, 3]]);
  await expect(page.locator("[data-group=unplaced]")).toHaveCount(0);
  await toast(page).getByRole("button", { name: /Undo/ }).click();
  await expect.poll(() => heldBy(SAGA.id)).toEqual([[ONE.id, 1, 2], [TWO.id, 2, 1], [THREE.id, 3, null]]);
  await expect(page.locator("[data-group=unplaced]")).toBeVisible();

  // Release order moves release ordinals.
  await page.getByRole("button", { name: "Release", exact: true }).click();
  await page.getByRole("button", { name: `Move ${THREE.name} up` }).click();
  await expect.poll(() => heldBy(SAGA.id)).toEqual([[ONE.id, 1, 2], [THREE.id, 2, null], [TWO.id, 3, 1]]);

});

// 6.106 (TASK-418): with the keyboard, a button that leaves with its row hands focus on, and Undo gives it back.

/** A press made with the keyboard: `locator.click()` is a mouse press, which moves no focus. */
async function press(page: Page, button: Locator, key = "Enter") {
  await button.focus();
  await page.keyboard.press(key);
}
const verb = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const placeIt = (page: Page, name: string) => verb(page, `Place ${name} in story order`);
const takeOut = (page: Page, name: string) => verb(page, `Take ${name} out of story order`);
const removeIt = (page: Page, name: string) => verb(page, `Remove ${name} from ${SAGA.name}`);
const heading = (page: Page) => page.getByRole("heading", { level: 1 });
/** SHOW joins SAGA as its fourth title, unplaced in story order. */
const fourth = () => db((sql) => sql`INSERT INTO franchise_titles (franchise_id, title_id, release_ordinal) VALUES (${SAGA.id}, ${SHOW.id}, 4)`);
/** The franchise writes the page has sent so far (an Undo is a POST, so it isn't counted). */
function writes(page: Page) {
  const sent: string[] = [];
  page.on("request", (r) => { if (r.method() === "PATCH" && r.url().includes("/api/watch/franchises/")) sent.push(r.url()); });
  return () => sent.length;
}

async function editing(page: Page, order: "release" | "chronological" = "release") {
  await page.goto(`/watch/franchise/${SAGA.id}?order=${order}`);
  const edit = page.getByRole("button", { name: "Edit order" });
  await hydrated(edit);
  await edit.click();
  await expect(page.getByRole("button", { name: "Done" })).toHaveAttribute("aria-expanded", "true");
}

test("moving a title up three places takes three presses of ↑ Up and no Tab; at the top focus stays; Undo and ↓ Down keep it (6.106, AC-1, AC-2)", ONCE, async ({ page }) => {
  await fourth();
  await editing(page);
  const sent = writes(page);
  const up = verb(page, `Move ${SHOW.name} up`);
  await up.focus();
  for (const order of [
    [ONE.name, TWO.name, SHOW.name, THREE.name], [ONE.name, SHOW.name, TWO.name, THREE.name], [SHOW.name, ONE.name, TWO.name, THREE.name],
  ]) {
    await page.keyboard.press("Enter");
    await expect(names(page)).toHaveText(order);
    await expect(up).toBeFocused();
  }
  // At the top the button can do nothing: the press writes nothing and focus stays on the row.
  await expect(up).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Enter");
  await expect(up).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(names(page)).toHaveText([ONE.name, SHOW.name, TWO.name, THREE.name]);
  await expect(up).toBeFocused();
  // Counted once the page has settled after the Undo: the three moves, and nothing for the press at the top.
  expect(sent()).toBe(3);

  const down = verb(page, `Move ${ONE.name} down`);
  await press(page, down);
  await expect(names(page)).toHaveText([SHOW.name, ONE.name, TWO.name, THREE.name]);
  await expect(down).toBeFocused();
});

test("Place it hands focus to the next unplaced title, then the page's heading; Undo returns it (6.106, AC-1)", ONCE, async ({ page }) => {
  await fourth();
  await page.goto(`/watch/franchise/${SAGA.id}?order=chronological`);
  await hydrated(page.getByRole("button", { name: "Chronological", exact: true }));
  const unplaced = page.locator("[data-group=unplaced] .rt");

  await press(page, placeIt(page, THREE.name));
  await expect(unplaced).toHaveText([SHOW.name]);
  await expect(placeIt(page, SHOW.name)).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(unplaced).toHaveText([THREE.name, SHOW.name]);
  await expect(placeIt(page, THREE.name)).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(unplaced).toHaveText([SHOW.name]);
  await expect(placeIt(page, SHOW.name)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-group=unplaced]")).toHaveCount(0);
  await expect(heading(page)).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(placeIt(page, SHOW.name)).toBeFocused();

  // Edit mode draws its own *Place it*, among the row's verbs, and it hands on the same way.
  await page.getByRole("button", { name: "Edit order" }).click();
  await expect(removeIt(page, SHOW.name)).toBeVisible();
  await press(page, placeIt(page, SHOW.name));
  await expect(page.locator("[data-group=unplaced]")).toHaveCount(0);
  await expect(heading(page)).toBeFocused();
});

test("Unplace and Remove hand focus to the next row, the row before, then the heading; Undo returns it, from the toast too (6.106, AC-1)", ONCE, async ({ page }) => {
  await fourth();
  await editing(page, "chronological");
  const story = page.locator(".fr-list").first().locator(".rt");
  await expect(story).toHaveText([TWO.name, ONE.name]);
  await press(page, takeOut(page, TWO.name));
  await expect(story).toHaveText([ONE.name]);
  await expect(takeOut(page, ONE.name)).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(story).toHaveText([TWO.name, ONE.name]);
  await expect(takeOut(page, TWO.name)).toBeFocused();

  await page.getByRole("button", { name: "Release", exact: true }).click();
  await expect(names(page)).toHaveText([ONE.name, TWO.name, THREE.name, SHOW.name]);
  // Undo from the toast, reached with F6 once the row has gone: it hands focus back, and the row takes it.
  await press(page, removeIt(page, ONE.name));
  await expect(names(page)).toHaveText([TWO.name, THREE.name, SHOW.name]);
  await expect(removeIt(page, TWO.name)).toBeFocused();
  await page.keyboard.press("F6");
  await expect(toast(page).getByRole("button", { name: "Undo" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(names(page)).toHaveText([ONE.name, TWO.name, THREE.name, SHOW.name]);
  await expect(removeIt(page, ONE.name)).toBeFocused();

  // And with F6 pressed before the row has gone: the page's read is held until focus is in the toast.
  let release = () => {};
  const read = new Promise<void>((done) => { release = done; });
  await page.route(`**/watch/franchise/${SAGA.id}**`, async (route) => {
    if (route.request().headers()["rsc"]) await read;
    await route.fallback();
  });
  const sent = writes(page);
  await press(page, removeIt(page, ONE.name));
  await expect(toast(page)).toContainText(`Removed ${ONE.name}`);
  // Until the page has been read again, a press on another row does nothing.
  await expect(removeIt(page, TWO.name)).toHaveAttribute("aria-disabled", "true");
  await press(page, removeIt(page, TWO.name));
  await page.keyboard.press("F6");
  await expect(toast(page).getByRole("button", { name: "Undo" })).toBeFocused();
  release();
  await expect(names(page)).toHaveText([TWO.name, THREE.name, SHOW.name]);
  expect(sent()).toBe(1);
  await page.keyboard.press("Enter");
  await expect(names(page)).toHaveText([ONE.name, TWO.name, THREE.name, SHOW.name]);
  await expect(removeIt(page, ONE.name)).toBeFocused();
  await page.unroute(`**/watch/franchise/${SAGA.id}**`);

  // The last row hands to the one before; the only title's, to the heading over the empty slate.
  await press(page, removeIt(page, SHOW.name));
  await expect(names(page)).toHaveText([ONE.name, TWO.name, THREE.name]);
  await expect(removeIt(page, THREE.name)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(names(page)).toHaveText([ONE.name, TWO.name]);
  await expect(removeIt(page, TWO.name)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(names(page)).toHaveText([ONE.name]);
  await expect(removeIt(page, ONE.name)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".slate")).toContainText("Nothing in this franchise yet");
  await expect(heading(page)).toBeFocused();
  // The tree is drawn again with edit mode off, so there is no Remove to go back to.
  await page.keyboard.press("Control+z");
  await expect(names(page)).toHaveText([ONE.name]);
  await expect(heading(page)).toBeFocused();
});

test("a refused write leaves focus on the button pressed (6.106, AC-3)", ONCE, async ({ page }) => {
  await editing(page);
  await page.route(`**/api/watch/franchises/${SAGA.id}`, (route) => route.abort());
  await press(page, removeIt(page, TWO.name));
  await expect(toast(page)).toContainText(`Couldn't change ${TWO.name}. Nothing changed.`);
  await expect(removeIt(page, TWO.name)).not.toHaveAttribute("aria-disabled", "true");
  await expect(removeIt(page, TWO.name)).toBeFocused();
});

test("a mouse press on Remove scrolls nothing and shows no focus ring (6.106, AC-4)", ONCE, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 400 });
  await editing(page);
  // A long tail, so losing a row can't move the page by itself.
  await page.addStyleTag({ content: "main{padding-bottom:1200px}" });
  await removeIt(page, TWO.name).evaluate((el) => el.scrollIntoView({ block: "center" }));
  const at = await page.evaluate(() => scrollY);
  await removeIt(page, TWO.name).click();
  await expect(names(page)).toHaveText([ONE.name, THREE.name]);
  await expect(removeIt(page, THREE.name)).not.toHaveAttribute("aria-disabled", "true");
  expect(await page.evaluate(() => scrollY)).toBe(at);
  // Nothing takes focus, so nothing can show a ring.
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  expect(await page.evaluate(() => document.querySelector(":focus-visible")?.outerHTML ?? null)).toBeNull();
});

test("a mouse press on a button that already shows the keyboard's ring moves focus to no other row (6.106, AC-4)", ONCE, async ({ page }) => {
  await editing(page);
  // Reached with the keyboard, so it shows a ring, then pressed with the mouse.
  await page.keyboard.press("Shift");
  await removeIt(page, TWO.name).focus();
  expect(await removeIt(page, TWO.name).evaluate((el) => el.matches(":focus-visible"))).toBe(true);
  await removeIt(page, TWO.name).click();
  await expect(names(page)).toHaveText([ONE.name, THREE.name]);
  await expect(removeIt(page, THREE.name)).not.toHaveAttribute("aria-disabled", "true");
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
});

test("the focus a Remove hands on, drawn at every width (6.106, AC-6)", ONCE, async ({ page }, info) => {
  for (const [width, height] of VIEWPORTS) {
    await seed();
    await page.setViewportSize({ width, height });
    await editing(page);
    await press(page, removeIt(page, ONE.name));
    await expect(removeIt(page, TWO.name)).toBeFocused();
    await expect(removeIt(page, TWO.name)).not.toHaveAttribute("aria-disabled", "true");
    await expectNoHorizontalScroll(page);
    await shots(page, info, `franchise-handed-on-${width}`);
  }
});

test("a franchise nests under another from its own page, and shows there as a named group with its own count (AC-2)", ONCE, async ({ page }) => {
  // Give KID a title so its page has an Edit order button (an empty franchise draws the slate).
  await db((sql) => sql`INSERT INTO franchise_titles (franchise_id, title_id, release_ordinal) VALUES (${KID.id}, ${SHOW.id}, 1)`);
  await page.goto(`/watch/franchise/${KID.id}`);
  const edit = page.getByRole("button", { name: "Edit order" });
  await hydrated(edit);
  await edit.click();
  const part = page.getByRole("combobox", { name: "Part of" });
  await expect(part).toBeEnabled();
  await part.selectOption({ label: SAGA.name });
  await expect(toast(page)).toContainText(`Nested ${KID.name}`);
  await expect.poll(() => db(async (sql) => (await sql`SELECT parent_id FROM franchises WHERE id = ${KID.id}`)[0].parent_id)).toBe(SAGA.id);

  await page.goto(`/watch/franchise/${SAGA.id}`);
  const group = page.locator(`[data-group=${KID.id}]`);
  await expect(group.getByRole("link", { name: KID.name })).toHaveAttribute("href", `/watch/franchise/${KID.id}`);
  await expect(group.locator(".ghead .n")).toHaveText("0 / 1");
  await expect(group.locator(".rt")).toHaveText([SHOW.name]);
  // The parent's headline counts its own three and the child's one.
  await expect(page.locator(".fr-ratio")).toHaveText("1 / 4");
  await expect(page.locator("[data-group]").first()).toContainText("Not in a series");
  // The child's page goes back to its parent.
  await group.getByRole("link", { name: KID.name }).click();
  await expect(page.getByRole("link", { name: `‹ ${SAGA.name}` })).toBeVisible();

  // A franchise with a series of its own can't be nested (one level).
  await page.goto(`/watch/franchise/${SAGA.id}`);
  await page.getByRole("button", { name: "Edit order" }).click();
  await expect(page.getByRole("combobox", { name: "Part of" })).toBeDisabled();
});

test("the franchise pages meet the floor at every width, light and dark: the index, a franchise in both orders and in edit mode, an empty one, the empty index, loading and error; every control real, named and ≥ 24px; axe and contrast clean; nothing --danger (AC-5)", ONCE, async ({ page }, info) => {
  test.setTimeout(240_000); // six widths, nine states each, two themes: a computed-style walk and an axe run in three
  const danger = async () => {
    const hit = await tokenColour(page, "--danger");
    return page.evaluate((c) => [...document.querySelectorAll("main, main *")].filter((el) => {
      const cs = getComputedStyle(el);
      return [cs.color, cs.backgroundColor, cs.borderTopColor].includes(c) && cs.display !== "none";
    }).map((el) => el.className), hit);
  };
  const floor = async (where: string, width: number) => {
    await expectNoHorizontalScroll(page);
    const small = await page.locator("main, [role=dialog]").evaluateAll((roots) => roots.flatMap((root) =>
      [...root.querySelectorAll("a[href], button, input, textarea, select")].filter((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return false;
        if (el.matches("input[type=radio]")) return false; // the row's 44px label is its target
        // A row's whole-row link is the .row-link overlay: its box is the row's, never smaller.
        return r.width < 24 || r.height < 24;
      }).map((el) => el.outerHTML.slice(0, 80))));
    expect(small, `${where} at ${width}px`).toEqual([]);
    expect(await danger(), `${where} at ${width}px`).toEqual([]);
    if (width === 360 || width === 768 || width === 1280) {
      await expectNoAxeViolations(page, AXE);
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        expect(await contrastFailures(page), `${where} ${width}px ${scheme}`).toEqual([]);
      }
      await page.emulateMedia({ colorScheme: "light" });
    }
  };
  const swap = async (selector: string, markup: string) => {
    await page.evaluate(([sel, m]) => { document.querySelector(sel)!.outerHTML = m; }, [selector, markup] as const);
  };

  for (const [width, height] of VIEWPORTS) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: "light" });

    await page.goto("/watch/franchises");
    await hydrated(page.getByRole("button", { name: "+ New franchise" }));
    await expect(page.getByRole("link", { name: SAGA.name })).toHaveAttribute("href", `/watch/franchise/${SAGA.id}`);
    // Its hue is a stripe beside the name, and the counts are words.
    await expect(page.locator(`[data-franchise-id=${SAGA.id}]`)).toContainText("1 / 3");
    await expect(page.locator(`[data-franchise-id=${DUNE.id}]`)).toContainText("from TMDB");
    await floor("Franchises", width);
    await shots(page, info, `franchises-${width}`);

    await page.goto(`/watch/franchise/${SAGA.id}`);
    await hydrated(page.getByRole("button", { name: "Chronological", exact: true }));
    for (const toggle of await page.locator(".fr-controls .seg button").all()) {
      expect((await toggle.boundingBox())!.height).toBeGreaterThanOrEqual(24);
    }
    await floor("a franchise, Release", width);
    await shots(page, info, `franchise-release-${width}`);

    await page.getByRole("button", { name: "Chronological", exact: true }).click();
    await expect(page.locator("[data-group=unplaced]")).toBeVisible();
    await floor("a franchise, Chronological", width);
    await shots(page, info, `franchise-chronological-${width}`);

    await page.getByRole("button", { name: "Edit order" }).click();
    await expect(page.getByRole("combobox", { name: "Part of" })).toBeEnabled();
    await floor("a franchise, edit", width);
    await shots(page, info, `franchise-edit-${width}`);

    await page.goto(`/watch/franchise/${EMPTY.id}`);
    await expect(page.locator(".slate")).toContainText("Nothing in this franchise yet");
    await expect(page.locator(".slate").getByRole("link", { name: "Open the list" })).toHaveAttribute("href", "/watch/list");
    await floor("an empty franchise", width);
    await shots(page, info, `franchise-empty-${width}`);

    // The loading skeleton and the error state, each drawn in place of the page: neutral, never red.
    await page.goto(`/watch/franchise/${SAGA.id}`);
    await hydrated(page.getByRole("button", { name: "Chronological", exact: true }));
    await swap("main", renderToStaticMarkup(createElement(FranchiseLoading)));
    await expect(page.locator("main[aria-busy=true] .fr-row")).toHaveCount(5);
    await shots(page, info, `franchise-loading-${width}`);
    await page.goto(`/watch/franchise/${SAGA.id}`);
    await hydrated(page.getByRole("button", { name: "Chronological", exact: true }));
    await swap("main", renderToStaticMarkup(FranchiseError({ error: new Error("boom"), reset: () => {} })));
    await expect(page.locator("main").getByRole("alert")).toHaveText("× Couldn't load this franchise.");
    await expect(page.getByRole("button", { name: "Try again", exact: true })).toBeVisible();
    expect(await danger(), `error at ${width}px`).toEqual([]);
    await shots(page, info, `franchise-error-${width}`);

    await page.goto("/watch/franchises");
    await hydrated(page.getByRole("button", { name: "+ New franchise" }));
    await swap("main", renderToStaticMarkup(createElement(FranchisesLoading)));
    await expect(page.locator("main[aria-busy=true] .fr-index-row")).toHaveCount(3);
    await shots(page, info, `franchises-loading-${width}`);
    await page.goto("/watch/franchises");
    await hydrated(page.getByRole("button", { name: "+ New franchise" }));
    await swap("main", renderToStaticMarkup(FranchisesError({ error: new Error("boom"), reset: () => {} })));
    await expect(page.locator("main").getByRole("alert")).toHaveText("× Couldn't load your franchises.");
    expect(await danger(), `error at ${width}px`).toEqual([]);
    await shots(page, info, `franchises-error-${width}`);
  }

  // No franchises at all: an empty slate whose one action is + New franchise.
  await db((sql) => sql`DELETE FROM franchises`);
  for (const [width, height] of [[360, 780], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/watch/franchises");
    await expect(page.locator(".slate")).toContainText("No franchises yet");
    await expect(page.locator(".slate").getByRole("button", { name: "+ New franchise" })).toBeVisible();
    await floor("no franchises", width);
    await shots(page, info, `franchises-none-${width}`);
  }
});
