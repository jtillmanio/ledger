// Whether a dry run of Release may be started from a branch: what Claude may
// start by itself (.claude/rules/git.md § Merging). It runs the branch's own
// release.yml with the live database's secrets, so that file is read first.

const steps = (yml) => yml.replaceAll("\r\n", "\n").split("\n    steps:\n").slice(1).join("\n").split(/\n?(?= {6}- )/).filter((s) => s.startsWith("      - "));
const field = (step, name) => step.match(new RegExp(`^(?: {6}- | {8})${name}: (.*)$`, "m"))?.[1].trim() ?? null;

// What runs in a dry run: these, which write nothing outside the runner.
const READS = [/^uses: actions\/(checkout|setup-node)@/, /^run: npm ci$/, /^run: node scripts\/release\.mjs plan$/];
// What doesn't: a step whose condition needs dry_run off, or build_only on (Build's own).
const SKIPPED = /^\$\{\{ (inputs\.build_only \|\| \(!inputs\.dry_run && [^|]*\)|!inputs\.dry_run && [^|]*) \}\}$/;

/** The names of the steps of a release.yml that a dry run would run and that aren't known to only read. */
export function unsafeSteps(yml) {
  const found = steps(yml);
  if (!found.length || yml.split(/\n {4}steps:\r?\n/).length !== 2) return ["(its steps can't be read)"];
  return found
    .filter((s) => !SKIPPED.test(field(s, "if") ?? ""))
    .filter((s) => {
      const does = ["uses", "run"].filter((k) => field(s, k) !== null).map((k) => `${k}: ${field(s, k)}`);
      return does.length !== 1 || !READS.some((re) => re.test(does[0]));
    })
    .map((s) => field(s, "name") ?? s.split("\n")[0].trim());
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
  if (unsafe.length) return `A dry run of this branch's release.yml would run steps that aren't known to only read: ${unsafe.join(", ")}. The owner starts this one.`;
  // GitHub keeps one waiting run for each group and cancels the one before it: that could be a real release.
  if (busy) return "A Release run is running or queued: wait until it is done.";
  return null;
}

/** The arguments for `gh`. Both inputs are spelled out: Build only would override Dry run. */
export const dryRunCommand = (branch) => ["workflow", "run", "release.yml", "--ref", branch, "-f", "dry_run=true", "-f", "build_only=false"];
