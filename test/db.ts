import postgres from "postgres";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";

/** A client on the TEST database only. Never imports src/db, which reads DATABASE_URL. */
export function testSql() {
  return postgres(requireTestUrl(), { max: 1, prepare: false, onnotice: () => {} });
}

export type TestSql = ReturnType<typeof testSql>;

/** Mark an issue read in one run: one progress row on that run's placement of
 * it (data model 2.14). Undated reads pass `{ at: null, precision: "none" }`. */
export async function markRead(
  sql: TestSql, userId: string, runId: string, issueId: string,
  when: { at?: string | null; precision?: "exact" | "approximate" | "none" } = {},
) {
  const precision = when.precision ?? "exact";
  const at = when.at === undefined ? (precision === "none" ? null : new Date().toISOString()) : when.at;
  const rows = await sql`
    INSERT INTO issue_progress (user_id, placement_id, completed_at, completed_at_precision)
    SELECT ${userId}, id, ${at}, ${precision} FROM run_issues
    WHERE run_id = ${runId} AND issue_id = ${issueId}
    RETURNING placement_id`;
  if (rows.length !== 1) throw new Error(`no placement of ${issueId} in ${runId}`);
  return rows[0].placement_id as number;
}

/** The tables a reset names; it also clears every table that references one of them. */
const RESET_TABLES = `issue_progress, edition_progress, book_status, reading_plan, read_events, run_queue,
             run_tracks, event_runs, prereqs, issue_credits, creators,
             run_issues, issues, events, editions,
             runs, blocks, tracks, releases, external_lists,
             books, book_series, book_universes, authors, users, inbox, metron_cache, hardcover_cache,
             calibre_syncs, calibre_sync_reads,
             titles, people, franchises, artists, musicbrainz_cache`;

/** What `TRUNCATE … RESTART IDENTITY CASCADE` on them reaches, as a CTE: `tables`
 * follows the foreign keys, `sequences` are the ones those tables' columns own.
 * Read from the catalog on every call, because the migration tests change it. */
const COVERED = `
  WITH RECURSIVE tables AS (
    SELECT unnest('{${RESET_TABLES}}'::regclass[])::oid AS oid
    UNION
    SELECT fk.conrelid FROM pg_constraint fk JOIN tables t ON fk.confrelid = t.oid WHERE fk.contype = 'f'
  ), sequences AS (
    SELECT s.seqrelid AS oid, s.seqstart FROM tables t
    JOIN pg_depend d ON d.refclassid = 'pg_class'::regclass AND d.refobjid = t.oid
                    AND d.classid = 'pg_class'::regclass AND d.deptype IN ('a', 'i')
    JOIN pg_sequence s ON s.seqrelid = d.objid
  )`;

/** The tables and sequences a reset clears. */
export async function coveredRelations(sql: TestSql) {
  return await sql.unsafe<{ name: string }[]>(
    `${COVERED} SELECT oid::regclass::text AS name FROM (SELECT oid FROM tables UNION ALL SELECT oid FROM sequences) c`);
}

/**
 * The reset, for a role that may set `session_replication_role` or one that may
 * not (a Neon branch's). `TRUNCATE` gives every table, index and sequence it
 * reaches a new file, empty or not: about a million in a full run, more than the
 * server clears as fast as they come. So where the role allows it, delete the
 * rows instead, only where there are some, with foreign keys off so the order
 * doesn't matter, and set the sequences back in place. The setting is local to
 * the transaction, so a failure puts it back too.
 */
export function resetStatement(canReplicate: boolean) {
  if (!canReplicate) return `TRUNCATE ${RESET_TABLES} RESTART IDENTITY CASCADE`;
  return `
DO $$
DECLARE
  was text := current_setting('session_replication_role');
  rel record;
  filled boolean;
BEGIN
  PERFORM set_config('session_replication_role', 'replica', true);
  FOR rel IN ${COVERED} SELECT oid::regclass AS name FROM tables LOOP
    EXECUTE format('SELECT EXISTS (SELECT FROM %s)', rel.name) INTO filled;
    IF filled THEN EXECUTE format('DELETE FROM %s', rel.name); END IF;
  END LOOP;
  PERFORM setval(s.oid::regclass, s.seqstart, false) FROM (${COVERED} SELECT * FROM sequences) s;
  PERFORM set_config('session_replication_role', was, true);
END $$`;
}

const canReplicate = new WeakMap<TestSql, boolean>();

/** Empty every table the tests touch, and start their serial columns again. */
export async function truncateAll(sql: TestSql) {
  let allowed = canReplicate.get(sql);
  if (allowed === undefined) {
    const [row] = await sql`SELECT has_parameter_privilege(current_user, 'session_replication_role', 'SET') AS allowed`;
    allowed = row.allowed as boolean;
    canReplicate.set(sql, allowed);
  }
  await sql.unsafe(resetStatement(allowed));
}
