/**
 * Check for new seasons in words (task 8.9, TASK-203; F-54; D-74, MR-Q8, MR-Q22; frames B7, B8, B15 in
 * design/MR-B1-Watch-dashboard-2.dc.html). Pure and client-safe: which shows are still running, *Checked 3 days
 * ago* from a stored `titles.fetched_at`, and the toast that names what a check found. Nothing here asks TMDB
 * (ui.md): the check is the owner's press (`POST /api/watch/seasons`).
 */
import { easternDay, today } from "@/lib/finish-date";

/** TMDB's `status` for a show that will never have another season: the check skips these (AC-2). */
export const ENDED_STATUSES = ["Ended", "Canceled"] as const;

/** Whether a show can still gain a season: not Ended or Canceled. A show whose status is unknown counts as running. */
export function stillRunning(tmdbStatus: string | null | undefined): boolean {
  return !(ENDED_STATUSES as readonly (string | null | undefined)[]).includes(tmdbStatus);
}

/** Titles one request asks for at most (the route's bound, as TASK-204's). */
export const SEASONS_BULK_LIMIT = 50;

const HOUR_MS = 3_600_000;

/** Whole Eastern days from `from` to `to`, both `YYYY-MM-DD`. */
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/**
 * The grey line's date: *Not checked yet*, *Checked just now* (under an hour), *Checked today*, *yesterday*,
 * *Checked 3 days ago*, by the Eastern day (D-67). A stamp in the future (a clock off) reads *just now*.
 */
export function checkedWords(at: string | Date | null | undefined, now: Date = new Date()): string {
  if (!at) return "Not checked yet";
  const when = typeof at === "string" ? new Date(at) : at;
  if (Number.isNaN(when.getTime())) return "Not checked yet";
  if (now.getTime() - when.getTime() < HOUR_MS) return "Checked just now";
  const days = daysBetween(easternDay(when), today(now));
  if (days <= 0) return "Checked today";
  if (days === 1) return "Checked yesterday";
  return `Checked ${days} days ago`;
}

/** One show a check found new seasons for: the season numbers added, and whether it left *Waiting* for *Watching*. */
export type FoundShow = {
  titleId: string;
  name: string;
  /** The season numbers the check added, ascending. */
  seasons: number[];
  /** It was caught up and now has a season to watch: it is back under *Watching* (derived, never stored). */
  back: boolean;
  /** The first season not watched, when `back`. */
  next: number | null;
};

/** The toast a check raises: B8's *Severance season 3 is out.* with *Severance is back in Watching · S3 next*. */
export type Found = { label: string; detail?: string };

const seasonList = (ns: number[]) => ns.length === 1 ? `season ${ns[0]}`
  : `seasons ${ns.slice(0, -1).join(", ")} and ${ns[ns.length - 1]}`;

/** What the check found, in words; null when nothing is new (the line says *No new seasons.* then). */
export function foundWords(found: FoundShow[]): Found | null {
  if (found.length === 0) return null;
  if (found.length === 1) {
    const [s] = found;
    return {
      label: `${s.name} ${seasonList(s.seasons)} ${s.seasons.length === 1 ? "is" : "are"} out.`,
      ...(s.back && { detail: `${s.name} is back in Watching${s.next !== null ? ` · S${s.next} next` : ""}` }),
    };
  }
  return {
    label: `New seasons for ${found.length} shows.`,
    detail: found.map((s) => `${s.name} ${s.seasons.map((n) => `S${n}`).join(", ")}`).join(" · "),
  };
}

/** The line under a check that found nothing, or that could not finish, or the count of shows it asked. */
export function nothingNew(checked: number): string {
  return checked === 0 ? "No shows to check." : "No new seasons.";
}

/** A check that failed, in words: TMDB's rate with its wait, no key, or TMDB down. */
export function seasonsFailureWords(status: number, retryIn?: number): string {
  if (status === 429) return `TMDB asked us to slow down. Try again in ${retryIn ?? 1} s.`;
  if (status === 503) return "New seasons can't be checked: no TMDB key is set.";
  return "TMDB didn't answer. Try again.";
}
