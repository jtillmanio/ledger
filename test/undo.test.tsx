// @vitest-environment happy-dom
// Task 1.2: one undo stack for the app. Its entries are closures, so it is not
// coupled to progress rows (R1-09); a spine mark is just one caller. The toast
// says what happened (STYLE_GUIDE 14.3, 15) and lasts 8 seconds.
import { act, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UNDO_MS, UndoProvider, useUndo, type OfferChip, type UndoEntry } from "../src/components/Undo";
import { FollowOfferProvider, useFollowOffer } from "../src/components/FollowOffer";
import { RankSorterProvider, useRankSorter } from "../src/components/RankSorter";
import RunSpine from "../src/components/IssueRow";
import { deckChip, offerChips } from "../src/lib/follow-offer";
import { send } from "../src/lib/send";
import { refusedUndo } from "../src/lib/undo-refusal";
import { undoFranchiseChange } from "../src/lib/franchise-client";
import { listenCall } from "../src/lib/listen-queue";
import { undoMove } from "../src/lib/plan-client";
import { shelfWrite } from "../src/components/ShelfBooks";
import { releasesCall } from "../src/components/releasesCall";

/** The two sheets a toast's chip opens (6.107): their modules fail to load while `down`. */
const sheets = vi.hoisted(() => ({ down: false, asked: 0 }));
vi.mock("../src/components/FollowSheet", async (importOriginal) => {
  sheets.asked++;
  if (sheets.down) throw new Error("offline");
  return importOriginal();
});
vi.mock("../src/components/ThisOrThat", async (importOriginal) => {
  sheets.asked++;
  if (sheets.down) throw new Error("offline");
  return importOriginal();
});

// The spine refreshes on leaving once something is marked: a test has no router of its own.
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()), useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true, prior: null })));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  sheets.down = false;
});

/** With fake timers on, waits for `done`, running whatever the wait is on. */
const shown = (done: () => unknown) => vi.waitFor(async () => {
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(done()).toBeTruthy();
});
/** What the toast says under a chip whose sheet couldn't load. */
const missed = () => [...container.querySelectorAll(".toast-offer .toast-label")].map((n) => n.textContent);

const toast = () => container.querySelector<HTMLElement>(".toast");
const lines = () => [...container.querySelectorAll(".toast-label, .toast-detail")].map((n) => n.textContent);
const undoButton = () =>
  [...container.querySelectorAll<HTMLButtonElement>(".toast button")].find((b) => b.textContent === "Undo");
const pressUndo = async () => act(async () => undoButton()!.click());
const ctrlZ = async (target: EventTarget = document.body, init: KeyboardEventInit = { ctrlKey: true }) =>
  act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: "z", bubbles: true, cancelable: true, ...init }));
  });
const sent = () => fetchMock.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string));

/** Pushes whatever entry it is given: a caller that has nothing to do with progress. */
function Pusher({ entry }: { entry: UndoEntry }) {
  const { push } = useUndo();
  return <button type="button" id="push" onClick={() => push(entry)}>push</button>;
}
const push = async () => act(async () => container.querySelector<HTMLButtonElement>("#push")!.click());

