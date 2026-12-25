import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The guard hooks match a file's path from the project root. A session started
// in the main checkout sees a worktree's files as `.claude/worktrees/<name>/…`,
// which a plain pattern such as `design/tokens.css` never matches.
const kit = JSON.parse(readFileSync(".claude/kit.json", "utf8")) as {
  protectedPaths: { pattern: string }[];
  largeFiles: { pattern: string }[];
};

describe("the guards in .claude/kit.json reach into worktrees", () => {
  it("pairs every protected path with its worktree copy", () => {
    // Both are needed: guard-destructive.ps1 finds a protected file inside a
    // folder being deleted by the pattern's literal start, so a leading `*` would not do.
    const patterns = kit.protectedPaths.map((r) => r.pattern);
    const plain = patterns.filter((p) => !p.startsWith("*") && !p.startsWith(".claude/worktrees/"));
    expect(plain).toContain("design/tokens.css");
    expect(plain.filter((p) => !patterns.includes(`.claude/worktrees/*/${p}`))).toEqual([]);
  });

  it("starts every large file pattern with a wildcard", () => {
    expect(kit.largeFiles.length).toBeGreaterThan(0);
    expect(kit.largeFiles.map((r) => r.pattern).filter((p) => !p.startsWith("*"))).toEqual([]);
  });
});
