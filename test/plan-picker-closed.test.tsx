// @vitest-environment happy-dom
// Task 5.34, part 3 of 4 (TASK-211, D-210; mockup `moveplan`): the picker draws a closed quarter as closed.
// The chips' payload carries each quarter's opening day (`opensOn`, test/plan-opens-payload.test.ts), so the
// picker shows what it is told and never works the rule out. A closed quarter's chip is `aria-disabled`,
// reads *Opens 18 Mar* in place of its word total, the reason tied by `aria-describedby`, and a press
// changes nothing: no choice, no preview, no write, focus where it was. *No quarter yet*, *On deck* and
// *Someday* stay enabled. The payload here is AC-2's: N = 2 and today 2026-12-18, so the year after the
// first has Q1 open and Q2–Q4 opening 18 Mar, 17 Jun and 17 Sep.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { PlanPickerBody } from "../src/components/PlanPicker";
import { easternYear } from "../src/lib/settings";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const FIRST = easternYear();
const NEXT = FIRST + 1;

/** One period's figures, as `planYears` reads them, with the day it opens when it is closed. */
const period = (p: string, plannedWords: number, opensOn: string | null = null) => ({ period: p, plannedWords, capacity: 760_000, opensOn });

/** The chips' years from `first`: the first year open throughout, the next with Q2–Q4 closed (AC-2), later years closed. */
function years(first: number) {
  return Array.from({ length: 5 }, (_, i) => {
    const y = first + i;
    const opens = i === 0 ? [null, null, null, null]
      : i === 1 ? [null, `${y}-03-18`, `${y}-06-17`, `${y}-09-17`]
      : [`${y - 1}-12-18`, `${y}-03-18`, `${y}-06-17`, `${y}-09-17`];
    return { year: period(String(y), 500_000), quarters: [1, 2, 3, 4].map((q) => period(`${y}-Q${q}`, q * 100_000, opens[q - 1])) };
  });
}

let container: HTMLDivElement;
let root: Root;
let fetchMock: ReturnType<typeof vi.fn>;
let onConfirm: Mock<(to: string) => Promise<string | null>>;

beforeEach(async () => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  fetchMock = vi.fn(async (url: string) => {
    if (url.startsWith("/api/plan?firstYear=")) return Response.json({ years: years(Number(url.split("=")[1])) });
    if (url.startsWith("/api/plan?to=")) {
      return Response.json({ budget: { period: new URL(url, "http://x").searchParams.get("to"), plannedWords: 300_000, capacity: 760_000, over: null } });
    }
    throw new Error(`unexpected fetch ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  onConfirm = vi.fn<(to: string) => Promise<string | null>>(async () => null);
  await act(async () => {
    root.render(
      <PlanPickerBody verb="Move" onConfirm={onConfirm} onCancel={() => {}}
        book={{ author: "Ursula Fixture", words: 120_000, estimated: false, bookId: "a", from: "someday" }} />,
    );
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

const click = (el: Element) => act(async () => {
  el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
});

const buttons = () => [...container.querySelectorAll<HTMLButtonElement>("button")];
/** A chip by the text it starts with: `Q2`, `No quarter yet`, `2027`. */
const chip = (start: string) => {
  const found = buttons().find((b) => b.classList.contains("pp-chip") && (b.textContent ?? "").startsWith(start));
  if (!found) throw new Error(`no chip ${start}`);
  return found;
};
/** The text an element's `aria-describedby` points at. */
const described = (el: Element) => (el.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean)
  .map((id) => document.getElementById(id)?.textContent ?? "").join(" ").trim();

describe("a closed quarter's chip (AC-2)", () => {
  beforeEach(async () => {
    await click(chip(String(NEXT)));
  });

  it("Q1 is enabled; Q2–Q4 are aria-disabled and read Opens 18 Mar, Opens 17 Jun and Opens 17 Sep", () => {
    const q1 = chip("Q1");
    expect(q1.getAttribute("aria-disabled")).toBeNull();
    expect(q1.textContent).not.toContain("Opens");
    const expected = { Q2: "Opens 18 Mar", Q3: "Opens 17 Jun", Q4: "Opens 17 Sep" };
    for (const [q, text] of Object.entries(expected)) {
      const c = chip(q);
      expect(c.getAttribute("aria-disabled"), q).toBe("true");
      expect(c.textContent, q).toContain(text);
      // The reason is visible text, tied by aria-describedby; the word total gives way to it.
      expect(described(c), q).toBe(text);
      expect(c.querySelector(".pp-sum")?.textContent ?? "", q).not.toMatch(/\dk/);
    }
  });

  it("No quarter yet, On deck and Someday stay enabled", () => {
    for (const name of ["No quarter yet", "On deck", "Someday"]) expect(chip(name).getAttribute("aria-disabled"), name).toBeNull();
  });

  it("pressing a closed chip chooses nothing, writes nothing and leaves focus on it", async () => {
    const q2 = chip("Q2");
    q2.focus();
    await click(q2);
    expect(q2.getAttribute("aria-pressed")).toBe("false");
    expect(document.activeElement).toBe(q2);
    // No preview was asked for and the primary still asks for a choice: nothing would be written.
    expect(fetchMock.mock.calls.some(([url]) => String(url).startsWith("/api/plan?to="))).toBe(false);
    const primary = buttons().find((b) => b.classList.contains("btn") && !b.classList.contains("sec"))!;
    expect(primary.textContent).toBe("Move to…");
    await click(primary);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("an open quarter still chooses and confirms", async () => {
    await click(chip("Q1"));
    expect(chip("Q1").getAttribute("aria-pressed")).toBe("true");
    const primary = buttons().find((b) => (b.textContent ?? "").startsWith("Move to Q1"))!;
    await click(primary);
    expect(onConfirm).toHaveBeenCalledWith(`${NEXT}-Q1`);
  });
});

describe("a book already in a quarter that has closed since", () => {
  it("opens with that chip pressed, still disabled: it is where the book is, and the primary says so", async () => {
    await act(async () => {
      root.render(
        // A new key: a fresh sheet, opening where the book is.
        <PlanPickerBody key="planned" verb="Move" onConfirm={onConfirm} onCancel={() => {}}
          book={{ author: "Ursula Fixture", words: 120_000, estimated: false, bookId: "a", from: `${NEXT}-Q3` }} />,
      );
    });
    const q3 = chip("Q3");
    expect(q3.getAttribute("aria-disabled")).toBe("true");
    expect(q3.getAttribute("aria-pressed")).toBe("true");
    expect(chip("Q2").getAttribute("aria-pressed")).toBe("false");
    expect(container.querySelector(".sheet-reason")?.textContent).toBe("It's already there.");
  });
});

describe("a year with every quarter closed", () => {
  it("draws all four disabled, the bare year still enabled", async () => {
    await click(chip(String(NEXT + 1)));
    for (const q of ["Q1", "Q2", "Q3", "Q4"]) expect(chip(q).getAttribute("aria-disabled"), q).toBe("true");
    expect(chip("Q1").textContent).toContain("Opens 18 Dec");
    expect(chip("No quarter yet").getAttribute("aria-disabled")).toBeNull();
  });
});
