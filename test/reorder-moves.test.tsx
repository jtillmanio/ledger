// @vitest-environment happy-dom
// The code audit's reorder bug (docs/review/code-audit.md: COM-10, BKU-1): a second move, or an Undo, before the
// refreshed page lands asks the server for the right place. Up next's list over its real route, TEST database.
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
  ...(await importOriginal<typeof import("../src/lib/auth")>()), apiUserId: async () => "test-user",
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const sql = testSql();
let route: Record<string, (req: Request) => Promise<Response>>;
let QueueList: typeof import("../src/components/QueueList").default;
let QueueButton: typeof import("../src/components/QueueButton").default;
let UndoProvider: typeof import("../src/components/Undo").UndoProvider;
let appSql: { end: () => Promise<void> };
let container: HTMLDivElement;
let root: Root;

beforeAll(async () => {
  process.env.DATABASE_URL = requireTestUrl();
  route = await import("../src/app/api/queue/route") as never;
  QueueList = (await import("../src/components/QueueList")).default;
  QueueButton = (await import("../src/components/QueueButton")).default;
  UndoProvider = (await import("../src/components/Undo")).UndoProvider;
  appSql = (await import("../src/db")).sql;
});
afterAll(async () => { await appSql.end(); await sql.end(); });

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  for (const [i, id] of ["A", "B", "C", "D", "E"].entries()) {
    await sql`INSERT INTO runs (id, title) VALUES (${id}, ${id})`;
    await sql`INSERT INTO run_queue (user_id, run_id, ordinal) VALUES (${USER}, ${id}, ${i + 1})`;
  }
  router.refresh.mockClear();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  vi.stubGlobal("matchMedia", (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("fetch", tracked((url, init) => route[init!.method!](new Request(`http://test${url}`, init))));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

const stored = async () => (await sql`SELECT run_id FROM run_queue ORDER BY ordinal`).map((r) => r.run_id).join("");
/** Draws the queue as the server has it now; `hidden` is a started run, which Up next leaves out. */
async function draw(hidden = "") {
  const rows = (await sql`SELECT run_id, ordinal FROM run_queue ORDER BY ordinal`).filter((r) => r.run_id !== hidden).map((r) => ({
    id: r.run_id as string, title: r.run_id as string, ordinal: r.ordinal as number, readiness: "ready_all" as const, blocked_by: 0,
    soft_left: 0, writers: null, cover_url: null, start_year: null, end_year: null, total_issues: 1,
  }));
  await act(async () => root.render(<UndoProvider><QueueList rows={rows} /></UndoProvider>));
}
const shown = () => [...container.querySelectorAll(".qtitle")].map((e) => e.textContent).join("");
async function choose(id: string, item: string) {
  await act(async () => container.querySelector<HTMLButtonElement>(`button[aria-label^="More for ${id}"]`)!.click());
  await act(async () => [...document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].find((b) => b.textContent === item)!.click());
  await settle();
}
const undo = async () => {
  await act(async () => [...container.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === "Undo")!.click());
  await settle();
};
const key = (id: string, name: string) => act(async () => {
  container.querySelector(`button[aria-label^="Reorder ${id},"]`)!.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
});

it("up and then down, with no refresh between, is back where it was", async () => {
  await draw();
  await choose("D", "Move up");
  await choose("D", "Move down");
  expect(await stored()).toBe("ABCDE");
  expect(shown()).toBe("ABCDE");
});

it("the Undo of a second move puts the row back where the first left it", async () => {
  await draw();
  await choose("D", "Move up");
  await choose("D", "Move up");
  expect(await stored()).toBe("ADBCE");
  await undo();
  expect(await stored()).toBe("ABDCE");
});

it("two different rows moved in turn land where the screen shows them", async () => {
  await draw();
  await choose("D", "Move up");
  await choose("C", "Move up");
  expect(await stored()).toBe(shown());
});

it("a started run hidden between two rows doesn't put a second move out", async () => {
  await draw("B");
  await choose("A", "Move down");
  expect(await stored()).toBe("BCADE");
  await choose("A", "Move down");
  expect(shown()).toBe("CDAE");
  expect(await stored()).toBe("BCDAE");
  await undo();
  expect(await stored()).toBe("BCADE");
});

it("Esc after a lift past a hidden run leaves the next move right", async () => {
  await draw("B");
  await key("A", " ");
  await key("A", "ArrowDown");
  await key("A", "ArrowDown");
  await key("A", "Escape");
  expect(shown()).toBe("ACDE");
  await choose("D", "Move to top");
  expect(await stored()).toBe("DABCE");
});

it("a refresh that lands while a row is lifted is drawn once it is put back", async () => {
  await draw();
  await key("A", " ");
  await sql`UPDATE run_queue SET ordinal = 6 - ordinal`;
  await draw();
  expect(shown()).toBe("ABCDE");
  await key("A", "Escape");
  expect(shown()).toBe("EDCBA");
});

// Test audit E3-queue-add-undo: the Undo after *+ Up next* takes the run off the queue again.
it("the Undo after + Up next takes the run off again", async () => {
  await sql`INSERT INTO runs (id, title) VALUES ('F', 'F')`;
  const queued = async () => (await sql`SELECT run_id FROM run_queue WHERE run_id = 'F'`).length;
  await act(async () => root.render(<UndoProvider><QueueButton runId="F" title="F" ordinal={null} /></UndoProvider>));
  await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="Add F to Up next"]')!.click());
  await settle();
  expect(await queued()).toBe(1);
  await undo();
  expect(await queued()).toBe(0);
});
