// @area: watch
// Task 8.3, part 5 of 5 (TASK-190, F-51; D-177; frames B16–B18 in design/MR-B2-Watch-screens-1.dc.html): saved
// views on the watch list, in a real browser, on the TEST database. A view saved as studio + film reopens with both
// filters set and survives a reload; a film added by hand appears with a grey *added* tag; a removed film is absent
// there, still on the whole list, and *Put back* restores it (the Check's browser clauses, AC-1, AC-2). *Add to
// view…*, *Remove from this view* and *Put back* each have an Undo that reverses its write (AC-3); *New view* starts
// empty and then holds exactly what was added (AC-4); rename and delete, each with its Undo; and the floor at every
// width, light and dark (AC-5). The reads are test/watch-views.test.ts's (TASK-189), the writes its routes'. Each
// test sets its own widths and themes, so each runs once, at w390-light.
import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { testSql, type TestSql } from "../db";
import { contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, tokenColour } from "./helpers";

const ONCE = { tag: "@at-w390-light" };
const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria",
  "target-size", "heading-order", "label", "label-content-name-mismatch", "list", "listitem",
];
/** ui.viewports in .claude/kit.json. */
const VIEWPORTS = [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]] as const;

// Fixtures, not the frames' data (D-7). A studio no other spec uses, so the view holds only these.
const STUDIO = "Ledger Test Animation";
const MOANA = "movie-871001";
const FROZEN = "movie-871002";
const SHORT = "movie-871003";
const TENET = "movie-871004";
const SHOW = "tv-871005";
const TITLES = [MOANA, FROZEN, SHORT, TENET, SHOW];
const DIRECTOR = "person-871101";
const VIEWS = ["disney-animated", "nolan", "favourites", "keepers", "sunday"];

