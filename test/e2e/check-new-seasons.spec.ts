// @area: watch
// Task 8.9, part 1 of 3 (TASK-203, F-54; D-74, MR-Q8, MR-Q22; frames B7, B8, B15): *Check for new seasons* in a
// real browser, on the TEST database. A caught-up show waits under *Waiting for a new season*; the press on its
// sheet re-reads it (the browser's POST is answered here from a recorded answer, writing season 3 into TEST as the
// route would: TASK-203's route and write are proved in test/watch-refresh.test.ts), the toast names it (*… season
// 3 is out.*, in the `aria-live` region) and the show is under *Watching* with S3 next (AC-1). Nothing in a page
// render asks TMDB: any request to it fails the test. A check that fails says so, keeps the old date and writes
// nothing (AC-4). The UX floor at every ui.viewports width, light and dark, with pending, done and error (AC-5).
// The words are test/check-new-seasons.test.tsx's. The show is made here, under an id no other spec uses, and
// removed after.
import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { testSql, type TestSql } from "../db";
import {
  computedStyle, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, toastSettled, tokenColour,
} from "./helpers";

const ONCE = { tag: "@at-w390-light" };
const AXE = ["button-name", "link-name", "color-contrast", "target-size", "aria-allowed-attr", "label-content-name-mismatch", "landmark-unique"];
/** ui.viewports in .claude/kit.json. */
const VIEWPORTS = [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]] as const;

/** Returning, both seasons watched, last read three days ago: caught up. */
const SHOW = { id: "tv-873101", name: "E2E Ns Severance" };

async function db<T>(fn: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

// Cascades to the seasons and their status rows.
const clean = () => db((sql) => sql`DELETE FROM titles WHERE id = ${SHOW.id}`);

async function seed() {
  await clean();
  await db(async (sql) => {
    await sql`INSERT INTO titles (id, tmdb_id, kind, name, release_year, tmdb_status, networks, fetched_at)
      VALUES (${SHOW.id}, 873101, 'tv', ${SHOW.name}, 2022, 'Returning Series', ARRAY['Apple TV+'], now() - interval '3 days')`;
    for (const n of [1, 2]) {
      await sql`INSERT INTO seasons (id, title_id, season_number, episode_count) VALUES (${`${SHOW.id}-s${n}`}, ${SHOW.id}, ${n}, 9)`;
      await sql`INSERT INTO season_status (season_id, status, watched_on) VALUES (${`${SHOW.id}-s${n}`}, 'watched', ${`2025-03-2${n}`})`;
    }
  });
}

test.beforeEach(seed);
test.afterAll(clean);

const seasons = () => db(async (sql) => (await sql`SELECT season_number FROM seasons WHERE title_id = ${SHOW.id} ORDER BY 1`).map((r) => r.season_number));

/** Fails the test on any request to TMDB: a render, a press (answered here), nothing may ask it. */
async function noTmdb(page: Page) {
  const hits: string[] = [];
  await page.route(/api\.themoviedb\.org/, (route) => { hits.push(route.request().url()); return route.abort(); });
  return () => expect(hits, "a request went to TMDB").toEqual([]);
}

/** The press answered as the route would, after writing season 3 into TEST. */
async function answerFound(page: Page, delay = 0) {
  await page.route("**/api/watch/seasons", async (route) => {
    if (delay) await new Promise((r) => setTimeout(r, delay));
    await db((sql) => sql`INSERT INTO seasons (id, title_id, season_number, episode_count)
      VALUES (${`${SHOW.id}-s3`}, ${SHOW.id}, 3, 10) ON CONFLICT DO NOTHING`);
    await db((sql) => sql`UPDATE titles SET fetched_at = now() WHERE id = ${SHOW.id}`);
    await route.fulfill({ json: {
      ok: true, total: 1, checked: 1, failed: [], remaining: [],
      found: [{ titleId: SHOW.id, name: SHOW.name, seasons: [3], back: true, next: 3 }],
    } });
  });
}

const sheetRow = (page: Page) => page.locator(".detail-seasons");
const waiting = (page: Page) => page.locator('[data-flight="waiting"]');
const watching = (page: Page) => page.locator('[data-flight="watching"]');

async function bothThemes(page: Page, info: TestInfo, name: string) {
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await expectNoAxeViolations(page, AXE);
    expect(await contrastFailures(page), `${name} ${scheme}`).toEqual([]);
    await screenshot(page, info, `${name}.${scheme}`);
  }
  await page.emulateMedia({ colorScheme: "light" });
}

