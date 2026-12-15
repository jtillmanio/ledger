// Task 8.9, part 3 of 3 (TASK-205, F-54; D-74, MR-Q22; frames B1, B20 and B22): where to watch on screen. The
// snapshot's words (src/lib/where-to-watch.ts) are pure: a check more than 30 days old is out of date, the
// date is the check's Eastern day, streaming comes before rent or buy. The sheet's row and the hero's line
// render each state from what is stored (no TMDB call: nothing here stubs fetch, and nothing asks it), and the
// attribution names JustWatch beside TMDB. The browser half (the greying, *Check now*, the bulk refresh, the
// filter, the UX floor) is test/e2e/where-to-watch.spec.ts; the reads and the filter's SQL are
// test/watch-filters.test.ts, test/watch-detail.test.tsx and test/watch-dashboard.test.ts.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

import { TMDB_CREDIT, TmdbCredit } from "../src/components/TmdbCredit";
import WhereToWatch, { RefreshWhereToWatch, WhereLine } from "../src/components/WhereToWatch";
import { STALE_AFTER_DAYS, whereToWatch, type WhereSnapshot } from "../src/lib/where-to-watch";

/** Noon Eastern on 14 Dec 2026: the tests' "now". */
const NOW = new Date("2026-12-14T17:00:00Z");
const DAY = 86_400_000;
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();
const snap = (checked: string | null, providers: [string, string][] = []): WhereSnapshot => ({
  checked_at: checked, providers: providers.map(([provider, kind]) => ({ provider, kind })),
});

describe("whereToWatch: a snapshot in words (AC-2)", () => {
  it("fetched 31 days ago is out of date; yesterday, and exactly 30 days, are not", () => {
    expect(STALE_AFTER_DAYS).toBe(30);
    expect(whereToWatch(snap(ago(31), [["Netflix", "flatrate"]]), NOW)).toMatchObject({ checked: true, stale: true });
    expect(whereToWatch(snap(ago(1), [["Netflix", "flatrate"]]), NOW)).toMatchObject({ checked: true, stale: false });
    expect(whereToWatch(snap(ago(30), [["Netflix", "flatrate"]]), NOW).stale).toBe(false);
    expect(whereToWatch(snap(ago(30.01), [["Netflix", "flatrate"]]), NOW).stale).toBe(true);
  });

  it("dates the check by its Eastern day, with the year only outside this one", () => {
    // 01:30 UTC on 4 Oct is still 3 Oct in New York.
    expect(whereToWatch(snap("2026-10-04T01:30:00Z"), NOW).asOf).toBe("3 Oct");
    expect(whereToWatch(snap("2025-08-12T15:00:00Z"), NOW).asOf).toBe("12 Aug 2025");
    expect(whereToWatch(snap(null), NOW)).toEqual({ checked: false, stale: false, asOf: null, streams: [], paid: [] });
  });

  it("streaming first (flatrate, free, ads), each name once; rent or buy only where it doesn't also stream", () => {
    const v = whereToWatch(snap(ago(1), [
      ["Netflix", "flatrate"], ["Max", "flatrate"], ["Tubi", "free"], ["Pluto TV", "ads"],
      ["Apple TV", "rent"], ["Apple TV", "buy"], ["Max", "buy"], ["Amazon Video", "buy"],
    ]), NOW);
    expect(v.streams).toEqual(["Netflix", "Max", "Tubi", "Pluto TV"]);
    expect(v.paid).toEqual(["Apple TV", "Amazon Video"]);
  });

  it("the hero's one line, as drawn: names and date, rent or buy, nothing listed, never checked, out of date", () => {
    const line = (s: WhereSnapshot) => renderToStaticMarkup(createElement(WhereLine, { titleId: "tv-1", snapshot: s, now: NOW.toISOString() }))
      .replace(/<[^>]+>/g, "");
    expect(line(snap(ago(1), [["Disney+", "flatrate"]]))).toBe("Where to watch: Disney+ · as of 13 Dec");
    expect(line(snap(ago(1), [["Apple TV", "buy"]]))).toBe("Where to watch: Rent or buy · as of 13 Dec");
    expect(line(snap(ago(1)))).toBe("Where to watch: Not streaming · checked 13 Dec");
    expect(line(snap(null))).toBe("Where to watch: Not checked yet");
    expect(line(snap(ago(40), [["Disney+", "flatrate"]]))).toBe("Where to watch: Disney+ · as of 4 Nov · out of date");
  });
});

const sheet = (s: WhereSnapshot) => renderToStaticMarkup(createElement(WhereToWatch, {
  titleId: "tv-1", name: "Andor", snapshot: s, now: NOW.toISOString(),
}));

describe("the sheet's row draws each state (AC-2, AC-5)", () => {
  it("fetched 31 days ago: greyed and struck through, with its date and *out of date* in words", () => {
    const html = sheet(snap(ago(31), [["Disney+", "flatrate"]]));
    expect(html).toContain('data-stale="true"');
    expect(html).toMatch(/<s[^>]*>Disney\+<\/s>/);
    expect(html).toContain("as of 13 Nov");
    expect(html).toContain("out of date");
    expect(html).toContain(">Check now</button>");
  });

  it("fetched yesterday: the names in normal text with their date, nothing struck", () => {
    const html = sheet(snap(ago(1), [["Disney+", "flatrate"], ["Apple TV", "buy"]]));
    expect(html).not.toContain("data-stale");
    expect(html).not.toMatch(/<s[\s>]/);
    expect(html).toContain("Disney+");
    expect(html).toContain("Rent or buy: Apple TV");
    expect(html).toContain("as of 13 Dec");
    expect(html).not.toContain("out of date");
  });

  it("nothing listed says so with its date; never checked offers *Check where to watch*", () => {
    expect(sheet(snap(ago(2)))).toContain("Not streaming");
    expect(sheet(snap(ago(2)))).toContain("checked 12 Dec");
    const never = sheet(snap(null));
    expect(never).toContain("Not checked yet");
    expect(never).toContain(">Check where to watch</button>");
  });

  it("each button is a real button with a name that holds its words and the title", () => {
    expect(sheet(snap(null))).toMatch(/<button type="button"[^>]*aria-label="Check where to watch, Andor"/);
    const list = renderToStaticMarkup(createElement(RefreshWhereToWatch, { titleIds: ["tv-1", "movie-2", "movie-3"] }));
    expect(list).toMatch(/<button type="button"[^>]*>Refresh where to watch · <span class="mono">3<\/span> titles<\/button>/);
    expect(renderToStaticMarkup(createElement(RefreshWhereToWatch, { titleIds: ["tv-1"] }))).toContain("</span> title</button>");
  });

  it("the hero's line is a grey link to the title's sheet, struck through when out of date", () => {
    const html = renderToStaticMarkup(createElement(WhereLine, {
      titleId: "tv-1", snapshot: snap(ago(40), [["Disney+", "flatrate"]]), now: NOW.toISOString(),
    }));
    expect(html).toContain('href="/watch/title/tv-1"');
    expect(html).toContain("Where to watch:");
    expect(html).toMatch(/<s[^>]*>Disney\+<\/s>/);
    expect(html).toContain("out of date");
  });
});

describe("the attribution (AC-1)", () => {
  it("credits JustWatch beside TMDB, as B1, B20 and B22 draw it", () => {
    expect(TMDB_CREDIT).toBe("This product uses the TMDB API but is not endorsed or certified by TMDB. Where to watch: JustWatch.");
    expect(renderToStaticMarkup(createElement(TmdbCredit))).toBe(`<p class="tmdb-credit">${TMDB_CREDIT}</p>`);
  });
});
