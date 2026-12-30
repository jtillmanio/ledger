// Task 6.49 (TASK-334; docs/review/tech-debt.md TD-04, TD-05, TD-08): each book-write rule is written once in
// src/db, so two copies can't come to disagree. The first half reads the source, every module of it (6.79); the rest
// runs the rules against the TEST database: which book an add's title and author mean, and what a status write takes
// out of the plan and puts back.
import { posix } from "node:path";
import ts from "typescript";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";
import { SRC, declared, parse, written, type Files } from "./db-source";

const USER = "test-user";
const DAY = "2027-02-10";
/** Before DAY whenever the test runs: a finish is refused before its start. */
const STARTED = new Date("2027-02-01T16:00:00Z");

const sql = testSql();
let w: typeof import("../src/db/book-add-queries")
  & typeof import("../src/db/book-add-writes")
  & typeof import("../src/db/book-status-writes")
  & typeof import("../src/db/plan-writes");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  w = {
    ...(await import("../src/db/book-add-queries")),
    ...(await import("../src/db/book-add-writes")),
    ...(await import("../src/db/book-status-writes")),
    ...(await import("../src/db/plan-writes")),
  };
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
 * Who uses what src/db exports, by `file#name` of the module that declares it. An import counts for that module however
 * many re-export lists it came through; standing on a list is no use of a name. Read from the syntax tree, so a name in
 * an error message, in a comment, on a field or on another file's own function isn't one either. An import through
 * `import *` or `export *` isn't followed: a function used only that way is reported.
 */
function usage(files: Files) {
  type Named = { file: string; name: string };
  const target = (file: string, specifier: ts.Expression) => {
    const to = (specifier as ts.StringLiteral).text;
    const path = to.startsWith("@/") ? posix.join("src", to.slice(2)) : posix.join(posix.dirname(file), to);
    return [`${path}.ts`, `${path}.tsx`, `${path}/index.ts`].find((f) => f in files) ?? to;
  };
  const modules = Object.fromEntries(Object.entries(files).map(([file, text]) => {
    const own = new Map<string, ts.Node>(), functions = new Set<string>(), exported = new Set<string>();
    const imports = new Map<string, Named>(), lists = new Map<string, Named>(), stars: string[] = [];
    const isFunction = (n?: ts.Node) => n !== undefined && (ts.isFunctionDeclaration(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n));
    const tree = parse(file, text);
    for (const s of tree.statements) {
      const names = declared(s);
      for (const [i, name] of names.entries()) {
        const node = ts.isVariableStatement(s) ? s.declarationList.declarations[i] : s;
        own.set(name, node);
        if (isFunction(ts.isVariableDeclaration(node) ? node.initializer : node)) functions.add(name);
        if (ts.canHaveModifiers(s) && ts.getModifiers(s)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) exported.add(name);
      }
      if (ts.isImportDeclaration(s)) {
        const names = s.importClause?.namedBindings;
        if (names && ts.isNamedImports(names)) {
          for (const e of names.elements) imports.set(e.name.text, { file: target(file, s.moduleSpecifier), name: (e.propertyName ?? e.name).text });
        }
      }
      // `export * from` and `export * as x from`.
      if (ts.isExportDeclaration(s) && s.moduleSpecifier && !(s.exportClause && ts.isNamedExports(s.exportClause))) stars.push(target(file, s.moduleSpecifier));
      if (ts.isExportDeclaration(s) && s.exportClause && ts.isNamedExports(s.exportClause)) {
        for (const e of s.exportClause.elements) {
          lists.set(e.name.text, { file: s.moduleSpecifier ? target(file, s.moduleSpecifier) : file, name: (e.propertyName ?? e.name).text });
        }
      }
    }
    // `export { x }` with no `from`: x is the file's own, or one it imported.
    for (const [as, to] of lists) {
      if (to.file !== file) continue;
      const from = imports.get(to.name);
      if (from) lists.set(as, from);
      else { exported.add(to.name); lists.delete(as); }
    }
    /** The names the file's code uses, a declaration's own name inside itself aside. */
    const used = new Set<string>();
    const walk = (node: ts.Node, inside: string[]) => {
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
      const at = [...inside, ...[...own].filter(([, d]) => d === node).map(([n]) => n)];
      // The name of a field, a parameter, a variable or a property (`x.name`, `{ name: … }`) is not the function's; `{ name }` is.
      const p = node.parent as (ts.Node & { name?: ts.Node; propertyName?: ts.Node; right?: ts.Node }) | undefined;
      const naming = p && !ts.isShorthandPropertyAssignment(p) && (p.name === node || p.propertyName === node || (ts.isQualifiedName(p) && p.right === node));
      if (ts.isIdentifier(node) && !naming && !at.includes(node.text)) used.add(node.text);
      ts.forEachChild(node, (c) => walk(c, at));
    };
    walk(tree, []);
    return [file, { own, functions, exported, imports, lists, stars, used }];
  }));
  /** The module that declares a name, through the lists between. */
  const origin = ({ file, name }: Named): string => {
    const next = modules[file]?.lists.get(name);
    return next ? origin(next) : `${file}#${name}`;
  };
  /** Everything a module offers, its lists and stars included. */
  const offers = (file: string): string[] => {
    const m = modules[file];
    return m ? [...[...m.exported].map((name) => `${file}#${name}`), ...[...m.lists.values()].map(origin), ...m.stars.flatMap(offers)] : [];
  };
  const imported = new Set<string>(), outside = new Set<string>(), listed = new Set<string>();
  for (const [file, { imports, lists, stars, used }] of Object.entries(modules)) {
    for (const [as, from] of imports) {
      if (!used.has(as)) continue;
      imported.add(origin(from));
      if (!file.startsWith("src/db/")) outside.add(origin(from));
    }
    for (const id of [...[...lists.values()].map(origin), ...stars.flatMap(offers)]) listed.add(id);
  }
  return { modules, imported, outside, listed };
}

