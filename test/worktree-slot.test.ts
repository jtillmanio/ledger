import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { requireTestUrl, WORKTREE_ENV } from "../scripts/lib/testdb.mjs";
import { E2E_PORT, e2ePort, planE2e } from "../scripts/lib/e2e.mjs";
import { claimSlot, envValue, renderClaim, slotFor } from "../scripts/lib/worktree-slot.mjs";
import { testSql, type TestSql } from "./db";

// Two sessions at once (workflow.wipLimit 2) each need a test database and a
// browser-suite port of their own: the tests truncate, and the suite's server
// refuses to share a port. This takes a lock on the test database, and changes
// no row.

const MAIN = 'TEST_DATABASE_URL="postgresql://postgres@localhost:5433/ledger_test"\n';
const LIVE = "postgresql://l:l@live-host.example/reading";

describe("claimSlot: a worktree's own test database and port", () => {
  it("claims ledger_test_2 and port 3200 when nobody else has", () => {
    const claim = claimSlot({ mainEnv: MAIN, otherClaims: [], existing: ["ledger_test", "ledger_test_2"] });
    expect(claim.error).toBeUndefined();
    expect(claim.slot).toMatchObject({ n: 2, db: "ledger_test_2", port: 3200 });
    expect(envValue(claim.text, "TEST_DATABASE_URL")).toBe("postgresql://postgres@localhost:5433/ledger_test_2");
    expect(envValue(claim.text, "E2E_PORT")).toBe("3200");
  });

  it("skips a slot another worktree claimed, and takes the next that exists", () => {
    const other = renderClaim(slotFor("postgresql://postgres@localhost:5433/ledger_test", 2));
    const claim = claimSlot({ mainEnv: MAIN, otherClaims: [other, ""], existing: ["ledger_test", "ledger_test_2", "ledger_test_3"] });
    expect(claim.slot).toMatchObject({ db: "ledger_test_3", port: 3201 });
  });

  it("never hands out the main checkout's database or port", () => {
    const claim = claimSlot({ mainEnv: MAIN, otherClaims: [], existing: ["ledger_test", "ledger_test_2"] });
    expect(claim.slot?.db).not.toBe("ledger_test");
    expect(claim.slot?.port).not.toBe(E2E_PORT);
  });

  it("refuses, naming the database to create, when every slot that exists is taken", () => {
    const other = renderClaim(slotFor("postgresql://postgres@localhost:5433/ledger_test", 2));
    const claim = claimSlot({ mainEnv: MAIN, otherClaims: [other], existing: ["ledger_test", "ledger_test_2"] });
    expect(claim.slot).toBeUndefined();
    expect(claim.error).toMatch(/no free test database/);
    expect(claim.error).toContain("createdb -h localhost -p 5433 -U postgres ledger_test_3");
  });

  it("refuses when the main checkout has no TEST_DATABASE_URL, rather than guessing one", () => {
    expect(claimSlot({ mainEnv: "DATABASE_URL=x\n", otherClaims: [], existing: [] }).error).toMatch(/no TEST_DATABASE_URL/);
  });

  it("keeps the credentials and query string of the main checkout's URL", () => {
    const s = slotFor("postgresql://u:p%40ss@db.example:6543/reading_test?sslmode=require", 3);
    expect(s.url).toBe("postgresql://u:p%40ss@db.example:6543/reading_test_3?sslmode=require");
    expect(s.port).toBe(3201);
  });

  it("gives every slot a port past the ui-verifier range (3100 + a task number mod 100)", () => {
    for (let n = 2; n <= 9; n++) expect(slotFor("postgresql://h/x", n).port).toBeGreaterThanOrEqual(3200);
  });
});

