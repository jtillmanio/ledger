---
id: TASK-404
title: 6.93 Every page names itself in the browser tab (2 of 2) — a run's, a series', a universe's, an author's and a shelf's name
status: Ready
depends_on: [TASK-403]
size: M
model: sonnet
autonomy: attended
ui: true
lane: shell
merge: 3
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim ; this part proves the clause on one item's page, TASK-403 the rest):
(proposed; the owner agrees it by merging or edits it first)
a test fails when a page has no title of its own or shares one with another
page; in the browser (0.11), *Top books*, *Coming out*, *Collection*, the
Library, Status, Plan and both dashboards each show their own name before
*Ledger* in the tab, and a run, a series, a universe, an author and a shelf
show the item's own name.
- [ ] AC-2: Each of the seven pages shows *<the item's name> · Ledger* on a direct load, and an unknown id gives the not-found page.
- [ ] AC-3: The page's title and body come from one read of the item, and no page's budget in `test/query-budget.test.ts` goes up.
- [ ] AC-4: After renaming a shelf and reloading, the tab has the new name.
- [ ] AC-5: `test/page-titles.test.ts` has no exception left for `comics/[runId]`.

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

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
