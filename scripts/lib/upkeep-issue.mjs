// The one Upkeep issue (D-291, docs/UPKEEP.md): what it says, and what to do to
// it this week. Pure but for the `write` it is given: scripts/upkeep.mjs passes
// GitHub's API, test/upkeep.test.ts a fake one.
import { createHash } from "node:crypto";
import { leaks, marker, markerOf, quiet } from "./lane-issues.mjs";

export const TITLE = "Upkeep";
/** What a finding is known by (upkeep-findings.mjs). It lives here because the lane script loads this file, and that one loads typescript. */
export const keyOf = (f) => `${f.kind} ${f.name}`;
const SECTIONS = [
  ["CI got slower", ["slowdown"]],
  ["Unused code", ["file", "export", "type", "script"]],
  ["Unused pages and routes", ["route"]],
  ["Packages", ["package", "package not in package.json", "import that leads nowhere", "command not in package.json"]],
  ["Environment variables", ["environment variable"]],
];
// GitHub refuses a body over 65,536 characters.
const ROWS = 60;

const id = (f) => createHash("sha256").update(keyOf(f)).digest("hex").slice(0, 12);
const line = (f) => {
  const name = f.kind === "slowdown" ? f.name[0].toUpperCase() + f.name.slice(1) : `\`${f.name}\``;
  const kind = ["slowdown", "route", "environment variable", "file"].includes(f.kind) ? "" : ` (${f.kind})`;
  const where = f.where.length ? `, in ${f.where.map((w) => `\`${w}\``).join(" and ")}` : "";
  return `- ${name}${kind}${where}${f.note ? `: ${f.note}` : ""}`;
};
const list = (findings) => [...findings.slice(0, ROWS).map(line), ...(findings.length > ROWS ? [`- and ${findings.length - ROWS} more, in the run's log`] : [])].join("\n");

/** What the run's log says of the unused things: every one, since the issue stops at ROWS a section. The log is public too. */
export function unusedLog({ fresh, known, gone }) {
  const lines = [
    `Unused things: ${fresh.length} new, ${known.length} already known.`,
    ...fresh.map((f) => `  new: ${keyOf(f)}${f.where.length ? `, in ${f.where.join(" and ")}` : ""}`),
    ...known.map((f) => `  known: ${keyOf(f)} (${f.by})`),
    ...gone.map((k) => `  no longer found, so it can leave scripts/upkeep-baseline.json: ${k}`),
  ];
  const held = leaks(lines.join("\n"));
  if (held.length) throw new Error(`the log would hold ${held.join(" and ")}`);
  return lines;
}

export function issueBody({ repo, findings }) {
  const file = (path) => `https://github.com/${repo}/blob/main/${path}`;
  const parts = SECTIONS.flatMap(([title, kinds]) => {
    const held = findings.filter((f) => kinds.includes(f.kind));
    return held.length ? [`### ${title}`, list(held)] : [];
  });
  return quiet([
    `What the weekly check found that nothing else tracks yet ([how it works](${file("docs/UPKEEP.md")})). It only reports: nothing was changed.`,
    ...(parts.length ? parts : ["Nothing is left."]),
    `**To clear an entry,** fix it, or accept it in [\`scripts/upkeep-baseline.json\`](${file("scripts/upkeep-baseline.json")}) with a reason. Close this issue to put it away until something new turns up.`,
    marker("upkeep", findings.map(id).join(" ") || "none"),
  ].join("\n\n"));
}

/** The kind of an entry whose line doesn't name one, by its heading. */
const KIND_OF = { "Unused code": "file", "Unused pages and routes": "route", "Environment variables": "environment variable" };
/** The entries an issue's text holds, `line` read back: the cleanup job's work (upkeep-jobs.mjs). A slowdown isn't one. */
export function entriesOf(body) {
  let kind = "";
  return body.replaceAll("\r\n", "\n").replaceAll("\u200b", "").split("\n").flatMap((l) => {
    const title = l.match(/^### (.+)$/)?.[1];
    if (title) kind = KIND_OF[title] ?? "";
    const m = l.match(/^- `([^`]+)`(?: \(([^)]+)\))?(?:, in ((?:`[^`]+`(?: and )?)+))?(?:: (.*))?$/);
    return m && (m[2] ?? kind) ? [{ kind: m[2] ?? kind, name: m[1], where: [...(m[3] ?? "").matchAll(/`([^`]+)`/g)].map((w) => w[1]), note: m[4] ?? "" }] : [];
  });
}

/** The slowdowns an issue's text holds, as it says them: the speed job's work. */
export function slowdownsOf(body) {
  const [, part = ""] = body.replaceAll("\r\n", "\n").replaceAll("\u200b", "").split(/^### CI got slower$/m);
  return part.split(/^### |^\*\*/m)[0].split("\n").filter((l) => l.startsWith("- ")).map((l) => l.slice(2));
}

/** The workflow's own issue among those it opened, the oldest first. */
export const upkeepIssue = (issues) => issues.filter((i) => !i.pull_request && i.title === TITLE && markerOf(i.body, "upkeep") !== null).sort((a, b) => a.number - b.number)[0] ?? null;

/**
 * What to do to the issue, in order. Nothing when it already says all of it.
 * Only something new makes a comment, which is what notifies the owner: editing
 * the text notifies nobody. The comment comes first, so that a run that fails
 * there tells it again next week.
 */
export function plan({ issue, findings, owner, repo }) {
  const body = issueBody({ repo, findings });
  if (!issue) {
    return findings.length ? [{ do: "open", title: TITLE, body: `@${owner}\n\n${body}` }] : [];
  }
  const told = markerOf(issue.body, "upkeep").split(" ");
  const fresh = findings.filter((f) => !told.includes(id(f)));
  const state = fresh.length ? "open" : findings.length ? issue.state : "closed";
  const steps = [];
  if (!issue.locked) steps.push({ do: "lock" });
  if (fresh.length) steps.push({ do: "comment", body: `@${owner}\n\n**New this week**\n\n${quiet(list(fresh))}` });
  if (state !== issue.state || body !== issue.body.replaceAll("\r\n", "\n").replace(`@${owner}\n\n`, "")) steps.push({ do: "update", state, body });
  return steps;
}

/** Does it. `write(path, method, body)` is a call to the repo's API. Refuses a text that must not be public. */
export function carryOut(steps, { issue, write }) {
  const held = steps.flatMap((s) => leaks(s.body ?? ""));
  if (held.length) throw new Error(`the text holds ${[...new Set(held)].join(" and ")}, and the issue would be public`);
  let number = issue?.number;
  for (const s of steps) {
    if (s.do === "open") {
      number = write("issues", "POST", { title: s.title, body: s.body }).number;
      // Only people with write access can comment: the repo is public.
      write(`issues/${number}/lock`, "PUT");
    }
    if (s.do === "lock") write(`issues/${number}/lock`, "PUT");
    if (s.do === "comment") write(`issues/${number}/comments`, "POST", { body: s.body });
    if (s.do === "update") write(`issues/${number}`, "PATCH", { body: s.body, state: s.state });
  }
  return number;
}
