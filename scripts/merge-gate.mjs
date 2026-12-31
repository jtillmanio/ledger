// The merge gate (.github/workflows/merge-gate.yml, D-287, docs/AUTO-MERGE.md):
// looks at every open pull request and says whether it may merge itself.
//   node scripts/merge-gate.mjs             prints the verdicts, changes nothing
//   node scripts/merge-gate.mjs 669         one pull request, merged ones too
//   node scripts/merge-gate.mjs 669 --json  the same as JSON, for the lane script
//   node scripts/merge-gate.mjs --post      also writes each verdict to the PR's `merge-gate` check
//   node scripts/merge-gate.mjs --post --merge   and merges the ones that pass
// Needs git with origin/main fetched and `gh` signed in (GH_TOKEN in Actions).
// --merge also needs MERGE_TOKEN, a GitHub App's token: a merge made with the
// default Actions token starts no CI run on main.
//
// While main's CI is red, only a pull request that shows main is green with it
// may merge (D-298).
//
// It reads a pull request's files as text and never runs them. It merges the
// exact commit it judged, so a push that lands in between makes the merge fail.
import { appendFileSync } from "node:fs";
import { driftVerdict } from "./lib/branch-drift.mjs";
import { dependencyChange, isDependabot, notDependabots } from "./lib/dependency-gate.mjs";
import { FIX_MAIN } from "./lib/ci-scope.mjs";
import { api, pages, repoName, run } from "./lib/gh.mjs";
import { GATE_CHECK, LABELS, PATCH_ID, changedSince, currentChecks, describe, mainConclusion, newestReview, reviewRan, statusCheck, taskFile, verdict } from "./lib/merge-gate.mjs";
import { testsWeakened } from "./lib/tests-taken.mjs";

const args = process.argv.slice(2);
const only = args.find((a) => /^\d+$/.test(a));
const post = args.includes("--post");
const json = args.includes("--json");
const mode = args.includes("--merge") ? "on" : "report";
if (mode === "on" && !process.env.MERGE_TOKEN) {
  console.error("merge-gate: --merge needs MERGE_TOKEN, the GitHub App's token");
  process.exit(2);
}

function git(gitArgs, options) {
  const r = run("git", gitArgs, options);
  if (r.status !== 0) throw new Error(`git ${gitArgs.slice(0, 3).join(" ")}: ${r.stderr.trim()}`);
  return r.stdout;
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
  return diff ? git(PATCH_ID, { input: diff }).split(" ")[0] : "no code";
}

/** Whether Claude's review covers the code at `head`. A run that a label made skip itself is no review. */
function reviewState(repo, branch, head) {
  const newest = newestReview(pages(`repos/${repo}/actions/workflows/claude-pr-review.yml/runs?branch=${encodeURIComponent(branch)}&event=pull_request`, "workflow_runs"), repo);
  if (!newest) return { state: "none" };
  if (newest.status !== "completed") return { state: "running" };
  if (newest.conclusion !== "success") return { state: "failed" };
  if (!reviewRan(pages(`repos/${repo}/actions/runs/${newest.id}/jobs`, "jobs"))) return { state: "none" };
  if (newest.head_sha === head) return { state: "covers" };
  if (run("git", ["fetch", "--quiet", "origin", newest.head_sha]).status !== 0) return { state: "stale" };
  return { state: codeChange(newest.head_sha) === codeChange(head) ? "covers" : "stale" };
}

