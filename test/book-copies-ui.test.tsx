// @vitest-environment happy-dom
// Task 5.53, part 3 of 4 (TASK-280, D-249): a book's copies on its sheet and in the Library row's `⋯`, as
// design/mockups.html draws them (`bookdetail`, `blist`; TASK-278). *Add a copy*, *Rename* and *Remove this copy*
// each send one request to /api/books/owned and an Undo that sends back the change it answered (AC-2); a name
// another copy has is refused under its field, the text kept and no copy added (AC-3); a format with several
// copies opens the sheet from the row's menu and writes nothing, one copy keeps its toggle (AC-4). The route is
// test/book-copies.test.ts; focus, sizes and the real sheet are test/e2e/book-detail.spec.ts and library-owned.spec.ts.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OwnedBookCopy } from "../src/db/book-detail-queries";

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/books/list" }));

const { default: BookCopies } = await import("../src/components/BookCopies");
const { default: BookRowMenu } = await import("../src/components/BookRowMenu");
const { UndoProvider } = await import("../src/components/Undo");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TITLE = "The Sorcerer's Stone";
const DALE: OwnedBookCopy = { id: 1, format: "audio", name: "Jim Dale" };
const PLAIN: OwnedBookCopy = { id: 2, format: "audio", name: null };
const PAPER: OwnedBookCopy = { id: 3, format: "physical", name: null };
const whole = (c: OwnedBookCopy) => ({ ...c, bookId: "hp1" });

type Sent = { method: string; body: Record<string, unknown> };
let sent: Sent[];
/** What the route answers, in order; a status and a body each. */
let answers: [number, unknown][];
let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  sent = [];
  answers = [];
  vi.clearAllMocks();
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    expect(url).toBe("/api/books/owned");
    sent.push({ method: init.method!, body: JSON.parse(String(init.body)) });
    const [status, body] = answers.shift() ?? [500, {}];
    return new Response(JSON.stringify(body), { status });
  }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  window.location.hash = "";
  vi.unstubAllGlobals();
});

const draw = (copies: OwnedBookCopy[]) =>
  act(async () => root.render(<UndoProvider><BookCopies bookId="hp1" title={TITLE} copies={copies} /></UndoProvider>));

const text = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const buttons = () => [...host.querySelectorAll<HTMLButtonElement>("button")];
/** A button by its name: its `aria-label`, else its text. */
const button = (name: string) => buttons().find((b) => (b.getAttribute("aria-label") ?? text(b)) === name);
const press = async (name: string) => {
  const b = button(name);
  if (!b) throw new Error(`no button ${name}: ${buttons().map((x) => x.getAttribute("aria-label") ?? text(x)).join(" | ")}`);
  await act(async () => b.click());
};
const field = () => host.querySelector<HTMLInputElement>('input:not([type="radio"])');
const type = (value: string) => act(async () => {
  const el = field()!;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
});
/** The list as drawn: each format with its copies' names. */
const listed = () => [...host.querySelectorAll("ul")].map((ul) => [ul.getAttribute("aria-label"), ...[...ul.querySelectorAll(".copy-name")].map(text)]);
const toast = () => text(host.querySelector(".toast-label"));

describe("what the sheet draws", () => {
  it("one unnamed copy of each format keeps the two toggles, with one button to the list", async () => {
    await draw([PAPER, PLAIN]);
    expect(button("I own it on paper")?.getAttribute("aria-pressed")).toBe("true");
    expect(button("I own the audiobook")?.getAttribute("aria-pressed")).toBe("true");
    expect(listed()).toEqual([]);

    await press("Name or add a copy");
    expect(listed()).toEqual([["Paper", "No name"], ["Audiobook", "No name"]]);
    for (const name of ["More for the paper copy", "More for the audiobook", "Add a copy"]) expect(button(name), name).toBeDefined();
    expect(button("I own the audiobook"), "the list takes the toggles' place").toBeUndefined();
    expect(sent).toEqual([]);
  });

  it("a book you own no copy of offers Add a copy, and Cancel brings the toggles back", async () => {
    await draw([]);
    expect(button("Name or add a copy")).toBeUndefined();
    await press("Add a copy");
    expect(field()).not.toBeNull();
    await press("Cancel");
    expect(button("I own it on paper")?.getAttribute("aria-pressed")).toBe("false");
    expect(document.activeElement).toBe(button("Add a copy"));
  });

  it.each([["a named copy", [DALE]], ["two of one format", [DALE, PLAIN]]])("lists them straight away with %s", async (_what, copies) => {
    await draw(copies);
    expect(listed()).toEqual([["Audiobook", ...copies.map((c) => c.name ?? "No name")]]);
    expect(button("I own the audiobook")).toBeUndefined();
  });

  it("takes focus when the Library's menu opened the sheet at its copies, and not otherwise", async () => {
    await draw([DALE, PLAIN]);
    expect(host.querySelector("#copies")!.contains(document.activeElement)).toBe(false);
    act(() => root.unmount());
    root = createRoot(host);
    window.location.hash = "#copies";
    await draw([DALE, PLAIN]);
    expect(document.activeElement).toBe(host.querySelector("#copies"));
    expect(document.activeElement?.getAttribute("aria-label")).toBe(`Your copies of ${TITLE}`);
  });
});

