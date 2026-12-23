---
id: TASK-326
title: 5.59b Like your favourites, spread across your favourites
status: Ready
depends_on: [TASK-297]
size: S
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`, target 2027-Q1: with favourites A (#1 in 2026) and B (#3 in
2025) and twelve To read books sharing A's genre and three sharing B's,
*Like your favourites* lists two books naming A, then two naming B, then
the rest naming A, ten in all; a book past the ten is in a later group, as
today.
- [ ] AC-2: Given six favourites with three matching books each, the ten rows name the best five, two books each.
- [ ] AC-3: Given a book like both A and B, it is listed once, and B still gets two rows when it has two other matches.
- [ ] AC-4: Given one favourite with twelve matches, ten rows name it, as today.
- [ ] AC-5: Given two favourites of the same rank and year, the order is the same on every call.
- [ ] AC-6: Given a book matching a favourite by its author and another by its genre, both ways count as a match.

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
