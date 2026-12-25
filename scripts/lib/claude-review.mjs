// What claude-pr-review.yml asks of Claude, and whether Claude did it, as pure
// functions (D-278). scripts/claude-review.mjs feeds them the real pull request
// and the action's log; test/claude-review.test.ts feeds them fixtures.

/** The workflow whose own change makes the action skip itself. */
export const REVIEW_WORKFLOW = ".github/workflows/claude-pr-review.yml";

/**
 * Prose: docs, dumps and markdown anywhere. Narrower than ci-scope.mjs's
 * isDocsOnly on purpose: `.claude/` holds hooks and scripts, which have bugs.
 */
const PROSE = [/^docs\//, /^backups\//, /\.md$/i];

/** True when a changed path is not prose. An empty list counts as code: with nothing to go by, review it. */
export function changesCode(files) {
  return files.length === 0 || files.some((f) => !PROSE.some((re) => re.test(f)));
}

/** The model that reviews: Opus for code, Sonnet when only the project's rules are checked. */
export function reviewModel(files) {
  return changesCode(files) ? "opus" : "sonnet";
}

const REPORT_ONLY = `Report only: this pull request merged a while ago, and the checkout is today's code.
Do the passes, reporting only problems that are still in today's code, and post
nothing on GitHub. End with the findings, each with its file and line, its
trigger and what goes wrong, or say there are none.`;

/** The prompt: the instructions, then the pull request they are for. */
export function reviewPrompt(instructions, { repo, pr, code, report = false }) {
  const target = `Repository: ${repo}\nPull request: ${pr}\nChanges code: ${code ? "yes" : "no"}\n`;
  return `${instructions.trimEnd()}\n\n---\n\n${report ? `${REPORT_ONLY}\n\n` : ""}${target}`;
}

/** The action's log is one JSON array; `claude --output-format stream-json` prints an object a line. */
export function parseLog(text) {
  if (text.trimStart().startsWith("[")) return JSON.parse(text);
  return text.split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));
}

const isOpus = (model) => /opus/i.test(model ?? "");
const SHELLS = ["Bash", "PowerShell"];
const READERS = new Set(["cat", "nl", "head", "tail", "sed", "awk", "less"]);
const NONE = new Set();

