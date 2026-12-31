// A lane from its first task to its last (D-287, docs/AUTO-MERGE.md § How a lane runs), with a pretend GitHub,
// pretend sessions and a pretend clock. The real ones are in scripts/lane.mjs.
import { describe, expect, it } from "vitest";
import { ASK_LABEL, askBody, laneStatuses, type Comment } from "../scripts/lib/lane-issues.mjs";
import { MAX_FIXES, laneProgress, newWatch, type Ending, type LaneTask, type Reason, type Watch } from "../scripts/lib/lane.mjs";
import { makeLane, newState, type Held, type Io, type State } from "../scripts/lib/lane-runner.mjs";
import { issueBody, TITLE } from "../scripts/lib/upkeep-issue.mjs";
import { PREVIEW_CONTEXT } from "../scripts/lib/preview-deploy.mjs";
import { JOBS, UPKEEP_LANE, upkeepJobs, type Record as JobRecord } from "../scripts/lib/upkeep-jobs.mjs";
import type { PrFile } from "../scripts/lib/tests-taken.mjs";

const MIN = 60_000;
const HOUR = 60 * MIN;
const OWNER = "jtillmanio";
const REPO = `${OWNER}/ledger`;
const LANES = 1;
const START = Date.parse("2026-12-28T15:00:00Z");

type Issue = { number: number; title: string; body: string; state: string; user: { type: string }; labels: string[]; comments: Comment[]; pull_request?: { merged_at: string } };
type Pr = { number: number; state: string; merged: boolean; head: { sha: string; ref: string; repo: { full_name: string } }; task: string; labels: string[]; body?: string | null };
/** `tick` lets the clock run while the session does, and tells the lane what is known of it then. */
type Run = { id: string; prompt: string; model: string; resume: boolean; session: string; tick(watch: Partial<Watch>, ms?: number): void };
type Say = Ending | ((run: Run, held: Held) => Ending);

const task = (n: number, over: Partial<LaneTask> = {}): LaneTask => ({ id: `TASK-${n}`, title: `6.${n} Work`, status: "Ready", lane: "music", merge: "2", model: "opus", planStatus: "none", dependsOn: [], branch: `task/6.${n}-work`, ...over });
const wait = (code: string, text = code): Reason => ({ kind: "wait", code, text });
const ownerOnly: Reason = { kind: "owner", code: "owner", text: "package.json: dependencies" };
const said = (outcome: string, pr: number | null = null, question: string | null = null): Ending => ({ kind: "done", outcome: { outcome, pr, summary: `${outcome} summary`, question } });

/** Everything outside the lane. `sessions` are what each started session comes to, in order. */
function world(tasks: LaneTask[], sessions: Say[], lane = "music") {
  let clock = START;
  let ids = 100;
  const later: { at: number; do: () => void }[] = [];
  const w = {
    tasks,
    issues: [{ number: LANES, title: "Lanes", body: "", state: "open", user: { type: "Bot" }, labels: ["lanes"], comments: [] }] as Issue[],
    prs: new Map<number, Pr>(),
    runs: [] as Run[],
    entered: [] as string[],
    /** The branch the pretend worktree is on. */
    on: null as string | null,
    left: [] as string[],
    said: [] as string[],
    kept: [] as string[],
    mode: "on",
    main: "success",
    /** Main's newest CI run, its try and state, and what its second try comes to. */
    mainRun: { id: 1, run_attempt: 1, status: "completed" },
    again: "failure",
    /** Main's green runs before that one. */
    greens: [] as number[],
    reruns: [] as number[],
    unreviewed: 0,
    level4: false,
    /** Another running lane that is fixing main. */
    mending: null as string | null,
    canRebase: true,
    rebased: 0,
    down: 0,
    /** Upkeep: the switch, the record on the PC, the Upkeep issue's text, each PR's files and the private note a session left. */
    upkeep: "off",
    record: null as JobRecord | null,
    upkeepText: null as string | null,
    files: new Map<number, PrFile[]>(),
    note_: null as string | null,
    setAside: [] as string[],
    /** The preview statuses, newest first, the Lighthouse runs, and every workflow the lane started. */
    statuses: [] as { id: number; context: string; state: string; target_url: string | null; creator: { login: string } }[],
    lighthouse: [] as { id: number; status: string; conclusion: string | null }[],
    started: [] as { workflow: string; ref: string; inputs: Record<string, string> }[],
    onStart: (() => {}) as (workflow: string, inputs: Record<string, string>) => void,
    /** The gate's answer for a PR: its reasons, one list per look; the last one stays. */
    gate: new Map<number, Reason[][]>(),
    /** The PRs that passed every area of the browser suite. */
    full: new Set<number>(),
    onAsk: (() => {}) as (issue: Issue) => void,
    /** After each wait: for a gate whose answer follows main. */
    onMain: (() => {}) as () => void,
    now: () => clock,
    in: (ms: number, fn: () => void) => void later.push({ at: clock + ms, do: fn }),
    pr(number: number, held: { id: string; branch: string }, ref = held.branch) {
      w.prs.set(number, { number, state: "open", merged: false, head: { sha: `sha-${number}-1`, ref, repo: { full_name: REPO } }, task: held.id, labels: [] });
    },
    merge(number: number, over: Partial<LaneTask> = { status: "Done" }) {
      const pr = w.prs.get(number)!;
      Object.assign(pr, { merged: true, state: "closed" });
      w.tasks = w.tasks.map((t) => (t.id === pr.task ? { ...t, ...over } : t));
    },
    comment: (issue: Issue, body: string, login = OWNER) => void issue.comments.push({ id: ids++, body, created_at: new Date(clock).toISOString(), user: { login, type: "User" } }),
    asks: () => w.issues.filter((i) => i.labels.includes(ASK_LABEL)),
    status: () => laneStatuses(w.issues[0]!.comments, OWNER)[0],
    note: () => w.issues[0]!.comments[0]?.body ?? "",
  };
  const issue = (n: string) => w.issues.find((i) => i.number === Number(n))!;

  const api = (path: string, { method = "GET", body }: { method?: string; body?: unknown } = {}): unknown => {
    if (w.down > 0) {
      w.down--;
      throw new Error("HTTP 502");
    }
    const at = path.replace(`repos/${REPO}/`, "");
    const sent = body as Record<string, string> & { labels: string[] };
    let m: RegExpMatchArray | null;
    if (at === "actions/variables/AUTO_MERGE") return { value: w.mode };
    if (at === "actions/variables/UPKEEP") return { value: w.upkeep };
    if (path === "graphql") return { data: { repository: { issue: { body: w.upkeepText, lastEditedAt: null, editor: null } } } };
    if ((m = at.match(/^actions\/workflows\/([\w.-]+)\/dispatches$/)) && method === "POST") {
      const { ref, inputs } = body as { ref: string; inputs: Record<string, string> };
      w.started.push({ workflow: m[1]!, ref, inputs });
      return void w.onStart(m[1]!, inputs);
    }
    if (at.startsWith("actions/workflows/lighthouse.yml/runs")) return { workflow_runs: structuredClone(w.lighthouse) };
    if (at.startsWith("actions/workflows/ci.yml/runs")) return { workflow_runs: at.includes("event=push") ? [{ event: "push", head_repository: { full_name: REPO }, head_sha: "main-sha", ...w.mainRun, conclusion: w.mainRun.status === "completed" ? w.main : null }, ...w.greens.map((id) => ({ id, event: "push", head_repository: { full_name: REPO }, status: "completed", conclusion: "success" }))] : [] };
    if ((m = at.match(/^actions\/runs\/(\d+)\/rerun-failed-jobs$/)) && method === "POST") {
      w.reruns.push(Number(m[1]));
      w.mainRun = { ...w.mainRun, run_attempt: 2, status: "in_progress" };
      w.in(20 * MIN, () => {
        w.mainRun = { ...w.mainRun, status: "completed" };
        w.main = w.again;
      });
      return null;
    }
    if ((m = at.match(/^pulls\/(\d+)$/))) {
      const pr = w.prs.get(Number(m[1]));
      if (!pr) throw new Error("HTTP 404");
      return structuredClone(pr);
    }
    if ((m = at.match(/^issues\/comments\/(\d+)$/)) && method === "PATCH") return Object.assign(w.issues.flatMap((i) => i.comments).find((c) => c.id === Number(m![1]))!, { body: sent.body });
    if ((m = at.match(/^issues\/(\d+)\/comments$/)) && method === "POST") {
      w.comment(issue(m[1]!), sent.body!);
      return issue(m[1]!).comments.at(-1);
    }
    if ((m = at.match(/^issues\/(\d+)\/labels$/))) {
      const pr = w.prs.get(Number(m[1]))!;
      if (method === "POST") pr.labels.push(...sent.labels);
      return pr.labels.map((name) => ({ name }));
    }
    if ((m = at.match(/^issues\/(\d+)\/labels\/review:again$/)) && method === "DELETE") {
      const pr = w.prs.get(Number(m[1]))!;
      return (pr.labels = pr.labels.filter((l) => l !== "review:again"));
    }
    if ((m = at.match(/^issues\/(\d+)$/))) return method === "PATCH" ? Object.assign(issue(m[1]!), sent) : issue(m[1]!);
    throw new Error(`the pretend GitHub doesn't know ${method} ${at}`);
  };

  const state = newState(lane);
  Object.assign(state, { started: START, finishedBefore: 0 });
  const saved: string[] = [];
  const io: Io = {
    repo: REPO,
    api,
    pages: (path) => {
      const at = path.replace(`repos/${REPO}/`, "");
      const m = at.match(/^issues\/(\d+)\/comments$/);
      if (m) return structuredClone(issue(m[1]!).comments);
      if (at === `issues?labels=${ASK_LABEL}&state=all`) return structuredClone(w.asks());
      if (at === "issues?state=closed&labels=unreviewed") return Array.from({ length: w.unreviewed }, () => ({ pull_request: { merged_at: "x" } }));
      if (at === "pulls?state=open") return [...w.prs.values()].filter((p) => p.state === "open");
      if (at.startsWith("issues?state=open&creator=")) return w.upkeepText === null ? [] : [{ number: 700, title: TITLE, body: w.upkeepText, state: "open" }];
      if (/^commits\/[\w-]+\/statuses$/.test(at)) return structuredClone(w.statuses);
      const files = at.match(/^pulls\/(\d+)\/files$/);
      if (files) return w.files.get(Number(files[1])) ?? [];
      throw new Error(`the pretend GitHub doesn't know ${at}`);
    },
    say: (t) => void w.said.push(t),
    async sleep(ms) {
      clock += ms;
      if (clock > START + 20 * 24 * HOUR) throw new Error(`the lane never ends. It last said: ${w.said.slice(-3).join(" | ")}`);
      for (const due of later.filter((l) => l.at <= clock)) {
        later.splice(later.indexOf(due), 1);
        due.do();
      }
      w.onMain();
    },
    now: () => clock,
    save: (s) => void saved.push(JSON.stringify(s)),
    keep: (key, text) => {
      w.kept.push(text);
      return `${key}.md`;
    },
    startIssues(inputs) {
      const { key, title, body, reply } = inputs!;
      w.in(20_000, () => {
        const made: Issue = { number: ids++, title: title!, body: askBody({ owner: OWNER, key: key!, text: body!, reply: reply === "true" }), state: "open", user: { type: "Bot" }, labels: [ASK_LABEL], comments: [] };
        w.issues.push(made);
        w.onAsk(made);
      });
    },
    fetch: () => {},
    tasksOnMain: () => structuredClone(w.tasks),
    level4Busy: () => w.level4,
    mendingElsewhere: () => w.mending,
    setAside: (branch) => void w.setAside.push(branch),
    privateNote: () => {
      const file = w.note_;
      w.note_ = null;
      return file;
    },
    jobs: null!,
    enter: (held) => {
      w.on = held.on ?? held.branch;
      w.entered.push(w.on);
    },
    branch: () => w.on,
    leave: (branch, sha) => {
      if (sha !== null) expect(sha).toBe([...w.prs.values()].find((p) => p.head.ref === branch)!.head.sha);
      w.left.push(branch);
    },
    rebase(held) {
      if (!w.canRebase) return false;
      w.rebased++;
      w.prs.get(held.pr!)!.head.sha += "r";
      return true;
    },
    // Like the real gate: a PR it lets through is merged a little later.
    judge(number) {
      const looks = w.gate.get(number) ?? [[]];
      const reasons = looks.length > 1 ? looks.shift()! : looks[0]!;
      if (!reasons.length) w.in(5 * MIN, () => w.merge(number));
      return { merge: !reasons.length, reasons, full: w.full.has(number) };
    },
    async runOnce(held, { prompt, model, resume, onTick }) {
      const next = sessions.shift();
      const tick = (watch: Partial<Watch>, ms = 30_000) => {
        clock += ms;
        onTick({ ...newWatch(clock), ...watch });
      };
      const run = { id: held.id, prompt, model, resume, session: held.session!, tick };
      w.runs.push(run);
      if (!next) throw new Error(`no session was expected for: ${prompt.slice(0, 80)}`);
      clock += 10 * MIN;
      return typeof next === "function" ? next(run, held) : next;
    },
  };
  io.jobs = upkeepJobs({ repo: REPO, api, pages: io.pages, now: () => clock, read: () => w.record, write: (r) => void (w.record = r), tasksOnMain: io.tasksOnMain, mainSha: () => "main-sha", otherLane: () => null, numbers: () => "THE NUMBERS" });
  const start = (s: State = state, one = false, job: string | null = null) => makeLane(s, io, { lanesIssue: LANES, one, job });
  return Object.assign(w, { state, io, lane: start, saved, go: (one = false, job: string | null = null) => start(state, one, job).go() });
}
type World = ReturnType<typeof world>;

