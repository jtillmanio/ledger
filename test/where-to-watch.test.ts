// Task 8.9, part 2 of 3 (TASK-204, F-54; data model 2.20; D-74, D-91) against the TEST database, with
// TMDB replaced by a stubbed fetch that counts its calls and answers with test/fixtures/tmdb-providers-*.json:
// where a title streams, rents or sells in the US, kept as a dated snapshot (`title_providers`) with a
// record of when it was taken (`title_provider_checks`), refreshed per title or in bulk only when asked
// (POST /api/watch/providers). New seasons are TASK-203's (test/watch-refresh*), the snapshot on screen,
// the filter and JustWatch's attribution TASK-205's.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { CATALOG_TABLES, USER_TABLES } from "../src/db/export-tables";
import { testSql, truncateAll } from "./db";
import MAX_APPLE from "./fixtures/tmdb-providers-max-appletv.json";
import NONE from "./fixtures/tmdb-providers-none.json";

const USER = "test-user";
const KEY = "tmdb-test-key-3d7b02e9";

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));

const sql = testSql();
let api: typeof import("../src/app/api/watch/providers/route");
let tmdb: typeof import("../src/lib/tmdb");
let appSql: { end: () => Promise<void> };

/** Severance (a show) and Everything Everywhere All at Once (a film), as the fixtures name them. */
const SHOW = `tv-${MAX_APPLE.id}`;
const FILM = `movie-${NONE.id}`;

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
  api = await import("../src/app/api/watch/providers/route");
  tmdb = await import("../src/lib/tmdb");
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
  answers = {
    [`tv/${MAX_APPLE.id}/watch/providers`]: MAX_APPLE,
    [`movie/${NONE.id}/watch/providers`]: NONE,
  };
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
  await title(SHOW);
  await title(FILM);
});

async function title(id: string, extra: { deleted?: boolean } = {}) {
  const [kind, tmdbId] = id.split("-");
  await sql`INSERT INTO titles (id, tmdb_id, kind, name, deleted_at)
    VALUES (${id}, ${Number(tmdbId)}, ${kind}, ${id}, ${extra.deleted ? sql`now()` : null})`;
}

/** A stored snapshot row, taken `daysAgo` days ago, and its check. */
async function stored(titleId: string, provider: string, kind: string, daysAgo: number, region = "US") {
  await sql`INSERT INTO title_providers (title_id, region, provider, kind, fetched_at)
    VALUES (${titleId}, ${region}, ${provider}, ${kind}, now() - make_interval(days => ${daysAgo}))`;
  await sql`INSERT INTO title_provider_checks (title_id, region, fetched_at)
    VALUES (${titleId}, ${region}, now() - make_interval(days => ${daysAgo}))
    ON CONFLICT (title_id, region) DO UPDATE SET fetched_at = excluded.fetched_at`;
}

/** A title's rows for a region, with whether each was fetched today (Eastern, D-67). */
async function rows(titleId: string, region = "US") {
  return sql`SELECT provider, kind,
      (fetched_at AT TIME ZONE 'America/New_York')::date = (now() AT TIME ZONE 'America/New_York')::date AS today
    FROM title_providers WHERE title_id = ${titleId} AND region = ${region} ORDER BY kind, provider`;
}

async function check(titleId: string, region = "US") {
  const [row] = await sql`SELECT fetched_at,
      (fetched_at AT TIME ZONE 'America/New_York')::date = (now() AT TIME ZONE 'America/New_York')::date AS today
    FROM title_provider_checks WHERE title_id = ${titleId} AND region = ${region}`;
  return row ?? null;
}

type Answer = { status: number; body: Record<string, unknown>; headers: Headers };

async function refresh(body: unknown): Promise<Answer> {
  const res = await api.POST(new Request("http://localhost/api/watch/providers", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  }));
  return { status: res.status, body: await res.json(), headers: res.headers };
}

const providerPaths = () => calls.map((c) => c.url.pathname);

