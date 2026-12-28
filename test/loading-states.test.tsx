// Task 0.9: a navigation paints a skeleton at once instead of holding the old
// screen until every query answers (a cold Neon wake took up to 10 s). Each
// data route has a loading.tsx, so the router can prefetch its shell; the
// skeleton is busy for assistive tech and announces itself once.
import { existsSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

const routes: [string, string][] = [
  ["/comics", "../src/app/comics/(dash)/loading"],
  ["/comics/runs", "../src/app/comics/runs/loading"],
  ["/comics/[runId]", "../src/app/comics/[runId]/loading"],
  ["/comics/status", "../src/app/comics/status/loading"],
  ["/books/status", "../src/app/books/status/loading"],
  ["/books/list", "../src/app/books/list/loading"],
  ["/books/plan", "../src/app/books/plan/loading"],
  ["/books/shelves", "../src/app/books/shelves/loading"],
  ["/books/shelves/[id]", "../src/app/books/shelves/[id]/loading"],
  // Collection (task 5.54, TASK-284): the head, the tabs, the format chips, a group head and its rows.
  ["/books/collection", "../src/app/books/collection/loading"],
  ["/books", "../src/app/books/loading"],
  ["/inbox", "../src/app/inbox/loading"],
  // The parked review (task 5.15, TASK-111): its rows and their verbs' box, then Done reviewing.
  ["/parked", "../src/app/parked/loading"],
  ["/settings", "../src/app/settings/loading"],
  ["/watch", "../src/app/watch/loading"],
  ["/watch/list", "../src/app/watch/list/loading"],
  // Watch shelves and a title shelf (task 8.6, TASK-202): the book shelves' geometry, for films and shows.
  ["/watch/shelves", "../src/app/watch/shelves/loading"],
  ["/watch/shelves/[id]", "../src/app/watch/shelves/[id]/loading"],
  // Watch franchises and a franchise's page (task 8.5, TASK-194): the shelves' geometry, with the meter and the toggle.
  ["/watch/franchises", "../src/app/watch/franchises/loading"],
  ["/watch/franchise/[id]", "../src/app/watch/franchise/[id]/loading"],
  // A film's or show's page (task 8.4, TASK-191): the title's geometry, as the book page's.
  ["/watch/title/[id]", "../src/app/watch/title/[id]/loading"],
  // A show's season page (task 8.4, TASK-192): the season's geometry.
  ["/watch/title/[id]/season/[n]", "../src/app/watch/title/[id]/season/[n]/loading"],
  // A person's page (task 8.10, TASK-206): the name, the figure, a role's head and its rows.
  ["/watch/person/[id]", "../src/app/watch/person/[id]/loading"],
];

// What each dashboard route paints, by the piece's own markup (task 1.8d).
const pieces = {
  telecard: 'class="telecard sk-telecard"',
  runRows: 'class="row sk-row"',
  // The Library's rows (task 4.3): the cover's box, a title, a sub-line and the status control.
  bookRows: 'class="row sk-bookrow"',
  coverBox: 'class="sk rcv"',
  // Not the loaded row's class: the browser suite counts `.book-row`s on /books/list the moment it loads,
  // and a skeleton still on the page would be counted with them (markup.spec.ts, AC-4).
  loadedBookRow: 'book-row',
  // The books dashboard (task 2.2): Now, the shelf and the quarter strip.
  booksNow: 'class="now-hero sk-now"',
  quarter: 'class="sk planrail strip"',
  // The watch dashboard (task 8.7, TASK-196): Now's hero with its 16:9 still, and the Up next shelf.
  watchNow: 'class="now-hero watch-hero sk-now"',
  watchStill: 'class="watch-still"',
  shelf: 'class="shelf"',
};
const holds: [string, string, string[], string[]][] = [
  ["/comics", "../src/app/comics/(dash)/loading", [pieces.telecard, pieces.runRows], [pieces.bookRows]],
  ["/comics/runs", "../src/app/comics/runs/loading", [pieces.runRows], [pieces.telecard]],
  ["/books/list", "../src/app/books/list/loading", [pieces.bookRows], [pieces.runRows, pieces.telecard, pieces.loadedBookRow]],
  // The books status rows draw a cover (task 6.37), so their skeleton draws its box.
  ["/books/status", "../src/app/books/status/loading", [pieces.bookRows, pieces.coverBox], [pieces.runRows, pieces.telecard, pieces.loadedBookRow]],
  // The watch list (task 8.3, TASK-187): its rows draw a cover, so the skeleton draws its box.
  ["/watch/list", "../src/app/watch/list/loading", [pieces.bookRows, pieces.coverBox], [pieces.telecard, pieces.runRows, pieces.loadedBookRow]],
  // The watch dashboard (task 8.7, TASK-196): the hero and the shelf; the list's rows are /watch/list's.
  ["/watch", "../src/app/watch/loading", [pieces.watchNow, pieces.watchStill, pieces.shelf], [pieces.bookRows, pieces.telecard, pieces.booksNow]],
  ["/books", "../src/app/books/loading", [pieces.booksNow, pieces.quarter], [pieces.telecard, pieces.runRows]],
];

describe("loading states (task 0.9)", () => {
  it.each(routes)("%s paints a busy skeleton", async (_route, path) => {
    const Loading = (await import(path)).default as () => React.ReactElement;
    const html = renderToStaticMarkup(<Loading />);
    expect(html).toMatch(/^<main aria-busy="true">/);
    expect(html.match(/role="status"/g)).toHaveLength(1);
    expect(html).toContain(">Loading<");
    expect(html.match(/class="sk[ "]/g)?.length ?? 0).toBeGreaterThan(5);
  });

  it.each(holds)("%s paints its own pieces, and only those (task 1.8d)", async (_route, path, has, hasNot) => {
    const Loading = (await import(path)).default as () => React.ReactElement;
    const html = renderToStaticMarkup(<Loading />);
    for (const piece of has) expect(html).toContain(piece);
    for (const piece of hasNot) expect(html).not.toContain(piece);
  });

  it.each([
    ["/music", "../src/app/music/loading"], ["/music/add", "../src/app/music/add/loading"],
  ])("%s paints a busy skeleton of what it opens on: a title and the search box (task 9.2, TASK-231)", async (_route, path) => {
    const Loading = (await import(path)).default as () => React.ReactElement;
    const html = renderToStaticMarkup(<Loading />);
    expect(html).toMatch(/^<main aria-busy="true">/);
    expect(html.match(/role="status"/g)).toHaveLength(1);
    expect(html).toContain("sk-h1");
    expect(html).toContain("sk-input");
  });

  it("the three dashboard skeletons are exported, aria-hidden, and announce nothing themselves", async () => {
    const sk = await import("../src/components/Skeleton");
    const three = [sk.TelecardSkeleton, sk.RunRowsSkeleton, sk.PlanRailSkeleton];
    for (const Piece of three) {
      const html = renderToStaticMarkup(<Piece />);
      expect(html).toMatch(/^<div [^>]*aria-hidden="true"/);
      // The route's <main> is busy and says "Loading" once; a piece never adds a second.
      expect(html).not.toContain("role=\"status\"");
      expect(html).not.toContain("aria-busy");
    }
  });

  it("the plan rail's skeleton draws the legend, the loaded rail's own, so its arrival shifts nothing (task 2.10, AC-5)", async () => {
    const { PlanRailSkeleton } = await import("../src/components/Skeleton");
    const { default: RailLegend } = await import("../src/components/RailLegend");
    const html = renderToStaticMarkup(<PlanRailSkeleton />);
    expect(html).toContain('<ul class="qlegend" aria-hidden="true">');
    // Word for word what the loaded rail says, so the two wrap alike.
    const text = (markup: string) => markup.replace(/<[^>]+>/g, "|").replace(/\|+/g, "|");
    expect(text(html)).toContain(text(renderToStaticMarkup(<RailLegend />)));
  });

  it("the dashboard's skeleton never stands in front of a run page", () => {
    // A loading.tsx at app/comics/ would wrap [runId] too and be the first
    // boundary the router meets, so a run would open on the dashboard's skeleton.
    // The dashboard sits in the (dash) group for that reason (task 1.8c).
    expect(existsSync("src/app/comics/loading.tsx")).toBe(false);
  });
});
