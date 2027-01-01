// @area: watch
// Task 8.4, part 1 of 2 (TASK-191, F-29; docs/04-design.md § 13; frames B20–B22 in
// design/MR-B2-Watch-screens-1.dc.html; D-34, D-157, MR-D24): the film and show sheets in a real browser, on the
// TEST database. A title opened from the list is a sheet over it (an intercepted route at /watch/title/[id]):
// Back closes it with the list's scroll and focus where they were; a direct visit to /watch/tv-1396 (the Check's
// address, sent on to /watch/title/tv-1396) or a refresh is the full page; the sheet draws the seeded titles and
// seasons and the page asks TMDB nothing (AC-1). A film watched twice lists both watches, the second a rewatch
// (AC-2); a show's three seasons show their statuses, and a season changed on the sheet shows on the list row
// once it closes (AC-3); a missing or removed title is not found (AC-4); and the UX floor at every ui.viewports
// width, light and dark, with the loading and error states (AC-5). /watch/add, beside the route, is never caught
// by the sheet (D-157). The read is test/watch-detail.test.tsx's, with the server's half of "no TMDB call".
// The titles are made here, under ids no other spec uses, and removed after the last test.
// Part 2 (TASK-192): a show's season opens in the show's sheet, in place, at /watch/title/[id]/season/[n] with
// *‹ show* (frames B23–B24, D-34): Back and the link unwind one level, a close unwinds all of them (AC-1, AC-2);
// /watch/tv-1396/season/2 is the full page and a season the show doesn't have is not found (AC-3); marking the
// season watched appends one watch_events row and moves the show's progress on (AC-4); and the UX floor (AC-5).
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, type Page } from "@playwright/test";
import TitlePageError from "../../src/app/watch/title/[id]/error";
import TitlePageLoading from "../../src/app/watch/title/[id]/loading";
import TitleSheetError from "../../src/app/@modal/(.)watch/title/[id]/error";
import TitleSheetLoading from "../../src/app/@modal/(.)watch/title/[id]/loading";
import SeasonPageLoading from "../../src/app/watch/title/[id]/season/[n]/loading";
import SeasonSheetLoading from "../../src/app/@modal/(.)watch/title/[id]/season/[n]/loading";
import { testSql, type TestSql } from "../db";
import {
  atRest, contrastFailures, expectNoAxeViolations, expectNoDanger, expectNoHorizontalScroll, hydrated, screenshot,
} from "./helpers";

const ONCE = { tag: "@at-w390-light" };
const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "aria-dialog-name", "landmark-unique",
  "duplicate-id-aria", "target-size", "label", "label-content-name-mismatch", "select-name", "list", "listitem",
];
/** ui.viewports in .claude/kit.json. */
const VIEWPORTS = [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]] as const;

/** The Check's show: three seasons, S1 watched, S2 under way, S3 not started. A fixture, not TMDB's data (D-7). */
const SHOW = { id: "tv-1396", name: "E2E Wd Chemistry" };
/** Watched on 1 Feb 2025 and again on 3 Mar 2025. */
const FILM = { id: "movie-871001", name: "E2E Wd Arrival" };
const GONE = { id: "movie-871002", name: "E2E Wd Gone" };
/** Forty to-watch films, so the list scrolls past the rows the sheets open from. */
const FILLER = Array.from({ length: 40 }, (_, i) => ({ id: `movie-8711${String(i).padStart(2, "0")}`, name: `E2E Wd Filler ${String(i + 1).padStart(2, "0")}` }));
const IDS = [SHOW.id, FILM.id, GONE.id, ...FILLER.map((f) => f.id)];
const PEOPLE = ["person-871201", "person-871202", "person-871203"];

