import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  autoAssignProblem, build, buildOf, buildOnlyProblem, buildRequest, chooseBuild, live, waitForCi, type BuildIo, type CiVerdict, type Deployment,
} from "../scripts/lib/release-build.mjs";

const [TIP, OLD, PREVIEW] = ["c".repeat(40), "a".repeat(40), "f".repeat(40)];
const made = (sha: string, created: number, over: Partial<Deployment> = {}): Deployment =>
  ({ url: `ledger-${created}.vercel.app`, target: "production", readyState: "READY", created, meta: { githubCommitSha: sha }, ...over });

describe("chooseBuild: what a release puts live", () => {
  const main = (files: string[] | null) => ({ tip: TIP, onMain: (sha: string) => sha !== PREVIEW, changed: () => files });

  it("reuses the newest finished build when only docs, tests or tooling changed since", () => {
    const list = [made(OLD, 1), made(OLD, 2)];
    expect(chooseBuild(list, main(["docs/STATUS.md", "scripts/release.mjs"]))).toEqual({ sha: OLD, url: "https://ledger-2.vercel.app" });
    expect(chooseBuild([made(TIP, 3)], main([]))).toEqual({ sha: TIP, url: "https://ledger-3.vercel.app" });
  });

  it("wants main's tip built when the app changed since, git can't say, or there is none", () => {
    const wanted = { sha: TIP, url: null };
    expect(chooseBuild([made(OLD, 1)], main(["src/app/page.tsx"]))).toEqual(wanted);
    expect(chooseBuild([made(OLD, 1)], main(null))).toEqual(wanted);
    expect(chooseBuild([], main([]))).toEqual(wanted);
  });

  it("never takes a preview, an unfinished or failed build, or a commit main doesn't hold", () => {
    const list = [
      made(OLD, 1, { target: null }), made(OLD, 2, { readyState: "BUILDING" }), made(OLD, 3, { readyState: "ERROR" }),
      made(PREVIEW, 4), made(OLD, 5, { meta: {} }),
    ];
    expect(chooseBuild(list, main([]))).toEqual({ sha: TIP, url: null });
  });
});

it("buildOf follows a production build of the commit that runs, and not one that ended badly", () => {
  expect(buildOf([made(TIP, 1, { readyState: "BUILDING" })], TIP)).toBe("https://ledger-1.vercel.app");
  for (const over of [{ readyState: "ERROR" }, { readyState: "CANCELED" }, { target: null }, { meta: { githubCommitSha: OLD } }]) {
    expect(buildOf([made(TIP, 1, over)], TIP)).toBeNull();
  }
});

describe("nothing goes live before the migrations", () => {
  it("refuses unless the project setting says a build waits; left out of the answer means it doesn't", () => {
    expect(autoAssignProblem({ autoAssignCustomDomains: false })).toBeNull();
    for (const project of [{ autoAssignCustomDomains: true }, {}, null]) expect(autoAssignProblem(project)).toMatch(/START-HERE 10e step 1/);
  });

  it("asks for a production build of exactly that commit, and for it to take no domain", () => {
    expect(buildRequest({ project: "ledger", org: "o", repo: "r", sha: TIP })).toEqual({
      name: "ledger", project: "ledger", target: "production", autoAssignCustomDomains: false,
      gitSource: { type: "github", org: "o", repo: "r", ref: "main", sha: TIP },
    });
  });

  it.each<[string, Parameters<typeof live>[0], boolean | null]>([
    ["staged, and production serves the old commit", { sha: TIP, substate: "STAGED", before: OLD, after: OLD }, false],
    ["Vercel says promoted", { sha: TIP, substate: "PROMOTED", before: OLD, after: OLD }, true],
    ["Vercel says staged, but production answers with it", { sha: TIP, substate: "STAGED", before: OLD, after: TIP }, true],
    ["production answers with it, and Vercel says nothing", { sha: TIP, before: OLD, after: TIP }, true],
    ["production served that commit all along, from an older build", { sha: TIP, substate: "STAGED", before: TIP, after: TIP }, false],
    ["the same, and Vercel says nothing", { sha: TIP, before: TIP, after: TIP }, null],
    ["production can't be asked, and Vercel says staged", { sha: TIP, substate: "STAGED", before: null, after: null }, false],
    ["neither can say", { sha: TIP, before: null, after: null }, null],
  ])("live: %s", (_, input, expected) => {
    expect(live(input)).toBe(expected);
  });

  it("Build only refuses while a migration waits, and a full release doesn't", () => {
    expect(buildOnlyProblem({ buildOnly: true, pending: ["0042_a"] })).toMatch(/1 wait \(0042_a\)/);
    expect(buildOnlyProblem({ buildOnly: true, pending: [] })).toBeNull();
    expect(buildOnlyProblem({ buildOnly: false, pending: ["0042_a"] })).toBeNull();
  });
});

