---
id: TASK-389
title: 6.84 A page that can't load, or isn't there, says so and can be tried again (1 of 2) — *Try again* asks again
status: Done
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
lane: shell
merge: 3
plan_status: checked
planned_at_commit: 51ac399a
---

# TASK-389 — 6.84 A page that can't load, or isn't there, says so and can be tried again (1 of 2) — *Try again* asks again

## Goal

When a page couldn't read its data, pressing *Try again* asks for it again, and the page comes back as soon as the data can be read.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.84 (M21; screen audit, batch A). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 2** (`workflow.splitPolicy: split`: 27 files change here, by one word each). TASK-390 adds the pages that are missing and ticks 6.84.
- **The finding:** SA-92, `docs/review/screen-audit.md` § *Every screen*. Checked on `main` at `ef0dad9f`: all 27 `error.tsx` files under `src/app` take `reset`, none takes `retry`.
- **Next's guide:** `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md` § *retry* and § *reset*. `retry` has been stable since 16.3; check the installed version first.
- **Five test files hand these pages a `reset`** and change with them: `test/calibre-page.test.tsx`, `test/collection-page.test.tsx`, `test/e2e/calibre-page.spec.ts`, `test/e2e/parked-review.spec.ts`, `test/e2e/progress.spec.ts`. Grep for others.
- Two of the 27 are sheets' (`src/app/@modal/`): there *Try again* has to bring the sheet back, not the page behind it.
- `retry` needs the connection as well as the database. With no connection it fails the same way and the page stays (SA-96 is roadmap 6.107).
- TASK-231 and TASK-311 (Ready) each add an `error.tsx`: whichever lands later uses `retry`.
- Rules: `.claude/rules/ui.md`; UX floor `docs/04-design.md` § 10.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the first half of its `npm test` sentence, TASK-390 the rest):
(proposed; the owner agrees it by merging or edits it first)
`npm test` presses *Try again* on every `error.tsx` under `src/app` and fails
for one that doesn't call `retry`; it also fails for a page with no error page
at or above it. In the browser (0.11) at 360 and 1280px, light and dark: with a
read made to fail, `/comics`, `/books` and `/inbox` each keep the navigation and
show *Couldn't load …* and *Try again*, which brings the page back once the read
works; a wrong address, and a run that doesn't exist, show the app's own page
with one link back; axe passes.
- [x] AC-2: `npm test` finds every `error.tsx` under `src/app` by itself, presses its *Try again* and sees `retry` called once and `reset` never. A new `error.tsx` that calls `reset` fails it, naming the file.
- [x] AC-3: Given `/parked` whose read failed, when the read works again and *Try again* is pressed, then the list is drawn without a browser reload (seen in a browser, on a build or in `npm run dev`).
- [x] AC-4: The words, the grey `×` and the button's look are unchanged on all 27 pages, and the button still meets the UX floor (`docs/04-design.md` § 10): a real button, 24px or taller, focus ring visible.

## Out of scope

- New error or not-found pages (TASK-390).
- Where focus goes once the page is back (roadmap 6.106).
- Sheets whose code can't be fetched (roadmap 6.107).
- One shared error component for all 27, unless the plan shows it is the smaller change.

## Files likely touched

- every `error.tsx` under `src/app` (27)
- a vitest file that finds and presses them (new, or in `test/loading-states.test.tsx`)
- the five test files named in Context

## Verification

- Automated: the vitest test over every `error.tsx`; the five changed test files.
- Manual: in `npm run dev`, make Parked's read throw, open it, take the change out and press *Try again* → expected: the list.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- TASK-390 copies from here: a new `error.tsx` takes `retry`, the unit test finds it by itself, the list of pages with no error page goes in that test, the browser spec shows how to make a read fail, and a new spec needs a line in `shard-times.json` → `docs/tasks/TASK-390-missing-error-and-not-found-pages.md` § Context
- TASK-311 adds an `error.tsx`: it takes `retry`, and `test/error-pages.test.tsx` fails it otherwise → `docs/tasks/TASK-311-to-read-someday-screen.md` § Context
- SA-92 also saw focus left on nothing after *Try again* on a page, and 6.106 finished without it: an open question for that task's plan → `docs/tasks/TASK-412-shared-small-faults.md` § Context
- The 5,000 ms recorded for `error-pages.spec.ts` in `shard-times.json` is an estimate → not tracked: the next `e2e:plan` run replaces it with the measured time
- The UI walk saw the navigation on `/parked` show Comics on a direct load and Books after a book's sheet was opened and closed with Back → not tracked: by design (6.30, the comment in `src/components/nav/ShellFrame.tsx`)