/** The functions src/db exports that nothing uses, by name: no other file, and nothing else in the module itself. */
function uncalled(files: Files): string[] {
  const { modules, imported } = usage(files);
  return Object.entries(modules).filter(([file]) => file.startsWith("src/db/")).flatMap(([file, m]) =>
    [...m.functions].filter((n) => m.exported.has(n) && !m.used.has(n) && !imported.has(`${file}#${n}`))).sort();
}

/** Of these names, each that something other than a src/db module that uses it can reach, or that is gone. */
function leaked(names: string[], files: Files): string[] {
  const { modules, imported, outside, listed } = usage(files);
  return names.flatMap((name) => {
    const homes = Object.keys(modules).filter((f) => f.startsWith("src/db/") && modules[f].own.has(name));
    if (homes.length === 0) return [`${name}: declared nowhere`];
    return homes.map((f) => `${f}#${name}`).flatMap((id, i) => [
      ...(modules[homes[i]].exported.has(name) && !imported.has(id) ? [`${name}: exported, and no other file uses it`] : []),
      ...(outside.has(id) ? [`${name}: used outside src/db`] : []),
      ...(listed.has(id) ? [`${name}: on a re-export list`] : []),
    ]);
  });
}

describe("what src/db exports is used (TASK-374 AC-3)", () => {
  it("no function is exported that nothing in src/ calls (task 6.50): a test must prove the code the app runs", () => {
    // Each name here says which task, or which answer of the owner's, keeps it.
    const KEPT = [
      "removeIssueFromRun", // it stays: a screen may take one issue out of a run one day (owner, D-281 (1))
    ];
    expect(uncalled(SRC)).toEqual(KEPT.sort());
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
    const page = `import { imported, renamed as other } from "@/db/all-writes";
      function shadowed() { return imported() + other(); }
      shadowed();`;
    expect(uncalled({ "src/db/all-writes.ts": writes, "src/app/page.tsx": page })).toEqual(["again", "arrow", "property", "said", "shadowed"]);
  });

  it("a field, a parameter or a variable with the function's name is not a call, and { name } is", () => {
    const home = (text: string) => uncalled({ "src/db/plan-writes.ts": `export function place() { return 1; } ${text}` });
    expect(home("type Row = { place: number };")).toEqual(["place"]);
    expect(home("const put = (place: number) => 1;")).toEqual(["place"]);
    expect(home("function put() { const place = 1; }")).toEqual(["place"]);
    expect(home("const { place: at } = row;")).toEqual(["place"]);
    expect(home("const all = { place };")).toEqual([]);
  });

  const PLAN = "export function place() { return 1; }";
  it.each([
    ["export … from", 'export { place } from "./plan-writes";'],
    ["under another name", 'export { place as put } from "./plan-writes";'],
    ["an import, then export { … }", 'import { place } from "./plan-writes"; export { place };'],
  ])("a function named only on a re-export list is not used: %s", (_, list) => {
    expect(uncalled({ "src/db/plan-writes.ts": PLAN, "src/db/all-writes.ts": list })).toEqual(["place"]);
  });

  it.each<[string, Files]>([
    ["through a list", { "src/db/all-writes.ts": 'export { place } from "./plan-writes";', "src/app/page.tsx": 'import { place } from "@/db/all-writes"; place();' }],
    ["through two, renamed on each", {
      "src/db/middle.ts": 'export { place as put } from "./plan-writes";', "src/db/all-writes.ts": 'import { put } from "./middle"; export { put as set };',
      "src/app/page.tsx": 'import { set as go } from "@/db/all-writes"; go();',
    }],
    ["from a sibling module", { "src/db/book-writes.ts": 'import { place } from "./plan-writes"; const placed = place();' }],
    ["by a relative path", { "src/app/page.tsx": 'import { place } from "../db/plan-writes"; place();' }],
  ])("a function is used %s", (_, users) => {
    expect(uncalled({ "src/db/plan-writes.ts": PLAN, ...users })).toEqual([]);
  });

  it("a call of a function with the same name in another module is not a use of this one", () => {
    expect(uncalled({
      "src/db/plan-writes.ts": PLAN, "src/db/listen-writes.ts": PLAN, "src/app/page.tsx": 'import { place } from "@/db/listen-writes"; place();',
    })).toEqual(["place"]);
  });

  it("a value only its own module uses isn't exported (task 6.50, TD-19)", () => {
    expect(leaked([
      "CALIBRE_COLUMNS", "MAX_RECORDS", "isMembers", "PAUSED_AFTER_DAYS", "UP_NEXT_ROWS", "SHEET_CAST", "FACET_LIMIT",
      "FILM_STATUSES", "SEASON_STATUSES", "SHOW_STATUSES", "UNLISTS_FROM", "restoreToPlan", "LEAVES_LISTEN_QUEUE",
    ], SRC)).toEqual([]);
  });

  it("one a sibling module needs is exported to it, and not put on a re-export list for the rest", () => {
    const base = { "src/db/write-base.ts": "export const LIMIT = 1;" };
    const sibling = { "src/db/plan-writes.ts": 'import { LIMIT } from "./write-base"; export const over = LIMIT + 1;' };
    expect(leaked(["LIMIT"], { ...base, ...sibling })).toEqual([]);
    expect(leaked(["LIMIT"], base)).toEqual(["LIMIT: exported, and no other file uses it"]);
    expect(leaked(["LIMIT"], { ...base, ...sibling, "src/db/all-writes.ts": 'export { LIMIT } from "./write-base";' })).toEqual(["LIMIT: on a re-export list"]);
    for (const star of ['export * from "./write-base";', 'export * as base from "./write-base";']) {
      expect(leaked(["LIMIT"], { ...base, ...sibling, "src/db/all-writes.ts": star }), star).toEqual(["LIMIT: on a re-export list"]);
    }
    expect(leaked(["LIMIT"], { ...base, ...sibling, "src/app/page.tsx": 'import { LIMIT } from "@/db/write-base"; alert(LIMIT);' })).toEqual(["LIMIT: used outside src/db"]);
    expect(leaked(["GONE"], base)).toEqual(["GONE: declared nowhere"]);
  });
});

