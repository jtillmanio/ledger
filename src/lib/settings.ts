// Reading settings (task 2.0, F-21): the inputs the capacity figures read. The
// defaults are `reading_settings`' column defaults (a user with no row reads
// them; `test/settings.test.tsx` compares them with the database), the bounds
// are what the write route accepts and the stepper stops at, and the year
// figure is shared by the Settings card and the tests. Nothing here is stored:
// the figure is derived from the three numbers (hard rule 2).
import { DEFAULT_WORDS_PER_PAGE } from "@/lib/book-add";
import { today } from "@/lib/finish-date";
import { isParkedCadence, type ParkedCadence } from "@/lib/parked";
import { PLAN_OPENS_BOUNDS } from "@/lib/plan-open";

export interface ReadingSettings {
  minutesPerDay: number;
  wordsPerMinute: number;
  wordsPerPage: number;
}
export type SettingKey = keyof ReadingSettings;
/**
 * A write may also name the parked review's cadence (task 5.15, TASK-110), a choice rather than a number, and
 * *Open the next quarter: N weeks before* (task 5.34, TASK-209), which has no stepper among the pace's until TASK-211,
 * and how many years back *From authors you've read* looks (task 5.38, TASK-219), whose field TASK-223 draws,
 * and the planning sheet's view (task 5.38c, TASK-225), whose switch TASK-226 draws.
 */
export type SettingsPatch = Partial<ReadingSettings> & {
  parkedReview?: ParkedCadence; planOpensWeeks?: number; suggestAuthorYears?: number; planView?: PlanView;
};
/** What a settings write answers: the pace, the cadence, the weeks, the years and the view, as stored. */
export type SavedSettings = ReadingSettings & {
  parkedReview: ParkedCadence; planOpensWeeks: number; suggestAuthorYears: number; planView: PlanView;
};

/**
 * The planning sheet's two views (task 5.38c, TASK-225, D-220): *Recommended*, one ranked list of what you follow,
 * authors you've read lately and On deck, or *By reason*, the headings. Remembered in `reading_settings.plan_view`,
 * whose default and CHECK these are.
 */
export const PLAN_VIEWS = ["recommended", "by_reason"] as const;
export type PlanView = (typeof PLAN_VIEWS)[number];
export const DEFAULT_PLAN_VIEW: PlanView = "recommended";
export const isPlanView = (v: unknown): v is PlanView => (PLAN_VIEWS as readonly unknown[]).includes(v);

export const DEFAULT_SETTINGS: ReadingSettings = {
  minutesPerDay: 45,
  wordsPerMinute: 185,
  wordsPerPage: DEFAULT_WORDS_PER_PAGE,
};

/** The range each setting takes and how far one press of the stepper moves it. */
export const SETTING_BOUNDS = {
  minutesPerDay: { min: 1, max: 600, step: 1 },
  wordsPerMinute: { min: 50, max: 1000, step: 5 },
  wordsPerPage: { min: 100, max: 1000, step: 5 },
} as const satisfies Record<SettingKey, { min: number; max: number; step: number }>;

export const SETTING_KEYS = Object.keys(SETTING_BOUNDS) as SettingKey[];

/**
 * *From authors you've read* (task 5.38, TASK-219, D-220): the planning suggestions list the unread books of an
 * author read in the past N years. The default is the column's (`reading_settings.suggest_author_years`), the
 * bounds its CHECK.
 */
export const DEFAULT_SUGGEST_AUTHOR_YEARS = 3;
export const SUGGEST_AUTHOR_YEARS_BOUNDS = { min: 1, max: 20, step: 1 } as const;

/** A novel's length for the card's *roughly N average novels*. */
export const WORDS_PER_NOVEL = 100_000;

