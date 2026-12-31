// How lanes reach the owner through GitHub issues (D-287, docs/AUTO-MERGE.md § Asking the owner). Fixtures only:
// GitHub's answers reach these functions through scripts/lane-issues.mjs.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  askBody, digest, digestDue, digests, laneStatuses, leaks, localTime, marker, markerOf, quiet, section, staleAsk, staleLanes, startDigest, statusBody,
  type Comment,
} from "../scripts/lib/lane-issues.mjs";

const OWNER = "jtillmanio";
const at = (iso: string) => Date.parse(iso);
const comment = (body: string, over: Partial<Comment> & { login?: string; type?: string } = {}): Comment => ({
  id: over.id ?? 1,
  body,
  created_at: over.created_at ?? "2026-12-28T12:00:00Z",
  user: { login: over.login ?? OWNER, type: over.type ?? "User" },
});

describe("a needs-you issue", () => {
  it("mentions the owner, says how to answer, and can be found again by its key", () => {
    const body = askBody({ owner: OWNER, key: "music.TASK-431.1", text: "Which one?\n\n1. This\n2. That", reply: true });
    expect(body.startsWith(`@${OWNER}\n`)).toBe(true);
    expect(body).toContain("2. That");
    expect(body).toContain("**Reply here**");
    expect(markerOf(body, "ask")).toBe("music.TASK-431.1");
  });

  it("an alert asks for no reply", () => {
    const body = askBody({ owner: OWNER, key: "k", text: "main is red", reply: false });
    expect(body).not.toContain("Reply here");
    expect(body).toContain("Nothing here waits for a reply");
  });

  it("notifies nobody but the owner", () => {
    const body = askBody({ owner: OWNER, key: "k", text: "bump @types/node, ask @reviewer (@human), keep `@vercel/og`", reply: true });
    expect(body.match(/@[A-Za-z0-9]/g)).toEqual(["@j", "@v"]);
    expect(quiet("mail me at a@b")).toBe("mail me at a@b");
  });

  it("a marker can't be broken out of", () => {
    expect(() => marker("ask", "a --> b")).toThrow();
    expect(() => marker("ask", "a\nb")).toThrow();
    expect(markerOf(null, "ask")).toBeNull();
  });
});

describe("leaks: what may not go on a public page", () => {
  it.each([
    ["postgresql://user:pw@host/db", "a connection string"],
    ["ep-late-thing-123.us-east-2.aws.neon.tech", "a database host"],
    ["-----BEGIN RSA PRIVATE KEY-----", "a private key"],
    [`ghp_${"a".repeat(36)}`, "a GitHub token"],
    ["sk-ant-oat01-abcdefghijk", "a Claude key"],
    ["APP_PASSCODE=hunter22", "a secret's value"],
    ["METRON_PASSWORD = 'abcdef'", "a secret's value"],
    ["someone@example.com", "an email address"],
    ["some.one+x@mail.example.co.uk", "an email address"],
    ["someone@163.com", "an email address"],
    ["C:\\Users\\Someone\\file.txt", "a path in a user's folder"],
  ])("%s", (text, kind) => {
    expect(leaks(`before ${text} after`)).toContain(kind);
  });

  it("lets ordinary task talk through", () => {
    expect(leaks("Set `TEST_DATABASE_URL` in src/lib/plan.ts:42 (TASK-431), see @types/node and https://github.com/x/y/pull/1")).toEqual([]);
    expect(leaks("CI reads secrets.MERGE_APP_KEY; NEON_API_KEY=<yours>")).toEqual([]);
    expect(leaks("bump react@19.2.0 to next@16.1.1-canary.beta, or actions/checkout@v6.1")).toEqual([]);
  });

  it("names the kind, never the value", () => {
    expect(leaks("APP_PASSCODE=hunter22").join()).not.toContain("hunter22");
  });
});

