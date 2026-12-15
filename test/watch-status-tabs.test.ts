// Task 8.8, part 1 of 3 (TASK-198; F-12, F-66, F-69; D-177, D-179, MR-D15, MR-Q8, UX-X07; frames B7–B15 in
// design/MR-B1-Watch-dashboard-2.dc.html) against the TEST database: /watch/status's three reads and what the
// page draws from them. In flight is *Watching* (shows in state `watching`, each with its next season), *Films*
// (a film `watching`) and *Waiting for a new season* (`caught_up` shows); Up next is `to_watch` films and shows,
// oldest added first, narrowed by kind and genre without reordering; Done is `watched` films and shows, most
// recent first, with `dropped` ones under *Stopped*. The roadmap Check's data clauses (AC-1), the rows (AC-2,
// AC-3) and each tab's empty slate (AC-4); the browser half is test/e2e/watch-status.spec.ts. /progress's rows
// are TASK-199's and parking TASK-200's.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";
import { film, season, show } from "./watch-fixtures";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  usePathname: () => "/watch/status",
}));
// The marks need the toast host the layout mounts; a static render has none.
vi.mock("@/components/Undo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/components/Undo")>()),
  useUndo: () => ({ push: vi.fn(), fail: vi.fn() }),
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  requireUserId: async () => "test-user",
}));

const sql = testSql();
let w: typeof import("../src/db/watch-queries");
let Page: typeof import("../src/app/watch/status/page").default;
let Panel: typeof import("../src/components/WatchStatusPanel").default;
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  w = await import("../src/db/watch-queries");
  Page = (await import("../src/app/watch/status/page")).default;
  Panel = (await import("../src/components/WatchStatusPanel")).default;
  appSql = (await import("../src/db")).sql;
});

beforeEach(async () => {
  await truncateAll(sql);
});

afterAll(async () => {
  await appSql?.end();
  await sql.end();
});

/** Every id a tab draws, so "in X only" is one assertion per tab. */
async function tabs() {
  const [flight, next, done] = await Promise.all([w.watchInFlight(), w.watchStatusNext(), w.watchDone()]);
  return {
    watching: flight.watching.map((r) => r.id),
    films: flight.films.map((r) => r.id),
    waiting: flight.waiting.map((r) => r.id),
    next: next.rows.map((r) => r.id),
    done: done.done.map((r) => r.id),
    stopped: done.stopped.map((r) => r.id),
  };
}

const page = async (params: Record<string, string> = {}) =>
  renderToStaticMarkup(await Page({ searchParams: Promise.resolve(params) }));

