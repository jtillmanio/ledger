// The weekly upkeep check (D-291, docs/UPKEEP.md): what counts as unused, what is already known, when CI is clearly
// slower, and what happens to the one Upkeep issue. GitHub is a fake; knip is the real one, on a small project.
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  envFindings, knipFindings, routeFindings, runTimes, scriptFindings, slowdowns, sortFindings, spread, templateNames,
  type Baseline, type Finding, type KnipReport, type RunTimes,
} from "../scripts/lib/upkeep-findings.mjs";
import { carryOut, issueBody, keyOf, plan, unusedLog, upkeepIssue, type Issue } from "../scripts/lib/upkeep-issue.mjs";

const read = (file: string) => readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const finding = (kind: string, name: string, over: Partial<Finding> = {}): Finding => ({ kind, name, where: [], note: "", ...over });

describe("unused code, from knip on a small project", () => {
  let dir: string;
  let found: Finding[];
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "upkeep-"));
    const files: Record<string, string> = {
      "package.json": JSON.stringify({ name: "small", private: true, dependencies: { next: "*", "left-over": "*" } }),
      "tsconfig.json": JSON.stringify({ compilerOptions: { module: "esnext", moduleResolution: "bundler", jsx: "react-jsx" } }),
      // Running it would end knip: the config has to be read only (the real one loads .env).
      "playwright.config.ts": `throw new Error("knip ran playwright.config.ts");`,
      "vitest.config.ts": `throw new Error("knip ran vitest.config.ts");`,
      "src/app/page.tsx": `import Link from "next/link";\nimport { used } from "../lib/list";\nexport const nav = Link;\nexport default function Page() { return used(); }`,
      "src/app/api/thing/route.ts": "export async function GET() { return new Response(); }",
      "src/lib/list.ts": `export { used, onlyTested, passedOn } from "./home";`,
      "src/lib/home.ts": `export const used = () => passedOn();\nexport const onlyTested = () => 1;\nexport const passedOn = () => 2;\nexport const dead = () => 3;`,
      "src/lib/orphan.ts": "export const orphan = 1;",
      "scripts/by-hand.mjs": "console.log(1);",
      "test/home.test.ts": `import { onlyTested, passedOn } from "../src/lib/list";\nonlyTested(); passedOn();`,
    };
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, file)), { recursive: true });
      writeFileSync(join(dir, file), text);
    }
    copyFileSync("knip.jsonc", join(dir, "knip.jsonc"));
    const knip = (...args: string[]): KnipReport => {
      const r = spawnSync(process.execPath, [resolve("node_modules/knip/bin/knip.js"), "--no-progress", "--no-config-hints", "--no-exit-code", "--reporter", "json", ...args], { cwd: dir, encoding: "utf8" });
      expect(r.stderr).toBe("");
      return JSON.parse(r.stdout);
    };
    found = knipFindings(knip(), knip("--production"), files);
  }, 60_000);
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("finds the export, the file and the package nothing uses", () => {
    expect(found).toContainEqual(finding("export", "dead", { where: ["src/lib/home.ts"] }));
    expect(found).toContainEqual(finding("file", "src/lib/orphan.ts"));
    expect(found.map(keyOf)).toContain("package left-over");
  });

  it("says when only tests use a thing, by the file that declares it, and not when a list merely passes it on", () => {
    expect(found.find((f) => f.name === "onlyTested")).toEqual(finding("export", "onlyTested", { where: ["src/lib/home.ts"], note: "only tests use it" }));
    expect(found.find((f) => f.name === "passedOn")).toBeUndefined();
  });

  it("leaves Next.js's files, a script run by hand and the configs alone", () => {
    expect(found.map(keyOf).sort()).toEqual(["export dead", "export onlyTested", "file src/lib/orphan.ts", "package left-over"]);
  });
});

it("a config that loads .env is one knip never runs", () => {
  const settings = read("knip.jsonc");
  for (const [config, plugin] of [["playwright.config.ts", "playwright"], ["vitest.config.ts", "vitest"], ["drizzle.config.ts", "drizzle"], ["next.config.ts", null], ["eslint.config.mjs", null]] as const) {
    if (plugin) expect(settings).toMatch(new RegExp(`^ {2}"${plugin}": false,$`, "m"));
    else expect(read(config)).not.toMatch(/loadDotEnv|loadEnvFile|dotenv/);
  }
});