describe("adding a copy (AC-2)", () => {
  it("Full cast beside one unnamed audiobook lists two, and Undo leaves one", async () => {
    await draw([PLAIN]);
    await press("Name or add a copy");
    await press("Add a copy");
    expect(document.activeElement).toBe(field());
    expect(host.querySelector<HTMLInputElement>('input[type="radio"]:checked')!.value, "the format you own").toBe("audio");
    await type("  Full cast ");
    const change = { kind: "add", copy: { id: 9, bookId: "hp1", format: "audio", name: "Full cast" } };
    answers = [[200, { ok: true, change }], [200, { ok: true }]];
    await press("Save");
    expect(sent).toEqual([{ method: "POST", body: { bookId: "hp1", format: "audio", name: "Full cast" } }]);
    expect(listed()).toEqual([["Audiobook", "No name", "Full cast"]]);
    expect(toast()).toBe("Added Full cast");
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(field(), "the form closes").toBeNull();
    expect(document.activeElement).toBe(button("Add a copy"));

    await press("Undo");
    expect(sent[1]).toEqual({ method: "PATCH", body: { undo: change } });
    expect(listed()).toEqual([["Audiobook", "No name"]]);
    expect(router.refresh).toHaveBeenCalledTimes(2);
  });

  it("can be the other format, with no name", async () => {
    await draw([DALE]);
    await press("Add a copy");
    await act(async () => host.querySelector<HTMLInputElement>('input[value="physical"]')!.click());
    answers = [[200, { ok: true, change: { kind: "add", copy: whole(PAPER) } }]];
    await press("Save");
    expect(sent[0].body).toEqual({ bookId: "hp1", format: "physical", name: null });
    expect(listed()).toEqual([["Paper", "No name"], ["Audiobook", "Jim Dale"]]);
    expect(toast()).toBe("Added the paper copy");
  });
});

describe("a name another copy has (AC-3)", () => {
  const WHY = "You already have an audiobook called Jim Dale.";

  it("says so beneath the field, keeps the text and the list, and Save waits for another name", async () => {
    await draw([DALE]);
    await press("Add a copy");
    await type("jim dale");
    answers = [[409, { error: WHY, name: "Jim Dale" }]];
    await press("Save");
    const why = host.querySelector('[role="alert"]')!;
    expect(text(why)).toBe(`× ${WHY}`);
    expect(field()!.getAttribute("aria-describedby")).toBe(why.id);
    expect(field()!.value).toBe("jim dale");
    expect(document.activeElement).toBe(field());
    expect(listed()).toEqual([["Audiobook", "Jim Dale"]]);
    expect(host.querySelector(".toast")).toBeNull();

    // Pressed again as it stands, nothing is sent; another name clears the refusal.
    expect(button("Save")!.getAttribute("aria-disabled")).toBe("true");
    await press("Save");
    expect(sent).toHaveLength(1);
    await type("Full cast");
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(button("Save")!.hasAttribute("aria-disabled")).toBe(false);
  });

  it("refuses a rename the same way, the copy keeping its name", async () => {
    await draw([DALE, { id: 9, format: "audio", name: "Full cast" }]);
    await press("More for Full cast");
    await press("Rename");
    await type("JIM DALE");
    answers = [[409, { error: WHY, name: "Jim Dale" }]];
    await press("Save");
    expect(text(host.querySelector('[role="alert"]'))).toBe(`× ${WHY}`);
    await press("Cancel");
    expect(listed()).toEqual([["Audiobook", "Jim Dale", "Full cast"]]);
  });

  it("a connection that drops keeps the text and offers Retry", async () => {
    await draw([DALE]);
    await press("Add a copy");
    await type("Full cast");
    await press("Save");
    expect(text(host.querySelector('[role="alert"]'))).toBe("× The copy didn't save. Check your connection and try again.");
    expect(field()!.value).toBe("Full cast");
    answers = [[200, { ok: true, change: { kind: "add", copy: { id: 9, bookId: "hp1", format: "audio", name: "Full cast" } } }]];
    await press("Retry");
    expect(listed()).toEqual([["Audiobook", "Jim Dale", "Full cast"]]);
  });
});

