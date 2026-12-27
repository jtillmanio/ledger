// @area: watch
// Task 8.2, part 2 of 2 (TASK-185, F-51; D-28, D-64, D-177; frames B25–B27 in design/MR-B2-Watch-screens-2.dc.html):
// /watch/add and /watch's first run in a real browser. The e2e server has no TMDB key, so the two routes the
// screen calls (/api/watch/search, /api/watch/titles) are answered here by page.route with the shapes
// TASK-184's routes answer (test/watch-add.test.ts proves those against a stubbed TMDB and the test database);
// /api/inbox is real, so the Check's browser clause is proved on the test database: with TMDB failing, *Save to
// inbox* writes one inbox row of kind Watch whose text is the query, and no titles row (AC-1). The add's own
// rows (and a note leaving the Inbox) are TASK-184's: the browser can't run a real add without TMDB.
// FLOOR runs the states once per layout (360, 768, 1024, 1280), each in both themes.
import { expect, test, type Page, type Route } from "@playwright/test";
import { testSql } from "../db";
import {
  contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, FEEL, FLOOR, FLOOR_MOTION, hydrated, routeCovers,
  screenshot, tokenColour,
} from "./helpers";

const ONCE = { tag: "@at-w390-light" };
const AXE = [
  "button-name", "link-name", "color-contrast", "target-size", "label", "list", "listitem", "heading-order",
  "aria-allowed-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "nested-interactive",
];
const IMAGE_BASE = "https://image.tmdb.org/t/p/";
const SEARCH = "**/api/watch/search";
const ADD = "**/api/watch/titles";
/** Queries this spec saves to the inbox, removed after (the seeded inbox rows are other specs'). */
const KEPT = ["the hollow crown e2e", "no such film e2e", "the hollow crown e2e floor"];

type Result = {
  id: string; tmdbId: number; kind: "movie" | "tv"; name: string; year: number | null; posterPath: string | null;
  genres: string[]; seasons: number | null; tracked: { titleId: string; status: string | null } | null;
};
const film = (tmdbId: number, name: string, year: number, extra: Partial<Result> = {}): Result => ({
  id: `movie-${tmdbId}`, tmdbId, kind: "movie", name, year, posterPath: `/p${tmdbId}.jpg`,
  genres: ["Science Fiction", "Adventure"], seasons: null, tracked: null, ...extra,
});
const show = (tmdbId: number, name: string, year: number, seasons: number, extra: Partial<Result> = {}): Result => ({
  id: `tv-${tmdbId}`, tmdbId, kind: "tv", name, year, posterPath: `/p${tmdbId}.jpg`,
  genres: ["Sci-Fi & Fantasy", "Drama"], seasons, tracked: null, ...extra,
});
const DUNE = [
  film(841, "Dune", 1984),
  film(438631, "Dune", 2021, { tracked: { titleId: "movie-438631", status: "watched" } }),
  show(90228, "Dune: Prophecy", 2024, 1),
];
const SEVERANCE = show(95396, "Severance", 2022, 3);
const ok = (query: string, results: Result[]) => ({ query, status: "ok", imageBase: IMAGE_BASE, results });

const json = (route: Route, status: number, body: unknown, headers: Record<string, string> = {}) =>
  route.fulfill({ status, contentType: "application/json", headers, body: JSON.stringify(body) });

/** Answers the search with `answer(q)`, and returns the queries it was asked, in order. */
type Reply = [status: number, body: unknown, headers?: Record<string, string>];
async function stubSearch(page: Page, answer: (q: string, n: number) => Reply) {
  const asked: string[] = [];
  await page.route(SEARCH, (route) => {
    const q = JSON.parse(route.request().postData() ?? "{}").q as string;
    asked.push(q);
    const [status, body, headers] = answer(q, asked.length);
    return json(route, status, body, headers);
  });
  return asked;
}

/** Answers an add and its undo, and returns what each was sent. */
async function stubAdd(page: Page, answer: Record<string, unknown>) {
  const sent = { adds: [] as Record<string, unknown>[], undos: [] as Record<string, unknown>[] };
  await page.route(ADD, (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}");
    if (route.request().method() === "DELETE") {
      sent.undos.push(body);
      return json(route, 200, { ok: true });
    }
    sent.adds.push(body);
    return json(route, 200, answer);
  });
  return sent;
}