describe("a provider refresh replaces the title's rows and stamps fetched_at (AC-1, roadmap Check)", () => {
  it("replaces only that title's US rows, in one snapshot stamped with one fetched_at", async () => {
    await stored(SHOW, "Netflix", "flatrate", 40);
    await stored(SHOW, "Netflix", "flatrate", 40, "GB");
    await stored(FILM, "Hulu", "flatrate", 10);
    const a = await refresh({ titleId: SHOW });
    expect(a.status).toBe(200);
    expect(providerPaths()).toEqual([`/3/tv/${MAX_APPLE.id}/watch/providers`]);
    // The title's US rows are the answer's; its other region's and another title's are as they were.
    expect(await rows(SHOW)).toEqual([
      { provider: "Max", kind: "flatrate", today: true },
      { provider: "Apple TV", kind: "rent", today: true },
    ]);
    expect(await rows(SHOW, "GB")).toEqual([{ provider: "Netflix", kind: "flatrate", today: false }]);
    expect(await rows(FILM)).toEqual([{ provider: "Hulu", kind: "flatrate", today: false }]);
    // Every row of the snapshot and its check carry the one fetched_at the refresh stamped.
    const stamps = await sql`SELECT DISTINCT fetched_at FROM title_providers WHERE title_id = ${SHOW} AND region = 'US'`;
    expect(stamps).toHaveLength(1);
    expect((await check(SHOW))!.fetched_at).toEqual(stamps[0].fetched_at);
    expect(a.body).toMatchObject({
      ok: true, titleId: SHOW, region: "US",
      providers: [{ provider: "Max", kind: "flatrate" }, { provider: "Apple TV", kind: "rent" }],
    });
    expect(new Date(a.body.fetchedAt as string).getTime()).toBe((stamps[0].fetched_at as Date).getTime());
  });
});

describe("a 40-day-old Netflix row becomes exactly the fixture's two rows, today (AC-2)", () => {
  it("leaves exactly Max (flatrate) and Apple TV (rent) with today's fetched_at", async () => {
    await stored(SHOW, "Netflix", "flatrate", 40);
    expect(await rows(SHOW)).toEqual([{ provider: "Netflix", kind: "flatrate", today: false }]);
    expect((await refresh({ titleId: SHOW })).status).toBe(200);
    expect(await rows(SHOW)).toEqual([
      { provider: "Max", kind: "flatrate", today: true },
      { provider: "Apple TV", kind: "rent", today: true },
    ]);
    expect((await check(SHOW))!.today).toBe(true);
  });
});

describe("an answer with no US providers is recorded as checked (AC-3)", () => {
  it("leaves the title no provider rows and a check stamped today", async () => {
    await stored(FILM, "Netflix", "flatrate", 40);
    const a = await refresh({ titleId: FILM });
    expect(a.status).toBe(200);
    expect(a.body).toMatchObject({ ok: true, titleId: FILM, providers: [] });
    expect(await rows(FILM)).toEqual([]);
    expect(await check(FILM)).toMatchObject({ today: true });
  });

  it("a title never checked has no check row until its first refresh", async () => {
    expect(await check(FILM)).toBeNull();
    await refresh({ titleId: FILM });
    expect(await check(FILM)).not.toBeNull();
  });
});

describe("the snapshot tables are single-user and exported (AC-4)", () => {
  it("title_providers carries no user_id and is in export-tables", async () => {
    const cols = await sql`SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name IN ('title_providers', 'title_provider_checks')
      ORDER BY table_name, ordinal_position`;
    expect(cols.filter((c) => c.table_name === "title_providers").map((c) => c.column_name))
      .toEqual(["title_id", "region", "provider", "kind", "fetched_at"]);
    expect(cols.map((c) => c.column_name)).not.toContain("user_id");
    expect(CATALOG_TABLES).toContain("title_providers");
    expect(CATALOG_TABLES).toContain("title_provider_checks");
    expect(USER_TABLES as readonly string[]).not.toContain("title_providers");
  });

  it("refuses a kind outside the five and a second row for one provider and kind", async () => {
    await expect(sql`INSERT INTO title_providers (title_id, provider, kind, fetched_at)
      VALUES (${SHOW}, 'Netflix', 'subscription', now())`).rejects.toMatchObject({ constraint_name: "title_providers_kind_check" });
    await sql`INSERT INTO title_providers (title_id, provider, kind, fetched_at) VALUES (${SHOW}, 'Netflix', 'flatrate', now())`;
    await expect(sql`INSERT INTO title_providers (title_id, provider, kind, fetched_at)
      VALUES (${SHOW}, 'Netflix', 'flatrate', now())`).rejects.toMatchObject({ code: "23505" });
  });
});