describe("renaming and removing a copy (AC-1)", () => {
  it("renames in place, and Undo puts the old name back", async () => {
    await draw([DALE]);
    await press("More for Jim Dale");
    await press("Rename");
    expect(field()!.getAttribute("aria-label")).toBe("Name of Jim Dale");
    expect(field()!.value).toBe("Jim Dale");
    await type("Stephen Fry");
    const change = { kind: "rename", copyId: 1, prior: "Jim Dale", name: "Stephen Fry" };
    answers = [[200, { ok: true, change }], [200, { ok: true }]];
    await press("Save");
    expect(sent[0]).toEqual({ method: "PATCH", body: { copyId: 1, name: "Stephen Fry" } });
    expect(listed()).toEqual([["Audiobook", "Stephen Fry"]]);
    expect(toast()).toBe("Renamed to Stephen Fry");
    expect(document.activeElement).toBe(button("More for Stephen Fry"));
    await press("Undo");
    expect(sent[1].body).toEqual({ undo: change });
    expect(listed()).toEqual([["Audiobook", "Jim Dale"]]);
  });

  it("an emptied name is taken off, and the same name writes nothing", async () => {
    await draw([DALE]);
    await press("More for Jim Dale");
    await press("Rename");
    await press("Save");
    expect(sent).toEqual([]);
    expect(document.activeElement).toBe(button("More for Jim Dale"));
    await press("More for Jim Dale");
    await press("Rename");
    await type("");
    answers = [[200, { ok: true, change: { kind: "rename", copyId: 1, prior: "Jim Dale", name: null } }]];
    await press("Save");
    expect(sent[0].body).toEqual({ copyId: 1, name: null });
    expect(toast()).toBe("Took the name off Jim Dale");
    expect(listed(), "the list stays, though nothing in it has a name").toEqual([["Audiobook", "No name"]]);
  });

  it("Esc closes the rename alone, writing nothing, with focus back on the copy's control", async () => {
    const above = vi.fn();
    await act(async () => root.render(
      <UndoProvider><div onKeyDown={above}><BookCopies bookId="hp1" title={TITLE} copies={[DALE]} /></div></UndoProvider>));
    await press("More for Jim Dale");
    await press("Rename");
    above.mockClear();
    await type("Someone else");
    await act(async () => field()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
    expect(above, "the sheet above never hears it").not.toHaveBeenCalled();
    expect(listed()).toEqual([["Audiobook", "Jim Dale"]]);
    expect(document.activeElement).toBe(button("More for Jim Dale"));
    expect(sent).toEqual([]);
  });

  it("removes a copy, and Undo sends the change back, reads and all, to its place in the list", async () => {
    await draw([DALE, { id: 9, format: "audio", name: "Full cast" }]);
    await press("More for Jim Dale");
    await press("Remove this copy");
    expect(sent, "answered 500: nothing removed").toHaveLength(1);
    expect(listed()).toEqual([["Audiobook", "Jim Dale", "Full cast"]]);
    expect(toast()).toBe("Couldn't remove Jim Dale.");

    const change = { kind: "remove", copy: whole(DALE), reads: [4] };
    answers = [[200, { ok: true, change }], [200, { ok: true }]];
    await press("Retry");
    expect(sent[1]).toEqual({ method: "PATCH", body: { copyId: 1, remove: true } });
    expect(listed()).toEqual([["Audiobook", "Full cast"]]);
    expect(toast()).toBe("Removed Jim Dale");
    expect(document.activeElement).toBe(button("Add a copy"));
    await press("Undo");
    expect(sent[2].body).toEqual({ undo: change });
    expect(listed()).toEqual([["Audiobook", "Jim Dale", "Full cast"]]);
  });

  it("removing the last one brings the toggles back, neither pressed", async () => {
    await draw([DALE]);
    await press("More for Jim Dale");
    answers = [[200, { ok: true, change: { kind: "remove", copy: whole(DALE), reads: [] } }]];
    await press("Remove this copy");
    expect(listed()).toEqual([]);
    expect(button("I own the audiobook")?.getAttribute("aria-pressed")).toBe("false");
    expect(document.activeElement).toBe(button("Add a copy"));

    // The copy a toggle then adds leaves the toggles there: the list would take the pressed one's place, and its focus.
    const toggle = button("I own the audiobook")!;
    toggle.focus();
    answers = [[200, { ok: true, prior: false, change: { kind: "add", copy: whole(PLAIN) } }]];
    await press("I own the audiobook");
    await draw([PLAIN]);
    expect(listed()).toEqual([]);
    expect(button("I own the audiobook")).toBe(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(toggle);
  });

  it("removing a copy leaves Add a copy's form open with what was typed, and focus in it", async () => {
    await draw([DALE, PLAIN]);
    await press("Add a copy");
    await type("Full cast");
    await press("More for Jim Dale");
    answers = [[200, { ok: true, change: { kind: "remove", copy: whole(DALE), reads: [] } }]];
    await press("Remove this copy");
    expect(listed()).toEqual([["Audiobook", "No name"]]);
    expect(field()?.value).toBe("Full cast");
    expect(document.activeElement).toBe(field());
  });

  it("undoing an add while its copy is being renamed closes the rename and brings the toggles back", async () => {
    await draw([]);
    await press("Add a copy");
    await type("Full cast");
    answers = [[200, { ok: true, change: { kind: "add", copy: { id: 9, bookId: "hp1", format: "audio", name: "Full cast" } } }], [200, { ok: true }]];
    await press("Save");
    await press("More for Full cast");
    await press("Rename");
    await press("Undo");
    expect(field()).toBeNull();
    expect(button("I own the audiobook")?.getAttribute("aria-pressed")).toBe("false");
  });

  it("Esc and Cancel wait for a save on its way, so a failure is still said under the field", async () => {
    await draw([DALE]);
    await press("Add a copy");
    await type("Full cast");
    let answer!: (r: Response) => void;
    vi.mocked(fetch).mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
    await press("Save");
    await press("Cancel");
    await act(async () => field()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
    expect(field()?.value).toBe("Full cast");
    await act(async () => answer(new Response("{}", { status: 500 })));
    expect(text(host.querySelector('[role="alert"]'))).toContain("The copy didn't save.");
    await press("Cancel");
    expect(field()).toBeNull();
  });
});

describe("the Library row's menu (AC-4)", () => {
  const row = (owned: ("physical" | "audio")[], copies?: { physical: number; audio: number }) =>
    act(async () => root.render(<UndoProvider><BookRowMenu bookId="hp1" owned={owned} copies={copies} /></UndoProvider>));
  const items = () => [...host.querySelectorAll('[role="menuitem"]')].map(text);

  it("with two audiobook copies opens the sheet at its copies and writes nothing; paper keeps its toggle", async () => {
    await row(["physical", "audio"], { physical: 1, audio: 2 });
    await press("More for this book");
    expect(items().slice(-2)).toEqual(["I don't own it on paper", "Audiobook copies (2)…"]);
    await press("Audiobook copies (2)…");
    expect(router.push).toHaveBeenCalledExactlyOnceWith("/book/hp1#copies", { scroll: false });
    expect(sent).toEqual([]);
  });

  it("names the paper copies the same way", async () => {
    await row(["physical"], { physical: 3, audio: 0 });
    await press("More for this book");
    expect(items().slice(-2)).toEqual(["Paper copies (3)…", "I own the audiobook"]);
  });

  it("with one copy the toggle drops it, and Undo sends back the change when the copy had a name", async () => {
    await row(["audio"]);
    await press("More for this book");
    const change = { kind: "remove", copy: whole(DALE), reads: [] };
    answers = [[200, { ok: true, prior: true, change }], [200, { ok: true }]];
    await press("I don't own the audiobook");
    expect(sent[0]).toEqual({ method: "POST", body: { bookId: "hp1", format: "audio", owned: false } });
    await press("Undo");
    expect(sent[1]).toEqual({ method: "PATCH", body: { undo: change } });
    expect(router.push).not.toHaveBeenCalled();
  });

  it("an unnamed copy dropped comes back by the toggle's own write", async () => {
    await row(["audio"]);
    await press("More for this book");
    answers = [[200, { ok: true, prior: true }], [200, { ok: true, prior: false }]];
    await press("I don't own the audiobook");
    await press("Undo");
    expect(sent[1]).toEqual({ method: "POST", body: { bookId: "hp1", format: "audio", owned: true } });
  });

  it("owning it undoes that copy alone, not whatever is there by then", async () => {
    await row([]);
    await press("More for this book");
    const change = { kind: "add", copy: whole(PLAIN) };
    answers = [[200, { ok: true, prior: false, change }], [200, { ok: true }]];
    await press("I own the audiobook");
    await press("Undo");
    expect(sent[1]).toEqual({ method: "PATCH", body: { undo: change } });
  });

  it("a second copy added elsewhere is refused in the route's words, with no Retry", async () => {
    await row(["audio"]);
    await press("More for this book");
    answers = [[409, { error: "This book has 2 audiobook copies. Remove the one you mean." }]];
    await press("I don't own the audiobook");
    expect(toast()).toBe("This book has 2 audiobook copies. Remove the one you mean.");
    expect(button("Retry")).toBeUndefined();
    expect(router.refresh).toHaveBeenCalled();
  });
});
