---
id: TASK-252
title: 5.43 Caught up (2 of 2) — Waiting for the next one, on Progress
status: Review
depends_on: [TASK-251, TASK-249]
size: M
model: opus
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: bb88131a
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

- [x] AC-1 (roadmap **Check:**, verbatim. This part proves the sections and the browser half. TASK-251 proves the Hardcover data its fixtures name): (proposed; the owner agrees it by merging or edits it first)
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
- [x] AC-2: Given S as in AC-1 but followed `tracking`, S is under *On hold* only while a main book is unread, and appears in neither *On hold* nor *Waiting* once every main book is read and it isn't complete (only a *Reading* follow waits).
- [x] AC-3: `progressRows` answers the waiting rows as their own list (beside `middle`, `onHold`, `completed`), each with `read / total` counted over main books and `next` from `follow_next` (the novella, when one is unread).
- [x] AC-4: `/progress` meets the UX floor (`docs/04-design.md` § 10): the group's toggle is a real button with its count in its name and `aria-expanded`, the empty group is not drawn, contrast and targets as *On hold*'s, screenshots at 390, 768 and 1280px.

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

- Candidate decision: main books are whole-number positions (a book with none counts as main); *done* is Hardcover's complete with its main books read, else the stated total reached, else not done; *Waiting* ranks between On hold and Completed in a tree; only the middle pulls holders in (approved at plan) → docs/review/decisions.md § D-228
- Candidate decision: in `progressRows`, a novella passed over (positioned below the last main book read) yields next to the open main books; `follow_next` unchanged (approved at plan) → docs/review/decisions.md § D-228
- The dashboard's *Or keep going* (`follow_next`) still offers a passed-over novella first; whether it should take the same rule is its own question (approved at plan) → not tracked: recorded as the known difference in D-228 (4); the dashboard's order changes only if the owner asks
- Schema review, accepted edges: a series with a DNF main book and the rest read waits rather than completing; a series whose every book is at a fractional position has no main books → not tracked: accepted as is, recorded in D-228
- The manual step's Stormlight Archive sits in the Cosmere tree under *In the middle of* on the development copy (Cosmere has a series in the middle), its row reading *Waiting for the next one* with *Next: Elsecaller*, not in the Waiting group → not tracked: the planned nesting (D-228 (3)); the PR's manual step says so
- The development database lacked TASK-251's migration (0051), so `/progress` failed there until `npm run db:migrate` (run in this session, with the owner's pre-approval) → not tracked: done on development; production takes 0051 at its next Release (D-18)

## Plan

Approved 2026-12-12 (owner pre-approved with the recommendations). Main book = whole-number `series_position`, or none.

1. Tests first (`test/progress-page.test.ts`): the Check's sequence (Hardcover 5 not complete → Waiting, in neither middle nor completed; 3 complete → Completed; no Hardcover, stated 3 → Completed; neither → Waiting; book at 4 To read → middle, next it), AC-2 (tracking), AC-3 (waiting list, main-book read/total, next the novella; complete with main books missing → Waiting with `missing`), a waiting series in a universe tree. Earlier fixtures that relied on "no stated total = complete" get a stated total.
2. `src/db/queries.ts` `progressRows`: per series `main_listed`, `main_read`, `main_unread`, the highest read main position; a series' own section: middle (reading, main unread), on hold (tracking, read, main unread), completed (main all read, ≥ 2, done), waiting (reading, main read > 0, none unread, not done). done = `hardcover_complete IS NOT NULL` ? complete and main read ≥ `hardcover_main_books` : `total_books` stated and reached. Tree rank middle 1, on hold 2, waiting 3, completed 4; only the middle pulls holders. `ProgressRows.waiting`; `ProgressRow.waiting` (own section) and `missing` (Hardcover complete, main books not in the Library). An own-waiting or own-completed series counts main books: read = main read, total = max(main read, Hardcover's count, else stated, else main listed). Next on middle and waiting rows; a series' next is follow_queue's order with a passed-over novella last while a main book is open, listed only when unread (follow_next's rule).
3. `src/components/OnHold.tsx` takes `name` and `id`; `src/app/progress/page.tsx` draws *Waiting for the next one* after *On hold*, absent when empty.
4. `src/components/ProgressRows.tsx` (not in Files likely touched): a waiting row's state in grey text, *Waiting for the next one*, or *Waiting · n not in the Library*.
5. `design/mockups.html` § `progress` (phone, tablet, desktop frames) and `design/mockups-index.md`: the Waiting group drawn.
6. `test/progress-rows.test.tsx`: the state line. `test/e2e/progress.spec.ts`: a waiting fixture; one `@at-w390-light` test (collapsed, count in its name, `aria-expanded`, opens by keyboard, the row's state text); the existing floor test opens Waiting too. No new floor test (D-161 budget).

**Test strategy:** AC-1 npm half, AC-2, AC-3 → `test/progress-page.test.ts` (describe "Waiting for the next one (task 5.43)"); AC-1 browser half and AC-4 → `test/e2e/progress.spec.ts` (the keyboard test once, the floor at every floor project with screenshots); the state text → `test/progress-rows.test.tsx`.

**Risks:** Completed drops series with neither Hardcover data nor a stated total until the backfill fills them; the AC-5 "count is its view's" test now excludes own-waiting and own-completed series.

## Review log

Verify R1 PASS | CI R1 PASS (every area) | Spec R1 CHANGES (Check's 1280 keyboard UNTESTED; AC-4 empty group UNTESTED; follow-ups without destinations) | Schema R1 APPROVE (4 minor: done's NULL-count fallback and next by own section fixed, 2 edges accepted) → Verify R2 PASS | CI R2 PASS | Audit R1 PASS | Spec R2 APPROVE | UI R1 NOT RUN (dev DB lacked migration 0051) → migrated → UI R2 PASS (all six widths) | Drift R1 update first (main's D-227 docs commit; both touch docs/review/decisions.md) → rebased | Verify R3 PASS

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3 (R3 after the rebase)
- Review rounds: 2
- First-pass AC FAILs: 0 (2 UNTESTED clauses: the Check's 1280 keyboard, AC-4's empty group)
- Plan revisions after approval: 0 (`test/progress-lib.test.ts` took the two new row fields, a one-line type change)
