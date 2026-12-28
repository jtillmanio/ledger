// @area: music
// Task 9.2, part 2 of 2 (TASK-231, F-55; D-28, D-64, D-84, D-177, D-178, D-248; frames C3 and C17–C19): /music/add,
// the trim on follow and /music's first run in a real browser. No request reaches MusicBrainz. Two ways:
// - The states and the results are answered by page.route with the shapes TASK-230's routes answer
//   (test/music-add.test.ts proves those). /api/inbox is real, so with MusicBrainz failing *Save to inbox* is proved
//   on the test database: one inbox row of kind Music whose text is the query, and no artists row (AC-1).
// - The follow, the chips, *Not for me*, their undos and the note (AC-3, AC-4) run on the real routes: MusicBrainz's
//   answers are seeded as musicbrainz_cache rows under the keys the client asks, as the Hardcover specs seed theirs.
// FLOOR runs the states once per layout (360, 768, 1024, 1280), each in both themes.
import { expect, test, type Page, type Route } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { testSql } from "../db";
import {
  contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, FEEL, FLOOR, FLOOR_MOTION, hydrated, screenshot, tokenColour,
} from "./helpers";

const ONCE = { tag: "@at-w390-light" };
const AXE = [
  "button-name", "link-name", "color-contrast", "target-size", "label", "list", "listitem", "heading-order",
  "aria-allowed-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "nested-interactive",
];
const SEARCH = "**/api/music/search";
const FOLLOW = "**/api/music/artists";
/** Notes this spec writes, removed after (the seeded inbox rows are other specs'). */
const KEPT = ["ashgrove static e2e", "no such artist e2e", "Genesis e2e note"];

const UK = "e2e00000-1111-4111-8111-111111111111";
const US = "e2e00000-1111-4111-8111-222222222222";
const group = (n: number) => `e2e00000-2222-4222-8222-${String(n).padStart(12, "0")}`;
const NAME = "Genesis";

type Result = {
  mbid: string; name: string; disambiguation: string | null; area: string | null; beginYear: number | null;
  followed: { artistId: string; state: string } | null;
};
const GENESIS: Result[] = [
  { mbid: UK, name: NAME, disambiguation: "UK rock band", area: "United Kingdom", beginYear: 1967, followed: null },
  { mbid: US, name: NAME, disambiguation: "US hardcore band", area: "United States", beginYear: null, followed: { artistId: "genesis-2", state: "listening" } },
];
const ok = (query: string, artists: Result[]) => ({ query, status: "ok", artists });

/** Genesis (UK) as MusicBrainz's cached answers: three studio albums, two EPs and a live album. */
const rg = (n: number, title: string, primary: string, secondary: string[] = []) => ({
  id: group(n), title, "primary-type": primary, "secondary-types": secondary, "first-release-date": `${1969 + n}-03-01`,
});
const CACHE: Record<string, unknown> = {
  "artist?query=genesis&limit=10": {
    artists: [
      { id: UK, name: NAME, "sort-name": NAME, disambiguation: "UK rock band", area: { name: "United Kingdom" }, "life-span": { begin: "1967" } },
      { id: US, name: NAME, "sort-name": NAME, disambiguation: "US hardcore band" },
    ],
  },
  [`artist/${UK}`]: { id: UK, name: NAME, "sort-name": NAME, disambiguation: "UK rock band", area: { name: "United Kingdom" } },
  [`release-group?artist=${UK}&release-group-status=website-default&limit=100&offset=0`]: {
    "release-group-count": 6,
    "release-groups": [
      rg(1, "Trespass", "Album"), rg(2, "Nursery Cryme", "Album"), rg(3, "Foxtrot", "Album"),
      rg(4, "Spot the Pigeon", "EP"), rg(5, "Three by Three", "EP"), rg(6, "Seconds Out", "Album", ["Live"]),
    ],
  },
};

const json = (route: Route, status: number, body: unknown, headers: Record<string, string> = {}) =>
  route.fulfill({ status, contentType: "application/json", headers, body: JSON.stringify(body) });

type Reply = [status: number, body: unknown, headers?: Record<string, string>];
/** Answers the search with `answer(q, n)`, and returns the queries it was asked, in order. */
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