describe("a refresh that fails changes nothing", () => {
  it("a TMDB failure answers 502 and keeps the old rows and check", async () => {
    await stored(SHOW, "Netflix", "flatrate", 40);
    const before = await check(SHOW);
    answer = () => new Response("oops", { status: 500 });
    const a = await refresh({ titleId: SHOW });
    expect(a.status).toBe(502);
    expect(await rows(SHOW)).toEqual([{ provider: "Netflix", kind: "flatrate", today: false }]);
    expect(await check(SHOW)).toEqual(before);
  });

  it("an answer with no results object is a failure, not an empty snapshot", async () => {
    await stored(SHOW, "Netflix", "flatrate", 40);
    const before = await check(SHOW);
    answers[`tv/${MAX_APPLE.id}/watch/providers`] = { id: MAX_APPLE.id };
    expect((await refresh({ titleId: SHOW })).status).toBe(502);
    expect(await rows(SHOW)).toEqual([{ provider: "Netflix", kind: "flatrate", today: false }]);
    expect(await check(SHOW)).toEqual(before);
  });

  it("a 429 answers rate_limited with Retry-After and writes nothing", async () => {
    answer = () => new Response("{}", { status: 429, headers: { "Retry-After": "7" } });
    const a = await refresh({ titleId: SHOW });
    expect(a.status).toBe(429);
    expect(a.body).toEqual({ status: "rate_limited", retryIn: 7 });
    expect(a.headers.get("Retry-After")).toBe("7");
    expect(await check(SHOW)).toBeNull();
  });

  it("no key set answers 503 and asks nothing", async () => {
    delete process.env.TMDB_API_KEY;
    expect((await refresh({ titleId: SHOW })).status).toBe(503);
    expect(calls).toEqual([]);
  });

  it("an unknown or removed title answers 404 without asking TMDB", async () => {
    await title("tv-777", { deleted: true });
    expect((await refresh({ titleId: "tv-777" })).status).toBe(404);
    expect((await refresh({ titleId: "tv-12345" })).status).toBe(404);
    expect(calls).toEqual([]);
    expect(await check("tv-777")).toBeNull();
  });

  it("a malformed body is a 400", async () => {
    for (const body of [{}, { titleId: 5 }, { titleIds: [] }, { titleIds: "tv-1" }, { titleId: SHOW, titleIds: [SHOW] },
      { titleIds: Array.from({ length: 51 }, (_, i) => `tv-${i + 1}`) }]) {
      expect((await refresh(body)).status, JSON.stringify(body).slice(0, 60)).toBe(400);
    }
    expect(calls).toEqual([]);
  });
});

