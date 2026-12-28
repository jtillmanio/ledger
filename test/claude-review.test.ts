// Claude's pull request review (D-278): the prompt it gets, and the check that
// fails the job when no real review ran.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { changesCode, describeRun, judgeRun, parseLog, readRun, REVIEW_WORKFLOW, reviewModel, reviewPrompt, shellFiles } from "../scripts/lib/claude-review.mjs";

const CODE = ["src/lib/date.ts"];
const PROSE = ["docs/STATUS.md", "CLAUDE.md"];
const INLINE = "mcp__github_inline_comment__create_inline_comment";
const OPUS = "claude-opus-5-6";
const SONNET = "claude-sonnet-5-6";

let n = 0;
/** One tool call by `model` and its answer. */
function call(name: string, input: object, { model = OPUS, error = false, parent = null as string | null } = {}) {
  const id = `t${++n}`;
  return [
    { type: "assistant", parent_tool_use_id: parent, message: { model, content: [{ type: "tool_use", id, name, input }] } },
    { type: "user", parent_tool_use_id: parent, message: { content: [{ type: "tool_result", tool_use_id: id, is_error: error }] } },
  ];
}
const diff = (o = {}) => call("Bash", { command: "gh pr diff 1" }, o);
const read = (o = {}) => call("Read", { file_path: "src/lib/date.ts" }, o);
const comment = (o = {}) => call("Bash", { command: "gh pr comment 1 --body 'No issues found.'" }, o);
const end = { type: "result", total_cost_usd: 1.2 };

describe("the check after the review", () => {
  it("passes when Opus read the diff and the code, and posted", () => {
    expect(judgeRun([...diff(), ...read(), ...comment(), end], CODE)).toEqual({ ok: true, problems: [], note: null });
    expect(judgeRun([...diff(), ...read(), ...call(INLINE, {}), end], CODE).ok).toBe(true);
  });

  it("fails a Sonnet run that said No issues found from the diff alone, as 326 did", () => {
    const o = { model: SONNET };
    expect(judgeRun([...diff(o), ...comment(o), end], CODE).problems).toEqual([
      "Opus did not do the review",
      "no file was opened, so the code around the change was not read",
    ]);
  });

  it("does not count Opus in an agent as Opus doing the review", () => {
    const o = { model: SONNET };
    expect(judgeRun([...diff(o), ...read({ parent: "t1" }), ...comment(o), end], CODE).problems).toEqual(["Opus did not do the review"]);
  });

  it.each([
    ["the diff was denied", [...diff({ error: true }), ...read(), ...comment()], "the diff was never read"],
    ["the comment was denied", [...diff(), ...read(), ...comment({ error: true })], "nothing was posted on the pull request"],
  ])("fails when %s", (_, messages, problem) => {
    expect(judgeRun([...messages, end], CODE).problems).toEqual([problem]);
  });

  it("counts a file printed from the shell, as the runner's reviews do, and names the tools", () => {
    const tracked = new Set(["src/lib/date.ts"]);
    const cat = call("Bash", { command: "cat src/lib/date.ts" });
    expect(judgeRun([...diff(), ...cat, ...comment(), end], CODE, tracked)).toEqual({ ok: true, problems: [], note: null });
    expect(describeRun([...diff(), ...cat, ...comment(), end], CODE, tracked)).toContain("- Tools: Bash 3");
    const unread = "no file was opened, so the code around the change was not read";
    const denied = call("Bash", { command: "cat src/lib/date.ts" }, { error: true });
    expect(judgeRun([...diff(), ...denied, ...comment(), end], CODE, tracked).problems).toEqual([unread]);
    const saved = call("Bash", { command: "gh pr diff 1 > /tmp/pr.diff; cat /tmp/pr.diff" });
    expect(judgeRun([...saved, ...comment(), end], CODE, tracked).problems).toEqual([unread]);
  });

  it("counts a file once, by its full path or from the root", () => {
    const start = { type: "system", subtype: "init", cwd: "/work/ledger" };
    const full = call("Read", { file_path: "/work/ledger/src/lib/date.ts" });
    const cat = call("Bash", { command: "cat src/lib/date.ts" });
    expect(readRun([start, ...full, ...cat], new Set(["src/lib/date.ts"])).filesRead).toBe(1);
  });

  it.each([
    ["cat a.ts b.ts", ["a.ts", "b.ts"]],
    ["cd /w && sed -n '1,80p;90,99p' /w/a.ts | head -50", ["a.ts"]],
    ["head -n 40 ./a.ts 2>/dev/null; tail -5 \"b.ts\"", ["a.ts", "b.ts"]],
    ["for f in a.ts b.ts; do echo $f; cat \"$f\"; done", ["a.ts", "b.ts"]],
    ["for f in a.ts b.ts; do wc -l $f; done; cat c.ts", []],
    ["gh pr diff 1 -- a.ts | head -200", []],
    ["grep -n date a.ts; rg date b.ts; wc -l a.ts", []],
    ["echo cat a.ts", []],
    ["cat other.txt > a.ts", []],
  ])("reads the files out of `%s`", (command, files) => {
    expect(shellFiles(command, new Set(["a.ts", "b.ts"]), "/w")).toEqual(files);
  });

  it("lets Sonnet check the rules alone when only prose changed", () => {
    const o = { model: SONNET };
    expect(judgeRun([...diff(o), ...comment(o), end], PROSE).ok).toBe(true);
  });

  it("fails when the action left no log, unless the pull request changes this workflow", () => {
    expect(judgeRun(null, CODE).ok).toBe(false);
    expect(judgeRun(null, [...CODE, REVIEW_WORKFLOW])).toMatchObject({ ok: true, note: expect.stringContaining("Not reviewed") });
  });

  it("says in the job summary what ran", () => {
    const lines = describeRun([...diff(), ...read(), ...read(), ...comment(), end], CODE).join("\n");
    expect(lines).toContain("**Reviewed.**");
    expect(lines).toContain("Read: the diff once, 1 files");
    expect(lines).toContain("Cost: $1.20");
    expect(describeRun([...comment(), end], CODE)[0]).toContain("Not a full review");
  });

  it("reads the action's array and the command line's lines alike", () => {
    const messages = [...diff(), ...read(), end];
    const lines = messages.map((m) => JSON.stringify(m)).join("\n");
    expect(readRun(parseLog(lines))).toEqual(readRun(parseLog(JSON.stringify(messages))));
  });
});

