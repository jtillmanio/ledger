// @vitest-environment happy-dom
// PR reviews of #193 and #202: a setting changed just before the page goes is still saved. The three settings share
// one save (`useSettingsSave`), so each case runs on all three. `pagehide` fires while the document still reads
// *visible* (the HTML unload steps hide it after), so nothing here fakes `visibilityState` for it.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PaceSettings from "../src/components/PaceSettings";
import PlanOpensSetting from "../src/components/PlanOpensSetting";
import SuggestAuthorYearsSetting from "../src/components/SuggestAuthorYearsSetting";
import { UndoProvider } from "../src/components/Undo";
import { SETTING_BOUNDS } from "../src/lib/settings";

const router = { push: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/settings" }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let fetchMock: ReturnType<typeof vi.fn>;
/** Each PATCH waits on one of these, in the order sent, so a test decides when (and how) each answers. */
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
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const PACE = { minutesPerDay: 45, wordsPerMinute: 185, wordsPerPage: 275 };
const SETTINGS = [
  { name: "Reading pace", noun: "minutes a day", key: "minutesPerDay", start: 45, node: <PaceSettings initial={PACE} year={2027} /> },
  { name: "Open the next quarter", noun: "weeks before the next quarter", key: "planOpensWeeks", start: 5, node: <PlanOpensSetting initial={5} /> },
  { name: "Suggest authors", noun: "years back for authors you've read", key: "suggestAuthorYears", start: 5, node: <SuggestAuthorYearsSetting initial={5} /> },
];

const button = (verb: string, noun: string) => container.querySelector<HTMLButtonElement>(`button[aria-label="${verb} ${noun}"]`)!;
const press = (verb: string, noun: string) =>
  act(() => { button(verb, noun).dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })); });
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
/** Answers the nth PATCH sent, whichever order they come back in. */
const answer = (n: number, status: number) => act(async () => { answers[n](new Response("{}", { status })); });
const sent = () => fetchMock.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string));
/** Not awaited: what isn't sent by the time the listeners return is never sent, as the page is gone. */
const leave = () => { act(() => { window.dispatchEvent(new Event("pagehide")); }); return sent(); };

