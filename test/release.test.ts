import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import { describe, expect, it } from "vitest";
import {
  alreadyProduction, backupSkewProblem, directUrl, dryRunNotice, needsBuild, pendingMigrations, promoteProblem, refProblem, releaseProblems, smokeProblem,
  snapshotsToPrune,
} from "../scripts/lib/release.mjs";

describe("needsBuild (what a preview and a release ask Vercel to build for)", () => {
  it("skips the nightly backup, docs, design, CI and Claude config", () => {
    expect(needsBuild(["backups/reading-2026-09-29.sql.gz"])).toBe(false);
    expect(needsBuild(["docs/START-HERE.md", "CLAUDE.md", "design/mockups.html"])).toBe(false);
    expect(needsBuild([".github/workflows/ci.yml", ".claude/rules/git.md"])).toBe(false);
  });

  it("skips a push that changes only the tests or their runners' configs: a CI fix round", () => {
    // Each preview build is a Neon branch plus a Lighthouse run of every route
    // against Vercel's Active CPU allowance, for an app that did not change.
    expect(needsBuild(["test/release.test.ts", "test/e2e/books.spec.ts", "test/fixtures/a.json"])).toBe(false);
    expect(needsBuild(["vitest.config.ts", "playwright.config.ts", "docs/STATUS.md"])).toBe(false);
  });

  it("still builds for scripts: vercel-build runs in the build, and perf is what Lighthouse measures with", () => {
    expect(needsBuild(["test/release.test.ts", "scripts/vercel-build.mjs"])).toBe(true);
    expect(needsBuild(["scripts/perf/routes.mjs"])).toBe(true);
    expect(needsBuild(["src/test/helper.ts"])).toBe(true);
    expect(needsBuild(["next.config.ts"])).toBe(true);
  });

  it("skips the tooling in scripts/, and builds for everything the build itself runs", () => {
    expect(needsBuild(["scripts/lane.mjs", "scripts/lib/merge-gate.mjs", "scripts/lib/release.d.mts", "scripts/preview-deploy.mjs"])).toBe(false);
    const runs = new Set(["scripts/vercel-build.mjs"]);
    for (const file of runs) {
      const src = readFileSync(file, "utf8");
      for (const [, path] of src.matchAll(/from "(\.{1,2}\/[^"]+)"/g)) runs.add(posix.join(posix.dirname(file), path));
      for (const [path] of src.matchAll(/(?<=")scripts\/[\w./-]+\.mjs(?=")/g)) runs.add(path);
    }
    expect([...runs]).toEqual(expect.arrayContaining(["scripts/sql.mjs", "scripts/lib/testdb.mjs", "scripts/lib/preview.mjs", "scripts/lib/release.mjs"]));
    for (const file of runs) expect(needsBuild([file]), file).toBe(true);
  });

  it("builds for app code, migrations, views and dependencies", () => {
    expect(needsBuild(["docs/05-roadmap.md", "src/app/comics/(dash)/page.tsx"])).toBe(true);
    expect(needsBuild(["drizzle/0005_a.sql"])).toBe(true);
    expect(needsBuild(["etl/views.sql"])).toBe(true);
    expect(needsBuild(["package-lock.json"])).toBe(true);
  });

  it("reads no change as nothing to build: Release then reuses the build it has", () => {
    expect(needsBuild([])).toBe(false);
  });
});

it("Vercel builds nothing by itself, main included, and skips nothing it is asked for (D-292)", () => {
  const vercel = JSON.parse(readFileSync("vercel.json", "utf8"));
  expect(vercel.git).toEqual({ deploymentEnabled: { "**": false } });
  // An ignore step would cancel the build Release or preview.yml asked for, and a canceled one still counts.
  expect(vercel).not.toHaveProperty("ignoreCommand");
});

// Without it git names a renamed file by its new path alone: src/x.ts moved to docs/ read as a docs change.
it("asks git for both paths of a renamed file wherever changed paths decide what runs", () => {
  for (const f of ["scripts/ci-scope.mjs", "scripts/preview-deploy.mjs", "scripts/release.mjs", "scripts/verify-docs.mjs"]) {
    const diffs = readFileSync(f, "utf8").split("\n").filter((l) => l.includes('"--name-only"'));
    expect(diffs.length, f).toBeGreaterThan(0);
    for (const l of diffs) expect(l, f).toContain("--no-renames");
  }
});