describe("the lanes' check-ins", () => {
  const now = at("2026-12-28T18:00:00Z");
  const status = (lane: string, state: string, iso: string) => statusBody({ lane, state, at: iso, task: "TASK-431", status: "Waiting for CI and review" });

  it("a status comment reads back", () => {
    const body = status("music", "running", "2026-12-28T17:40:00.000Z");
    expect(body).toContain("### music: running");
    expect(body).toContain("Updated 28 Dec, 12:40");
    expect(laneStatuses([comment(body, { id: 7 })], OWNER)).toEqual([{ lane: "music", state: "running", at: "2026-12-28T17:40:00.000Z", id: 7 }]);
  });

  it("says what the lane does now, its latest step and the ones before it, newest first", () => {
    const steps = ["The plan is done.", "The page is built.", "Its tests pass."].map((text, i) => ({ at: at(`2026-12-28T17:1${i}:00Z`), text }));
    const body = statusBody({ lane: "music", state: "running", at: "2026-12-28T17:40:00Z", task: "8.1 Songs (TASK-431)", status: "Building", steps, progress: "0 of 3 done" });
    expect(body.split("\n\n").slice(2)).toEqual([
      "**Now:** 8.1 Songs (TASK-431)", "**Status:** Building", "**Latest:** Its tests pass.",
      "**Earlier steps:**\n- 12:11 The page is built.\n- 12:10 The plan is done.", "**Lane:** 0 of 3 done", "*Updated 28 Dec, 12:40*",
    ]);
  });

  it("a session's words notify nobody and can't hide what follows them", () => {
    const body = statusBody({ lane: "music", state: "running", at: "2026-12-28T17:40:00Z", steps: [{ at: 0, text: "The <!-- in <details> confuses @types/node" }] });
    expect(body).toContain("The &lt;!-- in &lt;details>");
    expect(body).not.toMatch(/@[a-z]/);
  });

  it("a running lane is quiet after two hours, a stopped one never", () => {
    const quietOnes = (body: string) => staleLanes(laneStatuses([comment(body)], OWNER), now).map((s) => s.lane);
    expect(quietOnes(status("music", "running", "2026-12-28T16:01:00Z"))).toEqual([]);
    expect(quietOnes(status("music", "running", "2026-12-28T15:59:00Z"))).toEqual(["music"]);
    expect(quietOnes(status("music", "stopped", "2026-12-20T15:59:00Z"))).toEqual([]);
  });

  it("a lane's newest check-in counts, and only the owner's account writes one", () => {
    const old = comment(status("music", "running", "2026-12-28T10:00:00Z"), { id: 1 });
    const fresh = comment(status("music", "running", "2026-12-28T17:50:00Z"), { id: 2 });
    expect(laneStatuses([fresh, old], OWNER).map((s) => s.id)).toEqual([2]);
    expect(laneStatuses([comment(status("music", "running", "2026-12-28T10:00:00Z"), { login: "stranger" })], OWNER)).toEqual([]);
    expect(laneStatuses([comment("<!-- lane not json -->"), comment("just talk")], OWNER)).toEqual([]);
  });

  it("each silence is told once: the key follows the last check-in", () => {
    const key = (iso: string) => staleAsk({ lane: "music", at: iso }).key;
    expect(key("2026-12-28T10:00:00Z")).toBe(key("2026-12-28T10:00:00.000Z"));
    expect(key("2026-12-28T10:00:00Z")).not.toBe(key("2026-12-28T11:00:00Z"));
    expect(staleAsk({ lane: "music", at: "2026-12-28T10:00:00Z" })).toMatchObject({ reply: false });
  });

  it("a silent lane of an ordered run is started again with --next, any other by its name", () => {
    const body = statusBody({ lane: "send", state: "running", at: "2026-12-28T10:00:00Z", next: true });
    const [silent] = staleLanes(laneStatuses([comment(body)], OWNER), now);
    expect(staleAsk(silent!).text).toContain("npm run lane -- --next");
    expect(staleAsk({ lane: "send", at: "2026-12-28T10:00:00Z" }).text).toContain("npm run lane -- send");
  });
});

