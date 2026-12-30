// Starts a dry run of the Release workflow on this checkout's branch. It changes
// nothing live and can't do more: it takes no arguments, and a real release needs main.
//   npm run release:dry-run
//
// Exits 1 with the reason when it may not start.
import { spawnSync } from "node:child_process";
import { dryRunCommand, dryRunProblem } from "./lib/release-dry-run.mjs";

function run(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: "utf8" });
  if (r.error || r.status !== 0) throw new Error(`${cmd} ${args.join(" ")}: ${r.error?.message ?? r.stderr.trim()}`);
  return r.stdout.trim();
}
const runs = () => JSON.parse(run("gh", ["run", "list", "--workflow", "release.yml", "--limit", "20", "--json", "databaseId,status,url,headSha"]));

try {
  if (process.argv.length > 2) throw new Error("takes no arguments: it starts a dry run on the branch that is checked out, and nothing else.");
  const branch = run("git", ["branch", "--show-current"]);
  const head = run("git", ["rev-parse", "HEAD"]);
  const pushed = branch ? run("git", ["ls-remote", "origin", `refs/heads/${branch}`]).split(/\s/)[0] || null : null;
  const before = runs();
  const problem = dryRunProblem({
    branch, head, pushed, yml: run("git", ["show", `${head}:.github/workflows/release.yml`]), busy: before.filter((r) => r.status !== "completed").length,
  });
  if (problem) throw new Error(problem);
  run("gh", dryRunCommand(branch));
  let started;
  for (let i = 0; !started && i < 15; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    started = runs().find((r) => r.headSha === head && !before.some((b) => b.databaseId === r.databaseId));
  }
  console.log(started
    ? `Dry run of Release on ${branch}: ${started.url}\nFollow it: gh run watch ${started.databaseId} --exit-status`
    : `Asked GitHub for a dry run of Release on ${branch}. It isn't in the list yet: gh run list --workflow release.yml`);
} catch (error) {
  console.error(`release:dry-run: ${error.message}`);
  process.exitCode = 1;
}