describe("pages and routes nothing leads to", () => {
  const route = (path: string) => ({ [`src/app/${path}`]: "" });
  const names = (files: Record<string, string>) => routeFindings(files).map((f) => f.name);

  it("a route is used when a string spells its address, with values filled in", () => {
    const files = { ...route("api/books/[id]/note/route.ts"), ...route("api/books/route.ts"), ...route("(main)/plan/page.tsx") };
    expect(names(files)).toEqual(["/api/books/[id]/note", "/api/books", "/plan"]);
    expect(names({ ...files, "src/a.tsx": "fetch(`/api/books/${id}/note`); fetch('/api/books?x=1'); <Link href=\"/plan#q\" />;" })).toEqual([]);
  });

  it("an address kept in a constant or a field counts, and so does one built onto another function's", () => {
    const files = { ...route("api/shelves/[id]/route.ts"), ...route("api/lists/[id]/route.ts"), ...route("show/[id]/season/[n]/page.tsx") };
    expect(names({
      ...files,
      "src/a.ts": `export const API = "/api/lists"; const routes = { api: "/api/shelves" };`,
      "src/b.ts": "fetch(`${API}/${id}`); fetch(`${routes.api}/${id}`); const to = `${showHref(id)}/season/${n}`;",
    })).toEqual([]);
  });

  it("a comment, the route's own file and an address of values alone are not use", () => {
    const own = { "src/app/api/old/[id]/route.ts": "const self = `/api/old/${id}`;" };
    expect(names({ ...own, "src/a.ts": "// PATCH `/api/old/<id>`\n/** '/api/old/1' */\nconst x = `${a}/${b}/${c}`; const y = `/${a}/${b}/${c}`;" })).toEqual(["/api/old/[id]"]);
  });

  it("the Python and the workflows can use a route; an intercepted page shares another's address", () => {
    expect(names({ ...route("api/sync/route.ts"), ...route("@modal/(.)book/[id]/page.tsx"), "etl/sync.py": `post(base + "/api/sync")` })).toEqual([]);
  });
});

describe("scripts nothing names", () => {
  it("one a command, a doc, a workflow or another script names is used, the Python by its import too", () => {
    const files = {
      "package.json": `"x": "node scripts/a.mjs"`, "docs/COMMANDS.md": "etl/load.ps1", "etl/main.py": "import helper as h", "etl/helper.py": "", "etl/load.ps1": "",
      "scripts/a.mjs": "", "scripts/lost.mjs": "", "etl/test_main.py": "", "docs/x.md": "py etl/main.py",
    };
    expect(scriptFindings(files)).toEqual([finding("script", "scripts/lost.mjs", { note: "nothing names it" })]);
  });

  it("a longer name that holds it is not a mention", () => {
    expect(scriptFindings({ "scripts/lane.mjs": "", "docs/x.md": "scripts/my-lane.mjs" }).map((f) => f.name)).toEqual(["scripts/lane.mjs"]);
  });
});