/**
 * What `PATCH /api/settings` accepts: an object naming at least one setting, each pace setting an
 * integer inside its bound, `parkedReview` one of the three cadences, `planOpensWeeks` a whole number
 * of weeks from 0 to 12 (task 5.34), `suggestAuthorYears` a whole number of years from 1 to 20 (task
 * 5.38), `planView` one of `PLAN_VIEWS` (task 5.38c), and nothing else. One bad field refuses the lot, so a
 * write is all or nothing.
 */
export function parseSettingsPatch(body: unknown): { patch: SettingsPatch } | { error: string } {
  if (body === null || typeof body !== "object" || Array.isArray(body)) return { error: "send an object of settings" };
  const given = Object.entries(body);
  if (given.length === 0) return { error: "name at least one setting" };
  const patch: SettingsPatch = {};
  for (const [key, value] of given) {
    if (key === "parkedReview") {
      if (!isParkedCadence(value)) return { error: "parkedReview is monthly, quarterly or never" };
      patch.parkedReview = value;
      continue;
    }
    if (key === "planOpensWeeks") {
      const { min, max } = PLAN_OPENS_BOUNDS;
      if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
        return { error: `planOpensWeeks is a whole number from ${min} to ${max}` };
      }
      patch.planOpensWeeks = value;
      continue;
    }
    if (key === "suggestAuthorYears") {
      const { min, max } = SUGGEST_AUTHOR_YEARS_BOUNDS;
      if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
        return { error: `suggestAuthorYears is a whole number from ${min} to ${max}` };
      }
      patch.suggestAuthorYears = value;
      continue;
    }
    if (key === "planView") {
      if (!isPlanView(value)) return { error: `planView is ${PLAN_VIEWS.join(" or ")}` };
      patch.planView = value;
      continue;
    }
    if (!(SETTING_KEYS as string[]).includes(key)) return { error: `${key} is not a setting` };
    const { min, max } = SETTING_BOUNDS[key as SettingKey];
    if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
      return { error: `${key} is a whole number from ${min} to ${max}` };
    }
    patch[key as SettingKey] = value;
  }
  return { patch };
}

/** The Eastern calendar year, as the app's other dates (D-67). */
export const easternYear = (now = new Date()) => Number(today(now).slice(0, 4));

export const daysInYear = (year: number) => ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365);

/** Words you can read in `year` at this pace. */
export const wordsPerYear = (s: Pick<ReadingSettings, "minutesPerDay" | "wordsPerMinute">, year: number) =>
  s.minutesPerDay * s.wordsPerMinute * daysInYear(year);

/**
 * A year's (`quarter` null) or a quarter's capacity with nothing read in it, as `plan_capacity_on` gives it
 * (etl/views.sql; task 5.21, D-203): the period `today` (`YYYY-MM-DD`, the Eastern day) is in counts the
 * days left, today included; any other period the year's days, a quarter a quarter of them.
 */
export function periodCapacity(
  s: Pick<ReadingSettings, "minutesPerDay" | "wordsPerMinute">, year: number, quarter: number | null, today: string,
): number {
  const [y, m, d] = today.split("-").map(Number);
  const thisQuarter = Math.floor((m - 1) / 3) + 1;
  if (year !== y || (quarter !== null && quarter !== thisQuarter)) {
    return wordsPerYear(s, year) / (quarter === null ? 1 : 4);
  }
  // The period runs to the first of the next year or quarter; Date.UTC counts whole days with no clock change.
  const end = quarter === null ? Date.UTC(y + 1, 0, 1) : Date.UTC(y, thisQuarter * 3, 1);
  return s.minutesPerDay * s.wordsPerMinute * Math.round((end - Date.UTC(y, m - 1, d)) / 86_400_000);
}

/** `3.0M`, or `850k` under a million. */
export function formatWords(words: number): string {
  return words >= 1_000_000 ? `${(words / 1_000_000).toFixed(1)}M` : `${Math.round(words / 1000)}k`;
}

export const averageNovels = (words: number) => Math.round(words / WORDS_PER_NOVEL);
