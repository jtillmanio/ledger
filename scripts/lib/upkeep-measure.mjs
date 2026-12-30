// The app speed job's page times (D-295, docs/UPKEEP.md § App speed): after the
// owner's `measure` on its PR, the lane script has Vercel build a preview of it
// and runs Lighthouse on that, once. It takes several looks, each of which only
// asks GitHub, and no session runs meanwhile. Never production: the address is
// the PR's own preview, and the workflow refuses production's too.
import { PREVIEW_CONTEXT } from "./preview-deploy.mjs";

const BOT = "github-actions[bot]";
/** The preview takes about 5 minutes and Lighthouse about 10. */
const LONGEST = 90 * 60_000;
const PREVIEW = /^https:\/\/[a-z0-9-]+\.vercel\.app\/?$/;

/**
 * One look. `held` is what the lane keeps between them: `{ at, asked?, url?, before?, failed? }`,
 * changed in place and saved by `save()` before anything is started, so that one
 * `measure` never starts two runs. Returns `{ wait }`, `{ done: { run, url, ok } }` or `{ failed }`.
 */
export function measureStep(held, { repo, api, pages, now, save }, head) {
  const at = `repos/${repo}`;
  const start = (workflow, inputs) => api(`${at}/actions/workflows/${workflow}/dispatches`, { method: "POST", body: { ref: "main", inputs } });
  if (now() - held.at > LONGEST) return { failed: held.failed ?? "it took more than 90 minutes" };

  if (!held.url) {
    // Anyone with a login can post a status, so its author counts.
    const newest = pages(`${at}/commits/${head.sha}/statuses`).find((s) => s.context === PREVIEW_CONTEXT && s.creator?.login === BOT);
    if (held.failed) return newest?.state === "success" ? { failed: held.failed } : { wait: "its preview" };
    /** Without `build`, the workflow says again that this PR needs no preview: the merge gate would hold a red one against it. */
    const giveUp = (why) => {
      held.failed = why;
      save();
      start("preview.yml", { pr: String(head.pr) });
      return { wait: "its preview" };
    };
    const isUp = newest?.state === "success" && newest.target_url;
    if (!isUp && held.asked === undefined) {
      held.asked = newest?.id ?? 0;
      save();
      start("preview.yml", { pr: String(head.pr), build: "true" });
      return { wait: "its preview" };
    }
    if (!isUp) {
      if (!newest || newest.id === held.asked) return { wait: "its preview" };
      if (newest.state === "pending" && !newest.target_url) return giveUp("Vercel has no room for another preview today");
      if (["failure", "error"].includes(newest.state)) return giveUp("its preview couldn't be built");
      return { wait: "its preview" };
    }
    if (!PREVIEW.test(newest.target_url)) return { failed: "its preview has an address that isn't Vercel's" };
    held.url = newest.target_url;
    save();
  }

  const runs = api(`${at}/actions/workflows/lighthouse.yml/runs?event=workflow_dispatch&branch=main&per_page=20`).workflow_runs;
  if (held.before === undefined) {
    held.before = Math.max(0, ...runs.map((r) => r.id));
    save();
    start("lighthouse.yml", { url: held.url });
    return { wait: "Lighthouse" };
  }
  // The oldest of the newer ones: a run the owner starts by hand meanwhile comes after it.
  const run = runs.filter((r) => r.id > held.before).sort((a, b) => a.id - b.id)[0];
  if (run?.status !== "completed") return { wait: "Lighthouse" };
  if (run.conclusion === "cancelled") return { failed: "the Lighthouse run was cancelled" };
  return { done: { run: run.id, url: held.url, ok: run.conclusion === "success" } };
}
