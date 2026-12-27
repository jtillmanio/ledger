// @vitest-environment happy-dom
// A route sheet and the browser's Forward (D-285; the review comment on PR #480): a close leaves in one step from
// wherever Back and Forward put the sheet, and ‹ show is a step back, not a second entry for the show. The history is
// a small stand-in that keeps each entry's state as a browser does, and drops the sheet's key where Next's router does
// (a push, and a refresh). The real browser's half is test/e2e/watch-detail.spec.ts. No database.
import { act, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RouteSheet, { SheetHeading, useRoutePane } from "../src/components/RouteSheet";
import SeasonBack from "../src/components/SeasonBack";
import SeasonLink from "../src/components/SeasonLink";

const LIST = "/watch/list";
const SHOW = "/watch/title/tv-1";
const SEASON = `${SHOW}/season/2`;

const nav = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const nav = {
    entries: [] as { path: string; state: Record<string, unknown> | null }[],
    at: 0,
    /** Bumped by a refresh, which draws the page again at the same path. */
    drawn: 0,
    listeners,
    tell: () => { for (const f of listeners) f(); },
    /** A link pressed: Next pushes an entry with a state of its own. */
    push(path: string) {
      nav.entries = [...nav.entries.slice(0, nav.at + 1), { path, state: { __NA: true } }];
      nav.at += 1;
      nav.tell();
    },
    /** `router.refresh()`: Next replaces the entry's state, and keeps no key it didn't write. */
    refresh() {
      nav.entries[nav.at].state = { __NA: true };
      nav.drawn += 1;
      nav.tell();
    },
    go(n: number) {
      const to = nav.at + n;
      if (n === 0 || to < 0 || to >= nav.entries.length) return;
      nav.at = to;
      window.dispatchEvent(new PopStateEvent("popstate", { state: nav.entries[to].state }));
    },
  };
  return nav;
});
const subscribe = (f: () => void) => { nav.listeners.add(f); return () => { nav.listeners.delete(f); }; };
const usePath = () => useSyncExternalStore(subscribe, () => nav.entries[nav.at].path);