describe("the Check's data clauses (AC-1)", () => {
  it("a show with 1 of 3 seasons watched is in In flight only, under Watching with S2 next (AC-2)", async () => {
    await show(sql, "tv-1", 3, { name: "Andor", network: "Disney+" });
    await season(sql, "tv-1", 1, "watched", { watched: "2026-06-01" });

    expect(await tabs()).toEqual({ watching: ["tv-1"], films: [], waiting: [], next: [], done: [], stopped: [] });
    const [row] = (await w.watchInFlight()).watching;
    expect(row).toEqual(expect.objectContaining({
      id: "tv-1", name: "Andor", network: "Disney+", season_id: "tv-1-s2", next_season: 2, watched_seasons: 1, total_seasons: 3,
    }));
  });

  it("a show with every season watched, ended, is in Done with nothing written to title_status", async () => {
    await show(sql, "tv-2", 2, { name: "Fleabag", tmdbStatus: "Ended" });
    await season(sql, "tv-2", 1, "watched", { watched: "2026-03-01" });
    await season(sql, "tv-2", 2, "watched", { watched: "2026-04-10" });

    expect(await tabs()).toEqual({ watching: [], films: [], waiting: [], next: [], done: ["tv-2"], stopped: [] });
    expect((await w.watchDone()).done).toEqual([expect.objectContaining({
      kind: "tv", id: "tv-2", name: "Fleabag", last_season: 2, watched_on: "2026-04-10", year: 2026,
    })]);
    // Reading the screen writes nothing: the show's state is derived from its seasons (2.20).
    await page({ tab: "done" });
    expect(await sql`SELECT * FROM title_status WHERE title_id = 'tv-2'`).toEqual([]);
  });

  it("a returning show with every season watched is under Waiting for a new season, not in Done (AC-2)", async () => {
    await show(sql, "tv-3", 2, { name: "Severance", tmdbStatus: "Returning Series", network: "Apple TV+" });
    await season(sql, "tv-3", 1, "watched", { watched: "2026-01-01" });
    await season(sql, "tv-3", 2, "watched", { watched: "2026-02-01" });
    await show(sql, "tv-4", 1, { name: "Shōgun", tmdbStatus: "In Production" });
    await season(sql, "tv-4", 1, "watched", { watched: "2026-02-02" });

    expect(await tabs()).toEqual({ watching: [], films: [], waiting: ["tv-3", "tv-4"], next: [], done: [], stopped: [] });
    expect((await w.watchInFlight()).waiting[0]).toEqual(expect.objectContaining({ id: "tv-3", name: "Severance", last_season: 2 }));
  });

  it("a dropped film and a dropped show appear only under Stopped; a parked or removed title is on no tab", async () => {
    await film(sql, "movie-5", { name: "Tenet", status: "dropped" });
    await show(sql, "tv-6", 4, { name: "The Walking Dead", dropped: true });
    await season(sql, "tv-6", 1, "watched", { watched: "2026-01-01" });
    await film(sql, "movie-7", { name: "Parked film", status: "to_watch" });
    await sql`UPDATE title_status SET status = 'parked', parked_on = '2026-05-01' WHERE title_id = 'movie-7'`;
    await film(sql, "movie-8", { name: "Removed film", status: "watching", deleted: true });

    expect(await tabs()).toEqual({ watching: [], films: [], waiting: [], next: [], done: [], stopped: ["movie-5", "tv-6"] });
    expect((await w.watchDone()).stopped).toEqual([
      expect.objectContaining({ kind: "movie", id: "movie-5", name: "Tenet" }),
      expect.objectContaining({ kind: "tv", id: "tv-6", name: "The Walking Dead", watched_seasons: 1 }),
    ]);
  });

  it("the genre narrows Up next without reordering it; the kind narrows it too; a started title is not in it", async () => {
    await film(sql, "movie-1", { added: "2026-01-01", genres: ["Drama"] });
    await show(sql, "tv-2", 1, { added: "2026-01-02", genres: ["Comedy"] });
    await film(sql, "movie-3", { added: "2026-01-03", genres: ["Drama", "Thriller"], status: "to_watch" });
    await show(sql, "tv-4", 2, { added: "2026-01-04", genres: ["Comedy", "Drama"] });
    await film(sql, "movie-5", { added: "2026-01-05", genres: ["Thriller"] });
    await show(sql, "tv-6", 3, { added: "2026-01-06", genres: ["Drama"] });
    // Started, so In flight here, never Up next (the dashboard's Up next holds tv-7; this tab doesn't).
    await show(sql, "tv-7", 3, { added: "2025-12-01", genres: ["Drama"] });
    await season(sql, "tv-7", 1, "watched", { watched: "2026-01-10" });
    await film(sql, "movie-8", { added: "2025-12-02", genres: ["Drama"], status: "watching" });

    const all = await w.watchStatusNext();
    expect(all.rows.map((r) => r.id)).toEqual(["movie-1", "tv-2", "movie-3", "tv-4", "movie-5", "tv-6"]);
    const drama = await w.watchStatusNext({ genre: "Drama" });
    expect(drama.rows.map((r) => r.id)).toEqual(["movie-1", "movie-3", "tv-4", "tv-6"]);
    // The chips count the queue for the kind before the genre narrows it, so choosing one hides none.
    expect(drama.genres).toEqual([
      { genre: "Drama", titles: 4 }, { genre: "Comedy", titles: 2 }, { genre: "Thriller", titles: 2 },
    ]);
    expect((await w.watchStatusNext({ kind: "tv" })).rows.map((r) => r.id)).toEqual(["tv-2", "tv-4", "tv-6"]);
    expect((await w.watchStatusNext({ kind: "movie", genre: "Thriller" })).rows.map((r) => r.id)).toEqual(["movie-3", "movie-5"]);
    expect(all.rows.find((r) => r.id === "tv-6")).toEqual(expect.objectContaining({
      kind: "tv", next_season: 1, total_seasons: 3, added_on: "2026-01-06",
    }));
    expect((await tabs()).watching).toEqual(["tv-7"]);
    expect((await tabs()).films).toEqual(["movie-8"]);
  });
});

