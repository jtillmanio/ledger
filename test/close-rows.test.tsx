// @vitest-environment happy-dom
// Task 5.35, part 2 of 2 (TASK-214, D-210): the review's rows in a browser-like tree. Each book left in the quarter that
// ended has four real buttons naming it; a press is one write (`POST /api/plan/close`), the row then reads *✓ … · Undo*,
// and its Undo takes back that write alone: a plan move's `DELETE /api/plan/close { move }`, a park's
// `DELETE /api/progress/book { change }`. A refused or failed write keeps the row with a neutral line. The decisions
// against the database are test/quarter-close.test.ts; the screens are test/quarter-close-screens.test.ts.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CarriedNotice from "../src/components/CarriedNotice";
import CloseRows from "../src/components/CloseRows";
import { UndoProvider } from "../src/components/Undo";

const router = { push: vi.fn(), refresh: vi.fn(), replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const BOOKS = [
  { id: "e", title: "Book E", author: "Ann Author", author_id: "au", ordinal: 6 },
  { id: "f", title: "Book F", author: null, author_id: null, ordinal: 7 },
];
const MOVE = { bookId: "e", from: "2026-Q4", to: "2027-Q1", placed: true, prior: [{ period: "2026-Q4", ordinal: 6 }] };
const CHANGE = { bookId: "f", status: "parked" };

let container: HTMLDivElement;
let root: Root;
let answers: Record<string, () => Response>;
let fetchMock: ReturnType<typeof vi.fn>;
const decided = vi.fn();
const remaining = vi.fn();
/** Every request the rows sent, as [url, method, body]. */
const sent = () => fetchMock.mock.calls.map(([url, init]) =>
  [url as string, (init?.method ?? "GET") as string, init?.body ? JSON.parse(init.body as string) : null] as const);

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  router.refresh.mockReset();
  decided.mockReset();
  remaining.mockReset();
  answers = {
    "POST /api/plan/close": () => Response.json({ ok: true, move: MOVE }),
    "DELETE /api/plan/close": () => Response.json({ ok: true }),
    "DELETE /api/progress/book": () => Response.json({ ok: true }),
  };
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const answer = answers[`${init?.method ?? "GET"} ${url}`];
    if (!answer) throw new Error(`unexpected fetch ${init?.method ?? "GET"} ${url}`);
    return answer();
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

const flush = () => act(async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
});
const draw = async () => {
  act(() => root.render(
    <UndoProvider>
      <CloseRows books={BOOKS} into="2027-Q1" quarter="2026-Q4" onDecided={decided} remaining={remaining} />
    </UndoProvider>,
  ));
  await flush();
};
const row = (id: string) => container.querySelector<HTMLElement>(`li[data-book="${id}"]`)!;
const button = (scope: ParentNode, name: string) =>
  [...scope.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.startsWith(name))!;
const press = async (b: HTMLButtonElement) => { act(() => b.click()); await flush(); };

