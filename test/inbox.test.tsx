// @vitest-environment happy-dom
// Task 1.4b on screen: the capture field saves with an empty kind and refuses a
// blank note under the field (AC-2); /inbox's Resolve leads into the add flow
// its kind names, an Unsure note asking which first (AC-1, AC-3); Add books and
// Add issues open with the note's text in Search, send the note with the first
// add only, and their undo sends it back (AC-3); the empty inbox is a --raise
// slate with one primary action, and every control has a name (AC-5). The
// writes, the list and the chip against the database are test/inbox.test.ts.
import { readFileSync } from "node:fs";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseCss } from "../scripts/lib/css-rules.mjs";
import AddBooks from "../src/components/AddBooks";
import AddIssues, { type AddContext } from "../src/components/AddIssues";
import Capture from "../src/components/Capture";
import { UndoProvider } from "../src/components/Undo";
import type { InboxNote } from "../src/db/shared-queries";
import type { SearchResult } from "../src/lib/issue-search";

const router = { push: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/auth", () => ({ requireUserId: async () => "test-user" }));

let notes: InboxNote[] = [];
let lastRun: string | null = "waid-ff";
vi.mock("@/db/comics-queries", () => ({ lastTouchedRun: async () => lastRun }));
vi.mock("@/db/shared-queries", () => ({
  unresolvedNotes: async () => notes,
  // Nothing parked, so the review isn't due and draws no row (task 5.15, TASK-111; test/inbox.test.ts has the row).
  parkedReview: async () => ({ cadence: "quarterly", reviewedOn: null, parked: 0, due: false }),
}));
vi.mock("@/db/plan-queries", () => ({
  // Nothing due to plan either, so no *Plan Q1 2027* row (task 5.34, TASK-212; test/plan-reminder.test.ts has the row).
  planReminder: async () => null,
  // No quarter has ended with books left, nothing is in hand to carry, so no *Close Q4 2026* row and no carry
  // (task 5.35, TASK-214; test/quarter-close-screens.test.ts has the row).
  quarterClose: async () => ({ quarter: "2026-Q4", into: "2027-Q1", due: false, decide: [], carried: [] }),
  endedQuarterInHand: async () => false,
}));
// No series waits for its one review, so no *Series you've started* row (task 5.37, TASK-218; test/inbox.test.ts has it).
vi.mock("@/db/follow-queries", () => ({ startedSeriesCount: async () => 0 }));
// No source calls a book otherwise, so no *Book names* row (task 5.56, TASK-290; test/calibre-page.test.tsx has the row).
vi.mock("@/db/collection-queries", () => ({ bookNameDifferences: async () => [] }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let fetchMock: ReturnType<typeof vi.fn>;
/** Every request the screen sent, as [url, method, body]. */
const sent = () => fetchMock.mock.calls.map(([url, init]) =>
  [url as string, (init?.method ?? "GET") as string, init?.body ? JSON.parse(init.body as string) : null] as const);

const DAY = 86_400_000;
const at = (daysAgo: number) => new Date(Date.now() - daysAgo * DAY);

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  notes = [];
  lastRun = "waid-ff";
  router.push.mockReset();
  router.refresh.mockReset();
  fetchMock = vi.fn(async (url: string) => {
    if (url === "/api/inbox") return Response.json({ ok: true, id: 1 });
    throw new Error(`unexpected fetch ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

const flush = () => act(async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
});
const field = () => container.querySelector<HTMLTextAreaElement>("#capture-text")!;
const kindButton = (name: string) => [...container.querySelectorAll<HTMLButtonElement>('[aria-label="Kind"] button')]
  .find((b) => b.textContent === name)!;
const buttonNamed = (name: string) => [...container.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === name)!;

async function type(el: HTMLTextAreaElement | HTMLInputElement, value: string) {
  await act(async () => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const submit = (form: Element) => act(async () => {
  form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
});

describe("the capture field (AC-2, AC-5)", () => {
  const render = () => act(() => root.render(<UndoProvider><Capture /></UndoProvider>));

  it("is named, and its kind control reads Books · Comics · Watch · Music · Unsure with Unsure chosen", () => {
    render();
    expect(field().getAttribute("aria-label")).toBe("Note");
    const kinds = [...container.querySelectorAll<HTMLButtonElement>('[role="group"][aria-label="Kind"] button')];
    expect(kinds.map((b) => b.textContent)).toEqual(["Books", "Comics", "Watch", "Music", "Unsure"]);
    expect(kinds.map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "false", "false", "false", "true"]);
    expect(kinds.every((b) => b.type === "button")).toBe(true);
  });

  it("refuses an empty or whitespace-only note with *Write something first* under the field, sending nothing", async () => {
    render();
    for (const text of ["", "   \n  "]) {
      await type(field(), text);
      await submit(container.querySelector("form.capture")!);
      const err = container.querySelector("#capture-err")!;
      expect(err.textContent).toContain("Write something first");
      expect(err.className).toBe("field-err");
      expect(field().getAttribute("aria-invalid")).toBe("true");
      expect(field().getAttribute("aria-describedby")).toBe("capture-err");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("saves with an empty kind (Unsure is null), then with a chosen one, and clears the field", async () => {
    render();
    await type(field(), "Waid FF");
    await submit(container.querySelector("form.capture")!);
    await flush();
    await type(field(), "Priest's Black Panther");
    await act(async () => kindButton("Comics").click());
    expect(kindButton("Comics").getAttribute("aria-pressed")).toBe("true");
    await submit(container.querySelector("form.capture")!);
    await flush();
    expect(sent()).toEqual([
      ["/api/inbox", "POST", { text: "Waid FF", kind: null }],
      ["/api/inbox", "POST", { text: "Priest's Black Panther", kind: "comics" }],
    ]);
    expect(field().value).toBe("");
    expect(kindButton("Unsure").getAttribute("aria-pressed")).toBe("true");
    expect(router.refresh).toHaveBeenCalledTimes(2);
  });

  const failedLine = () => container.querySelector(".capture-failed");
  const form = () => container.querySelector("form.capture")!;

  it("6.100: typing after a failed save takes its line away and keeps the text", async () => {
    fetchMock.mockImplementation(async () => new Response("{}", { status: 500 }));
    render();
    await type(field(), "Waid FF");
    await submit(form());
    await flush();
    expect(failedLine()!.textContent).toContain("Couldn't save it. Your note is still here.");
    expect(field().value).toBe("Waid FF");
    await type(field(), "Waid FF!");
    expect(failedLine()).toBeNull();
    expect(field().value).toBe("Waid FF!");
  });

  it("6.100: a save that fails after the box was cleared leaves one message", async () => {
    let answer!: (res: Response) => void;
    fetchMock.mockImplementation(() => new Promise<Response>((resolve) => { answer = resolve; }));
    render();
    await type(field(), "Waid FF");
    await submit(form());
    await type(field(), "");
    await act(async () => answer(new Response("{}", { status: 500 })));
    await flush();
    expect(failedLine()).not.toBeNull();
    await submit(form());
    expect(container.querySelector("#capture-err")!.textContent).toContain("Write something first");
    expect(failedLine()).toBeNull();
  });
});

describe("/inbox (AC-1, AC-3, AC-5)", () => {
  async function renderInbox() {
    const Inbox = (await import("../src/app/inbox/page")).default;
    const page = await Inbox();
    act(() => root.render(<UndoProvider>{page}</UndoProvider>));
  }
  const rowFor = (text: string) => [...container.querySelectorAll<HTMLElement>("li.note")]
    .find((li) => li.querySelector(".rt")!.textContent === text)!;

  it("empty: a --raise slate with one primary action, which focuses the field", async () => {
    await renderInbox();
    const slate = container.querySelector<HTMLElement>(".slate")!;
    expect(slate.querySelector("p")!.textContent).toBe("Your inbox is empty. Note a run or book above to review later.");
    const actions = slate.querySelectorAll("button, a");
    expect(actions).toHaveLength(1);
    expect(actions[0].className).toBe("btn");
    await act(async () => (actions[0] as HTMLButtonElement).click());
    expect(document.activeElement).toBe(field());
    const css = readFileSync("src/app/globals.css", "utf8");
    expect(css).toMatch(/\.slate\{background:var\(--raise\)/);
    expect(container.querySelector(".more")!.textContent).toBe("0");
  });

  it("each note's Resolve is a named link into the add flow its kind names, with the text and the note", async () => {
    notes = [
      { id: 3, raw_text: "Waid FF", kind: "comics", created_at: at(0) },
      { id: 2, raw_text: "that Abercrombie standalone", kind: "books", created_at: at(5) },
      { id: 1, raw_text: "Andor season 2", kind: "watch", created_at: at(9) },
    ];
    await renderInbox();
    expect([...container.querySelectorAll(".note .rt")].map((e) => e.textContent))
      .toEqual(["Waid FF", "that Abercrombie standalone", "Andor season 2"]);
    const resolve = (text: string) => rowFor(text).querySelector<HTMLAnchorElement>("a.btn")!;
    expect(resolve("Waid FF").getAttribute("href")).toBe("/comics/waid-ff/add?q=Waid+FF&note=3");
    expect(resolve("that Abercrombie standalone").getAttribute("href"))
      .toBe("/books/add?q=that+Abercrombie+standalone&note=2");
    expect(resolve("Andor season 2").getAttribute("href")).toBe("/watch/add?q=Andor+season+2&note=1");
    for (const n of notes) {
      const a = resolve(n.raw_text);
      expect(a.textContent).toBe("Resolve");
      expect(a.getAttribute("aria-label")).toBe(`Resolve: ${n.raw_text}`);
      expect(a.className).toBe("btn sec sm");
    }
    expect(rowFor("Waid FF").querySelector(".bdg")!.textContent).toBe("comics");
    expect(rowFor("Waid FF").querySelector("time")!.textContent).toBe("today");
    expect(rowFor("that Abercrombie standalone").querySelector("time")!.textContent).toBe("5 days ago");
    expect(rowFor("Andor season 2").querySelector("time")!.textContent).toBe("last week");
    expect(container.querySelector(".more")!.textContent).toBe("3");
  });

  it("an Unsure note's Resolve is a button that asks Books · Comics · Watch · Music first", async () => {
    notes = [{ id: 4, raw_text: "Immortal Iron Fist — Fraction? check", kind: null, created_at: at(1) }];
    await renderInbox();
    const row = rowFor("Immortal Iron Fist — Fraction? check");
    expect(row.querySelector(".bdg")!.textContent).toBe("unsure");
    const button = row.querySelector<HTMLButtonElement>("button.btn")!;
    expect(button.textContent).toBe("Resolve");
    expect(button.getAttribute("aria-label")).toBe("Resolve: Immortal Iron Fist — Fraction? check");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    await act(async () => button.click());
    expect(button.getAttribute("aria-expanded")).toBe("true");
    const q = new URLSearchParams({ q: "Immortal Iron Fist — Fraction? check", note: "4" }).toString();
    expect([...row.querySelectorAll<HTMLAnchorElement>(".resolve-pick a")].map((a) => [a.textContent, a.getAttribute("href")]))
      .toEqual([["Books", `/books/add?${q}`], ["Comics", `/comics/waid-ff/add?${q}`], ["Watch", `/watch/add?${q}`], ["Music", `/music/add?${q}`]]);
  });

  it("a comics note with no run to add to says so instead of leading nowhere", async () => {
    lastRun = null;
    notes = [{ id: 5, raw_text: "Waid FF", kind: "comics", created_at: at(0) }];
    await renderInbox();
    const button = rowFor("Waid FF").querySelector<HTMLButtonElement>("button.btn")!;
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(container.querySelector(`#${button.getAttribute("aria-describedby")}`)!.textContent).toBe("No run to add issues to yet");
  });

  it("an Unsure note with no run to add to holds Comics as a button with its reason", async () => {
    lastRun = null;
    notes = [{ id: 6, raw_text: "Iron Fist", kind: null, created_at: at(0) }];
    await renderInbox();
    const row = rowFor("Iron Fist");
    await act(async () => row.querySelector<HTMLButtonElement>("button.btn")!.click());
    expect([...row.querySelectorAll(".resolve-pick a")].map((a) => a.textContent)).toEqual(["Books", "Watch", "Music"]);
    const comics = row.querySelector<HTMLButtonElement>(".resolve-pick button")!;
    expect(comics.textContent).toBe("Comics");
    expect(comics.type).toBe("button");
    expect(comics.getAttribute("aria-disabled")).toBe("true");
    expect(container.querySelector(`[id="${comics.getAttribute("aria-describedby")}"]`)!.textContent)
      .toBe("No run to add issues to yet");
  });

  it("Resolve keeps a 24px floor", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    expect(css).toMatch(/\.row\.note \.btn\{[^}]*min-height:32px/);
    expect(css).toMatch(/\.resolve-pick \.chip\{[^}]*min-height:32px/);
  });

  it("6.100: the 44px rule names no single row", () => {
    const rules = parseCss(readFileSync("src/app/globals.css", "utf8"));
    const phone = rules.findIndex((r) => r.media.join(" ").includes("max-width:767px") && r.selectors.includes(".row.note .btn"));
    expect(phone, "a phone rule for .row.note .btn").toBeGreaterThan(-1);
    expect(rules[phone].decls["min-height"]).toBe("44px");
    expect(rules[phone].selectors).toContain(".resolve-pick .chip");
    // The phone rule ties with the base ones, so it has to come after them.
    for (const sel of [".row.note .btn", ".resolve-pick .chip", ".sk-btn"]) {
      const at = rules.findIndex((r) => r.media.length === 0 && r.selectors.includes(sel));
      expect(at, sel).toBeGreaterThan(-1);
      expect(phone, sel).toBeGreaterThan(at);
    }
    const named = rules.filter((r) => r.decls["min-height"] !== undefined && r.selectors.some((s) => s.includes(".row.note.")));
    expect(named.map((r) => r.selectors.join(", "))).toEqual([]);
  });
});

describe("Add books, opened from a books note (AC-3)", () => {
  const BLADE = {
    id: "the-blade-itself-joe-abercrombie", title: "The Blade Itself", author: "Joe Abercrombie", series: null,
    series_position: null, published_year: null, page_count: null, word_count: null, word_count_source: null,
    cover_url: null, hardcover_id: null, pending: true, status: null, shelves: 0,
  };
  const ADDED = {
    ok: true, destination: { kind: "someday" }, bookId: BLADE.id, title: BLADE.title, reused: true, status: "to_read",
    created: [], added: [BLADE.id],
  };

  beforeEach(() => {
    let posts = 0;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === "/api/books/search") {
        return Response.json({ query: "x", status: "ok", library: [BLADE], hardcover: [], wordsPerPage: 275 });
      }
      if (url === "/api/books" && init?.method === "POST") return Response.json({ ...ADDED, note: posts++ === 0 ? 5 : null });
      if (url === "/api/books" && init?.method === "DELETE") return Response.json({ ok: true });
      throw new Error(`unexpected fetch ${url}`);
    });
  });

  it("starts with the text in Search, searches nothing until asked, and resolves the note with the first add only", async () => {
    act(() => root.render(<UndoProvider><AddBooks initial={{ kind: "someday" }} query="the blade itself" note={5} /></UndoProvider>));
    expect(container.querySelector<HTMLInputElement>("#book-q")!.value).toBe("the blade itself");
    expect(fetchMock).not.toHaveBeenCalled();

    await submit(container.querySelector("form[role='search']")!);
    await flush();
    expect(sent()[0]).toEqual(["/api/books/search", "POST", { q: "the blade itself" }]);
    const add = () => container.querySelector<HTMLButtonElement>(".res-add")!;
    await act(async () => add().click());
    await flush();
    expect(sent().filter(([u, m]) => u === "/api/books" && m === "POST")[0][2])
      .toEqual({ item: { use: BLADE.id }, destination: { kind: "someday" }, note: 5 });
    expect(container.querySelector(".toast")?.textContent ?? document.body.textContent).toContain("inbox note resolved");

    // Its undo sends the note back with the book it was resolved into.
    await act(async () => buttonNamed("Undo").click());
    await flush();
    expect(sent().find(([u, m]) => u === "/api/books" && m === "DELETE")![2])
      .toEqual({ destination: { kind: "someday" }, created: [], added: [BLADE.id], note: { id: 5, bookId: BLADE.id } });
  });

  it("a second add from the same screen carries no note", async () => {
    act(() => root.render(<UndoProvider><AddBooks initial={{ kind: "someday" }} query="the blade itself" note={5} /></UndoProvider>));
    await submit(container.querySelector("form[role='search']")!);
    await flush();
    await act(async () => container.querySelector<HTMLButtonElement>(".res-add")!.click());
    await flush();
    await act(async () => byHand("Best Served Cold", "Joe Abercrombie"));
    await flush();
    const posts = sent().filter(([u, m]) => u === "/api/books" && m === "POST");
    expect(posts).toHaveLength(2);
    expect(posts[1][2]).not.toHaveProperty("note");
  });

  async function byHand(title: string, author: string) {
    await act(async () => [...container.querySelectorAll<HTMLButtonElement>(".seg button")].find((b) => b.textContent === "By hand")!.click());
    await type(container.querySelector<HTMLInputElement>("#hand-title")!, title);
    await type(container.querySelector<HTMLInputElement>("#hand-author")!, author);
    await submit(container.querySelector("form.byhand")!);
  }
});