describe("the rows (AC-2, AC-3)", () => {
  it("Watching is the most recently touched first, its own next season (the dashboard's Paused ones too)", async () => {
    await show(sql, "tv-1", 3, { name: "Old" });
    await season(sql, "tv-1", 1, "watched", { watched: "2025-01-01" });
    await show(sql, "tv-2", 3, { name: "New" });
    await season(sql, "tv-2", 1, "watched", { watched: "2026-05-01" });
    await season(sql, "tv-2", 2, "watching", { started: "2026-06-01" });
    await show(sql, "tv-3", 2, { name: "Undated" });
    await season(sql, "tv-3", 1, "watched", { event: false });

    const { watching } = await w.watchInFlight();
    expect(watching.map((r) => [r.id, r.next_season, r.season_id])).toEqual([
      ["tv-2", 2, "tv-2-s2"], ["tv-1", 2, "tv-1-s2"], ["tv-3", 2, "tv-3-s2"],
    ]);
  });

  it("Done is the most recent first, a film by its latest watch, the undated last", async () => {
    await film(sql, "movie-1", { name: "Rewatched", status: "watched", watched: ["2025-02-01", "2026-05-01"] });
    await film(sql, "movie-2", { name: "Undated", status: "watched", watched: [null] });
    await show(sql, "tv-3", 1, { name: "Show" });
    await season(sql, "tv-3", 1, "watched", { watched: "2026-03-01" });
    await sql`UPDATE title_status SET rating = 4.5 WHERE title_id = 'movie-1'`;

    const { done } = await w.watchDone();
    expect(done.map((r) => [r.id, r.watched_on, r.year])).toEqual([
      ["movie-1", "2026-05-01", 2026], ["tv-3", "2026-03-01", 2026], ["movie-2", null, null],
    ]);
    expect(done[0]).toEqual(expect.objectContaining({ kind: "movie", rating: 4.5, last_season: null }));
  });

  it("the page draws In flight's three groups: S2 next on Watching, and Waiting grey with its last season (AC-2)", async () => {
    await show(sql, "tv-1", 3, { name: "Andor", network: "Disney+" });
    await season(sql, "tv-1", 1, "watched", { watched: "2026-06-01" });
    await film(sql, "movie-2", { name: "Sinners", status: "watching", year: 2025 });
    await show(sql, "tv-3", 2, { name: "Severance", tmdbStatus: "Returning Series" });
    await season(sql, "tv-3", 1, "watched", { watched: "2026-01-01" });
    await season(sql, "tv-3", 2, "watched", { watched: "2026-02-01" });

    const html = await page();
    expect(html).toContain('aria-selected="true"');
    expect(html).toMatch(/In flight <span class="n mono">3<\/span>/);
    expect(html).toContain("S2 next · 1 of 3 seasons · Disney+");
    expect(html).toContain("Mark S2 watched");
    expect(html).toContain("Film · 2025 · 2h");
    expect(html).toContain("Mark watched");
    expect(html).toMatch(/<section[^>]*data-flight="waiting"/);
    expect(html).toContain("S2 watched · returning");
    expect(html).toMatch(/class="bdg dn"[^>]*>returning</);
    // Waiting has no verb: the only marks are Andor's and Sinners'.
    expect(html.match(/<button[^>]*>Mark (S\d+ )?watched<\/button>/g)).toEqual([
      expect.stringContaining('aria-label="Mark S2 watched, Andor"'), expect.stringContaining('aria-label="Mark watched, Sinners"'),
    ]);
  });

  it("Done's Stopped is collapsed and lists the dropped film and show, each with a grey dropped badge (AC-3)", async () => {
    await film(sql, "movie-5", { name: "Tenet", status: "dropped", year: 2020 });
    await show(sql, "tv-6", 4, { name: "The Walking Dead", dropped: true });
    await season(sql, "tv-6", 1, "watched", { watched: "2026-01-01" });

    const html = await page({ tab: "done" });
    const stopped = /<details class="stopped">([\s\S]*?)<\/details>/.exec(html);
    expect(stopped, "Stopped is a closed <details>").not.toBeNull();
    expect(html).not.toMatch(/<details class="stopped" open/);
    expect(stopped![1]).toContain("Tenet");
    expect(stopped![1]).toContain("The Walking Dead");
    expect(stopped![1]).toContain("Dropped after S1");
    expect(stopped![1].match(/class="bdg dn"[^>]*>dropped</g)).toHaveLength(2);
    // Nothing --danger: the badge is the grey one.
    expect(html).not.toMatch(/danger/);
  });
});