describe("the review's rows", () => {
  it("gives every book four real buttons that name it, in the review's order, and says how many are left", async () => {
    await draw();
    const e = row("e");
    expect([...e.querySelectorAll("button")].map((b) => b.textContent)).toEqual([
      "Next quarter: Book E", "On deck: Book E", "Someday: Book E", "Park: Book E",
    ]);
    expect(e.querySelector("[role=group]")?.getAttribute("aria-label")).toBe("Decide Book E");
    expect(remaining).toHaveBeenLastCalledWith(2);
  });

  it("Next quarter is one POST; the row reads ✓ Q1 2027 · Undo, the host hears of it, and Undo is that move's DELETE alone", async () => {
    await draw();
    await press(button(row("e"), "Next quarter"));
    expect(sent()).toEqual([["/api/plan/close", "POST", { bookId: "e", to: "next" }]]);
    expect(row("e").querySelector(".cl-done")?.textContent?.replace(/\s+/g, " ").trim()).toContain("✓ Q1 2027 · Undo");
    expect(decided).toHaveBeenCalledTimes(1);
    expect(remaining).toHaveBeenLastCalledWith(1);
    await press(button(row("e"), "Undo"));
    expect(sent().at(-1)).toEqual(["/api/plan/close", "DELETE", { move: MOVE }]);
    expect(button(row("e"), "Next quarter")).toBeTruthy();
    expect(remaining).toHaveBeenLastCalledWith(2);
    expect(router.refresh).toHaveBeenCalled();
  });

  it("Park's Undo is the status route's, with the change the POST answered", async () => {
    answers["POST /api/plan/close"] = () => Response.json({ ok: true, change: CHANGE });
    await draw();
    await press(button(row("f"), "Park"));
    expect(row("f").querySelector(".cl-done")?.textContent).toContain("Parked");
    await press(button(row("f"), "Undo"));
    expect(sent().at(-1)).toEqual(["/api/progress/book", "DELETE", { change: CHANGE }]);
  });

  it("each verb sends its own to: On deck, Someday and Park", async () => {
    for (const [name, to] of [["On deck", "on_deck"], ["Someday", "someday"], ["Park", "park"]] as const) {
      fetchMock.mockClear();
      await draw();
      await press(button(row("e"), name));
      expect(sent()[0]).toEqual(["/api/plan/close", "POST", { bookId: "e", to }]);
      act(() => root.render(<div />));
      await flush();
    }
  });

  it("a book that is no longer To read there says so and refreshes; a failed write keeps the buttons and says it couldn't save", async () => {
    answers["POST /api/plan/close"] = () => Response.json({ error: "gone" }, { status: 404 });
    await draw();
    await press(button(row("e"), "Someday"));
    expect(row("e").querySelector("[role=alert]")?.textContent).toContain("already been decided");
    expect(router.refresh).toHaveBeenCalled();
    answers["POST /api/plan/close"] = () => Response.json({ error: "x" }, { status: 500 });
    await press(button(row("f"), "Next quarter"));
    expect(row("f").querySelector("[role=alert]")?.textContent).toContain("Couldn’t save that.");
    expect(button(row("f"), "Next quarter")).toBeTruthy();
    expect(decided).not.toHaveBeenCalled();
  });

  it("never draws a state colour: no class or style on a row names danger", async () => {
    await draw();
    await press(button(row("e"), "Park"));
    expect(container.innerHTML).not.toMatch(/danger|#[0-9a-f]{3,6}\b/i);
  });
});

// Task 6.78: the words each failure is said in, whatever sends the write.
const FAILURES: [string, () => Response][] = [
  ["a 400", () => Response.json({ error: "internal words" }, { status: 400 })],
  ["a 409", () => Response.json({ error: "internal words" }, { status: 409 })],
  ["a 500", () => new Response(null, { status: 500 })],
  ["a dropped connection", () => { throw new TypeError("Failed to fetch"); }],
];
const lines = () => [container.querySelector(".toast-label"), container.querySelector(".toast-detail")].map((el) => el?.textContent ?? null);
const pressToast = () => press(container.querySelector<HTMLButtonElement>(".toast-undo")!);

describe("a decision that didn't save (6.78)", () => {
  it.each(FAILURES)("%s says it couldn't save and keeps the buttons", async (_name, answer) => {
    answers["POST /api/plan/close"] = answer;
    await draw();
    await press(button(row("e"), "Someday"));
    expect(row("e").querySelector("[role=alert]")?.textContent).toBe("× Couldn’t save that.");
    expect(button(row("e"), "Someday")).toBeTruthy();
    expect(decided).not.toHaveBeenCalled();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it.each([["a move", "Next quarter", "DELETE /api/plan/close"], ["a park", "Park", "DELETE /api/progress/book"]])(
    "the row's Undo of %s, refused, says it has moved since, and the row stays decided", async (_name, verb, route) => {
      answers["POST /api/plan/close"] = () => Response.json({ ok: true, ...(verb === "Park" ? { change: CHANGE } : { move: MOVE }) });
      answers[route] = () => Response.json({ error: "internal words" }, { status: 409 });
      await draw();
      await press(button(row("e"), verb));
      await press(button(row("e"), "Undo"));
      expect(row("e").querySelector("[role=alert]")?.textContent).toBe("× Couldn’t undo it: it has moved since.");
      expect(row("e").hasAttribute("data-decided")).toBe(true);
    });

  it("the toast's Undo, refused, gives the route's reason", async () => {
    answers["DELETE /api/plan/close"] = () => Response.json({ error: "It has moved since." }, { status: 409 });
    await draw();
    await press(button(row("e"), "Next quarter"));
    await pressToast();
    expect(lines()).toEqual(["Couldn't undo Put in Q1 2027.", "It has moved since."]);
    expect(row("e").hasAttribute("data-decided")).toBe(true);
  });
});

describe("the carried notice's Undo (6.78)", () => {
  const MOVES = [MOVE];
  const open = async () => {
    router.replace.mockReset();
    act(() => root.render(
      <UndoProvider>
        <CarriedNotice into="2027-Q1" moves={MOVES} />
      </UndoProvider>,
    ));
    await flush();
  };

  it("sends the carry's moves back and loads the page with carrying off", async () => {
    await open();
    expect(lines()[0]).toBe("1 book carried into Q1 2027");
    await pressToast();
    expect(sent()).toEqual([["/api/plan/close", "DELETE", { moves: MOVES }]]);
    expect(router.replace).toHaveBeenCalledWith(expect.stringMatching(/[?&]carry=off$/));
  });

  it("refused, it gives the route's reason and leaves the page", async () => {
    answers["DELETE /api/plan/close"] = () => Response.json({ error: "It has moved since." }, { status: 409 });
    await open();
    await pressToast();
    expect(lines()).toEqual(["Couldn't undo 1 book carried into Q1 2027.", "It has moved since."]);
    expect(router.replace).not.toHaveBeenCalled();
  });
});