test("a caught-up show waits; *Check now* finds season 3, the toast names it and the show is back under Watching (AC-1)", ONCE, async ({ page }) => {
  const never = await noTmdb(page);

  // Waiting for a new season, with its foot (B7, B15), no verb on its row.
  await page.goto("/watch/status");
  await expect(waiting(page).locator(`[data-title-id="${SHOW.id}"]`)).toBeVisible();
  await expect(waiting(page).locator(".seasons-line")).toHaveText(/^Checked (just now|today|yesterday|\d+ days ago) · Check now$/);
  await expect(watching(page).locator(`[data-title-id="${SHOW.id}"]`)).toHaveCount(0);

  // The dashboard's line, a grey one, with the button named for what it does.
  await page.goto("/watch");
  const dash = page.locator(".seasons-check");
  await expect(dash.locator(".seasons-line")).toHaveText(/^Checked .+ · Check for new seasons$/);
  // The line is grey (--muted), the pattern's *Checked 3 days ago* (MR-Q22): a fact, never a state colour.
  expect((await computedStyle(dash.locator(".seasons-line"), ["color"])).color).toBe(await tokenColour(page, "--muted"));

  // The sheet's row: this show's own date.
  await page.goto(`/watch/title/${SHOW.id}`);
  const row = sheetRow(page);
  await expect(row.locator(".seasons-line")).toHaveText("Checked 3 days ago · Check now");
  const press = row.getByRole("button", { name: `Check now for new seasons, ${SHOW.name}` });
  await hydrated(press);
  await page.evaluate(() => { (window as unknown as { kept: boolean }).kept = true; });

  await answerFound(page);
  const asked = page.waitForRequest((r) => r.url().endsWith("/api/watch/seasons") && r.method() === "POST");
  await press.click();
  expect((await asked).postDataJSON()).toEqual({ titleIds: [SHOW.id] });

  // The toast, in the polite live region, with nothing to undo; the row redraws without a reload.
  const region = page.locator(".toast-region");
  await expect(region).toHaveAttribute("aria-live", "polite");
  await expect(region.locator(".toast-label")).toHaveText(`${SHOW.name} season 3 is out.`);
  await expect(region.locator(".toast-detail")).toHaveText(`${SHOW.name} is back in Watching · S3 next`);
  await expect(region.getByRole("button", { name: "Undo" })).toHaveCount(0);
  await expect(row.locator(".seasons-line")).toHaveText("Checked just now · Check now");
  expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true);
  expect(await seasons()).toEqual([1, 2, 3]);

  // The show moved from Waiting to Watching, with S3 next (B8).
  await page.goto("/watch/status");
  await expect(watching(page).locator(`[data-title-id="${SHOW.id}"]`)).toContainText("S3 next");
  await expect(waiting(page).locator(`[data-title-id="${SHOW.id}"]`)).toHaveCount(0);
  never();
});

