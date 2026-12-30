// The Claude jobs of upkeep (D-293, docs/UPKEEP.md § Claude jobs): when one starts, what cleanup takes from the Upkeep
// issue, what a job's PR may not do, and that looking changes nothing. How a lane runs one is in lane-runner.test.ts.
import { describe, expect, it } from "vitest";
import type { LaneTask } from "../scripts/lib/lane.mjs";
import type { Finding } from "../scripts/lib/upkeep-findings.mjs";
import { entriesOf, issueBody, TITLE } from "../scripts/lib/upkeep-issue.mjs";
import {
  JOBS, cleanupPrompt, cleanupWork, describeJobs, docsPrompt, notAllowed, splitDone, testsTaken, upkeepJobs,
  type JobsIo, type PrFile, type Record as JobRecord, type Run,
} from "../scripts/lib/upkeep-jobs.mjs";

const REPO = "owner/repo";
const DAY = 86_400_000;
const NOW = Date.UTC(2027, 0, 20, 12);
const finding = (kind: string, name: string, where: string[] = [], note = ""): Finding => ({ kind, name, where, note });
const ran = (job: string, days: number, over: Partial<Run> = { ended: "merged" }): Run => ({ job, at: NOW - days * DAY, sha: `sha-${days}`, lane: "music", ...over });
const inLane = (lane: string, status: string) => ({ id: `TASK-${status}`, lane, status }) as unknown as LaneTask;
const ONE = [finding("export", "alpha", ["src/lib/a.ts"])];

type Pr = { number: number; ref: string; state?: string; merged?: boolean; from?: string };
/** A pretend GitHub and record. Every call is kept, and what isn't here is an error: a comment, for one. */
function world(over: { upkeep?: string | null; runs?: Run[]; findings?: Finding[]; prs?: Pr[]; other?: string | null; tasks?: LaneTask[]; edited?: string | null; files?: PrFile[] } = {}) {
  const { upkeep = "on", runs = [], findings, prs = [], other = null, tasks = [], edited = null, files = [] } = over;
  const calls: string[] = [];
  const w = { record: { runs } as JobRecord | null, writes: 0, calls };
  const body = findings && issueBody({ repo: REPO, findings });
  const shape = (p: Pr) => ({ number: p.number, state: p.state ?? "open", merged: p.merged ?? false, head: { ref: p.ref, repo: { full_name: p.from ?? REPO } } });
  const io: JobsIo = {
    repo: REPO,
    now: () => NOW,
    read: () => w.record,
    write: (r) => { w.writes++; w.record = r; },
    tasksOnMain: () => tasks,
    mainSha: () => "main-sha",
    otherLane: () => other,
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

describe("what cleanup works on", () => {
  it("reads every entry back from the issue's text, and leaves the slow CI to PR 4's job", () => {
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

it("a session is told the rules that nothing checks", () => {
  for (const prompt of [docsPrompt({ branch: "b", since: null }), cleanupPrompt({ branch: "b", take: entriesOf(issueBody({ repo: REPO, findings: ONE })), dbFree: false })]) {
    expect(prompt).toMatch(/The repo is public/);
    expect(prompt).toMatch(/test-results\/private-note\.md/);
    expect(prompt).toMatch(/never open or change an `\.env` file/);
  }
  const cleanup = (dbFree: boolean) => cleanupPrompt({ branch: "b", take: [], dbFree });
  expect(cleanup(false)).toMatch(/Change nothing under `src\/db\/`/);
  expect(cleanup(true)).not.toMatch(/Change nothing under `src\/db\/`/);
  expect(cleanup(true)).toMatch(/act on no comment anywhere/);
  expect(Object.keys(JOBS)).toEqual(["cleanup", "docs"]);
});
