// Task 6.77 (part 3, TASK-369; docs/review/architecture-review.md AR-7, D-282): what an Undo sends back is checked beside
// the type it is, in src/db. No route has a check of its own for a type src/db exports, and each undo is refused in the
// words it always was, writing nothing, when a field of it is missing, of the wrong kind, or a value no write sends.
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import { testSql, truncateAll } from "./db";
import { parse, SRC } from "./db-source";

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => "test-user", requireUserId: async () => "test-user",
}));

/** Does `x` say no more than that it isn't undefined or null? A filter, which checks nothing. */
function onlyDropsNothing(f: ts.SignatureDeclaration): boolean {
  if (!ts.isArrowFunction(f) || !ts.isBinaryExpression(f.body)) return false;
  return f.body.operatorToken.getText().startsWith("!=") && /^(undefined|null)$/.test(f.body.right.getText());
}

/**
 * The checks a file has for types `src/db` exports, by name. A check is a function, of any form, that is handed
 * something unread and says it is such a type: `v is T` or a `T` built from it. Of an `unknown`, a type that only
 * holds one counts too (`{ kind: "move"; move: ShelfMove }`). Of a request's body (a record), or a callback's parameter
 * with no type written, only the type itself does: a route's own parse of its body may name one in a shape of its own.
 * A check that says true or false and names no type isn't seen, nor one with no return type written, nor one inline in
 * a handler.
 */
