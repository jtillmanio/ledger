// Task 8.9, part 1 of 3 (TASK-203, F-54; D-74, D-67, MR-Q8, MR-Q22; frames B7, B8, B15): *Check for new seasons* in
// words. The line's date (`Checked 3 days ago`, by the Eastern day), the toast a check raises (*Severance season 3
// is out.*) and which shows are still running are pure (src/lib/watch-seasons.ts); the line and its button render
// each state from what is stored, asking nothing (the press is the browser spec's, and the route's and the write's
// are test/watch-refresh.test.ts).
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));
vi.mock("@/components/Undo", () => ({ useUndo: () => ({ notify: () => {} }) }));

import CheckNewSeasons from "../src/components/CheckNewSeasons";
import { checkedWords, foundWords, nothingNew, seasonsFailureWords, stillRunning, type FoundShow } from "../src/lib/watch-seasons";

/** Noon Eastern on 14 Dec 2026: the tests' "now". */
const NOW = new Date("2026-12-14T17:00:00Z");
const DAY = 86_400_000;
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

describe("which shows are still running (AC-2)", () => {
  it("Ended and Canceled are over; Returning, In Production, Planned and an unknown status are not", () => {
    expect(stillRunning("Ended")).toBe(false);
    expect(stillRunning("Canceled")).toBe(false);
    for (const s of ["Returning Series", "In Production", "Planned", "Pilot", null, undefined]) expect(stillRunning(s), String(s)).toBe(true);
  });
});

describe("the line's date, by the Eastern day (AC-4)", () => {
  it("says when it last checked, in days", () => {
    expect(checkedWords(ago(3 * DAY), NOW)).toBe("Checked 3 days ago");
    expect(checkedWords(ago(2 * DAY), NOW)).toBe("Checked 2 days ago");
    expect(checkedWords(ago(DAY), NOW)).toBe("Checked yesterday");
    expect(checkedWords(ago(10 * DAY), NOW)).toBe("Checked 10 days ago");
  });

  it("just now under an hour, today after it, and never for no stamp", () => {
    expect(checkedWords(ago(5 * 60_000), NOW)).toBe("Checked just now");
    expect(checkedWords(ago(2 * 3_600_000), NOW)).toBe("Checked today");
    expect(checkedWords(null, NOW)).toBe("Not checked yet");
    expect(checkedWords("not a date", NOW)).toBe("Not checked yet");
    // A clock a little ahead is no reason to say *in the future*.
    expect(checkedWords(new Date(NOW.getTime() + 60_000), NOW)).toBe("Checked just now");
  });

  it("counts Eastern days, not 24-hour spans: 23 hours back across midnight is yesterday", () => {
    // 00:30 Eastern on the 14th; the check was at 01:30 Eastern on the 13th, 23 hours earlier.
    const now = new Date("2026-12-14T05:30:00Z");
    expect(checkedWords(new Date("2026-12-13T06:30:00Z"), now)).toBe("Checked yesterday");
    expect(checkedWords(new Date("2026-12-14T04:50:00Z"), now)).toBe("Checked just now");
  });
});

const show = (over: Partial<FoundShow> = {}): FoundShow => ({
  titleId: "tv-95396", name: "Severance", seasons: [3], back: true, next: 3, ...over,
});

describe("the toast names what it found (AC-5)", () => {
  it("one show, one season, as B8 draws it", () => {
    expect(foundWords([show()])).toEqual({ label: "Severance season 3 is out.", detail: "Severance is back in Watching · S3 next" });
  });

  it("a show already being watched is not 'back'; two new seasons are named together", () => {
    expect(foundWords([show({ back: false, next: null })])).toEqual({ label: "Severance season 3 is out." });
    expect(foundWords([show({ seasons: [3, 4], back: false, next: null })])).toEqual({ label: "Severance seasons 3 and 4 are out." });
    expect(foundWords([show({ seasons: [3, 4, 5], back: false, next: null })])?.label).toBe("Severance seasons 3, 4 and 5 are out.");
  });

  it("several shows say how many, and name each", () => {
    expect(foundWords([show(), show({ titleId: "tv-136315", name: "The Bear", seasons: [5], next: 5 })])).toEqual({
      label: "New seasons for 2 shows.", detail: "Severance S3 · The Bear S5",
    });
  });

  it("nothing found has no toast; the line says so, and says when there was nothing to ask", () => {
    expect(foundWords([])).toBeNull();
    expect(nothingNew(4)).toBe("No new seasons.");
    expect(nothingNew(0)).toBe("No shows to check.");
  });

  it("a failure says why: the rate with its wait, no key, or TMDB down", () => {
    expect(seasonsFailureWords(429, 7)).toBe("TMDB asked us to slow down. Try again in 7 s.");
    expect(seasonsFailureWords(503)).toMatch(/no TMDB key/);
    expect(seasonsFailureWords(502)).toBe("TMDB didn't answer. Try again.");
  });
});

const html = (props: Partial<Parameters<typeof CheckNewSeasons>[0]> = {}) => renderToStaticMarkup(createElement(CheckNewSeasons, {
  shows: 3, checkedAt: ago(3 * DAY), now: NOW.toISOString(), ...props,
}));
const text = (h: string) => h.replace(/<[^>]+>/g, "");

describe("the line and its button render from what is stored (AC-4, AC-5)", () => {
  it("the dashboard's line: the date in grey, then a real button named for what it does", () => {
    const h = html({ label: "Check for new seasons" });
    expect(text(h)).toBe("Checked 3 days ago · Check for new seasons");
    expect(h).toMatch(/<button type="button" class="btn sec sm seasons-check-btn"/);
    expect(h).toContain('class="seasons-line"');
  });

  it("*Check now* is named for what it checks, so the visible words are in its name (label-content-name-mismatch)", () => {
    const h = html({ name: "Severance" });
    expect(text(h)).toBe("Checked 3 days ago · Check now");
    expect(h).toContain('aria-label="Check now for new seasons, Severance"');
  });

  it("the live region is always in the tree, empty until there is something to say", () => {
    expect(html()).toMatch(/<p class="small seasons-msg" role="status"><\/p>/);
  });

  it("the sheet's row is a labelled *New seasons* row, and never checked reads so", () => {
    const h = html({ variant: "row", shows: 1, checkedAt: null, titleIds: ["tv-95396"], name: "Severance" });
    expect(h).toContain("frow detail-seasons");
    expect(text(h)).toBe("New seasonsNot checked yet · Check now");
  });

  it("with no show running there is nothing to check: the line is not drawn", () => {
    expect(html({ shows: 0 })).toBe("");
    // The sheet names its show, so its row is drawn whatever the count.
    expect(html({ shows: 0, variant: "row", titleIds: ["tv-1"] })).toContain("detail-seasons");
  });

  it("asks TMDB for nothing when it renders", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    html();
    vi.unstubAllGlobals();
    expect(fetch).not.toHaveBeenCalled();
  });
});