async function db<T>(fn: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

const clean = () => db(async (sql) => {
  // Cascades to the views' titles; the titles cascade to their seasons, status rows and credits.
  await sql`DELETE FROM watch_views WHERE id = ANY(${VIEWS}::text[])`;
  await sql`DELETE FROM titles WHERE id = ANY(${TITLES}::text[])`;
  await sql`DELETE FROM people WHERE id = ${DIRECTOR}`;
});

/** Moana and Frozen (films of the studio), a short of none, Tenet (directed by the fixture director) and a show of
 * the studio, so studio + film leaves the show out. */
async function seed() {
  await clean();
  await db(async (sql) => {
    await sql`INSERT INTO titles (id, tmdb_id, kind, name, release_year, runtime, studios) VALUES
      (${MOANA}, 871001, 'movie', 'Moana', 2016, 107, ARRAY[${STUDIO}]),
      (${FROZEN}, 871002, 'movie', 'Frozen', 2013, 102, ARRAY[${STUDIO}]),
      (${SHORT}, 871003, 'movie', 'Paperman', 2012, 7, ARRAY['Another Studio']),
      (${TENET}, 871004, 'movie', 'Tenet', 2020, 150, ARRAY['Syncopy'])`;
    await sql`INSERT INTO titles (id, tmdb_id, kind, name, release_year, tmdb_status, studios)
      VALUES (${SHOW}, 871005, 'tv', 'Gravity Falls', 2012, 'Ended', ARRAY[${STUDIO}])`;
    await sql`INSERT INTO seasons (id, title_id, season_number, episode_count, air_year) VALUES (${`${SHOW}-s1`}, ${SHOW}, 1, 20, 2012)`;
    await sql`INSERT INTO people (id, tmdb_id, name) VALUES (${DIRECTOR}, 871101, 'Ledger Test Director')`;
    await sql`INSERT INTO title_credits (title_id, person_id, role, ordinal) VALUES (${TENET}, ${DIRECTOR}, 'director', NULL)`;
  });
}

test.beforeEach(seed);
test.afterAll(clean);

const views = (page: Page) => page.getByRole("group", { name: "Saved views" });
const titles = (page: Page) => page.locator(".title-row .row-title");
const row = (page: Page, id: string) => page.locator(`.title-row[data-title-id="${id}"]`);
const more = (page: Page, name: string) => page.getByRole("button", { name: `More for ${name}`, exact: true });
const toast = (page: Page) => page.locator(".toast");
const removed = (page: Page) => page.locator(".view-removed");
const hands = (view: string) => db((sql) => sql`SELECT title_id, kind FROM watch_view_titles WHERE view_id = ${view} ORDER BY title_id`);
const viewHref = (id: string) => `/watch/list?view=${id}`;
const viewUrl = (id: string) => new RegExp(`/watch/list\\?view=${id}$`);

/** Opens a row's ⋯ once its handlers are on and picks one item. */
async function rowItem(page: Page, name: string, item: string) {
  await hydrated(more(page, name));
  await more(page, name).click();
  await page.getByRole("menuitem", { name: item, exact: true }).click();
}

/** A press made with the keyboard. */
async function press(page: Page, button: Locator) {
  await hydrated(button);
  await button.focus();
  await page.keyboard.press("Enter");
}

/** *Add to view…* on a row, then the view in its sheet. */
async function addTo(page: Page, name: string, view: string) {
  await rowItem(page, name, "Add to view…");
  const sheet = page.getByRole("dialog", { name: `Add ${name} to a view` });
  await sheet.getByRole("button", { name: view, exact: true }).click();
  await expect(sheet).toHaveCount(0);
}

/** A screenshot in each theme: a test tagged `@at-` gets no second theme from `screenshot`, so the dark one is here. */
async function shots(page: Page, info: TestInfo, name: string) {
  await screenshot(page, info, name);
  await page.emulateMedia({ colorScheme: "dark" });
  await screenshot(page, info, `${name}.dark`);
  await page.emulateMedia({ colorScheme: "light" });
}

/** A view made in the database: the tests that aren't about saving one start from it. */
const makeView = (id: string, name: string, filters: object) =>
  db((sql) => sql`INSERT INTO watch_views (id, name, filters) VALUES (${id}, ${name}, ${sql.json(filters as never)})`);

test("a view saved as studio + film reopens with both filters set and survives a reload; added by hand reads added; removed is absent until Put back (the Check, AC-1, AC-2)", ONCE, async ({ page }) => {
  await page.goto(`/watch/list?kind=movie&studio=${encodeURIComponent(STUDIO)}`);
  await expect(titles(page)).toHaveText(["Frozen", "Moana"]);
  // Nothing is filtered by a view yet: All is current, and the filtered list offers to save itself.
  await expect(views(page).getByRole("link", { name: "All", exact: true })).toHaveAttribute("aria-current", "true");
  await hydrated(views(page).getByRole("button", { name: "Save view", exact: true }));
  await views(page).getByRole("button", { name: "Save view", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Save view" });
  await sheet.getByLabel("View name").fill("Disney Animated");
  await sheet.getByRole("button", { name: "Save", exact: true }).click();

  // The view opens: its link is current in the toolbar row, and its filters are set on the chips (AC-2).
  await expect(page).toHaveURL(viewUrl("disney-animated"));
  const link = views(page).getByRole("link", { name: "Disney Animated", exact: true });
  await expect(link).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("group", { name: "Film or TV" }).getByRole("link", { name: "Film", exact: true })).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("button", { name: `Studio: ${STUDIO}`, exact: true })).toBeVisible();
  await expect(titles(page)).toHaveText(["Frozen", "Moana"]);
  // B16's line: the count, then the view's definition, its filters in words.
  await expect(page.locator(".watch-count")).toHaveText(`2 in Disney Animated: Film · ${STUDIO}.`);
  expect(await db((sql) => sql`SELECT name, filters FROM watch_views WHERE id = 'disney-animated'`))
    .toEqual([{ name: "Disney Animated", filters: { kind: "movie", studio: STUDIO } }]);

  // A reload keeps it, and so does opening it again from the whole list.
  await page.reload();
  await expect(titles(page)).toHaveText(["Frozen", "Moana"]);
  await expect(page.getByRole("button", { name: `Studio: ${STUDIO}`, exact: true })).toBeVisible();
  await page.goto("/watch/list");
  await views(page).getByRole("link", { name: "Disney Animated", exact: true }).click();
  await expect(page).toHaveURL(viewUrl("disney-animated"));
  await expect(page.getByRole("group", { name: "Film or TV" }).getByRole("link", { name: "Film", exact: true })).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("button", { name: `Studio: ${STUDIO}`, exact: true })).toBeVisible();

  // A film no filter matches, added by hand from the whole list, is in the view with a grey *added* tag.
  await page.goto("/watch/list");
  await addTo(page, "Paperman", "Disney Animated");
  await expect(toast(page)).toContainText("Added Paperman to Disney Animated");
  await page.goto(viewHref("disney-animated"));
  await expect(titles(page)).toHaveText(["Frozen", "Moana", "Paperman"]);
  const tag = row(page, SHORT).locator(".added-tag");
  await expect(tag).toHaveText("added");
  expect(await tag.evaluate((el) => getComputedStyle(el).color)).toBe(await tokenColour(page, "--muted"));
  await expect(row(page, MOANA).locator(".added-tag")).toHaveCount(0);
  await expect(page.locator(".watch-count")).toHaveText(`3 in Disney Animated: Film · ${STUDIO}, plus 1 added by hand.`);

  // A matching film removed from the view is absent there, collapsed under *Removed*, and still on the whole list.
  await rowItem(page, "Moana", "Remove from this view");
  await expect(titles(page)).toHaveText(["Frozen", "Paperman"]);
  await expect(removed(page).locator("summary")).toHaveText("Removed from this view 1");
  await expect(removed(page)).not.toHaveAttribute("open", "");
  await page.goto("/watch/list");
  await expect(row(page, MOANA)).toBeVisible();

  // *Put back* restores it.
  await page.goto(viewHref("disney-animated"));
  await removed(page).locator("summary").click();
  await hydrated(removed(page).getByRole("button", { name: "Put back, Moana" }));
  await removed(page).getByRole("button", { name: "Put back, Moana" }).click();
  await expect(titles(page)).toHaveText(["Frozen", "Moana", "Paperman"]);
  await expect(removed(page)).toHaveCount(0);
  expect(await hands("disney-animated")).toEqual([{ title_id: SHORT, kind: "added" }]);
});