/** A path as git lists it: forward slashes, from the checkout's root. */
const fromRoot = (path, root) => {
  const p = path.replaceAll("\\", "/").replace(/^\.\//, "");
  return root && p.startsWith(`${root}/`) ? p.slice(root.length + 1) : p;
};

/**
 * The files of the repository that a shell command prints: `cat a.ts`,
 * `sed -n '1,80p' a.ts`, `for f in a.ts b.ts; do cat "$f"; done`. Only paths
 * git tracks (`tracked`), so a diff saved to a file is not the code, and
 * searching (grep, rg) is not opening, as the Grep tool isn't either.
 */
export function shellFiles(command, tracked, root = "") {
  const parts = [[]];
  for (const [t] of command.replace(/\\\r?\n/g, " ").matchAll(/"[^"]*"|'[^']*'|[;&|\n]+|[^\s;&|"']+/g)) {
    if (/^[;&|\n]/.test(t)) parts.push([]);
    else parts.at(-1).push(t.replace(/^(["'])(.*)\1$/s, "$2"));
  }
  const loops = new Map();
  const found = new Set();
  const keep = (words) => words.map((w) => fromRoot(w, root)).filter((p) => tracked.has(p)).forEach((p) => found.add(p));
  for (const part of parts) {
    while (/^(do|then|else|time|[({])$/.test(part[0] ?? "")) part.shift();
    const [first, ...words] = part;
    if (first === "for" && words[1] === "in") loops.set(words[0], words.slice(2));
    if (!READERS.has(first)) continue;
    const args = words.filter((_, i) => !/^\d*>>?$/.test(words[i - 1] ?? ""));
    keep(args);
    for (const [name, list] of loops) if (args.some((a) => a === `$${name}` || a === `\${${name}}`)) keep(list);
  }
  return [...found];
}

/**
 * What a run did, from the messages the action logs: the models that wrote the
 * review, whether it read the diff, the files it opened, the comments it
 * posted. A tool call counts only when its result came back without an error.
 * A file counts as opened by Read or by a shell command that prints it
 * (`shellFiles`, which needs `tracked`, the paths git tracks): Claude Code
 * lets a session read either way.
 */
export function readRun(messages, tracked = NONE) {
  const answers = new Map();
  const calls = [];
  const models = new Set();
  for (const m of messages) {
    if (m?.type === "assistant" && !m.parent_tool_use_id && m.message?.model) models.add(m.message.model);
    const content = Array.isArray(m?.message?.content) ? m.message.content : [];
    for (const c of content) {
      if (c.type === "tool_use") calls.push({ id: c.id, name: c.name, input: c.input ?? {} });
      if (c.type === "tool_result") answers.set(c.tool_use_id, !c.is_error);
    }
  }
  const done = calls.filter((c) => answers.get(c.id));
  const shell = (re) => done.filter((c) => SHELLS.includes(c.name) && re.test(c.input.command ?? "")).length;
  const root = (messages.find((m) => m?.type === "system" && m.cwd)?.cwd ?? "").replaceAll("\\", "/");
  const opened = done.flatMap((c) => {
    if (c.name === "Read") return [fromRoot(c.input.file_path ?? "", root)];
    return SHELLS.includes(c.name) ? shellFiles(c.input.command ?? "", tracked, root) : [];
  });
  const tools = {};
  for (const c of done) tools[c.name] = (tools[c.name] ?? 0) + 1;
  const result = messages.findLast((m) => m?.type === "result");
  return {
    models: [...models],
    diffReads: shell(/\bgh pr diff\b/),
    filesRead: new Set(opened).size,
    tools,
    inlineComments: done.filter((c) => c.name === "mcp__github_inline_comment__create_inline_comment").length,
    summaries: shell(/\bgh pr comment\b/),
    cost: result?.total_cost_usd ?? null,
    denials: result?.permission_denials?.length ?? result?.permission_denials_count ?? 0,
  };
}

/**
 * Whether the review happened: `{ ok, problems, note }`. `messages` is null
 * when the action left no log, which is what it does when it skips itself. It
 * skips a pull request that changes this workflow (it only runs the version on
 * the default branch), so there that is a note, and anywhere else a failure.
 */
export function judgeRun(messages, files, tracked = NONE) {
  if (messages === null) {
    return files.includes(REVIEW_WORKFLOW)
      ? { ok: true, problems: [], note: `Not reviewed: this pull request changes ${REVIEW_WORKFLOW}, and the action skips those.` }
      : { ok: false, problems: ["the action left no log, so nothing shows that a review ran"], note: null };
  }
  const run = readRun(messages, tracked);
  const problems = [];
  if (run.diffReads === 0) problems.push("the diff was never read");
  if (changesCode(files)) {
    if (!run.models.some(isOpus)) problems.push("Opus did not do the review");
    if (run.filesRead === 0) problems.push("no file was opened, so the code around the change was not read");
  }
  if (run.inlineComments + run.summaries === 0) problems.push("nothing was posted on the pull request");
  return { ok: problems.length === 0, problems, note: null };
}

/** The run in markdown, for the job summary. */
export function describeRun(messages, files, tracked = NONE) {
  const verdict = judgeRun(messages, files, tracked);
  if (messages === null) return [verdict.note ?? `**No review:** ${verdict.problems.join("; ")}.`];
  const run = readRun(messages, tracked);
  return [
    verdict.ok ? "**Reviewed.**" : `**Not a full review:** ${verdict.problems.join("; ")}.`,
    `- Changes code: ${changesCode(files) ? "yes" : "no"}`,
    `- Model: ${run.models.join(", ") || "none"}`,
    `- Read: the diff ${run.diffReads === 1 ? "once" : `${run.diffReads} times`}, ${run.filesRead} files`,
    `- Tools: ${Object.entries(run.tools).map(([name, n]) => `${name} ${n}`).join(", ") || "none"}`,
    `- Posted: ${run.inlineComments} inline, ${run.summaries} summary`,
    `- Tool calls denied: ${run.denials}`,
    `- Cost: ${run.cost === null ? "unknown" : `$${run.cost.toFixed(2)}`}`,
  ];
}
