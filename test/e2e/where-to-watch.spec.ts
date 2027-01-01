// @area: watch
// Task 8.9, part 3 of 3 (TASK-205, F-54; D-74, MR-Q22; frames B1, B20 and B22): where to watch in a real
// browser, on the TEST database. A snapshot checked 31 days ago is greyed and struck through with its date and
// *out of date* in words; one checked yesterday is normal text (AC-2). *Check now* refreshes the title and the
// row redraws without a reload, and a refusal says why and keeps the old snapshot (AC-3); TMDB is never asked:
// the browser's POST is answered here from a recorded answer, and TASK-204's tests prove the route. The list's
// *Where to watch* filter offers only what some title streams on, combines with Film, and its bulk refresh says
// how many it refreshed (AC-3, AC-4). The UX floor at every ui.viewports width, light and dark, with the four
// states, pending and error (AC-5). The words and the reads are test/where-to-watch-screen.test.tsx's and
// test/watch-filters.test.ts's. The titles are made here, under ids no other spec uses, and removed after.
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { testSql, type TestSql } from "../db";
import {
  computedStyle, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, tokenColour,
} from "./helpers";

const ONCE = { tag: "@at-w390-light" };
const AXE = ["button-name", "link-name", "color-contrast", "target-size", "aria-allowed-attr", "label-content-name-mismatch", "landmark-unique"];
/** ui.viewports in .claude/kit.json. */
const VIEWPORTS = [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]] as const;

/** Netflix, checked 31 days ago: out of date. */
const STALE = { id: "movie-873001", name: "E2E Ww Glass Onion" };
/** Netflix and Apple TV to buy, checked yesterday. */
const FRESH = { id: "movie-873002", name: "E2E Ww Fresh" };
/** Netflix, a show: the filter's Film half leaves it out. */
const SHOW = { id: "tv-873003", name: "E2E Ww Stranger" };
/** Checked, nothing listed. */
const NONE = { id: "movie-873004", name: "E2E Ww Nowhere" };
/** Never checked. */
const NEVER = { id: "movie-873005", name: "E2E Ww Unchecked" };
/** Max, streaming; rents on a service no title streams on. */
const MAX = { id: "movie-873006", name: "E2E Ww On Max" };
const IDS = [STALE.id, FRESH.id, SHOW.id, NONE.id, NEVER.id, MAX.id];

async function db<T>(fn: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

// Cascades to the seasons, the checks and the provider rows.
const clean = () => db((sql) => sql`DELETE FROM titles WHERE id = ANY(${IDS}::text[])`);

async function seed() {
  await clean();
  await db(async (sql) => {
    for (const t of [STALE, FRESH, NONE, NEVER, MAX]) {
      await sql`INSERT INTO titles (id, tmdb_id, kind, name, release_year, runtime)
        VALUES (${t.id}, ${Number(t.id.split("-")[1])}, 'movie', ${t.name}, 2022, 139)`;
    }
    await sql`INSERT INTO titles (id, tmdb_id, kind, name, release_year, networks) VALUES (${SHOW.id}, 873003, 'tv', ${SHOW.name}, 2016, ARRAY['Netflix'])`;
    await sql`INSERT INTO seasons (id, title_id, season_number, episode_count) VALUES (${`${SHOW.id}-s1`}, ${SHOW.id}, 1, 8)`;
    const checked = [[STALE.id, "31 days"], [FRESH.id, "1 day"], [SHOW.id, "1 day"], [NONE.id, "2 days"], [MAX.id, "1 day"]] as const;
    for (const [id, ago] of checked) {
      await sql`INSERT INTO title_provider_checks (title_id, region, fetched_at) VALUES (${id}, 'US', now() - ${ago}::interval)`;
    }
    const rows = [
      [STALE.id, "Netflix", "flatrate", "31 days"], [FRESH.id, "Netflix", "flatrate", "1 day"], [FRESH.id, "Apple TV", "buy", "1 day"],
      [SHOW.id, "Netflix", "flatrate", "1 day"], [MAX.id, "Max", "flatrate", "1 day"], [MAX.id, "E2E Ww Rentals", "rent", "1 day"],
    ] as const;
    for (const [id, provider, kind, ago] of rows) {
      await sql`INSERT INTO title_providers (title_id, region, provider, kind, fetched_at)
        VALUES (${id}, 'US', ${provider}, ${kind}, now() - ${ago}::interval)`;
    }
  });
}

test.beforeAll(seed);
test.afterAll(clean);

const row = (page: Page) => page.locator(".detail-where");

/**
 * Axe, contrast and a screenshot in light and then dark. The floor test is pinned to one project, where the
 * helpers don't switch the theme in place (helpers.ts), so it sets each scheme itself and puts light back.
 */
async function bothThemes(page: Page, info: TestInfo, name: string) {
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await expectNoAxeViolations(page, AXE);
    expect(await contrastFailures(page), `${name} ${scheme}`).toEqual([]);
    await screenshot(page, info, `${name}.${scheme}`);
  }
  await page.emulateMedia({ colorScheme: "light" });
}

