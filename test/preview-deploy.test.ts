import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isDailyLimit, needsAnotherRun, plan, preview, startPreviews, waitsForRoom } from "../scripts/lib/preview-deploy.mjs";

const [HEAD, B, A] = ["c".repeat(40), "b".repeat(40), "a".repeat(40)];
const DOCS = ["docs/STATUS.md", "scripts/lane.mjs"];
const APP = ["docs/STATUS.md", "src/app/page.tsx"];
type Status = { state: string; url: string | null };
type End = "READY" | "ERROR" | "CANCELED" | "SLOW";

/** Fake GitHub, git and Vercel. `diffs` is what changed from each commit to the head, `ends` how each deployment ends. */
function world({ statuses = {}, diffs = {}, own = APP, found = null, limited = false, ends = {} }: {
  statuses?: Record<string, Status>; diffs?: Record<string, string[] | null>; own?: string[] | null;
  found?: string | null; limited?: boolean; ends?: Record<string, End>;
} = {}) {
  const posted: (Status & { description: string })[] = [];
  const asked: string[] = [];
  return {
    posted, asked,
    io: {
      statusOf: (sha: string) => statuses[sha] ?? null,
      changed: (sha: string) => diffs[sha] ?? null,
      own: () => own,
      post: (s: Status & { description: string }) => void posted.push(s),
      find: async () => (asked.push("find"), found ? { url: found } : null),
      create: async () => (asked.push("create"), limited ? { limited: true as const } : { url: "https://new" }),
      finish: async (url: string) => (asked.push(`finish ${url}`), ends[url] ?? "READY"),
      pause: async () => void asked.push("pause"),
      say: () => {},
    },
  };
}
const green = (url: string | null) => ({ state: "success", url });

describe("plan: what a head needs", () => {
  it.each<[string, Parameters<typeof world>[0], string]>([
    ["a first push that changes the app", {}, "deploy"],
    ["a pull request of docs and tooling only", { own: DOCS }, "none"],
    ["one of tooling only, rebased on a main whose app changed", { own: DOCS, statuses: { [B]: green(null) }, diffs: { [B]: APP } }, "none"],
    ["a pull request git can't list", { own: null }, "deploy"],
    ["a close-out after a build", { statuses: { [B]: green("https://b") }, diffs: { [B]: DOCS } }, "carry"],
    ["a fix after a build", { statuses: { [B]: green("https://b") }, diffs: { [B]: APP } }, "deploy"],
    ["a close-out while the build runs", { statuses: { [B]: { state: "pending", url: "https://b" } }, diffs: { [B]: DOCS } }, "follow"],
    ["a commit git can't compare with", { statuses: { [B]: green("https://b") } }, "deploy"],
    ["the same head, run again", { statuses: { [HEAD]: green("https://c") } }, "done"],
    ["the same head, still building", { statuses: { [HEAD]: { state: "pending", url: "https://c" } } }, "follow"],
  ])("%s", (_, w, expected) => {
    expect(plan({ head: HEAD, earlier: [B, A] }, world(w).io).do).toBe(expected);
  });

  it("looks past a build that failed and one Vercel had no room for, to the last good one", () => {
    const diffs = { [B]: [], [A]: DOCS };
    for (const status of [{ state: "failure", url: "https://b" }, { state: "pending", url: null }]) {
      expect(plan({ head: HEAD, earlier: [B, A] }, world({ statuses: { [B]: status, [A]: green("https://a") }, diffs }).io)).toMatchObject({ do: "carry", from: A, url: "https://a" });
      // The app changed since the last good one, so the failed build is asked for again.
      expect(plan({ head: HEAD, earlier: [B, A] }, world({ statuses: { [B]: status, [A]: green("https://a") }, diffs: { [B]: [], [A]: APP } }).io).do).toBe("deploy");
    }
  });
});