describe("the daily digest", () => {
  it("goes out on the first run after 8 in New York, summer and winter, once a day", () => {
    expect(localTime(at("2026-12-28T12:59:00Z"))).toEqual({ date: "2026-12-28", hour: 7 });
    expect(digestDue(at("2026-12-28T12:59:00Z"), [])).toBe(false);
    expect(digestDue(at("2026-12-28T13:23:00Z"), [])).toBe(true);
    expect(digestDue(at("2026-07-01T12:23:00Z"), [])).toBe(true);
    expect(digestDue(at("2026-12-28T13:53:00Z"), [{ date: "2026-12-28", at: "2026-12-28T13:23:00Z" }])).toBe(false);
    expect(digestDue(at("2026-12-29T13:23:00Z"), [{ date: "2026-12-28", at: "2026-12-28T13:23:00Z" }])).toBe(true);
  });

  it("an afternoon merge waits for the next morning", () => {
    expect(digestDue(at("2026-12-28T20:00:00Z"), [])).toBe(false);
  });

  it("a running lane starts the digest's run itself, once each morning, and tries again when that fails", () => {
    // On 2026-12-29 GitHub's half-hourly timer ran twice all day, at 4:44 and 12:35, so no digest came.
    const state: { digest?: string } = {};
    let runs = 0;
    const morning = (iso: string, start = () => void runs++) => startDigest(state, at(iso), start);
    morning("2026-12-29T12:59:00Z");
    expect(runs).toBe(0);
    morning("2026-12-29T13:00:00Z", () => { throw new Error("no network"); });
    morning("2026-12-29T13:01:00Z");
    morning("2026-12-29T13:02:00Z");
    expect(runs).toBe(1);
    morning("2026-12-30T17:00:00Z");
    expect(runs).toBe(1);
    morning("2026-12-31T13:00:00Z");
    expect(runs).toBe(2);
  });

  it("the lane script asks for it, and for the previews that wait, on its every-minute check-in, which goes on while a session works", () => {
    expect(readFileSync("scripts/lane.mjs", "utf8")).toMatch(/setInterval\(\(\) => \{\s*startDigest\(state, Date\.now\(\), startIssues\);\s*startPreviews\(state, Date\.now\(\), askVercel\);\s*save\(state\);\s*\}, MINUTE\)/);
  });

  it("counts only the App's own digests as sent", () => {
    const body = marker("digest", "2026-12-28 2026-12-28T13:23:00.000Z");
    expect(digests([comment(body, { login: "stranger" })])).toEqual([]);
    expect(digests([comment(body, { login: "app[bot]", type: "Bot" })])).toHaveLength(1);
  });

  const base = { owner: OWNER, date: "2026-12-28", at: "2026-12-28T13:23:00.000Z", merged: [], unreviewed: 0, limit: 8, asks: [] };

  it("says nothing when there is nothing to say", () => {
    expect(digest(base)).toBeNull();
    expect(digest({ ...base, unreviewed: 3 })).toBeNull();
  });

  it("lists what merged with its judgment calls and follow-ups, and what waits", () => {
    const body = "**What**\n\nA thing.\n\n**Judgment calls**\n\n- Kept the old name.\n\n## Follow-ups\n\n- Later → docs/x.md § y\n\n🤖 Generated";
    const text = digest({ ...base, merged: [{ number: 680, title: "task 6.80: a thing", body }], unreviewed: 2, asks: [{ number: 690, title: "Which one?" }] })!;
    expect(text).toContain("- #690 Which one?");
    expect(text).toContain("### #680 task 6.80: a thing");
    expect(text).toContain("- Kept the old name.");
    expect(text).toContain("- Later → docs/x.md § y");
    expect(text).not.toContain("A thing.\n");
    expect(text).not.toContain("Generated");
    expect(text).toContain("2 merged PRs still have");
  });

  it("the next one starts from when this one read its list, so a merge just before it was posted isn't lost", () => {
    const body = digest({ ...base, unreviewed: 8 });
    const posted = comment(body!, { login: "app[bot]", type: "Bot", created_at: "2026-12-28T13:23:40Z" });
    expect(digests([posted])).toEqual([{ date: "2026-12-28", at: "2026-12-28T13:23:00.000Z" }]);
  });

  it("says so when the lanes have stopped at the limit", () => {
    expect(digest({ ...base, unreviewed: 8 })).toContain("The lanes have stopped: 8 merged PRs");
  });

  it("a section that says none is empty", () => {
    expect(section("## Judgment calls\n\nNone.\n", "Judgment calls")).toBe("");
    expect(section("## What\n\nx", "Judgment calls")).toBe("");
    expect(section(null, "Judgment calls")).toBe("");
  });
});

describe("the workflow and its script", () => {
  const yml = readFileSync(".github/workflows/lane-issues.yml", "utf8").replaceAll("\r\n", "\n");

  it("--post refuses to run without the App's token, and an unknown command is refused", () => {
    const env = { ...process.env, APP_TOKEN: "" };
    expect(spawnSync(process.execPath, ["scripts/lane-issues.mjs", "watch", "--post"], { env }).status).toBe(2);
    expect(spawnSync(process.execPath, ["scripts/lane-issues.mjs", "other"], { env }).status).toBe(2);
  });

  it("text from outside reaches the script as environment, never as part of a command", () => {
    for (const line of yml.split("\n").filter((l) => /^\s*(- )?run:/.test(l))) expect(line).not.toContain("${{");
  });

  it("the App's token can only write issues, and a pull request's own run never gets it", () => {
    expect(yml.match(/permission-[\w-]+: \w+/g)).toEqual(["permission-issues: write"]);
    const tryJob = yml.slice(yml.indexOf("\n  try:\n"));
    expect(tryJob).not.toMatch(/APP|--post|secrets\./);
  });
});