describe("the script: one claim at a time", { timeout: 60_000 }, () => {
  const script = resolve(__dirname, "..", "scripts", "worktree-slot.mjs");
  const lib = pathToFileURL(resolve(__dirname, "..", "scripts", "lib", "worktree-slot.mjs")).href;
  const LOCK = "ledger:worktree-slot";
  let testUrl: string;
  /** The main checkout's database here: `ledger_test`, or `ledger_test_<n>` when this suite runs in a worktree. */
  let base: string;
  let dir: string;
  let a: string;
  let b: string;
  /** Takes the script's lock on its own connection, as another worktree's claim would. */
  let holder: TestSql;
  let watcher: TestSql;

  const git = (...args: string[]) => {
    const r = spawnSync("git", args, { cwd: join(dir, "main"), encoding: "utf8" });
    if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
    return r.stdout;
  };
  const addWorktree = (name: string) => {
    git("worktree", "add", "--quiet", "--detach", join(dir, name));
    return join(dir, name);
  };
  const mainEnv = (url: string) => writeFileSync(join(dir, "main", ".env"), `TEST_DATABASE_URL="${url}"\n`);
  const claimFile = (cwd: string) => join(cwd, WORKTREE_ENV);
  const holds = (cwd: string, n: number) => writeFileSync(claimFile(cwd), renderClaim(slotFor(testUrl, n)));
  const claimed = (cwd: string) => {
    const text = readFileSync(claimFile(cwd), "utf8");
    return { url: envValue(text, "TEST_DATABASE_URL"), port: Number(envValue(text, "E2E_PORT")) };
  };
  const slot = (n: number) => ({ url: slotFor(testUrl, n).url, port: 3198 + n });
  /** `--databases` for the main checkout's database and slots 2 to `last`. */
  const databases = (last: number) =>
    `--databases=${[base, ...Array.from({ length: last - 1 }, (_, i) => `${base}_${i + 2}`)].join(",")}`;

  /** Starts the real script in a worktree. Not spawnSync: two run at once. */
  const claim = (cwd: string, ...args: string[]) =>
    new Promise<{ status: number | null; stdout: string; stderr: string }>((done, failed) => {
      const child = spawn(process.execPath, [script, ...args], { cwd });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (d) => (stdout += d));
      child.stderr.on("data", (d) => (stderr += d));
      child.on("error", failed);
      child.on("close", (status) => done({ status, stdout, stderr }));
    });

  const lock = () => holder`SELECT pg_advisory_lock(hashtext(${LOCK}))`;
  const unlock = () => holder`SELECT pg_advisory_unlock_all()`;
  /** Resolves once `n` claims wait for a lock in this database; fails after 10 s. */
  const waiting = async (n: number) => {
    let count = 0;
    for (let i = 0; i < 200 && count < n; i++) {
      [{ count }] = await watcher<{ count: number }[]>`
        SELECT count(*)::int AS count FROM pg_locks WHERE locktype = 'advisory' AND NOT granted
        AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`;
      if (count < n) await new Promise((r) => setTimeout(r, 50));
    }
    expect(count, "claims waiting for the lock").toBe(n);
  };

  beforeAll(() => {
    testUrl = requireTestUrl();
    base = decodeURIComponent(new URL(testUrl).pathname.slice(1));
    holder = testSql();
    watcher = testSql();
    // The long name: git answers with it, and a Windows short name would not match.
    dir = realpathSync.native(mkdtempSync(join(tmpdir(), "ledger-claim-")));
    mkdirSync(join(dir, "main"));
    git("init", "--quiet", "-b", "main");
    appendFileSync(
      join(dir, "main", ".git", "config"),
      "[user]\n\tname = t\n\temail = t@example.invalid\n[core]\n\thooksPath = none\n[commit]\n\tgpgsign = false\n",
    );
    git("commit", "--quiet", "--allow-empty", "-m", "main");
    a = addWorktree("a");
    b = addWorktree("b");
  }, 60_000);

  beforeEach(() => {
    mainEnv(testUrl);
    for (const cwd of [a, b]) rmSync(claimFile(cwd), { force: true });
  });
  afterEach(async () => {
    await unlock();
  });
  afterAll(async () => {
    await holder?.end();
    await watcher?.end();
    if (dir) rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  });

  it("two worktrees set up at the same moment get different databases and ports, ten times", async () => {
    for (let round = 1; round <= 10; round++) {
      for (const cwd of [a, b]) rmSync(claimFile(cwd), { force: true });
      await lock();
      const both = [claim(a, databases(3)), claim(b, databases(3))];
      await waiting(2);
      await unlock();
      const results = await Promise.all(both);
      expect(results.map((r) => [r.status, r.stderr]), `round ${round}`).toEqual([[0, ""], [0, ""]]);
      const got = [claimed(a), claimed(b)].sort((x, y) => x.port - y.port);
      expect(got, `round ${round}`).toEqual([slot(2), slot(3)]);
    }
  });

  it.each([
    ["removed with git", (wt: string) => void git("worktree", "remove", "--force", wt)],
    ["deleted by hand, so git still lists it", (wt: string) => rmSync(wt, { recursive: true, force: true, maxRetries: 5 })],
  ])("a claim whose worktree is gone doesn't block the next: %s", async (how, remove) => {
    const gone = addWorktree("gone");
    try {
      expect(await claim(gone, databases(3))).toMatchObject({ status: 0 });
      expect(claimed(gone)).toEqual(slot(2));
      remove(gone);
      expect(git("worktree", "list", "--porcelain").includes("/gone")).toBe(how.startsWith("deleted"));
      expect(await claim(a, databases(3))).toMatchObject({ status: 0 });
      expect(claimed(a)).toEqual(slot(2));
    } finally {
      rmSync(gone, { recursive: true, force: true, maxRetries: 5 });
      git("worktree", "prune");
    }
  });

  it("a worktree made and claimed while the script waited is counted", async () => {
    await lock();
    const pending = claim(a, databases(3));
    await waiting(1);
    const c = addWorktree("c");
    try {
      holds(c, 2);
      await unlock();
      expect(await pending).toMatchObject({ status: 0 });
      expect(claimed(a)).toEqual(slot(3));
    } finally {
      git("worktree", "remove", "--force", c);
    }
  });

  it("the claim is written by the time the next in line gets the lock", async () => {
    const next = testSql();
    try {
      for (let round = 1; round <= 5; round++) {
        rmSync(claimFile(a), { force: true });
        await lock();
        const pending = claim(a, databases(3));
        await waiting(1);
        // Postgres hands the lock over in the order it was asked for.
        const written = next`SELECT pg_advisory_lock(hashtext(${LOCK}))`.then(() => existsSync(claimFile(a)));
        await waiting(2);
        await unlock();
        expect(await written, `round ${round}`).toBe(true);
        await next`SELECT pg_advisory_unlock_all()`;
        expect(await pending).toMatchObject({ status: 0 });
      }
    } finally {
      await next.end();
    }
  });

  it("takes the next database, and keeps its claim when run again", async () => {
    holds(b, 2);
    expect(await claim(a, databases(3))).toMatchObject({ status: 0 });
    expect(claimed(a)).toEqual(slot(3));
    const before = { text: readFileSync(claimFile(a), "utf8"), at: statSync(claimFile(a)).mtimeMs };
    const again = await claim(a, databases(3));
    expect(again).toMatchObject({ status: 0, stderr: "" });
    expect(again.stdout).toContain(`keeping ${WORKTREE_ENV} (${base}_3, port 3201)`);
    expect({ text: readFileSync(claimFile(a), "utf8"), at: statSync(claimFile(a)).mtimeMs }).toEqual(before);
  });

  it("a script stopped while it holds the lock doesn't hold up the next", async () => {
    const code = `import postgres from "postgres";
      const { withSlotLock } = await import(${JSON.stringify(lib)});
      const sql = postgres(process.env.TEST_DATABASE_URL, { max: 1, prepare: false });
      await withSlotLock(sql, 10000, () => { console.log("held"); return new Promise(() => {}); });`;
    // From the project, so that "postgres" resolves.
    const child = spawn(process.execPath, ["--input-type=module", "-e", code], {
      cwd: resolve(__dirname, ".."),
      env: { ...process.env, TEST_DATABASE_URL: testUrl },
    });
    const closed = new Promise((r) => child.on("close", r));
    try {
      const said = await new Promise<string>((r) => {
        let out = "";
        for (const stream of [child.stdout, child.stderr]) stream.on("data", (d) => { out += d; if (out.includes("held")) r(out); });
        child.on("close", () => r(out));
      });
      expect(said).toBe("held\n");
      expect(await claim(a, databases(3), "--wait-ms=300")).toMatchObject({ status: 1 });
      child.kill("SIGKILL");
      await closed;
      expect(await claim(a, databases(3), "--wait-ms=10000")).toMatchObject({ status: 0, stderr: "" });
      expect(claimed(a)).toEqual(slot(2));
    } finally {
      child.kill("SIGKILL");
    }
  });

  it("gives up after the limit, says what it waited for, and claims nothing", async () => {
    await lock();
    const from = Date.now();
    const r = await claim(a, databases(3), "--wait-ms=300");
    expect(r).toMatchObject({ status: 1, stdout: "" });
    // Its own limit, not the default 30 s.
    expect(Date.now() - from).toBeLessThan(15_000);
    expect(r.stderr).toMatch(/^worktree-slot: waited 0\.3 s for another worktree's claim to finish/);
    expect(r.stderr).toContain(`'${LOCK}' in ${base} on ${new URL(testUrl).hostname}:`);
    expect(r.stderr).not.toContain("://");
    expect(existsSync(claimFile(a))).toBe(false);
  });

  it.each(["0", "-1", "abc", "1.5"])("refuses a wait limit that isn't a whole number from 1 up: %s", async (ms) => {
    const r = await claim(a, databases(3), `--wait-ms=${ms}`);
    expect(r).toMatchObject({ status: 1, stdout: "" });
    expect(r.stderr).toBe(`worktree-slot: --wait-ms is "${ms}": use a whole number of milliseconds from 1 up.\n`);
    expect(existsSync(claimFile(a))).toBe(false);
  });

  it("refuses an option it doesn't know, in one line", async () => {
    const r = await claim(a, databases(3), "--wait=300");
    expect(r).toMatchObject({ status: 1, stdout: "" });
    expect(r.stderr).toMatch(/^worktree-slot: Unknown option '--wait'.*\n$/);
    expect(existsSync(claimFile(a))).toBe(false);
  });

  it("with no free database it names the one to create, and lets the lock go", async () => {
    holds(b, 2);
    const r = await claim(a, databases(2));
    expect(r).toMatchObject({ status: 1, stdout: "" });
    expect(r.stderr).toMatch(new RegExp(`createdb .* ${base}_3\\)`));
    expect(existsSync(claimFile(a))).toBe(false);
    expect(await claim(a, databases(3), "--wait-ms=2000")).toMatchObject({ status: 0 });
    expect(claimed(a)).toEqual(slot(3));
  });

  it("asks the server which databases exist when nobody names them", async () => {
    const existing = (await watcher<{ name: string }[]>`SELECT datname AS name FROM pg_database WHERE NOT datistemplate`).map((r) => r.name);
    // CI's server has no second database, a PC's may: the answer is whatever that list gives.
    const expected = claimSlot({ mainEnv: `TEST_DATABASE_URL="${testUrl}"`, otherClaims: [], existing });
    const r = await claim(a);
    if (expected.error) expect(r).toEqual({ status: 1, stdout: "", stderr: `worktree-slot: ${expected.error}\n` });
    else expect([r.status, claimed(a).url]).toEqual([0, expected.slot?.url]);
  });

  it("with the server down it claims nothing, and a worktree that has a claim keeps it", async () => {
    mainEnv("postgresql://postgres:hidden@127.0.0.1:1/reading_test");
    const r = await claim(a, databases(3));
    expect(r).toMatchObject({ status: 1, stdout: "" });
    expect(r.stderr).toMatch(/^worktree-slot: could not reach the test server: \S/);
    expect(r.stderr).not.toContain("hidden");
    expect(existsSync(claimFile(a))).toBe(false);
    holds(a, 2);
    expect(await claim(a, databases(3))).toMatchObject({ status: 0, stderr: "" });
  });
});

