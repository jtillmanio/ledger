// Reaches the owner through GitHub issues (.github/workflows/lane-issues.yml,
// D-287, docs/AUTO-MERGE.md § Asking the owner).
//   node scripts/lane-issues.mjs watch          says which lanes have gone quiet and what today's digest holds
//   node scripts/lane-issues.mjs watch --post   and opens the alerts and posts the digest
//   node scripts/lane-issues.mjs ask --post     opens one issue from KEY, TITLE, BODY and REPLY
// Reads with gh's own login (GH_TOKEN in Actions). --post writes with
// APP_TOKEN, the GitHub App's token, so that the owner is notified. The lane
// script never runs this with --post: it starts the workflow, so the App's key
// stays on GitHub.
import { api, pages, repoName } from "./lib/gh.mjs";
import { ASK_LABEL, LANES_LABEL, LANES_TITLE, askBody, digest, digestDue, digests, laneStatuses, leaks, localTime, marker, markerOf, quiet, staleAsk, staleLanes } from "./lib/lane-issues.mjs";
import { LABELS, UNREVIEWED_LIMIT } from "./lib/merge-gate.mjs";

const mode = process.argv[2];
const post = process.argv.includes("--post");
const token = process.env.APP_TOKEN;
if (!["ask", "watch"].includes(mode)) {
  console.error("lane-issues: say `ask` or `watch`");
  process.exit(2);
}
if (post && !token) {
  console.error("lane-issues: --post needs APP_TOKEN, the GitHub App's token");
  process.exit(2);
}

const repo = repoName();
const owner = repo.split("/")[0];
const write = (path, method, body) => api(`repos/${repo}/${path}`, { method, body, token });

/**
 * Locks an issue, so that only people with write access can comment: the repo
 * is public. A run that finds one it already made locks it too, because the run
 * that made it may have failed between the two calls.
 */
function lock(issue) {
  if (post && !issue.locked) write(`issues/${issue.number}/lock`, "PUT");
  return issue;
}
function open(issue) {
  const made = lock(write("issues", "POST", issue));
  console.log(`Opened #${made.number}: ${issue.title}`);
  return made;
}

/** Opens a needs-you issue, once per key: a rerun or a second check finds the first one. */
function ask({ key, title, text, reply }) {
  const found = leaks(`${title}\n${text}`);
  if (found.length) throw new Error(`"${key}" holds ${found.join(" and ")}, and the issue would be public`);
  const seen = pages(`repos/${repo}/issues?labels=${ASK_LABEL}&state=all`).find((i) => markerOf(i.body, "ask") === key);
  if (seen) return console.log(`Already asked in #${lock(seen).number}: ${title}`);
  const issue = { title: quiet(title), body: askBody({ owner, key, text, reply }), labels: [ASK_LABEL], assignees: [owner] };
  if (post) open(issue);
  else console.log(`Would open "${issue.title}":\n${issue.body}\n`);
}

/** The one Lanes issue, made when it is missing. */
function lanesIssue() {
  const held = pages(`repos/${repo}/issues?labels=${LANES_LABEL}&state=open&sort=created&direction=asc`).find((i) => !i.pull_request);
  if (held) return lock(held);
  if (!post) return null;
  return open({
    title: LANES_TITLE,
    labels: [LANES_LABEL],
    body: `What each lane is doing now, and a digest each morning ([the rules](https://github.com/${repo}/blob/main/docs/AUTO-MERGE.md)).\n\n**To stop the lanes,** comment \`stop\`: each one finishes the step it is on and ends. \`stop music\` stops one lane. Start it again on the PC.\n\n${marker("lanes", "status")}`,
  });
}

function watch() {
  const now = Date.now();
  const issue = lanesIssue();
  const comments = issue ? pages(`repos/${repo}/issues/${issue.number}/comments`) : [];
  const statuses = laneStatuses(comments, owner);
  console.log(statuses.map((s) => `${s.lane}: ${s.state}, checked in ${s.at}`).join("\n") || "No lane has checked in.");
  for (const lane of staleLanes(statuses, now)) ask(staleAsk(lane));

  const sent = digests(comments);
  if (post && !digestDue(now, sent)) return console.log("No digest is due.");
  const since = sent[0] ? Date.parse(sent[0].at) : 0;
  const readAt = new Date().toISOString();
  const selfMerged = pages(`repos/${repo}/issues?state=closed&labels=${LABELS.unreviewed}`).filter((i) => i.pull_request?.merged_at);
  const text = digest({
    owner,
    date: localTime(now).date,
    at: readAt,
    merged: selfMerged.filter((i) => Date.parse(i.pull_request.merged_at) > since).sort((a, b) => a.number - b.number),
    unreviewed: selfMerged.length,
    limit: UNREVIEWED_LIMIT,
    asks: pages(`repos/${repo}/issues?labels=${ASK_LABEL}&state=open`).filter((i) => !i.pull_request),
  });
  if (!text) return console.log("Nothing for a digest.");
  if (post) {
    write(`issues/${issue.number}/comments`, "POST", { body: text });
    console.log("Posted the digest.");
  } else console.log(`The digest would say:\n${text}`);
}

try {
  if (mode === "watch") watch();
  else {
    const { KEY = "", TITLE = "", BODY = "", REPLY = "true" } = process.env;
    if (!KEY || !TITLE.trim() || !BODY.trim()) throw new Error("ask needs KEY, TITLE and BODY");
    ask({ key: KEY, title: TITLE.trim(), text: BODY, reply: REPLY !== "false" });
  }
} catch (e) {
  console.error(`lane-issues: ${e.message}`);
  process.exitCode = 1;
}
