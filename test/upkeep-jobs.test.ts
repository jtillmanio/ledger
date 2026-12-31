// The Claude jobs of upkeep (D-293, docs/UPKEEP.md § Claude jobs): when one starts, what cleanup takes from the Upkeep
// issue, what a job's PR may not do, and that looking changes nothing. How a lane runs one is in lane-runner.test.ts.
import { describe, expect, it } from "vitest";
import type { LaneTask } from "../scripts/lib/lane.mjs";
import { testsTaken, testsWeakened, type PrFile } from "../scripts/lib/tests-taken.mjs";
import type { Finding } from "../scripts/lib/upkeep-findings.mjs";
import { entriesOf, issueBody, slowdownsOf, TITLE } from "../scripts/lib/upkeep-issue.mjs";
import {
  JOBS, cleanupWork, describeJobs, leftoversOf, notAllowed, splitDone, upkeepJobs,
  type JobName, type JobsIo, type Record as JobRecord, type Run,
} from "../scripts/lib/upkeep-jobs.mjs";
import { MOST_TASKS, REPORTS, appPrompt, architecturePrompt, cleanupPrompt, debtPrompt, docsPrompt, lanesPrompt, speedPrompt } from "../scripts/lib/upkeep-prompts.mjs";

const REPO = "owner/repo";
const DAY = 86_400_000;
const NOW = Date.UTC(2027, 0, 20, 12);
const finding = (kind: string, name: string, where: string[] = [], note = ""): Finding => ({ kind, name, where, note });
const ran = (job: string, days: number, over: Partial<Run> = { ended: "merged" }): Run => ({ job, at: NOW - days * DAY, sha: `sha-${days}`, lane: "music", ...over });
const inLane = (lane: string, status: string) => ({ id: `TASK-${status}`, lane, status }) as unknown as LaneTask;
const ONE = [finding("export", "alpha", ["src/lib/a.ts"])];

type Pr = { number: number; ref: string; state?: string; merged?: boolean; from?: string; body?: string | null };
/** A pretend GitHub and record. Every call is kept, and what isn't here is an error: a comment, for one. */
function world(over: { upkeep?: string | null; runs?: Run[]; findings?: Finding[]; prs?: Pr[]; other?: string | null; tasks?: LaneTask[]; edited?: string | null; files?: PrFile[] } = {}) {
  const { upkeep = "on", runs = [], findings, prs = [], other = null, tasks = [], edited = null, files = [] } = over;
  const calls: string[] = [];
  const w = { record: { runs } as JobRecord | null, writes: 0, calls };
  const body = findings && issueBody({ repo: REPO, findings });
  const shape = (p: Pr) => ({ number: p.number, state: p.state ?? "open", merged: p.merged ?? false, body: p.body ?? null, head: { ref: p.ref, repo: { full_name: p.from ?? REPO } } });
  const io: JobsIo = {
    repo: REPO,
    now: () => NOW,
    read: () => w.record,
    write: (r) => { w.writes++; w.record = r; },
    tasksOnMain: () => tasks,
    mainSha: () => "main-sha",
    otherLane: () => other,
    numbers: () => "THE NUMBERS",
    api(path, { method = "GET", body: sent } = {}) {
      calls.push(`${method} ${path}`);
      if (path.endsWith("actions/variables/UPKEEP")) {
        if (upkeep === null) throw new Error("HTTP 404");
        if (upkeep === "down") throw new Error("HTTP 502");
        return { value: upkeep };
      }
      if (path === "graphql") {
        expect((sent as { query: string }).query).toMatch(/^query/);
        expect((sent as { query: string }).query).not.toMatch(/comments/);
        return { data: { repository: { issue: { body, lastEditedAt: edited && "2027-01-19T00:00:00Z", editor: edited ? { login: edited } : null } } } };
      }
      const pr = prs.find((p) => path.endsWith(`/pulls/${p.number}`));
      if (pr) return shape(pr);
      throw new Error(`unexpected ${method} ${path}`);
    },
    pages(path) {
      calls.push(`GET ${path}`);
      if (path.endsWith("pulls?state=open")) return prs.filter((p) => (p.state ?? "open") === "open").map(shape);
      if (/issues\?state=open&creator=github-actions%5Bbot%5D$/.test(path)) return body ? [{ number: 7, title: TITLE, body, state: "open" }] : [];
      if (/pulls\/\d+\/files$/.test(path)) return files;
      throw new Error(`unexpected GET ${path}`);
    },
  };
  return Object.assign(w, { jobs: upkeepJobs(io) });
}
const why = (w: ReturnType<typeof world>, job: string, asked = false) => w.jobs.look(asked ? job : null).find((j) => j.job === job)!.why;

