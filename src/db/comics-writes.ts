// The comics writes: an issue's mark and its date, the range mark, a run's issues and the Up next queue (6.79, D-282).
import { and, between, eq, gt, inArray, isNull, like, or, sql } from "drizzle-orm";
import { db, issueProgress, issues, runIssues, runQueue, runs, sql as pg, volumeRules } from "./index";
import type { Tx } from "./write-base";
import type { Finish } from "@/lib/finish-date";
import { freeIdNumbered, issueSlug } from "@/lib/issue-slug";
import { isRowId } from "@/lib/row-id";

/** A placement's read as it stood before a write: what its undo puts back (task 1.2). */
export type IssuePrior = { completedAt: string | null; precision: string };

const PRECISIONS = ["exact", "approximate", "none"];
// Postgres's own timestamptz text ("2026-03-14 00:00:00.123456+00"), or ISO.
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?)?(Z|[+-]\d{2}(:?\d{2})?)?$/;

/** A date and its precision that the table's CHECK accepts: NULL exactly with `none`. */
export function isIssuePrior(p: unknown): p is IssuePrior {
  if (typeof p !== "object" || p === null) return false;
  const { completedAt, precision } = p as Record<string, unknown>;
  if (typeof precision !== "string" || !PRECISIONS.includes(precision)) return false;
  if (precision === "none") return completedAt === null;
  return typeof completedAt === "string" && TIMESTAMP.test(completedAt);
}

const progressOf = (userId: string, placementId: number) =>
  and(eq(issueProgress.userId, userId), eq(issueProgress.placementId, placementId));

/** The row as `IssuePrior`. The date travels as Postgres text, not a JS Date, so not even its microseconds change. */
const asPrior = { completedAt: sql<string | null>`${issueProgress.completedAt}::text`,
  precision: issueProgress.completedAtPrecision };

/**
 * Mark one placement read. Read state belongs to the placement, not the issue
 * (data model 2.14): this writes one row for one run, and the same issue in any
 * other run is untouched. Nothing propagates. One already read here keeps its
 * date; `restore`, an undo's, puts back that exact date and precision instead of
 * a fresh now() / exact.
 *
 * Answers `prior`, the row as it was before this write, or null when there was
 * none; and null alone, writing nothing, for a placement the app doesn't show.
 */
export async function markIssue(
  userId: string, placementId: number, restore?: IssuePrior,
): Promise<{ prior: IssuePrior | null } | null> {
  // Only a placement the app still shows can be marked: not one removed from
  // its run, nor one whose issue or run is deleted (task 0.4).
  const [live] = await db
    .select({ id: runIssues.id })
    .from(runIssues)
    .innerJoin(issues, and(eq(issues.id, runIssues.issueId), isNull(issues.deletedAt)))
    .innerJoin(runs, and(eq(runs.id, runIssues.runId), isNull(runs.deletedAt)))
    .where(and(eq(runIssues.id, placementId), isNull(runIssues.deletedAt)));
  if (!live) return null;

  // One transaction, so the `prior` an undo will put back is the row this
  // write replaced, not one read before another request got in between.
  return db.transaction(async (tx) => {
    const [before] = await tx.select(asPrior).from(issueProgress).where(progressOf(userId, placementId)).for("update");
    if (restore) {
      const values = {
        completedAt: sql`${restore.completedAt}::timestamptz`,
        completedAtPrecision: restore.precision,
      };
      await tx.insert(issueProgress).values({ userId, placementId, ...values })
        .onConflictDoUpdate({ target: [issueProgress.userId, issueProgress.placementId], set: values });
    } else {
      await tx.insert(issueProgress).values({ userId, placementId }).onConflictDoNothing();
    }
    return { prior: before ?? null };
  });
}

/** Mark one placement unread. Answers the row it took, or null when there was none. */
export async function unmarkIssue(userId: string, placementId: number): Promise<IssuePrior | null> {
  const [prior] = await db.delete(issueProgress).where(progressOf(userId, placementId)).returning(asPrior);
  return prior ?? null;
}

/**
 * *Change date…* on a spine row (task 1.5, owner 2026-10-09): re-date one
 * placement that is read here. A day is stored as its Eastern midnight, like
 * the range mark's (task 1.16, D-67); Today is now(). Only this placement's row is
 * written; the same issue in another run keeps its own date (data model 2.14).
 * Answers the row as it was, or null when the placement isn't read here, or
 * it, its issue or its run has been removed.
 */
