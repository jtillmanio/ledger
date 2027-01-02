---
id: TASK-404
title: 6.93 Every page names itself in the browser tab (2 of 2) — a run's, a series', a universe's, an author's and a shelf's name
status: Done
depends_on: [TASK-403]
size: M
model: sonnet
autonomy: attended
ui: true
lane: shell
merge: 3
plan_status: checked
planned_at_commit: 7b95413b
---

# TASK-404 — 6.93 Every page names itself in the browser tab (2 of 2) — a run's, a series', a universe's, an author's and a shelf's name

## Goal

A tab open on one series, run, author, universe or shelf says which one.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.93 (M21; screen audit, batch K). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The finding**, SA-29 in `docs/review/screen-audit.md` § *Every books screen*, checked on `main` at `ef0dad9f`: `books/series/[id]`, `books/universes/[id]`, `books/authors/[id]` and `books/shelves/[id]` have a fixed title (*Series · Ledger*), and `comics/[runId]` none. `watch/franchise/[id]` and `watch/shelves/[id]` have the same fixed titles, and are done with them.
- **Pattern to follow:** `src/app/book/[id]/page.tsx`: `const read = cache(bookDetail)`, used by both `generateMetadata` and the page, so the name costs no second read (6.54). `test/detail-pages-once.test.ts` holds that for the pages it lists; add these.
- `comics/[runId]` has several reads. The plan says which one gives the name and shows the page's query count doesn't grow (`test/query-budget.test.ts`).
- An unknown or removed item says *Ledger* and is still not found, as a book's page does.
- *From TASK-390 (6.84, PR #757):* a thrown `notFound()` now draws the app's own *Page not found* (`src/app/not-found.tsx`), but the tab's title still comes from the page that threw it where that page has one. On `next dev`, `/nope` and `/comics/<run>/nope` read *Page not found · Ledger*, `/comics/nope` reads *Ledger*, and `/comics/nope/add` reads *Add issues · Ledger* over the not-found page. A test for AC-2's unknown id can look for the heading *Page not found*. A direct load of a run also passes `src/app/comics/[runId]/layout.tsx`, which asks `runExists`.
- *From PR #762 (TASK-403, 6.93), open question for the plan:* a sheet opened over a list now puts its own name in the tab: *Book · Ledger*, *Issue · Ledger*, *Film or show · Watch · Ledger*, *Season · Watch · Ledger* (`src/app/@modal/**/page.tsx`). *Out of scope* here takes for granted that the tab keeps the list's name while a sheet is open. It doesn't, and before TASK-403 it said plain *Ledger*. Should a sheet say the item's own name, as its full page does? That takes `generateMetadata` in the sheet.
- *From PR #762 (TASK-403, 6.93):* `books/series/[id]` says *One series · Ledger* until this task gives it the series' name, since it shared *Series · Ledger* with the list of series. `test/page-titles.test.ts` compares fixed titles only, so it doesn't compare the names `generateMetadata` gives with each other. Its `EXCUSED` list holds `comics/[runId]` (AC-5) and sign-in, which stays.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim ; this part proves the clause on one item's page, TASK-403 the rest):
(proposed; the owner agrees it by merging or edits it first)
a test fails when a page has no title of its own or shares one with another
page; in the browser (0.11), *Top books*, *Coming out*, *Collection*, the
Library, Status, Plan and both dashboards each show their own name before
*Ledger* in the tab, and a run, a series, a universe, an author and a shelf
show the item's own name.
- [x] AC-2: Each of the seven pages shows *<the item's name> · Ledger* on a direct load, and an unknown id gives the not-found page.
- [x] AC-3: The page's title and body come from one read of the item, and no page's budget in `test/query-budget.test.ts` goes up.
- [x] AC-4: After renaming a shelf and reloading, the tab has the new name.
- [x] AC-5: `test/page-titles.test.ts` has no exception left for `comics/[runId]`.

## Out of scope

- The pages TASK-403 names.
- Changing the tab's name while a sheet is open over a list.

## Files likely touched

- `page.tsx` under `src/app/books/series/[id]/`, `books/universes/[id]/`, `books/authors/[id]/`, `books/shelves/[id]/`, `src/app/comics/[runId]/`, `src/app/watch/franchise/[id]/`, `src/app/watch/shelves/[id]/`
- `test/detail-pages-once.test.ts`, `test/page-titles.test.ts`

## Verification

- Automated: `test/detail-pages-once.test.ts`, `test/page-titles.test.ts`, `test/query-budget.test.ts`; one title read in `test/e2e/series.spec.ts`.
- Manual: open a series and a run in two tabs → expected: each tab has its name.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Question for the owner: should a sheet's tab say the item's own name, as its full page does? It says the kind of thing (*Book · Ledger*), and this task's *Out of scope* leaves it → `docs/OWNER-CHECKLIST.md` § Decisions waiting on you
- From the test audit: three fixtures in `test/detail-pages-once.test.ts` are named *Shelf*, *Universe* and *Author*, the words of the old fixed titles, so that unit test alone wouldn't tell an old title from a name. `test/e2e/routes.spec.ts` does, with names of its own → not tracked: the browser test covers it

## Plan

**In short:** each of the seven pages gets a `generateMetadata` that shares its one read with the page, as `src/app/book/[id]/page.tsx` does. Two test files grow, and three browser specs. Merge level 3 (`src/app/**`; tests are 1). No query, schema, style, script or config changes, and nothing on the *Owner merges* list.

**Checked while planning (2027-01-02, `7b95413b`)**, with the whole change drafted, run and taken out again:

- With the draft, `tsc`, `eslint`, `test/detail-pages-once.test.ts`, `test/page-titles.test.ts`, `test/query-budget.test.ts` (unchanged) and the three browser tests below passed, on the dev server. The `routes.spec.ts` and `shelves.spec.ts` ones passed on a built server too, as CI runs them.
- **Each page already reads the name for its heading**, so nothing new is asked:

| Page under `src/app/` | Its read | The name |
|---|---|---|
| `comics/[runId]/page.tsx` | `runDetail(userId, runId)` | `data.run.title` |
| `books/series/[id]/page.tsx` | `seriesPage(userId, id)` | `series.name` |
| `books/universes/[id]/page.tsx` | `universePage(userId, id)` | `page.name` |
| `books/authors/[id]/page.tsx` | `authorPage(userId, id, sort?.sort, sort?.dir)` | `page.name` |
| `books/shelves/[id]/page.tsx` | `shelfDetail(userId, id)` | `shelf.name` |
| `watch/franchise/[id]/page.tsx` | `franchiseDetail(id)` | `d.name` |
| `watch/shelves/[id]/page.tsx` | `titleShelfDetail(userId, id)` | `shelf.name` |

- **The run** (the question in Context): `runDetail` gives the name. It is three statements in one wave, the page's whole budget, and `cache()` makes the title share them. `runExists` in `comics/[runId]/layout.tsx` stays as it is: it runs on a document load only and isn't in the page's budget.
- An unknown id shows *Page not found* with the tab *Ledger* on all seven (`/comics/nope` answers 404, the other six 200 as today, since their `loading.tsx` sends the status first).
- An address that can't be decoded (`/books/series/%E0%A4%A`) never reaches a page: Next.js answers 400. The pages' `try … catch { notFound(); }` is kept, moved and not changed.
- Renaming a shelf changes the tab at once, since the save refreshes the page, and it stays after a reload.
- From a run, an issue's sheet says *Issue · Ledger*, and Back gives the run's name again.
- The mockups don't draw the browser's tab, so no frame is redrawn.

**The open question in Context, settled for this task: a sheet keeps the name it has** (*Book · Ledger* and so on). *Out of scope* rules out changing the tab while a sheet is open, and only the owner changes that. No file under `src/app/@modal/` changes. It is under *Judgment calls*.

**Steps** (1 to 3 first: see them fail, then 4)

1. **`test/detail-pages-once.test.ts`.** Add to `PAGES`, after the `/watch/person/[id]` row:

   ```ts
     ["/comics/[runId]", () => import("../src/app/comics/[runId]/page"), { runId: "r" }, { runId: "none" }, "Run"],
     ["/books/series/[id]", () => import("../src/app/books/series/[id]/page"), { id: "ser" }, { id: "none" }, "Series"],
     ["/books/universes/[id]", () => import("../src/app/books/universes/[id]/page"), { id: "uni" }, { id: "none" }, "Universe"],
     ["/books/authors/[id]", () => import("../src/app/books/authors/[id]/page"), { id: "au" }, { id: "none" }, "Author"],
     ["/books/shelves/[id]", () => import("../src/app/books/shelves/[id]/page"), { id: "s" }, { id: "none" }, "Shelf"],
     ["/watch/franchise/[id]", () => import("../src/app/watch/franchise/[id]/page"), { id: "fr" }, { id: "none" }, "Franchise"],
     ["/watch/shelves/[id]", () => import("../src/app/watch/shelves/[id]/page"), { id: "ts" }, { id: "none" }, "Title shelf"],
   ];
   /** What a page is asked with after the `?`: the author's sort, which its title has to ask with too. */
   const SEARCH: Record<string, Record<string, string>> = { "/books/authors/[id]": { sort: "title" } };
   ```

   In `beforeAll`, after the `title_credits` row (run `r` is there already):

   ```ts
     await sql`INSERT INTO book_series (id, name) VALUES ('ser', 'Series')`;
     await sql`INSERT INTO book_universes (id, name) VALUES ('uni', 'Universe')`;
     await sql`INSERT INTO authors (id, name) VALUES ('au', 'Author')`;
     await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES ('s', 'Shelf', 'test-user', 'books'), ('ts', 'Title shelf', 'test-user', 'titles')`;
     await sql`INSERT INTO franchises (id, name) VALUES ('fr', 'Franchise')`;
   ```

   In the `describe.each`, take `route` instead of `_route`, and give every page its search:

   ```ts
     const asked = (p: Record<string, string>) =>
       ({ params: Promise.resolve(p), searchParams: Promise.resolve(SEARCH[route] ?? {}) }) as never;
   ```

   At the end of "sends each statement once…", one more check. Without it, an author's title that forgot the sort would pass: its statement orders the books differently, so no text occurs twice.

   ```ts
       // The body alone sends the same, so the title asked nothing of its own.
       await request(() => page.default(asked(params)));
       expect(first).toEqual(sent().sort());
   ```

   (`first` was sorted in place by the line before.) Once step 4 is done, prove this check: make the author's `generateMetadata` call `read(await requireUserId(), (await p.params).id)`, see the author's row fail, and put it back.
2. **`test/page-titles.test.ts`.** Take `comics/[runId]` and its comment out of `EXCUSED`, and make the comment above it *The one page that may go without a name.* After "every page has a name of its own, but those excused", add:

   ```ts
     it("a page of one item takes its name from the item", () => {
       // Its address ends in the item's id. A sheet (@modal) says the kind of thing it shows.
       const items = named.filter((p) => /\/\[\w+\]\/page\.tsx$/.test(p.file) && !p.file.includes("/@modal/"));
       expect(items.map((p) => p.file)).toContain("src/app/comics/[runId]/page.tsx");
       expect(items.filter((p) => p.is !== "generated" && p.is !== "redirects")).toEqual([]);
     });
   ```

3. **The browser specs.**
   - `test/e2e/routes.spec.ts`, after "each page's own name is in the browser tab (6.93)":

   ```ts
   test("an item's page has the item's own name in the browser tab, and an unknown one is not found (6.93)", ONCE, async ({ page }) => {
     test.setTimeout(180_000);
     const sql = testSql();
     const id = "e2e-rt-named";
     const clean = async () => {
       await sql`DELETE FROM book_series WHERE id = ${id}`;
       await sql`DELETE FROM book_universes WHERE id = ${id}`;
       await sql`DELETE FROM authors WHERE id = ${id}`;
       await sql`DELETE FROM shelves WHERE id IN (${id}, ${`${id}-watch`})`;
       await sql`DELETE FROM franchises WHERE id = ${id}`;
     };
     try {
       await clean();
       await sql`INSERT INTO book_series (id, name) VALUES (${id}, 'E2E Rt Series')`;
       await sql`INSERT INTO book_universes (id, name) VALUES (${id}, 'E2E Rt Universe')`;
       await sql`INSERT INTO authors (id, name) VALUES (${id}, 'E2E Rt Author')`;
       await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES
         (${id}, 'E2E Rt Shelf', ${E2E_USER}, 'books'), (${`${id}-watch`}, 'E2E Rt Watch shelf', ${E2E_USER}, 'titles')`;
       await sql`INSERT INTO franchises (id, name) VALUES (${id}, 'E2E Rt Franchise')`;
       const items = [
         ["/comics/", E2E_RUN_ID, E2E_RUN_TITLE], ["/books/series/", id, "E2E Rt Series"],
         ["/books/universes/", id, "E2E Rt Universe"], ["/books/authors/", id, "E2E Rt Author"],
         ["/books/shelves/", id, "E2E Rt Shelf"], ["/watch/franchise/", id, "E2E Rt Franchise"],
         ["/watch/shelves/", `${id}-watch`, "E2E Rt Watch shelf"],
       ];
       for (const [under, item, name] of items) {
         await page.goto(`${under}${item}`);
         await expect(page, under).toHaveTitle(`${name} · Ledger`);
         await expect(page.getByRole("heading", { level: 1 }), under).toHaveText(name);

         await page.goto(`${under}e2e-rt-nope`);
         await expect(page.getByRole("heading", { level: 1 }), under).toHaveText("Page not found");
         await expect(page, under).toHaveTitle("Ledger");
       }
     } finally {
       await clean();
       await sql.end();
     }
     await page.goto("/comics"); // other specs read the last-medium cookie
   });
   ```

   - `test/e2e/series.spec.ts`, in "a list row's name opens the series' page…", after the `toHaveText(GAP.name)` line: ``await expect(page).toHaveTitle(`${GAP.name} · Ledger`); // a tap sets it too (6.93)``
   - `test/e2e/shelves.spec.ts`, in "a shelf renamed in place on Enter…", after the `toHaveURL` check and before *Delete shelf, by keyboard*:

   ```ts
       // The browser tab has the new name after a reload (6.93).
       await page.reload();
       await expect(heading).toHaveText(RENAMED);
       await expect(page).toHaveTitle(`${RENAMED} · Ledger`);
   ```

4. **The seven pages.** In each: `import { cache } from "react";` after the `next/navigation` import, `export const metadata` goes (the run's page has none, and needs `import type { Metadata } from "next";`), and the code below goes after the `Params` / `Props` type, above the page's own comment. The rest of each page, its comment included, stays.
   - **Universe, book shelf, title shelf, franchise**, here with the shelf's names:

   ```ts
   /** One read for the title and the page (task 6.54): Next asks for both in one request. */
   const read = cache(shelfDetail);

   async function load({ params }: Params) {
     const { id: raw } = await params;
     let id = raw;
     try {
       id = decodeURIComponent(raw);
     } catch {
       notFound();
     }
     return read(await requireUserId(), id);
   }

   export async function generateMetadata(p: Params): Promise<Metadata> {
     const shelf = await load(p);
     return { title: shelf ? `${shelf.name} · Ledger` : "Ledger" };
   }
   ```

   The page then takes `(p: Params)` and starts `const shelf = await load(p);` in place of its lines from `await params` to the read. The universe's and the franchise's type is `Props`, their `load` takes `Pick<Props, "params">`, and the page starts `const [page, sp] = await Promise.all([load(p), p.searchParams]);` and `const [d, { order }] = await Promise.all([load(p), p.searchParams]);`. `franchiseDetail` takes no user, so its `load` ends `await requireUserId(); return read(id);`.
   - **Author:** `cache()` keeps an answer per set of arguments, so the title must ask with the page's sort. `load` takes both and returns both:

   ```ts
   /** One read for the title and the page (task 6.54): Next asks for both in one request. */
   const read = cache(authorPage);

   /** The title asks with the page's sort too: React's cache() keeps an answer per set of arguments. */
   async function load({ params, searchParams }: Params) {
     const [{ id: raw }, asked] = await Promise.all([params, searchParams]);
     // … the same try/catch …
     const sort = parseBookListSort("author", asked.sort, asked.dir);
     return { page: await read(await requireUserId(), id, sort?.sort, sort?.dir), sort };
   }
   ```

   `generateMetadata` and the page take `{ page }` and `{ page, sort }` from it.
   - **Series:** the page needs the id for its two other reads, which must stay in one wave. So `const read = cache(seriesPage);` as above, and only the decoding is shared, as `async function seriesId({ params }: Params): Promise<string>` (the same try/catch). The page takes `(p: Params)` and starts `const id = await seriesId(p);`. Its `Promise.all` calls `read(userId, id)` where it called `seriesPage(userId, id)`, and `generateMetadata` calls `read(await requireUserId(), await seriesId(p))`.
   - **Run:** as `src/app/comics/[runId]/issue/[issueId]/page.tsx`, with no try/catch, as today. The page has no `Params` type and no comment of its own, so this goes under `export const dynamic`:

   ```ts
   type Params = { params: Promise<{ runId: string }> };

   /** One read for the title and the page (task 6.54): Next asks for both in one request. */
   const read = cache(runDetail);

   async function load({ params }: Params) {
     const { runId } = await params;
     return read(await requireUserId(), decodeURIComponent(runId));
   }

   export async function generateMetadata(p: Params): Promise<Metadata> {
     const data = await load(p);
     return { title: data ? `${data.run.title} · Ledger` : "Ledger" };
   }
   ```

   The page becomes `Run(p: Params)` and starts `const data = await load(p);`.

**Files** (12. More than eight, and not split: the task names these seven pages, each gets the same few lines, and a split would leave half of them unnamed without making either half safer)

- The seven `page.tsx` files in the table: the item's name.
- `test/detail-pages-once.test.ts`: AC-2, AC-3.
- `test/page-titles.test.ts`: AC-1, AC-5.
- `test/e2e/routes.spec.ts`: AC-1 and AC-2 in a browser. Not in *Files likely touched*.
- `test/e2e/series.spec.ts`: the title read *Verification* names. Not in *Files likely touched*.
- `test/e2e/shelves.spec.ts`: AC-4. Not in *Files likely touched*.

At close-out also `docs/OWNER-CHECKLIST.md`, for the follow-up.

**Tests**

| Criterion | Test |
|---|---|
| AC-1, a page without a name fails | `test/page-titles.test.ts` "every page has a name of its own, but those excused", and "a page of one item takes its name from the item", which fails for all seven today. Two pages with one name: "no two fixed names are the same" (TASK-403). Items' names are data, so they aren't compared with each other |
| AC-1, the items in the browser | `test/e2e/routes.spec.ts` "an item's page has the item's own name in the browser tab, and an unknown one is not found (6.93)"; by a tap, `test/e2e/series.spec.ts` "a list row's name opens the series' page…". The other pages' names are TASK-403's test, just above it |
| AC-2 | The same `routes.spec.ts` test: each of the seven by address, then an unknown id under each. And `test/detail-pages-once.test.ts` "is not found for one that doesn't exist", on the seven new rows |
| AC-3 | `test/detail-pages-once.test.ts` "sends each statement once for its title and its body, and again for the next request", on the seven new rows, with its new last check; `test/query-budget.test.ts`, unchanged, still passes |
| AC-4 | `test/e2e/shelves.spec.ts` "a shelf renamed in place on Enter…" |
| AC-5 | `test/page-titles.test.ts` "every page has a name of its own, but those excused": the list must equal `EXCUSED`, now sign-in alone |
| Goal | By hand: a series and a run in two tabs; each tab has its name |

Run before the push: the two unit files with `test/query-budget.test.ts`, then `node scripts/test-files.mjs test/e2e/routes.spec.ts test/e2e/series.spec.ts test/e2e/shelves.spec.ts`, then `verify.full`.

**Test-audit findings:** none. `docs/review/test-audit.md` names none of the seven pages.

**Risks**

- The dev server sends the title after the page's first part: wait with `toHaveTitle`, never read `page.title()` straight after a load.
- The post-edit check fails between edits of one page (`cache` used before its import). Finish the page, then look.
- TASK-391 and TASK-395 (comics lane) also change `comics/[runId]/page.tsx`, and TASK-407 (watch lane) `watch/franchise/[id]/page.tsx`, all below the code this adds. `npm run drift` at close-out says whether to rebase.

**Judgment calls for the PR:** a sheet still says the kind of thing it shows (*Book · Ledger*), not the item's name, because *Out of scope* leaves it; a franchise and a watch shelf say *<name> · Ledger* with no *Watch*, as AC-2 words it and as a film's and a person's page do; twelve files in one PR, for the reason under *Files*.

**Follow-ups** (at close-out, written where the arrow says and copied to *Follow-ups* above)

- Question for the owner: should a sheet's tab say the item's own name, as its full page does? It says the kind of thing (*Book · Ledger*), and this task's *Out of scope* leaves it → `docs/OWNER-CHECKLIST.md` § Decisions waiting on you, as one unticked box naming TASK-404, 6.93 and the PR. Not a new roadmap item: an added **Check:** makes the PR the owner's to merge (`scripts/lib/merge-gate.mjs`).

## Review log

_Filled by /implement-task. One line per round._

- Plan check R1 (an agent that didn't write the plan) CHANGES, three in the wording and none in the design: the sheet question needs a place the owner will see; the run's page has no `Params` type or comment to put the code under; the author's and the series' `read` weren't spelled out → all settled as the agent proposed, except that the question goes under *Decisions waiting on you*. Its question whether the unknown run's tab holds on a built server: run there, and it does. R2 PASS.
- Verify R1 PASS (`tsc`, lint, `test:no-e2e` in its parts: 8009 passed, 20 skipped; the three changed browser specs: 80 passed) | Spec R1 APPROVE | Audit R1 PASS | UI R1 PASS (phone-390, desktop-1280; the development data has no franchise and no watch shelf, so those two names were checked by the browser specs only). The UI check typed the passcode without the quotes around it in `.ui-passcode`; the question about that is already under *Approvals from follow-ups* (from TASK-403).

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
