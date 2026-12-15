// Task 8.9, part 1 of 3 (TASK-203, F-54; data model 2.5b, 2.20; D-74, D-91, MR-Q8, MR-Q22) against the TEST database,
// with TMDB replaced by a stubbed fetch that counts its calls and answers with test/fixtures/tmdb-tv-*.json:
// *Check for new seasons* (POST /api/watch/seasons) re-reads each show that is still running, adds the seasons TMDB
// now lists, updates `tmdb_status` and stamps `titles.fetched_at`, and touches no status row, season or rating, so a
// caught-up show is `watching` again by `show_progress`. No page render calls TMDB. Where to watch is TASK-204's
// (test/where-to-watch.test.ts), its screen TASK-205's; the line and the toast's words are
// test/check-new-seasons.test.tsx, the browser half test/e2e/check-new-seasons.spec.ts.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";
import THREE from "./fixtures/tmdb-tv-three-seasons.json";
import TWO from "./fixtures/tmdb-tv-two-seasons.json";
import { season, show } from "./watch-fixtures";

const USER = "test-user";
const KEY = "tmdb-test-key-3d7b02e9";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
  requireUserId: async () => USER,
}));

const sql = testSql();
let api: typeof import("../src/app/api/watch/seasons/route");
let appSql: { end: () => Promise<void> };

/** Severance: the fixtures name it, and TMDB lists it with 2 seasons (stored) and then 3. */
const SEVERANCE = `tv-${TWO.id}`;
/** Two more shows no fixture answers for: one Ended, one Canceled. */
const ENDED = "tv-9101";
const CANCELED = "tv-9102";

type Call = { url: URL };
let calls: Call[];
/** TMDB's answers by path; replaced per test. */
let answers: Record<string, unknown>;
let answer: (call: Call) => Response | Promise<Response>;

function byPath({ url }: Call): Response {
  const path = url.pathname.replace(/^\/3\//, "");
  return path in answers ? Response.json(answers[path]) : Response.json({ status_code: 34 }, { status: 404 });
}

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  api = await import("../src/app/api/watch/seasons/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  vi.unstubAllGlobals();
  delete process.env.TMDB_API_KEY;
  await appSql?.end();
  await sql.end();
});

beforeEach(async () => {
  process.env.TMDB_API_KEY = KEY;
  calls = [];
  answers = { [`tv/${TWO.id}`]: THREE };
  answer = byPath;
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    if (url.origin !== "https://api.themoviedb.org") throw new Error(`unexpected fetch ${url}`);
    const call = { url };
    calls.push(call);
    return answer(call);
  }));
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
});

/** Severance as it was stored a year ago: two seasons, both watched (rated), the show returning: caught up. */
async function caughtUp(id = SEVERANCE) {
  await show(sql, id, 2, { name: "Severance", tmdbStatus: "Returning Series", year: 2022 });
  await sql`UPDATE titles SET fetched_at = now() - interval '3 days' WHERE id = ${id}`;
  await sql`UPDATE seasons SET overview = 'The first overview.' WHERE id = ${`${id}-s1`}`;
  await season(sql, id, 1, "watched", { watched: "2025-01-10" });
  await season(sql, id, 2, "watched", { watched: "2025-03-25" });
  await sql`UPDATE season_status SET rating = 4.5 WHERE season_id = ${`${id}-s1`}`;
}

async function state(id: string) {
  const [row] = await sql`SELECT state, total_seasons, watched_seasons, next_season FROM show_progress WHERE title_id = ${id}`;
  return row;
}

type Answer = { status: number; body: Record<string, unknown>; headers: Headers };

async function check(body: unknown = {}): Promise<Answer> {
  const res = await api.POST(new Request("http://localhost/api/watch/seasons", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  }));
  return { status: res.status, body: await res.json(), headers: res.headers };
}

const asked = () => calls.map((c) => c.url.pathname);