describe("each rule is written once in src/db (AC-1)", () => {
  it("the match of a title and an author to a book", () => {
    expect(written(/lower\(b\.title\) = lower\(q\.title\) AND lower\(a\.name\) = lower\(q\.author\)/g)).toEqual(["SAME_BOOK"]);
    // However it is worded: on two joins, with parameters, or the other way round (task 6.83).
    expect(written(/lower\(a\.name\) =|= lower\(a\.name\)/g)).toEqual(["SAME_BOOK"]);
  });

  it("a book left at a level: live, and neither read nor DNF", () => {
    expect(written(/eq\(LEVEL\[kind\], id\), isNull\(books\.deletedAt\)/g)).toEqual(["leftAt"]);
  });

  it("taking a book's plan rows out and keeping them for the undo", () => {
    expect(written(/async function saveBookStatusIn\(/g)).toEqual(["saveBookStatusIn"]);
    expect(written(/PRIOR_FIELDS|asPrior/g)).not.toContain("saveBookStatusIn");
    expect(written(/rows\.map\(asPrior\)/g)).toEqual(["takeFromPlan"]);
  });

  it("a list of texts as a Postgres array", () => {
    expect(written(/ARRAY\[\$\{sql\.join\([^\]]*\]::text\[\]/g)).toEqual(["textArray"]);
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

  it("the check before an add and the add name the same book: another letter case, two authors with one title, a removed book (task 6.83)", async () => {
    await sql`INSERT INTO authors (id, name) VALUES ('ot', 'Other Author')`;
    await sql`INSERT INTO books (id, title, author_id) VALUES ('twice', 'Twice Told', 'au'), ('one-au', 'One Title', 'au'), ('one-ot', 'One Title', 'ot')`;
    await removed("taken-off", "Taken Off");
    const lines = [
      { title: "TWICE told", author: "AN author" }, { title: "One Title", author: "An Author" },
      { title: "one title", author: "OTHER Author" }, { title: "Taken Off", author: "An Author" },
    ];
    const checked = await w.bookMatches(USER, lines);
    expect(checked.map((c) => c.match?.bookId ?? null)).toEqual(["twice", "one-au", "one-ot", null]);
    // The check reads live books alone. The add brings the removed one back, so there is still one row of it.
    const done = await w.addBooks(USER, lines.map((l) => ({ ...l, series: null, position: null })), w.SOMEDAY);
    expect(done).toMatchObject({ ok: true, matched: ["twice", "one-au", "one-ot"], created: ["taken-off"] });
    expect((await sql`SELECT id FROM books ORDER BY id`).map((b) => b.id)).toEqual(["one-au", "one-ot", "taken-off", "twice"]);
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
