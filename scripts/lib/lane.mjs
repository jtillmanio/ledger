// What the lane script decides (D-287, docs/AUTO-MERGE.md § How a lane runs).
// Pure: scripts/lane.mjs feeds it task files, GitHub's answers and a session's
// events; test/lane.test.ts feeds it fixtures.
import { markerOf } from "./lane-issues.mjs";
import { frontMatter } from "./merge-gate.mjs";
import { JOBS } from "./upkeep-jobs.mjs";

const MINUTE = 60_000;
/** Chained tasks that may share one session before a new one starts. */
export const CHAIN = 3;
/** How often a task's PR may send its session back to work before the owner is asked. */
export const MAX_FIXES = 6;
/** A session that says nothing for this long, and isn't waiting for a usage limit, hangs. */
export const HANG = 90 * MINUTE;
/** A session that gave its last outcome and doesn't end: something it started still runs. One that said `waiting` has until HANG. */
export const LINGER = 30 * MINUTE;

const unquote = (v) => (v ?? "").replace(/^(["'])(.*)\1$/, "$2");

/** The tasks in these files (`{ name, text }`), with what a lane needs of each. */
export function readLaneTasks(files) {
  return files
    .map(({ name, text }) => {
      const fm = frontMatter(text);
      const id = fm.id || name.match(/^TASK-\d+/)?.[0];
      const title = unquote(fm.title);
      const git = title.match(/\d+\.\d+[a-z]?/)?.[0] ?? id;
      return {
        id,
        title,
        status: fm.status ?? "",
        lane: fm.lane ?? "",
        merge: fm.merge || "owner",
        model: fm.model || "sonnet",
        planStatus: fm.plan_status ?? "none",
        dependsOn: (fm.depends_on ?? "").match(/TASK-\d+/g) ?? [],
        branch: `task/${git.toLowerCase()}-${name.replace(/^TASK-\d+-?/, "").replace(/\.md$/, "")}`,
      };
    })
    .sort((a, b) => Number(a.id.slice(5)) - Number(b.id.slice(5)));
}

/** Whether the owner approves this task's plan before any code: level 4, and a task only the owner merges. */
export const ownerApprovesPlan = (task) => !/^[1-3]$/.test(task.merge) && task.planStatus !== "approved";

/**
 * The lane's next task: Ready, every dependency Done, not in `held` (parked,
 * skipped or in hand). `level4Busy`: another lane has a level 4 task in hand.
 */
export function pickTask(tasks, lane, held, level4Busy) {
  const done = new Set(tasks.filter((t) => t.status === "Done").map((t) => t.id));
  return tasks.find((t) => t.lane === lane && t.status === "Ready" && !held.has(t.id) && t.dependsOn.every((d) => done.has(d)) && !(t.merge === "4" && level4Busy)) ?? null;
}

/** The lane's tasks that aren't Done, each with what it waits for. */
export function laneList(tasks, lane) {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  return tasks
    .filter((t) => t.lane === lane && t.status !== "Done")
    .map((t) => ({ ...t, waitsFor: t.dependsOn.filter((d) => byId.get(d)?.status !== "Done") }));
}

/** Why none of these tasks (from laneList) can start now, when pickTask found none. */
export const cannotStart = (left, skipped) =>
  left.map((t) => `${t.id} ${skipped.includes(t.id) ? "was skipped" : t.waitsFor.length ? `waits for ${t.waitsFor.join(", ")}` : t.status === "Ready" ? "waits for another lane's level 4 task" : `is ${t.status}`}`).join("; ");

/** Whether a held task waits for the owner, so that the lane may take another one. */
export const isParked = (held) => held.phase === "asking" || (held.phase === "pr" && Boolean(held.ask?.issue));

/** Whether a lane ended because the owner stops everything, and not because it ran out of work. */
export const isStop = (why) => /^(the owner commented|AUTO_MERGE is)/.test(why);

/** Whether `task` goes on in the session that finished `last`: it builds on it, on the same model, and the chain isn't full. */
export const sharesSession = (task, last) => Boolean(last && task.dependsOn.includes(last.id) && task.model === last.model && last.count < CHAIN);

/**
 * How far a lane is, in a line. `parked`: its tasks that wait for the owner, in
 * the order it goes back to them, `{ id, issue, said }`: `said` is the owner's
 * answer, "skip" (closed without one), "merge" (still theirs to do) or null. `gone`: the ids it
 * won't take next (in hand, parked, skipped, merged by it).
 */
export function laneProgress({ tasks, lane, inHand, parked, merged, gone }) {
  const mine = tasks.filter((t) => t.lane === lane);
  const done = mine.filter((t) => t.status === "Done" || merged.has(t.id)).length;
  const next = laneList(tasks, lane).filter((t) => !gone.has(t.id)).map((t) => t.id);
  const more = next.length > 5 ? ` and ${next.length - 5} more` : "";
  // The task in hand goes first, then the first answered one.
  const first = parked.find((p) => p.said?.text)?.id;
  return [
    `${done} of ${mine.length} done`,
    ...parked.map((p) => (p.said === "skip" ? `${p.id} is skipped` : p.said?.text ? `${p.id} has your answer${p.id === first ? " and goes next" : ""}` : `${p.id} waits for you in #${p.issue}`)),
    ...(next.length ? [`${inHand || parked.length ? "then" : "next"} ${next.slice(0, 5).join(", ")}${more}`] : []),
  ].join(" · ");
}

/** The longest a note on the Lanes issue gets. */
const NOTE = 200;
/** What a session wrote, as one short plain line: its first paragraph, cut at a sentence when it is long. */
export function brief(text) {
  const paragraphs = text.replace(/```[\s\S]*?(?:```|$)/g, "").split(/\n\s*\n/).map((p) => p.replace(/^#+ .*$/gm, "").replace(/\*\*|`/g, "").replace(/\s+/g, " ").trim());
  const line = paragraphs.find(Boolean) ?? "";
  if (line.length <= NOTE) return line;
  const cut = line.slice(0, NOTE);
  const sentence = cut.match(/^.*[.!?](?= )/)?.[0] ?? "";
  return sentence.length > NOTE / 4 ? sentence : `${cut.replace(/\s+\S*$/, "")}…`;
}

// ---- What a session is told -------------------------------------------------

/** `waiting` isn't an end. A session has to give an outcome each time it pauses, also while its own check runs. */
export const OUTCOMES = ["planned", "pr", "owner-pr", "question", "blocked", "waiting", "nothing"];
export const OUTCOME_SCHEMA = {
  type: "object",
  properties: {
    outcome: { type: "string", enum: OUTCOMES, description: "planned: the checked plan is committed. pr: the task's PR is open and closed out. owner-pr: a PR only the owner can merge is open. question: one decision is the owner's. blocked: you can't go on. waiting: a command or subagent you started still runs, and you go on when it reports. nothing: only for an upkeep job, when nothing is worth a PR, and for a fix of main that no change here can make." },
    pr: { type: ["integer", "null"], description: "The PR's number, for pr and owner-pr" },
    summary: { type: "string", description: "One sentence for the owner's phone: what was done or what is needed" },
    question: { type: ["string", "null"], description: "For question, blocked and owner-pr, in Markdown: what is blocked and what it holds up, one question, numbered options, your recommendation, links. It is public: no secret, no personal detail" },
  },
  required: ["outcome", "summary"],
};

/** Added to the session's system prompt: the same for every task of a lane. */
export function laneRules(lane) {
  return `You were started by the lane script (scripts/lane.mjs) for the lane "${lane}", and nobody is at the keyboard. AUTO_MERGE is on. docs/AUTO-MERGE.md applies: read it before anything else. It wins over the skills and rules it names.

- The worktree is set up (npm ci, its own test database, copied files) and you are on the task's branch, or on the branch of the PR you are asked to fix. Don't make another worktree, and don't rename a branch.
- Never wait for the owner in the session. When a decision is theirs, commit what you have and end with the outcome "question".
- Don't wait for CI, the preview, Claude's PR review or the merge, and don't poll them. Once your last push is done, end. The lane script watches them and wakes you with what to fix.
- Nobody can approve a command: one that would ask is refused. Don't get it done another way. Do the rest, and if the task needs it, end with the outcome "blocked" and say what was refused.
- Change files with Edit and Write, never with an inline python, node or shell script: the guard can't tell the text you write from code that runs, and refuses it.
- When nothing is left to do until a command or subagent you started reports (the full local checks take about 10 minutes), give the outcome "waiting". It asks nobody anything and doesn't end the task: you are woken when it reports, and go on from there. Never give "blocked" or "question" for that. Waiting may take 90 minutes at most.
- At each new step (the plan is done, a part is built, checks start, something fails, the PR is open), write one short sentence in plain English on how the task stands, as a normal message: "The page is built; its tests come next." The owner follows the lane by these on a public page: no secret, no personal detail, no code. Not one for each command.
- Run only the browser specs the branch added or changed, and plan no others: CI runs the rest on the PR, and the lane wakes you if one fails.
- Before you end with any other outcome: every subagent has reported, every process you started in the background (a dev server too) is stopped, and everything is committed, so that \`git status --porcelain\` is empty.
- Never comment on, open, close or edit a GitHub issue, never change a repo variable, and never take off the labels \`hold\` or \`unreviewed\`. \`gh\` is the owner's account, so what you write reads as the owner's word.
- A PR's description has a **Judgment calls** part: what you decided that the owner might have decided otherwise, or "None".
- End with the structured output. Its text goes to a public GitHub issue.`;
}

export function planPrompt(task) {
  const gate = ownerApprovesPlan(task)
    ? `The owner approves this plan before any code. Commit it with \`plan_status: approved\` and \`planned_at_commit\` on a new branch \`docs/plan-${task.id.toLowerCase()}\` from origin/main that changes only this task file, push it, and open a PR whose description holds the plan in under 30 lines. Merging that PR is the owner's approval. End with the outcome "owner-pr".`
    : `Then give the plan to a subagent that didn't write it, as docs/AUTO-MERGE.md § How a lane runs says ("The plan"), and settle what it finds. Save it with \`plan_status: checked\` and \`planned_at_commit\`, commit the task file on this branch, don't push, and end with the outcome "planned".`;
  return `Write the plan for ${task.id} and no code. Follow .claude/skills/implement-task/SKILL.md, Phase 0 (leave \`status\` as it is) and Phase 1 steps 1 to 3, with .claude/project/implement-task.md. The plan must stand on its own: another session, on another model, builds from it without your notes. ${gate}`;
}

/** What the session that fixes a red `main` is told (D-298). `run` is main's failed CI run. */
export const fixMainPrompt = (run, branch) => `CI on \`main\` is red. While it is, no lane starts a task and most pull requests can't merge. Your job is to make it green. This is no task: there is no task file, no roadmap entry and nothing to tick.

1. Read what failed in run ${run.id}, on commit ${run.head_sha}: \`gh run view ${run.id} --log-failed\`. It failed twice, so it is no one-off. Compare with the last green run on \`main\`, and read what merged since. The cause may also be the day or the hour: a test that breaks on the last day of a month merged long ago.
2. Find the cause and prove it: make the failure happen here, and see it pass with your change. Say so when it can't be made to happen here.
3. Make the smallest change that removes the cause. If the code is wrong, fix the code, with a test that would have failed. If the test is wrong, fix it so that it checks the same thing on any day and on any machine.
4. Never take out, skip or loosen a test, raise a limit or a timeout, or add a retry to get past the failure. If only that would help, or a revert of someone's merged work would, end with the outcome "question".
5. Run /verify, then push the branch \`${branch}\` and open its PR, ready for review. Keep that branch's name: CI runs every browser test for it, and the merge gate knows by it that this PR fixes main. The PR says **What**, **Why** (the cause), **How it was verified**, **Judgment calls** and **Follow-ups**. End with the outcome "pr".

If no change in this repo can fix it (a service is down, a key has run out), or \`main\` already holds the fix, change nothing and end with the outcome "nothing", with the reason as the summary.`;

/** An upkeep job and a fix of main have no task file, so they bring their own prompt. */
export const workPrompt = (task) => task.prompt ?? `/implement-task ${task.id} --unattended`;

/** What a session that stopped half-way is told. */
export const resumePrompt = (task, why) => `You stopped before you finished ${task.id}: ${why}. Look at \`git status\`, the branch's commits and the task file, and go on from there. End with the structured output.`;

/** For a new session that takes over from one that can't be resumed. */
export const takeoverPrompt = (task) => `${workPrompt(task)}\n\nAn earlier session started this task on this branch and can't be resumed. Its commits, uncommitted files, plan and Review log are its notes: any change in this worktree is this task's. Go on from there instead of starting over.`;

export const answerPrompt = (task, issue, text) => `The owner answered about ${task.id}, in issue #${issue}:\n\n${text.replace(/^/gm, "> ")}\n\nGo on with it. If the answer changes the plan, change the plan first.`;

export function fixPrompt(task, pr, reasons, branch) {
  return `PR #${pr} for ${task.id} can't merge yet:\n\n${reasons.map((r) => `- ${r.text}`).join("\n")}\n\nFix each one on the PR's branch, \`${branch}\`, as .claude/project/implement-task.md and docs/AUTO-MERGE.md say: read a failed run with \`gh run view <id> --log-failed\`; answer and resolve a review thread only after fixing it, and end with "question" if you disagree with one; for "needs main first", rebase. Run the local checks the fix needs, push, add \`review:again\` if code changed, and end with the outcome "pr".`;
}

// ---- A session's events and result ------------------------------------------

/** What is known of a running session, from its stream of events. */
export const newWatch = (now) => ({ at: now, limitedUntil: null, limitName: null, result: null, resultAt: null, shells: null, note: "" });

export function observe(watch, event, now) {
  const next = { ...watch, at: now };
  const limited = (until, name) => ({ ...next, limitedUntil: until * 1000, limitName: name ?? null });
  if (event.type === "system" && event.subtype === "init") next.shells = (event.tools ?? []).filter((t) => t === "Bash" || t === "PowerShell");
  if (event.type === "system" && event.subtype === "api_retry" && event.usage_limit?.resets_at) return limited(event.usage_limit.resets_at, event.usage_limit.rate_limit_type);
  if (event.type === "rate_limit_event" && event.rate_limit_info?.status === "rejected" && event.rate_limit_info.resetsAt) return limited(event.rate_limit_info.resetsAt, event.rate_limit_info.rateLimitType);
  if (event.type === "assistant" && !event.error) {
    next.limitedUntil = null;
    // Working again: an earlier result was a pause for something in the background.
    next.resultAt = null;
    // What it last wrote about the task. A subagent's words are to the session, not to the owner.
    const text = event.parent_tool_use_id ? "" : (event.message?.content ?? []).filter((b) => b.type === "text").map((b) => b.text).join("\n\n");
    if (text.trim()) next.note = text;
  }
  if (event.type === "result") {
    next.result = event;
    next.resultAt = now;
  }
  return next;
}

/** Whether a session has paused until its own check or subagent reports. */
export const pausing = (watch) => Boolean(watch.resultAt) && watch.result?.structured_output?.outcome === "waiting";

/** Why a running session should be ended, or null. */
export function overdue(watch, now) {
  if (watch.limitedUntil && now < watch.limitedUntil + LINGER) return null;
  if (watch.resultAt && !pausing(watch) && now - watch.resultAt > LINGER) return "lingers";
  return now - watch.at > HANG ? "hangs" : null;
}

/** What an ended session came to: `done` with its outcome, `limit` until a time, `lost` (no such session) or `crash`. */
export function ending(watch, code, stderr, now) {
  const r = watch.result;
  const out = r?.structured_output;
  const waiting = out?.outcome === "waiting";
  if (r && !r.is_error && out && !waiting && OUTCOMES.includes(out.outcome)) {
    if (["pr", "owner-pr"].includes(out.outcome) && !Number.isInteger(out.pr)) return { kind: "crash", why: `the session said "${out.outcome}" and named no PR` };
    return { kind: "done", outcome: { pr: null, question: null, ...out } };
  }
  if (watch.limitedUntil) return { kind: "limit", until: Math.max(watch.limitedUntil, now) + MINUTE };
  const said = `${stderr}\n${r?.result ?? ""}\n${(r?.errors ?? []).join("\n")}`;
  if (/No conversation found/i.test(said)) return { kind: "lost" };
  if (/\b(usage|session|weekly|5-hour) limit\b/i.test(said)) return { kind: "limit", until: now + 30 * MINUTE };
  if (waiting) return { kind: "crash", why: "the session ended while something it started still ran" };
  if (r && !r.is_error) return { kind: "crash", why: "the session ended without saying how the task stands" };
  return { kind: "crash", why: `the session failed (exit ${code})` };
}

/** How long to wait before trying a failed session again, or null to ask the owner. */
export const backoff = (crashes) => [MINUTE, 5 * MINUTE, 15 * MINUTE][crashes - 1] ?? null;

// ---- A pull request ----------------------------------------------------------

/** `job`: an upkeep job's PR does something that job may not (upkeep-jobs.mjs). */
const FIX = new Set(["red", "threads", "drift", "draft", "job"]);
/** What a clean rebase can't settle: these need a session. */
const HARD_DRIFT = /conflict|migration/i;
/** How long GitHub may take to start the checks of a push, or a review. */
const GRACE = 15 * MINUTE;

/**
 * The next step for an open PR, from the gate's reasons (`{ kind, code, text }`).
 * `since`: when this head was first seen. `reviews`: `{ count, at }`, how often
 * a review was asked for on this head.
 */
export function prStep({ merge, reasons, since, reviews, now }) {
  const has = (code) => reasons.some((r) => r.code === code);
  const settled = now - since > GRACE;
  const fixes = reasons.filter((r) => FIX.has(r.code));
  if (has("pending") || has("review-running")) return { do: "wait", for: "CI and the review" };
  if (has("missing") && !fixes.length) return settled ? { do: "stuck", why: reasons.find((r) => r.code === "missing").text } : { do: "wait", for: "CI to start" };
  if (fixes.length) {
    const drift = fixes.every((r) => r.code === "drift");
    return drift && !HARD_DRIFT.test(fixes[0].text) ? { do: "rebase" } : { do: "fix", reasons: fixes };
  }
  if (["review-none", "review-stale", "review-failed"].some(has)) {
    if (has("review-none") && reviews.count === 0 && !settled) return { do: "wait", for: "Claude's review to start" };
    if (reviews.count >= 6) return { do: "stuck", why: "Claude's review failed six times" };
    // A review fails when its account is out of usage: try again each hour.
    if (reviews.count > 0 && now - reviews.at < 60 * MINUTE) return { do: "wait", for: "Claude's review" };
    return { do: "review" };
  }
  if (has("preview-limit")) return { do: "wait", for: "Vercel's daily limit of deployments", limit: true };
  if (reasons.some((r) => r.kind === "owner")) return { do: "owner", reasons: reasons.filter((r) => r.kind === "owner") };
  if (has("main")) return { do: "main-red", why: reasons.find((r) => r.code === "main").text };
  if (has("unreviewed")) return { do: "unreviewed", why: reasons.find((r) => r.code === "unreviewed").text };
  if (merge) return { do: "wait", for: "the merge gate", late: now - since > 3 * GRACE };
  return { do: "stuck", why: reasons.map((r) => r.text).join("; ") };
}

// ---- The owner's words -------------------------------------------------------

const byOwner = (comments, owner) => comments.filter((c) => c.user?.login === owner);

/** The owner's replies on a needs-you issue. Nobody else's comment counts, and the lane's own answer, sent with the owner's `gh`, doesn't either. */
export const replies = (comments, owner) => byOwner(comments, owner).filter((c) => !markerOf(c.body, "answer")).map((c) => (c.body ?? "").trim()).filter(Boolean);

/** Whether a reply on "PR #N is ready" only picks its first choice, the merge. A reply can't merge, and no session is needed to say so. */
export const picksMerge = (text) => /^(?:(?:option )?1|(?:please )?merge(?: it| this)?(?: #?\d+)?|merged|done|yes|ok|okay)[.!)]*$/i.test(text.trim());

/** Whether a reply asks for the app speed job's page times. */
export const asksToMeasure = (text) => /^(?:(?:option )?3|(?:please )?measure(?: it| again)?)[.!)]*$/i.test(text.trim());

/**
 * The owner's answer on a held task's issue, from its comments: its text, "skip"
 * when they closed it without one, or null. "merge": on a PR's issue they only
 * picked the merge, which is theirs to do on GitHub.
 */
export function ownerSaid(held, comments, owner, isClosed) {
  const all = replies(comments, owner);
  const rest = held.phase === "pr" ? all.filter((text) => !picksMerge(text)) : all;
  if (rest.length) return { text: rest.join("\n\n"), all: rest };
  if (all.length) return "merge";
  return isClosed() ? "skip" : null;
}

/** The owner's `stop` comments on the Lanes issue: when, and which lane each names. Null is all of them. */
export function stopWords(comments, owner) {
  return byOwner(comments, owner).flatMap((c) => {
    if (markerOf(c.body, "lane")) return [];
    const words = (c.body ?? "").trim().toLowerCase().replace(/[.!]$/, "").split(/\s+/);
    if (words[0] !== "stop" || words.length > 2) return [];
    return [{ at: Date.parse(c.created_at), lane: !words[1] || words[1] === "all" ? null : words[1] }];
  });
}

/** Whether the owner asked this lane to stop, on the Lanes issue, after it started. */
export const stopAsked = (comments, owner, lane, since) => stopWords(comments, owner).some((s) => s.at > since && (!s.lane || s.lane === lane));

// ---- How a session is started ------------------------------------------------

/** What a lane session may not do, on top of the rules it already has: speak or decide as the owner. lane-guard.mjs reads every command and is the real check; these hold if it can't run. */
export const LANE_DENY = [
  ...["create", "comment", "close", "reopen", "edit", "delete", "lock", "unlock", "transfer"].map((c) => `gh issue ${c} *`), "gh variable set *", "gh variable delete *", "gh secret *", ...["create", "edit", "delete", "clone"].map((c) => `gh label ${c} *`), "gh pr merge *", "gh pr close *",
  "gh pr edit * --remove-label hold*", "gh pr edit * --remove-label unreviewed*",
  "gh workflow run lane-issues.yml*", "gh workflow run merge-gate.yml*", "gh workflow run lighthouse.yml*", "gh workflow run release.yml*", "npm run lane*", "node scripts/lane*",
  "npm run release:dry-run*", "node scripts/release-dry-run*",
].flatMap((c) => [`Bash(${c})`, `PowerShell(${c})`]);

/**
 * The settings a lane session runs with: the account's own, without its hooks,
 * model and looks. A user hook that rewrites a command makes auto mode refuse
 * it. The project's hooks come from the project and stay. `guard`: the path of
 * scripts/lane-guard.mjs, which checks each shell command first.
 */
export function sessionSettings(user, guard) {
  const kept = {};
  for (const key of ["permissions", "autoMode", "effortLevel", "modelSettings"]) if (user[key] !== undefined) kept[key] = user[key];
  const hook = { type: "command", command: process.execPath, args: [guard], timeout: 30, onFailure: "block" };
  return { ...kept, hooks: { PreToolUse: [{ matcher: "Bash|PowerShell|Monitor", hooks: [hook] }] }, permissions: { ...kept.permissions, deny: [...new Set([...(kept.permissions?.deny ?? []), ...LANE_DENY])] } };
}

/** The environment a lane session gets: its account, no API key (it would be billed), and no trace of a session around this script. */
export function sessionEnv(env, { configDir, bash }) {
  const out = {};
  for (const [k, v] of Object.entries(env)) {
    if (/^(ANTHROPIC_API_KEY|ANTHROPIC_AUTH_TOKEN|CLAUDECODE|CLAUDE_PID|CLAUDE_CONFIG_DIR)$|^CLAUDE_CODE_|^CLAUDE_AGENT_SDK/.test(k)) continue;
    out[k] = v;
  }
  return {
    ...out,
    ...(configDir ? { CLAUDE_CONFIG_DIR: configDir } : {}),
    ...(bash ? { CLAUDE_CODE_GIT_BASH_PATH: bash } : {}),
    ENABLE_CLAUDEAI_MCP_SERVERS: "false",
    // Wait out a usage limit inside the session, and look again every 15 minutes in case it lifts early.
    CLAUDE_CODE_RETRY_WATCHDOG: "1",
    CLAUDE_CODE_RETRY_WATCHDOG_USAGE_LIMIT_RECHECK_MS: String(15 * MINUTE),
    // A subagent may take longer than the 10 minutes a -p run waits. overdue() is the limit instead.
    CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS: "0",
  };
}

/** The folder of the account `name` among the home folder's `.claude*` ones: null for the default one. Throws when unclear. */
export function accountDir(name, dirs) {
  if (!name || name === "1") return null;
  const found = dirs.filter((d) => d.startsWith(".claude-") && d.toLowerCase().endsWith(name.toLowerCase()));
  if (found.length === 1) return found[0];
  throw new Error(found.length ? `--account ${name} fits ${found.join(" and ")}` : `no account "${name}": there is no folder .claude-…${name} in your home folder`);
}

export function parseArgs(argv) {
  const opts = { lane: null, account: "", dryRun: false, one: false, job: null, next: false, run: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--account") opts.account = argv[++i] ?? "";
    else if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--one") opts.one = true;
    else if (a === "--next") opts.next = true;
    // Not for the owner: how `--next` starts a lane (lane-order.mjs).
    else if (a === "--run") opts.run = JSON.parse(argv[++i] ?? "null");
    else if (a === "--job") {
      opts.job = argv[++i] ?? "";
      if (!Object.hasOwn(JOBS, opts.job)) throw new Error(`"${opts.job}" is no upkeep job: ${Object.keys(JOBS).join(", ")}`);
    }
    else if (a.startsWith("-")) throw new Error(`unknown option ${a}`);
    else if (opts.lane) throw new Error(`one lane at a time: ${opts.lane} or ${a}`);
    else opts.lane = a;
  }
  if (opts.lane && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(opts.lane)) throw new Error(`"${opts.lane}" is no lane name`);
  if (opts.next && (opts.lane || opts.one || opts.job)) throw new Error("--next takes its lanes from the list in docs/AUTO-MERGE.md, so it goes with --account and --dry-run only");
  return opts;
}
