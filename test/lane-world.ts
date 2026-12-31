// The pretend GitHub, sessions and clock that a lane runs against in lane-runner.test.ts and
// lane-order.test.ts. The real ones are in scripts/lane.mjs.
import { expect } from "vitest";
import { ASK_LABEL, askBody, laneStatuses, type Comment } from "../scripts/lib/lane-issues.mjs";
import { newWatch, type Ending, type LaneTask, type Reason, type Watch } from "../scripts/lib/lane.mjs";
import { makeLane, newState, type Held, type Io, type State } from "../scripts/lib/lane-runner.mjs";
import { TITLE } from "../scripts/lib/upkeep-issue.mjs";
import { upkeepJobs, type Record as JobRecord } from "../scripts/lib/upkeep-jobs.mjs";
import type { PrFile } from "../scripts/lib/tests-taken.mjs";

export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const OWNER = "jtillmanio";
export const REPO = `${OWNER}/ledger`;
export const LANES = 1;
export const START = Date.parse("2026-12-28T15:00:00Z");

export type Issue = { number: number; title: string; body: string; state: string; user: { type: string }; labels: string[]; comments: Comment[]; pull_request?: { merged_at: string } };
export type Pr = { number: number; state: string; merged: boolean; head: { sha: string; ref: string; repo: { full_name: string } }; task: string; labels: string[]; body?: string | null };
/** `tick` lets the clock run while the session does, and tells the lane what is known of it then. */
export type Run = { id: string; prompt: string; model: string; resume: boolean; session: string; tick(watch: Partial<Watch>, ms?: number): void };
export type Say = Ending | ((run: Run, held: Held) => Ending);

export const task = (n: number, over: Partial<LaneTask> = {}): LaneTask => ({ id: `TASK-${n}`, title: `6.${n} Work`, status: "Ready", lane: "music", merge: "2", model: "opus", planStatus: "none", dependsOn: [], branch: `task/6.${n}-work`, ...over });
export const wait = (code: string, text = code): Reason => ({ kind: "wait", code, text });
export const ownerOnly: Reason = { kind: "owner", code: "owner", text: "package.json: dependencies" };
export const said = (outcome: string, pr: number | null = null, question: string | null = null): Ending => ({ kind: "done", outcome: { outcome, pr, summary: `${outcome} summary`, question } });

/** Everything outside the lane. `sessions` are what each started session comes to, in order. */
export function world(tasks: LaneTask[], sessions: Say[], lane = "music") {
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
export type World = ReturnType<typeof world>;

/** A session that opens PR `n` for its task, with the gate's answers in order. */
export const opens = (w: () => World, n: number, ...looks: Reason[][]): Say => (_, held) => {
  w().pr(n, held);
  if (looks.length) w().gate.set(n, looks);
  return said("pr", n);
};
