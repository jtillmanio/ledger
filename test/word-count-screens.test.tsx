// @vitest-environment happy-dom
// Task 6.69 (TASK-359, D-281 (4)): a count of words reads the same in a list row, a status tab's heading
// and the plan picker. The formatter itself, and the plan rail's, are test/format.test.ts.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlanPickerBody } from "../src/components/PlanPicker";
import { UndoProvider } from "../src/components/Undo";
import { easternYear } from "../src/lib/settings";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/auth", () => ({ requireUserId: async () => "test-user" }));

const queries = vi.hoisted(() => ({ books: [] as unknown[], planned: [] as unknown[] }));
vi.mock("@/db/library-queries", () => ({
  listBooks: async () => queries.books,
  OWNED_FILTERS: ["physical", "audio", "ebook", "none"],
  listCounts: async () => ({ unlisted: 0, parked: 0, genres: [] }),
}));
vi.mock("@/db/shared-queries", () => ({ inboxCount: async () => 0 }));
vi.mock("@/db/book-status-queries", () => ({
  TO_READ_LEVELS: ["quarter", "year", "on_deck", "someday"],
  booksInFlight: async () => [],
  booksUpNext: async () => ({ planned: queries.planned, someday: 0 }),
  booksDone: async () => [],
  booksListenNext: async () => [],
}));

const { default: Library } = await import("../src/app/books/list/page");
const { default: BooksStatus } = await import("../src/app/books/status/page");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const parse = async (page: Promise<React.ReactNode>) =>
  new DOMParser().parseFromString(renderToStaticMarkup(createElement(UndoProvider, null, await page)), "text/html");

const book = (id: string, word_count: number | null) => ({ id, title: `Book ${id}`, word_count, word_count_source: null });

afterEach(() => {
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("a list row (AC-1, AC-2)", () => {
  const meta = async (words: number | null) => {
    queries.books = [book("a", words)];
    const doc = await parse(Library({ searchParams: Promise.resolve({}) }));
    return doc.querySelector(".book-row .row-meta")!.textContent;
  };

  it("prints the count as every screen does", async () => {
    expect(await meta(1_000_000)).toBe(" · 1M");
    expect(await meta(1_240_000)).toBe(" · 1.2M");
    expect(await meta(999_600)).toBe(" · 1M");
    expect(await meta(387_400)).toBe(" · 387k");
  });

  it("prints nothing for a book with no count", async () => {
    expect(await meta(null)).toBe("");
  });
});

describe("a status tab's quarter heading (AC-1, AC-2)", () => {
  const heading = async (...words: (number | null)[]) => {
    queries.planned = words.map((w, i) => ({
      ...book(String(i), w), level: "quarter", year: 2027, period: "2027-Q1", ordinal: i + 1,
    }));
    const doc = await parse(BooksStatus({ searchParams: Promise.resolve({ tab: "next" }) }));
    return doc.querySelector("#plan-2027-Q1 .n")!.textContent;
  };

  it("sums the quarter and prints it as every screen does", async () => {
    expect(await heading(620_000, 620_000)).toBe("2 books · 1.2M");
    expect(await heading(999_600)).toBe("1 book · 1M");
    expect(await heading(387_400)).toBe("1 book · 387k");
  });

  it("prints no figure for a quarter with no counts", async () => {
    expect(await heading(null)).toBe("1 book");
  });
});

describe("the plan picker (AC-1, AC-2)", () => {
  const year = easternYear();
  const period = (p: string, plannedWords: number) => ({ period: p, plannedWords, capacity: 1_000_000, opensOn: null });

  async function open(words: number | null) {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.startsWith("/api/plan?firstYear=")
      ? Response.json({ years: Array.from({ length: 5 }, (_, i) => ({
          year: period(String(year + i), 1_240_000),
          quarters: [999_600, 387_400, 1_000_000, 0].map((w, q) => period(`${year + i}-Q${q + 1}`, w)),
        })) })
      : Response.json({ budget: { period: `${year}`, plannedWords: 1_240_000, capacity: 999_600, over: 387_400 } })));
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(<PlanPickerBody verb="Move" onConfirm={async () => null} onCancel={() => {}}
        book={{ author: "Ursula Fixture", words, estimated: false, bookId: "a", from: String(year) }} />);
    });
    return { container, root };
  }

  const texts = (container: Element, selector: string) => [...container.querySelectorAll(selector)].map((e) => e.textContent);

  it("prints the book, the chips and the preview as every screen does", async () => {
    const { container, root } = await open(1_240_000);
    expect(container.querySelector(".pp-by .mono")!.textContent).toBe("1.2M words");
    expect(texts(container, ".pp-chips:not(.pp-quarters) .pp-sum")[0]).toBe("1.2M");
    const q2 = [...container.querySelectorAll("button")].find((b) => b.textContent!.startsWith("Q2"))!;
    await act(async () => { q2.click(); });
    expect(texts(container, ".pp-quarters .pp-sum")).toEqual(["1.2M", "1M", "387k", "1M", "0k"]);
    expect(container.querySelector(".pp-figure")!.textContent).toBe("1.2M of 1M · over 387k");
    act(() => root.unmount());
  });

  it("prints no words for a book with no count", async () => {
    const { container, root } = await open(null);
    expect(container.querySelector(".pp-by")!.textContent).not.toContain("words");
    act(() => root.unmount());
  });
});
