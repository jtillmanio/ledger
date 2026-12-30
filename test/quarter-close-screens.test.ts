// Task 5.35, part 2 of 2 (TASK-214, D-210) against the TEST database: the review on screen, read at a fixed day. With today
// 2027-01-01 a 2026-Q4 holds Reading A, Listening B and To read E and F; the books dashboard says *Close Q4 2026: 2 books
// left →* in grey (a button, since it opens the review's sheet), the Inbox lists one *Close Q4 2026* row, and when the plan is
// due for the quarter the books move into the two are one step: *Plan Q1 2027 · 2 left from Q4 →*. The carry runs on the
// Inbox's and the plan page's renders too; `?carry=off` skips it for the visit after the toast's Undo.
import { Window } from "happy-dom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { UndoProvider } from "../src/components/Undo";
import { testSql, truncateAll } from "./db";

const USER = "test-user";

const clock = vi.hoisted(() => ({ day: "2027-01-01" }));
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
let w: typeof import("../src/db/plan-quarter-writes")
  & typeof import("../src/db/plan-writes");
let carry: typeof import("../src/db/carry");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  w = {
    ...(await import("../src/db/plan-quarter-writes")),
    ...(await import("../src/db/plan-writes")),
  };
  carry = await import("../src/db/carry");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  clock.day = "2027-01-01";
  await truncateAll(sql);
  await sql`TRUNCATE quarter_planned`;
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Reader')`;
  await fixture();
});