describe("a bulk refresh reports how many it did and stops cleanly at the rate", () => {
  /** Twelve more shows, each answering Max alone. */
  const many = Array.from({ length: 12 }, (_, i) => `tv-${9000 + i}`);

  beforeEach(async () => {
    for (const id of many) {
      await title(id);
      answers[`${id.replace("-", "/")}/watch/providers`] = { id: Number(id.slice(3)), results: { US: { flatrate: [{ provider_name: "Max" }] } } };
    }
  });

  it("refreshes every title it is given and reports each", async () => {
    const a = await refresh({ titleIds: [SHOW, FILM, SHOW] });
    expect(a.status).toBe(200);
    expect(a.body).toEqual({ ok: true, total: 2, refreshed: [SHOW, FILM], failed: [], remaining: [] });
    expect(await rows(SHOW)).toHaveLength(2);
    expect(await check(FILM)).toMatchObject({ today: true });
  });

  it("stops at the first 429: what was answered is saved, the rest is reported remaining with the wait", async () => {
    const limited = many[2];
    const inner = answer;
    answer = (call) => call.url.pathname.includes(limited.slice(3))
      ? new Response("{}", { status: 429, headers: { "Retry-After": "3" } }) : inner(call);
    const a = await refresh({ titleIds: many });
    expect(a.status).toBe(200);
    // The first ten are asked together; the eleventh and twelfth are never asked.
    expect(calls).toHaveLength(10);
    expect(a.body).toEqual({
      ok: true, total: 12,
      refreshed: many.slice(0, 10).filter((id) => id !== limited),
      failed: [],
      remaining: [limited, ...many.slice(10)],
      retryIn: 3,
    });
    expect(await check(limited)).toBeNull();
    expect(await check(many[11])).toBeNull();
    expect(await rows(many[0])).toEqual([{ provider: "Max", kind: "flatrate", today: true }]);
  });

  it("an unknown, removed or failing title is reported failed and the rest go on", async () => {
    await title("tv-777", { deleted: true });
    delete answers[`tv/${many[0].slice(3)}/watch/providers`];
    const a = await refresh({ titleIds: ["tv-777", many[0], SHOW, "tv-12345"] });
    expect(a.status).toBe(200);
    expect(a.body).toEqual({
      ok: true, total: 4, refreshed: [SHOW], remaining: [],
      failed: [
        { titleId: "tv-777", reason: "not_found" }, { titleId: many[0], reason: "not_found" },
        { titleId: "tv-12345", reason: "not_found" },
      ],
    });
    expect(providerPaths()).toEqual([`/3/tv/${many[0].slice(3)}/watch/providers`, `/3/tv/${MAX_APPLE.id}/watch/providers`]);
  });

  it("a title whose save fails is reported failed, and the titles saved stay reported", async () => {
    // The title is hard-deleted while TMDB answers, so its save breaks the foreign key.
    const inner = answer;
    answer = async (call) => {
      if (call.url.pathname.includes(`/${many[1].slice(3)}/`)) await sql`DELETE FROM titles WHERE id = ${many[1]}`;
      return inner(call);
    };
    const a = await refresh({ titleIds: many.slice(0, 3) });
    expect(a.status).toBe(200);
    expect(a.body).toEqual({
      ok: true, total: 3, refreshed: [many[0], many[2]], remaining: [],
      failed: [{ titleId: many[1], reason: "failed" }],
    });
    expect(await check(many[2])).toMatchObject({ today: true });
  });
});

describe("toProviders reads one region's answer", () => {
  it("keeps the five kinds, each provider and kind once, in TMDB's kind order", () => {
    expect(tmdb.toProviders({
      results: {
        US: {
          link: "https://www.themoviedb.org/",
          flatrate: [{ provider_name: "Netflix" }, { provider_name: "Netflix" }, { provider_name: " " }, {}],
          free: [{ provider_name: "Tubi" }],
          ads: [{ provider_name: "Pluto TV" }],
          rent: [{ provider_name: "Apple TV" }],
          buy: [{ provider_name: "Apple TV" }],
          flatrate_and_buy: [{ provider_name: "Ignored" }],
        },
      },
    }, "US")).toEqual([
      { provider: "Netflix", kind: "flatrate" }, { provider: "Tubi", kind: "free" },
      { provider: "Pluto TV", kind: "ads" }, { provider: "Apple TV", kind: "rent" },
      { provider: "Apple TV", kind: "buy" },
    ]);
  });

  it("an answer without the region, or with no results, lists nothing", () => {
    expect(tmdb.toProviders(NONE, "US")).toEqual([]);
    expect(tmdb.toProviders({ id: 1 }, "US")).toEqual([]);
    expect(tmdb.toProviders(null, "US")).toEqual([]);
  });
});
