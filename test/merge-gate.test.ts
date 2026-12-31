// The merge gate (D-287, docs/AUTO-MERGE.md): which pull requests may merge themselves. Fixtures only: the real pull
// requests reach these functions through scripts/merge-gate.mjs.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { prStep } from "../scripts/lib/lane.mjs";
import {
  PATCH_ID, REVIEW_STEP, UNREVIEWED_LIMIT, changedSince, checks, criteria, currentChecks, describe as inWords,
  filesLevel, mainConclusion, newestReview, notAdditive, pathLevel, readTasks, reviewRan, sqlStatements, statusCheck, verdict, viewsBeyond,
  type GateInput, type TaskChange,
} from "../scripts/lib/merge-gate.mjs";

const task = (fields: Record<string, string> = {}, ac = "- [ ] AC-1: it works") => {
  const fm = { id: "TASK-900", title: "6.99 A thing (1 of 2)", status: "Ready", lane: "db-split", merge: "2", plan_status: "none", ...fields };
  return `---\n${Object.entries(fm).map(([k, v]) => `${k}: ${v}`).join("\n")}\n---\n\n## Acceptance criteria\n\n${ac}\n\n## Plan\n\ntext\n`;
};
const NAME = "TASK-900-a-thing.md";
const finished = (fields: Record<string, string> = {}): TaskChange => ({
  name: NAME,
  before: task(fields),
  after: task({ ...fields, status: "Done", plan_status: fields.plan_status ?? "checked" }, "- [x] AC-1: it works"),
  main: task(fields),
});

/** A level 2 lane task with everything green. */
const good = (over: Partial<GateInput> = {}): GateInput => ({
  pr: { title: "task 6.99: do a thing", draft: false, base: "main", sameRepo: true, labels: [] },
  files: ["src/lib/plan.ts", "test/plan.test.ts", `docs/tasks/${NAME}`, `docs/tasks/archive/${NAME}`],
  migrations: [],
  views: null,
  roadmap: null,
  tasks: [finished()],
  checks: [{ name: "check", state: "success" }, { name: "Preview", state: "success" }, { name: "e2e-watch", state: "skipped" }],
  review: { state: "covers" },
  openThreads: 0,
  drift: { update: false, reasons: [] },
  mainCi: "success",
  unreviewed: 0,
  ...over,
});
const why = (over: Partial<GateInput>) => verdict(good(over)).reasons;
const text = (over: Partial<GateInput>) => why(over).map((r) => `${r.kind}: ${r.text}`).join("\n");

describe("a path's level", () => {
  it.each([
    ["test/plan.test.ts", 1], ["test/e2e/status.spec.ts", 1], ["etl/test_views.sql", 1], ["docs/05-roadmap.md", 1], ["docs/tasks/TASK-1-x.md", 1],
    ["src/lib/plan.ts", 2], ["src/db/plan-writes.ts", 2], ["src/app/api/plan/route.ts", 2], ["scripts/screen.ps1", 2],
    ["src/app/books/page.tsx", 3], ["src/app/globals.css", 3], ["src/components/Undo.tsx", 3], ["design/mockups.html", 3], ["public/robots.txt", 3],
    ["src/db/schema.ts", 4], ["drizzle/0099_x.sql", 4], ["drizzle/meta/_journal.json", 4], ["etl/views.sql", 4],
  ])("%s is level %d", (path, level) => {
    expect(pathLevel(path).level).toBe(level);
  });

  it.each([
    "CLAUDE.md", ".claude/kit.json", ".claude/rules/ui.md", "docs/AUTO-MERGE.md", "docs/GIT-PR.md", "docs/review/decisions.md", ".github/workflows/ci.yml",
    "src/proxy.ts", "src/lib/auth.ts", "src/app/login/page.tsx", "src/app/api/login/route.ts", "drizzle/down/0099_x.sql", "etl/extract.py", "etl/load.ps1",
    "etl/data/book_details.csv", "seed/runs.csv", "backups/a.sql.gz", "package.json", "package-lock.json", "next.config.ts", "vercel.json", ".nvmrc",
    "scripts/release.mjs", "scripts/merge-gate.mjs", "scripts/lib/ci-scope.mjs", "scripts/new-thing.mjs", "design/tokens.css", "somewhere/new.txt",
  ])("%s is the owner's", (path) => {
    expect(pathLevel(path)).toMatchObject({ level: "owner", why: expect.stringMatching(/\w/) });
  });

  it("a pull request takes its highest path, and lists the owner's apart", () => {
    expect(filesLevel(["test/a.test.ts", "src/components/Undo.tsx", "src/lib/a.ts"])).toEqual({ level: 3, owner: [] });
    expect(filesLevel(["src/lib/a.ts", "package.json"])).toMatchObject({ level: 2, owner: [{ path: "package.json" }] });
  });
});

