// Task 0.20 (TASK-327): `truncateAll` empties what the old `TRUNCATE … RESTART
// IDENTITY CASCADE` emptied, but without a new file for every table, index and
// sequence it clears: a full run made about a million, and `TRUNCATE` slowed
// with the folder until tests timed out.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { coveredRelations, resetStatement, testSql, truncateAll, type TestSql } from "./db";

const sql = testSql();

beforeEach(async () => { await truncateAll(sql); });
afterAll(async () => {
  await truncateAll(sql);
  await sql.end();
});

/** A postgres.js transaction as the client `truncateAll` takes. */
const client = (tx: unknown) => tx as TestSql;

/** Rows in tables `truncateAll` names (users, authors, book_series, books, inbox), and
 * in three it reaches only through a foreign key (book_subseries, reading_settings,
 * book_copies). inbox and book_copies have a serial id. */
async function fill() {
  await sql`INSERT INTO users (id, name) VALUES ('u', 'Reader')`;
  await sql`INSERT INTO authors (id, name) VALUES ('a', 'Author')`;
  await sql`INSERT INTO book_series (id, name, author_id) VALUES ('s', 'Series', 'a')`;
  await sql`INSERT INTO book_subseries (id, name, series_id) VALUES ('ss', 'Subseries', 's')`;
  await sql`INSERT INTO books (id, title, author_id, series_id, subseries_id) VALUES ('b', 'Book', 'a', 's', 'ss')`;
  await sql`INSERT INTO reading_settings (user_id) VALUES ('u')`;
  await sql`INSERT INTO book_copies (book_id, format) VALUES ('b', 'physical'), ('b', 'audio')`;
  await sql`INSERT INTO inbox (user_id, raw_text) VALUES ('u', 'one'), ('u', 'two')`;
}
const FILLED = ["users", "authors", "book_series", "book_subseries", "books", "reading_settings", "book_copies", "inbox"];

async function counts() {
  const out: Record<string, number> = {};
  for (const t of FILLED) out[t] = (await sql`SELECT count(*)::int AS n FROM ${sql(t)}`)[0].n;
  return out;
}

/** The file on disk behind every table, index and sequence in the schema. */
async function files(db: TestSql) {
  const rows = await db`
    SELECT relname, relkind::text AS kind, pg_relation_filenode(oid)::text AS file FROM pg_class
    WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'i', 'S') ORDER BY relname`;
  return rows.map((r) => ({ name: r.relname as string, kind: r.kind as string, file: r.file as string }));
}

/** Thrown to roll a transaction back once it has shown what it was run for. */
class Undo extends Error {}
const rolledBack = async (run: (tx: TestSql) => Promise<void>) => {
  await sql.begin(async (tx) => { await run(client(tx)); throw new Undo(); }).catch((e) => { if (!(e instanceof Undo)) throw e; });
};

/** The tables and sequences the old statement gives a new file. */
async function rewrittenByTruncate() {
  const names: string[] = [];
  await rolledBack(async (tx) => {
    const before = new Map((await files(tx)).map((f) => [f.name, f.file]));
    await tx.unsafe(resetStatement(false));
    names.push(...(await files(tx)).filter((f) => f.kind !== "i" && before.get(f.name) !== f.file).map((f) => f.name));
  });
  return names.sort();
}

describe("truncateAll", () => {
  it("empties the tables it names and the ones it reaches by cascade", async () => {
    await fill();
    expect(Object.values(await counts()).every((n) => n > 0)).toBe(true);
    await truncateAll(sql);
    expect(await counts()).toEqual(Object.fromEntries(FILLED.map((t) => [t, 0])));
  });

  it("starts a used serial column again, in a named table and in a cascaded one", async () => {
    await fill();
    await truncateAll(sql);
    await sql`INSERT INTO users (id, name) VALUES ('u', 'Reader')`;
    await sql`INSERT INTO authors (id, name) VALUES ('a', 'Author')`;
    await sql`INSERT INTO books (id, title, author_id) VALUES ('b', 'Book', 'a')`;
    expect((await sql`INSERT INTO inbox (user_id, raw_text) VALUES ('u', 'one') RETURNING id`)[0].id).toBe(1);
    expect((await sql`INSERT INTO book_copies (book_id, format) VALUES ('b', 'physical') RETURNING id`)[0].id).toBe(1);
  });

  it("gives no table, index or sequence a new file", async () => {
    await fill();
    const before = await files(sql);
    await truncateAll(sql);
    expect(await files(sql)).toEqual(before);
  });

  it("covers exactly the tables and sequences the old TRUNCATE rewrote", async () => {
    const old = await rewrittenByTruncate();
    expect(old).toContain("book_subseries");
    expect(old).toContain("book_copies_id_seq");
    expect((await coveredRelations(sql)).map((r) => r.name).sort()).toEqual(old);
  });

  it("sets back exactly the sequences the old TRUNCATE restarted", async () => {
    const all = (await sql`SELECT sequencename AS name FROM pg_sequences WHERE schemaname = 'public'`).map((r) => r.name as string);
    for (const s of all) await sql`SELECT nextval(${s}::regclass)`;
    await truncateAll(sql);
    // last_value is null in pg_sequences until a sequence is used.
    const unused = (await sql`SELECT sequencename AS name FROM pg_sequences WHERE schemaname = 'public' AND last_value IS NULL`)
      .map((r) => r.name as string).sort();
    const old = await rewrittenByTruncate();
    expect(unused).toEqual(old.filter((n) => all.includes(n)));
  });

  it("follows a foreign key added since the last call", async () => {
    await rolledBack(async (tx) => {
      await tx`CREATE TABLE reset_probe (id serial PRIMARY KEY, user_id text NOT NULL REFERENCES users(id))`;
      await tx`INSERT INTO users (id, name) VALUES ('u', 'Reader')`;
      await tx`INSERT INTO reset_probe (user_id) VALUES ('u')`;
      await truncateAll(tx);
      expect((await tx`SELECT count(*)::int AS n FROM reset_probe`)[0].n).toBe(0);
    });
  });
});