vi.mock("next/navigation", () => {
  // One object, as Next's is: a new one each render would run the sheet's exit twice and hide a close that fell short.
  const router = { back: () => nav.go(-1) };
  return { usePathname: () => usePath(), useRouter: () => router };
});
vi.mock("next/link", () => ({
  default: function Link({ href, prefetch, onClick, ...rest }: React.ComponentProps<"a"> & { href: string; prefetch?: boolean }) {
    void prefetch;
    return <a href={href} {...rest} onClick={(e) => {
      onClick?.(e);
      if (!e.defaultPrevented) nav.push(href);
      e.preventDefault();
    }} />;
  },
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function PaneButton() {
  const open = useRoutePane()!;
  return <button type="button" onClick={(e) => open({ heading: "Move", back: "Show", body: <p>Pane</p>, opener: e.currentTarget })}>Move</button>;
}
function App() {
  const path = usePath();
  useSyncExternalStore(subscribe, () => nav.drawn);
  if (!path.startsWith(SHOW)) return <p>The list</p>;
  return (
    <RouteSheet label="Show" scope={SHOW}>
      {path === SHOW
        ? <><SheetHeading>Show</SheetHeading><SeasonLink href={SEASON}>Season 2</SeasonLink><PaneButton /></>
        : <><SeasonBack href={SHOW} name="Show" /><SheetHeading>Season 2</SheetHeading></>}
    </RouteSheet>
  );
}

/** Next's listener: there before any sheet's, and React may draw the new page before the next listener runs. */
const onPop = () => flushSync(() => { nav.drawn += 1; nav.tell(); });

let container: HTMLDivElement;
let root: Root;
beforeEach(async () => {
  window.addEventListener("popstate", onPop);
  nav.entries = [{ path: "/watch", state: { __NA: true } }, { path: LIST, state: { __NA: true } }];
  nav.at = 1;
  vi.stubGlobal("history", {
    get state() { return nav.entries[nav.at].state; },
    pushState(state: Record<string, unknown>) {
      nav.entries = [...nav.entries.slice(0, nav.at + 1), { path: nav.entries[nav.at].path, state }];
      nav.at += 1;
    },
    replaceState(state: Record<string, unknown>) { nav.entries[nav.at].state = state; },
    go: (n: number) => nav.go(n),
    back: () => nav.go(-1),
  });
  vi.stubGlobal("location", { get pathname() { return nav.entries[nav.at].path; } });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<App />));
});
afterEach(() => {
  act(() => root.unmount());
  window.removeEventListener("popstate", onPop);
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

const run = (f: () => void) => act(async () => { f(); });
const push = (path: string) => run(() => nav.push(path));
const back = () => run(() => nav.go(-1));
const forward = () => run(() => nav.go(1));
const path = () => nav.entries[nav.at].path;
const sheet = () => document.querySelector('[role="dialog"]');
async function press(name: string) {
  const el = [...document.querySelectorAll<HTMLElement>("a, button")]
    .find((e) => (e.getAttribute("aria-label") ?? e.textContent) === name);
  if (!el) throw new Error(`no ${name} in: ${document.body.textContent}`);
  await run(() => el.click());
}
/** The sheet's own close, and where it left: the list's own entry, with the sheet gone. */
async function closeLeaves() {
  await press("Close");
  expect(path()).toBe(LIST);
  expect(nav.at).toBe(1);
  expect(sheet()).toBeNull();
}

describe("a route sheet after a browser Forward (D-285)", () => {
  it("closes in one step from a season reached by Back, then Forward", async () => {
    await push(SHOW);
    await press("Season 2");
    await back();
    await forward();
    expect(path()).toBe(SEASON);
    await closeLeaves();
  });

  it("‹ show steps back to the show's own entry, and pushes no second one", async () => {
    await push(SHOW);
    await press("Season 2");
    await back();
    await forward();
    const entries = nav.entries.length;
    await press("Back to Show");
    expect(path()).toBe(SHOW);
    expect(nav.at).toBe(2);
    expect(nav.entries.length).toBe(entries);
    await closeLeaves();
  });

  it("closes in one step when the page was refreshed on the season, and on the show", async () => {
    await push(SHOW);
    await press("Season 2");
    await run(() => nav.refresh());
    await back();
    await run(() => nav.refresh());
    await forward();
    await closeLeaves();
  });

  it("closes in one step when Back left the sheet and Forward opened it again", async () => {
    await push(SHOW);
    await press("Season 2");
    await back();
    await back();
    expect(sheet()).toBeNull();
    await forward();
    await forward();
    expect(path()).toBe(SEASON);
    await closeLeaves();
  });

  it("still closes when Back is pressed on a season while the exit plays", async () => {
    await push(SHOW);
    await press("Season 2");
    let end = () => {};
    const finished = new Promise<void>((r) => { end = r; });
    document.querySelector<HTMLElement>('[role="dialog"]')!.getAnimations = () => [{ finished } as unknown as Animation];
    await press("Close");
    await back();
    expect(path()).toBe(SHOW);
    await run(() => end());
    expect(path()).toBe(LIST);
    expect(sheet()).toBeNull();
  });

  it("closes in one step when Forward lands on a pane's entry, whose pane is gone", async () => {
    await push(SHOW);
    await press("Move");
    await back();
    expect(document.body.textContent).not.toContain("Pane");
    await forward();
    await closeLeaves();
  });
});

describe("a route sheet with no Forward, as before", () => {
  it.each<[string, () => Promise<void>]>([
    ["the show", async () => {}],
    ["a season", async () => press("Season 2")],
    ["the show, after a season and Back", async () => { await press("Season 2"); await back(); }],
    ["a pane", async () => press("Move")],
    ["the show, after a pane and Back", async () => { await press("Move"); await back(); }],
  ])("closes in one step from %s", async (_, get) => {
    await push(SHOW);
    await get();
    await closeLeaves();
  });

  it("‹ show pushes the show when the sheet opened on the season, and a close passes both", async () => {
    await push(SEASON);
    await press("Back to Show");
    expect(nav.entries.map((e) => e.path)).toEqual(["/watch", LIST, SEASON, SHOW]);
    await closeLeaves();
  });
});