describe("the undo stack takes any inverse", () => {
  it("runs a pushed closure once on Undo and pops it", async () => {
    const fn = vi.fn(async () => {});
    act(() => root.render(<UndoProvider><Pusher entry={{ label: "x", undo: fn }} /></UndoProvider>));
    await push();
    expect(lines()).toEqual(["x"]);
    await pressUndo();
    expect(fn).toHaveBeenCalledOnce();
    // Popped: no toast, and neither a second press nor Ctrl+Z runs it again.
    expect(toast()).toBeNull();
    expect(undoButton()).toBeUndefined();
    await ctrlZ();
    expect(fn).toHaveBeenCalledOnce();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("takes the entry off before it runs, so a double press can't run it twice", async () => {
    let finish!: () => void;
    const fn = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    act(() => root.render(<UndoProvider><Pusher entry={{ label: "x", undo: fn }} /></UndoProvider>));
    await push();
    const button = undoButton()!;
    await act(async () => { button.click(); button.click(); });
    await ctrlZ();
    await act(async () => finish());
    expect(fn).toHaveBeenCalledOnce();
  });

  it("Ctrl+Z and ⌘Z undo the toast's entry", async () => {
    const first = vi.fn(async () => {});
    const second = vi.fn(async () => {});
    let entry: UndoEntry = { label: "first", undo: first };
    const App = () => <UndoProvider><Pusher entry={entry} /></UndoProvider>;
    act(() => root.render(<App />));
    await push();
    await ctrlZ(document.body, { metaKey: true });
    expect(first).toHaveBeenCalledOnce();
    expect(toast()).toBeNull();
    entry = { label: "second", undo: second };
    act(() => root.render(<App />));
    await push();
    await ctrlZ();
    expect(second).toHaveBeenCalledOnce();
    expect(first).toHaveBeenCalledOnce();
  });

  // One toast at a time (task 1.8b, UX-N05, F3): the newer action commits the older one.
  it("a second push replaces the toast and commits the first: Undo and Ctrl+Z reach only the newest", async () => {
    const first = vi.fn(async () => {});
    const second = vi.fn(async () => {});
    let entry: UndoEntry = { label: "first", undo: first };
    const App = () => <UndoProvider><Pusher entry={entry} /></UndoProvider>;
    act(() => root.render(<App />));
    await push();
    entry = { label: "second", undo: second };
    act(() => root.render(<App />));
    await push();
    expect(container.querySelectorAll(".toast")).toHaveLength(1);
    expect(lines()).toEqual(["second"]);
    await ctrlZ();
    expect(second).toHaveBeenCalledOnce();
    // The first is committed: after the second is undone, nothing is left to undo.
    expect(toast()).toBeNull();
    await ctrlZ();
    expect(first).not.toHaveBeenCalled();
  });

  it("a notice or a failure also commits the entry before it", async () => {
    const fn = vi.fn(async () => {});
    function Both() {
      const { push, notify, fail } = useUndo();
      return (
        <>
          <button type="button" id="push" onClick={() => push({ label: "x", undo: fn })}>push</button>
          <button type="button" id="notify" onClick={() => notify("Copied")}>notify</button>
          <button type="button" id="fail" onClick={() => fail({ label: "That didn't save", retry: () => {} })}>fail</button>
        </>
      );
    }
    act(() => root.render(<UndoProvider><Both /></UndoProvider>));
    for (const id of ["notify", "fail"]) {
      await push();
      await act(async () => container.querySelector<HTMLButtonElement>(`#${id}`)!.click());
      expect(container.querySelectorAll(".toast")).toHaveLength(1);
      expect(undoButton()).toBeUndefined();
      await ctrlZ();
    }
    expect(fn).not.toHaveBeenCalled();
  });

  it("leaves Ctrl+Z alone while focus is in a text field", async () => {
    const fn = vi.fn(async () => {});
    act(() => root.render(
      <UndoProvider>
        <Pusher entry={{ label: "x", undo: fn }} />
        <input id="i" />
        <textarea id="t" />
        <div id="c" contentEditable suppressContentEditableWarning><span id="cs">text</span></div>
      </UndoProvider>,
    ));
    await push();
    for (const id of ["i", "t", "c", "cs"]) await ctrlZ(container.querySelector(`#${id}`)!);
    expect(fn).not.toHaveBeenCalled();
    // Shift is redo, not undo.
    await ctrlZ(document.body, { ctrlKey: true, shiftKey: true });
    expect(fn).not.toHaveBeenCalled();
    await ctrlZ();
    expect(fn).toHaveBeenCalledOnce();
  });

  it("is a real button named Undo, inside a role=status region", async () => {
    act(() => root.render(<UndoProvider><Pusher entry={{ label: "x", detail: "y", undo: async () => {} }} /></UndoProvider>));
    await push();
    expect(undoButton()!.tagName).toBe("BUTTON");
    expect(undoButton()!.type).toBe("button");
    expect(toast()!.closest('[role="status"]')).not.toBeNull();
    expect(lines()).toEqual(["x", "y"]);
  });
});

describe("the toast's lifetime", () => {
  it("is there at 7.9s and gone at 8.1s, and Undo is unavailable after", async () => {
    vi.useFakeTimers();
    const fn = vi.fn(async () => {});
    act(() => root.render(<UndoProvider><Pusher entry={{ label: "x", undo: fn }} /></UndoProvider>));
    await push();
    expect(UNDO_MS).toBe(8000);
    act(() => vi.advanceTimersByTime(7900));
    expect(toast()).not.toBeNull();
    act(() => vi.advanceTimersByTime(200));
    expect(toast()).toBeNull();
    expect(undoButton()).toBeUndefined();
    await ctrlZ();
    expect(fn).not.toHaveBeenCalled();
  });
});

// Task 5.30: a one-tap *Start reading* offers *Change date* beside Undo, and holds the page's refresh until its
// entry is done with: `onEnd` runs once when the entry leaves without an undo, never after one.
describe("an entry's action and its end", () => {
  const actionButton = () =>
    [...container.querySelectorAll<HTMLButtonElement>(".toast button")].find((b) => b.textContent === "Change date");

  it("draws the action as a real button before Undo; it runs with itself as opener and leaves the toast up", async () => {
    const run = vi.fn();
    const undo = vi.fn(async () => {});
    act(() => root.render(<UndoProvider>
      <Pusher entry={{ label: "x", undo, action: { label: "Change date", run } }} />
    </UndoProvider>));
    await push();
    const buttons = [...toast()!.querySelectorAll("button")].map((b) => b.textContent);
    expect(buttons).toEqual(["Change date", "Undo"]);
    expect(actionButton()!.type).toBe("button");
    await act(async () => actionButton()!.click());
    expect(run).toHaveBeenCalledOnce();
    expect(run.mock.calls[0][0]).toBe(actionButton());
    // Nothing written, nothing undone: the entry is still live.
    expect(undo).not.toHaveBeenCalled();
    expect(undoButton()).toBeDefined();
    await pressUndo();
    expect(undo).toHaveBeenCalledOnce();
  });

  it("an entry with no action draws Undo alone", async () => {
    act(() => root.render(<UndoProvider><Pusher entry={{ label: "x", undo: async () => {} }} /></UndoProvider>));
    await push();
    expect([...toast()!.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Undo"]);
  });

  it("onEnd runs once when the entry expires", async () => {
    vi.useFakeTimers();
    const onEnd = vi.fn();
    act(() => root.render(<UndoProvider><Pusher entry={{ label: "x", undo: async () => {}, onEnd }} /></UndoProvider>));
    await push();
    act(() => vi.advanceTimersByTime(7900));
    expect(onEnd).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(200));
    expect(onEnd).toHaveBeenCalledOnce();
    act(() => vi.advanceTimersByTime(20_000));
    await ctrlZ();
    expect(onEnd).toHaveBeenCalledOnce();
  });

  it("onEnd runs once when a newer entry replaces it, and not for the newer one", async () => {
    const first = vi.fn();
    const second = vi.fn();
    function Two() {
      const { push: p } = useUndo();
      return <>
        <button type="button" id="one" onClick={() => p({ label: "one", undo: async () => {}, onEnd: first })}>1</button>
        <button type="button" id="two" onClick={() => p({ label: "two", undo: async () => {}, onEnd: second })}>2</button>
      </>;
    }
    act(() => root.render(<UndoProvider><Two /></UndoProvider>));
    await act(async () => container.querySelector<HTMLButtonElement>("#one")!.click());
    await act(async () => container.querySelector<HTMLButtonElement>("#two")!.click());
    expect(first).toHaveBeenCalledOnce();
    expect(second).not.toHaveBeenCalled();
    expect(lines()).toEqual(["two"]);
  });

  it("onEnd never runs after an Undo", async () => {
    vi.useFakeTimers();
    const onEnd = vi.fn();
    act(() => root.render(<UndoProvider><Pusher entry={{ label: "x", undo: async () => {}, onEnd }} /></UndoProvider>));
    await push();
    await pressUndo();
    act(() => vi.advanceTimersByTime(20_000));
    expect(onEnd).not.toHaveBeenCalled();
  });
});

// The countdown, the hold and focus (task 1.8b, AC-4).
describe("the toast's countdown and hold", () => {
  const hover = (on: boolean) => act(() => {
    toast()!.dispatchEvent(new MouseEvent(on ? "mouseover" : "mouseout", { bubbles: true }));
  });

  it("draws a countdown bar, and a new toast starts a fresh one", async () => {
    act(() => root.render(<UndoProvider><Pusher entry={{ label: "x", undo: async () => {} }} /></UndoProvider>));
    await push();
    const bar = toast()!.querySelector(".toast-count");
    expect(bar).not.toBeNull();
    expect(bar!.getAttribute("aria-hidden")).toBe("true");
    await push();
    expect(toast()!.querySelector(".toast-count")).not.toBe(bar);
  });

  it("hovering holds the toast: it stays past 8s while held and then has the time it had left", async () => {
    vi.useFakeTimers();
    const fn = vi.fn(async () => {});
    act(() => root.render(<UndoProvider><Pusher entry={{ label: "x", undo: fn }} /></UndoProvider>));
    await push();
    act(() => vi.advanceTimersByTime(5000));
    hover(true);
    expect(toast()!.hasAttribute("data-held")).toBe(true);
    act(() => vi.advanceTimersByTime(60_000));
    expect(toast()).not.toBeNull();
    // Undo still works after a long hold: the hold does not count against the 8s.
    hover(false);
    expect(toast()!.hasAttribute("data-held")).toBe(false);
    act(() => vi.advanceTimersByTime(2900));
    expect(toast()).not.toBeNull();
    act(() => vi.advanceTimersByTime(200));
    expect(toast()).toBeNull();
    await ctrlZ();
    expect(fn).not.toHaveBeenCalled();
  });

  it("focus inside the toast holds it too", async () => {
    vi.useFakeTimers();
    act(() => root.render(<UndoProvider><Pusher entry={{ label: "x", undo: async () => {} }} /></UndoProvider>));
    await push();
    act(() => undoButton()!.focus());
    act(() => vi.advanceTimersByTime(20_000));
    expect(toast()).not.toBeNull();
    act(() => undoButton()!.blur());
    act(() => vi.advanceTimersByTime(8100));
    expect(toast()).toBeNull();
  });
});

describe("focus after the toast goes", () => {
  it("Undo hands focus back to the control that had it before the toast", async () => {
    act(() => root.render(
      <UndoProvider><Pusher entry={{ label: "x", undo: async () => {} }} /><button type="button" id="before">before</button></UndoProvider>,
    ));
    await push();
    const before = container.querySelector<HTMLButtonElement>("#before")!;
    act(() => before.focus());
    act(() => undoButton()!.focus());
    expect(document.activeElement).toBe(undoButton());
    await pressUndo();
    expect(toast()).toBeNull();
    expect(document.activeElement).toBe(before);
  });

  it("falls back to the thumb bar's button when that control is gone", async () => {
    act(() => root.render(
      <UndoProvider>
        <Pusher entry={{ label: "x", undo: async () => {} }} />
        <div className="actionbar"><button type="button" className="btn" id="bar">Mark</button></div>
      </UndoProvider>,
    ));
    await push();
    // Outside React, so the test can take it away.
    const gone = document.createElement("button");
    container.append(gone);
    act(() => gone.focus());
    act(() => undoButton()!.focus());
    gone.remove();
    await pressUndo();
    expect(document.activeElement).toBe(container.querySelector("#bar"));
  });

  it("leaves focus alone when the toast never had it", async () => {
    act(() => root.render(
      <UndoProvider><Pusher entry={{ label: "x", undo: async () => {} }} /><button type="button" id="other">o</button></UndoProvider>,
    ));
    await push();
    const other = container.querySelector<HTMLButtonElement>("#other")!;
    act(() => other.focus());
    await ctrlZ();
    expect(document.activeElement).toBe(other);
  });
});

// The spine as a caller: what its entries say and what their inverse does.
type Row = Parameters<typeof RunSpine>[0]["issues"][number];
const row = (placement: number, label: string, completed: boolean): Row => ({
  id: label, placement_id: placement, sequence: placement, label, type: "core", notes: null,
  completed, read_elsewhere: [], read_elsewhere_when: null,
});
// Uncanny X-Men (1963) #138–147, the first three read.
const uncanny = Array.from({ length: 10 }, (_, n) => row(n + 1, `Uncanny X-Men (1963) #${138 + n}`, n < 3));
const krakoa = [
  row(1, "X-Men (2019) #7", true), row(2, "Marauders (2019) #1", true),
  row(3, "X-Men (2019) #8", false), row(4, "Excalibur (2019) #1", false),
];

const spine = (issues: Row[], title: string) => act(() => root.render(
  <UndoProvider><RunSpine runId="r" title={title} issues={issues} /></UndoProvider>,
));
const box = (label: string) =>
  container.querySelector<HTMLButtonElement>(`button.chk[aria-label="Mark ${label} read in this run"]`)!;
const tick = async (label: string) => act(async () => box(label).click());
const count = () => container.querySelector(".run-count")!.textContent;

describe("a mark on the spine", () => {
  it("says the issue, then the run's new count of its total in its title", async () => {
    spine(uncanny, "Uncanny X-Men");
    expect(count()).toBe("3 of 10 read");
    await tick("Uncanny X-Men (1963) #141");
    expect(lines()).toEqual(["#141 read", "4 of 10 in Uncanny X-Men"]);
    expect(toast()!.closest('[role="status"]')).not.toBeNull();
    expect(undoButton()).toBeDefined();
    expect(count()).toBe("4 of 10 read");
  });

  it("names the issue in full on a run that spans series", async () => {
    spine(krakoa, "Hickman — Krakoa");
    await tick("X-Men (2019) #8");
    expect(lines()).toEqual(["X-Men (2019) #8 read", "3 of 4 in Hickman — Krakoa"]);
  });

  it("Undo puts the row and the count back", async () => {
    spine(uncanny, "Uncanny X-Men");
    const before = box("Uncanny X-Men (1963) #141").getAttribute("aria-pressed");
    await tick("Uncanny X-Men (1963) #141");
    expect(box("Uncanny X-Men (1963) #141").getAttribute("aria-pressed")).toBe("true");
    await pressUndo();
    expect(box("Uncanny X-Men (1963) #141").getAttribute("aria-pressed")).toBe(before);
    expect(count()).toBe("3 of 10 read");
    // There was no row before the mark, so the inverse unticks.
    expect(sent()).toEqual([
      { placementId: 4, completed: true },
      { placementId: 4, completed: false },
    ]);
  });

  it("undoing an untick sends back the read's own date and precision", async () => {
    const prior = { completedAt: "2026-03-14 00:00:00+00", precision: "approximate" };
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, prior })));
    spine(uncanny, "Uncanny X-Men");
    await tick("Uncanny X-Men (1963) #140");
    expect(lines()).toEqual(["#140 unread", "2 of 10 in Uncanny X-Men"]);
    expect(count()).toBe("2 of 10 read");
    await ctrlZ();
    expect(sent()).toEqual([
      { placementId: 3, completed: false },
      { placementId: 3, completed: true, restore: prior },
    ]);
    expect(box("Uncanny X-Men (1963) #140").getAttribute("aria-pressed")).toBe("true");
    expect(count()).toBe("3 of 10 read");
  });

  it("a failed undo leaves the row as the database has it, and says so", async () => {
    spine(uncanny, "Uncanny X-Men");
    await tick("Uncanny X-Men (1963) #141");
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 500 }));
    await pressUndo();
    expect(box("Uncanny X-Men (1963) #141").getAttribute("aria-pressed")).toBe("true");
    expect(count()).toBe("4 of 10 read");
    expect(lines()).toEqual(["Couldn't undo #141 read."]);
    expect(undoButton()).toBeUndefined();
  });

  it("a failed mark pushes nothing to undo", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 500 }));
    spine(uncanny, "Uncanny X-Men");
    await tick("Uncanny X-Men (1963) #141");
    // The failure toast offers Retry, never Undo (task 1.8d).
    expect(lines()).toEqual(["That didn't save"]);
    expect(undoButton()).toBeUndefined();
    expect(count()).toBe("3 of 10 read");
  });
});