describe("environment variables, by name", () => {
  const services = "# x\n| Key | What it's for | `.env` |\n|---|---|---|\n| `USED_ONE`, `GONE` | `NOT_A_KEY` | |\n\n| `ELSEWHERE` |\n";
  const files = { "src/a.ts": "process.env.USED_ONE; process.env.NEW_KEY; process.env.VERCEL_ENV;\n// GONE went", ".github/workflows/x.yml": "${{ secrets.VERCEL_THING }} ${{ secrets.GITHUB_TOKEN }}", "scripts/a.mjs": "process.env.DRY_RUN" };

  it("reports a name no code reads, and one someone must set that docs/SERVICES.md lacks", () => {
    expect(envFindings({ services, template: "LEFT=\nUSED_ONE=\n", files })).toEqual([
      finding("environment variable", "GONE", { where: ["docs/SERVICES.md"], note: "no code reads it" }),
      finding("environment variable", "LEFT", { where: [".env.example"], note: "no code reads it" }),
      finding("environment variable", "NEW_KEY", { where: ["src/a.ts"], note: "not in docs/SERVICES.md" }),
      finding("environment variable", "VERCEL_THING", { where: [".github/workflows/x.yml"], note: "not in docs/SERVICES.md" }),
    ]);
  });

  it("takes only what stands before the = in a template: no value can reach the public issue", () => {
    expect(templateNames("# A note with VALUE_LIKE words\nONE=hunter2\n# TWO=SECRET_VALUE\nTHREE = no\n")).toEqual(["ONE", "TWO"]);
    expect(JSON.stringify(envFindings({ services, template: "LEFT=hunter2", files }))).not.toContain("hunter2");
  });

  it("the script names no env file but the tracked template, and reads only files git tracks", () => {
    expect(read("scripts/upkeep.mjs").match(/["'`][^"'`\n]*\.env[\w.]*["'`]/g)).toEqual([`".env.example"`]);
    expect(spawnSync("git", ["ls-files", ".env*"], { encoding: "utf8" }).stdout.trim()).toBe(".env.example");
  });
});

describe("what is already known", () => {
  const sort = (findings: Finding[], docs: Record<string, string>, baseline: Baseline = []) => {
    const { fresh, known, gone } = sortFindings(findings, { baseline, docs });
    return { fresh: fresh.map((f) => f.name), known: known.map((f) => `${f.name}: ${f.by}`), gone };
  };
  const one = [finding("export", "oldThing", { where: ["src/a.ts"] })];

  it("the baseline accepts by kind and name, wherever the thing has moved to, and says which entries can go", () => {
    const baseline: Baseline = [{ why: "kept", export: ["oldThing", "removed"], type: ["oldThing"] }];
    expect(sort(one, {}, baseline)).toEqual({ fresh: [], known: ["oldThing: kept"], gone: ["export removed", "type oldThing"] });
  });

  it("an open task holds what it names; a finished one doesn't", () => {
    const task = (status: string) => ({ "docs/tasks/TASK-1-x.md": `---\nstatus: ${status}\n---\nRemove \`oldThing()\`.` });
    expect(sort(one, task("Ready")).known).toEqual(["oldThing: docs/tasks/TASK-1-x.md"]);
    expect(sort(one, task("Done")).fresh).toEqual(["oldThing"]);
  });

  it("the roadmap holds it only in an entry still to do", () => {
    const roadmap = (a: string, b: string) => ({ "docs/05-roadmap.md": `### ${a} 1.1 First · S\n\`oldThing\` goes.\n### ${b} 1.2 Second · S\nText.\n` });
    expect(sort(one, roadmap("☐", "☑")).fresh).toEqual([]);
    expect(sort(one, roadmap("☑", "☐")).fresh).toEqual(["oldThing"]);
  });

  it("a review holds it where it says the thing is unused, not wherever it names it", () => {
    const review = (text: string) => ({ "docs/review/tech-debt.md": `- About something else, unused.\n- ${text}\n` });
    expect(sort(one, review("`oldThing` is used only by tests")).fresh).toEqual([]);
    expect(sort(one, review("`oldThing` moves to the base")).fresh).toEqual(["oldThing"]);
    expect(sort(one, { "docs/review/decisions.md": "`oldThing` is unused" }).fresh).toEqual(["oldThing"]);
  });

  it("a longer name is another name", () => {
    expect(sort(one, { "docs/tasks/TASK-1-x.md": "status: Ready\n`oldThings` and oldThing" }).fresh).toEqual(["oldThing"]);
  });

  it("every accepted finding in the repo's baseline has a reason", () => {
    for (const { why, ...kinds } of JSON.parse(read("scripts/upkeep-baseline.json")) as Baseline) {
      expect(why.length).toBeGreaterThan(20);
      expect(Object.values(kinds).flat().length).toBeGreaterThan(0);
    }
  });
});

describe("CI speed", () => {
  const week = (tests: number, setup = 75, runs = 6): RunTimes[] => Array.from({ length: runs }, () => ({ tests, setup, steps: { "npm test": tests - 100, "npm ci": 30 } }));
  // CI's real medians, newest first, for the nine weeks to 2026-12-29.
  const REAL = [[454, 49], [473, 81], [425, 76], [343, 73], [364, 70], [305, 78], [271, 104], [206, 100], [180, 90]].map(([t, s]) => week(t, s));

  it("reports a week clearly over the four before it, with the step that grew", () => {
    expect(slowdowns([week(420), week(300), week(310), week(290), week(300)])).toEqual([
      finding("slowdown", "CI's `tests` job", { note: "7.0 min this week, 5.0 min over the 4 weeks before (+40%). Most of it: `npm test` +120 s" }),
    ]);
  });

  it("on the real history it speaks in three of five weeks, and never of the shards", () => {
    const said = [0, 1, 2, 3, 4].map((w) => slowdowns(REAL.slice(w, w + 5)).map((f) => f.name));
    expect(said).toEqual([[], ["CI's `tests` job"], ["CI's `tests` job"], [], ["CI's `tests` job"]]);
  });

  it("one slow run says nothing, nor do too few runs or too few weeks", () => {
    const normal = [week(300), week(300), week(300), week(300)];
    expect(slowdowns([[...week(300), { tests: 2000 }], ...normal])).toEqual([]);
    expect(slowdowns([week(600, 75, 4), ...normal])).toEqual([]);
    expect(slowdowns([week(600), week(300), week(300), [], []])).toEqual([]);
    expect(slowdowns([[], ...normal])).toEqual([]);
  });

  it("a big share of a small time is no slowdown", () => {
    expect(slowdowns([week(300, 100), week(300, 60), week(300, 60), week(300, 60), week(300, 60)])).toEqual([]);
  });

  it("reads the tests job and a shard's time around its tests, and leaves the browser tests' own time out", () => {
    const at = (s: number) => new Date(Date.UTC(2026, 11, 29) + s * 1000).toISOString();
    const span = (name: string, from: number, to: number) => ({ name, conclusion: "success", started_at: at(from), completed_at: at(to) });
    const shard = (n: number, suite: number) => ({ ...span(`e2e full ${n}/10`, 0, 70 + suite), steps: [span("Run npm run test:e2e -- --reporter=list,blob", 70, 70 + suite)] });
    expect(runTimes([
      { ...span("tests", 0, 400), steps: [span("Run npm test", 50, 350)] }, shard(1, 300), shard(2, 900), { ...shard(3, 5), conclusion: "failure" },
      { ...span("e2e-budget", 0, 20), steps: [] },
    ])).toEqual({ tests: 400, steps: { "npm test": 300 }, setup: 70 });
    // ci.yml still names the job and the step this way.
    expect(read(".github/workflows/ci.yml")).toMatch(/^ {2}tests:\n[\s\S]*^ {4}name: e2e \$\{\{.*\}\} \$\{\{ matrix\.shard \}\}\/[\s\S]*^ {6}- run: npm run test:e2e /m);
  });

  it("a week's runs are spread over it", () => {
    expect(spread([1, 2, 3, 4, 5, 6], 3)).toEqual([1, 3, 5]);
    expect(spread([1, 2], 3)).toEqual([1, 2]);
  });
});

describe("the one Upkeep issue", () => {
  const to = { owner: "jtillmanio", repo: "jtillmanio/ledger" };
  const a = finding("export", "alpha", { where: ["src/a.ts"] }), b = finding("route", "/api/b");

  /** A repo whose issues live in memory; each write is noted. */
  function fakeGitHub() {
    const issues: Issue[] = [], writes: string[] = [], comments: string[] = [];
    const write = (path: string, method: string, body: Record<string, string> = {}) => {
      writes.push(`${method} ${path}`);
      const issue = issues.find((i) => i.number === Number(path.split("/")[1]))!;
      if (path === "issues") {
        issues.push({ number: 700 + issues.length, state: "open", locked: false, title: body.title, body: body.body });
        return issues.at(-1);
      }
      if (path.endsWith("/lock")) issue.locked = true;
      else if (path.endsWith("/comments")) comments.push(body.body);
      else Object.assign(issue, body);
      return null;
    };
    const week = (findings: Finding[]) => {
      writes.length = 0;
      comments.length = 0;
      const issue = upkeepIssue(issues);
      carryOut(plan({ issue, findings, ...to }), { issue, write });
      return { writes: [...writes], comments: [...comments] };
    };
    return { issues, week };
  }

  it("nothing found opens nothing", () => {
    const { issues, week } = fakeGitHub();
    expect(week([])).toEqual({ writes: [], comments: [] });
    expect(issues).toEqual([]);
  });

  it("opens one, locked and naming the owner; the same findings next week do nothing at all", () => {
    const { issues, week } = fakeGitHub();
    expect(week([a]).writes).toEqual(["POST issues", "PUT issues/700/lock"]);
    expect(issues[0].body).toContain("@jtillmanio\n");
    expect(issues[0].body).toContain("- `alpha` (export), in `src/a.ts`");
    expect(week([a])).toEqual({ writes: [], comments: [] });
    expect(week([finding("export", "alpha", { where: ["src/moved.ts"] })])).toEqual({ writes: ["PATCH issues/700"], comments: [] });
  });

  it("something new is a comment with only that, and the text holds both; never a second issue", () => {
    const { issues, week } = fakeGitHub();
    week([a]);
    const { writes, comments } = week([a, b]);
    expect(writes).toEqual(["POST issues/700/comments", "PATCH issues/700"]);
    expect(comments[0]).toContain("/api/b");
    expect(comments[0]).not.toContain("alpha");
    expect(issues).toHaveLength(1);
    expect(issues[0].body).toMatch(/alpha[\s\S]*\/api\/b/);
  });

  it("closes when nothing is left, and the same one opens again for something new", () => {
    const { issues, week } = fakeGitHub();
    week([a]);
    expect(week([])).toEqual({ writes: ["PATCH issues/700"], comments: [] });
    expect(issues[0].state).toBe("closed");
    expect(week([])).toEqual({ writes: [], comments: [] });
    expect(week([a]).comments).toHaveLength(1);
    expect(issues).toMatchObject([{ number: 700, state: "open" }]);
  });

  it("one the owner closed stays closed until something new turns up", () => {
    const { issues, week } = fakeGitHub();
    week([a]);
    issues[0].state = "closed";
    expect(week([a])).toEqual({ writes: [], comments: [] });
    week([a, b]);
    expect(issues[0].state).toBe("open");
  });

  it("a slowdown whose figures move is not news, and a run that failed before the lock locks it next week", () => {
    const { issues, week } = fakeGitHub();
    const slow = (note: string) => finding("slowdown", "CI's `tests` job", { note });
    week([slow("7.0 min")]);
    issues[0].locked = false;
    expect(week([slow("7.4 min")])).toEqual({ writes: ["PUT issues/700/lock", "PATCH issues/700"], comments: [] });
    expect(issues[0].body).toContain("- CI's `tests` job: 7.4 min");
  });

  it("only the workflow's own issue is it: not another title, a pull request or one without the mark", () => {
    const issue = { number: 1, title: "Upkeep", state: "open", locked: true, body: issueBody({ repo: to.repo, findings: [a] }) };
    expect(upkeepIssue([{ ...issue, body: "mine" }, { ...issue, title: "Other" }, { ...issue, pull_request: {} }])).toBeNull();
    expect(upkeepIssue([{ ...issue, number: 9 }, issue])?.number).toBe(1);
  });

  it("a text that must not be public writes nothing", () => {
    const writes: string[] = [];
    const steps = plan({ issue: null, findings: [finding("file", "postgres://u:p@host/db")], ...to });
    expect(() => carryOut(steps, { issue: null, write: (p) => writes.push(p) })).toThrow(/a connection string/);
    expect(writes).toEqual([]);
  });

  it("notifies nobody but the owner, and stays under GitHub's limit however much is found", () => {
    const many = Array.from({ length: 900 }, (_, i) => finding("export", `name${i}`, { where: [`src/${"long/".repeat(20)}${i}.ts`] }));
    const [step] = plan({ issue: null, findings: [finding("package", "@types/x"), ...many], ...to }) as { body: string }[];
    expect(step.body.match(/(?<![\w`])@[a-z]+/g)).toEqual(["@jtillmanio"]);
    expect(step.body.length).toBeLessThan(65_536);
    expect(step.body).toContain("more, in the run's log");
    const log = unusedLog({ fresh: many, known: [], gone: [] });
    expect(many.filter((f) => !log.some((l) => l.startsWith(`  new: ${keyOf(f)}, in `)))).toEqual([]);
  });

  it("the log is public too: it refuses what the issue would", () => {
    expect(() => unusedLog({ fresh: [finding("file", "postgres://u:p@host/db")], known: [], gone: [] })).toThrow(/a connection string/);
  });
});

describe("the workflow", () => {
  const yml = read(".github/workflows/upkeep.yml");
  const report = yml.slice(yml.indexOf("\n  report:\n"), yml.indexOf("\n  try:\n")), tryJob = yml.slice(yml.indexOf("\n  try:\n"));

  it("runs weekly and by hand, only on main and only while UPKEEP is on", () => {
    expect(yml).toMatch(/schedule:\n {4}- cron: "\d+ \d+ \* \* 1"/);
    expect(yml).toContain("workflow_dispatch:");
    expect(report).toContain("if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main' && vars.UPKEEP == 'on'");
  });

  it("can write issues and nothing else, holds no secret, and a pull request's own run can write nothing", () => {
    expect(yml).toContain("\npermissions: {}\n");
    expect(yml.match(/^ +[\w-]+: write$/gm)).toEqual(["      issues: write"]);
    expect(report).toContain("issues: write");
    expect(yml).not.toMatch(/\{\{[^}]*secrets\./);
    expect(tryJob).not.toContain("--post");
  });

  it("tries a change to anything it runs on", () => {
    for (const file of ["knip.jsonc", "scripts/upkeep.mjs", "scripts/upkeep-baseline.json", "scripts/lib/upkeep-findings.mjs", "scripts/lib/upkeep-issue.mjs"]) expect(yml).toContain(`      - ${file}\n`);
  });
});