/** The number's button is named with whatever it shows, then *edit* and the row (6.86). */
function type(noun: string, value: string) {
  act(() => container.querySelector<HTMLButtonElement>(`button[aria-label$=", edit ${noun}"]`)!.click());
  const el = container.querySelector("input")!;
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => { set.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
}

describe.each(SETTINGS)("$name, as the page goes", ({ node, noun, key, start }) => {
  const shown = () => Number(container.querySelector("output")!.textContent);
  beforeEach(() => act(() => root.render(<UndoProvider>{node}</UndoProvider>)));

  it("sends a press made while an earlier save is still in flight (#193)", async () => {
    press("Increase", noun);
    await wait(500);
    expect(sent()).toEqual([{ [key]: start + 1 }]);
    press("Increase", noun);
    expect(leave()).toEqual([{ [key]: start + 1 }, { [key]: start + 2 }]);
  });

  it("sends it too once its own 500 ms are up and it only waits its turn", async () => {
    press("Increase", noun);
    await wait(500);
    press("Increase", noun);
    await wait(500);
    expect(sent()).toHaveLength(1);
    expect(leave()).toEqual([{ [key]: start + 1 }, { [key]: start + 2 }]);
    // The save that waited finds nothing new to send: only the value the two overlapped on goes again.
    await answer(0, 200);
    await answer(1, 200);
    expect(sent().slice(2)).toEqual([{ [key]: start + 2 }]);
  });

  it("sends a change back to the stored value, which the save in flight is about to replace", async () => {
    press("Increase", noun);
    await wait(500);
    press("Decrease", noun);
    expect(leave()).toEqual([{ [key]: start + 1 }, { [key]: start }]);
  });

  it("sends a typed number still in its field, while the document still reads visible (#202)", () => {
    type(noun, "9");
    expect(document.visibilityState).toBe("visible");
    expect(leave()).toEqual([{ [key]: 9 }]);
  });

  // Task 6.78: without `keepalive` the browser drops the request with the page.
  it("marks the save it sends so that it finishes as the page closes", () => {
    press("Increase", noun);
    leave();
    expect(fetchMock.mock.calls.map(([, init]) => (init as RequestInit).keepalive)).toEqual([true]);
  });

  it("sends nothing when nothing changed, or a second time for the same change", async () => {
    expect(leave()).toEqual([]);
    press("Increase", noun);
    expect(leave()).toHaveLength(1);
    expect(leave()).toHaveLength(1);
  });

  it("sends a waiting press when the tab is hidden, as a phone's app switch does", () => {
    press("Increase", noun);
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(sent()).toEqual([{ [key]: start + 1 }]);
  });

  it("a page brought back by Back waits 500 ms again, and an older answer landing last changes nothing", async () => {
    press("Increase", noun);
    await wait(500);
    press("Increase", noun);
    leave();
    act(() => { window.dispatchEvent(new Event("pageshow")); });
    await answer(1, 200);
    await answer(0, 200);
    expect(shown()).toBe(start + 2);
    // Judged against the newer value, so going back to the older one is a change to send.
    await answer(2, 200); // the value sent again, as the two overlapped
    press("Decrease", noun);
    expect(sent()).toHaveLength(3);
    await wait(500);
    expect(sent()[3]).toEqual({ [key]: start + 1 });
  });

  // The server keeps whichever of the two it wrote last, and the page can't tell which that was.
  it("sends the value again once two saves that overlapped have both answered, and only once", async () => {
    press("Increase", noun);
    await wait(500);
    press("Increase", noun);
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(sent()).toEqual([{ [key]: start + 1 }, { [key]: start + 2 }]);
    await answer(1, 200);
    expect(sent()).toHaveLength(2); // the older one is still out, and could land after this
    await answer(0, 200);
    expect(sent()).toHaveLength(3);
    expect(sent()[2]).toEqual({ [key]: start + 2 });
    await answer(2, 200);
    await wait(1000);
    expect(sent()).toHaveLength(3);
    expect(shown()).toBe(start + 2);
  });

  it("Retry sends that value again when sending it again failed", async () => {
    press("Increase", noun);
    await wait(500);
    press("Increase", noun);
    leave();
    act(() => { window.dispatchEvent(new Event("pageshow")); });
    await answer(0, 200);
    await answer(1, 200);
    await answer(2, 500);
    expect(document.body.textContent).toContain("Couldn't save");
    await act(async () => { [...document.querySelectorAll("button")].find((b) => b.textContent === "Retry")!.click(); });
    expect(sent()[3]).toEqual({ [key]: start + 2 });
  });

  it("an older answer landing last raises no toast of its own", async () => {
    press("Increase", noun);
    await wait(500);
    press("Increase", noun);
    leave();
    act(() => { window.dispatchEvent(new Event("pageshow")); });
    await answer(1, 200);
    const toast = () => document.querySelector(".toast")?.textContent ?? null;
    const newest = toast();
    // *Reading pace* saves without a toast; the other two name the value saved.
    if (key !== "minutesPerDay") expect(newest).toContain(String(start + 2));
    await answer(0, 200);
    expect(toast()).toBe(newest);
    await answer(2, 200); // nor does the value sent again
    expect(toast()).toBe(newest);
  });

  it("an older save that fails under a newer one puts nothing back and says nothing", async () => {
    press("Increase", noun);
    await wait(500);
    press("Increase", noun);
    leave();
    await answer(0, 500);
    expect(shown()).toBe(start + 2);
    expect(document.body.textContent).not.toContain("Couldn't save");
    await answer(1, 200);
    expect(shown()).toBe(start + 2);
  });
});

describe("Reading pace, two rows at once", () => {
  it("a failed save puts back only its own row, under a newer save of another", async () => {
    act(() => root.render(<UndoProvider><PaceSettings initial={PACE} year={2027} /></UndoProvider>));
    press("Increase", "minutes a day");
    await wait(500);
    press("Increase", "words a minute");
    const words = 185 + SETTING_BOUNDS.wordsPerMinute.step;
    expect(leave()).toEqual([{ minutesPerDay: 46 }, { wordsPerMinute: words }]);
    await answer(0, 500);
    await answer(1, 200);
    expect([...container.querySelectorAll("output")].map((o) => o.textContent)).toEqual(["45", String(words), "275"]);
    expect(document.body.textContent).toContain("Couldn't save your reading pace");
  });
});