async function withSql<T>(work: (sql: ReturnType<typeof testSql>) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}
const clean = () => withSql(async (sql) => { await sql`DELETE FROM inbox WHERE raw_text = ANY(${KEPT}::text[])`; });

test.beforeAll(clean);
test.afterAll(clean);

test.beforeEach(async ({ page }) => {
  // Posters come through wsrv.nl (D-192): answered here, so no image request leaves the machine.
  await routeCovers(page, (route) => route.fulfill({
    status: 200, contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="60"/>',
  }));
});

const box = (page: Page) => page.getByRole("searchbox", { name: "Film or show" });
const results = (page: Page) => page.getByRole("list", { name: "Films and shows" });
const toast = (page: Page) => page.locator(".toast-region");

async function search(page: Page, q: string) {
  await hydrated(box(page));
  await box(page).fill(q);
  await box(page).press("Enter");
}

test("with TMDB failing, Save to inbox writes one Watch note whose text is the query, and no titles row (AC-1)", ONCE, async ({ page }) => {
  const q = KEPT[0];
  await stubSearch(page, () => [502, { status: "error", reason: "failed" }]);
  const before = await withSql((sql) => sql`SELECT count(*)::int AS n FROM titles`);
  await page.goto("/watch/add");
  await search(page, q);
  const line = page.locator(".statusline.err");
  await expect(line).toContainText("TMDB didn’t answer. Nothing was added.");
  await expect(line.locator(".x")).toHaveText("×");
  await expect(page.getByText("⚠")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

  await page.getByRole("button", { name: "Save to inbox" }).click();
  await expect(page.getByText("Saved to your Inbox.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Inbox" })).toHaveAttribute("href", "/inbox");
  await expect(page.getByRole("button", { name: "Save to inbox" })).toHaveCount(0);

  await withSql(async (sql) => {
    const rows = await sql`SELECT raw_text, kind, resolved_at FROM inbox WHERE raw_text = ${q}`;
    expect(rows).toEqual([{ raw_text: q, kind: "watch", resolved_at: null }]);
    expect(await sql`SELECT count(*)::int AS n FROM titles`).toEqual(before);
  });
});

test("an empty result offers Save to inbox too, never Type it instead (AC-6)", ONCE, async ({ page }) => {
  const q = KEPT[1];
  await stubSearch(page, (query) => [200, ok(query, [])]);
  await page.goto("/watch/add");
  await search(page, q);
  await expect(page.getByText(`Nothing on TMDB for ${q}.`)).toBeVisible();
  await expect(page.getByRole("button", { name: "Type it instead" })).toHaveCount(0);
  await page.getByRole("button", { name: "Save to inbox" }).click();
  await expect(page.getByText("Saved to your Inbox.")).toBeVisible();
  await withSql(async (sql) => {
    expect(await sql`SELECT kind FROM inbox WHERE raw_text = ${q}`).toEqual([{ kind: "watch" }]);
  });
});

test("Dune lists two films and a show, each with its year and kind; the tracked one shows its status and Open (AC-2)", ONCE, async ({ page }) => {
  await stubSearch(page, (q) => [200, ok(q, DUNE)]);
  await page.goto("/watch/add");
  await search(page, "dune");
  await expect(page.getByText("Films and shows together. 3 found.")).toBeVisible();
  const rows = results(page).getByRole("listitem");
  await expect(rows).toHaveCount(3);

  // The three are told apart by year and kind, in the row's own name.
  await expect(rows.nth(0)).toHaveAccessibleName("Dune Film 1984");
  await expect(rows.nth(1)).toHaveAccessibleName("Dune Film 2021");
  await expect(rows.nth(2)).toHaveAccessibleName("Dune: Prophecy Show · 1 season 2024");
  // Genres are grey chips with their text.
  await expect(rows.nth(0).locator(".tag")).toHaveText(["Science Fiction", "Adventure"]);

  // Untracked: Add. Tracked: its status and Open, and no Add.
  await expect(rows.nth(0).getByRole("button", { name: "Add Dune (1984)" })).toBeVisible();
  await expect(rows.nth(1).getByRole("button", { name: /^Add/ })).toHaveCount(0);
  await expect(rows.nth(1).locator(".bdg")).toHaveText("✓watched");
  // Open is the title's sheet (task 8.4, TASK-191), a real link: no reason, nothing disabled.
  const open = rows.nth(1).getByRole("link", { name: "Open Dune (2021)" });
  await expect(open).toHaveAttribute("href", "/watch/title/movie-438631");
  await expect(open).not.toHaveAttribute("aria-disabled");
  await expect(open).not.toHaveAttribute("title");
  await expect(rows.nth(2).getByRole("button", { name: "Add Dune: Prophecy (2024)" })).toBeVisible();
  // A film has no Watched through.
  await expect(rows.nth(0).getByRole("group")).toHaveCount(0);
});

