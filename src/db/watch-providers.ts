/**
 * Where to watch (task 8.9, TASK-204; F-54; data model 2.20; D-74): a dated snapshot of where a title
 * streams, rents or sells in the US, from TMDB's `/watch/providers` (JustWatch's data). Refreshed only
 * when the owner asks, per title or in bulk (`POST /api/watch/providers`), never on a page render.
 *
 * A refresh replaces the title's `title_providers` rows for the region and stamps its
 * `title_provider_checks` row, both with the transaction's one `now()`, so an answer listing nothing is
 * still recorded as checked. A refresh that fails, or is rate-limited, writes nothing: the old snapshot
 * stays, with its old date.
 */
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { PROVIDER_REGION, readProviders, type ProviderRow, type TitleKind, type TmdbFailure } from "@/lib/tmdb";
import { db, titleProviderChecks, titleProviders, titles } from "./index";

/** Titles one bulk refresh is asked for at most (the route's bound). */
export const BULK_LIMIT = 50;
/** Titles asked of TMDB at once: it allows about 50 requests a second. */
const BATCH = 10;

export type Snapshot = { titleId: string; region: string; fetchedAt: Date; providers: ProviderRow[] };
export type RefreshAnswer = { status: "ok"; snapshot: Snapshot } | { status: "missing" } | TmdbFailure;
export type BulkAnswer = {
  total: number;
  /** Titles refreshed, in the order asked. */
  refreshed: string[];
  /** Titles not refreshed and not worth asking again now: no such live title, or TMDB failed. */
  failed: { titleId: string; reason: "not_found" | "failed" | "unconfigured" }[];
  /** Titles not refreshed because TMDB's rate was reached: ask again after `retryIn` seconds. */
  remaining: string[];
  retryIn?: number;
};

/**
 * Replace a title's snapshot for a region with these rows, in one transaction; returns the `fetched_at`
 * stamped on the rows and the check. The check is written first: its row lock makes two refreshes of
 * one title take turns, so the second's delete sees the first's rows.
 */
export async function saveProviders(titleId: string, region: string, providers: ProviderRow[]): Promise<Date> {
  return db.transaction(async (tx) => {
    const [{ fetchedAt }] = await tx.insert(titleProviderChecks)
      .values({ titleId, region, fetchedAt: sql`now()` })
      .onConflictDoUpdate({ target: [titleProviderChecks.titleId, titleProviderChecks.region], set: { fetchedAt: sql`now()` } })
      .returning({ fetchedAt: titleProviderChecks.fetchedAt });
    await tx.delete(titleProviders)
      .where(and(eq(titleProviders.titleId, titleId), eq(titleProviders.region, region)));
    if (providers.length) {
      await tx.insert(titleProviders)
        .values(providers.map((p) => ({ titleId, region, provider: p.provider, kind: p.kind, fetchedAt: sql`now()` })))
        .onConflictDoNothing();
    }
    return fetchedAt;
  });
}

type Live = { id: string; kind: TitleKind; tmdbId: number };

async function liveTitles(ids: string[]): Promise<Map<string, Live>> {
  if (!ids.length) return new Map();
  const rows = await db.select({ id: titles.id, kind: titles.kind, tmdbId: titles.tmdbId }).from(titles)
    .where(and(inArray(titles.id, ids), isNull(titles.deletedAt)));
  return new Map(rows.map((r) => [r.id, { ...r, kind: r.kind as TitleKind }]));
}

/** Refresh one title's snapshot: `missing` when there is no such live title, TMDB's failure as it came. */
export async function refreshTitleProviders(titleId: string, region = PROVIDER_REGION): Promise<RefreshAnswer> {
  const t = (await liveTitles([titleId])).get(titleId);
  if (!t) return { status: "missing" };
  const a = await readProviders(t.kind, t.tmdbId, region);
  if (a.status !== "ok") return a;
  const fetchedAt = await saveProviders(t.id, region, a.providers);
  return { status: "ok", snapshot: { titleId: t.id, region, fetchedAt, providers: a.providers } };
}

/**
 * Refresh many titles' snapshots (*Refresh where to watch · 40 titles*), ten asked of TMDB at a time.
 * Stops cleanly at the first 429: each answer already in is saved, and the rate-limited titles and
 * every one not yet asked come back as `remaining` with TMDB's wait.
 */
export async function refreshProviders(titleIds: string[], region = PROVIDER_REGION): Promise<BulkAnswer> {
  const ids = [...new Set(titleIds)];
  const live = await liveTitles(ids);
  const refreshed: string[] = [];
  const failed: BulkAnswer["failed"] = ids.filter((id) => !live.has(id)).map((titleId) => ({ titleId, reason: "not_found" }));
  const remaining: string[] = [];
  const queue = ids.flatMap((id) => live.get(id) ?? []);
  let retryIn: number | null = null;

  for (let i = 0; i < queue.length && retryIn === null; i += BATCH) {
    const batch = queue.slice(i, i + BATCH);
    const answers = await Promise.all(batch.map((t) => readProviders(t.kind, t.tmdbId, region)));
    for (const [j, a] of answers.entries()) {
      const t = batch[j];
      if (a.status === "ok") {
        // A save that fails (the title hard-deleted meanwhile) is that title's failure, not the whole run's:
        // the titles already saved stay reported.
        try {
          await saveProviders(t.id, region, a.providers);
          refreshed.push(t.id);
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

  const order = new Map(ids.map((id, n) => [id, n]));
  failed.sort((x, y) => order.get(x.titleId)! - order.get(y.titleId)!);
  return { total: ids.length, refreshed, failed, remaining, ...(retryIn !== null && { retryIn }) };
}