describe("each tab's empty slate (AC-4)", () => {
  const empty = { inFlight: { watching: [], films: [], waiting: [] }, next: { rows: [], genres: [] }, done: { done: [], stopped: [] }, filter: {} };
  const slates = [
    ["inflight", "Nothing on.", "Shows and films you start land here.", "/watch/status?tab=next", "Open Up next"],
    ["next", "Nothing to watch next.", "Add a film or a show you mean to watch.", "/watch/add", "Add a title"],
    ["done", "Nothing watched yet.", "Finished seasons and films land here, by year.", "/watch/status?tab=inflight", "Go to In flight"],
  ] as const;

  it.each(slates)("%s: its title, its reason and one primary action", async (tab, title, reason, href, label) => {
    const html = renderToStaticMarkup(createElement(Panel, { ...empty, tab, imageBase: "https://image.tmdb.org/t/p/" }));
    expect(html).toContain(`<div class="slate"><b>${title}</b><p>${reason}</p>`);
    expect(html.match(/class="btn sm"/g)).toHaveLength(1);
    expect(html).toContain(`href="${href.replace(/&/g, "&amp;")}"`);
    expect(html).toContain(`>${label}</a>`);
  });

  it("the page draws them with nothing tracked, every count 0", async () => {
    for (const [tab, title] of slates) {
      const html = await page({ tab });
      expect(html, tab).toContain(`<b>${title}</b>`);
      expect(html.match(/<span class="n mono">0<\/span>/g), tab).toHaveLength(3);
    }
  });
});

// TASK-199 (the plan's decision 1, TASK-198's open question): which season is a show's "next". One rule on every
// screen: the season under way, else the first not watched. The status tab, the dashboard's Paused and /progress.
describe("a show's next season is one rule on every screen (TASK-199)", () => {
  it("S1 watched, S2 not begun, S3 watching: In flight says S3, as Paused does, with the season its verb marks", async () => {
    await show(sql, "tv-skip", 4, { name: "Skip" });
    await season(sql, "tv-skip", 1, "watched", { watched: "2026-01-01" });
    await season(sql, "tv-skip", 3, "watching", { started: "2026-01-15" });

    const [row] = (await w.watchInFlight()).watching;
    expect(row).toMatchObject({ id: "tv-skip", next_season: 3, season_id: "tv-skip-s3", watched_seasons: 1, total_seasons: 4 });
    const [paused] = await w.watchPaused("2026-12-01");
    expect(paused).toMatchObject({ id: "tv-skip", season_number: 3, season_id: "tv-skip-s3" });
    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("S3 next · 1 of 4 seasons");
    expect(html).not.toContain("S2 next");
  });

  it("with no season under way it is the first not watched, as before", async () => {
    await show(sql, "tv-plain", 3, { name: "Plain" });
    await season(sql, "tv-plain", 1, "watched", { watched: "2026-01-01" });
    await season(sql, "tv-plain", 2, "watched", { watched: "2026-02-01" });
    const [row] = (await w.watchInFlight()).watching;
    expect(row).toMatchObject({ next_season: 3, season_id: "tv-plain-s3" });
  });

  it("the lowest season under way wins when two are", async () => {
    await show(sql, "tv-two", 4, { name: "Two" });
    await season(sql, "tv-two", 2, "watching", { started: "2026-01-15" });
    await season(sql, "tv-two", 4, "watching", { started: "2026-01-20" });
    expect((await w.watchInFlight()).watching[0]).toMatchObject({ next_season: 2 });
  });
});
