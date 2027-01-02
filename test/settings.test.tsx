// Task 2.0 (F-21, R1-05): Settings against the TEST database. A user with no
// `reading_settings` row reads the column defaults; the first edit inserts the
// row and a later one changes only the fields it names; the read never caches,
// so another render sees the new value without a redeploy; the write route
// refuses what is out of bounds and writes nothing. The Stepper is a named
// button group whose bound is `aria-disabled` with a visible reason, never a
// bare `disabled`.
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import Stepper from "../src/components/Stepper";
import { UndoProvider } from "../src/components/Undo";
import { DEFAULT_PARKED_CADENCE } from "../src/lib/parked";
import { DEFAULT_PLAN_OPENS_WEEKS } from "../src/lib/plan-open";
import {
  DEFAULT_PLAN_VIEW, DEFAULT_SETTINGS, DEFAULT_SUGGEST_AUTHOR_YEARS, PLAN_VIEWS, SETTING_BOUNDS, SUGGEST_AUTHOR_YEARS_BOUNDS,
  wordsPerYear,
} from "../src/lib/settings";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
/** Who a route sees signed in; null is nobody. */
let signedIn: string | null = USER;

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => signedIn,
  requireUserId: async () => USER,
}));
// The page reads the per-device Show covers cookie (task 4.3); a request-less render has no jar.
const cookieJar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined) }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/settings",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));

const sql = testSql();
let q: typeof import("../src/db/comics-queries")
  & typeof import("../src/db/plan-pick-queries")
  & typeof import("../src/db/shared-queries");
let route: typeof import("../src/app/api/settings/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = {
    ...(await import("../src/db/comics-queries")),
    ...(await import("../src/db/plan-pick-queries")),
    ...(await import("../src/db/shared-queries")),
  };
  route = await import("../src/app/api/settings/route");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  signedIn = USER;
  cookieJar.clear();
  await truncateAll(sql);
  await sql`TRUNCATE reading_settings, volume_rules RESTART IDENTITY CASCADE`;
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
});

const patch = (body: unknown) =>
  route.PATCH(new Request("http://test/api/settings", {
    method: "PATCH", body: typeof body === "string" ? body : JSON.stringify(body),
  }));
const rows = () => sql`SELECT minutes_per_day, words_per_minute, words_per_page FROM reading_settings WHERE user_id = ${USER}`;

describe("a user with no row (AC-1, AC-2)", () => {
  it("gets the column defaults, and the code's defaults are the column's", async () => {
    expect(await rows()).toHaveLength(0);
    expect(await q.readingSettings(USER)).toEqual({
      minutesPerDay: 45, wordsPerMinute: 185, wordsPerPage: 275, parkedReview: "quarterly", planOpensWeeks: 2,
      suggestAuthorYears: 3, planView: "recommended",
    });
    const cols = await sql`
      SELECT column_name, column_default FROM information_schema.columns
      WHERE table_name = 'reading_settings' AND column_name IN ('minutes_per_day', 'words_per_minute', 'words_per_page')`;
    const dflt = Object.fromEntries(cols.map((c) => [c.column_name, Number(c.column_default)]));
    expect(DEFAULT_SETTINGS).toEqual({
      minutesPerDay: dflt.minutes_per_day, wordsPerMinute: dflt.words_per_minute, wordsPerPage: dflt.words_per_page,
    });
  });

  it("a read writes no row", async () => {
    await q.readingSettings(USER);
    expect(await rows()).toHaveLength(0);
  });
});