// Task 2.2c (D-108, D-116), 2.2h (D-117), capped by 6.24 (TASK-143; MR-D17, frame E10): a finish's toast
// shows one *Now reading* chip, the narrowest thing the finish followed, and *+N · Follow…*, N counting
// every chip it doesn't show; *Keep going?* is in the *Follow…* sheet.
describe("the finish's capped offer", () => {
  const chipButtons = () => [...container.querySelectorAll<HTMLButtonElement>(".toast-chip")];
  const chipText = () => chipButtons().map((b) => b.textContent);
  const more = () => container.querySelector<HTMLButtonElement>(".toast-more");
  const f6 = async (target: EventTarget = document.activeElement ?? document.body) => act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: "F6", bubbles: true, cancelable: true }));
  });
  const entry = (label: string, undo = async () => {}): UndoEntry => ({ label, undo });
  const now = (label: string, kind: string | undefined, of: { kind: string; id: string }, e = entry(`Not following ${label}`)) =>
    ({ label, kind, row: "now" as const, of, take: vi.fn(async () => e) });
  const keep = (label: string, kind: string | undefined, of: { kind: string; id: string }, e = entry(`Reading ${label}`)) =>
    ({ label, kind, of, take: vi.fn(async () => e) });
  const sheet = () => ({ row: "follow" as const, open: vi.fn() });
  // E10's finish: the series, subseries and universe followed; the author and a shelf offered.
  const mistborn = (e?: UndoEntry) => now("Mistborn", "series", { kind: "series", id: "mistborn" }, e);
  const era = (e?: UndoEntry) => now("Era One", "subseries", { kind: "subseries", id: "era1" }, e);
  const cosmere = () => now("Cosmere", undefined, { kind: "universe", id: "cosmere" });
  const author = () => keep("Brandon Sanderson", undefined, { kind: "author", id: "sanderson" });
  const shelf = () => keep("Comfort rereads", "shelf", { kind: "shelf", id: "comfort" });
  // The row is loaded lazily (ToastOffer): wait for it after a push that carries an offer.
  const offerDrawn = async () => {
    for (let i = 0; i < 40 && !container.querySelector(".toast-offer"); i++) {
      await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
    }
    expect(container.querySelector(".toast-offer")).not.toBeNull();
  };
  const groupName = (el: Element) => document.getElementById(el.getAttribute("aria-labelledby")!)!.textContent;

  it("with no offer the toast has no chip row", async () => {
    act(() => root.render(<UndoProvider><Pusher entry={{ label: "x: read", undo: async () => {} }} /></UndoProvider>));
    await push();
    expect(container.querySelector(".toast-offer")).toBeNull();
    expect(toast()!.textContent).not.toContain("Now reading");
  });

  it("an empty offer (nothing to follow) draws no chip row either", async () => {
    act(() => root.render(<UndoProvider><Pusher entry={{ label: "x: read", undo: async () => {}, offer: [] }} /></UndoProvider>));
    await push();
    expect(container.querySelector(".toast-offer")).toBeNull();
  });

  it("a finish that follows three things and offers two shows one Now reading chip, the narrowest, and +4 · Follow… (AC-2)", async () => {
    const finishUndo = vi.fn(async () => {});
    const chips = [mistborn(), era(), cosmere(), author(), shelf()];
    const follow = sheet();
    const offer: OfferChip[] = [...chips, follow];
    act(() => root.render(<UndoProvider>
      <Pusher entry={{ label: "The Well of Ascension: read", undo: finishUndo, offer }} />
    </UndoProvider>));
    await push();
    await offerDrawn();
    // One row, named Now reading: the subseries' chip and the button to the rest.
    const groups = [...container.querySelectorAll('.toast-offer[role="group"]')];
    expect(groups.map(groupName)).toEqual(["Now reading"]);
    expect(chipText()).toEqual(["Stop following Era One · subseries ×", "+4 · Follow…"]);
    expect(groups[0].contains(more())).toBe(true);
    expect(more()!.getAttribute("aria-haspopup")).toBe("dialog");
    expect(toast()!.textContent).not.toContain("Keep going?");
    // +4 · Follow… opens the sheet with the toast's offer, itself the opener; it writes nothing.
    await act(async () => more()!.click());
    expect(follow.open).toHaveBeenCalledExactlyOnceWith(more(), offer, expect.any(Function));
    for (const c of chips) expect(c.take).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    await pressUndo();
    expect(finishUndo).toHaveBeenCalledOnce();
  });

  it("a finish that follows exactly one thing and offers nothing shows its chip and no +N · Follow… (AC-3)", async () => {
    act(() => root.render(<UndoProvider>
      <Pusher entry={{ label: "read", undo: async () => {}, offer: [mistborn(), sheet()] }} />
    </UndoProvider>));
    await push();
    await offerDrawn();
    expect(chipText()).toEqual(["Stop following Mistborn · series ×"]);
    expect(more()).toBeNull();
  });

  it("a finish that follows nothing shows +N · Follow… alone, with no Now reading label", async () => {
    act(() => root.render(<UndoProvider>
      <Pusher entry={{ label: "read", undo: async () => {}, offer: [author(), shelf(), sheet()] }} />
    </UndoProvider>));
    await push();
    await offerDrawn();
    expect(chipText()).toEqual(["+2 · Follow…"]);
    expect(toast()!.textContent).not.toContain("Now reading");
    expect(toast()!.textContent).not.toContain("Keep going?");
  });

  it("taking the toast's chip writes, commits the finish, and the next toast caps the chips left (AC-4)", async () => {
    const finishUndo = vi.fn(async () => {});
    const followUndo = vi.fn(async () => {});
    const taken = era({ label: "Not following Era One", detail: "subseries · was reading", undo: followUndo });
    act(() => root.render(<UndoProvider>
      <Pusher entry={{ label: "The Well of Ascension: read", undo: finishUndo, offer: [mistborn(), taken, cosmere(), author(), sheet()] }} />
    </UndoProvider>));
    await push();
    await offerDrawn();
    await act(async () => chipButtons()[0].click());
    expect(taken.take).toHaveBeenCalledOnce();
    expect(lines()).toEqual(["Not following Era One", "subseries · was reading"]);
    // The series is now the narrowest followed; the universe and the author are behind +2.
    expect(chipText()).toEqual(["Stop following Mistborn · series ×", "+2 · Follow…"]);
    await pressUndo();
    expect(followUndo).toHaveBeenCalledOnce();
    // One toast at a time: the finish is committed, and Ctrl+Z reaches nothing.
    await ctrlZ();
    expect(finishUndo).not.toHaveBeenCalled();
  });

  it("taking a chip with focus in the toast keeps focus in the next one, on its first chip", async () => {
    act(() => root.render(<UndoProvider>
      <Pusher entry={{ label: "read", undo: async () => {}, offer: [mistborn(), era(), author(), sheet()] }} />
    </UndoProvider>));
    await push();
    await offerDrawn();
    act(() => chipButtons()[0].focus());
    await act(async () => chipButtons()[0].click());
    expect(document.activeElement).toBe(chipButtons()[0]);
    expect(chipButtons()[0].textContent).toBe("Stop following Mistborn · series ×");
  });

  it("a chip that fails says so, with Retry, and changes nothing (AC-4)", async () => {
    const failing = { ...mistborn(), take: vi.fn(async (): Promise<UndoEntry> => { throw new Error("no"); }) };
    act(() => root.render(<UndoProvider><Pusher entry={{ label: "read", undo: async () => {}, offer: [failing, sheet()] }} /></UndoProvider>));
    await push();
    await offerDrawn();
    await act(async () => chipButtons()[0].click());
    expect(lines()).toEqual(["Couldn't save Mistborn."]);
    expect([...container.querySelectorAll(".toast button")].map((x) => x.textContent)).toEqual(["Retry"]);
  });

  it("F6 moves focus to the toast's first control, Tab walks Undo, the chip, then +N · Follow…; F6 hands focus back (D-116)", async () => {
    act(() => root.render(<UndoProvider>
      <input id="before" /><Pusher entry={{ label: "read", undo: async () => {}, offer: [mistborn(), author(), sheet()] }} />
    </UndoProvider>));
    await push();
    await offerDrawn();
    const before = container.querySelector<HTMLInputElement>("#before")!;
    act(() => before.focus());
    await f6(before);
    expect(document.activeElement).toBe(undoButton());
    const order = [...toast()!.querySelectorAll("button")];
    expect(order).toEqual([undoButton(), chipButtons()[0], more()]);
    act(() => more()!.focus());
    await f6();
    expect(document.activeElement).toBe(before);
  });

  it("Esc in the toast hands focus back; F6 with no toast does nothing", async () => {
    act(() => root.render(<UndoProvider>
      <input id="before" /><Pusher entry={{ label: "read", undo: async () => {} }} />
    </UndoProvider>));
    const before = container.querySelector<HTMLInputElement>("#before")!;
    act(() => before.focus());
    await f6(before);
    expect(document.activeElement).toBe(before);
    await push();
    act(() => before.focus());
    await f6(before);
    expect(document.activeElement).toBe(undoButton());
    await act(async () => {
      undoButton()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    expect(document.activeElement).toBe(before);
  });
});