describe("a migration that only adds", () => {
  it("lets tables, columns, indexes and constraints through", () => {
    const sql = `-- a comment; with a semicolon
      CREATE TABLE "a" ("id" text PRIMARY KEY NOT NULL);--> statement-breakpoint
      ALTER TABLE "b" ADD COLUMN "c" date;--> statement-breakpoint
      ALTER TABLE "b" ADD CONSTRAINT "b_c" CHECK ("c" IS NOT NULL);
      CREATE UNIQUE INDEX "i" ON "b" USING btree ("c");`;
    expect(notAdditive(sql)).toEqual([]);
  });

  it.each([
    `ALTER TABLE "b" DROP COLUMN "c"`, `ALTER TABLE "b" DROP CONSTRAINT "k"`, `DROP TABLE "b"`, `DROP VIEW v`, `ALTER TABLE "b" RENAME COLUMN "c" TO "d"`,
    `ALTER TABLE "b" ALTER COLUMN "c" SET DATA TYPE text`, `ALTER TABLE "b" ADD COLUMN "d" text, DROP COLUMN "c"`, `ALTER TABLE "b" ADD COLUMN "d" int, DISABLE TRIGGER ALL`,
    `ALTER TABLE "b" ADD COLUMN "d" int, OWNER TO x`, `UPDATE "b" SET "c" = now()`,
    `INSERT INTO "b" VALUES (1)`, `DELETE FROM "b"`, `CREATE TABLE "d" AS SELECT * FROM "b"`, `DO $$ BEGIN PERFORM 1; END $$`,
  ])("stops %s", (sql) => {
    expect(notAdditive(`${sql};`)).not.toEqual([]);
  });

  it("lets one ALTER TABLE add several things, whatever its parentheses and strings hold", () => {
    expect(notAdditive(`ALTER TABLE "b" ADD COLUMN "d" numeric(10, 2) DEFAULT 1, ADD CONSTRAINT "k" CHECK (num_nonnulls("c", ("d")) = 1);
      ALTER TABLE "b" ADD COLUMN "e" text DEFAULT 'a, b (';`)).toEqual([]);
  });

  it("agrees with the repo's own history: 0052 only adds, 0061 fills in rows, 0056 drops a constraint", () => {
    const real = (tag: string) => notAdditive(readFileSync(`drizzle/${tag}.sql`, "utf8"));
    expect(real("0052_shelf_deleted_at")).toEqual([]);
    expect(real("0061_release_source")[0]).toMatch(/^UPDATE "releases"/);
    expect(real("0056_inbox_artist")[0]).toMatch(/DROP CONSTRAINT/);
  });
});

