---
id: TASK-441
title: 6.83 What the split's tests found is cleared up
status: Ready
depends_on: [TASK-380, TASK-385]
size: M
model: opus
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: none
planned_at_commit:
---

# TASK-441 — 6.83 What the split's tests found is cleared up

## Goal

A rule about books has one home, and no database function is kept only for its tests.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.83 (M21). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The two rules**, as the tests name them today: the match of a title and an author, in `booksNamed` and `bookMatches` (`test/write-rules.test.ts`); and the join for a book's latest read, in `latestRead` and `holdingsFor` (`test/query-fragments.test.ts`). `holdingsFor` is the Calibre sync's.
- **The first question for the plan:** one copy of each pair runs through Drizzle and the other through postgres.js. Can they share a piece of SQL text? If not, a test runs both over the same books, as the Check allows.
- **The five functions**, checked on `main` at `43e31874`, are called by tests alone: `planSuggestions`, `saveAlbumTracks`, `saveArtist`, `saveTitle`, `watchViewList`. The app calls a sibling of most of them inside its own transaction. The open music tasks may come to call `saveAlbumTracks`: read them before it goes.
- `removeIssueFromRun` stays (D-281 (1)); its comment should give that answer.
- The list is `KEPT` in `test/write-rules.test.ts`. By then 6.79 and 6.80 have split both files, so the names are looked up afresh.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: `test/query-fragments.test.ts` and `test/write-rules.test.ts` find each
of the two rules in one declaration, or a test runs both copies over the same
books and gets the same answers; the list of functions nothing calls holds only
names whose comment gives the task or the owner's answer that keeps them; and
no test's expected answer changes.
- [ ] AC-2: Given a title differing only in case, two authors with one title, and a removed book, the check before an add and the add itself agree on every one.
- [ ] AC-3: Given a book with an undated read, two reads on one day and a reread, the Library and the Calibre sync name the same latest read.
- [ ] AC-4: Each test that called a function now gone calls what the app runs, with its expected values untouched; the PR lists old call and new call.
- [ ] AC-5: The number of tests doesn't drop, bar a test that only proved a function now gone, each named in the PR.

## Out of scope

- Any change to what a rule answers.
- Functions outside `src/db`.

## Files likely touched

- the modules under `src/db` that hold these functions after 6.79 and 6.80
- `src/db/calibre-sync.ts`, `src/db/music-catalog.ts`, `src/db/watch-catalog.ts`, `src/db/watch-queries.ts`
- `test/write-rules.test.ts`, `test/query-fragments.test.ts` and the tests that call the five

## Verification

- Automated: `test/write-rules.test.ts`, `test/query-fragments.test.ts`, and the suites that call the five.
- Manual: none beyond reading the PR's list of moved calls.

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
