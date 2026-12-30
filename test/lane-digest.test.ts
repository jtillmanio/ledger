// What the lanes took, in numbers (D-295, docs/AUTO-MERGE.md § The lane script): read from made-up logs, kept when a
// log goes after 30 days, and with nothing in it that a session said.
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { laneDigest, laneNumbers, sessionNumbers, tidyLogs, type LaneNumbers } from "../scripts/lib/lane-digest.mjs";

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const NOW = Date.parse("2027-01-31T12:00:00Z");
const SECRET = "the owner's private words";

/** A session's log: its commands, each with the minutes it took, and the usage it ended with. */
function log(at: number, { session = "s-1", usage = 2, minutes = 30, commands = [] as [string, number][], extra = [] as object[] } = {}) {
  return [
    { type: "system", subtype: "init", session_id: session, timestamp: new Date(at).toISOString() },
    { type: "assistant", message: { content: [{ type: "text", text: SECRET }] } },
    ...commands.flatMap(([command, took], i) => [
      { type: "assistant", message: { content: [{ type: "tool_use", id: `c${i}`, input: { command, description: SECRET } }] } },
      { type: "system", subtype: "task_notification", tool_use_id: `c${i}`, status: "completed", duration_ms: took * MIN },
    ]),
    ...extra,
    { type: "result", total_cost_usd: usage, result: SECRET, timestamp: new Date(at + minutes * MIN).toISOString() },
  ].map((e) => JSON.stringify(e)).join("\n");
}
const nameOf = (id: string, at: number) => `${id}-${new Date(at).toISOString().replace(/[:.]/g, "-")}.jsonl`;
function folder(logs: [string, number, string][]) {
  const dir = mkdtempSync(join(tmpdir(), "lane-digest-"));
  for (const [id, at, text] of logs) writeFileSync(join(dir, nameOf(id, at)), text);
  return dir;
}
const logs = (dir: string) => readdirSync(dir).filter((f) => f.endsWith(".jsonl"));

describe("one session's log", () => {
  it("gives its time, its usage, and each check once, as the widest it holds", () => {
    const n = sessionNumbers(log(NOW, { usage: 3, commands: [["npx tsc --noEmit", 1], ["npm run lint && npx tsc --noEmit && npm run test:no-e2e", 9], ["npx vitest run test/a.test.ts", 0.5], ['git commit -m "run npm run lint"', 2], ["ls", 1]] }));
    expect(n).toMatchObject({ session: "s-1", from: NOW, to: NOW + 30 * MIN, usage: 3 });
    expect(n.checks).toEqual([["types", MIN], ["everything", 9 * MIN], ["some tests", MIN / 2]]);
  });

  it("counts what went wrong, and reads past a line that was cut off", () => {
    const extra = [{ type: "system", subtype: "compact_boundary" }, { type: "system", subtype: "permission_denied" }, { type: "system", subtype: "permission_denied" }, { type: "system", subtype: "task_started", task_type: "local_agent" }];
    expect(sessionNumbers(`${log(NOW, { extra })}\n{"type":"assi`)).toMatchObject({ compactions: 1, refused: 2, subagents: 1 });
    expect(sessionNumbers("")).toMatchObject({ from: null, usage: 0, checks: [] });
  });
});

describe("the logs on the PC", () => {
  it("go after 30 days, once their numbers are kept, and nothing else goes with them", () => {
    const dir = folder([["TASK-1", NOW - 31 * DAY, log(NOW - 31 * DAY)], ["TASK-2", NOW - 29 * DAY, log(NOW - 29 * DAY)]]);
    for (const other of ["state.json", "a-note.md", "TASK-1-notes.jsonl"]) writeFileSync(join(dir, other), "x");
    const before = laneNumbers(dir);
    expect(existsSync(join(dir, "numbers.json"))).toBe(false); // Looking keeps nothing: a dry run may look.
    tidyLogs(dir, NOW);
    expect(logs(dir).sort()).toEqual(["TASK-1-notes.jsonl", nameOf("TASK-2", NOW - 29 * DAY)].sort());
    expect(readdirSync(dir)).toEqual(expect.arrayContaining(["state.json", "a-note.md"]));
    expect(laneNumbers(dir)).toEqual(before);
    expect(Object.values(laneNumbers(dir)).map((n) => n.id).sort()).toEqual(["TASK-1", "TASK-2"]);
  });

  it("a folder that isn't there has no numbers", () => {
    expect(laneNumbers(join(tmpdir(), "no-such-lane"))).toEqual({});
  });
});

describe("the digest", () => {
  const numbers = (list: [string, number, string][]): LaneNumbers => laneNumbers(folder(list));
  const past = (id: string, tally: Record<string, number>, pr = 11) => ({ id, from: NOW - DAY, to: NOW - DAY, pr, spent: 0, tally });

  it("holds numbers and task IDs, never a word of a session, and usage only as a share", () => {
    const text = laneDigest([{ lane: "music", numbers: numbers([["TASK-1", NOW - DAY, log(NOW - DAY, { usage: 6, commands: [["npm run lint", 1]] })], ["TASK-2", NOW - 2 * DAY, log(NOW - 2 * DAY, { usage: 2, session: "s-2" })]]), past: [past("TASK-1", { red: 2, crashes: 1 })] }], NOW);
    expect(text).toContain("| music | TASK-1 | #11 | 75% | 30 min | 1 | 2 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 0 |");
    expect(text).toContain("| music | TASK-2 | – | 25% | 30 min | 1 | – |");
    expect(text).toContain("| lint | 60 s (1×) | – |");
    expect(text).not.toContain(SECRET);
    expect(text).not.toMatch(/\$|usd/i);
  });

  it("counts a session that went on in a second log once, though its usage is told from its beginning", () => {
    const text = laneDigest([{ lane: "music", past: [], numbers: numbers([
      ["TASK-1", NOW - 3 * DAY, log(NOW - 3 * DAY, { usage: 5 })], ["TASK-1", NOW - 2 * DAY, log(NOW - 2 * DAY, { usage: 8 })], ["TASK-2", NOW - DAY, log(NOW - DAY, { usage: 8, session: "s-2" })],
    ]) }], NOW);
    expect(text).toMatch(/TASK-1 \| – \| 50% \| 1\.0 h \| 1 \|/);
  });

  it("leaves out tasks older than 30 days, and sets the checks beside the 30 days before", () => {
    const lint = (at: number, took: number): [string, number, string] => ["TASK-1", at, log(at, { session: `s-${at}`, commands: [["npm run lint", took]] })];
    const text = laneDigest([{ lane: "music", past: [], numbers: numbers([lint(NOW - 40 * DAY, 3), lint(NOW - 5 * DAY, 1), lint(NOW - 4 * DAY, 1.5), lint(NOW - 70 * DAY, 9)]) }], NOW);
    expect(text).toContain("| lint | 75 s (2×) | 3.0 min (1×) |");
    expect(text).toMatch(/TASK-1 \| – \| 100% \| 1\.0 h \| 2 \|/);
    expect(laneDigest([], NOW)).toBe("");
  });
});
