// Task 6.73 (TASK-364; docs/review/architecture-review.md AR-1, D-282): which module may import which. The imports
// are read from the syntax tree of every file in src/. `server-only` in src/db/index.ts is the build's half of the
// first rule: it also catches a client file that reaches the database through src/lib.
import { readFileSync, readdirSync } from "node:fs";
import { posix } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { code, declared, parse } from "./db-source";

/** Server components that read the database themselves: the only ones that may. */
const COMPONENTS_THAT_READ = ["src/components/nav/InboxCount.tsx", "src/components/nav/LastRun.tsx"];

/**
 * Imports from one medium's module into another's, or from a shared one into a medium's, by name. What is here to stay
 * is a medium's piece of a statement that lists every medium: its own module writes it, the shared one puts it in (6.82).
 */
const ACROSS_MEDIA = [
  "src/db/progress-queries.ts imports comicsProgress from src/db/comics-queries.ts",
  "src/db/progress-queries.ts imports watchProgress from src/db/watch-progress-queries.ts",
  "src/db/shared-queries.ts imports parkedTitleCount from src/db/watch-queries.ts",
];

/** The modules that put those pieces in, and what neither may read itself: watch's tables and the views over them. */
const TAKES_PIECES = ["src/db/progress-queries.ts", "src/db/shared-queries.ts"];
const WATCH_TABLES = [
  "titles", "seasons", "title_status", "season_status", "watch_events", "franchises", "franchise_titles", "people", "title_credits",
  "title_providers", "title_provider_checks", "watch_views", "watch_view_titles", "shelf_titles",
];
const WATCH_VIEWS = ["show_progress", "franchise_progress", "franchise_tree_progress"];

/** The medium a src/db module belongs to, by its file name. Franchises and title shelves are watch's own. */
const MEDIUM: [RegExp, string][] = [
  [/^(?:book-.+|calibre-.+|collection-.+|follow-.+|grouping-.+|library-.+|listen-.+|plan-.+|shelf-.+|backfill|carry)$/, "books"],
  [/^comics-.+$/, "comics"],
  [/^music-.+$/, "music"],
  [/^(?:watch-.+|franchise-.+|title-shelf-.+)$/, "watch"],
];

/** No medium's: any module may import these. Each names the media it may import from in turn. */
const SHARED: Record<string, string[]> = {
  schema: [], index: [], "export-tables": [], "write-base": [], "inbox-writes": [], "settings-writes": [],
  "query-parts": [],
  "shared-queries": ["books"], "progress-queries": ["books"],
};

/** Music's and watch's files outside src/db, by path. Inside it, MEDIUM says. */
const MUSIC = /^src\/(?:app\/(?:.+[/)])?music\/|lib\/music|components\/(?:Music|Album|Artist|Track))/;
const WATCH = /^src\/(?:app\/(?:.+[/)])?watch\/|lib\/(?:.*watch|franchise|title-shelves|tmdb)|components\/(?:\w*(?:Watch|Title|Season|Franchise)|Tmdb|PersonOtherWork))/;

type Import = { to: string; names: string[]; type: boolean };

