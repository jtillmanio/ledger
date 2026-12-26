import { ZONE } from "@/lib/finish-date";

/** "1997-2002", "2019", or null when the run has no dated issues yet. */
export function yearSpan(start: number | null, end: number | null): string | null {
  if (start == null) return null;
  return end != null && end !== start ? `${start}-${end}` : `${start}`;
}

// The label parse run_span uses (etl/views.sql): a series, then `#` and a number.
const NUMBERED = /^(.+?)\s*#\s*(-?[0-9]+(\.[0-9]+)?)\s*$/;

/** True when every label is a numbered issue of one series ("Uncanny X-Men
 * (1963) #141"), so an issue can go by its number alone. A label that isn't
 * numbered ("Dark Reign: The Cabal") makes a run multi-series (M-10). */
export function singleSeries(labels: string[]): boolean {
  const series = labels.map((l) => NUMBERED.exec(l)?.[1].trim());
  return series.length > 0 && series.every((s) => s !== undefined && s === series[0]);
}

/** "#141" on a single-series run, otherwise the full label (M-10): the mark
 * names the issue, never its reading-order position. */
export function issueName(label: string, single: boolean): string {
  const m = single ? NUMBERED.exec(label) : null;
  return m ? `#${m[2]}` : label;
}

export type Precision = "exact" | "approximate" | "none";

const monthYear = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: ZONE });
const monthOfDay = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** "Mar 2025", "~Mar 2025" for a guessed date, or null for a read with no known
 * date: `none` never renders a date (data model 2.17). A moment (a comic's
 * `completed_at`) is shown in Eastern (task 1.16); a bare calendar day (a book's
 * `finished_on`) is that day, whatever the zone. Formatted on the server so the
 * client never re-formats it in another time zone. */
export function readWhen(at: Date | string | null, precision: Precision): string | null {
  if (at == null || precision === "none") return null;
  const text = typeof at === "string" && DAY.test(at)
    ? monthOfDay.format(new Date(`${at}T00:00:00Z`))
    : monthYear.format(new Date(at));
  return precision === "approximate" ? `~${text}` : text;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A book's start or finish day as a row says it (task 1.17; the feel pass's
 * *Started 21 Sep*): `21 Sep`, `21 Sep 2025` outside this year, `~2025` for a
 * Year only (its July 1st, `approximate`), `~Sep 2025` for another guess, and
 * null for `none`. A bare calendar day, so no time zone moves it; "this year"
 * is the Eastern one (task 1.16). */
export function dayWhen(on: string | null, precision: Precision, now = new Date()): string | null {
  if (on == null || precision === "none") return null;
  const [y, m, d] = on.split("-");
  if (precision === "approximate") return m === "07" && d === "01" ? `~${y}` : `~${MONTHS[Number(m) - 1]} ${y}`;
  const thisYear = new Intl.DateTimeFormat("en-CA", { year: "numeric", timeZone: ZONE }).format(now);
  return `${Number(d)} ${MONTHS[Number(m) - 1]}${y === thisYear ? "" : ` ${y}`}`;
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December",
];

/** A `YYYY-MM` release month as its heading says it, *December 2026* (task 5.7); a malformed one prints as stored. */
export function releaseMonth(ym: string): string {
  const [, y, m] = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(ym) ?? [];
  return y ? `${MONTH_NAMES[Number(m) - 1]} ${y}` : ym;
}

/** A day's month as a row says it, `Mar 2024` (task 8.8: when a title was added); a malformed day prints as stored. */
export function monthWhen(on: string): string {
  const [, y, m] = /^(\d{4})-(0[1-9]|1[0-2])-\d{2}$/.exec(on) ?? [];
  return y ? `${MONTHS[Number(m) - 1]} ${y}` : on;
}

/** A release date as a row says it, `17 Nov` (`17 Nov 2027` outside this year): a well-formed day through `dayWhen`, else as stored. */
export function releaseDay(on: string, now = new Date()): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(on) ? (dayWhen(on, "exact", now) ?? on) : on;
}

/** The Eastern day a moment fell on, `2026-09-14` (task 1.16): what `dayWhen` takes. */
const easternDay = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: ZONE });

/** When a year was accepted as a stretch year (task 2.7): its Eastern day as a row says it, `14 Sep`
 * (`14 Sep 2026` outside this year). `at` is the stored moment, as ISO. */
export function acceptedDay(at: string, now = new Date()): string {
  return dayWhen(easternDay.format(new Date(at)), "exact", now)!;
}

/** Days taken (task 1.17), computed by the query, never stored: `16 days`,
 * `1 day`, `same day`; null when either end isn't an exact day. */
export function readDays(days: number | null): string | null {
  if (days == null) return null;
  return days === 0 ? "same day" : `${days} ${days === 1 ? "day" : "days"}`;
}

