// Task 6.106 (TASK-419, SA-93): a page whose code sends focus to its heading has a heading that can take it. An
// `h1` with no `tabIndex={-1}` ignores `focus()`, and the keyboard's place is lost without a word. The pages are
// read as text: which of their files look a heading up, and what their `<h1>`s carry.
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { SRC, importsOf, parse } from "./db-source";

/** A selector that ends on a heading: `"h1"`, `"main h1"`, `".plan-page h1"`. */
const HEADING = /(?:^|\s)h1$/;

const has = (node: ts.Node, test: (n: ts.Node) => boolean): boolean =>
  test(node) || (ts.forEachChild(node, (child) => has(child, test) || undefined) ?? false);

/** Read from the syntax tree, so a heading named in a comment doesn't count. */
const looksUpAHeading = (file: string) =>
  has(parse(file, SRC[file]), (n) => ts.isStringLiteralLike(n) && HEADING.test(n.text));

/** The files a file imports a value from. */
const imported = (file: string) => importsOf(file, SRC).filter((i) => !i.type && i.to in SRC).map((i) => i.to);

function reaches(page: string): string[] {
  const seen = new Set([page]);
  for (const file of seen) for (const to of imported(file)) seen.add(to);
  return [...seen];
}

/** Whether each `<h1>` a file draws can take focus. */
function headings(file: string): boolean[] {
  const found: boolean[] = [];
  const walk = (node: ts.Node) => {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText() === "h1") {
      found.push(node.attributes.properties.some((a) =>
        ts.isJsxAttribute(a) && a.name.getText() === "tabIndex" && a.initializer?.getText() === "{-1}"));
    }
    ts.forEachChild(node, walk);
  };
  walk(parse(file, SRC[file]));
  return found;
}

const pages = Object.keys(SRC).filter((f) => /^src\/app\/(?:.*\/)?page\.tsx$/.test(f));
const sending = pages.filter((page) => reaches(page).some(looksUpAHeading));

/** A page with no `<h1>` of its own draws it in a component it uses: the nearest level of imports that has any. */
function drawnBy(page: string): boolean[] {
  const seen = new Set([page]);
  let level = [page];
  while (level.length) {
    const found = level.flatMap(headings);
    if (found.length) return found;
    level = level.flatMap(imported).filter((f) => !seen.has(f) && seen.add(f));
  }
  return [];
}

describe("a page that sends focus to its heading has one that can take it (6.106)", () => {
  it("every such page's h1 has tabIndex={-1}", () => {
    const pagesWithout = sending.filter((page) => {
      const drawn = drawnBy(page);
      return drawn.length === 0 || drawn.includes(false);
    });
    expect(pagesWithout.sort()).toEqual([]);
  });

  it("the pages are found: without them the test above would pass on nothing", () => {
    const found = ["parked", "inbox", "comics/status", "comics/runs", "watch", "books/list", "books/releases", "books/collection"];
    for (const page of found) {
      expect(sending).toContain(`src/app/${page}/page.tsx`);
    }
  });
});
