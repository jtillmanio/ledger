---
id: TASK-262
title: 5.51 Planning keeps offering what's next in a follow
status: Ready
depends_on: [TASK-261]
size: M
model: opus
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-262 — 5.51 Planning keeps offering what's next in a follow

## Goal

While planning, picking a followed series' next book makes the sheet offer the one after it, so a series can be planned book by book; and in a reread pass, the next book to reread is offered in the plan sheet and in *Or keep going*.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.51 Planning keeps offering what's next in a follow (M17; owner intake 2026-12-12: *while planning, suggest next books in follows, and if I pick one, continue suggesting the next book*). D-227 (5). Depends on 2.10b, 2.10c, 5.38c (done) and 5.50 (TASK-261, the pass). Feature F-65. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Today:** `plan_suggestions` (`etl/views.sql`) group 1, `next_in_series`, takes `follow_next` (`follow_queue` rank 1: the follow's first open book, to read, Unlisted, no status, or in hand). Its `held` CTE (2.10c) leaves out any book with an earlier live book of its series or subseries at no status, `to_read`, `unlisted` or `parked`. Planning book 1 leaves it `to_read`, so book 1 stays the follow's next (planned in the target, it is left out; elsewhere, it carries its period for *Move here*), book 2 is held, and the follow offers nothing more. `PlanSheet.tsx` fetches `/api/plan/suggestions?target=` once, when it opens, and marks a placed row *✓ In Q1 · Undo* where it sits.
- **The change:**
  - **A planned book is placed** for the series order: an earlier book planned in the target, in an earlier quarter, in an earlier year (bare or quartered), or On deck no longer holds a later one. A bare year counts as after its own quarters (the order `booksUpNext` draws it in), so a book in bare 2027 holds its next book back from 2027-Q2 but not from 2028-Q1. *Next in series* (and *Next on shelf*) then name each follow's first open book not placed for the target. This changes `held` for every group, as 2.10c's rule is one rule.
  - **`follow_next` is unchanged:** *Or keep going* (`BetweenBooks`) and Progress still name a planned book you haven't started as next, because that is what you would start.
  - **The next one follows the pick:** placing a *Next in series* or *Next on shelf* row asks the server for that follow's next book for the target (a route or a parameter on the suggestions route; the plan picks it, and the server answers it, so no client works the order out) and lists it beneath the placed row, with its reason line; placing that does the same. The row's Undo takes the later suggestion away again while that one isn't placed.
  - **A reread pass** (5.50): the follow's next is the pass's (the first live book not reread since the pass's day, not DNF). `follow_next` names it for *Or keep going*, whose *Start* begins the reread (1.5's *Read again*, `reread_of` set); the plan sheet lists it as a reread, and placing it writes 5.26's `reading_plan.reread` row (5.39's On deck rule applies). This is where `follow_queue`/`follow_next` learn the pass.
- Design: `design/mockups.html` § `plan` (the planning sheet: its suggestion rows, a placed row) and § `bdash` (*Or keep going*). The mockup draws the next suggestion beneath a placed row at 390 and 1280px before it is built (`ui.redrawFiles`).
- Decisions: D-227, D-104, D-108, D-206, D-218, D-220, D-37. Hard rules 2, 3, 6. `plan_suggestions` is a function: a change to its columns is a `DROP FUNCTION` first (the file's note, D-203); keep its cost near today's (~26 ms at 1.4k books, the `held` CTE's note).
- *From TASK-261 (5.50, PR #477):* the pass's next is already a view, `reread_next` (`user_id, kind, entity_id, book_id, status, follow_state`: each pass's first live book in the level's order, neither DNF nor reread since `reread_from`), and the three progress views carry `reread_from`, `pass_read` and `pass_total`; reuse them rather than re-deriving the pass. **Open question for this task's plan:** a finish during a pass still walks 5.41's levels (`saveBookStatus`), so rereading a book of a finished series inside a universe with unread books follows that universe *Reading*. Should a level in a pass with a book not yet reread count as having a book left, so the walk stops at it?

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with series S followed `reading`, books 1 to 3 To read and
none planned, `plan_suggestions` for 2027-Q1 lists book 1 under *Next in
series* and not book 2; with book 1 planned in 2027-Q1 it lists book 2;
with book 1 planned in 2027-Q2 it doesn't list book 2; with book 1 On
deck it lists book 2; with book 1 planned in bare 2027 it lists book 2
for 2028-Q1 but not for 2027-Q2; `follow_next` still names book 1 in
every case. With S in a reread pass (5.50), all three Read and none
reread, `plan_suggestions` lists book 1 as a reread and `follow_next`
names book 1. In the browser (0.11) at 390 and 1280px: in the plan
sheet, placing a *Next in series* book lists that series' next book
beneath it, and placing that one lists the one after; axe passes.
- [ ] AC-2: Given the sheet after placing book 1 and seeing book 2 beneath it, Undo on book 1 takes book 2's row away; given book 2 placed too, Undo on book 1 leaves book 2's row and its placement as they are.
- [ ] AC-3: Given a reread pass with book 1 reread and book 2 not, *Or keep going* with nothing in hand reads *Next in* the series with book 2, and its *Start* writes a `read_events` row with `reread_of` set to book 2's previous read.
- [ ] AC-4: The plan sheet meets the UX floor (`docs/04-design.md` § 10): the new row is announced to screen readers (a polite live region names it), focus stays on the placed row's Undo, nothing resolves to `--danger`.

## Out of scope

- Opening the next quarter earlier (set aside, D-227).
- Suggesting from *On hold* (`tracking`) follows: the sheet keeps to *Reading* follows, as now.
- Showing a planned reread in *Up next* (5.32).

## Files likely touched

- `etl/views.sql`: `plan_suggestions` (`held`, `next_in_series`), `follow_queue`/`follow_next` (the pass)
- `src/db/queries.ts`: `planSuggestions`, the follow's next for a target
- `src/app/api/plan/suggestions/route.ts`: the next-for-a-follow ask
- `src/components/PlanSheet.tsx`: the row beneath a placed one
- `src/components/BetweenBooks.tsx`: *Start* on a pass's book begins a reread
- `design/mockups.html`: § `plan` (the planning sheet)

## Verification

- Automated: `test/plan-suggestions.test.ts` (AC-1's database half), `test/follow-next.test.ts` (the pass, AC-3's next), `test/e2e/plan-sheet.spec.ts` (book by book at w390-light and w1280-light, AC-2, axe).
- Manual: in `npm run dev`, open the plan sheet on the next quarter and place a *Next in series* book → its next book appears beneath; place it → the one after.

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