async function db<T>(fn: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

const clean = () => db(async (sql) => {
  // Cascades to the seasons, the status rows, the log and the credits.
  await sql`DELETE FROM titles WHERE id = ANY(${IDS}::text[])`;
  await sql`DELETE FROM people WHERE id = ANY(${PEOPLE}::text[])`;
});

async function seed() {
  await clean();
  await db(async (sql) => {
    await sql`INSERT INTO titles (id, tmdb_id, kind, name, release_year, tmdb_status, networks, genres, overview)
      VALUES (${SHOW.id}, 1396, 'tv', ${SHOW.name}, 2008, 'Ended', ARRAY['AMC'], ARRAY['Drama', 'Crime'],
              'A chemistry teacher turns.')`;
    for (const [n, episodes, year] of [[1, 7, 2008], [2, 13, 2009], [3, 13, 2010]]) {
      await sql`INSERT INTO seasons (id, title_id, season_number, episode_count, air_year)
        VALUES (${`${SHOW.id}-s${n}`}, ${SHOW.id}, ${n}, ${episodes}, ${year})`;
    }
    await sql`UPDATE seasons SET overview = 'Walt takes a partner.' WHERE id = ${`${SHOW.id}-s2`}`;
    await sql`INSERT INTO season_status (season_id, status, watched_on, rating) VALUES (${`${SHOW.id}-s1`}, 'watched', '2025-01-10', 4.5)`;
    await sql`INSERT INTO watch_events (season_id, watched_on) VALUES (${`${SHOW.id}-s1`}, '2025-01-10')`;
    await sql`INSERT INTO season_status (season_id, status, started_on) VALUES (${`${SHOW.id}-s2`}, 'watching', '2025-11-02')`;
    await sql`INSERT INTO titles (id, tmdb_id, kind, name, release_year, runtime, studios, genres)
      VALUES (${FILM.id}, 871001, 'movie', ${FILM.name}, 2016, 116, ARRAY['FilmNation'], ARRAY['Science Fiction'])`;
    await sql`INSERT INTO title_status (title_id, kind, status, watched_on) VALUES (${FILM.id}, 'movie', 'watched', '2025-02-01')`;
    const [first] = await sql<{ id: number }[]>`INSERT INTO watch_events (title_id, watched_on) VALUES (${FILM.id}, '2025-02-01') RETURNING id`;
    await sql`INSERT INTO watch_events (title_id, watched_on, rewatch_of) VALUES (${FILM.id}, '2025-03-03', ${first.id})`;
    await sql`INSERT INTO titles (id, tmdb_id, kind, name, deleted_at) VALUES (${GONE.id}, 871002, 'movie', ${GONE.name}, now())`;
    for (const [i, f] of FILLER.entries()) {
      await sql`INSERT INTO titles (id, tmdb_id, kind, name, release_year) VALUES (${f.id}, ${871100 + i}, 'movie', ${f.name}, 2000)`;
    }
    await sql`INSERT INTO people (id, tmdb_id, name) VALUES
      ('person-871201', 871201, 'Vince Gilligan'), ('person-871202', 871202, 'Denis Villeneuve'), ('person-871203', 871203, 'Amy Adams')`;
    await sql`INSERT INTO title_credits (title_id, person_id, role, ordinal) VALUES
      (${SHOW.id}, 'person-871201', 'creator', NULL), (${FILM.id}, 'person-871202', 'director', NULL),
      (${FILM.id}, 'person-871203', 'cast', 1)`;
  });
}

test.beforeEach(seed);
test.afterAll(clean);

const sheet = (page: Page) => page.getByRole("dialog");
const rowLink = (page: Page, name: string) => page.locator(".title-row .row-title").getByRole("link", { name, exact: true });
const row = (page: Page, id: string) => page.locator(`.title-row[data-title-id="${id}"]`);
const toast = (page: Page) => page.locator(".toast");

/** Fails the test on any request the page makes to TMDB's API (its images are not the API, and these fixtures have none). */
function noTmdb(page: Page) {
  const asked: string[] = [];
  void page.route(/api\.themoviedb\.org/, (route) => {
    asked.push(route.request().url());
    return route.abort();
  });
  return asked;
}

/** Open a title's sheet from the list, as a tap does, once its link is live, and wait until it has risen. */
async function openFrom(page: Page, name: string) {
  const link = rowLink(page, name);
  await hydrated(link);
  await link.click();
  await expect(sheet(page).getByRole("heading", { level: 2, name })).toBeVisible();
  await atRest(sheet(page));
}

/** From a show's open sheet, open one of its seasons in place: the link in its Seasons list. */
async function openSeason(page: Page, n = 2) {
  const link = sheet(page).getByRole("link", { name: `Season ${n}`, exact: true });
  await hydrated(link);
  await link.click();
  await expect(sheet(page).getByRole("heading", { level: 2, name: `Season ${n}` })).toBeVisible();
}

const seasonWatches = (id: string) => db((sql) => sql<{ rewatch_of: number | null }[]>`
  SELECT rewatch_of FROM watch_events WHERE season_id = ${id} ORDER BY id`);

test("Back closes the sheet with the list's scroll and focus where they were; it draws the stored rows and asks TMDB nothing (AC-1)", async ({ page }) => {
  const asked = noTmdb(page);
  await page.goto("/watch/list");
  const link = rowLink(page, SHOW.name);
  await hydrated(link);
  // The list is by name, so the fillers follow the film and the show: open one well down it, scrolled into view.
  const far = rowLink(page, FILLER[30].name);
  await far.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(0);
  await hydrated(far);
  await far.click();

  await expect(page).toHaveURL(new RegExp(`/watch/title/${FILLER[30].id}$`));
  const dialog = sheet(page);
  await expect(dialog).toHaveAccessibleName(FILLER[30].name);
  await expect(dialog.getByRole("heading", { level: 2, name: FILLER[30].name })).toBeFocused();
  // The list is still drawn behind it, where it was.
  await expect(row(page, SHOW.id)).toHaveCount(1);
  expect(await page.evaluate(() => window.scrollY)).toBe(before);

  await page.goBack();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/watch\/list$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before);
  await expect(far).toBeFocused();

  // The show's sheet: its seeded seasons and facts, which TMDB doesn't have, drawn from titles and seasons.
  await openFrom(page, SHOW.name);
  await expect(dialog.locator(".title-season .k")).toHaveText(["Season 1", "Season 2", "Season 3"]);
  await expect(dialog.locator(".detail-by")).toHaveText("Created by Vince Gilligan");
  await expect(dialog.locator(".detail-about")).toContainText("A chemistry teacher turns.");
  expect(asked).toEqual([]);
});