/** A session that opens PR `n` for its task, with the gate's answers in order. */
const opens = (w: () => World, n: number, ...looks: Reason[][]): Say => (_, held) => {
  w().pr(n, held);
  if (looks.length) w().gate.set(n, looks);
  return said("pr", n);
};

describe("a lane with nothing in its way", () => {
  it("builds each task to a merged PR, tells how it stands, and says when it has ended", async () => {
    const w: World = world([task(1), task(2), task(3, { lane: "books" })], [opens(() => w, 11), opens(() => w, 12)]);
    expect(await w.go()).toBe("every task in it is done");
    expect(w.runs.map((r) => [r.prompt, r.model, r.resume])).toEqual([["/implement-task TASK-1 --unattended", "opus", false], ["/implement-task TASK-2 --unattended", "opus", false]]);
    expect(w.runs[0]!.session).not.toBe(w.runs[1]!.session);
    expect(w.entered).toEqual(["task/6.1-work", "task/6.2-work"]);
    expect(w.left).toEqual(w.entered);
    expect(w.status()).toMatchObject({ lane: "music", state: "stopped" });
    // One comment, edited: not one for each step.
    expect(w.issues[0]!.comments).toHaveLength(1);
    expect(w.asks().map((i) => i.title)).toEqual(["Lane music has ended"]);
    expect(w.asks()[0]!.body).toContain("#11, #12");
  });

  it("plans on Opus in a session of its own when another model builds", async () => {
    const w: World = world([task(1, { model: "sonnet" })], [said("planned"), opens(() => w, 11)]);
    await w.go();
    expect(w.runs.map((r) => [r.model, r.resume])).toEqual([["opus", false], ["sonnet", false]]);
    expect(w.runs[0]!.prompt).toContain("no code");
    expect(w.runs[1]!.prompt).toBe("/implement-task TASK-1 --unattended");
  });

  it("goes on in the same session with a task that builds on the last one", async () => {
    const chain = [1, 2, 3, 4].map((n) => task(n, n > 1 ? { dependsOn: [`TASK-${n - 1}`] } : {}));
    const w: World = world(chain, [11, 12, 13, 14].map((n) => opens(() => w, n)));
    await w.go();
    expect(w.runs.map((r) => r.resume)).toEqual([false, true, true, false]);
    expect(new Set(w.runs.slice(0, 3).map((r) => r.session)).size).toBe(1);
  });

  it("stops after one task when asked to", async () => {
    const w: World = world([task(1), task(2)], [opens(() => w, 11)]);
    expect(await w.go(true)).toBe("one task was asked for");
    expect(w.asks()).toEqual([]);
  });
});