export async function redateIssue(
  userId: string, placementId: number, finish: Finish, { today = false } = {},
): Promise<IssuePrior | null> {
  const at = today ? sql`now()`
    : finish.on === null ? null : sql`${finish.on}::date::timestamp AT TIME ZONE 'America/New_York'`;
  return db.transaction(async (tx) => {
    const mine = progressOf(userId, placementId);
    const [before] = await tx
      .select(asPrior)
      .from(issueProgress)
      // Only a placement the app still shows, as `markIssue` checks (task 0.4).
      .innerJoin(runIssues, and(eq(runIssues.id, issueProgress.placementId), isNull(runIssues.deletedAt)))
      .innerJoin(issues, and(eq(issues.id, runIssues.issueId), isNull(issues.deletedAt)))
      .innerJoin(runs, and(eq(runs.id, runIssues.runId), isNull(runs.deletedAt)))
      .where(mine).for("update", { of: issueProgress });
    if (!before) return null;
    await tx.update(issueProgress).set({ completedAt: at, completedAtPrecision: finish.precision }).where(mine);
    return before;
  });
}

/** How a range is dated (task 1.1, R3-07). `original` is Adopt's alone. */
export const RANGE_MODES = ["today", "date", "spread", "none", "original"] as const;
export type RangeMode = (typeof RANGE_MODES)[number];

/** Calendar days, `YYYY-MM-DD`, each stored as its `America/New_York` midnight
 * (task 1.16, D-67; until then its UTC midnight, owner 2026-10-10). */
export type RangeDates = { date?: string; from?: string; to?: string };

export type RangeResult =
  | { ok: true; inserted: number[]; skipped: number }
  | { ok: false; reason: "foreign" | "no-prior" };

/**
 * Mark many placements of one run read: one statement, so one round trip, and
 * all of it or none of it. Every id must be a live placement of `runId` (R3-10:
 * the client sends ids, never sequences, and a stale tab is checked here, D-9);
 * a single foreign or removed one writes nothing. With `original`, every
 * placement must have a read elsewhere to copy.
 *
 * ON CONFLICT DO NOTHING: a placement already read here keeps its date and is
 * counted as skipped. Overwriting a real date with today's is the failure this
 * exists for. The dates follow the roadmap's table row for row (docs/archive/TASKS.md
 * 1.1, as built): today is now() exact; a picked day is exact; Spread gives the k-th of n
 * placements, in reading order, from + round(k * (to - from) / (n - 1)) days,
 * approximate, so the first gets `from` and the last `to`; No date is NULL and
 * none; Original dates copy issue_read_runs' earliest dated read and its
 * precision, NULL and none when every prior read is undated.
 *
 * Raw SQL rather than the builder: the check, the dates and the insert are CTEs
 * of one statement, and Original dates joins a view.
 */