test("a direct visit to /watch/tv-1396, and a refresh, render the full page with the same content and no sheet (AC-1)", async ({ page }) => {
  const asked = noTmdb(page);
  for (const visit of ["load", "refresh"] as const) {
    if (visit === "load") await page.goto(`/watch/${SHOW.id}`);
    else await page.reload();
    await expect(page, visit).toHaveURL(new RegExp(`/watch/title/${SHOW.id}$`));
    await expect(page.getByRole("dialog"), visit).toHaveCount(0);
    await expect(page.locator(".rsheet-top"), visit).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: SHOW.name }), visit).toBeVisible();
    await expect(page.locator(".detail:not([aria-busy]) h2.s"), visit)
      .toHaveText(["About", "Details", "Seasons", "Your record", "Watch history"]);
    await expect(page.locator(".title-season"), visit).toHaveCount(3);
  }
  // The same sections as the sheet a list opens.
  await page.goto("/watch/list");
  await openFrom(page, SHOW.name);
  await expect(sheet(page).locator(".detail h3.s")).toHaveText(["About", "Details", "Seasons", "Your record", "Watch history"]);
  expect(asked).toEqual([]);
});

test("a film watched twice lists both watches with their days, the second a rewatch (AC-2)", async ({ page }) => {
  await page.goto("/watch/list");
  await openFrom(page, FILM.name);
  const history = sheet(page).getByRole("list", { name: `Watches of ${FILM.name}` }).getByRole("listitem");
  await expect(history).toHaveText(["First watch · 1 Feb 2025", "Rewatch · 3 Mar 2025"]);
  await expect(history.nth(1)).toHaveAttribute("data-rewatch", "true");
  await expect(history.nth(0)).not.toHaveAttribute("data-rewatch");
  await expect(sheet(page).locator(".detail-by")).toHaveText("Directed by Denis Villeneuve");
  await expect(sheet(page).locator(".detail-place").first()).toHaveText("2016 · FilmNation · 1h 56m");
});

test("a show's three seasons show their statuses; changing one on the sheet shows on the list row once it closes (AC-3)", async ({ page }) => {
  await page.goto("/watch/list");
  await expect(row(page, SHOW.id).locator(".title-progress")).toHaveText("1 of 3 seasons · next S2");
  await openFrom(page, SHOW.name);
  const seasons = sheet(page).locator(".title-season");
  await expect(seasons).toHaveText([
    /Season 1.*7 episodes · 2008 · ✓ watched 10 Jan 2025.*4\.5 \/ 5/,
    /Season 2.*13 episodes · 2009 · ◐ watching since 2 Nov 2025/,
    /Season 3.*13 episodes · 2010 · ○ to watch/,
  ]);

  // S2 watched, from the sheet's own status control (the list's, open).
  const s2 = sheet(page).getByRole("group", { name: `Status of ${SHOW.name} S2` });
  await hydrated(s2.getByRole("button", { name: "Watched", exact: true }));
  await s2.getByRole("button", { name: "Watched", exact: true }).click();
  await expect(toast(page)).toContainText(`${SHOW.name} S2: watched`);
  await expect(seasons.nth(1)).toContainText("✓ watched");
  expect(await db((sql) => sql`SELECT status FROM season_status WHERE season_id = ${`${SHOW.id}-s2`}`)).toEqual([{ status: "watched" }]);

  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/\/watch\/list$/);
  await expect(row(page, SHOW.id).locator(".title-progress")).toHaveText("2 of 3 seasons · next S3");
});

