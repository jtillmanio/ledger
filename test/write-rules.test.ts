// Task 6.49 (TASK-334; docs/review/tech-debt.md TD-04, TD-05, TD-08): each book-write rule is written once in
// src/db/writes.ts, so two copies can't come to disagree. The first half reads the source; the rest runs the rules
// against the TEST database: which book an add's title and author mean, and what a status write takes out of the
// plan and puts back.
import { readFileSync, readdirSync } from "node:fs";
import ts from "typescript";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
const DAY = "2027-02-10";
/** Before DAY whenever the test runs: a finish is refused before its start. */
const STARTED = new Date("2027-02-01T16:00:00Z");

const sql = testSql();
let w: typeof import("../src/db/writes");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  w = await import("../src/db/writes");
  appSql = (await import("../src/db")).sql;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

beforeEach(async () => {
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  await sql`INSERT INTO authors (id, name) VALUES ('au', 'An Author')`;
});

/**
 * The functions `writes` exports that nothing uses: no other file imports one, and nothing in `writes` outside the
 * function itself names it. Read from the syntax tree, so a name in an error message, in a comment, or on another
 * file's own function is no use of it.
 */
function uncalled(writes: string, others: string[]): string[] {
  const parse = (text: string) => ts.createSourceFile("f.tsx", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const tree = parse(writes);
  const exported = new Map<string, ts.Node>();
  for (const s of tree.statements) {
    if (!ts.canHaveModifiers(s) || !ts.getModifiers(s)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    if (ts.isFunctionDeclaration(s) && s.name) exported.set(s.name.text, s);
    if (ts.isVariableStatement(s)) {
      for (const d of s.declarationList.declarations) {
        if (ts.isIdentifier(d.name) && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) exported.set(d.name.text, d);
      }
    }
  }
  const used = new Set<string>();
  const walk = (node: ts.Node, inside: string[]) => {
    const at = [...inside, ...[...exported].filter(([, d]) => d === node).map(([n]) => n)];
    // `x.name` and `{ name: … }` name a property, not the function.
    const property = (ts.isPropertyAccessExpression(node.parent ?? node) && (node.parent as ts.PropertyAccessExpression).name === node)
      || (node.parent && ts.isPropertyAssignment(node.parent) && node.parent.name === node);
    if (ts.isIdentifier(node) && !property && !at.includes(node.text)) used.add(node.text);
    ts.forEachChild(node, (c) => walk(c, at));
  };
  walk(tree, []);
  for (const text of others) {
    for (const s of parse(text).statements) {
      if (!ts.isImportDeclaration(s) || !/(?:^|\/)writes$/.test((s.moduleSpecifier as ts.StringLiteral).text)) continue;
      const names = s.importClause?.namedBindings;
      if (names && ts.isNamedImports(names)) for (const e of names.elements) used.add((e.propertyName ?? e.name).text);
    }
  }
  return [...exported.keys()].filter((n) => !used.has(n));
}

describe("each rule is written once in writes.ts (AC-1)", () => {
  const code = (file: string) => readFileSync(file, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|\s)\/\/.*$/gm, " ").replace(/\s+/g, " ");
  const source = code("src/db/writes.ts");
  const count = (re: RegExp, text = source) => [...text.matchAll(re)].length;

  it("no function is exported that nothing in src/ calls (task 6.50): a test must prove the code the app runs", () => {
    // Kept without a caller until the owner says whether a screen will take one issue out of a run (TD-07).
    const KEPT = ["removeIssueFromRun"];
    const rest = readdirSync("src", { recursive: true, encoding: "utf8" }).map((f) => `src/${f.replaceAll("\\", "/")}`)
      .filter((f) => /\.tsx?$/.test(f) && f !== "src/db/writes.ts").map((f) => readFileSync(f, "utf8"));
    expect(uncalled(readFileSync("src/db/writes.ts", "utf8"), rest)).toEqual(KEPT);
  });

  it("a name in a message, on another file's own function, or in the function itself is not a call", () => {
    const writes = `
      export async function said() { throw new Error("said: no"); }
      export function shadowed() { return 1; }
      export function again(n: number): number { return n ? again(n - 1) : 0; }
      export const arrow = () => 2;
      export function property() { return { property: 1 }.property; }
      export function inner() { return 3; }
      export function imported() { return inner(); }
      export function renamed() { return 4; }`;
    const page = `import { imported, renamed as other } from "@/db/writes";
      function shadowed() { return imported() + other(); }
      shadowed();`;
    expect(uncalled(writes, [page])).toEqual(["said", "shadowed", "again", "arrow", "property"]);
  });

  it("a value only its own module uses isn't exported (task 6.50, TD-19)", () => {
    const own = {
      "calibre-sync": ["CALIBRE_COLUMNS", "MAX_RECORDS"], "franchise-writes": ["isMembers"], queries: ["STARTED_GROUPS"],
      "watch-queries": ["PAUSED_AFTER_DAYS", "UP_NEXT_ROWS", "SHEET_CAST", "FACET_LIMIT"],
      "watch-writes": ["FILM_STATUSES", "SEASON_STATUSES", "SHOW_STATUSES"],
      writes: ["UNLISTS_FROM", "restoreToPlan", "LEAVES_LISTEN_QUEUE", "setFollow"],
    };
    const exported = Object.entries(own).flatMap(([file, names]) => {
      const text = code(`src/db/${file}.ts`);
      return names.filter((n) => new RegExp(`export (?:const|(?:async )?function) ${n}\\b`).test(text));
    });
    expect(exported).toEqual([]);
  });

  it("the match of a title and an author to a book", () => {
    expect(count(/lower\(b\.title\) = lower\(q\.title\) AND lower\(a\.name\) = lower\(q\.author\)/g)).toBe(1);
  });

  it("a book left at a level: live, and neither read nor DNF", () => {
    expect(count(/eq\(LEVEL\[kind\], id\), isNull\(books\.deletedAt\)/g)).toBe(1);
  });

  it("taking a book's plan rows out and keeping them for the undo", () => {
    const save = source.slice(source.indexOf("export async function saveBookStatusIn("), source.indexOf("export async function undoBookStatus("));
    expect(save.length).toBeGreaterThan(1000);
    expect(count(/PRIOR_FIELDS|asPrior/g, save)).toBe(0);
    expect(count(/rows\.map\(asPrior\)/g)).toBe(1);
  });

  it("a list of texts as a Postgres array", () => {
    const built = /ARRAY\[\$\{sql\.join\([^\]]*\]::text\[\]/g;
    expect(count(built)).toBe(1);
    expect(count(built, code("src/db/title-shelf-writes.ts"))).toBe(0);
  });
});

describe("an add's title and author name one book (AC-3)", () => {
  const hand = (title: string) => ({ title, author: "AN author", series: null, position: null, pages: null, words: null });
  /** A book as *Remove* on Coming out leaves it: soft-deleted, its release kept, no status. */
  async function removed(id: string, title: string) {
    await sql`INSERT INTO books (id, title, author_id, deleted_at) VALUES (${id}, ${title}, 'au', now())`;
    await sql`INSERT INTO releases (book_id, release_date) VALUES (${id}, '2027-05-01')`;
  }

  it("the live book, in another letter case, before a removed one of the same name", async () => {
    await removed("a-removed", "Twice Told");
    await sql`INSERT INTO books (id, title, author_id) VALUES ('b-live', 'Twice Told', 'au')`;
    const done = await w.addBook(USER, { hand: hand("TWICE told") }, w.SOMEDAY);
    expect(done).toMatchObject({ ok: true, bookId: "b-live", created: [] });
    expect(await sql`SELECT id FROM books WHERE deleted_at IS NOT NULL`).toEqual([{ id: "a-removed" }]);
  });

  it("the removed one when it is the only one, brought back and not added again", async () => {
    await removed("a-removed", "Twice Told");
    const done = await w.addBook(USER, { hand: hand("twice TOLD") }, w.SOMEDAY);
    expect(done).toMatchObject({ ok: true, bookId: "a-removed", created: ["a-removed"] });
    expect(await sql`SELECT id, deleted_at FROM books`).toEqual([{ id: "a-removed", deleted_at: null }]);
  });

  it("neither when the soft-deleted book isn't one *Remove* left: a new row", async () => {
    await sql`INSERT INTO books (id, title, author_id, deleted_at) VALUES ('gone', 'Twice Told', 'au', now())`;
    const done = await w.addBook(USER, { hand: hand("Twice Told") }, w.SOMEDAY);
    expect(done).toMatchObject({ ok: true });
    expect((done as { bookId: string }).bookId).not.toBe("gone");
  });
});

describe("a status write takes plan rows out, and its undo puts each back with its date added (AC-4)", () => {
  const plan = async () => (await sql`SELECT book_id, period, ordinal, reread, added_at FROM reading_plan ORDER BY period, ordinal, book_id`)
    .map((r) => [r.book_id, r.period, r.ordinal, r.reread, (r.added_at as Date).toISOString()]);
  const ADDED = "2026-12-01T10:00:00.000Z";

  /** x between two others in 2027-Q1, the year 2028 and On deck, or, for a Read x, a planned reread in one of them. */
  async function planned(status: string, rows: [string, number | null, boolean][]) {
    await sql`INSERT INTO books (id, title) VALUES ('p', 'Before'), ('x', 'The book'), ('z', 'After')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'p', 'to_read'), (${USER}, 'z', 'to_read')`;
    if (status === "read") {
      await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision) VALUES (${USER}, 'x', '2024-05-01', 'exact')`;
      await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision) VALUES (${USER}, 'x', 'read', '2024-05-01', 'exact')`;
    } else {
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${USER}, 'x', ${status})`;
    }
    for (const [period, ordinal, reread] of rows) {
      const ranked = ordinal !== null;
      await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, added_at) VALUES
        (${USER}, 'p', ${period}, ${ranked ? 1 : null}, ${ADDED}), (${USER}, 'z', ${period}, ${ranked ? 3 : null}, ${ADDED})`;
      await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, reread, added_at)
        VALUES (${USER}, 'x', ${period}, ${ordinal}, ${reread}, ${ADDED})`;
    }
    return plan();
  }
  const finish = { on: DAY, precision: "exact" as const };
  const ofX = async () => (await plan()).filter(([id]) => id === "x");

  it("a park: every row", async () => {
    const before = await planned("to_read", [["2027-Q1", 2, false], ["2028", null, false], ["on_deck", 2, false]]);
    const change = (await w.saveBookStatus(USER, { bookId: "x", status: "parked" }))!;
    expect(change.unplanned?.map((p) => p.period)).toEqual(["2027-Q1", "2028", "on_deck"]);
    expect((await plan()).map((r) => r.slice(0, 3))).toEqual([
      ["p", "2027-Q1", 1], ["z", "2027-Q1", 2], ["p", "2028", null], ["z", "2028", null], ["p", "on_deck", 1], ["z", "on_deck", 2],
    ]);
    expect(await w.undoBookStatus(USER, change)).toBe(true);
    expect(await plan()).toEqual(before);
  });

  it("a finish: the planned reread alone", async () => {
    const before = await planned("read", [["2027-Q1", 2, true]]);
    await w.saveBookStatus(USER, { bookId: "x", status: "reading" }, STARTED);
    expect(await plan(), "started, its quarter keeps it").toEqual(before);
    const change = (await w.saveBookStatus(USER, { bookId: "x", status: "read", finish }))!;
    expect(change.unplanned?.map((p) => p.period)).toEqual(["2027-Q1"]);
    expect(await ofX()).toEqual([]);
    expect(await w.undoBookStatus(USER, change)).toBe(true);
    expect(await plan()).toEqual(before);
  });

  it("a finish of a book that wasn't a reread: no row", async () => {
    const before = await planned("reading", [["2027-Q1", 2, false]]);
    const change = (await w.saveBookStatus(USER, { bookId: "x", status: "read", finish }))!;
    expect(change.unplanned).toEqual([]);
    expect(await plan()).toEqual(before);
  });

  it.each([["2027-Q1", 2], ["2028", null], ["on_deck", 2]] as const)("a move off Read: the reread in %s", async (period, ordinal) => {
    const before = await planned("read", [[period, ordinal, true]]);
    const change = (await w.saveBookStatus(USER, { bookId: "x", status: "to_read" }))!;
    expect(change.unplanned?.map((p) => p.period)).toEqual([period]);
    expect(await ofX()).toEqual([]);
    expect(await w.undoBookStatus(USER, change)).toBe(true);
    expect(await plan()).toEqual(before);
  });

  it("*Read again*: the reread On deck, and its undo", async () => {
    const before = await planned("read", [["on_deck", 2, true]]);
    const change = (await w.saveBookStatus(USER, { bookId: "x", status: "reading" }))!;
    expect(change.unplanned?.map((p) => p.period)).toEqual(["on_deck"]);
    expect(await w.undoBookStatus(USER, change)).toBe(true);
    expect(await plan()).toEqual(before);
  });
});
