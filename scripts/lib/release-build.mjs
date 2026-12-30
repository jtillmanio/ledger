// The production build a release puts live: which one is ready, and when there is
// none, asking Vercel for it without letting it go live before the database is
// migrated (D-292). scripts/release.mjs feeds this the real Vercel and
// production; test/release-build.test.ts feeds it fakes. Also the wait for CI on
// main before a release is judged (D-294).
import { needsBuild } from "./release.mjs";

const production = (d) => d.target === "production";
const stateOf = (d) => d.readyState ?? d.state;
const shaOf = (d) => d.meta?.githubCommitSha ?? "";
const short = (sha) => sha.slice(0, 7);

/**
 * What to release for main's tip, as `{ sha, url }`: the newest finished
 * production build when nothing the app is built from changed since, else the
 * tip itself with `url: null`, which means Vercel has to build it.
 *   deployments     Vercel's list of the project's deployments
 *   onMain(sha)     whether main holds that commit
 *   changed(sha)    the paths that differ between it and the tip, or null if git can't say
 */
export function chooseBuild(deployments, { tip, onMain, changed }) {
  const [newest] = deployments
    .filter((d) => production(d) && stateOf(d) === "READY" && shaOf(d) && onMain(shaOf(d)))
    .sort((a, b) => b.created - a.created);
  const files = newest && changed(shaOf(newest));
  return files && !needsBuild(files) ? { sha: shaOf(newest), url: `https://${newest.url}` } : { sha: tip, url: null };
}

/** A production build of that commit that runs or is done: asking for a second would count twice. */
export function buildOf(deployments, sha) {
  const found = deployments.find((d) => production(d) && shaOf(d) === sha && !["ERROR", "CANCELED", "DELETED"].includes(stateOf(d)));
  return found ? `https://${found.url}` : null;
}

/**
 * Why a new production build could go live by itself, or null. The API leaves
 * the setting out of an answer when it has its default, which is on.
 */
export function autoAssignProblem(project) {
  if (project?.autoAssignCustomDomains === false) return null;
  return "Vercel puts a new production build live by itself, before the database is migrated. " +
    "Turn Auto-assign Custom Production Domains off (START-HERE 10e step 1), then run Release again.";
}

/**
 * What to POST to /v13/deployments. `autoAssignCustomDomains: false` is what the
 * CLI's `vercel deploy --prod --skip-domain` sends. Vercel's API reference
 * doesn't list it, and says of the deployment's field that it applies to custom
 * domains only: the project setting above and `live` below don't rely on it.
 */
export function buildRequest({ project, org, repo, sha }) {
  return {
    name: project, project, target: "production", autoAssignCustomDomains: false,
    gitSource: { type: "github", org, repo, ref: "main", sha },
  };
}

/**
 * Whether production serves a build Release has not promoted yet: true, false,
 * or null when nothing can tell.
 *   sha       the build's commit
 *   substate  Vercel's readySubstate for it: STAGED until it is promoted
 *   before    the commit production served before the build was asked for, or null
 *   after     the one it serves now, or null
 */
export function live({ sha, substate, before, after }) {
  if (substate === "PROMOTED" || substate === "ROLLING") return true;
  if (after && after !== sha) return false;
  if (after === sha && before && before !== sha) return true;
  return substate === "STAGED" ? false : null;
}

/** Why Build only may not run, or null: it stops before the migrations, so an early build would meet the old schema. */
export function buildOnlyProblem({ buildOnly, pending }) {
  if (!buildOnly || !pending.length) return null;
  return `Build only stops before the migrations, and ${pending.length} wait (${pending.join(", ")}). Run a full Release instead.`;
}

const CI = { every: 30_000, tries: 61, grace: 5, blips: 3 };

/**
 * Waits for CI on main's tip, so that a release started just after a merge
 * doesn't fail only for being early. Returns `{ ci, why }`: the verdict that
 * releaseProblems judges, and what to add to its refusal, or null.
 *   io.read()   `{ runs, ci }`: the status of each CI run of that commit, read
 *               before its newest `check`, which is null until that job starts
 *   io.pause(ms), io.say(line)
 * A green `check` ends the wait at once. A red one doesn't while a run goes on:
 * that is a re-run, or the nightly one.
 */
export async function waitForCi(sha, io) {
  for (let n = 1, blips = 0; ; n++) {
    let seen = null;
    try {
      seen = await io.read();
      blips = 0;
    } catch (error) {
      if (++blips === CI.blips) throw error;
      io.say(`GitHub didn't answer, asks again: ${error.message}`);
    }
    const ci = seen?.ci ?? null;
    if (ci?.status === "completed" && ci.conclusion === "success") return { ci, why: null };
    if (seen && !seen.runs.length && n >= CI.grace) {
      return { ci, why: `GitHub shows no CI run for ${short(sha)}, so Release didn't wait for one. Look at CI on the Actions tab.` };
    }
    if (seen?.runs.length && seen.runs.every((status) => status === "completed")) return { ci, why: null };
    if (n >= CI.tries) return { ci, why: "Release waited 30 minutes for it. Look at CI on the Actions tab." };
    if (n % 10 === 1) io.say(`CI has not finished on ${short(sha)}: waits for it, ${(CI.tries - n) / 2} more minutes at most`);
    await io.pause(CI.every);
  }
}

const ROOM = { every: 5 * 60_000, tries: 13 };

/**
 * Gets a production build of `sha` to READY and returns its url. `io` has:
 *   find()        one that is there already, as a url, or null
 *   create()      asks Vercel for one: `{ url }`, or `{ limited: true }`
 *   finish(url)   waits for it: "READY", "ERROR", "CANCELED" or "SLOW"
 *   pause(ms), say(line)
 * `fresh` asks for a new one even when there is one. Throws when there is no
 * build in the end; nothing is live or migrated then.
 */
export async function build({ sha, fresh = false }, io) {
  let url = fresh ? null : await io.find();
  if (url) io.say(`${short(sha)} is building already: ${url}`);
  for (let left = ROOM.tries - 1; !url; left--) {
    const made = await io.create();
    if (made.url) {
      url = made.url;
      io.say(`asked Vercel to build ${short(sha)}: ${url}`);
    } else if (!left) {
      throw new Error("Vercel had no room in its daily limit of 100 deployments for an hour. Nothing was released and the database is as it was. " +
        "Places come back as the last 24 hours' deployments age: run Release again later (START-HERE Step 13).");
    } else {
      io.say(`Vercel's daily limit of deployments is reached: asks again in 5 minutes, ${left} more time(s)`);
      await io.pause(ROOM.every);
    }
  }
  const end = await io.finish(url);
  if (end === "READY") return url;
  const why = { ERROR: "failed", CANCELED: "was canceled", SLOW: "didn't finish within 20 minutes" }[end];
  throw new Error(`The production build of ${short(sha)} ${why}: ${url}. Nothing was released and the database is as it was. ` +
    "Read its log on Vercel's Deployments tab, then run Release again.");
}
