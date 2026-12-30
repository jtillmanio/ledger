// Task 5.12, 2 of 2 (TASK-105; D-29, D-26): what a /progress row draws. Every kind but a track has a meter filled
// with --ready beside its `read / total`; a track is never drawn as one bar against the whole track (D-29), so its
// row keeps the count as text and has no meter. A row with no page (a subseries, a track) is text, not a link.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ProgressRows, { ProgressEmpty } from "../src/components/ProgressRows";
import type { ProgressRow } from "../src/db/progress-queries";

const row = (over: Partial<ProgressRow> & Pick<ProgressRow, "kind" | "id">): ProgressRow => ({
  medium: "books", name: over.id, read: 1, total: 4, next: null, parentKind: null, parentId: null,
  finishedMonth: null, subseries: 0, waiting: false, missing: 0, rereading: false, ...over,
});

const html = (rows: ProgressRow[], tab: "middle" | "completed" = "middle") =>
  renderToStaticMarkup(<ProgressRows rows={rows} tab={tab} label="Rows" />);
/** One row's own markup, by the kind it carries. */
const item = (markup: string, kind: string) =>
  new RegExp(`<li class="prog-li" data-kind="${kind}"[^>]*>(.*?)</div></li>`).exec(markup)![1];

describe("a row's meter (D-26, D-29)", () => {
  it("every kind but a track has a meter filled to its share, and its count as text", () => {
    const kinds = ["series", "subseries", "universe", "author", "shelf"] as const;
    const out = html([
      ...kinds.map((kind) => row({ kind, id: kind })),
      row({ kind: "run", id: "run", medium: "comics" }),
    ]);
    for (const kind of [...kinds, "run"]) {
      const one = item(out, kind);
      expect(one, kind).toContain('class="emeter"');
      expect(one, kind).toContain("width:25%");
      expect(one, kind).toContain("1 / 4");
    }
  });

  it("a track keeps read / total as text and draws no meter at all", () => {
    const out = html([row({ kind: "track", id: "krakoa", medium: "comics", read: 212, total: 641 })]);
    const one = item(out, "track");
    expect(one).toContain("212 / 641");
    expect(one).not.toContain("emeter");
    expect(one).not.toContain("width:");
  });

  it("a track nested among other rows leaves theirs drawn", () => {
    const out = html([row({ kind: "track", id: "t", medium: "comics" }), row({ kind: "series", id: "s" })]);
    expect(item(out, "series")).toContain("emeter");
    expect(item(out, "track")).not.toContain("emeter");
  });
});

describe("each row names its kind in text (task 5.41, D-224; TASK-249 AC-4)", () => {
  const kindText = (markup: string, kind: string) => /<span class="bdg dn prog-kind">([^<]*)<\/span>/.exec(item(markup, kind))![1];

  it("a universe reads Universe, a series with subseries Series · n subseries, one with none Series", () => {
    const out = html([
      row({ kind: "universe", id: "cos" }),
      row({ kind: "series", id: "disc", subseries: 6, parentKind: "universe", parentId: "cos" }),
    ]);
    expect(kindText(out, "universe")).toBe("Universe");
    expect(kindText(out, "series")).toBe("Series · 6 subseries");
    expect(kindText(html([row({ kind: "series", id: "plain" })]), "series")).toBe("Series");
  });

  it("every other kind names itself, capitalised, in the badge's text", () => {
    const out = html([
      row({ kind: "subseries", id: "sub" }), row({ kind: "author", id: "a" }), row({ kind: "shelf", id: "sh" }),
      row({ kind: "run", id: "r", medium: "comics" }), row({ kind: "track", id: "t", medium: "comics" }),
    ]);
    expect(["subseries", "author", "shelf", "run", "track"].map((k) => kindText(out, k)))
      .toEqual(["Subseries", "Author", "Shelf", "Run", "Track"]);
  });

  it("a nested row sits inside its parent's list item, in a list named for the parent", () => {
    const out = html([
      row({ kind: "universe", id: "cos", name: "Cosmere" }),
      row({ kind: "series", id: "storm", name: "Stormlight", parentKind: "universe", parentId: "cos" }),
    ]);
    expect(out).toMatch(/<li class="prog-li" data-kind="universe"[^>]*>.*<ul class="prog-kids" aria-label="In Cosmere"><li class="prog-li" data-kind="series"/);
  });
});

describe("where a row opens", () => {
  it("a subseries and a track are text, a series is a link", () => {
    const out = html([
      row({ kind: "subseries", id: "sub" }), row({ kind: "track", id: "t", medium: "comics" }), row({ kind: "series", id: "s" }),
    ]);
    expect(item(out, "subseries")).not.toContain("<a ");
    expect(item(out, "track")).not.toContain("<a ");
    expect(item(out, "series")).toContain('href="/books/series/s"');
  });
});