it("one asked for by hand is built though the app didn't change, once, and only then", () => {
  const does = (over: Parameters<typeof world>[0], build = true) => plan({ head: HEAD, earlier: [B, A], build }, world({ own: DOCS, ...over }).io).do;
  expect(does({})).toBe("deploy");
  expect(does({}, false)).toBe("none");
  // "It needs none" is a green status too, but one with nothing to measure.
  expect(does({ statuses: { [HEAD]: green(null) } })).toBe("deploy");
  expect(does({ statuses: { [HEAD]: green(null) } }, false)).toBe("done");
  expect(does({ statuses: { [HEAD]: green("https://c") } })).toBe("done");
  expect(does({ statuses: { [HEAD]: { state: "pending", url: "https://c" } } })).toBe("follow");
  expect(does({ statuses: { [HEAD]: { state: "failure", url: "https://c" } } })).toBe("deploy");
});

describe("preview: a head's statuses, start to finish", () => {
  const run = async (w: ReturnType<typeof world>) => {
    await preview({ head: HEAD, earlier: [B, A] }, w.io);
    return w.posted.map((s) => [s.state, s.url]);
  };

  it("asks Vercel for one, then says how it ended", async () => {
    expect(await run(world())).toEqual([["pending", "https://new"], ["success", "https://new"]]);
    expect(await run(world({ ends: { "https://new": "ERROR" } }))).toEqual([["pending", "https://new"], ["failure", "https://new"]]);
    expect(await run(world({ ends: { "https://new": "SLOW" } }))).toEqual([["pending", "https://new"], ["error", "https://new"]]);
  });

  it("never asks Vercel when the app didn't change", async () => {
    for (const w of [world({ own: DOCS }), world({ statuses: { [B]: green("https://b") }, diffs: { [B]: DOCS } })]) {
      const posted = await run(w);
      expect(posted).toHaveLength(1);
      expect(posted[0][0]).toBe("success");
      expect(w.asked).toEqual([]);
    }
  });

  it("carries on from a commit that had nothing to preview", async () => {
    expect(await run(world({ statuses: { [B]: green(null) }, diffs: { [B]: DOCS } }))).toEqual([["success", null]]);
  });

  it("takes a deployment that is there already, and doesn't ask for a second", async () => {
    const w = world({ found: "https://auto" });
    expect(await run(w)).toEqual([["pending", "https://auto"], ["success", "https://auto"]]);
    expect(w.asked).not.toContain("create");
  });

  it("asks at once, and gives Neon's replacement for a canceled one a minute to come: two would both count", async () => {
    const w = world({ ends: { "https://new": "CANCELED" } });
    let looks = 0;
    w.io.find = async () => (++looks === 4 ? { url: "https://late" } : null);
    expect((await run(w)).at(-1)).toEqual(["success", "https://late"]);
    expect(w.asked).toEqual(["create", "finish https://new", "pause", "pause", "finish https://late"]);
  });

  it("waits, not failed, when Vercel has no room, in a way the schedule finds again", async () => {
    const w = world({ limited: true });
    await run(w);
    expect(w.posted).toHaveLength(1);
    expect(w.posted[0]).toMatchObject({ state: "pending", url: null, description: expect.stringMatching(/daily limit/) });
    expect(waitsForRoom(w.posted[0])).toBe(true);
    expect([null, green(null), { state: "pending", url: "https://b" }, { state: "error", url: null }].some(waitsForRoom)).toBe(false);
  });

  it("follows the earlier build, and asks for its own if that one was canceled", async () => {
    const statuses = { [B]: { state: "pending", url: "https://b" } };
    const diffs = { [B]: DOCS };
    expect(await run(world({ statuses, diffs }))).toEqual([["pending", "https://b"], ["success", "https://b"]]);
    expect(await run(world({ statuses, diffs, ends: { "https://b": "CANCELED" } }))).toEqual([["pending", "https://b"], ["pending", "https://new"], ["success", "https://new"]]);
  });

  it("gives the replacement its minute when an earlier run asked for the build that was canceled", async () => {
    const w = world({ statuses: { [HEAD]: { state: "pending", url: "https://mine" } }, ends: { "https://mine": "CANCELED" } });
    let looks = 0;
    w.io.find = async () => (++looks === 2 ? { url: "https://late" } : null);
    expect((await run(w)).at(-1)).toEqual(["success", "https://late"]);
    expect(w.asked).not.toContain("create");
  });

  it("looks for the deployment that replaces a canceled one: Neon cancels a branch's first to make its database", async () => {
    const w = world({ found: "https://first", ends: { "https://first": "CANCELED" } });
    const find = w.io.find;
    let looks = 0;
    w.io.find = async () => (looks++ ? { url: "https://second" } : find());
    expect(await run(w)).toEqual([["pending", "https://first"], ["pending", "https://second"], ["success", "https://second"]]);
    expect(w.asked).not.toContain("create");
  });

  it("asks itself when none replaces it, and waits for room if that is why", async () => {
    const w = world({ ends: { "https://new": "CANCELED" } });
    const create = w.io.create;
    let made = 0;
    w.io.create = async () => (made++ ? { limited: true as const } : create());
    expect(await run(w)).toEqual([["pending", "https://new"], ["pending", null]]);
    expect(waitsForRoom(w.posted.at(-1)!)).toBe(true);
    // Canceled each time: it says so after three, and doesn't spend the day's deployments on it.
    const never = world({ ends: { "https://new": "CANCELED" } });
    expect((await run(never)).at(-1)).toEqual(["failure", "https://new"]);
    expect(never.asked.filter((a) => a === "create")).toHaveLength(3);
  });

  it("keeps every description within GitHub's 140 characters", async () => {
    const worlds = [world(), world({ own: DOCS }), world({ limited: true }), world({ statuses: { [B]: { state: "pending", url: "https://b" } }, diffs: { [B]: DOCS } }),
      ...(["ERROR", "CANCELED", "SLOW"] as const).map((end) => world({ ends: { "https://new": end } }))];
    for (const w of worlds) {
      await run(w);
      for (const s of w.posted) expect(s.description.length, s.description).toBeLessThanOrEqual(140);
    }
  });
});

