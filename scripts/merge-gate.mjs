// The merge gate (.github/workflows/merge-gate.yml, D-287, docs/AUTO-MERGE.md):
// looks at every open pull request and says whether it may merge itself.
//   node scripts/merge-gate.mjs             prints the verdicts, changes nothing
//   node scripts/merge-gate.mjs 669         one pull request, merged ones too
//   node scripts/merge-gate.mjs --post      also writes each verdict to the PR's `merge-gate` check
//   node scripts/merge-gate.mjs --post --merge   and merges the ones that pass
// Needs git with origin/main fetched and `gh` signed in (GH_TOKEN in Actions).
// --merge also needs MERGE_TOKEN, a GitHub App's token: a merge made with the
// default Actions token starts no CI run on main.
//
// It reads a pull request's files as text and never runs them. It merges the
// exact commit it judged, so a push that lands in between makes the merge fail.
import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { driftVerdict } from "./lib/branch-drift.mjs";
import { GATE_CHECK, LABELS, changedSince, currentChecks, describe, reviewRan, taskFile, verdict } from "./lib/merge-gate.mjs";

const args = process.argv.slice(2);
const only = args.find((a) => /^\d+$/.test(a));
const post = args.includes("--post");
const mode = args.includes("--merge") ? "on" : "report";
if (mode === "on" && !process.env.MERGE_TOKEN) {
  console.error("merge-gate: --merge needs MERGE_TOKEN, the GitHub App's token");
  process.exit(2);
}

const MAX = 256 * 1024 * 1024;
function run(cmd, cmdArgs, options = {}) {
  const r = spawnSync(cmd, cmdArgs, { encoding: "utf8", maxBuffer: MAX, ...options });
  if (r.error) throw new Error(`${cmd}: ${r.error.message}`);
  return r;
}
function git(gitArgs, options) {
  const r = run("git", gitArgs, options);
  if (r.status !== 0) throw new Error(`git ${gitArgs.slice(0, 3).join(" ")}: ${r.stderr.trim()}`);
  return r.stdout;
}
/** A GitHub API call: `body` is sent as JSON, `token` replaces the default one. */
function api(path, { method = "GET", body, token } = {}) {
  const r = run("gh", ["api", "--method", method, path, ...(body ? ["--input", "-"] : [])], {
    input: body ? JSON.stringify(body) : undefined,
    env: token ? { ...process.env, GH_TOKEN: token } : process.env,
  });
  if (r.status !== 0) throw new Error(`${method} ${path}: ${r.stderr.trim() || r.stdout.trim()}`);
  return r.stdout.trim() ? JSON.parse(r.stdout) : null;
}
/** Every page of a list, by page number. `key` names the list inside an object answer. */
function pages(path, key) {
  const all = [];
  for (let page = 1; ; page++) {
    const answer = api(`${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`);
    const list = key ? answer[key] : answer;
    all.push(...list);
    if (list.length < 100) return all;
  }
}

const lines = (s) => s.split("\n").filter(Boolean);
const show = (commit, path) => {
  const r = run("git", ["show", `${commit}:${path}`]);
  return r.status === 0 ? r.stdout : null;
};
const mergeBase = (a, b) => git(["merge-base", a, b]).trim();

/** The change a commit makes to code against main, as an id that a clean rebase keeps. */
function codeChange(sha) {
  const diff = git(["diff", "--no-renames", "--binary", mergeBase("origin/main", sha), sha, "--", ".", ":(exclude)docs", ":(exclude)backups", ":(exclude,glob)**/*.md"]);
  return diff ? git(["patch-id", "--stable"], { input: diff }).split(" ")[0] : "no code";
}

/** Whether Claude's review covers the code at `head`. A run that a label made skip itself is no review. */
function reviewState(repo, branch, head) {
  const runs = pages(`repos/${repo}/actions/workflows/claude-pr-review.yml/runs?branch=${encodeURIComponent(branch)}&event=pull_request`, "workflow_runs").filter(
    (r) => !["skipped", "cancelled"].includes(r.conclusion),
  );
  const [newest] = runs.sort((a, b) => b.id - a.id);
  if (!newest) return { state: "none" };
  if (newest.status !== "completed") return { state: "running" };
  if (newest.conclusion !== "success") return { state: "failed" };
  if (!reviewRan(pages(`repos/${repo}/actions/runs/${newest.id}/jobs`, "jobs"))) return { state: "none" };
  if (newest.head_sha === head) return { state: "covers" };
  if (run("git", ["fetch", "--quiet", "origin", newest.head_sha]).status !== 0) return { state: "stale" };
  return { state: codeChange(newest.head_sha) === codeChange(head) ? "covers" : "stale" };
}

