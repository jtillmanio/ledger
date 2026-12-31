// @area: watch
// Task 8.10 (TASK-206, F-54; frame B31 in design/MR-B2-Watch-screens-2.dc.html): a person's page in a real browser, on
// the TEST database. A person credited as director on two listed films and as cast on one show renders three rows
// under two roles, the director's `1 / 2` in mono with each film's status; a name on a film's sheet opens the page;
// opening it asks nothing of TMDB, and *Find their other work* makes one request (the roadmap's Check, AC-1, AC-2).
// The e2e server has no TMDB key, so that request and the add it offers are answered here by page.route, with the
// shapes the routes answer (test/person.test.ts proves the routes against a stubbed TMDB and the test database,
// the add landing under its role included); the add's stand-in writes the rows the real add would, so the page's
// refresh is real (AC-3). *Add these to a shelf…* writes real rows (AC-4), and the floor at every ui.viewports
// width, light and dark (AC-5). Each test sets its own widths and themes, so each runs once, at w390-light.
import { expect, test, type Page, type Route, type TestInfo } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { testSql, type TestSql } from "../db";
import { contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot } from "./helpers";

const ONCE = { tag: "@at-w390-light" };
const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-valid-attr-value",
  "aria-hidden-focus", "landmark-unique", "duplicate-id-aria", "target-size", "heading-order", "list", "listitem",
];
/** ui.viewports in .claude/kit.json. */
const VIEWPORTS = [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]] as const;

// Fixtures, not the frame's data (D-7).
const PERSON = { id: "person-873100", tmdbId: 873100, name: "Ledger Test Director" };
const ARRIVAL = { id: "movie-873101", name: "Arrival E2E", year: 2016 };
const DUNE = { id: "movie-873102", name: "Dune E2E", year: 2021 };
const SHOW = { id: "tv-873103", name: "Cameo Show E2E", year: 2019 };
/** Their other work: a film the watchlist lacks, which the add's stand-in writes. */
const OTHER = { id: "movie-873104", tmdbId: 873104, name: "Enemy E2E", year: 2013 };
const TITLES = [ARRIVAL.id, DUNE.id, SHOW.id, OTHER.id];
const SHELF = "E2E Person Shelf";
const OTHER_API = `**/api/watch/person/${PERSON.id}`;
const ADD_API = "**/api/watch/titles";

