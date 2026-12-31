// What the lane script decides (D-287, docs/AUTO-MERGE.md § How a lane runs). Fixtures only: the flow that
// uses these is in lane-runner.test.ts, and what touches GitHub, git and Claude is scripts/lane.mjs.
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  CHAIN, HANG, LANE_DENY, LINGER, OUTCOMES, OUTCOME_SCHEMA, accountDir, asksToMeasure, backoff, brief, ending, fixPrompt, laneList, laneRules, newWatch, observe,
  overdue, ownerApprovesPlan, parseArgs, pausing, pickTask, picksMerge, planPrompt, prStep, readLaneTasks, replies, sessionEnv, sessionSettings, sharesSession,
  stopAsked, workPrompt, type LaneTask, type Reason,
} from "../scripts/lib/lane.mjs";
import { marker } from "../scripts/lib/lane-issues.mjs";

const MIN = 60_000;
const OWNER = "jtillmanio";
const file = (id: number, over: Record<string, string> = {}, slug = "some-work") => {
  const fm: Record<string, string> = { id: `TASK-${id}`, title: `"6.${id} Some work"`, status: "Ready", depends_on: "[]", model: "sonnet", lane: "music", merge: "2", plan_status: "none", ...over };
  return { name: `TASK-${id}-${slug}.md`, text: `---\n${Object.entries(fm).map(([k, v]) => `${k}: ${v}`).join("\n")}\n---\n# Body\nstatus: Done\n` };
};
const tasks = (...files: { name: string; text: string }[]) => readLaneTasks(files);
const none = new Set<string>();

describe("the lane's tasks", () => {
  it("reads what a lane needs from the front matter, in number order", () => {
    const [first, second] = tasks(file(431, { depends_on: "[TASK-9, TASK-430]" }), file(9));
    expect(first!.id).toBe("TASK-9");
    expect(second).toMatchObject({ id: "TASK-431", title: "6.431 Some work", status: "Ready", lane: "music", merge: "2", dependsOn: ["TASK-9", "TASK-430"], branch: "task/6.431-some-work" });
  });

  it("a task with no roadmap ID, level or model: its own number, the owner merges, sonnet", () => {
    expect(tasks(file(7, { title: "Tidy", merge: "", model: "" }))[0]).toMatchObject({ branch: "task/task-7-some-work", merge: "owner", model: "sonnet" });
  });

  it("takes the first Ready one of its own lane whose dependencies are all Done", () => {
    const all = tasks(
      file(1, { status: "Done" }), file(2, { lane: "books" }), file(3, { status: "Draft" }), file(4, { depends_on: "[TASK-3]" }),
      file(5, { depends_on: "[TASK-1, TASK-99]" }), file(6, { depends_on: "[TASK-1]" }), file(7),
    );
    expect(pickTask(all, "music", none, false)?.id).toBe("TASK-6");
    expect(pickTask(all, "music", new Set(["TASK-6"]), false)?.id).toBe("TASK-7");
    expect(pickTask(all, "music", new Set(["TASK-6", "TASK-7"]), false)).toBeNull();
    expect(laneList(all, "music").map((t) => [t.id, t.waitsFor])).toEqual([["TASK-3", []], ["TASK-4", ["TASK-3"]], ["TASK-5", ["TASK-99"]], ["TASK-6", []], ["TASK-7", []]]);
  });

  it("never holds a level 4 task while another lane does", () => {
    const all = tasks(file(1, { merge: "4" }), file(2));
    expect(pickTask(all, "music", none, false)?.id).toBe("TASK-1");
    expect(pickTask(all, "music", none, true)?.id).toBe("TASK-2");
  });

  it("the owner approves the plan of level 4 and of what only they merge, once", () => {
    const plan = (merge: string, planStatus = "none") => ownerApprovesPlan({ merge, planStatus });
    expect(["1", "2", "3"].some((m) => plan(m))).toBe(false);
    expect(plan("4") && plan("owner") && plan("4", "checked")).toBe(true);
    expect(plan("4", "approved")).toBe(false);
  });

  it("shares a session only with the task it builds on, on the same model, three at most", () => {
    const task = { dependsOn: ["TASK-1"], model: "opus" };
    const last = { id: "TASK-1", model: "opus", count: CHAIN - 1 };
    expect(sharesSession(task, last)).toBe(true);
    expect(sharesSession(task, { ...last, count: CHAIN })).toBe(false);
    expect(sharesSession(task, { ...last, model: "sonnet" })).toBe(false);
    expect(sharesSession(task, { ...last, id: "TASK-2" })).toBe(false);
    expect(sharesSession(task, null)).toBe(false);
  });
});

