// Lanes and auto-merge (D-287): docs/AUTO-MERGE.md is the one home of the rules. The files that point there still
// do, and every task's `lane` and `merge` hold a value the merge gate can read.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(f, "utf8").replaceAll("\r\n", "\n");

/** A task file's front matter, comments stripped as lib-tasks.ps1 strips them. */
function frontMatter(text: string): Record<string, string> {
  const block = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? "";
  return Object.fromEntries(
    [...block.matchAll(/^([A-Za-z_]+)[ \t]*:[ \t]*(.*)$/gm)].map((m) => [m[1], m[2].replace(/(^|\s+)#\s.*$/, "").trim()]),
  );
}

/** What is wrong with a task's lane fields, or null. A missing or empty `merge` means `owner`. */
function laneProblem(fm: Record<string, string>): string | null {
  const merge = fm.merge || "owner";
  if (!/^(owner|[1-4])$/.test(merge)) return `merge is '${merge}'`;
  if (fm.lane && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(fm.lane)) return `lane is '${fm.lane}'`;
  if (merge !== "owner" && !fm.lane) return `merge is ${merge} but no lane runs it`;
  return null;
}

describe("lanes and auto-merge (D-287)", () => {
  it("the rules files point at docs/AUTO-MERGE.md", () => {
    for (const f of [
      "CLAUDE.md",
      ".claude/rules/git.md",
      "docs/GIT-PR.md",
      ".claude/project/implement-task.md",
      ".claude/project/new-task.md",
      ".claude/project/spec-reviewer.md",
    ]) {
      expect(read(f), f).toContain("AUTO-MERGE.md");
    }
  });

  it("the template leaves a new task to the owner, in no lane", () => {
    const fm = frontMatter(read("docs/tasks/_TEMPLATE.md"));
    expect(fm).toMatchObject({ lane: "", merge: "owner" });
  });

  it("reads the fields as the gate must", () => {
    expect(laneProblem({})).toBeNull();
    expect(laneProblem({ lane: "", merge: "owner" })).toBeNull();
    expect(laneProblem({ lane: "db-split", merge: "2" })).toBeNull();
    expect(laneProblem({ lane: "music", merge: "owner" })).toBeNull();
    expect(laneProblem({ lane: "music", merge: "5" })).toBe("merge is '5'");
    expect(laneProblem({ lane: "music", merge: "auto" })).toBe("merge is 'auto'");
    expect(laneProblem({ lane: "Music tasks", merge: "2" })).toBe("lane is 'Music tasks'");
    expect(laneProblem({ lane: "", merge: "2" })).toBe("merge is 2 but no lane runs it");
  });

  it("every open task holds a lane and merge value the gate can read", () => {
    const dir = "docs/tasks";
    const files = readdirSync(dir).filter((f) => /^TASK-\d+.*\.md$/.test(f));
    const bad = files.flatMap((f) => laneProblem(frontMatter(read(join(dir, f)))) ?? []);
    expect(bad).toEqual([]);
  });
});