export async function markRange(
  userId: string, runId: string, placementIds: number[], mode: RangeMode, dates: RangeDates = {},
): Promise<RangeResult> {
  const { date = null, from = null, to = null } = dates;
  // The route checks these too; here a bad call fails loudly instead of
  // tripping the precision CHECK or writing a decreasing spread.
  if (mode === "date" && !date) throw new Error("markRange: Pick a date needs a date");
  if (mode === "spread" && !(from && to && from <= to)) throw new Error("markRange: Spread needs from <= to");
  const [row] = await pg<{ is_foreign: boolean; no_prior: boolean; matched: number; inserted: number[] }[]>`
    WITH wanted AS (
      SELECT DISTINCT unnest(${placementIds}::int[]) AS id
    ), placed AS (
      SELECT ri.id, ri.issue_id,
             (ROW_NUMBER() OVER (ORDER BY ri.sequence) - 1)::int AS k,
             COUNT(*) OVER ()::int AS n
      FROM live_run_issues ri
      JOIN runs r ON r.id = ri.run_id AND r.deleted_at IS NULL
      WHERE ri.run_id = ${runId} AND ri.id IN (SELECT id FROM wanted)
    ), dated AS (
      SELECT p.id, irr.issue_id IS NULL AS no_prior,
        CASE ${mode}::text
          WHEN 'today'    THEN now()
          WHEN 'date'     THEN ${date}::date::timestamp AT TIME ZONE 'America/New_York'
          WHEN 'spread'   THEN (${from}::date + CASE WHEN p.n = 1 THEN ${to}::date - ${from}::date
                                 ELSE round(p.k * (${to}::date - ${from}::date)::numeric / (p.n - 1))::int
                                 END)::timestamp AT TIME ZONE 'America/New_York'
          WHEN 'original' THEN irr.first_read_at
        END AS at,
        CASE ${mode}::text
          WHEN 'spread'   THEN 'approximate'
          WHEN 'none'     THEN 'none'
          WHEN 'original' THEN COALESCE(irr.first_read_precision, 'none')
          ELSE 'exact'
        END AS precision
      FROM placed p
      LEFT JOIN issue_read_runs irr ON irr.issue_id = p.issue_id AND irr.user_id = ${userId}
    ), verdict AS (
      SELECT (SELECT COUNT(*) FROM wanted) <> (SELECT COUNT(*) FROM placed) AS is_foreign,
             ${mode}::text = 'original' AND EXISTS (SELECT 1 FROM dated WHERE no_prior) AS no_prior
    ), ins AS (
      INSERT INTO issue_progress (user_id, placement_id, completed_at, completed_at_precision)
      SELECT ${userId}, d.id, d.at, d.precision
      FROM dated d, verdict v
      WHERE NOT v.is_foreign AND NOT v.no_prior
      ON CONFLICT DO NOTHING
      RETURNING placement_id
    )
    SELECT v.is_foreign, v.no_prior, (SELECT COUNT(*) FROM placed)::int AS matched,
           COALESCE((SELECT array_agg(placement_id ORDER BY placement_id) FROM ins), '{}') AS inserted
    FROM verdict v
  `;
  if (row.is_foreign) return { ok: false, reason: "foreign" };
  if (row.no_prior) return { ok: false, reason: "no-prior" };
  return { ok: true, inserted: row.inserted, skipped: row.matched - row.inserted.length };
}

/**
 * A range's undo: delete this user's rows for exactly the placements the range
 * inserted. Scoped to `runId`, so an id from another run is never touched.
 * Returns how many rows went.
 */
export async function unmarkRange(userId: string, runId: string, placementIds: number[]): Promise<number> {
  const gone = await pg`
    DELETE FROM issue_progress p
    USING run_issues ri
    WHERE p.user_id = ${userId} AND p.placement_id = ri.id
      AND ri.run_id = ${runId} AND ri.id = ANY(${placementIds}::int[])
    RETURNING p.placement_id`;
  return gone.length;
}

/**
 * Remove an issue from a run. The placement is soft-deleted, never deleted: a
 * hard delete cascades to its issue_progress row and drops reading history
 * (R3-06). Restoring the placement brings its read mark back, because the mark
 * points at the placement's id (task 0.8a). Nothing calls it yet, and it stays:
 * a screen may take one issue out of a run one day (owner, D-281 (1)).
 */
export async function removeIssueFromRun(runId: string, issueId: string) {
  await db
    .update(runIssues)
    .set({ deletedAt: sql`now()` })
    .where(and(eq(runIssues.runId, runId), eq(runIssues.issueId, issueId), isNull(runIssues.deletedAt)));
}

/** What a Metron search said about one label (task 1.3b). */
export type MetronFacts = { metronId: number; coverDate: string | null; coverUrl: string | null };

/**
 * Write the *Always use <year> for <series>* rules an insert staged (task 1.12):
 * an any-run, any-issue rule each. A series that already has one is left as it
 * is (a stale tab; changing a rule is 3.9's), and what was written comes back.
 */
export async function addVolumeRules(tx: Tx, rules: { series: string; year: number }[]) {
  const written: { series: string; year: number }[] = [];
  for (const rule of rules) {
    const [have] = await tx.select({ id: volumeRules.id }).from(volumeRules)
      .where(and(eq(volumeRules.series, rule.series), isNull(volumeRules.runId),
        isNull(volumeRules.issueFrom), isNull(volumeRules.issueTo)));
    if (have) continue;
    await tx.insert(volumeRules).values({ series: rule.series, year: rule.year });
    written.push(rule);
  }
  return written;
}