describe("etl/views.sql", () => {
  const now = readFileSync("etl/views.sql", "utf8");

  it("may gain or change views, functions that only read, indexes and comments", () => {
    const more = `${now}
      DROP VIEW IF EXISTS a;
      CREATE OR REPLACE VIEW a AS SELECT ';' AS semi, '--' AS dashes FROM runs; -- TRUNCATE runs;
      CREATE OR REPLACE FUNCTION f(x int) RETURNS int LANGUAGE sql AS $$ SELECT x; $$;
      CREATE INDEX IF NOT EXISTS i ON runs (id);`;
    expect(viewsBeyond(now, more)).toEqual([]);
    expect(viewsBeyond(now, now.replace("CREATE OR REPLACE VIEW", "CREATE OR REPLACE VIEW /* moved */"))).toEqual([]);
  });

  it.each([
    "TRUNCATE issue_progress;", "ALTER TABLE books DROP COLUMN title;", "DELETE FROM runs;", "DROP TABLE runs;", "SELECT wipe();",
    "DO $$ BEGIN DELETE FROM book_status; END $$;", "CREATE OR REPLACE FUNCTION f() RETURNS void LANGUAGE sql AS $$ DELETE FROM runs; $$;",
    "COMMENT ON VIEW a IS '--'; TRUNCATE runs;", "COMMENT ON VIEW a IS E'a\\'' ; TRUNCATE runs; --';",
  ])("stops %s", (sql) => {
    expect(viewsBeyond(now, `${now}\n${sql}`)).not.toEqual([]);
  });

  it("stops a change inside the DO blocks it already has", () => {
    expect(viewsBeyond(now, now.replace("DROP INDEX books_title_trgm", "DROP TABLE books"))).toHaveLength(1);
  });

  it("reaches the verdict: an approved plan doesn't approve what the file runs", () => {
    const over = { files: ["etl/views.sql"], tasks: [finished({ merge: "4", plan_status: "approved" })] };
    expect(verdict(good({ ...over, views: { before: now, after: `${now}\nCREATE OR REPLACE VIEW a AS SELECT 1;` } })).merge).toBe(true);
    expect(text({ ...over, views: { before: now, after: `${now}\nTRUNCATE issue_progress;` } })).toBe("owner: `etl/views.sql` gains more than a view: `TRUNCATE issue_progress`");
  });

  it("splits on the semicolons that end a statement, and no others", () => {
    expect(sqlStatements(`A ';' "x;y"; /* b; */ B $q$ c; $q$; -- d;\nC`)).toEqual([`A ';' "x;y"`, "B $q$ c; $q$", "C"]);
  });
});

describe("what a pull request does to task files", () => {
  const change = (before: string | null, after: string | null) => readTasks([{ name: NAME, before, after, main: before }]).owner.join("\n");

  it("finishing its own task is not the owner's: ticks, plan and Done", () => {
    const { finishes, owner } = readTasks([finished()]);
    expect(owner).toEqual([]);
    expect(finishes).toMatchObject([{ id: "TASK-900", lane: "db-split", merge: "2" }]);
  });

  it("archiving another Done task changes nothing", () => {
    const done = task({ status: "Done" });
    expect(readTasks([{ name: NAME, before: done, after: done, main: done }])).toEqual({ finishes: [], owner: [] });
  });

  it("a session can't raise a level, join a lane, approve a plan or make a task Ready", () => {
    expect(change(task({ merge: "1" }), task({ merge: "4" }))).toContain("lane or merge level");
    expect(change(task({ lane: "" }), task({ lane: "music" }))).toContain("lane or merge level");
    expect(change(task(), task({ plan_status: "approved" }))).toContain("approves the plan");
    expect(change(task({ status: "Draft" }), task())).toContain("to Ready");
    expect(change(task(), task({}, "- [ ] AC-1: something easier"))).toContain("acceptance criteria");
    expect(change(task(), null)).toContain("deletes");
  });

  it("a new task file is a Draft with no lane or level", () => {
    expect(change(null, task({ status: "Draft", lane: "", merge: "owner" }))).toBe("");
    expect(change(null, task({ status: "Draft" }))).toContain("lane or merge level");
    expect(change(null, task({ lane: "", merge: "owner" }))).toContain("not Draft");
  });

  it("reads criteria without their ticks, and a whole Check however it is wrapped", () => {
    expect(criteria(task({}, "- [x] AC-1: a"))).toBe(criteria(task({}, "- [ ] AC-1: a")));
    expect(checks("- ☐ 1.1 A\n  **Check:** one\n  two.\n\nmore\n**Check:** b")).toEqual(["**Check:** one two.", "**Check:** b"]);
    expect(checks(readFileSync("docs/05-roadmap.md", "utf8")).length).toBeGreaterThan(100);
  });
});

