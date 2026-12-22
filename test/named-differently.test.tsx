// @vitest-environment happy-dom
// Task 5.56, 3 of 3 (TASK-290, D-251): *Named differently* on the Calibre page, in a browser-like tree: a row a book,
// a line a source, *Keep mine* and *Use Calibre's* named for their book; an answered line leaves at once, focus going to
// the next one, and Undo puts it back. One line's own writes and refusals are test/book-detail.test.tsx's; the page and
// the Inbox row against the database test/calibre-page.test.tsx's; the browser walk test/e2e/calibre-page.spec.ts's.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import NamedDifferently from "../src/components/NamedDifferently";
import { UndoProvider } from "../src/components/Undo";
import { callsIt, namesWaiting, sourceLines, type SourceLine } from "../src/lib/source-names";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LINES: SourceLine[] = [
  { bookId: "a", title: "Book A", source: "calibre", theirs: { title: "A, by Calibre" } },
  { bookId: "b", title: "Book B", source: "calibre", theirs: { title: "B, by Calibre" } },
  { bookId: "b", title: "Book B", source: "hardcover", theirs: { author: "B. Author" } },
];

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ok: true, change: { now: { authorId: "x" } } })));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

const text = (el: Element | null) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const draw = (lines: SourceLine[] = LINES) => act(async () => root.render(<UndoProvider><NamedDifferently lines={lines} /></UndoProvider>));
const button = (name: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
const press = (el: Element) => act(async () => { (el as HTMLElement).click(); });
const undo = () => press(document.querySelector(".toast-undo")!);
const shown = () => [...host.querySelectorAll("li[data-book]")].map((li) =>
  [text(li.querySelector(".ctitle")), ...[...li.querySelectorAll(".source-says")].map(text)]);

const A = ["Book A", "Calibre calls this “A, by Calibre”"];
const B = ["Book B", "Calibre calls this “B, by Calibre”", "Hardcover has the author as “B. Author”"];

describe("the list", () => {
  it("has a row a book and a line a source, the heading counting books, every control named for its book", async () => {
    await draw();
    expect(shown()).toEqual([A, B]);
    expect(text(host.querySelector("h2"))).toBe("Named differently 2");
    expect([...host.querySelectorAll("button")].map((b) => b.getAttribute("aria-label"))).toEqual([
      "Keep mine, not Calibre's: Book A", "Use Calibre's: Book A", "Keep mine, not Calibre's: Book B", "Use Calibre's: Book B",
      "Keep mine, not Hardcover's: Book B", "Use Hardcover's: Book B",
    ]);
  });

  it("Keep mine takes one line, focus to the next, then the one before, then the heading; the empty list says so; Undo puts the line back", async () => {
    await draw();
    await press(button("Keep mine, not Calibre's: Book B"));
    expect(shown()).toEqual([A, ["Book B", B[2]]]);
    expect(document.activeElement).toBe(button("Keep mine, not Hardcover's: Book B"));
    await press(button("Keep mine, not Hardcover's: Book B"));
    expect(shown()).toEqual([A]);
    expect(document.activeElement).toBe(button("Keep mine, not Calibre's: Book A"));
    await press(button("Keep mine, not Calibre's: Book A"));
    expect(shown()).toEqual([]);
    expect(document.activeElement).toBe(host.querySelector("h2"));
    expect(text(host.querySelector("h2"))).toBe("Named differently 0");
    expect(text(host.querySelector(".cnone"))).toBe("No book is named differently.");
    await undo();
    expect(shown()).toEqual([A]);
  });

  it("Use Calibre's takes the whole book off the list, and its Undo brings every line back", async () => {
    await draw();
    await press(button("Use Calibre's: Book B"));
    expect(shown()).toEqual([A]);
    expect(document.activeElement).toBe(button("Keep mine, not Calibre's: Book A"));
    await undo();
    expect(shown()).toEqual([A, B]);
  });

  it("a fresh list is believed: a line answered before it is back when the page still has it", async () => {
    await draw();
    await press(button("Keep mine, not Calibre's: Book A"));
    await draw([{ ...LINES[0], theirs: { title: "A, renamed" } }]);
    expect(shown()).toEqual([["Book A", "Calibre calls this “A, renamed”"]]);
  });
});

describe("the wording", () => {
  it("a source's title and author are one line, and the Inbox counts a book once, naming the sources", () => {
    const at = (bookId: string, source: "calibre" | "hardcover", field: "title" | "author") =>
      ({ bookId, title: "Mine", source, field, theirs: `their ${field}` });
    expect(sourceLines([at("a", "calibre", "title"), at("a", "calibre", "author")]).map(callsIt)).toEqual(["Calibre calls this “their title” by their author"]);
    expect(namesWaiting([])).toMatchObject({ books: 0 });
    expect(namesWaiting([at("a", "calibre", "title"), at("a", "calibre", "author")])).toEqual({ books: 1, line: "1 book is named differently in Calibre" });
    expect(namesWaiting([at("a", "hardcover", "title"), at("b", "hardcover", "title")])).toEqual({ books: 2, line: "2 books are named differently in Hardcover" });
    expect(namesWaiting([at("a", "hardcover", "title"), at("b", "calibre", "title")]).line).toBe("2 books are named differently in Calibre or Hardcover");
  });
});
