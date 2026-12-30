// What the lanes took, in numbers (D-295, docs/AUTO-MERGE.md § The lane script):
// the lane script takes them from each session's log as it ends, and deletes the
// log itself after 30 days. The lane review and the speed job get the digest.
// Numbers and task IDs only: what a session said or ran never leaves the log,
// since the digest reaches a public PR. Usage is a share, never an amount.
import { existsSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { median } from "./e2e-budget.mjs";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** How long a log is kept, and how far back the digest looks. */
export const KEEP = 30 * DAY;
const LOG = /^(.+)-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z\.jsonl$/;

/** The local checks a command can be, the widest first: one that runs several counts as the widest. */
const CHECKS = [
  ["everything", /\bnpm run (?:test:no-e2e|test:all)\b/],
  ["browser specs", /\b(?:playwright test|npm run test:e2e|scripts\/e2e\.mjs)\b/],
  ["some tests", /\b(?:vitest run|npm test|scripts\/test-files\.mjs)\b/],
  ["lint", /\bnpm run lint\b/],
  ["types", /\btsc --noEmit\b/],
];
/** Text a command only passes on isn't one it runs. */
const checkOf = (command) => CHECKS.find(([, pattern]) => pattern.test(command.replace(/"(?:\\.|[^"\\])*"|'[^']*'/g, '""')))?.[0] ?? null;

/** The numbers of one session's log. */
export function sessionNumbers(text) {
  const out = { session: null, from: null, to: null, usage: 0, compactions: 0, subagents: 0, refused: 0, checks: [] };
  const commands = new Map();
  for (const line of text.split("\n")) {
    let e;
    try {
      e = JSON.parse(line);
    } catch {
      continue; // Not an event, or cut off.
    }
    const at = Date.parse(e.timestamp ?? e.written_at);
    if (at) {
      out.from ??= at;
      out.to = at;
    }
    out.session ??= e.session_id ?? null;
    if (e.type === "result") out.usage = Math.max(out.usage, e.total_cost_usd ?? 0);
    if (e.type === "assistant") {
      for (const c of e.message?.content ?? []) {
        if (c.type !== "tool_use" || typeof c.input?.command !== "string") continue;
        const check = checkOf(c.input.command);
        if (check) commands.set(c.id, check);
      }
    }
    if (e.type !== "system") continue;
    if (e.subtype === "compact_boundary") out.compactions++;
    if (e.subtype === "permission_denied") out.refused++;
    if (e.subtype === "task_started" && e.task_type === "local_agent") out.subagents++;
    if (e.subtype === "task_notification" && e.status === "completed" && e.duration_ms && commands.has(e.tool_use_id)) out.checks.push([commands.get(e.tool_use_id), e.duration_ms]);
  }
  return out;
}

const numbersPath = (dir) => join(dir, "numbers.json");
const kept = (dir) => (existsSync(numbersPath(dir)) ? JSON.parse(readFileSync(numbersPath(dir), "utf8")) : {});

/** The numbers of every log in a lane's folder, by the log's name: the ones kept, and those of a log that has none yet. */
export function laneNumbers(dir) {
  const all = kept(dir);
  for (const name of existsSync(dir) ? readdirSync(dir) : []) {
    const m = name.match(LOG);
    if (m && !all[name]) all[name] = { id: m[1], ...sessionNumbers(readFileSync(join(dir, name), "utf8")) };
  }
  return all;
}

/** Keeps the numbers of a lane's logs, then deletes the logs older than KEEP. Only for a lane whose sessions have ended. */
export function tidyLogs(dir, now) {
  const all = laneNumbers(dir);
  writeFileSync(`${numbersPath(dir)}.tmp`, `${JSON.stringify(all)}\n`);
  renameSync(`${numbersPath(dir)}.tmp`, numbersPath(dir));
  for (const name of readdirSync(dir)) {
    const m = name.match(LOG);
    if (m && all[name] && now - Date.parse(`${m[2]}T${m[3]}:${m[4]}:${m[5]}.${m[6]}Z`) > KEEP) rmSync(join(dir, name));
  }
}

const share = (part, whole) => (whole ? `${Math.round((100 * part) / whole)}%` : "–");
const time = (ms) => (ms < 60 * MINUTE ? `${Math.round(ms / MINUTE)} min` : `${(ms / MINUTE / 60).toFixed(1)} h`);
const seconds = (ms) => (ms < 2 * MINUTE ? `${Math.round(ms / 1000)} s` : `${(ms / MINUTE).toFixed(1)} min`);
const row = (cells) => `| ${cells.join(" | ")} |`;

/**
 * The digest, as Markdown. `lanes`: `{ lane, numbers, past }`, the numbers by
 * log and the lane's own record of the tasks it let go (lane-runner.mjs).
 */
export function laneDigest(lanes, now) {
  const tasks = new Map();
  const checks = [];
  for (const { lane, numbers, past } of lanes) {
    // A session that went on in a second log counts its usage from its beginning.
    const before = new Map();
    for (const n of Object.values(numbers).filter((x) => x.from).sort((a, b) => a.from - b.from)) {
      const seen = before.get(n.session) ?? 0;
      const usage = n.usage >= seen ? n.usage - seen : n.usage;
      before.set(n.session, n.usage);
      checks.push(...n.checks.map(([check, ms]) => ({ check, ms, at: n.from })));
      if (now - n.from > KEEP) continue;
      const key = `${lane} ${n.id}`;
      const t = tasks.get(key) ?? { lane, id: n.id, usage: 0, time: 0, sessions: new Set(), compactions: 0, subagents: 0, refused: 0 };
      Object.assign(t, { usage: t.usage + usage, time: t.time + n.to - n.from, compactions: t.compactions + n.compactions, subagents: t.subagents + n.subagents, refused: t.refused + n.refused });
      t.sessions.add(n.session);
      tasks.set(key, t);
    }
    for (const p of past) {
      const t = tasks.get(`${lane} ${p.id}`);
      if (t && now - p.to <= KEEP) Object.assign(t, { pr: p.pr ?? t.pr, tally: Object.fromEntries(["red", "threads", "drift", "job", "questions", "crashes"].map((k) => [k, (t.tally?.[k] ?? 0) + (p.tally[k] ?? 0)])) });
    }
  }
  if (!tasks.size && !checks.length) return "";
  const whole = [...tasks.values()].reduce((sum, t) => sum + t.usage, 0);
  const counted = (t, what) => (t.tally ? String(t.tally[what]) : "–");
  const of = (check, from, to) => checks.filter((c) => c.check === check && now - c.at > from && now - c.at <= to).map((c) => c.ms);
  const shown = (list) => (list.length ? `${seconds(median(list))} (${list.length}×)` : "–");
  return [
    "Tasks of the last 30 days, the most used first. *Used* is the share of all these tasks' usage, *Worked* the time its sessions ran. `–`: not counted, since the task is still in hand or from before the lane kept count.",
    [
      row(["Lane", "Task", "PR", "Used", "Worked", "Sessions", "Rounds: CI", "review", "rebase", "job's rules", "Questions", "Failed", "Compacted", "Subagents", "Refused commands"]),
      row(Array(15).fill("---")),
      ...[...tasks.values()].sort((a, b) => b.usage - a.usage).map((t) => row([t.lane, t.id, t.pr ? `#${t.pr}` : "–", share(t.usage, whole), time(t.time), t.sessions.size, counted(t, "red"), counted(t, "threads"), counted(t, "drift"), counted(t, "job"), counted(t, "questions"), counted(t, "crashes"), t.compactions, t.subagents, t.refused])),
    ].join("\n"),
    "Checks on the PC: the median time, and how often it ran. A command that runs several counts as the widest.",
    [row(["Check", "Last 30 days", "The 30 before"]), row(Array(3).fill("---")), ...CHECKS.map(([name]) => row([name, shown(of(name, -1, KEEP)), shown(of(name, KEEP, 2 * KEEP))]))].join("\n"),
  ].join("\n\n");
}