describe("pendingMigrations (drizzle-kit migrate's rule)", () => {
  const journal = [{ tag: "0003_a", when: 300 }, { tag: "0004_b", when: 400 }, { tag: "0005_c", when: 500 }];

  it("lists entries newer than the newest applied one", () => {
    expect(pendingMigrations(journal, ["300", "400"])).toEqual({ pending: ["0005_c"], unknown: [] });
    expect(pendingMigrations(journal, [300, 400, 500])).toEqual({ pending: [], unknown: [] });
  });

  it("lists everything on a database drizzle has never migrated", () => {
    expect(pendingMigrations(journal, []).pending).toEqual(["0003_a", "0004_b", "0005_c"]);
  });

  it("reports a database ahead of the code", () => {
    expect(pendingMigrations(journal, [300, 400, 500, 600]).unknown).toEqual([600]);
  });
});

describe("backupSkewProblem (the nightly backup's restore check)", () => {
  const commit = "bba27cdb4afed7a18092f955440db9c44ed7f935";
  // bba27cd's journal ended at 0018; production's database had been rebuilt through 0021 (2026-11-04).
  const journal = [{ tag: "0017_a", when: 1700 }, { tag: "0018_hardcover_cache", when: 1800 }];

  it("says nothing when the dump's migrations are the serving commit's", () => {
    expect(backupSkewProblem({ commit, entries: journal, applied: ["1700", "1800"] })).toBeNull();
  });

  it("names a database ahead of its app, and Release with Dry run unticked as the way out", () => {
    const problem = backupSkewProblem({ commit, entries: journal, applied: ["1700", "1800", "1900", "2000", "2100"] });
    expect(problem).toMatch(/database is ahead of its app: it holds 3 migration\(s\) that bba27cd/);
    expect(problem).toMatch(/Run Release from main with Dry run unticked/);
    // Release promotes main's newest build, which is the broken one until its fix is merged.
    expect(problem).toMatch(/If you rolled back because the new code was broken, merge the fix first\./);
  });

  it("names a database behind its app, and the migrations it lacks", () => {
    const problem = backupSkewProblem({ commit, entries: journal, applied: ["1700"] });
    expect(problem).toMatch(/database is behind its app: bba27cd.*1 migration\(s\).*\(0018_hardcover_cache\)/);
    expect(problem).toMatch(/Run Release from main with Dry run unticked/);
  });

  // Task 6.52 (TD-55): a rebuild of production is refused since the books cutover, so no message may send you to one.
  it("never tells you to rebuild", () => {
    for (const applied of [["1700"], ["1700", "1800", "1900"]]) {
      expect(backupSkewProblem({ commit, entries: journal, applied })).not.toMatch(/rebuild|cutover/i);
    }
  });
});

describe("scripts/backup-skew.mjs", () => {
  const dir = mkdtempSync(join(tmpdir(), "backup-skew-"));
  const journal = join(dir, "journal.json");
  writeFileSync(journal, JSON.stringify({ entries: [{ tag: "0017_a", when: 1700 }, { tag: "0018_b", when: 1800 }] }));
  const run = (stdin: string) => spawnSync(process.execPath, ["scripts/backup-skew.mjs", "bba27cdb4afed7a1", journal], { input: stdin, encoding: "utf8" });

  it("passes a dump whose migrations match, psql's -tA output as it comes", () => {
    const r = run("1700\n1800\n");
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/match bba27cd's journal/);
  });

  it("fails a dump ahead of the serving commit with a ::error:: annotation", () => {
    const r = run("1700\n1800\n1900\n");
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/^::error title=Production's app and database disagree::Production's database is ahead/m);
  });
});