export type InsertResult =
  | {
    ok: true;
    /** The sequence the batch was placed after; the undo needs it back. */
    after: number;
    /** Placements created, in reading order. */
    created: number[];
    /** Removed placements brought back, each with the sequence it had before. */
    restored: { id: number; sequence: number }[];
    /** Labels already live in the run (a stale tab, D-9): left alone. */
    skipped: string[];
    /** Removed `issues` rows this insert brought back to place them; the undo removes them again. */
    revived: string[];
  }
  | { ok: false; reason: "no-run" | "foreign-after" };

/**
 * Add issues to a run, in order, after one of its placements (task 1.3c, 2.15).
 * `after` is a live placement's id, 0 for the start of the run, or null for its
 * end: after the last issue still in it, so an add taken back leaves no hole
 * (6.111). All of it or none of it: one transaction.
 *
 * - A label the catalog has (matched case-insensitively, D-54, the row spelled
 *   exactly as typed first) reuses that `issues` row, bringing it back if it was
 *   removed from the catalog, since the label is UNIQUE; a new one is created with extract's id for it (D-15), `-2`
 *   and up when another label already holds that slug, exactly as extract does.
 * - A label whose placement here was removed restores that row: same id, so its
 *   read mark comes back (S-07). One still live is skipped, never placed twice
 *   (D-19).
 * - Later placements, removed ones too, shift up once by the batch's size; their
 *   ids don't change, so no progress row moves (task 0.8a).
 *
 * `metron` is what Metron said about the labels that came from a search (task
 * 1.3b, 2.15), keyed by `lower(label)`: an issue this insert creates gets its
 * `metron_id`, cover and cover date, source `metron`. A reused row is left as it
 * is: backfill is 4.1's, and never overwrites.
 *
 * `within` runs inside the same transaction, after the placements: task 1.12's
 * *Always use 2004* writes its volume rule there, so a rule and the insert it
 * came with stand or fall together.
 */