describe("what the script reads from GitHub", () => {
  const run = (id: number, conclusion: string | null, over = {}) => ({ id, workflow_id: 1, event: "pull_request", conclusion, check_suite_id: id * 10, created_at: "2026-12-29T17:18:55Z", ...over });
  const check = (name: string, suite: number) => ({ name, check_suite: { id: suite } });

  it("a run that a label restarted leaves no red mark: only each workflow's newest run counts", () => {
    const all = [check("tests", 10), check("tests", 20), check("link", 30), check("other app", 99)];
    const runs = [run(2, null), run(1, "cancelled"), run(3, "success", { workflow_id: 2 })];
    expect(currentChecks(all, runs)).toEqual([check("tests", 20), check("link", 30), check("other app", 99)]);
    // The newest one counts when it is the red one, and a run that skipped itself replaces nothing.
    expect(currentChecks([check("tests", 10), check("tests", 20)], [run(1, "success"), run(2, "failure")])).toEqual([check("tests", 20)]);
    expect(currentChecks([check("tests", 10)], [run(1, "failure"), run(2, "skipped")])).toEqual([check("tests", 10)]);
  });

  it("of two runs started together, the one GitHub kept counts, whichever has the higher number", () => {
    // PR #693: a push and a label in the same second, and the run numbered higher was the one cancelled.
    const all = [check("tests", 10), check("tests", 20)];
    for (const kept of [null, "success", "failure"]) expect(currentChecks(all, [run(2, "cancelled"), run(1, kept)])).toEqual([check("tests", 10)]);
    // Cancelled by hand later on, or with nothing beside it, a run still stands in the way.
    const later = { created_at: "2026-12-29T17:30:00Z" };
    expect(currentChecks(all, [run(1, "success"), run(2, "cancelled", later)])).toEqual([check("tests", 20)]);
    expect(currentChecks(all, [run(1, "cancelled"), run(2, "cancelled")])).toEqual([check("tests", 20)]);
    // The run e2e:full asked for checks more than the push's, so nothing stands in for it.
    expect(currentChecks(all, [run(2, "cancelled"), run(1, "success")], ["review:again", "e2e:full"])).toEqual([check("tests", 20)]);
    expect(currentChecks(all, [run(2, "cancelled"), run(1, "success")], ["review:again"])).toEqual([check("tests", 10)]);
    // Another workflow's run is no stand-in.
    expect(currentChecks([check("tests", 20)], [run(2, "cancelled"), run(1, "success", { workflow_id: 2 })])).toEqual([check("tests", 20)]);
  });

  it("a fork's branch named main or after a task says nothing about this repository's", () => {
    const REPO = "me/ledger";
    const from = (id: number, event: string, conclusion: string | null, name = REPO) => ({ id, event, status: conclusion ? "completed" : "in_progress", conclusion, head_repository: { full_name: name } });
    const red = from(1, "push", "failure");
    expect(mainConclusion([from(3, "pull_request", "success", "you/ledger"), from(2, "push", "cancelled"), red], REPO)).toBe("failure");
    expect(mainConclusion([red, from(4, "schedule", "success"), from(5, "push", null)], REPO)).toBe("success");
    expect(mainConclusion([from(3, "push", "success", "you/ledger")], REPO)).toBeNull();
    // Run again, a failed run is unfinished once more. The green one before it doesn't speak for main meanwhile.
    const again = (over: object) => ({ ...from(5, "push", null), run_attempt: 2, ...over });
    expect(mainConclusion([from(4, "push", "success"), again({})], REPO)).toBe("running again");
    expect(mainConclusion([from(4, "push", "success"), again({ status: "completed", conclusion: "cancelled" })], REPO)).toBe("cancelled");
    expect(mainConclusion([from(4, "push", "success"), again({ status: "completed", conclusion: "success" })], REPO)).toBe("success");
    expect(mainConclusion([from(6, "push", "success"), again({})], REPO)).toBe("success");
    const mine = from(1, "pull_request", "success");
    expect(newestReview([from(9, "pull_request", "success", "you/ledger"), from(8, "pull_request", "skipped"), mine], REPO)).toBe(mine);
    expect(newestReview([mine, from(2, "pull_request", null)], REPO)?.id).toBe(2);
    expect(newestReview([], REPO)).toBeNull();
  });

  it("a review job that skipped Claude for want of its token is no review", () => {
    const job = (conclusion: string) => [{ name: "review", steps: [{ name: "Set up job", conclusion: "success" }, { name: REVIEW_STEP, conclusion }] }];
    expect(reviewRan(job("success"))).toBe(true);
    expect(reviewRan(job("skipped"))).toBe(false);
    expect(reviewRan([])).toBe(false);
    expect(readFileSync(".github/workflows/claude-pr-review.yml", "utf8")).toContain(`- name: ${REVIEW_STEP}`);
  });

  it("a clean rebase keeps the review, and a changed space doesn't", () => {
    const id = (line: string, at: number) => {
      const patch = `diff --git a/v.sql b/v.sql\nindex 1111111..2222222 100644\n--- a/v.sql\n+++ b/v.sql\n@@ -${at},1 +${at},2 @@\n SELECT 1;\n+${line}\n`;
      const r = spawnSync("git", PATCH_ID, { input: patch, encoding: "utf8" });
      expect(r.status, r.stderr).toBe(0);
      return r.stdout.split(" ")[0];
    };
    expect(id("SELECT x - -1;", 3)).toMatch(/^[0-9a-f]{40}$/);
    expect(id("SELECT x - -1;", 90)).toBe(id("SELECT x - -1;", 3));
    expect(id("SELECT x --1;", 3)).not.toBe(id("SELECT x - -1;", 3));
  });

  it("notices what changed while the gate ran", () => {
    const pull = { state: "open", title: "task 6.99: a", draft: false, head: { sha: "a" }, base: { ref: "main" }, labels: [{ name: "review:again" }] };
    expect(changedSince(pull, { ...pull })).toBeNull();
    expect(changedSince(pull, { ...pull, labels: [{ name: "hold" }] })).toBe("it got the label hold");
    expect(changedSince(pull, { ...pull, draft: true })).toBe("it became a draft");
    expect(changedSince(pull, { ...pull, head: { sha: "b" } })).toBe("it got a new push");
    expect(changedSince(pull, { ...pull, base: { ref: "x" } })).toBe("its base changed");
    expect(changedSince(pull, { ...pull, state: "closed" })).toBe("it was closed");
  });
});

