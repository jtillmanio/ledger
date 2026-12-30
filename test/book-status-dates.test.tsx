// @vitest-environment happy-dom
// The code audit's book date bugs (docs/review/code-audit.md: BKU-2, BKU-3, BKU-4, SHR-1, SHR-2), with the
// real controls over the real routes on the TEST database: a date you didn't touch is never rewritten, a
// control belongs to one book, and a year that isn't typed in full is refused.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import type { ReadingSettings } from "../src/lib/settings";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => "test-user", requireUserId: async () => "test-user",
}));
const router = { push: vi.fn(), refresh: vi.fn(), prefetch: vi.fn(), replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/books" }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Handler = (req: Request) => Promise<Response>;
const sql = testSql();
let routes: Record<string, Record<string, Handler>>;
let q: typeof import("../src/db/book-dashboard-queries")
  & typeof import("../src/db/book-status-queries");
let ListenNext: typeof import("../src/components/ListenNext").default;
let BooksNow: typeof import("../src/components/BooksNow").default;
let BookStatus: typeof import("../src/components/BookStatus").default;
let bar: typeof import("../src/components/ThumbBar");
let UndoProvider: typeof import("../src/components/Undo").UndoProvider;
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  process.env.DATABASE_URL = requireTestUrl();
  routes = {
    "/api/progress/book": await import("../src/app/api/progress/book/route") as never,
    "/api/progress/book/read": await import("../src/app/api/progress/book/read/route") as never,
    "/api/listen-queue": await import("../src/app/api/listen-queue/route") as never,
  };
  q = {
    ...(await import("../src/db/book-dashboard-queries")),
    ...(await import("../src/db/book-status-queries")),
  };
  ListenNext = (await import("../src/components/ListenNext")).default;
  BooksNow = (await import("../src/components/BooksNow")).default;
  BookStatus = (await import("../src/components/BookStatus")).default;
  bar = await import("../src/components/ThumbBar");
  UndoProvider = (await import("../src/components/Undo")).UndoProvider;
  appSql = (await import("../src/db")).sql;
});
afterAll(async () => { await appSql.end(); await sql.end(); });

let container: HTMLDivElement;
let root: Root;
const out = new Set<Promise<Response>>();
const posts: string[] = [];

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  await sql`INSERT INTO books (id, title) VALUES ('wok', 'The Way of Kings'), ('b2', 'Book Two')`;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  posts.length = 0;
  vi.stubGlobal("fetch", (url: string, init: RequestInit = {}) => {
    const path = url.split("?")[0], method = init.method ?? "GET";
    if (method === "POST") posts.push(path);
    const res = routes[path][method](new Request(`http://test${url}`, init));
    out.add(res);
    void res.finally(() => out.delete(res)).catch(() => {});
    return res;
  });
  vi.stubGlobal("matchMedia", (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

const settle = () => act(async () => {
  while (out.size) {
    await Promise.allSettled([...out]);
    await new Promise((r) => setTimeout(r, 0));
  }
});
async function click(el: Element | undefined | null) {
  if (!el) throw new Error(`nothing to press in: ${document.body.textContent}`);
  await act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); });
  await settle();
}
const button = (name: string, scope: ParentNode = document) =>
  [...scope.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === name);
const group = (legend: string) =>
  [...document.querySelectorAll("fieldset")].find((f) => f.querySelector("legend")!.textContent === legend)!.closest(".finish")!;
const radio = (label: string, legend: string) =>
  [...group(legend).querySelectorAll("label.opt")].find((l) => l.textContent === label)!.querySelector("input")!;
const setDay = (legend: string, day: string) => act(async () => {
  const input = group(legend).querySelector<HTMLInputElement>('input[type="date"]')!;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, day);
  input.dispatchEvent(new Event("input", { bubbles: true }));
});
const reads = async (id: string) => [...await sql`
  SELECT finished_on::text AS finished, finished_on_precision AS finish_precision, started_on::text AS started, year_rank
  FROM read_events WHERE book_id = ${id} ORDER BY id`];