async function withSql<T>(work: (sql: ReturnType<typeof testSql>) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}
/** This spec's artist (the catalog rows under it cascade), its notes and its cached answers. */
const clean = () => withSql(async (sql) => {
  await sql`DELETE FROM inbox WHERE raw_text = ANY(${KEPT}::text[])`;
  await sql`DELETE FROM album_status WHERE album_id IN (SELECT al.id FROM albums al JOIN artists ar ON ar.id = al.artist_id WHERE ar.mbid = ${UK})`;
  await sql`DELETE FROM artist_follows WHERE artist_id IN (SELECT id FROM artists WHERE mbid = ${UK})`;
  await sql`DELETE FROM albums WHERE artist_id IN (SELECT id FROM artists WHERE mbid = ${UK})`;
  await sql`DELETE FROM artists WHERE mbid = ${UK}`;
  await sql`DELETE FROM musicbrainz_cache WHERE key = ANY(${Object.keys(CACHE)}::text[])`;
});
const seedCache = () => withSql(async (sql) => {
  for (const [key, body] of Object.entries(CACHE)) {
    await sql`INSERT INTO musicbrainz_cache (key, body, fetched_at) VALUES (${key}, ${sql.json(body as never)}, now())
      ON CONFLICT (key) DO UPDATE SET body = excluded.body, fetched_at = excluded.fetched_at`;
  }
});
/** The follow's types and each album's status, as the database has them; null when Genesis isn't followed. */
const stored = () => withSql(async (sql) => {
  const [follow] = await sql`SELECT f.state, f.release_types FROM artist_follows f JOIN artists a ON a.id = f.artist_id WHERE a.mbid = ${UK}`;
  const rows = await sql`SELECT al.title, s.status FROM album_status s JOIN albums al ON al.id = s.album_id
    JOIN artists ar ON ar.id = al.artist_id WHERE ar.mbid = ${UK} ORDER BY al.first_release_date`;
  return { follow: follow ? { ...follow } : null, albums: Object.fromEntries(rows.map((r) => [r.title, r.status])) };
});

test.beforeAll(clean);
test.afterEach(clean);

const box = (page: Page, name = "Artist") => page.getByRole("searchbox", { name });
const results = (page: Page) => page.getByRole("list", { name: "Artists" });
const toast = (page: Page) => page.locator(".toast-region");
const trim = (page: Page) => page.getByRole("region", { name: "Following Genesis" });
const albums = (page: Page) => trim(page).getByRole("list", { name: "Albums to listen to" });
const chip = (page: Page, name: string) => trim(page).getByRole("group", { name: "Release types" }).getByRole("button", { name });
const TITLES = ["Trespass", "Nursery Cryme", "Foxtrot"];

async function search(page: Page, q: string) {
  await hydrated(box(page));
  await box(page).fill(q);
  await box(page).press("Enter");
}