// 6.111 (TASK-427): a refused *Undo* of a book typed *By hand* changes neither the fields nor the note.
describe("Add books' By hand, a refused Undo (6.111, AC-4)", () => {
  it("leaves the fields empty and the note spent; the next add's own Undo gives them back", async () => {
    let refuse = true;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(init.body as string) : null;
      if (url === "/api/books" && init?.method === "DELETE") {
        return refuse ? Response.json({ error: "gone" }, { status: 409 }) : Response.json({ ok: true });
      }
      return Response.json({
        ok: true, destination: { kind: "someday" }, bookId: "b", title: body.item.hand.title, reused: false, status: null,
        created: ["b"], added: ["b"], statused: [], note: body.note ?? null,
      });
    });
    act(() => root.render(<UndoProvider><AddBooks initial={{ kind: "someday" }} note={5} /></UndoProvider>));
    await act(async () => [...container.querySelectorAll<HTMLButtonElement>(".seg button")].find((b) => b.textContent === "By hand")!.click());
    const title = () => container.querySelector<HTMLInputElement>("#hand-title")!;
    const said = () => container.querySelector(".addb")!.previousElementSibling!.textContent;
    const byHand = async (name: string) => {
      await type(title(), name);
      await type(container.querySelector<HTMLInputElement>("#hand-author")!, "Joe Abercrombie");
      await submit(container.querySelector("form.byhand")!);
      await flush();
    };
    const undoNow = async () => {
      await act(async () => buttonNamed("Undo").click());
      await flush();
    };
    const posts = () => sent().filter(([u, m]) => u === "/api/books" && m === "POST").map(([, , b]) => b);

    await byHand("Red Country");
    await undoNow();
    expect(title().value).toBe("");
    expect(said()).toBe("");
    refuse = false;
    await byHand("Best Served Cold");
    expect(posts()[1]).not.toHaveProperty("note");
    await undoNow();
    expect(title().value).toBe("Best Served Cold");
    expect(said()).toBe("What you typed is back.");
  });
});