function checksOn(repo, sha) {
  const runs = currentChecks(pages(`repos/${repo}/commits/${sha}/check-runs?filter=latest`, "check_runs"), pages(`repos/${repo}/actions/runs?head_sha=${sha}`, "workflow_runs"));
  const statuses = pages(`repos/${repo}/commits/${sha}/status`, "statuses");
  // The review is judged by reviewState. The gate's own jobs run on a PR that changes the gate.
  const skip = new Set(["review", "gate", "try", GATE_CHECK]);
  return {
    own: runs.find((c) => c.name === GATE_CHECK),
    checks: [
      ...runs.filter((c) => !skip.has(c.name)).map((c) => ({ name: c.name, state: c.status === "completed" ? c.conclusion : "pending" })),
      ...statuses.map((s) => ({ name: s.context, state: s.state })),
    ],
  };
}

function openThreads(repo, number) {
  const [owner, name] = repo.split("/");
  let open = 0;
  let after = null;
  do {
    const { data } = api("graphql", {
      method: "POST",
      body: {
        query: `query($owner:String!,$name:String!,$number:Int!,$after:String){repository(owner:$owner,name:$name){pullRequest(number:$number){
          reviewThreads(first:100,after:$after){nodes{isResolved} pageInfo{hasNextPage endCursor}}}}}`,
        variables: { owner, name, number, after },
      },
    });
    const threads = data.repository.pullRequest.reviewThreads;
    open += threads.nodes.filter((t) => !t.isResolved).length;
    after = threads.pageInfo.hasNextPage ? threads.pageInfo.endCursor : null;
  } while (after);
  return open;
}

/** The branch against main, as scripts/branch-drift.mjs measures it. */
function driftOf(point, head) {
  const names = (to, ...more) => lines(git(["diff", "--name-only", ...more, point, to]));
  const merge = run("git", ["merge-tree", "--write-tree", "--name-only", "--no-messages", "origin/main", head]);
  if (merge.status > 1) return null;
  return driftVerdict({
    behind: Number(git(["rev-list", "--count", `${point}..origin/main`])),
    conflicts: merge.status === 1 ? [...new Set(lines(merge.stdout).slice(1))] : [],
    mine: names(head),
    theirs: names("origin/main"),
    addedMine: names(head, "--diff-filter=A"),
    addedTheirs: names("origin/main", "--diff-filter=A"),
  });
}

function judge(repo, pr, shared) {
  const head = pr.head.sha;
  git(["fetch", "--quiet", "origin", "+refs/heads/main:refs/remotes/origin/main", head]);
  const point = mergeBase("origin/main", head);
  // Without renames, a moved file is listed at both paths.
  const changed = lines(git(["diff", "--name-status", "--no-renames", point, head])).map((l) => {
    const [status, path] = l.split("\t");
    return { status, path };
  });
  const files = changed.map((c) => c.path);
  const onMain = new Map(lines(git(["ls-tree", "-r", "--name-only", "origin/main", "docs/tasks/"])).map((p) => [taskFile(p), p]));
  const anywhere = (commit, name) => show(commit, `docs/tasks/${name}`) ?? show(commit, `docs/tasks/archive/${name}`);
  const bothSides = (path) => (files.includes(path) ? { before: show(point, path) ?? "", after: show(head, path) ?? "" } : null);
  const { own, checks } = checksOn(repo, head);
  const result = verdict({
    pr: { title: pr.title, draft: pr.draft, base: pr.base.ref, sameRepo: pr.head.repo?.full_name === repo, labels: pr.labels.map((l) => l.name) },
    files,
    migrations: changed.filter((c) => /^drizzle\/[^/]+\.sql$/.test(c.path)).map((c) => ({ ...c, sql: show(head, c.path) ?? "" })),
    views: bothSides("etl/views.sql"),
    roadmap: bothSides("docs/05-roadmap.md"),
    tasks: [...new Set(files.map(taskFile).filter(Boolean))].map((name) => ({
      name,
      before: anywhere(point, name),
      after: anywhere(head, name),
      main: onMain.has(name) ? show("origin/main", onMain.get(name)) : null,
    })),
    checks,
    review: reviewState(repo, pr.head.ref, head),
    openThreads: openThreads(repo, pr.number),
    drift: driftOf(point, head),
    ...shared,
  });
  return { result, own };
}

