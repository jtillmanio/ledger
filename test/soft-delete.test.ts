// Task 0.4: every read filters deleted_at, a soft-deleted placement keeps its
// reading history (R3-06), and re-adding an issue restores its row (S-07).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { markRead, testSql, truncateAll } from "./db";

const sql = testSql();
const USER = "test-user";
type Queries = typeof import("../src/db/book-top-queries")
  & typeof import("../src/db/comics-queries")
  & typeof import("../src/db/library-queries");
type Writes = typeof import("../src/db/comics-writes");
let q: Queries;
let w: Writes;
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = {
    ...(await import("../src/db/book-top-queries")),
    ...(await import("../src/db/comics-queries")),
    ...(await import("../src/db/library-queries")),
  };
  w = await import("../src/db/comics-writes");
  appSql = (await import("../src/db")).sql;
});

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

async function run(id: string, issueIds: string[]) {
  await sql`INSERT INTO runs (id, title) VALUES (${id}, ${"Run " + id})`;
  for (const [n, issue] of issueIds.entries()) {
    await sql`INSERT INTO issues (id, label) VALUES (${issue}, ${"Issue " + issue})
              ON CONFLICT DO NOTHING`;
    await sql`INSERT INTO run_issues (run_id, sequence, issue_id) VALUES (${id}, ${n + 1}, ${issue})`;
  }
}

const count = async (table: string) =>
  (await sql.unsafe(`SELECT count(*)::int AS n FROM ${table}`))[0].n as number;

describe("a soft-deleted run", () => {
  it("disappears from listRuns while its issues and prereq edges still exist", async () => {
    await run("a", ["a1", "a2"]);
    await run("b", ["b1"]);
    await sql`INSERT INTO prereqs (run_id, prereq_run_id, type) VALUES ('b', 'a', 'hard')`;
    expect((await q.listRuns(USER)).map((r) => r.id).sort()).toEqual(["a", "b"]);

    await sql`UPDATE runs SET deleted_at = now() WHERE id = 'a'`;

    expect((await q.listRuns(USER)).map((r) => r.id)).toEqual(["b"]);
    expect(await q.runDetail(USER, "a")).toBeNull();
    expect(await count("issues")).toBe(3);
    expect(await count("run_issues")).toBe(3);
    expect(await count("prereqs")).toBe(1);
  });

  it("stops blocking a run that depended on it, and leaves the prereq list", async () => {
    await run("a", ["a1"]);
    await run("b", ["b1"]);
    await sql`INSERT INTO prereqs (run_id, prereq_run_id, type) VALUES ('b', 'a', 'hard')`;
    expect((await q.listRuns(USER)).find((r) => r.id === "b")?.readiness).toBe("blocked");

    await sql`UPDATE runs SET deleted_at = now() WHERE id = 'a'`;

    expect((await q.listRuns(USER)).find((r) => r.id === "b")?.readiness).toBe("ready_all");
    expect((await q.runDetail(USER, "b"))?.prereqs).toEqual([]);
  });
});