describe("the verdict", () => {
  it("merges a lane task within its level with everything green", () => {
    expect(verdict(good())).toEqual({ merge: true, level: 2, reasons: [] });
    expect(inWords(verdict(good()), "report").title).toBe("Would merge (level 2)");
    expect(inWords(verdict(good()), "on").title).toBe("Merging (level 2)");
  });

  it("reads the level from main, not from the pull request", () => {
    const raised = { ...finished({ merge: "2" }), main: task({ merge: "owner" }) };
    expect(text({ tasks: [raised] })).toContain("owner: TASK-900 is `merge: owner` on main");
    expect(text({ tasks: [{ ...finished(), main: task({ lane: "" }) }] })).toContain("in no lane");
  });

  it("takes only a task that is Ready on main", () => {
    const on = (status: string) => text({ tasks: [{ ...finished(), main: task({ status }) }] });
    expect(on("In progress")).toBe("");
    for (const s of ["Draft", "Blocked", "Done"]) expect(on(s)).toBe(`owner: TASK-900 is ${s} on main, not Ready`);
  });

  it("stops above the task's level", () => {
    expect(text({ files: ["src/components/Undo.tsx"] })).toBe("owner: it is level 3, and TASK-900 may merge itself up to level 2");
    expect(verdict(good({ files: ["src/components/Undo.tsx"], tasks: [finished({ merge: "3" })] })).merge).toBe(true);
  });

  it("level 4 needs the owner's approval of the plan, on main", () => {
    const files = ["src/db/schema.ts", "drizzle/0099_x.sql"];
    const migrations = [{ path: "drizzle/0099_x.sql", status: "A", sql: `ALTER TABLE "b" ADD COLUMN "c" date;` }];
    expect(text({ files, migrations, tasks: [finished({ merge: "4" })] })).toContain("haven't approved TASK-900's plan");
    expect(verdict(good({ files, migrations, tasks: [finished({ merge: "4", plan_status: "approved" })] }))).toEqual({ merge: true, level: 4, reasons: [] });
    const backfill = [{ ...migrations[0], sql: `UPDATE "b" SET "c" = now();` }];
    expect(text({ files, migrations: backfill, tasks: [finished({ merge: "4", plan_status: "approved" })] })).toContain("does more than add");
    expect(text({ files, migrations: [{ ...migrations[0], status: "M" }], tasks: [finished({ merge: "4", plan_status: "approved" })] })).toContain("already has");
  });

  it("needs exactly one finished task, and a title that names it", () => {
    expect(text({ tasks: [] })).toContain("it finishes no task");
    // The lane script tells by the code whether merging it accepts a task.
    const codes = (tasks: TaskChange[]) => verdict(good({ tasks })).reasons.map((r) => r.code);
    expect(codes([])).toEqual(["no-task"]);
    expect(codes([finished({ merge: "owner" })])).toEqual(["owner"]);
    expect(text({ tasks: [finished(), { ...finished(), name: "TASK-901-b.md" }] })).toContain("it finishes 2 tasks");
    expect(text({ pr: { ...good().pr, title: "task 6.98: something else" } })).toContain("doesn't name TASK-900's roadmap entry");
    // A title in quotes still has its ID, and a task without one matches no pull request.
    const quoted = finished({ title: `'6.99 "Quoted" is one check'` });
    expect(verdict(good({ tasks: [quoted] })).merge).toBe(true);
    expect(text({ tasks: [quoted], pr: { ...good().pr, title: "ui: tidy the dashboard" } })).toContain("doesn't name");
    expect(text({ tasks: [finished({ title: "No ID" })], pr: { ...good().pr, title: "ui: tidy the dashboard" } })).toContain("doesn't name");
  });

  it.each<[string, Partial<GateInput>, string]>([
    ["a fork", { pr: { ...good().pr, sameRepo: false } }, "owner: it comes from a fork"],
    ["hold", { pr: { ...good().pr, labels: ["hold"] } }, "owner: it has the label hold"],
    ["another base", { pr: { ...good().pr, base: "task/x" } }, "owner: it merges into task/x, not main"],
    ["no files", { files: [] }, "owner: it changes no file the gate can see"],
    ["a changed Check", { roadmap: { before: "**Check:** a", after: "**Check:** b" } }, "owner: it changes a **Check:** in the roadmap"],
    ["a draft", { pr: { ...good().pr, draft: true } }, "wait: it is a draft"],
    ["no check", { checks: [{ name: "Preview", state: "success" }] }, "wait: `check` hasn't reported"],
    ["no preview", { checks: [good().checks[0]!, { name: "Vercel", state: "success" }] }, "wait: `Preview` hasn't reported"],
    ["a red check", { checks: [...good().checks, { name: "e2e full 1/10", state: "failure" }] }, "wait: failed: e2e full 1/10"],
    ["a timed-out check", { checks: [...good().checks, { name: "x", state: "timed_out" }] }, "wait: failed: x"],
    ["a running check", { checks: [...good().checks, { name: "x", state: "pending" }] }, "wait: still running: x"],
    ["Vercel's daily limit", { checks: [good().checks[0]!, { name: "Preview", state: "limited" }] }, "wait: Vercel has reached its daily limit of deployments"],
    ["code after the review", { review: { state: "stale" } }, "wait: the code changed after Claude's review; add `review:again`"],
    ["no review", { review: { state: "none" } }, "wait: Claude's review hasn't run"],
    ["an open thread", { openThreads: 1 }, "wait: 1 review thread is open"],
    ["drift", { drift: { update: true, reasons: ["both changed a.ts"] } }, "wait: it needs main first: both changed a.ts"],
    ["unknown drift", { drift: null }, "wait: the gate couldn't compare it with main"],
    ["a red main", { mainCi: "failure" }, "wait: main's newest finished CI run is failure"],
    ["an unknown main", { mainCi: null }, "wait: main's newest finished CI run is unknown"],
    ["the limit", { unreviewed: UNREVIEWED_LIMIT }, "wait: 8 merged pull requests are waiting for your look (limit 8)"],
  ])("doesn't merge with %s", (_, over, reason) => {
    expect(verdict(good(over)).merge).toBe(false);
    expect(text(over)).toBe(reason);
  });

  it.each<[string, Partial<GateInput>, string]>([
    ["everything green", {}, "wait"],
    ["the owner's", { pr: { ...good().pr, labels: ["hold"] } }, "owner"],
    ["a draft", { pr: { ...good().pr, draft: true } }, "fix"],
    ["no check", { checks: [] }, "stuck"],
    ["a red check", { checks: [...good().checks, { name: "x", state: "failure" }] }, "fix"],
    ["a running check", { checks: [...good().checks, { name: "x", state: "pending" }] }, "wait"],
    ["Vercel's daily limit", { checks: [good().checks[0]!, { name: "Preview", state: "limited" }] }, "wait"],
    ["a running review", { review: { state: "running" } }, "wait"],
    ["code after the review", { review: { state: "stale" } }, "review"],
    ["a failed review", { review: { state: "failed" } }, "review"],
    ["no review", { review: { state: "none" } }, "review"],
    ["an open thread", { openThreads: 1 }, "fix"],
    ["drift", { drift: { update: true, reasons: ["behind 6"] } }, "rebase"],
    ["a red main", { mainCi: "failure" }, "main-red"],
    ["the limit", { unreviewed: UNREVIEWED_LIMIT }, "unreviewed"],
  ])("the lane script acts on its reasons: %s", (_, over, step) => {
    expect(prStep({ ...verdict(good(over)), since: 0, reviews: { count: 0, at: 0 }, now: 3_600_000 }).do).toBe(step);
  });

  it("tells Vercel's daily limit from a preview that is building", () => {
    const status = (context: string, state: string, target_url: string | null) => statusCheck({ context, state, target_url }).state;
    expect(status("Preview", "pending", null)).toBe("limited");
    expect(status("Preview", "pending", "https://a.vercel.app")).toBe("pending");
    // The workflow failed. A pull request with nothing to preview is green, without a link.
    expect(status("Preview", "error", null)).toBe("error");
    expect(status("Preview", "success", null)).toBe("success");
    expect(status("Other", "pending", null)).toBe("pending");
  });

  it("leaves Vercel's own status out: a refusal from before the switch is never cleared", () => {
    const vercel = (state: string) => statusCheck({ context: "Vercel", state, target_url: "https://vercel.com" });
    for (const state of ["failure", "pending", "error"]) expect(verdict(good({ checks: [...good().checks, vercel(state)] })).merge, state).toBe(true);
    // And a green one is no stand-in for `Preview`.
    const without = good().checks.filter((c) => c.name !== "Preview");
    expect(verdict(good({ checks: [...without, vercel("success")] })).merge).toBe(false);
  });

  it("its own check never holds it up, and the words fit a check run's title", () => {
    expect(verdict(good({ checks: [...good().checks, { name: "merge-gate", state: "pending" }] })).merge).toBe(true);
    const long = verdict(good({ drift: { update: true, reasons: ["x".repeat(400)] } }));
    expect(inWords(long, "on").title.length).toBeLessThanOrEqual(200);
  });
});