describe("PATCH /api/settings", () => {
  it("answers 401 and writes no row when nobody is signed in", async () => {
    signedIn = null;
    expect((await patch({ minutesPerDay: 60 })).status).toBe(401);
    expect(await sql`SELECT 1 FROM reading_settings`).toHaveLength(0);
  });

  it("60 minutes a day leaves one row, and the next read sees it (no cache)", async () => {
    expect((await q.readingSettings(USER)).minutesPerDay).toBe(45);
    const res = await patch({ minutesPerDay: 60 });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true, settings: {
        minutesPerDay: 60, wordsPerMinute: 185, wordsPerPage: 275, parkedReview: "quarterly", planOpensWeeks: 2,
        suggestAuthorYears: 3, planView: "recommended",
      },
    });
    expect(await rows()).toEqual([{ minutes_per_day: 60, words_per_minute: 185, words_per_page: 275 }]);
    expect((await q.readingSettings(USER)).minutesPerDay).toBe(60);
    // The other readers of the row see it too: add-book's words per page.
    expect(await q.wordsPerPage(USER)).toBe(275);
  });

  it("changes only the fields it names, on the existing row", async () => {
    await patch({ wordsPerMinute: 200 });
    await patch({ minutesPerDay: 60, wordsPerPage: 300 });
    expect(await rows()).toEqual([{ minutes_per_day: 60, words_per_minute: 200, words_per_page: 300 }]);
    expect(await q.wordsPerPage(USER)).toBe(300);
  });

  it("takes the bounds themselves", async () => {
    for (const [key, { min, max }] of Object.entries(SETTING_BOUNDS)) {
      for (const value of [min, max]) expect((await patch({ [key]: value })).status, `${key} ${value}`).toBe(200);
    }
  });

  it("refuses 0, a negative, a non-integer, text, an over-bound value, an unknown or missing field and a bad body with 400, writing nothing", async () => {
    const bad: unknown[] = [
      { minutesPerDay: 0 }, { minutesPerDay: -15 }, { minutesPerDay: 1.5 }, { minutesPerDay: "60" }, { minutesPerDay: null },
      { minutesPerDay: SETTING_BOUNDS.minutesPerDay.max + 1 }, { wordsPerMinute: SETTING_BOUNDS.wordsPerMinute.min - 1 },
      { wordsPerMinute: SETTING_BOUNDS.wordsPerMinute.max + 1 }, { wordsPerPage: 0 }, { wordsPerPage: 1e9 },
      { minutesPerDay: 60, wordsPerMinute: 0 }, // one good field never carries a bad one
      { minutesPerDay: 60, theme: "dark" }, { theme: "dark" }, { userId: "someone-else", minutesPerDay: 60 },
      {}, [], [60], null, 60, "not json", "",
    ];
    for (const body of bad) {
      const res = await patch(typeof body === "string" ? body : JSON.stringify(body));
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(await res.json(), JSON.stringify(body)).toEqual({ error: expect.any(String) });
    }
    expect(await rows()).toHaveLength(0);
  });
});

describe("Open the next quarter: N weeks before (task 5.34, TASK-209, AC-3)", () => {
  const weeks = async () =>
    (await sql`SELECT plan_opens_weeks FROM reading_settings WHERE user_id = ${USER}`).map((r) => r.plan_opens_weeks);

  it("reads 2 when nothing was set, the column's default and the code's", async () => {
    expect((await q.readingSettings(USER)).planOpensWeeks).toBe(2);
    const [col] = await sql`
      SELECT column_default, data_type, is_nullable FROM information_schema.columns
      WHERE table_name = 'reading_settings' AND column_name = 'plan_opens_weeks'`;
    expect(col).toEqual({ column_default: String(DEFAULT_PLAN_OPENS_WEEKS), data_type: "smallint", is_nullable: "NO" });
    // A row written for another setting carries the default too.
    await patch({ minutesPerDay: 60 });
    expect(await weeks()).toEqual([2]);
  });

  it("PATCH with 0 and with 12 saves and reads back", async () => {
    for (const n of [0, 12]) {
      const res = await patch({ planOpensWeeks: n });
      expect(res.status, String(n)).toBe(200);
      expect((await res.json()).settings.planOpensWeeks).toBe(n);
      expect(await weeks()).toEqual([n]);
      expect((await q.readingSettings(USER)).planOpensWeeks).toBe(n);
    }
  });

  it("13, -1 and 1.5 answer 400 and write nothing", async () => {
    for (const n of [13, -1, 1.5, "2", null]) {
      const res = await patch({ planOpensWeeks: n });
      expect(res.status, String(n)).toBe(400);
      expect(await res.json(), String(n)).toEqual({ error: "planOpensWeeks is a whole number from 0 to 12" });
    }
    expect(await rows()).toHaveLength(0);
  });

  it("the database refuses 13 too (its CHECK)", async () => {
    await expect(sql`INSERT INTO reading_settings (user_id, plan_opens_weeks) VALUES (${USER}, 13)`)
      .rejects.toMatchObject({ code: "23514" });
  });
});