test("Watched through S2 on a three-season show adds it with watchedThrough 2; the toast names it and Undo removes it (AC-3)", ONCE, async ({ page }) => {
  await stubSearch(page, (q) => [200, ok(q, [SEVERANCE])]);
  const change = { titleId: "tv-95396", kind: "tv", created: true, had: null, film: null, seasons: [], note: null };
  const sent = await stubAdd(page, { ok: true, titleId: "tv-95396", kind: "tv", name: "Severance", created: true, status: "watching", note: null, change });
  await page.goto("/watch/add");
  await search(page, "severance");
  const row = results(page).getByRole("listitem");
  const group = row.getByRole("group", { name: "Watched through, Severance (2022)" });
  await expect(group.getByRole("button")).toHaveText(["none", "S1", "S2", "S3"]);
  await expect(group.getByRole("button", { name: "none" })).toHaveAttribute("aria-pressed", "true");

  await group.getByRole("button", { name: "S2" }).click();
  await expect(group.getByRole("button", { name: "S2" })).toHaveAttribute("aria-pressed", "true");
  await expect(group.getByRole("button", { name: "none" })).toHaveAttribute("aria-pressed", "false");
  await row.getByRole("button", { name: "Add Severance (2022)" }).click();

  await expect(toast(page)).toContainText("Severance added");
  await expect(toast(page)).toContainText("Watched through S2");
  expect(sent.adds).toEqual([{ kind: "tv", tmdbId: 95396, watchedThrough: 2 }]);
  // The row is the title's now: its status and Open, no Add, no choice left to make.
  await expect(row.locator(".bdg")).toHaveText("◐watching");
  await expect(row.getByRole("link", { name: "Open Severance (2022)" })).toHaveAttribute("href", "/watch/title/tv-95396");
  await expect(row.getByRole("button", { name: /^Add/ })).toHaveCount(0);
  await expect(row.getByRole("group")).toHaveCount(0);

  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => sent.undos).toEqual([{ change }]);
  await expect(row.getByRole("button", { name: "Add Severance (2022)" })).toBeVisible();
  await expect(row.locator(".bdg")).toHaveCount(0);
});