export async function insertIssuesIntoRun(
  runId: string,
  after: number | null,
  labels: string[],
  { within, metron }: { within?: (tx: Tx) => Promise<void>; metron?: Map<string, MetronFacts> } = {},
): Promise<InsertResult> {
  return db.transaction(async (tx) => {
    // The run row is the lock: two inserts into one run take turns. NO KEY
    // UPDATE, so rows that only reference the run aren't held up.
    const [run] = await tx.select({ id: runs.id }).from(runs)
      .where(and(eq(runs.id, runId), isNull(runs.deletedAt), eq(runs.placeholder, false)))
      .for("no key update");
    if (!run) return { ok: false, reason: "no-run" } as const;

    const placed = await tx
      .select({ id: runIssues.id, sequence: runIssues.sequence, issueId: runIssues.issueId, deletedAt: runIssues.deletedAt })
      .from(runIssues).where(eq(runIssues.runId, runId));
    let p = 0;
    if (after === null) p = Math.max(0, ...placed.filter((r) => r.deletedAt === null).map((r) => r.sequence));
    else if (after !== 0) {
      const anchor = placed.find((r) => r.id === after && r.deletedAt === null);
      if (!anchor) return { ok: false, reason: "foreign-after" } as const;
      p = anchor.sequence;
    }

    // Each label once, in the order given.
    const wanted = new Map<string, string>();
    for (const label of labels) if (!wanted.has(label.toLowerCase())) wanted.set(label.toLowerCase(), label);
    const keys = [...wanted.keys()];

    const found = keys.length === 0 ? [] : await tx
      .select({ id: issues.id, label: issues.label, deletedAt: issues.deletedAt })
      .from(issues).where(inArray(sql`lower(${issues.label})`, keys));
    // Two catalog rows can differ only in case: the one spelled as typed wins.
    const byKey = new Map<string, string>();
    const removed = new Set(found.filter((i) => i.deletedAt !== null).map((i) => i.id));
    for (const i of found) {
      const k = i.label.toLowerCase();
      if (!byKey.has(k) || i.label === wanted.get(k)) byKey.set(k, i.id);
    }

    const fresh = keys.filter((k) => !byKey.has(k)).map((k) => wanted.get(k)!);
    const newIssues: (typeof issues.$inferInsert)[] = [];
    if (fresh.length) {
      const bases = fresh.map(issueSlug);
      const taken = new Set((await tx.select({ id: issues.id }).from(issues)
        .where(or(...bases.map((b) => or(eq(issues.id, b), like(issues.id, `${b}-%`))))))
        .map((r) => r.id));
      fresh.forEach((label, i) => {
        const id = freeIdNumbered(bases[i], taken);
        taken.add(id);
        const facts = metron?.get(label.toLowerCase());
        newIssues.push(facts ? {
          id, label, metronId: facts.metronId, coverUrl: facts.coverUrl,
          coverDate: facts.coverDate, coverDateSource: facts.coverDate ? "metron" : null,
        } : { id, label });
        byKey.set(label.toLowerCase(), id);
      });
      await tx.insert(issues).values(newIssues);
    }

    const byIssue = new Map(placed.map((r) => [r.issueId, r]));
    const batch: ({ restore: number; old: number } | { issueId: string })[] = [];
    const skipped: string[] = [];
    for (const k of keys) {
      const issueId = byKey.get(k)!;
      const placement = byIssue.get(issueId);
      if (placement && placement.deletedAt === null) skipped.push(wanted.get(k)!);
      else if (placement) batch.push({ restore: placement.id, old: placement.sequence });
      else batch.push({ issueId });
    }

    // A catalog row removed elsewhere is the same comic: bring it back to place
    // it, rather than trip the label's UNIQUE with a second one. Only if it is
    // placed: a skipped label leaves it as it was.
    const revived = batch.map((b) => ("issueId" in b ? b.issueId : placed.find((r) => r.id === b.restore)!.issueId))
      .filter((id) => removed.has(id));
    if (revived.length) await tx.update(issues).set({ deletedAt: null }).where(inArray(issues.id, revived));

    const restored: { id: number; sequence: number }[] = [];
    let created: number[] = [];
    if (batch.length) {
      // (run_id, sequence) is DEFERRABLE INITIALLY DEFERRED (migration 0007):
      // the shift may pass through a taken slot mid-statement (R0-15).
      await tx.update(runIssues)
        .set({ sequence: sql`${runIssues.sequence} + ${batch.length}` })
        .where(and(eq(runIssues.runId, runId), gt(runIssues.sequence, p)));
      const rows: { runId: string; issueId: string; sequence: number }[] = [];
      for (const [i, item] of batch.entries()) {
        const sequence = p + 1 + i;
        if ("restore" in item) {
          await tx.update(runIssues).set({ sequence, deletedAt: null }).where(eq(runIssues.id, item.restore));
          restored.push({ id: item.restore, sequence: item.old });
        } else {
          rows.push({ runId, issueId: item.issueId, sequence });
        }
      }
      if (rows.length) {
        const ids = await tx.insert(runIssues).values(rows)
          .returning({ id: runIssues.id, sequence: runIssues.sequence });
        created = ids.sort((a, b) => a.sequence - b.sequence).map((r) => r.id);
      }
    }

    await within?.(tx);
    return { ok: true, after: p, created, restored, skipped, revived } as const;
  });
}

/** What an insert's undo takes back: its answer, less what the undo doesn't read. */
export type InsertUndo = { after: number; created: number[]; restored: { id: number; sequence: number }[]; revived?: string[] };

// More than any paste a screen sends (a range stops at 500), and a label longer than any in the catalog is a mistake,
// not a comic. The insert's undo names no more, and no longer an issue id.
export const MAX_LABELS = 1000;
export const MAX_LABEL = 300;

/** An insert's own answer sent back for its undo. */
export function isInsertUndo(v: unknown): v is InsertUndo {
  if (typeof v !== "object" || v === null) return false;
  const { after, created, restored, revived = [] } = v as Record<string, unknown>;
  return Number.isInteger(after) && (after as number) >= 0
    && Array.isArray(created) && created.every(isRowId)
    && Array.isArray(restored) && restored.every((r: { id?: unknown; sequence?: unknown }) =>
      isRowId(r?.id) && Number.isInteger(r?.sequence) && (r.sequence as number) > 0)
    && created.length + restored.length > 0 && created.length + restored.length <= MAX_LABELS
    && Array.isArray(revived) && revived.length <= MAX_LABELS
    && revived.every((r: unknown) => typeof r === "string" && r !== "" && r.length <= MAX_LABEL);
}

