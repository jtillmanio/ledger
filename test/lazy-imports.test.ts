// Task 1.30 (AC-3): Add books loads with its sheet, not with the page. Its
// tree (Search, Paste a list, By hand) was 9.4 KB of brotli on every books
// route before the first tap, and loading it lazily is what brought `/books`
// and `/books/list` back under their JS budgets (docs/02-architecture.md §
// Performance budget). A static import of any of these from a file those
// pages reach puts the bytes, and a script request, back on first load.
// The full page `/books/add` imports AddBooks statically, and may: nothing
// below reaches it, since a <Link> is not an import.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize, relative } from "node:path";
import { describe, expect, it } from "vitest";

/** Loaded only through `sheetCode`, when the sheet opens. */
const LAZY = [
  "src/components/AddBooks.tsx",
  "src/components/BookSearch.tsx",
  "src/components/PasteBooks.tsx",
  "src/components/ByHand.tsx",
  "src/components/WholeList.tsx",
];

/** What `/books`, `/books/list` and `/books/status` render: the root layout, each page and its loading shell. */
const ROUTES = {
  "/books": ["src/app/layout.tsx", "src/app/books/page.tsx", "src/app/books/loading.tsx"],
  "/books/list": ["src/app/layout.tsx", "src/app/books/list/page.tsx", "src/app/books/list/loading.tsx"],
  "/books/status": ["src/app/layout.tsx", "src/app/books/status/page.tsx", "src/app/books/status/loading.tsx"],
};

const posix = (p: string) => normalize(p).split("\\").join("/");

/** A specifier as a file under src/, or null for a package. */
function resolve(from: string, spec: string): string | null {
  const base = spec.startsWith("@/") ? join("src", spec.slice(2))
    : spec.startsWith(".") ? join(dirname(from), spec) : null;
  if (base === null) return null;
  for (const ext of ["", ".tsx", ".ts", "/index.tsx", "/index.ts"]) {
    const file = base + ext;
    if (/\.tsx?$/.test(file) && existsSync(file)) return posix(relative(".", file));
  }
  return null;
}

/** The modules a file imports for their values: `import type` and `import()` are left out. */
export function staticImports(file: string): string[] {
  const src = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
  const specs: string[] = [];
  for (const m of src.matchAll(/^\s*(?:import|export)\s+(type\s+)?([\s\S]*?)\s+from\s+["']([^"']+)["']/gm)) {
    const [, typeOnly, clause, spec] = m;
    if (typeOnly) continue;
    // `import { type A, type B } from` brings in nothing at runtime either.
    const named = clause.match(/^\{([\s\S]*)\}$/);
    if (named && named[1].split(",").map((s) => s.trim()).filter(Boolean).every((s) => s.startsWith("type "))) continue;
    specs.push(spec);
  }
  for (const m of src.matchAll(/^\s*import\s+["']([^"']+)["']/gm)) specs.push(m[1]);
  return specs.flatMap((s) => resolve(file, s) ?? []);
}

/** Every file under src/ the entries reach through static imports. */
export function reach(entries: string[]): Set<string> {
  const seen = new Set<string>();
  const queue = [...entries];
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    queue.push(...staticImports(file));
  }
  return seen;
}

// Task 6.107 (AC-1): `lazy` and `next/dynamic` remember a failed fetch until the page is reloaded and throw it at the
// page, so code fetched on a press goes through `sheetCode` (src/components/SheetCode.tsx), which asks again.
describe("every sheet's code is fetched through sheetCode (task 6.107, AC-1)", () => {
  /** `lazy(`, `dynamic(`, and an `import()` outside a `sheetCode(…)` call, which each sheet's line starts with. A type
   * read through one (`import("./x").Report`) fetches nothing. */
  const remembers = (src: string) => src.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "").split("\n")
    .filter((line) => /\b(?:lazy|dynamic)(?:<.*>)?\(|next\/dynamic/.test(line)
      || (/\bimport\((?!["'][^"']+["']\)\.[A-Z])/.test(line) && !/= sheetCode\(/.test(line)));

  it("nothing in src/ uses lazy, next/dynamic or a bare import()", () => {
    const files = readdirSync("src", { recursive: true, encoding: "utf8" }).map((f) => posix(join("src", f)))
      .filter((f) => /\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThan(100);
    expect(files.filter((f) => remembers(readFileSync(f, "utf8")).length > 0).sort()).toEqual([]);
  });

  it("the check sees each way round it, and lets sheetCode and a type through", () => {
    const sees = (line: string) => remembers(line).length > 0;
    expect(sees('const S = lazy(() => import("@/components/S"));')).toBe(true);
    expect(sees("const S = lazy<Props>(load);")).toBe(true);
    expect(sees('const S = dynamic(() => import("@/components/S"), { ssr: false });')).toBe(true);
    expect(sees("const S = dynamic<Props>(load);")).toBe(true);
    expect(sees('const preload = () => void import("./S");')).toBe(true);
    expect(sees('import("./S").then((m) => m.go());')).toBe(true);
    expect(sees('type Row = import("./calibre-sync").SyncReport;')).toBe(false);
    expect(sees('const S = sheetCode(() => import("@/components/S"));')).toBe(false);
  });

  // TASK-422 (AC-4): the status control's own version of the line is gone, so there is one line and one *Retry*.
  it("BookStatus and its reads have no line of their own", () => {
    for (const file of ["src/components/BookStatus.tsx", "src/components/useReads.tsx"]) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(/Couldn(?:'|&apos;)t load|ReadsFailed\b/);
    }
  });
});

describe("Add books loads with its sheet (task 1.30, AC-3)", () => {
  it.each(Object.entries(ROUTES))("%s reaches none of Add books' tree through a static import", (_, entries) => {
    const reached = reach(entries);
    // The walk is not vacuous: it gets to the button and to the status control.
    expect(reached).toContain("src/components/AddBooksButton.tsx");
    expect(reached).toContain("src/components/BookStatus.tsx");
    expect(LAZY.filter((f) => reached.has(f))).toEqual([]);
  });

  it("the walk skips type-only and dynamic imports, and follows the rest", () => {
    // AddBooks imports PlanPicker's types and loads PlanPickerBody with sheetCode.
    const fromAddBooks = staticImports("src/components/AddBooks.tsx");
    expect(fromAddBooks).toContain("src/components/BookSearch.tsx");
    expect(fromAddBooks).not.toContain("src/components/PlanPicker.tsx");
    // BookSearch loads a series' or author's list the same way (task 5.55).
    expect(staticImports("src/components/BookSearch.tsx")).not.toContain("src/components/WholeList.tsx");
    // The full page may import it statically; nothing on the three routes reaches that page.
    expect(reach(["src/app/books/add/page.tsx"])).toContain("src/components/AddBooks.tsx");
  });
});
