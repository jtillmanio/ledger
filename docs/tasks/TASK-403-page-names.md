---
id: TASK-403
title: 6.93 Every page names itself in the browser tab (1 of 2) — the pages' own names
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: unattended
ui: true
lane: shell
merge: 3
plan_status: none
planned_at_commit:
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

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim ; this part proves the clauses on pages that aren't one item's, TASK-404 the rest):
(proposed; the owner agrees it by merging or edits it first)
a test fails when a page has no title of its own or shares one with another
page; in the browser (0.11), *Top books*, *Coming out*, *Collection*, the
Library, Status, Plan and both dashboards each show their own name before
*Ledger* in the tab, and a run, a series, a universe, an author and a shelf
show the item's own name.
- [ ] AC-2: Each page listed in Context has a title ending in *· Ledger*, and no two pages' fixed titles are the same.
- [ ] AC-3: The test walks `src/app/**/page.tsx`: a page with neither `metadata` nor `generateMetadata` fails it by name, except for a page that only redirects, and `src/app/comics/[runId]/page.tsx` until TASK-404.
- [ ] AC-4: No page asks the database anything more than it does now.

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