async function book(id: string, status: string, period: string, ordinal: number, started?: string) {
  await sql`INSERT INTO books (id, title) VALUES (${id}, ${"Title " + id})`;
  await sql`INSERT INTO book_status (user_id, book_id, status, started_on, started_on_precision)
    VALUES (${USER}, ${id}, ${status}, ${started ?? null}, ${started ? "exact" : "none"})`;
  await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${USER}, ${id}, ${period}, ${ordinal})`;
}

/** 2026-Q4: A Reading, B Listening, E and F To read; 2027-Q1: G. Nothing is recorded as planned. */
async function fixture() {
  await book("a", "reading", "2026-Q4", 1, "2026-12-01");
  await book("b", "listening", "2026-Q4", 2, "2026-12-20");
  await book("e", "to_read", "2026-Q4", 3);
  await book("f", "to_read", "2026-Q4", 4);
  await book("g", "to_read", "2027-Q1", 1);
}

const plan = async (period: string) => (await sql<{ book_id: string }[]>`
  SELECT book_id FROM reading_plan WHERE user_id = ${USER} AND period = ${period} ORDER BY ordinal`).map((r) => r.book_id);
const planned = (...periods: string[]) => sql`INSERT INTO quarter_planned (period) SELECT unnest(${periods}::text[])`;

const doc = (html: string) => {
  const window = new Window();
  window.document.body.innerHTML = html;
  return window.document;
};
const dash = async () => {
  const { default: Books } = await import("../src/app/books/page");
  return doc(renderToStaticMarkup(createElement(UndoProvider, null, await Books())));
};
const inbox = async (searchParams?: Promise<{ carry?: string }>) => {
  const { default: Inbox } = await import("../src/app/inbox/page");
  return doc(renderToStaticMarkup(createElement(UndoProvider, null, await Inbox({ searchParams }))));
};
const text = (el: { textContent: string | null } | null | undefined) => el?.textContent?.replace(/\s+/g, " ").trim();
/** The rollup slot's grey lines, in the order they are drawn. */
const lines = (d: Awaited<ReturnType<typeof dash>>) => [...d.querySelectorAll('[data-slot="rollup"] > p')].map((p) => p.className);

describe("the books dashboard's line (AC-3)", () => {
  it("says Close Q4 2026: 2 books left → as a button, before the parked review's line and the progress link, never a link", async () => {
    await planned("2027-Q1");
    await sql`INSERT INTO books (id, title) VALUES ('pk', 'Parked one')`;
    await sql`INSERT INTO book_status (user_id, book_id, status, parked_on) VALUES (${USER}, 'pk', 'parked', '2026-10-01')`;
    const d = await dash();
    const line = d.querySelector(".close-line");
    expect(text(line)).toBe("Close Q4 2026: 2 books left →");
    expect(line?.querySelector("button")?.getAttribute("aria-haspopup")).toBe("dialog");
    expect(line?.querySelector("a")).toBeNull();
    expect(d.querySelector(".plan-line")).toBeNull();
    expect(lines(d)).toEqual(["close-line", "parked-line", "progress-link"]);
  });

  it("is one line with the plan's when the plan is due for the quarter the books move into: Plan Q1 2027 · 2 left from Q4 →", async () => {
    const d = await dash();
    expect(d.querySelector(".close-line")).toBeNull();
    const line = d.querySelector(".plan-line");
    expect(text(line)).toBe("Plan Q1 2027 · 2 left from Q4 →");
    expect(line?.querySelector("a")?.getAttribute("href")).toBe("/books/plan?year=2027&plan=2027-Q1");
  });

  it("is gone once the last book is decided, and the plan line goes back to saying only Plan Q1 2027 →", async () => {
    await w.decideLeftover(USER, "e", "someday", "2027-01-01");
    await w.decideLeftover(USER, "f", "next", "2027-01-01");
    const d = await dash();
    expect(d.querySelector(".close-line")).toBeNull();
    expect(text(d.querySelector(".plan-line"))).toBe("Plan Q1 2027 →");
  });
});

describe("the Inbox's row (AC-3)", () => {
  it("lists one Close Q4 2026 row first, with a Review button, and the heading counts it", async () => {
    await planned("2027-Q1");
    const d = await inbox();
    const rows = [...d.querySelectorAll("ul.notes > li")];
    expect(rows.map((r) => r.querySelector(".rt")?.textContent)).toEqual(["Close Q4 2026"]);
    expect(text(rows[0].querySelector(".rs"))).toBe("books 2 books left to decide");
    expect(text(rows[0].querySelector("button"))).toBe("Review Q4 2026");
    expect(d.querySelector("h2.s .more")?.textContent).toBe("1");
  });

  it("folds into the Plan row when the plan is due for 2027-Q1: one row, started 1 Jan · 2 left from Q4", async () => {
    const d = await inbox();
    const rows = [...d.querySelectorAll("ul.notes > li")];
    expect(rows.map((r) => r.querySelector(".rt")?.textContent)).toEqual(["Plan Q1 2027"]);
    expect(text(rows[0].querySelector(".rs"))).toBe("books started 1 Jan · 2 left from Q4");
    expect(d.querySelector("h2.s .more")?.textContent).toBe("1");
  });

  it("draws no row once nothing is left to decide", async () => {
    await planned("2027-Q1");
    await w.decideLeftover(USER, "e", "on_deck", "2027-01-01");
    await w.decideLeftover(USER, "f", "park", "2027-01-01");
    expect((await inbox()).querySelector(".close-review")).toBeNull();
  });
});

describe("the carry runs wherever the review is drawn, once (AC-2)", () => {
  it("the Inbox's first render carries A and B to the top of 2027-Q1; the dashboard's after it carries nothing more", async () => {
    await planned("2027-Q1");
    await inbox();
    expect(await plan("2027-Q1")).toEqual(["a", "b", "g"]);
    expect(await plan("2026-Q4")).toEqual(["e", "f"]);
    await dash();
    expect(await plan("2027-Q1")).toEqual(["a", "b", "g"]);
  });

  it("answers the carry to the render that ran it (the toast's Undo takes its moves back), then null; ?carry=off skips it", async () => {
    expect(await carry.carryOnRender(USER, "2027-01-01", true)).toBeNull();
    expect(await plan("2027-Q1")).toEqual(["g"]);
    const first = await carry.carryOnRender(USER, "2027-01-01");
    expect(first?.moves.map((m) => m.bookId)).toEqual(["a", "b"]);
    expect(await carry.carryOnRender(USER, "2027-01-01")).toBeNull();
    await w.undoPlanMoves(USER, first!.moves);
    expect(await plan("2026-Q4")).toEqual(["a", "b", "e", "f"]);
    // The Undo's own refresh, as the toast asks for it: skipped, so the books stay where the Undo put them.
    await inbox(Promise.resolve({ carry: "off" }));
    expect(await plan("2026-Q4")).toEqual(["a", "b", "e", "f"]);
    expect(carry.carrySkipped("off")).toBe(true);
    expect(carry.carrySkipped(undefined)).toBe(false);
    expect(carry.carrySkipped("on")).toBe(false);
  });

  it("does nothing on a day when the quarter that ended holds nothing in hand", async () => {
    expect(await carry.carryOnRender(USER, "2026-12-31")).toBeNull();
    expect(await plan("2026-Q4")).toEqual(["a", "b", "e", "f"]);
  });
});