/**
 * An insert's undo (task 1.3c, AC-5): every placement it created is
 * soft-deleted (Hard rule 4), every one it restored is removed again at the
 * sequence it had, and every other placement goes back to its old sequence. The
 * `issues` rows it created stay: they are catalog, and harmless; the ones it
 * brought back are removed again. No progress row is touched. A re-hidden
 * placement's `deleted_at` is the undo's time, not its first removal's: nothing
 * reads when a placement was removed, only whether.
 *
 * The created placements give up their slots, so they move past the end of the
 * run. So does a restored one whose old number is taken by now: an add at the
 * end restores a row from beyond the last live one, and another tab can have
 * added there since (6.111). Refuses, changing nothing, unless the batch still sits exactly where the
 * insert put it: something else changed the run in between.
 *
 * `within` runs inside the same transaction once the undo has gone through:
 * the issues route reopens the inbox note the insert resolved there (task 1.4b).
 */
export async function undoInsert(
  runId: string,
  insert: InsertUndo,
  { within }: { within?: (tx: Tx) => Promise<void> } = {},
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const { after, created, restored, revived = [] } = insert;
    const [run] = await tx.select({ id: runs.id }).from(runs).where(eq(runs.id, runId)).for("no key update");
    if (!run) return false;

    const rows = await tx
      .select({ id: runIssues.id, sequence: runIssues.sequence, deletedAt: runIssues.deletedAt, issueId: runIssues.issueId })
      .from(runIssues).where(eq(runIssues.runId, runId));
    const mine = new Set([...created, ...restored.map((r) => r.id)]);
    const k = mine.size;
    const block = rows.filter((r) => r.sequence > after && r.sequence <= after + k);
    if (k === 0 || k !== created.length + restored.length || block.length !== k
      || block.some((r) => !mine.has(r.id) || r.deletedAt !== null)) return false;

    await tx.update(runIssues)
      .set({ sequence: sql`${runIssues.sequence} - ${k}` })
      .where(and(eq(runIssues.runId, runId), gt(runIssues.sequence, after + k)));
    // Where every other row is once that is done: a restored one goes back to its old number only if it is free.
    const held = new Set(rows.filter((r) => !mine.has(r.id)).map((r) => (r.sequence > after + k ? r.sequence - k : r.sequence)));
    const home = new Map(restored.filter((r) => !held.has(r.sequence)).map((r) => [r.id, r.sequence]));
    for (const [id, sequence] of home) {
      await tx.update(runIssues).set({ sequence, deletedAt: sql`now()` })
        .where(and(eq(runIssues.runId, runId), eq(runIssues.id, id)));
    }

    const order = block.filter((r) => !home.has(r.id)).sort((a, b) => a.sequence - b.sequence).map((r) => r.id);
    if (order.length) {
      const top = Math.max(0, ...held, ...home.values());
      await tx.update(runIssues)
        .set({
          deletedAt: sql`now()`,
          sequence: sql`${top} + array_position(ARRAY[${sql.join(order.map((id) => sql`${id}`), sql`, `)}]::int[], ${runIssues.id})`,
        })
        .where(and(eq(runIssues.runId, runId), inArray(runIssues.id, order)));
    }
    // Only issues this batch placed: a body can't remove any other catalog row.
    const placedIssues = new Set(block.map((r) => r.issueId));
    const rehide = revived.filter((id) => placedIssues.has(id));
    if (rehide.length) {
      await tx.update(issues).set({ deletedAt: sql`now()` })
        .where(and(inArray(issues.id, rehide), isNull(issues.deletedAt)));
    }
    await within?.(tx);
    return true;
  });
}

/**
 * The comics Up next queue (task 1.10, data model 2.16). Every queue write goes
 * through the helpers below: they keep `ordinal` contiguous from 1. Each is one
 * transaction behind one lock per user, so two reorders of one queue never
 * interleave (the order's UNIQUE is deferred to commit, so a renumber may pass
 * through a duplicate). Nothing here reads or writes a run's progress: a queued
 * run's state is `run_queue_state`'s.
 */
