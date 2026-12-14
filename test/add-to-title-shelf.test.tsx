// @vitest-environment happy-dom
// Task 8.6 (TASK-202): the watch list's *Add these N to a shelf…* reads right whatever the filter leaves
// shown. One title is *Add this one to a shelf…* and its sheet says the title *joins*, never *Add these 1*.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AddToTitleShelf from "../src/components/AddToTitleShelf";
import { UndoProvider } from "../src/components/Undo";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ shelves: [] }), { status: 200 })));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function render(ids: string[]) {
  act(() => root.render(<UndoProvider><AddToTitleShelf titleIds={ids} /></UndoProvider>));
  return container.querySelector("button.add-these") as HTMLButtonElement;
}

async function waitFor<T>(find: () => T | null | undefined): Promise<T> {
  for (let i = 0; i < 50; i++) {
    const found = find();
    if (found) return found;
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  }
  throw new Error("never appeared");
}

describe("Add these N to a shelf… (task 8.6)", () => {
  it("names a count of three or more as *these N*", () => {
    expect(render(["movie-1", "movie-2", "tv-3"]).textContent).toBe("Add these 3 to a shelf…");
  });

  it("names one title shown as *this one*, and its sheet says it joins", async () => {
    const button = render(["movie-1"]);
    expect(button.textContent).toBe("Add this one to a shelf…");
    act(() => button.click());
    const cap = await waitFor(() => Array.from(document.querySelectorAll("p"))
      .find((p) => p.textContent?.startsWith("The 1 title shown")));
    expect(cap.textContent).toContain("The 1 title shown joins the end of the shelf you pick");
    expect(document.body.textContent).not.toContain("Add these 1");
  });
});