describe("what the owner can follow", () => {
  const waiting = { result: { structured_output: { outcome: "waiting" } }, resultAt: 1 };
  /** Runs one task whose session does `during`, and gives the comment after each of its ticks. */
  async function follow(during: (tick: (watch: Partial<Watch>, ms?: number) => string) => void, more: LaneTask[] = [], ...rest: Say[]) {
    const w: World = world([task(1), ...more], [(run, held) => {
      during((watch, ms) => (run.tick(watch, ms), w.note()));
      w.pr(11, held);
      return said("pr", 11);
    }, ...rest]);
    w.onAsk = (issue) => w.in(MIN, () => (issue.state = "closed"));
    await w.go();
    return w;
  }

  it("the comment holds the task, its status, its latest note and the earlier ones", async () => {
    await follow((tick) => {
      expect(tick({ note: "The plan is done." }, 5 * MIN)).toContain("**Status:** Building, 15m on this task");
      const note = tick({ note: "The page is **built**.\n\nDetails.", ...waiting }, 61 * MIN);
      expect(note).toContain("**Now:** 6.1 Work (TASK-1)");
      expect(note).toContain("**Status:** Running its checks, 1h 16m on this task");
      expect(note).toContain("**Latest:** The page is built.\n");
      expect(note).toMatch(/\*\*Earlier steps:\*\*\n- \d\d:\d\d The plan is done\.\n/);
      expect(note).toContain("**Lane:** 0 of 2 done · then TASK-2");
    }, [task(2)], said("question", null, "Which?"));
  });

  it("the terminal gets a line for each step, once", async () => {
    const w = await follow((tick) => {
      for (const note of ["Planned.", "Planned.", "Built."]) tick({ note });
      tick({ note: "Built.", ...waiting });
    });
    expect(w.said.filter((l) => l.startsWith("TASK-1 · ")).slice(0, 4)).toEqual(["TASK-1 · Building", "TASK-1 · Building · Planned.", "TASK-1 · Building · Built.", "TASK-1 · Running its checks"]);
  });

  it("edits the comment at most once a minute, and what it held back follows", async () => {
    await follow((tick) => {
      tick({ note: "One." }, 2 * MIN);
      expect(tick({ note: "Two." })).toContain("**Latest:** One.");
      expect(tick({ note: "Two." })).toContain("**Latest:** Two.");
    });
  });

  it("keeps six notes, and leaves one out that holds something private, also past where it would be cut", async () => {
    const w = await follow((tick) => {
      for (let i = 1; i <= 9; i++) tick({ note: `Step ${i}.` }, 2 * MIN);
      const note = tick({ note: `Reading it. ${"More words ".repeat(18)}ghp_${"a".repeat(36)}` }, 2 * MIN);
      expect(note).toContain("**Latest:** Step 9.");
      expect(note).toContain("Step 4.");
      expect(note).not.toContain("Step 3.");
      expect(note).not.toContain("Reading it");
    });
    expect(w.saved.join()).not.toContain("ghp_");
  });

  it("says which round of fixes it is in and what is wrong", async () => {
    let note = "";
    const w: World = world([task(1)], [opens(() => w, 11, [wait("red", "e2e full 2/10 failed")], []), (run) => {
      run.tick({}, 2 * MIN);
      note = w.note();
      return said("pr", 11);
    }]);
    await w.go();
    expect(note).toContain("(TASK-1, PR #11)");
    expect(note).toContain(`**Status:** Fixing CI (round 1 of ${MAX_FIXES}), `);
    expect(note).toContain("**Latest:** #11 can't merge yet: e2e full 2/10 failed");
  });

  it("says what waits for the owner, and when their answer has arrived", async () => {
    const seen: string[] = [];
    const w: World = world([task(1), task(2)], [said("question", null, "Which?"), (run, held) => {
      run.tick({}, 2 * MIN);
      seen.push(w.note());
      w.comment(w.asks()[0]!, "A");
      run.tick({ note: "Built." }, 2 * MIN);
      seen.push(w.note());
      w.pr(12, held);
      return said("pr", 12);
    }, opens(() => w, 11)]);
    await w.go();
    expect(seen[0]).toContain(`**Lane:** 0 of 2 done · TASK-1 waits for you in #${w.asks()[0]!.number}`);
    expect(seen[1]).toContain("**Lane:** 0 of 2 done · TASK-1 has your answer and goes next");
  });

  it("a task the owner skipped by closing its question is shown as skipped, not as answered", async () => {
    let note = "";
    const w: World = world([task(1), task(2)], [said("question", null, "Which?"), (run, held) => {
      w.asks()[0]!.state = "closed";
      run.tick({ note: "Built." }, 2 * MIN);
      note = w.note();
      w.pr(12, held);
      return said("pr", 12);
    }]);
    await w.go();
    expect(note).toContain("**Lane:** 0 of 2 done · TASK-1 is skipped\n");
    expect(w.runs.map((r) => r.id)).toEqual(["TASK-1", "TASK-2"]);
  });

  it("the time on a task leaves out the time it was parked", async () => {
    let note = "";
    const w: World = world([task(1)], [(run) => {
      run.tick({}, 7 * MIN);
      return said("question", null, "Which?");
    }, (run, held) => {
      run.tick({ note: "Built." }, 2 * MIN);
      note = w.note();
      w.pr(11, held);
      return said("pr", 11);
    }]);
    w.onAsk = (issue) => w.in(5 * HOUR, () => w.comment(issue, "A"));
    await w.go();
    expect(note).toContain("**Status:** Building, 29m on this task");
  });

  it("the lane's line: what is done, parked and next, with a long list cut", () => {
    const tasks = [task(1, { status: "Done" }), ...[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => task(n)), task(99, { lane: "books" })];
    const line = (over: object) => laneProgress({ tasks, lane: "music", inHand: false, parked: [], merged: new Set(), gone: new Set(), ...over });
    expect(line({})).toBe("1 of 10 done · next TASK-2, TASK-3, TASK-4, TASK-5, TASK-6 and 4 more");
    expect(line({ inHand: true, merged: new Set(["TASK-2"]), gone: new Set([2, 3, 4, 5, 6, 7, 8].map((n) => `TASK-${n}`)), parked: [{ id: "TASK-4", issue: 7, said: null }] })).toBe("2 of 10 done · TASK-4 waits for you in #7 · then TASK-9, TASK-10");
    // A reply that only picks the merge answers nothing: the merge is still the owner's to do.
    expect(line({ parked: [{ id: "TASK-4", issue: 7, said: "merge" }] })).toContain("TASK-4 waits for you in #7 · ");
  });
});