describe("loadDotEnv: .env.worktree wins over .env", () => {
  it("takes TEST_DATABASE_URL and E2E_PORT from .env.worktree, the rest from .env", () => {
    const dir = mkdtempSync(join(tmpdir(), "ledger-slot-"));
    try {
      writeFileSync(join(dir, ".env"), `${MAIN}DATABASE_URL="${LIVE}"\n`);
      writeFileSync(join(dir, WORKTREE_ENV), renderClaim(slotFor("postgresql://postgres@localhost:5433/ledger_test", 2)));
      const lib = pathToFileURL(resolve(__dirname, "..", "scripts", "lib", "testdb.mjs")).href;
      const code = `const { loadDotEnv } = await import(${JSON.stringify(lib)}); loadDotEnv();
        console.log(JSON.stringify({ t: process.env.TEST_DATABASE_URL, p: process.env.E2E_PORT, d: process.env.DATABASE_URL }));`;
      const env = { ...process.env };
      delete env.TEST_DATABASE_URL;
      delete env.E2E_PORT;
      delete env.DATABASE_URL;
      const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], { cwd: dir, env, encoding: "utf8" });
      expect(r.stderr).toBe("");
      expect(JSON.parse(r.stdout)).toEqual({ t: "postgresql://postgres@localhost:5433/ledger_test_2", p: "3200", d: LIVE });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("e2ePort: the browser suite listens where E2E_PORT says", () => {
  const env = { TEST_DATABASE_URL: "postgresql://t:t@test-host.example/reading_test", DATABASE_URL: LIVE };

  it("defaults to 3199 and takes E2E_PORT when set", () => {
    expect(e2ePort({})).toEqual({ port: 3199 });
    expect(planE2e({ ...env, E2E_PORT: "3200" })).toMatchObject({
      serverCommand: "npx next dev --port 3200",
      baseUrl: "http://localhost:3200",
    });
  });

  it("refuses an E2E_PORT that is not a usable port, before anything starts", () => {
    for (const bad of ["abc", "80", "70000", "3200.5"]) {
      const plan = planE2e({ ...env, E2E_PORT: bad });
      expect(plan.serverCommand).toBeUndefined();
      expect(plan.error).toMatch(/E2E_PORT is ".*": use a whole number from 1024 to 65535/);
    }
  });
});