describe("Suggest authors read in the past N years (task 5.38, TASK-219, AC-5)", () => {
  const stored = async () =>
    (await sql`SELECT suggest_author_years FROM reading_settings WHERE user_id = ${USER}`).map((r) => r.suggest_author_years);

  it("reads 3 when nothing was set, the column's default and the code's, a smallint from 1 to 20", async () => {
    expect((await q.readingSettings(USER)).suggestAuthorYears).toBe(3);
    const [col] = await sql`
      SELECT column_default, data_type, is_nullable FROM information_schema.columns
      WHERE table_name = 'reading_settings' AND column_name = 'suggest_author_years'`;
    expect(col).toEqual({ column_default: String(DEFAULT_SUGGEST_AUTHOR_YEARS), data_type: "smallint", is_nullable: "NO" });
    expect(SUGGEST_AUTHOR_YEARS_BOUNDS).toMatchObject({ min: 1, max: 20 });
    await patch({ minutesPerDay: 60 });
    expect(await stored()).toEqual([3]);
  });

  it("PATCH with 1, 5 and 20 saves and reads back, and the next suggestions use it", async () => {
    // An author last read on 2022-06-01, with one book To read: outside 3 years of 2026-12-08, inside 5.
    await sql`INSERT INTO authors (id, name) VALUES ('b', 'B')`;
    await sql`INSERT INTO books (id, title, author_id) VALUES ('b-1', 'B One', 'b'), ('b-2', 'B Two', 'b')`;
    await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
      VALUES (${USER}, 'b-1', 'read', '2022-06-01', 'exact')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'b-2', 'to_read')`;
    const listed = async () => (await q.planSuggestionViews(USER, "2027-Q2", "2026-12-08")).byReason
      .filter((r) => r.reason === "from_read_author").map((r) => r.id);
    expect(await listed()).toEqual([]);

    for (const n of [1, 20, 5]) {
      const res = await patch({ suggestAuthorYears: n });
      expect(res.status, String(n)).toBe(200);
      expect((await res.json()).settings.suggestAuthorYears).toBe(n);
      expect(await stored()).toEqual([n]);
      expect((await q.readingSettings(USER)).suggestAuthorYears).toBe(n);
    }
    expect(await listed()).toEqual(["b-2"]);
  });

  it("0, 21, 2.5, text and null answer 400 and write nothing", async () => {
    for (const n of [0, 21, 2.5, "3", null]) {
      const res = await patch({ suggestAuthorYears: n });
      expect(res.status, String(n)).toBe(400);
      expect(await res.json(), String(n)).toEqual({ error: "suggestAuthorYears is a whole number from 1 to 20" });
    }
    expect(await rows()).toHaveLength(0);
  });

  it("the database refuses 0 and 21 too (its CHECK)", async () => {
    for (const n of [0, 21]) {
      await expect(sql`INSERT INTO reading_settings (user_id, suggest_author_years) VALUES (${USER}, ${n})`)
        .rejects.toMatchObject({ code: "23514" });
    }
  });
});

describe("The planning sheet's view: Recommended or By reason (task 5.38c, TASK-225, AC-4)", () => {
  const stored = async () =>
    (await sql`SELECT plan_view FROM reading_settings WHERE user_id = ${USER}`).map((r) => r.plan_view);

  it("reads recommended when nothing was set, the column's default and the code's, text NOT NULL", async () => {
    expect((await q.readingSettings(USER)).planView).toBe("recommended");
    expect(DEFAULT_PLAN_VIEW).toBe("recommended");
    expect(PLAN_VIEWS).toEqual(["recommended", "by_reason"]);
    const [col] = await sql`
      SELECT column_default, data_type, is_nullable FROM information_schema.columns
      WHERE table_name = 'reading_settings' AND column_name = 'plan_view'`;
    expect(col).toEqual({ column_default: `'${DEFAULT_PLAN_VIEW}'::text`, data_type: "text", is_nullable: "NO" });
    // A row written for another setting carries the default too.
    await patch({ minutesPerDay: 60 });
    expect(await stored()).toEqual(["recommended"]);
  });

  it("PATCH with by_reason saves it and a read answers it; recommended puts it back", async () => {
    for (const view of ["by_reason", "recommended", "by_reason"]) {
      const res = await patch({ planView: view });
      expect(res.status, view).toBe(200);
      expect((await res.json()).settings.planView).toBe(view);
      expect(await stored()).toEqual([view]);
      expect((await q.readingSettings(USER)).planView).toBe(view);
    }
  });

  it("any other value answers 400 and saves nothing", async () => {
    for (const view of ["byReason", "Recommended", "by reason", "", 1, true, null, ["by_reason"]]) {
      const res = await patch({ planView: view });
      expect(res.status, JSON.stringify(view)).toBe(400);
      expect(await res.json(), JSON.stringify(view)).toEqual({ error: "planView is recommended or by_reason" });
    }
    // One good field never carries a bad view.
    expect((await patch({ minutesPerDay: 60, planView: "list" })).status).toBe(400);
    expect(await rows()).toHaveLength(0);
  });

  it("the database refuses any other value too (its CHECK)", async () => {
    await expect(sql`INSERT INTO reading_settings (user_id, plan_view) VALUES (${USER}, 'list')`)
      .rejects.toMatchObject({ code: "23514" });
  });
});

describe("the volume map line (AC-4)", () => {
  it("counts rules and distinct series: 3 rules over 2 series", async () => {
    expect(await q.volumeMapCounts()).toEqual({ rules: 0, series: 0 });
    await sql`INSERT INTO volume_rules (series, year) VALUES ('X-Men', 1991), ('X-Men', 2019), ('Avengers', 2018)`;
    expect(await q.volumeMapCounts()).toEqual({ rules: 3, series: 2 });
  });
});

describe("the year figure", () => {
  it("is minutes × words a minute × the days in the year, 366 in a leap year", () => {
    expect(wordsPerYear({ minutesPerDay: 60, wordsPerMinute: 185 }, 2027)).toBe(60 * 185 * 365);
    expect(wordsPerYear({ minutesPerDay: 45, wordsPerMinute: 185 }, 2028)).toBe(45 * 185 * 366);
    expect(wordsPerYear({ minutesPerDay: 45, wordsPerMinute: 185 }, 2100)).toBe(45 * 185 * 365);
  });
});

describe("the Stepper (AC-3, AC-5)", () => {
  const stepper = (value: number, extra: Partial<React.ComponentProps<typeof Stepper>> = {}) =>
    renderToString(<Stepper label="Minutes a day" value={value} min={1} max={600} step={1} onChange={() => {}} {...extra} />);

  it("is a named group of two real buttons and an output", () => {
    const html = stepper(45);
    expect(html).toMatch(/role="group"[^>]*aria-label="Minutes a day"|aria-label="Minutes a day"[^>]*role="group"/);
    expect(html).toMatch(/<button[^>]*type="button"[^>]*aria-label="Decrease minutes a day"/);
    expect(html).toMatch(/<button[^>]*type="button"[^>]*aria-label="Increase minutes a day"/);
    expect(html).toMatch(/<output[^>]*>45<\/output>/);
    // The number is a button named for its row (2.0b); it is typed into, not a bare output.
    expect(html).toMatch(/<button[^>]*type="button"[^>]*aria-label="45, edit minutes a day"[^>]*>45<\/button>/);
    expect(html).not.toContain("<input");
    expect(html).not.toContain("aria-disabled");
    expect(html).not.toMatch(/\sdisabled(=|\s|>)/);
  });

  it("the − at the lower bound is aria-disabled with a visible reason, never disabled", () => {
    const html = stepper(1);
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(1);
    expect(html).not.toMatch(/\sdisabled(=|\s|>)/);
    const decrease = html.match(/<button[^>]*aria-label="Decrease minutes a day"[^>]*>/)![0];
    expect(decrease).toContain('aria-disabled="true"');
    const reasonId = decrease.match(/aria-describedby="([^"]+)"/)![1];
    expect(html).toMatch(new RegExp(`<[a-z]+[^>]*id="${reasonId}"[^>]*>[^<]*lowest[^<]*1`));
    expect(html.match(/<button[^>]*aria-label="Increase minutes a day"[^>]*>/)![0]).not.toContain("aria-disabled");
  });

  it("the + at the upper bound is aria-disabled with its reason", () => {
    const html = stepper(600);
    const increase = html.match(/<button[^>]*aria-label="Increase minutes a day"[^>]*>/)![0];
    expect(increase).toContain('aria-disabled="true"');
    expect(html).toContain("highest is 600");
    expect(html.match(/<button[^>]*aria-label="Decrease minutes a day"[^>]*>/)![0]).not.toContain("aria-disabled");
  });
});

describe("the screen reads the row live (AC-2)", () => {
  it("shows the saved value in the stepper and the year figure beside it", async () => {
    const render = async () => {
      const Page = (await import("../src/app/settings/page")).default;
      return renderToStaticMarkup(<UndoProvider>{await Page()}</UndoProvider>);
    };
    const before = await render();
    expect(before).toMatch(/aria-label="Minutes a day"[\s\S]*?<output[^>]*>45<\/output>/);
    expect(before).toContain("At 45 minutes a day");
    expect(before.match(/<h1/g)).toHaveLength(1);

    await patch({ minutesPerDay: 60 });
    const after = await render();
    expect(after).toMatch(/aria-label="Minutes a day"[\s\S]*?<output[^>]*>60<\/output>/);
    expect(after).toContain("At 60 minutes a day");
    const year = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric" }).format(new Date()));
    const days = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
    expect(after).toContain(`${((60 * 185 * days) / 1e6).toFixed(1)}M`);
  });

  it("draws Appearance with a Show covers switch, on with no cookie and off with ledger_covers=off (task 4.3, AC-4)", async () => {
    const Page = (await import("../src/app/settings/page")).default;
    const render = async () => renderToStaticMarkup(<UndoProvider>{await Page()}</UndoProvider>);
    const sw = (html: string) => html.match(/<button[^>]*role="switch"[^>]*>/)![0];
    const on = await render();
    expect(on).toMatch(/<h2[^>]*>Appearance<\/h2>/);
    expect(on).toMatch(/id="[^"]+">Show covers<\/span>/);
    expect(sw(on)).toContain('aria-checked="true"');
    expect(on.match(/role="switch"/g)).toHaveLength(1);
    cookieJar.set("ledger_covers", "off");
    expect(sw(await render())).toContain('aria-checked="false"');
    cookieJar.set("ledger_covers", "garbage");
    expect(sw(await render())).toContain('aria-checked="true"');
  });

  it("draws Start on in Appearance with the stored choice on the first paint, and writes nothing to the database (task 6.25, AC-4)", async () => {
    const Page = (await import("../src/app/settings/page")).default;
    const render = async () => renderToStaticMarkup(<UndoProvider>{await Page()}</UndoProvider>);
    const chip = (html: string) => html.match(/<button[^>]*aria-label="Start on: ([^"]*)"[^>]*>([^<]*)</);
    const none = await render();
    expect(none).toMatch(/<span class="k">Start on<\/span>/);
    expect(chip(none)?.[1]).toBe("Last used");
    expect(chip(none)?.[2]).toBe("Last used");
    // The Appearance group holds the row, after Show covers.
    expect(none.indexOf("Show covers")).toBeLessThan(none.indexOf(">Start on<"));
    expect(none.indexOf("Appearance")).toBeLessThan(none.indexOf(">Start on<"));
    expect(none.indexOf(">Start on<")).toBeLessThan(none.indexOf("Data"));
    // The choices are drawn only when it is open, so the first paint carries the chip alone.
    expect(none).not.toContain('role="group" aria-label="Start on"');
    cookieJar.set("ledger_start", "books");
    expect(chip(await render())?.[1]).toBe("Books");
    cookieJar.set("ledger_start", "watch");
    expect(chip(await render())?.[1]).toBe("Watch");
    cookieJar.set("ledger_start", "music");
    expect(chip(await render())?.[1]).toBe("Music");
    cookieJar.set("ledger_start", "garbage");
    expect(chip(await render())?.[1]).toBe("Last used");
    cookieJar.set("ledger_start", "__proto__");
    expect(chip(await render())?.[1]).toBe("Last used");
    expect(await rows()).toHaveLength(0);
  });

  it("draws Parked with Review parked items: Monthly · Quarterly · Never, Quarterly chosen by default, the column's default (task 5.15, TASK-110, AC-4, AC-5)", async () => {
    const [col] = await sql`
      SELECT column_default FROM information_schema.columns
      WHERE table_name = 'reading_settings' AND column_name = 'parked_review'`;
    expect(col.column_default).toBe(`'${DEFAULT_PARKED_CADENCE}'::text`);
    const Page = (await import("../src/app/settings/page")).default;
    const render = async () => renderToStaticMarkup(<UndoProvider>{await Page()}</UndoProvider>);
    const group = (html: string) => {
      const label = html.match(/<span class="k" id="([^"]+)">Review parked items<\/span>/);
      expect(label, "the row's label").not.toBeNull();
      const seg = html.match(new RegExp(`<span class="seg" role="group" aria-labelledby="${label![1]}"[^>]*>([\\s\\S]*?)</span>`));
      expect(seg, "a group named by the label").not.toBeNull();
      return [...seg![1].matchAll(/<button type="button" aria-pressed="(true|false)">([^<]+)<\/button>/g)].map((m) => [m[2], m[1]]);
    };
    const first = await render();
    expect(first).toMatch(/<h2[^>]*>Parked<\/h2>/);
    expect(group(first)).toEqual([["Monthly", "false"], ["Quarterly", "true"], ["Never", "false"]]);
    expect(await sql`SELECT 1 FROM reading_settings`).toHaveLength(0);

    expect((await patch({ parkedReview: "monthly" })).status).toBe(200);
    expect(group(await render())).toEqual([["Monthly", "true"], ["Quarterly", "false"], ["Never", "false"]]);
  });

  it("draws Plan with Open the next quarter: 2 weeks before it starts, a stepper of 0-12, and what is stored after (task 5.34, TASK-211, AC-4)", async () => {
    const Page = (await import("../src/app/settings/page")).default;
    const render = async () => renderToStaticMarkup(<UndoProvider>{await Page()}</UndoProvider>);
    const first = await render();
    expect(first).toMatch(/<h2[^>]*>Plan<\/h2>/);
    // Under Parked, in the same column.
    expect(first.indexOf(">Plan</h2>")).toBeGreaterThan(first.indexOf(">Parked</h2>"));
    expect(first).toContain('<span class="k">Open the next quarter</span><span class="small faint">2 weeks before it starts</span>');
    expect(first).toMatch(/role="group" aria-label="Weeks before the next quarter"/);
    expect(first).toContain('aria-label="Decrease weeks before the next quarter"');
    expect(await sql`SELECT 1 FROM reading_settings`).toHaveLength(0);

    expect((await patch({ planOpensWeeks: 0 })).status).toBe(200);
    expect(await render()).toContain('<span class="small faint">On its first day</span>');
    // At the bound the stepper says why it goes no lower, in sight.
    expect(await render()).toContain("The lowest is 0");
  });

  it("draws Suggest authors read in the past under Open the next quarter: 3 years, a stepper of 1-20, and what is stored after (task 5.38, TASK-223, AC-3)", async () => {
    const Page = (await import("../src/app/settings/page")).default;
    const render = async () => renderToStaticMarkup(<UndoProvider>{await Page()}</UndoProvider>);
    const first = await render();
    expect(first).toContain('<span class="k">Suggest authors read in the past</span><span class="small faint">3 years</span>');
    expect(first).toMatch(/role="group" aria-label="Years back for authors you(&#x27;|')ve read"/);
    // Under Open the next quarter, in the same group.
    expect(first.indexOf("Suggest authors read in the past")).toBeGreaterThan(first.indexOf("Open the next quarter"));
    expect(first.indexOf("Suggest authors read in the past")).toBeLessThan(first.indexOf(">Appearance</h2>"));

    expect((await patch({ suggestAuthorYears: 1 })).status).toBe(200);
    const after = await render();
    expect(after).toContain('<span class="small faint">1 year</span>');
    // At the bound the stepper says why it goes no lower, in sight.
    expect(after).toContain("The lowest is 1");
  });

  it("draws the volume map line and Export everything as a plain link", async () => {
    await sql`INSERT INTO volume_rules (series, year) VALUES ('X-Men', 1991), ('X-Men', 2019), ('Avengers', 2018)`;
    const Page = (await import("../src/app/settings/page")).default;
    const html = renderToStaticMarkup(<UndoProvider>{await Page()}</UndoProvider>);
    expect(html).toContain("3 rules · 2 series");
    expect(html).toMatch(/<a [^>]*href="\/api\/export"[^>]*>Download<\/a>/);
    expect(html).toContain("Export everything");
  });
});