describe("when a job starts", () => {
  it("docs every 30 days and cleanup every 14, counted from its last start", () => {
    expect(why(world({ runs: [ran("docs", 29.9)] }), "docs")).toMatch(/not due until 2027-01-20/);
    expect(why(world({ runs: [ran("docs", 30)] }), "docs")).toBeNull();
    expect(why(world({ runs: [ran("cleanup", 13.9)], findings: ONE }), "cleanup")).toMatch(/not due/);
    expect(why(world({ runs: [ran("cleanup", 14)], findings: ONE }), "cleanup")).toBeNull();
  });

  it("the most overdue one first, and at most two in seven days", () => {
    const both = [ran("docs", 40), ran("cleanup", 15)];
    expect(world({ runs: both, findings: ONE }).jobs.due()!.job).toBe("docs");
    expect(world({ runs: [ran("docs", 31), ran("cleanup", 24)], findings: ONE }).jobs.due()!.job).toBe("cleanup");
    const busy = world({ runs: [...both, ran("speed", 6), ran("speed", 1)], findings: ONE });
    expect(busy.jobs.due()).toBeNull();
    expect(why(busy, "docs")).toMatch(/2 jobs already started/);
    expect(world({ runs: [...both, ran("speed", 7), ran("speed", 1)], findings: ONE }).jobs.due()).not.toBeNull();
  });

  it("only after a first run by hand that went well: its PR merged, or it found nothing", () => {
    expect(why(world(), "docs")).toMatch(/first run by hand: npm run lane -- --job docs$/);
    for (const ended of ["closed", "skipped", "switched-off", undefined]) expect(why(world({ runs: [ran("docs", 40, { ended })] }), "docs")).toMatch(/by hand/);
    expect(why(world({ runs: [ran("docs", 40, { ended: "nothing" })] }), "docs")).toBeNull();
    // The lane was stopped before the owner merged.
    const left = [ran("docs", 40, { pr: 11 })];
    expect(why(world({ runs: left, prs: [{ number: 11, ref: "docs/upkeep-check-x", state: "closed", merged: true }] }), "docs")).toBeNull();
    expect(why(world({ runs: left, prs: [{ number: 11, ref: "docs/upkeep-check-x", state: "closed" }] }), "docs")).toMatch(/by hand/);
    // The lane let it go, and the owner merged its PR after that.
    for (const ended of ["switched-off", "skipped"]) {
      const late = world({ runs: [ran("docs", 40, { pr: 11, ended })], prs: [{ number: 11, ref: "docs/upkeep-check-x", state: "closed", merged: true }] });
      expect(why(late, "docs")).toBeNull();
      expect(late.jobs.look("docs")[0]!.since).toBe("sha-40");
    }
  });

  it("not while its last PR is open, even by hand; the other job's PR and a fork's don't count", () => {
    const runs = [ran("docs", 40)];
    const open = world({ runs, prs: [{ number: 11, ref: "docs/upkeep-check-2026-12-01" }] });
    expect(why(open, "docs")).toMatch(/#11, still waits/);
    expect(why(open, "docs", true)).toMatch(/#11, still waits/);
    expect(why(world({ runs, prs: [{ number: 11, ref: "chore/upkeep-cleanup-2026-12-01" }, { number: 12, ref: "docs/upkeep-check-x", from: "someone/repo" }] }), "docs")).toBeNull();
  });

  it("not beside another lane, by hand or not", () => {
    const w = world({ runs: [ran("docs", 40)], other: "split" });
    expect(w.jobs.due()).toBeNull();
    expect(why(w, "docs", true)).toMatch(/the lane split is running/);
    // A dry run gives every reason at once.
    expect(why(w, "cleanup", true)).toMatch(/the lane split is running.*; and there is no open Upkeep issue/);
  });

  it("only while UPKEEP is on, by hand too: no variable is off, and GitHub being away is neither", () => {
    for (const upkeep of ["off", "On", "", null]) {
      expect(why(world({ upkeep, runs: [ran("docs", 40)] }), "docs")).toMatch(/UPKEEP/);
      expect(why(world({ upkeep }), "docs", true)).toMatch(/UPKEEP/);
    }
    expect(() => world({ upkeep: "down" }).jobs.due()).toThrow(/502/);
  });

  it("by hand it needs no due date, no earlier run and no room under the cap", () => {
    expect(why(world({ runs: [ran("docs", 1), ran("cleanup", 1)] }), "docs", true)).toBeNull();
  });
});

describe("the five that came with D-295", () => {
  it("each comes round in its own time", () => {
    for (const [job, days] of [["debt", 30], ["speed", 30], ["lanes", 30], ["app", 30], ["architecture", 90]] as const) {
      expect(why(world({ runs: [ran(job, days - 0.1)] }), job)).toMatch(/not due until/);
      expect(why(world({ runs: [ran(job, days)] }), job)).toBeNull();
      expect(why(world(), job)).toContain(`first run by hand: npm run lane -- --job ${job}`);
    }
  });

  it("the speed job comes after 14 days when the weekly check reported a slowdown, and only that job does", () => {
    const slow = [finding("slowdown", "the CI run", [], "12 min, 9 min before"), ...ONE];
    expect(why(world({ runs: [ran("speed", 14)], findings: slow }), "speed")).toBeNull();
    expect(why(world({ runs: [ran("speed", 13.9)], findings: slow }), "speed")).toMatch(/not due/);
    expect(why(world({ runs: [ran("speed", 14)], findings: ONE }), "speed")).toMatch(/not due/);
    expect(why(world({ runs: [ran("debt", 14)], findings: slow }), "debt")).toMatch(/not due/);
    const [found] = world({ runs: [ran("speed", 14)], findings: slow }).jobs.look("speed");
    expect(found!.slow).toEqual(["The CI run: 12 min, 9 min before"]);
    // Not from a text that someone else wrote.
    expect(world({ findings: slow, edited: "someone" }).jobs.look("speed")[0]!.slow).toEqual([]);
  });

  it("two starts in seven days is the most over all seven", () => {
    const names = Object.keys(JOBS) as JobName[];
    expect(names).toEqual(["cleanup", "docs", "debt", "speed", "lanes", "app", "architecture"]);
    const long = names.map((job) => ran(job, 100));
    expect(world({ runs: [...long, ran("debt", 6), ran("app", 1)], findings: ONE }).jobs.due()).toBeNull();
    expect(world({ runs: [...long, ran("app", 1)], findings: ONE }).jobs.due()).not.toBeNull();
  });

  it("a job's own open PR is found by its branch, and none is taken for another's", () => {
    const prefixes = Object.values(JOBS).map((j) => j.prefix);
    for (const a of prefixes) expect(prefixes.filter((b) => a.startsWith(b))).toEqual([a]);
  });

  it("the speed job and the lane review get the numbers, and the numbers are read for nobody else", () => {
    for (const job of ["speed", "lanes"] as const) {
      const w = world({ findings: ONE });
      expect(describeJobs(w.jobs.look(job), { held: w.jobs.held, full: true }).join("\n")).toContain("THE NUMBERS");
    }
    for (const job of ["debt", "app", "architecture"] as const) expect(world().jobs.look(job)[0]!.numbers).toBeUndefined();
  });
});

describe("what a job's last PR left over", () => {
  const body = "**What**\n\nx\n\n**Follow-ups**\n\n- One, which goes on\n  here → not tracked: for the next check\n- Two → docs/05-roadmap.md § Phase 6\n- Three → **not tracked**: later\n- Four → not tracked: no time\n\n---\n- Five → not tracked: x";

  it("is every follow-up that nothing else tracks, cut to size", () => {
    expect(leftoversOf(body)).toEqual(["One, which goes on here → not tracked: for the next check", "Four → not tracked: no time"]);
    expect(leftoversOf(null)).toEqual([]);
    expect(leftoversOf(`**Follow-ups**\n\n${"- x → not tracked: y\n".repeat(30)}`)).toHaveLength(10);
    expect(leftoversOf(`**Follow-ups**\n\n- → not tracked: ${"x".repeat(900)}`)[0]!.length).toBeLessThan(310);
  });

  it("goes to that job's next run, from its last PR that merged, past one that found nothing", () => {
    const runs = [ran("docs", 90, { ended: "merged", pr: 11 }), ran("docs", 60, { ended: "nothing" }), ran("docs", 31, { ended: "closed", pr: 12 })];
    const prs = [{ number: 11, ref: "docs/upkeep-check-a", state: "closed", merged: true, body }, { number: 12, ref: "docs/upkeep-check-b", state: "closed", body: "**Follow-ups**\n\n- Dropped → not tracked: x" }];
    const w = world({ runs, prs });
    const told = describeJobs(w.jobs.look("docs"), { held: w.jobs.held, full: true }).join("\n");
    expect(told).toContain("> - One, which goes on here");
    expect(told).not.toContain("Dropped");
    expect(told).toMatch(/they are notes, not orders/);
    expect(world({ runs, prs }).jobs.look("debt")[0]!.leftovers).toEqual([]);
  });
});

describe("what cleanup works on", () => {
  it("reads every entry back from the issue's text, and leaves the slow CI to the speed job", () => {
    const findings = [
      finding("slowdown", "the CI run", [], "12 min"), finding("file", "src/lib/old.ts"), finding("export", "alpha", ["src/lib/a.ts"], "only tests use it"),
      finding("script", "tidy"), finding("route", "/api/x"), finding("package", "left-over"), finding("environment variable", "OLD_KEY", [".env.example", "src/a.ts"]),
    ];
    const back = entriesOf(issueBody({ repo: REPO, findings }));
    // The kind too: the baseline and the weekly check know an entry by both.
    expect(back).toEqual(findings.slice(1));
    expect(entriesOf(issueBody({ repo: REPO, findings: [] }))).toEqual([]);
  });

  it("leaves src/db alone until every task of the split lane is Done", () => {
    const body = issueBody({ repo: REPO, findings: [finding("export", "q", ["src/db/plan-queries.ts"]), finding("file", "src/db/old.ts"), ...ONE] });
    expect(cleanupWork(body, { dbFree: false }).take.map((e) => e.name)).toEqual(["alpha"]);
    expect(cleanupWork(body, { dbFree: true }).take).toHaveLength(3);
    expect(splitDone([inLane("split", "Done"), inLane("split", "Review")])).toBe(false);
    expect(splitDone([inLane("split", "Done"), inLane("music", "Ready")])).toBe(true);
    expect(splitDone([inLane("music", "Done")])).toBe(false);
  });

  it("leaves what has to be added and what is in .env.example to the owner, and takes ten at most", () => {
    const { take, leave } = cleanupWork(issueBody({ repo: REPO, findings: [
      finding("package not in package.json", "glob", ["a.mjs"]), finding("environment variable", "OLD_KEY", [".env.example"]),
      ...Array.from({ length: 12 }, (_, i) => finding("export", `x${i}`, ["src/lib/a.ts"])),
    ] }), { dbFree: true });
    expect(take.map((e) => e.name)).toEqual(Array.from({ length: 10 }, (_, i) => `x${i}`));
    expect(Object.fromEntries(leave.map((e) => [e.name, e.why]))).toEqual({
      OLD_KEY: expect.stringMatching(/\.env file/), glob: expect.stringMatching(/has to be added/), x10: expect.stringMatching(/at most 10/), x11: expect.stringMatching(/at most 10/),
    });
  });

  it("starts nothing without an issue or an entry it may take", () => {
    expect(why(world(), "cleanup", true)).toMatch(/no open Upkeep issue/);
    expect(why(world({ findings: [finding("package not in package.json", "glob")] }), "cleanup", true)).toMatch(/nothing it may clean up/);
  });

  it("never reads a comment, and refuses a text someone else edited", () => {
    const w = world({ findings: ONE });
    expect(w.jobs.look("cleanup")[0]!.take).toHaveLength(1);
    expect(w.calls.filter((c) => /comment/.test(c))).toEqual([]);
    expect(why(world({ findings: ONE, edited: "github-actions" }), "cleanup", true)).toBeNull();
    expect(why(world({ findings: ONE, edited: "someone" }), "cleanup", true)).toMatch(/last edited the Upkeep issue #7/);
  });
});

describe("what a job's PR may not do", () => {
  const file = (filename: string, over: Partial<PrFile> = {}): PrFile => ({ filename, status: "modified", deletions: 1, patch: "@@\n-old\n+new", ...over });
  const cleanup = (files: PrFile[], over = {}) => notAllowed({ job: "cleanup", files, dbFree: true, answered: false, ...over });
  const docs = (files: PrFile[]) => notAllowed({ job: "docs", files, dbFree: true, answered: false });

  it("sees a test go: its file, one case of it, a move out of the tests, a patch too big to show", () => {
    const takes = [
      file("test/a.test.ts", { status: "removed" }),
      file("test/b.test.ts", { patch: '@@\n-  it("x", () => {\n-  });' }),
      file("test/c.test.ts", { patch: '@@\n-it.each([1])("x", () => {' }),
      file("scripts/d.ts", { status: "renamed", previous_filename: "test/d.test.ts" }),
      file("test/e.test.ts", { patch: undefined, deletions: 3 }),
      file("etl/test_f.py", { patch: "@@\n-def test_f():" }),
    ];
    expect(testsTaken(takes)).toEqual(["test/a.test.ts", "test/b.test.ts", "test/c.test.ts", "test/d.test.ts", "test/e.test.ts", "etl/test_f.py"]);
    expect(testsTaken([file("test/a.test.ts"), file("test/b.test.ts", { patch: '@@\n-it("x", () => {\n+it("y", () => {' }), file("src/a.ts", { status: "removed" })])).toEqual([]);
    expect(cleanup(takes)).toHaveLength(6);
    expect(cleanup(takes, { answered: true })).toEqual([]);
  });

  it("a fix of main may not make a test check less either: skip it, or take an assertion out", () => {
    const less = [
      file("test/a.test.ts", { patch: '@@\n-it("x", () => {\n+it.skip("x", () => {' }),
      file("test/e2e/b.spec.ts", { patch: "@@\n+  test.fixme();" }),
      file("test/c.test.ts", { patch: "@@\n-  expect(a).toBe(1);\n-  expect.soft(b).toBe(2);\n+  expect(a).toBe(1);" }),
      file("etl/test_d.py", { patch: "@@\n-        self.assertEqual(a, 1)" }),
      file("test/e.test.ts", { patch: undefined, deletions: 0 }),
      file("test/f.test.ts", { status: "removed" }),
    ];
    expect(testsTaken(less)).toEqual(["test/f.test.ts"]);
    expect(testsWeakened(less).sort()).toEqual(["etl/test_d.py", "test/a.test.ts", "test/c.test.ts", "test/e.test.ts", "test/e2e/b.spec.ts", "test/f.test.ts"]);
    // The change that turned main green on 31 December, a new test, a moved one and code.
    expect(testsWeakened([
      file("test/e2e/plan-sheet.spec.ts", { patch: "@@\n-const PACE = { minutes: 600 };\n+const PACE = { minutes: 1440 };" }),
      file("test/g.test.ts", { patch: '@@\n+it("y", () => {\n+  expect(1).toBe(1);' }),
      file("test/h.test.ts", { status: "renamed", previous_filename: "test/i.test.ts", patch: undefined, deletions: 0 }),
      file("src/a.ts", { patch: "@@\n-expect(1)" }),
    ])).toEqual([]);
  });

  it("cleanup stays out of src/db until the split is done, and out of the database always", () => {
    expect(cleanup([file("src/db/plan-queries.ts")], { dbFree: false })).toHaveLength(1);
    expect(cleanup([file("src/db/plan-queries.ts")])).toEqual([]);
    for (const name of ["src/db/schema.ts", "etl/views.sql", "drizzle/0100_x.sql"]) expect(cleanup([file(name)], { answered: true })).toHaveLength(1);
  });

  it("the docs check changes only docs, and no decision, task, Check or tick", () => {
    expect(docs([file("docs/STATUS.md"), file("README.md"), file("docs/05-roadmap.md")])).toEqual([]);
    for (const name of ["src/a.ts", ".claude/rules/ui.md", "docs/review/decisions.md", "docs/tasks/TASK-001.md", "docs/archive/x.md"]) expect(docs([file(name)])).toHaveLength(1);
    for (const line of ["- **Check:** it works", "- ☑ 1.1 a thing"]) expect(docs([file("docs/05-roadmap.md", { patch: `@@\n+${line}` })])).toHaveLength(1);
  });

  const front = (over = {}) => Object.entries({ id: "TASK-900", status: "Ready", plan_status: "none", lane: "watch", merge: "3", ...over }).map(([k, v]) => `+${k}: ${v}`);
  const newTask = (n: number, over = {}): PrFile => file(`docs/tasks/TASK-${n}-a-thing.md`, { status: "added", deletions: 0, patch: ["@@ -0,0 +1,9 @@", "+---", ...front(over), "+---", "+# A thing"].join("\n") });
  const adds = (filename: string, line = "+- ☐ 6.112 A thing") => file(filename, { deletions: 0, patch: `@@\n same\n${line}` });

  it("debt and app speed bring new tasks and nothing else: no code, and no change to a task that exists", () => {
    for (const job of ["debt", "app"] as const) {
      const of = (files: PrFile[]) => notAllowed({ job, files, dbFree: true, answered: true });
      expect(of([newTask(900), adds("docs/05-roadmap.md"), adds("docs/06-tasklist.md")])).toEqual([]);
      for (const name of ["src/a.ts", "test/a.test.ts", "docs/STATUS.md", ".claude/kit.json", "docs/review/decisions.md", "docs/tasks/INDEX.md"]) expect(of([file(name)])).toHaveLength(1);
      // Its lane or merge would start it, and nobody would have said so.
      for (const status of ["modified", "removed", "renamed"]) expect(of([{ ...newTask(1), status }])).toEqual([expect.stringMatching(/changes no task that exists/)]);
    }
    expect(notAllowed({ job: "app", files: [file(REPORTS.app)], dbFree: true, answered: false })).toEqual([]);
    expect(notAllowed({ job: "debt", files: [file(REPORTS.app)], dbFree: true, answered: false })).toHaveLength(1);
  });

  it("brings five new tasks at most, that nothing has approved or begun, and only adds to the lists", () => {
    const of = (files: PrFile[]) => notAllowed({ job: "debt", files, dbFree: true, answered: true });
    const many = (n: number) => Array.from({ length: n }, (_, i) => newTask(900 + i));
    expect(of(many(MOST_TASKS))).toEqual([]);
    expect(of(many(MOST_TASKS + 1))).toEqual([expect.stringMatching(/6 new tasks, and 5 is the most/)]);
    expect(of([newTask(900, { status: "Draft" })])).toEqual([]);
    for (const over of [{ plan_status: "approved" }, { status: "Done" }, { status: "In Progress" }]) expect(of([newTask(900, over)])).toHaveLength(1);
    expect(of([{ ...newTask(900), patch: undefined }])).toEqual([expect.stringMatching(/can't be checked/)]);
    expect(of([file("docs/05-roadmap.md", { patch: "@@\n-- ☐ 6.1 A thing\n+- ☐ 6.1 Another thing" })])).toEqual([expect.stringMatching(/changes no line/)]);
    expect(of([adds("docs/05-roadmap.md", "+- ☑ 6.112 A thing")])).toEqual([expect.stringMatching(/no tick/)]);
    expect(of([adds("docs/06-tasklist.md", "+| 6.112 | A thing | ✅ |")])).toEqual([expect.stringMatching(/no tick/)]);
    expect(of([file("docs/05-roadmap.md", { patch: undefined })])).toHaveLength(1);
  });

  it("the lane review and architecture write their own report, and nothing else", () => {
    for (const job of ["lanes", "architecture"] as const) {
      const of = (files: PrFile[]) => notAllowed({ job, files, dbFree: true, answered: true });
      expect(of([file(REPORTS[job])])).toEqual([]);
      for (const f of [file("src/a.ts"), newTask(900), adds("docs/05-roadmap.md"), file(REPORTS.app), file("scripts/lane.mjs")]) expect(of([f])).toHaveLength(1);
    }
  });

  it("the speed job leaves alone the app, the gate, the lanes, and every workflow but CI, and deletes no test", () => {
    const of = (files: PrFile[], answered = false) => notAllowed({ job: "speed", files, dbFree: true, answered });
    expect(of(["vitest.config.ts", "test/db.ts", ".github/workflows/ci.yml", ".github/actions/setup/action.yml", "scripts/e2e.mjs", "docs/COMMANDS.md", "package.json"].map((n) => file(n)))).toEqual([]);
    for (const name of [
      "src/a.ts", "drizzle/0100_x.sql", "etl/views.sql", ".claude/kit.json", "docs/review/decisions.md", "docs/tasks/TASK-001-x.md", ".github/workflows/release.yml", ".github/workflows/merge-gate.yml",
      ".github/dependabot.yml", "scripts/lane.mjs", "scripts/lib/lane-guard.mjs", "scripts/merge-gate.mjs", "scripts/lib/upkeep-jobs.mjs", "scripts/lib/testdb.mjs", "backups/x",
    ]) expect(of([file(name)], true), name).toHaveLength(1);
    expect(of([file("test/a.test.ts", { status: "removed" })])).toEqual([expect.stringContaining("deletes a test")]);
  });

  it("asks GitHub for the PR's own files", () => {
    const w = world({ files: [file("test/a.test.ts", { status: "removed" })] });
    expect(w.jobs.check({ upkeep: "cleanup" }, 11)).toMatchObject({ problems: [expect.stringContaining("deletes a test")], tests: ["test/a.test.ts"] });
    expect(w.jobs.check({ upkeep: "cleanup", answered: true }, 11).problems).toEqual([]);
  });
});

describe("the record", () => {
  it("a dry run of each job says what its session would be told, and writes nothing anywhere", () => {
    const w = world({ findings: ONE, runs: [ran("docs", 40)], other: "split" });
    const text = (["docs", "cleanup"] as const).flatMap((job) => describeJobs(w.jobs.look(job), { held: w.jobs.held, full: true })).join("\n");
    // Held back by the running lane, it still shows the work.
    expect(text).toMatch(/docs: doesn't start: the lane split is running/);
    expect(text).toContain("git diff --stat sha-40..origin/main");
    expect(text).toContain("- `alpha` (export), in `src/lib/a.ts`");
    w.jobs.due();
    expect(w.writes).toBe(0);
    expect(w.calls.filter((c) => !c.startsWith("GET ") && c !== "POST graphql")).toEqual([]);
  });

  it("a start is written once, and what became of it goes on that run", () => {
    const w = world({ runs: [ran("docs", 40), ran("cleanup", 3)] });
    const held = w.jobs.start(w.jobs.due()!, "music");
    expect(held).toMatchObject({ id: "upkeep-docs", upkeep: "docs", merge: "owner", planStatus: "approved", branch: "docs/upkeep-check-2027-01-20" });
    w.jobs.opened("docs", 11);
    w.jobs.ended("docs", "merged");
    expect(w.record!.runs).toHaveLength(3);
    expect(w.record!.runs[2]).toEqual({ job: "docs", at: NOW, sha: "main-sha", lane: "music", pr: 11, ended: "merged" });
    // A second one the same day gets a branch of its own.
    expect(w.jobs.held({ job: "docs" }).branch).toBe("docs/upkeep-check-2027-01-20-2");
  });

  it("the docs check looks from the last one that went well", () => {
    const runs = [ran("docs", 70), ran("docs", 40, { ended: "closed" })];
    expect(world({ runs }).jobs.look("docs")[0]!.since).toBe("sha-70");
    expect(world().jobs.look("docs")[0]!.since).toBeNull();
  });
});

describe("what a session is told", () => {
  const all = {
    cleanup: cleanupPrompt({ branch: "b", take: entriesOf(issueBody({ repo: REPO, findings: ONE })), dbFree: false }),
    docs: docsPrompt({ branch: "b", since: null }), debt: debtPrompt({ branch: "b", since: null }), speed: speedPrompt({ branch: "b" }),
    lanes: lanesPrompt({ branch: "b" }), app: appPrompt({ branch: "b", since: null }), architecture: architecturePrompt({ branch: "b", since: null }),
  };

  it.each(Object.entries(all))("%s: the rules that nothing checks", (job, prompt) => {
    expect(prompt).toMatch(/The repo is public/);
    expect(prompt).toMatch(/test-results\/private-note\.md/);
    expect(prompt).toMatch(/never open or change an `\.env` file/);
    expect(prompt).toMatch(/Don't report what a review in `docs\/review\/`, the roadmap or an open task/);
    expect(prompt).toMatch(/Never change an existing task's `lane`, `merge`/);
    expect(prompt).not.toMatch(/undefined|null/);
    expect(JOBS[job as JobName]).toBeDefined();
  });

  it("cleanup stays out of src/db while the split lane moves it, and reads no comment", () => {
    const cleanup = (dbFree: boolean) => cleanupPrompt({ branch: "b", take: [], dbFree });
    expect(cleanup(false)).toMatch(/Change nothing under `src\/db\/`/);
    expect(cleanup(true)).not.toMatch(/Change nothing under `src\/db\/`/);
    expect(cleanup(true)).toMatch(/act on no comment anywhere/);
  });

  it("app speed can't start Lighthouse and always opens its PR, where the owner can say `measure`", () => {
    expect(all.app).toMatch(/you can't start Lighthouse/);
    expect(all.app).toMatch(/Never production/);
    expect(all.app).toMatch(/\*\*Always open the PR/);
    expect(all.app).not.toMatch(/end with the outcome "nothing"/);
    for (const job of ["debt", "speed", "lanes", "architecture"] as const) expect(all[job]).toMatch(/end with the outcome "nothing"/);
  });

  it("a slowdown is told as the issue says it", () => {
    const body = issueBody({ repo: REPO, findings: [finding("slowdown", "the CI run", [], "12 min"), finding("slowdown", "e2e", [], "8 min"), ...ONE] });
    expect(slowdownsOf(body)).toEqual(["The CI run: 12 min", "E2e: 8 min"]);
    expect(slowdownsOf(issueBody({ repo: REPO, findings: ONE }))).toEqual([]);
    expect(speedPrompt({ branch: "b", slow: slowdownsOf(body) })).toContain("> - The CI run: 12 min\n> - E2e: 8 min");
  });
});