describe("a soft-deleted placement (R3-06)", () => {
  it("keeps its progress row, leaves the counts, and brings the read mark back on restore", async () => {
    await run("a", ["a1", "a2"]);
    await markRead(sql, USER, "a", "a1");

    await w.removeIssueFromRun("a", "a1");

    expect(await count("issue_progress")).toBe(1);
    const gone = await q.runDetail(USER, "a");
    expect(gone?.issues.map((i) => i.id)).toEqual(["a2"]);
    expect(Number(gone?.run.total_issues)).toBe(1);
    expect((await q.catalogTotals(USER)).total).toBe(1);

    expect(await w.insertIssuesIntoRun("a", 0, ["Issue a1"])).toMatchObject({ ok: true, created: [], skipped: [] });
    const back = await q.runDetail(USER, "a");
    expect(back?.issues.find((i) => i.id === "a1")?.completed).toBe(true);
    expect(Number(back?.run.read_issues)).toBe(1);
  });

  it("is restored, not duplicated, when the issue is added again", async () => {
    await run("a", ["a1", "a2", "a3"]);
    await markRead(sql, USER, "a", "a2");
    await w.removeIssueFromRun("a", "a2");

    // Re-add at the front: a1 and a3 shift, and a2 takes sequence 1.
    expect(await w.insertIssuesIntoRun("a", 0, ["Issue a2"])).toMatchObject({ ok: true, created: [], skipped: [] });

    const rows = await sql`SELECT issue_id, sequence, deleted_at FROM run_issues
                           WHERE run_id = 'a' ORDER BY sequence`;
    expect(rows.map((r) => [r.issue_id, r.sequence])).toEqual([["a2", 1], ["a1", 2], ["a3", 4]]);
    expect(rows.every((r) => r.deleted_at === null)).toBe(true);
    expect(await count("run_issues")).toBe(3);
    expect(await count("issue_progress")).toBe(1);
  });

  it("does nothing when the issue is already in the run", async () => {
    await run("a", ["a1"]);
    expect(await w.insertIssuesIntoRun("a", 0, ["Issue a1"])).toMatchObject({ ok: true, created: [], restored: [], skipped: ["Issue a1"] });
    expect(await count("run_issues")).toBe(1);
  });
});

describe("a soft-deleted book", () => {
  it("leaves listBooks and its series", async () => {
    await sql`INSERT INTO book_series (id, name) VALUES ('s', 'Series')`;
    await sql`INSERT INTO books (id, title, series_id) VALUES ('b1', 'One', 's'), ('b2', 'Two', 's')`;
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'b2'`;

    expect((await q.listBooks(USER)).map((b) => b.id)).toEqual(["b1"]);
    const [series] = await sql`SELECT books_listed FROM series_progress WHERE series_id = 's'`;
    expect(Number(series.books_listed)).toBe(1);
    expect(await count("books")).toBe(2);
  });

  it("leaves the No year count, so Top books' switcher agrees with the list it opens", async () => {
    await sql`INSERT INTO books (id, title) VALUES ('u1', 'Undated'), ('u2', 'Deleted undated')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'u1', 'read'), (${USER}, 'u2', 'read')`;
    await sql`UPDATE books SET deleted_at = now() WHERE id = 'u2'`;
    expect((await q.topBookYears(USER)).undated).toBe(1);
    expect((await q.topBooksYear(USER, null)).map((r) => r.book_id)).toEqual(["u1"]);
  });
});

describe("prerequisite walk", () => {
  it("stops at a soft-deleted run and shows the runs behind it again on restore", async () => {
    await run("a", ["a1"]);
    await run("b", ["b1"]);
    await run("c", ["c1"]);
    await sql`INSERT INTO prereqs (run_id, prereq_run_id, type) VALUES ('c', 'b', 'hard'), ('b', 'a', 'hard')`;
    const ids = async () =>
      (await sql`SELECT run_id FROM run_ancestors('c') ORDER BY run_id`).map((r) => r.run_id);
    expect(await ids()).toEqual(["a", "b"]);
    await sql`UPDATE runs SET deleted_at = now() WHERE id = 'b'`;
    expect(await ids()).toEqual([]);
    await sql`UPDATE runs SET deleted_at = NULL WHERE id = 'b'`;
    expect(await ids()).toEqual(["a", "b"]);
  });

  it("drops a soft-deleted run's events from event_tracks and its segments", async () => {
    await run("a", ["a1"]);
    await sql`INSERT INTO tracks (id, name) VALUES ('t', 'Track')`;
    await sql`INSERT INTO run_tracks (run_id, track_id) VALUES ('a', 't')`;
    await sql`INSERT INTO events (id, name) VALUES ('e', 'Event')`;
    await sql`INSERT INTO event_runs (event_id, run_id) VALUES ('e', 'a')`;
    expect(await count("event_tracks")).toBe(1);
    expect(await count("run_read_segments")).toBe(1);
    await sql`UPDATE runs SET deleted_at = now() WHERE id = 'a'`;
    expect(await count("event_tracks")).toBe(0);
    expect(await count("run_read_segments")).toBe(0);
  });
});
