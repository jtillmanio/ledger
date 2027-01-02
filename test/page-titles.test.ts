// Task 6.93 (TASK-403, SA-29): every page names itself in the browser tab, so two Ledger tabs, or two lines of the
// history, say which is which. The pages are found by walking src/app and read as text, so a new page with no name
// fails here without being listed anywhere.
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { SRC, parse } from "./db-source";

/** The one page that may go without a name. */
const EXCUSED = [
  "src/app/login/page.tsx", // the owner's answer (2027-01-02): the front door may say only Ledger
];

type Naming = "redirects" | "generated" | "none" | { title: string | null };

const has = (node: ts.Node, test: (n: ts.Node) => boolean): boolean =>
  test(node) || (ts.forEachChild(node, (child) => has(child, test) || undefined) ?? false);

const exported = (node: ts.Node) =>
  ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);

/** How a page names itself: a fixed `metadata`, `generateMetadata`, or neither. A page that only redirects draws nothing. */
function naming(file: string, text: string): Naming {
  const source = parse(file, text);
  for (const node of source.statements) {
    if (!exported(node)) continue;
    if (ts.isFunctionDeclaration(node) && node.name?.text === "generateMetadata") return "generated";
    if (!ts.isVariableStatement(node)) continue;
    for (const made of node.declarationList.declarations) {
      if (made.name.getText(source) === "generateMetadata") return "generated";
      if (made.name.getText(source) !== "metadata") continue;
      const title = made.initializer && ts.isObjectLiteralExpression(made.initializer)
        ? made.initializer.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText(source) === "title")
        : undefined;
      return { title: title && ts.isPropertyAssignment(title) && ts.isStringLiteralLike(title.initializer) ? title.initializer.text : null };
    }
  }
  const redirects = has(source, (n) => ts.isCallExpression(n) && n.expression.getText(source) === "redirect");
  const draws = has(source, (n) => ts.isReturnStatement(n) || ts.isJsxOpeningLikeElement(n) || ts.isJsxFragment(n));
  return redirects && !draws ? "redirects" : "none";
}

const pages = Object.keys(SRC).filter((f) => /^src\/app\/(?:.*\/)?page\.tsx$/.test(f)).sort();
const named = pages.map((file) => ({ file, is: naming(file, SRC[file]) }));

/** The pages with a fixed `metadata`, and the title it holds. */
const fixed = named.flatMap(({ file, is }) => (typeof is === "object" ? [{ file, title: is.title }] : []));

describe("every page names itself in the browser tab (6.93)", () => {
  it("the pages are found", () => {
    expect(pages).toContain("src/app/comics/(dash)/page.tsx");
    expect(pages).toContain("src/app/@modal/(.)book/[id]/page.tsx");
  });

  it("a page is judged by what it does", () => {
    const judged = (text: string) => naming("src/app/made-up/page.tsx", text);
    expect(judged("export default function P() { return <main />; }")).toBe("none");
    expect(judged("export default function P({ x }) { if (x) redirect('/a'); return <main />; }")).toBe("none");
    expect(judged("export default function P() { redirect('/a'); }")).toBe("redirects");
    expect(judged("export const metadata = { description: 'd' };")).toEqual({ title: null });
    expect(judged("export async function generateMetadata() { return {}; }")).toBe("generated");
    // Not exported: Next.js never sees it.
    expect(judged("const metadata = { title: 'A · Ledger' }; export default function P() { return <main />; }")).toBe("none");
  });

  it("every page has a name of its own, but those excused", () => {
    expect(named.filter((p) => p.is === "none").map((p) => p.file)).toEqual(EXCUSED);
  });

  it("a page of one item takes its name from the item", () => {
    // Its address ends in the item's id. A sheet (@modal) says the kind of thing it shows.
    const items = named.filter((p) => /\/\[\w+\]\/page\.tsx$/.test(p.file) && !p.file.includes("/@modal/"));
    expect(items.map((p) => p.file)).toContain("src/app/comics/[runId]/page.tsx");
    expect(items.filter((p) => p.is !== "generated" && p.is !== "redirects")).toEqual([]);
  });

  it("no two fixed names are the same", () => {
    const shared = fixed.filter((p) => fixed.some((q) => q.file !== p.file && q.title === p.title));
    expect(shared).toEqual([]);
  });

  it("every fixed name ends in Ledger, after words of its own", () => {
    expect(fixed.filter((p) => !/^\S.* · Ledger$/.test(p.title ?? ""))).toEqual([]);
  });

  it("the pages that said only Ledger say which they are", () => {
    const names = {
      "src/app/books/page.tsx": "Books · Ledger",
      "src/app/books/list/page.tsx": "Library · Ledger",
      "src/app/books/status/page.tsx": "Books by status · Ledger",
      "src/app/books/plan/page.tsx": "Plan · Ledger",
      "src/app/books/top/page.tsx": "Top books · Ledger",
      "src/app/books/releases/page.tsx": "Coming out · Ledger",
      "src/app/books/collection/page.tsx": "Collection · Ledger",
      "src/app/comics/(dash)/page.tsx": "Comics · Ledger",
      "src/app/comics/runs/page.tsx": "Runs · Ledger",
      "src/app/comics/status/page.tsx": "Runs by status · Ledger",
      "src/app/@modal/(.)book/[id]/page.tsx": "Book · Ledger",
      "src/app/@modal/(.)comics/[runId]/issue/[issueId]/page.tsx": "Issue · Ledger",
      "src/app/@modal/(.)watch/title/[id]/page.tsx": "Film or show · Watch · Ledger",
      "src/app/@modal/(.)watch/title/[id]/season/[n]/page.tsx": "Season · Watch · Ledger",
    };
    const said = Object.fromEntries(fixed.filter((p) => p.file in names).map((p) => [p.file, p.title]));
    expect(said).toEqual(names);
  });
});