async function inQueue<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`ledger:queue:${userId}`}))`);
    return fn(tx);
  });
}

const queueRow = (userId: string, runId: string) => and(eq(runQueue.userId, userId), eq(runQueue.runId, runId));

/** A run that can be queued: real and not soft-deleted. A placeholder is a forward-declared prereq target. */
async function queueable(tx: Tx, runId: string) {
  const [run] = await tx.select({ id: runs.id }).from(runs)
    .where(and(eq(runs.id, runId), eq(runs.placeholder, false), isNull(runs.deletedAt)));
  return Boolean(run);
}

async function queueLength(tx: Tx, userId: string) {
  const [row] = await tx.select({ n: sql<number>`count(*)::int` }).from(runQueue).where(eq(runQueue.userId, userId));
  return row.n;
}

/** Shift the ordinals in `from…to` by `by`. */
function shift(tx: Tx, userId: string, from: number, to: number, by: 1 | -1) {
  return tx.update(runQueue).set({ ordinal: sql`${runQueue.ordinal} + ${by}` })
    .where(and(eq(runQueue.userId, userId), between(runQueue.ordinal, from, to)));
}

export type Queued = { ordinal: number; added: boolean };

/**
 * *+ Up next* (`end`) or *Read next* (`top`, everything else moves down one).
 * A run already queued stays where it is and answers its ordinal. Null,
 * writing nothing, for a placeholder, a soft-deleted or a missing run.
 *
 * The queue's length counts every row, a soft-deleted run's included: that row
 * keeps its ordinal (hidden by the views) so a restored run comes back at its
 * place, which is why the visible list may skip a number. Don't filter it here.
 */
export async function queueRun(userId: string, runId: string, at: "end" | "top"): Promise<Queued | null> {
  return inQueue(userId, async (tx) => {
    if (!(await queueable(tx, runId))) return null;
    const [there] = await tx.select({ ordinal: runQueue.ordinal }).from(runQueue).where(queueRow(userId, runId));
    if (there) return { ordinal: there.ordinal, added: false };
    const n = await queueLength(tx, userId);
    if (at === "top") await shift(tx, userId, 1, n, 1);
    const ordinal = at === "top" ? 1 : n + 1;
    await tx.insert(runQueue).values({ userId, runId, ordinal });
    return { ordinal, added: true };
  });
}

/**
 * Move a queued run to `to` (clamped to 1…N), the runs between closing up
 * behind it: *Move to top*, *Move up*, *Move down* and a drop. Answers its new
 * ordinal; null when it isn't queued.
 */
export async function moveQueued(userId: string, runId: string, to: number): Promise<number | null> {
  return inQueue(userId, async (tx) => {
    const [there] = await tx.select({ ordinal: runQueue.ordinal }).from(runQueue).where(queueRow(userId, runId));
    if (!there) return null;
    const target = Math.min(Math.max(1, Math.trunc(to)), await queueLength(tx, userId));
    const from = there.ordinal;
    if (target === from) return from;
    if (target < from) await shift(tx, userId, target, from - 1, 1);
    else await shift(tx, userId, from + 1, target, -1);
    await tx.update(runQueue).set({ ordinal: target }).where(queueRow(userId, runId));
    return target;
  });
}

/**
 * *Remove*: a hard delete of the queue row (data model 2.16; a queue row is a
 * note to yourself), and the runs after it close the gap. Answers the ordinal
 * it had, which its undo sends back; null when it wasn't queued.
 */
export async function removeQueued(userId: string, runId: string): Promise<number | null> {
  return inQueue(userId, async (tx) => {
    const [gone] = await tx.delete(runQueue).where(queueRow(userId, runId)).returning({ ordinal: runQueue.ordinal });
    if (!gone) return null;
    const n = await queueLength(tx, userId);
    await shift(tx, userId, gone.ordinal + 1, n + 1, -1);
    return gone.ordinal;
  });
}

/**
 * *Remove*'s undo: the run comes back at `ordinal` (clamped to 1…N+1) and the
 * runs from there move down one, so the order is exactly what it was. A run
 * queued again in the meantime is moved there instead. Null for a run that
 * can't be queued.
 */
export async function restoreQueued(userId: string, runId: string, ordinal: number): Promise<number | null> {
  const back = await inQueue(userId, async (tx) => {
    if (!(await queueable(tx, runId))) return null;
    const [there] = await tx.select({ ordinal: runQueue.ordinal }).from(runQueue).where(queueRow(userId, runId));
    if (there) return "queued" as const;
    const n = await queueLength(tx, userId);
    const at = Math.min(Math.max(1, Math.trunc(ordinal)), n + 1);
    await shift(tx, userId, at, n, 1);
    await tx.insert(runQueue).values({ userId, runId, ordinal: at });
    return at;
  });
  return back === "queued" ? moveQueued(userId, runId, ordinal) : back;
}