describe("what a session is told", () => {
  const task = tasks(file(5))[0] as LaneTask;
  it("a plan for levels 1 to 3 is checked by another agent; the owner's is a PR to merge", () => {
    expect(planPrompt(task)).toContain("plan_status: checked");
    expect(planPrompt(task)).not.toContain("plan_status: approved");
    const owners = planPrompt({ ...task, merge: "4" });
    expect(owners).toContain("plan_status: approved");
    expect(owners).toContain("docs/plan-task-5");
    expect(owners).toContain('"owner-pr"');
  });
  it("builds through /implement-task, and hears each reason a PR can't merge", () => {
    expect(workPrompt(task)).toBe("/implement-task TASK-5 --unattended");
    const reasons: Reason[] = [{ kind: "wait", code: "red", text: "failed: tests" }, { kind: "wait", code: "threads", text: "2 review threads are open" }];
    expect(fixPrompt(task, 700, reasons, "docs/plan-task-5")).toMatch(/#700[\s\S]*- failed: tests\n- 2 review threads are open[\s\S]*`docs\/plan-task-5`/);
  });
  it("its rules name the lane, and forbid speaking as the owner", () => {
    expect(laneRules("music")).toContain('the lane "music"');
    expect(laneRules("music")).toContain("Never comment on, open, close or edit a GitHub issue");
    expect(laneRules("music")).toContain("Nobody can approve a command");
  });
  it("the result's schema asks for one of the outcomes the lane knows", () => {
    expect((OUTCOME_SCHEMA.properties.outcome as { enum: string[] }).enum).toEqual(OUTCOMES);
  });
});

describe("a session's events", () => {
  const T = 1_000_000_000_000;
  const done = (out: object, over: object = {}) => ({ type: "result", is_error: false, structured_output: out, ...over });
  const limited = { type: "rate_limit_event", rate_limit_info: { status: "rejected", resetsAt: T / 1000 + 3600, rateLimitType: "five_hour" } };
  const after = (...events: object[]) => events.reduce((w: ReturnType<typeof newWatch>, e) => observe(w, e as Record<string, unknown>, T), newWatch(T));

  it("a result in the asked form is the outcome; one that names no PR for a PR isn't", () => {
    expect(ending(after(done({ outcome: "pr", pr: 12, summary: "s" })), 0, "", T)).toEqual({ kind: "done", outcome: { outcome: "pr", pr: 12, summary: "s", question: null } });
    expect(ending(after(done({ outcome: "pr", summary: "s" })), 0, "", T).kind).toBe("crash");
    expect(ending(after(done({ outcome: "won", summary: "s" })), 0, "", T).kind).toBe("crash");
    expect(ending(after(done({ outcome: "planned", summary: "s" }, { is_error: true })), 1, "", T).kind).toBe("crash");
  });

  it("waiting for its own check is no outcome: what it says after counts, and one that ends there goes on", () => {
    const waits = done({ outcome: "waiting", summary: "s" });
    expect(ending(after(waits, { type: "assistant" }, done({ outcome: "pr", pr: 12, summary: "s" })), 0, "", T)).toMatchObject({ kind: "done", outcome: { pr: 12 } });
    expect(ending(after(waits), 0, "", T)).toEqual({ kind: "crash", why: "the session ended while something it started still ran" });
    expect(ending(after(waits, limited), 1, "", T).kind).toBe("limit");
    expect(laneRules("music")).toContain('give the outcome "waiting"');
  });

  it("a limit gives the time it resets, from either event, until the session works again", () => {
    const retry = { type: "system", subtype: "api_retry", usage_limit: { resets_at: T / 1000 + 7200, rate_limit_type: "seven_day" } };
    expect(ending(after(limited), 1, "", T)).toEqual({ kind: "limit", until: T + 60 * MIN + MIN });
    expect(after(retry)).toMatchObject({ limitedUntil: T + 120 * MIN, limitName: "seven_day" });
    expect(after(limited, { type: "assistant" }).limitedUntil).toBeNull();
    expect(after(limited, { type: "assistant", error: "rate_limit" }).limitedUntil).not.toBeNull();
    expect(after({ type: "rate_limit_event", rate_limit_info: { status: "allowed", resetsAt: 5 } }).limitedUntil).toBeNull();
  });

  it("a limit that only the text names, a lost session, and a crash", () => {
    expect(ending(newWatch(T), 1, "You've hit your session limit", T)).toEqual({ kind: "limit", until: T + 30 * MIN });
    expect(ending(newWatch(T), 1, "No conversation found with session ID: x", T)).toEqual({ kind: "lost" });
    expect(ending(newWatch(T), 3, "boom", T)).toEqual({ kind: "crash", why: "the session failed (exit 3)" });
    expect(ending(after({ type: "result", is_error: false, result: "bye" }), 0, "", T).kind).toBe("crash");
  });

  it("ends one that hangs or lingers, but not one that waits for a limit or works on after a first result", () => {
    expect(overdue(newWatch(T), T + HANG)).toBeNull();
    expect(overdue(newWatch(T), T + HANG + 1)).toBe("hangs");
    expect(overdue(after(limited), T + 60 * MIN + LINGER - 1)).toBeNull();
    const result = done({ outcome: "planned", summary: "s" });
    expect(overdue(after(result), T + LINGER + 1)).toBe("lingers");
    expect(overdue(after(result, { type: "assistant" }), T + LINGER + 1)).toBeNull();
  });

  it("gives one that waits for its own check until it would hang, and tells it which specs to leave to CI", () => {
    const waits = done({ outcome: "waiting", summary: "s" });
    expect(overdue(after(waits), T + HANG)).toBeNull();
    expect(overdue(after(waits), T + HANG + 1)).toBe("hangs");
    expect(overdue(after(waits, { type: "assistant" }, done({ outcome: "pr", pr: 12, summary: "s" })), T + LINGER + 1)).toBe("lingers");
    expect(laneRules("music")).toContain("Run only the browser specs the branch added or changed");
  });

  it("keeps what the session last wrote, not what its subagent wrote or a command", () => {
    const wrote = (text: string, over: object = {}) => ({ type: "assistant", message: { content: [{ type: "text", text }] }, ...over });
    const runs = { type: "assistant", message: { content: [{ type: "tool_use", name: "Bash", input: {} }] } };
    expect(newWatch(T).note).toBe("");
    expect(after(wrote("Planned."), wrote("Built."), runs, wrote("I read 3 files.", { parent_tool_use_id: "x" })).note).toBe("Built.");
    expect(laneRules("music")).toContain("write one short sentence in plain English on how the task stands");
  });

  it("pauses only while its last word is that its own check runs", () => {
    const waits = done({ outcome: "waiting", summary: "s" });
    expect(pausing(newWatch(T))).toBe(false);
    expect(pausing(after(waits))).toBe(true);
    expect(pausing(after(waits, { type: "assistant" }))).toBe(false);
    expect(pausing(after(done({ outcome: "planned", summary: "s" })))).toBe(false);
  });

  it("a note is one short plain line, cut at a sentence", () => {
    expect(brief("## Summary\n\n**Done:** the `page` is\nbuilt.\n\nMore below.")).toBe("Done: the page is built.");
    expect(brief("```\ncode\n```\nIt passes.")).toBe("It passes.");
    expect(brief(" \n ")).toBe("");
    const first = `${"It goes on ".repeat(10)}here.`;
    expect(brief(`${first} ${"And then more ".repeat(20)}`)).toBe(first);
    const cut = brief("word ".repeat(100));
    expect(cut).toMatch(/^(word )+word…$/);
    expect(cut.length).toBeLessThanOrEqual(201);
  });

  it("tries again after 1, 5 and 15 minutes, then asks", () => {
    expect([1, 2, 3, 4].map(backoff)).toEqual([MIN, 5 * MIN, 15 * MIN, null]);
  });
});

describe("the next step for a PR", () => {
  const T = 1_000_000_000_000;
  const step = (codes: string[], over: { age?: number; count?: number; asked?: number; text?: string } = {}) =>
    prStep({
      merge: codes.length === 0,
      reasons: codes.map((code) => ({ kind: code === "owner" ? "owner" : "wait", code, text: over.text ?? code })),
      since: T - (over.age ?? 60) * MIN,
      reviews: { count: over.count ?? 0, at: T - (over.asked ?? 0) * MIN },
      now: T,
    });

  it("waits while anything runs, whatever else is wrong", () => {
    expect(step(["pending", "red", "threads"]).do).toBe("wait");
    expect(step(["review-running", "threads"]).do).toBe("wait");
  });
  it("sends the session what it can fix, all at once, before anything the owner must do", () => {
    const s = step(["owner", "red", "threads", "drift", "review-stale"]);
    expect(s.do).toBe("fix");
    expect(s.reasons!.map((r) => r.code)).toEqual(["red", "threads", "drift"]);
    expect(step(["draft"]).do).toBe("fix");
  });
  it("rebases by itself when only main moved, and leaves a conflict or two migrations to a session", () => {
    expect(step(["drift"]).do).toBe("rebase");
    expect(step(["drift"], { text: "it needs main first: conflict in src/a.ts" }).do).toBe("fix");
    expect(step(["drift"], { text: "it needs main first: both added a migration" }).do).toBe("fix");
  });
  it("waits out Vercel's daily limit without a session, and does what needs no preview meanwhile", () => {
    expect(step(["preview-limit"], { age: 600 })).toMatchObject({ do: "wait", limit: true });
    // The owner can't merge it either.
    expect(step(["owner", "preview-limit"], { age: 600 })).toMatchObject({ do: "wait", limit: true });
    expect(step(["review-stale", "preview-limit"]).do).toBe("review");
    expect(step(["drift", "preview-limit"]).do).toBe("rebase");
    expect(step(["red", "preview-limit"])).toMatchObject({ do: "fix", reasons: [{ code: "red" }] });
  });
  it("gives CI 15 minutes to start, then says it is stuck", () => {
    expect(step(["missing"], { age: 5 }).do).toBe("wait");
    expect(step(["missing"], { age: 16 }).do).toBe("stuck");
  });
  it("asks for a review that is stale or failed at once, for a missing one after 15 minutes, then hourly, six times", () => {
    expect(step(["review-stale"], { age: 1 }).do).toBe("review");
    expect(step(["review-none"], { age: 5 }).do).toBe("wait");
    expect(step(["review-none"], { age: 16 }).do).toBe("review");
    expect(step(["review-failed"], { count: 1, asked: 59 }).do).toBe("wait");
    expect(step(["review-failed"], { count: 1, asked: 60 }).do).toBe("review");
    expect(step(["review-failed"], { count: 6, asked: 60 }).do).toBe("stuck");
  });
  it("then the owner, then main, then the unreviewed ones, then the gate", () => {
    expect(step(["owner", "main", "unreviewed"]).do).toBe("owner");
    expect(step(["main", "unreviewed"]).do).toBe("main-red");
    expect(step(["unreviewed"]).do).toBe("unreviewed");
    expect(step([], { age: 20 })).toMatchObject({ do: "wait", late: false });
    expect(step([], { age: 46 })).toMatchObject({ do: "wait", late: true });
    expect(step(["no-drift"]).do).toBe("stuck");
  });
});

describe("the owner's words", () => {
  const said = (body: string, login = OWNER, created_at = "2026-12-28T12:00:00Z") => ({ id: 1, body, created_at, user: { login, type: "User" } });
  const since = Date.parse("2026-12-28T11:00:00Z");

  it("only the owner's comments are a reply", () => {
    expect(replies([said("do 1", "stranger"), said(" 2 "), said("and tidy up")], OWNER)).toEqual(["2", "and tidy up"]);
    expect(replies([said("do 1", "stranger"), said("  ")], OWNER)).toEqual([]);
    // The lane writes with the owner's own `gh`.
    expect(replies([said(`Merge it there.\n\n${marker("answer", "TASK-1")}`), said("1")], OWNER)).toEqual(["1"]);
  });
  it("a reply that only picks the merge, and one that asks for the page times", () => {
    for (const text of ["1", " 1. ", "Option 1", "merge", "Merge it", "please merge #718", "Done!", "ok", "merged"]) expect(picksMerge(text), text).toBe(true);
    for (const text of ["2", "10", "1 but leave out TASK-900", "merge the two tables", "don't merge", "1. Rename it", "ok, and drop the second task"]) expect(picksMerge(text), text).toBe(false);
    for (const text of ["measure", "Measure it.", "3", "option 3", "measure again"]) expect(asksToMeasure(text), text).toBe(true);
    for (const text of ["don't measure", "measure the shelves page by hand", "1", "30"]) expect(asksToMeasure(text), text).toBe(false);
  });
  it.each([["stop", true], ["Stop.", true], ["stop music", true], ["stop all", true], ["stop books", false], ["don't stop", false], ["stop the music please", false]])("%s: %s", (body, stops) => {
    expect(stopAsked([said(body)], OWNER, "music", since)).toBe(stops);
  });
  it("a stop from someone else, from before the start, or in a lane's own comment doesn't count", () => {
    expect(stopAsked([said("stop", "stranger")], OWNER, "music", since)).toBe(false);
    expect(stopAsked([said("stop", OWNER, "2026-12-28T10:59:00Z")], OWNER, "music", since)).toBe(false);
    expect(stopAsked([said(`stop\n${marker("lane", "music running 2026-12-28T12:00:00Z")}`)], OWNER, "music", since)).toBe(false);
  });
});

describe("how a session is started", () => {
  it("keeps the account's permissions and adds the lane's, without its hooks", () => {
    const s = sessionSettings({ permissions: { allow: ["Bash(ls)"], deny: ["Bash(x)"] }, effortLevel: "high", hooks: { Stop: [] }, model: "opus" }, "guard.mjs");
    expect(s.permissions).toEqual({ allow: ["Bash(ls)"], deny: ["Bash(x)", ...LANE_DENY] });
    expect(s.effortLevel).toBe("high");
    // Its own check of every shell command is the one hook, and a command it can't check doesn't run.
    expect(s.hooks).toEqual({ PreToolUse: [{ matcher: "Bash|PowerShell|Monitor", hooks: [expect.objectContaining({ command: process.execPath, args: ["guard.mjs"], onFailure: "block" })] }] });
    expect(s).not.toHaveProperty("model");
    expect(sessionSettings({}, "guard.mjs").permissions.deny).toEqual(LANE_DENY);
  });
  it("can't merge, answer an issue, change a switch, start Release or start a lane, from either shell", () => {
    for (const c of ["gh pr merge *", "gh issue comment *", "gh issue close *", "gh variable set *", "gh workflow run release.yml*", "npm run lane*"]) expect(LANE_DENY).toEqual(expect.arrayContaining([`Bash(${c})`, `PowerShell(${c})`]));
  });
  it("runs on the subscription, never on an API key, and knows nothing of a session around it", () => {
    const env = sessionEnv({ PATH: "p", ANTHROPIC_API_KEY: "k", ANTHROPIC_AUTH_TOKEN: "t", CLAUDECODE: "1", CLAUDE_CODE_SSE_PORT: "1", CLAUDE_CONFIG_DIR: "old" }, { configDir: null, bash: null });
    expect(env.PATH).toBe("p");
    for (const k of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDECODE", "CLAUDE_CODE_SSE_PORT", "CLAUDE_CONFIG_DIR"]) expect(env).not.toHaveProperty(k);
    expect(env.ENABLE_CLAUDEAI_MCP_SERVERS).toBe("false");
    expect(sessionEnv({}, { configDir: "two", bash: "b" })).toMatchObject({ CLAUDE_CONFIG_DIR: "two", CLAUDE_CODE_GIT_BASH_PATH: "b" });
  });
  it("finds an account by the end of its folder's name", () => {
    const dirs = [".claude", ".claude-Pro-2", ".claude-Work", "docs"];
    expect(accountDir("", dirs)).toBeNull();
    expect(accountDir("1", dirs)).toBeNull();
    expect(accountDir("2", dirs)).toBe(".claude-Pro-2");
    expect(accountDir("work", dirs)).toBe(".claude-Work");
    expect(() => accountDir("3", dirs)).toThrow(/no account/);
    expect(() => accountDir("2", [...dirs, ".claude-Old-2"])).toThrow(/fits/);
  });
  it("reads its options, and refuses what it doesn't know", () => {
    expect(parseArgs([])).toEqual({ lane: null, account: "", dryRun: false, one: false, job: null, next: false, run: null });
    expect(parseArgs(["music", "--account", "2", "--one"])).toEqual({ lane: "music", account: "2", dryRun: false, one: true, job: null, next: false, run: null });
    expect(parseArgs(["music", "--job", "docs"])).toMatchObject({ lane: "music", job: "docs" });
    expect(parseArgs(["--job", "cleanup", "--dry-run"])).toMatchObject({ lane: null, job: "cleanup", dryRun: true });
    expect(parseArgs(["--job", "architecture"])).toMatchObject({ job: "architecture" });
    expect(() => parseArgs(["--job", "tidy"])).toThrow(/cleanup, docs/);
    expect(() => parseArgs(["--job"])).toThrow();
    expect(() => parseArgs(["music", "books"])).toThrow();
    expect(() => parseArgs(["--fast"])).toThrow();
    expect(() => parseArgs(["../x"])).toThrow();
  });
  it("--next takes its lanes from the list, so no lane, --one or --job goes with it", () => {
    expect(parseArgs(["--next", "--account", "2", "--dry-run"])).toMatchObject({ next: true, lane: null, account: "2", dryRun: true });
    for (const more of [["send"], ["--one"], ["--job", "docs"]]) expect(() => parseArgs(["--next", ...more]), more.join(" ")).toThrow(/docs\/AUTO-MERGE\.md/);
    // How the run starts a lane.
    const run = { started: 1, turns: [{ lane: "send", from: 2 }], order: ["send"] };
    expect(parseArgs(["send", "--run", JSON.stringify(run)])).toMatchObject({ lane: "send", run });
  });
  it("the script itself lists the lanes and refuses an unknown option", () => {
    const r = spawnSync(process.execPath, ["scripts/lane.mjs", "--fast"], { encoding: "utf8" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("unknown option --fast");
  });
});
