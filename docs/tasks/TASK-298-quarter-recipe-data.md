---
id: TASK-298
title: 5.60 A quarter recipe: the mix you want (1 of 2) — the recipe, and which book fills which slot
status: Ready
depends_on: [TASK-294, TASK-295]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the `npm test` half):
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
- [ ] AC-2: Given a planned book that finishes inside the quarter, the slot it filled stays filled.
- [ ] AC-3: Given *1 new author* and a planned book by an author first read last year, it doesn't fill; by one never read, it does, and still does once that book is read.
- [ ] AC-4: Given a recipe saved over another, Undo puts the old one back exactly; given an empty one, the recipe is gone.
- [ ] AC-5: Given a count of 0, an unknown kind or a genre not in Calibre's, the write is a 400 that changes nothing.
- [ ] AC-6: `test/export-tables.test.ts` passes with the new storage, and `docs/03-data-model.md` § 4.1's 5.60 row says *Built*.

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