describe("a show TMDB now lists with 3 seasons gains one row and goes back to watching (AC-1, roadmap Check)", () => {
  it("adds season 3, keeps both season statuses, and turns caught_up into watching", async () => {
    await caughtUp();
    expect(await state(SEVERANCE)).toMatchObject({ state: "caught_up", total_seasons: 2, watched_seasons: 2, next_season: null });
    const statusBefore = await sql`SELECT season_id, status, rating, watched_on::text FROM season_status ORDER BY season_id`;

    const a = await check();

    expect(a.status).toBe(200);
    expect(asked()).toEqual([`/3/tv/${TWO.id}`]);
    expect(a.body).toMatchObject({
      ok: true, total: 1, checked: 1, failed: [], remaining: [],
      found: [{ titleId: SEVERANCE, name: "Severance", seasons: [3], back: true, next: 3 }],
    });
    // One new row, season 3; the two stored ones are still there.
    const numbers = await sql`SELECT season_number FROM seasons WHERE title_id = ${SEVERANCE} AND season_number >= 1 ORDER BY 1`;
    expect(numbers.map((r) => r.season_number)).toEqual([1, 2, 3]);
    // Every status row is exactly as it was: none added for season 3, none for the show.
    expect(await sql`SELECT season_id, status, rating, watched_on::text FROM season_status ORDER BY season_id`).toEqual(statusBefore);
    expect(await sql`SELECT 1 FROM title_status WHERE title_id = ${SEVERANCE}`).toHaveLength(0);
    // The show is `watching` again, derived: season 3 is the next one.
    expect(await state(SEVERANCE)).toMatchObject({ state: "watching", total_seasons: 3, watched_seasons: 2, next_season: 3 });
  });

  it("stamps fetched_at (the line's date) and takes tmdb_status from the answer", async () => {
    await caughtUp();
    await sql`UPDATE titles SET tmdb_status = 'In Production' WHERE id = ${SEVERANCE}`;
    await check();
    const [t] = await sql`SELECT tmdb_status,
      (fetched_at AT TIME ZONE 'America/New_York')::date = (now() AT TIME ZONE 'America/New_York')::date AS today
      FROM titles WHERE id = ${SEVERANCE}`;
    expect(t).toEqual({ tmdb_status: "Returning Series", today: true });
  });

  it("a second check finds nothing new and says so", async () => {
    await caughtUp();
    await check();
    const a = await check();
    expect(a.body).toMatchObject({ ok: true, total: 1, checked: 1, found: [], failed: [], remaining: [] });
    expect((await sql`SELECT 1 FROM seasons WHERE title_id = ${SEVERANCE} AND season_number >= 1`)).toHaveLength(3);
  });

  it("a show already watching that gains a season is found but not 'back'", async () => {
    await show(sql, SEVERANCE, 2, { name: "Severance", tmdbStatus: "Returning Series" });
    await season(sql, SEVERANCE, 1, "watched", { watched: "2025-01-10" });
    const a = await check();
    expect(a.body.found).toEqual([{ titleId: SEVERANCE, name: "Severance", seasons: [3], back: false, next: null }]);
    expect(await state(SEVERANCE)).toMatchObject({ state: "watching", next_season: 2 });
  });

  it("the sheet's press names one show and reads only it", async () => {
    await caughtUp();
    await caughtUp("tv-9300");
    answers["tv/9300"] = { ...THREE, id: 9300 };
    const a = await check({ titleIds: [SEVERANCE] });
    expect(a.body).toMatchObject({ ok: true, total: 1, checked: 1 });
    expect(asked()).toEqual([`/3/tv/${TWO.id}`]);
    expect(await state("tv-9300")).toMatchObject({ total_seasons: 2 });
  });
});

