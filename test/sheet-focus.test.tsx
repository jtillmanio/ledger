// @vitest-environment happy-dom
// Task 6.90: a sheet holds Tab however little it has in it, so Esc, heard only inside, still closes it. happy-dom moves no
// focus on Tab: "the browser moves it" is `defaultPrevented === false` here. The real move: test/e2e/series.spec.ts.
import { act } from "react";
import { createPortal } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Sheet from "../src/components/Sheet";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let opener: HTMLButtonElement;
let container: HTMLDivElement;
let root: Root;
const onClose = vi.fn();

beforeEach(() => {
  onClose.mockClear();
  opener = document.createElement("button");
  container = document.createElement("div");
  document.body.append(opener, container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  opener.remove();
});

/** Draws, or redraws, the sheet. */
function draw(body: React.ReactNode, lead?: React.ReactNode) {
  act(() => root.render(
    <Sheet heading="Finish E2E" lead={lead} opener={opener} onClose={onClose}>{body}</Sheet>,
  ));
}
const heading = () => document.querySelector<HTMLElement>("[data-sheet-heading]")!;
const named = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === name)!;

/** A keydown where focus is, as the browser sends one; false when the sheet took it. */
function key(k: string, shiftKey = false): boolean {
  let left = false;
  act(() => { left = document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: k, shiftKey, bubbles: true, cancelable: true })); });
  return left;
}

describe("a sheet holds the keyboard (6.90)", () => {
  it("a sheet with no control holds Tab and Shift+Tab on its heading (AC-5)", () => {
    draw(<p>Loading</p>);
    expect(document.activeElement).toBe(heading());
    for (const shift of [false, true]) {
      expect(key("Tab", shift), `shift ${shift}`).toBe(false);
      expect(document.activeElement).toBe(heading());
    }
  });

  it("Esc calls onClose once with no control, also when pressed twice, and focus goes back to the opener (AC-5)", () => {
    draw(<p>Loading</p>);
    key("Escape");
    key("Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => root.render(null));
    expect(document.activeElement).toBe(opener);
  });

  it("once a control appears, Tab is the browser's again, and stays in the sheet from the control (AC-5)", () => {
    draw(<p>Loading</p>);
    draw(<button type="button">Put it in</button>);
    expect(document.activeElement).toBe(heading());
    expect(key("Tab")).toBe(true);
    act(() => named("Put it in").focus());
    expect(key("Tab")).toBe(false);
    expect(document.activeElement).toBe(named("Put it in"));
  });

  it("a Tab in a menu drawn from the sheet, outside it on the page, is left alone (AC-5)", () => {
    const own = <button type="button">Put it in</button>;
    draw(<>{own}</>);
    // Opened after the sheet, as a real menu is: one already on the page would be made inert with the rest of it.
    draw(<>{own}{createPortal(<button type="button">In the menu</button>, document.body)}</>);
    act(() => named("In the menu").focus());
    for (const shift of [false, true]) {
      expect(key("Tab", shift), `shift ${shift}`).toBe(true);
      expect(document.activeElement).toBe(named("In the menu"));
    }
  });

  it("with a lone way back above the heading, Tab from the heading goes to it (AC-1)", () => {
    draw(<p>Loading</p>, <button type="button">Back to planning</button>);
    expect(document.activeElement).toBe(heading());
    // Shift+Tab from the heading reaches it as the browser does.
    expect(key("Tab", true)).toBe(true);
    expect(key("Tab")).toBe(false);
    expect(document.activeElement).toBe(named("Back to planning"));
    for (const shift of [false, true]) {
      expect(key("Tab", shift), `shift ${shift}`).toBe(false);
      expect(document.activeElement).toBe(named("Back to planning"));
    }
  });
});
