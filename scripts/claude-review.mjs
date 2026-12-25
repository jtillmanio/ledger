// Claude's pull request review (.github/workflows/claude-pr-review.yml, D-278):
// writes the prompt and the model before the run, and checks after it that a review happened.
//   node scripts/claude-review.mjs prompt <pr>            to $GITHUB_OUTPUT as `prompt` and `model`, or to the screen
//   node scripts/claude-review.mjs prompt <pr> --report   for a merged pull request: findings in the
//                                                         answer, only what is still wrong, nothing posted
//   node scripts/claude-review.mjs check <pr> [log]       exits 1 unless the review happened; the log is
//                                                         the action's execution_file, or stream-json lines
// Needs `gh` signed in (GH_TOKEN in Actions).
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { changesCode, describeRun, judgeRun, parseLog, reviewModel, reviewPrompt } from "./lib/claude-review.mjs";

const [mode, pr, ...rest] = process.argv.slice(2);
if (!["prompt", "check"].includes(mode) || !/^\d+$/.test(pr ?? "")) {
  console.error("usage: node scripts/claude-review.mjs prompt <pr> [--report] | check <pr> [log]");
  process.exit(2);
}

const gh = (...args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
const repo = process.env.GITHUB_REPOSITORY ?? gh("repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner");
// The API pages through every file; `gh pr diff` refuses a diff over 20,000 lines.
const files = gh("api", "--paginate", `repos/${repo}/pulls/${pr}/files?per_page=100`, "--jq", ".[].filename").split("\n").filter(Boolean);

if (mode === "prompt") {
  const instructions = readFileSync(new URL("../.github/claude-review.md", import.meta.url), "utf8");
  const prompt = reviewPrompt(instructions, { repo, pr, code: changesCode(files), report: rest.includes("--report") });
  if (process.env.GITHUB_OUTPUT) {
    const end = `end-${randomUUID()}`;
    appendFileSync(process.env.GITHUB_OUTPUT, `model=${reviewModel(files)}\nprompt<<${end}\n${prompt}\n${end}\n`);
  } else console.log(prompt);
} else {
  const log = rest[0];
  const messages = log && existsSync(log) ? parseLog(readFileSync(log, "utf8")) : null;
  // What the checkout holds, so that a file printed from the shell counts as opened and a saved diff doesn't.
  const tracked = new Set(execFileSync("git", ["ls-files", "-z"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(Boolean));
  const summary = describeRun(messages, files, tracked).join("\n");
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  const { ok, problems } = judgeRun(messages, files, tracked);
  if (!ok) {
    console.log(`::error::Claude's review did not run in full: ${problems.join("; ")}. Run the job again.`);
    process.exit(1);
  }
}
