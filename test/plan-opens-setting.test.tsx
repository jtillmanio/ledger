// @vitest-environment happy-dom
// Task 5.34, part 3 of 4 (TASK-211, AC-4; mockup `settings`, *Plan*): *Open the next quarter*, how many weeks before
// it starts the next quarter takes books. A stepper 0–12 as the pace's (D-123): the value shows at once, one PATCH
// goes out 500 ms after the last press, and once it lands the Undo toast's Undo puts back the value stored before.
// A save that fails puts the value back with Retry. Fake timers run the wait. The route and the column are
// test/settings.test.tsx (TASK-209); reloading and the picker in a real browser are test/e2e/settings.spec.ts.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PlanOpensSetting from "../src/components/PlanOpensSetting";
import { UndoProvider } from "../src/components/Undo";

const router = { push: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/settings" }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let fetchMock: ReturnType<typeof vi.fn>;
/** Each PATCH waits on one of these, so a test decides when (and how) the save answers. */
let answers: ((res: Response) => void)[];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  router.refresh.mockClear();
  answers = [];
  fetchMock = vi.fn(() => new Promise<Response>((resolve) => answers.push(resolve)));
  vi.stubGlobal("fetch", fetchMock);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<UndoProvider><PlanOpensSetting initial={2} /></UndoProvider>));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const minus = () => container.querySelector<HTMLButtonElement>('button[aria-label="Decrease weeks before the next quarter"]')!;
const value = () => container.querySelector('[role="group"][aria-label="Weeks before the next quarter"] output')!.textContent;
const line = () => container.querySelector(".plan-opens-row .kv .small")!.textContent;
const patches = () => fetchMock.mock.calls.filter(([u, i]) => u === "/api/settings" && i?.method === "PATCH");
const sent = (n: number) => JSON.parse(patches()[n][1].body);
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const answer = (status: number) => act(async () => { answers.shift()!(new Response("{}", { status })); });
const press = (b: HTMLButtonElement) => act(() => { b.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })); });
const toastButton = (name: string) => [...document.querySelectorAll<HTMLButtonElement>(".toast button")].find((b) => b.textContent === name);

describe("Open the next quarter (AC-4)", () => {
  it("reads its name, 2 weeks before it starts, and the stepper's 2", () => {
    expect(container.querySelector(".plan-opens-row .k")?.textContent).toBe("Open the next quarter");
    expect(line()).toBe("2 weeks before it starts");
    expect(value()).toBe("2");
  });

  it("set to 0: one save, On its first day; the toast's Undo saves 2 again and shows it", async () => {
    await press(minus());
    await press(minus());
    expect(value()).toBe("0");
    expect(line()).toBe("On its first day");
    // At its bound the button stays a real button, disabled with its reason in sight.
    expect(minus().getAttribute("aria-disabled")).toBe("true");
    expect(container.textContent).toContain("The lowest is 0");
    expect(patches()).toHaveLength(0);

    await wait(500);
    expect(patches()).toHaveLength(1);
    expect(sent(0)).toEqual({ planOpensWeeks: 0 });
    await answer(200);
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(document.querySelector(".toast")?.textContent).toContain("Open the next quarter on its first day");

    await act(async () => { toastButton("Undo")!.click(); });
    expect(patches()).toHaveLength(2);
    expect(sent(1)).toEqual({ planOpensWeeks: 2 });
    await answer(200);
    expect(value()).toBe("2");
    expect(line()).toBe("2 weeks before it starts");
  });

  it("a save that fails puts the value back and offers Retry, which sends it again", async () => {
    await press(minus());
    await wait(500);
    await answer(500);
    expect(value()).toBe("2");
    expect(router.refresh).not.toHaveBeenCalled();
    act(() => { toastButton("Retry")!.click(); });
    await wait(0);
    expect(patches()).toHaveLength(2);
    expect(sent(1)).toEqual({ planOpensWeeks: 1 });
    await answer(200);
    expect(value()).toBe("1");
    expect(line()).toBe("1 week before it starts");
  });
});
