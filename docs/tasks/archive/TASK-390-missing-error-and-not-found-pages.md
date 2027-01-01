---
id: TASK-390
title: 6.84 A page that can't load, or isn't there, says so and can be tried again (2 of 2) — the error and not-found pages that are missing
status: Done
depends_on: [TASK-389]
size: M
model: sonnet
autonomy: attended
ui: true
lane: shell
merge: 3
plan_status: checked
planned_at_commit: 54dbc9ff
---

# TASK-390 — 6.84 A page that can't load, or isn't there, says so and can be tried again (2 of 2) — the error and not-found pages that are missing

## Goal

A dashboard that can't read its data, or an address that doesn't exist, keeps the app around it and says plainly what happened, with one way on.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.84 (M21; screen audit, batch A). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 2.** TASK-389 makes *Try again* work; this part copies the result and ticks 6.84.
- **The findings:** SA-01 and SA-02, `docs/review/screen-audit.md` § *All comics screens*. Checked on `main` at `ef0dad9f`: no `not-found.tsx`, no `global-error.tsx`, and no `error.tsx` at `src/app/`, `comics/`, `books/`, `inbox/` or `settings/`.
- **Pages with no error page at or above them:** `/comics`, `/comics/runs`, `/comics/[runId]`, its `add`, `/comics/status`; `/books`, `/books/list`, `/books/status`, `/books/add`; `/inbox`, `/settings`. `/login` is outside the app and may be left out by name.
- **Proposed, for the plan gate:** an `error.tsx` each in `comics/`, `books/`, `inbox/` and `settings/`, so the line names what didn't load (*Couldn't load your comics.*), and none at the root. Copy `src/app/progress/error.tsx`.
- **The navigation survives on its own** once an error page sits below the layout: `InboxCount` and `LastRun` (`src/components/nav/`) catch a failed read and draw nothing. The audit saw it go because nothing below the layout caught the page's failure.
- **One not-found page** at `src/app/not-found.tsx` also answers every `notFound()` (a run, book, title or shelf that was removed). It is an empty slate (`src/components/EmptySlate.tsx`): a title, one line, one link to `/`, which opens the medium last used. Four sheets under `src/app/@modal/` call `notFound()` as well: the plan says what is drawn there.
- Nothing in `design/mockups.html` draws either page: they follow § 10's *The states look the same everywhere*.
- The browser tests of an error page so far draw it by hand into a loaded page. AC-1 needs a read that fails: one that takes a table away from the shared test database would break specs running beside it. Settle how at the plan gate.
- **Browser time:** a PR fails for adding more than 1 minute (D-277).
- Rules: `.claude/rules/ui.md`; Hard rule 6 (nothing red).
- *Settled in the lanes PR, so don't ask again:* an `error.tsx` each in `comics/`, `books/`, `inbox/` and `settings/`, none at the root. Neither page needs a drawing: they follow § 10 and the components named above. How the test makes a read fail is the plan's to choose, never by changing a table other specs read.
- *From TASK-389 (6.84, PR #756):* every `error.tsx` now takes `retry`. Start a new one from `src/app/progress/error.tsx`. `test/error-pages.test.tsx` finds it by itself, and AC-1's list of pages with no error page goes in that file. `test/e2e/error-pages.spec.ts` (`// @area: shared`) shows how to make a real read fail through the spec's own row. A new browser spec also needs a line in `test/e2e/shard-times.json`, or the shard-balance test fails.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test` presses *Try again* on every `error.tsx` under `src/app` and fails
for one that doesn't call `retry`; it also fails for a page with no error page
at or above it. In the browser (0.11) at 360 and 1280px, light and dark: with a
read made to fail, `/comics`, `/books` and `/inbox` each keep the navigation and
show *Couldn't load …* and *Try again*, which brings the page back once the read
works; a wrong address, and a run that doesn't exist, show the app's own page
with one link back; axe passes.
- [x] AC-2: `npm test` lists every `page.tsx` under `src/app` with no `error.tsx` at or above it, and passes only when that list is empty but for pages excused by name.
- [x] AC-3: Given a wrong address inside comics (`/comics/nope`) and one outside every medium (`/nope`), then each answers 404 with the app's navigation, one `<h1>`, a `<main>`, and one link that opens a dashboard.
- [x] AC-4: Given `/comics` whose read fails, then the thumb bar or sidebar is still there and its *Books* link works.
- [x] AC-5: The new pages meet the UX floor (`docs/04-design.md` § 10): the page's own background in both themes, text contrast, a real button or link 24px or taller, nothing red; screenshots at each `ui.viewports` width.

## Out of scope

- *Try again* on the 27 pages that exist (TASK-389).
- Which loading blocks show first (roadmap 6.108).
- Sheets whose code can't be fetched (roadmap 6.107).

## Files likely touched

- `src/app/not-found.tsx` (new)
- `src/app/comics/error.tsx`, `src/app/books/error.tsx`, `src/app/inbox/error.tsx`, `src/app/settings/error.tsx` (new)
- TASK-389's vitest file, and one browser spec

## Verification

- Automated: the vitest list of pages without an error page; the browser spec with axe at 360 and 1280px.
- Manual: in `npm run dev`, open `/comics/nope` on a phone width → expected: the app's page and one link back.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The tab's title over the not-found page differs by address: *Ledger* at `/comics/nope`, *Add issues · Ledger* at `/comics/nope/add` (seen on `next dev`; could be done in 6.84) → docs/tasks/TASK-404-item-names.md § Context
- A `loading.tsx` at `src/app/comics/` or above would put a missing run's status back to 200, which matters to the move of the loading blocks → docs/tasks/TASK-423-own-loading-blocks.md § Context
- From an address that matches no route (`/nope`), a link reloads the whole document, the navigation's links too (seen on `next dev`, not checked on a build) → not tracked: the link still works and no criterion asks for more; said in the PR's Judgment calls

## Plan

**In short:** four `error.tsx` files, one root `not-found.tsx`, and a small layout over `/comics/[runId]` so that a run that doesn't exist answers 404 and not 200. A vitest list fails for a page with no error page, and the browser spec makes three real reads fail. Merge level 3 (`src/app/**`; `src/db/comics-queries.ts` is 2, the rest 1). No schema, nothing under `src/proxy.ts` or `src/lib/auth.ts`, no config.

**Checked while planning (2027-01-01, `54dbc9ff`)**, with throwaway code that is gone again, on `next dev` and on a production build:

- **Today:** `/nope` answers 404 and `/comics/nope` answers **200**; both draw Next's own text inside the app's navigation, with no `<main>`. A failing `/books` or `/inbox` shows Next's *This page couldn't load* and no navigation.
- **Why 200:** `src/app/comics/[runId]/loading.tsx` streams first, so the status is sent before the page calls `notFound()`. A `not-found.tsx` alone changes what is drawn, never the status. A `layout.tsx` in the same folder sits above that loading boundary (and there is no `src/app/comics/loading.tsx`), so its `notFound()` still sets the status. `src/proxy.ts` could do it too, but only the owner merges a change there.
- **With the layout:** `/comics/nope`, `/comics/nope/add` and `/comics/nope/issue/x` answer 404, and `/comics/e2e-run` 200, in both.
- **Only a direct load needs a status.** A document load sends `sec-fetch-dest: document`; every tap and prefetch of the router sends `empty`. So the layout skips its read for `empty`, and a tap still paints the skeleton at once (`docs/02-architecture.md`, *Performance budget*).
- **Sheets** (Context's question): with the root `not-found.tsx`, tapping an item that was removed meanwhile draws the full not-found page, navigation there, no dialog, no reload, and Back returns to the list. Leave it so: no file under `src/app/@modal/`.
- **The link** to `/` (a redirect, `src/app/route.ts`) works through `<Link prefetch={false}>` without a reload and opens the medium last used.
- Once the four files are in, the only page with no error page at or above it is `src/app/login/page.tsx`.
- The drafted browser tests passed on `next dev`; axe, contrast and *nothing red* were clean at 360 and 1280px in both themes. They add about 16 s, under D-277's minute.

**Steps** (tests first: write 1 and 2, see them fail, then 3 to 5)

1. **Vitest.**
   - `test/error-pages.test.tsx` (changed; keep it free of any database name). Turn its file search into one that serves both `/error.tsx` and `/page.tsx`. Add a function `uncovered(pages, errorPages)`: a page is covered when an `error.tsx` is in its own folder or any folder above it up to `src/app`. Add the three tests in the table below, and say in the header comment that it now holds both parts.
   - `test/not-found.test.tsx` and `test/run-layout.test.tsx` (new, no database, so don't write `testSql`, `requireTestUrl` or `TEST_DATABASE_URL` in them).
   - `test/inbox.test.ts`, beside the `lastTouchedRun` tests: one test for `runExists`. Insert a live run, one with `placeholder = true`, one with `deleted_at = now()`: true, true, false, and false for an id nobody has.
   - `test/db-split.test.ts` ~line 174: add `"runExists"` to the export list of `src/db/comics-queries.ts`, after `"liveRun"`.
2. **The browser spec**, `test/e2e/error-pages.spec.ts` (changed; stays `// @area: shared`; update the header comment). Everything is tagged `ONCE`, so each test sets its own sizes and themes.
   - *Fixture*: add to the existing `beforeEach` and `clean`, with ids of their own (`e2e-ep-book` is the parked book):
     - `books` (`e2e-ep-reading`, *E2E Ep Reading*, `page_count` 300) and its `book_status` (`E2E_USER`, `reading`, `started_on` 2025-02-01, `started_on_precision` `exact`);
     - `runs` (`e2e-ep-run`, *E2E Ep Run*), `issues` (`e2e-ep-issue`, label *E2E Ep (2001) #1*, `cover_date` 2001-01-01, `cover_date_source` `hand`: a check constraint wants a source with a date), `run_issues` (`run_id`, `issue_id`, `sequence` 1);
     - `inbox` (`user_id`, `raw_text` *E2E Ep note*).
     - `clean` deletes the run first, then the issue, the books and the note (by `raw_text`).
   - *How each read is made to fail*, by a value in the spec's own row, as TASK-389 did:

     | Page | Bad value | Good value | What fails | `h1` when it works |
     |---|---|---|---|---|
     | `/comics` | `issues.cover_date = 'infinity'` | `'2001-01-01'` | `run_span` turns the year into an integer | *Where you are* |
     | `/books` | `books.page_count = 2147483647` on `e2e-ep-reading` | `300` | `bookWords()` multiplies it: *integer out of range* | *Books* |
     | `/inbox` | `inbox.created_at = 'infinity'` | `now()` | the page, as it works out the note's day: *Invalid time value*. No Inbox query does arithmetic that could fail; the same error page catches it | *Capture* |

     Put the good value back in a `finally`, in every test that sets a bad one.
   - *A helper*, `floor(page, info, name)`: for light and dark (`page.emulateMedia({ colorScheme, reducedMotion: "reduce" })`) and each of the six `ui.viewports` sizes (360x780, 390x844, 412x915, 768x1024, 1024x768, 1280x800): the page's own background (`(await computedStyle(page.locator("body"), ["background-color"]))["background-color"]` equals `await tokenColour(page, "--page")`, both from `helpers.ts`), the navigation is visible (`page.locator("header.bar, nav").filter({ visible: true }).first()`), `expectNoHorizontalScroll`, the page's one button or link inside `main` is 24px or taller, then `screenshot(page, info, name + width + theme)`. At 360 and 1280 also `expectNoAxeViolations` with `color-contrast`, `link-name`, `button-name`, `landmark-one-main`, `region`, `page-has-heading-one`, `heading-order`, `target-size`; `contrastFailures` is `[]`; `expectNoDanger`. Set the theme and 390x844 back at the end.
   - The tests are in the table below.
3. **The error pages.** `src/app/comics/error.tsx`, `books/error.tsx`, `inbox/error.tsx`, `settings/error.tsx`, each a copy of `src/app/progress/error.tsx` with its own doc comment, a plain `<main>`, a plain `<h1>` (*Comics*, *Books*, *Inbox*, *Settings*) and the line *Couldn't load your comics.*, *… your books.*, *… your inbox.*, *… your settings.* Same classes (`plan-error`, `btn sec`), no CSS.
4. **The not-found page**, `src/app/not-found.tsx`, a server component with no read:

   ```tsx
   export const metadata: Metadata = { title: "Page not found · Ledger" };

   export default function NotFound() {
     return (
       <main>
         <h1>Page not found</h1>
         <EmptySlate title="Nothing at this address" href="/" label="Go to the dashboard">
           It may be mistyped, or what it showed was removed.
         </EmptySlate>
       </main>
     );
   }
   ```

   Then the specs that look for Next's text: `page.getByText("This page could not be found.")` becomes `page.getByRole("heading", { level: 1, name: "Page not found" })`, with the same message argument where there is one: `author-universe.spec.ts:195`, `book-detail.spec.ts:217`, `issue-detail.spec.ts:217`, `series.spec.ts:474`, `shelves.spec.ts:555`, `watch-detail.spec.ts:380` and `:448`. In `series.spec.ts` and `shelves.spec.ts` the comment above the test ends "the page is the app's not-found page".
5. **The status.** In `src/db/comics-queries.ts`, right after `liveRun`:

   ```ts
   /** Whether `/comics/[runId]` has a run to draw: not soft-deleted. A placeholder counts, as its page is drawn (`liveRun` is Add's question). */
   export async function runExists(runId: string): Promise<boolean> {
     const rows = await sql`SELECT 1 FROM runs WHERE id = ${runId} AND deleted_at IS NULL`;
     return rows.length > 0;
   }
   ```

   And `src/app/comics/[runId]/layout.tsx` (new):

   ```tsx
   const LONGEST_WAIT_MS = 1_000;

   export default async function RunLayout({ children, params }: {
     children: React.ReactNode; params: Promise<{ runId: string }>;
   }) {
     if ((await headers()).get("sec-fetch-dest") === "empty" || !(await currentUserId())) return children;
     const { runId } = await params;
     const there = await Promise.race([
       runExists(decodeURIComponent(runId)).catch(() => true),
       new Promise<true>((resolve) => setTimeout(resolve, LONGEST_WAIT_MS, true)),
     ]);
     if (!there) notFound();
     return children;
   }
   ```

   `headers` from `next/headers`, `notFound` from `next/navigation`, `currentUserId` from `@/lib/auth`. Its doc comment says: why a layout (the loading file fixes the status at 200), why `empty` is skipped (a tap paints its skeleton first), and why it gives up after a second or on an error (a cold database still gets the skeleton, and the page's own read says what is wrong). The pages below keep their own `notFound()`: they answer taps.
6. **The architecture note.** `docs/02-architecture.md` § *Performance budget*, at the sentence "The shell adds one more to every screen but sign-in" (~line 262), add before it: a direct load of a run's address, or of a screen under it, asks one more one-row query (`runExists`) before the skeleton, so that a run that doesn't exist answers 404; it waits a second at most and never runs on a tap or a prefetch (task 6.84). `test/query-budget.test.ts` counts the pages' own queries, so its numbers stay. In § *Cold starts* (~line 235), "Every data route paints its skeleton at once" gets "(a direct load of a run can wait up to a second first, task 6.84)".
7. **Shard time.** In `test/e2e/shard-times.json`, `"w390-light|error-pages.spec.ts"` goes from 5000 to the whole spec's measured time in ms (about 20000).
8. **Check.**
   - `node scripts/test-files.mjs` with `test/error-pages.test.tsx test/not-found.test.tsx test/run-layout.test.tsx test/inbox.test.ts test/db-split.test.ts test/query-budget.test.ts test/e2e-shards.test.ts`.
   - `node scripts/test-files.mjs test/e2e/error-pages.spec.ts`, then the six changed specs with `-- -g "not.found|isn't one"`.
   - The status depends on streaming, so run the spec once against a production build as well: `npm run test:e2e:build -- test/e2e/error-pages.spec.ts`.
   - Then `verify.full` and the lane's usual order. ui-verifier walks `/comics/nope`, `/nope` and a real run, and a tap from Runs into a run, at the configured viewports. It can't make a read fail on the development database: the spec is the proof, with its screenshots.
9. **Close-out.** Tick 6.84 in `docs/05-roadmap.md` (~line 9087) and the Done cell of its row in `docs/06-tasklist.md` (~line 751): TASK-389 is Done already.

If `tsc` names a missing file under `.next/` after a file moved or went, run `npm run clean:dev` and delete the ignored `.next/types`.

**Files**

| File | Why |
|---|---|
| `src/app/comics/error.tsx`, `src/app/books/error.tsx`, `src/app/inbox/error.tsx`, `src/app/settings/error.tsx` (new) | The missing error pages |
| `src/app/not-found.tsx` (new) | The app's not-found page |
| `src/app/comics/[runId]/layout.tsx` (new; not in *Files likely touched*) | AC-3's 404 for `/comics/nope` |
| `src/db/comics-queries.ts` (not in *Files likely touched*) | `runExists` |
| `test/error-pages.test.tsx` | AC-2's list |
| `test/not-found.test.tsx`, `test/run-layout.test.tsx` (new) | The page's parts; when the layout asks and when it doesn't |
| `test/inbox.test.ts`, `test/db-split.test.ts` | `runExists` on the TEST database; the pinned export list |
| `test/e2e/error-pages.spec.ts`, `test/e2e/shard-times.json` | AC-1, AC-3, AC-4, AC-5 in a browser; its time |
| `test/e2e/`: `author-universe`, `book-detail`, `issue-detail`, `series`, `shelves`, `watch-detail`, each `.spec.ts` | They look for Next's text |
| `docs/02-architecture.md` | The one extra query |
| At close-out: this file, `docs/05-roadmap.md`, `docs/06-tasklist.md` | Status and ticks |

No frame in `design/mockups.html` changes: neither page is drawn there, and the lanes PR settled that neither needs to be.

**Test strategy**

| AC | Proof |
|---|---|
| AC-1, *Try again* on every `error.tsx` | The existing `it.each` in `test/error-pages.test.tsx` finds the four new files by itself |
| AC-1 and AC-2, the list | `test/error-pages.test.tsx`: "every page has an error page at or above it, but sign-in" (`uncovered(...)` equals `["src/app/login/page.tsx"]`; today it lists 12); "finds the pages by itself" (the list holds `src/app/comics/(dash)/page.tsx` and `src/app/@modal/(.)book/[id]/page.tsx`); "a page with no error page above it is caught" (made-up paths: `src/app/x/page.tsx` beside `src/app/y/error.tsx` is listed, `src/app/y/z/page.tsx` isn't, and `src/app/yy/page.tsx` is, so a name that only starts the same doesn't count) |
| AC-1, the words | The same file, `it.each` over the four: the `h1` and the whole line (*× Couldn't load your comics.* and so on), which also covers Settings, whose read no browser test breaks |
| AC-1, AC-5, the three dashboards | `test/e2e/error-pages.spec.ts`, one test a page, "`/comics` that can't load keeps the navigation, and Try again brings it back": bad value, load, the exact line, `floor`, `hydrated` on the button, good value, click, the `h1` of the table above, the line gone, and one `document` request in all. Find the line as `page.locator("main").getByRole("alert")`: Next's own route announcer is an alert too, outside `main`, and never goes |
| AC-1, AC-3, AC-5, not found | The same spec, "a wrong address and a run that doesn't exist are the app's not-found page": for `/nope`, `/comics/e2e-ep-run/nope` and `/comics/nope`, `page.goto` answers **404**, one `main`, one `h1` *Page not found*, exactly one link in `main`, the navigation visible. `floor` on the last one. Then the link: the comics dashboard's `h1` *Where you are*, and the count of `document` requests is the same after the click as before it. Then `/comics/e2e-ep-run` answers 200. Today it fails on the status of `/comics/nope` and on the heading of all three |
| AC-3, the parts | `test/not-found.test.tsx`: rendered to static markup with `next/link` as it is: one `<main>`, one `<h1>`, one `<a>`, `href="/"` |
| AC-3, the layout | `test/run-layout.test.tsx`, with `next/headers`, `next/navigation` (`notFound` throws), `@/lib/auth` and `@/db/comics-queries` mocked: a missing run on a document load throws not found; with no `sec-fetch-dest` at all it is checked too; with `empty` `runExists` is never called; signed out, never called; an existing run gives the children; a read that fails gives the children; a read that never answers gives the children after 1 s (fake timers); `a%20b` is asked as `a b`. And `runExists` itself in `test/inbox.test.ts` |
| AC-4 | The same spec, "with comics down, Books still opens": at 390, `/comics` failing, the button *Comics, switch medium*, then *Books* in the dialog *Switch medium*, and the `h1` is *Books*; at 1280, `/comics` failing again, the visible `a[href="/books"]`, and the same |
| AC-5, the rest | `floor`'s background check and screenshots, at each of the six sizes in both themes, for the four error pages and the not-found page. Settings' read fails on a `calibre_syncs` row of the spec's own with `ran_at = '200000-01-01'`, a year Postgres holds and JavaScript can't (added at review: the plan first had this page in vitest only) |

**Test-audit findings:** none. The only open one on a file changed here is `P30-issue-this-run` (`docs/review/test-audit.md`), on `issueDetail` in `src/db/comics-queries.ts`, which doesn't change.

**Risks**

- A bad value left behind breaks other specs' dashboards (an `infinity` cover date stops `/comics` for all). Hence the `finally`, the clean-up before each test and after all, and `workers: 1`.
- The layout adds one short read to a direct load of a run, and up to a second when the database is waking. Then the answer is 200 with the skeleton, as today, and a missing run still draws the app's page.
- A spec not listed that looks for Next's text would fail in CI: `git grep "could not be found" -- test src` must print nothing at the end.

**Size check:** 24 files with the three at close-out, over the 8. It stays one task: it is half of a split already, six specs change one or two lines each, five of the new files are about 15 lines, and the not-found page can't land without the specs that look for the old one. No schema.

**Open questions:** none.

**Follow-ups:** none known now.

**For the PR's Judgment calls**

- A run that doesn't exist answers 404 through a small layout that looks the run up, on direct loads only and for a second at most.
- Other things that are gone (a book, a title, a shelf, an issue of a real run) draw the same page but still answer 200, as before; the criteria ask for the status on a run and on a wrong address alone.
- Tapping an item that was removed meanwhile opens the full not-found page, not a sheet.
- The not-found page's words: *Page not found*, *Nothing at this address*, *It may be mistyped, or what it showed was removed.*, *Go to the dashboard*.
- Inbox's failure in the test comes from a date the page can't draw, not from the query.
- On a phone, AC-4's way to Books is the top bar's medium button: the thumb bar is part of the dashboard that failed, and goes with it, as on Watch's error page.
- Settings' failure in the test comes from a Calibre sync dated in a year the page can't draw.
- From an address that matches no route (`/nope`), the link back and the navigation's links load the whole page afresh; from a missing run they don't. Left so: the only way round it is a catch-all route.

## Review log

_Filled by /implement-task. One line per round._

- Plan check R1 (2027-01-01, an agent that didn't write it): CHANGES, one blocking (nothing asserted the page's own background) and five minor (how the error line is found, AC-4 on a phone, Settings proved by vitest only, a sentence in the architecture's cold starts, what "no second document" counts) → all six fixed in the plan; no step, file or test was added or dropped, so it wasn't checked again.
- Build (2027-01-01): tests first, on the old code 7 vitest tests and two files failed, and 5 of the 7 browser tests (the other two are TASK-389's). After the change: tsc clean; 7 vitest files PASS (204 tests); `error-pages.spec.ts` 7 PASS on `next dev` and on a production build; the not-found tests of the six changed specs 7 PASS.
- Verify R1 PASS (tsc, lint, `test:no-e2e`: 297 files, 7,973 tests).
- Schema R1 APPROVE | Spec R1 CHANGES (AC-5: Settings' error page had no browser check) → `/settings` added to the spec (9 PASS); no file under `src/` changed.
- Verify R2 PASS (the same totals) | Spec R2 APPROVE | Audit R1 PASS.
- UI R1 (`next dev`, 390 and 1280px, read-only): every check passed but one observation, that from `/nope` a link reloads the whole document. No criterion asks otherwise (AC-3: one link that opens a dashboard), so no code changed: it is a judgment call. The plan's "without a reload" holds from a missing run, which is where the spec counts it.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2
- First-pass AC FAILs: 1 (AC-5: Settings' error page had no browser check)
- Plan revisions after approval: 1 (Settings' error page in the browser spec)