it("the schedule takes up a head that waits for room, one no run got to, and one whose run was cut off while it built", () => {
  const now = Date.parse("2026-12-29T22:00:00Z");
  const long = "2026-12-29T09:00:00Z";
  const status = (state: string, url: string | null, at: string) => ({ state, url, at: `2026-12-29T${at}:00Z` });
  expect(needsAnotherRun(status("pending", null, "21:59"), now, long)).toBe(true);
  expect(needsAnotherRun(status("pending", "https://b", "21:29"), now, long)).toBe(true);
  expect(needsAnotherRun(status("pending", "https://b", "21:31"), now, long)).toBe(false);
  expect(needsAnotherRun(status("failure", "https://b", "10:00"), now, long)).toBe(false);
  expect(needsAnotherRun(status("success", null, "10:00"), now, long)).toBe(false);
  expect(needsAnotherRun(null, now, long)).toBe(true);
  // Just pushed: its own run is about to ask, and two would both count.
  expect(needsAnotherRun(null, now, "2026-12-29T21:56:00Z")).toBe(false);
});

it("a running lane asks each half hour, and again a minute later when that failed", () => {
  const state: { previews?: number } = {};
  const asked: number[] = [];
  const minute = (n: number, start = () => void asked.push(n)) => startPreviews(state, Date.parse("2026-12-29T22:00:00Z") + n * 60_000, start);
  minute(0, () => { throw new Error("no network"); });
  for (const n of [1, 2, 30, 31, 32, 61]) minute(n);
  expect(asked).toEqual([1, 31, 61]);
});

it("knows Vercel's daily limit from a fault", () => {
  expect(isDailyLimit(402, { code: "api-deployments-free-per-day", message: "Resource is limited - try again in 24 hours" })).toBe(true);
  expect(isDailyLimit(429, { code: "rate_limited" })).toBe(true);
  expect(isDailyLimit(403, { code: "forbidden", message: "Not authorized" })).toBe(false);
  expect(isDailyLimit(400, { code: "bad_request" })).toBe(false);
  expect(isDailyLimit(500, undefined)).toBe(false);
});