async function db<T>(fn: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

const clean = () => db(async (sql) => {
  await sql`DELETE FROM shelves WHERE user_id = ${E2E_USER} AND kind = 'titles' AND name = ${SHELF}`;
  await sql`DELETE FROM titles WHERE id = ANY(${TITLES}::text[])`;
  await sql`DELETE FROM people WHERE id = ${PERSON.id}`;
});

async function seed() {
  await clean();
  await db(async (sql) => {
    await sql`INSERT INTO titles (id, tmdb_id, kind, name, release_year) VALUES
      (${ARRIVAL.id}, 873101, 'movie', ${ARRIVAL.name}, ${ARRIVAL.year}),
      (${DUNE.id}, 873102, 'movie', ${DUNE.name}, ${DUNE.year}),
      (${SHOW.id}, 873103, 'tv', ${SHOW.name}, ${SHOW.year})`;
    await sql`INSERT INTO seasons (id, title_id, season_number) VALUES (${`${SHOW.id}-s1`}, ${SHOW.id}, 1)`;
    await sql`INSERT INTO title_status (title_id, kind, status, watched_on) VALUES
      (${ARRIVAL.id}, 'movie', 'watched', '2025-02-01'), (${DUNE.id}, 'movie', 'to_watch', NULL)`;
    await sql`INSERT INTO people (id, tmdb_id, name) VALUES (${PERSON.id}, ${PERSON.tmdbId}, ${PERSON.name})`;
    await sql`INSERT INTO title_credits (title_id, person_id, role, ordinal) VALUES
      (${ARRIVAL.id}, ${PERSON.id}, 'director', NULL), (${DUNE.id}, ${PERSON.id}, 'director', NULL),
      (${SHOW.id}, ${PERSON.id}, 'cast', 3)`;
  });
}

test.beforeEach(seed);
test.afterAll(clean);

const href = `/watch/person/${PERSON.id}`;
const group = (page: Page, heading: string) =>
  page.locator("section.person-role").filter({ has: page.getByRole("heading", { level: 2, name: heading, exact: true }) });
const toast = (page: Page) => page.locator(".toast");
const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

/** Counts the page's requests for their other work, and any to TMDB's API itself. */
function watchRequests(page: Page) {
  const asked = { other: 0, tmdb: 0 };
  page.on("request", (r) => {
    if (r.url().includes(`/api/watch/person/${PERSON.id}`)) asked.other++;
    if (/api\.themoviedb\.org/.test(r.url())) asked.tmdb++;
  });
  return asked;
}

/** Their other work, answered as the route answers it: the one film the watchlist lacks. */
const otherWork = (route: Route) => json(route, 200, {
  status: "ok", imageBase: "https://image.tmdb.org/t/p/",
  results: [{ id: OTHER.id, role: "director", kind: "movie", tmdbId: OTHER.tmdbId, name: OTHER.name, year: OTHER.year, posterPath: null }],
});

test("three rows under two roles, the director's 1 / 2 in mono with each status, and opening it asks nothing (the Check, AC-1, AC-2)", ONCE, async ({ page }) => {
  const asked = watchRequests(page);
  await page.goto(href);
  await expect(page.getByRole("heading", { level: 1, name: PERSON.name })).toBeVisible();
  await expect(page.locator(".person-lede")).toHaveText("In your watchlist as a director and cast.");
  await expect(page.locator(".person-row")).toHaveCount(3);
  await expect(page.locator("section.person-role h2")).toHaveText(["Director", "Cast"]);

  const director = group(page, "Director");
  await expect(director.locator(".person-row .rt")).toHaveText([DUNE.name, ARRIVAL.name]);
  await expect(director.locator(".person-row .bdg")).toHaveText(["to watch", "✓watched"]);
  const count = director.locator(".person-count");
  await expect(count).toHaveText("1 / 2 watched");
  expect(await count.evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/Mono/);
  await expect(group(page, "Cast").locator(".person-row .rt")).toHaveText([SHOW.name]);
  await expect(page.locator(".person-figure")).toHaveText("1 / 3");

  await hydrated(page.getByRole("button", { name: "Find their other work" }));
  expect(asked).toEqual({ other: 0, tmdb: 0 });
});

test("a name on a film's sheet opens the person page, and the list row's name links there too (the Check, AC-1)", ONCE, async ({ page }) => {
  await page.goto("/watch/list");
  const row = page.locator(`.title-row[data-title-id="${DUNE.id}"]`);
  await expect(row.getByRole("link", { name: PERSON.name })).toHaveAttribute("href", href);
  const title = row.locator(".row-title").getByRole("link", { name: DUNE.name, exact: true });
  await hydrated(title);
  await title.click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("heading", { level: 2, name: DUNE.name })).toBeVisible();
  const name = sheet.locator(".detail-by").getByRole("link", { name: PERSON.name });
  const box = await name.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(24);
  await name.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.getByRole("heading", { level: 1, name: PERSON.name })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("Find their other work makes one request; each result has Add, and an add puts it on the page under its role, Undo takes it off (the Check, AC-1, AC-3)", ONCE, async ({ page }) => {
  const asked = watchRequests(page);
  await page.route(OTHER_API, otherWork);
  // The add's stand-in: the rows TASK-184's add writes for this film (test/person.test.ts runs the real one).
  await page.route(ADD_API, async (route) => {
    if (route.request().method() === "POST") {
      expect(JSON.parse(route.request().postData() ?? "{}")).toEqual({ kind: "movie", tmdbId: OTHER.tmdbId });
      await db(async (sql) => {
        await sql`INSERT INTO titles (id, tmdb_id, kind, name, release_year) VALUES (${OTHER.id}, ${OTHER.tmdbId}, 'movie', ${OTHER.name}, ${OTHER.year})`;
        await sql`INSERT INTO title_status (title_id, kind, status) VALUES (${OTHER.id}, 'movie', 'to_watch')`;
        await sql`INSERT INTO title_credits (title_id, person_id, role) VALUES (${OTHER.id}, ${PERSON.id}, 'director')`;
      });
      return json(route, 200, { ok: true, titleId: OTHER.id, kind: "movie", name: OTHER.name, created: true, status: "to_watch", change: { stand: "in" } });
    }
    await db((sql) => sql`DELETE FROM titles WHERE id = ${OTHER.id}`);
    return json(route, 200, { ok: true });
  });

  await page.goto(href);
  const find = page.getByRole("button", { name: "Find their other work" });
  await hydrated(find);
  expect(asked.other).toBe(0);
  await find.click();
  const results = page.locator(".person-other .results");
  await expect(results.getByRole("button", { name: `Add ${OTHER.name} (${OTHER.year})` })).toBeVisible();
  expect(asked).toEqual({ other: 1, tmdb: 0 });

  await results.getByRole("button", { name: `Add ${OTHER.name} (${OTHER.year})` }).click();
  await expect(toast(page)).toContainText(`${OTHER.name} added`);
  await expect(group(page, "Director").locator(".person-row .rt")).toHaveText([DUNE.name, ARRIVAL.name, OTHER.name]);
  await expect(group(page, "Director").locator(".person-count")).toHaveText("1 / 3 watched");
  await expect(page.locator(".person-other")).toContainText("is in your watchlist");

  await toast(page).getByRole("button", { name: /Undo/ }).click();
  await expect(group(page, "Director").locator(".person-row .rt")).toHaveText([DUNE.name, ARRIVAL.name]);
  await expect(results.getByRole("button", { name: `Add ${OTHER.name} (${OTHER.year})` })).toBeVisible();
  expect(asked.other).toBe(1);
});

test("Add these to a shelf… copies the page onto a new title shelf in page order, and Undo takes it back (AC-4)", ONCE, async ({ page }) => {
  await page.goto(href);
  const button = page.getByRole("button", { name: "Add these 3 to a shelf…" });
  await hydrated(button);
  await button.click();
  const sheet = page.getByRole("dialog", { name: "Add 3 titles to a shelf" });
  await sheet.getByRole("radio", { name: "New shelf…" }).check();
  await sheet.getByRole("textbox", { name: "Shelf name" }).fill(SHELF);
  await sheet.getByRole("button", { name: `Add 3 to ${SHELF}` }).click();
  await expect(toast(page)).toContainText(`Added 3 titles to ${SHELF}`);
  const onShelf = () => db(async (sql) => (await sql<{ title_id: string }[]>`
    SELECT st.title_id FROM shelf_titles st JOIN shelves s ON s.id = st.shelf_id
    WHERE s.user_id = ${E2E_USER} AND s.name = ${SHELF} AND s.deleted_at IS NULL ORDER BY st.ordinal`).map((r) => r.title_id));
  await expect.poll(onShelf).toEqual([DUNE.id, ARRIVAL.id, SHOW.id]);
  await toast(page).getByRole("button", { name: /Undo/ }).click();
  await expect.poll(onShelf).toEqual([]);
});

// 6.106 (TASK-418): with the keyboard, the search and each add hand focus on, and Undo gives it back.

/** Two films they made that the watchlist lacks, the first credited in two roles. */
const SECOND = { id: "movie-873105", tmdbId: 873105, name: "Sicario E2E", year: 2015 };
const found = (r: typeof OTHER, role: string) =>
  ({ id: r.id, role, kind: "movie", tmdbId: r.tmdbId, name: r.name, year: r.year, posterPath: null });
const addOf = (page: Page, r: typeof OTHER, nth = 0) =>
  page.locator(".person-other").getByRole("button", { name: `Add ${r.name} (${r.year})` }).nth(nth);
const otherHeading = (page: Page) => page.getByRole("heading", { level: 2, name: "Their other work" });

async function find(page: Page, results: unknown[]) {
  await page.route(OTHER_API, (route) => json(route, 200, { status: "ok", imageBase: "https://image.tmdb.org/t/p/", results }));
  await page.goto(href);
  const button = page.getByRole("button", { name: "Find their other work" });
  await hydrated(button);
  await button.focus();
  await page.keyboard.press("Enter");
}

test("Find their other work hands focus to the first Add; each add to the next title's, then the heading; Undo returns it (6.106, AC-1)", ONCE, async ({ page }) => {
  await page.route(ADD_API, (route) => json(route, 200, route.request().method() === "POST"
    ? { ok: true, name: JSON.parse(route.request().postData()!).tmdbId === OTHER.tmdbId ? OTHER.name : SECOND.name, change: { stub: true } }
    : { ok: true }));
  // Enemy is listed twice, so both its rows leave at once.
  await find(page, [found(OTHER, "director"), found(SECOND, "director"), found(OTHER, "cast")]);
  await expect(addOf(page, OTHER)).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(addOf(page, OTHER)).toHaveCount(0);
  await expect(addOf(page, SECOND)).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(addOf(page, OTHER)).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(addOf(page, SECOND)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".person-other .results")).toHaveCount(0);
  await expect(otherHeading(page)).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(addOf(page, SECOND)).toBeFocused();
});

test("a search that finds nothing hands focus to the heading (6.106, AC-1)", ONCE, async ({ page }) => {
  await find(page, []);
  await expect(page.locator(".person-other")).toContainText("is in your watchlist");
  await expect(otherHeading(page)).toBeFocused();
});

test("a refused add leaves focus on the button pressed (6.106, AC-3)", ONCE, async ({ page }) => {
  await page.route(ADD_API, (route) => route.abort());
  await find(page, [found(OTHER, "director"), found(SECOND, "director")]);
  await expect(addOf(page, OTHER)).toBeFocused();
  await addOf(page, SECOND).focus();
  await page.keyboard.press("Enter");
  await expect(toast(page)).toContainText(`Couldn't add ${SECOND.name}. Nothing was added.`);
  await expect(addOf(page, SECOND)).toBeFocused();
});

/** A screenshot in each theme: a test tagged `@at-` gets no second theme from `screenshot`, so the dark one is here. */
async function shots(page: Page, info: TestInfo, name: string) {
  await screenshot(page, info, name);
  await page.emulateMedia({ colorScheme: "dark" });
  await screenshot(page, info, `${name}.dark`);
  await page.emulateMedia({ colorScheme: "light" });
}

test("the person page meets the floor at every width, light and dark: their other work's pending and error drawn; every link and Add real, named and ≥ 24px; axe and contrast clean (AC-5)", ONCE, async ({ page }, info) => {
  const floor = async (where: string, width: number) => {
    await expectNoHorizontalScroll(page);
    const small = await page.locator("main").evaluateAll((roots) => roots.flatMap((root) =>
      [...root.querySelectorAll("a[href], button")].filter((el) => {
        const r = el.getBoundingClientRect();
        return (r.width > 0 || r.height > 0) && (r.width < 24 || r.height < 24);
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

  // Their other work answers: held (pending) until released, then an error, then results.
  let release: () => void = () => {};
  let mode: "hold" | "error" | "ok" = "hold";
  await page.route(OTHER_API, async (route) => {
    if (mode === "hold") await new Promise<void>((r) => { release = r; });
    if (mode === "error") return json(route, 502, { status: "error", reason: "failed" });
    return otherWork(route);
  });

  for (const [width, height] of VIEWPORTS) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(href);
    const find = page.getByRole("button", { name: "Find their other work" });
    await hydrated(find);
    await floor("the page", width);
    await shots(page, info, `person-${width}`);

    if (width === 360 || width === 1280) {
      mode = "hold";
      await find.click();
      const busy = page.getByRole("button", { name: "Looking them up…" });
      await expect(busy).toHaveAttribute("aria-disabled", "true");
      await floor("pending", width);
      await screenshot(page, info, `person-pending-${width}`);
      mode = "error";
      release();
      await expect(page.locator(".person-other .neutral-error")).toHaveText("Couldn't reach TMDB. Nothing was looked up.");
      await floor("error", width);
      await screenshot(page, info, `person-error-${width}`);
      mode = "ok";
      await page.getByRole("button", { name: "Try again" }).click();
      await expect(page.getByRole("button", { name: `Add ${OTHER.name} (${OTHER.year})` })).toBeVisible();
      await floor("results", width);
      await shots(page, info, `person-results-${width}`);
    }
  }
});
