// @vitest-environment happy-dom
// Task 5.38, part 2 of 2 (TASK-223, AC-3; mockup `settings`, *Plan*): *Suggest authors read in the past N years*, how far
// back an author you've read still counts for the planning sheet's *From authors you've read*. A stepper 1–20 as the
// pace's (D-123): the value shows at once, one PATCH goes out 500 ms after the last press, and once it lands the Undo
// toast's Undo puts back the value stored before. A save that fails puts the value back with Retry. Fake timers run the
// wait. The route and the column are test/settings.test.tsx (TASK-219); the group is test/plan-suggestions.test.ts;
// reloading and the sheet in a real browser are test/e2e/settings.spec.ts.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SuggestAuthorYearsSetting from "../src/components/SuggestAuthorYearsSetting";
import { UndoProvider } from "../src/components/Undo";

const router = { push: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/settings" }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let fetchMock: ReturnType<typeof vi.fn>;
/** Each PATCH waits on one of these, so a test decides when (and how) the save answers. */
let answers: ((res: Response) => void)[];

function render(initial: number) {
  act(() => root.render(<UndoProvider><SuggestAuthorYearsSetting initial={initial} /></UndoProvider>));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  router.refresh.mockClear();
  answers = [];
  fetchMock = vi.fn(() => new Promise<Response>((resolve) => answers.push(resolve)));
  vi.stubGlobal("fetch", fetchMock);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  render(3);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const LABEL = "Years back for authors you've read";
const button = (name: string) => container.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
const minus = () => button(`Decrease ${LABEL.toLowerCase()}`);
const plus = () => button(`Increase ${LABEL.toLowerCase()}`);
const value = () => container.querySelector(`[role="group"][aria-label="${LABEL}"] output`)!.textContent;
const line = () => container.querySelector(".suggest-years-row .kv .small")!.textContent;
const patches = () => fetchMock.mock.calls.filter(([u, i]) => u === "/api/settings" && i?.method === "PATCH");
const sent = (n: number) => JSON.parse(patches()[n][1].body);
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const answer = (status: number) => act(async () => { answers.shift()!(new Response("{}", { status })); });
const press = (b: HTMLButtonElement) => act(() => { b.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })); });
const toastButton = (name: string) => [...document.querySelectorAll<HTMLButtonElement>(".toast button")].find((b) => b.textContent === name);

describe("Suggest authors read in the past (AC-3)", () => {
  it("reads its name, 3 years, and the stepper's 3", () => {
    expect(container.querySelector(".suggest-years-row .k")?.textContent).toBe("Suggest authors read in the past");
    expect(line()).toBe("3 years");
    expect(value()).toBe("3");
  });

  it("set to 5 by two presses: one save once the presses stop, the toast names it, and its Undo saves 3 again", async () => {
    await press(plus());
    await press(plus());
    expect(value()).toBe("5");
    expect(line()).toBe("5 years");
    expect(patches()).toHaveLength(0);

    await wait(500);
    expect(patches()).toHaveLength(1);
    expect(sent(0)).toEqual({ suggestAuthorYears: 5 });
    await answer(200);
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(document.querySelector(".toast")?.textContent).toContain("Suggest authors read in the past 5 years");

    await act(async () => { toastButton("Undo")!.click(); });
    expect(patches()).toHaveLength(2);
    expect(sent(1)).toEqual({ suggestAuthorYears: 3 });
    await answer(200);
    expect(value()).toBe("3");
    expect(line()).toBe("3 years");
  });

  it("at 1 it reads 1 year, the stepper says why it stops, and nothing below 1 is ever sent", async () => {
    await press(minus());
    await press(minus());
    expect(value()).toBe("1");
    expect(line()).toBe("1 year");
    expect(minus().getAttribute("aria-disabled")).toBe("true");
    expect(container.textContent).toContain("The lowest is 1");
    // A press at the bound changes nothing and sends nothing more.
    await press(minus());
    await wait(500);
    expect(patches()).toHaveLength(1);
    expect(sent(0)).toEqual({ suggestAuthorYears: 1 });
    await answer(200);
    expect(document.querySelector(".toast")?.textContent).toContain("Suggest authors read in the past year");
  });

  it("at 20 the stepper stops there with its reason, and no value above 20 is ever sent", async () => {
    act(() => root.unmount());
    root = createRoot(container);
    render(19);
    await press(plus());
    await press(plus());
    expect(value()).toBe("20");
    expect(plus().getAttribute("aria-disabled")).toBe("true");
    expect(container.textContent).toContain("The highest is 20");
    await wait(500);
    expect(patches()).toHaveLength(1);
    expect(sent(0)).toEqual({ suggestAuthorYears: 20 });
  });

  it("a save that fails puts the value back and offers Retry, which sends it again", async () => {
    await press(minus());
    await wait(500);
    await answer(500);
    expect(value()).toBe("3");
    expect(router.refresh).not.toHaveBeenCalled();
    expect(document.querySelector(".toast")?.textContent).toContain("Couldn't save Suggest authors read in the past. It's back to what it was.");
    act(() => { toastButton("Retry")!.click(); });
    await wait(0);
    expect(patches()).toHaveLength(2);
    expect(sent(1)).toEqual({ suggestAuthorYears: 2 });
    await answer(200);
    expect(value()).toBe("2");
    expect(line()).toBe("2 years");
  });

  /** The row's place in the window (768px high in happy-dom), and what it was asked to scroll. */
  function place(top: number, bottom: number) {
    const row = container.querySelector<HTMLElement>(".suggest-years-row")!;
    const calls: { options: unknown; toast: boolean }[] = [];
    row.scrollIntoView = (options?: boolean | ScrollIntoViewOptions) => {
      calls.push({ options, toast: document.querySelector(".toast") !== null });
    };
    row.getBoundingClientRect = () => ({ top, bottom }) as DOMRect;
    return calls;
  }

  it("6.100: the row scrolls clear once the notice is up, and the notice keeps its 8 seconds", async () => {
    const calls = place(600, 680);
    await press(plus());
    expect(calls).toEqual([]);
    await wait(500);
    await answer(200);
    expect(calls).toEqual([{ options: { block: "nearest" }, toast: true }]);

    await wait(7900);
    expect(toastButton("Undo")).toBeDefined();
    await wait(200);
    expect(toastButton("Undo")).toBeUndefined();

    await press(plus());
    await wait(500);
    await answer(200);
    expect(calls).toHaveLength(2);
    await act(async () => { toastButton("Undo")!.click(); });
    await answer(200);
    expect(calls).toHaveLength(2);
  });

  it("6.100: a row scrolled out of view is left alone", async () => {
    const calls = place(-300, -220);
    await press(plus());
    await wait(500);
    await answer(200);
    expect(document.querySelector(".toast")).not.toBeNull();
    expect(calls).toEqual([]);
  });
});
