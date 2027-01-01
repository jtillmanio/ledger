// @vitest-environment happy-dom
// Task 6.107: code fetched on a press can fail, and be asked for again. `sheetCode` forgets a failed fetch and tells its
// caller, where `lazy` and `next/dynamic` remember it and throw it at the page. In a browser: test/e2e/sheet-load.spec.ts.
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import BookStatus from "../src/components/BookStatus";
import { LoadFailed, sheetCode } from "../src/components/SheetCode";
import { UNDO_MS, UndoProvider, useUndo, type OfferChip } from "../src/components/Undo";

/** The finish toast's chips: their module fails to load while `down`. */
const chips = vi.hoisted(() => ({ down: false, asked: 0 }));
vi.mock("../src/components/ToastOffer", async (importOriginal) => {
  chips.asked++;
  if (chips.down) throw new Error("offline");
  return importOriginal();
});
/** A book's list of reads: its module fails to load while `down`. */
const list = vi.hoisted(() => ({ down: false }));
vi.mock("../src/components/AllReads", async (importOriginal) => {
  if (list.down) throw new Error("offline");
  return importOriginal();
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

const button = (name: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === name);
const press = (name: string) => act(async () => button(name)!.click());
const line = () => container.querySelector<HTMLElement>('[role="status"]');

/** A fetch the test settles by hand, once for each time it is asked. */
function fetches() {
  const asked: { arrive: () => Promise<void>; fail: () => Promise<void> }[] = [];
  const fetchCode = () => new Promise<{ default: (p: { title: string }) => React.ReactNode }>((resolve, reject) => {
    asked.push({
      arrive: () => act(async () => resolve({ default: ({ title }) => <p className="sheet">{title}</p> })),
      fail: () => act(async () => reject(new Error("offline"))),
    });
  });
  return { asked, fetchCode };
}

/** A control as the app's are: it opens a sheet, and says so beside itself when that fails. */
function Control({ Sheet }: { Sheet: ReturnType<typeof sheetCode<{ title: string }>> }) {
  const [open, setOpen] = useState<HTMLElement | null>(null);
  const [failed, setFailed] = useState<HTMLElement | null>(null);
  const show = (from: HTMLElement) => { setFailed(null); setOpen(from); };
  return (
    <>
      <button type="button" onClick={(e) => show(e.currentTarget)}>Follow…</button>
      <button type="button" onClick={() => setOpen(null)}>Close</button>
      {open && <Sheet title="Dune" onFail={() => { setOpen(null); setFailed(open); }} />}
      {failed && <LoadFailed what="Follow" to={failed} onRetry={() => show(failed)} />}
    </>
  );
}
const sheet = () => container.querySelector(".sheet")?.textContent ?? null;

describe("sheetCode", () => {
  it("a fetch that failed says so beside the control, and pressing again asks again and opens (AC-2)", async () => {
    const { asked, fetchCode } = fetches();
    const Sheet = sheetCode(fetchCode, () => <p className="loading" />);
    act(() => root.render(<Control Sheet={Sheet} />));
    await press("Follow…");
    expect(container.querySelector(".loading")).not.toBeNull();
    await asked[0].fail();
    expect(container.querySelector(".loading")).toBeNull();
    expect(line()!.textContent).toBe("× Couldn't load Follow.Retry");
    expect(button("Follow…")).toBeDefined();

    await press("Follow…");
    expect(line()).toBeNull();
    expect(asked).toHaveLength(2);
    await asked[1].arrive();
    expect(sheet()).toBe("Dune");
  });

  it("Retry puts focus on the control and opens; a second failure is said again (AC-3)", async () => {
    const { asked, fetchCode } = fetches();
    act(() => root.render(<Control Sheet={sheetCode(fetchCode)} />));
    await press("Follow…");
    await asked[0].fail();
    button("Retry")!.focus();
    await press("Retry");
    expect(document.activeElement).toBe(button("Follow…"));
    expect(line()).toBeNull();
    await asked[1].fail();
    expect(line()).not.toBeNull();
    await press("Retry");
    await asked[2].arrive();
    expect(sheet()).toBe("Dune");
    expect(line()).toBeNull();
  });

  it("two presses at once share one fetch, and once the code is here it is drawn at once, with no fetch (AC-4)", async () => {
    const { asked, fetchCode } = fetches();
    const Sheet = sheetCode(fetchCode);
    act(() => root.render(<><Sheet title="one" onFail={() => {}} /><Sheet title="two" onFail={() => {}} /></>));
    expect(asked).toHaveLength(1);
    await asked[0].arrive();
    expect([...container.querySelectorAll(".sheet")].map((n) => n.textContent)).toEqual(["one", "two"]);
    act(() => root.render(null));
    act(() => root.render(<Sheet title="again" onFail={() => {}} />));
    expect(sheet()).toBe("again");
    expect(asked).toHaveLength(1);
  });

  it("closed before the fetch fails, it says nothing", async () => {
    const { asked, fetchCode } = fetches();
    act(() => root.render(<Control Sheet={sheetCode(fetchCode)} />));
    await press("Follow…");
    await press("Close");
    await asked[0].fail();
    expect(line()).toBeNull();
  });

  it("preload fetches ahead for the press; one that fails is swallowed and asked for again", async () => {
    const { asked, fetchCode } = fetches();
    const Sheet = sheetCode(fetchCode);
    Sheet.preload();
    await asked[0].fail();
    Sheet.preload();
    expect(asked).toHaveLength(2);
    act(() => root.render(<Control Sheet={Sheet} />));
    await press("Follow…");
    expect(asked).toHaveLength(2);
    await asked[1].arrive();
    expect(sheet()).toBe("Dune");
  });
});

describe("a finish's toast whose chips can't load (AC-5)", () => {
  const undo = vi.fn(async () => {});
  const offer: OfferChip[] = [{ row: "follow", open: vi.fn() }, { row: "rank", label: "Rank it in 2026", open: vi.fn() }];
  function Finish() {
    const { push } = useUndo();
    return <button type="button" onClick={() => push({ label: "Dune: read", undo, offer })}>Finish</button>;
  }
  const toast = () => container.querySelector(".toast");
  const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

  beforeEach(async () => {
    vi.useFakeTimers();
    undo.mockClear();
    chips.down = true;
    act(() => root.render(<UndoProvider><Finish /></UndoProvider>));
    await press("Finish");
    await vi.waitFor(async () => { await tick(0); expect(button("Retry")).toBeDefined(); });
  });

  it("says so in their place and keeps Undo, which undoes", async () => {
    expect(container.querySelector(".toast-offer")!.textContent).toBe("Couldn't load more choices.Retry");
    // The toast's region is the one live region: the line has no role of its own.
    expect(container.querySelectorAll('[role="status"]')).toHaveLength(1);
    await press("Undo");
    expect(undo).toHaveBeenCalledOnce();
    expect(toast()).toBeNull();
  });

  it("goes after its 8 seconds, as any toast does", async () => {
    await tick(UNDO_MS - 500);
    expect(button("Undo")).toBeDefined();
    await tick(500);
    expect(toast()).toBeNull();
    expect(undo).not.toHaveBeenCalled();
  });

  // Last: the chips' code is kept once it has come, so no test after this one could see it fail.
  it("Retry draws the chips and moves focus to Undo, and the toast goes once focus has left it", async () => {
    const asked = chips.asked;
    chips.down = false;
    act(() => button("Retry")!.focus());
    await press("Retry");
    expect(document.activeElement).toBe(button("Undo"));
    await vi.waitFor(async () => { await tick(0); expect(button("Rank it in 2026")).toBeDefined(); });
    expect(chips.asked).toBeGreaterThan(asked);
    await tick(UNDO_MS);
    expect(toast()).not.toBeNull();
    act(() => button("Undo")!.blur());
    await tick(UNDO_MS);
    expect(toast()).toBeNull();
  });
});

describe("a toast's chip that can't open its sheet (6.107)", () => {
  // Each tells the toast at once, as a provider does when its sheet's code can't load.
  const rank = vi.fn((_to: HTMLElement, onFail: () => void) => onFail());
  const follow = vi.fn((_to: HTMLElement, _offer: OfferChip[], onFail: () => void) => onFail());
  const now = (label: string, kind: string): OfferChip =>
    ({ label, kind, row: "now", of: { kind, id: label }, take: vi.fn(async () => ({ label, undo: async () => {} })) });
  const offer: OfferChip[] = [
    { row: "rank", label: "Rank it in 2026", open: rank }, now("Mistborn", "series"), now("Cosmere", "universe"),
    { row: "follow", open: follow },
  ];
  function Finish() {
    const { push } = useUndo();
    return <button type="button" onClick={() => push({ label: "Dune: read", undo: async () => {}, offer })}>Finish</button>;
  }
  const rows = () => [...container.querySelectorAll(".toast-offer")].map((n) =>
    n.classList.contains("toast-rank") ? "rank" : n.classList.contains("toast-now") ? "now" : n.textContent);

  it("says so under that chip's row, one at a time, and Retry presses the chip again with focus on it", async () => {
    act(() => root.render(<UndoProvider><Finish /></UndoProvider>));
    await press("Finish");
    await vi.waitFor(async () => { await act(async () => {}); expect(button("Rank it in 2026")).toBeDefined(); });

    await press("Rank it in 2026");
    expect(rows()).toEqual(["rank", "Couldn't load the ranking.Retry", "now"]);
    // The toast's region is still the one live region.
    expect(container.querySelectorAll('[role="status"]')).toHaveLength(1);
    await press("+1 · Follow…");
    expect(rows()).toEqual(["rank", "now", "Couldn't load Follow.Retry"]);
    await press("Retry");
    expect(follow).toHaveBeenCalledTimes(2);
    expect(document.activeElement).toBe(button("+1 · Follow…"));
  });
});

describe("a book's list of reads that can't load (6.107, AC-4)", () => {
  const read = (id: number, day: string) => ({
    id, format: "text", started_on: null, started_on_precision: "none", finished_on: day, finished_on_precision: "exact",
    copy_id: null,
  });
  beforeEach(() => {
    vi.stubGlobal("fetch", async () =>
      new Response(JSON.stringify({ reads: [read(1, "2024-01-02"), read(2, "2025-01-02")], copies: [] })));
  });
  afterEach(() => vi.unstubAllGlobals());
  const failure = () => container.querySelector(".load-failed");

  it("says so under the date line with All reads closed, and pressing All reads again opens the list", async () => {
    list.down = true;
    act(() => root.render(
      <UndoProvider>
        <BookStatus bookId="wok" status="read" finishedOn="2025-01-02" precision="exact" startedOn={null}
          startPrecision="none" expanded readCount={2} />
      </UndoProvider>,
    ));
    await press("All reads (2)");
    await vi.waitFor(async () => { await act(async () => {}); expect(failure()).not.toBeNull(); });
    expect(failure()!.textContent).toBe("× Couldn't load this book's reads.Retry");
    expect(button("All reads (2)")!.getAttribute("aria-expanded")).toBe("false");

    list.down = false;
    await press("All reads (2)");
    await vi.waitFor(async () => {
      await act(async () => {});
      expect(container.querySelectorAll(".read-item")).toHaveLength(2);
    });
    expect(failure()).toBeNull();
    expect(button("All reads (2)")!.getAttribute("aria-expanded")).toBe("true");
  });
});