const isDb = (file: string) => file.startsWith("src/db/");
const isComponent = (file: string) => file.startsWith("src/components/");
const moduleName = (file: string) => file.replace(/^src\/db\//, "").replace(/\.tsx?$/, "");
const mediumOf = (file: string) => MEDIUM.find(([name]) => name.test(moduleName(file)))?.[1];
/** Whether `to` is a medium's module that `file` has no business in. */
const crosses = (file: string, to: string) => {
  const medium = mediumOf(to);
  return medium !== undefined && mediumOf(file) !== medium && !SHARED[moduleName(file)]?.includes(medium);
};

const isMusic = (file: string) => (isDb(file) ? mediumOf(file) === "music" : MUSIC.test(file));
const isWatch = (file: string) => (isDb(file) ? mediumOf(file) === "watch" : WATCH.test(file));

/** The file a specifier names, in any spelling TypeScript takes, or its path when the set has none; null for a package. */
function target(file: string, specifier: string, files: Record<string, string>): string | null {
  if (!/^(?:@\/|\.)/.test(specifier)) return null;
  const from = specifier.startsWith("@/") ? "src" : posix.dirname(file);
  const path = posix.join(from, specifier.replace(/^@\//, "")).replace(/\/$/, "");
  const bare = path.replace(/\.jsx?$/, "");
  return [path, `${bare}.ts`, `${bare}.tsx`, `${path}/index.ts`, `${path}/index.tsx`].find((p) => p in files) ?? path;
}

/** What a file imports from the project's other files: `import`, `export … from` and `import()`. */
function importsOf(file: string, files: Record<string, string>): Import[] {
  const kind = file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const found: Import[] = [];
  const add = (specifier: ts.Node | undefined, names: string[], type: boolean) => {
    const to = specifier && ts.isStringLiteralLike(specifier) ? target(file, specifier.text, files) : "(a computed path)";
    if (to) found.push({ to, names, type });
  };
  /** `{ a, type B }` is a value import of `a` and a type-only one of `B`. */
  const addNamed = (specifier: ts.Node, elements: readonly (ts.ImportSpecifier | ts.ExportSpecifier)[], typeOnly: boolean, others: string[]) => {
    const named = (type: boolean) => elements.filter((e) => (typeOnly || e.isTypeOnly) === type).map((e) => (e.propertyName ?? e.name).text);
    const values = [...(typeOnly ? [] : others), ...named(false)];
    const types = [...(typeOnly ? others : []), ...named(true)];
    if (values.length) add(specifier, values, false);
    if (types.length) add(specifier, types, true);
  };
  const walk = (node: ts.Node) => {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      const typeOnly = clause?.isTypeOnly ?? false;
      const others = clause?.name ? ["default"] : [];
      if (!clause) add(node.moduleSpecifier, ["(everything)"], false);
      else if (clause.namedBindings && ts.isNamespaceImport(clause.namedBindings)) add(node.moduleSpecifier, [...others, "*"], typeOnly);
      else addNamed(node.moduleSpecifier, clause.namedBindings?.elements ?? [], typeOnly, others);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      if (node.exportClause && ts.isNamedExports(node.exportClause)) addNamed(node.moduleSpecifier, node.exportClause.elements, node.isTypeOnly, []);
      else add(node.moduleSpecifier, ["*"], node.isTypeOnly);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      add(node.arguments[0], ["*"], false);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      add(node.argument.literal, ["*"], true);
    }
    ts.forEachChild(node, walk);
  };
  walk(ts.createSourceFile(file, files[file], ts.ScriptTarget.Latest, true, kind));
  return found;
}

/** The circles of value imports, each from its first file in the alphabet. Of circles that share files, at least one. */
function circles(graph: Map<string, string[]>): string[] {
  const found = new Set<string>();
  const done = new Set<string>();
  const visit = (file: string, path: string[]) => {
    const at = path.indexOf(file);
    if (at >= 0) {
      const circle = path.slice(at);
      const first = circle.indexOf([...circle].sort()[0]);
      const turned = [...circle.slice(first), ...circle.slice(0, first)];
      found.add([...turned, turned[0]].join(" imports "));
      return;
    }
    if (done.has(file)) return;
    for (const to of graph.get(file) ?? []) visit(to, [...path, file]);
    done.add(file);
  };
  for (const file of [...graph.keys()].sort()) visit(file, []);
  return [...found];
}

/** Every break of the four rules in a set of files, and every name on a list that nothing in the set needs. */
function breaks(files: Record<string, string>, { read = [], across = [] }: { read?: string[]; across?: string[] } = {}) {
  const componentToDb: string[] = [];
  const dbToComponent: string[] = [];
  const acrossMedia: string[] = [];
  const unresolved: string[] = [];
  const values = new Map<string, string[]>();
  for (const file of Object.keys(files)) {
    const imports = importsOf(file, files);
    if (isDb(file)) values.set(file, imports.filter((i) => !i.type && isDb(i.to)).map((i) => i.to));
    for (const { to, names, type } of imports) {
      const each = names.map((name) => `${file} imports ${name} from ${to}`);
      // An import this can't follow could break any of the rules.
      if (!(to in files) && !to.endsWith(".css")) unresolved.push(...each);
      if (isComponent(file) && isDb(to) && !type) componentToDb.push(...each);
      // Types too: src/db knows nothing of the interface.
      if (isDb(file) && isComponent(to)) dbToComponent.push(...each);
      if (isDb(file) && isDb(to) && !type && crosses(file, to)) acrossMedia.push(...each);
    }
  }
  return {
    componentToDb: componentToDb.filter((b) => !read.some((file) => b.startsWith(`${file} imports `))),
    dbToComponent,
    circular: circles(values),
    acrossMedia: acrossMedia.filter((b) => !across.includes(b)),
    unresolved,
    unused: [
      ...read.filter((file) => !componentToDb.some((b) => b.startsWith(`${file} imports `))),
      ...across.filter((entry) => !acrossMedia.includes(entry)),
    ],
  };
}

/** Every import a music file makes from a watch module, types too (6.75's Check says any import). */
const musicFromWatch = (files: Record<string, string>) => Object.keys(files).filter(isMusic).flatMap((file) =>
  importsOf(file, files).filter((i) => isWatch(i.to)).flatMap((i) => i.names.map((name) => `${file} imports ${name} from ${i.to}`)));

/**
 * Every value a file under src/app/api/progress takes from src/db/index.ts, which holds the connection, or from
 * src/db/schema.ts, which holds the tables. A route that takes neither leaves its writes to a src/db module (6.81).
 */
const progressFromConnection = (files: Record<string, string>) => Object.keys(files)
  .filter((file) => file.startsWith("src/app/api/progress/")).flatMap((file) =>
    importsOf(file, files).filter((i) => !i.type && /^src\/db\/(?:index|schema)\.ts$/.test(i.to))
      .flatMap((i) => i.names.map((name) => `${file} imports ${name} from ${i.to}`)));

const NONE = { componentToDb: [], dbToComponent: [], circular: [], acrossMedia: [], unresolved: [], unused: [] };

const source = Object.fromEntries(
  readdirSync("src", { recursive: true, encoding: "utf8" }).map((f) => `src/${f.replaceAll("\\", "/")}`)
    .filter((f) => /\.tsx?$/.test(f)).map((f) => [f, readFileSync(f, "utf8")]),
);

describe("the boundaries in src/ (AC-1)", () => {
  it("hold: components and the database, circles in src/db, and one medium and another", () => {
    expect(breaks(source, { read: COMPONENTS_THAT_READ, across: ACROSS_MEDIA })).toEqual(NONE);
  });

  it("are read from the real files: without its lists, the test reports what is on them", () => {
    const found = breaks(source);
    expect(found.acrossMedia.sort()).toEqual([...ACROSS_MEDIA].sort());
    expect([...new Set(found.componentToDb.map((b) => b.split(" imports ")[0]))].sort()).toEqual(COMPONENTS_THAT_READ);
  });

  it("no music file imports from a watch module: routes, screens and types too (6.75)", () => {
    const music = Object.keys(source).filter(isMusic);
    for (const f of ["src/db/music-writes.ts", "src/app/api/music/status/route.ts", "src/lib/musicbrainz.ts"]) expect(music).toContain(f);
    const watch = Object.keys(source).filter(isWatch);
    for (const f of ["src/db/watch-writes.ts", "src/app/api/watch/status/route.ts", "src/components/WatchWrite.tsx", "src/components/WhereToWatch.tsx",
      "src/components/ParkedTitleRow.tsx", "src/lib/where-to-watch.ts"]) expect(watch).toContain(f);
    expect(musicFromWatch(source)).toEqual([]);
  });

  it("every src/db module has a medium or is on the shared list, which names no other: a new one is placed, not missed", () => {
    const unplaced = Object.keys(source).filter((f) => isDb(f) && !mediumOf(f)).map(moduleName).sort();
    expect(unplaced, "give a new module a medium in MEDIUM, or add it to SHARED").toEqual(Object.keys(SHARED).sort());
  });

  it("no route under src/app/api/progress takes the database connection, so none writes a table itself (6.81)", () => {
    expect(Object.keys(source)).toContain("src/app/api/progress/issue/route.ts");
    expect(progressFromConnection(source)).toEqual([]);
  });

  it("the shared modules name no watch table or view: they take watch's pieces (6.82)", () => {
    const named = (text: string) => [...WATCH_TABLES, ...WATCH_VIEWS].filter((name) => new RegExp(`\\b${name}\\b`).test(code(text)));
    expect(TAKES_PIECES.flatMap((file) => named(source[file]).map((name) => `${file} names ${name}`))).toEqual([]);
    // The names are the real ones, and are found where watch reads them.
    const views = readFileSync("etl/views.sql", "utf8");
    expect(WATCH_TABLES.filter((name) => !source["src/db/schema.ts"].includes(`pgTable("${name}"`))).toEqual([]);
    expect(WATCH_VIEWS.filter((name) => !new RegExp(`CREATE (?:OR REPLACE )?VIEW ${name}\\b`).test(views))).toEqual([]);
    expect(named(source["src/db/watch-queries.ts"])).toEqual(expect.arrayContaining(["titles", "season_status", "show_progress"]));
  });

  it("/progress names no table or view, and the parked review reads only your settings: every medium gives its piece (6.82)", () => {
    const tables = [...source["src/db/schema.ts"].matchAll(/pgTable\(\s*"(\w+)"/g)].map((m) => m[1]);
    const views = [...readFileSync("etl/views.sql", "utf8").matchAll(/^CREATE (?:OR REPLACE )?(?:VIEW|FUNCTION) (\w+)/gm)].map((m) => m[1]);
    const all = [...new Set([...tables, ...views])];
    const named = (text: string) => all.filter((name) => new RegExp(`\\b${name}\\b`).test(code(text)));
    expect(named(source["src/db/progress-queries.ts"])).toEqual([]);

    const file = "src/db/shared-queries.ts";
    const review = parse(file, source[file]).statements.find((s) => declared(s).includes("parkedReview"));
    // `books` is a field of its answer too, so only what follows FROM or JOIN is a table.
    const read = (text: string) => all.filter((name) => new RegExp(`\\b(?:FROM|JOIN) ${name}\\b`).test(code(text)));
    expect(read(review?.getText() ?? "")).toEqual(["reading_settings"]);

    // The names are found where each medium reads them.
    expect(named(source["src/db/book-progress-queries.ts"])).toEqual(expect.arrayContaining(["books", "book_status", "series_progress", "follow_next"]));
    expect(named(source["src/db/comics-queries.ts"])).toEqual(expect.arrayContaining(["issue_progress", "run_progress", "track_progress"]));
  });

  it("the build refuses a client file that reaches the database: src/db/index.ts is server-only", () => {
    expect(source["src/db/index.ts"]).toMatch(/^import "server-only";$/m);
  });
});

describe("each break is reported with the file and what it imports (AC-2)", () => {
  const db = {
    "src/db/index.ts": "export const db = 1; export type Row = number;",
    "src/db/inbox-writes.ts": 'import { db } from "./index"; export type Tx = typeof db; export const save = db;',
    "src/db/watch-writes.ts": 'import { save } from "./inbox-writes"; export const rate = save; export type Rating = number;',
  };

  it("nothing, for a set that keeps to the rules", () => {
    expect(breaks({ ...db, "src/components/Card.tsx": 'export default () => <i title="@/db" />;' })).toEqual(NONE);
  });

  it.each([
    ["a named import", 'import { db } from "@/db";', "db", "src/db/index.ts"],
    ["one value beside a type", 'import { type Tx, save } from "@/db/inbox-writes";', "save", "src/db/inbox-writes.ts"],
    ["a renamed import", 'import { save as keep } from "@/db/inbox-writes";', "save", "src/db/inbox-writes.ts"],
    ["a relative path", 'import { db } from "../db";', "db", "src/db/index.ts"],
    ["a folder with its slash", 'import { db } from "@/db/";', "db", "src/db/index.ts"],
    ["a path that goes back up", 'import { save } from "@/lib/../db/inbox-writes";', "save", "src/db/inbox-writes.ts"],
    ["a .js ending", 'import { save } from "@/db/inbox-writes.js";', "save", "src/db/inbox-writes.ts"],
    ["a default import", 'import db from "@/db";', "default", "src/db/index.ts"],
    ["a namespace import", 'import * as w from "@/db/inbox-writes";', "*", "src/db/inbox-writes.ts"],
    ["an import for its effects", 'import "@/db";', "(everything)", "src/db/index.ts"],
    ["a re-export", 'export { db } from "@/db";', "db", "src/db/index.ts"],
    ["a lazy import", 'const load = () => import("@/db/inbox-writes");', "*", "src/db/inbox-writes.ts"],
  ])("a component that takes a value from src/db: %s", (_, text, name, to) => {
    expect(breaks({ ...db, "src/components/Card.tsx": text })).toEqual({
      ...NONE, componentToDb: [`src/components/Card.tsx imports ${name} from ${to}`],
    });
  });

  it.each([
    ["import type", 'import type { Row } from "@/db";'],
    ["a type in braces", 'import { type Row } from "@/db";'],
    ["export type", 'export type { Tx } from "@/db/inbox-writes";'],
    ["typeof import()", 'type W = typeof import("@/db/inbox-writes");'],
  ])("not a component's type-only import: %s", (_, text) => {
    expect(breaks({ ...db, "src/components/Card.tsx": text })).toEqual(NONE);
  });

  it.each([
    ["a file that isn't there", 'import { x } from "@/lib/gone";', "x from src/lib/gone"],
    ["a path put together as it runs", "const load = (n: string) => import(`@/db/${n}`);", "* from (a computed path)"],
  ])("an import the test can't follow: %s", (_, text, what) => {
    expect(breaks({ ...db, "src/app/page.tsx": `import "./globals.css"; import "react"; ${text}` }))
      .toEqual({ ...NONE, unresolved: [`src/app/page.tsx imports ${what}`] });
  });

  it("anything src/db takes from a component, a type too (the roadmap's Check says any import)", () => {
    const card = { "src/components/Card.tsx": "export type Props = object; export const size = 1;" };
    expect(breaks({ ...db, ...card, "src/db/shared-queries.ts": 'import { size } from "@/components/Card";' }).dbToComponent)
      .toEqual(["src/db/shared-queries.ts imports size from src/components/Card.tsx"]);
    expect(breaks({ ...db, ...card, "src/db/shared-queries.ts": 'import type { Props } from "@/components/Card";' }).dbToComponent)
      .toEqual(["src/db/shared-queries.ts imports Props from src/components/Card.tsx"]);
  });

  it("a circle of value imports in src/db, once, by every file on it", () => {
    const circle = {
      "src/db/book-a.ts": 'import { c } from "./book-c"; export const a = c;',
      "src/db/book-b.ts": 'import { a } from "./book-a"; export const b = a;',
      "src/db/book-c.ts": 'import { b } from "@/db/book-b"; export const c = b;',
    };
    expect(breaks({ ...db, ...circle })).toEqual({
      ...NONE, circular: ["src/db/book-a.ts imports src/db/book-c.ts imports src/db/book-b.ts imports src/db/book-a.ts"],
    });
    const open = { ...circle, "src/db/book-c.ts": 'import type { b } from "@/db/book-b"; export const c = 1;' };
    expect(breaks({ ...db, ...open })).toEqual(NONE);
  });

  it("a medium's module that takes a value from another's", () => {
    const music = (text: string) => breaks({ ...db, "src/db/music-writes.ts": text });
    expect(music('import { rate } from "./watch-writes";')).toEqual({
      ...NONE, acrossMedia: ["src/db/music-writes.ts imports rate from src/db/watch-writes.ts"],
    });
    expect(music('import { rate } from "./watch-writes.js";').acrossMedia).toEqual(["src/db/music-writes.ts imports rate from src/db/watch-writes.ts"]);
    expect(music('import type { Rating } from "./watch-writes";')).toEqual(NONE);
    expect(music('import { save } from "./inbox-writes";')).toEqual(NONE);
  });

  it("a music route, screen or component that takes anything from watch (6.75), and not a watch file that does", () => {
    const watch = { ...db, "src/components/WatchWrite.tsx": "export const RatingSelect = () => null;" };
    const rate = 'import { rate } from "@/db/watch-writes";';
    const type = 'import type { Rating } from "@/db/watch-writes";';
    const select = 'import { RatingSelect } from "@/components/WatchWrite";';
    expect(musicFromWatch({
      ...watch, "src/app/api/music/status/route.ts": rate, "src/app/music/album/[id]/page.tsx": select,
      "src/app/@modal/(.)music/album/[id]/page.tsx": select, "src/components/AlbumStatus.tsx": type, "src/db/music-writes.ts": type,
    })).toEqual([
      "src/app/api/music/status/route.ts imports rate from src/db/watch-writes.ts",
      "src/app/music/album/[id]/page.tsx imports RatingSelect from src/components/WatchWrite.tsx",
      "src/app/@modal/(.)music/album/[id]/page.tsx imports RatingSelect from src/components/WatchWrite.tsx",
      "src/components/AlbumStatus.tsx imports Rating from src/db/watch-writes.ts",
      "src/db/music-writes.ts imports Rating from src/db/watch-writes.ts",
    ]);
    expect(musicFromWatch({ ...watch, "src/app/api/watch/status/route.ts": rate, "src/components/TitleStatus.tsx": select })).toEqual([]);
  });

  it.each([
    ["a named import", 'import { db } from "@/db";', ["db"]],
    ["the client beside a type", 'import { type Row, sql } from "@/db";', ["sql"]],
    ["a renamed import", 'import { db as store } from "@/db/index";', ["db"]],
    ["a namespace import", 'import * as all from "@/db";', ["*"]],
    ["a relative path", 'import { db } from "../../../../db";', ["db"]],
    ["a lazy import", 'const load = () => import("@/db");', ["*"]],
    ["not a type", 'import type { Row } from "@/db";', []],
    ["not a src/db module's write", 'import { save } from "@/db/inbox-writes";', []],
  ])("a progress route that takes the connection (6.81): %s", (_, text, names) => {
    const file = "src/app/api/progress/issue/route.ts";
    expect(progressFromConnection({ ...db, [file]: text, "src/app/api/export/route.ts": 'import { db } from "@/db";' }))
      .toEqual(names.map((name) => `${file} imports ${name} from src/db/index.ts`));
  });

  it("a progress route that takes the tables from the schema (6.81)", () => {
    const file = "src/app/api/progress/range/route.ts";
    expect(progressFromConnection({ ...db, "src/db/schema.ts": "export const runs = 1;", [file]: 'import { runs } from "@/db/schema";' }))
      .toEqual([`${file} imports runs from src/db/schema.ts`]);
  });

  it("a shared module that takes a value from a medium's, and not one watch module from another", () => {
    expect(breaks({ ...db, "src/db/shared-queries.ts": 'import { rate } from "./watch-writes";' })).toEqual({
      ...NONE, acrossMedia: ["src/db/shared-queries.ts imports rate from src/db/watch-writes.ts"],
    });
    expect(breaks({ ...db, "src/db/franchise-writes.ts": 'import { rate } from "./watch-writes";' })).toEqual(NONE);
  });

  it("a shared module may take a value from a medium `SHARED` names for it, and not from another", () => {
    const part = (name: string) => breaks({
      ...db, [`src/db/${name}.ts`]: "export const part = 1;", "src/db/shared-queries.ts": `export const save = 1; export { part } from "./${name}";`,
    });
    expect(part("book-read-writes")).toEqual(NONE);
    expect(part("watch-other").acrossMedia).toEqual(["src/db/shared-queries.ts imports part from src/db/watch-other.ts"]);
  });

  it("a name on a list that no file needs any more (AC-3), and not one that is needed", () => {
    const files = {
      ...db,
      "src/components/Count.tsx": 'import { db } from "@/db";',
      "src/db/music-writes.ts": 'import { rate } from "./watch-writes";',
    };
    const needed = "src/db/music-writes.ts imports rate from src/db/watch-writes.ts";
    const gone = "src/db/music-writes.ts imports half from src/db/watch-writes.ts";
    expect(breaks(files, { read: ["src/components/Count.tsx"], across: [needed] })).toEqual(NONE);
    expect(breaks(files, { read: ["src/components/Count.tsx", "src/components/Old.tsx"], across: [needed, gone] }))
      .toEqual({ ...NONE, unused: ["src/components/Old.tsx", gone] });
  });
});