// Task 6.24 (TASK-143; MR-D17): *+N · Follow…* opens the *Follow…* sheet, which holds what the toast
// doesn't: the other *Now reading* follows and the *Keep going?* offers, each writing what its chip wrote.
describe("Follow… from the finish's toast", () => {
  type K = "series" | "subseries" | "author" | "universe" | "shelf";
  const g = (kind: K, id: string, name: string, state: "reading" | null) =>
    ({ kind, id, name, read: 1, total: 4, unread: 3, state });
  const SERIES = g("series", "mistborn", "Mistborn", "reading");
  const ERA = g("subseries", "era1", "Era One", "reading");
  const AUTHOR = g("author", "sanderson", "Brandon Sanderson", null);
  const COSMERE = g("universe", "cosmere", "Cosmere", "reading");
  const SHELF = g("shelf", "comfort", "Comfort rereads", null);
  const OFFER = { now: [SERIES, ERA, COSMERE], take: [AUTHOR, SHELF], done: [] };
  let finishUndo: ReturnType<typeof vi.fn<() => Promise<void>>>;
  let failNext = false;

  beforeEach(() => {
    finishUndo = vi.fn(async () => {});
    failNext = false;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.startsWith("/api/follows?")) {
        return new Response(JSON.stringify({ groupings: [SERIES, ERA, AUTHOR, COSMERE, SHELF] }));
      }
      if (failNext) {
        failNext = false;
        return new Response("no", { status: 500 });
      }
      const { kind } = JSON.parse(init!.body as string) as { kind: K };
      return new Response(JSON.stringify({ ok: true, prior: kind === "author" || kind === "shelf" ? null : "reading" }));
    });
  });

  /** A finish as `useBookWrite` pushes one: its chips and *+N · Follow…*; its Undo cancels the sheet's offer. */
  function Finisher() {
    const { push } = useUndo();
    const follow = useFollowOffer()!;
    return (
      <button type="button" id="push" onClick={() => push({
        label: "The Well of Ascension: read",
        undo: async () => {
          await finishUndo();
          follow.cancel("woa");
        },
        offer: [...offerChips(OFFER), follow.chip("woa", "The Well of Ascension")],
      })}>push</button>
    );
  }

  /** What was posted: the sheet's GET of the book's rows carries no body. */
  const posted = () => fetchMock.mock.calls.flatMap(([, init]) =>
    (init as RequestInit | undefined)?.body ? [JSON.parse((init as RequestInit).body as string)] : []);
  const more = () => container.querySelector<HTMLButtonElement>(".toast-more");
  const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
  const settle = async (done: () => boolean) => {
    for (let i = 0; i < 60 && !done(); i++) {
      await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
    }
    expect(done()).toBe(true);
  };
  const sheetGroups = () => [...dialog()!.querySelectorAll<HTMLElement>('.follow-offer[role="group"]')];
  const groupName = (el: Element) => document.getElementById(el.getAttribute("aria-labelledby")!)!.textContent;
  const sheetChip = (text: string) =>
    [...dialog()!.querySelectorAll<HTMLButtonElement>(".offer-chip")].find((b) => b.textContent === text)!;
  const checked = (name: string) =>
    dialog()!.querySelector<HTMLInputElement>(`[role="radiogroup"][aria-label="Following ${name}"] input:checked`)!
      .parentElement!.textContent;

  async function openSheet() {
    act(() => root.render(<UndoProvider><FollowOfferProvider><Finisher /></FollowOfferProvider></UndoProvider>));
    await push();
    await settle(() => more() !== null);
    expect(more()!.textContent).toBe("+4 · Follow…");
    act(() => more()!.focus());
    await act(async () => more()!.click());
    await settle(() => dialog()?.querySelector(".follow-rows") != null);
  }

  // First of this describe: a sheet's code is kept once it has come, so no test after one that opens it could see it fail.
  it("a Follow… sheet that can't load is said under its chip, asked again on the next press, and leaves the toast to go (6.107)", async () => {
    vi.useFakeTimers();
    sheets.down = true;
    act(() => root.render(<UndoProvider><FollowOfferProvider><Finisher /></FollowOfferProvider></UndoProvider>));
    await push();
    await shown(more);
    act(() => more()!.focus());
    await act(async () => more()!.click());
    await shown(() => missed().length);
    expect(missed()).toEqual(["Couldn't load Follow."]);
    expect(dialog()).toBeNull();
    expect(undoButton()).toBeDefined();

    // The provider let go of the sheet that never came, so the next press asks for its code again.
    const asked = sheets.asked;
    await act(async () => more()!.click());
    await shown(() => sheets.asked > asked && missed().length);
    // And of the toast's pin: once focus leaves the toast, it goes.
    act(() => more()!.blur());
    await act(async () => { await vi.advanceTimersByTimeAsync(UNDO_MS); });
    expect(toast()).toBeNull();
    expect(finishUndo).not.toHaveBeenCalled();
  });

  it("opens the Follow… sheet with focus inside: the other follows under Now reading, the offers under Keep going? (AC-2, AC-5)", async () => {
    await openSheet();
    expect(dialog()!.querySelector("h2")!.textContent).toBe("The Well of Ascension");
    expect(document.activeElement).toBe(dialog()!.querySelector("h2"));
    expect(sheetGroups().map(groupName)).toEqual(["Now reading", "Keep going?"]);
    expect([...sheetGroups()[0].querySelectorAll("button")].map((b) => b.textContent))
      .toEqual(["Stop following Mistborn · series ×", "Stop following Cosmere ×"]);
    expect([...sheetGroups()[1].querySelectorAll("button")].map((b) => b.textContent))
      .toEqual(["Brandon Sanderson", "Comfort rereads · shelf"]);
    // The toast it came from stays live above it, held while the sheet is open.
    expect(toast()!.hasAttribute("data-held")).toBe(true);
    // Esc closes it, and focus returns to +4 · Follow….
    await act(async () => {
      dialog()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(more());
  });

  it("a Keep going? chip in the sheet writes Reading, as the toast's did, commits the finish and updates its row (AC-2, AC-4)", async () => {
    await openSheet();
    await act(async () => sheetChip("Brandon Sanderson").click());
    expect(posted().at(-1)).toEqual({ kind: "author", id: "sanderson", state: "reading" });
    expect(lines()).toEqual(["Reading Brandon Sanderson", "author · was not followed"]);
    // The sheet stays open: the chip is gone and the author's row reads Reading.
    expect(dialog()).not.toBeNull();
    expect([...sheetGroups()[1].querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Comfort rereads · shelf"]);
    expect(checked("Brandon Sanderson")).toBe("Reading");
    // The new toast caps the chips left: the subseries, and +3 behind it.
    expect([...container.querySelectorAll(".toast-chip")].map((b) => b.textContent))
      .toEqual(["Stop following Era One · subseries ×", "+3 · Follow…"]);
    // Its Undo takes the follow back alone, and the row with it; the finish is committed.
    await pressUndo();
    expect(posted().at(-1)).toEqual({ kind: "author", id: "sanderson", state: null });
    expect(checked("Brandon Sanderson")).toBe("Not following");
    await ctrlZ();
    expect(finishUndo).not.toHaveBeenCalled();
  });

  it("a Now reading chip in the sheet turns that follow off, as the toast's did (AC-2)", async () => {
    await openSheet();
    await act(async () => sheetChip("Stop following Cosmere ×").click());
    expect(posted().at(-1)).toEqual({ kind: "universe", id: "cosmere", state: "off" });
    expect(lines()).toEqual(["Not following Cosmere", "universe · was reading"]);
    expect(checked("Cosmere")).toBe("Not following");
  });

  it("a chip that fails in the sheet says so with Retry and changes nothing (AC-4)", async () => {
    await openSheet();
    failNext = true;
    await act(async () => sheetChip("Brandon Sanderson").click());
    expect(lines()).toEqual(["Couldn't save Brandon Sanderson."]);
    expect([...container.querySelectorAll(".toast button")].map((x) => x.textContent)).toEqual(["Retry"]);
    expect(sheetChip("Brandon Sanderson")).toBeDefined();
    expect(checked("Brandon Sanderson")).toBe("Not following");
  });

  it("closing after a chip replaced the toast returns focus to the new toast's +N · Follow… (AC-5)", async () => {
    await openSheet();
    await act(async () => sheetChip("Comfort rereads · shelf").click());
    await act(async () => {
      dialog()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    await settle(() => document.activeElement === more());
    expect(more()!.textContent).toBe("+3 · Follow…");
  });

  it("the finish's Undo, taken while the sheet is open, undoes the finish and closes the sheet", async () => {
    await openSheet();
    await pressUndo();
    expect(finishUndo).toHaveBeenCalledOnce();
    expect(dialog()).toBeNull();
  });
});

// Task 3.4b, 3 of 3 (TASK-077, AC-3, AC-5): a finish's *Rank it in <year>* opens This or that, and the
// toast holds while that sheet is open, so its Undo and chips are still live when it closes.
describe("the finish's Rank it chip and the toast's pin", () => {
  const chipButtons = () => [...container.querySelectorAll<HTMLButtonElement>(".toast-chip")];
  const offerDrawn = async () => {
    for (let i = 0; i < 40 && !container.querySelector(".toast-offer"); i++) {
      await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
    }
    expect(container.querySelector(".toast-offer")).not.toBeNull();
  };

  /**
   * Pushes, pins the toast showing and lets go, each from its own button. `#pin` counts the
   * pins that answered a release (`data-pins`); `#release` lets go of the newest, `#release-first`
   * of the oldest.
   */
  function Holder({ entry, focus = false }: { entry: UndoEntry; focus?: boolean }) {
    const { push, hold } = useUndo();
    const releases = useRef<(() => void)[]>([]);
    const [pins, setPins] = useState(0);
    return (
      <>
        <button type="button" id="push" onClick={() => push(entry, { focus })}>push</button>
        <button type="button" id="pin" data-pins={pins} onClick={() => {
          const release = hold();
          if (typeof release !== "function") return;
          releases.current.push(release);
          setPins((n) => n + 1);
        }}>pin</button>
        <button type="button" id="release" onClick={() => releases.current.pop()?.()}>release</button>
        <button type="button" id="release-first" onClick={() => releases.current.shift()?.()}>release first</button>
      </>
    );
  }
  const pins = () => container.querySelector("#pin")!.getAttribute("data-pins");
  const click = async (id: string) => act(async () => container.querySelector<HTMLButtonElement>(`#${id}`)!.click());

  it("This or that that can't load is said under Rank it, asked again on the next press, and lets the pin go (6.107)", async () => {
    vi.useFakeTimers();
    sheets.down = true;
    const undo = vi.fn(async () => {});
    /** A finish as `useBookWrite` pushes one: its *Rank it* pins the toast and hands the sorter `onFail`. */
    function Finisher() {
      const { push, hold } = useUndo();
      const sorter = useRankSorter()!;
      const rank: OfferChip = {
        label: "Rank it in 2026", row: "rank",
        open: (opener, onFail) => sorter.open({
          readId: null, bookId: "woa", title: "The Well of Ascension", year: 2026, tag: "Just finished", opener,
          release: hold(), onFail,
        }),
      };
      return <button type="button" id="push" onClick={() => push({ label: "read", undo, offer: [rank] })}>push</button>;
    }
    act(() => root.render(<UndoProvider><RankSorterProvider><Finisher /></RankSorterProvider></UndoProvider>));
    await push();
    const rank = () => chipButtons().find((b) => b.textContent === "Rank it in 2026")!;
    await shown(rank);
    act(() => rank().focus());
    await act(async () => rank().click());
    await shown(() => missed().length);
    expect(missed()).toEqual(["Couldn't load the ranking."]);
    expect(document.querySelector('[role="dialog"]')).toBeNull();

    // A sorter still holding the sheet that never came would ignore this press.
    const asked = sheets.asked;
    await act(async () => rank().click());
    await shown(() => sheets.asked > asked && missed().length);
    act(() => rank().blur());
    await act(async () => { await vi.advanceTimersByTimeAsync(UNDO_MS); });
    expect(toast()).toBeNull();
    expect(undo).not.toHaveBeenCalled();
  });

  it("draws Rank it first, on a row of its own above Now reading; pressing it opens with itself as opener and writes nothing", async () => {
    const finishUndo = vi.fn(async () => {});
    const open = vi.fn();
    const rank: OfferChip = { label: "Rank it in 2026", row: "rank", open };
    const now: OfferChip = { label: "Mistborn", kind: "series", row: "now", take: vi.fn(async () => ({ label: "x", undo: async () => {} })) };
    act(() => root.render(<UndoProvider><Pusher entry={{ label: "The Final Empire: read", undo: finishUndo, offer: [rank, now] }} /></UndoProvider>));
    await push();
    await offerDrawn();
    const rows = [...container.querySelectorAll(".toast-offer")];
    expect(rows[0].classList.contains("toast-rank")).toBe(true);
    expect(rows[0].textContent).toBe("Rank it in 2026");
    expect(rows[1].classList.contains("toast-now")).toBe(true);
    const button = chipButtons()[0];
    expect(button.tagName).toBe("BUTTON");
    await act(async () => button.click());
    expect(open).toHaveBeenCalledExactlyOnceWith(button, expect.any(Function));
    // Nothing was written or pushed: the finish's toast and its Undo are still the ones showing.
    expect(fetchMock).not.toHaveBeenCalled();
    expect(lines()).toEqual(["The Final Empire: read"]);
    await pressUndo();
    expect(finishUndo).toHaveBeenCalledOnce();
  });

  it("a pin holds the toast past 8s until it is let go, and then it has the time it had left", async () => {
    vi.useFakeTimers();
    act(() => root.render(<UndoProvider><Holder entry={{ label: "x", undo: async () => {} }} /></UndoProvider>));
    await click("push");
    act(() => vi.advanceTimersByTime(5000));
    await click("pin");
    expect(toast()!.hasAttribute("data-held")).toBe(true);
    act(() => vi.advanceTimersByTime(60_000));
    expect(toast()).not.toBeNull();
    await click("release");
    expect(toast()!.hasAttribute("data-held")).toBe(false);
    act(() => vi.advanceTimersByTime(2900));
    expect(toast()).not.toBeNull();
    act(() => vi.advanceTimersByTime(200));
    expect(toast()).toBeNull();
  });

  it("a pin let go after its toast was replaced leaves the new toast's own pin alone", async () => {
    vi.useFakeTimers();
    act(() => root.render(<UndoProvider><Holder entry={{ label: "x", undo: async () => {} }} /></UndoProvider>));
    await click("push");
    await click("pin");
    expect(toast()!.hasAttribute("data-held")).toBe(true);
    // A placement pushes its own entry: the new toast starts unheld, and is pinned in its turn.
    await click("push");
    expect(toast()!.hasAttribute("data-held")).toBe(false);
    await click("pin");
    expect(pins()).toBe("2");
    expect(toast()!.hasAttribute("data-held")).toBe(true);
    // The first toast's release is stale: the new toast stays pinned, past 8s.
    await click("release-first");
    expect(toast()!.hasAttribute("data-held")).toBe(true);
    act(() => vi.advanceTimersByTime(20_000));
    expect(toast()).not.toBeNull();
    // Its own release lets go.
    await click("release");
    expect(toast()!.hasAttribute("data-held")).toBe(false);
    act(() => vi.advanceTimersByTime(8100));
    expect(toast()).toBeNull();
  });

  it("with no toast showing a pin still answers a release, and letting go changes nothing", async () => {
    act(() => root.render(<UndoProvider><Holder entry={{ label: "x", undo: async () => {} }} /></UndoProvider>));
    await click("pin");
    expect(pins()).toBe("1");
    await click("release");
    expect(toast()).toBeNull();
    // A toast pushed after it is not held by it.
    await click("push");
    expect(toast()!.hasAttribute("data-held")).toBe(false);
  });

  it("push with focus sends focus into the new toast, on its Undo", async () => {
    act(() => root.render(<UndoProvider><Holder entry={{ label: "Ranked x", undo: async () => {} }} focus /></UndoProvider>));
    await click("push");
    expect(document.activeElement).toBe(undoButton());
  });

  it("push with focus lands on Undo even when the chips ride along: the placement is what you'd take back", async () => {
    // A *Now reading* chip: the one the capped toast shows (6.24).
    const keep: OfferChip = { label: "Mistborn", kind: "series", row: "now", take: vi.fn(async () => ({ label: "x", undo: async () => {} })) };
    act(() => root.render(<UndoProvider>
      <Holder entry={{ label: "Ranked The Final Empire", undo: async () => {}, offer: [keep] }} focus />
    </UndoProvider>));
    // The first push loads the chip row lazily; the second draws it in the same render, as a finish's
    // toast does in the app by the time a placement replaces it.
    await click("push");
    await offerDrawn();
    await click("push");
    expect(chipButtons()).toHaveLength(1);
    expect(document.activeElement).toBe(undoButton());
  });

  it("push without it leaves focus where it was", async () => {
    act(() => root.render(<UndoProvider><Holder entry={{ label: "x", undo: async () => {} }} /></UndoProvider>));
    const opener = container.querySelector<HTMLButtonElement>("#push")!;
    act(() => opener.focus());
    await click("push");
    expect(document.activeElement).toBe(opener);
  });
});

describe("a finish's offer as chips (follow-offer)", () => {
  type K = "series" | "subseries" | "author" | "universe" | "shelf";
  const g = (kind: K, id: string, name: string) => ({ kind, id, name, read: 0, total: 1, unread: 1, state: null });

  it("offers Now reading first (2.2h), then Done with, then each grouping, a series, subseries and shelf with their kind; a chip posts reading and its Undo posts the prior back", async () => {
    const { offerChips } = await import("../src/lib/follow-offer");
    const chips = offerChips({
      now: [g("subseries", "era1", "Era One")],
      done: [g("series", "stormlight", "Stormlight")],
      take: [g("series", "mistborn", "Mistborn"), g("author", "sanderson", "Brandon Sanderson"),
        g("universe", "cosmere", "Cosmere"), g("shelf", "epic", "Epic fantasy")],
    });
    expect(chips.map((c) => [c.label, c.kind, c.row])).toEqual([
      ["Era One", "subseries", "now"],
      ["Done with Stormlight", undefined, undefined], ["Mistborn", "series", undefined],
      ["Brandon Sanderson", undefined, undefined], ["Cosmere", undefined, undefined], ["Epic fantasy", "shelf", undefined],
    ]);
    expect(offerChips(null)).toEqual([]);
    chips.shift();

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, prior: "reading" })));
    const done = await chips[0].take();
    expect(sent().at(-1)).toEqual({ kind: "series", id: "stormlight", state: "tracking" });
    expect([done.label, done.detail]).toEqual(["Tracking Stormlight", "series · was reading"]);
    await done.undo();
    expect(sent().at(-1)).toEqual({ kind: "series", id: "stormlight", state: "reading" });

    const take = await chips[1].take();
    expect(sent().at(-1)).toEqual({ kind: "series", id: "mistborn", state: "reading" });
    expect([take.label, take.detail]).toEqual(["Reading Mistborn", "series · was not followed"]);
    await take.undo();
    expect(sent().at(-1)).toEqual({ kind: "series", id: "mistborn", state: null });
  });

  it("a Now reading chip posts off; its toast says Not following, was reading, and its Undo posts reading back (2.2h)", async () => {
    const { offerChips } = await import("../src/lib/follow-offer");
    const [chip] = offerChips({ now: [g("series", "mistborn", "Mistborn")], take: [], done: [] });
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, prior: "reading" })));
    const entry = await chip.take();
    expect(sent().at(-1)).toEqual({ kind: "series", id: "mistborn", state: "off" });
    expect([entry.label, entry.detail]).toEqual(["Not following Mistborn", "series · was reading"]);
    await entry.undo();
    expect(sent().at(-1)).toEqual({ kind: "series", id: "mistborn", state: "reading" });
  });

  it("an earlier off reads as was not followed, and its undo puts off back", async () => {
    const { followEntry } = await import("../src/lib/follow-offer");
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, prior: null })));
    const entry = followEntry(g("universe", "cosmere", "Cosmere"), "reading", "off");
    expect([entry.label, entry.detail]).toEqual(["Reading Cosmere", "universe · was not followed"]);
    await entry.undo();
    expect(sent().at(-1)).toEqual({ kind: "universe", id: "cosmere", state: "off" });
  });

  it("Reread posts reread; its toast says Rereading, and its Undo posts the state and the day back (task 5.50, AC-2)", async () => {
    const { followEntry, postReread } = await import("../src/lib/follow-offer");
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      ok: true, prior: "tracking", priorFrom: "2025-01-05", pass: { read: 0, total: 3 },
    })));
    const answer = await postReread({ kind: "series", id: "hp" });
    expect(sent().at(-1)).toEqual({ kind: "series", id: "hp", state: "reading", reread: true });
    expect(answer).toEqual({ prior: "tracking", priorFrom: "2025-01-05", pass: { read: 0, total: 3 } });
    const entry = followEntry(g("series", "hp", "Harry Potter"), "reading", answer.prior, undefined,
      { reread: true, priorFrom: answer.priorFrom });
    expect([entry.label, entry.detail]).toEqual(["Rereading Harry Potter", "series · was tracking"]);
    await entry.undo();
    expect(sent().at(-1)).toEqual({ kind: "series", id: "hp", state: "tracking", rereadFrom: "2025-01-05" });

    // From no follow, the Undo clears the day it stored with the row.
    const fresh = followEntry(g("universe", "ww", "Wizarding World"), "reading", null, undefined, { reread: true, priorFrom: null });
    await fresh.undo();
    expect(sent().at(-1)).toEqual({ kind: "universe", id: "ww", state: null, rereadFrom: null });
  });

  it("Not following over a pass: its Undo puts the day back; a write that kept the day sends none (task 5.50)", async () => {
    const { followEntry } = await import("../src/lib/follow-offer");
    await followEntry(g("subseries", "era1", "Era One"), "off", "reading", undefined, { priorFrom: "2025-06-30" }).undo();
    expect(sent().at(-1)).toEqual({ kind: "subseries", id: "era1", state: "reading", rereadFrom: "2025-06-30" });
    await followEntry(g("series", "hp", "Harry Potter"), "tracking", "reading", undefined, { priorFrom: "2025-06-30" }).undo();
    expect(sent().at(-1)).toEqual({ kind: "series", id: "hp", state: "reading" });
  });

  it("the toast keeps the narrowest Now reading chip, subseries, then series, then universe; the sheet gets the rest, follows first (6.24)", async () => {
    const { offerChips, toastShare } = await import("../src/lib/follow-offer");
    const series = g("series", "mistborn", "Mistborn"), era = g("subseries", "era1", "Era One");
    const universe = g("universe", "cosmere", "Cosmere"), author = g("author", "sanderson", "Brandon Sanderson");
    const all = offerChips({ now: [series, era, universe], done: [g("series", "stormlight", "Stormlight")], take: [author] });
    // Each chip names the grouping it writes.
    expect(all.map((c) => c.of)).toEqual([
      { kind: "series", id: "mistborn" }, { kind: "subseries", id: "era1" }, { kind: "universe", id: "cosmere" },
      { kind: "series", id: "stormlight" }, { kind: "author", id: "sanderson" },
    ]);
    const share = toastShare(all);
    expect(share.kept?.label).toBe("Era One");
    expect(share.hidden.map((c) => c.label)).toEqual(["Mistborn", "Cosmere", "Done with Stormlight", "Brandon Sanderson"]);
    expect(toastShare(offerChips({ now: [universe, series], done: [], take: [] })).kept?.label).toBe("Mistborn");
    expect(toastShare(offerChips({ now: [universe], done: [], take: [] }))).toMatchObject({ kept: { label: "Cosmere" }, hidden: [] });
    const none = toastShare(offerChips({ now: [], done: [], take: [author] }));
    expect(none.kept).toBeNull();
    expect(none.hidden.map((c) => c.label)).toEqual(["Brandon Sanderson"]);
  });

  it("a chip shows the state it wrote, and its Undo shows the state put back (6.24: the sheet's row)", async () => {
    const { offerChips } = await import("../src/lib/follow-offer");
    const [chip] = offerChips({ now: [], done: [], take: [g("author", "sanderson", "Brandon Sanderson")] });
    const show = vi.fn();
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, prior: null })));
    const entry = await chip.take(show);
    expect(show).toHaveBeenLastCalledWith("reading");
    await entry.undo();
    expect(show).toHaveBeenLastCalledWith(null);
  });
});

