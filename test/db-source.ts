// The source of src/db, for the tests that read it as text (task 6.79, TASK-374). They look in every module, so a rule
// stays guarded when its code moves to another file, and they name the declaration a rule is in, not the file.
// What a file of src/ imports is read here too, for the tests that follow imports.
import { readFileSync, readdirSync } from "node:fs";
import { posix } from "node:path";
import ts from "typescript";

export type Files = Record<string, string>;

const under = (dir: string): Files => Object.fromEntries(
  readdirSync(dir, { recursive: true, encoding: "utf8" }).map((f) => `${dir}/${f.replaceAll("\\", "/")}`)
    .filter((f) => /\.tsx?$/.test(f)).map((f) => [f, readFileSync(f, "utf8")]),
);

/** Every file in src/, by path. */
export const SRC = under("src");

/** Every module in src/db, by path. */
export const DB: Files = Object.fromEntries(Object.entries(SRC).filter(([f]) => f.startsWith("src/db/")));

// A check that nothing appears would pass on no files at all.
if (Object.keys(DB).length === 0) throw new Error("src/db has no modules: is the test run from the project's folder?");

export const parse = (file: string, text: string) =>
  ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

/** Code without its comments, TypeScript's or SQL's, on one line: neither a remark nor a reflowed query hides a copy. */
export const code = (text: string) =>
  text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|\s)(\/\/|--).*$/gm, " ").replace(/\s+/g, " ");

export type Import = { to: string; names: string[]; type: boolean };

/** The file a specifier names, in any spelling TypeScript takes, or its path when the set has none; null for a package. */
function target(file: string, specifier: string, files: Files): string | null {
  if (!/^(?:@\/|\.)/.test(specifier)) return null;
  const from = specifier.startsWith("@/") ? "src" : posix.dirname(file);
  const path = posix.join(from, specifier.replace(/^@\//, "")).replace(/\/$/, "");
  const bare = path.replace(/\.jsx?$/, "");
  return [path, `${bare}.ts`, `${bare}.tsx`, `${path}/index.ts`, `${path}/index.tsx`].find((p) => p in files) ?? path;
}

/** What a file imports from the project's other files: `import`, `export … from` and `import()`. */
export function importsOf(file: string, files: Files): Import[] {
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
  walk(parse(file, files[file]));
  return found;
}

/** The names a top-level statement declares. */
export function declared(s: ts.Statement): string[] {
  if (ts.isVariableStatement(s)) return s.declarationList.declarations.map((d) => d.name.getText());
  const name = (s as Partial<ts.DeclarationStatement>).name;
  return name ? [name.text] : [];
}

/** Every top-level statement in src/db, with its code. */
const statements = Object.entries(DB).flatMap(([file, text]) =>
  parse(file, text).statements.map((s) => ({ name: declared(s).join(", ") || "(no name)", text: code(s.getText()) })));

/** The declaration in src/db each match of a pattern is in, in the alphabet's order: one written twice is there twice. */
export const written = (re: RegExp): string[] =>
  statements.flatMap((s) => [...s.text.matchAll(re)].map(() => s.name)).sort();