describe("the workflow", () => {
  const yml = readFileSync(".github/workflows/preview.yml", "utf8").replaceAll("\r\n", "\n");
  const [, job, attempt] = yml.slice(yml.indexOf("\njobs:\n")).split(/\n {2}(?=preview:|try:)/);

  it("holds the token only while it runs main's code, and never checks out a pull request", () => {
    expect(job).toMatch(/if: >-\n\s+github\.event_name != 'pull_request' && github\.ref == 'refs\/heads\/main' &&/);
    expect(job).toContain("github.event.workflow_run.head_repository.full_name == github.repository");
    expect(job).toContain("github.event.workflow_run.event == 'pull_request'");
    expect(job).toContain("with: { ref: main, fetch-depth: 0, persist-credentials: false }");
    expect(yml).not.toMatch(/head\.sha|head_sha|head_ref|head\.ref/);
    expect(attempt).not.toMatch(/secrets\.|: write/);
    expect(attempt).toMatch(/preview-deploy\.mjs --dry-run\n/);
  });

  it("starts with each pull request's CI, on an event GitHub allows a public repository", () => {
    const on = yml.slice(yml.indexOf("\non:\n"), yml.indexOf("\npermissions:"));
    expect(on).toMatch(/\n {2}workflow_run:\n {4}workflows: \[CI\]\n {4}types: \[requested, completed\]\n/);
    expect(on).not.toContain("pull_request_target:");
    expect(readFileSync(".github/workflows/ci.yml", "utf8")).toMatch(/^name: CI\r?\n/);
    expect(job).toContain("github.event.action == 'requested' && github.event.workflow_run.pull_requests[0].number || inputs.pr");
  });

  it("takes up those that wait whenever a CI run ends, one run at a time and never cut off", () => {
    expect(job).toContain("github.event_name != 'workflow_run' || github.event.action == 'completed' ||");
    const sweep = "(github.event_name == 'schedule' || github.event.action == 'completed' || (github.event_name == 'workflow_dispatch' && !inputs.pr))";
    expect(yml).toContain(`group: \${{ ${sweep} && 'preview-waiting' || format(`);
    expect(yml).toContain(`cancel-in-progress: \${{ !${sweep} }}`);
  });

  it("builds one the app doesn't need only when a person or the lane script says so, for one named pull request", () => {
    expect(yml).toMatch(/\n {6}build:\n(?: {8}.*\n)*? {8}type: boolean\n {8}default: false\n/);
    expect(job).toContain("BUILD: ${{ inputs.build }}");
    expect(readFileSync("scripts/preview-deploy.mjs", "utf8")).toContain('build: Boolean(env.PR_NUMBER) && env.BUILD === "true"');
  });

  it("may write statuses and nothing else", () => {
    expect(yml).toMatch(/\npermissions: \{\}\n/);
    expect(yml.match(/^ +[\w-]+: write$/gm)).toEqual(["      statuses: write"]);
  });

  it("installs nothing: the runner's own Node, and scripts that import only each other", () => {
    expect(yml).not.toMatch(/setup-node|npm /);
    for (const f of ["scripts/preview-deploy.mjs", "scripts/lib/preview-deploy.mjs"]) {
      for (const [, from] of readFileSync(f, "utf8").matchAll(/^import .* from "([^"]+)"/gm)) expect(from, f).toMatch(/^\.\/|^node:/);
    }
  });

  it("ends itself before the job's limit does, or the head would stay on Building", () => {
    const deadline = Number(/DEADLINE = Date\.now\(\) \+ (\d+) \* 60_000/.exec(readFileSync("scripts/preview-deploy.mjs", "utf8"))![1]);
    const limit = Number(/timeout-minutes: (\d+)/.exec(job)![1]);
    expect(limit - deadline).toBeGreaterThanOrEqual(5);
  });

  it("counts only a status the workflow itself posted", () => {
    expect(readFileSync("scripts/preview-deploy.mjs", "utf8")).toMatch(/s\.context === PREVIEW_CONTEXT && s\.creator\?\.login === BOT/);
  });
});
