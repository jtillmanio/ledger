---
id: TASK-326
title: 5.59b Like your favourites, spread across your favourites
status: Review
depends_on: [TASK-297]
size: S
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 27be8467
---

# TASK-326 — 5.59b Like your favourites, spread across your favourites

## Goal

*Like your favourites* names several of your favourites instead of ten books that are all like one.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.59b (M17; from TASK-297, PR #521). Feature F-65. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The rule** is in `plan_suggestions` (`etl/views.sql`): `like_fav` keeps one favourite per book, the best, and `fav` takes the first ten by `ord`.
- **One favourite per book isn't enough.** A book like both A and B is given to A before the turns are taken, so B's turn can come up empty although it has a match. The turns need each book's every favourite; a book is still listed once.
- **The order:** two books for each favourite in turn (best rank, then latest year), then today's order fills what is left of the ten. That is how the Check reaches ten with two favourites: 2 A, 2 B, then A again, since A ranks first.
- **Only the pool changes, not the stages:** a book already in an earlier group isn't taken, and one past the ten falls to a later group (`early`, `fav`, `mid`, `late`).
- `direct_genre` is shaped for speed (its comment says why). Pairs multiply the rows: check `test/view-plans.test.ts`, and time it on the seed against today's.
- *Recommended* and *Draft my quarter* read the same function: the plan confirms their order is untouched but for the reason's words.
- Decisions: D-253, D-101, D-122, D-104. Rules: `.claude/rules/schema.md`. Hard rule 2. No migration: the function is replaced when the views are.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`, target 2027-Q1: with favourites A (#1 in 2026) and B (#3 in
2025) and twelve To read books sharing A's genre and three sharing B's,
*Like your favourites* lists two books naming A, then two naming B, then
the rest naming A, ten in all; a book past the ten is in a later group, as
today.
- [x] AC-2: Given six favourites with three matching books each, the ten rows name the best five, two books each.
- [x] AC-3: Given a book like both A and B, it is listed once, and B still gets two rows when it has two other matches.
- [x] AC-4: Given one favourite with twelve matches, ten rows name it, as today.
- [x] AC-5: Given two favourites of the same rank and year, the order is the same on every call.
- [x] AC-6: Given a book matching a favourite by its author and another by its genre, both ways count as a match.

## Out of scope

- What counts as a favourite, or as being like one (5.59).
- The other groups and their caps.

## Files likely touched

- `etl/views.sql`: `plan_suggestions`
- `test/plan-suggestions.test.ts`, `test/view-plans.test.ts`

## Verification

- Automated: `test/plan-suggestions.test.ts` (the Check's fixture and AC-2 to AC-6), `test/plan-recommended.test.ts` and `test/plan-draft.test.ts` still pass.
- Manual: in `npm run dev`, open the planning sheet by reason → expected: *Like your favourites* names more than one favourite.

## Follow-ups

- `docs/03-data-model.md`'s `plan_suggestions` row said nine groups; 5.59 made them thirteen, and this task spreads one → docs/03-data-model.md § 3. Views (approved at plan)
- *Draft my quarter* takes the books after *Recommended*'s in the sheet's order, so the new ten can change what it picks there → not tracked: what the Check asks for; said in PR #546
- The local test databases can fill with files Postgres left behind (1.09 million in `ledger_test_2`), which slows every `TRUNCATE` to over 5 seconds and times tests out → not tracked: this machine's state, not the repo's; reported to the owner

## Plan

_Approved in advance by the owner in the /implement-task command (2026-12-23: "approve plan with recommendations")._

**Steps**

1. `test/plan-suggestions.test.ts`: a new block, *5.59b*, with the Check's fixture and AC-2 to AC-6; the cases that need the turns fail first.
2. `etl/views.sql`, `plan_sheet` (`plan_suggestions` is its thirteen groups):
   - `favourite` keeps one row a book, its best read (lowest rank, then latest year), so a book ranked in two years takes one turn. The reason named doesn't change by it.
   - `like_pair` (new): every To read book with every favourite it is like, once a pair however many ways it matches. `like_fav` is the best of each book's, as today.
   - `fav`: the turns, worked out over the books no earlier group took and no series order holds. A recursive step per favourite (best rank, then latest year, title, id) takes its first two books not taken yet, by title; then today's order fills what is left of the ten. A book taken in a turn names that turn's favourite, a filled one its best.
3. The comments that describe the group: `plan_sheet`'s header, `cand`'s and `picked`'s notes.
4. Time `plan_suggestions` on the seed in the TEST database, before and after.

**Files**: `etl/views.sql`; `test/plan-suggestions.test.ts`. `test/view-plans.test.ts` ("Files likely touched") has no plan_sheet case and gains none: it pins run views' shapes, and this is measured on the seed instead.

**Test strategy**: all in `test/plan-suggestions.test.ts`, *5.59b: Like your favourites, spread*: one test an AC, named for it, and one for a favourite ranked in two years. `test/plan-recommended.test.ts`, `test/plan-draft.test.ts`, `test/plan-filters.test.ts` and `etl/test_views.sql` pass unedited: *Recommended* ranks groups 1 to 6 only.

**Risks**: cost, since pairs multiply the rows. Each favourite's list is cut to ten before the turns: with fewer than ten taken, its next book is always among its first ten.

**Size check**: 2 files, no schema change, no migration.

**Follow-ups**: `docs/03-data-model.md`'s `plan_suggestions` row still says nine groups (5.59 made them thirteen): corrected at close-out (approved at plan).

## Review log

Verify R1 stopped (15 five-second timeouts: the worktree's test database was bloated, not the change) → database recreated | Verify R2 PASS | Spec R1 APPROVE | Schema R1 APPROVE (asked for a test of a turn cut at the tenth: added) | Audit R1 PASS | Drift R1 merge as-is | Close-out check R1 CHANGES (the data-model row put a catch-up last) → fixed | Verify R3 PASS | CI R1 PASS (full e2e, 10 shards; e2e-growth label) | Claude PR review: no issues

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