function checksOn(repo, sha, labels) {
  const runs = currentChecks(pages(`repos/${repo}/commits/${sha}/check-runs?filter=latest`, "check_runs"), pages(`repos/${repo}/actions/runs?head_sha=${sha}`, "workflow_runs").filter((r) => r.head_repository?.full_name === repo), labels);
  const statuses = pages(`repos/${repo}/commits/${sha}/status`, "statuses");
  // The review is judged by reviewState. The gate's own jobs run on a PR that changes the gate.
  const skip = new Set(["review", "gate", "try", GATE_CHECK]);
  return {
    own: runs.find((c) => c.name === GATE_CHECK),
    checks: [
      ...runs.filter((c) => !skip.has(c.name)).map((c) => ({ name: c.name, state: c.status === "completed" ? c.conclusion : "pending" })),
      ...statuses.map(statusCheck),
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
  const behind = Number(git(["rev-list", "--count", `${point}..origin/main`]));
  const said = driftVerdict({
    behind,
    conflicts: merge.status === 1 ? [...new Set(lines(merge.stdout).slice(1))] : [],
    mine: names(head),
    theirs: names("origin/main"),
    addedMine: names(head, "--diff-filter=A"),
    addedTheirs: names("origin/main", "--diff-filter=A"),
  });
  return { ...said, behind };
}

/** Whether the owner's switch for upkeep is on: Actions passes it, and on the PC `gh` reads it. */
function upkeepOn(repo) {
  if (process.env.UPKEEP !== undefined) return process.env.UPKEEP === "on";
  try {
    return api(`repos/${repo}/actions/variables/UPKEEP`).value === "on";
  } catch {
    return false;
  }
}

/** When npm's registry says each release came out, and the file it has for it. Null for one it can't say. */
async function publishedReleases(releases) {
  const published = new Map();
  const names = [...new Set(releases.map((r) => r.name))];
  const ask = async (name) => {
    let about = null;
    try {
      const answer = await fetch(`https://registry.npmjs.org/${name.replace("/", "%2F")}`, { signal: AbortSignal.timeout(30_000) });
      if (answer.ok) about = await answer.json();
    } catch {
      // Unread is unknown, and the verdict waits.
    }
    for (const r of releases.filter((x) => x.name === name)) {
      const time = about?.time?.[r.version];
      const integrity = about?.versions?.[r.version]?.dist?.integrity;
      published.set(r.id, time && integrity ? { time, integrity } : null);
    }
  };
  // Eight at a time: a package's page can be 20 MB.
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (names.length) await ask(names.pop());
  }));
  return published;
}

/** What verdict() needs to know about a pull request Dependabot opened. */
async function dependabotInput(repo, pr, files, point, head) {
  const both = (path) => ({ before: show(point, path) ?? "", after: show(head, path) ?? "" });
  const input = { commits: pages(`repos/${repo}/pulls/${pr.number}/commits`), manifest: both("package.json"), lock: both("package-lock.json") };
  const { problems, releases } = dependencyChange({ files, ...input });
  const owners = problems.length > 0 || notDependabots(input.commits).length > 0;
  return { ...input, on: upkeepOn(repo), published: owners ? new Map() : await publishedReleases(releases), now: Date.now() };
}

async function judge(repo, pr, shared) {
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
  const { own, checks } = checksOn(repo, head, pr.labels.map((l) => l.name));
  const result = verdict({
    pr: { title: pr.title, draft: pr.draft, base: pr.base.ref, sameRepo: pr.head.repo?.full_name === repo, labels: pr.labels.map((l) => l.name), branch: pr.head.ref },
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
    weakened: FIX_MAIN.test(pr.head.ref) ? testsWeakened(pages(`repos/${repo}/pulls/${pr.number}/files`)) : [],
    dependabot: isDependabot(pr.user) ? await dependabotInput(repo, pr, files, point, head) : null,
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

async function main() {
  const repo = repoName();
  const prs = only ? [api(`repos/${repo}/pulls/${only}`)] : pages(`repos/${repo}/pulls?state=open&base=main&sort=created&direction=asc`);
  const mainRuns = (event) => api(`repos/${repo}/actions/workflows/ci.yml/runs?branch=main&event=${event}&per_page=30`).workflow_runs;
  const mainCi = mainConclusion([...mainRuns("push"), ...mainRuns("schedule")], repo);
  let unreviewed = pages(`repos/${repo}/issues?state=closed&labels=${LABELS.unreviewed}`).filter((i) => i.pull_request?.merged_at).length;

  const said = [`## Merge gate: ${mode === "on" ? "on" : "report only"}`, ""];
  const verdicts = [];
  let failed = 0;
  for (const pr of prs) {
    let line;
    try {
      const { result, own } = await judge(repo, pr, { mainCi, unreviewed });
      verdicts.push({ number: pr.number, head: pr.head.sha, ...result });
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
      if (json) console.error(`merge-gate: #${pr.number}: ${e.message}`);
      else console.log(`::error::merge gate, #${pr.number}: ${e.message.replaceAll("\n", " ")}`);
    }
    said.push(line);
  }
  if (prs.length === 0) said.push("No open pull request.");
  console.log(json ? JSON.stringify(verdicts) : said.join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${said.join("\n")}\n`);
  return failed ? 1 : 0;
}

try {
  process.exitCode = await main();
} catch (e) {
  console.error(`merge-gate: ${e.message}`);
  process.exitCode = 2;
}
