// Task 5.34, part 2 of 4 (TASK-210, D-210, D-212) against the TEST database: *Done planning* is a
// quarter_planned row, and *Plan the next quarter* is due for the quarter the rule picks while it has none:
// the next quarter once it is open (N weeks before it starts, TASK-209), else the quarter you're in. The
// route records and undoes it; migration 0042 records the quarter it lands in, so the first reminder is
// for the next one. TASK-212 (the last describe here) draws the line, the Inbox row and the button.
import { readFileSync } from "node:fs";
import { Window } from "happy-dom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { quarterAfter, quarterOf, reminderQuarter } from "../src/lib/plan-open";
import { easternDay } from "../src/lib/finish-date";
import { UndoProvider } from "../src/components/Undo";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
const UP = readFileSync("drizzle/0042_quarter_planned.sql", "utf8");

// The route's open-quarter check reads today(): each test sets the day it is about.
const clock = vi.hoisted(() => ({ day: "2026-12-18" }));
vi.mock("@/lib/finish-date", async (orig) => ({
  ...(await orig<typeof import("../src/lib/finish-date")>()), today: () => clock.day,
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => USER,
  requireUserId: async () => USER,
}));
// The pages draw client components (the thumb bar, the status control) outside an app.
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  usePathname: () => "/books",
  useSearchParams: () => new URLSearchParams(),
}));

const sql = testSql();
let q: typeof import("../src/db/plan-queries");
let route: typeof import("../src/app/api/plan/planned/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = await import("../src/db/plan-queries");
  route = await import("../src/app/api/plan/planned/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  clock.day = "2026-12-18";
  await truncateAll(sql);
  await sql`TRUNCATE quarter_planned`;
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
});

const planned = async () => (await sql<{ period: string }[]>`SELECT period FROM quarter_planned ORDER BY period`)
  .map((r) => r.period);