function checksOfDbTypes(file: string, text: string): string[] {
  const source = parse(file, text);
  const exported = new Set<string>();
  const own = new Map<string, ts.Node>();
  for (const s of source.statements) {
    if (ts.isTypeAliasDeclaration(s)) own.set(s.name.text, s.type);
    if (ts.isInterfaceDeclaration(s)) own.set(s.name.text, s);
    if (!ts.isImportDeclaration(s) || !/^@\/db(\/|$)|\/db(\/|$)/.test((s.moduleSpecifier as ts.StringLiteral).text)) continue;
    const names = s.importClause?.namedBindings;
    if (names && ts.isNamedImports(names)) names.elements.forEach((e) => exported.add(e.name.text));
  }

  /** Is the type one of src/db's, one of several that may be, or a list of them? With `within`, does it hold one at all? */
  const isDbs = (type: ts.Node | undefined, within: boolean, seen: string[] = []): boolean => {
    if (!type) return false;
    if (ts.isTypeReferenceNode(type)) {
      const name = type.typeName.getText();
      if (name === "Promise") return false;
      if (exported.has(name) || (type.typeArguments ?? []).some((t) => isDbs(t, within, seen))) return true;
      return !seen.includes(name) && isDbs(own.get(name), within, [...seen, name]);
    }
    const holds = within || ts.isUnionTypeNode(type) || ts.isIntersectionTypeNode(type) || ts.isArrayTypeNode(type)
      || ts.isTypeOperatorNode(type) || ts.isParenthesizedTypeNode(type) || ts.isTypePredicateNode(type);
    return holds && (ts.forEachChild(type, (c) => isDbs(c, within, seen) || undefined) ?? false);
  };

  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isFunctionLike(node) && node.type && !onlyDropsNothing(node)) {
      const handed = node.parameters.map((p) => p.type?.getText() ?? "none written");
      const unread = handed.some((t) => /^\(?(unknown|any)\b/.test(t));
      const partly = handed.some((t) => t === "none written" || /\b(unknown|any)\b/.test(t));
      if ((unread && isDbs(node.type, true)) || (partly && isDbs(node.type, false))) {
        const name = node.name ?? (ts.isVariableDeclaration(node.parent) ? node.parent.name : undefined);
        found.push(name?.getText() ?? "(no name)");
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

const API = "src/app/api/";

describe("a check sits beside its type", () => {
  it("no file under src/app/api checks a type src/db exports", () => {
    const files = Object.entries(SRC).filter(([f]) => f.startsWith(API));
    expect(files.length).toBeGreaterThan(50);
    const found = files.flatMap(([f, text]) => checksOfDbTypes(f, text).map((name) => `${f.slice(API.length)}: ${name}`));
    expect(found).toEqual([]);
  });

  const IMPORTS = 'import { undoMove, type Move, type Row } from "@/db/plan-writes";\nimport type { Day } from "@/lib/day";\n';
  const checks = (code: string) => checksOfDbTypes("route.ts", IMPORTS + code);

  it.each([
    ["a function", "function valid(c: unknown): c is Move { return true; }", "valid"],
    ["an arrow", "const isMove = (c: unknown): c is Move => true;", "isMove"],
    ["a function expression", "const isMove = function (c: unknown): c is Move { return true; };", "isMove"],
    ["a check by its type", "const isMove: (c: unknown) => c is Move = () => true;", "isMove"],
    ["a list", "function rows(c: unknown): c is Row[] { return true; }", "rows"],
    ["any", "function valid(c: any): c is Move { return true; }", "valid"],
    ["one that rebuilds it", "function parseMove(raw: unknown): Move | undefined { return undefined; }", "parseMove"],
    ["a list rebuilt", "const parseRows = (raw: unknown): readonly Row[] | null => null;", "parseRows"],
    ["one with more than the body", "function valid(id: string, c: unknown): c is Move { return true; }", "valid"],
    ["a type of the route's own that holds one", 'type Undo = { kind: "move"; move: Move };\nfunction parseUndo(raw: unknown): Undo | undefined { return undefined; }', "parseUndo"],
    ["an interface that holds one", "interface Undo { move: Move }\nfunction parseUndo(raw: unknown): Undo | undefined { return undefined; }", "parseUndo"],
    ["the body itself", "function parseAdd(body: Record<string, unknown>): Move | null { return null; }", "parseAdd"],
    ["a body that may be none", "function parseAdd(body: Record<string, unknown> | null): Move | null { return null; }", "parseAdd"],
    ["the body by another name of the type", "type Add = Move;\nfunction parseAdd(body: Record<string, unknown>): Add | null { return null; }", "parseAdd"],
    ["a callback", "const items = list(body.items, (i): Move | undefined => undefined);", "(no name)"],
    ["a type imported by a longer path", 'import type { Other } from "../../../db/other";\nfunction valid(c: unknown): c is Other { return true; }', "valid"],
  ])("sees %s", (_, code, name) => expect(checks(code)).toEqual([name]));

  it.each([
    ["a type of lib's", "const isDay = (d: unknown): d is Day => true;"],
    ["a field", "const isId = (v: unknown): v is string => true;"],
    ["a type of the route's own", "type Ask = { name: string };\nfunction parse(raw: unknown): Ask | undefined { return undefined; }"],
    ["the route's own shape of its body, with one inside",
      'type Ask = { kind: "name"; name: string } | { kind: "undo"; change: Move };\nfunction parse(b: Record<string, unknown>): Ask | undefined { return undefined; }'],
    ["a body with one in a field", "function names(body: Record<string, unknown>): body is { id: string; move: Move } { return true; }"],
    ["a filter of what a check left out", "const all = parsed.every((m): m is Move => m !== undefined);"],
    ["a function of values already read", "function answer(move: Move, gone: string): Move { return move; }"],
    ["a write", "async function write(body: Record<string, unknown>): Promise<Move | null> { return null; }"],
    ["a type that names itself", "type Tree = { of: Tree };\nfunction parse(raw: unknown): Tree | undefined { return undefined; }"],
  ])("leaves %s", (_, code) => expect(checks(code)).toEqual([]));
});

const sql = testSql();
let appSql: { end: () => Promise<void> };
/** Every table's rows, each table's as one hash: a write anywhere changes it. */
async function stored() {
  const tables = await sql<{ name: string }[]>`
    SELECT quote_ident(table_name) AS name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1`;
  const [row] = await sql.unsafe(`SELECT ${tables.map((t) => `(SELECT md5(string_agg(r::text, ' ' ORDER BY r::text)) FROM ${t.name} r) AS ${t.name}`).join(", ")}`);
  return JSON.stringify(row);
}

beforeAll(async () => {
  process.env.DATABASE_URL = requireTestUrl();
  appSql = (await import("../src/db")).sql;
  vi.stubGlobal("fetch", () => { throw new Error("an undo asked an outside service"); });
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES ('test-user', 'Test')`;
  await sql`INSERT INTO runs (id, title) VALUES ('r', 'Run')`;
  // A deleted view comes back wherever its name is free, so here it isn't. The reset doesn't reach watch_views.
  await sql`DELETE FROM watch_views`;
  await sql`INSERT INTO watch_views (id, name) VALUES ('another', 'Long films')`;
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await sql`DELETE FROM watch_views`;
  await appSql.end();
  await sql.end();
});

type Json = unknown;
type Answer = readonly [status: number, error: string];
type Undo = {
  /** `METHOD route`, as under src/app/api. */
  route: string;
  /** What the write answered, as the undo sends it back. */
  token: Json;
  /** The body it goes in: `{ change: token }` unless said. `whole`: the token is the body. */
  key?: string; whole?: true; beside?: Record<string, unknown>;
  /** The token as it is passes the check, and the write finds nothing of it here: its answer. */
  passes: Answer;
  refused: string;
  /** Fields a token may leave out, `""` the token itself, and what one with no token at all is told when it's something else. */
  may?: string[]; none?: string;
  /** Fields never read: another kind in them changes nothing. */
  unread?: string[];
  /** Values of the right kind no write sends, and ones that pass though they look unlikely. */
  never?: [path: string, value: Json][]; also?: [path: string, value: Json][];
  /** Nothing beside its own fields is let through. */
  exact?: true;
};

const LONG = "x".repeat(301);
const DAY = "2026-03-01";
const STAMP = "2026-03-01T12:00:00.000Z";
const DATES = { startedOn: "2026-02-01", startPrecision: "exact", finishedOn: DAY, precision: "exact" };
const EXIT = { year: 2026, before: [{ readId: 4, rank: 1 }], after: [{ readId: 4, rank: null }], left: [5] };
const FINISHED = {
  bookId: "b", status: "read", prior: { status: "reading", ...DATES, finishedOn: null, precision: "none", parkedOn: null, positionPercent: 40 },
  appended: 3, format: "text", edited: null, backfilled: null, unranked: null,
  follows: [{ kind: "series", id: "s", prior: "tracking" }], unqueued: 2,
  unplanned: [{ period: "2026-Q1", ordinal: 1, reread: true, addedAt: STAMP }],
  decked: { bookId: "next", ordinal: 1, prior: "to_read", addedAt: STAMP },
};
const REDATED = {
  bookId: "b", status: "read", prior: { status: "read", ...DATES }, appended: null, edited: { id: 4, ...DATES }, backfilled: null, unranked: EXIT,
};
const PARKED = {
  bookId: "b", status: "parked", prior: { status: "to_read", ...DATES, startedOn: null, startPrecision: "none", finishedOn: null, precision: "none" },
  appended: null, edited: null, backfilled: null, unplanned: [{ period: "on_deck", ordinal: null }],
};
const LET_GO = { ...PARKED, status: "unlisted", unplanned: [], prior: { ...PARKED.prior, status: "parked", parkedOn: DAY } };
const MOVE = {
  bookId: "b", from: "2026", to: "2026-Q2", placed: true, reread: true, prior: [{ period: "2026", ordinal: 1, reread: true, addedAt: STAMP }],
};
const MOVE_MAY = ["reread", "prior.0.reread", "prior.0.addedAt"];
const MOVE_NEVER: [string, Json][] = [
  ["bookId", ""], ["bookId", "x".repeat(201)], ["from", "2026-Q5"], ["from", "2026-Q2"], ["to", "2026-03"], ["prior.0.period", "someday"],
  ["prior.0.period", "2026-Q9"], ["prior.0.ordinal", 0], ["prior.0.addedAt", DAY],
];
const FILM = { status: "watched", watchedOn: DAY, startedOn: null, rating: 4.5, notes: "again", parkedOn: null };
const SEASON = { status: "watching", watchedOn: null, startedOn: DAY, rating: null, notes: null, parkedOn: null };
const COPY = { id: 1, bookId: "b", format: "audio", name: "Folio", state: "own" };
const VIEW = { id: "v", name: "Long films", filters: {} };
const NAME = { title: "Dune", authorId: "frank-herbert", titleByHand: false, authorByHand: true };
const ORDER = { before: ["a", "b"], after: ["b", "a"] };
const TAKEN_OFF = { note: "why", before: ["a", "b"], after: ["b"] };

/** This many ids, each another. */
const ids = (n: number) => Array.from({ length: n }, (_, i) => `id-${i}`);
const at = (prefix: string, paths: string[]) => paths.map((p) => `${prefix}.${p}`);
const under = (prefix: string, values: [string, Json][]) => values.map(([p, v]): [string, Json] => [`${prefix}.${p}`, v]);

const STATUS = { route: "DELETE progress/book", passes: [409, "The book has changed since."], refused: "change is a status write's answer" } as const;
const REMOVED: Answer = [409, "Couldn't undo. Something has changed since."];
const SHELF = {
  route: "PATCH shelves/[id]", key: "undo", passes: [404, "no such shelf"], exact: true,
  refused: "the body is one of { name }, { delete: true }, { description }, { bookId, note }, { bookId, to }, { bookId, remove: true } "
    + "or { undo: change }, a name 1 to 300 characters, a note or description at most 10000 characters and to a position, 1 or more",
} as const;
const TITLE_SHELF = {
  route: "PATCH watch/shelves/[id]", key: "undo", passes: [404, "no such shelf"], exact: true,
  refused: "the body is one of { description }, { titleId, note }, { titleId, to }, { titleId, remove: true } or { undo: change }, "
    + "a note or description at most 10000 characters and to a position, 1 or more",
} as const;
const WATCHED = { route: "DELETE watch/status", passes: [409, "This title has changed since."], refused: "change is a watch write's answer" } as const;
const VIEWS = {
  route: "POST watch/views", key: "undo", passes: [409, "Couldn't undo. The view has changed since."],
  refused: "the body is { name, filters? } (a name of 1 to 300 characters, filters an object) or { undo: change }",
} as const;
const COPIES = {
  route: "PATCH books/owned", key: "undo", passes: [404, "no such copy"], refused: "undo is a change this route answered, on its own",
  none: "copyId is a copy's id",
} as const;
const REBALANCED = { route: "DELETE plan/rebalance", key: "undo", passes: REMOVED, refused: "undo is what POST answered" } as const;

const UNDOS: Record<string, Undo> = {
  "Done reviewing": {
    route: "DELETE parked/review", token: { prior: DAY, reviewedOn: "2026-06-01" }, passes: [409, "The review has changed since."],
    refused: "change is a Done reviewing's answer", never: [["prior", "2026-02-30"], ["reviewedOn", "June"]],
  },
  "a finish": {
    ...STATUS, token: FINISHED, unread: ["format"],
    may: ["format", "unranked", "follows", "unqueued", "unplanned", "unplanned.0.addedAt", "decked", "decked.addedAt", "prior.parkedOn",
      "prior.positionPercent"],
    never: [["status", "eaten"], ["prior.status", "eaten"], ["prior.precision", "month"], ["prior.startPrecision", "month"],
      ["prior.positionPercent", 101], ["prior.positionPercent", 1.5], ["prior.parkedOn", DAY], ["appended", 0], ["appended", 2 ** 31],
      ["backfilled", 4], ["follows.0.kind", "author"], ["follows.0.id", ""], ["follows.0.prior", "off"], ["unqueued", 0],
      ["unplanned.0.period", "2026-Q5"], ["unplanned.0.period", "someday"], ["unplanned.0.ordinal", 0], ["unplanned.0.reread", false],
      ["decked.bookId", "b"], ["decked.prior", "read"], ["unranked", EXIT]],
  },
  "a finish corrected to another year": {
    ...STATUS, token: REDATED, may: ["unranked"],
    never: [["edited.id", 0], ["edited.precision", "month"], ["edited.finishedOn", "2026-13-01"], ["edited", null], ["appended", 3],
      ["unranked.year", 2026.5], ["unranked.left", [4]], ["unranked.after", [{ readId: 9, rank: null }]], ["unranked.after.0.rank", 2]],
  },
  "a park": {
    ...STATUS, token: PARKED, may: ["unplanned"],
    also: [["bookId", LONG]], never: [["status", "unlisted"], ["unplanned.0.period", "2026-03"], ["prior.status", "parked"],
      // Only a finish that logged a read follows anything.
      ["follows", FINISHED.follows]],
  },
  "a parked book let go": { ...STATUS, token: LET_GO, may: ["unplanned"], never: [["prior.status", "to_read"], ["prior.parkedOn", "June"], ["prior", null]] },
  "a DNF's reason, beside its status": {
    route: "DELETE progress/book", key: "note", beside: { change: PARKED }, token: { bookId: "b", prior: "before", note: null },
    passes: STATUS.passes, refused: "note is the same book's note write's answer", may: [""],
    never: [["bookId", "another"]], also: [["note", "x".repeat(10_001)]],
  },
  "a note": {
    route: "DELETE progress/book/note", token: { bookId: "b", prior: null, note: "after" }, passes: [409, "The note has changed since."],
    refused: "change is a note write's answer", never: [["bookId", ""], ["note", "x".repeat(10_001)]], also: [["prior", "x".repeat(10_001)]],
  },
  "a position": {
    route: "DELETE progress/book/position", token: { bookId: "b", prior: null, percent: 40 }, passes: [409, "The position has changed since."],
    refused: "change is a position write's answer", never: [["bookId", ""], ["prior", -1], ["percent", 101], ["percent", 0.5]],
  },
  "a rank": {
    route: "DELETE progress/book/rank",
    token: { readId: 1, bookId: "b", year: 2026, before: [{ readId: 1, rank: null }], after: [{ readId: 1, rank: 1 }], left: [1], backfilled: 1 },
    passes: [409, "The ranking has changed since."], refused: "change is a rank write's answer",
    never: [["readId", 0], ["bookId", ""], ["year", 2026.5], ["year", null], ["before", []], ["before.0.readId", 2], ["before.0.rank", 1],
      ["after.0.rank", 0], ["after.0.rank", null], ["left.0", 0], ["left", Array(1001).fill(1)], ["backfilled", 2]],
  },
  "a re-date": {
    route: "DELETE progress/book/read", key: "redate", token: { bookId: "b", readId: 4, before: DATES, after: { ...DATES, finishedOn: "2025-03-01", startedOn: null, startPrecision: "none" }, unranked: EXIT },
    passes: [409, "The read has changed since."], refused: "redate is a re-date's answer", may: ["unranked"],
    never: [["bookId", ""], ["readId", 0], ["readId", 9], ["readId", null], ["before.precision", "month"], ["before.startPrecision", "none"],
      ["before.startedOn", "2026-04-01"], ["after.precision", "none"], ["unranked.before.0.rank", null]],
  },
  "a start re-dated, the read in progress": {
    route: "DELETE progress/book/read", key: "redate", token: { bookId: "b", readId: null, before: { ...DATES, finishedOn: null, precision: "none" }, after: { ...DATES, finishedOn: null, precision: "none" } },
    passes: [409, "The read has changed since."], refused: "redate is a re-date's answer", never: [["after", DATES], ["unranked", EXIT]],
  },
  "a past read": {
    route: "DELETE progress/book/read", key: "logged",
    token: { bookId: "b", readId: 4, backfilled: 3, prior: { finishedOn: DAY, precision: "exact" }, reads: "[]" },
    passes: [409, "The book's reads have changed since."], refused: "logged is a past read's answer", none: "redate is a re-date's answer",
    never: [["bookId", ""], ["readId", 0], ["backfilled", 0], ["prior.precision", "none"], ["reads", ""], ["reads", "x".repeat(200_001)]],
  },
  "which copy a listen was": {
    route: "DELETE progress/book/read", key: "copied", token: { bookId: "b", readId: 4, before: null, after: 2 },
    passes: [409, "The read has changed since."], refused: "copied is a copy change's answer", none: "redate is a re-date's answer",
    never: [["bookId", ""], ["readId", 0], ["before", 0], ["after", 1.5]],
  },
  "a film's mark": {
    ...WATCHED, token: { target: { titleId: "t" }, kind: "movie", prior: { ...FILM, status: "to_watch", watchedOn: null }, after: FILM, appended: 1 },
    never: [["target.titleId", ""], ["target", { seasonId: "s" }], ["target", { titleId: "t", seasonId: "s" }], ["kind", "album"], ["kind", "season"],
      ["prior.status", "eaten"], ["after.status", null], ["after.watchedOn", "2026-02-30"], ["after.rating", 4.2], ["after.rating", 6],
      ["after.startedOn", DAY], ["after.parkedOn", DAY], ["after.status", "parked"], ["appended", 0]],
  },
  "a season's mark": {
    ...WATCHED, token: { target: { seasonId: "s" }, kind: "season", prior: null, after: SEASON, appended: null },
    never: [["kind", "tv"], ["after.status", "dropped"], ["after.startedOn", "soon"]],
  },
  "a show's drop": {
    ...WATCHED, token: { target: { titleId: "t" }, kind: "tv", prior: { ...FILM, status: null, watchedOn: null }, after: { ...FILM, status: "dropped", watchedOn: null }, appended: null },
    never: [["after.status", "watching"]],
  },
  "a new view": {
    ...VIEWS, token: { kind: "create", view: VIEW },
    never: [["kind", "merge"], ["view.id", ""], ["view.id", LONG], ["view.name", ""], ["view.name", " Long films"], ["view.name", LONG], ["view.filters", []]],
  },
  "a view renamed": { ...VIEWS, token: { kind: "rename", id: "v", before: "Long", after: "Short" }, never: [["id", LONG], ["before", ""], ["after", "Short  films"]] },
  "a view deleted": {
    ...VIEWS, token: { kind: "delete", view: VIEW, titles: [{ titleId: "t", hand: "added" }] },
    never: [["titles.0.titleId", ""], ["titles.0.hand", "eaten"], ["titles", Array(10_001).fill({ titleId: "t", hand: "added" })]],
  },
  "a view's title": {
    ...VIEWS, token: { kind: "title", id: "v", titleId: "t", before: null, after: "removed" },
    never: [["titleId", LONG], ["before", "eaten"], ["after", "eaten"]],
  },
  "a copy added": {
    ...COPIES, passes: [409, "Couldn't undo. This book's copies have changed since."],
    token: { kind: "add", copy: COPY, was: { name: null, unlisted: true, any: 2 } }, may: ["was", "was.any", "copy.state"],
    never: [["kind", "eaten"], ["copy.id", 0], ["copy.bookId", ""], ["copy.bookId", LONG], ["copy.format", "ebook"], ["copy.name", ""],
      ["copy.name", " Folio"], ["copy.name", LONG], ["copy.state", "lent"], ["copy.state", "want"], ["was.name", ""], ["was.any", 0]],
    also: [["copy.bookId", "x".repeat(300)]],
  },
  "a copy renamed": { ...COPIES, token: { kind: "rename", copyId: 1, prior: null, name: "Folio" }, never: [["copyId", 0], ["prior", ""], ["name", " Folio"]] },
  "a copy removed": {
    ...COPIES, token: { kind: "remove", copy: COPY, reads: [1] }, may: ["copy.state"], never: [["reads.0", 0], ["reads", Array(1001).fill(1)]],
  },
  "a move in the plan": {
    route: "DELETE plan", key: "move", token: MOVE, passes: REMOVED, may: MOVE_MAY, never: [...MOVE_NEVER, ["prior", Array(21).fill(MOVE.prior[0])]],
    refused: "move is what POST answered: { bookId, from, to, placed, prior: [{ period, ordinal }] }",
  },
  "a book's name": {
    route: "DELETE books/name", token: { bookId: "b", prior: NAME, now: { ...NAME, authorId: null } }, passes: [404, "no such book"],
    refused: "change is a name write's answer", never: [["bookId", LONG], ["prior.title", ""], ["now.authorId", ""]], also: [["prior.title", LONG]],
  },
  "books added": {
    route: "DELETE books", whole: true, passes: REMOVED,
    token: {
      destination: { kind: "shelf", shelfId: "s" }, created: ["a"], added: ["b"], statused: ["a"], promoted: ["b"],
      unparked: [{ bookId: "b", parkedOn: DAY }], moved: [{ bookId: "b", prior: MOVE.prior }], got: [{ bookId: "b", unlisted: false }], dates: [{ bookId: "b", date: DAY, source: "hand" }],
      restored: [{ bookId: "b", date: DAY, source: "hardcover", wasDate: DAY, movedOn: DAY }], newShelf: true, note: { id: 1, bookId: "b" },
    },
    may: ["destination", "statused", "promoted", "unparked", "moved", "moved.0.prior.0.reread", "moved.0.prior.0.addedAt", "got", "dates", "restored", "newShelf", "note"],
    never: [["", { created: [], added: [] }], ["destination.kind", "new_shelf"], ["destination.shelfId", ""], ["created.0", ""], ["added.0", LONG], ["added", Array(501).fill("b")],
      ["unparked.0.bookId", ""], ["unparked.0.parkedOn", "June"], ["got.0.bookId", LONG],
      ["moved.0.bookId", ""], ["moved.0.prior", []], ["moved.0.prior", Array(21).fill(MOVE.prior[0])], ["moved.0.prior.0.period", "someday"],
      ["moved.0.prior.0.period", "2026-Q9"], ["moved.0.prior.0.ordinal", 0], ["moved.0.prior.0.addedAt", DAY],
      ["moved", ids(501).map((bookId) => ({ bookId, prior: MOVE.prior }))],
      ["got", ids(501).map((bookId) => ({ bookId, unlisted: false }))], ["dates.0.date", null], ["dates.0.source", "calibre"],
      ["restored.0.date", null], ["restored.0.source", "calibre"], ["restored.0.wasDate", null], ["restored.0.movedOn", "June"],
      ["note.id", 0], ["note.bookId", ""]],
    refused: "destination, and created, added and (if any) statused and promoted: lists of book ids; "
      + "unparked, if any, is a list of { bookId, parkedOn }; moved, if any, is a list of { bookId, prior }, prior the plan "
      + "rows it left ({ period, ordinal, reread, addedAt }); got, if any, is a list of { bookId, unlisted }; "
      + "dates, if any, is a list of { bookId, date, source } (YYYY-MM-DD and 'hardcover' or 'hand', or date: null "
      + "alone); restored, if any, is a list of { bookId, date, source, wasDate, movedOn } (days or null, wasDate "
      + "and movedOn both or neither); newShelf, if any, is true or false; note, if any, is { id, bookId }",
  },
  "a quarter's draft": {
    route: "DELETE plan/draft", key: "undo", passes: REMOVED, refused: "undo is what POST answered",
    token: { moves: [MOVE], statused: ["b"], promoted: ["c"], unparked: [{ bookId: "d", parkedOn: DAY }], readBefore: ["c"] },
    may: at("moves.0", MOVE_MAY),
    never: [...under("moves.0", MOVE_NEVER), ["moves", []], ["moves", ids(201).map((bookId) => ({ ...MOVE, bookId }))], ["statused", ids(201)], ["statused", ["b", "b"]], ["promoted.0", ""], ["readBefore.0", "x".repeat(201)],
      ["unparked.0.bookId", ""], ["unparked.0.parkedOn", "June"]],
  },
  "a stretch year": { ...REBALANCED, token: { kind: "accept", year: 2026 }, never: [["kind", "eaten"], ["year", 99], ["year", 2026.5]] },
  "a quarter kept": { ...REBALANCED, token: { kind: "keep", period: "2026-Q4" }, never: [["period", "2026"], ["period", "2026-Q5"], ["period", "x-Q1"]] },
  "an overage moved": {
    ...REBALANCED, token: { kind: "moves", moves: [MOVE] }, may: at("moves.0", MOVE_MAY), never: [...under("moves.0", MOVE_NEVER), ["moves", Array(501).fill(MOVE)]],
  },
  "a year evened out": {
    ...REBALANCED, token: { kind: "even", layout: { year: 2026, rows: [{ bookId: "b", period: "2026-Q1", ordinal: 1 }] } },
    never: [["layout.year", 99], ["layout.rows.0.bookId", ""], ["layout.rows.0.bookId", "x".repeat(201)], ["layout.rows.0.period", "2026-Q5"],
      ["layout.rows.0.period", "x-Q1"], ["layout.rows.0.ordinal", 0],
      ["layout.rows", ids(501).map((bookId, i) => ({ bookId, period: "2026-Q1", ordinal: i + 1 }))]],
  },
  "a book moved on a shelf": { ...SHELF, token: { shelfId: "x", bookId: "a", ...ORDER }, never: [["shelfId", "y"], ["bookId", ""], ["bookId", LONG], ["before", []], ["before", ids(5001)], ["after.0", ""]] },
  "a shelf's note": { ...SHELF, token: { shelfId: "x", bookId: "a", prior: null, note: "why" }, never: [["shelfId", "y"], ["prior", ""], ["note", "x".repeat(10_001)]] },
  // Without its note it is a move by its fields, and a move's undo finds no shelf either.
  "a book taken off a shelf": {
    ...SHELF, token: { shelfId: "x", bookId: "a", ...TAKEN_OFF }, may: ["note"],
    never: [["shelfId", "y"], ["bookId", "c"], ["note", ""], ["before", ["a", "a"]], ["after", ["a"]], ["after", ["b", "a"]]],
  },
  "a shelf's description": { ...SHELF, token: { shelfId: "x", prior: "old", description: null }, never: [["shelfId", "y"], ["prior", ""], ["prior", "x".repeat(10_001)]] },
  "a shelf renamed": { ...SHELF, token: { shelfId: "x", prior: "Old", name: "New" }, never: [["shelfId", "y"], ["prior", ""], ["name", " New"], ["name", LONG]] },
  "a shelf deleted": { ...SHELF, token: { shelfId: "x", deletedAt: STAMP }, never: [["shelfId", "y"], ["deletedAt", ""], ["deletedAt", "x".repeat(65)]] },
  "a title moved on a shelf": { ...TITLE_SHELF, token: { shelfId: "x", titleId: "a", ...ORDER }, never: [["shelfId", "y"], ["titleId", ""], ["after", []]] },
  "a title's note on a shelf": { ...TITLE_SHELF, token: { shelfId: "x", titleId: "a", prior: "old", note: null }, never: [["shelfId", "y"], ["prior", ""], ["prior", "x".repeat(10_001)]] },
  "a title taken off a shelf": {
    ...TITLE_SHELF, token: { shelfId: "x", titleId: "a", ...TAKEN_OFF }, may: ["note"],
    never: [["shelfId", "y"], ["titleId", "c"], ["before", ["a", "a"]], ["after", ["a"]]],
  },
  "a title shelf's description": { ...TITLE_SHELF, token: { shelfId: "x", prior: null, description: "new" }, never: [["shelfId", "y"], ["description", ""]] },
  "titles added to a shelf": {
    route: "PATCH watch/shelves", key: "undo", token: { shelfId: "s", name: "Films", created: false, added: ["t"] }, passes: [404, "No such shelf."], exact: true,
    never: [["shelfId", ""], ["shelfId", LONG], ["name", LONG], ["added.0", ""], ["added", Array(5001).fill("t")]], also: [["name", ""], ["added", []]],
    refused: "the body is { name } (1 to 300 characters), { titleIds, shelfId } or { titleIds, newShelf }, 1 to 5000 ids, or { undo: change }",
  },
  "issues inserted in a run": {
    route: "DELETE runs/[runId]/issues", whole: true, token: { after: 1, created: [1], restored: [{ id: 2, sequence: 3 }], revived: ["x-men-1"] },
    passes: [409, "The run has changed since."], refused: "after, created, restored and revived are the insert's own answer", may: ["revived"],
    never: [["", { after: 1, created: [], restored: [] }], ["after", -1], ["after", 0.5], ["created.0", 0], ["created", Array(1000).fill(1)], ["restored.0.id", 0], ["restored.0.sequence", 0], ["revived.0", ""], ["revived.0", LONG],
      ["revived", ids(1001)]],
    also: [["after", 0], ["created", Array(999).fill(1)]],
  },
  "the note those issues came from": {
    route: "DELETE runs/[runId]/issues", key: "note", beside: { after: 1, created: [1], restored: [] }, token: 1,
    passes: [409, "The run has changed since."], refused: "note is the inbox note the insert resolved", may: [""], never: [["", 0]],
  },
};

/** Every field of a token, the token itself first (`""`): `prior.0.period`. */
function fields(v: Json, path = ""): string[] {
  const inside = v !== null && typeof v === "object" ? Object.entries(v) : [];
  // A list's first item stands for the rest.
  const entries = Array.isArray(v) ? inside.slice(0, 1) : inside;
  return [path, ...entries.flatMap(([k, x]) => fields(x, path ? `${path}.${k}` : k))];
}
const read = (v: Json, path: string): Json => path.split(".").reduce((o, k) => (o as Record<string, Json>)[k], v);
/** The token with one field another value; undefined leaves it out. */
function put(token: Json, path: string, value: Json): Json {
  if (path === "") return value;
  const copy = structuredClone(token);
  const keys = path.split(".");
  const holder = keys.length === 1 ? copy : read(copy, keys.slice(0, -1).join("."));
  (holder as Record<string, Json>)[keys.at(-1)!] = value;
  return copy;
}
/** A value of another kind than this one, for a field that takes a text, a number, a yes or no, a list or nothing. */
const anotherKind = (v: Json) => (v === null ? {} : typeof v === "string" || typeof v === "object" ? 7 : "seven");

async function send({ route, key = "change", whole, beside }: Undo, token: Json): Promise<Answer> {
  const [method, name] = route.split(" ");
  const mod = await import(/* @vite-ignore */ pathToFileURL(join(process.cwd(), API, name, "route.ts")).href) as
    Record<string, (req: Request, ctx: unknown) => Promise<Response>>;
  const body = JSON.stringify(whole ? token : { ...beside, [key]: token });
  const req = new Request(`http://test/api/${name}`, { method, body, headers: { "content-type": "application/json" } });
  const res = await mod[method](req, { params: Promise.resolve({ id: "x", runId: "r" }) });
  return [res.status, (await res.json()).error as string];
}

describe("an undo that isn't what a write answered is refused, and writes nothing", () => {
  it.each(Object.entries(UNDOS))("%s", async (_, undo) => {
    const { token, passes, refused, may = [], unread = [], never = [], also = [] } = undo;
    const before = await stored();
    const wrong: string[] = [];
    const answers = async (what: string, sent: Json, [status, error]: Answer) => {
      const got = await send(undo, sent);
      if (got[0] !== status || got[1] !== error) wrong.push(`${what}: ${got.join(" ")}`);
    };
    const no: Answer = [400, refused];

    await answers("the token as it is", token, passes);
    const all = fields(token);
    expect(all).toEqual(expect.arrayContaining([...may, ...unread]));
    for (const path of undo.whole ? all.slice(1) : all) {
      // An item left out of a list arrives as null.
      await answers(`no ${path || "token"}`, put(token, path, undefined), may.includes(path) ? passes : path === "" ? [400, undo.none ?? refused] : no);
      await answers(`another kind of ${path || "token"}`, put(token, path, anotherKind(path ? read(token, path) : token)), unread.includes(path) ? passes : no);
    }
    for (const [path, value] of never) await answers(`${path} ${JSON.stringify(value).slice(0, 40)}`, put(token, path, value), no);
    for (const [path, value] of also) await answers(`${path} ${JSON.stringify(value).slice(0, 40)}`, put(token, path, value), passes);
    if (typeof token === "object") await answers("a field of no write's", put(token, "eaten", true), undo.exact ? no : passes);

    expect(wrong).toEqual([]);
    expect(await stored()).toBe(before);
  });
});
