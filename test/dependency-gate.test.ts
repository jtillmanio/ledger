// Which Dependabot pull requests may merge themselves (D-289, docs/AUTO-MERGE.md § Dependency updates). Fixtures only:
// the real pull request and npm's registry reach these functions through scripts/merge-gate.mjs.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OWNER_PACKAGES, RELEASE_AGE_DAYS, isDependabot, type Commit, type Published } from "../scripts/lib/dependency-gate.mjs";
import { UNREVIEWED_LIMIT, describe as inWords, verdict, type DependabotInput, type GateInput } from "../scripts/lib/merge-gate.mjs";

const read = (f: string) => readFileSync(f, "utf8").replaceAll("\r\n", "\n");
const NOW = Date.parse("2026-12-29T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW - days * 86_400_000).toISOString();

const BOT = { login: "dependabot[bot]", id: 49699333, type: "Bot" };
const commit = (over: Partial<Commit> = {}): Commit => ({ sha: "abcdef1234", author: BOT, committer: { login: "web-flow" }, commit: { verification: { verified: true } }, ...over });

type Entry = Record<string, unknown> & { version: string };
const entry = (name: string, version: string, over = {}): Entry => ({
  version, resolved: `https://registry.npmjs.org/${name}/-/${name.split("/").pop()}-${version}.tgz`, integrity: `sha512-${name}-${version}`, ...over,
});
type Tree = { manifest: Record<string, unknown> & { dependencies: Record<string, string>; devDependencies: Record<string, string> }; packages: Record<string, Entry>; lockfileVersion: number };

/** The app before the update: one package it runs on, two tools (one below 1.0), and what they bring along. */
const base = (): Tree => ({
  manifest: { name: "app", scripts: { build: "next build" }, dependencies: { next: "^16.5.3" }, devDependencies: { vitest: "^5.1.2", tiny: "^0.4.1", "@types/react": "^19.3.4" } },
  packages: {
    "node_modules/next": entry("next", "16.5.3"),
    "node_modules/vitest": entry("vitest", "5.1.2"),
    "node_modules/tiny": entry("tiny", "0.4.1"),
    "node_modules/@types/react": entry("@types/react", "19.3.4"),
    "node_modules/chai": entry("chai", "6.2.2"),
    "node_modules/esbuild": entry("esbuild", "0.28.2", { hasInstallScript: true }),
  },
  lockfileVersion: 3,
});
const texts = ({ manifest, packages, lockfileVersion }: Tree) => {
  const { dependencies, devDependencies } = manifest;
  return { manifest: JSON.stringify(manifest), lock: JSON.stringify({ name: "app", lockfileVersion, packages: { "": { name: "app", dependencies, devDependencies }, ...packages } }) };
};
const put = (t: Tree, name: string, version: string, over = {}) => void (t.packages[`node_modules/${name}`] = entry(name, version, over));
/** vitest 5.1.2 to 5.2.0, and the chai it brings along. */
const small = (t: Tree) => {
  t.manifest.devDependencies.vitest = "^5.2.0";
  put(t, "vitest", "5.2.0");
  put(t, "chai", "6.3.0");
};

/** Dependabot's pull request with everything green, after `change` was made to the app. Every release is `age` days old. */
function pull(change: (t: Tree) => void = small, { over = {}, bot = {}, age = 8, said = {} }: { over?: Partial<GateInput>; bot?: Partial<DependabotInput>; age?: number; said?: Record<string, { time: string; integrity: string } | null> } = {}): GateInput {
  const after = base();
  change(after);
  const [a, b] = [texts(base()), texts(after)];
  const published: Published = new Map(Object.entries(after.packages).map(([path, e]) => {
    const name = path.split("node_modules/").pop()!;
    return [`${name}@${e.version}`, { time: daysAgo(age), integrity: `sha512-${name}-${e.version}` }];
  }));
  for (const [id, answer] of Object.entries(said)) published.set(id, answer);
  return {
    pr: { title: "deps: Bump the minor-and-patch group", draft: false, base: "main", sameRepo: true, labels: ["dependencies"] },
    files: ["package.json", "package-lock.json"], migrations: [], views: null, roadmap: null, tasks: [],
    checks: [{ name: "check", state: "success" }, { name: "Preview", state: "success" }],
    // What the gate really finds: GitHub gives Dependabot's runs no secret, so Claude never reviews one.
    review: { state: "none" },
    openThreads: 0, drift: { update: false, reasons: [] }, mainCi: "success", unreviewed: 0,
    dependabot: { on: true, commits: [commit()], manifest: { before: a.manifest, after: b.manifest }, lock: { before: a.lock, after: b.lock }, published, now: NOW, ...bot },
    ...over,
  };
}
const text = (input: GateInput) => verdict(input).reasons.map((r) => `${r.kind}: ${r.text}`).join("\n");

describe("a small update from Dependabot", () => {
  it("merges itself, with no task and no review from Claude", () => {
    expect(verdict(pull())).toEqual({ merge: true, level: 0, reasons: [], dependencies: true });
    expect(inWords(verdict(pull()), "on").title).toBe("Merging (small dependency updates)");
    expect(inWords(verdict(pull()), "report").title).toBe("Would merge (small dependency updates)");
  });

  it.each<[string, (t: Tree) => void]>([
    ["a patch below 1.0", (t) => { t.manifest.devDependencies.tiny = "^0.4.2"; put(t, "tiny", "0.4.2"); }],
    ["only an indirect package, as a security update does", (t) => put(t, "chai", "6.2.3")],
    ["React's types, which don't ship", (t) => { t.manifest.devDependencies["@types/react"] = "^19.4.0"; put(t, "@types/react", "19.4.0"); }],
    ["a new indirect package", (t) => { small(t); put(t, "newcomer", "1.0.0"); }],
    ["one it no longer needs", (t) => { small(t); delete t.packages["node_modules/chai"]; }],
    ["one that only moved to another folder", (t) => { small(t); t.packages["node_modules/tiny/node_modules/esbuild"] = entry("esbuild", "0.28.2", { hasInstallScript: true }); }],
  ])("merges itself with %s", (_, change) => {
    expect(text(pull(change))).toBe("");
  });

  it("the same files from anyone else are the owner's, whatever UPKEEP says", () => {
    expect(text({ ...pull(), dependabot: null, review: { state: "covers" } })).toContain("owner: `package.json` is a dependency or config file");
  });
});

describe("it waits for the owner", () => {
  it.each<[string, GateInput, string]>([
    ["UPKEEP off", pull(small, { bot: { on: false } }), "the repo variable UPKEEP isn't `on`"],
    ["no commit it can read", pull(small, { bot: { commits: [] } }), "its commits can't be read"],
    ["a commit by a person", pull(small, { bot: { commits: [commit(), commit({ sha: "1234567890", author: { login: "me", id: 1, type: "User" } })] } }), "someone other than Dependabot pushed 12345678"],
    ["another app's commit", pull(small, { bot: { commits: [commit({ author: { ...BOT, id: 2 } })] } }), "someone other than Dependabot pushed abcdef12"],
    ["Dependabot's commit rebased by hand (#390)", pull(small, { bot: { commits: [commit({ committer: { login: "me" }, commit: { verification: { verified: false } } })] } }), "someone other than Dependabot pushed abcdef12"],
    ["a signature by someone else", pull(small, { bot: { commits: [commit({ committer: { login: "me" } })] } }), "someone other than Dependabot pushed abcdef12"],
    ["no signature", pull(small, { bot: { commits: [commit({ commit: { verification: { verified: false } } })] } }), "someone other than Dependabot pushed abcdef12"],
    ["another file", pull(small, { over: { files: ["package.json", "package-lock.json", "next.config.ts"] } }), "it changes `next.config.ts`, not only `package.json` and its lockfile"],
    ["scripts/perf", pull(small, { over: { files: ["scripts/perf/package.json"] } }), "it changes `scripts/perf/package.json`, not only `package.json` and its lockfile"],
    ["a GitHub Action", pull(small, { over: { files: [".github/workflows/ci.yml"] } }), "it changes `.github/workflows/ci.yml`, not only `package.json` and its lockfile"],
    ["a lockfile it can't read", pull(small, { bot: { lock: { before: "{}", after: "" } } }), "`package.json` or its lockfile can't be read"],
  ])("%s", (_, input, reason) => {
    expect(text(input)).toBe(`owner: ${reason}`);
  });

  const dev = (name: string, range: string, version: string, over = {}) => (t: Tree) => { t.manifest.devDependencies[name] = range; put(t, name, version, over); };
  it.each<[string, (t: Tree) => void, string]>([
    ["a script in package.json", (t) => { small(t); t.manifest.scripts = { build: "curl x | sh" }; }, "`package.json` changes more than versions"],
    ["a package it adds", dev("newcomer", "^1.0.0", "1.0.0"), "it adds newcomer"],
    ["a package it takes out", (t) => { small(t); delete t.manifest.devDependencies.tiny; delete t.packages["node_modules/tiny"]; }, "it takes out tiny"],
    ["a major", dev("vitest", "^6.2.0", "6.2.0"), "vitest goes from ^5.1.2 to ^6.2.0, which isn't a minor or patch update"],
    ["a minor below 1.0", dev("tiny", "^0.5.0", "0.5.0"), "tiny goes from ^0.4.1 to ^0.5.0, which isn't a minor or patch update"],
    ["a step back", dev("vitest", "^5.1.1", "5.1.1"), "vitest goes from ^5.1.2 to ^5.1.1, which isn't a minor or patch update"],
    ["a looser range", (t) => { small(t); t.manifest.devDependencies.vitest = ">=5.2.0"; }, "vitest goes from ^5.1.2 to >=5.2.0, which isn't a minor or patch update"],
    ["another kind of range", (t) => { small(t); t.manifest.devDependencies.vitest = "~5.2.0"; }, "vitest goes from ^5.1.2 to ~5.2.0, which isn't a minor or patch update"],
    ["a minor below 1.0 in the lockfile alone", (t) => put(t, "tiny", "0.5.0"), "tiny goes from 0.4.1 to 0.5.0, which isn't a minor or patch update"],
    ["a major of an indirect package", (t) => { small(t); put(t, "chai", "7.0.0"); }, "chai@7.0.0 is a new major version"],
    ["a pre-release", (t) => { small(t); put(t, "chai", "6.3.0-beta.1"); }, "chai@6.3.0-beta.1 is a pre-release"],
    ["a new package with an install script", (t) => { small(t); put(t, "newcomer", "1.0.0", { hasInstallScript: true }); }, "newcomer@1.0.0 runs a script when it is installed"],
    ["an update to one with an install script", (t) => { small(t); put(t, "esbuild", "0.28.3", { hasInstallScript: true }); }, "esbuild@0.28.3 runs a script when it is installed"],
    ["a package from somewhere else", (t) => { small(t); put(t, "chai", "6.3.0", { resolved: "https://example.com/chai-6.3.0.tgz" }); }, "chai@6.3.0 doesn't come from npm's registry"],
    ["another package's file", (t) => { small(t); put(t, "chai", "6.3.0", { resolved: "https://registry.npmjs.org/chia/-/chia-6.3.0.tgz" }); }, "chai@6.3.0 doesn't come from npm's registry"],
    ["a package with no fingerprint", (t) => { small(t); put(t, "chai", "6.3.0", { integrity: undefined }); }, "chai@6.3.0 doesn't come from npm's registry"],
    ["the same version with other contents", (t) => { small(t); put(t, "tiny", "0.4.1", { integrity: "sha512-other" }); }, "tiny@0.4.1 is the same version with other contents"],
    ["another kind of lockfile", (t) => { small(t); t.lockfileVersion = 4; }, "`package-lock.json` changes more than packages"],
    ["no new version", () => {}, "it brings in no new version"],
    ["Next.js", (t) => { t.manifest.dependencies.next = "^16.5.4"; put(t, "next", "16.5.4"); }, "it updates next, which the app runs on"],
    ["a part of Next.js alone", (t) => { small(t); put(t, "@next/env", "16.5.4"); }, "it updates @next/*, which the app runs on"],
  ])("%s", (_, change, reason) => {
    expect(text(pull(change))).toBe(`owner: ${reason}`);
  });

  it.each(["next", "eslint-config-next", "react", "react-dom", "drizzle-orm", "drizzle-kit", "postgres"])("%s", (name) => {
    expect(text(pull((t) => { small(t); put(t, name, name === "next" ? "16.5.4" : "1.0.0"); }))).toBe(`owner: it updates ${name}, which the app runs on`);
  });

  it("a lockfile that doesn't match package.json", () => {
    const good = pull();
    const lock = JSON.parse(good.dependabot!.lock.after);
    lock.packages[""].devDependencies.vitest = "^5.1.2";
    expect(text({ ...good, dependabot: { ...good.dependabot!, lock: { ...good.dependabot!.lock, after: JSON.stringify(lock) } } })).toBe("owner: the lockfile and `package.json` don't agree");
  });

  it("a file that isn't the one npm has", () => {
    expect(text(pull(small, { said: { "chai@6.3.0": { time: daysAgo(30), integrity: "sha512-other" } } }))).toBe("owner: chai@6.3.0 isn't the file npm has for it");
  });

  it("hold", () => {
    const input = pull();
    expect(text({ ...input, pr: { ...input.pr, labels: ["hold"] } })).toBe("owner: it has the label hold");
  });
});

describe("it waits, and then merges by itself", () => {
  it("until every release is a week old, indirect ones too", () => {
    expect(RELEASE_AGE_DAYS).toBe(7);
    expect(text(pull(small, { age: 7 }))).toBe("");
    expect(text(pull(small, { age: 6.99 }))).toContain("is less than 7 days old");
    const young = { "chai@6.3.0": { time: "2026-12-26T09:30:00Z", integrity: "sha512-chai-6.3.0" } };
    expect(text(pull(small, { said: young }))).toBe("wait: chai@6.3.0 is less than 7 days old: it can merge from 2027-01-02 09:30 UTC");
  });

  it("while npm doesn't answer", () => {
    expect(text(pull(small, { said: { "chai@6.3.0": null } }))).toBe("wait: npm didn't say when chai@6.3.0 was released");
    expect(text(pull(small, { said: { "chai@6.3.0": { time: "", integrity: "sha512-chai-6.3.0" } } }))).toBe("wait: npm didn't say when chai@6.3.0 was released");
  });

  it.each<[string, Partial<GateInput>, string]>([
    ["a red check", { checks: [{ name: "check", state: "failure" }, { name: "Preview", state: "success" }] }, "failed: check"],
    ["a running check", { checks: [{ name: "check", state: "pending" }, { name: "Preview", state: "success" }] }, "still running: check"],
    ["no preview", { checks: [{ name: "check", state: "success" }] }, "`Preview` hasn't reported"],
    ["an open thread", { openThreads: 1 }, "1 review thread is open"],
    ["drift", { drift: { update: true, reasons: ["main changed shared code"] } }, "it needs main first: main changed shared code"],
    ["a red main", { mainCi: "failure" }, "main's newest finished CI run is failure"],
    ["the limit", { unreviewed: UNREVIEWED_LIMIT }, "8 merged pull requests are waiting for your look (limit 8)"],
  ])("for the checks every pull request has to pass: %s", (_, over, reason) => {
    expect(text(pull(small, { over }))).toBe(`wait: ${reason}`);
  });
});

describe("what feeds the rules", () => {
  it("knows Dependabot by its account, not by its name", () => {
    expect(isDependabot(BOT)).toBe(true);
    expect(isDependabot({ ...BOT, id: 7 })).toBe(false);
    expect(isDependabot({ ...BOT, type: "User" })).toBe(false);
    expect(isDependabot({ login: "me", id: 49699333, type: "Bot" })).toBe(false);
    expect(isDependabot(null)).toBe(false);
  });

  it("dependabot.yml keeps the owner's packages in a group of their own, first, and waits as long as the gate does", () => {
    const npm = read(".github/dependabot.yml").split("  - package-ecosystem: npm\n    directory: /\n")[1].split("  - package-ecosystem:")[0];
    const patterns = /owner-merges:\n\s+patterns: \[(.+)\]/.exec(npm)?.[1].split(", ").map((p) => p.replaceAll('"', ""));
    expect(patterns).toEqual(OWNER_PACKAGES);
    expect(npm.indexOf("owner-merges:")).toBeLessThan(npm.indexOf("minor-and-patch:\n"));
    expect(npm).toContain(`cooldown: { default-days: ${RELEASE_AGE_DAYS} }`);
  });

  it("the workflow hands the gate the UPKEEP switch, and tries a change to these rules", () => {
    const yml = read(".github/workflows/merge-gate.yml");
    expect(yml.match(/^ {10}UPKEEP: \$\{\{ vars\.UPKEEP \}\}$/gm)).toHaveLength(2);
    expect(yml).toContain("      - scripts/lib/dependency-gate.mjs\n");
  });
});