## Plan

**In short:** every `error.tsx` takes Next's `retry` where it takes `reset` today, one vitest file finds and presses them all, and one browser spec makes a real read fail and sees *Try again* bring back a page and a sheet. Merge level 3 (`src/app/**`, `test/**`, `docs/tasks/**`).

**Checked while planning (2027-01-01, `51ac399a`)**

- There are now **28** `error.tsx` files, not 27: `src/app/music/error.tsx` came with TASK-231 (#663) and calls `reset` too. **Three** are sheets', not two: book, issue and title under `src/app/@modal/`. Read "27" in the criteria as every one of the 28.
- Next is 16.5.3, where `retry` is stable. Its guide is at `node_modules/next/dist/docs/app/api-reference/file-conventions/error.md` (the path in Context is an older one). `retry` is `router.refresh()` and `reset()` in one transition (`node_modules/next/dist/client/components/error-boundary.js`), so the old line stays drawn until the new answer is in.
- Tried with throwaway tests, on `next dev` and on a production build, in `w390-light`: with `reset` both the page and the sheet stay on their line; with `retry` a press sends one request, leaves the line while the read still fails, and brings back `/parked`, and the book sheet over it, once the read works. No page reload.
- `tsc` and `next build` check `test/**` as well, and the props are typed, so **every test that hands an error page a `reset` has to change in the same commit**: 25 files, not the five in Context. They are listed below.

**Steps**

1. **The unit test first**: `test/error-pages.test.tsx` (new, `// @vitest-environment happy-dom`, no database; don't write `testSql`, `requireTestUrl` or `TEST_DATABASE_URL` in it, or it runs in the slow project).
   - Find the files: `readdirSync("src/app", { recursive: true, encoding: "utf8" })`; first make each entry `src/app/` + its path with `\` as `/`, then keep those ending `/error.tsx`, sorted. In that order: the entries come back without `src/app/`, so a page at the root would be just `error.tsx` and be missed without a word.
   - A helper, `press(Page)`, draws the component with `createRoot` inside `act` (as `test/collection-page.test.tsx` does, with `IS_REACT_ACT_ENVIRONMENT`), handing it `error`, `retry` and `reset` as two `vi.fn()`s; it finds the button named *Try again*, clicks it, unmounts, and returns the markup and how often each was called. Import each page with ``import(`../${file without .tsx}`)``, as `test/loading-states.test.tsx` does. No mock of `next/navigation` or `next/link` is needed.
   - The tests are in the table below. Run it: the per-file test fails for all 28 with `reset` called and `retry` not.
2. **The browser spec**: `test/e2e/error-pages.spec.ts` (new, first line `// @area: shared`, because TASK-390 adds `/comics`, `/books` and `/inbox` to it). Both tests are tagged `{ tag: "@at-w390-light" }`.
   - *Fixture*, all the spec's own, made in `beforeEach` after a clean-up and deleted in `afterAll` (`DELETE FROM books WHERE id = 'e2e-ep-book'`; its other rows go with it): a `books` row (`e2e-ep-book`, *E2E Ep Parked*, `page_count` 300, no `word_count`); a `book_status` row (`E2E_USER`, `parked`, a `parked_on` day); a `read_events` row (`text`, started 2025-01-01 and finished 2025-01-09, both `exact`). Use `testSql` from `../db`, opened and ended per call, as `test/e2e/parked-review.spec.ts` does.
   - *How a read is made to fail*: by a value in the spec's own row that Postgres can't work with. No table, view or function is touched, so no other spec can notice.
     - `/parked`: `page_count = 2147483647`. `bookWords()` (`src/db/query-parts.ts`) multiplies it by the words per page: *integer out of range*. Back to 300 and the read works.
     - The book sheet: `finished_on = 'infinity'` on the `read_events` row. `bookFacts` (`src/db/book-detail-queries.ts`) subtracts the start from it: *cannot subtract infinite dates*. `/parked` doesn't read `read_events`, so the page behind stays good. Back to 2025-01-09 and it works.
   - Run it: both tests fail on today's code, the first waiting for the request, the second waiting for the sheet's book.
3. **The 28 pages.** In each `error.tsx`, `reset` becomes `retry` in the parameter, its type and `onClick`; nothing else changes. `src/app/settings/calibre/error.tsx` keeps its `onClick={() => retry()}` and its `digest` type, and its comment's last words become "*Try again* asks Next for the segment again". No shared component: it would touch the same 28 files and change more in each (TD-33 keeps that idea).
4. **The 25 test files** that hand a page a `reset`: `retry` in its place, the `vi.fn()` and the `expect` on it renamed, and "calls reset" in titles and header comments becomes "calls retry". No other assertion changes. `tsc` finds them all but `test/issue-detail.test.tsx`, which imports its two pages through a variable and would pass unchanged: work from the list, not from `tsc` alone. `reset` in these specs is also the name of a database clean-up (`parked-review`, `started-series`, `top-books`): leave those.
5. **Check.**
   - `git grep -nw reset -- "src/app/**/error.tsx"` prints nothing.
   - `git diff origin/main -- "src/app/**/error.tsx"`: the only changed lines are the signature and the button's `onClick`, in 28 files, and Calibre's comment (AC-4).
   - `node scripts/test-files.mjs` with the 12 vitest files, then `node scripts/test-files.mjs test/e2e/error-pages.spec.ts`, then the 14 changed specs with `-- -g "error state|franchise pages meet the floor"` (the franchise error pages are checked inside that one long test).
   - Then `verify.full`, and the rest of the lane's usual order. ui-verifier can't make a read fail on the development database: it walks `/parked` and a book's sheet from there, loaded, at 390 and 1280px, to see that nothing moved; the spec is the proof of the press.
6. **Close-out.** Don't tick roadmap 6.84 or its task list row: TASK-390 finishes it. Write the follow-ups below.

**Files**

| File | Why |
|---|---|
| `src/app/@modal/(.)book/[id]/error.tsx`, `src/app/@modal/(.)comics/[runId]/issue/[issueId]/error.tsx`, `src/app/@modal/(.)watch/title/[id]/error.tsx` | The three sheets' |
| `src/app/book/[id]/error.tsx`, `src/app/comics/[runId]/issue/[issueId]/error.tsx`, `src/app/music/error.tsx`, `src/app/parked/error.tsx`, `src/app/progress/error.tsx`, `src/app/settings/calibre/error.tsx` | `retry` |
| `src/app/books/`: `authors/[id]`, `collection`, `plan`, `releases`, `series`, `series/[id]`, `shelves`, `shelves/[id]`, `started`, `top`, `universes`, `universes/[id]`, each `error.tsx` (12) | `retry` |
| `src/app/watch/`: `error.tsx` itself, and `franchise/[id]`, `franchises`, `person/[id]`, `shelves`, `shelves/[id]`, `title/[id]`, each `error.tsx` (7) | `retry` |
| `test/error-pages.test.tsx` (new) | Finds and presses them all |
| `test/e2e/error-pages.spec.ts` (new; not in *Files likely touched*) | AC-3 in a browser, and the sheet |
| `test/e2e/shard-times.json` (added while building) | The new spec's time: with none it is priced in every project, and the plan's balance test fails |
| `test/`: `book-detail.test.tsx`, `calibre-page.test.tsx`, `collection-page.test.tsx`, `issue-detail.test.tsx`, `person.test.ts`, `releases.test.ts`, `series-books.test.tsx`, `series-list.test.tsx`, `shelves-page.test.tsx`, `top-books.test.tsx`, `universes-list.test.tsx` (11) | Hand the pages a `retry` |
| `test/e2e/`: `author-universe`, `calibre-page`, `franchise` (twice), `parked-review`, `plan-rail`, `progress`, `series` (twice), `started-series`, `top-books`, `universes`, `watch-dashboard`, `watch-detail` (twice), `watch-list`, `watch-status`, each `.spec.ts` (14) | The same |
| At close-out: this file, `docs/tasks/TASK-390-…md`, `docs/tasks/TASK-311-…md`, `docs/tasks/TASK-412-…md` | Status, follow-ups |

No frame in `design/mockups.html` changes: no word or look does.

**Test strategy**

| AC | Proof |
|---|---|
| AC-1 (the first half of its `npm test` sentence; the rest is TASK-390's) | The tests of AC-2 |
| AC-2 | `test/error-pages.test.tsx`: "finds the error pages by itself" (the list holds `src/app/parked/error.tsx` and `src/app/@modal/(.)book/[id]/error.tsx`, so an empty or half-read list can't pass); `it.each` "%s: Try again asks for the page again" (`retry` once, `reset` never; the file's path is the test's name); "a page that calls reset is caught" (a small component in the test whose button calls `reset`: `press` answers `retry` 0, `reset` 1) |
| AC-3 | `test/e2e/error-pages.spec.ts` "Try again asks again, and the page comes back once its read works": with the read failing, `/parked` shows *× Couldn't load what you've parked.* and the navigation; a press with Enter sends a request (wait for the response to `/parked` whose request has the `rsc` header) and the line is still there; the read works again, a click, and the book's link is drawn and the alert gone. Count `document` requests: one, the first load. Wait for `hydrated` on the button before the first press |
| AC-3, the sheet (Context) | The same spec, "in a sheet, Try again brings the sheet back over its page": `/parked` loaded and `hydrated`, the sheet's read made to fail, the book's link pressed, *× Couldn't load this book.* in the dialog; the read works again, a click, and the dialog's heading is the title, its alert gone, the address `/book/e2e-ep-book`, and *Parked* still the `main h1` behind it |
| AC-4, the words and the look | The per-file test also asserts: one `role="alert"` whose text starts with `×` in an `aria-hidden` span and then *Couldn't*; exactly one button, `type="button"`, with the classes `btn` and `sec` (Collection's has `cp-retry` too, so don't match the whole attribute), *Try again*. The pages' own tests keep their wording assertions unchanged, and the diff check in step 5 covers the pages without one |
| AC-4, the floor | In the first browser test: the button is 24px or taller, and reached by keyboard (focus it, Shift+Tab, Tab) it is focused with an `outline-style` of `solid` and a width of `2px` (`computedStyle` in `helpers.ts` takes CSS names). The 14 specs keep their size, axe and contrast checks |

Calibre's alert holds its button as well, so match the line's start, not the whole text. The apostrophe is `'` on 27 pages and `’` on Calibre, which says *Couldn’t read the sync log.*

**Test-audit findings:** none. No `error.tsx` is named in `docs/review/test-audit.md` or `docs/review/test-audit-breaks.md`, and no function there changes.

**Risks**

- A browser test that stops halfway leaves its book with the bad value, and a left-over `infinity` would break other screens that count reads (*Top books*). So each test puts the good value back in a `finally`, and `beforeEach` and `afterAll` delete the book. The suite runs one file at a time (`workers: 1`), so no spec runs beside it.
- Browser time: two short tests, run once each (about 3 s and 2 s when tried), far under the 1 minute a PR may add.
- Where focus goes when the page is back stays out, as *Out of scope* says. It names roadmap 6.106, which has since finished without it, so it goes on as a follow-up below. Don't fix it here, and don't assert focus after the press.

**Size check:** 55 files, over the 8. It stays one task: it is already half of a split, each change is a word, and the typed props mean the pages and their tests can't be changed apart. No schema.

**Open questions:** none.

**Follow-ups, written at close-out**

- TASK-390 copies from here: start a new `error.tsx` from `src/app/progress/error.tsx` with `retry`; `test/error-pages.test.tsx` finds it by itself, and the list of pages with no error page goes in that file; `test/e2e/error-pages.spec.ts` shows how to make a read fail through the spec's own row → `docs/tasks/TASK-390-missing-error-and-not-found-pages.md` § Context
- TASK-311 adds an `error.tsx`: it takes `retry`, and `test/error-pages.test.tsx` fails it otherwise → `docs/tasks/TASK-311-to-read-someday-screen.md` § Context
- SA-92 also saw focus left on nothing after *Try again* on a page, and 6.106 finished without it. Written as an open question for that task's plan: does the page's heading take focus when the page comes back after a press with the keyboard? → `docs/tasks/TASK-412-shared-small-faults.md` § Context

**For the PR's Judgment calls:** 28 pages changed and not 27, since Music came later; 20 more test files than the task named, because the build type-checks them; the browser proof makes a real read fail instead of drawing the line by hand.

## Review log

_Filled by /implement-task. One line per round._

- Plan check R1 (2027-01-01, an agent that didn't write it): CHANGES, one blocking (the file search missed a root `error.tsx`) and four minor (Collection's extra class, focus after the press, what `tsc` misses, a left-over bad row) → all five fixed in the plan; no step, file or test was added or dropped, so it wasn't checked again.
- Build (2027-01-01): unit test first, 28 of 28 failed with `reset` called; both browser tests failed on the old code. After the change: 12 vitest files 277 tests PASS; `error-pages.spec.ts` 2 PASS; the error-state tests of the 14 changed specs 15 PASS.
- Verify R1 FAIL(1: `test/e2e-shards.test.ts`, balance 3.4% with the new spec priced at the default) → its time recorded in `shard-times.json`, the test PASS.
- Verify R2 PASS (295 files, 7951 tests) | Audit R1 PASS | Spec R1 APPROVE | UI R1 PASS (`/parked` and a book's sheet, loaded, at 390 and 1280px).

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (`shard-times.json`)
