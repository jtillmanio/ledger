// @vitest-environment happy-dom
// Task 6.59 (TASK-348): what a row of the parked review does when a save fails, a book's or a title's: it stays open,
// says why, and can be pressed again. Folding, leaving and focus are in test/e2e/parked-review.spec.ts.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import { UndoProvider } from "../src/components/Undo";
import { useParkedRow } from "../src/components/useParkedRow";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let write: () => Promise<string | null>;
let writes: number;

function Row() {
  const { state, busy, problem, save } = useParkedRow("Dune");
  return <button type="button" data-state={state} data-busy={busy} onClick={() => void save(() => { writes++; return write(); })}>{problem}</button>;
}
const button = () => container.querySelector("button")!;
const press = () => act(async () => button().click());

beforeEach(() => {
  writes = 0;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<UndoProvider><Row /></UndoProvider>));
});
afterEach(() => { act(() => root.unmount()); container.remove(); });

it("says the reason a save gives, stays open, and clears it on the next press", async () => {
  write = async () => "Not saved: it changed elsewhere.";
  await press();
  expect(button().textContent).toBe("Not saved: it changed elsewhere.");
  expect(button().dataset).toMatchObject({ state: "open", busy: "false" });
  write = async () => null;
  await press();
  expect(button().textContent).toBe("");
  expect(writes).toBe(2);
});

it("a dropped connection says it couldn't save", async () => {
  write = async () => { throw new TypeError("Failed to fetch"); };
  await press();
  expect(button().textContent).toBe("Couldn't save that.");
  expect(button().dataset).toMatchObject({ state: "open", busy: "false" });
});

it("saves one thing at a time", async () => {
  let done!: (v: null) => void;
  write = () => new Promise((resolve) => { done = resolve; });
  await press();
  expect(button().dataset.busy).toBe("true");
  await press();
  expect(writes).toBe(1);
  await act(async () => done(null));
  expect(button().dataset.busy).toBe("false");
});
