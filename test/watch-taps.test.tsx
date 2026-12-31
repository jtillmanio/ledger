// @vitest-environment happy-dom
// The code audit's watch bugs (docs/review/code-audit.md: API-4, WAT-1, WAT-3, WAT-4, WAT-5): the real components
// over the real routes on the TEST database.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { today } from "../src/lib/finish-date";
import { nowMark } from "../src/lib/watch-mark";
import { testSql, truncateAll } from "./db";
import { settle, tracked } from "./in-flight";
import { daysBefore, film, season, show } from "./watch-fixtures";

const nav = { refresh: vi.fn(), push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => nav, usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => "test-user", requireUserId: async () => "test-user",
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const sql = testSql();
let appSql: { end: () => Promise<void> };
let status: typeof import("../src/app/api/watch/status/route");
let parked: typeof import("../src/app/api/parked/watch/route");
let list: typeof import("../src/app/api/watch/franchises/route");
let one: typeof import("../src/app/api/watch/franchises/[id]/route");
let franchises: typeof import("../src/db/franchise-queries");
let watch: typeof import("../src/db/watch-queries");
let FranchiseTree: typeof import("../src/components/FranchiseTree").default;
let FranchiseEdit: typeof import("../src/components/FranchiseEdit").default;
let TitleStatus: typeof import("../src/components/TitleStatus").default;
let WatchMarkButton: typeof import("../src/components/WatchMarkButton").default;
let UndoProvider: typeof import("../src/components/Undo").UndoProvider;
let container: HTMLDivElement;
let root: Root;
/** The next write: `lost` commits and its answer never arrives, `down` never arrives. */
let trouble: "lost" | "down" | null;

beforeAll(async () => {
  process.env.DATABASE_URL = requireTestUrl();
  status = await import("../src/app/api/watch/status/route");
  parked = await import("../src/app/api/parked/watch/route");
  list = await import("../src/app/api/watch/franchises/route");
  one = await import("../src/app/api/watch/franchises/[id]/route");
  franchises = await import("../src/db/franchise-queries");
  watch = await import("../src/db/watch-queries");
  FranchiseTree = (await import("../src/components/FranchiseTree")).default;
  FranchiseEdit = (await import("../src/components/FranchiseEdit")).default;
  TitleStatus = (await import("../src/components/TitleStatus")).default;
  WatchMarkButton = (await import("../src/components/WatchMarkButton")).default;
  UndoProvider = (await import("../src/components/Undo")).UndoProvider;
  appSql = (await import("../src/db")).sql;
});
afterAll(async () => { await appSql.end(); await sql.end(); });

async function route(url: string, init: RequestInit = {}): Promise<Response> {
  const method = init.method ?? "GET";
  const req = new Request(`http://test${url}`, { method, headers: { "content-type": "application/json" }, body: init.body });
  if (url === "/api/watch/status") return method === "POST" ? status.POST(req) : status.DELETE(req);
  if (url === "/api/parked/watch") return parked.POST(req);
  if (url === "/api/watch/franchises") return method === "GET" ? list.GET() : list.POST(req);
  return one.PATCH(req, { params: Promise.resolve({ id: url.split("/").pop()! }) });
}
async function call(url: string, method: string, body: unknown) {
  const res = await route(url, { method, body: JSON.stringify(body) });
  expect(res.ok, `${method} ${url}`).toBe(true);
  return res.json();
}

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES ('test-user', 'Test')`;
  trouble = null;
  nav.refresh.mockReset();
  const answer = async (url: string, init: RequestInit = {}) => {
    const how = (init.method ?? "GET") === "GET" ? null : trouble;
    if (how) trouble = null;
    if (how === "down") throw new TypeError("Failed to fetch");
    const res = await route(url, init);
    if (how === "lost") throw new TypeError("network changed");
    return res;
  };
  vi.stubGlobal("fetch", tracked(answer));
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const draw = (el: React.ReactNode) => act(async () => root.render(<UndoProvider>{el}</UndoProvider>));
async function press(el: Element | null | undefined) {
  if (!el) throw new Error(`nothing to press in: ${document.body.textContent}`);
  await act(async () => { (el as HTMLElement).click(); });
  await settle();
}
const text = (re: RegExp) => [...document.querySelectorAll("button")].find((b) => re.test(b.textContent ?? ""));
const named = (name: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
/** The toast's lines. */
const toast = () => [...document.querySelectorAll(".toast-label, .toast-detail")].map((n) => n.textContent);

describe("Mark watched pressed twice (API-4)", () => {
  const mark = nowMark({ kind: "tv", id: "tv-1", name: "Andor", season_id: "tv-1-s1", season_number: 1 });
  const watches = () => sql`SELECT id FROM watch_events`;
  beforeEach(async () => {
    await show(sql, "tv-1", 2, { name: "Andor" });
    await season(sql, "tv-1", 1, "watching", { started: daysBefore(today(), 3) });
    await draw(<WatchMarkButton mark={mark} />);
  });

  it("before the page has refreshed, logs one watch, and its Undo still takes it back", async () => {
    await press(text(/^Mark S1/));
    await press(text(/^Mark S1/));
    expect(await watches()).toHaveLength(1);
    await press(text(/^Undo/));
    expect(await watches()).toHaveLength(0);
  });

  it("retried after an answer that was lost, logs one watch", async () => {
    trouble = "lost";
    await press(text(/^Mark S1/));
    await press(text(/Retry/));
    expect(await watches()).toHaveLength(1);
  });

  it("asked for as a rewatch, logs the second", async () => {
    await call("/api/watch/status", "POST", { seasonId: "tv-1-s1", status: "watched" });
    await call("/api/watch/status", "POST", { seasonId: "tv-1-s1", status: "watched", rewatch: true });
    expect(await watches()).toHaveLength(2);
  });
});

describe("a franchise's order with a title off the watchlist in it (WAT-1)", () => {
  /** A franchise of films in this order, those in `gone` taken off the watchlist, those in `placed` in story order. */
  async function make(names: string[], gone: string[], placed: string[] = []) {
    const id = (n: string) => `movie-${names.indexOf(n) + 1}`;
    for (const [i, n] of names.entries()) await film(sql, id(n), { name: n, year: 1990 + i, status: "to_watch" });
    const saga = (await call("/api/watch/franchises", "POST", { name: "Saga" })).id as string;
    for (const n of names) await call(`/api/watch/franchises/${saga}`, "PATCH", { titleId: id(n), add: true });
    for (const [k, n] of placed.entries()) await call(`/api/watch/franchises/${saga}`, "PATCH", { titleId: id(n), chronology: k + 1 });
    for (const n of gone) {
      await call("/api/watch/status", "POST", { titleId: id(n), status: "parked" });
      await call("/api/parked/watch", "POST", { titleId: id(n) });
    }
    return saga;
  }
  async function edit(id: string, order: "release" | "chronological" = "release") {
    const d = (await franchises.franchiseDetail(id))!;
    await draw(<FranchiseTree franchiseId={d.id} name={d.name} hasParent={false} own={d.own} series={d.children} initialOrder={order} />);
    await press(text(/^Edit order$/));
  }
  const order = async (id: string) => (await franchises.franchiseDetail(id))!.own.map((t) => t.name);
  const off = (name: string) => named(name).getAttribute("aria-disabled") === "true";

  it.each(["Move A down", "Move C up"])("%s swaps the two that are drawn", async (name) => {
    const id = await make(["A", "Gone", "C"], ["Gone"]);
    await edit(id);
    await press(named(name));
    expect(await order(id)).toEqual(["C", "A"]);
  });

  it("the first drawn can't go up and the last can't go down", async () => {
    await edit(await make(["Gone", "A", "B"], ["Gone"]));
    expect([off("Move A up"), off("Move A down"), off("Move B up"), off("Move B down")]).toEqual([true, false, false, true]);
  });

  it("Place it goes to the end of the story order", async () => {
    const id = await make(["Gone", "A", "New"], ["Gone"], ["Gone", "A"]);
    await edit(id, "chronological");
    await press(named("Place New in story order"));
    const story = (await franchises.franchiseDetail(id))!.own.filter((t) => t.chronology !== null).sort((a, b) => a.chronology! - b.chronology!);
    expect(story.map((t) => t.name)).toEqual(["A", "New"]);
  });

  // The test audit's E3-franchise-verbs, with the rename and the add below.
  it("Unplace takes the title out of the story order, and Undo puts it back", async () => {
    const id = await make(["A", "B"], [], ["A", "B"]);
    const story = async () => (await franchises.franchiseDetail(id))!.own.map((t) => [t.name, t.chronology]);
    await edit(id, "chronological");
    await press(named("Take A out of story order"));
    expect(await story()).toEqual([["A", null], ["B", 1]]);
    await press(text(/^Undo/));
    expect(await story()).toEqual([["A", 1], ["B", 2]]);
  });

  it("Remove takes the title out of the franchise, and Undo puts it back where it was", async () => {
    const id = await make(["A", "B", "C"], []);
    await edit(id);
    await press(named("Remove B from Saga"));
    expect(await order(id)).toEqual(["A", "C"]);
    await press(text(/^Undo/));
    expect(await order(id)).toEqual(["A", "B", "C"]);
  });

  it("an Undo refused because the franchise changed since says the route's reason", async () => {
    const id = await make(["A", "B", "C"], []);
    await edit(id);
    await press(named("Move A down"));
    await call(`/api/watch/franchises/${id}`, "PATCH", { titleId: "movie-3", remove: true });
    await press(text(/^Undo/));
    expect(toast()).toEqual(["Couldn't undo Moved A down.", "Something has changed since."]);
    expect(await order(id)).toEqual(["B", "A"]);
  });
});

describe("Add to franchise… on a title's sheet", () => {
  it("adds the title, and Undo takes it out again", async () => {
    await film(sql, "movie-1", { name: "Dune", status: "to_watch" });
    const id = (await call("/api/watch/franchises", "POST", { name: "Saga" })).id as string;
    const held = async () => (await sql`SELECT title_id FROM franchise_titles WHERE franchise_id = ${id}`).map((r) => r.title_id);
    const { default: AddToFranchise } = await import("../src/components/AddToFranchise");
    await draw(<AddToFranchise titleId="movie-1" name="Dune" />);
    await press(text(/^Add to franchise/));
    await vi.waitFor(async () => { await act(async () => {}); expect(document.querySelector('input[type="radio"]')).not.toBeNull(); }, { timeout: 5000 });
    await press(document.querySelector('input[type="radio"]'));
    await press(text(/^Add to Saga$/));
    expect(await held()).toEqual(["movie-1"]);
    await press(text(/^Undo/));
    expect(await held()).toEqual([]);
  });
});

it("a watch mark's Undo, refused because the title changed since, says the route's reason", async () => {
  await film(sql, "movie-1", { name: "Dune", status: "to_watch" });
  await draw(<TitleStatus titleId="movie-1" kind="movie" name="Dune" status="to_watch" rating={null} watchedOn={null} seasons={[]} />);
  await press(document.querySelector(".status-toggle"));
  await press(text(/^Watched$/));
  await call("/api/watch/status", "POST", { titleId: "movie-1", rating: 4 });
  await press(text(/^Undo/));
  expect(toast()).toEqual(["Couldn't undo Dune: watched.", "This title has changed since."]);
  expect(await sql`SELECT id FROM watch_events`).toHaveLength(1);
});

describe("a franchise's Part of (WAT-3)", () => {
  const select = () => document.querySelector<HTMLSelectElement>(".fr-part select")!;
  const parent = async () => (await sql`SELECT parent_id FROM franchises WHERE id = 'child'`)[0].parent_id;
  async function choose(value: string) {
    await act(async () => {
      select().value = value;
      select().dispatchEvent(new Event("change", { bubbles: true }));
    });
    await settle();
  }
  beforeEach(async () => {
    for (const name of ["Child", "Parent"]) await call("/api/watch/franchises", "POST", { name });
    await draw(<FranchiseEdit franchiseId="child" name="Child" hasParent={false} hasChildren={false} />);
    await settle();
  });

  it("goes back to what is stored when the write fails", async () => {
    trouble = "down";
    await choose("parent");
    expect(await parent()).toBeNull();
    expect(select().value).toBe("");
  });

  it("goes back with the toast's Undo", async () => {
    await choose("parent");
    expect([await parent(), select().value]).toEqual(["parent", "parent"]);
    await press(text(/^Undo/));
    expect([await parent(), select().value]).toEqual([null, ""]);
  });

  it("a new name is saved, and Undo puts the old one back", async () => {
    const name = async () => (await sql`SELECT name FROM franchises WHERE id = 'child'`)[0].name;
    const field = document.querySelector<HTMLInputElement>(".fr-rename input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "Heir");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await press(text(/^Save name$/));
    expect(await name()).toBe("Heir");
    await press(text(/^Undo/));
    expect(await name()).toBe("Child");
  });
});

it("a film marked on a page left open since yesterday is watched today (WAT-4)", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-23T22:00:00Z"));
  await film(sql, "movie-1", { name: "Dune", status: "to_watch" });
  await draw(<TitleStatus titleId="movie-1" kind="movie" name="Dune" status="to_watch" rating={null} watchedOn={null} seasons={[]} />);
  vi.setSystemTime(new Date("2026-12-24T15:00:00Z"));
  await press(document.querySelector(".status-toggle"));
  await press(text(/^Watched$/));
  expect([...await sql`SELECT watched_on::text AS day FROM watch_events`]).toEqual([{ day: "2026-12-24" }]);
});

it.each([[[2, 3], 3], [[1, 2, 3], 3], [[4], 4]])(
  "seasons %j watched, then dropped: dropped after S%i (WAT-5)", async (seasons, last) => {
    await show(sql, "tv-1", 5, { name: "Walkers" });
    for (const n of seasons) await call("/api/watch/status", "POST", { seasonId: `tv-1-s${n}`, status: "watched" });
    await call("/api/watch/status", "POST", { titleId: "tv-1", status: "dropped" });
    const { default: WatchStatusPanel } = await import("../src/components/WatchStatusPanel");
    await draw(<WatchStatusPanel inFlight={{ watching: [], films: [], waiting: [] }} next={{ rows: [], genres: [] } as never}
      done={await watch.watchDone()} filter={{}} tab="done" imageBase="https://image.tmdb.org/t/p/" />);
    expect(document.querySelector("details.stopped")!.textContent).toContain(`Dropped after S${last}`);
  });