test("Add to view… on a row no filter matches puts it in Nolan, added; Remove moves a match under Removed · 1; Put back returns it; each Undo reverses its write (AC-3)", ONCE, async ({ page }) => {
  await makeView("nolan", "Nolan", { person: DIRECTOR, role: "director" });
  await page.goto(viewHref("nolan"));
  await expect(titles(page)).toHaveText(["Tenet"]);

  // Add: the toast's Undo takes it out again.
  await page.goto("/watch/list");
  await addTo(page, "Frozen", "Nolan");
  await expect(toast(page)).toContainText("Added Frozen to Nolan");
  expect(await hands("nolan")).toEqual([{ title_id: FROZEN, kind: "added" }]);
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => hands("nolan")).toEqual([]);
  await addTo(page, "Frozen", "Nolan");
  await expect.poll(() => hands("nolan")).toEqual([{ title_id: FROZEN, kind: "added" }]);
  await page.goto(viewHref("nolan"));
  await expect(titles(page)).toHaveText(["Frozen", "Tenet"]);
  await expect(row(page, FROZEN).locator(".added-tag")).toHaveText("added");

  // Remove a match: under *Removed · 1*; its Undo brings it back.
  await rowItem(page, "Tenet", "Remove from this view");
  await expect(titles(page)).toHaveText(["Frozen"]);
  await expect(removed(page).locator("summary")).toHaveText("Removed from this view 1");
  await expect(toast(page)).toContainText("Removed Tenet from Nolan");
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(titles(page)).toHaveText(["Frozen", "Tenet"]);
  await expect(removed(page)).toHaveCount(0);

  // Remove again, then Put back; Put back's Undo hides it again.
  await rowItem(page, "Tenet", "Remove from this view");
  await expect(removed(page).locator("summary")).toHaveText("Removed from this view 1");
  await removed(page).locator("summary").click();
  await removed(page).getByRole("button", { name: "Put back, Tenet" }).click();
  await expect(titles(page)).toHaveText(["Frozen", "Tenet"]);
  await expect(toast(page)).toContainText("Put Tenet back in Nolan");
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(titles(page)).toHaveText(["Frozen"]);
  expect(await hands("nolan")).toEqual([{ title_id: FROZEN, kind: "added" }, { title_id: TENET, kind: "removed" }]);

  // *Remove* on an added row takes it out: it is in neither the list nor *Removed* (no filter matches it).
  await rowItem(page, "Frozen", "Remove from this view");
  await expect(page.locator(".view-empty")).toBeVisible();
  await expect(removed(page).locator("summary")).toHaveText("Removed from this view 1");
  await removed(page).locator("summary").click();
  await expect(removed(page).locator(".view-removed-row .row-title")).toHaveText(["Tenet"]);
});