describe("a waiting series names its state in text (task 5.43, D-224; TASK-252 AC-3)", () => {
  const state = (markup: string, kind: string) => /<div class="rs prog-state">([^<]*)<\/div>/.exec(item(markup, kind))?.[1];

  it("waiting reads Waiting for the next one, its unread novella still next; Hardcover complete with books missing says how many", () => {
    const out = html([row({ kind: "series", id: "sa", read: 3, total: 5, waiting: true, next: { id: "sa-2.1", label: "Edgedancer", ordinal: null } })]);
    expect(state(out, "series")).toBe("Waiting for the next one");
    expect(item(out, "series")).toContain("Next: Edgedancer");
    expect(item(out, "series")).toContain("3 / 5");
    expect(state(html([row({ kind: "series", id: "m", waiting: true, missing: 2 })]), "series")).toBe("Waiting · 2 not in the Library");
  });

  it("a row that isn't waiting draws no state line, nested in another list or not", () => {
    const out = html([row({ kind: "universe", id: "u" }), row({ kind: "series", id: "s", parentKind: "universe", parentId: "u" })]);
    expect(out).not.toContain("prog-state");
  });
});

describe("Watch rows (task 8.8, TASK-199; D-109, E9)", () => {
  const show = row({ kind: "show", id: "tv-1", medium: "watch", name: "Andor", read: 1, total: 2, next: { id: "tv-1-s2", label: "season 2", ordinal: null } });
  const franchise = row({ kind: "franchise", id: "star-wars", medium: "watch", name: "Star Wars", read: 7, total: 14, next: { id: "movie-9007", label: "Andor S2", ordinal: null } });
  const kindText = (markup: string, kind: string) => /<span class="bdg dn prog-kind">([^<]*)<\/span>/.exec(item(markup, kind))![1];

  it("a show and a franchise read as E9 draws them: the kind in words, read / total, a --ready meter and the next thing (AC-2)", () => {
    const out = html([franchise, show]);
    expect(kindText(out, "franchise")).toBe("Franchise");
    expect(kindText(out, "show")).toBe("Show");
    expect(item(out, "franchise")).toContain("7 / 14");
    expect(item(out, "franchise")).toContain("width:50%");
    expect(item(out, "franchise")).toContain("Next: Andor S2");
    expect(item(out, "show")).toContain("1 / 2");
    expect(item(out, "show")).toContain("Next: season 2");
  });

  it("the medium is named in text beside the glyph, never by the glyph alone (design § 10)", () => {
    const out = html([show]);
    expect(item(out, "show")).toContain('<span class="sr-only">Watch</span>');
    expect(out).toContain('data-medium="watch"');
    expect(item(out, "show")).toContain('href="#i-tv"');
  });

  it("books and comics each carry their own name and glyph (task 6.74)", () => {
    const out = html([row({ kind: "series", id: "s" }), row({ kind: "run", id: "r", medium: "comics" })]);
    expect(item(out, "series")).toContain('<span class="sr-only">Books</span>');
    expect(item(out, "series")).toContain('href="#i-book"');
    expect(item(out, "run")).toContain('<span class="sr-only">Comics</span>');
    expect(item(out, "run")).toContain('href="#i-book-open"');
  });

  it("a show links to its sheet and a franchise to its page (AC-2)", () => {
    const out = html([franchise, show]);
    expect(item(out, "show")).toContain('href="/watch/title/tv-1"');
    expect(item(out, "show")).toContain("chev");
    expect(item(out, "franchise")).toContain('href="/watch/franchise/star-wars"');
    expect(item(out, "franchise")).toContain("chev");
  });

  it("a waiting show says Waiting for a new season, with no next and no bar of the wrong colour (AC-3)", () => {
    const out = html([row({ kind: "show", id: "tv-3", medium: "watch", read: 2, total: 2, waiting: true })]);
    expect(/<div class="rs prog-state">([^<]*)<\/div>/.exec(item(out, "show"))?.[1]).toBe("Waiting for a new season");
    expect(item(out, "show")).not.toContain("Next:");
  });

  it("a completed show carries the month it was finished (AC-3)", () => {
    const out = html([row({ kind: "show", id: "tv-2", medium: "watch", read: 2, total: 2, finishedMonth: "2026-04" })], "completed");
    expect(item(out, "show")).toContain("finished Apr 2026");
  });
});

describe("the Watch chip's empty state (TASK-199 AC-5; design § 10)", () => {
  it("In the middle of is calm, says how a row gets here and offers the one action: open Watch", () => {
    const out = renderToStaticMarkup(<ProgressEmpty tab="middle" medium="watch" />);
    expect(out).toContain("Nothing in the middle.");
    expect(out).toContain("A show you have started, or a franchise part-watched, lands here.");
    expect(out).toMatch(/<a [^>]*href="\/watch"[^>]*>[^<]*Open Watch/);
  });

  it("Completed says what lands there", () => {
    const out = renderToStaticMarkup(<ProgressEmpty tab="completed" medium="watch" />);
    expect(out).toContain("Nothing completed yet.");
    expect(out).toContain("A show or franchise with every season or title watched lands here.");
    expect(out).toContain('href="/watch"');
  });

  it("the other chips' empty states are unchanged", () => {
    expect(renderToStaticMarkup(<ProgressEmpty tab="middle" medium="comics" />)).toContain('href="/comics/runs"');
    expect(renderToStaticMarkup(<ProgressEmpty tab="middle" medium="books" />)).toContain('href="/books/list"');
  });
});