describe("the prompt", () => {
  it("counts hooks, scripts and workflows as code, and markdown as prose", () => {
    expect(changesCode(PROSE)).toBe(false);
    expect(changesCode([".claude/hooks/guard-destructive.ps1"])).toBe(true);
    expect(changesCode([REVIEW_WORKFLOW])).toBe(true);
    expect(changesCode([...PROSE, ...CODE])).toBe(true);
    expect(changesCode([])).toBe(true);
    expect(reviewModel(PROSE)).toBe("sonnet");
    expect(reviewModel(CODE)).toBe("opus");
  });

  it("ends with the pull request, and says to post nothing only for a report", () => {
    const target = { repo: "o/r", pr: "7", code: true };
    expect(reviewPrompt("Do it.\n", target)).toBe("Do it.\n\n---\n\nRepository: o/r\nPull request: 7\nChanges code: yes\n");
    expect(reviewPrompt("Do it.", { ...target, report: true })).toMatch(/post\s+nothing on GitHub/);
  });

  it("says that a script, a search or a saved diff is not opening a file, as the check has it", () => {
    const text = readFileSync(".github/claude-review.md", "utf8").replace(/\s+/g, " ");
    expect(text).toContain("open the changed source files with Read");
    expect(text).toContain("a script that compares files, a search or a saved diff doesn't count as opening one");
  });

  it("says how to post, and lets a bug depend on inputs or state", () => {
    const text = readFileSync(".github/claude-review.md", "utf8");
    expect(text).toContain("`gh pr comment`");
    expect(text).toContain("this input, this state or this order of events");
    expect(text).toContain(INLINE);
    expect(text).not.toMatch(/don't report[^#]*depend[^#]*(inputs|state)/i);
  });
});

describe("claude-pr-review.yml", () => {
  const workflow = readFileSync(REVIEW_WORKFLOW, "utf8");

  it("checks the run after the action, with the action's own log", () => {
    const action = workflow.indexOf("uses: anthropics/claude-code-action@v1");
    const check = workflow.indexOf("node scripts/claude-review.mjs check");
    expect(action).toBeGreaterThan(-1);
    expect(check).toBeGreaterThan(action);
    expect(workflow).toContain("--model ${{ steps.prompt.outputs.model }} ");
    expect(workflow).toContain("LOG: ${{ steps.review.outputs.execution_file }}");
  });

  it("allows every tool the instructions need", () => {
    const allowed = /--allowedTools "([^"]+)"/.exec(workflow)![1].split(",");
    for (const tool of ["Read", "Grep", "Glob", INLINE, "Bash(gh pr view:*)", "Bash(gh pr diff:*)", "Bash(gh pr comment:*)"]) {
      expect(allowed).toContain(tool);
    }
  });
});