describe("Add issues, opened from a comics note (AC-3)", () => {
  const thor = (n: number) => `Thor (1966) #${n}`;
  const run = (): AddContext => ({
    run: { id: "thor", title: "Simonson — Thor" },
    placements: [{ id: 1001, sequence: 1, label: thor(337), removed: false }],
  });
  const metron = (n: number): SearchResult => ({
    key: thor(n).toLowerCase(), label: thor(n), issueId: null, metronId: 14000 + n, coverDate: null, coverUrl: null,
    runs: 0, runTitles: [], inThisRun: false, unparseable: false, idTaken: false,
  });

  beforeEach(() => {
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(init.body as string) : null;
      if (url === "/api/metron/search") {
        return Response.json({ query: body.q, status: "ok", catalog: [], metron: [metron(338), metron(339)] });
      }
      if (body?.dryRun) return Response.json({ matches: [], taken: [] });
      if (init?.method === "DELETE") return Response.json({ ok: true, context: run() });
      // The server resolves the note it is sent, and says so.
      return Response.json({
        ok: true, after: 1, created: [5001], restored: [], skipped: [], revived: [],
        note: body.note ?? null, context: run(),
      });
    });
    window.history.replaceState(null, "", "/comics/thor/add");
  });

  it("starts with the text in Search, resolves the note with the first insert, and the undo reopens it", async () => {
    act(() => root.render(
      <UndoProvider><AddIssues initial={run()} knownSeries={[{ title: "Thor", years: [1966] }]} runs={[]} query="thor 338" note={3} /></UndoProvider>));
    expect(container.querySelector<HTMLInputElement>("#issue-q")!.value).toBe("thor 338");
    expect(fetchMock).not.toHaveBeenCalled();

    await submit(container.querySelector("form[role='search']")!);
    await flush();
    const confirm = () => [...container.querySelectorAll<HTMLButtonElement>(".add-buttons button")].at(-1)!;
    await act(async () => container.querySelector<HTMLButtonElement>(`[aria-label="Add ${thor(338)}"]`)!.click());
    await act(async () => confirm().click());
    await flush();
    const inserts = () => sent().filter(([u, m, b]) => u === "/api/runs/thor/issues" && m === "POST" && !b?.dryRun);
    expect(inserts()[0][2]).toEqual({ labels: [thor(338)], after: null, metronIds: [14338], note: 3 });

    await act(async () => buttonNamed("Undo").click());
    await flush();
    expect(sent().find(([, m]) => m === "DELETE")![2])
      .toEqual({ after: 1, created: [5001], restored: [], revived: [], note: 3 });

    // The undo gave #338 back, chosen, and the note with it (task 6.111): the next insert resolves it again.
    expect(container.querySelector(`[aria-label="Add ${thor(338)}"]`)!.getAttribute("aria-pressed")).toBe("true");
    await act(async () => confirm().click());
    await flush();
    expect(inserts()).toHaveLength(2);
    expect(inserts()[1][2]).toEqual(inserts()[0][2]);
  });

  // 6.111 (TASK-427): a refused *Undo* changes nothing (AC-4), and an add still out can't lose a note given back.
  const chooseAndAdd = async (n: number) => {
    await act(async () => container.querySelector<HTMLButtonElement>(`[aria-label="Add ${thor(n)}"]`)!.click());
    await act(async () => [...container.querySelectorAll<HTMLButtonElement>(".add-buttons button")].at(-1)!.click());
    await flush();
  };
  const screen = async () => {
    act(() => root.render(
      <UndoProvider><AddIssues initial={run()} knownSeries={[{ title: "Thor", years: [1966] }]} runs={[]} query="thor 338" note={3} /></UndoProvider>));
    await submit(container.querySelector("form[role='search']")!);
    await flush();
  };
  const inserted = () => sent().filter(([u, m, b]) => u === "/api/runs/thor/issues" && m === "POST" && !b?.dryRun)
    .map(([, , b]) => b);
  const undoNow = async () => {
    await act(async () => buttonNamed("Undo").click());
    await flush();
  };

  it("a refused Undo changes neither the form nor the note; the next add's own Undo gives its form back (AC-4)", async () => {
    await screen();
    await chooseAndAdd(338);
    const answer = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementationOnce(async () => Response.json({ error: "gone" }, { status: 409 }));
    await undoNow();
    const said = () => container.querySelector('.seg + p.sr-only[role="status"]')!.textContent;
    expect(container.querySelector('.res-add[aria-pressed="true"]')).toBeNull();
    expect(said()).toBe("");
    fetchMock.mockImplementation(answer);
    await chooseAndAdd(339);
    expect(inserted()[1]).not.toHaveProperty("note");
    await undoNow();
    expect(container.querySelector(`[aria-label="Add ${thor(339)}"]`)!.getAttribute("aria-pressed")).toBe("true");
    expect(said()).toBe("Your selected issue is back.");
  });

  it("an issue chosen on Search before Undo stays, alone, and the note still comes back (AC-3)", async () => {
    await screen();
    await chooseAndAdd(338);
    await act(async () => container.querySelector<HTMLButtonElement>(`[aria-label="Add ${thor(339)}"]`)!.click());
    await undoNow();
    expect(container.querySelector(`[aria-label="Add ${thor(338)}"]`)!.getAttribute("aria-pressed")).not.toBe("true");
    await act(async () => [...container.querySelectorAll<HTMLButtonElement>(".add-buttons button")].at(-1)!.click());
    await flush();
    expect(inserted()[1]).toMatchObject({ labels: [thor(339)], note: 3 });
  });

  it("an add still out when Undo is pressed can't drop the note Undo gave back", async () => {
    await screen();
    await chooseAndAdd(338);
    const answer = fetchMock.getMockImplementation()!;
    let release!: () => void;
    const held = new Promise<void>((r) => { release = r; });
    fetchMock.mockImplementationOnce(async (url: string, init?: RequestInit) => {
      await held;
      return answer(url, init);
    });
    await chooseAndAdd(339);
    await undoNow();
    await act(async () => release());
    await flush();
    // The second add has cleared what was chosen; this one carries the note.
    await chooseAndAdd(338);
    expect(inserted()).toHaveLength(3);
    expect(inserted()[2].note).toBe(3);
  });
});