test("a failed add says so with Retry and leaves the row as it was; Retry adds it (AC-3)", ONCE, async ({ page }) => {
  await stubSearch(page, (q) => [200, ok(q, [SEVERANCE])]);
  const adds: unknown[] = [];
  await page.route(ADD, (route) => {
    adds.push(JSON.parse(route.request().postData() ?? "{}"));
    return adds.length === 1 ? json(route, 502, { status: "error", reason: "failed" })
      : json(route, 200, { ok: true, titleId: "tv-95396", kind: "tv", name: "Severance", created: true, status: "to_watch", note: null, change: {} });
  });
  await page.goto("/watch/add");
  await search(page, "severance");
  const row = results(page).getByRole("listitem");
  await row.getByRole("button", { name: "Add Severance (2022)" }).click();
  await expect(toast(page)).toContainText("Couldn't add Severance. Nothing was added.");
  await expect(toast(page).getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(row.getByRole("button", { name: "Add Severance (2022)" })).toBeVisible();

  await toast(page).getByRole("button", { name: "Retry" }).click();
  await expect(toast(page)).toContainText("Severance added");
  expect(adds).toEqual([{ kind: "tv", tmdbId: 95396 }, { kind: "tv", tmdbId: 95396 }]);
  await expect(row.getByRole("link", { name: "Open Severance (2022)" })).toBeVisible();
});

test("?q=Severance&note= fills the box, asks nothing until Search, and sends the note with the add (AC-4)", ONCE, async ({ page }) => {
  const asked = await stubSearch(page, (q) => [200, ok(q, [SEVERANCE])]);
  const sent = await stubAdd(page, { ok: true, titleId: "tv-95396", kind: "tv", name: "Severance", created: true, status: "to_watch", note: 7, change: {} });
  await page.goto("/watch/add?q=Severance&note=7");
  await hydrated(box(page));
  await expect(box(page)).toHaveValue("Severance");
  // Past the 500 ms pause a typed query would have gone out: this one is only the box's starting text.
  await page.waitForTimeout(1200);
  expect(asked).toEqual([]);
  await expect(results(page)).toHaveCount(0);

  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(results(page).getByRole("listitem")).toHaveCount(1);
  expect(asked).toEqual(["Severance"]);
  await results(page).getByRole("button", { name: "Add Severance (2022)" }).click();
  await expect(toast(page)).toContainText("Severance added");
  expect(sent.adds).toEqual([{ kind: "tv", tmdbId: 95396, note: 7 }]);
});

test("a search without a note sends none, and two characters ask nothing (AC-4)", ONCE, async ({ page }) => {
  const asked = await stubSearch(page, (q) => [200, ok(q, [SEVERANCE])]);
  const sent = await stubAdd(page, { ok: true, titleId: "tv-95396", kind: "tv", name: "Severance", created: true, status: "to_watch", note: null, change: {} });
  await page.goto("/watch/add");
  await hydrated(box(page));
  await box(page).pressSequentially("se", { delay: 60 });
  await page.waitForTimeout(900);
  expect(asked).toEqual([]);
  await box(page).pressSequentially("verance", { delay: 40 });
  await expect(results(page).getByRole("listitem")).toHaveCount(1);
  expect(asked).toEqual(["Severance".toLowerCase()]);
  await results(page).getByRole("button", { name: "Add Severance (2022)" }).click();
  await expect(toast(page)).toContainText("Severance added");
  expect(sent.adds).toEqual([{ kind: "tv", tmdbId: 95396 }]);
});

test("rate-limited counts TMDB's wait down, holds the search, and retries once at 0 (AC-6)", ONCE, async ({ page }) => {
  const asked = await stubSearch(page, (q, n) => n === 1
    ? [429, { status: "rate_limited", retryIn: 2 }, { "Retry-After": "2" }]
    : [200, ok(q, [SEVERANCE])]);
  await page.goto("/watch/add");
  await search(page, "severance");
  await expect(page.getByText(/TMDB is busy\. Retrying in/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Save to inbox" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Search", exact: true })).toHaveAttribute("aria-disabled", "true");
  await expect(results(page).getByRole("listitem")).toHaveCount(1, { timeout: 8_000 });
  expect(asked).toEqual(["severance", "severance"]);
});

test("with nothing tracked, /watch is the search, three example queries and the attribution, and no no-items text (AC-5)", ONCE, async ({ page }) => {
  const asked = await stubSearch(page, (q) => [200, ok(q, DUNE)]);
  await withSql(async (sql) => {
    expect(await sql`SELECT count(*)::int AS n FROM titles WHERE deleted_at IS NULL`).toEqual([{ n: 0 }]);
  });
  await page.goto("/watch");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Watch");
  await expect(page.getByRole("searchbox", { name: "Find a film or a show" })).toBeVisible();
  await expect(page.getByText("Films and shows, by the season.")).toBeVisible();
  const examples = page.getByRole("group", { name: "Example searches" }).getByRole("button");
  await expect(examples).toHaveText(["Severance", "Dune", "The Bear"]);
  await expect(page.locator("main p.tmdb-credit")).toHaveText("This product uses the TMDB API but is not endorsed or certified by TMDB. Where to watch: JustWatch.");
  await expect(page.getByText(/no items|nothing to watch yet/i)).toHaveCount(0);
  await expect(page.locator(".slate")).toHaveCount(0);
  // The bar's one verb is the fallback; the search is the page.
  await expect(page.locator(".actionbar.thumb").getByRole("link", { name: "Save to inbox" })).toHaveAttribute("href", "/inbox");

  await hydrated(examples.nth(1));
  await examples.nth(1).click();
  await expect(results(page).getByRole("listitem")).toHaveCount(3);
  expect(asked).toEqual(["Dune"]);
  await expect(page.getByRole("searchbox", { name: "Find a film or a show" })).toHaveValue("Dune");
});

