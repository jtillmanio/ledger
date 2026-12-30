// The Preview workflow's one step (.github/workflows/preview.yml): asks Vercel
// for a pull request's preview only when the app changed, and posts the
// `Preview` status (scripts/lib/preview-deploy.mjs decides; D-290).
//
//   PR_NUMBER set   that pull request's head
//   PR_NUMBER unset every open pull request that waits for room in Vercel's daily limit,
//                   has no status yet, or whose run was cut off
//   BUILD=true      with PR_NUMBER: builds one though the app didn't change, for the
//                   app speed job's page times (docs/UPKEEP.md § App speed)
//   --dry-run       says what it would do: posts nothing and never asks Vercel
//                   (a local check: PR_NUMBER=<n> node scripts/preview-deploy.mjs --dry-run)
//
// It runs main's code with a Vercel token, so a pull request's files are only
// compared through git and never run here.
import { api, pages, repoName, run } from "./lib/gh.mjs";
import { PREVIEW_CONTEXT, PREVIEW_LIMIT, isDailyLimit, needsAnotherRun, preview } from "./lib/preview-deploy.mjs";

const env = process.env;
const dry = process.argv.includes("--dry-run");
const repo = repoName();
const [org, name] = repo.split("/");
const PROJECT = "ledger";
const BOT = "github-actions[bot]";
const POLL = 10_000;
/** For the whole run, however many builds it waits for: the job's own limit (25 minutes) would leave the status on "Building". */
const DEADLINE = Date.now() + 20 * 60_000;

/** Vercel's REST API. The CLI can't use a token scoped to a team (scripts/release.mjs, promote). */
async function vercel(path, init = {}) {
  if (!env.VERCEL_TOKEN) throw new Error("VERCEL_TOKEN is not set");
  const sep = path.includes("?") ? "&" : "?";
  const res = await fetch(`https://api.vercel.com/${path}${env.VERCEL_SCOPE ? `${sep}slug=${encodeURIComponent(env.VERCEL_SCOPE)}` : ""}`, {
    ...init,
    headers: { Authorization: `Bearer ${env.VERCEL_TOKEN}`, "Content-Type": "application/json" },
  });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}
const refused = (what, { status, body }) => new Error(`Vercel, ${what}: ${status} ${body?.error?.code ?? ""} ${body?.error?.message ?? ""}`);

/** The team's deployments of the last 24 hours, up to 100. A count that can't be read keeps no preview waiting. */
async function usedToday() {
  const answer = await vercel(`v6/deployments?since=${Date.now() - 24 * 60 * 60_000}&limit=100`);
  if (answer.ok) return answer.body.deployments?.length ?? 0;
  console.log(`::warning::${refused("counting the day's deployments", answer).message}`);
  return 0;
}

/** The newest `Preview` status this workflow posted. Anyone with a login can post one, so its author counts. */
function statusOf(sha) {
  const found = pages(`repos/${repo}/commits/${sha}/statuses`).find((s) => s.context === PREVIEW_CONTEXT && s.creator?.login === BOT);
  return found ? { state: found.state, url: found.target_url || null, at: found.created_at } : null;
}

/** Paths, without renames: a file moved from src/ to docs/ is listed at both. */
function diff(range) {
  const r = run("git", ["diff", "--name-only", "--no-renames", ...range]);
  return r.status === 0 ? r.stdout.split("\n").filter(Boolean) : null;
}
/** A head a force-push replaced is on no branch, and GitHub still gives it by its SHA. */
const fetched = (sha) => run("git", ["fetch", "--quiet", "--no-tags", "origin", sha]).status === 0;