describe("only the shows still running are asked of TMDB (AC-2)", () => {
  it("an Ended show and a Canceled one are never requested; a Returning one, and one with no status, are", async () => {
    await caughtUp();
    await show(sql, ENDED, 3, { tmdbStatus: "Ended" });
    await show(sql, CANCELED, 1, { tmdbStatus: "Canceled" });
    await show(sql, "tv-9103", 1, { tmdbStatus: "In Production" });
    await show(sql, "tv-9104", 1);
    await sql`UPDATE titles SET tmdb_status = NULL WHERE id = 'tv-9104'`;
    answers["tv/9103"] = { ...TWO, id: 9103 };
    answers["tv/9104"] = { ...TWO, id: 9104 };
    const a = await check();
    expect(asked().sort()).toEqual([`/3/tv/${TWO.id}`, "/3/tv/9103", "/3/tv/9104"].sort());
    expect(a.body.total).toBe(3);
    expect(a.body.failed).toEqual([]);
  });

  it("an ended show named by id is reported, not asked; so is a removed show and a film's id is refused", async () => {
    await show(sql, ENDED, 3, { tmdbStatus: "Ended" });
    await show(sql, "tv-9105", 1, { tmdbStatus: "Returning Series", deleted: true });
    const a = await check({ titleIds: [ENDED, "tv-9105", "tv-12345"] });
    expect(calls).toEqual([]);
    expect(a.body.failed).toEqual([
      { titleId: ENDED, reason: "ended" }, { titleId: "tv-9105", reason: "not_found" }, { titleId: "tv-12345", reason: "not_found" },
    ]);
    expect((await check({ titleIds: ["movie-27205"] })).status).toBe(400);
  });

  it("a removed show is never asked, and a show with no running shows asks nothing", async () => {
    await show(sql, ENDED, 3, { tmdbStatus: "Ended" });
    await show(sql, "tv-9105", 1, { tmdbStatus: "Returning Series", deleted: true });
    const a = await check();
    expect(calls).toEqual([]);
    expect(a.body).toMatchObject({ ok: true, total: 0, checked: 0, found: [], failed: [], remaining: [] });
  });
});

describe("a refresh keeps what you marked (AC-3)", () => {
  it("rewriting season 1's overview keeps its season_status row and rating", async () => {
    await caughtUp();
    const [before] = await sql`SELECT overview FROM seasons WHERE id = ${`${SEVERANCE}-s1`}`;
    expect(before.overview).toBe("The first overview.");
    await check();
    const [s1] = await sql`SELECT overview FROM seasons WHERE id = ${`${SEVERANCE}-s1`}`;
    expect(s1.overview).toBe(THREE.seasons[1].overview);
    expect(s1.overview).not.toBe(before.overview);
    expect(await sql`SELECT status, rating, watched_on::text FROM season_status WHERE season_id = ${`${SEVERANCE}-s1`}`)
      .toEqual([{ status: "watched", rating: 4.5, watched_on: "2025-01-10" }]);
  });

  it("a season TMDB no longer lists is not deleted, and its status stays", async () => {
    await caughtUp();
    answers[`tv/${TWO.id}`] = { ...TWO, seasons: TWO.seasons.filter((s) => s.season_number !== 2) };
    await check();
    expect((await sql`SELECT 1 FROM seasons WHERE title_id = ${SEVERANCE} AND season_number = 2`)).toHaveLength(1);
    expect((await sql`SELECT 1 FROM season_status WHERE season_id = ${`${SEVERANCE}-s2`}`)).toHaveLength(1);
  });
});

describe("a check that fails writes nothing (AC-4)", () => {
  async function snapshot() {
    return {
      seasons: await sql`SELECT id, overview FROM seasons ORDER BY id`,
      titles: await sql`SELECT id, tmdb_status, fetched_at FROM titles ORDER BY id`,
      status: await sql`SELECT season_id, status, rating FROM season_status ORDER BY season_id`,
    };
  }

  it("TMDB answering 500: the show is reported failed, nothing changes, its date stays", async () => {
    await caughtUp();
    const before = await snapshot();
    answer = () => new Response("oops", { status: 500 });
    const a = await check();
    expect(a.status).toBe(200);
    expect(a.body).toMatchObject({ ok: true, total: 1, checked: 0, found: [], failed: [{ titleId: SEVERANCE, reason: "failed" }] });
    expect(await snapshot()).toEqual(before);
  });

  it("an answer that is not a show is a failure, not an empty one", async () => {
    await caughtUp();
    const before = await snapshot();
    answers[`tv/${TWO.id}`] = { id: TWO.id };
    expect((await check()).body).toMatchObject({ checked: 0, failed: [{ titleId: SEVERANCE, reason: "failed" }] });
    expect(await snapshot()).toEqual(before);
  });

  it("a 429 stops the run: nothing written, the show is remaining with the wait", async () => {
    await caughtUp();
    const before = await snapshot();
    answer = () => new Response("{}", { status: 429, headers: { "Retry-After": "7" } });
    const a = await check();
    expect(a.status).toBe(200);
    expect(a.body).toEqual({ ok: true, total: 1, checked: 0, found: [], failed: [], remaining: [SEVERANCE], retryIn: 7 });
    expect(await snapshot()).toEqual(before);
  });

  it("no key set answers 503 and asks nothing", async () => {
    await caughtUp();
    delete process.env.TMDB_API_KEY;
    expect((await check()).status).toBe(503);
    expect(calls).toEqual([]);
  });

  it("a malformed body is a 400", async () => {
    for (const body of [{ titleId: "tv-1" }, { titleIds: [] }, { titleIds: "tv-1" }, { titleIds: ["tv-x"] }, [], "tv-1",
      { titleIds: Array.from({ length: 51 }, (_, i) => `tv-${i + 1}`) }]) {
      expect((await check(body)).status, JSON.stringify(body).slice(0, 60)).toBe(400);
    }
    expect(calls).toEqual([]);
  });
});

