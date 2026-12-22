---
id: TASK-298
title: 5.60 A quarter recipe: the mix you want (1 of 2) — the recipe, and which book fills which slot
status: Done
depends_on: [TASK-294, TASK-295]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 9cb33ff5
---

# TASK-298 — 5.60 A quarter recipe: the mix you want (1 of 2) — the recipe, and which book fills which slot

## Goal

The app keeps the mix you want in a quarter and can say which planned book fills each part of it.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.60 A quarter recipe: the mix you want (M17; owner intake 2026-12-18). Feature F-65. D-253. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 2** (`workflow.splitPolicy: split`). TASK-299 is the screen and ticks 5.60.
- **Stop and ask at plan time** (schema). Proposed: `plan_recipe(position, kind, value, count)`, positions contiguous from 1, `kind` in `length`, `genre`, `reread`, `new_author`, `owned_paper`, `owned_audio`; no `user_id` (D-91), exported. The other way is one `jsonb` on `reading_settings`.
- **Filling** is derived (hard rule 2), for a target quarter: slots in order, each taking the first planned book, in quarter order, that meets it and fills no other. Read books planned and finished in the quarter count, so a slot doesn't reopen as you read. A pure function over the quarter's books is easiest to test, and TASK-300 uses it on a draft.
- **The kinds:** lengths are TASK-295's bands; a genre matches at any level; *a reread* is a `reread` plan row; *a new author* is one with no read in `book_reads` before this quarter, so reading the book doesn't empty its own slot; *owned* is TASK-295's rule.
- Writes replace the whole recipe at once, with one Undo. At most 12 books in all (proposed).
- Decisions: D-253, D-91, D-98, D-206, D-249. Rules: `.claude/rules/schema.md`. Hard rules 2, 3 and 7.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the `npm test` half):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: with the recipe *1 long, 2 short, 1 new author* and a 2027-Q1
holding a 200k and a 50k book by authors you've read and a 60k book by one
you haven't, in that order, the long slot and both short slots are
filled and *new author* is open; a second book by an unread author fills
it; a 60k book fills one slot, never two. Taking the 200k book out of the
quarter reopens the long slot. The recipe is the same for 2027-Q2, and
with none saved the sheet draws no slots. In the browser (0.11) at 390 and
1280px: a recipe is made and changed by keyboard, an open slot sets the
filters; nothing resolves to `--danger`; axe passes.
- [x] AC-2: Given a planned book that finishes inside the quarter, the slot it filled stays filled.
- [x] AC-3: Given *1 new author* and a planned book by an author first read last year, it doesn't fill; by one never read, it does, and still does once that book is read.
- [x] AC-4: Given a recipe saved over another, Undo puts the old one back exactly; given an empty one, the recipe is gone.
- [x] AC-5: Given a count of 0, an unknown kind or a genre not in Calibre's, the write is a 400 that changes nothing.
- [x] AC-6: `test/export-tables.test.ts` passes with the new storage, and `docs/03-data-model.md` § 4.1's 5.60 row says *Built*.

## Out of scope

- The screen (TASK-299).
- Filling a quarter from the recipe (5.61).
- Several named recipes.

## Files likely touched

- `src/db/schema.ts`, `drizzle/00NN_*.sql`, `src/db/export-tables.ts`
- `src/lib/plan-recipe.ts` (new): the kinds and the fill
- `src/db/writes.ts`, `src/db/queries.ts`: save, undo, read
- `src/app/api/plan/recipe/route.ts` (new)
- `test/plan-recipe.test.ts` (new)
- `docs/03-data-model.md`, `docs/DIAGRAMS.md`

## Verification

- Automated: `test/plan-recipe.test.ts`, `test/export-tables.test.ts`.
- Manual: `npm run test:db:reset` → expected: migrates cleanly.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- A decisions-log row: the recipe is a `plan_recipe` table, not `jsonb` on `reading_settings`, and its Undo is a save expecting what the save left (approved at plan) → docs/review/decisions.md § D-263
- Finishing a planned reread takes its row out of the quarter (D-206), so its *A reread* slot reopens; TASK-299 should say so or keep it, and the screen maps an open slot to 5.58's filters (length, genre, owned; *a reread* and *a new author* have none) (approved at plan) → docs/tasks/TASK-299-quarter-recipe-screen.md § Context
- `test/db.ts`' `truncateAll` doesn't empty `plan_recipe` (schema review): a later test that saves a recipe truncates it itself, as `test/plan-recipe.test.ts` does → docs/tasks/TASK-299-quarter-recipe-screen.md § Context
- An Undo that restores a genre no live book carries any more answers 400 (`UnknownGenre`), not 409 (schema review); it still changes nothing → not tracked: a rare edge with a safe answer, recorded here only

## Plan

Approved 2026-12-21 (owner: "approve plan with recommendations"; the schema question answered with the proposed table).

**Steps**

