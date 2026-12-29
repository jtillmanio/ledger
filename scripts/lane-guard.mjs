// The hook a lane session runs before each shell command (scripts/lib/lane.mjs,
// sessionSettings). It refuses what scripts/lib/lane-guard.mjs refuses, and
// says nothing about the rest: every other rule still applies. When it can't
// read what it is given it refuses too: exit code 2 is Claude Code's "blocked".
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { refused } from "./lib/lane-guard.mjs";

/** The workflow file a run came from, or null when GitHub doesn't say. */
function workflowOf(run) {
  const asked = spawnSync("gh", ["api", `repos/{owner}/{repo}/actions/runs/${run}`, "--jq", ".path"], { encoding: "utf8", timeout: 15_000, windowsHide: true });
  return asked.status === 0 ? asked.stdout.trim() : null;
}

try {
  const { tool_name: tool, tool_input: input } = JSON.parse(readFileSync(0, "utf8"));
  if (typeof input?.command !== "string") throw new Error("no command in the hook's input");
  const why = refused(input.command, tool === "PowerShell", workflowOf);
  if (why) {
    console.error(`Lane rule: ${why}. Don't get it done another way (docs/AUTO-MERGE.md § The lane script). Do the rest; if the task needs this, end with the outcome "blocked".`);
    process.exitCode = 2;
  }
} catch (e) {
  console.error(`Lane rule: the check of this command failed, so it is refused: ${e.message}`);
  process.exitCode = 2;
}