describe("a red main (D-298)", () => {
  const shards = (name = "e2e full", state = "success") => [...good().checks, { name: `${name} 1/2`, state: "success" }, { name: `${name} 2/2`, state }];
  const tip = { update: false, reasons: [], behind: 0 };
  const red = { mainCi: "failure", checks: shards(), drift: tip };
  const RED = "wait: main's newest finished CI run is failure";

  it("doesn't hold up a pull request that passed everything on top of main", () => {
    expect(verdict(good(red))).toMatchObject({ merge: true, full: true, reasons: [] });
    expect(verdict(good({ ...red, mainCi: "running again" })).merge).toBe(true);
  });

  it.each<[string, Partial<GateInput>]>([
    ["is behind main", { drift: { ...tip, behind: 1 } }],
    ["ran some areas of the browser suite", { checks: shards("e2e full books+comics") }],
    ["ran only the core projects", { checks: shards("e2e core") }],
    ["didn't run it on this head: an earlier run stood in (D-145)", { checks: good().checks }],
    ["can't be compared with main", { drift: null }],
  ])("holds up one that %s", (_, over) => {
    expect(text({ ...red, ...over })).toContain(RED);
  });

  it("still asks all the rest of it", () => {
    for (const over of [{ review: { state: "none" as const } }, { openThreads: 1 }, { unreviewed: UNREVIEWED_LIMIT }, { checks: shards("e2e full", "failure") }]) {
      expect(verdict(good({ ...red, ...over })).merge).toBe(false);
    }
    expect(verdict(good({ ...red, checks: shards("e2e full", "failure") })).full).toBeUndefined();
  });

  const fix = (over: Partial<GateInput> = {}): Partial<GateInput> => ({ ...red, pr: { ...good().pr, title: "fix: main", branch: "fix/main-77" }, tasks: [], files: ["test/e2e/plan-sheet.spec.ts", "src/lib/plan.ts"], ...over });

  it("lets its fix merge itself without a task, up to level 2", () => {
    expect(verdict(good(fix()))).toMatchObject({ merge: true, level: 2 });
    expect(text(fix({ drift: { ...tip, behind: 2 } }))).toBe(RED);
  });

  it.each<[string, Partial<GateInput>, string]>([
    ["a screen", { files: ["src/app/books/page.tsx"] }, "owner: it fixes main and is level 3; a fix merges itself up to level 2"],
    ["a weaker test", { weakened: ["test/a.test.ts"] }, "owner: it takes a test out of `test/a.test.ts`, or makes one check less"],
    ["a green main", { mainCi: "success" }, "owner: it finishes no task, so no merge level was approved for it"],
    ["another branch", { pr: { ...good().pr, branch: "fix/main-menu" } }, "owner: it finishes no task, so no merge level was approved for it"],
    ["a fork", { pr: { ...good().pr, branch: "fix/main-77", sameRepo: false } }, "owner: it comes from a fork"],
  ])("leaves the fix to the owner with %s", (_, over, reason) => {
    expect(text(fix(over))).toBe(reason);
  });

  it("leaves a fix of the workflows or the dependencies to the owner", () => {
    expect(text(fix({ files: [".github/workflows/ci.yml"] }))).toContain("owner: `.github/workflows/ci.yml`");
  });
});

