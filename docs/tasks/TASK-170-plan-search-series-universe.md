---
id: TASK-170
title: 5.23 The plan sheet finds a book by its series or universe
status: Ready
depends_on: []
size: S
model: sonnet
autonomy: unattended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-170 — 5.23 The plan sheet finds a book by its series or universe

## Goal

Typing a series or a universe into the plan sheet's search lists the books in it you can plan, a series' books in their order, as typing a title or an author does today.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.23 (its **Check** is AC-1, verbatim; the Check is still *proposed*: the owner agrees it by merging or edits it first). Owner intake, 2026-12-01, at the books cutover (TASK-061): *When planning, search author, series, title.* Not a cutover gate.
- Today: `planSearch` (`src/db/queries.ts`, task 2.10c, TASK-155, D-189) matches `b.title` or `a.name` with `ILIKE`, orders title-prefix matches first, then by title, and returns at most 20. It already joins `book_series` and `book_universes` for the row's place line, so the names are in hand.
- What it lists doesn't change (D-189): your books less Read, DNF, Reading and Listening ones, and less those already planned in the target. It reads only your database; the sheet's 2-character minimum stays.
- **For the plan:** the order inside a universe match (the entry says series order for a series; a universe's books have `universe_position` from Calibre's `#superseries`, 1.18b), and whether the 20-row cap holds when a series or universe has more to-read books than that.
- Test pattern: `test/plan-search.test.ts`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) `npm test`: searching *Stormlight* lists the to-read books of *The Stormlight Archive* in position order; *Cosmere* lists the to-read books in that universe; a title and an author still match as before; a Read book is still not listed.
- [ ] AC-2: Given a fixture where a book's title starts with the query and another book's series holds it, when `planSearch` runs, then the title match comes before every series or universe match (expected: title matches first, as the entry says).
- [ ] AC-3: Given a series fixture whose books are at positions 1, 2 and 2.5 and were created out of that order, the series match lists them 1, 2, 2.5.
- [ ] AC-4: A `%` or `_` typed in the query still matches itself, not a pattern, in a series or universe name as in a title.

## Out of scope

- The Library's search (`listBooks`), which 5.24 (TASK-171) changes.
- Searching subseries, shelves or genres.
- Planning a Read book: 5.26 (TASK-173).
- Any change to the sheet's UI or its placeholder copy (*Title or author*); if the owner wants it to name series, that is a follow-up.

## Files likely touched

- `src/db/queries.ts`: `planSearch`'s match and order
- `test/plan-search.test.ts`: AC-1 to AC-4

## Verification

- Automated: `test/plan-search.test.ts` gains AC-1 to AC-4 against `TEST_DATABASE_URL`.
- Manual: on `/books/plan`, *Plan this quarter…*, type a series name → expected: its to-read books in order, each with *Put in Qn*.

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
