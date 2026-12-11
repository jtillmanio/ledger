---
id: TASK-252
title: 5.43 Caught up (2 of 2) — Waiting for the next one, on Progress
status: Ready
depends_on: [TASK-251, TASK-249]
size: M
model: opus
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-252 — 5.43 Caught up (2 of 2) — Waiting for the next one, on Progress

## Goal

A series you're reading and have caught up on shows under *Waiting for the next one* until Hardcover says it's complete, and a novella you haven't read never keeps a series open.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.43 Caught up: waiting for the next one (M17; owner intake 2026-12-10). D-224 (3). Depends on 5.41 (TASK-249's roll-up) and TASK-251 (the Hardcover fields). Feature F-69. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Today:** `progressRows` (`src/db/queries.ts`) puts a books level in *In the middle of* when its follow is `reading` with a book left, in *On hold* when `tracking` part-read, and in *Completed* when every live book is read and `read >= total` (a series' total its stated `total_books`), with two books or more. A series with no stated total and nothing left to read appears nowhere.
- **The rule (derived, never stored, hard rule 2):** main books are those at a whole-number position. A series followed `reading` with every main book you have read is *Waiting for the next one* unless it is done; it is done when `hardcover_complete` is true, else (no Hardcover data) when `total_books` is stated and reached. *Completed* keeps its other conditions (two books or more) and now reads main books, so an unread *#2.1* keeps a series out of neither group. `follow_next` may still offer the novella as the row's next.
- **Asked at the plan gate (the roadmap's Stop and ask):** a series Hardcover calls complete with main books not in the Library (proposed *Waiting*, the row saying how many aren't in the Library).
- **Drawn as *On hold* is:** a collapsed group under *In the middle of* with its count (`src/components/OnHold.tsx` is the pattern), opened by keyboard. With TASK-249's roll-up, a waiting series nested under its universe keeps its parent's place; a waiting row names its state in text.
- Design: `design/mockups.html` § `progress` (*On hold* a collapsed group, closed and open); the mockup draws *Waiting for the next one* at 360, 834 and desktop before it is built (`ui.redrawFiles`). Grey, calm: no amber, no red (STYLE_GUIDE §14.2).
- Decisions: D-224, D-118, D-119, D-109. Hard rules 2, 4, 6.
- *From TASK-249 (5.41, PR #462):* `progressRows` now works out each books level's `own_section` (`book_rows`, from its own follow), pulls in the holders of a level in the middle (`pulled`), and gives every member of a tree its root's section, the most active of the members' own (`book_rows_placed`: middle 1, on hold 2, completed 3, `MIN` over the root). A waiting series is a fourth `own_section`: decide where it ranks, so a waiting series under a universe with something in the middle sits in the middle tree, and whether a tree whose only active member is waiting goes to *Waiting* as a whole. `ProgressRow` also gained `subseries` (the kind text, `kindLabel` in `src/lib/progress.ts`).
- *From TASK-251 (5.43, PR #467):* the columns are `book_series.hardcover_main_books` (int) and `hardcover_complete` (boolean). Both NULL: Hardcover doesn't know the series (fall back to `total_books`). Hardcover's `is_completed` is only true or null, so a series it knows is `false` unless it says complete: test `hardcover_complete IS NULL`, not `IS NOT TRUE`, for "no Hardcover data". `hardcover_main_books` is Hardcover's `primary_books_count`, which counts announced books too (The Stormlight Archive: 10, five published): fine for *Waiting*, but "how many main books aren't in the Library" is honest only for a series Hardcover calls complete. The columns fill on production after Release, at the sync's first backfill; on development, after that backfill or `enrich:books` + `extract` + a rebuild.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim. This part proves the sections and the browser half. TASK-251 proves the Hardcover data its fixtures name): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with series S followed `reading` at positions 1, 2, 2.1 and
3, where 1, 2 and 3 are read and 2.1 is To read, and Hardcover giving 5
main books, not complete, S is under *Waiting for the next one* and in
neither *In the middle of* nor *Completed*; with Hardcover giving 3 main
books, complete, S is *Completed*; with no Hardcover data and a stated
total of 3, *Completed*; with neither, *Waiting*; a live book added at
position 4, To read, puts S under *In the middle of* with it next. In the
browser (0.11) at 390 and 1280px: *Waiting for the next one* is a
collapsed group under *In the middle of* that opens by keyboard, nothing
resolves to `--danger`, axe passes.
- [ ] AC-2: Given S as in AC-1 but followed `tracking`, S is under *On hold* only while a main book is unread, and appears in neither *On hold* nor *Waiting* once every main book is read and it isn't complete (only a *Reading* follow waits).
- [ ] AC-3: `progressRows` answers the waiting rows as their own list (beside `middle`, `onHold`, `completed`), each with `read / total` counted over main books and `next` from `follow_next` (the novella, when one is unread).
- [ ] AC-4: `/progress` meets the UX floor (`docs/04-design.md` § 10): the group's toggle is a real button with its count in its name and `aria-expanded`, the empty group is not drawn, contrast and targets as *On hold*'s, screenshots at 390, 768 and 1280px.

## Out of scope

- Reading Hardcover's fields (TASK-251).
- The *Completed* tab's month or ordering, beyond the main-book rule.
- Comics runs and tracks (a run has no "still being written" here).
- Notifying you when a waited-on book comes out (*Coming out*, 5.7, is its own list).

## Files likely touched

- `src/db/queries.ts`: `progressRows` (the waiting section, main books)
- `src/app/progress/page.tsx`: the group under *In the middle of*
- `src/components/OnHold.tsx` (made general) or a sibling `src/components/Waiting.tsx`
- `design/mockups.html`, `design/mockups-index.md`: the `progress` frames
- `test/progress-page.test.ts`: AC-1's `npm test` half, AC-2, AC-3
- `test/e2e/progress.spec.ts`: AC-1's browser half, AC-4

## Verification

- Automated: the tests above; `test/progress-rows.test.tsx` and `test/progress-lib.test.ts` still pass.
- Manual: in `npm run dev` on the development copy, after TASK-251's backfill, a series you've read every main book of that isn't finished (The Stormlight Archive, with *Elsecaller* unread) is under *Waiting for the next one*, not *In the middle of*.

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