const call = async (method: "POST" | "DELETE", body: unknown) => {
  const req = new Request("http://x/api/plan/planned", {
    method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const res = await (method === "POST" ? route.POST(req) : route.DELETE(req));
  return { status: res.status, json: await res.json() };
};

describe("the reminder against Done planning and its Undo (AC-1, this part of the Check's npm test half)", () => {
  it("with today 2026-12-18 and 2027-Q1 not planned it is due; Done planning settles it; Undo makes it due again", async () => {
    await sql`INSERT INTO quarter_planned (period) VALUES ('2026-Q4')`;
    expect(await q.planReminder(USER, "2026-12-18")).toBe("2027-Q1");

    expect((await call("POST", { period: "2027-Q1" })).status).toBe(200);
    expect(await q.planReminder(USER, "2026-12-18")).toBeNull();

    expect((await call("DELETE", { period: "2027-Q1" })).status).toBe(200);
    expect(await q.planReminder(USER, "2026-12-18")).toBe("2027-Q1");
  });
});

describe("planReminder: when Plan the next quarter is due (AC-2)", () => {
  it("N = 2, 2026-Q4 planned: null on 2026-12-17, 2027-Q1 from 2026-12-18 and still on 2027-01-05", async () => {
    await sql`INSERT INTO quarter_planned (period) VALUES ('2026-Q4')`;
    expect(await q.planReminder(USER, "2026-12-17")).toBeNull();
    expect(await q.planReminder(USER, "2026-12-18")).toBe("2027-Q1");
    expect(await q.planReminder(USER, "2027-01-05")).toBe("2027-Q1");
  });

  it("with 2027-Q1 recorded it is null until 2027-03-18, when 2027-Q2 opens", async () => {
    await sql`INSERT INTO quarter_planned (period) VALUES ('2026-Q4'), ('2027-Q1')`;
    expect(await q.planReminder(USER, "2026-12-18")).toBeNull();
    expect(await q.planReminder(USER, "2027-01-05")).toBeNull();
    expect(await q.planReminder(USER, "2027-03-17")).toBeNull();
    expect(await q.planReminder(USER, "2027-03-18")).toBe("2027-Q2");
  });

  it("reads N from the settings row: with N = 0, 2027-Q1 comes due on 2027-01-01, not before", async () => {
    await sql`INSERT INTO quarter_planned (period) VALUES ('2026-Q4')`;
    await sql`INSERT INTO reading_settings (user_id, plan_opens_weeks) VALUES (${USER}, 0)`;
    expect(await q.planReminder(USER, "2026-12-18")).toBeNull();
    expect(await q.planReminder(USER, "2026-12-31")).toBeNull();
    expect(await q.planReminder(USER, "2027-01-01")).toBe("2027-Q1");
  });

  it("the pure rule: the open next quarter alone can be due; before it opens, the quarter you're in", () => {
    const none = new Set<string>();
    expect(reminderQuarter("2026-12-01", 2, none)).toBe("2026-Q4");
    expect(reminderQuarter("2026-12-18", 2, none)).toBe("2027-Q1");
    expect(reminderQuarter("2026-12-18", 2, new Set(["2027-Q1"]))).toBeNull();
    expect(reminderQuarter("2026-12-01", 2, new Set(["2026-Q4"]))).toBeNull();
    expect(reminderQuarter("2027-03-18", 2, new Set(["2027-Q1"]))).toBe("2027-Q2");
    expect(reminderQuarter("2026-12-31", 0, new Set(["2026-Q4"]))).toBeNull();
    expect(quarterOf("2026-12-31")).toBe("2026-Q4");
    expect(quarterOf("2027-01-01")).toBe("2027-Q1");
    expect(quarterAfter("2026-Q4")).toBe("2027-Q1");
    expect(quarterAfter("2027-Q2")).toBe("2027-Q3");
  });
});

describe("POST and DELETE /api/plan/planned (AC-3)", () => {
  it("on 2026-12-18 a POST for 2027-Q1 writes one row, a second leaves one; DELETE removes it", async () => {
    const first = await call("POST", { period: "2027-Q1" });
    expect(first).toEqual({ status: 200, json: { ok: true, period: "2027-Q1", recorded: true } });
    expect(await planned()).toEqual(["2027-Q1"]);

    const second = await call("POST", { period: "2027-Q1" });
    expect(second).toEqual({ status: 200, json: { ok: true, period: "2027-Q1", recorded: false } });
    expect(await planned()).toEqual(["2027-Q1"]);

    expect(await call("DELETE", { period: "2027-Q1" })).toEqual({ status: 200, json: { ok: true } });
    expect(await planned()).toEqual([]);
    // Nothing left to undo: the second Undo changes nothing and says so.
    { const no = await call("DELETE", { period: "2027-Q1" }); expect([no.status, no.json]).toEqual([409, { error: "This quarter is no longer marked as planned." }]); }
  });

  it("a bare year, On deck and a closed 2027-Q2 each answer 400 and write nothing", async () => {
    for (const period of ["2027", "on_deck"]) {
      const res = await call("POST", { period });
      expect(res.status).toBe(400);
      expect(res.json.error).toMatch(/quarter/);
    }
    const closed = await call("POST", { period: "2027-Q2" });
    expect(closed).toEqual({
      status: 400,
      json: { error: "Q2 2027 opens 18 Mar.", reason: "closed", period: "2027-Q2", opensOn: "2027-03-18" },
    });
    expect((await call("POST", {})).status).toBe(400);
    expect(await planned()).toEqual([]);
  });

  it("the day before it opens, 2027-Q1 is closed too, and a DELETE that isn't a quarter answers 400", async () => {
    clock.day = "2026-12-17";
    expect((await call("POST", { period: "2027-Q1" })).status).toBe(400);
    expect((await call("DELETE", { period: "on_deck" })).status).toBe(400);
    expect(await planned()).toEqual([]);
  });
});

describe("migration 0042 records the quarter it lands in (AC-4)", () => {
  it("runs to one row, the current Eastern quarter, and right after it the reminder is not due", async () => {
    // The test database is already at 0042: drop the table and run the whole migration again, rolled back.
    class Rollback extends Error {}
    let rows: string[] = [];
    await sql.begin(async (tx) => {
      await tx`DROP TABLE quarter_planned`;
      for (const statement of UP.split("--> statement-breakpoint")) await tx.unsafe(statement);
      rows = (await tx<{ period: string }[]>`SELECT period FROM quarter_planned`).map((r) => r.period);
      throw new Rollback();
    }).catch((e) => {
      if (!(e instanceof Rollback)) throw e;
    });
    const now = quarterOf(easternDay(new Date()));
    expect(rows).toEqual([now]);

    // A day in that quarter before the next one opens (its first day): due with no row, settled by the migration's.
    const firstDay = `${now.slice(0, 4)}-${String((Number(now.slice(-1)) - 1) * 3 + 1).padStart(2, "0")}-01`;
    expect(await q.planReminder(USER, firstDay)).toBe(now);
    await sql`INSERT INTO quarter_planned (period) VALUES (${rows[0]})`;
    expect(await q.planReminder(USER, firstDay)).toBeNull();
  });
});

describe("quarter_planned is the owner's, not a user's (AC-5)", () => {
  it("has no user_id column, and refuses a period that isn't a quarter", async () => {
    const cols = (await sql<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns WHERE table_name = 'quarter_planned' ORDER BY column_name`)
      .map((r) => r.column_name);
    // With what was planned then, and what its close carried (task 5.62).
    expect(cols).toEqual(["books", "carried", "period", "planned_at", "words"]);
    await expect(sql`INSERT INTO quarter_planned (period) VALUES ('2027')`).rejects.toMatchObject({ code: "23514" });
  });
});

// TASK-212 (5.34, 4 of 4): the line on the books dashboard and the row at the top of the Inbox, read at a fixed day.
describe("the reminder on screen: the dashboard line and the Inbox row (AC-2, AC-4)", () => {
  const dash = async () => {
    const { default: Books } = await import("../src/app/books/page");
    const window = new Window();
    window.document.body.innerHTML = renderToStaticMarkup(createElement(UndoProvider, null, await Books()));
    return window.document;
  };
  const inbox = async () => {
    const { default: Inbox } = await import("../src/app/inbox/page");
    const window = new Window();
    window.document.body.innerHTML = renderToStaticMarkup(createElement(UndoProvider, null, await Inbox()));
    return window.document;
  };
  /** The rollup slot's grey lines, in the order they are drawn. */
  const lines = (doc: Awaited<ReturnType<typeof dash>>) =>
    [...doc.querySelectorAll('[data-slot="rollup"] > p')].map((p) => p.className);

  it("on 2026-12-18 (N = 2, 2027-Q1 not planned) the rollup slot shows Plan Q1 2027 → in grey, linking to the plan on 2027, ahead of the parked review and the progress link", async () => {
    await sql`INSERT INTO quarter_planned (period) VALUES ('2026-Q4')`;
    // A parked book makes 5.15's review due too, so the order between the two lines is on the page.
    await sql`INSERT INTO books (id, title) VALUES ('pk', 'Parked one')`;
    await sql`INSERT INTO book_status (user_id, book_id, status, parked_on) VALUES (${USER}, 'pk', 'parked', '2026-10-01')`;
    const doc = await dash();
    const line = doc.querySelector(".plan-line");
    expect(line?.textContent?.replace(/\s+/g, " ").trim()).toBe("Plan Q1 2027 →");
    expect(line?.querySelector("a")?.getAttribute("href")).toBe("/books/plan?year=2027&plan=2027-Q1");
    expect(lines(doc)).toEqual(["plan-line", "parked-line", "progress-link"]);
  });

  it("the Inbox's first row on that day is Plan Q1 2027 with a Plan link, above the parked review, and the heading counts it", async () => {
    await sql`INSERT INTO quarter_planned (period) VALUES ('2026-Q4')`;
    await sql`INSERT INTO books (id, title) VALUES ('pk', 'Parked one')`;
    await sql`INSERT INTO book_status (user_id, book_id, status, parked_on) VALUES (${USER}, 'pk', 'parked', '2026-10-01')`;
    const doc = await inbox();
    const rows = [...doc.querySelectorAll("ul.notes > li")];
    expect(rows.map((r) => r.querySelector(".rt")?.textContent)).toEqual(["Plan Q1 2027", "Parked review"]);
    expect(rows[0].querySelector(".rs")?.textContent?.replace(/\s+/g, " ").trim()).toBe("books starts 1 Jan");
    const link = rows[0].querySelector("a");
    expect(link?.getAttribute("href")).toBe("/books/plan?year=2027&plan=2027-Q1");
    expect(link?.getAttribute("aria-label")).toBe("Plan Q1 2027");
    expect(doc.querySelector("h2.s .more")?.textContent).toBe("2");
  });

  it("says started 1 Jan once the quarter is under way and still unplanned", async () => {
    clock.day = "2027-01-05";
    await sql`INSERT INTO quarter_planned (period) VALUES ('2026-Q4')`;
    const doc = await inbox();
    expect(doc.querySelector("ul.notes > li .rs")?.textContent?.replace(/\s+/g, " ").trim()).toBe("books started 1 Jan");
  });

  it("shows neither on 2026-12-17 (2026-Q4 recorded; 2027-Q1 not open yet), nor with 2027-Q1 planned on 2026-12-18", async () => {
    await sql`INSERT INTO quarter_planned (period) VALUES ('2026-Q4')`;
    clock.day = "2026-12-17";
    expect((await dash()).querySelector(".plan-line")).toBeNull();
    expect((await inbox()).querySelector(".plan-reminder")).toBeNull();
    clock.day = "2026-12-18";
    await sql`INSERT INTO quarter_planned (period) VALUES ('2027-Q1')`;
    expect((await dash()).querySelector(".plan-line")).toBeNull();
    expect((await inbox()).querySelector(".plan-reminder")).toBeNull();
  });

  it("Done planning takes the line and the row off the pages, and its Undo brings both back; nothing was added to the quarter", async () => {
    await sql`INSERT INTO quarter_planned (period) VALUES ('2026-Q4')`;
    expect((await dash()).querySelector(".plan-line")).not.toBeNull();
    expect((await inbox()).querySelector(".plan-reminder")).not.toBeNull();

    expect((await call("POST", { period: "2027-Q1" })).status).toBe(200);
    expect(await planned()).toContain("2027-Q1");
    expect((await dash()).querySelector(".plan-line")).toBeNull();
    expect((await inbox()).querySelector(".plan-reminder")).toBeNull();

    expect((await call("DELETE", { period: "2027-Q1" })).status).toBe(200);
    expect((await dash()).querySelector(".plan-line")).not.toBeNull();
    expect((await inbox()).querySelector(".plan-reminder")).not.toBeNull();
  });
});
