// The source of src/db, for the tests that read it as text (task 6.79, TASK-374). They look in every module, so a rule
// stays guarded when its code moves to another file, and they name the declaration a rule is in, not the file.
import { readFileSync, readdirSync } from "node:fs";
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

/** The names a top-level statement declares. */
export function declared(s: ts.Statement): string[] {
  if (ts.isVariableStatement(s)) return s.declarationList.declarations.map((d) => d.name.getText());
  const name = (s as Partial<ts.DeclarationStatement>).name;
  return name ? [name.text] : [];
}

/** Every top-level statement in a set of files, with its file and its code. */
const statements = (files: Files) => Object.entries(files).flatMap(([file, text]) =>
  parse(file, text).statements.map((s) => ({ file, name: declared(s).join(", ") || "(no name)", text: code(s.getText()) })));

const all = statements(DB);

/** The declaration in src/db each match of a pattern is in, in the alphabet's order: one written twice is there twice. */
export const written = (re: RegExp, files?: Files): string[] =>
  (files ? statements(files) : all).flatMap((s) => [...s.text.matchAll(re)].map(() => s.name)).sort();