function ioFor(pull) {
  const head = pull.head.sha;
  const say = (line) => console.log(`#${pull.number} ${head.slice(0, 7)} ${line}`);
  return {
    say,
    statusOf,
    changed: (sha) => (fetched(head) && fetched(sha) ? diff([sha, head]) : null),
    own: () => (fetched(head) ? diff([`origin/main...${head}`]) : null),
    post({ state, url, description }) {
      say(`${dry ? "would post" : "posts"} ${state}: ${description}${url ? ` (${url})` : ""}`);
      if (!dry) api(`repos/${repo}/statuses/${head}`, { method: "POST", body: { state, context: PREVIEW_CONTEXT, description, ...(url && { target_url: url }) } });
    },
    /** One Vercel made by itself, or a run that was cut off made: asking again would count twice. */
    async find() {
      if (dry) return null;
      const answer = await vercel(`v6/deployments?app=${PROJECT}&sha=${head}&limit=20`);
      if (!answer.ok) throw refused("listing deployments", answer);
      const live = (answer.body.deployments ?? []).find((d) =>
        d.meta?.githubCommitSha === head && d.target !== "production" && !["ERROR", "CANCELED"].includes(d.readyState ?? d.state));
      return live ? { url: `https://${live.url}` } : null;
    },
    async create() {
      if (dry) return { url: "https://a-new-one" };
      const used = await usedToday();
      say(`${used} deployments in the last 24 hours`);
      if (used >= PREVIEW_LIMIT) return { limited: true };
      const answer = await vercel("v13/deployments?forceNew=1", {
        method: "POST",
        body: JSON.stringify({ name: PROJECT, project: PROJECT, gitSource: { type: "github", org, repo: name, ref: pull.head.ref, sha: head } }),
      });
      if (answer.ok) return { url: `https://${answer.body.url}` };
      if (isDailyLimit(answer.status, answer.body?.error)) {
        say(`Vercel: ${answer.status} ${JSON.stringify(answer.body.error)}`);
        return { limited: true };
      }
      throw refused("creating a deployment", answer);
    },
    pause: () => new Promise((r) => setTimeout(r, dry ? 0 : 30_000)),
    async finish(url) {
      if (dry) return "READY";
      const host = new URL(url).hostname;
      for (; Date.now() < DEADLINE; await new Promise((r) => setTimeout(r, POLL))) {
        const answer = await vercel(`v13/deployments/${host}`);
        if (!answer.ok && answer.status < 500 && answer.status !== 429) throw refused("reading a deployment", answer);
        if (["READY", "ERROR", "CANCELED"].includes(answer.body.readyState)) return answer.body.readyState;
      }
      return "SLOW";
    },
  };
}

/** The heads force-pushes replaced, newest first: a rebased head's own commits have no preview yet, and one of these may. */
function replaced(branch) {
  return api(`repos/${repo}/activity?ref=${encodeURIComponent(`refs/heads/${branch}`)}&activity_type=force_push&per_page=20`).map((a) => a.before);
}

const ours = (pull) => pull.state === "open" && pull.head.repo?.full_name === repo;
const pulls = env.PR_NUMBER
  ? [api(`repos/${repo}/pulls/${Number(env.PR_NUMBER)}`)].filter(ours)
  : pages(`repos/${repo}/pulls?state=open`).filter((p) => ours(p) && needsAnotherRun(statusOf(p.head.sha), Date.now(), p.updated_at));
if (!pulls.length) console.log(env.PR_NUMBER ? "Not an open pull request from this repository." : "No open pull request waits for Vercel.");

await Promise.all(pulls.map(async (pull) => {
  const io = ioFor(pull);
  try {
    const commits = pages(`repos/${repo}/pulls/${pull.number}/commits`).map((c) => c.sha).reverse();
    const earlier = [...new Set([...commits, ...replaced(pull.head.ref)])].filter((sha) => sha !== pull.head.sha);
    await preview({ head: pull.head.sha, earlier, build: Boolean(env.PR_NUMBER) && env.BUILD === "true" }, io);
  } catch (e) {
    console.error(`::error::#${pull.number}: ${e.message}`);
    process.exitCode = 1;
    io.post({ state: "error", url: null, description: "The Preview workflow failed: its log says why" });
  }
}));