describe("waitForCi: a release started before CI on main is done", () => {
  const green = { status: "completed", conclusion: "success" };
  const red = { status: "completed", conclusion: "failure" };
  type Seen = { runs: string[]; ci: CiVerdict } | Error;
  /** Answers with each of `seen` in turn, and with the last one from then on. */
  async function wait(...seen: Seen[]) {
    let pauses = 0;
    const result = waitForCi(TIP, {
      read: async () => {
        const now = seen.length > 1 ? seen.shift()! : seen[0];
        if (now instanceof Error) throw now;
        return now;
      },
      pause: async (ms) => { expect(ms).toBe(30_000); pauses++; },
      say: () => {},
    });
    return { ...(await result), pauses };
  }

  it("goes at once on a green check, even while the nightly run goes on", async () => {
    expect(await wait({ runs: ["completed"], ci: green })).toEqual({ ci: green, why: null, pauses: 0 });
    expect(await wait({ runs: ["in_progress", "completed"], ci: green })).toEqual({ ci: green, why: null, pauses: 0 });
  });

  it("waits while CI is queued or runs, before its check exists and while that runs, then takes the verdict", async () => {
    const running: Seen[] = [
      { runs: ["queued"], ci: null }, { runs: ["in_progress"], ci: null }, { runs: ["in_progress"], ci: { status: "in_progress", conclusion: null } },
    ];
    expect(await wait(...running, { runs: ["completed"], ci: green })).toEqual({ ci: green, why: null, pauses: 3 });
    expect(await wait(...running, { runs: ["completed"], ci: red })).toEqual({ ci: red, why: null, pauses: 3 });
  });

  it("stops at once on a red check, and waits when a run goes on that may turn it green", async () => {
    expect(await wait({ runs: ["completed"], ci: red })).toEqual({ ci: red, why: null, pauses: 0 });
    expect(await wait({ runs: ["in_progress"], ci: red }, { runs: ["completed"], ci: green })).toEqual({ ci: green, why: null, pauses: 1 });
  });

  it("gives CI two minutes to start, and doesn't wait for a run that isn't coming", async () => {
    const none = { runs: [], ci: null };
    expect(await wait(none, none, { runs: ["completed"], ci: green })).toMatchObject({ ci: green, pauses: 2 });
    expect(await wait(none)).toEqual({ ci: null, why: expect.stringMatching(/no CI run for ccccccc/), pauses: 4 });
  });

  it("gives up after 30 minutes", async () => {
    expect(await wait({ runs: ["in_progress"], ci: null })).toEqual({ ci: null, why: expect.stringMatching(/waited 30 minutes/), pauses: 60 });
  });

  it("asks again when GitHub doesn't answer, and stops the third time in a row", async () => {
    const down = new Error("GitHub 502");
    const runs = { runs: ["in_progress"], ci: null };
    expect(await wait(down, down, runs, down, down, { runs: ["completed"], ci: green })).toMatchObject({ ci: green, pauses: 5 });
    await expect(wait(down)).rejects.toThrow("GitHub 502");
  });
});