describe("a Read book's stored finish", () => {
  it("survives Read and Save from Listen next, rank and all (BKU-2)", async () => {
    await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision) VALUES (${USER}, 'wok', 'read', '2024-03-11', 'exact')`;
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, started_on, started_on_precision, year_rank)
      VALUES (${USER}, 'wok', '2024-03-11', 'exact', '2024-03-01', 'exact', 1)`;
    await sql`INSERT INTO listen_queue (book_id, position) VALUES ('wok', 1)`;
    const before = await reads("wok");
    const rows = await q.booksListenNext(USER);
    await act(async () => root.render(<UndoProvider><ListenNext rows={rows} /></UndoProvider>));
    await click(container.querySelector(".status-toggle"));
    await click(button("Read"));
    await click(button("Save"));
    expect(await reads("wok")).toEqual(before);
    expect(before[0]).toMatchObject({ finished: "2024-03-11", year_rank: 1 });
  });

  it("stays approximate when only the start is given (BKU-3)", async () => {
    await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision) VALUES (${USER}, 'wok', 'read', '2022-03-01', 'approximate')`;
    await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision) VALUES (${USER}, 'wok', '2022-03-01', 'approximate')`;
    const [b] = await q.booksDone(USER);
    await act(async () => root.render(
      <UndoProvider>
        <BookStatus bookId="wok" title={b.title} menu={false} status={b.status} finishedOn={b.finished_on} precision={b.finished_on_precision}
          startedOn={b.started_on} startPrecision={b.started_on_precision} />
      </UndoProvider>));
    await click(container.querySelector(".status-toggle"));
    await click(button("Read"));
    await click(radio("Pick a date", "Started"));
    await setDay("Started", "2022-02-10");
    await click(button("Save"));
    expect(await reads("wok")).toEqual([
      { finished: "2022-03-01", finish_precision: "approximate", started: "2022-02-10", year_rank: null },
    ]);
  });
});

describe("a year not typed in full (SHR-2)", () => {
  it("is refused in the form, with its reason, and nothing is stored", async () => {
    await act(async () => root.render(<UndoProvider><BookStatus bookId="wok" title="The Way of Kings" /></UndoProvider>));
    await click(container.querySelector(".status-toggle") ?? button("Status: to read"));
    await click(button("Read"));
    await click(radio("Pick a date", "Finished"));
    await setDay("Finished", "0026-03-11");
    expect(button("Save")!.getAttribute("aria-disabled")).toBe("true");
    expect(container.textContent).toContain("Type the year in full, like 2024.");
    await click(button("Save"));
    expect(posts).toEqual([]);
  });

  it("is refused by the route too", async () => {
    const res = await routes["/api/progress/book"].POST(new Request("http://test/api/progress/book", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ bookId: "wok", status: "read", finish: { mode: "date", date: "0026-03-11" } }),
    }));
    expect(res.status).toBe(400);
    expect(await reads("wok")).toEqual([]);
  });
});

describe("the dashboard when the book in hand changes", () => {
  const settings = { minutesPerDay: 60, wordsPerMinute: 250 } as ReadingSettings;
  async function dashboard() {
    const hand = await q.booksInHand(USER);
    const hero = hand[0];
    const book = { id: hero.id, title: hero.title, status: hero.status as "reading" };
    await act(async () => root.render(
      <UndoProvider>
        <bar.DashboardVerbs config={{ kind: "books", book, next: null }}>
          <main><BooksNow book={hero} settings={settings} others={hand.slice(1)} /></main>
          <bar.ThumbBar variant="dash" />
        </bar.DashboardVerbs>
      </UndoProvider>));
    return hero.id;
  }
  beforeEach(async () => {
    await sql`INSERT INTO book_status (user_id, book_id, status, started_on, started_on_precision)
      VALUES (${USER}, 'wok', 'reading', '2026-12-01', 'exact'), (${USER}, 'b2', 'reading', '2026-11-20', 'exact')`;
  });

  it("the hero's status is the new book's, not the one just finished (BKU-4)", async () => {
    await dashboard();
    const now = () => container.querySelector(".now-status")!;
    await click(now().querySelector(".status-toggle"));
    await click(button("Read", now()));
    await click(radio("Pick a date", "Finished"));
    await setDay("Finished", "2026-12-10");
    await click(button("Save"));
    await dashboard();
    expect(now().querySelector(".status-toggle")!.textContent).toBe("Status: reading");
  });

  it("the thumb bar's finish works for the next book too (SHR-1)", async () => {
    const finish = () => container.querySelector<HTMLButtonElement>(".actionbar button.sec")!;
    await dashboard();
    await click(finish());
    const next = await dashboard();
    await click(finish());
    const [row] = await sql`SELECT status FROM book_status WHERE book_id = ${next}`;
    expect(row.status).toBe("read");
  });
});
