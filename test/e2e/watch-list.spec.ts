// @area: watch
// Task 8.3, part 2 of 5 (TASK-187, F-51; D-179, D-214, MR-D24; frame B16 in design/MR-B2-Watch-screens-1.dc.html):
// the watch list on /watch/list (since 8.7, TASK-196) in a real browser, on the TEST database. A show row reads its season and episode
// totals from show_progress (the Check's browser clause), its derived progress and next season; a film reads its
// runtime; each its director or creator on the second line (AC-1, AC-2, AC-4). Watched on a season, from the
// list, writes it in place, moves the row's progress on, and the toast's Undo puts both back (AC-3); a watched
// film's Watched does nothing, and *Watched again* logs the rewatch. The list meets the UX floor at every width,
// light and dark, with its loading and error states (AC-5). The read and the wording are test/watch-list.test.ts's;
// the writes TASK-186's. The filters (task 8.3, part 3 of 5, TASK-188) are the tests from "Film and a studio" down:
// the chips, the person field, the URL and the reload (AC-3, AC-4), the empty state and the floor (AC-5); their
// reads are test/watch-filters.test.ts's. Each test sets its own widths and themes, so each runs once, at w390-light.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, type Page } from "@playwright/test";
import WatchError from "../../src/app/watch/error";
import WatchLoading from "../../src/app/watch/list/loading";
import { testSql, type TestSql } from "../db";
import {
  contrastFailures, expectNoAxeViolations, expectNoDanger, expectNoHorizontalScroll, hydrated, screenshot, tokenColour,
} from "./helpers";

const ONCE = { tag: "@at-w390-light" };
const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria",
  "target-size", "heading-order", "label", "label-content-name-mismatch", "select-name", "list", "listitem",
];
/** ui.viewports in .claude/kit.json. */
const VIEWPORTS = [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]] as const;

const SHOW = "tv-870001";
const FILM = "movie-870002";
const WATCHED = "movie-870003";
const TITLES = [SHOW, FILM, WATCHED];
const PEOPLE = ["person-870101", "person-870102", "person-870103", "person-870104"];