test("New view named Favourites shows its empty state until a title is added, then exactly that title; rename and delete each undo (AC-4)", ONCE, async ({ page }) => {
  await page.goto("/watch/list");
  // Nothing filtered: the row offers a new, empty view.
  await expect(views(page).getByRole("button", { name: "Save view", exact: true })).toHaveCount(0);
  await hydrated(views(page).getByRole("button", { name: "New view", exact: true }));
  await views(page).getByRole("button", { name: "New view", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "New view" });
  // A name in use is refused, and the field says why.
  await makeView("keepers", "Keepers", {});
  await sheet.getByLabel("View name").fill("keepers");
  await sheet.getByRole("button", { name: "Create", exact: true }).click();
  await expect(sheet.getByRole("alert")).toHaveText("! You already have a view called Keepers.");
  await expect(sheet.getByLabel("View name")).toHaveAttribute("aria-invalid", "true");
  await sheet.getByLabel("View name").fill("Favourites");
  await sheet.getByRole("button", { name: "Create", exact: true }).click();

  await expect(page).toHaveURL(viewUrl("favourites"));
  const empty = page.locator(".view-empty");
  await expect(empty).toContainText("Nothing in Favourites yet.");
  await expect(titles(page)).toHaveCount(0);
  expect(await db((sql) => sql`SELECT filters FROM watch_views WHERE id = 'favourites'`)).toEqual([{ filters: {} }]);
  // Its one action opens the whole list, where *Add to view…* is.
  await empty.getByRole("link", { name: "Open the whole list" }).click();
  await expect(page).toHaveURL(/\/watch\/list$/);
  await addTo(page, "Tenet", "Favourites");
  // The sheet closes before the save has answered, and leaving the page then can lose it.
  await expect(toast(page)).toContainText("Added Tenet to Favourites");
  await page.goto(viewHref("favourites"));
  await expect(titles(page)).toHaveText(["Tenet"]);
  await expect(row(page, TENET).locator(".added-tag")).toHaveText("added");
  // No filters: every title is there by hand, which its tag says, so the line is the count alone (never "1,
  // plus 1 added by hand", which reads as two).
  await expect(page.locator(".watch-count")).toHaveText("1 in Favourites.");

  // Rename, from the open view's ⋯; the toast's Undo puts the old name back.
  const options = page.getByRole("button", { name: "Options for Favourites", exact: true });
  await hydrated(options);
  await options.click();
  await page.getByRole("menuitem", { name: "Rename…" }).click();
  const rename = page.getByRole("dialog", { name: "Rename Favourites" });
  await expect(rename.getByLabel("View name")).toHaveValue("Favourites");
  await rename.getByLabel("View name").fill("Sunday");
  await rename.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(views(page).getByRole("link", { name: "Sunday", exact: true })).toHaveAttribute("aria-current", "true");
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(views(page).getByRole("link", { name: "Favourites", exact: true })).toHaveAttribute("aria-current", "true");

  // Delete changes no title, and its Undo brings the view back with what it held by hand.
  const before = await db((sql) => sql`SELECT count(*)::int AS n FROM titles WHERE id = ANY(${TITLES}::text[]) AND deleted_at IS NULL`);
  await page.getByRole("button", { name: "Options for Favourites", exact: true }).click();
  await page.getByRole("menuitem", { name: "Delete view" }).click();
  await expect(page).toHaveURL(/\/watch\/list$/);
  await expect(views(page).getByRole("link", { name: "Favourites", exact: true })).toHaveCount(0);
  expect(await db((sql) => sql`SELECT count(*)::int AS n FROM titles WHERE id = ANY(${TITLES}::text[]) AND deleted_at IS NULL`)).toEqual(before);
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(page).toHaveURL(viewUrl("favourites"));
  await expect(titles(page)).toHaveText(["Tenet"]);
});

// 6.106 (TASK-418): with the keyboard, *Remove*, *Put back* and *Delete view* hand focus on, and Undo gives it back.

