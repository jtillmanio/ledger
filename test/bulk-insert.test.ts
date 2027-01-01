// Task 1.3c: the review's count is the real insert, and the insert is one
// transaction. A label the catalog has reuses its issue; a new one gets
// extract's id; a removed placement comes back with its read mark (S-07); later
// placements shift without their progress moving; the undo puts the run back.
// The review table on screen is test/review-table.test.tsx.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { normalizeLine, parseBulk } from "../src/lib/bulk-parse";
import { buildReview, type Catalog, type Placement } from "../src/lib/bulk-review";
import { issueSlug } from "../src/lib/issue-slug";
import { markRead, testSql, truncateAll } from "./db";

const USER = "test-user";

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
}));

const sql = testSql();
let route: typeof import("../src/app/api/runs/[runId]/issues/route");
let queries: typeof import("../src/db/book-add-queries")
  & typeof import("../src/db/comics-queries");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  route = await import("../src/app/api/runs/[runId]/issues/route");
  queries = {
    ...(await import("../src/db/book-add-queries")),
    ...(await import("../src/db/comics-queries")),
  };
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

const thor = (n: number) => `Thor (1966) #${n}`;
const CAP_YEARS = [1968, 1996, 1998, 2004, 2011, 2012, 2018, 2023];

// `thor` is Simonson — Thor: #330..#342 at sequences 1..13, so #336 is 7th.
// `other` places #335 and Captain America (1968) #1. `empty` has nothing yet.
beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  await sql`INSERT INTO runs (id, title) VALUES ('thor', 'Simonson — Thor'), ('other', 'Other'), ('empty', 'Empty')`;
  await sql`INSERT INTO issues (id, label)
            SELECT 'thor-1966-' || n, 'Thor (1966) #' || n FROM generate_series(330, 342) n`;
  for (const y of CAP_YEARS) {
    await sql`INSERT INTO issues (id, label) VALUES (${`captain-america-${y}-1`}, ${`Captain America (${y}) #1`})`;
  }
  await sql`INSERT INTO run_issues (run_id, sequence, issue_id)
            SELECT 'thor', n - 329, 'thor-1966-' || n FROM generate_series(330, 342) n`;
  await sql`INSERT INTO run_issues (run_id, sequence, issue_id)
            VALUES ('other', 1, 'thor-1966-335'), ('other', 2, 'captain-america-1968-1')`;
});

const params = (runId: string) => ({ params: Promise.resolve({ runId }) });
const req = (method: string, body: unknown) =>
  new Request("http://test/api", { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } });

async function post(runId: string, body: unknown) {
  const res = await route.POST(req("POST", body), params(runId));
  return { status: res.status, body: await res.json() };
}

async function undo(runId: string, body: unknown) {
  const res = await route.DELETE(req("DELETE", body), params(runId));
  return { status: res.status, body: await res.json() };
}

/** What the screen does: the run's context and the catalog, then the review. */
async function review(runId: string, text: string, choices: Record<string, string> = {}) {
  const ctx = (await queries.addContext(runId))!;
  const knownSeries = await queries.knownSeries();
  const placements: Placement[] = ctx.placements;
  const lines = parseBulk(text, { knownSeries, runLabels: placements.filter((p) => !p.removed).map((p) => p.label) });
  let catalog: Catalog = new Map();
  let r = buildReview(lines, { knownSeries, placements, catalog, choices });
  if (r.lookups.length) {
    const { body } = await post(runId, { labels: r.lookups, dryRun: true });
    catalog = new Map(r.lookups.map((l) => [l.toLowerCase(), null]));
    for (const m of body.matches) catalog.set(m.key, { issueId: m.issue_id, label: m.label, runs: m.runs });
    r = buildReview(lines, { knownSeries, placements, catalog, choices });
  }
  return r;
}

const placementsOf = async (runId: string) =>
  sql<{ id: number; sequence: number; issue_id: string; label: string; deleted: boolean }[]>`
    SELECT ri.id, ri.sequence, ri.issue_id, i.label, ri.deleted_at IS NOT NULL AS deleted
    FROM run_issues ri JOIN issues i ON i.id = ri.issue_id
    WHERE ri.run_id = ${runId} ORDER BY ri.sequence`;
const count = async (table: "issues" | "run_issues") =>
  (await sql.unsafe(`SELECT COUNT(*)::int AS n FROM ${table}`))[0].n as number;
