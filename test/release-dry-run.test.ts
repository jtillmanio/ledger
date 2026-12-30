import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dryRunCommand, dryRunProblem, unsafeSteps } from "../scripts/lib/release-dry-run.mjs";

const read = (path: string) => readFileSync(path, "utf8").replaceAll("\r\n", "\n");
const yml = read(".github/workflows/release.yml");
const change = (from: string, to: string) => {
  expect(yml).toContain(from);
  return yml.replace(from, () => to);
};

describe("unsafeSteps: what a dry run of a branch's release.yml would do", () => {
  it("finds nothing in the one on this branch", () => {
    expect(unsafeSteps(yml)).toEqual([]);
    expect(unsafeSteps(yml.replaceAll("\n", "\r\n"))).toEqual([]);
  });

  it.each([
    ["a step that lost its condition", "      - name: Promote\n        if: ${{ !inputs.dry_run && !inputs.build_only }}\n", "      - name: Promote\n", ["Promote"]],
    ["a condition that lets a dry run through", "      - name: Smoke test\n        if: ${{ !inputs.dry_run && !inputs.build_only }}", "      - name: Smoke test\n        if: ${{ !inputs.dry_run && !inputs.build_only || always() }}", ["Smoke test"]],
    ["a new step without one", "      - run: npm ci\n", "      - run: npm ci\n      - run: npx drizzle-kit migrate\n", ["- run: npx drizzle-kit migrate"]],
    ["a new action without one", "      - run: npm ci\n", "      - run: npm ci\n      - uses: some/action@v1\n", ["- uses: some/action@v1"]],
    ["more than plan in the plan step", "run: node scripts/release.mjs plan", "run: node scripts/release.mjs plan && node scripts/release.mjs promote", ["Plan"]],
    ["a script written over several lines", "run: node scripts/release.mjs plan", "run: |\n          node scripts/release.mjs plan", ["Plan"]],
  ])("names %s", (_, from, to, names) => {
    expect(unsafeSteps(change(from, to))).toEqual(names);
  });

  it("refuses a file it can't read, or one with a second job", () => {
    expect(unsafeSteps("name: Release\n")).toHaveLength(1);
    expect(unsafeSteps(`${yml}\n  more:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm ci\n`)).toHaveLength(1);
  });
});

describe("dryRunProblem", () => {
  const ok = { branch: "chore/x", head: "a".repeat(40), pushed: "a".repeat(40), yml, busy: 0 };

  it("lets a pushed branch start one, as a dry run and nothing more", () => {
    expect(dryRunProblem(ok)).toBeNull();
    expect(dryRunCommand("chore/x")).toEqual(["workflow", "run", "release.yml", "--ref", "chore/x", "-f", "dry_run=true", "-f", "build_only=false"]);
  });

  it.each([
    ["main", { branch: "main" }, /not on main/],
    ["no branch", { branch: "" }, /detached HEAD/],
    ["a branch GitHub doesn't have", { pushed: null }, /push it first/],
    ["a branch GitHub has another commit of", { pushed: "b".repeat(40) }, /GitHub has bbbbbbb/],
    ["a release.yml that would do more", { yml: yml.replaceAll("!inputs.dry_run && ", "") }, /The owner starts this one/],
    ["a Release run under way", { busy: 1 }, /running or queued/],
  ])("refuses %s", (_, over, why) => {
    expect(dryRunProblem({ ...ok, ...over })).toMatch(why);
  });
});

it("is the one way Claude starts Release: the command itself stays denied", () => {
  const { allow, deny } = JSON.parse(read(".claude/settings.json")).permissions as { allow: string[]; deny: string[] };
  for (const shell of ["Bash", "PowerShell"]) {
    expect(allow).toContain(`${shell}(npm run release:dry-run)`);
    expect(deny).toContain(`${shell}(gh workflow run release.yml*)`);
  }
  expect(JSON.parse(read("package.json")).scripts["release:dry-run"]).toBe("node scripts/release-dry-run.mjs");
});