/** A book row's dates (task 1.17): while Reading or Listening, `Started 21 Sep`; once Read,
 * `Started 1 Mar · finished 17 Mar · 16 days`. Null with no dated start: the
 * status badge already says when it was read. */
export function bookDates(b: {
  status: string; started_on: string | null; started_on_precision: Precision;
  finished_on: string | null; finished_on_precision: Precision; days_taken: number | null;
}, now = new Date()): string | null {
  const start = dayWhen(b.started_on, b.started_on_precision, now);
  if (!start || (b.status !== "reading" && b.status !== "listening" && b.status !== "read")) return null;
  const finish = b.status === "read" ? dayWhen(b.finished_on, b.finished_on_precision, now) : null;
  return [`Started ${start}`, finish && `finished ${finish}`, finish && readDays(b.days_taken)]
    .filter(Boolean).join(" · ");
}

/**
 * A run's span (task 1.17, data model 2.18), from `run_state.started_at` and
 * its latest dated read, each with its precision: `Started Mar 2026` while
 * unread placements remain (no end given), `Mar–Sep 2026` once it is read,
 * `Dec 2025–Feb 2026` across a year, `Mar 2026` in one month. A guessed end
 * keeps its `~`. Null when no read is dated: `none` reads count toward neither.
 */
export function runSpan(
  start: Date | string | null, startPrecision: Precision,
  end: Date | string | null = null, endPrecision: Precision = "none",
): string | null {
  const a = readWhen(start, startPrecision);
  if (!a) return null;
  const b = readWhen(end, endPrecision);
  if (!b) return `Started ${a}`;
  if (a === b) return a;
  const [am, ay] = a.split(" ");
  const [bm, by] = b.split(" ");
  return ay === by ? `${am}–${bm} ${by}` : `${a}–${b}`;
}

/**
 * A count of words as every screen says it (task 6.69, D-281 (4)): `387k`, `1M`, `1.2M`. The one formatter.
 * `card` is the Settings card's `3.0M`; `thousands` is the Rebalance sheet's grouped `3,585k`, whose
 * before and after would read alike in millions.
 */
export function formatWords(words: number, style?: "card" | "thousands"): string {
  const thousands = Math.round(words / 1000);
  if (style === "thousands") return `${thousands.toLocaleString("en-US")}k`;
  if (thousands < 1000) return `${thousands}k`;
  const millions = (words / 1_000_000).toFixed(1);
  return `${style === "card" ? millions : millions.replace(/\.0$/, "")}M`;
}

/** A list row's count, `387k`; null when the book has none (task 1.9). */
export function wordsK(words: number | null): string | null {
  return words ? formatWords(words) : null;
}

