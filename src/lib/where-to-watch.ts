/**
 * Where to watch in words (task 8.9, TASK-205; F-54; D-74, MR-Q22; frames B1, B20 and B22): a title's stored US
 * snapshot (TASK-204's `title_provider_checks` and `title_providers`) as the sheet's row and the dashboard hero's
 * line say it. Pure: what is stored and a "now", never a TMDB call (ui.md; the refresh is the owner's tap).
 *
 * - Never checked (no check row): *Not checked yet*.
 * - Checked, nothing listed: *Not streaming · checked 3 Oct* (the check row with no provider rows).
 * - Listed: the services it streams on (flatrate, free, ads), then *Rent or buy: …* for the ones that only rent
 *   or sell it, with the check's Eastern day, *Netflix · as of 3 Oct*.
 * - A check more than `STALE_AFTER_DAYS` old is out of date: the screen greys and strikes the names and says
 *   *out of date* in words, never by grey alone.
 */
import { easternDay } from "@/lib/finish-date";
import { dayWhen } from "@/lib/format";

/** A snapshot older than this many days is out of date (B22). */
export const STALE_AFTER_DAYS = 30;

/** The kinds that mean "watch it there now": the ones the list's filter reads (TASK-205's plan). */
export const STREAM_KINDS = ["flatrate", "free", "ads"] as const;

/** A title's US snapshot as the reads answer it: the check's time (null when never checked) and its rows. */
export type WhereSnapshot = { checked_at: string | null; providers: { provider: string; kind: string }[] };

/** The snapshot in words: the services in two groups, the check's day, and whether it is out of date. */
export type WhereView = { checked: boolean; stale: boolean; asOf: string | null; streams: string[]; paid: string[] };

const DAY_MS = 86_400_000;

export function whereToWatch(s: WhereSnapshot, now: Date = new Date()): WhereView {
  if (!s.checked_at) return { checked: false, stale: false, asOf: null, streams: [], paid: [] };
  const at = new Date(s.checked_at);
  const stale = now.getTime() - at.getTime() > STALE_AFTER_DAYS * DAY_MS;
  const streams: string[] = [];
  const paid: string[] = [];
  for (const p of s.providers) {
    if ((STREAM_KINDS as readonly string[]).includes(p.kind)) {
      if (!streams.includes(p.provider)) streams.push(p.provider);
    }
  }
  for (const p of s.providers) {
    if (!(STREAM_KINDS as readonly string[]).includes(p.kind) && !streams.includes(p.provider) && !paid.includes(p.provider)) {
      paid.push(p.provider);
    }
  }
  return { checked: true, stale, asOf: dayWhen(easternDay(at), "exact", now), streams, paid };
}

/** Whether the snapshot lists anything at all. */
export const listed = (v: WhereView) => v.streams.length + v.paid.length > 0;

/**
 * The hero's one line (B1: *Where to watch: Disney+ · as of 3 Nov*, after its label): the streaming services, or
 * *Rent or buy* when it only rents or sells; *Not streaming · checked 3 Nov*; *Not checked yet*; and
 * *· out of date* after a check more than 30 days old.
 */
export function whereLine(v: WhereView): string {
  if (!v.checked) return "Not checked yet";
  const words = v.streams.length ? `${v.streams.join(", ")} · as of ${v.asOf}`
    : v.paid.length ? `Rent or buy · as of ${v.asOf}`
      : `Not streaming · checked ${v.asOf}`;
  return v.stale ? `${words} · out of date` : words;
}