/** Answers the browser's refresh of `titleId` as the route would (TASK-204): a snapshot taken now. */
async function answerCheck(page: Page, providers: { provider: string; kind: string }[], delay = 0) {
  await page.route("**/api/watch/providers", async (route) => {
    const { titleId } = route.request().postDataJSON() as { titleId: string };
    if (delay) await new Promise((r) => setTimeout(r, delay));
    await route.fulfill({ json: { ok: true, titleId, region: "US", fetchedAt: new Date().toISOString(), providers } });
  });
}

test("31 days old is greyed and struck through with its date and *out of date*; yesterday is normal text (AC-2)", async ({ page }) => {
  await page.goto(`/watch/title/${STALE.id}`);
  const stale = row(page);
  await expect(stale).toHaveAttribute("data-stale", "true");
  await expect(stale.locator("s.where-old")).toHaveText("Netflix");
  await expect(stale.locator(".where-line")).toContainText(/as of \d{1,2} [A-Z][a-z]{2}.* · out of date/);
  const greyed = await computedStyle(stale.locator(".where-line"), ["color"]);
  expect(greyed.color).toBe(await tokenColour(page, "--faint"));
  const struck = await computedStyle(stale.locator("s.where-old"), ["text-decoration-line", "text-decoration-color"]);
  expect(struck["text-decoration-line"]).toBe("line-through");
  expect(struck["text-decoration-color"]).toBe(await tokenColour(page, "--faint-deco"));

  await page.goto(`/watch/title/${FRESH.id}`);
  const fresh = row(page);
  // On 1 January yesterday was last year, and its date says so.
  await expect(fresh.locator(".where-line")).toHaveText(/^Netflix · as of \d{1,2} [A-Z][a-z]{2}( \d{4})?$/);
  await expect(fresh.locator(".where-paid")).toHaveText("Rent or buy: Apple TV");
  await expect(fresh).not.toHaveAttribute("data-stale", /.*/);
  await expect(fresh.locator("s")).toHaveCount(0);
  expect((await computedStyle(fresh.locator(".where-line"), ["color"])).color).toBe(await tokenColour(page, "--ink"));
});

test("*Check now* refreshes the title in place, no reload; a refusal says why and keeps the old snapshot (AC-3)", async ({ page }) => {
  await page.goto(`/watch/title/${STALE.id}`);
  const check = row(page).getByRole("button", { name: `Check now, ${STALE.name}` });
  await hydrated(check);
  await page.evaluate(() => { (window as unknown as { kept: boolean }).kept = true; });

  // TMDB's rate: nothing changes, and the row says when to try again.
  await page.route("**/api/watch/providers", (route) =>
    route.fulfill({ status: 429, headers: { "Retry-After": "7" }, json: { status: "rate_limited", retryIn: 7 } }));
  await check.click();
  await expect(row(page).getByRole("status")).toHaveText("TMDB asked us to slow down. Try again in 7 s.");
  await expect(row(page)).toHaveAttribute("data-stale", "true");
  await page.unroute("**/api/watch/providers");

  await answerCheck(page, [{ provider: "Max", kind: "flatrate" }]);
  const asked = page.waitForRequest((r) => r.url().endsWith("/api/watch/providers") && r.method() === "POST");
  await check.click();
  expect((await asked).postDataJSON()).toEqual({ titleId: STALE.id });
  await expect(row(page).locator(".where-line")).toHaveText(/^Max · as of \d{1,2} [A-Z][a-z]{2}$/);
  await expect(row(page)).not.toHaveAttribute("data-stale", /.*/);
  await expect(row(page).getByRole("status")).toHaveText("");
  expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true);
});

