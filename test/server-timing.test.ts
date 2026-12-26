// Task 0.14f: the books screens' server time against development. The script
// (scripts/perf/server-timing.mjs) never connects to a database itself and
// refuses a live env file; the app's dev-only query log (src/lib/query-log.ts)
// records each query's start and end, and the script groups them into waves by
// the query budget's rule (test/query-budget.test.ts: a wave starts when
// nothing is in flight).
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { afterAll, describe, expect, it } from "vitest";
import {
  booksRoutes, hrefsIn, refuseLive, renderRun, waves,
} from "../scripts/perf/server-timing.mjs";
import { ROUTES } from "../scripts/perf/routes.mjs";
import { queryLogFile, withQueryLog, type QueryLogLine } from "../src/lib/query-log";
import { testSql } from "./db";

const sql = testSql();
afterAll(async () => { await sql.end(); });

describe("the timing script refuses production (AC-5)", () => {
  it("refuses an env file that sets LEDGER_LIVE=true", () => {
    expect(refuseLive(parseEnv('DATABASE_URL="postgres://x/y"\nLEDGER_LIVE=true\n'))).toMatch(/LEDGER_LIVE=true/);
    expect(refuseLive(parseEnv("export LEDGER_LIVE='TRUE'\n"))).toMatch(/LEDGER_LIVE=true/);
    expect(refuseLive(parseEnv("# LEDGER_LIVE=true\nLEDGER_LIVE=false\n"))).toBeNull();
    expect(refuseLive(parseEnv('DATABASE_URL="postgres://x/y"\n'))).toBeNull();
  });

  it("refuses a shell that sets LEDGER_LIVE=true, and a file named .env.live whatever it sets", () => {
    const dev = parseEnv('DATABASE_URL="postgres://x/y"\n');
    expect(refuseLive(dev, { file: ".env", processEnv: { LEDGER_LIVE: "true" } })).toMatch(/shell sets LEDGER_LIVE=true/);
    expect(refuseLive(dev, { file: "C:/repo/.env.live" })).toMatch(/\.env\.live is production's/);
    expect(refuseLive(dev, { file: ".env", processEnv: { LEDGER_LIVE: "false" } })).toBeNull();
  });

  // Task 6.51 (TD-58): the loaders' rule, so a value this can't read is never taken for "not live".
  it("refuses anything but empty, false, 0 or no, from the env file or the shell", () => {
    for (const value of ["true # note", "true   # since the cutover", "on", "ture", "1", "YES"]) {
      expect(refuseLive(parseEnv(`LEDGER_LIVE=${value}\n`)), value).toMatch(/env file sets LEDGER_LIVE=true/);
      expect(refuseLive({}, { processEnv: { LEDGER_LIVE: value } }), value).toMatch(/shell sets LEDGER_LIVE=true/);
    }
    for (const value of ["", "false", "0", "no", "FALSE", "false # not yet"]) {
      expect(refuseLive(parseEnv(`LEDGER_LIVE=${value}\n`)), value).toBeNull();
    }
    for (const value of ["", "false", "0", "no", " No "]) {
      expect(refuseLive({}, { processEnv: { LEDGER_LIVE: value } }), value).toBeNull();
    }
  });

  it("the script exits non-zero on a live env file before starting anything", () => {
    const dir = mkdtempSync(join(tmpdir(), "server-timing-"));
    try {
      const file = join(dir, "live.env");
      writeFileSync(file, 'DATABASE_URL="postgres://nowhere.invalid/db"\nLEDGER_LIVE=true\nAPP_PASSCODE=x\n');
      const r = spawnSync(process.execPath, ["scripts/perf/server-timing.mjs", "--env", file], {
        encoding: "utf8", timeout: 20_000,
      });
      expect(r.status).toBe(1);
      expect(r.stderr).toMatch(/LEDGER_LIVE=true/);
      expect(r.stdout).not.toMatch(/next dev/);
      // PowerShell 5.1 starts a UTF-8 file with a byte order mark, which must not hide the first line (6.51).
      writeFileSync(file, "\uFEFFLEDGER_LIVE=true\nAPP_PASSCODE=\n");
      const marked = spawnSync(process.execPath, ["scripts/perf/server-timing.mjs", "--env", file], {
        encoding: "utf8", timeout: 20_000,
      });
      expect(marked.status).toBe(1);
      expect(marked.stderr).toMatch(/LEDGER_LIVE=true/);
      // The window's own flag refuses too. With no passcode in the file the script could go no further anyway.
      writeFileSync(file, 'DATABASE_URL="postgres://nowhere.invalid/db"\nAPP_PASSCODE=\n');
      const shell = spawnSync(process.execPath, ["scripts/perf/server-timing.mjs", "--env", file], {
        encoding: "utf8", timeout: 20_000, env: { ...process.env, LEDGER_LIVE: "on" },
      });
      expect(shell.status).toBe(1);
      expect(shell.stderr).toMatch(/shell sets LEDGER_LIVE=true/);
      // A file named .env.live is refused by its name before it is opened: this one doesn't exist.
      const named = spawnSync(process.execPath, ["scripts/perf/server-timing.mjs", "--env", join(dir, ".env.live")], {
        encoding: "utf8", timeout: 20_000,
      });
      expect(named.status).toBe(1);
      expect(named.stderr).toMatch(/\.env\.live is production's/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("what the script loads", () => {
  it("takes every books route in routes.mjs and nothing else", () => {
    const ids = booksRoutes(ROUTES).map((r) => r.id);
    for (const id of ["book", "library", "books-status", "plan", "shelves", "series", "top", "releases", "books-add", "books"]) {
      expect(ids).toContain(id);
    }
    expect(ids).not.toContain("comics");
    expect(ids).not.toContain("issue");
    expect(ids).not.toContain("settings");
  });

  it("finds a resolve route's first link by its selector's href prefix, in page order", () => {
    const html = '<a href="/books/series">All</a><div class="series-row"><a href="/books/series/s1">One</a></div>'
      + '<a href="/books/series/s2?x=1&amp;y=2">Two</a>';
    expect(hrefsIn(html, '.series-row a[href^="/books/series/"]')).toEqual(["/books/series/s1", "/books/series/s2?x=1&y=2"]);
    expect(hrefsIn(html, ".nothing")).toEqual([]);
  });
});

describe("waves", () => {
  const line = (start: number, end: number): QueryLogLine => ({ start, end, ok: true, sql: "SELECT 1" });

  it("groups queries into waves: a wave starts when nothing is in flight", () => {
    // Two overlapping, then one after both end, then one starting before that one ends.
    const got = waves([line(100, 150), line(105, 190), line(200, 260), line(250, 300)]);
    expect(got).toEqual([{ queries: 2, ms: 90 }, { queries: 2, ms: 100 }]);
  });

  it("orders by start whatever order the log wrote them in (each line is written when its query ends)", () => {
    expect(waves([line(105, 190), line(100, 150)])).toEqual([{ queries: 2, ms: 90 }]);
    expect(waves([])).toEqual([]);
  });

  it("renders a run with each route's cold and warm waves, flagging a warm route over 500 ms", () => {
    const md = renderRun({
      label: "first", date: "2026-11-30", idleMinutes: 6, warmRuns: 3,
      rows: [
        { id: "top", path: "/books/top", cold: { ms: 2400, waves: [{ queries: 2, ms: 1900 }] }, warm: { ms: 640, waves: [{ queries: 2, ms: 520 }] } },
        { id: "shelves", path: "/books/shelves", cold: { error: "500 Internal Server Error" }, warm: { ms: 120, waves: [{ queries: 1, ms: 40 }] } },
      ],
    });
    expect(md).toMatch(/^## Run: first \(2026-11-30\)/);
    expect(md).toMatch(/\| top \| `\/books\/top` \| 2400 \| 1900 \| 2q 1900 \| 640 \| 520 \| 2q 520 \| \*\*over\*\* \|/);
    expect(md).toMatch(/\| shelves \| `\/books\/shelves` \| 500 Internal Server Error \|/);
    expect(md).toMatch(/\| 120 \| 40 \| 1q 40 \| {2}\|/);
  });
});

describe("the dev-only query log (src/lib/query-log.ts)", () => {
  it("leaves the client unwrapped in production or without LEDGER_QUERY_LOG", () => {
    expect(queryLogFile({ NODE_ENV: "production", LEDGER_QUERY_LOG: "q.log" })).toBeNull();
    expect(queryLogFile({ NODE_ENV: "development" })).toBeNull();
    expect(queryLogFile({ NODE_ENV: "development", LEDGER_QUERY_LOG: "q.log" })).toBe("q.log");
    expect(withQueryLog(sql, null)).toBe(sql);
  });

  it("records each query's start and end, once, and never runs a fragment on its own", async () => {
    const written: QueryLogLine[] = [];
    const logged = withQueryLog(sql, "q.log", (_file, text) => { written.push(JSON.parse(text)); });
    const before = performance.timeOrigin + performance.now();
    const [a, b] = await Promise.all([logged`SELECT pg_sleep(0.05), 1 AS n`, logged`SELECT ${logged`2`}::int AS n`]);
    expect(a[0].n).toBe(1);
    expect(b[0].n).toBe(2);
    // Two queries, not three: the nested fragment rode inside the second.
    expect(written).toHaveLength(2);
    for (const l of written) {
      expect(l.ok).toBe(true);
      expect(l.start).toBeGreaterThanOrEqual(before);
      expect(l.end).toBeGreaterThan(l.start);
    }
    const slow = written.find((l) => l.sql.includes("pg_sleep"))!;
    expect(slow.end - slow.start).toBeGreaterThanOrEqual(45);
    expect(waves(written)).toHaveLength(1);
    // What isn't a tagged query passes through: unsafe and identifiers still work.
    expect((await logged.unsafe("SELECT 3 AS n"))[0].n).toBe(3);
    expect(written).toHaveLength(2);
  });

  it("drops a line it can't write, and the query still answers its caller", async () => {
    const logged = withQueryLog(sql, "q.log", () => { throw new Error("no such folder"); });
    const unhandled: unknown[] = [];
    const onUnhandled = (e: unknown) => { unhandled.push(e); };
    process.on("unhandledRejection", onUnhandled);
    try {
      expect((await logged`SELECT 4 AS n`)[0].n).toBe(4);
      await new Promise((r) => setTimeout(r, 20));
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("records a failed query as not ok", async () => {
    const written: QueryLogLine[] = [];
    const logged = withQueryLog(sql, "q.log", (_file, text) => { written.push(JSON.parse(text)); });
    await expect(logged`SELECT * FROM no_such_table_0_14f`).rejects.toThrow();
    expect(written).toEqual([expect.objectContaining({ ok: false })]);
  });
});
