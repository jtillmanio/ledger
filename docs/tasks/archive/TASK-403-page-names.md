---
id: TASK-403
title: 6.93 Every page names itself in the browser tab (1 of 2) — the pages' own names
status: Done
depends_on: []
size: M
model: sonnet
autonomy: unattended
ui: true
lane: shell
merge: 3
plan_status: checked
planned_at_commit: a448c011
---

# TASK-403 — 6.93 Every page names itself in the browser tab (1 of 2) — the pages' own names

## Goal

Two Ledger tabs, or two lines of the browser's history, say which page each one is.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.93 (M21; screen audit, batch K). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The finding**, SA-29 in `docs/review/screen-audit.md` § *Every books screen*, checked on `main` at `ef0dad9f`. These `page.tsx` files have no `metadata`: `src/app/books/`, `books/list/`, `books/status/`, `books/plan/`, `books/top/`, `books/releases/`, `books/collection/`, `src/app/comics/`, `comics/runs/` and `comics/status/`. `comics/[runId]/` has none either and is TASK-404's.
- **Pattern to follow:** `export const metadata: Metadata = { title: "Shelves · Ledger" }` in `src/app/books/shelves/page.tsx`, and *Watch by status · Ledger* for a page whose name another medium shares.
- **More than eight files, on purpose:** one added line in each of ten, and a test. No split would make it safer.
- The names are the headings' words where the page has a heading of its own.
- TASK-321 changes `src/app/books/list/page.tsx`, elsewhere in the file.
- *From PR #759 (TASK-400):* a browser test that visits books pages should end on `/comics`, as `shell.spec.ts` does: other specs rely on the last-medium cookie.
- *Settled by the owner, 2027-01-02 (issue #760), so don't ask again:* the sign-in page (`src/app/login/page.tsx`) may go without a name of its own. AC-3's test excuses it by path, and its tab goes on saying *Ledger*.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim ; this part proves the clauses on pages that aren't one item's, TASK-404 the rest):
(proposed; the owner agrees it by merging or edits it first)
a test fails when a page has no title of its own or shares one with another
page; in the browser (0.11), *Top books*, *Coming out*, *Collection*, the
Library, Status, Plan and both dashboards each show their own name before
*Ledger* in the tab, and a run, a series, a universe, an author and a shelf
show the item's own name.
- [x] AC-2: Each page listed in Context has a title ending in *· Ledger*, and no two pages' fixed titles are the same.
- [x] AC-3: The test walks `src/app/**/page.tsx`: a page with neither `metadata` nor `generateMetadata` fails it by name, except for a page that only redirects, and `src/app/comics/[runId]/page.tsx` until TASK-404.
- [x] AC-4: No page asks the database anything more than it does now.

## Out of scope

- One item's name on its page (TASK-404).
- `<h1>`s, descriptions, icons or sharing previews.

## Files likely touched

- The ten `page.tsx` files in Context
- `test/page-titles.test.ts` (new)

## Verification

- Automated: `test/page-titles.test.ts`; one title read in `test/e2e/routes.spec.ts`.
- Manual: open Books and Comics → Runs in two tabs → expected: each tab says which it is.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- A sheet's tab says the kind of thing it shows, where the same item's own page says its name: an open question, since TASK-404's Out of scope takes for granted that the tab keeps the list's name → `docs/tasks/TASK-404-item-names.md` § Context
- `/books/series/[id]` says *One series · Ledger* until it has the series' name → `docs/tasks/TASK-404-item-names.md` § Context
- Sign-in says only *Ledger* in the tab → not tracked: it is the app's front door and its heading is *Ledger* too; the owner chose to excuse it
- The screen check's sign-in note doesn't allow for a passcode file with its value in quotes → `docs/OWNER-CHECKLIST.md` § Approvals from follow-ups
- One test in `test/plan-filters.test.ts` passed its 5 s limit while the typecheck and lint ran beside it → not tracked: a busy PC, not the code; the file passed alone (46/46)
- *Close* on a season's sheet goes straight to the list, not back to the show's sheet → not tracked: as it was before, and this task changes only titles

## Plan

**In short:** one fixed title in each of the ten pages and the four sheets, one fixed title reworded so that no two are alike, a test that finds every page by itself, and one browser test. Merge level 3 (`src/app/**`; tests are 1). No read, schema, style or config changes.

**Sign-in is excused** (the owner's answer in issue #760; see Context). AC-3's text allows only two exceptions and stays as it is, since only the owner changes a criterion: tell the spec-reviewer, and say in the PR, that the owner allowed this one more. Nothing under `src/app/login/` changes: that folder is on the *Owner merges* list.

**Checked while planning (2027-01-01, `cd5f0234`)**, with throwaway code that is gone again:

- The draft of the test below found these as unnamed, and no others: the ten pages in Context, `comics/[runId]`, sign-in and the four sheets (`page.tsx` under `src/app/@modal/`), which Context doesn't list. It found `src/app/watch/[id]/page.tsx` and `src/app/watch/[id]/season/[n]/page.tsx` as the only two that just redirect.
- Two fixed titles are the same today: `books/series/page.tsx` and `books/series/[id]/page.tsx` both say *Series · Ledger*. AC-2 allows no pair, so step 3 rewords the second. TASK-404 replaces it with the series' own name.
- On `next dev`, with a title in the Library's page, a book's sheet opened over it turned the tab to plain *Ledger*, and Back brought *Library · Ledger* back. With `{ title: "Book · Ledger" }` in the book sheet's page, the tab said *Book · Ledger* while it was open, and the book's own page still said the book's name. So AC-3 can be met for the sheets as written, with no read. TASK-404 puts a sheet's tab name out of its own scope, not of this task's. Only the book's sheet was tried.
- No test reads a page's title today (no `toHaveTitle`, no `document.title`), so none needs changing.
- The mockups don't draw the browser's tab, so no frame is redrawn.

**The names**

| Page under `src/app/` | `title` |
|---|---|
| `books/page.tsx` | `Books · Ledger` |
| `books/list/page.tsx` | `Library · Ledger` |
| `books/status/page.tsx` | `Books by status · Ledger` |
| `books/plan/page.tsx` | `Plan · Ledger` |
| `books/top/page.tsx` | `Top books · Ledger` |
| `books/releases/page.tsx` | `Coming out · Ledger` |
| `books/collection/page.tsx` | `Collection · Ledger` |
| `comics/(dash)/page.tsx` | `Comics · Ledger` |
| `comics/runs/page.tsx` | `Runs · Ledger` |
| `comics/status/page.tsx` | `Runs by status · Ledger` |
| `books/series/[id]/page.tsx` (was *Series · Ledger*) | `One series · Ledger` |
| `@modal/(.)book/[id]/page.tsx` | `Book · Ledger` |
| `@modal/(.)comics/[runId]/issue/[issueId]/page.tsx` | `Issue · Ledger` |
| `@modal/(.)watch/title/[id]/page.tsx` | `Film or show · Watch · Ledger` |
| `@modal/(.)watch/title/[id]/season/[n]/page.tsx` | `Season · Watch · Ledger` |

A sheet says what kind of thing it shows, as *Franchise · Watch · Ledger* does; its name would take `generateMetadata` (Follow-ups). The ten pages' names are the headings' words, with two exceptions. The comics dashboard's heading is *Where you are*, which wouldn't say which medium a tab is, so it takes the medium's name, as *Watch · Ledger* and *Music · Ledger* do. The heading of Top books changes with the year (*Best of 2026 so far*), so it takes the name AC-1 gives it.

**Steps** (1 and 2 first: see them fail, then 3)

1. **`test/page-titles.test.ts`** (new). It reads the pages as text through `SRC` and `parse` from `test/db-source.ts`, as `test/headings-take-focus.test.ts` does. It needs no database: don't write `testSql`, `requireTestUrl` or `TEST_DATABASE_URL` in it. The part that reads a page:

   ```ts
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
   ```

   `EXCUSED` is `["src/app/comics/[runId]/page.tsx", "src/app/login/page.tsx"]`, each with its reason in a comment: *until TASK-404*, and the owner's answer. The tests are in the table below.
2. **`test/e2e/routes.spec.ts`**: one test, `ONCE`, after "each route answers with its own screen", starting with `test.setTimeout(120_000)` as the other tests there that open many pages do. It goes to each of the ten addresses and expects `toHaveTitle` with the exact title. Then two taps, since a tap sets the title another way than a load: from `/comics`, *All runs* gives *Runs · Ledger*; from `/books/list`, the first visible link to `/book/…` opens the dialog and gives *Book · Ledger* (`await hydrated(link)` from `helpers.ts` before the click, then wait for the dialog, as `openFrom` in `test/e2e/book-detail.spec.ts` does: an earlier click loads the full page), and `page.goBack()` gives *Library · Ledger*. It ends with `page.goto("/comics")`: other specs rely on the last-medium cookie (*From PR #759*).
3. **The pages.** In each of the ten and the four sheets, `import type { Metadata } from "next";` as the first line, and `export const metadata: Metadata = { title: "…" };` directly under `export const dynamic`, as in `src/app/books/shelves/page.tsx`. In `books/series/[id]/page.tsx` only the title's words change. Fixed titles only: no `generateMetadata`, so nothing new is read.

**Files** (17; Context says why it isn't split)

- The ten `page.tsx` files in the table: a title each.
- The four sheets' `page.tsx` under `src/app/@modal/`: a title each, which AC-3 asks for. Not in *Files likely touched*.
- `src/app/books/series/[id]/page.tsx`: one title reworded for AC-2. Not in *Files likely touched*.
- `test/page-titles.test.ts` (new): AC-1 to AC-3.
- `test/e2e/routes.spec.ts`: AC-1 in a browser. Named under *Verification*, not in *Files likely touched*.

**Tests**

| Criterion | Test |
|---|---|
| AC-1, a page without a name fails | `test/page-titles.test.ts` "every page has a name of its own, but those excused": the pages whose `naming` is `"none"` equal `EXCUSED` exactly, so a stale excuse fails too. Today the list is 14 longer |
| AC-1, two pages with one name fail | same file, "no two fixed names are the same": the fixed titles that occur twice, with their paths, equal `[]`. Today it holds the two series pages |
| AC-1, in the browser | `test/e2e/routes.spec.ts` "each page's own name is in the browser tab (6.93)". The items' own names are TASK-404's |
| AC-2 | `test/page-titles.test.ts` "the pages that said only Ledger say which they are": the paths and titles of the ten pages and the four sheets, exactly as in the table above. "every fixed name ends in Ledger, after words of its own": each matches `/^\S.* · Ledger$/`, so `null` and a bare *Ledger* fail |
| AC-3 | The first test, plus "a page is judged by what it does", on made-up sources: a page that draws and has neither export is `"none"`; one that redirects in one branch and draws in another is `"none"`; one that only redirects is `"redirects"`; `metadata` with no `title` is `{ title: null }`; an exported `generateMetadata` is `"generated"`. And "the pages are found": the list holds `src/app/comics/(dash)/page.tsx` and `src/app/@modal/(.)book/[id]/page.tsx` |
| AC-4 | `test/query-budget.test.ts`, unchanged, still passes. All 14 new names are fixed text, the sheets' too (the AC-2 test fails if one becomes `generateMetadata`) |
| Goal | By hand: Books and Comics → Runs in two tabs; each says which it is |

**Test-audit findings:** none. Four name `src/app/books/plan/page.tsx` (E2-plan-page-figures, E2-suggest-least-room, U2-page-suggest-past, U3-plan-page-carry), each in the body of `Plan`, which doesn't change.

**Risks**

- TASK-321 and TASK-404 change two of these files, elsewhere or on the same line after this has merged; `depends_on` orders TASK-404.
- The dev server sends the title after the page's first part; `toHaveTitle` waits for it, so read no `page.title()` straight after a load.

**Judgment calls for the PR:** *Comics · Ledger* rather than *Where you are · Ledger*; *One series · Ledger* until TASK-404; the four sheets' names, which say the kind and not the item.

**Follow-ups** (placed at close-out)

- A sheet's tab says the kind of thing it shows, where the same item's own page says its name → `docs/tasks/TASK-404-item-names.md` § Context, as an open question for the plan: its Out of scope takes for granted that the tab keeps the list's name while a sheet is open, and it doesn't (it said *Ledger*, and says *Book · Ledger* after this task). Not a new roadmap item: an added **Check:** makes the PR the owner's to merge (`scripts/lib/merge-gate.mjs`).
- `/books/series/[id]` says *One series · Ledger* for now → `docs/tasks/TASK-404-item-names.md` § Context, on the same note.
- Sign-in says only *Ledger* in the tab → not tracked: it is the app's front door and its heading is *Ledger* too; the owner chose to excuse it.

## Review log

_Filled by /implement-task. One line per round._

- Plan check R1 (an agent that didn't write the plan) CHANGES: a follow-up added a **Check:**, which makes the PR the owner's; no option met AC-3 as written; the browser test had no timeout → all three settled, and the sheets now get names. R2 CHANGES: the browser test tapped a row before it was hydrated → settled; the rest holds, and whether sign-in may go unnamed is the owner's to say. Answered 2027-01-02 in issue #760: it may. The checked plan was written for that answer, so its steps didn't change.
- Verify R1: tsc, lint, SQL, Python and `routes.spec.ts` (16/16) PASS; vitest 7991 passed, 1 timed out at 5 s (`test/plan-filters.test.ts`, run beside tsc and lint), and that file then passed alone (46/46). PR #762.
- Spec R1 APPROVE | Audit R1 PASS (both new tests fail against `cd5f0234`) | UI R1 PASS (phone-390, desktop-1280; all four sheets). Schema review: n/a.
- Drift R1 update first (behind 1; main changed `src/app/globals.css`) → rebased, no conflict | short check PASS (tsc, lint, tokens, migrations, 314 unit tests, `routes.spec.ts` 16/16).

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