const progress = async () =>
  sql`SELECT user_id, placement_id, completed_at, completed_at_precision FROM issue_progress ORDER BY placement_id`;
/** Drizzle wraps the database's error: the constraint is named on its cause. */
async function failsOn(p: Promise<unknown>, constraint: string) {
  const err = await p.then(() => null, (e: { message?: string; cause?: { message?: string } }) => e);
  expect(err, "the insert should have failed").not.toBeNull();
  expect(err!.cause?.message ?? err!.message).toContain(constraint);
}

const tables = async () => ({
  issues: await sql`SELECT * FROM issues ORDER BY id`,
  runIssues: await sql`SELECT * FROM run_issues ORDER BY id`,
});

describe("the insert (AC-1)", () => {
  it("pastes 24 lines into an empty run and places 24 issues in order", async () => {
    const text = Array.from({ length: 24 }, (_, i) => `Thor #${400 + i}`).join("\n");
    const r = await review("empty", text);
    expect(r.unresolved).toBe(0);
    expect(r.writes.map((w) => w.label)).toEqual(Array.from({ length: 24 }, (_, i) => thor(400 + i)));

    const { status, body } = await post("empty", { labels: r.writes.map((w) => w.label), after: null });
    expect(status).toBe(200);
    expect(body.created).toHaveLength(24);
    const placed = await placementsOf("empty");
    expect(placed.map((p) => p.label)).toEqual(Array.from({ length: 24 }, (_, i) => thor(400 + i)));
    expect(placed.map((p) => p.sequence)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    expect(placed.every((p) => !p.deleted)).toBe(true);
  });

  it("reuses the issues row a label already has: a placement, no second issue", async () => {
    const before = await count("issues");
    const r = await review("empty", "Thor #335\ncaptain america (1968) #1");
    expect(r.rows[0].why).toBe("Already in 2 runs. Volume year filled from your map.");
    expect(r.rows[1].why).toBe("Already in 1 run.");
    const { body } = await post("empty", { labels: r.writes.map((w) => w.label), after: null });
    // No screen reads which issues were new, so the answer doesn't carry them (task 6.50).
    expect(body).not.toHaveProperty("newIssues");
    expect(await count("issues")).toBe(before);
    expect((await placementsOf("empty")).map((p) => p.issue_id)).toEqual(["thor-1966-335", "captain-america-1968-1"]);
  });

  it("doesn't count a run the issue was removed from among those it's already in", async () => {
    await sql`UPDATE run_issues SET deleted_at = now() WHERE run_id = 'other' AND issue_id = 'thor-1966-335'`;
    const r = await review("empty", "Thor #335");
    expect(r.rows[0].why).toBe("Already in 1 run. Volume year filled from your map.");
  });

  it("counts expanded lines minus duplicates: the fixture paste says 9, and 9 are written", async () => {
    // The mockup's paste: 4 + 4 + 1 + 1 = 10 issues, Thor #337 already in the run
    // and #338-340 not (gone from the test run, never placed).
    await sql`DELETE FROM run_issues WHERE run_id = 'thor' AND issue_id IN ('thor-1966-338', 'thor-1966-339', 'thor-1966-340')`;
    const text = "Thor #337-340\nBalder the Brave #1-4\nCaptain America #1\nThor Annual 13";
    const lines = parseBulk(text, { knownSeries: await queries.knownSeries(), runLabels: [] });
    expect(lines.reduce((n, l) => n + Math.max(1, l.rows.length), 0)).toBe(10);
    const choices = { "2:Balder the Brave #1-4": "keep", "3:Captain America #1": "year:2004" };
    const r = await review("thor", text, choices);
    expect(r.unresolved).toBe(0);
    expect(r.writes.map((w) => w.label)).toEqual([
      thor(338), thor(339), thor(340),
      "Balder the Brave #1", "Balder the Brave #2", "Balder the Brave #3", "Balder the Brave #4",
      "Captain America (2004) #1", "Thor (1966) Annual #13",
    ]);
    expect(r.rows[0].why).toBe("4 issues, 3 to add: #337 is already in this run. 3 already in your catalog. Volume year filled from your map.");

    const before = await count("run_issues");
    const { body } = await post("thor", { labels: r.writes.map((w) => w.label), after: null });
    expect(body.created).toHaveLength(9);
    expect(await count("run_issues")).toBe(before + 9);
    expect((await placementsOf("thor")).slice(-9).map((p) => p.label)).toEqual([
      thor(338), thor(339), thor(340),
      "Balder the Brave #1", "Balder the Brave #2", "Balder the Brave #3", "Balder the Brave #4",
      "Captain America (2004) #1", "Thor (1966) Annual #13",
    ]);
  });

  it("Insert after #336 places the batch there and renumbers later ones, their progress untouched", async () => {
    await markRead(sql, USER, "thor", "thor-1966-338");
    await markRead(sql, USER, "thor", "thor-1966-341", { at: null, precision: "none" });
    const before = await placementsOf("thor");
    const progressBefore = await progress();
    const at336 = before.find((p) => p.label === thor(336))!;

    const { body } = await post("thor", { labels: [thor(400), thor(401), thor(402)], after: at336.id });
    expect(body.after).toBe(7);

    const after = await placementsOf("thor");
    expect(after.map((p) => p.label)).toEqual([
      ...before.slice(0, 7).map((p) => p.label), thor(400), thor(401), thor(402), ...before.slice(7).map((p) => p.label),
    ]);
    expect(after.map((p) => p.sequence)).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
    // Every earlier and later placement keeps its id; only the later ones' sequences moved, by 3.
    for (const p of before) {
      const now = after.find((a) => a.id === p.id)!;
      expect(now.sequence).toBe(p.sequence > 7 ? p.sequence + 3 : p.sequence);
    }
    expect(await progress()).toEqual(progressBefore);
  });

  it("restores a placement removed from this run: same id, progress intact, nothing inserted", async () => {
    const id339 = await markRead(sql, USER, "thor", "thor-1966-339", { at: "2020-05-01T00:00:00Z", precision: "exact" });
    await sql`UPDATE run_issues SET deleted_at = now() WHERE id = ${id339}`;
    const progressBefore = await progress();
    const issuesBefore = await count("issues");
    const placementsBefore = await count("run_issues");

    const r = await review("thor", "Thor #339");
    expect(r.rows[0].why).toBe("Restore — was removed. Volume year filled from your map.");
    expect(r.writes).toEqual([{ label: thor(339), restore: true }]);
    const { body } = await post("thor", { labels: [thor(339)], after: null });

    expect(body.created).toEqual([]);
    expect(body.restored.map((x: { id: number }) => x.id)).toEqual([id339]);
    expect(await count("issues")).toBe(issuesBefore);
    expect(await count("run_issues")).toBe(placementsBefore);
    const [row] = await sql`SELECT deleted_at FROM run_issues WHERE id = ${id339}`;
    expect(row.deleted_at).toBeNull();
    expect(await progress()).toEqual(progressBefore);
  });
});

describe("nothing is written until confirm, and then all or nothing (AC-2)", () => {
  it("parsing, the dry run and changing decisions write nothing", async () => {
    const before = await tables();
    const text = "Thor #337-345\nCaptain America #1\nBalder the Brave #1\nDark Reign: The Cabal";
    await review("thor", text);
    await review("thor", text, { "2:Captain America #1": "year:1968", "3:Balder the Brave #1": "keep" });
    await review("thor", text, { "2:Captain America #1": "drop", "4:Dark Reign: The Cabal": "keep" });
    expect(await tables()).toEqual(before);
  });

  it("a constraint violation on the third row leaves both tables exactly as before", async () => {
    const before = await tables();
    await sql`ALTER TABLE issues ADD CONSTRAINT boom_check CHECK (label <> 'Thor (1966) #402') NOT VALID`;
    try {
      await failsOn(post("thor", { labels: [thor(400), thor(401), thor(402), thor(403)], after: null }), "boom_check");
    } finally {
      await sql`ALTER TABLE issues DROP CONSTRAINT boom_check`;
    }
    expect(await tables()).toEqual(before);
  });

  it("a placement that fails rolls back the issues already created", async () => {
    const before = await tables();
    await sql`ALTER TABLE run_issues ADD CONSTRAINT boom_check CHECK (issue_id <> 'thor-1966-402') NOT VALID`;
    try {
      await failsOn(post("empty", { labels: [thor(400), thor(401), thor(402)], after: null }), "boom_check");
    } finally {
      await sql`ALTER TABLE run_issues DROP CONSTRAINT boom_check`;
    }
    expect(await tables()).toEqual(before);
  });

  it("gives every new issue extract's id for its label, fractions included (D-15, D-24a)", async () => {
    const { cases } = JSON.parse(readFileSync(new URL("./fixtures/issue-slugs.json", import.meta.url), "utf8")) as
      { cases: { typed: string; label: string; id: string }[] };
    expect(cases.some((c) => c.label.includes("½"))).toBe(true);
    for (const c of cases) {
      expect(normalizeLine(c.typed), c.typed).toBe(c.label);
      expect(issueSlug(c.label), c.label).toBe(c.id);
    }

    const { status } = await post("empty", { labels: cases.map((c) => c.typed), after: null });
    expect(status).toBe(200);
    const rows = await sql<{ id: string; label: string }[]>`
      SELECT i.id, i.label FROM run_issues ri JOIN issues i ON i.id = ri.issue_id WHERE ri.run_id = 'empty'`;
    const want = new Map(cases.map((c) => [c.label, c.id]));
    expect(rows).toHaveLength(want.size);
    for (const row of rows) expect(row.id, row.label).toBe(want.get(row.label));
  });

  it("gives a second label with a taken slug extract's -2, never the other label's row", async () => {
    await sql`INSERT INTO issues (id, label) VALUES ('x-men-1', 'X-Men #1')`;
    const { status } = await post("empty", { labels: ["X Men #1", "X.Men #1"], after: null });
    expect(status).toBe(200);
    expect((await placementsOf("empty")).map((p) => [p.issue_id, p.label])).toEqual([["x-men-1-2", "X Men #1"], ["x-men-1-3", "X.Men #1"]]);
  });
});

describe("the transaction's edges", () => {
  it("a throw inside `within` (1.12's volume rule) rolls the whole insert back", async () => {
    const writes = await import("../src/db/comics-writes");
    const before = await tables();
    await expect(writes.insertIssuesIntoRun("thor", null, [thor(400), thor(339)], {
      within: async () => { throw new Error("rule refused"); },
    })).rejects.toThrow("rule refused");
    expect(await tables()).toEqual(before);
  });

  it("a catalog row removed elsewhere is not offered as a match, is revived only when placed, and the undo hides it again", async () => {
    await sql`INSERT INTO issues (id, label, deleted_at) VALUES ('ghost-1', 'Ghost #1', now()), ('ghost-2', 'Ghost #2', now())`;
    await sql`INSERT INTO run_issues (run_id, sequence, issue_id) VALUES ('empty', 1, 'ghost-2')`;
    expect(await queries.catalogMatches(["Ghost #1", "Ghost #2"])).toEqual([]);

    const before = await count("issues");
    const { body } = await post("empty", { labels: ["Ghost #1", "Ghost #2"], after: null });
    expect(await count("issues")).toBe(before);
    expect(body.revived).toEqual(["ghost-1"]);
    expect(body.skipped).toEqual(["Ghost #2"]);
    const live = async () => Object.fromEntries((await sql`SELECT id, deleted_at IS NULL AS live FROM issues
      WHERE id LIKE 'ghost-%'`).map((r) => [r.id, r.live]));
    // Ghost #2 was only skipped, so it stays removed.
    expect(await live()).toEqual({ "ghost-1": true, "ghost-2": false });

    // A body naming an issue this batch didn't place can't remove it.
    await undo("empty", { after: body.after, created: body.created, restored: body.restored,
      revived: [...body.revived, "thor-1966-330"] });
    expect(await live()).toEqual({ "ghost-1": false, "ghost-2": false });
    expect((await sql`SELECT deleted_at FROM issues WHERE id = 'thor-1966-330'`)[0].deleted_at).toBeNull();
  });

  it("reuses the catalog row spelled exactly as typed when two differ only in case", async () => {
    await sql`INSERT INTO issues (id, label) VALUES ('shout-1', 'THOR (1966) #335')`;
    await post("empty", { labels: ["THOR (1966) #335", thor(336)], after: null });
    expect((await placementsOf("empty")).map((p) => p.issue_id)).toEqual(["shout-1", "thor-1966-336"]);
  });

  it("answers a unique clash (another tab's insert won) with 409, not 500, and writes nothing", async () => {
    const before = await tables();
    await sql`CREATE UNIQUE INDEX boom_idx ON issues ((replace(label, '400', '330')))`;
    try {
      const { status, body } = await post("empty", { labels: [thor(400)], after: null });
      expect(status).toBe(409);
      expect(body.error).toMatch(/try again/i);
    } finally {
      await sql`DROP INDEX boom_idx`;
    }
    expect(await tables()).toEqual(before);
  });

  it("answers a run id that isn't valid percent-encoding with 400", async () => {
    expect((await route.GET(new Request("http://test/api"), params("%E0%A4%A"))).status).toBe(400);
  });
});

describe("the Always use switch (task 1.12, AC-3, AC-4)", () => {
  const rules = () => sql`SELECT series, run_id, issue_from, issue_to, year FROM volume_rules ORDER BY id`;
  const KEY = "1:Captain America #1";
  const ALWAYS = "always:captain america";

  /** What the screen sends: the review of one line with the choices made, then its rules. */
  async function confirm(choices: Record<string, string>, runId = "empty") {
    const r = await review(runId, "Captain America #1", choices);
    return post(runId, { labels: r.writes.map((w) => w.label), after: null, ...(r.rules.length && { rules: r.rules }) });
  }

  it("the row offers the switch once a year is picked, and not before", async () => {
    const before = await review("empty", "Captain America #1");
    expect(before.rows[0].kind).toBe("choice");
    expect(before.rows[0].rule).toBeUndefined();
    const picked = await review("empty", "Captain America #1", { [KEY]: "year:2004" });
    expect(picked.rows[0].rule).toEqual({ key: ALWAYS, series: "Captain America", year: 2004, on: false });
    expect(picked.rules).toEqual([]);
  });

  it("on and confirmed writes one any-run, any-issue rule with the insert", async () => {
    const { status, body } = await confirm({ [KEY]: "year:2004", [ALWAYS]: "year:2004" });
    expect(status).toBe(200);
    expect(body.rules).toEqual([{ series: "Captain America", year: 2004 }]);
    expect(await rules()).toEqual([
      { series: "Captain America", run_id: null, issue_from: null, issue_to: null, year: 2004 }]);
    expect((await placementsOf("empty")).map((p) => p.label)).toEqual(["Captain America (2004) #1"]);
  });

  it("switched off writes the insert and no rule", async () => {
    const { status } = await confirm({ [KEY]: "year:2004", [ALWAYS]: "off" });
    expect(status).toBe(200);
    expect(await rules()).toEqual([]);
    expect(await placementsOf("empty")).toHaveLength(1);
  });

  it("a row dropped after the switch went on stages no rule", async () => {
    const r = await review("empty", "Captain America #1", { [KEY]: "drop", [ALWAYS]: "year:2004" });
    expect(r.rules).toEqual([]);
  });

  it("nothing is written before the confirm", async () => {
    await review("empty", "Captain America #1", { [KEY]: "year:2004", [ALWAYS]: "year:2004" });
    expect(await rules()).toEqual([]);
  });

  it("a rule already there is left alone, not doubled (a stale tab)", async () => {
    await sql`INSERT INTO volume_rules (series, year) VALUES ('Captain America', 1968)`;
    const { body } = await confirm({ [KEY]: "year:2004", [ALWAYS]: "year:2004" });
    expect(body.rules).toEqual([]);
    expect((await rules()).map((r) => r.year)).toEqual([1968]);
  });

  it("a rule for one run doesn't stand in for the any-run rule: that is written, the run's own unchanged", async () => {
    await sql`INSERT INTO volume_rules (series, run_id, year) VALUES ('Captain America', 'thor', 1968)`;
    const { body } = await confirm({ [KEY]: "year:2004", [ALWAYS]: "year:2004" });
    expect(body.rules).toEqual([{ series: "Captain America", year: 2004 }]);
    expect(await rules()).toEqual([
      { series: "Captain America", run_id: "thor", issue_from: null, issue_to: null, year: 1968 },
      { series: "Captain America", run_id: null, issue_from: null, issue_to: null, year: 2004 },
    ]);
  });

  it("a forced failure in the insert's transaction leaves volume_rules unchanged", async () => {
    await sql`ALTER TABLE run_issues ADD CONSTRAINT boom_check CHECK (issue_id <> 'captain-america-2004-1') NOT VALID`;
    try {
      await failsOn(confirm({ [KEY]: "year:2004", [ALWAYS]: "year:2004" }), "boom_check");
    } finally {
      await sql`ALTER TABLE run_issues DROP CONSTRAINT boom_check`;
    }
    expect(await rules()).toEqual([]);
    expect(await placementsOf("empty")).toEqual([]);
  });

  it("refuses a bad rules list with 400 and writes nothing", async () => {
    const before = await tables();
    for (const bad of [
      [{ series: "Captain America", year: 3000 }],
      [{ series: "", year: 2004 }],
      [{ series: "Captain America", year: 2004 }, { series: "captain america", year: 1968 }],
      "Captain America",
    ]) {
      const { status } = await post("empty", { labels: [thor(400)], after: null, rules: bad });
      expect(status).toBe(400);
    }
    expect(await tables()).toEqual(before);
    expect(await rules()).toEqual([]);
  });

  it("the next paste resolves from the rule, in any run, and is not flagged", async () => {
    await confirm({ [KEY]: "year:2004", [ALWAYS]: "year:2004" });
    const knownSeries = await queries.knownSeries();
    const stored = await queries.volumeRules();
    expect(stored).toEqual([{ series: "Captain America", runId: null, issueFrom: null, issueTo: null, year: 2004 }]);
    const [line] = parseBulk("Captain America #2", { knownSeries, runLabels: [], rules: stored, runId: "thor" });
    expect(line.flags).toEqual([]);
    expect(line.kind).toBe("ok");
    expect(line.rows.map((r) => r.label)).toEqual(["Captain America (2004) #2"]);
    // Without the rule the same line is still ambiguous.
    const [bare] = parseBulk("Captain America #2", { knownSeries, runLabels: [] });
    expect(bare.flags.map((f) => f.type)).toEqual(["ambiguous_volume"]);
  });
});

describe("the undo (AC-5)", () => {
  it("soft-deletes what the insert created, re-hides what it restored, and puts the run back", async () => {
    await markRead(sql, USER, "thor", "thor-1966-338");
    const id341 = await markRead(sql, USER, "thor", "thor-1966-341");
    await sql`UPDATE run_issues SET deleted_at = now() WHERE id = ${id341}`;
    const before = await placementsOf("thor");
    const progressBefore = await progress();
    const at336 = before.find((p) => p.label === thor(336))!;

    const { body: done } = await post("thor", { labels: [thor(400), thor(341), thor(401)], after: at336.id });
    expect(done.created).toHaveLength(2);
    expect(done.restored).toEqual([{ id: id341, sequence: 12 }]);
    const issuesAfterInsert = await sql`SELECT id FROM issues ORDER BY id`;

    const { status } = await undo("thor", { after: done.after, created: done.created, restored: done.restored });
    expect(status).toBe(200);

    const now = await placementsOf("thor");
    // Every placement that was there before is back where it was, removed or not.
    for (const p of before) expect(now.find((n) => n.id === p.id), p.label).toEqual(p);
    // The created ones are removed, past the end, never deleted.
    const created = now.filter((n) => done.created.includes(n.id));
    expect(created.map((c) => c.label)).toEqual([thor(400), thor(401)]);
    expect(created.every((c) => c.deleted && c.sequence > 13)).toBe(true);
    // The new issues stay, and no read mark moved.
    expect(await sql`SELECT id FROM issues ORDER BY id`).toEqual(issuesAfterInsert);
    expect(await progress()).toEqual(progressBefore);
  });

  it("refuses, changing nothing, when the run moved since the insert", async () => {
    const { body: done } = await post("thor", { labels: [thor(400)], after: null });
    await post("thor", { labels: [thor(401)], after: 0 });
    const before = await tables();
    const { status, body } = await undo("thor", { after: done.after, created: done.created, restored: done.restored });
    expect([status, body]).toEqual([409, { error: "The run has changed since." }]);
    expect(await tables()).toEqual(before);
  });

  it("an insert into an empty run undoes to an empty run", async () => {
    const { body: done } = await post("empty", { labels: [thor(400), thor(401)], after: null });
    await undo("empty", { after: done.after, created: done.created, restored: done.restored });
    expect((await placementsOf("empty")).every((p) => p.deleted)).toBe(true);
  });
});

// Task 6.111 (TASK-426, SA-104): an add at the end counts from the last issue still in the run.
describe("adding at the end again (6.111)", () => {
  const add = async (label: string, after: number | null = null) => (await post("thor", { labels: [label], after })).body;
  const back = (done: { after: number; created: number[]; restored: unknown[]; revived: string[] }) => undo("thor", {
    after: done.after, created: done.created, restored: done.restored, revived: done.revived,
  });
  /** The run as its page shows it: each live issue's number and label, in order. */
  const live = async () => (await placementsOf("thor")).filter((p) => !p.deleted).map((p) => [p.sequence, p.label]);
  const numberOf = async (label: string) => (await live()).find(([, l]) => l === label)?.[0];
  /** What the page shows of the twelve, #330 to #341. */
  const TWELVE = Array.from({ length: 12 }, (_, i) => [i + 1, thor(330 + i)]);
  async function noneShared() {
    const numbers = (await placementsOf("thor")).map((p) => p.sequence);
    expect(new Set(numbers).size, `numbers ${numbers}`).toBe(numbers.length);
  }

  // `thor` cut to twelve issues: #342, number 13, was removed long ago.
  const removeThirteenth = () => sql`UPDATE run_issues SET deleted_at = now() - interval '1 year'
    WHERE run_id = 'thor' AND issue_id = 'thor-1966-342' RETURNING id`;
  const cutToTwelve = () => sql`DELETE FROM run_issues WHERE run_id = 'thor' AND issue_id = 'thor-1966-342'`;

  it("an issue added at the end of a 12-issue run, undone and added again is number 13 both times, and so is another one", async () => {
    await cutToTwelve();
    for (const label of [thor(400), thor(400), thor(401), thor(400)]) {
      const done = await add(label);
      expect(await numberOf(label), label).toBe(13);
      await noneShared();
      expect((await back(done)).status).toBe(200);
      expect(await live()).toEqual(TWELVE);
      await noneShared();
    }
    // Two at once, one of them taken back before: 13 and 14.
    await post("thor", { labels: [thor(402), thor(401)], after: null });
    expect((await live()).slice(12)).toEqual([[13, thor(402)], [14, thor(401)]]);
    await noneShared();
  });

  it("a number 13 removed long ago doesn't hold its number, and undoing that removal puts its issue back", async () => {
    const [{ id }] = await removeThirteenth();
    const done = await add(thor(400));
    expect(await numberOf(thor(400))).toBe(13);
    await noneShared();

    // A removal's undo makes the row live where it now is: after the new issue.
    await sql`UPDATE run_issues SET deleted_at = NULL WHERE id = ${id}`;
    expect(await live()).toEqual([...TWELVE, [13, thor(400)], [14, thor(342)]]);
    await noneShared();

    // Taking the new issue back closes the run up again.
    expect((await back(done)).status).toBe(200);
    expect(await live()).toEqual([...TWELVE, [13, thor(342)]]);
    await noneShared();
  });

  it("the issue removed long ago comes back through an add too, after the new one, on the row it had", async () => {
    const [{ id }] = await removeThirteenth();
    await add(thor(400));
    const done = await add(thor(342));
    expect(done.restored.map((r: { id: number }) => r.id)).toEqual([id]);
    expect(await live()).toEqual([...TWELVE, [13, thor(400)], [14, thor(342)]]);
    await noneShared();

    expect((await back(done)).status).toBe(200);
    expect(await live()).toEqual([...TWELVE, [13, thor(400)]]);
    await noneShared();
  });

  it("the undo of an add that brought a row back shares no number with an issue removed long ago, moved there since", async () => {
    await removeThirteenth();
    await back(await add(thor(400)));
    // Both removed: #342 at 13, #400 at 14.
    const again = await add(thor(400));
    expect(again.restored[0].sequence).toBe(14);
    await add(thor(401));
    expect((await back(again)).status).toBe(200);
    expect(await live()).toEqual([...TWELVE, [13, thor(401)]]);
    expect((await placementsOf("thor")).filter((p) => p.deleted).map((p) => [p.sequence, p.label]))
      .toEqual([[14, thor(342)], [15, thor(400)]]);
    await noneShared();
  });

  it("the undo of an add that brought a row back shares no number with an issue another tab added after it", async () => {
    await cutToTwelve();
    await back(await add(thor(400)));
    const again = await add(thor(400));
    expect(again.restored).toHaveLength(1);
    const other = await add(thor(401));
    expect(await live()).toEqual([...TWELVE, [13, thor(400)], [14, thor(401)]]);

    expect((await back(again)).status).toBe(200);
    expect(await live()).toEqual([...TWELVE, [13, thor(401)]]);
    await noneShared();
    // The other tab's undo finds its issue moved, and refuses as it always has.
    expect((await back(other)).status).toBe(409);
  });

  it("the same undo after the other tab took its issue back", async () => {
    await cutToTwelve();
    await back(await add(thor(400)));
    const again = await add(thor(400));
    expect((await back(await add(thor(401)))).status).toBe(200);
    expect((await back(again)).status).toBe(200);
    expect(await live()).toEqual(TWELVE);
    await noneShared();
  });

  it("the same undo of two issues, one brought back and one new, after the other tab added two", async () => {
    await cutToTwelve();
    await back(await add(thor(400)));
    const { body: both } = await post("thor", { labels: [thor(401), thor(400)], after: null });
    expect([both.created.length, both.restored.length]).toEqual([1, 1]);
    await post("thor", { labels: [thor(402), thor(403)], after: null });
    expect((await back(both)).status).toBe(200);
    expect(await live()).toEqual([...TWELVE, [13, thor(402)], [14, thor(403)]]);
    await noneShared();
  });

  it("an add in the middle and one at the start, with a removed row in the run, number as before", async () => {
    await removeThirteenth();
    const at336 = (await placementsOf("thor")).find((p) => p.label === thor(336))!;
    await add(thor(400), at336.id);
    expect((await live()).slice(6, 9)).toEqual([[7, thor(336)], [8, thor(400)], [9, thor(337)]]);
    await add(thor(401), 0);
    expect((await live()).slice(0, 2)).toEqual([[1, thor(401)], [2, thor(330)]]);
    expect((await live()).map(([n]) => n)).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
    await noneShared();
  });

  it("a run with nothing left in it starts at 1", async () => {
    const done = (await post("empty", { labels: [thor(400), thor(401)], after: null })).body;
    await undo("empty", { after: done.after, created: done.created, restored: done.restored });
    await post("empty", { labels: [thor(402)], after: null });
    expect((await placementsOf("empty")).filter((p) => !p.deleted).map((p) => [p.sequence, p.label])).toEqual([[1, thor(402)]]);
  });
});

describe("the route", () => {
  it("answers GET with the run's placements, removed ones flagged, in order", async () => {
    await sql`UPDATE run_issues SET deleted_at = now() WHERE run_id = 'thor' AND issue_id = 'thor-1966-331'`;
    const res = await route.GET(new Request("http://test/api"), params("thor"));
    const body = await res.json();
    expect(body.run).toEqual({ id: "thor", title: "Simonson — Thor" });
    expect(body.placements).toHaveLength(13);
    expect(body.placements[1]).toMatchObject({ label: thor(331), removed: true, sequence: 2 });
  });

  it("answers GET in reading order when the placements' ids run the other way", async () => {
    for (const n of [3, 2, 1]) {
      await sql`INSERT INTO run_issues (run_id, sequence, issue_id) VALUES ('empty', ${n}, ${"thor-1966-" + (329 + n)})`;
    }
    const body = await (await route.GET(new Request("http://test/api"), params("empty"))).json();
    expect(body.placements.map((p: Placement) => p.label)).toEqual([thor(330), thor(331), thor(332)]);
  });

  it("refuses a run that doesn't exist, an anchor from another run, and an empty list", async () => {
    expect((await route.GET(new Request("http://test/api"), params("nope"))).status).toBe(404);
    expect((await post("nope", { labels: [thor(400)], after: null })).status).toBe(404);
    const [foreign] = await sql`SELECT id FROM run_issues WHERE run_id = 'other' LIMIT 1`;
    expect((await post("thor", { labels: [thor(400)], after: foreign.id })).status).toBe(400);
    expect((await post("thor", { labels: [], after: null })).status).toBe(400);
  });

  it("knows each series and its volume years from the labels", async () => {
    await sql`INSERT INTO issues (id, label) VALUES ('t-a', 'Thor (1966) Annual #13'),
              ('ffa', 'Fantastic Four Annual (1963) #19'), ('cabal', 'Dark Reign: The Cabal'), ('sw', 'Captain America: Sam Wilson #3')`;
    const known = await queries.knownSeries();
    expect(known).toEqual([
      { title: "Captain America", years: CAP_YEARS },
      { title: "Captain America: Sam Wilson", years: [] },
      { title: "Fantastic Four Annual", years: [1963] },
      { title: "Thor", years: [1966] },
    ]);
  });
});
