---
id: TASK-167
title: 1.9b Where you are in a book: words left on In flight
status: Review
depends_on: []
size: M
model: opus
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 34dea1a3
---

# TASK-167 — 1.9b Where you are in a book: words left on In flight

## Goal

A book you're reading remembers how far into it you are, and its In flight row shows the words you have left instead of the whole word count.

## Context

- Roadmap: `docs/05-roadmap.md` § 1.9b (its **Check** is AC-1, verbatim; the Check is still *proposed*: the owner agrees it by merging or edits it first).
- Owner, 2026-11-30, at 1.31's walk of the Owner checklist (TASK-115): "create a task for this", answering *Books' reading position* (from TASK-017, 1.9, PR #117) under *Decisions waiting on you* in `docs/OWNER-CHECKLIST.md`.
- Roadmap 1.9's Books In flight column says *with words left*; its *From TASK-017* note says `book_status` holds no reading position, so In flight shows the word count.
- **Open question for the plan:** where the position lives: a page or a percent on `book_status`, or a log of reading sessions (which 6.12's timer would also write). Either is a schema change: stop and ask before adding a column (CLAUDE.md). Read state lives on a progress table, never on `books` (hard rule 3), with no `user_id` (D-91); words left is derived in `etl/views.sql`, never stored (hard rule 2).
- **Open question for the plan:** whether a listen (1.23) gets a position in minutes here too.
- Schema and UI together: under `workflow.splitPolicy` `split`, the plan may split this into the position (schema, its write) and the In flight row.
- Rules: `.claude/rules/schema.md`, `.claude/rules/ui.md`; the UX floor (`docs/04-design.md` § 10).

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) in the browser (0.11) at 390px, light and dark: a book Reading with a word count, its position set to 40% through the app, shows words left equal to 60% of its word count on its In flight row (`/books/status?tab=inflight`), and after the position moves to 75% it shows 25%; the position survives a reload; a Reading book with no position still shows its word count; axe passes.

## Out of scope

- 6.12's reading-session timer, even if the position becomes a session log.
- Any position for comics: a run's resume pointer (1.6) already says where you are.

## Files likely touched

- `src/db/schema.ts`, a `drizzle/` migration: the position (after the owner's yes)
- `etl/views.sql`: words left, derived
- `src/app/books/status/page.tsx`: the In flight row
- the control that sets the position (the plan decides where)
- `test/e2e/…`: AC-1

## Verification

- Automated: a browser spec for AC-1 at 390px, light and dark; a vitest for the derived words left.
- Manual: set a Reading book's position, reload → expected: its In flight row shows the words left.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- 2.1b's page delta and the books dashboard Now's *p. n of N* and meter read and write `book_status.position_percent` (a *From TASK-167* note) (approved at plan) → docs/05-roadmap.md § 2.1b
- Candidate decision: a book's reading position is a whole percent on `book_status`, following the start, words left derived (approved at plan) → docs/review/decisions.md § D-207
- `docs/03-data-model.md`: one line for the column (approved at plan) → docs/03-data-model.md § 4.1 By task
- `book_position` selects `book_status.user_id`, as the other book views do: one more reader for 6.18's `user_id` drop (schema review R1, MINOR) → not tracked: 6.18's entry already drops every `user_id` column in `etl/views.sql`, `book_position`'s included
- `BookPosition` isn't in `scripts/lib/ci-scope.mjs`'s books components, so a change to it alone runs every area's browser specs → not tracked: a component left unnamed counts as shared, the safe default the file describes; naming it saves CI time only

## Plan

**Owner's answers at the plan gate (2026-12-04):** the position is a percent column on `book_status` (the schema yes); a listen uses the same percent, no minutes; the task stays whole (not split, though schema and UI are together: the roadmap Check is one browser check only the whole feature passes); the control is on the In flight row.

**The column.** `book_status.position_percent smallint NULL`, `CHECK (position_percent BETWEEN 0 AND 100)`, no `user_id` (D-91), on a progress table (hard rule 3). It follows the start's rule: cleared only on entering `read` (finishing; a reread starts with none), kept through Reading ↔ Listening, DNF, Park and To read, and put back by `undoBookStatus` from `prior`. Words left is derived (hard rule 2): `word_count × (100 − pct) / 100`, rounded, in `etl/views.sql`. Adding a nullable column drops and retypes nothing: no down file.

**Steps**
1. Tests first: `test/book-position.test.ts` (vitest, TEST database) and `test/e2e/book-position.spec.ts` (AC-1); confirm both fail.
2. `src/db/schema.ts` + `npm run db:generate` → `drizzle/00xx_*.sql`, its snapshot and the journal.
3. `etl/views.sql`: `book_position (book_id, position_percent, words_left)` over live books Reading or Listening.
4. `src/db/writes.ts`: `setBookPosition(userId, bookId, percent | null)` returning the value before, refused unless the book is Reading or Listening (`RefusedStatus`, the route's 400, as every status refusal is; *the plan said 409, corrected after spec review R1: 409 is the undo's "changed since"*); `saveBookStatus` clears the position on entering `read` and carries it in `prior`; `undoBookStatus` puts it back, and an undo that takes the start away (back to a prior with no start, or to the bare `to_read` a kept row falls back to) takes the position with it (*schema review R1*).
5. `src/app/api/progress/book/position/route.ts`: `POST { bookId, percent }` (0–100 integer, or null to clear) answers `{ change }`; `DELETE { change }` puts the percent before back, a 409 when the position has moved since (the note route's pattern; *revised in Phase 2 from "undo is the same PUT with the value before", which would overwrite a later write*). The status route's `validChange` accepts `prior.positionPercent` (0–100 or null).
6. `src/db/queries.ts`: `booksInFlight` reads `position_percent` and `words_left` from `book_position`.
7. `src/components/BookPosition.tsx` (client) + `src/app/books/status/page.tsx`: the row's meta reads *N words left* with a position and a word count, the word count with no position (as today), *N% through* with a position and no word count; under the status control, *Where are you?* (or *40% through*) opens an inline percent field with Save, Clear and Cancel, then a toast with Undo. `src/app/globals.css` for its few rules, tokens only.
8. Redraw `design/mockups.html` § `status` (a books In flight row with *words left* and the control open) and its line in `design/mockups-index.md`.

**Files**: `src/db/schema.ts`, `drizzle/` (3, generated), `etl/views.sql`, `src/db/writes.ts`, `src/app/api/progress/book/position/route.ts` (new), `src/app/api/progress/book/route.ts` (accepts `prior.positionPercent`), `src/db/queries.ts`, `src/components/BookPosition.tsx` (new), `src/app/books/status/page.tsx`, `src/app/globals.css`, `design/mockups.html`, `design/mockups-index.md`, `test/book-position.test.ts` (new), `test/e2e/book-position.spec.ts` (new), `test/e2e/shard-times.json` (the new spec's recorded time, so the committed shard plan stays within 3%: `test/e2e-shards.test.ts`, added in Phase 3). Not in *Files likely touched*: the route, the redraw files, `globals.css`, `writes.ts`.

**Test strategy**
- AC-1 → `test/e2e/book-position.spec.ts`, at 390px light and dark: set 40% through the row's control → words left = 60% of the word count; 75% → 25%; reload keeps it; a Reading book with no position shows its word count; axe passes.
- The derived words left, the refused write and the finish/undo lifecycle → `test/book-position.test.ts`.

**Risks**: `etl/test_views.sql` or a test may pin `book_status` columns or the view list (grep before verify); the migration number may collide with another open branch's (rebase once at the end).

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 FAIL(1: test/e2e-shards.test.ts, the committed shard plan 3.16% over at 8 shards; the new spec had no recorded time) → shard-times.json entry → Verify R2 PASS | CI R1 FAIL (`e2e-budget` only: main's own suite prices at 6.1 min a shard against the 6.0 ceiling, this PR adds +0.1 min; every e2e shard passed) → owner's `e2e-growth` label (D-161) | Spec R1 CHANGES (plan gaps: step 4's 409, step 7's *N% through*) + Schema R1 CHANGES (MAJOR: an undone start left the position) → fixed, Verify R3 PASS → Spec R2 APPROVE, Schema R2 APPROVE | Audit R1 PASS | UI R1 PASS (360–1280, light and dark; one dev start the walk left put back) | Close-out follow-ups check APPROVE | CI R2 never started (GitHub sent no event for the second push) | Drift R1 update first (behind 1, #404; a conflict in design/mockups-index.md, both changed mockups.html and globals.css) → rebased, main's `bdash` row and this branch's `status` row kept | Verify R4 FAIL(1: a timeout under load in books-dashboard.test.ts, #404's, untouched here; 59/59 alone, twice) → Verify R5 PASS | e2e book-position.spec.ts PASS after the rebase

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 5
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 2 (step 5's undo as POST/DELETE with a 409; step 4's undo taking the position with an undone start, from schema review R1)
