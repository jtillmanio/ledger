---
id: TASK-170
title: 5.23 The plan sheet finds a book by its series or universe
status: Done
depends_on: []
size: S
model: sonnet
autonomy: unattended
ui: false
plan_status: approved
planned_at_commit: f97b8f92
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

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) `npm test`: searching *Stormlight* lists the to-read books of *The Stormlight Archive* in position order; *Cosmere* lists the to-read books in that universe; a title and an author still match as before; a Read book is still not listed.
- [x] AC-2: Given a fixture where a book's title starts with the query and another book's series holds it, when `planSearch` runs, then the title match comes before every series or universe match (expected: title matches first, as the entry says).
- [x] AC-3: Given a series fixture whose books are at positions 1, 2 and 2.5 and were created out of that order, the series match lists them 1, 2, 2.5.
- [x] AC-4: A `%` or `_` typed in the query still matches itself, not a pattern, in a series or universe name as in a title.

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

- The sheet's search label (*Title or author*) and the `PlanBody` doc comment in `src/components/PlanSheet.tsx` don't name series or universes: a new item with a proposed Check, for the owner to agree or strike (sized S; the plan said XS, a size the roadmap doesn't use) → `docs/05-roadmap.md` § 5.31 (new) (approved at plan)
- Candidate decision, amending D-189: the plan sheet's search also matches series and universe names, so it lists more than the Library search does; the order and the 20-row cap as built (spec-reviewer noted D-189's wording) → `docs/OWNER-CHECKLIST.md` § Approvals from follow-ups
- The Library's search (`listBooks`) still matches title and author only → not tracked: the owner's intake asked about planning only
- No test orders two matching universes, or a universe's unplaced books across two series and none (test-auditor's optional note) → not tracked: no acceptance criterion covers it, and the series-name order it also noted is fixed in this PR

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

Drafted in an earlier `/implement-task TASK-170` session (2026-12-03) at 8a51f9de; approved by the owner in the next session ("use saved plan"). Checked against f97b8f92: none of its files changed in between.

**Steps**

1. Tests first in `test/plan-search.test.ts`: `series()` and `universe()` fixture helpers and four tests, each failing before the change.
   - AC-1: *Stormlight* lists the series' to-read books in position order, a Read one left out; *Cosmere* lists the universe's to-read books. The existing title and author tests stay unchanged.
   - AC-2: a book whose title starts with the query comes before a book that matches only through its series name.
   - AC-3: books at positions 2.5, 1 and 2, inserted in that order, come back 1, 2, 2.5.
   - AC-4: `%` and `_` in the query match only themselves in a series or universe name.
2. `planSearch` (`src/db/queries.ts`): add `bs.name ILIKE` and `u.name ILIKE` to the match, with the same escaped `like` (both tables are already joined). Order in four tiers:
   - 0: title starts with the query.
   - 1: title or author holds it, by title, as today.
   - 2: series name holds it, by series name, then `series_position` (missing last), then title.
   - 3: universe name holds it, by universe name, then `universe_position` (missing last), then series name, series position and title.
   Update the doc comment.
3. Update the "title or author" doc comment in `src/app/api/plan/search/route.ts` (not in "Files likely touched").

**The task's two "For the plan" questions**

- Order inside a universe match: `universe_position` (Calibre's `#superseries` index); a book without one goes after, in series order.
- The 20-row cap stays: the first 20 are the next 20 in order, and typing more narrows the list. Raising it would change the route's payload and the sheet, which are out of scope.

**Test strategy:** AC-1 to AC-4 in `test/plan-search.test.ts` against `TEST_DATABASE_URL`; the manual step on `/books/plan` is in Verification.

**Risks**

- A book whose title holds the series name (*Mistborn: The Final Empire*) sorts with the title matches, not in series order: the entry's "title matches still come first".
- With 1,361 books, two more `ILIKE` tests on existing joins cost nothing that matters.

**Size:** 3 files, no schema change, no UI change. CI still runs every area, since the change touches `src/db/`.

## Review log

_Filled by /implement-task. One line per round._

Verify R1 PASS | CI R1 PASS (113c858e, every area) | Schema R1 APPROVE | Spec R1 APPROVE | Audit R1 PASS (note: the series-name order was unpinned → fixed) | Verify R2 PASS | UI n/a (no UI file changed) | Claude PR review: no issues | Spec R2 (close-out follow-ups, b3922508) APPROVE | CI R2 FAIL (a8d1a6cc, tests: owner-checklist.test.ts, the queued box had no *after the switch:*) → fixed | Verify R3 PASS | CI R3 PASS (cbb2caa5, every area) | Drift merge as-is | Accepted by the owner in advance (run the accepted flow when complete); the manual /books/plan step was not run by Claude

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