test("with MusicBrainz failing, Save to inbox writes one Music note whose text is the query, and no artists row (AC-1)", ONCE, async ({ page }) => {
  const q = KEPT[0];
  await stubSearch(page, () => [502, { status: "error", reason: "failed" }]);
  const before = await withSql((sql) => sql`SELECT count(*)::int AS n FROM artists`);
  await page.goto("/music/add");
  await search(page, q);
  const line = page.locator(".statusline.err");
  await expect(line).toContainText("MusicBrainz didn’t answer. Nothing was added.");
  await expect(line.locator(".x")).toHaveText("×");
  await expect(page.getByText("⚠")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  // No freeform path here (D-28); From Spotify and By hand are 9.9's.
  await expect(page.getByRole("button", { name: /Type it|By hand|Spotify/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Save to inbox" }).click();
  await expect(page.getByText("Saved to your Inbox.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Inbox" })).toHaveAttribute("href", "/inbox");
  await expect(page.getByRole("button", { name: "Save to inbox" })).toHaveCount(0);

  await withSql(async (sql) => {
    expect(await sql`SELECT raw_text, kind, resolved_at FROM inbox WHERE raw_text = ${q}`)
      .toEqual([{ raw_text: q, kind: "music", resolved_at: null }]);
    expect(await sql`SELECT count(*)::int AS n FROM artists`).toEqual(before);
  });
});

test("an empty result offers Save to inbox too (AC-6)", ONCE, async ({ page }) => {
  const q = KEPT[1];
  await stubSearch(page, (query) => [200, ok(query, [])]);
  await page.goto("/music/add");
  await search(page, q);
  await expect(page.getByText(`Nothing on MusicBrainz matches “${q}”.`)).toBeVisible();
  await page.getByRole("button", { name: "Save to inbox" }).click();
  await expect(page.getByText("Saved to your Inbox.")).toBeVisible();
  await withSql(async (sql) => {
    expect(await sql`SELECT kind FROM inbox WHERE raw_text = ${q}`).toEqual([{ kind: "music" }]);
  });
});

test("Genesis lists both artists with their notes; the followed one shows its state and Open, not Add (AC-2)", ONCE, async ({ page }) => {
  await stubSearch(page, (q) => [200, ok(q, GENESIS)]);
  await page.goto("/music/add");
  await search(page, "Genesis");
  const rows = results(page).getByRole("listitem");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toHaveAccessibleName("Genesis UK rock band");
  await expect(rows.nth(1)).toHaveAccessibleName("Genesis US hardcore band");

  await expect(rows.nth(0).getByRole("button", { name: "Add Genesis (UK rock band)" })).toBeVisible();
  await expect(rows.nth(0).locator(".bdg")).toHaveCount(0);
  await expect(rows.nth(1).getByRole("button", { name: /^Add/ })).toHaveCount(0);
  await expect(rows.nth(1).locator(".bdg")).toHaveText("◐listening");
  await expect(rows.nth(1).getByRole("button", { name: "Open Genesis (US hardcore band)" })).toBeVisible();
});

test("a follow opens the trim with studio albums on; EPs adds the EPs; Not for me takes one off, with Undo (AC-3)", ONCE, async ({ page }) => {
  await seedCache();
  await page.goto("/music/add");
  await search(page, "Genesis");
  await results(page).getByRole("button", { name: "Add Genesis (UK rock band)" }).click();

  await expect(trim(page)).toBeVisible();
  await expect(trim(page).getByRole("heading", { name: "Following Genesis" })).toBeFocused();
  await expect(chip(page, "Studio albums")).toHaveAttribute("aria-pressed", "true");
  for (const off of ["EPs", "Singles", "Live", "Compilations"]) await expect(chip(page, off)).toHaveAttribute("aria-pressed", "false");
  await expect(albums(page).locator(".rt")).toHaveText(TITLES);
  // The only type on can't go off: a follow keeps at least one (D-248).
  await expect(chip(page, "Studio albums")).toHaveAttribute("aria-disabled", "true");
  expect(await stored()).toEqual({
    follow: { state: "want", release_types: ["studio"] },
    albums: { Trespass: "to_listen", "Nursery Cryme": "to_listen", Foxtrot: "to_listen" },
  });

  await chip(page, "EPs").click();
  await expect(chip(page, "EPs")).toHaveAttribute("aria-pressed", "true");
  await expect(albums(page).locator(".rt")).toHaveText([...TITLES, "Spot the Pigeon", "Three by Three"]);
  expect((await stored()).follow).toEqual({ state: "want", release_types: ["studio", "ep"] });

  await albums(page).getByRole("button", { name: "Not for me: Nursery Cryme" }).click();
  await expect(albums(page).locator(".rt")).toHaveText(["Trespass", "Foxtrot", "Spot the Pigeon", "Three by Three"]);
  // Focus goes to the row that took its place, not to the top of the page.
  await expect(albums(page).getByRole("button", { name: "Not for me: Foxtrot" })).toBeFocused();
  await expect(toast(page)).toContainText("Nursery Cryme taken off");
  expect((await stored()).albums["Nursery Cryme"]).toBe("not_for_me");
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(albums(page).locator(".rt")).toHaveText([...TITLES, "Spot the Pigeon", "Three by Three"]);
  expect((await stored()).albums["Nursery Cryme"]).toBe("to_listen");

  // Done goes back to the results, where the artist now shows its state and Open, which brings the trim back.
  await trim(page).getByRole("button", { name: "Done" }).click();
  await expect(trim(page)).toHaveCount(0);
  const row = results(page).getByRole("listitem").nth(0);
  await expect(row.locator(".bdg")).toHaveText("following");
  await row.getByRole("button", { name: "Open Genesis (UK rock band)" }).click();
  await expect(chip(page, "EPs")).toHaveAttribute("aria-pressed", "true");
  await expect(albums(page).getByRole("listitem")).toHaveCount(5);
});

test("the follow's toast names the artist and its Undo removes the follow, after a chip too (AC-3)", ONCE, async ({ page }) => {
  await seedCache();
  await page.goto("/music/add");
  await search(page, "Genesis");
  const add = results(page).getByRole("button", { name: "Add Genesis (UK rock band)" });
  await add.click();
  await expect(toast(page)).toContainText("Following Genesis");
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(add).toBeVisible();
  await expect(trim(page)).toHaveCount(0);
  expect(await stored()).toEqual({ follow: null, albums: {} });

  // The server refuses the follow's own change once the types moved on: the Undo takes the chip back first.
  await add.click();
  await chip(page, "Live").click();
  await expect(albums(page).locator(".rt")).toHaveText([...TITLES, "Seconds Out"]);
  await expect(toast(page)).toContainText("Following Genesis");
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(add).toBeVisible();
  await expect(toast(page).getByText(/Couldn't undo/)).toHaveCount(0);
  expect(await stored()).toEqual({ follow: null, albums: {} });
});

test("a failed follow says so with Retry and leaves the row as it was; Retry follows (AC-3)", ONCE, async ({ page }) => {
  await seedCache();
  let failed = false;
  await page.route(FOLLOW, (route) => {
    if (failed) return route.fallback();
    failed = true;
    return json(route, 502, { status: "error", reason: "failed" });
  });
  await page.goto("/music/add");
  await search(page, "Genesis");
  const add = results(page).getByRole("button", { name: "Add Genesis (UK rock band)" });
  await add.click();
  await expect(toast(page)).toContainText("Couldn't add Genesis. Nothing was added.");
  await expect(add).toBeVisible();
  expect((await stored()).follow).toBeNull();
  await toast(page).getByRole("button", { name: "Retry" }).click();
  await expect(trim(page)).toBeVisible();
  expect((await stored()).follow).toEqual({ state: "want", release_types: ["studio"] });
});

test("a chip's Retry turns its own type on and leaves a later chip alone; an emptied box closes the trim (AC-3)", ONCE, async ({ page }) => {
  await seedCache();
  await page.goto("/music/add");
  await search(page, "Genesis");
  await results(page).getByRole("button", { name: "Add Genesis (UK rock band)" }).click();
  await expect(chip(page, "EPs")).toBeVisible();
  await page.route(FOLLOW, (route) => json(route, 502, { status: "error", reason: "failed" }), { times: 1 });
  await chip(page, "EPs").click();
  await expect(toast(page)).toContainText("Couldn't change what you keep of Genesis. Nothing changed.");
  await chip(page, "Live").click();
  await expect(chip(page, "Live")).toHaveAttribute("aria-pressed", "true");
  await toast(page).getByRole("button", { name: "Retry" }).click();
  await expect(chip(page, "EPs")).toHaveAttribute("aria-pressed", "true");
  await expect(chip(page, "Live")).toHaveAttribute("aria-pressed", "true");
  expect((await stored()).follow).toEqual({ state: "want", release_types: ["studio", "ep", "live"] });

  await box(page).fill("");
  await expect(trim(page)).toHaveCount(0);
});

test("a toast's Undo or Retry pressed while a chip is being written waits for it, then runs (AC-3)", ONCE, async ({ page }) => {
  await seedCache();
  await page.goto("/music/add");
  await search(page, "Genesis");
  await results(page).getByRole("button", { name: "Add Genesis (UK rock band)" }).click();
  await expect(chip(page, "EPs")).toBeVisible();
  /** Every write as it leaves, in order; a chip's is held until its `release`. */
  const sent: string[] = [];
  let release = () => {};
  page.on("request", (r) => { if (/\/api\/music\/(artists|not-for-me)$/.test(r.url())) sent.push(`${r.method()} ${r.url().split("/").pop()}`); });
  const holdOne = async () => {
    const held = new Promise<void>((done) => { release = done; });
    await page.route(FOLLOW, async (route) => { await held; await route.fallback(); }, { times: 1 });
  };

  // *Not for me*'s Undo, pressed while EPs is out.
  await albums(page).getByRole("button", { name: "Not for me: Foxtrot" }).click();
  await expect(toast(page)).toContainText("Foxtrot taken off");
  await holdOne();
  await chip(page, "EPs").click();
  await expect.poll(() => sent).toEqual(["POST not-for-me", "POST artists"]);
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(toast(page)).not.toContainText("Foxtrot taken off");
  expect(sent).toEqual(["POST not-for-me", "POST artists"]);
  release();
  await expect(albums(page).locator(".rt")).toHaveText([...TITLES, "Spot the Pigeon", "Three by Three"]);
  expect(sent).toEqual(["POST not-for-me", "POST artists", "DELETE not-for-me"]);
  expect((await stored()).albums.Foxtrot).toBe("to_listen");

  // A failed chip's Retry, pressed while a later chip is out: both end up on.
  await page.route(FOLLOW, (route) => json(route, 502, { status: "error", reason: "failed" }), { times: 1 });
  await chip(page, "Singles").click();
  await expect(toast(page)).toContainText("Couldn't change what you keep of Genesis");
  await holdOne();
  sent.length = 0;
  await chip(page, "Live").click();
  await expect.poll(() => sent).toEqual(["POST artists"]);
  await toast(page).getByRole("button", { name: "Retry" }).click();
  release();
  await expect(chip(page, "Singles")).toHaveAttribute("aria-pressed", "true");
  await expect(chip(page, "Live")).toHaveAttribute("aria-pressed", "true");
  expect((await stored()).follow).toEqual({ state: "want", release_types: ["studio", "ep", "single", "live"] });
});

test("a follow answered while the box has focus opens the trim and leaves focus there (AC-3)", ONCE, async ({ page }) => {
  await seedCache();
  let release = () => {};
  const held = new Promise<void>((done) => { release = done; });
  await page.route(FOLLOW, async (route) => { await held; await route.fallback(); });
  await page.goto("/music/add");
  await search(page, "Genesis");
  await results(page).getByRole("button", { name: "Add Genesis (UK rock band)" }).click();
  await box(page).focus();
  release();
  await expect(trim(page)).toBeVisible();
  await expect(box(page)).toBeFocused();
});

test("a follow whose answer was lost: Retry's Undo leaves the artist followed, as the row says (AC-3)", ONCE, async ({ page }) => {
  await seedCache();
  await page.route(FOLLOW, async (route) => {
    await route.fetch(); // the server follows; the answer never arrives
    await json(route, 502, { status: "error", reason: "failed" });
  }, { times: 1 });
  await page.goto("/music/add");
  await search(page, "Genesis");
  await results(page).getByRole("button", { name: "Add Genesis (UK rock band)" }).click();
  await expect(toast(page)).toContainText("Couldn't add Genesis");
  await toast(page).getByRole("button", { name: "Retry" }).click();
  await expect(trim(page)).toBeVisible();
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(trim(page)).toHaveCount(0);
  await expect(results(page).getByRole("button", { name: "Open Genesis (UK rock band)" })).toBeVisible();
  expect((await stored()).follow).toEqual({ state: "want", release_types: ["studio"] });
});

test("?q=Genesis&note= fills the box, asks nothing until Search, and the follow takes the note out of the Inbox (AC-4)", ONCE, async ({ page }) => {
  await seedCache();
  const [{ id }] = await withSql((sql) => sql`INSERT INTO inbox (user_id, raw_text, kind)
    VALUES (${E2E_USER}, ${KEPT[2]}, 'music') RETURNING id`);
  await page.goto("/inbox");
  await expect(page.getByRole("link", { name: `Resolve: ${KEPT[2]}` })).toHaveAttribute("href", /^\/music\/add\?q=.*&note=\d+$/);

  const asked: string[] = [];
  page.on("request", (r) => { if (r.url().includes("/api/music/")) asked.push(new URL(r.url()).pathname); });
  await page.goto(`/music/add?q=Genesis&note=${id}`);
  await hydrated(box(page));
  await expect(box(page)).toHaveValue("Genesis");
  // Past the 500 ms pause a typed query would have gone out: this one is only the box's starting text.
  await page.waitForTimeout(1200);
  expect(asked).toEqual([]);

  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(results(page).getByRole("listitem")).toHaveCount(2);
  expect(asked).toEqual(["/api/music/search"]);
  await results(page).getByRole("button", { name: "Add Genesis (UK rock band)" }).click();
  await expect(trim(page)).toBeVisible();
  const note = () => withSql(async (sql) => {
    const [row] = await sql`SELECT i.resolved_at IS NOT NULL AS resolved, a.mbid FROM inbox i LEFT JOIN artists a ON a.id = i.artist_id WHERE i.id = ${id}`;
    return { ...row };
  });
  expect(await note()).toEqual({ resolved: true, mbid: UK });
  // The follow's Undo reopens the note, so the next follow sends it again.
  await toast(page).getByRole("button", { name: "Undo" }).click();
  const again = results(page).getByRole("button", { name: "Add Genesis (UK rock band)" });
  await expect(again).toBeVisible();
  expect(await note()).toEqual({ resolved: false, mbid: null });
  await again.click();
  await expect(trim(page)).toBeVisible();
  expect(await note()).toEqual({ resolved: true, mbid: UK });
  await page.goto("/inbox");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(KEPT[2])).toHaveCount(0);
});

test("rate-limited counts MusicBrainz's wait down, holds the search, and retries once at 0 (AC-6)", ONCE, async ({ page }) => {
  const asked = await stubSearch(page, (q, n) => n === 1
    ? [429, { status: "rate_limited", retryIn: 2 }, { "Retry-After": "2" }]
    : [200, ok(q, GENESIS)]);
  await page.goto("/music/add");
  await search(page, "genesis");
  await expect(page.getByText(/MusicBrainz is busy\. Retrying in/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Save to inbox" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Search", exact: true })).toHaveAttribute("aria-disabled", "true");
  await expect(results(page).getByRole("listitem")).toHaveCount(2, { timeout: 8_000 });
  expect(asked).toEqual(["genesis", "genesis"]);
});

test("with nothing followed, /music is the search and three examples, with no no-items text; followed, the examples go (AC-5)", ONCE, async ({ page }) => {
  await seedCache();
  await withSql(async (sql) => {
    expect(await sql`SELECT count(*)::int AS n FROM artist_follows`).toEqual([{ n: 0 }]);
  });
  await page.goto("/music");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Music");
  await expect(page.getByText("Albums by the artists you follow.")).toBeVisible();
  const first = box(page, "Find an artist");
  await expect(first).toBeVisible();
  // Full width: the box and Search fill the column.
  const widths = await page.locator(".isearch").evaluate((el) => [el.getBoundingClientRect().width, el.closest("main")!.clientWidth]);
  expect(widths[0]).toBeGreaterThan(widths[1] * 0.85);
  const examples = page.getByRole("group", { name: "Example searches" }).getByRole("button");
  await expect(examples).toHaveText(["Genesis", "Radiohead", "Nina Simone"]);
  await expect(page.getByText(/no items|no artists|nothing/i)).toHaveCount(0);
  await expect(page.locator(".slate, .actionbar.thumb")).toHaveCount(0);
  await expect(page.getByText("Catalogue from MusicBrainz.")).toBeVisible();

  await hydrated(examples.first());
  await examples.first().click();
  await expect(first).toHaveValue("Genesis");
  await results(page).getByRole("button", { name: "Add Genesis (UK rock band)" }).click();
  await expect(trim(page)).toBeVisible();
  await page.reload();
  await expect(box(page)).toBeVisible();
  await expect(page.getByRole("group", { name: "Example searches" })).toHaveCount(0);
});

test("at 360 Switch medium lists the four media and Music opens /music; at 1280 the sidebar's Media list has Music (AC-5)", ONCE, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/books/list");
  const button = page.locator(".bar .medbtn");
  await hydrated(button);
  await button.click();
  const sheet = page.getByRole("dialog", { name: "Switch medium" });
  await expect(sheet.getByRole("link")).toHaveText(["Comics", "Books", "Watch", "Music"]);
  await sheet.getByRole("link", { name: "Music" }).click();
  await page.waitForURL("**/music");
  await expect(button).toHaveAccessibleName("Music, switch medium");

  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.locator(".side .side-media .mrow")).toHaveText(["Comics", "Books", "Watch", "Music"]);
});

test("every state is drawn and meets the floor: loading, results, the trim, rate-limited, error, empty (AC-6)", FLOOR, async ({ page }, info) => {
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
  await page.route(SEARCH, async (route) => { await gate; await json(route, 200, ok("genesis", GENESIS)); });
  await page.goto("/music/add");
  await expect(page.getByRole("heading", { level: 1, name: "Add" })).toBeVisible();
  await search(page, "genesis");
  await expect(page.getByText("Searching artists…")).toBeVisible();
  await expect(page.locator(".row.res .sk")).not.toHaveCount(0);
  await floor("music-add-loading");

  release();
  await expect(results(page).getByRole("listitem")).toHaveCount(2);
  expect(await small(".wres .res-add")).toEqual([]);
  await floor("music-add-results");

  // The trim, on the followed artist's answer: a listened album says so, with no Not for me.
  const album = (n: number, title: string, releaseType: string, status = "to_listen") =>
    ({ id: `genesis-2-${n}`, title, releaseType, releaseYear: 1990 + n, status });
  await page.route(FOLLOW, (route) => json(route, 200, {
    ok: true, artistId: "genesis-2", name: NAME, disambiguation: "US hardcore band", created: false, state: "listening",
    releaseTypes: ["studio", "ep"], note: null, change: {},
    albums: [album(1, "A Long Studio Album Title That Wraps On A Phone At Three Hundred And Sixty", "studio"),
      album(2, "Second", "studio", "listened"), album(3, "An EP", "ep"), album(4, "Hidden", "studio", "not_for_me"), album(5, "Live", "live")],
  }));
  await results(page).getByRole("button", { name: "Open Genesis (US hardcore band)" }).click();
  await expect(albums(page).getByRole("listitem")).toHaveCount(3);
  await expect(albums(page).getByRole("button", { name: "Not for me: Second" })).toHaveCount(0);
  expect(await small(".mtrim button")).toEqual([]);
  await floor("music-add-trim");

  // Rate-limited: amber, held, with its countdown.
  await page.unroute(SEARCH);
  await page.route(SEARCH, (route) => json(route, 429, { status: "rate_limited", retryIn: 30 }, { "Retry-After": "30" }));
  await box(page).fill("genesis p-orridge");
  await box(page).press("Enter");
  await expect(page.getByText(/MusicBrainz is busy\. Retrying in/)).toBeVisible();
  // A new search closes the trim.
  await expect(trim(page)).toHaveCount(0);
  expect(await small(".slate.keep .btn")).toEqual([]);
  await floor("music-add-rate-limited");

  // Error: the grey ×, never ⚠, never red, with Try again and Save to inbox.
  await page.reload();
  await page.unroute(SEARCH);
  await page.route(SEARCH, (route) => json(route, 502, { status: "error", reason: "failed" }));
  await search(page, "ashgrove static");
  const line = page.locator(".statusline.err");
  await expect(line.locator(".x")).toHaveText("×");
  await expect(page.getByText("⚠")).toHaveCount(0);
  const x = await line.locator(".x").evaluate((el) => getComputedStyle(el).color);
  expect(x).toBe(await tokenColour(page, "--muted"));
  expect(x).not.toBe(await tokenColour(page, "--danger"));
  expect(await small(".statusline .btn, .slate.keep .btn")).toEqual([]);
  await floor("music-add-error");

  // Empty result.
  await page.unroute(SEARCH);
  await page.route(SEARCH, (route) => json(route, 200, ok("zzzz", [])));
  await box(page).fill("zzzz");
  await box(page).press("Enter");
  await expect(page.getByText("Nothing on MusicBrainz matches “zzzz”.")).toBeVisible();
  await floor("music-add-empty");
});

// /music's first run is a dashboard's empty state, a feel-pass surface (design §10): FEEL adds 412 to the layouts.
test("the first run meets the floor at every layout (AC-6)", FEEL, async ({ page }, info) => {
  await page.goto("/music");
  await hydrated(box(page, "Find an artist"));
  const small = await page.locator(".wex .btn, .isearch .btn, .isearch input").evaluateAll((els) =>
    els.filter((el) => el.getBoundingClientRect().height < ((innerWidth < 768) ? 44 : 24)).map((el) => el.textContent));
  expect(small).toEqual([]);
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "music-first-run");
});

test("the loading skeletons stop shimmering under prefers-reduced-motion (AC-6)", FLOOR_MOTION, async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  await page.route(SEARCH, async (route) => { await gate; await json(route, 200, ok("genesis", GENESIS)); });
  await page.goto("/music/add");
  await search(page, "genesis");
  await expect(page.locator(".row.res .sk").first()).toBeVisible();
  const reduced = await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const names = await page.locator(".row.res .sk").evaluateAll((els) => els.map((el) => getComputedStyle(el).animationName));
  expect(new Set(names)).toEqual(new Set([reduced ? "none" : "sk-pulse"]));
  release();
});
