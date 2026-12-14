// Task 5.12, 2 of 2 (TASK-105; D-29, D-26): what a /progress row draws. Every kind but a track has a meter filled
// with --ready beside its `read / total`; a track is never drawn as one bar against the whole track (D-29), so its
// row keeps the count as text and has no meter. A row with no page (a subseries, a track) is text, not a link.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ProgressRows from "../src/components/ProgressRows";
import type { ProgressRow } from "../src/db/queries";

const row = (over: Partial<ProgressRow> & Pick<ProgressRow, "kind" | "id">): ProgressRow => ({
  medium: "books", name: over.id, read: 1, total: 4, next: null, parentKind: null, parentId: null,
  lastOn: null, finishedMonth: null, subseries: 0, waiting: false, missing: 0, rereading: false, ...over,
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
