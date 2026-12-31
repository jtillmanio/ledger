// How lanes reach the owner through GitHub issues (D-287, docs/AUTO-MERGE.md
// § Asking the owner). Pure: scripts/lane-issues.mjs and the lane script feed it
// GitHub's answers, test/lane-issues.test.ts fixtures.
//
// Two kinds of issue:
//   needs-you   one question or alert each. The App opens it, so the owner is
//               notified: GitHub never notifies you about your own account, and
//               `gh` on the PC is the owner's.
//   lanes       one issue, "Lanes". Each lane keeps one comment there up to
//               date (an edit notifies nobody), the daily digest is a comment
//               from the App, and the owner stops the lanes by commenting there.

export const ASK_LABEL = "needs-you";
export const LANES_LABEL = "lanes";
export const LANES_TITLE = "Lanes";
/** The owner's day, for the digest's hour and date. The app's dates use the same zone. */
export const ZONE = "America/New_York";
/** The digest goes out from this hour, for three hours: a merge in the afternoon waits for the next morning. */
export const DIGEST_HOUR = 8;
const DIGEST_UNTIL = DIGEST_HOUR + 3;
/** A lane that says it runs and hasn't checked in for this long has died. */
export const STALE_HOURS = 2;

const HOUR = 3_600_000;

/** An invisible line that lets a script find its own issue or comment again. */
export function marker(kind, value) {
  if (/--|[<>\n]/.test(value)) throw new Error(`a ${kind} marker can't hold "${value}"`);
  return `<!-- ${kind} ${value} -->`;
}
export function markerOf(body, kind) {
  return (body ?? "").match(new RegExp(`<!-- ${kind} (.*?) -->`))?.[1] ?? null;
}