/** Writes the verdict to the head's `merge-gate` check, only when it changed. */
function report(repo, sha, own, { title, summary }) {
  if (own && own.output?.title === title && own.output?.summary === summary) return;
  const body = { status: "completed", conclusion: "neutral", output: { title, summary } };
  if (own) api(`repos/${repo}/check-runs/${own.id}`, { method: "PATCH", body });
  else api(`repos/${repo}/check-runs`, { method: "POST", body: { name: GATE_CHECK, head_sha: sha, ...body } });
}

/**
 * Merges the judged commit. The label goes on first, so a merged one is always
 * counted, and with the default token, whose events start no workflow: CI runs
 * on every label, and a new run's pending `check` would block the merge.
 */
function merge(repo, pr) {
  api(`repos/${repo}/issues/${pr.number}/labels`, { method: "POST", body: { labels: [LABELS.unreviewed] } });
  try {
    api(`repos/${repo}/pulls/${pr.number}/merge`, { method: "PUT", token: process.env.MERGE_TOKEN, body: { sha: pr.head.sha, merge_method: "squash" } });
  } catch (e) {
    api(`repos/${repo}/issues/${pr.number}/labels/${LABELS.unreviewed}`, { method: "DELETE" });
    throw e;
  }
}

function main() {
  const repo = process.env.GITHUB_REPOSITORY ?? run("gh", ["repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"]).stdout.trim();
  const prs = only ? [api(`repos/${repo}/pulls/${only}`)] : pages(`repos/${repo}/pulls?state=open&base=main&sort=created&direction=asc`);
  // A push to main that a newer push overtook is cancelled: that run says nothing.
  const mainCi = api(`repos/${repo}/actions/workflows/ci.yml/runs?branch=main&status=completed&per_page=30`).workflow_runs.find((r) => r.conclusion !== "cancelled")?.conclusion ?? null;
  let unreviewed = pages(`repos/${repo}/issues?state=closed&labels=${LABELS.unreviewed}`).filter((i) => i.pull_request?.merged_at).length;

  const said = [`## Merge gate: ${mode === "on" ? "on" : "report only"}`, ""];
  let failed = 0;
  for (const pr of prs) {
    let line;
    try {
      const { result, own } = judge(repo, pr, { mainCi, unreviewed });
      const words = describe(result, mode);
      line = `### #${pr.number} ${pr.title}\n\n**${words.title}**\n\n${words.summary}\n`;
      if (post && pr.state === "open") report(repo, pr.head.sha, own, words);
      if (mode === "on" && result.merge && pr.state === "open") {
        // Judging the ones before it took a while: read it again, for a hold label above all.
        const changed = changedSince(pr, api(`repos/${repo}/pulls/${pr.number}`));
        if (changed) line += `\nNot merged: ${changed} while the gate ran. The next run judges it again.\n`;
        else {
          merge(repo, pr);
          unreviewed++;
          line += "\nMerged.\n";
        }
      }
    } catch (e) {
      failed++;
      line = `### #${pr.number} ${pr.title}\n\n**The gate failed, so it did not merge:** ${e.message}\n`;
      console.log(`::error::merge gate, #${pr.number}: ${e.message.replaceAll("\n", " ")}`);
    }
    said.push(line);
  }
  if (prs.length === 0) said.push("No open pull request.");
  console.log(said.join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${said.join("\n")}\n`);
  return failed ? 1 : 0;
}

try {
  process.exitCode = main();
} catch (e) {
  console.error(`merge-gate: ${e.message}`);
  process.exitCode = 2;
}