describe("the statement a role gets", () => {
  it("is the old TRUNCATE when the role may not switch foreign keys off (a Neon branch)", () => {
    expect(resetStatement(false)).toMatch(/^\s*TRUNCATE issue_progress, [\s\S]* musicbrainz_cache RESTART IDENTITY CASCADE$/);
  });

  it("holds no TRUNCATE when it may", () => {
    expect(resetStatement(true)).not.toMatch(/TRUNCATE/i);
    expect(resetStatement(true)).toMatch(/DELETE FROM/);
  });

  it("is chosen by asking the server, once per client", async () => {
    const asked: string[] = [];
    const ran: string[] = [];
    const role = (allowed: boolean) => client(Object.assign(
      async (q: TemplateStringsArray) => { asked.push(q.join("?")); return [{ allowed }]; },
      { unsafe: async (text: string) => { ran.push(text); } },
    ));
    const neon = role(false);
    await truncateAll(neon);
    await truncateAll(neon);
    await truncateAll(role(true));
    expect(asked).toHaveLength(2);
    expect(asked[0]).toMatch(/has_parameter_privilege/);
    expect(ran).toEqual([resetStatement(false), resetStatement(false), resetStatement(true)]);
  });
});

describe("foreign keys after a reset", () => {
  const role = async (db: TestSql) => (await db`SELECT current_setting('session_replication_role') AS role`)[0].role;
  const orphan = (db: TestSql) => db`INSERT INTO books (id, title, author_id) VALUES ('orphan', 'Orphan', 'nobody')`;

  it("are enforced again once it has finished", async () => {
    await fill();
    await truncateAll(sql);
    expect(await role(sql)).toBe("origin");
    await expect(orphan(sql)).rejects.toThrow(/foreign key/);
  });

  it("are enforced for the rest of a transaction it ran in", async () => {
    await rolledBack(async (tx) => {
      await truncateAll(tx);
      expect(await role(tx)).toBe("origin");
      await expect((tx as unknown as { savepoint: (f: (s: unknown) => Promise<unknown>) => Promise<unknown> })
        .savepoint((s) => orphan(client(s)))).rejects.toThrow(/foreign key/);
    });
  });

  it("are enforced again after it failed", async () => {
    await rolledBack(async (tx) => {
      const savepoint = (run: (s: TestSql) => Promise<unknown>) =>
        (tx as unknown as { savepoint: (f: (s: unknown) => Promise<unknown>) => Promise<unknown> }).savepoint((s) => run(client(s)));
      // A table it reaches whose rows refuse to go, foreign keys off or not.
      await tx`CREATE TABLE reset_probe (user_id text NOT NULL REFERENCES users(id))`;
      await tx`CREATE FUNCTION pg_temp.keep_row() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'kept'; END $$`;
      await tx`CREATE TRIGGER keep_row BEFORE DELETE ON reset_probe FOR EACH ROW EXECUTE FUNCTION pg_temp.keep_row()`;
      await tx`ALTER TABLE reset_probe ENABLE ALWAYS TRIGGER keep_row`;
      await tx`INSERT INTO users (id, name) VALUES ('u', 'Reader')`;
      await tx`INSERT INTO reset_probe (user_id) VALUES ('u')`;
      await expect(savepoint((s) => truncateAll(s))).rejects.toThrow(/kept/);
      expect(await role(tx)).toBe("origin");
      await expect(savepoint((s) => orphan(s))).rejects.toThrow(/foreign key/);
    });
  });
});

// test/global-setup.ts. A count taken between tests, from tables just emptied, has the planner expect
// one row everywhere: run_queue_state took 7 s and views-real-data timed out on main's CI.
describe("the planner's row counts during a run", () => {
  it("are never recorded: autovacuum leaves every table alone", async () => {
    const watched = await sql`SELECT relname FROM pg_class
      WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'
        AND NOT COALESCE(reloptions @> '{autovacuum_enabled=false}', false)`;
    expect(watched.map((r) => r.relname)).toEqual([]);
  });

  it("start out forgotten, whatever was recorded before", async () => {
    const recorded = await sql`SELECT relname FROM pg_class
      WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND reltuples <> -1`;
    expect(recorded.map((r) => r.relname)).toEqual([]);
  });
});