1. **Schema.** `plan_recipe(position smallint PRIMARY KEY, kind text NOT NULL, value text, count smallint NOT NULL)`, no `user_id` (D-91). CHECKs: `kind` in `length, genre, reread, new_author, owned_paper, owned_audio`; `value` set exactly when `kind` is `length` or `genre`, a length value `short|medium|long`; `count >= 1`; `position >= 1`. Unique `(kind, lower(value))`, so one slot is never listed twice. Migration `0060` (renumbered from `0059` at the rebase onto PR #525, which took that number) from `npm run db:generate`; it only adds a table, so no down file. Added to `src/db/export-tables.ts`.
2. **`src/lib/plan-recipe.ts`** (new, no database import): the kinds and their words; `parseRecipe(body)`, the slots in array order (count 1–12, at most 12 books in all, no duplicate slot, a known kind and a value that fits it, else the 400's message); `fillRecipe(slots, books)`, slots in order, each taking the first books in quarter order that meet it and fill no other slot, answering each slot's books and how many are open. TASK-300 runs it on a draft.
3. **`saveRecipe(slots, expect?)`** in `src/db/writes.ts`: one transaction under a table lock. A genre must be one of `book_genre_levels`' at any level, case aside (else 400), and is stored in its spelling there. It replaces every row, and answers `{ before, after }`. With `expect` it refuses (409) unless the stored recipe is `expect`. The Undo is `saveRecipe(before, after)`: exact, and never over a later change. An empty list removes the recipe.
4. **`src/db/queries.ts`**: `planRecipe()` reads the slots; `recipeFill(userId, period)` reads the quarter's `reading_plan` rows in ordinal order (live books To read, Reading, Listening or Read, so a book planned and finished there still counts) with what each kind needs: words by `plan_book_words`' rule, every genre level, the reread flag, *new author* (no `book_reads` read of that author finished before the quarter starts; an undated read counts as before; a book with no author is never new), paper and audiobook owned by TASK-295's rule (`ownedAs`); then `fillRecipe`. Not `plan_book_words` itself: it leaves out listens and counts a book only at its earliest period.
5. **`src/app/api/plan/recipe/route.ts`** (new): GET `?period=YYYY-Qn` → `{ slots, fill }`; PUT `{ slots, expect? }` → `{ ok, before, after }`, 400 for a bad recipe, 409 for an Undo over a later change.
6. **Docs**: `docs/03-data-model.md` § 4.1's 5.60 row *Built*, and the table's note; `docs/DIAGRAMS.md`'s ER.

**Files**: `src/db/schema.ts`; `drizzle/0060_*.sql`, `drizzle/meta/0060_snapshot.json`, `drizzle/meta/_journal.json` (generated); `src/db/export-tables.ts`; `src/lib/plan-recipe.ts` (new); `src/db/writes.ts`; `src/db/queries.ts`; `src/app/api/plan/recipe/route.ts` (new); `test/plan-recipe.test.ts` (new); `docs/03-data-model.md`; `docs/DIAGRAMS.md`. All in "Files likely touched".

**Test strategy** (`test/plan-recipe.test.ts`, TEST database, plus the pure fill):

- AC-1: "fills the Check's quarter", "a second unread author fills new author", "one book fills one slot", "taking the long book out reopens it", "the same recipe in 2027-Q2", "no recipe, no slots".
- AC-2: "a book finished in the quarter keeps its slot".
- AC-3: "new author: read last year doesn't fill; never read does, and still does once read".
- AC-4: "Undo puts the old recipe back exactly", "an empty recipe removes it", "an Undo over a later change is a 409".
- AC-5: "count 0 / unknown kind / unknown genre: 400, nothing changes" (through the route).
- AC-6: `test/export-tables.test.ts`; the § 4.1 row.
- Manual: `npm run test:db:reset` migrates cleanly.

**Risks**: finishing a planned reread deletes its plan row (D-206), so that book leaves the quarter and its *A reread* slot reopens; left as is and recorded as a follow-up. Greedy filling isn't the best matching (the 60k book takes a short slot before *new author* can), but the roadmap says greedy.

**Size**: 9 hand-written files plus 3 generated; schema and no UI. Already 1 of 2 of a split, so it stays whole.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS | CI R1 PASS (every area, 2d565998) | Spec R1 APPROVE | Schema R1 APPROVE (1 MINOR: the book's own undated finish counted as an earlier read for *A new author*) → fixed (de41343a) | Verify R2 PASS | CI R2 PASS | Audit R1 PASS (every AC proven; mutations on `recipeFill` fail the AC-2 and AC-3 tests) | Spec R2 APPROVE | Schema R2 APPROVE | Claude PR review: no issues | Close-out check R1 CHANGES (the decisions log's next-ID line) → R2 APPROVE | Drift R1 update first (behind 1; both changed src/db/writes.ts) → rebased | Verify R3 PASS | CI R3 PASS (5b5de2ab, every area) | Drift R2 merge as-is | Accepted 2026-12-21 (owner, in the session's instructions: "once PR is green run accept flow")

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2
- First-pass AC FAILs: 0 (one MINOR inside AC-3 from the schema review, fixed with a test)
- Plan revisions after approval: 0 (`test/comics-load.test.ts` gained the table's name: its list names every table, so the new table needed it)