describe("the finish toast's On deck chip (task 5.36, TASK-216, D-218)", () => {
  const onDeck = { id: "book-3", title: "The Hero of Ages" };
  const decked = { bookId: "book-3", ordinal: 3, prior: "to_read" as const };
  const g = (kind: "series" | "subseries" | "author", id: string, name: string) =>
    ({ kind, id, name, read: 0, total: 1, unread: 1, state: null });
  const answer = (prior: "to_read" | "unlisted" | null, ordinal = 3) =>
    new Response(JSON.stringify({ ok: true, decked: { bookId: "book-3", ordinal, prior } }));
  const bodies = () => fetchMock.mock.calls.map(([url, init]) =>
    [String(url), (init as RequestInit).method, JSON.parse((init as RequestInit).body as string)]);

  it("takes the book off On deck with the finish's decked, and its toast reads off On deck, back to the status it had; its Undo sends the answer back", async () => {
    const then = vi.fn();
    const chip = deckChip(onDeck, decked, then);
    expect([chip.label, chip.row, chip.of]).toEqual(["On deck: The Hero of Ages", "deck", undefined]);
    fetchMock.mockResolvedValueOnce(answer("to_read"));
    const entry = await chip.take();
    expect(bodies().at(-1)).toEqual(["/api/plan/decked", "POST", { decked }]);
    expect([entry.label, entry.detail]).toEqual(["The Hero of Ages: off On deck", "back to Someday"]);
    expect(then).toHaveBeenCalledTimes(1);
    // The Undo sends the place it was taken from (the answer), not the finish's own.
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true })));
    await entry.undo();
    expect(bodies().at(-1)).toEqual(["/api/plan/decked", "DELETE", { decked: { bookId: "book-3", ordinal: 3, prior: "to_read" } }]);
    expect(then).toHaveBeenCalledTimes(2);
  });

  it("names where the book goes back to: Someday, Unlisted, or no status", async () => {
    for (const [prior, words] of [["to_read", "back to Someday"], ["unlisted", "back to Unlisted"], [null, "back to no status"]] as const) {
      fetchMock.mockResolvedValueOnce(answer(prior));
      expect((await deckChip(onDeck, { ...decked, prior }).take()).detail).toBe(words);
    }
  });

  it("rejects, changing nothing, when the book has moved since (409), and so does its Undo", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: "moved" }), { status: 409 }));
    await expect(deckChip(onDeck, decked).take()).rejects.toThrow();
    const entry = await (async () => { fetchMock.mockResolvedValueOnce(answer("to_read")); return deckChip(onDeck, decked).take(); })();
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: "moved" }), { status: 409 }));
    // The route's reason reaches the toast (task 6.70).
    await expect(entry.undo()).rejects.toMatchObject({ name: "UndoRefused", message: "moved" });
  });

  it("takes the toast's one slot: every Now reading chip, the narrowest too, is behind +N, ahead of the rest", async () => {
    const { toastShare } = await import("../src/lib/follow-offer");
    const chips = [
      deckChip(onDeck, decked),
      ...offerChips({ now: [g("series", "mistborn", "Mistborn"), g("subseries", "era1", "Era One")], done: [], take: [g("author", "sanderson", "Brandon Sanderson")] }),
    ];
    const share = toastShare(chips);
    expect(share.kept?.row).toBe("deck");
    expect(share.hidden.map((c) => c.label)).toEqual(["Mistborn", "Era One", "Brandon Sanderson"]);
    // Without it nothing changes: the narrowest Now reading chip is kept.
    expect(toastShare(chips.slice(1)).kept?.label).toBe("Era One");
    // With only the deck chip there is nothing behind +N.
    expect(toastShare([chips[0]])).toMatchObject({ kept: { row: "deck" }, hidden: [] });
  });

  it("draws on the toast as On deck: <title> × with no Now reading label, named Take off On deck: <title>; taking it pushes its own toast with the chips left, capped again", async () => {
    const era = offerChips({ now: [g("subseries", "era1", "Era One")], done: [], take: [] });
    const finishUndo = vi.fn(async () => {});
    act(() => root.render(<UndoProvider>
      <Pusher entry={{ label: "The Well of Ascension: read", undo: finishUndo,
        offer: [deckChip(onDeck, decked), ...era, { row: "follow", open: vi.fn() }] }} />
    </UndoProvider>));
    await push();
    for (let i = 0; i < 40 && !container.querySelector(".toast-offer"); i++) {
      await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
    }
    const chips = [...container.querySelectorAll<HTMLButtonElement>(".toast-chip")];
    expect(chips.map((b) => b.textContent)).toEqual(["Take off On deck: The Hero of Ages ×", "+1 · Follow…"]);
    expect(container.querySelector('.toast-offer[role="group"]')).toBeNull();
    expect(toast()!.textContent).not.toContain("Now reading");
    // Taking it writes the take-back and replaces the toast; Era One is the toast's chip again.
    fetchMock.mockResolvedValueOnce(answer("to_read"));
    await act(async () => chips[0].click());
    expect(bodies().at(-1)).toEqual(["/api/plan/decked", "POST", { decked }]);
    expect(finishUndo).not.toHaveBeenCalled();
    expect(lines()).toEqual(["The Hero of Ages: off On deck", "back to Someday"]);
    expect([...container.querySelectorAll(".toast-chip")].map((b) => b.textContent)).toEqual(["Stop following Era One · subseries ×"]);
  });

  it("a failed take-back says so and leaves the finish's toast", async () => {
    act(() => root.render(<UndoProvider>
      <Pusher entry={{ label: "x: read", undo: async () => {}, offer: [deckChip(onDeck, decked), { row: "follow", open: vi.fn() }] }} />
    </UndoProvider>));
    await push();
    for (let i = 0; i < 40 && !container.querySelector(".toast-offer"); i++) {
      await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
    }
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 409 }));
    await act(async () => container.querySelector<HTMLButtonElement>(".toast-chip")!.click());
    expect(toast()!.textContent).toContain("Couldn't save On deck: The Hero of Ages.");
  });
});

