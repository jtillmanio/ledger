import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import postgres from "postgres";
import { describe, expect, it } from "vitest";
import { NO_DATABASE_ENV, splitTestFiles, usesDatabase } from "../scripts/lib/test-projects.mjs";
import { checkTestUrl, dbIdentity } from "../scripts/lib/testdb.mjs";
import config from "../vitest.config";

// Task 0.20b: vitest.config.ts runs the files that need no database in parallel
// and the rest one at a time. A file sorted wrongly must not be lost, run twice,
// or reach a real database.

const HOST = "this-file-runs-in-the-no-database-project.invalid";
const { database, noDatabase } = splitTestFiles();

/** Every test file on disk, listed by git rather than by the code under test. */
function testFilesFromGit() {
  const out = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "--", "test", "src"], {
    encoding: "utf8",
  });
  return out.split("\n").filter((f) => /\.test\.tsx?$/.test(f) && existsSync(f)).sort();
}

function project(name: string) {
  const found = (config.test?.projects ?? []).flatMap((p) =>
    typeof p === "object" && "test" in p && p.test?.name === name ? [p] : []);
  expect(found, `one project named ${name}`).toHaveLength(1);
  return found[0];
}

describe("every test file is in exactly one project", () => {
  it("puts no file in both lists, and leaves none out", () => {
    expect(noDatabase.filter((f) => database.includes(f))).toEqual([]);
    expect([...database, ...noDatabase].sort()).toEqual(testFilesFromGit());
    expect(noDatabase.length).toBeGreaterThan(0);
  });

  it("puts every file naming testSql, requireTestUrl or TEST_DATABASE_URL in the one-at-a-time list", () => {
    const naming = testFilesFromGit().filter((f) => {
      const text = readFileSync(f, "utf8");
      return ["testSql", "requireTestUrl", "TEST_DATABASE_URL"].some((name) => text.includes(name));
    });
    expect(database).toEqual(naming);
  });

  it.each([
    ['import { testSql } from "./db";', true],
    ['import { requireTestUrl } from "../scripts/lib/testdb.mjs";', true],
    ["process.env.TEST_DATABASE_URL", true],
    ["// only mentions testSql", true],
    ['import type { InboxNote } from "../src/db/shared-queries";', false],
    ["process.env.DATABASE_URL", false],
  ])("usesDatabase(%j) is %s", (text, expected) => {
    expect(usesDatabase(text)).toBe(expected);
  });
});

describe("vitest.config.ts runs the two lists as two projects", () => {
  it("runs no-database first, in parallel", () => {
    const p = project("no-database");
    expect(p.extends).toBe(true);
    expect(p.test?.include).toEqual(noDatabase);
    expect(p.test?.fileParallelism).toBe(true);
    expect(p.test?.sequence?.groupOrder).toBe(0);
  });

  it("then runs database, one file at a time, on the real test database", () => {
    const p = project("database");
    expect(p.extends).toBe(true);
    expect(p.test?.include).toEqual(database);
    expect(p.test?.fileParallelism).toBe(false);
    expect(p.test?.sequence?.groupOrder).toBe(1);
    expect(p.test?.env).toBeUndefined();
  });

  it("gives only no-database the longer time limit: a slow query must still fail at 5 s", () => {
    expect(project("no-database").test?.testTimeout).toBe(30_000);
    expect(project("database").test?.testTimeout).toBeUndefined();
    expect(config.test?.testTimeout).toBeUndefined();
  });

  it("has no third project, and no include of its own to run a file twice", () => {
    expect(config.test?.projects).toHaveLength(2);
    expect(config.test?.include).toBeUndefined();
  });
});

describe("a path is safe as an include pattern", () => {
  // vitest takes globs, and route folders are named in glob characters: [id] is also "i or d".
  it("collects a test beside a route, in its own project", () => {
    const files = {
      "src/app/comics/[runId]/page.test.tsx": "",
      "src/app/@modal/(.)book/[id]/page.test.ts": "// testSql",
      "src/app/comics/(dash)/layout.test.ts": "",
      "test/plain.test.ts": "// testSql",
    };
    const root = mkdtempSync(join(tmpdir(), "ledger-test-projects-"));
    try {
      for (const [file, text] of Object.entries(files)) {
        mkdirSync(dirname(join(root, file)), { recursive: true });
        writeFileSync(join(root, file), text);
      }
      const split = splitTestFiles(root);
      const projects = [["no-database", split.noDatabase], ["database", split.database]].map(([name, include]) =>
        ({ test: { name, include } }));
      writeFileSync(join(root, "vitest.config.mjs"), `export default ${JSON.stringify({ test: { projects } })};`);
      const out = execFileSync(process.execPath, ["node_modules/vitest/vitest.mjs", "list", "--filesOnly",
        "--root", root, "--config", join(root, "vitest.config.mjs")], { encoding: "utf8" });
      expect(out.split(/\r?\n/).filter((l) => l.startsWith("[")).sort()).toEqual([
        "[database] src/app/@modal/(.)book/[id]/page.test.ts",
        "[database] test/plain.test.ts",
        "[no-database] src/app/comics/(dash)/layout.test.ts",
        "[no-database] src/app/comics/[runId]/page.test.tsx",
      ]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 30_000);
});

describe("a file in no-database can't reach a database", () => {
  it("gets both URLs on a host that can't exist, as two databases the guard accepts", () => {
    const env = project("no-database").test?.env;
    expect(env).toEqual(NO_DATABASE_ENV);
    for (const url of [NO_DATABASE_ENV.DATABASE_URL, NO_DATABASE_ENV.TEST_DATABASE_URL]) {
      expect(new URL(url).hostname).toBe(HOST);
    }
    expect(dbIdentity(NO_DATABASE_ENV.DATABASE_URL)).not.toBe(dbIdentity(NO_DATABASE_ENV.TEST_DATABASE_URL));
    expect(checkTestUrl(NO_DATABASE_ENV.TEST_DATABASE_URL, NO_DATABASE_ENV.DATABASE_URL)).toBeNull();
  });

  it.each(["DATABASE_URL", "TEST_DATABASE_URL"] as const)("a query on its %s fails, naming the project", async (name) => {
    const sql = postgres(NO_DATABASE_ENV[name], { max: 1, prepare: false });
    try {
      await expect(sql`SELECT 1`).rejects.toThrow(`getaddrinfo ENOTFOUND ${HOST}`);
    } finally {
      await sql.end({ timeout: 1 });
    }
  });
});