/** Opens a ⋯ with Enter and chooses with the arrows: `locator.click()` is a mouse press, which moves no focus. */
async function keyItem(page: Page, button: Locator, item: string) {
  await hydrated(button);
  await button.focus();
  await page.keyboard.press("Enter");
  const entry = page.getByRole("menuitem", { name: item, exact: true });
  const items = await page.getByRole("menuitem").count();
  for (let i = 0; i < items && !(await entry.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press("ArrowDown");
  }
  await expect(entry).toBeFocused();
  await page.keyboard.press("Enter");
}
const chip = (page: Page, name: string) => views(page).getByRole("link", { name, exact: true });
const putBack = (page: Page, name: string) => removed(page).getByRole("button", { name: `Put back, ${name}` });

test("Remove from this view hands focus to the next row's ⋯, then the view's chip; Put back to the other, then the chip; each Undo returns it (6.106, AC-1)", ONCE, async ({ page }) => {
  await makeView("disney-animated", "Disney Animated", { kind: "movie", studio: STUDIO });
  await page.goto(viewHref("disney-animated"));
  await expect(titles(page)).toHaveText(["Frozen", "Moana"]);

  await keyItem(page, more(page, "Frozen"), "Remove from this view");
  await expect(titles(page)).toHaveText(["Moana"]);
  await expect(more(page, "Moana")).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(titles(page)).toHaveText(["Frozen", "Moana"]);
  await expect(more(page, "Frozen")).toBeFocused();

  // Both removed: the second is the only row left, so focus goes to the view's chip.
  await keyItem(page, more(page, "Frozen"), "Remove from this view");
  await expect(more(page, "Moana")).toBeFocused();
  await keyItem(page, more(page, "Moana"), "Remove from this view");
  await expect(page.locator(".view-empty")).toBeVisible();
  await expect(chip(page, "Disney Animated")).toBeFocused();

  await removed(page).locator("summary").click();
  await press(page, putBack(page, "Frozen"));
  await expect(titles(page)).toHaveText(["Frozen"]);
  await expect(putBack(page, "Moana")).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(putBack(page, "Frozen")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(titles(page)).toHaveText(["Frozen"]);
  await expect(putBack(page, "Moana")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(removed(page)).toHaveCount(0);
  await expect(chip(page, "Disney Animated")).toBeFocused();
  // Its Undo draws *Removed* again, closed: focus is on its summary.
  await page.keyboard.press("Control+z");
  await expect(removed(page).locator("summary")).toBeFocused();
});

test("Delete view ends on All, and its Undo on the view's ⋯ (6.106, AC-1)", ONCE, async ({ page }) => {
  await makeView("favourites", "Favourites", {});
  await page.goto(viewHref("favourites"));
  const options = page.getByRole("button", { name: "Options for Favourites", exact: true });
  await keyItem(page, options, "Delete view");
  await expect(page).toHaveURL(/\/watch\/list$/);
  await expect(chip(page, "All")).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(page).toHaveURL(viewUrl("favourites"));
  await expect(options).toBeFocused();
});

test("a refused Remove or Put back leaves focus on what was pressed (6.106, AC-3)", ONCE, async ({ page }) => {
  await makeView("disney-animated", "Disney Animated", { kind: "movie", studio: STUDIO });
  await db((sql) => sql`INSERT INTO watch_view_titles (view_id, title_id, kind) VALUES ('disney-animated', ${MOANA}, 'removed')`);
  await page.goto(viewHref("disney-animated"));
  await page.route("**/api/watch/views/disney-animated", (route) => route.abort());
  await keyItem(page, more(page, "Frozen"), "Remove from this view");
  await expect(toast(page)).toContainText("Couldn't remove Frozen from Disney Animated.");
  await expect(more(page, "Frozen")).toBeFocused();
  await removed(page).locator("summary").click();
  await press(page, putBack(page, "Moana"));
  await expect(toast(page)).toContainText("Couldn't put Moana back.");
  await expect(putBack(page, "Moana")).toBeFocused();
});

test("a mouse press on Put back scrolls nothing and shows no focus ring (6.106, AC-4)", ONCE, async ({ page }) => {
  await makeView("disney-animated", "Disney Animated", { kind: "movie", studio: STUDIO });
  await db((sql) => sql`INSERT INTO watch_view_titles (view_id, title_id, kind) VALUES
    ('disney-animated', ${MOANA}, 'removed'), ('disney-animated', ${FROZEN}, 'removed')`);
  await page.setViewportSize({ width: 390, height: 400 });
  await page.goto(viewHref("disney-animated"));
  await hydrated(more(page, "Moana").or(removed(page).locator("summary")).first());
  await removed(page).locator("summary").click();
  // A long tail, so losing a row can't move the page by itself. The title comes back into the list above, and the
  // browser would scroll with it to keep what you see still: off, so that only a scroll of ours would show.
  await page.addStyleTag({ content: "main{padding-bottom:1200px} *{overflow-anchor:none}" });
  await putBack(page, "Frozen").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await hydrated(putBack(page, "Frozen"));
  const at = await page.evaluate(() => scrollY);
  await putBack(page, "Frozen").click();
  await expect(titles(page)).toHaveText(["Frozen"]);
  expect(await page.evaluate(() => scrollY)).toBe(at);
  // Nothing takes focus, so nothing can show a ring.
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  expect(await page.evaluate(() => document.querySelector(":focus-visible")?.outerHTML ?? null)).toBeNull();
});

test("the views meet the floor at every width, light and dark: the empty view and Removed drawn, every control real, named and ≥ 24px, axe and contrast clean (AC-5)", ONCE, async ({ page }, info) => {
  await makeView("disney-animated", "Disney Animated", { kind: "movie", studio: STUDIO });
  await makeView("favourites", "Favourites", {});
  await db((sql) => sql`INSERT INTO watch_view_titles (view_id, title_id, kind) VALUES
    ('disney-animated', ${SHORT}, 'added'), ('disney-animated', ${MOANA}, 'removed')`);
  for (const [width, height] of VIEWPORTS) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: "light" });
    const min = width < 768 ? 44 : 24;
    await page.goto(viewHref("disney-animated"));
    await hydrated(more(page, "Frozen"));
    // The toolbar row: links and buttons, each named, none under the floor.
    const controls = await views(page).locator("a, button").all();
    expect(controls.length).toBe(5); // All, Disney Animated, Favourites, the view's ⋯, + New view
    for (const c of controls) {
      expect(["A", "BUTTON"]).toContain(await c.evaluate((el) => el.tagName));
      expect((await c.boundingBox())!.height, `${await c.textContent()} at ${width}px`).toBeGreaterThanOrEqual(min);
    }
    // Removed, collapsed then open, with a real Put back.
    const summary = removed(page).locator("summary");
    await expect(summary).toHaveText("Removed from this view 1");
    expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(min);
    await summary.click();
    const putBack = removed(page).getByRole("button", { name: "Put back, Moana" });
    await expect(putBack).toBeVisible();
    expect((await putBack.boundingBox())!.height).toBeGreaterThanOrEqual(24);
    // A row's ⋯ and its items.
    expect((await more(page, "Frozen").boundingBox())!.height).toBeGreaterThanOrEqual(min);
    await more(page, "Frozen").click();
    for (const item of await page.getByRole("menuitem").all()) {
      expect((await item.boundingBox())!.height).toBeGreaterThanOrEqual(24);
    }
    await page.keyboard.press("Escape");
    await expectNoHorizontalScroll(page);
    // Opening the row's menu scrolled the page, and the sticky media bar then sits over the views row: axe would
    // measure a chip the bar hides, not the page as it opens.
    await page.evaluate(() => window.scrollTo(0, 0));
    if (width === 360 || width === 768 || width === 1280) {
      await expectNoAxeViolations(page, AXE);
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        expect(await contrastFailures(page), `${width}px ${scheme}`).toEqual([]);
      }
      await page.emulateMedia({ colorScheme: "light" });
    }
    await shots(page, info, `watch-view-${width}`);

    // The empty view: one primary action.
    await page.goto(viewHref("favourites"));
    await expect(page.locator(".view-empty")).toContainText("Nothing in Favourites yet.");
    const open = page.locator(".view-empty").getByRole("link", { name: "Open the whole list" });
    // A text button, not an icon or the thumb bar's: the floor's 24px.
    expect((await open.boundingBox())!.height).toBeGreaterThanOrEqual(24);
    if (width === 360 || width === 1280) {
      await expectNoAxeViolations(page, AXE);
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        expect(await contrastFailures(page), `empty ${width}px ${scheme}`).toEqual([]);
      }
      await page.emulateMedia({ colorScheme: "light" });
    }
    await shots(page, info, `watch-view-empty-${width}`);
  }
  // The name sheet, once at each end.
  for (const [width, height] of [[360, 780], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(`/watch/list?kind=movie`);
    await hydrated(views(page).getByRole("button", { name: "Save view", exact: true }));
    await views(page).getByRole("button", { name: "Save view", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Save view" });
    // Labelled by its heading, which takes focus (the shared sheet, R1-11).
    await expect(sheet.getByRole("heading", { name: "Save view" })).toBeFocused();
    for (const b of await sheet.getByRole("button").all()) {
      expect((await b.boundingBox())!.height, `${await b.textContent()} at ${width}px`).toBeGreaterThanOrEqual(width < 768 ? 44 : 24);
    }
    await expectNoAxeViolations(page, AXE);
    await shots(page, info, `watch-view-save-${width}`);
    // Cancel closes it, and focus goes back to the chip that opened it.
    await sheet.getByRole("button", { name: "Cancel" }).click();
    await expect(views(page).getByRole("button", { name: "Save view", exact: true })).toBeFocused();
  }
});
