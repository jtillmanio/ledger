---
id: TASK-325
title: 5.57b A year alone, and an edition's own date (2 of 2) — an ISBN's edition keeps its date
status: Ready
depends_on: [TASK-293, TASK-324]
size: M
model: opus
autonomy: attended
ui: false
lane: books
merge: 4
plan_status: none
planned_at_commit:
---

# TASK-325 — 5.57b A year alone, and an edition's own date (2 of 2) — an ISBN's edition keeps its date

## Goal

A book you added by its ISBN keeps that edition's release date, and the weekly check never swaps it for the hardback's.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.57b (M17; from TASK-293, PR #536). Feature F-37. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 2.** Its merge ticks 5.57b.
- **Stop and ask at plan time: how the Ledger knows the date is an edition's.** Nothing stored says so: `releases` has the date and its `source`, `hardcover` or `hand`. The choices, each the owner's call since each changes the schema or a stored value's meaning:
  1. Hardcover's edition id on `releases`, so the check can ask for that edition and still follow its moves (proposed).
  2. A third `source` value that says *an edition's*, which the check then leaves alone; the date never updates.
  - Storing the ISBN is ruled out: D-249 (3), *no ISBN is stored*.
- **Where the edition's date comes from:** the ISBN search (`EDITIONS_QUERY` in `src/lib/hardcover.ts`), which gives the edition's date before the book's. The add sends `releaseDate` and `releaseSource`, so whatever marks the edition travels with them.
- **The check** is `refreshReleases` (`src/db/backfill.ts`), one answer per book, cached as `release:<id>`. An edition needs its own key and its own query.
- **Also reads the cached book date:** `wantedReleases`' `hardcover_date`, which offers *Use Hardcover's date*.
- A new column is added to the export by its table already; the migration is additive. Books added before this keep the book's date.
- Decisions: D-252, D-249 (3), D-91. Rules: `.claude/rules/schema.md`. Hard rules 5 and 7.
- *From TASK-350 (6.61, PR #621; TD-26 in `docs/review/tech-debt.md`):* while `src/lib/hardcover.ts` is open, correct the comment at its top that describes finished work as still to come, and remove `seriesByBook` and `seriesOfBooks`, which only tests use; the series tests call what the backfill calls.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the edition):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a book dated 2027-01-01 by Hardcover is listed under *2027*, after
every month of 2027, and not under *Out now* on 2027-02-01; the same date
typed is under *January 2027*; a book added by an ISBN whose edition is dated
2027-05-04, its book 2026-11-03, keeps 2027-05-04 with no move after a check.
- [ ] AC-2: Given a book added by title, the weekly check still follows the book's date and records its move.
- [ ] AC-3: Given an ISBN whose edition has no date, the add takes the book's date and the check follows the book.
- [ ] AC-4: Given an edition-dated book whose date you then type over, it is a typed date from then on, and no check writes it.
- [ ] AC-5: Given an edition-dated add undone and made again, the second add's row has the same date and mark.
- [ ] AC-6: Given a Hardcover answer with no such edition, the date stays and the report counts the book as not checked.

## Out of scope

- Choosing an edition from a list.
- Storing an ISBN.

## Files likely touched

- `src/db/schema.ts` and a migration in `drizzle/`, as the owner picks
- `src/lib/hardcover.ts`: the edition's identity and its query
- `src/db/backfill.ts`: `refreshReleases`
- `src/lib/book-add.ts`, `src/lib/book-items.ts`: `parseReleaseDay` and the add's shape
- `src/db/book-release-writes.ts`, and `src/db/book-add-writes.ts` with `src/db/book-add-undo.ts` for the add's release: the release write and its undo
- `test/release-check.test.ts`, `test/hardcover-search.test.ts`, `test/releases.test.ts`

## Verification

- Automated: `test/release-check.test.ts` (the Check's edition, the book's own move), `test/releases.test.ts` (the add, its undo). No test asks Hardcover: fixtures only.
- Manual: in `npm run dev`, add a book to Coming out by a paperback's ISBN, then press *Check dates* → expected: the paperback's date stays.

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