describe("build: a production build, from asking to ready", () => {
  function world({ found = null, refusals = 0, end = "READY" }: { found?: string | null; refusals?: number; end?: "READY" | "ERROR" | "CANCELED" | "SLOW" } = {}) {
    const asked: string[] = [];
    let left = refusals;
    const io: BuildIo = {
      find: async () => (asked.push("find"), found),
      create: async () => (asked.push("create"), left-- > 0 ? { limited: true } : { url: "https://new" }),
      finish: async (url) => (asked.push(`finish ${url}`), end),
      pause: async (ms) => void asked.push(`pause ${ms / 60_000}`),
      say: () => {},
    };
    return { asked, io };
  }

  it("asks Vercel for one and waits for it", async () => {
    const w = world();
    expect(await build({ sha: TIP }, w.io)).toBe("https://new");
    expect(w.asked).toEqual(["find", "create", "finish https://new"]);
  });

  it("follows one that is there already, and Build only asks for a new one all the same", async () => {
    const w = world({ found: "https://there" });
    expect(await build({ sha: TIP }, w.io)).toBe("https://there");
    expect(w.asked).not.toContain("create");
    const again = world({ found: "https://there" });
    expect(await build({ sha: TIP, fresh: true }, again.io)).toBe("https://new");
  });

  it("asks again every 5 minutes while Vercel has no room, and gives up after an hour", async () => {
    const w = world({ refusals: 2 });
    expect(await build({ sha: TIP }, w.io)).toBe("https://new");
    expect(w.asked).toEqual(["find", "create", "pause 5", "create", "pause 5", "create", "finish https://new"]);
    const full = world({ refusals: 99 });
    await expect(build({ sha: TIP }, full.io)).rejects.toThrow(/no room.*Nothing was released and the database is as it was/);
    expect(full.asked.filter((a) => a === "pause 5")).toHaveLength(12);
    expect(full.asked.filter((a) => a === "create")).toHaveLength(13);
  });

  it.each([["ERROR", /failed/], ["CANCELED", /was canceled/], ["SLOW", /didn't finish within 20 minutes/]] as const)("stops on %s", async (end, why) => {
    await expect(build({ sha: TIP }, world({ end }).io)).rejects.toThrow(why);
  });
});

describe("release.yml", () => {
  const yml = readFileSync(".github/workflows/release.yml", "utf8").replaceAll("\r\n", "\n");
  const steps = yml.slice(yml.indexOf("\n    steps:\n")).split(/\n(?= {6}- )/);
  const step = (name: string) => steps.findIndex((s) => s.includes(`- name: ${name}\n`));

  it("has the build before it touches the live database, and promotes last", () => {
    const order = ["Plan", "Check out the release", "Build", "Snapshot the live database", "Migrate", "Apply views", "Promote", "Smoke test"].map(step);
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("may read CI's runs, which the wait for CI needs", () => {
    expect(yml).toMatch(/\npermissions:\n(?: {2}.*\n)*? {2}actions: read\n/);
  });

  it("Build only runs no step that changes the database or what is live", () => {
    for (const name of ["Snapshot the live database", "Migrate", "Apply views", "Promote", "Smoke test"]) {
      expect(steps[step(name)], name).toMatch(/if: \$\{\{ !inputs\.dry_run && !inputs\.build_only/);
    }
    expect(yml).toMatch(/\n {6}build_only:\n(?: {8}.*\n)*? {8}default: false\n/);
    // Ticking it is enough: with Dry run left on, the run would build nothing.
    expect(steps[step("Build")]).toContain("if: ${{ inputs.build_only || (!inputs.dry_run && steps.plan.outputs.url == '') }}");
    expect(yml).toContain("DRY_RUN: ${{ inputs.dry_run && !inputs.build_only }}");
  });

  it("promotes the build it asked for, or the one plan found", () => {
    expect(steps[step("Promote")]).toContain("RELEASE_URL: ${{ steps.build.outputs.url || steps.plan.outputs.url }}");
  });
});