// Task 6.70: a refused undo says why, in the route's words, under the first line.
describe("an undo that is refused says why", () => {
  const refuse = async (error: Error) => {
    act(() => root.render(<UndoProvider><Pusher entry={{ label: "x", undo: async () => { throw error; } }} /></UndoProvider>));
    await push();
    await pressUndo();
  };
  const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  /** What an Undo throws when its write is answered this: the refusal's error, or what `send` threw. */
  const undoing = async (answered: Response): Promise<Error> => {
    fetchMock.mockImplementationOnce(async () => answered);
    try {
      const back = await send("/api/x", "DELETE", {});
      return back.ok ? new Error("it was not refused") : refusedUndo(back);
    } catch (e) {
      return e as Error;
    }
  };

  it("shows the route's reason under Couldn't undo, read once by a screen reader", async () => {
    await refuse(await undoing(answer(409, { error: "The read has changed since." })));
    expect(lines()).toEqual(["Couldn't undo x.", "The read has changed since."]);
    const live = container.querySelectorAll("[aria-live], [role=status], [role=alert]");
    expect(live).toHaveLength(1);
    expect(live[0].textContent).toBe("Couldn't undo x.The read has changed since.");
  });

  it("says Couldn't undo once, though the route's sentence opens with it", async () => {
    await refuse(await undoing(answer(409, { error: "Couldn't undo. Something has changed since." })));
    expect(lines()).toEqual(["Couldn't undo x.", "Something has changed since."]);
  });

  it("shows the first line alone with no reason, no server or another status", async () => {
    for (const error of [
      await undoing(answer(409, {})),
      await undoing(answer(409, { error: "  " })),
      await undoing(new Response("<html>", { status: 409 })),
      await undoing(answer(500, { error: "connect ECONNREFUSED" })),
      await undoing(answer(404, { error: "not found" })),
      new TypeError("Failed to fetch"),
    ]) {
      await refuse(error);
      expect(lines()).toEqual(["Couldn't undo x."]);
    }
  });

  it("a releases undo carries the reason a 404 gives too", async () => {
    fetchMock.mockImplementation(async () => answer(404, { error: "That book is back already." }));
    await expect(releasesCall("POST", {})).rejects.toEqual(expect.objectContaining({ name: "UndoRefused", message: "That book is back already." }));
  });

  it("a releases undo carries the reason a 409 gives, and none of a 500's words", async () => {
    fetchMock.mockImplementationOnce(async () => answer(409, { error: "That book is on your list now." }));
    await expect(releasesCall("POST", {})).rejects.toEqual(expect.objectContaining({ name: "UndoRefused", message: "That book is on your list now." }));
    fetchMock.mockImplementationOnce(async () => answer(500, { error: "connect ECONNREFUSED" }));
    await expect(releasesCall("POST", {})).rejects.toEqual(expect.objectContaining({ name: "Error" }));
  });

  it("shared undo helpers carry the reason a 409 gives, and nothing from a 500", async () => {
    const reason = "The shelf has changed since.";
    const undos: (() => Promise<unknown>)[] = [
      () => undoFranchiseChange({}),
      () => undoMove({} as Parameters<typeof undoMove>[0]),
      () => listenCall("DELETE", { bookId: "b" }),
      async () => {
        fetchMock.mockImplementationOnce(async () => answer(200, { change: {} }));
        const made = await shelfWrite("s", {});
        await made.undo();
      },
    ];
    for (const undo of undos) {
      fetchMock.mockImplementation(async () => answer(409, { error: reason }));
      await expect(undo()).rejects.toEqual(expect.objectContaining({ name: "UndoRefused", message: reason }));
      fetchMock.mockImplementation(async () => answer(500, { error: "boom" }));
      await expect(undo()).rejects.toHaveProperty("name", "Error");
    }
  });
});