describe("what the owner decides", () => {
  it("a question waits for the owner's reply, and nobody else's; the lane does another task meanwhile", async () => {
    const w: World = world([task(1), task(2)], [said("question", null, "Which one?\n\n1. A\n2. B"), opens(() => w, 12), opens(() => w, 11)]);
    w.onAsk = (issue) => {
      if (!issue.title.includes("question")) return;
      w.in(HOUR, () => w.comment(issue, "do B", "stranger"));
      w.in(3 * HOUR, () => w.comment(issue, "A, please"));
    };
    await w.go();
    expect(w.runs.map((r) => r.id)).toEqual(["TASK-1", "TASK-2", "TASK-1"]);
    const back = w.runs[2]!;
    expect(back.resume && back.session === w.runs[0]!.session).toBe(true);
    expect(back.prompt).toContain("> A, please");
    expect(back.prompt).not.toContain("do B");
    const asked = w.asks()[0]!;
    expect(asked.title).toBe("6.1 Work has a question");
    expect(asked.body).toContain("Which one?");
    expect(asked.state).toBe("closed");
  });

  it("an issue closed without a reply skips the task, and what builds on it stays", async () => {
    const w: World = world([task(1), task(2, { dependsOn: ["TASK-1"] })], [said("blocked", null, "Needs a key.")]);
    w.onAsk = (issue) => w.in(MIN, () => (issue.state = "closed"));
    expect(await w.go()).toBe("nothing left can start: TASK-1 was skipped; TASK-2 waits for TASK-1");
  });

  it("a level 4 plan is a PR the owner merges; then a new session builds it", async () => {
    const plan: Say = (_, held) => {
      w.pr(10, held, "docs/plan-task-1");
      w.gate.set(10, [[ownerOnly]]);
      return said("owner-pr", 10, "It adds a table.");
    };
    const w: World = world([task(1, { merge: "4" })], [plan, opens(() => w, 11)]);
    w.onAsk = (issue) => {
      if (issue.title.includes("merge #10")) w.in(HOUR, () => w.merge(10, { planStatus: "approved" }));
    };
    await w.go();
    expect(w.asks()[0]!.body).toContain("It adds a table.");
    expect(w.asks()[0]!.state).toBe("closed");
    expect(w.runs.map((r) => r.resume)).toEqual([false, false]);
    expect(w.runs[0]!.prompt).toContain("plan_status: approved");
    expect(w.runs[1]!.prompt).toBe("/implement-task TASK-1 --unattended");
    expect(w.state.finished.map((f) => f.pr)).toEqual([11]);
    expect(w.left).toEqual(["docs/plan-task-1", "task/6.1-work"]);
  });

  it("a plan's PR is fixed on the plan's branch, and built on the task's own", async () => {
    const plan: Say = (_, held) => {
      w.on = "docs/plan-task-1";
      w.pr(10, held, w.on);
      w.gate.set(10, [[wait("threads", "1 review thread is open")], [ownerOnly]]);
      return said("owner-pr", 10);
    };
    const w: World = world([task(1, { merge: "4" })], [plan, said("owner-pr", 10), opens(() => w, 11)]);
    w.onAsk = (issue) => {
      if (issue.title.includes("merge #10")) w.in(HOUR, () => w.merge(10, { planStatus: "approved" }));
    };
    await w.go();
    expect(w.runs[1]!.prompt).toContain("the PR's branch, `docs/plan-task-1`");
    expect(w.entered).toEqual(["task/6.1-work", "docs/plan-task-1", "task/6.1-work"]);
  });

  it("a lane stopped while a session worked on a branch of its own goes on there", async () => {
    const w: World = world([task(1, { merge: "4" })], [() => { throw new Error("the PC went off"); }, said("owner-pr", 10), opens(() => w, 11)]);
    const run = w.io.runOnce;
    w.io.runOnce = async (held, how) => {
      if (!w.runs.length) w.on = "docs/plan-task-1";
      how.onTick({ limitedUntil: null } as Parameters<typeof how.onTick>[0]);
      return run(held, how);
    };
    w.pr(10, { id: "TASK-1", branch: "docs/plan-task-1" });
    w.gate.set(10, [[ownerOnly]]);
    w.onAsk = (issue) => {
      if (issue.title.includes("merge #10")) w.in(HOUR, () => w.merge(10, { planStatus: "approved" }));
    };
    await w.go();
    expect(w.entered).toEqual(["task/6.1-work", "docs/plan-task-1", "task/6.1-work"]);
  });

  it("a drawing the owner merges goes back to the session that drew it", async () => {
    const draws: Say = (_, held) => {
      w.on = "design/task-1";
      w.pr(10, held, w.on);
      w.gate.set(10, [[ownerOnly]]);
      return said("owner-pr", 10);
    };
    const w: World = world([task(1, { merge: "3" })], [draws, opens(() => w, 11)]);
    w.onAsk = (issue) => {
      if (issue.title.includes("merge #10")) w.in(HOUR, () => w.merge(10, {}));
    };
    await w.go();
    expect(w.runs[1]!.resume).toBe(true);
    expect(w.runs[1]!.prompt).toContain("they did, which approves what it holds");
    // The drawing's branch went with its merge.
    expect(w.entered).toEqual(["task/6.1-work", "task/6.1-work"]);
  });

  it("a PR only the owner can merge is asked about once, and kept mergeable while it waits", async () => {
    const w: World = world([task(1)], [opens(() => w, 11, [ownerOnly], [ownerOnly], [ownerOnly, wait("drift")], [ownerOnly])]);
    w.onAsk = (issue) => {
      if (issue.title.includes("merge #11")) w.in(5 * HOUR, () => w.merge(11, { status: "Review" }));
    };
    await w.go();
    expect(w.asks().map((i) => i.title)).toEqual(["6.1 Work: merge #11", "Lane music has ended"]);
    expect(w.rebased).toBe(1);
    expect(w.left).toEqual(["task/6.1-work"]);
  });

  describe("what the issue for such a PR says", () => {
    const BODY = "## What\n\nA thing.\n\n### Manual verification (owner)\n\n<!-- Steps from the task -->\nYours, since a lane can't.\n\n1. Run it in two terminals → two databases\n\n## Judgment calls\n\n- Kept the old name.";
    const asked = async (body: string | null, ...reasons: Reason[]) => {
      const w: World = world([task(1)], [(run, held) => {
        const ending = (opens(() => w, 11, reasons) as Exclude<Say, Ending>)(run, held);
        w.prs.get(11)!.body = body;
        return ending;
      }]);
      w.onAsk = (issue) => {
        if (issue.title.includes("merge #11")) w.in(HOUR, () => w.merge(11));
      };
      await w.go();
      return w.asks()[0]!.body;
    };

    it("merging it accepts the task, so what is left to check by hand comes first", async () => {
      const text = await asked(BODY, ownerOnly);
      expect(text).toContain("**Check by hand before you merge:**\n\nYours, since a lane can't.\n\n1. Run it in two terminals → two databases\n\n");
      expect(text).toContain("1. Merge #11. That also accepts the task, so it is Done, and the lane goes on\n");
      expect(text).not.toContain("Steps from the task");
      expect(text).not.toContain("Kept the old name");
    });

    it("nothing to check by hand is not mentioned", async () => {
      for (const body of [null, "## What\n\nA thing.", BODY.replace(/Yours[\s\S]*databases/, "None."), BODY.replace(/Yours[\s\S]*databases/, "1.")]) {
        const text = await asked(body, ownerOnly);
        expect(text).not.toContain("by hand");
        expect(text).toContain("That also accepts the task");
      }
    });

    it("a plan's or a drawing's PR finishes no task, so merging it accepts none", async () => {
      const text = await asked(BODY, { kind: "owner", code: "no-task", text: "it finishes no task" });
      expect(text).toContain("1. Merge #11, and the lane goes on\n");
      expect(text).not.toContain("accepts");
      expect(text).not.toContain("by hand");
    });
  });

  it("a reply on a PR's issue sends the session back, and the changed PR is asked about anew", async () => {
    const w: World = world([task(1)], [opens(() => w, 11, [ownerOnly]), said("pr", 11)]);
    let asked = 0;
    w.onAsk = (issue) => {
      if (!issue.title.includes("merge #11")) return;
      if (asked++ === 0) w.in(MIN, () => w.comment(issue, "Use the other library"));
      else w.in(MIN, () => w.merge(11));
    };
    await w.go();
    expect(asked).toBe(2);
    expect(w.runs).toHaveLength(2);
    expect(w.runs[1]!.prompt).toContain("> Use the other library");
  });

  it("a reply of `1` is answered with the link, once, and starts no session; a real reply after it still counts", async () => {
    const w: World = world([task(1)], [opens(() => w, 11, [ownerOnly]), said("pr", 11)]);
    w.onAsk = (i) => {
      if (!i.title.includes("merge #11")) return;
      if (w.runs.length > 1) return void w.in(HOUR, () => w.merge(11));
      w.in(HOUR, () => w.comment(i, "1"));
      w.in(3 * HOUR, () => {
        expect(w.runs).toHaveLength(1);
        expect(i.state).toBe("open");
        const answers = i.comments.filter((c) => /can't merge it/.test(c.body!));
        expect(answers).toHaveLength(1);
        expect(answers[0]!.body).toContain(`https://github.com/${REPO}/pull/11`);
        w.comment(i, "Rename the button");
      });
    };
    await w.go();
    expect(w.runs).toHaveLength(2);
    expect(w.runs[1]!.prompt).toContain("Rename the button");
    expect(w.runs[1]!.prompt).not.toMatch(/can't merge it/);
  });

  it("closing the issue after a `1` doesn't skip the task: the merge is on its way", async () => {
    const w: World = world([task(1)], [opens(() => w, 11, [ownerOnly])]);
    w.onAsk = (i) => {
      if (!i.title.includes("merge #11")) return;
      w.in(HOUR, () => (w.comment(i, "1"), (i.state = "closed")));
      w.in(5 * HOUR, () => w.merge(11));
    };
    await w.go();
    expect(w.state.skipped).toEqual([]);
    expect(w.state.finished.map((f) => f.id)).toEqual(["TASK-1"]);
  });

  it("text that looks private stays on the PC", async () => {
    const w: World = world([task(1)], [said("question", null, "Is postgresql://u:p@h/db right?")]);
    w.onAsk = (issue) => w.in(MIN, () => (issue.state = "closed"));
    await w.go();
    expect(w.asks()[0]!.body).not.toContain("postgresql");
    expect(w.asks()[0]!.body).toContain("a connection string");
    expect(w.kept[0]).toContain("postgresql://u:p@h/db");
  });
});

describe("a PR on its way to the merge", () => {
  it("a red check goes back to the session that wrote it, after CI has finished", async () => {
    const w: World = world([task(1)], [opens(() => w, 11, [wait("pending")], [wait("red", "failed: tests"), wait("threads", "1 review thread is open")], []), said("pr", 11)]);
    await w.go();
    expect(w.runs).toHaveLength(2);
    expect(w.runs[1]).toMatchObject({ resume: true, session: w.runs[0]!.session });
    expect(w.runs[1]!.prompt).toMatch(/failed: tests[\s\S]*1 review thread is open/);
    expect(w.state.finished).toHaveLength(1);
  });

  it("gives up after its rounds of fixes, and asks", async () => {
    const w: World = world([task(1)], [opens(() => w, 11, [wait("red", "failed: tests")]), ...Array.from({ length: MAX_FIXES }, () => said("pr", 11))]);
    w.onAsk = (issue) => w.in(MIN, () => (issue.state = "closed"));
    await w.go();
    expect(w.runs).toHaveLength(MAX_FIXES + 1);
    expect(w.asks()[0]!.title).toBe("6.1 Work is stuck");
    expect(w.asks()[0]!.body).toContain("failed: tests");
  });

  it("asks for a stale review again by putting the label back on", async () => {
    const w: World = world([task(1)], [(_, held) => {
      w.pr(11, held);
      w.prs.get(11)!.labels.push("review:again");
      w.gate.set(11, [[wait("review-stale")], [wait("review-running")], []]);
      return said("pr", 11);
    }]);
    await w.go();
    expect(w.prs.get(11)!.labels).toEqual(["review:again"]);
    expect(w.said.filter((s) => s.startsWith("Asked for Claude's review"))).toHaveLength(1);
    expect(w.runs).toHaveLength(1);
  });

  it("rebases without a session when it is clean, and with one when it isn't", async () => {
    const clean: World = world([task(1)], [opens(() => clean, 11, [wait("drift")], [])]);
    await clean.go();
    expect([clean.rebased, clean.runs.length]).toEqual([1, 1]);
    const hard: World = world([task(1)], [opens(() => hard, 11, [wait("drift", "it needs main first: behind 6")], []), said("pr", 11)]);
    hard.canRebase = false;
    await hard.go();
    expect(hard.runs[1]!.prompt).toContain("behind 6");
  });

  it("waits out Vercel's daily limit: no session, no push, and the Lanes issue says so", async () => {
    const w: World = world([task(1)], [opens(() => w, 11, [wait("preview-limit", "Vercel has reached its daily limit of deployments")])]);
    let note = "";
    w.in(5 * HOUR, () => (note = w.note()));
    w.in(6 * HOUR, () => w.gate.set(11, [[]]));
    await w.go();
    expect(w.runs).toHaveLength(1);
    expect(note).toContain("Waiting for Vercel's daily limit");
    expect(w.asks().map((i) => i.title)).toEqual(["Lane music has ended"]);
    expect(w.state.finished).toHaveLength(1);
  });

  it("says once when a PR that may merge doesn't", async () => {
    const w: World = world([task(1)], [opens(() => w, 11)]);
    w.io.judge = () => ({ merge: true, reasons: [] });
    w.in(6 * HOUR, () => w.merge(11));
    await w.go();
    expect(w.asks().filter((i) => i.title.includes("hasn't merged"))).toHaveLength(1);
  });

  it.each([
    ["nothing", () => {}],
    ["a reply that comes too late", (w: World, issue: Issue) => w.comment(issue, "Resolved it, go on")],
    ["the issue closed", (_: World, issue: Issue) => (issue.state = "closed")],
  ])("a PR that merges while its question waits is finished, not skipped or worked on: %s", async (_, then) => {
    const w: World = world([task(1), task(2, { dependsOn: ["TASK-1"] })], [opens(() => w, 11, [wait("threads", "1 review thread is open")]), said("question", null, "The review is wrong. Resolve it?"), opens(() => w, 12)]);
    w.onAsk = (issue) => {
      if (!issue.title.includes("question")) return;
      w.in(HOUR, () => {
        w.merge(11);
        then(w, issue);
      });
    };
    expect(await w.go()).toBe("every task in it is done");
    expect(w.state.finished.map((f) => f.pr)).toEqual([11, 12]);
    expect(w.state.skipped).toEqual([]);
    expect(w.left).toEqual(["task/6.1-work", "task/6.2-work"]);
    expect(w.asks()[0]!.state).toBe("closed");
  });

  it("a PR that merged while the lane was stopped in the middle of a fix isn't worked on", async () => {
    const w: World = world([task(1)], [opens(() => w, 11, [wait("red")]), () => { throw new Error("the PC went off"); }]);
    const run = w.io.runOnce;
    w.io.runOnce = async (held, how) => {
      if (w.runs.length === 1) w.merge(11);
      return run(held, how);
    };
    await w.go();
    expect(w.runs).toHaveLength(2);
    expect(w.state.finished.map((f) => f.pr)).toEqual([11]);
  });

  it("asks when the PR was closed, or the session names one that isn't there", async () => {
    const w: World = world([task(1), task(2)], [opens(() => w, 11, [wait("pending")]), said("pr", 999)]);
    w.in(HOUR, () => (w.prs.get(11)!.state = "closed"));
    w.onAsk = (issue) => w.in(MIN, () => (issue.state = "closed"));
    await w.go();
    expect(w.asks().map((i) => i.title)).toEqual(["6.1 Work lost its PR", "6.2 Work is stuck", "Lane music has ended"]);
  });
});

it("the record of a task that is let go says what it took, in counts", async () => {
  const w: World = world([task(1), task(2)], [
    { kind: "crash", why: "it crashed" }, opens(() => w, 11, [wait("threads"), wait("red")], [wait("threads")], []), said("pr", 11), said("question", 11, "Which?"), said("pr", 11), opens(() => w, 12, []),
  ]);
  w.onAsk = (i) => i.title.includes("has a question") && w.in(HOUR, () => w.comment(i, "A"));
  await w.go();
  expect(w.state.past!.map((p) => [p.id, p.pr, p.tally])).toEqual([["TASK-2", 12, {}], ["TASK-1", 11, { crashes: 1, red: 1, threads: 1, questions: 1 }]]);
  expect(w.state.past![1]!.to - w.state.past![1]!.from!).toBeGreaterThan(HOUR);
});

describe("what stops a lane, or holds it up", () => {
  it("the owner's stop, after the step it is in", async () => {
    const w: World = world([task(1), task(2)], [opens(() => w, 11)]);
    w.in(1, () => w.comment(w.issues[0]!, "stop"));
    expect(await w.go()).toBe("the owner commented `stop`");
    expect(w.status()!.state).toBe("stopped");
    expect(w.asks()).toEqual([]);
    expect(w.state.tasks["TASK-1"]).toMatchObject({ phase: "pr", pr: 11 });
  });

  it("the switch", async () => {
    const w = world([task(1)], []);
    w.mode = "off";
    expect(await w.go()).toBe("AUTO_MERGE is off");
    expect(w.runs).toEqual([]);
  });

  it("starts nothing while 8 wait for the owner's look, says so once, and goes on after", async () => {
    const w: World = world([task(1)], [(run, held) => {
      expect(w.now()).toBeGreaterThan(START + 3 * HOUR);
      w.pr(11, held);
      return said("pr", 11);
    }]);
    w.unreviewed = 8;
    w.in(3 * HOUR, () => void (w.unreviewed = 7));
    await w.go();
    expect(w.runs).toHaveLength(1);
    expect(w.asks().filter((i) => i.title.includes("wait for your look"))).toHaveLength(1);
  });

  it("leaves a level 4 task alone while another lane has one", async () => {
    const w = world([task(1, { merge: "4" })], []);
    w.level4 = true;
    expect(await w.go()).toBe("nothing left can start: TASK-1 waits for another lane's level 4 task");
  });

  it("holds one level 4 task at a time itself, too: a second waits while the first waits for the owner", async () => {
    const level4 = { merge: "4", planStatus: "approved" };
    const w: World = world([task(1, level4), task(2, level4), task(3)], [
      said("question", null, "Which?"), opens(() => w, 13), opens(() => w, 11), opens(() => w, 12),
    ]);
    w.onAsk = (issue) => {
      if (issue.title.includes("question")) w.in(3 * HOUR, () => w.comment(issue, "A"));
    };
    await w.go();
    expect(w.runs.map((r) => r.id)).toEqual(["TASK-1", "TASK-3", "TASK-1", "TASK-2"]);
  });
});

describe("a red main (D-298)", () => {
  const FIX = "fix/main-1";
  const red = (w: World, over: Partial<World> = {}) => Object.assign(w, { main: "failure" }, over);
  /** A session that opens the fix as PR `n`. Its merge starts main's CI, which comes to `then` as run `id`. */
  const fixes = (w: () => World, n: number, id = 2, then = "success", ...looks: Reason[][]): Say => (_, held) => {
    w().pr(n, held);
    w().gate.set(n, looks.length ? looks : [[]]);
    const merge = w().merge.bind(w());
    w().merge = (number, over) => {
      merge(number, over);
      if (number !== n) return;
      w().in(MIN, () => void (w().mainRun = { id, run_attempt: 1, status: "in_progress" }));
      w().in(20 * MIN, () => {
        w().mainRun = { id, run_attempt: 1, status: "completed" };
        w().main = then;
        w().again = then;
      });
    };
    return said("pr", n);
  };

  it("runs what failed once more first: a one-off costs no session and no word to the owner", async () => {
    const w: World = red(world([task(1)], [opens(() => w, 11)]), { again: "success" });
    await w.go();
    expect(w.reruns).toEqual([1]);
    expect(w.runs.map((r) => r.id)).toEqual(["TASK-1"]);
    expect(w.asks().map((i) => i.title)).toEqual(["Lane music has ended"]);
    expect(w.state.red).toBeNull();
  });

  it("fixes main in a session of its own before the next task, and counts it as no task", async () => {
    const w: World = red(world([task(1)], [fixes(() => w, 21), opens(() => w, 11)]));
    await w.go();
    expect(w.reruns).toEqual([1]);
    expect(w.runs.map((r) => [r.id, r.model])).toEqual([["main-fix-1", "opus"], ["TASK-1", "opus"]]);
    expect(w.runs[0]!.prompt).toContain("gh run view 1 --log-failed");
    expect(w.runs[0]!.prompt).toContain(FIX);
    expect(w.entered).toEqual([FIX, "task/6.1-work"]);
    expect(w.state.finished.map((f) => f.pr)).toEqual([11]);
    // Nothing for the owner to do.
    expect(w.asks().map((i) => i.title)).toEqual(["Lane music has ended"]);
  });

  it("does the same for a PR in hand that only main holds up, which stays as it is and merges after", async () => {
    const w: World = world([task(1)], [
      (_, held) => {
        w.pr(11, held);
        red(w);
        w.gate.set(11, [[wait("main", "main's newest finished CI run is failure")]]);
        return said("pr", 11);
      },
      fixes(() => w, 21),
    ]);
    w.onMain = () => w.gate.set(11, w.main === "success" ? [[]] : [[wait("main")]]);
    await w.go();
    expect(w.runs.map((r) => r.id)).toEqual(["TASK-1", "main-fix-1"]);
    expect(w.rebased).toBe(0);
    expect(w.prs.get(11)!.merged).toBe(true);
    expect(w.state.finished.map((f) => f.pr)).toEqual([11]);
  });

  it("tests a ready PR that passed every area on top of main first, since it may hold the fix", async () => {
    const w: World = world([task(1)], [(_, held) => {
      w.pr(11, held);
      red(w);
      w.full.add(11);
      return said("pr", 11);
    }]);
    // The gate lets it through once it holds main and passed there.
    w.gate.set(11, [[wait("main")]]);
    const rebase = w.io.rebase.bind(w.io);
    w.io.rebase = (held) => {
      w.gate.set(11, [[wait("pending")], [wait("pending")], []]);
      return rebase(held);
    };
    await w.go();
    expect(w.rebased).toBe(1);
    expect(w.runs.map((r) => r.id)).toEqual(["TASK-1"]);
    expect(w.prs.get(11)!.merged).toBe(true);
  });

  it("starts a fix after all when git can't bring that PR up to date", async () => {
    const w: World = world([task(1)], [(_, held) => {
      w.pr(11, held);
      red(w, { canRebase: false });
      w.full.add(11);
      return said("pr", 11);
    }, fixes(() => w, 21)]);
    w.onMain = () => w.gate.set(11, w.main === "success" ? [[]] : [[wait("main")]]);
    w.gate.set(11, [[wait("main")]]);
    await w.go();
    expect(w.runs.map((r) => r.id)).toEqual(["TASK-1", "main-fix-1"]);
  });

  it("brings its own fix up to date when main moved on, by itself or with a session", async () => {
    for (const canRebase of [true, false]) {
      const w: World = red(world([task(1)], [fixes(() => w, 21, 2, "success", [wait("main")], []), ...(canRebase ? [] : [said("pr", 21)]), opens(() => w, 11)]), { canRebase });
      w.full.add(21);
      await w.go();
      expect(w.rebased).toBe(canRebase ? 1 : 0);
      expect(w.runs.map((r) => r.id)).toEqual(["main-fix-1", ...(canRebase ? [] : ["main-fix-1"]), "TASK-1"]);
      if (!canRebase) expect(w.runs[1]!.prompt).toContain("it needs main first");
    }
  });

  it("tells the owner when nothing here can fix it, and then only waits", async () => {
    const w: World = red(world([task(1)], [said("nothing"), opens(() => w, 11)]));
    w.in(9 * HOUR, () => void (w.main = "success"));
    await w.go();
    expect(w.runs.map((r) => r.id)).toEqual(["main-fix-1", "TASK-1"]);
    expect(w.left).toContain(FIX);
    const told = w.asks().filter((i) => i.title.includes("main is red"));
    expect(told).toHaveLength(1);
    expect(told[0]!.body).toContain("nothing summary");
  });

  it("stops after two fixes in a row that didn't turn it green", async () => {
    const w: World = red(world([task(1)], [fixes(() => w, 21, 2, "failure"), fixes(() => w, 22, 3, "failure"), opens(() => w, 11)]));
    w.in(20 * HOUR, () => void (w.main = "success"));
    await w.go();
    expect(w.runs.map((r) => r.id)).toEqual(["main-fix-1", "main-fix-2", "TASK-1"]);
    expect(w.reruns).toEqual([1, 2, 3]);
    expect(w.asks().find((i) => i.title.includes("main is red"))!.body).toContain("after 2 fixes in a row");
  });

  it("counts from the last green main, also one it didn't look at", async () => {
    for (const greens of [[], [4]]) {
      const w: World = red(world([task(1)], []), { greens, mainRun: { id: 5, run_attempt: 2, status: "completed" } });
      w.state.red = { run: 3, fixes: 2, tried: true };
      expect(await w.lane().turn()).toBe(greens.length ? "again" : "wait");
      expect(Object.keys(w.state.tasks)).toEqual(greens.length ? ["main-fix-5"] : []);
    }
  });

  it("leaves it to a fix that is already open, from another lane or the owner", async () => {
    const w: World = red(world([task(1)], [opens(() => w, 11)]));
    w.pr(30, { id: "x", branch: "fix/main-9" });
    w.in(9 * HOUR, () => void (w.main = "success"));
    await w.go();
    expect(w.runs.map((r) => r.id)).toEqual(["TASK-1"]);
    expect(w.said.join("\n")).toContain("#30 is there to fix it");
  });

  it("leaves it to another running lane that is on it, before there is a PR to see, and takes over when that one ends", async () => {
    const w: World = red(world([task(1)], [fixes(() => w, 21), opens(() => w, 11)]), { mending: "books" });
    w.in(3 * HOUR, () => void (w.mending = null));
    const lane = w.lane();
    for (let i = 0; i < 60; i++) {
      expect(await lane.turn()).toBe("wait");
      await w.io.sleep(2 * MIN);
    }
    expect(w.said.join("\n")).toContain("the lane books is fixing it");
    expect(w.runs).toEqual([]);
    await lane.go();
    expect(w.runs.map((r) => r.id)).toEqual(["main-fix-1", "TASK-1"]);
  });

  it("asks for the merge of a fix only the owner can merge, hears a reply about it, and says nothing of a task", async () => {
    const w: World = world([task(1)], [
      (_, held) => {
        w.pr(11, held);
        red(w);
        w.gate.set(11, [[wait("main")]]);
        return said("pr", 11);
      },
      fixes(() => w, 21, 2, "success", [ownerOnly]),
      said("pr", 21),
    ]);
    w.onMain = () => w.gate.set(11, w.main === "success" ? [[]] : [[wait("main")]]);
    w.onAsk = (issue) => {
      if (!issue.title.includes("merge #21")) return;
      if (w.runs.length === 2) w.in(MIN, () => w.comment(issue, "Use the Eastern day"));
      else w.in(HOUR, () => w.merge(21));
    };
    await w.go();
    expect(w.runs.map((r) => r.id)).toEqual(["TASK-1", "main-fix-1", "main-fix-1"]);
    expect(w.runs[2]!.prompt).toContain("Use the Eastern day");
    const issue = w.asks().find((i) => i.title.includes("merge #21"))!;
    expect(issue.body).toContain("#21 is ready, and only you can merge it");
    expect(issue.body).not.toContain("accepts the task");
    expect(w.prs.get(11)!.merged).toBe(true);
  });

  it("goes on where it was after a restart: no second run, no second fix", async () => {
    const w: World = red(world([task(1)], [fixes(() => w, 21), opens(() => w, 11)]));
    const lane = w.lane();
    expect(await lane.turn()).toBe("wait");
    w.mainRun = { id: 1, run_attempt: 2, status: "completed" };
    const later: State = JSON.parse(w.saved.at(-1)!);
    await w.io.sleep(HOUR);
    expect(await w.lane(later).turn()).toBe("again");
    expect(w.reruns).toEqual([1]);
    expect(Object.keys(later.tasks)).toEqual(["main-fix-1"]);
    expect(await w.lane(JSON.parse(w.saved.at(-1)!)).turn()).toBe("again");
    expect(w.runs.map((r) => r.id)).toEqual(["main-fix-1"]);
  });
});

describe("when something breaks", () => {
  it("a crashed session goes on after a pause; the fourth in a row is a question", async () => {
    const crash: Ending = { kind: "crash", why: "the session failed (exit 1)" };
    const w: World = world([task(1), task(2)], [crash, opens(() => w, 11), crash, crash, crash, crash]);
    w.onAsk = (issue) => w.in(MIN, () => (issue.state = "closed"));
    await w.go();
    expect(w.runs[1]).toMatchObject({ resume: true, session: w.runs[0]!.session });
    expect(w.runs[1]!.prompt).toContain("You stopped before you finished TASK-1: the session failed (exit 1)");
    expect(w.asks()[0]!.title).toBe("6.2 Work is blocked");
    expect(w.asks()[0]!.body).toContain("failed four times in a row");
  });

  it("only crashes in a row count", async () => {
    const crash: Ending = { kind: "crash", why: "boom" };
    const w: World = world([task(1)], [crash, crash, crash, opens(() => w, 11, [wait("red")], []), crash, said("pr", 11)]);
    await w.go();
    expect(w.asks().map((i) => i.title)).toEqual(["Lane music has ended"]);
  });

  it("waits out a usage limit in the same session, and only a wait of over a day is news", async () => {
    for (const [hours, alerts] of [[4, 0], [60, 1]] as const) {
      const w: World = world([task(1)], [() => ({ kind: "limit", until: w.now() + hours * HOUR }), opens(() => w, 11)]);
      let note = "";
      w.in(2 * HOUR, () => (note = w.note()));
      await w.go();
      expect(note).toContain("Waiting for the usage limit to reset");
      expect(w.runs[1]).toMatchObject({ resume: true, session: w.runs[0]!.session });
      expect(w.now()).toBeGreaterThan(START + hours * HOUR);
      expect(w.asks().filter((i) => i.title.includes("usage limit"))).toHaveLength(alerts);
    }
  });

  it("keeps checking in while it waits, so that no alert goes out", async () => {
    const w: World = world([task(1)], [() => ({ kind: "limit", until: w.now() + 10 * HOUR }), opens(() => w, 11)]);
    const ages: number[] = [];
    for (let h = 1; h < 10; h++) w.in(h * HOUR, () => ages.push(w.now() - Date.parse(w.status()!.at)));
    await w.go();
    expect(ages).toHaveLength(9);
    expect(Math.max(...ages)).toBeLessThanOrEqual(21 * MIN);
  });

  it("a new session takes over from one that is gone, as what it was: a planner or a builder", async () => {
    const w: World = world([task(1, { model: "sonnet" })], [{ kind: "lost" }, said("planned"), { kind: "lost" }, opens(() => w, 11)]);
    await w.go();
    expect(w.runs[1]!.prompt).toContain("Write the plan for TASK-1");
    expect(w.runs[3]!.prompt).toContain("An earlier session started this task");
    expect(w.runs.map((r) => r.resume)).toEqual([false, false, false, false]);
    expect(new Set(w.runs.map((r) => r.session)).size).toBe(4);
  });

  it("GitHub being away is waited out, and told once when it lasts", async () => {
    const short: World = world([task(1)], [opens(() => short, 11)]);
    short.down = 5;
    await short.go();
    expect(short.asks().map((i) => i.title)).toEqual(["Lane music has ended"]);
    const long: World = world([task(1)], [opens(() => long, 11)]);
    long.down = 40;
    await long.go();
    expect(long.asks().filter((i) => i.title === "Lane music keeps failing")).toHaveLength(1);
  });

  it("the script stopped at any point goes on from what it saved, and does nothing twice", async () => {
    const scenario = () => {
      const w: World = world([task(1, { model: "sonnet" }), task(2)], [
        said("planned"), opens(() => w, 11, [wait("red")], []), said("question", null, "Which?"), opens(() => w, 12, [ownerOnly]), said("pr", 11),
      ]);
      w.onAsk = (issue) => {
        if (issue.title.includes("question")) w.in(HOUR, () => w.comment(issue, "A"));
        if (issue.title.includes("merge #12")) w.in(HOUR, () => w.merge(12, { status: "Review" }));
      };
      return w;
    };
    const whole = scenario();
    await whole.go();
    // The same, but a new script takes over from the saved file after each turn.
    const parts = scenario();
    let state = parts.state;
    for (let i = 0; ; i++) {
      expect(i).toBeLessThan(2000);
      const result = await parts.lane(state).turn();
      if (result === "wait") await parts.io.sleep(2 * MIN);
      else if (result !== "again") break;
      state = JSON.parse(parts.saved.at(-1)!) as State;
    }
    const story = (w: World) => ({ runs: w.runs.map((r) => [r.id, r.prompt.slice(0, 40), r.model, r.resume]), asks: w.asks().map((i) => i.title).filter((t) => !t.includes("ended")), left: w.left });
    expect(story(parts)).toEqual(story(whole));
    expect(whole.runs).toHaveLength(5);
  });

  it("a session is on disk before it starts, so a stop in its first minute loses nothing", async () => {
    let onDisk: Held | undefined;
    // The second task's: the lane's first check-in saves too, and would hide a missing save.
    const w: World = world([task(1), task(2)], [opens(() => w, 11), (_, held) => {
      onDisk = (JSON.parse(w.saved.at(-1)!) as State).tasks["TASK-2"];
      w.pr(12, held);
      return said("pr", 12);
    }]);
    await w.go();
    expect(onDisk).toMatchObject({ phase: "working", session: w.runs[1]!.session, begun: true });
  });

  it("a question that was asked just before the script stopped isn't asked again", async () => {
    const w = world([task(1)], []);
    const text = "Which?";
    w.issues.push({ number: 50, title: "t", body: askBody({ owner: OWNER, key: "music.TASK-1.k", text, reply: true }), state: "closed", user: { type: "Bot" }, labels: [ASK_LABEL], comments: [] });
    Object.assign(w.state.tasks, { "TASK-1": { ...task(1), taskModel: "opus", phase: "asking", ask: { key: "music.TASK-1.k", title: "t", text, issue: null } } });
    await w.go();
    expect(w.asks().map((i) => i.title)).toEqual(["t", "Lane music has ended"]);
  });

  it("a session that was running when the script stopped is resumed", async () => {
    const w: World = world([task(1)], [opens(() => w, 11)]);
    Object.assign(w.state.tasks, { "TASK-1": { ...task(1), taskModel: "opus", model: "opus", phase: "working", session: "old", begun: true, job: "work", doing: "Building.", fixes: 0, reviews: { count: 0, at: 0 } } });
    await w.go();
    expect(w.runs[0]).toMatchObject({ session: "old", resume: true });
    expect(w.runs[0]!.prompt).toContain("the lane script was restarted");
  });
});

describe("an upkeep job (docs/UPKEEP.md)", () => {
  const DAY = 24 * HOUR;
  const old = (job: string, days: number, over: object = { ended: "merged" }) => ({ job, at: START - days * DAY, sha: `sha-${days}`, lane: "music", ...over });
  const body = (...names: string[]) => issueBody({ repo: REPO, findings: names.map((name) => ({ kind: "export", name, where: ["src/lib/a.ts"], note: "" })) });
  /** The gate never passes a PR that finishes no task. The owner merges it when asked. */
  const noTask: Reason = { kind: "owner", code: "no-task", text: "it finishes no task" };
  const mergesWhenAsked = (w: World) => (w.onAsk = (i) => {
    const pr = Number(i.title.match(/merge #(\d+)/)?.[1]);
    if (pr) w.in(HOUR, () => w.merge(pr));
  });

  it("starts between two tasks when it is due, and the owner is asked to merge what comes of it", async () => {
    const w: World = world([task(1), task(2)], [opens(() => w, 11, []), opens(() => w, 12, [noTask]), opens(() => w, 13, [])]);
    Object.assign(w, { upkeep: "on", record: { runs: [old("docs", 20)] } });
    // It comes due while the first task runs, and waits for that one to merge.
    w.record!.runs[0]!.at = START - 30 * DAY + MIN;
    mergesWhenAsked(w);
    expect(await w.go()).toBe("every task in it is done");
    expect(w.runs.map((r) => r.id)).toEqual(["TASK-1", "upkeep-docs", "TASK-2"]);
    expect(w.runs[1]).toMatchObject({ model: "opus", resume: false });
    expect(w.runs[1]!.prompt).toContain("docs/STATUS.md");
    expect(w.entered[1]).toMatch(/^docs\/upkeep-check-2026-12-28$/);
    expect(w.asks().map((i) => i.title)).toContain("Upkeep: docs check: merge #12");
    expect(w.record!.runs.at(-1)).toMatchObject({ job: "docs", sha: "main-sha", lane: "music", pr: 12, ended: "merged" });
  });

  it("the lane goes on with its tasks while a job's PR waits for the owner, and starts no second one", async () => {
    const w: World = world([task(1), task(2)], [opens(() => w, 11, [noTask]), opens(() => w, 12, []), opens(() => w, 13, [])]);
    Object.assign(w, { upkeep: "on", record: { runs: [old("docs", 40)] } });
    w.onAsk = (i) => i.title.includes("merge #11") && w.in(5 * DAY, () => w.merge(11));
    await w.go();
    expect(w.runs.map((r) => r.id)).toEqual(["upkeep-docs", "TASK-1", "TASK-2"]);
  });

  it("does nothing by itself while UPKEEP is off, before the owner's first run, or with --one", async () => {
    for (const [upkeep, runs, one] of [["off", [old("docs", 40)], false], ["on", [], false], ["on", [old("docs", 40)], true]] as const) {
      const w: World = world([task(1)], [opens(() => w, 11)]);
      Object.assign(w, { upkeep, record: { runs: [...runs] } });
      await w.go(one);
      expect(w.runs.map((r) => r.id)).toEqual(["TASK-1"]);
      expect(w.record!.runs).toEqual(runs);
    }
  });

  it("started by hand, it goes first and needs no earlier run; alone, the lane ends after it", async () => {
    const w: World = world([task(1)], [said("nothing"), opens(() => w, 11)]);
    w.upkeep = "on";
    await w.go(false, "docs");
    expect(w.runs.map((r) => r.id)).toEqual(["upkeep-docs", "TASK-1"]);

    const alone: World = world([task(1)], [said("nothing")], UPKEEP_LANE);
    alone.upkeep = "on";
    expect(await alone.go(false, "docs")).toBe("no upkeep job is left to do");
    expect(alone.runs).toHaveLength(1);
    expect(alone.asks()).toEqual([]);
  });

  it("one that finds nothing opens no PR and no issue, and lets go of its branch", async () => {
    const w: World = world([], [said("nothing")]);
    Object.assign(w, { upkeep: "on", record: { runs: [old("docs", 40)] } });
    await w.go();
    expect(w.left).toEqual(["docs/upkeep-check-2026-12-28"]);
    expect(w.record!.runs.at(-1)).toMatchObject({ job: "docs", ended: "nothing" });
    expect(w.asks().map((i) => i.title)).toEqual(["Lane music has ended"]);
    expect(w.state.tasks).toEqual({});
  });

  it("a task can't end in nothing", async () => {
    const w: World = world([task(1)], [said("nothing")]);
    w.onAsk = (i) => void (i.state = "closed");
    await w.go();
    expect(w.asks()[0]!.title).toContain("has a question");
  });

  it("cleanup gets the entries of the issue's text, and one without work starts no session", async () => {
    const w: World = world([], [opens(() => w, 11, [noTask])]);
    Object.assign(w, { upkeep: "on", record: { runs: [old("cleanup", 15)] }, upkeepText: body("alpha") });
    mergesWhenAsked(w);
    await w.go();
    expect(w.runs[0]!.prompt).toContain("- `alpha` (export), in `src/lib/a.ts`");

    const idle: World = world([], []);
    Object.assign(idle, { upkeep: "on", record: { runs: [old("cleanup", 15)] } });
    await idle.go();
    expect(idle.runs).toEqual([]);
    expect(idle.record!.runs).toHaveLength(1);
  });

  it("a PR that deletes a test goes back; after the owner's reply it may, and the issue says which tests go", async () => {
    const gone: PrFile = { filename: "test/a.test.ts", status: "removed", deletions: 9, patch: "@@\n-it(\"x\", () => {});" };
    const w: World = world([], [
      (_, held) => {
        w.pr(11, held);
        w.prs.get(11)!.body = "**Tests to delete**\n\n- `test/a.test.ts`: covers alpha alone\n\n**Follow-ups**\n\nNone";
        w.gate.set(11, [[noTask]]);
        w.files.set(11, [gone]);
        return said("pr", 11);
      },
      () => (w.files.set(11, []), said("pr", 11)),
      () => (w.files.set(11, [gone]), said("pr", 11)),
    ]);
    Object.assign(w, { upkeep: "on", record: { runs: [old("cleanup", 15)] }, upkeepText: body("alpha") });
    w.onAsk = (i) => {
      if (!i.title.includes("merge #11")) return;
      if (w.asks().filter((a) => a.title === i.title).length === 1) w.in(HOUR, () => w.comment(i, "delete test/a.test.ts"));
      else w.in(HOUR, () => w.merge(11));
    };
    await w.go();
    expect(w.runs).toHaveLength(3);
    expect(w.runs[1]!.prompt).toContain("`test/a.test.ts`: it deletes a test");
    const [first, second] = w.asks().filter((a) => a.title.includes("merge #11"));
    expect(first!.body).toContain("covers alpha alone");
    expect(first!.body).not.toContain("It deletes tests in");
    expect(second!.body).toMatch(/It deletes tests in:\*\*\s+- `test\/a\.test\.ts`/);
  });

  it("closing its PR is a no: nobody asks why, and the lane goes on", async () => {
    const w: World = world([task(1)], [opens(() => w, 11, [noTask]), opens(() => w, 12, [])]);
    Object.assign(w, { upkeep: "on", record: { runs: [old("docs", 40)] } });
    w.onAsk = (i) => i.title.includes("merge #11") && w.in(HOUR, () => void (w.prs.get(11)!.state = "closed"));
    await w.go();
    expect(w.record!.runs.at(-1)).toMatchObject({ pr: 11, ended: "closed" });
    expect(w.asks().filter((i) => /lost its PR/.test(i.title))).toEqual([]);
    expect(w.asks().find((i) => i.title.includes("merge #11"))!.state).toBe("closed");
  });

  it("UPKEEP turned off lets go of a job in hand, keeps its work and starts no session", async () => {
    const w: World = world([], [(run, held) => (w.pr(11, held), w.gate.set(11, [[wait("red")]]), (w.upkeep = "off"), said("pr", 11))]);
    Object.assign(w, { upkeep: "on", record: { runs: [old("docs", 40)] } });
    await w.go();
    expect(w.runs).toHaveLength(1);
    expect(w.record!.runs.at(-1)).toMatchObject({ pr: 11, ended: "switched-off" });
    expect(w.prs.get(11)!.state).toBe("open");
    expect(w.left).toEqual([]);
    expect(w.setAside).toEqual(["docs/upkeep-check-2026-12-28"]);
  });

  it("starts nothing while main is red or too many merged PRs wait for a look", async () => {
    for (const over of [{ main: "failure" }, { unreviewed: 8 }]) {
      const w: World = world([], []);
      Object.assign(w, { upkeep: "on", record: { runs: [old("docs", 40)] } }, over);
      expect(await w.lane().turn()).toBe("wait");
      expect(w.record!.runs).toHaveLength(1);
    }
  });

  it("closing its question without a reply drops the job, and it may come again when it is due", async () => {
    const w: World = world([], [said("question", undefined)]);
    Object.assign(w, { upkeep: "on", record: { runs: [old("docs", 40)] } });
    w.onAsk = (i) => void (i.state = "closed");
    await w.go();
    expect(w.record!.runs.at(-1)).toMatchObject({ job: "docs", ended: "skipped" });
    expect(w.state.skipped).toEqual([]);
  });

  it("UPKEEP turned off while a job waits for the owner closes its issue: nobody reads a reply there any more", async () => {
    for (const session of [(w: () => World) => opens(w, 11, [noTask]), () => said("question", null, "Which one?")]) {
      const w: World = world([], [session(() => w)]);
      Object.assign(w, { upkeep: "on", record: { runs: [old("docs", 40)] } });
      w.onAsk = (i) => i.title.startsWith("Upkeep") && w.in(HOUR, () => void (w.upkeep = "off"));
      await w.go();
      expect(w.record!.runs.at(-1)).toMatchObject({ ended: "switched-off" });
      expect(w.asks().find((i) => i.title.startsWith("Upkeep"))!.state).toBe("closed");
    }
  });

  it("a private note stays on the PC, and the public issue says only that there is one", async () => {
    const w: World = world([], [() => ((w.note_ = "C:/state/note.md"), said("nothing"))]);
    Object.assign(w, { upkeep: "on", record: { runs: [old("docs", 40)] } });
    await w.go();
    const issue = w.asks().find((i) => i.title.includes("note"))!;
    expect(issue.body).not.toMatch(/note\.md|secur/i);
    expect(w.said.join("\n")).toContain("C:/state/note.md");
  });

  it("trouble with upkeep never stops the lane's tasks", async () => {
    const w: World = world([task(1)], [opens(() => w, 11)]);
    w.io.jobs.due = () => { throw new Error("HTTP 502"); };
    expect(await w.go()).toBe("every task in it is done");
  });

  it("a lane that was stopped goes on with its job, and starts it once though it is asked for again", async () => {
    const w: World = world([], [said("nothing")], UPKEEP_LANE);
    w.upkeep = "on";
    const [found] = w.io.jobs.look("docs");
    w.state.tasks["upkeep-docs"] = w.io.jobs.start(found!, UPKEEP_LANE);
    await w.go(false, "docs");
    expect(w.runs).toHaveLength(1);
    expect(w.record!.runs).toHaveLength(1);
    expect(w.entered[0]!.startsWith(JOBS.docs.prefix)).toBe(true);
  });

  it("the speed job goes back once to its PR when CI has finished, to put the times after in", async () => {
    const w: World = world([], [opens(() => w, 11, [wait("pending")], [noTask]), said("pr", 11)]);
    Object.assign(w, { upkeep: "on", record: { runs: [old("speed", 40)] } });
    mergesWhenAsked(w);
    await w.go();
    expect(w.runs.map((r) => r.id)).toEqual(["upkeep-speed", "upkeep-speed"]);
    expect(w.runs[0]!.prompt).toContain("THE NUMBERS");
    expect(w.runs[1]!.prompt).toContain("CI has finished on your PR #11");
    expect(w.runs[1]!.resume).toBe(true);
    expect(w.asks().filter((i) => i.title.includes("merge #11"))).toHaveLength(1);
    expect(w.record!.runs.at(-1)).toMatchObject({ job: "speed", ended: "merged" });
  });

  describe("the app speed job's page times", () => {
    const URL = "https://ledger-abc.vercel.app";
    const status = (id: number, state: string, target_url: string | null, login = "github-actions[bot]") => ({ id, context: PREVIEW_CONTEXT, state, target_url, creator: { login } });
    /** The job's PR waits for the owner, who replies `text`, then merges when asked again. */
    function app(text: string, sessions: Say[], login = OWNER) {
      const w: World = world([], [opens(() => w, 11, [noTask]), ...sessions]);
      Object.assign(w, { upkeep: "on", record: { runs: [old("app", 40)] }, statuses: [status(1, "success", null)], lighthouse: [{ id: 5, status: "completed", conclusion: "success" }] });
      w.onAsk = (i) => {
        if (!i.title.includes("merge #11")) return;
        const first = w.asks().filter((a) => a.title === i.title).length === 1;
        if (first) w.in(HOUR, () => w.comment(i, text, login));
        w.in(first && login === OWNER ? 20 * HOUR : 5 * HOUR, () => w.merge(11));
      };
      // GitHub and Vercel as they go when all is well.
      w.onStart = (workflow, inputs) => {
        if (workflow === "preview.yml" && inputs.build) {
          w.in(2 * MIN, () => w.statuses.unshift(status(2, "pending", URL)));
          w.in(7 * MIN, () => w.statuses.unshift(status(3, "success", URL)));
        } else if (workflow === "preview.yml") w.in(2 * MIN, () => w.statuses.unshift(status(9, "success", null)));
        else {
          w.in(MIN, () => w.lighthouse.unshift({ id: 6, status: "in_progress", conclusion: null }));
          w.in(12 * MIN, () => Object.assign(w.lighthouse[0]!, { status: "completed", conclusion: "success" }));
        }
      };
      return w;
    }
    const titles = (w: World) => w.asks().filter((i) => i.title.includes("merge #11"));

    it("one `measure` is one preview and one Lighthouse run of it, and the session gets the run", async () => {
      const w = app("measure", [said("pr", 11)]);
      await w.go();
      expect(w.started).toEqual([
        { workflow: "preview.yml", ref: "main", inputs: { pr: "11", build: "true" } },
        { workflow: "lighthouse.yml", ref: "main", inputs: { url: URL } },
      ]);
      expect(w.runs).toHaveLength(2);
      expect(w.runs[1]!.prompt).toContain("gh run download 6 -n lighthouse-metrics");
      // The report comes back to the owner, who may ask again.
      expect(titles(w)).toHaveLength(2);
      for (const i of titles(w)) expect(i.body).toContain("Reply `measure`");
      expect(titles(w)[0]!.state).toBe("closed");
    });

    it("nothing starts without the owner's word, or for another job", async () => {
      const stranger = app("measure", [], "stranger");
      await stranger.go();
      expect(stranger.started).toEqual([]);
      const other = app("measure", [said("pr", 11)]);
      Object.assign(other, { record: { runs: [old("docs", 40)] } });
      await other.go();
      expect(other.started).toEqual([]);
      expect(titles(other)[0]!.body).not.toContain("measure");
    });

    it("what else the owner wrote goes to the session with the numbers", async () => {
      const w = app("measure", [said("pr", 11)]);
      const ask = w.onAsk;
      w.onAsk = (i) => (ask(i), titles(w).length === 1 && w.in(HOUR, () => w.comment(i, "Leave out TASK-900")));
      await w.go();
      expect(w.runs[1]!.prompt).toContain("gh run download 6");
      expect(w.runs[1]!.prompt).toContain("Leave out TASK-900");
    });

    it("a lane stopped at any point goes on, and never starts a second run", async () => {
      const w = app("measure", [said("pr", 11)]);
      const lane = () => w.lane(JSON.parse(w.saved.at(-1) ?? JSON.stringify(w.state)));
      for (let i = 0; i < 1000 && !w.record!.runs[1]?.ended; i++) {
        const did = await lane().turn();
        if (did === "wait") await w.io.sleep(2 * MIN);
      }
      expect(w.record!.runs.at(-1)).toMatchObject({ ended: "merged" });
      expect(w.started.map((s) => s.workflow)).toEqual(["preview.yml", "lighthouse.yml"]);
    });

    it.each<[string, (w: World) => void, RegExp]>([
      ["its preview fails", (w) => w.in(3 * MIN, () => w.statuses.unshift(status(3, "failure", URL))), /couldn't be built/],
      ["Vercel has no room", (w) => w.in(3 * MIN, () => w.statuses.unshift(status(3, "pending", null))), /no room for another preview today/],
    ])("%s: the PR gets its green status back, no Lighthouse run starts, and the owner hears why", async (_, goes, why) => {
      const w = app("measure", []);
      const start = w.onStart;
      w.onStart = (workflow, inputs) => (inputs.build ? goes(w) : start(workflow, inputs));
      await w.go();
      expect(w.started.map((s) => [s.workflow, s.inputs.build])).toEqual([["preview.yml", "true"], ["preview.yml", undefined]]);
      expect(w.runs).toHaveLength(1);
      expect(titles(w)[1]!.body).toMatch(why);
    });

    it("measures no address but a preview of Vercel's that the workflow posted", async () => {
      for (const bad of [status(3, "success", URL, "someone"), status(3, "success", "https://example.com")]) {
        const w = app("measure", []);
        w.onStart = (_, inputs) => inputs.build && w.in(MIN, () => w.statuses.unshift(bad));
        await w.go();
        expect(w.started.filter((s) => s.workflow === "lighthouse.yml")).toEqual([]);
        expect(titles(w)[1]!.body).toContain("The page times weren't measured");
      }
    });

    it("a run that never ends is given up, and one that ends red still has its numbers read", async () => {
      const stuck = app("measure", []);
      const start = stuck.onStart;
      stuck.onStart = (workflow, inputs) => workflow === "preview.yml" && start(workflow, inputs);
      await stuck.go();
      expect(titles(stuck)[1]!.body).toContain("more than 90 minutes");

      const red = app("measure", [said("pr", 11)]);
      const go = red.onStart;
      red.onStart = (workflow, inputs) => (workflow === "lighthouse.yml" ? red.in(MIN, () => red.lighthouse.unshift({ id: 6, status: "completed", conclusion: "failure" })) : go(workflow, inputs));
      await red.go();
      expect(red.runs[1]!.prompt).toContain("The run ended red");
    });
  });
});