async function db<T>(fn: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

const clean = () => db(async (sql) => {
  // Cascades to the seasons, their status rows, the status rows, the log and the credits.
  await sql`DELETE FROM titles WHERE id = ANY(${TITLES}::text[])`;
  await sql`DELETE FROM people WHERE id = ANY(${PEOPLE}::text[])`;
});

/** Succession (3 seasons of 10, 10 and 8 episodes, 28 in all; season 1 watched), Interstellar (169 minutes, to
 * watch) and Arrival (watched once): fixtures, not the frame's data (D-7). */
async function seed() {
  await clean();
  await db(async (sql) => {
    await sql`INSERT INTO titles (id, tmdb_id, kind, name, release_year, tmdb_status, networks)
      VALUES (${SHOW}, 870001, 'tv', 'Succession', 2018, 'Ended', ARRAY['HBO'])`;
    for (const [n, episodes, year] of [[1, 10, 2018], [2, 10, 2019], [3, 8, 2021]]) {
      await sql`INSERT INTO seasons (id, title_id, season_number, episode_count, air_year)
        VALUES (${`${SHOW}-s${n}`}, ${SHOW}, ${n}, ${episodes}, ${year})`;
    }
    await sql`INSERT INTO season_status (season_id, status, watched_on) VALUES (${`${SHOW}-s1`}, 'watched', '2026-01-05')`;
    await sql`INSERT INTO watch_events (season_id, watched_on) VALUES (${`${SHOW}-s1`}, '2026-01-05')`;
    await sql`INSERT INTO titles (id, tmdb_id, kind, name, release_year, runtime, studios)
      VALUES (${FILM}, 870002, 'movie', 'Interstellar', 2014, 169, ARRAY['Paramount', 'Syncopy']),
             (${WATCHED}, 870003, 'movie', 'Arrival', 2016, 116, ARRAY['FilmNation'])`;
    await sql`INSERT INTO title_status (title_id, kind, status) VALUES (${FILM}, 'movie', 'to_watch')`;
    await sql`INSERT INTO title_status (title_id, kind, status, watched_on) VALUES (${WATCHED}, 'movie', 'watched', '2026-02-01')`;
    await sql`INSERT INTO watch_events (title_id, watched_on) VALUES (${WATCHED}, '2026-02-01')`;
    await sql`INSERT INTO people (id, tmdb_id, name) VALUES
      ('person-870101', 870101, 'Jesse Armstrong'), ('person-870102', 870102, 'Christopher Nolan'),
      ('person-870103', 870103, 'Denis Villeneuve'), ('person-870104', 870104, 'Actor Ten')`;
    // Actor Ten is the show's tenth-billed cast: the last the add stores (CAST_LIMIT).
    await sql`INSERT INTO title_credits (title_id, person_id, role, ordinal) VALUES
      (${SHOW}, 'person-870101', 'creator', NULL), (${FILM}, 'person-870102', 'director', NULL),
      (${WATCHED}, 'person-870103', 'director', NULL), (${SHOW}, 'person-870104', 'cast', 10)`;
    // The filters' fixtures (TASK-188): genres, so the chips have something to offer.
    await sql`UPDATE titles SET genres = ARRAY['Drama'] WHERE id = ${SHOW}`;
    await sql`UPDATE titles SET genres = ARRAY['Science Fiction', 'Drama'] WHERE id = ${FILM}`;
    await sql`UPDATE titles SET genres = ARRAY['Science Fiction'] WHERE id = ${WATCHED}`;
  });
}

test.beforeEach(seed);
test.afterAll(clean);

const row = (page: Page, id: string) => page.locator(`.title-row[data-title-id="${id}"]`);
const toggle = (page: Page, id: string) => row(page, id).locator(".status-toggle");
const toast = (page: Page) => page.locator(".toast");
/** Every status write the page sends from here on, as sent. */
function statusPosts(page: Page) {
  const posts: unknown[] = [];
  page.on("request", (r) => { if (r.url().endsWith("/api/watch/status") && r.method() === "POST") posts.push(r.postDataJSON()); });
  return posts;
}

test("a show row reads its totals from show_progress, its progress and next season; a film its runtime; each its director or creator (AC-1, AC-2, AC-4)", ONCE, async ({ page }) => {
  await page.goto("/watch/list");
  await expect(page.locator(".title-row")).toHaveCount(3);
  // By name: Arrival, Interstellar, Succession.
  await expect(page.locator(".title-row .row-title")).toHaveText(["Arrival", "Interstellar", "Succession"]);
  await expect(page.locator(".watch-count")).toHaveText("3 tracked: 2 films, 1 show.");

  const show = row(page, SHOW);
  await expect(show.locator(".title-facts")).toHaveText("2018 · HBO · 3 seasons · 28 episodes");
  await expect(show.locator(".title-progress")).toHaveText("1 of 3 seasons · next S2");
  await expect(show.locator(".title-person")).toHaveText("Created by Jesse Armstrong");
  await expect(toggle(page, SHOW)).toHaveText("Status of Succession: watching");

  const film = row(page, FILM);
  await expect(film.locator(".title-facts")).toHaveText("2014 · Paramount · 2h 49m");
  await expect(film.locator(".title-person")).toHaveText("Directed by Christopher Nolan");
  await expect(film.locator(".title-progress")).toHaveCount(0);
  await expect(toggle(page, FILM)).toHaveText("Status of Interstellar: to watch");

  // The second line is the person, the third the facts, as B16 draws them.
  const lines = await film.locator(".row-text > .row-sub").evaluateAll((els) => els.map((e) => e.className));
  expect(lines).toEqual(["row-sub title-person", "row-sub title-facts"]);
  // The facts are grey (--muted), as is the person.
  for (const cls of [".title-facts", ".title-person"]) {
    expect(await film.locator(cls).evaluate((el) => getComputedStyle(el).color)).toBe(await tokenColour(page, "--muted"));
  }
});

test("Watched on S2 from the list writes it on the day picked without a reload, the row's progress moves on, and the toast's Undo puts both back; S1's pressed Watched sends nothing (AC-3)", ONCE, async ({ page }) => {
  const posts = statusPosts(page);
  await page.goto("/watch/list");
  await hydrated(toggle(page, SHOW));
  await page.evaluate(() => { (window as unknown as { stayed: boolean }).stayed = true; });

  await toggle(page, SHOW).click();
  await expect(toggle(page, SHOW)).toHaveAttribute("aria-expanded", "true");
  const s2 = row(page, SHOW).getByRole("group", { name: "Status of Succession S2" });
  await expect(s2.getByRole("button", { name: "To watch" })).toHaveAttribute("aria-pressed", "true");
  // S1 is watched: a tap on its pressed Watched sends nothing (the server would ignore it, so `posts` is what shows it).
  const s1 = row(page, SHOW).getByRole("group", { name: "Status of Succession S1" }).getByRole("button", { name: "Watched", exact: true });
  await expect(s1).toHaveAttribute("aria-pressed", "true");
  await s1.click();
  await row(page, SHOW).getByLabel("Watched on").fill("2026-03-09");
  await s2.getByRole("button", { name: "Watched", exact: true }).click();

  await expect(row(page, SHOW).locator(".title-progress")).toHaveText("2 of 3 seasons · next S3");
  await expect(s2.getByRole("button", { name: "Watched", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(toast(page)).toContainText("Succession S2: watched");
  expect(posts).toEqual([{ seasonId: `${SHOW}-s2`, status: "watched", watchedOn: "2026-03-09" }]);
  expect(await db((sql) => sql`SELECT status, watched_on::text AS on FROM season_status WHERE season_id = ${`${SHOW}-s2`}`))
    .toEqual([{ status: "watched", on: "2026-03-09" }]);
  // One watch each: S2's on the day picked, S1's as it was.
  expect(await db((sql) => sql`SELECT season_id, watched_on::text AS on FROM watch_events WHERE season_id LIKE ${`${SHOW}-s%`} ORDER BY season_id`))
    .toEqual([{ season_id: `${SHOW}-s1`, on: "2026-01-05" }, { season_id: `${SHOW}-s2`, on: "2026-03-09" }]);
  // Derived, never stored: the show has no status row of its own.
  expect(await db((sql) => sql`SELECT count(*)::int AS n FROM title_status WHERE title_id = ${SHOW}`)).toEqual([{ n: 0 }]);
  // No reload: the window is the same one.
  expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);

  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(row(page, SHOW).locator(".title-progress")).toHaveText("1 of 3 seasons · next S2");
  await expect(s2.getByRole("button", { name: "To watch" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => db((sql) => sql`SELECT count(*)::int AS n FROM watch_events WHERE season_id = ${`${SHOW}-s2`}`))
    .toEqual([{ n: 0 }]);
  expect(await db((sql) => sql`SELECT count(*)::int AS n FROM season_status WHERE season_id = ${`${SHOW}-s2`} AND status = 'watched'`))
    .toEqual([{ n: 0 }]);
  expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);
});

test("a watched film's Watched writes nothing; Watched again logs a rewatch of the first and keeps one status row", ONCE, async ({ page }) => {
  const posts = statusPosts(page);
  await page.goto("/watch/list");
  await hydrated(toggle(page, WATCHED));
  await toggle(page, WATCHED).click();
  const group = row(page, WATCHED).getByRole("group", { name: "Status of Arrival" });
  const watched = group.getByRole("button", { name: "Watched", exact: true });
  await expect(watched).toHaveAttribute("aria-pressed", "true");
  await expect(row(page, WATCHED).locator(".date-line")).toContainText("Watched 1 Feb 2026");
  await watched.click();
  // The same tap again is no second watch.
  await page.waitForLoadState("networkidle");
  expect(posts).toEqual([]);

  await row(page, WATCHED).getByRole("button", { name: "Watched again" }).click();
  await expect(toast(page)).toContainText("Arrival: watched again");
  const events = () => db((sql) => sql`SELECT id, rewatch_of FROM watch_events WHERE title_id = ${WATCHED} ORDER BY id`);
  await expect.poll(async () => (await events()).length).toBe(2);
  const [first, second] = await events();
  expect(second.rewatch_of).toBe(first.id);
  expect(await db((sql) => sql`SELECT count(*)::int AS n FROM title_status WHERE title_id = ${WATCHED}`)).toEqual([{ n: 1 }]);

  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect.poll(async () => (await events()).length).toBe(1);
});

test("a show's Dropped and its own rating are saved, a second press takes Dropped back, and a write that fails says so with Retry", ONCE, async ({ page }) => {
  const stored = () => db(async (sql) => (await sql`SELECT status, rating FROM title_status WHERE title_id = ${SHOW}`).map((r) => ({ ...r })));
  await page.goto("/watch/list");
  await hydrated(toggle(page, SHOW));
  await toggle(page, SHOW).click();
  const panel = row(page, SHOW).locator(".title-panel");
  /** The last write and the re-read after it are done: until then a press is ignored. */
  const settled = () => expect(panel).not.toHaveAttribute("aria-busy");
  const dropped = panel.getByRole("group", { name: "Succession as a whole" }).getByRole("button", { name: "Dropped" });
  const rating = panel.getByRole("combobox", { name: "Rating for Succession", exact: true });

  await dropped.click();
  await expect(toast(page)).toContainText("Succession: dropped");
  await expect(dropped).toHaveAttribute("aria-pressed", "true");
  expect(await stored()).toEqual([{ status: "dropped", rating: null }]);
  await settled();
  await dropped.click();
  await expect(dropped).toHaveAttribute("aria-pressed", "false");
  await expect(toggle(page, SHOW)).toHaveText("Status of Succession: watching");
  await settled();

  await rating.selectOption("4.5");
  await expect(toast(page)).toContainText("Succession: rated 4.5");
  expect(await stored()).toEqual([{ status: null, rating: 4.5 }]);
  await settled();

  await page.route("**/api/watch/status", (route) => route.fulfill({ status: 500, contentType: "application/json", body: "{}" }));
  await rating.selectOption("2");
  await expect(toast(page)).toContainText("Succession: rated 2 didn't save");
  expect(await stored()).toEqual([{ status: null, rating: 4.5 }]);
  await page.unroute("**/api/watch/status");
  await toast(page).getByRole("button", { name: "Retry" }).click();
  await expect.poll(stored).toEqual([{ status: null, rating: 2 }]);
});

test("the list meets the floor at every width, light and dark: real named controls, 44px on a phone row, axe and contrast clean, nothing --danger (AC-5)", ONCE, async ({ page }, info) => {
  for (const [width, height] of VIEWPORTS) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/watch/list");
    await hydrated(toggle(page, SHOW));
    const min = width < 768 ? 44 : 24;
    for (const id of TITLES) {
      const t = toggle(page, id);
      expect(await t.evaluate((el) => el.tagName)).toBe("BUTTON");
      expect((await t.boundingBox())!.height, `${id} badge at ${width}px`).toBeGreaterThanOrEqual(min);
    }
    // Open the show and a film: every option is a real button, named by its group, at the floor's size.
    await toggle(page, SHOW).click();
    await toggle(page, FILM).click();
    const options = await page.locator(".title-panel button, .title-panel select, .title-panel input").all();
    expect(options.length).toBeGreaterThan(10);
    for (const o of options) {
      const box = (await o.boundingBox())!;
      expect(box.height, `${await o.evaluate((el) => el.outerHTML.slice(0, 80))} at ${width}px`).toBeGreaterThanOrEqual(min);
    }
    await expect(row(page, FILM).getByRole("group", { name: "Status of Interstellar" }).getByRole("button"))
      .toHaveText(["To watch", "Watching", "Watched", "Dropped", "Park"]); // Park: task 8.8, TASK-200
    await expect(row(page, SHOW).getByRole("combobox", { name: "Rating for Succession S3" })).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectNoDanger(page);
    if (width === 360 || width === 768 || width === 1280) {
      await expectNoAxeViolations(page, AXE);
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        expect(await contrastFailures(page), `${width}px ${scheme}`).toEqual([]);
        await expectNoDanger(page);
      }
      await page.emulateMedia({ colorScheme: "light" });
    }
    // `screenshot` writes the dark theme beside the light one.
    await screenshot(page, info, `watch-list-${width}`);
  }
});

/** Puts `markup` where the page's <main> is: a state the shared database can't produce on demand. */
async function swapMain(page: Page, markup: string) {
  // After hydration: a swap before it is a mismatch, and React draws its own tree over it.
  await hydrated(toggle(page, SHOW));
  await page.evaluate((m) => { document.querySelector("main")!.outerHTML = m; }, markup);
}

test("the error state: a neutral line and a real Try again, never red (AC-5)", ONCE, async ({ page }, info) => {
  for (const [width, height] of [[360, 780], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/watch/list");
    await swapMain(page, renderToStaticMarkup(WatchError({ error: new Error("boom"), retry: () => {} })));
    await expect(page.locator("main").getByRole("alert")).toHaveText("× Couldn't load your films and shows.");
    const retry = page.getByRole("button", { name: "Try again", exact: true });
    await expect(retry).toBeVisible();
    expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(24);
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, AXE);
    expect(await contrastFailures(page), `${width}px`).toEqual([]);
    await expectNoDanger(page);
    await screenshot(page, info, `watch-list-error-${width}`);
  }
});

test("the loading skeleton paints the list's rows: a cover's box, a title, a sub-line and the badge (AC-5)", ONCE, async ({ page }, info) => {
  for (const [width, height] of [[360, 780], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/watch/list");
    await expect(row(page, FILM)).toBeVisible();
    const loadedCover = (await row(page, FILM).locator(".rcv").boundingBox())!;
    await swapMain(page, renderToStaticMarkup(createElement(WatchLoading)));
    await expect(page.locator("main[aria-busy=true]")).toBeVisible();
    const sk = page.locator(".sk-bookrow").first();
    await expect(sk).toBeVisible();
    // The cover's box is the loaded row's, so a cover arriving moves nothing.
    const skCover = (await sk.locator(".rcv").boundingBox())!;
    expect(Math.abs(skCover.width - loadedCover.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(skCover.height - loadedCover.height)).toBeLessThanOrEqual(1);
    await screenshot(page, info, `watch-list-loading-${width}`);
  }
});

// --- the filters (task 8.3, part 3 of 5, TASK-188; frames B16 and B19) ----------------------------------------
// The phone's chips, each a dropdown of links; every choice is in the URL, so a reload keeps it. The read behind
// each filter is test/watch-filters.test.ts's; here are the clicks, the URL and the floor.

const titles = (page: Page) => page.locator(".title-row .row-title");
const chip = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const choose = (page: Page, group: string, name: string) => page.getByRole("group", { name: group, exact: true }).getByRole("link", { name, exact: true });

/** Opens a dropdown chip once its handlers are on, and picks one choice: a link, so the URL follows. */
async function pick(page: Page, chipName: string, name: string) {
  await hydrated(chip(page, chipName));
  await chip(page, chipName).click();
  // The list is a group named for the filter, not for the chip's current text (*Genre · 1*, *Length: Under 2h*).
  await choose(page, chipName.split(/[:·]/)[0].trim(), name).click();
}

test("Film and a studio from the chips narrow the list, the URL carries both, a reload keeps them (AC-3)", ONCE, async ({ page }) => {
  await page.goto("/watch/list");
  await expect(titles(page)).toHaveText(["Arrival", "Interstellar", "Succession"]);
  const kinds = page.getByRole("group", { name: "Film or TV" });
  await expect(kinds.getByRole("link", { name: "All" })).toHaveAttribute("aria-current", "true");
  await hydrated(chip(page, "Studio"));
  await kinds.getByRole("link", { name: "Film", exact: true }).click();
  await expect(page).toHaveURL(/\/watch\/list\?kind=movie$/);
  await expect(titles(page)).toHaveText(["Arrival", "Interstellar"]);

  await pick(page, "Studio", "Paramount");
  await expect(page).toHaveURL(/\/watch\/list\?kind=movie&studio=Paramount$/);
  await expect(titles(page)).toHaveText(["Interstellar"]);
  await expect(page.locator(".watch-count")).toHaveText("1 of 3 match.");
  await expect(chip(page, "Studio: Paramount")).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL(/\/watch\/list\?kind=movie&studio=Paramount$/);
  await expect(titles(page)).toHaveText(["Interstellar"]);
  await expect(kinds.getByRole("link", { name: "Film", exact: true })).toHaveAttribute("aria-current", "true");
  await expect(chip(page, "Studio: Paramount")).toBeVisible();
  // The dropdown marks the studio chosen, and Any takes it off again, leaving the kind.
  await chip(page, "Studio: Paramount").click();
  await expect(choose(page, "Studio", "Paramount")).toHaveAttribute("aria-current", "true");
  await choose(page, "Studio", "Any").click();
  await expect(page).toHaveURL(/\/watch\/list\?kind=movie$/);
});

test("the network HBO and a genre narrow the show list; a length band belongs to the kind chosen (the Check, AC-2)", ONCE, async ({ page }) => {
  await page.goto("/watch/list");
  await hydrated(chip(page, "Network"));
  // No Length until a kind is chosen.
  await expect(chip(page, "Length")).toHaveCount(0);
  await pick(page, "Network", "HBO");
  await expect(page).toHaveURL(/\/watch\/list\?network=HBO$/);
  await expect(titles(page)).toHaveText(["Succession"]);

  await page.goto("/watch/list");
  await pick(page, "Genre", "Science Fiction");
  await expect(titles(page)).toHaveText(["Arrival", "Interstellar"]);
  await expect(chip(page, "Genre · 1")).toBeVisible();
  await pick(page, "Genre · 1", "Drama");
  await expect(page).toHaveURL(/\/watch\/list\?genre=Science\+Fiction&genre=Drama$/);
  await expect(titles(page)).toHaveText(["Interstellar"]);
  await expect(chip(page, "Genre · 2")).toBeVisible();

  // Interstellar is 169 minutes, Arrival 116: under 2h is Arrival, 2–3h Interstellar.
  await page.goto("/watch/list?kind=movie");
  await pick(page, "Length", "Under 2h");
  await expect(page).toHaveURL(/\/watch\/list\?kind=movie&length=under-2h$/);
  await expect(titles(page)).toHaveText(["Arrival"]);
  await pick(page, "Length: Under 2h", "2–3h");
  await expect(titles(page)).toHaveText(["Interstellar"]);
  // Succession has three seasons: 2–4.
  await page.goto("/watch/list?kind=tv");
  await pick(page, "Length", "2–4 seasons");
  await expect(titles(page)).toHaveText(["Succession"]);
  await page.goto("/watch/list?kind=tv");
  await pick(page, "Length", "One season");
  await expect(page.locator(".watch-empty")).toBeVisible();
  // Switching the kind drops a band that isn't the new kind's.
  await page.goto("/watch/list?kind=tv&length=2-4");
  await page.getByRole("group", { name: "Film or TV" }).getByRole("link", { name: "Film", exact: true }).click();
  await expect(page).toHaveURL(/\/watch\/list\?kind=movie$/);
});

test("a director from the person field lists their titles; typing an actor offers the tenth-billed one and lists the show (AC-4, the Check)", ONCE, async ({ page }) => {
  await page.goto("/watch/list");
  await hydrated(chip(page, "Person"));
  await chip(page, "Person").click();
  const field = page.getByRole("combobox", { name: "Person" });
  await field.fill("nol");
  const options = page.getByRole("listbox", { name: "Person matches" }).getByRole("option");
  await expect(options).toHaveText(["Christopher Nolan · director1"]);
  await options.first().click();
  await expect(page).toHaveURL(/\/watch\/list\?person=person-870102&role=director$/);
  await expect(titles(page)).toHaveText(["Interstellar"]);
  const chosen = page.locator(".wf-chosen:visible");
  await expect(chosen).toContainText("Christopher Nolan · director");
  await page.reload();
  await expect(titles(page)).toHaveText(["Interstellar"]);
  await expect(chosen).toContainText("Christopher Nolan · director");
  // The named control takes the person off again.
  await page.getByRole("link", { name: "Clear person filter: Christopher Nolan · director" }).click();
  await expect(page).toHaveURL(/\/watch\/list$/);
  await expect(titles(page)).toHaveCount(3);

  await hydrated(chip(page, "Person"));
  await chip(page, "Person").click();
  await page.getByRole("combobox", { name: "Person" }).fill("Actor Te");
  const actor = page.getByRole("option", { name: /Actor Ten · cast/ });
  await expect(actor).toBeVisible();
  await page.getByRole("combobox", { name: "Person" }).press("ArrowDown");
  await page.getByRole("combobox", { name: "Person" }).press("Enter");
  await expect(page).toHaveURL(/\/watch\/list\?person=person-870104&role=cast$/);
  await expect(titles(page)).toHaveText(["Succession"]);

  // Nobody by that name: a line says so, and there is no listbox.
  await page.goto("/watch/list");
  await hydrated(chip(page, "Person"));
  await chip(page, "Person").click();
  await page.getByRole("combobox", { name: "Person" }).fill("Zzzz");
  await expect(page.getByRole("status").filter({ hasText: "No one by that name" })).toBeVisible();
  await expect(page.getByRole("listbox")).toHaveCount(0);
});

test("a filter with no matches draws the empty state and Clear filters brings the list back (AC-5)", ONCE, async ({ page }) => {
  await page.goto("/watch/list?kind=tv&studio=Paramount");
  await expect(page.locator(".watch-count")).toHaveText("0 of 3 match.");
  const empty = page.locator(".watch-empty");
  await expect(empty).toContainText("Nothing matches these filters.");
  await expect(titles(page)).toHaveCount(0);
  // The filters stay, so one can be changed.
  await expect(chip(page, "Studio: Paramount")).toBeVisible();
  const clear = empty.getByRole("link", { name: "Clear filters" });
  expect((await clear.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await clear.click();
  await expect(page).toHaveURL(/\/watch\/list$/);
  await expect(titles(page)).toHaveCount(3);
  await expect(page.locator(".watch-count")).toHaveText("3 tracked: 2 films, 1 show.");
  // A hand-edited link with values it doesn't know still opens the list.
  await page.goto("/watch/list?kind=book&length=huge&person=nobody&genre=");
  await expect(titles(page)).toHaveCount(3);
});

/** The visible controls under `selector` as `{ label, height }`: a hidden layout is not drawn, so not asked. */
function drawn(page: Page, selector: string) {
  return page.evaluate((sel) => [...document.querySelectorAll<HTMLElement>(sel)]
    .filter((el) => el.getClientRects().length > 0)
    .map((el) => ({ label: (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40), height: el.getBoundingClientRect().height })), selector);
}

test("the filters meet the floor at every width, light and dark: real named controls, 44px on a phone, axe and contrast clean, nothing --danger (AC-5)", ONCE, async ({ page }, info) => {
  const state = "/watch/list?kind=movie&genre=Drama&person=person-870102&role=director&length=2-3h";
  for (const [width, height] of VIEWPORTS) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(state);
    await expect(titles(page)).toHaveText(["Interstellar"]);
    const min = width < 768 ? 44 : 24;
    const rail = width >= 1024;
    // One layout is drawn at a width: the chips below 1024px, the rail from it.
    await expect(page.locator(rail ? ".wf-rail" : ".wf-chips")).toBeVisible();
    await expect(page.locator(rail ? ".wf-chips" : ".wf-rail")).toBeHidden();
    const controls = await drawn(page, rail
      ? ".watch-filters .seg a, .wf-rail .chip, .wf-rail .wf-x, .wf-rail input"
      : ".watch-filters .seg a, .wf-chips .chip, .wf-chips .wf-x");
    expect(controls.length, `${width}px controls`).toBeGreaterThan(rail ? 8 : 6);
    for (const c of controls) expect(c.height, `${c.label} at ${width}px`).toBeGreaterThanOrEqual(min);
    // Every control is named: a button or link with text or a label, the field a combobox.
    for (const c of controls) expect(c.label, `a control at ${width}px has a name`).not.toBe("");
    await expect(page.getByRole("link", { name: "Clear person filter: Christopher Nolan · director" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Film or TV" }).getByRole("link", { name: "Film", exact: true })).toHaveAttribute("aria-current", "true");
    if (rail) {
      await expect(page.getByRole("group", { name: "Length band" }).getByRole("link", { name: "2–3h" })).toHaveAttribute("aria-current", "true");
      await expect(page.locator(".wf-rail").getByRole("link", { name: "Drama", exact: true })).toHaveAttribute("aria-current", "true");
    }
    await expectNoHorizontalScroll(page);
    await expectNoDanger(page);
    if (width === 360 || width === 768 || width === 1280) {
      await expectNoAxeViolations(page, AXE);
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        expect(await contrastFailures(page), `${width}px ${scheme}`).toEqual([]);
        await expectNoDanger(page);
      }
      await page.emulateMedia({ colorScheme: "light" });
      // A fresh load, so the screenshot isn't taken mid-way through the colours' transition back to light.
      await page.reload();
      await expect(titles(page)).toHaveText(["Interstellar"]);
    }
    await screenshot(page, info, `watch-filters-${width}`);
  }

  // An open dropdown and the person field's matches stay inside the screen at the narrowest width.
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/watch/list");
  await hydrated(chip(page, "Genre"));
  await chip(page, "Genre").click();
  const menu = page.getByRole("group", { name: "Genre", exact: true });
  await expect(menu.getByRole("link")).toHaveText(["Drama", "Science Fiction"]);
  for (const link of await menu.getByRole("link").all()) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const box = (await menu.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(360);
  await expectNoAxeViolations(page, AXE);
  await screenshot(page, info, "watch-filters-menu-360");
});

// Task 6.100 (SA-54): the watch list has no *Sort*; its filter menus are the same component.
test("6.100: a choice in a filter menu leaves focus on its button, with a ring only by keyboard", ONCE, async ({ page }) => {
  test.setTimeout(180_000);
  for (const [width, height] of [[360, 780], [390, 844], [1280, 800]]) {
    const wide = width >= 1024;
    const [group, choice, chosen, url] = wide
      ? ["Network", "HBO", "Network: HBO", /network=HBO/] as const
      : ["Genre", "Drama", "Genre · 1", /genre=Drama/] as const;
    // Held by something that outlives its name; both layouts are in the page and one is shown.
    const button = page.locator(wide ? ".wf-rail .wf-field .chip.dd" : ".wf-chips .chip.dd").first();
    const ring = () => button.evaluate((el) => el.matches(":focus-visible"));
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto("/watch/list");
    await hydrated(button);
    await button.focus();
    await page.keyboard.press("Enter");
    // *Drama* is the first genre and has focus; *HBO* is the last network.
    if (wide) await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(url);
    await expect(button).toHaveAccessibleName(chosen);
    await expect(button, `${width}px by keyboard`).toBeFocused();
    expect(await ring(), `${width}px by keyboard`).toBe(true);
    if (width !== 360) {
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await expectNoAxeViolations(page, AXE);
        expect(await contrastFailures(page), `${width}px ${colorScheme}`).toEqual([]);
      }
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    }

    await page.goto("/watch/list");
    await hydrated(button);
    await button.click();
    await choose(page, group, choice).click();
    await expect(page).toHaveURL(url);
    await expect(button, `${width}px by mouse`).toBeFocused();
    expect(await ring(), `${width}px by mouse`).toBe(false);
  }
});
