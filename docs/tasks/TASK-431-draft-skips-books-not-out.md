---
id: TASK-431
title: 5.65 A book not out by the quarter's end isn't drafted or drawn for it
status: Ready
depends_on: [TASK-300, TASK-306]
size: S
model: sonnet
autonomy: attended
ui: false
lane: books
merge: 2
plan_status: none
planned_at_commit:
---

# TASK-431 — 5.65 A book not out by the quarter's end isn't drafted or drawn for it

## Goal

*Draft my quarter* and *Surprise me* only offer books you could read in that quarter.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.65 (M17). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **One place:** `draftPool` (`src/db/queries.ts`; roadmap 6.80 may have moved it) answers the draft, a swap and *Surprise me*. It never looks at `releases`.
- `books_not_out(user, day)` in `etl/views.sql` is the rule for *not out*, with a year alone and an undated release settled (D-280). Asked with the quarter's last day, it is this rule: proposed, so nothing is written twice.
- By that rule a book Hardcover dates only *2027* is left out of all four quarters of 2027. **Say so at the plan gate.**
- The sheet's lists and its search come from `plan_sheet` and don't change; neither does placing by hand.
- *Settled in the lanes PR, so don't ask again:* yes, a book dated only *2027* is left out of all four quarters of 2027.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`, target 2027-Q1, with three To read books that fit: one
released 2027-04-02, one 2027-03-30 and one with no release. Over ten
seeds the draft and *Surprise me* list the last two and never the first;
with 2027-Q2 as the target all three can be listed. The first is still in
the sheet's search, and *Put in Q1* on its row places it.
- [ ] AC-2: Given a release on the quarter's last day, the book can be drafted; on the next day, it can't.
- [ ] AC-3: *Swap* never answers with a book left out this way, and a kept pick whose release has moved past the quarter's end is let go as a book that can't be drafted any more is today.
- [ ] AC-4: Given only books not out by the quarter's end, *Surprise me* gives the answer it gives when nothing fits, and names no filter to take off that wouldn't help.
- [ ] AC-5: Given an earlier book of a series that isn't out by the quarter's end, a later one that waits for it isn't drafted ahead of it.

## Out of scope

- The suggestions, the search and *Put in Q1*.
- Taking out books already planned in the quarter.
- A year alone in the other readers (5.57c).

## Files likely touched

- `src/db/queries.ts` (`draftPool`)
- `test/plan-draft.test.ts` or the draft's own database test

## Verification

- Automated: the draft, swap and *Surprise me* cases above against the test database, over ten seeds.
- Manual: draft a quarter with a To read book due after it → expected: it is never in the draft, and the search still finds it.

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
