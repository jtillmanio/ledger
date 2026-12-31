// @vitest-environment happy-dom
// The code audit's spine bugs (docs/review/code-audit.md: COM-1, COM-2, COM-3, COM-9): the run page's rows over
// the real routes on the TEST database.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";
import { settle, tracked } from "./in-flight";

const USER = "test-user";
const { router } = vi.hoisted(() => ({ router: { refresh: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => "test-user", requireUserId: async () => "test-user",
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const sql = testSql();
let q: typeof import("../src/db/comics-queries");
let route: Record<string, (req: Request) => Promise<Response>>;
let RunSpine: typeof import("../src/components/IssueRow").default;
let UndoProvider: typeof import("../src/components/Undo").UndoProvider;
let appSql: { end: () => Promise<void> };
let container: HTMLDivElement;
let root: Root;
/** What each request asked, and how long to hold its answer. */
let sent: string[];
let hold: number;

beforeAll(async () => {
  process.env.DATABASE_URL = requireTestUrl();
  q = await import("../src/db/comics-queries");
  route = await import("../src/app/api/progress/issue/route") as never;
  RunSpine = (await import("../src/components/IssueRow")).default;
  UndoProvider = (await import("../src/components/Undo")).UndoProvider;
  appSql = (await import("../src/db")).sql;
});
afterAll(async () => { await appSql.end(); await sql.end(); });

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  await sql`INSERT INTO runs (id, title) VALUES ('r', 'Run')`;
  await sql`INSERT INTO issues (id, label) SELECT 'i' || n, 'Run (2000) #' || n FROM generate_series(1, 10) n`;
  await sql`INSERT INTO run_issues (run_id, sequence, issue_id) SELECT 'r', n, 'i' || n FROM generate_series(1, 10) n`;
  sent = [];
  hold = 0;
  router.refresh.mockClear();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  vi.stubGlobal("matchMedia", (media: string) => ({ matches: media.includes("pointer:fine"), media, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("fetch", tracked(async (url, init) => {
    sent.push(init!.method!);
    if (hold) await new Promise((r) => setTimeout(r, hold));
    return route[init!.method!](new Request(`http://test${url}`, init));
  }));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

const read = (from: number, to: number, at: string) => sql`
  INSERT INTO issue_progress (user_id, placement_id, completed_at, completed_at_precision)
  SELECT ${USER}, id, ${at}, 'exact' FROM run_issues WHERE run_id = 'r' AND sequence BETWEEN ${from} AND ${to}`;
async function render() {
  const d = (await q.runDetail(USER, "r"))!;
  await act(async () => root.render(
    <UndoProvider>
      <RunSpine runId="r" title="Run" issues={d.issues} lastRead={d.run.last_read_when} started={d.run.started_when} span={d.run.span_when} />
    </UndoProvider>));
}
const row = (n: number) => container.querySelectorAll<HTMLElement>(".iss")[n - 1];
const box = (n: number) => row(n).querySelector<HTMLButtonElement>("button.chk")!;
const press = (el: HTMLElement) => act(async () => { el.click(); });
const menu = async (n: number) => {
  await press(row(n).querySelector<HTMLButtonElement>(".rowmenu-btn")!);
  return [...document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
};
const storedAt = async (n: number) => (await sql`
  SELECT p.completed_at::text AS at FROM run_issues ri LEFT JOIN issue_progress p ON p.placement_id = ri.id
  WHERE ri.run_id = 'r' AND ri.sequence = ${n}`)[0].at;

it("a read row above the first unread one doesn't offer Mark everything through here (COM-1)", async () => {
  await read(1, 5, "2025-03-02T17:00:00Z");
  await render();
  expect((await menu(3)).some((i) => /through here/.test(i.textContent!))).toBe(false);
  await press(document.body);
});

it("a row past the first unread one still does", async () => {
  await read(1, 5, "2025-03-02T17:00:00Z");
  await render();
  expect((await menu(8)).some((i) => /through here/.test(i.textContent!))).toBe(true);
});

it("a double tap on a read row keeps the read's date (COM-2)", async () => {
  await read(1, 5, "2025-03-02T17:00:00Z");
  await render();
  const before = await storedAt(3);
  hold = 100;
  await press(box(3));
  await press(box(3));
  await settle();
  // The second tap waits for the first: one untick, whose Undo puts the date back.
  expect(sent).toHaveLength(1);
  await press([...container.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === "Undo")!);
  await settle();
  expect(await storedAt(3)).toBe(before);
});

it("ticking an issue again after its Undo has gone brings back the date it had, and says so (COM-2, D-280)", async () => {
  await read(1, 5, "2025-03-02T17:00:00Z");
  await render();
  const before = await storedAt(3);
  const press3 = async () => { await press(box(3)); await settle(); };
  await press3();
  expect(await storedAt(3)).toBeNull();
  await press3();
  expect(await storedAt(3)).toBe(before);
  expect(container.querySelector(".toast-label")!.textContent).toBe("#3 read · old date kept");
  // Undoing that tick unreads it, and the date is still kept for the next one.
  await press([...container.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === "Undo")!);
  await settle();
  expect(await storedAt(3)).toBeNull();
  await press3();
  expect(await storedAt(3)).toBe(before);
});

it("an issue never read before is still read today", async () => {
  await render();
  await press(box(4));
  await settle();
  await press(box(4));
  await settle();
  await press(box(4));
  await settle();
  // Unticked and ticked, it keeps the moment it was first ticked: today either way.
  expect(new Date(await storedAt(4)).toDateString()).toBe(new Date().toDateString());
});

it("ticks refresh the pages behind once you leave, not one by one (COM-3)", async () => {
  await read(1, 5, "2025-03-02T17:00:00Z");
  await render();
  for (const n of [6, 7]) {
    await press(box(n));
    await settle();
  }
  expect(router.refresh).not.toHaveBeenCalled();
  await act(async () => root.unmount());
  expect(router.refresh).toHaveBeenCalledTimes(1);
  root = createRoot(container);
});

it("leaving a run you only looked at refreshes nothing", async () => {
  await render();
  await act(async () => root.unmount());
  expect(router.refresh).not.toHaveBeenCalled();
  root = createRoot(container);
});

it("Change date refreshes the run's own dates (COM-9)", async () => {
  await read(1, 9, "2026-03-02T17:00:00Z");
  await read(10, 10, "2026-11-05T17:00:00Z");
  await render();
  await press((await menu(10)).find((b) => b.textContent!.startsWith("Change"))!);
  const date = document.querySelector<HTMLInputElement>('[role="dialog"] input[type="date"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(date, "2026-05-10");
    date.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await press([...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((b) => b.textContent === "Save")!);
  await settle();
  expect(await storedAt(10)).toMatch(/^2026-05-10/);
  expect(router.refresh).toHaveBeenCalled();
});

// Task 6.78, AC-3: a mark and its Undo leave the whole row as it was, the date and its precision included.
const progress = async (n: number) => [...await sql`
  SELECT p.* FROM run_issues ri JOIN issue_progress p ON p.placement_id = ri.id WHERE ri.run_id = 'r' AND ri.sequence = ${n}`];
const has = (n: number, at: string | null, precision: string) => sql`
  INSERT INTO issue_progress (user_id, placement_id, completed_at, completed_at_precision)
  SELECT ${USER}, id, ${at}, ${precision} FROM run_issues WHERE run_id = 'r' AND sequence = ${n}`;
const undoIt = async () => {
  await press([...container.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === "Undo")!);
  await settle();
};

it.each<[string, string | null, string]>([
  ["exact", "2025-03-02T17:00:00Z", "exact"],
  ["approximate", "2024-01-01T05:00:00Z", "approximate"],
  ["undated", null, "none"],
])("a read taken off and put back by Undo is the same row, %s", async (_name, at, precision) => {
  await has(3, at, precision);
  await render();
  const before = await progress(3);
  expect(before).toHaveLength(1);
  await press(box(3));
  await settle();
  expect(await progress(3)).toEqual([]);
  await undoIt();
  expect(await progress(3)).toEqual(before);
});

it("an issue marked read and undone has no row again", async () => {
  await render();
  await press(box(4));
  await settle();
  expect(await progress(4)).toHaveLength(1);
  await undoIt();
  expect(await progress(4)).toEqual([]);
});

it("Change date undone puts back the date and its precision", async () => {
  await has(10, "2024-01-01T05:00:00Z", "approximate");
  await render();
  const before = await progress(10);
  await press((await menu(10)).find((b) => b.textContent!.startsWith("Change"))!);
  await press([...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((b) => b.textContent === "Save")!);
  await settle();
  expect((await progress(10))[0].completed_at_precision).not.toBe("approximate");
  await undoIt();
  expect(await progress(10)).toEqual(before);
});
