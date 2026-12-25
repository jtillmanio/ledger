// npm run db:refresh (scripts/db-refresh.mjs): which Neon branch it may reset from production, and when it is done.
// Pure functions only: nothing here reaches Neon or a database.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { operationsDone, planRefresh } from "../scripts/lib/db-refresh.mjs";

const MAIN = { id: "br-main", name: "main", default: true, parent_id: null };
const DEV = { id: "br-dev", name: "dev", parent_id: "br-main" };
const SNAP = { id: "br-snap", name: "pre-release/202612081200-abc1234", parent_id: "br-main" };
const ENDPOINTS = [
  { id: "ep-dry-sun-111", branch_id: "br-main" },
  { id: "ep-late-king-222", branch_id: "br-dev" },
  { id: "ep-snap-333", branch_id: "br-snap" },
];
const DEV_URL = "postgresql://u:p@ep-late-king-222-pooler.us-east-2.aws.neon.tech/reading?sslmode=require";
const base = { url: DEV_URL, testUrl: "postgresql://u:p@localhost:5433/ledger_test", live: "false", branches: [MAIN, DEV, SNAP], endpoints: ENDPOINTS };

describe("planRefresh: the branch db:refresh resets", () => {
  it("resets the branch .env's pooled DATABASE_URL connects to, from the default branch", () => {
    expect(planRefresh(base)).toEqual({ branch: DEV, parent: MAIN });
  });

  it("finds it from a direct (unpooled) URL too", () => {
    expect(planRefresh({ ...base, url: DEV_URL.replace("-pooler", "") }).branch).toEqual(DEV);
  });

  it("treats a branch marked primary (Neon's older flag) as the default", () => {
    const main = { ...MAIN, default: undefined, primary: true };
    expect(planRefresh({ ...base, branches: [main, DEV] })).toEqual({ branch: DEV, parent: main });
  });

  it("refuses production itself", () => {
    const r = planRefresh({ ...base, url: "postgresql://u:p@ep-dry-sun-111-pooler.us-east-2.aws.neon.tech/reading" });
    expect(r.error).toMatch(/default branch `main`: production/);
  });

  it("refuses when .env says LEDGER_LIVE", () => {
    for (const live of ["true", "TRUE", "1", "yes", "on", "ture"]) expect(planRefresh({ ...base, live }).error).toMatch(/LEDGER_LIVE/);
    for (const live of [undefined, "", "false", "0", " No "]) expect(planRefresh({ ...base, live }).error).toBeUndefined();
  });

  it("refuses the test database", () => {
    expect(planRefresh({ ...base, testUrl: DEV_URL }).error).toMatch(/TEST_DATABASE_URL/);
  });

  it("refuses a URL that isn't a Neon endpoint, or one the project doesn't have", () => {
    expect(planRefresh({ ...base, url: "postgresql://u:p@localhost:5432/reading" }).error).toMatch(/isn't a Neon endpoint/);
    expect(planRefresh({ ...base, url: undefined }).error).toMatch(/not set/);
    const other = "postgresql://u:p@ep-other-999.us-east-2.aws.neon.tech/reading";
    expect(planRefresh({ ...base, url: other }).error).toMatch(/isn't in NEON_PROJECT_ID's project/);
  });

  it("refuses a branch whose parent isn't the default branch: it would copy a snapshot, not production", () => {
    const dev = { ...DEV, parent_id: "br-snap" };
    expect(planRefresh({ ...base, branches: [MAIN, dev, SNAP] }).error).toMatch(/parent is `pre-release\/.*`, not the default branch/);
  });

  it("refuses a protected or root branch", () => {
    expect(planRefresh({ ...base, branches: [MAIN, { ...DEV, protected: true }] }).error).toMatch(/protected/);
    expect(planRefresh({ ...base, branches: [MAIN, { ...DEV, parent_id: null }] }).error).toMatch(/root branch/);
  });

  it("refuses a branch with children, which Neon would keep as a new branch", () => {
    const child = { id: "br-kid", name: "dev-kid", parent_id: "br-dev" };
    expect(planRefresh({ ...base, branches: [MAIN, DEV, child] }).error).toMatch(/child branches \(dev-kid\)/);
  });
});

describe("operationsDone: when Neon's reset has finished", () => {
  it("waits while any operation is still going", () => {
    expect(operationsDone([{ id: "a", status: "finished" }, { id: "b", status: "running" }])).toBeNull();
    expect(operationsDone([{ id: "a", status: "scheduling" }])).toBeNull();
  });
  it("is done once every operation finished or was skipped", () => {
    expect(operationsDone([{ id: "a", status: "finished" }, { id: "b", status: "skipped" }])).toBe("");
    expect(operationsDone([])).toBe("");
  });
  it("names a failed or cancelled one", () => {
    expect(operationsDone([{ id: "a", action: "reset_to_parent", status: "failed", error: "boom" }]))
      .toBe("Neon operation reset_to_parent failed: boom");
    expect(operationsDone([{ id: "a", status: "cancelled" }])).toMatch(/cancelled/);
  });
});

describe("db:refresh is wired and documented", () => {
  const read = (p: string) => readFileSync(p, "utf8");
  it("package.json runs scripts/db-refresh.mjs", () => {
    expect(JSON.parse(read("package.json")).scripts["db:refresh"]).toBe("node scripts/db-refresh.mjs");
  });
  it.each(["CLAUDE.md", "docs/COMMANDS.md", "docs/SERVICES.md", ".env.example"])("%s names it", (p) => {
    expect(read(p)).toMatch(p === ".env.example" ? /NEON_API_KEY/ : /db:refresh/);
  });
  it("the script reads .env only: no other env file", () => {
    const src = read("scripts/db-refresh.mjs");
    expect(src).toMatch(/loadDotEnv\(\);/);
    expect(src).not.toMatch(/\.env\.live|ENV_FILE|EnvFile/);
  });
});