test("a season opens in the show's sheet, in place, and ‹ show, Back and a close each unwind it; it asks TMDB nothing (TASK-192, AC-1, AC-2)", async ({ page }) => {
  const asked = noTmdb(page);
  await page.goto("/watch/list");
  await openFrom(page, SHOW.name);
  const dialog = sheet(page);
  // The sheet is one element: what is drawn in it changes, it does not rise again.
  await dialog.evaluate((el) => { el.setAttribute("data-kept", "yes"); });
  await openSeason(page, 2);
  await expect(page).toHaveURL(new RegExp(`/watch/title/${SHOW.id}/season/2$`));
  await expect(dialog).toHaveAttribute("data-kept", "yes");
  await expect(dialog).toHaveAccessibleName("Season 2");
  await expect(dialog.getByRole("heading", { level: 2, name: "Season 2" })).toBeFocused();
  await expect(dialog.locator(".title-detail")).toHaveCount(0);
  await expect(dialog.locator(".detail-place")).toHaveText("13 episodes · 2009");
  await expect(dialog.locator(".detail-about")).toContainText("Walt takes a partner.");
  // The list is still drawn behind it.
  await expect(row(page, SHOW.id)).toHaveCount(1);

  // *‹ show*: a real link, named for where it goes, in the sheetbar; it is a step back, so the show's sheet is
  // the same entry it was, with focus on the season's row.
  const back = dialog.getByRole("link", { name: `Back to ${SHOW.name}` });
  await expect(back).toHaveAttribute("href", `/watch/title/${SHOW.id}`);
  await expect(back).toHaveText(`‹ ${SHOW.name}`);
  await back.click();
  await expect(page).toHaveURL(new RegExp(`/watch/title/${SHOW.id}$`));
  await expect(dialog.getByRole("heading", { level: 2, name: SHOW.name })).toBeVisible();
  await expect(dialog).toHaveAttribute("data-kept", "yes");
  await expect(dialog.getByRole("link", { name: "Season 2", exact: true })).toBeFocused();
  await expect(dialog.locator(".season-detail")).toHaveCount(0);

  // The browser's Back unwinds one level at a time: season, show, then the list.
  await openSeason(page, 3);
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/watch/title/${SHOW.id}$`));
  await expect(dialog.getByRole("heading", { level: 2, name: SHOW.name })).toBeVisible();
  await page.goBack();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/watch\/list$/);
  await expect(rowLink(page, SHOW.name)).toBeFocused();
  expect(asked).toEqual([]);
});

test("a season arrives at its top, its heading clear of the sheetbar, and ‹ show finds the show scrolled where it was (TASK-192, AC-5)", async ({ page }) => {
  // Next scrolls a new route into view only when its top is out of view, so the old scroll survives a swap when it is
  // small: the window is cut to leave the show's sheet 50px of scroll (ui-verifier found it at 1280 and 412).
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/watch/list");
  await openFrom(page, SHOW.name);
  const dialog = sheet(page);
  const full = await dialog.evaluate((el) => el.scrollHeight);
  await page.setViewportSize({ width: 1280, height: full + 96 - 50 });
  await expect.poll(() => dialog.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeGreaterThan(30);
  const scrolled = await dialog.evaluate((el) => { el.scrollTop = el.scrollHeight; return el.scrollTop; });
  expect(scrolled).toBeGreaterThan(30);
  await openSeason(page, 2);
  const heading = dialog.getByRole("heading", { level: 2, name: "Season 2" });
  await expect(heading).toBeFocused();
  await expect.poll(() => dialog.evaluate((el) => el.scrollTop)).toBe(0);
  const clear = await page.evaluate(() => {
    const top = document.querySelector(".rsheet-top")!.getBoundingClientRect().bottom;
    return document.querySelector("[data-sheet-heading]")!.getBoundingClientRect().top - top;
  });
  expect(clear).toBeGreaterThanOrEqual(0);
  await dialog.getByRole("link", { name: `Back to ${SHOW.name}` }).click();
  await expect(dialog.getByRole("heading", { level: 2, name: SHOW.name })).toBeAttached();
  await expect.poll(() => dialog.evaluate((el) => el.scrollTop)).toBeGreaterThan(30);
});

test("a close from the season, by Esc or its button, closes the whole sheet in one step, and Back does not bring the show back (TASK-192, AC-2)", async ({ page }) => {
  await page.goto("/watch/list");
  for (const how of ["Escape", "Close"] as const) {
    await openFrom(page, SHOW.name);
    await openSeason(page, 2);
    if (how === "Escape") await page.keyboard.press("Escape");
    else await sheet(page).getByRole("button", { name: "Close", exact: true }).click();
    await expect(sheet(page), how).toBeHidden();
    await expect(page, how).toHaveURL(/\/watch\/list$/);
    await expect(rowLink(page, SHOW.name), how).toBeFocused();
  }
  // A season opened, ‹ show pressed, then closed from the show: the same one step.
  await openFrom(page, SHOW.name);
  await openSeason(page, 2);
  await sheet(page).getByRole("link", { name: `Back to ${SHOW.name}` }).click();
  await expect(sheet(page).getByRole("heading", { level: 2, name: SHOW.name })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/\/watch\/list$/);
  // Only the list is behind it: the entries the sheet pushed were all taken.
  await page.goBack();
  await expect(page).not.toHaveURL(/\/watch\/title\//);
});

test("after a browser Forward to the season, a close is still one step to the list, and ‹ show a step back (D-285)", ONCE, async ({ page }) => {
  await page.goto("/watch/list");
  const show = new RegExp(`/watch/title/${SHOW.id}$`);
  const season = new RegExp(`/watch/title/${SHOW.id}/season/2$`);
  const seasonHeading = sheet(page).getByRole("heading", { level: 2, name: "Season 2" });
  await openFrom(page, SHOW.name);
  await openSeason(page, 2);
  // Marked on the season, so the page refreshes: Next rewrites the entry, and the sheet's count must outlive it.
  const status = sheet(page).getByRole("button", { name: "Watched", exact: true });
  await hydrated(status);
  // The mark goes when Next rewrites the entry. A Back before the sheet has put its count back finds none (TASK-364).
  await page.evaluate(() => history.replaceState({ ...history.state, beforeRefresh: true }, ""));
  await status.click();
  await expect(toast(page)).toContainText("watched");
  await expect.poll(() => page.evaluate(() => [history.state.beforeRefresh, history.state.routeSheetDepth])).toEqual([undefined, 1]);
  const back = async () => {
    await page.goBack();
    await expect(page).toHaveURL(show);
    await expect(sheet(page).getByRole("heading", { level: 2, name: SHOW.name })).toBeVisible();
  };
  const forward = async () => {
    await page.goForward();
    await expect(page).toHaveURL(season);
    await expect(seasonHeading).toBeVisible();
  };
  await back();
  await forward();

  // ‹ show is the show's own entry again: the season is still ahead of it.
  await sheet(page).getByRole("link", { name: `Back to ${SHOW.name}` }).click();
  await expect(page).toHaveURL(show);
  await forward();

  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/\/watch\/list$/);
  await expect(rowLink(page, SHOW.name)).toBeFocused();
});

test("/watch/tv-1396/season/2 renders the full page, and a season the show doesn't have, or a film's, is not found (TASK-192, AC-3)", async ({ page }) => {
  const asked = noTmdb(page);
  for (const visit of ["load", "refresh"] as const) {
    if (visit === "load") await page.goto(`/watch/${SHOW.id}/season/2`);
    else await page.reload();
    await expect(page, visit).toHaveURL(new RegExp(`/watch/title/${SHOW.id}/season/2$`));
    await expect(page.getByRole("dialog"), visit).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: "Season 2" }), visit).toBeVisible();
    await expect(page.locator(".detail:not([aria-busy]) h2.s"), visit).toHaveText(["About", "Your record", "Watch history"]);
    await expect(page.locator(".detail-place"), visit).toHaveText("13 episodes · 2009");
  }
  // On the page, ‹ show is the first line and goes to the show's page: a plain link, never a sheet over this one.
  const back = page.getByRole("link", { name: `Back to ${SHOW.name}` });
  await back.click();
  await expect(page).toHaveURL(new RegExp(`/watch/title/${SHOW.id}$`));
  await expect(page.getByRole("heading", { level: 1, name: SHOW.name })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(asked).toEqual([]);
  for (const path of [
    `/watch/title/${SHOW.id}/season/9`, `/watch/title/${SHOW.id}/season/0`, `/watch/title/${SHOW.id}/season/x`,
    `/watch/${SHOW.id}/season/9`, `/watch/${SHOW.id}/season/02`, `/watch/title/${FILM.id}/season/1`,
    `/watch/${FILM.id}/season/1`, `/watch/title/${GONE.id}/season/1`,
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" }), path).toBeVisible();
    await expect(page.locator(".detail"), path).toHaveCount(0);
  }
});

test("marking the season watched appends one watch_events row and the show's sheet moves on; a pressed Watched sends nothing, again logs a rewatch (TASK-192, AC-4)", async ({ page }) => {
  const posts: unknown[] = [];
  page.on("request", (r) => { if (r.url().endsWith("/api/watch/status") && r.method() === "POST") posts.push(r.postDataJSON()); });
  expect(await seasonWatches(`${SHOW.id}-s2`)).toEqual([]);
  await page.goto("/watch/list");
  await openFrom(page, SHOW.name);
  await expect(sheet(page).locator(".title-progress")).toHaveText("1 of 3 seasons · next S2");
  await openSeason(page, 2);
  const dialog = sheet(page);
  const mark = dialog.getByRole("button", { name: "Mark season 2 watched", exact: true });
  await hydrated(mark);
  await expect(dialog.getByRole("group", { name: `Status of ${SHOW.name} season 2` }).getByRole("button", { name: "Watching" }))
    .toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByRole("list", { name: `Watches of ${SHOW.name} season 2` }).getByRole("listitem")).toHaveText([/^Watching · since 2 Nov/]);
  await mark.click();
  await expect(toast(page)).toContainText(`${SHOW.name} S2: watched`);
  // One row, the season's, and the status row says watched (today, by the server).
  expect(await seasonWatches(`${SHOW.id}-s2`)).toEqual([{ rewatch_of: null }]);
  expect(await db((sql) => sql`SELECT status FROM season_status WHERE season_id = ${`${SHOW.id}-s2`}`)).toEqual([{ status: "watched" }]);
  await expect(dialog.getByRole("button", { name: "Mark season 2 watched again", exact: true })).toBeVisible();
  await expect(dialog.getByRole("list", { name: `Watches of ${SHOW.name} season 2` }).getByRole("listitem")).toHaveText([/^First watch · /]);

  // A second tap, on the pressed Watched, once the first write is done (a write under way ignores every tap).
  const pressed = dialog.getByRole("group", { name: `Status of ${SHOW.name} season 2` }).getByRole("button", { name: "Watched", exact: true });
  await expect(pressed).toHaveAttribute("aria-pressed", "true");
  await expect(pressed).not.toHaveAttribute("aria-disabled");
  await pressed.click();

  // Back on the show's sheet, its progress and its row have moved on.
  await dialog.getByRole("link", { name: `Back to ${SHOW.name}` }).click();
  await expect(dialog.getByRole("heading", { level: 2, name: SHOW.name })).toBeVisible();
  await expect(dialog.locator(".title-progress")).toHaveText("2 of 3 seasons · next S3");
  await expect(dialog.locator(".title-season").nth(1)).toContainText("✓ watched");

  // Again, from the season's sheet: a second row, a rewatch of the first.
  await openSeason(page, 2);
  const again = dialog.getByRole("button", { name: "Mark season 2 watched again", exact: true });
  await hydrated(again);
  // By keyboard: at 1280px the first mark's toast lies over the button, and a click waits out its 8 seconds.
  await again.press("Enter");
  await expect(toast(page)).toContainText(`${SHOW.name} S2: watched again`);
  const rows = await seasonWatches(`${SHOW.id}-s2`);
  expect(rows).toHaveLength(2);
  expect(rows[0].rewatch_of).toBeNull();
  expect(rows[1].rewatch_of).not.toBeNull();
  // The server ignores a repeated mark, so the log alone can't show the second tap was held back: what was sent does.
  const season = { seasonId: `${SHOW.id}-s2`, status: "watched" };
  expect(posts).toEqual([season, { ...season, rewatch: true }]);
  await expect(dialog.getByRole("list", { name: `Watches of ${SHOW.name} season 2` }).getByRole("listitem"))
    .toHaveText([/^First watch · /, /^Rewatch · /]);

  // A status and a rating are the season's too; its rating shows on the show's row.
  await dialog.getByRole("button", { name: "To watch", exact: true }).click();
  await expect.poll(async () => (await db((sql) => sql`SELECT status FROM season_status WHERE season_id = ${`${SHOW.id}-s2`}`))[0]?.status).toBe("to_watch");
  await dialog.getByRole("combobox", { name: `Rating for ${SHOW.name} S2` }).selectOption("3.5");
  await expect.poll(async () => (await db((sql) => sql`SELECT rating FROM season_status WHERE season_id = ${`${SHOW.id}-s2`}`))[0]?.rating).toBe(3.5);
  await dialog.getByRole("link", { name: `Back to ${SHOW.name}` }).click();
  await expect(dialog.locator(".title-season").nth(1)).toContainText("3.5 / 5");
});

test("a missing or removed title renders the not-found page, at either address (AC-4)", async ({ page }) => {
  for (const path of [`/watch/title/movie-871999`, `/watch/title/${GONE.id}`, `/watch/${GONE.id}`, "/watch/not-a-title"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" }), path).toBeVisible();
    await expect(page.locator(".detail"), path).toHaveCount(0);
  }
});

test("/watch/add, beside the sheet's route, is never caught by it (D-157; Search's Open link is watch-add.spec.ts's)", async ({ page }) => {
  await page.goto("/watch/list");
  const add = page.locator('a[href="/watch/add"]:visible').first();
  await hydrated(add);
  await add.click();
  await expect(page).toHaveURL(/\/watch\/add$/);
  await expect(page.getByRole("searchbox").or(page.getByRole("textbox")).first()).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("the floor at every width, light and dark: focus in and back, Esc, named controls at size, axe, contrast, nothing --danger, screenshots (AC-5)", ONCE, async ({ page }, info) => {
  // Six widths in two themes, each the sheet, the film's sheet and the page: past the default 30s.
  test.setTimeout(180_000);
  for (const [width, height] of VIEWPORTS) {
    // axe and the contrast walk at a phone, a tablet and a desktop, as the list's floor test does; the rest every time.
    const full = width === 360 || width === 768 || width === 1280;
    for (const colorScheme of ["light", "dark"] as const) {
      const at = `${width}px ${colorScheme}`;
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme });
      await page.goto("/watch/list");
      await openFrom(page, SHOW.name);
      const dialog = sheet(page);
      await expect(dialog.getByRole("heading", { level: 2, name: SHOW.name }), at).toBeFocused();
      expect(await page.locator("main").evaluate((el) => Boolean(el.closest("[inert]"))), at).toBe(true);
      const box = (await dialog.boundingBox())!;
      if (width < 1024) {
        // A bottom sheet on the floor; a tablet's centred and at most 640px (D-33).
        expect(Math.round(box.y + box.height), at).toBe(height);
        expect(box.width, at).toBeLessThanOrEqual(640);
        await expect(dialog.getByRole("button", { name: "Dismiss show" }), at).toBeVisible();
      } else {
        expect(box.y + box.height, at).toBeLessThan(height);
      }
      // Every control a real, named button, select, input or link, 44px on a phone and never under 24px.
      const min = width < 768 ? 44 : 24;
      const close = (await dialog.getByRole("button", { name: "Close", exact: true }).boundingBox())!;
      expect(Math.min(close.width, close.height), `close ${at}`).toBeGreaterThanOrEqual(44);
      for (const c of await dialog.locator(".detail button:visible, .detail select:visible, .detail input:visible, .title-season a:visible").all()) {
        const b = (await c.boundingBox())!;
        expect(b.height, `${await c.evaluate((el) => el.outerHTML.slice(0, 80))} ${at}`).toBeGreaterThanOrEqual(min);
      }
      await expectNoHorizontalScroll(page);
      if (full) {
        await expectNoAxeViolations(page, AXE, '[role="dialog"]');
        expect(await contrastFailures(page), at).toEqual([]);
      }
      await expectNoDanger(page);
      await screenshot(page, info, `watch-sheet-${width}-${colorScheme}`);
      // Esc closes it and puts focus back on the row link that opened it.
      await page.keyboard.press("Escape");
      await expect(dialog, at).toBeHidden();
      await expect(rowLink(page, SHOW.name), at).toBeFocused();

      // The film's sheet, then the full page at the same width and theme.
      await openFrom(page, FILM.name);
      await screenshot(page, info, `watch-film-sheet-${width}-${colorScheme}`);
      await sheet(page).getByRole("button", { name: "Close", exact: true }).click();
      await expect(rowLink(page, FILM.name), at).toBeFocused();
      await page.goto(`/watch/title/${SHOW.id}`);
      await expect(page.locator(".detail:not([aria-busy]) .detail-title"), at).toBeVisible();
      await expectNoHorizontalScroll(page);
      if (full) {
        await expectNoAxeViolations(page, AXE);
        expect(await contrastFailures(page), `page ${at}`).toEqual([]);
      }
      await expectNoDanger(page);
      await screenshot(page, info, `watch-page-${width}-${colorScheme}`);
    }
  }
});

test("reduced motion opens and closes the sheet with no movement at all (AC-5, UX-N01)", { tag: "@at-w390-reduced-motion" }, async ({ page }) => {
  await page.goto("/watch/list");
  const link = rowLink(page, FILM.name);
  await hydrated(link);
  await link.click();
  await expect(sheet(page)).toBeVisible();
  const motion = await page.evaluate(() => ({
    running: [...document.querySelectorAll(".rsheet-host, .rsheet-host *")].flatMap((el) => el.getAnimations()).length,
    transform: getComputedStyle(document.querySelector(".rsheet")!).transform,
  }));
  expect(motion).toEqual({ running: 0, transform: "none" });
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
});

test("the loading and error states: the title's geometry in --sunk, and a neutral line with Try again, never red (AC-5)", ONCE, async ({ page }, info) => {
  for (const [width, height] of [[360, 780], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    // The page's states, where its <main> is.
    for (const [state, markup] of [
      ["loading", renderToStaticMarkup(createElement(TitlePageLoading))],
      ["error", renderToStaticMarkup(TitlePageError({ error: new Error("boom"), retry: () => {} }))],
    ] as const) {
      await page.goto(`/watch/title/${FILM.id}`);
      await expect(page.locator(".detail:not([aria-busy]) .detail-title")).toBeVisible();
      const loadedCover = (await page.locator(".detail-cover").boundingBox())!;
      // After hydration: a swap before it is a mismatch, and React draws its own tree back over it.
      await hydrated(page.locator(".detail .status-toggle").first());
      await page.evaluate((m) => { document.querySelector("main")!.outerHTML = m; }, markup);
      if (state === "loading") {
        await expect(page.locator("main[aria-busy=true] .detail[aria-busy=true]")).toBeVisible();
        const skCover = (await page.locator(".detail-cover").boundingBox())!;
        expect(Math.abs(skCover.width - loadedCover.width)).toBeLessThanOrEqual(1);
      } else {
        await expect(page.locator("main").getByRole("alert")).toHaveText("× Couldn't load this title.");
        await expect(page.getByRole("button", { name: "Try again", exact: true })).toBeVisible();
        await expectNoAxeViolations(page, AXE);
        expect(await contrastFailures(page), `${width}px`).toEqual([]);
      }
      await expectNoDanger(page);
      await screenshot(page, info, `watch-page-${state}-${width}`);
    }
    // The sheet's, in its body.
    for (const [state, markup] of [
      ["loading", renderToStaticMarkup(createElement(TitleSheetLoading))],
      ["error", renderToStaticMarkup(TitleSheetError({ error: new Error("boom"), retry: () => {} }))],
    ] as const) {
      await page.goto("/watch/list");
      await openFrom(page, FILM.name);
      await page.evaluate((m) => { document.querySelector(".rsheet-body")!.innerHTML = m; }, markup);
      if (state === "loading") await expect(sheet(page).locator(".detail[aria-busy=true]")).toBeVisible();
      else await expect(sheet(page).getByRole("alert")).toHaveText("× Couldn't load this title.");
      await expectNoDanger(page);
      await screenshot(page, info, `watch-sheet-${state}-${width}`);
    }
  }
});

test("the season sheet's floor at every width, light and dark: focus in and back, Esc, a named ‹ link, controls at size, axe, contrast, nothing --danger, screenshots (TASK-192, AC-5)", ONCE, async ({ page }, info) => {
  test.setTimeout(240_000);
  for (const [width, height] of VIEWPORTS) {
    const full = width === 360 || width === 768 || width === 1280;
    for (const colorScheme of ["light", "dark"] as const) {
      const at = `${width}px ${colorScheme}`;
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme });
      await page.goto("/watch/list");
      await openFrom(page, SHOW.name);
      await openSeason(page, 2);
      const dialog = sheet(page);
      await expect(dialog, at).toHaveAccessibleName("Season 2");
      await expect(dialog.getByRole("heading", { level: 2, name: "Season 2" }), at).toBeFocused();
      expect(await page.locator("main").evaluate((el) => Boolean(el.closest("[inert]"))), at).toBe(true);
      // Every control a real, named button, select, input or link, 44px on a phone and never under 24px.
      const min = width < 768 ? 44 : 24;
      for (const c of await dialog.locator(".rsheet-bar-slot a:visible, .detail button:visible, .detail select:visible").all()) {
        const b = (await c.boundingBox())!;
        expect(b.height, `${await c.evaluate((el) => el.outerHTML.slice(0, 90))} ${at}`).toBeGreaterThanOrEqual(min);
      }
      const back = (await dialog.getByRole("link", { name: `Back to ${SHOW.name}` }).boundingBox())!;
      expect(Math.min(back.width, back.height), `back ${at}`).toBeGreaterThanOrEqual(min);
      const close = (await dialog.getByRole("button", { name: "Close", exact: true }).boundingBox())!;
      expect(Math.min(close.width, close.height), `close ${at}`).toBeGreaterThanOrEqual(44);
      // The one verb is at the foot of the sheet, inside it, and the page behind is as wide as ever.
      const foot = (await dialog.getByRole("button", { name: "Mark season 2 watched", exact: true }).boundingBox())!;
      const box = (await dialog.boundingBox())!;
      expect(foot.y + foot.height, `footer ${at}`).toBeLessThanOrEqual(box.y + box.height + 1);
      await expectNoHorizontalScroll(page);
      if (full) {
        await expectNoAxeViolations(page, AXE, '[role="dialog"]');
        expect(await contrastFailures(page), at).toEqual([]);
      }
      await expectNoDanger(page);
      await screenshot(page, info, `watch-season-sheet-${width}-${colorScheme}`);
      // ‹ show, then the show's sheet, then Esc puts focus on the row link that opened it all.
      await dialog.getByRole("link", { name: `Back to ${SHOW.name}` }).click();
      await expect(dialog.getByRole("link", { name: "Season 2", exact: true }), at).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog, at).toBeHidden();
      await expect(rowLink(page, SHOW.name), at).toBeFocused();

      // The season's full page at the same width and theme.
      await page.goto(`/watch/title/${SHOW.id}/season/2`);
      await expect(page.locator(".detail:not([aria-busy]) .detail-title"), at).toBeVisible();
      await expectNoHorizontalScroll(page);
      if (full) {
        await expectNoAxeViolations(page, AXE);
        expect(await contrastFailures(page), `page ${at}`).toEqual([]);
      }
      await expectNoDanger(page);
      await screenshot(page, info, `watch-season-page-${width}-${colorScheme}`);
    }
  }
});

test("the season's loading state: its geometry in --sunk, in the page and in the show's sheet, never red (TASK-192, AC-5)", ONCE, async ({ page }, info) => {
  for (const [width, height] of [[360, 780], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(`/watch/title/${SHOW.id}/season/2`);
    await expect(page.locator(".detail:not([aria-busy]) .detail-title")).toBeVisible();
    const loaded = (await page.locator(".detail-title").boundingBox())!;
    await hydrated(page.getByRole("button", { name: "Mark season 2 watched", exact: true }));
    await page.evaluate((m) => { document.querySelector("main")!.outerHTML = m; }, renderToStaticMarkup(createElement(SeasonPageLoading)));
    await expect(page.locator("main[aria-busy=true] .detail[aria-busy=true]")).toBeVisible();
    // The same place for the heading, to the line.
    const skeleton = (await page.locator(".detail-title").boundingBox())!;
    expect(Math.abs(skeleton.x - loaded.x)).toBeLessThanOrEqual(1);
    await expectNoDanger(page);
    await screenshot(page, info, `watch-season-page-loading-${width}`);

    await page.goto("/watch/list");
    await openFrom(page, SHOW.name);
    await openSeason(page, 2);
    await page.evaluate((m) => { document.querySelector(".rsheet-body")!.innerHTML = m; }, renderToStaticMarkup(createElement(SeasonSheetLoading)));
    await expect(sheet(page).locator(".detail[aria-busy=true]")).toBeVisible();
    await expectNoDanger(page);
    await screenshot(page, info, `watch-season-sheet-loading-${width}`);
  }
});
