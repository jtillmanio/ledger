// Whether a dry run of Release may be started from a branch: what Claude may
// start by itself (.claude/rules/git.md § Merging). It runs the branch's own
// release.yml with the live database's secrets, so that file is read first.
import { parse } from "yaml";

const SHAPE = { file: ["name", "on", "concurrency", "permissions", "jobs"], job: ["runs-on", "env", "steps"], step: ["name", "id", "env", "uses", "with", "run"] };
const others = (object, known) => Object.keys(object ?? {}).filter((k) => !known.includes(k));

// A step a dry run leaves out: one expression that needs dry_run off, or Build's own, which needs build_only on.
const SKIPPED = /^\$\{\{ (!inputs\.dry_run && [^|{}]+|inputs\.build_only \|\| \(!inputs\.dry_run && [^|{}()]+\)) \}\}$/;

/** A step that runs and writes nothing outside the runner: this commit checked out, Node, the packages, and plan. */
function reads(step) {
  if (others(step, SHAPE.step).length) return false;
  if (step.run !== undefined) return step.uses === undefined && ["npm ci", "node scripts/release.mjs plan"].includes(step.run);
  if (/^actions\/checkout@v\d+$/.test(step.uses)) return !others(step.with, ["fetch-depth"]).length;
  return /^actions\/setup-node@v\d+$/.test(step.uses);
}

/**
 * What in a release.yml a dry run would do that isn't known to only read. Only
 * the shape Release has is let through: one job, on GitHub's own runner, whose
 * other steps are skipped. Anything else is named, a file that can't be read too.
 */
export function unsafeSteps(yml) {
  let file;
  try {
    file = parse(yml);
  } catch {
    return ["(the file can't be read)"];
  }
  const { release, ...jobs } = file?.jobs ?? {};
  if (!Array.isArray(release?.steps) || release["runs-on"] !== "ubuntu-latest") return ["(no job 'release' with steps, on ubuntu-latest)"];
  return [
    ...others(file, SHAPE.file).map((k) => `${k}: at the top`),
    ...Object.keys(jobs).map((k) => `job ${k}`),
    ...others(release, SHAPE.job).map((k) => `${k}: on the job`),
    ...release.steps.filter((s) => !SKIPPED.test(s?.if ?? "") && !reads(s ?? {})).map((s) => s?.name ?? s?.uses ?? s?.run ?? "(a step without a name)"),
  ];
}

/**
 * Why the dry run may not start, or null.
 *   branch   the branch checked out, or "" when none is
 *   head     its commit; `pushed`: the commit GitHub has for it, or null
 *   yml      release.yml as pushed
 *   busy     how many Release runs are running or queued
 */
export function dryRunProblem({ branch, head, pushed, yml, busy }) {
  if (!branch || /^(main|master)$/.test(branch)) return `This starts Release on a branch, not on ${branch || "a detached HEAD"}. The owner runs it on main (START-HERE Step 13).`;
  if (!pushed) return `GitHub has no branch ${branch}: push it first.`;
  if (pushed !== head) return `GitHub has ${pushed.slice(0, 7)} of ${branch} and this checkout ${head.slice(0, 7)}: push or pull first, so that what runs is what you read.`;
  const unsafe = unsafeSteps(yml);
  if (unsafe.length) return `A dry run of this branch's release.yml would do things that aren't known to only read: ${unsafe.join(", ")}. The owner starts this one.`;
  // GitHub keeps one waiting run for each group and cancels the one before it: that could be a real release.
  if (busy) return "A Release run is running or queued: wait until it is done.";
  return null;
}

/** The arguments for `gh`. Both inputs are spelled out: Build only would override Dry run. */
export const dryRunCommand = (branch) => ["workflow", "run", "release.yml", "--ref", branch, "-f", "dry_run=true", "-f", "build_only=false"];