test("the *Where to watch* filter offers only what some title streams on, combines with Film, and the bulk refresh says how many (AC-3, AC-4)", async ({ page }) => {
  await page.goto("/watch/list");
  const chip = page.getByRole("button", { name: /^Where to watch/ });
  await hydrated(chip);
  await chip.click();
  const menu = page.getByRole("group", { name: "Where to watch" });
  await expect(menu.getByRole("link", { name: "Netflix", exact: true })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Max", exact: true })).toBeVisible();
  // Rented or sold only: not a choice.
  await expect(menu.getByRole("link", { name: "Apple TV", exact: true })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "E2E Ww Rentals", exact: true })).toHaveCount(0);
  await menu.getByRole("link", { name: "Netflix", exact: true }).click();
  await expect(page).toHaveURL(/\/watch\/list\?provider=Netflix$/);
  const names = page.locator(".title-rows .row-title");
  await expect(names).toHaveText([FRESH.name, STALE.name, SHOW.name]);

  await page.getByRole("group", { name: "Film or TV" }).getByRole("link", { name: "Film", exact: true }).click();
  await expect(page).toHaveURL(/\/watch\/list\?kind=movie&provider=Netflix$/);
  await expect(names).toHaveText([FRESH.name, STALE.name]);

  // TMDB's rate stops the first request after one title; the other is sent again after retryIn and can't be checked.
  const sent: string[][] = [];
  await page.route("**/api/watch/providers", async (route) => {
    const { titleIds } = route.request().postDataJSON() as { titleIds: string[] };
    sent.push(titleIds);
    const [first, ...rest] = titleIds;
    await route.fulfill({ json: sent.length === 1
      ? { ok: true, total: titleIds.length, refreshed: [first], failed: [], remaining: rest, retryIn: 1 }
      : { ok: true, total: titleIds.length, refreshed: [], failed: titleIds.map((titleId) => ({ titleId, reason: "failed" })), remaining: [] } });
  });
  const refresh = page.getByRole("button", { name: "Refresh where to watch · 2 titles" });
  await hydrated(refresh);
  await refresh.click();
  const status = page.locator(".where-refresh").getByRole("status");
  await expect(status).toHaveText("Refreshed 1 of 2. TMDB asked us to wait; going on in 1 s.");
  await expect(status).toHaveText("Refreshed 1 title · 1 couldn't be checked.");
  expect(sent.length).toBe(2);
  expect([...sent[0]].sort()).toEqual([FRESH.id, STALE.id].sort());
  expect(sent[1]).toEqual(sent[0].slice(1));
});

test("the floor at every width, light and dark: each state, pending and error, named controls at size, axe, contrast, screenshots (AC-5)", ONCE, async ({ page }, info) => {
  test.slow();
  for (const [width, height] of VIEWPORTS) {
    const at = `${width}px`;
    await page.setViewportSize({ width, height });
    for (const [t, state] of [[STALE, "stale"], [FRESH, "fresh"], [NONE, "none"], [NEVER, "never"]] as const) {
      await page.goto(`/watch/title/${t.id}`);
      const where = row(page);
      await expect(where, at).toBeVisible();
      // Staleness is said in words as well as grey; nothing listed and never checked say so.
      if (state === "stale") await expect(where, at).toContainText("out of date");
      if (state === "none") await expect(where.locator(".where-line"), at).toHaveText(/^Not streaming · checked \d{1,2} [A-Z][a-z]{2}( \d{4})?$/);
      if (state === "never") await expect(where.locator(".where-line"), at).toHaveText("Not checked yet");
      const button = where.getByRole("button", { name: new RegExp(`^Check (now|where to watch), ${t.name}$`) });
      const box = (await button.boundingBox())!;
      expect(box.height, at).toBeGreaterThanOrEqual(width < 768 ? 44 : 24);
      expect(box.width, at).toBeGreaterThanOrEqual(24);
      if (state === "stale" || width === 390) {
        await expectNoHorizontalScroll(page);
        await bothThemes(page, info, `where-to-watch-${state}-${width}`);
      }
    }
  }

  // Pending, then an error: at 390, light and dark.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/watch/title/${NEVER.id}`);
  const check = row(page).getByRole("button", { name: `Check where to watch, ${NEVER.name}` });
  await hydrated(check);
  let release: () => void = () => {};
  const held = new Promise<void>((r) => { release = r; });
  await page.route("**/api/watch/providers", async (route) => {
    await held;
    await route.fulfill({ status: 502, json: { status: "error", reason: "failed" } });
  });
  await check.click();
  await expect(check).toHaveAttribute("aria-busy", "true");
  await expect(row(page).getByRole("status")).toHaveText("Checking TMDB…");
  await bothThemes(page, info, "where-to-watch-pending");
  release();
  await expect(row(page).getByRole("status")).toHaveText("TMDB didn't answer. Try again.");
  await expect(row(page).locator(".where-line")).toHaveText("Not checked yet");
  await bothThemes(page, info, "where-to-watch-error");

  // The list's filter chip and its bulk refresh.
  await page.goto("/watch/list?provider=Netflix");
  await expect(page.getByRole("button", { name: /^Refresh where to watch/ })).toBeVisible();
  await bothThemes(page, info, "where-to-watch-list");
});