describe("the workflow", () => {
  const yml = readFileSync(".github/workflows/merge-gate.yml", "utf8").replaceAll("\r\n", "\n");
  const job = (name: string) => yml.slice(yml.indexOf(`\n  ${name}:\n`)).split(/\n {2}(?=[a-z]+:\n)/)[1];

  it("runs only from main, only while AUTO_MERGE is report or on, and merges only when it is on", () => {
    expect(job("gate")).toContain("github.event_name != 'pull_request' && github.ref == 'refs/heads/main' && (vars.AUTO_MERGE == 'report' || vars.AUTO_MERGE == 'on')");
    expect(job("gate")).toContain("--post ${{ vars.AUTO_MERGE == 'on' && '--merge' || '' }}");
    expect(job("gate")).toContain("ref: main");
  });

  it("labels with the default token and merges with the App's: a label the App adds starts CI, which blocks the merge", () => {
    const calls = readFileSync("scripts/merge-gate.mjs", "utf8").split("\n").filter((l) => /^\s*api\(.*(\/labels|\/merge`)/.test(l));
    expect(calls.map((l) => [/method: "(\w+)"/.exec(l)?.[1], l.includes("MERGE_TOKEN")])).toEqual([["POST", false], ["PUT", true], ["DELETE", false]]);
    expect(job("gate")).toContain("pull-requests: write");
  });

  it("the try on a pull request gets no key and can't write", () => {
    expect(job("try")).not.toMatch(/secrets\.|write|--post|--merge/);
  });

  it("never checks out a pull request's code beside the key", () => {
    expect(yml).not.toMatch(/pull_request_target|head\.sha|head_sha|head_ref/);
  });
});
