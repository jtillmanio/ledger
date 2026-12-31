// @vitest-environment happy-dom
// 6.106 (TASK-418, AC-5): the helper that hands the keyboard's place on when a row's button leaves with its row.
// happy-dom treats `:focus-visible` as `:focus`, so what a mouse press does is the browser specs' (AC-4).
import { act, StrictMode, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { comesBack, HandOn, HandOnButton, places, type HandOnTo } from "../src/components/HandOn";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ROW: HandOnTo = { kind: "row", rest: ["h1"] };

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  // The last press was a key's, unless a test says otherwise: the helper remembers it between tests.
  document.dispatchEvent(new KeyboardEvent("keydown"));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

/** Draws it, and lets the focus the helper moves after a commit land. */
const draw = (node: ReactNode) => act(async () => { root.render(node); });

const list = (ids: string[], extra?: ReactNode) => (
  <main>
    <h1 tabIndex={-1}>Rows</h1>
    <button type="button" id="elsewhere">Elsewhere</button>
    <ul>
      {ids.map((id) => (
        <li key={id}><HandOnButton focusId={`row:${id}`} to={ROW} id={id}>{id}</HandOnButton></li>
      ))}
    </ul>
    {extra}
  </main>
);

const el = (selector: string) => host.querySelector<HTMLElement>(selector)!;
const focused = () => (document.activeElement === document.body ? null : document.activeElement?.textContent);

describe("places (AC-5)", () => {
  const peers = () => ["a", "b", "c"].map((id) => {
    const p = document.createElement("p");
    p.id = id;
    host.append(p);
    return p;
  });

  it("offers the next row first, then the ones after it, then those before, nearest first", () => {
    const [a, b, c] = peers();
    expect(places([a, b, c], a).map((p) => p.id)).toEqual(["b", "c"]);
    expect(places([a, b, c], b).map((p) => p.id)).toEqual(["c", "a"]);
  });

  it("offers the row before for the last one, and nothing for the only one", () => {
    const [a, b, c] = peers();
    expect(places([a, b, c], c).map((p) => p.id)).toEqual(["b", "a"]);
    expect(places([a], a)).toEqual([]);
  });
});

describe("a row's button that leaves with its row (AC-1, AC-5)", () => {
  it("hands focus to the next row's button", async () => {
    await draw(list(["a", "b", "c"]));
    el("#b").focus();
    await draw(list(["a", "c"]));
    expect(focused()).toBe("c");
  });

  it("hands it to the row before when it was the last", async () => {
    await draw(list(["a", "b", "c"]));
    el("#c").focus();
    await draw(list(["a", "b"]));
    expect(focused()).toBe("b");
  });

  it("skips a row that left at the same time", async () => {
    await draw(list(["a", "b", "c"]));
    el("#a").focus();
    await draw(list(["c"]));
    expect(focused()).toBe("c");
  });

  it("goes to the heading when no row is left", async () => {
    await draw(list(["a"]));
    el("#a").focus();
    await draw(list([]));
    expect(focused()).toBe("Rows");
  });

  it("moves nothing when the row that left didn't hold focus", async () => {
    await draw(list(["a", "b"]));
    el("#elsewhere").focus();
    await draw(list(["a"]));
    expect(focused()).toBe("Elsewhere");
  });

  it("moves nothing after a mouse or finger press, though the button still shows the keyboard's ring (AC-4)", async () => {
    await draw(list(["a", "b"]));
    el("#a").focus();
    el("#a").dispatchEvent(new Event("pointerdown", { bubbles: true }));
    await draw(list(["b"]));
    expect(focused()).toBeNull();
  });

  it("works round a control that keeps its own ref, focusing the button inside", async () => {
    const menus = (ids: string[]) => (
      <main>
        <h1 tabIndex={-1}>Rows</h1>
        {ids.map((id) => (
          <HandOn key={id} focusId={`menu:${id}`} to={{ kind: "menu", rest: ["h1"] }}>
            <button type="button" id={id}>{id}</button>
          </HandOn>
        ))}
      </main>
    );
    await draw(menus(["a", "b"]));
    el("#a").focus();
    await draw(menus(["b"]));
    expect(focused()).toBe("b");
  });

  it("moves nothing on mounting under StrictMode, and still hands on", async () => {
    await draw(<button type="button" id="outside">Outside</button>);
    await draw(<StrictMode>{list(["a", "b"])}</StrictMode>);
    expect(focused()).toBeNull();
    el("#a").focus();
    await draw(<StrictMode>{list(["b"])}</StrictMode>);
    expect(focused()).toBe("b");
  });
});

describe("Undo puts focus on the row that came back (AC-1)", () => {
  it("focuses the row drawn again", async () => {
    await draw(list(["a", "b"]));
    el("#a").focus();
    await draw(list(["b"]));
    comesBack("row:a");
    await draw(list(["a", "b"]));
    expect(focused()).toBe("a");
  });

  it("leaves focus where you moved it while the page was read again", async () => {
    await draw(list(["a", "b"]));
    el("#a").focus();
    await draw(list(["b"]));
    comesBack("row:a");
    el("#elsewhere").focus();
    await draw(list(["a", "b"]));
    expect(focused()).toBe("Elsewhere");
  });

  it("still returns to it when Undo ran before the row had gone", async () => {
    await draw(list(["a", "b", "c"]));
    el("#b").focus();
    comesBack("row:b");
    await draw(list(["a", "c"]));
    expect(focused()).toBe("c");
    await draw(list(["a", "b", "c"]));
    expect(focused()).toBe("b");
  });

  it("takes focus with nothing focused after a key press, and not after a mouse or finger press", async () => {
    await draw(list(["b"]));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    comesBack("row:a");
    await draw(list(["a", "b"]));
    expect(focused()).toBe("a");

    (document.activeElement as HTMLElement).blur();
    await draw(list(["b"]));
    document.dispatchEvent(new Event("pointerdown"));
    comesBack("row:a");
    await draw(list(["a", "b"]));
    expect(focused()).toBeNull();
  });

  it("lapses after 5 seconds: a row that comes later takes nothing", async () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    await draw(list(["b"]));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    comesBack("row:a");
    now.mockReturnValue(1_005_001);
    await draw(list(["a", "b"]));
    expect(focused()).toBeNull();
  });
});

describe("a held Enter (6.106)", () => {
  const press = (key: string, repeat: boolean) => {
    const event = new KeyboardEvent("keydown", { key, repeat, bubbles: true, cancelable: true });
    el("#a").dispatchEvent(event);
    return event.defaultPrevented;
  };

  it("is stopped from acting again; the first press and a repeated arrow are not", async () => {
    await draw(list(["a"]));
    expect(press("Enter", true)).toBe(true);
    expect(press("Enter", false)).toBe(false);
    expect(press("ArrowDown", true)).toBe(false);
  });
});