test("every state is drawn and meets the floor: loading, rate-limited, error, empty, results (AC-6)", FLOOR, async ({ page }, info) => {
  const phone = (page.viewportSize()?.width ?? 0) < 768;
  const minimum = phone ? 44 : 24;
  const small = async (selector: string) => page.locator(selector).evaluateAll((els, min) =>
    els.filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.height < min || r.width < min); })
      .map((el) => `${el.textContent} ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`), minimum);
  const floor = async (name: string) => {
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, AXE);
    expect(await contrastFailures(page)).toEqual([]);
    await screenshot(page, info, name);
  };

  // Loading: skeleton rows at the loaded size, held until released.
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  await page.route(SEARCH, async (route) => { await gate; await json(route, 200, ok("dune", [...DUNE, SEVERANCE])); });
  await page.goto("/watch/add");
  await expect(page.getByRole("heading", { level: 1, name: "Add" })).toBeVisible();
  await search(page, "dune");
  await expect(page.getByText("Searching films and shows…")).toBeVisible();
  await expect(page.locator(".row.res .sk")).not.toHaveCount(0);
  await floor("watch-add-loading");

  // Results, with Watched through on both shows.
  release();
  await expect(results(page).getByRole("listitem")).toHaveCount(4);
  expect(await small(".wres .res-add")).toEqual([]);
  expect(await small(".wthru button")).toEqual([]);
  await floor("watch-add-results");

  // Rate-limited: amber, held, with its countdown.
  await page.unroute(SEARCH);
  await page.route(SEARCH, (route) => json(route, 429, { status: "rate_limited", retryIn: 30 }, { "Retry-After": "30" }));
  await box(page).fill("dune part two");
  await box(page).press("Enter");
  await expect(page.getByText(/TMDB is busy\. Retrying in/)).toBeVisible();
  expect(await small(".slate.keep .btn")).toEqual([]);
  await floor("watch-add-rate-limited");

  // Error: the grey ×, never ⚠, never red, with Try again and Save to inbox.
  await page.reload();
  await page.unroute(SEARCH);
  await page.route(SEARCH, (route) => json(route, 502, { status: "error", reason: "failed" }));
  await search(page, KEPT[2]);
  const line = page.locator(".statusline.err");
  await expect(line.locator(".x")).toHaveText("×");
  await expect(page.getByText("⚠")).toHaveCount(0);
  // Grey (--muted), as drawn: never --danger's red.
  const x = await line.locator(".x").evaluate((el) => getComputedStyle(el).color);
  expect(x).toBe(await tokenColour(page, "--muted"));
  expect(x).not.toBe(await tokenColour(page, "--danger"));
  expect(await small(".statusline .btn, .slate.keep .btn")).toEqual([]);
  await floor("watch-add-error");

  // Empty result.
  await page.unroute(SEARCH);
  await page.route(SEARCH, (route) => json(route, 200, ok("zzzz", [])));
  await box(page).fill("zzzz");
  await box(page).press("Enter");
  await expect(page.getByText("Nothing on TMDB for zzzz.")).toBeVisible();
  await floor("watch-add-empty");
});

// /watch's first run is a dashboard's empty state, a feel-pass surface (design §10): FEEL adds 412 to the layouts.
test("the first run meets the floor at every layout (AC-6)", FEEL, async ({ page }, info) => {
  await page.goto("/watch");
  await hydrated(page.getByRole("searchbox", { name: "Find a film or a show" }));
  const small = await page.locator(".wex .btn, .isearch .btn, .isearch input").evaluateAll((els) =>
    els.filter((el) => el.getBoundingClientRect().height < ((innerWidth < 768) ? 44 : 24)).map((el) => el.textContent));
  expect(small).toEqual([]);
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "watch-first-run");
});

test("the loading skeletons stop shimmering under prefers-reduced-motion (AC-6)", FLOOR_MOTION, async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  await page.route(SEARCH, async (route) => { await gate; await json(route, 200, ok("dune", DUNE)); });
  await page.goto("/watch/add");
  await search(page, "dune");
  await expect(page.locator(".row.res .sk").first()).toBeVisible();
  const reduced = await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const names = await page.locator(".row.res .sk").evaluateAll((els) => els.map((el) => getComputedStyle(el).animationName));
  expect(new Set(names)).toEqual(new Set([reduced ? "none" : "sk-pulse"]));
  release();
});