/** A film's runtime as the watch list prints it (task 8.3): `2h 49m`, `2h`, `45m`; null when unknown. */
export function runtimeWords(minutes: number | null): string | null {
  if (!minutes || minutes < 1) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** A show's length (task 8.3), from show_progress: `3 seasons · 28 episodes`; the seasons alone when no
 * episode count is known; null with no season. */
export function seasonsWords(seasons: number, episodes: number): string | null {
  if (seasons < 1) return null;
  return episodes > 0 ? `${plural(seasons, "season")} · ${plural(episodes, "episode")}` : plural(seasons, "season");
}

/** A show's derived progress (task 8.3, 2.20): `1 of 3 seasons`; null with no season. */
export function seasonProgress(watched: number, total: number): string | null {
  return total < 1 ? null : `${watched} of ${plural(total, "season")}`;
}

/** What a book's place line is built from; the ids, where a caller has them, make its names links (task 5.9). */
type PlaceOf = {
  universe: string | null; series: string | null; series_position: number | null;
  universe_id?: string | null; series_id?: string | null;
};

/**
 * One name on a book's place line (task 5.9, TASK-125): the author, the universe or the series, with the id
 * of its page (null when the caller has none: it draws as text), and a series' `#position` beside its name,
 * so a link carries the name alone.
 */
export type PlacePart = { kind: "author" | "universe" | "series"; id: string | null; name: string; position?: string };

/** A part as the line prints it: the name, then a series' `#n`. */
export const partText = (p: PlacePart) => (p.position ? `${p.name} ${p.position}` : p.name);

/**
 * Where a book belongs, as its row's second line says it (task 2.2j, D-134), in parts: the universe (D-90,
 * Calibre's superseries), then the series and `#position`: *Cosmere · Mistborn #4*. No universe, the
 * series alone (*Robot #2*); no series, the universe alone and unnumbered (*First Law World*); neither,
 * none. A series with no position drops the `#` (only a missing position does: a `0` prints `#0`), and a
 * whole-number position prints without a decimal (`#4`, not `#4.0`). The universe is dropped when the
 * series name already contains it, case-insensitively (*Magic Tree House #3*). The subseries is not on
 * this line (2.2g draws it in Now). The one home of the line's rule: `bookPlace` prints it, `BookPlace`
 * draws it with links.
 */
export function placeParts(b: PlaceOf): PlacePart[] {
  const { universe, series } = b;
  const inUniverse: PlacePart | null = universe ? { kind: "universe", id: b.universe_id ?? null, name: universe } : null;
  if (!series) return inUniverse ? [inUniverse] : [];
  const inSeries: PlacePart = {
    kind: "series", id: b.series_id ?? null, name: series,
    ...(b.series_position != null && { position: `#${Number(b.series_position)}` }),
  };
  if (!inUniverse || series.toLowerCase().includes(inUniverse.name.toLowerCase())) return [inSeries];
  return [inUniverse, inSeries];
}

/** The second line's parts: the author, then where the book belongs (`placeParts`). */
export function subParts(b: PlaceOf & { author: string | null; author_id?: string | null }): PlacePart[] {
  const by: PlacePart[] = b.author ? [{ kind: "author", id: b.author_id ?? null, name: b.author }] : [];
  return [...by, ...placeParts(b)];
}

/** Where a book belongs, as text (`placeParts`): *Cosmere · Mistborn #4*, or `""`. */
export function bookPlace(b: PlaceOf): string {
  return placeParts(b).map(partText).join(" · ");
}

/** A book's second line on every books screen: the author, then where it belongs (`bookPlace`; tasks 1.9, 2.2j). */
export function bookSub(b: PlaceOf & { author: string | null }): string {
  return subParts(b).map(partText).join(" · ");
}

const OWNED_WORDS = { physical: "Physical", audio: "Audiobook", ebook: "Ebook" } as const;

/**
 * What you own of a book, as the Library row's sub-line ends (task 5.17, D-132):
 * *Physical · Audiobook · Ebook*, as they apply, in `listBooks`'s order; empty
 * for none. The Library and the book's own sheet say it, so it isn't part of `bookSub`.
 */
export function ownedWords(owned: readonly (keyof typeof OWNED_WORDS)[] | undefined): string {
  return (owned ?? []).map((o) => OWNED_WORDS[o]).join(" · ");
}

/** A plan quarter as people say it: `2027-Q1` is `Q1 2027`. The period is the database's; this only reads it for display. */
export function quarterName(period: string): string {
  const [year, q] = period.split("-");
  return q ? `${q} ${year}` : year;
}

const PLACE: Record<string, string> = {
  someday: "Someday", on_deck: "On deck", reading: "Reading", listening: "Listening", read: "Read", dnf: "DNF",
  unlisted: "Unlisted", parked: "Parked",
};

/**
 * Where a library book sits, as a search result's one tag says it (task 1.22):
 * a to-read book's level from `to_read_level` (*Q1 2027*, *2027*, *On deck*,
 * *Someday*), else its status (*Reading*, *Read*, *DNF*, *Unlisted*, *Parked*:
 * task 5.15), and *Not
 * on your list* with no status. Calibre is named only where it tells you
 * something, a book it has that isn't on your list: *Unlisted · Calibre*.
 */
export function placeTag(b: { status: string | null; level: string | null; period: string | null; calibre: boolean }): string {
  if (b.status === null) return "Not on your list";
  if (b.status === "to_read") {
    if ((b.level === "quarter" || b.level === "year") && b.period) return quarterName(b.period);
    return PLACE[b.level ?? "someday"] ?? "Someday";
  }
  if (b.status === "unlisted" && b.calibre) return "Unlisted · Calibre";
  return PLACE[b.status] ?? b.status;
}

/** A book's reads and listens, counted apart (task 1.23, owner 2026-10-31):
 * `Read 2× · Listened 1×`, each part only above zero; null with neither. */
export function readSummary({ reads, listens }: { reads: number; listens: number }): string | null {
  return [reads > 0 && `Read ${reads}×`, listens > 0 && `Listened ${listens}×`].filter(Boolean).join(" · ") || null;
}

/** The headphones glyph's name (task 1.23): *Listening* while the book is being
 * listened to, *Listened* once it has a listen, whatever its other reads; null,
 * no glyph, for a book only ever read on the page. */
export function listenGlyph(status: string | null, listened: boolean): "Listening" | "Listened" | null {
  if (status === "listening") return "Listening";
  return listened ? "Listened" : null;
}

/** A position as the row prints it: whole numbers without a decimal, *2.5* as it is, nothing when there is none. */
export const positionText = (n: number | null) => (n === null ? null : `#${Number(n)}`);
