// Whether a pull request's head needs a Vercel deployment of its own, and what
// its `Preview` status says (D-290). Vercel's free plan makes 100 deployments a
// day, and a canceled one counts too, so a push that leaves
// the app alone must never reach Vercel. scripts/preview-deploy.mjs feeds this
// the real GitHub and Vercel; test/preview-deploy.test.ts feeds it fakes.
import { needsBuild } from "./release.mjs";

/** The commit status the workflow posts on a head. */
export const PREVIEW_CONTEXT = "Preview";
const short = (sha) => sha.slice(0, 7);

/** Vercel had no room for this head: the next scheduled run asks again. A status that waits for a build has a link. */
export const waitsForRoom = (status) => status?.state === "pending" && !status.url;

/** A run that was killed left its head on "Building": the workflow stops itself well inside this. */
const ABANDONED = 30 * 60_000;
/** A push's own run posts its first status well inside this. Before that, the schedule would ask Vercel for a second deployment. */
const STARTING = 5 * 60_000;
/**
 * Whether the scheduled run takes a head up. `at` is when its status was posted,
 * `touched` when the pull request last changed. One still without a status some
 * minutes after that was missed: its run never started.
 */
export const needsAnotherRun = (status, now, touched) => (!status && now - Date.parse(touched) > STARTING) || waitsForRoom(status) || (status?.state === "pending" && now - Date.parse(status.at) > ABANDONED);

const ASK_AGAIN = 30 * 60_000;
/**
 * A running lane starts the run for every head that waits, each half hour: GitHub's
 * own timer can be hours late. `state.previews` is when it last did. A start that
 * fails is tried again on the next check-in.
 */
export function startPreviews(state, now, start) {
  if (now - (state.previews ?? 0) < ASK_AGAIN) return;
  try {
    start();
    state.previews = now;
  } catch {
    // The lane goes on: the next check-in asks.
  }
}

/**
 * Of the 100 deployments in 24 hours, the last 10 are kept for Release, which
 * asks for its build (D-292). The count is the whole team's, so the owner's
 * other projects are in it: Vercel's limit is the team's too.
 */
export const PREVIEW_LIMIT = 90;

/** Whether Vercel's answer to "create a deployment" is its daily limit, and not a fault to fix. */
export function isDailyLimit(httpStatus, error) {
  return httpStatus === 429 || /^api-deployments-/.test(error?.code ?? "")
    || /resource is limited|deployment rate limited/i.test(error?.message ?? "");
}

/**
 * What to do for a head, as `{ do, why, url?, from? }`:
 *   done    its own preview is up already
 *   follow  a build that serves the same app is running: wait for that one
 *   carry   an earlier commit's preview serves the same app: link to it
 *   none    the pull request changes nothing the app is built from
 *   deploy  ask Vercel for one
 *
 *   head, earlier   SHAs; `earlier` newest first, the head a force-push replaced included
 *   statusOf(sha)   that commit's newest `Preview` status as `{ state, url }`, or null
 *   changed(sha)    the paths that differ between that commit and the head, or null if git can't say
 *   own()           the paths the pull request changes, or null
 *   build           the owner asked for this one, though the app didn't change (docs/UPKEEP.md § App speed)
 */
export function plan({ head, earlier, build = false }, { statusOf, changed, own }) {
  const now = statusOf(head);
  if (now?.state === "success" && !(build && !now.url)) return { do: "done", why: `${short(head)} has its preview` };
  if (now?.state === "pending" && now.url) return { do: "follow", from: head, url: now.url, why: `${short(head)} is building` };
  if (build) return { do: "deploy", why: "it was asked for by hand" };
  // Before the earlier commits: after a rebase they differ from the head by what main changed too.
  const files = own();
  if (files && !needsBuild(files)) return { do: "none", why: "the pull request changes nothing the app is built from" };
  for (const sha of earlier) {
    const status = statusOf(sha);
    // A failed build is asked for again, and one Vercel had no room for never started.
    if (!(status?.state === "success" || (status?.state === "pending" && status.url))) continue;
    const since = changed(sha);
    if (!since) return { do: "deploy", why: `git can't say what changed since ${short(sha)}` };
    if (needsBuild(since)) return { do: "deploy", why: `the app changed since ${short(sha)}` };
    return { do: status.state === "success" ? "carry" : "follow", from: sha, url: status.url, why: `nothing the app is built from changed since ${short(sha)}` };
  }
  return { do: "deploy", why: "the pull request changes the app, and has no preview yet" };
}

/**
 * Sees one head through to its last status. `io` has plan's three questions, and:
 *   post(status)  posts `{ state, url, description }` on the head
 *   find()        the head's deployment on Vercel, one already made for it, as `{ url }`, or null
 *   create()      asks Vercel for one: `{ url }`, or `{ limited: true }`
 *   finish(url)   waits for a deployment: "READY", "ERROR", "CANCELED" or "SLOW"
 *   pause()       half a minute, for another deployment to appear
 *   say(line)     the log
 */
export async function preview(pull, io) {
  const next = plan(pull, io);
  io.say(`${next.do}: ${next.why}`);
  if (next.do === "done") return;
  if (next.do === "none") return io.post({ state: "success", url: null, description: "Nothing the app is built from changed, so there is nothing to preview" });
  if (next.do === "carry") {
    return io.post({ state: "success", url: next.url, description: next.url ? `${short(next.from)}'s preview serves the same app` : "Nothing the app is built from changed, so there is nothing to preview" });
  }

  if (next.do === "follow") {
    const { url } = next;
    io.post({ state: "pending", url, description: next.from === pull.head ? "Building" : `Waiting for ${short(next.from)}'s preview, which serves the same app` });
    const end = await io.finish(url);
    if (end !== "CANCELED") return io.post(ending(end, url));
    io.say("that build was canceled, so this head needs its own");
  }
  for (let left = 2; ; left--) {
    // Nothing makes a head's first deployment but this workflow, so there is one to
    // wait for only when a deployment of this head was canceled, here or in an earlier run.
    const replaced = left < 2 || (next.do === "follow" && next.from === pull.head);
    const made = (await (replaced ? look(io) : io.find())) ?? (await io.create());
    if (made.limited) {
      io.say("Vercel has no room left today");
      return io.post({ state: "pending", url: null, description: "No room for a preview in Vercel's daily limit of deployments. Asks again by itself when there may be" });
    }
    io.post({ state: "pending", url: made.url, description: "Building" });
    const end = await io.finish(made.url);
    if (end !== "CANCELED" || !left) return io.post(ending(end, made.url));
    // Neon's integration cancels a branch's first deployment, makes its database and starts another.
    // When Vercel had no room for that one, nothing comes and this asks itself.
    io.say("canceled: looks for the one that replaces it");
  }
}

/** The head's deployment, or null when none shows up within a minute: Neon's can be slow to come, and a second one would count too. */
async function look(io) {
  for (let left = 2; ; left--) {
    const found = await io.find();
    if (found || !left) return found;
    await io.pause();
  }
}

function ending(end, url) {
  if (end === "READY") return { state: "success", url, description: "The preview is up" };
  const why = { ERROR: "The build failed on Vercel", CANCELED: "The build was canceled on Vercel", SLOW: "Vercel didn't finish within 20 minutes" }[end];
  return { state: end === "SLOW" ? "error" : "failure", url, description: `${why}. Re-run the Preview workflow to ask again` };
}