describe("backup.yml", () => {
  const backup = readFileSync(".github/workflows/backup.yml", "utf8");

  it("compares the dump's migrations with the serving commit's journal after the restore, before the views", () => {
    const restore = backup.indexOf('gzip -dc "$DUMP" | PGOPTIONS');
    const skew = backup.indexOf('node scripts/backup-skew.mjs "$VIEWS_COMMIT" "$RUNNER_TEMP/journal.json"');
    const views = backup.indexOf('-f "$RUNNER_TEMP/views.sql"');
    expect(restore).toBeGreaterThan(-1);
    expect(skew).toBeGreaterThan(restore);
    expect(views).toBeGreaterThan(skew);
    expect(backup).toContain('git show "$VIEWS_COMMIT:drizzle/meta/_journal.json" > "$RUNNER_TEMP/journal.json"');
  });

  it("explains a views failure the migrations did not predict", () => {
    expect(backup).toMatch(/-f "\$RUNNER_TEMP\/views\.sql" \|\| \{\n\s+echo "::error::.*Run Release from main with Dry run unticked/);
  });
});

describe("dryRunNotice (Release's summary)", () => {
  const target = { sha: "391e5061234567" };

  it("tells a dry run that would have released that nothing was released, and how to release", () => {
    expect(dryRunNotice({ dryRun: true, target, problems: [] }))
      .toBe("Dry run: nothing was released, and production serves what it served before. " +
        "To release 391e506, run Release again from main with Dry run unticked.");
  });

  it("says nothing on a real release, a refused run, or with no build", () => {
    expect(dryRunNotice({ dryRun: false, target, problems: [] })).toBeNull();
    expect(dryRunNotice({ dryRun: true, target, problems: ["CI has not run on 391e506."] })).toBeNull();
    expect(dryRunNotice({ dryRun: true, target: null, problems: [] })).toBeNull();
  });
});

describe("directUrl", () => {
  it("drops -pooler from a Neon host and keeps everything else", () => {
    expect(directUrl("postgresql://u:p@ep-cool-bird-a1b2-pooler.c-2.us-east-2.aws.neon.tech/neondb?sslmode=require"))
      .toBe("postgresql://u:p@ep-cool-bird-a1b2.c-2.us-east-2.aws.neon.tech/neondb?sslmode=require");
  });

  it("leaves a direct URL alone", () => {
    const direct = "postgresql://u:p@ep-cool-bird-a1b2.c-2.us-east-2.aws.neon.tech/neondb?sslmode=require";
    expect(directUrl(direct)).toBe(direct);
  });
});

describe("refProblem (only main may release)", () => {
  it("releases from main, dry run or not", () => {
    expect(refProblem("refs/heads/main", false)).toBeNull();
    expect(refProblem("refs/heads/main", true)).toBeNull();
  });

  it("lets any other ref dry-run but refuses a real release from it", () => {
    expect(refProblem("refs/heads/chore/release-guards", true)).toBeNull();
    expect(refProblem("refs/heads/chore/release-guards", false)).toMatch(/must run from main, not refs\/heads\/chore\/release-guards/);
    expect(refProblem("refs/tags/v1", false)).toMatch(/must run from main/);
    expect(refProblem(undefined, false)).toMatch(/must run from main, not an unknown ref/);
  });
});

describe("release.yml", () => {
  const release = readFileSync(".github/workflows/release.yml", "utf8");

  it("dry-runs unless the dry_run box is unticked", () => {
    expect(release).toMatch(/\n {6}dry_run:\n(?: {8}.*\n)*? {8}default: true\n/);
  });
});

describe("releaseProblems", () => {
  const target = { sha: "abcdef1234567", url: "https://ledger-x.vercel.app" };
  const green = { status: "completed", conclusion: "success" };
  const ok = { live: true, target, tip: target.sha, ci: green, pending: [], unknown: [] };

  it("releases a green build with nothing newer", () => {
    expect(releaseProblems(ok)).toEqual([]);
    expect(releaseProblems({ ...ok, pending: ["0005_c"] })).toEqual([]);
  });

  it("refuses until CI is green: not finished yet, or failed", () => {
    // CI's `check` job starts when the others end, so just after a merge there is none (2026-12-30).
    for (const ci of [null, { status: "in_progress", conclusion: null }]) {
      expect(releaseProblems({ ...ok, ci })).toEqual(["CI has not finished on abcdef1. Run Release again when it is green."]);
    }
    expect(releaseProblems({ ...ok, ci: { status: "completed", conclusion: "failure" } })[0]).toMatch(/CI failure on abcdef1\./);
  });

  it("with LEDGER_LIVE not true, refuses to migrate and says to set the repo variable (6.52)", () => {
    expect(releaseProblems({ ...ok, live: false })).toEqual([]);
    const problems = releaseProblems({ ...ok, live: false, pending: ["0005_c"] });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/1 migration\(s\) to apply \(0005_c\).*repo variable LEDGER_LIVE is missing or wrong/);
    expect(problems[0]).toMatch(/gh variable set LEDGER_LIVE --body true/);
    expect(problems[0]).not.toMatch(/rebuild|cutover/i);
  });

  it("refuses to release code older than the live schema", () => {
    expect(releaseProblems({ ...ok, unknown: [600] })[0]).toMatch(/ahead of this code/);
  });

  it("judges the CI of main's tip when only tests or docs came after the build: the 2026-12-07 test-only fix to a red main", () => {
    const tip = "07a9f50c9999999";
    expect(releaseProblems({ ...ok, tip })).toEqual([]);
    expect(releaseProblems({ ...ok, tip, ci: { status: "completed", conclusion: "failure" } })[0])
      .toMatch(/CI failure on 07a9f50 \(main's tip; only tests, docs or config changed since abcdef1, whose build is released\)/);
  });
});

describe("promoteProblem", () => {
  const url = "ledger-x.vercel.app";

  it("promotes a ready production build", () => {
    expect(promoteProblem({ url, target: "production", readyState: "READY" })).toBeNull();
  });

  it("refuses a preview, and a build that is not ready", () => {
    expect(promoteProblem({ url, target: null, readyState: "READY" })).toMatch(/preview build, not production/);
    expect(promoteProblem({ url, target: "production", readyState: "ERROR" })).toMatch(/is ERROR, not READY/);
  });
});

describe("alreadyProduction", () => {
  // Release run 37895800834, 2026-10-09: four docs-only merges after the last
  // release had no builds, so plan picked the build already in production.
  const live = {
    error: {
      code: "conflict",
      message: "The provided deploymentId (dpl_ESCX1tspAkQMzvNgF8BRgSp2pWFV) is already the current production deployment.",
    },
  };

  it("treats Vercel's 'already the current production deployment' 409 as nothing to promote", () => {
    expect(alreadyProduction(409, live)).toBe(true);
  });

  it("still fails on any other conflict or error", () => {
    expect(alreadyProduction(409, { error: { code: "conflict", message: "A promotion is already in progress." } })).toBe(false);
    expect(alreadyProduction(409, null)).toBe(false);
    expect(alreadyProduction(400, live)).toBe(false);
    expect(alreadyProduction(403, { error: { code: "forbidden", message: "Not authorized" } })).toBe(false);
  });
});

describe("smokeProblem", () => {
  const sha = "abcdef1234567";

  it("passes when production serves the released commit, healthy", () => {
    expect(smokeProblem({ status: 200, body: { ok: true, commit: sha }, sha })).toBeNull();
  });

  it("keeps waiting while the old build still serves", () => {
    expect(smokeProblem({ status: 200, body: { ok: true, commit: "0123456789" }, sha }))
      .toMatch(/still serves 0123456, not abcdef1/);
  });

  it("names the failed check, a missing commit, and a page that is not the app", () => {
    expect(smokeProblem({ status: 503, body: { ok: false, failed: "views", commit: sha }, sha })).toMatch(/views check failed/);
    expect(smokeProblem({ status: 200, body: { ok: true, commit: null }, sha })).toMatch(/System Environment Variables/);
    expect(smokeProblem({ status: 404, body: null, sha })).toMatch(/without JSON/);
  });

  // 2026-10-02: every deployment, production included, is behind Vercel
  // Authentication, and its login page answered 200 in HTML.
  it("names Vercel Authentication instead of 'without JSON' when it lands on the login page", () => {
    const finalUrl = "https://vercel.com/sso-api?url=https%3A%2F%2Fledger.vercel.app%2Fapi%2Fhealth&nonce=x";
    expect(smokeProblem({ status: 200, body: null, sha, finalUrl }))
      .toMatch(/behind Vercel Authentication.*VERCEL_AUTOMATION_BYPASS_SECRET/);
    expect(smokeProblem({ status: 200, body: null, sha, finalUrl, bypass: true }))
      .toMatch(/refused the protection-bypass secret/);
    expect(smokeProblem({ status: 200, body: { ok: true, commit: sha }, sha, finalUrl: "https://ledger.vercel.app/api/health" }))
      .toBeNull();
  });

  it("suggests a pinned deployment URL when the old commit keeps answering", () => {
    expect(smokeProblem({ status: 200, body: { ok: true, commit: "0123456789" }, sha }))
      .toMatch(/one deployment rather than the production domain/);
  });
});

describe("snapshotsToPrune", () => {
  it("keeps the newest pre-release branches and never touches others", () => {
    const branches = [
      { name: "main", created_at: "2026-01-01T00:00:00Z" },
      { name: "preview/task/1.3", created_at: "2026-02-01T00:00:00Z" },
      { name: "pre-release/a", created_at: "2026-03-01T00:00:00Z" },
      { name: "pre-release/c", created_at: "2026-05-01T00:00:00Z" },
      { name: "pre-release/b", created_at: "2026-04-01T00:00:00Z" },
    ];
    expect(snapshotsToPrune(branches, 2).map((b) => b.name)).toEqual(["pre-release/a"]);
  });
});