const LEAKS = [
  ["a connection string", /\b(?:postgres(?:ql)?|mysql|redis|mongodb(?:\+srv)?):\/\//i],
  ["a database host", /\b[\w-]+(?:\.[\w-]+)*\.neon\.tech\b/i],
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY/],
  ["a GitHub token", /\b(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]{20,}/],
  ["a Claude key", /\bsk-ant-[\w-]{10,}/],
  ["a Neon key", /\bnapi_[a-z0-9]{20,}/i],
  ["an access key", /\bAKIA[A-Z0-9]{16}\b/],
  ["a signed token", /\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]+/],
  ["a secret's value", /\b[A-Z][A-Z0-9_]*(?:PASSWORD|PASSCODE|SECRET|TOKEN|KEY|DATABASE_URL)\s*=\s*["']?[^\s"'`<$]{4,}/],
  // Not a package's version: react@19.2.0.
  ["an email address", /\b[\w.+-]+@(?!\d+\.\d)[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}\b/],
  ["a path in a user's folder", /\b[A-Z]:[\\/]+Users[\\/]+\w/i],
];
/** What a text holds that must not go on a public page, by kind: never the value itself. */
export function leaks(text) {
  return LEAKS.filter(([, pattern]) => pattern.test(text)).map(([kind]) => kind);
}

/** Breaks `@name` so that GitHub notifies nobody: package names and code look like logins. */
export function quiet(text) {
  return text.replace(/(^|[^\w`/.])@(?=[A-Za-z0-9])/gm, "$1@\u200b");
}

/**
 * A needs-you issue's text. `reply: false` is an alert, which waits for
 * nothing. The mention is the owner's: it makes the phone ring.
 */
export function askBody({ owner, key, text, reply }) {
  return [
    `@${owner}`,
    quiet(text.trim()),
    reply
      ? "---\n**Reply here** with an option's number, or in your own words. Only your replies count. Close this without replying to skip the task."
      : "---\nNothing here waits for a reply. Close it when you've seen it.",
    marker("ask", key),
  ].join("\n\n");
}

const clock = (at, more = {}) => new Intl.DateTimeFormat("en-GB", { ...more, hour: "2-digit", minute: "2-digit", timeZone: ZONE }).format(new Date(at));
/** A session's words as plain text: they notify nobody, and an open tag in them hides nothing after it. */
const plain = (text) => quiet(text).replaceAll("<", "&lt;");

/**
 * One lane's comment on the Lanes issue. `state` is `running` until the lane
 * script ends, then `stopped`, or `waiting` when `--next` comes back to it;
 * `status` says what it does now. `steps` are the task's notes, `{ at, text }`,
 * oldest first: the last one is the latest. `next`: it was started by `--next`.
 */
export function statusBody({ lane, state, at, next = false, task = "", status = "", steps = [], progress = "" }) {
  const line = (name, text) => (text ? [`**${name}:** ${plain(text)}`] : []);
  const earlier = steps.slice(0, -1).reverse();
  return [
    marker("lane", JSON.stringify({ lane, state, at, ...(next && { next }) })),
    `### ${lane}: ${state}`,
    ...line("Now", task),
    ...line("Status", status),
    ...line("Latest", steps.at(-1)?.text),
    ...(earlier.length ? [`**Earlier steps:**\n${earlier.map((s) => `- ${clock(s.at)} ${plain(s.text)}`).join("\n")}`] : []),
    ...line("Lane", progress),
    `*Updated ${clock(at, { day: "numeric", month: "short" })}*`,
  ].join("\n\n");
}

/** Each lane's newest status among the Lanes issue's comments. Only the owner's account writes them. */
export function laneStatuses(comments, owner) {
  const newest = new Map();
  for (const c of comments) {
    if (c.user?.login !== owner) continue;
    const text = markerOf(c.body, "lane");
    if (!text) continue;
    let status;
    try {
      status = JSON.parse(text);
    } catch {
      continue;
    }
    if (typeof status.lane !== "string" || Number.isNaN(Date.parse(status.at))) continue;
    const held = newest.get(status.lane);
    if (!held || Date.parse(status.at) > Date.parse(held.at)) newest.set(status.lane, { lane: status.lane, state: status.state, at: status.at, id: c.id, ...(status.next === true && { next: true }) });
  }
  return [...newest.values()];
}

/** The lanes that say they run and have gone quiet. */
export function staleLanes(statuses, now) {
  return statuses.filter((s) => s.state === "running" && now - Date.parse(s.at) > STALE_HOURS * HOUR);
}

/** The alert for a quiet lane. Its key holds the last check-in, so each silence is told once. */
export function staleAsk({ lane, at, next = false }) {
  return {
    key: `quiet.${lane}.${Date.parse(at)}`,
    title: `Lane ${lane} has gone quiet`,
    text: `The **${lane}** lane last checked in more than ${STALE_HOURS} hours ago. The PC is off, restarted or offline, or the lane script crashed.\n\nIts work is safe in its worktree. When you're at the PC, start it again, with the same \`--account\` as before if you used one:\n\n\`\`\`\nnpm run lane -- ${next ? "--next" : lane}\n\`\`\``,
    reply: false,
  };
}

/** The owner's day and hour at `now`. */
export function localTime(now) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", timeZone: ZONE }).formatToParts(new Date(now)).map((p) => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

/**
 * The App's digests among the Lanes issue's comments, newest first. An
 * outsider's comment is not one. `at` is when its list was read, not when it was
 * posted: what merges between the two belongs to the next digest.
 */
export function digests(comments) {
  return comments
    .filter((c) => c.user?.type === "Bot" && markerOf(c.body, "digest"))
    .map((c) => {
      const [date, at] = markerOf(c.body, "digest").split(" ");
      return { date, at };
    })
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** Whether today's digest is still to be sent. GitHub starts schedules late, so the first run in the window sends it. */
export function digestDue(now, sent) {
  const { date, hour } = localTime(now);
  return hour >= DIGEST_HOUR && hour < DIGEST_UNTIL && !sent.some((d) => d.date === date);
}

/**
 * A running lane starts the digest's run itself, once each morning: GitHub's
 * timer can be hours late or skip most of a day. `state.digest` is the day it
 * last did. A start that fails is tried again on the next check-in.
 */
export function startDigest(state, now, start) {
  const { date } = localTime(now);
  if (!digestDue(now, [{ date: state.digest }])) return;
  try {
    start();
    state.digest = date;
  } catch {
    // The lane goes on: a digest isn't worth stopping for.
  }
}

/** A named part of a PR's description: under a `## Name` heading or a `**Name**` line, up to the next one. */
export function section(body, name) {
  const lines = (body ?? "").replaceAll("\r\n", "\n").split("\n");
  const title = (l) => l.match(/^#{2,4}\s+(.+?)\s*$/)?.[1] ?? l.match(/^\*\*(.+?)\*\*:?\s*$/)?.[1] ?? null;
  const start = lines.findIndex((l) => title(l)?.replace(/:$/, "").toLowerCase() === name.toLowerCase());
  if (start === -1) return "";
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => title(l) !== null || /^---\s*$/.test(l) || l.startsWith("🤖"));
  const text = rest.slice(0, end === -1 ? undefined : end).join("\n").trim();
  return /^(none|nothing|n\/a)\.?$/i.test(text) ? "" : text;
}

const LONGEST = 700;
const short = (text) => (text.length > LONGEST ? `${text.slice(0, LONGEST).trimEnd()}… (the rest is on the PR)` : text);

/**
 * The daily comment, or null when there is nothing to say: nothing merged since
 * the last one, no question is open and the lanes aren't stopped at the limit.
 */
export function digest({ owner, date, at, merged, unreviewed, limit, asks }) {
  if (merged.length === 0 && asks.length === 0 && unreviewed < limit) return null;
  const out = [`@${owner}`, `## ${date}`];
  if (asks.length) out.push(`**Waiting for you**\n${asks.map((a) => `- #${a.number} ${quiet(a.title)}`).join("\n")}`);
  out.push(merged.length ? `**Merged themselves: ${merged.length}**` : "Nothing merged itself.");
  for (const pr of merged) {
    const parts = [`### #${pr.number} ${quiet(pr.title)}`];
    for (const name of ["Judgment calls", "Follow-ups"]) {
      const text = section(pr.body, name);
      if (text) parts.push(`**${name}**\n\n${quiet(short(text))}`);
    }
    out.push(parts.join("\n\n"));
  }
  const look = `${unreviewed} merged PR${unreviewed === 1 ? "" : "s"} still ${unreviewed === 1 ? "has" : "have"} the label \`unreviewed\``;
  out.push(unreviewed >= limit ? `**The lanes have stopped: ${look}**, and ${limit} is the most. Remove the label from the ones you've looked at.` : `${look}. The lanes stop at ${limit}.`);
  out.push(marker("digest", `${date} ${at}`));
  return out.join("\n\n");
}
