// Runs once before any test file. Fails the whole run, loudly, unless there is a
// safe TEST_DATABASE_URL (R3-02): a suite that can truncate must never guess.
import postgres from "postgres";
import { loadDotEnv, requireTestUrl } from "../scripts/lib/testdb.mjs";

/** Run `body` for every table in the schema, as `t` (its name, quoted). */
const eachTable = (body: string) => `
  DO $$ DECLARE t text; BEGIN
    FOR t IN SELECT format('public.%I', relname) FROM pg_class
             WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' LOOP
      ${body}
    END LOOP;
  END $$;`;

/** Forget every row count the planner has. A test that applies etl/views.sql, which ends in ANALYZE, runs it after. */
export const FORGET_ROW_COUNTS = `
  SELECT pg_clear_relation_stats('public', relname::text) FROM pg_class
  WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'i');`;

/**
 * Keep the planner's row counts out of the tests. Every test deletes or rolls
 * back its rows, so autovacuum, once a minute, mostly finds tables just emptied
 * and records no rows; the planner then expects one from each, whatever a test
 * inserts. One read of run_queue_state took 7 s that way and failed main's CI
 * (2026-12-25). So for the length of a run it leaves these tables alone, and
 * what it recorded before is forgotten: every test plans as on new tables.
 */
export default async function setup() {
  loadDotEnv();
  const url = requireTestUrl();
  const run = async (text: string) => {
    const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
    try {
      await sql.unsafe(text).simple();
    } finally {
      await sql.end();
    }
  };
  await run(`${eachTable("EXECUTE 'ALTER TABLE ' || t || ' SET (autovacuum_enabled = false)';")}
    ${FORGET_ROW_COUNTS}`);
  return () => run(eachTable("EXECUTE 'ALTER TABLE ' || t || ' RESET (autovacuum_enabled)';"));
}
