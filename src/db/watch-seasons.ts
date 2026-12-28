/**
 * Check for new seasons (task 8.9, TASK-203; F-54; data model 2.5b, 2.20; D-74, MR-Q8): the owner's press
 * re-reads `/tv/{id}` for each show that is still running (`tmdb_status` not *Ended* or *Canceled*, a status
 * not yet known counting as running), through the catalog's own write (`writeTitle`, TASK-183). That adds the
 * seasons TMDB now lists, updates `tmdb_status` and stamps `titles.fetched_at`, the line's *Checked 3 days ago*;
 * it writes no `title_status` or `season_status` row and deletes no season, so everything marked stays as it
 * was and a new season turns a `caught_up` show back to `watching` by `show_progress`, never by a write.
 *
 * Never on a page render (ui.md). A read that fails writes nothing, and one 429 stops the run cleanly: what
 * was answered is saved, the rest comes back as `remaining` with TMDB's wait.
 */
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { readTitle } from "@/lib/tmdb";
import { ENDED_STATUSES, SEASONS_BULK_LIMIT, type FoundShow } from "@/lib/watch-seasons";
import { db, titles } from "./index";
import { writeTitle } from "./watch-catalog";
import type { Tx } from "./write-base";

export { SEASONS_BULK_LIMIT };

/** Shows asked of TMDB at once: it allows about 50 requests a second (as `refreshProviders`). */
const BATCH = 10;

export type SeasonsFailure = { titleId: string; reason: "not_found" | "ended" | "failed" | "unconfigured" };

export type SeasonsAnswer = {
  /** Shows the check was asked to read: the live, still-running ones among those named (or all of them). */
  total: number;
  /** Shows read and saved. */
  checked: number;
  /** The shows that gained a season, in the order asked. */
  found: FoundShow[];
  /** Shows not read and not worth asking again now: no such live show, an ended one, or TMDB failed. */
  failed: SeasonsFailure[];
  /** Shows not read because TMDB's rate was reached: ask again after `retryIn` seconds. */
  remaining: string[];
  retryIn?: number;
};

type Candidate = { id: string; tmdbId: number };

/**
 * The live shows still running, by name; narrowed to `ids` when given. An id that names no live show, or an
 * ended one, is reported in `failed` rather than asked of TMDB.
 */
async function running(ids?: string[]): Promise<{ queue: Candidate[]; failed: SeasonsFailure[] }> {
  const live = await db.select({ id: titles.id, tmdbId: titles.tmdbId, status: titles.tmdbStatus }).from(titles)
    .where(and(eq(titles.kind, "tv"), isNull(titles.deletedAt), ids ? inArray(titles.id, ids) : undefined))
    .orderBy(titles.id);
  const isRunning = (s: string | null) => s === null || !(ENDED_STATUSES as readonly string[]).includes(s);
  const byId = new Map(live.map((r) => [r.id, r]));
  const order = ids ?? live.map((r) => r.id);
  const queue: Candidate[] = [];
  const failed: SeasonsFailure[] = [];
  for (const id of order) {
    const r = byId.get(id);
    if (!r) failed.push({ titleId: id, reason: "not_found" });
    else if (!isRunning(r.status)) failed.push({ titleId: id, reason: "ended" });
    else queue.push({ id: r.id, tmdbId: r.tmdbId });
  }
  // Without ids the ended shows were never asked about: they are not "failed".
  return { queue, failed: ids ? failed : [] };
}

type State = { numbers: number[]; state: string | null; next: number | null };

/** A show's stored season numbers (season 0, TMDB's Specials, aside) and its derived state, read in `tx`. */
async function stateOf(tx: Tx, id: string): Promise<State> {
  const rows = await tx.execute<{ numbers: number[]; state: string | null; next_season: number | null }>(sql`
    SELECT COALESCE((SELECT array_agg(season_number ORDER BY season_number) FROM seasons
                     WHERE title_id = ${id} AND season_number >= 1), '{}') AS numbers,
           sp.state, sp.next_season
    FROM show_progress sp WHERE sp.title_id = ${id}`);
  const r = rows[0];
  return { numbers: r?.numbers ?? [], state: r?.state ?? null, next: r?.next_season ?? null };
}

/**
 * Save one show's answer and say what it added. One transaction: the title's row is locked first, so two
 * checks of one show take turns, and a show removed meanwhile is `null` (nothing written).
 */
async function save(id: string, answer: Parameters<typeof writeTitle>[1]): Promise<FoundShow | null | "gone"> {
  return db.transaction(async (tx) => {
    const [row] = await tx.select({ id: titles.id, name: titles.name }).from(titles)
      .where(and(eq(titles.id, id), isNull(titles.deletedAt))).for("update");
    if (!row) return "gone";
    const before = await stateOf(tx, id);
    await writeTitle(tx, answer);
    const after = await stateOf(tx, id);
    const added = after.numbers.filter((n) => !before.numbers.includes(n));
    if (added.length === 0) return null;
    const back = before.state === "caught_up" && after.state === "watching";
    return { titleId: id, name: answer.title.name, seasons: added, back, next: back ? after.next : null };
  });
}

/**
 * Check every running show, or the ones named (`titleIds`): ten read at a time, each answer saved in its own
 * transaction. Answers what was found; a 429 stops the run with the rest in `remaining`.
 */
export async function checkSeasons(titleIds?: string[]): Promise<SeasonsAnswer> {
  const ids = titleIds ? [...new Set(titleIds)] : undefined;
  const { queue, failed } = await running(ids);
  const total = queue.length + failed.length;
  const found: FoundShow[] = [];
  const remaining: string[] = [];
  let checked = 0;
  let retryIn: number | null = null;

  for (let i = 0; i < queue.length && retryIn === null; i += BATCH) {
    const batch = queue.slice(i, i + BATCH);
    const answers = await Promise.all(batch.map((t) => readTitle("tv", t.tmdbId)));
    for (const [j, a] of answers.entries()) {
      const t = batch[j];
      if (a.status === "ok") {
        // A save that fails (the show hard-deleted meanwhile) is that show's failure, not the whole run's.
        try {
          const saved = await save(t.id, a.title);
          if (saved === "gone") failed.push({ titleId: t.id, reason: "not_found" });
          else {
            checked++;
            if (saved) found.push(saved);
          }
        } catch {
          failed.push({ titleId: t.id, reason: "failed" });
        }
      } else if (a.status === "rate_limited") {
        remaining.push(t.id);
        retryIn = Math.max(retryIn ?? 0, a.retryIn);
      } else {
        failed.push({ titleId: t.id, reason: a.reason });
      }
    }
    if (retryIn !== null) remaining.push(...queue.slice(i + BATCH).map((t) => t.id));
  }

  return { total, checked, found, failed, remaining, ...(retryIn !== null && { retryIn }) };
}