describe("a long run is within TMDB's rate and stops cleanly", () => {
  const many = Array.from({ length: 12 }, (_, i) => `tv-${9500 + i}`);

  beforeEach(async () => {
    for (const id of many) {
      await show(sql, id, 1, { tmdbStatus: "Returning Series", name: id });
      answers[`tv/${id.slice(3)}`] = { ...TWO, id: Number(id.slice(3)), name: id };
    }
  });

  it("asks ten at a time and stops at the first 429: what was answered is saved, the rest remains", async () => {
    const limited = many[2];
    const inner = answer;
    answer = (call) => call.url.pathname === `/3/tv/${limited.slice(3)}`
      ? new Response("{}", { status: 429, headers: { "Retry-After": "3" } }) : inner(call);
    const a = await check();
    // The first ten are asked together; the eleventh and twelfth never are.
    expect(calls).toHaveLength(10);
    expect(a.body).toMatchObject({ total: 12, checked: 9, remaining: [limited, ...many.slice(10)], retryIn: 3 });
    // TWO lists seasons 1 and 2, so each saved show gained season 2.
    expect(a.body.found).toHaveLength(9);
    expect((await sql`SELECT 1 FROM seasons WHERE title_id = ${many[0]} AND season_number = 2`)).toHaveLength(1);
    expect((await sql`SELECT 1 FROM seasons WHERE title_id = ${limited} AND season_number = 2`)).toHaveLength(0);
  });

  it("sending `remaining` again finishes the run", async () => {
    const [x, y] = [many[10], many[11]];
    const a = await check({ titleIds: [x, y] });
    expect(a.body).toMatchObject({ total: 2, checked: 2, remaining: [] });
    expect((a.body.found as { titleId: string }[]).map((f) => f.titleId)).toEqual([x, y]);
  });

  it("a show hard-deleted while TMDB answers is reported failed and the rest are still saved", async () => {
    const inner = answer;
    answer = async (call) => {
      if (call.url.pathname === `/3/tv/${many[1].slice(3)}`) await sql`DELETE FROM titles WHERE id = ${many[1]}`;
      return inner(call);
    };
    const a = await check({ titleIds: many.slice(0, 3) });
    expect(a.body.failed).toEqual([{ titleId: many[1], reason: "not_found" }]);
    expect(a.body.checked).toBe(2);
  });
});

describe("no page render calls TMDB (AC-1, roadmap Check)", () => {
  it("the dashboard, the status screen and a show's sheet read stored facts only", async () => {
    await caughtUp();
    await show(sql, "tv-9200", 2, { name: "Other", tmdbStatus: "Returning Series" });
    const pages: [string, () => Promise<unknown>][] = [
      ["/watch", async () => (await import("../src/app/watch/page")).default({ searchParams: Promise.resolve({}) })],
      ["/watch/status", async () =>
        (await import("../src/app/watch/status/page")).default({ searchParams: Promise.resolve({}) })],
      ["/watch/title/[id]", async () =>
        (await import("../src/app/watch/title/[id]/page")).default({ params: Promise.resolve({ id: SEVERANCE }) })],
    ];
    for (const [name, render] of pages) {
      await render();
      expect(calls, `${name} asked TMDB`).toEqual([]);
    }
  });
});