test("a check that fails says so, keeps the old date and writes nothing; a rate limit says when to try again (AC-4)", ONCE, async ({ page }) => {
  const never = await noTmdb(page);
  await page.goto(`/watch/title/${SHOW.id}`);
  const row = sheetRow(page);
  const press = row.getByRole("button", { name: `Check now for new seasons, ${SHOW.name}` });
  await hydrated(press);
  const note = row.locator(".seasons-msg");

  // Every read failed: the route answers 200 with the show failed, and nothing was saved.
  await page.route("**/api/watch/seasons", (route) => route.fulfill({ json: {
    ok: true, total: 1, checked: 0, found: [], failed: [{ titleId: SHOW.id, reason: "failed" }], remaining: [],
  } }));
  await press.click();
  await expect(note).toHaveText("TMDB didn't answer. Try again.");
  await expect(row.locator(".seasons-line")).toHaveText("Checked 3 days ago · Check now");
  await expect(page.locator(".toast")).toHaveCount(0);
  expect(await seasons()).toEqual([1, 2]);
  await page.unroute("**/api/watch/seasons");

  // TMDB's rate, answered by the route as a 429 would be.
  await page.route("**/api/watch/seasons", (route) =>
    route.fulfill({ status: 429, headers: { "Retry-After": "7" }, json: { status: "rate_limited", retryIn: 7 } }));
  await press.click();
  await expect(note).toHaveText("TMDB asked us to slow down. Try again in 7 s.");
  await expect(row.locator(".seasons-line")).toHaveText("Checked 3 days ago · Check now");

  // Nothing new: the line says so, and no toast.
  await page.unroute("**/api/watch/seasons");
  await page.route("**/api/watch/seasons", (route) => route.fulfill({ json: { ok: true, total: 1, checked: 1, found: [], failed: [], remaining: [] } }));
  await press.click();
  await expect(note).toHaveText("No new seasons.");
  await expect(row.locator(".seasons-line")).toHaveText("Checked just now · Check now");
  never();
});

/** A control's box: ≥ 24px wide and high, 44px high on a phone (the floor). */
async function atSize(button: Locator, width: number, at: string) {
  const box = (await button.boundingBox())!;
  expect(box.height, at).toBeGreaterThanOrEqual(width < 768 ? 44 : 24);
  expect(box.width, at).toBeGreaterThanOrEqual(24);
}

test("the floor at every width, light and dark: the button real, named and at size, axe and contrast clean, pending, done and error drawn (AC-5)", ONCE, async ({ page }, info) => {
  test.slow();
  const never = await noTmdb(page);
  for (const [width, height] of VIEWPORTS) {
    const at = `${width}px`;
    await page.setViewportSize({ width, height });

    await page.goto(`/watch/title/${SHOW.id}`);
    await atSize(sheetRow(page).getByRole("button", { name: `Check now for new seasons, ${SHOW.name}` }), width, at);
    await page.goto("/watch");
    await atSize(page.getByRole("button", { name: "Check for new seasons", exact: true }), width, at);
    await page.goto("/watch/status");
    await atSize(waiting(page).getByRole("button", { name: "Check now for new seasons" }), width, at);
    await expectNoHorizontalScroll(page);
    if (width === 390 || width === 1280) await bothThemes(page, info, `check-new-seasons-status-${width}`);
  }

  // Pending, done (the toast) and error, on the sheet at 390, light and dark.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/watch/title/${SHOW.id}`);
  const row = sheetRow(page);
  const press = row.getByRole("button", { name: `Check now for new seasons, ${SHOW.name}` });
  await hydrated(press);
  let release: () => void = () => {};
  const held = new Promise<void>((r) => { release = r; });
  await page.route("**/api/watch/seasons", async (route) => {
    await held;
    await route.fulfill({ status: 502, json: { status: "error", reason: "failed" } });
  });
  await press.click();
  await expect(press).toHaveAttribute("aria-busy", "true");
  await expect(row.locator(".seasons-msg")).toHaveText("Checking TMDB…");
  await bothThemes(page, info, "check-new-seasons-pending");
  release();
  await expect(row.locator(".seasons-msg")).toHaveText("TMDB didn't answer. Try again.");
  await bothThemes(page, info, "check-new-seasons-error");
  await page.unroute("**/api/watch/seasons");

  await answerFound(page);
  await press.click();
  await expect(page.locator(".toast-label")).toHaveText(`${SHOW.name} season 3 is out.`);
  await toastSettled(page);
  await bothThemes(page, info, "check-new-seasons-done");
  never();
});
