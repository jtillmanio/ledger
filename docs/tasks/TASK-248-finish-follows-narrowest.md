---
id: TASK-248
title: 5.41 Follow the narrowest thing you're reading (1 of 2) — a finish follows only the narrowest level
status: Review
depends_on: []
size: S
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: c75b9fde
---

# TASK-248 — 5.41 Follow the narrowest thing you're reading (1 of 2) — a finish follows only the narrowest level

## Goal

Finishing a book follows only the narrowest thing it belongs to that still has a book left (its subseries, else its series, else its universe), not all three.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.41 Follow the narrowest thing you're reading; what holds it rolls up (M17; owner intake 2026-12-10). D-224 (1), **amends D-117**'s three follows at a finish. Depends on 5.12, 2.2h, 5.38b (all done). Feature F-69. Its **Check:** is the contract; the owner agrees it by merging or edits it first. TASK-249 is the other half (the `/progress` roll-up).
- **Today:** `followFinish` (`src/db/writes.ts`, inside `saveBookStatus`'s transaction) loops `AUTO_KINDS` (series, subseries, universe) and sets each to `reading` while it has a live book neither read nor DNF: no row or `tracking` is raised, `reading` is left, `off` stays off. It answers each follow it set, with its prior state, for the finish's Undo.
- **The change:** walk subseries → series → universe and follow only the first level that has a book left, applying today's rules to that one level (`off` stays off and stops the walk: stepping away from the narrowest is not a reason to follow a wider level; proposed at the plan gate). A level with nothing left is skipped, so finishing a subseries' last book can follow its series.
- The toast's *Now reading* chip already names the narrowest follow (D-183, `src/lib/follow-offer.ts`, `src/components/ToastOffer.tsx`); *Follow…* still offers the other levels as *Keep going?* (`finishOffer`, `src/db/queries.ts`), which stays as it is.
- 5.36's *a finish puts the next book On deck* (`deckNext`) reads the narrowest followed level and is not changed.
- Follow rows already stored are left as they are (D-224): no migration, no backfill.
- Data model: `.claude/rules/schema.md` (follows stay stored, never inferred from reads). Decisions: D-224, D-117, D-127, D-183, D-108.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim. This part proves the finish half of the `npm test` clause. TASK-249 proves the `progressRows` half and the browser half): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with universe U `tracking` holding series S followed
`reading` (book 1 read, book 2 To read), and series D `tracking` holding
subseries W followed `reading` (one book read, one To read),
`progressRows` lists U under *In the middle of* with S nested beneath it,
and D with W nested beneath it, and neither S nor W stands alone;
finishing a book in subseries W2 of series D2 in universe U2, none
followed, writes a `reading` follow for W2 only; finishing a standalone
in U2 follows U2; a series followed by hand keeps its follow through a
finish in its subseries. In the browser (0.11) at 390 and 1280px: each
row names its kind in text, a nested row sits inside its parent's row,
axe passes.
- [x] AC-2: Given subseries W2 (2 books) in series D2 (4 books) in universe U2, nothing followed, when the last unread book of W2 is finished and D2 still has an unread book, then D2 gets a `reading` follow and W2 and U2 get none.
- [x] AC-3: Given W2 stored `off`, when a book of W2 is finished with W2 still having a book left, then no follow row is written for W2, D2 or U2.
- [x] AC-4: The finish's Undo removes or restores exactly the one follow it wrote (its prior `tracking` or no row), and `saveBookStatus`' answer lists that one follow.

## Out of scope

- The `/progress` roll-up and the kind labels (TASK-249).
- Changing or deleting follow rows already stored; any migration.
- *Keep going?* chips and `finishOffer`; *Or keep going* on the dashboard (5.42, TASK-250).
- Following authors or shelves at a finish (D-117 keeps them manual).

## Files likely touched

- `src/db/writes.ts`: `followFinish`, and its doc comment
- `test/follows.test.ts`: AC-1's finish clauses, AC-2 to AC-4
- `src/lib/follow-offer.ts`: only if its comment mirroring `AUTO_KINDS` needs the new rule

## Verification

- Automated: `test/follows.test.ts` (the finish cases above); `test/follow-next.test.ts` and the 5.36 deck tests still pass.
- Manual: in `npm run dev`, finish a book in a Discworld subseries with nothing followed → the toast's *Now reading* names the subseries only; the Discworld series page's follow control is unchanged.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- `docs/01-product.md` B29 still said a finish follows the series, subseries and universe: *Amended by D-224 (roadmap 5.41)* added to its notes → docs/01-product.md § B29 (approved at plan)
- With the narrowest level `off` and a book left, `deckNext` (5.36, unchanged here) still puts the series' next book On deck though the finish no longer follows the series; left out of this task at the plan gate, a roadmap item at close-out (owner, 2026-12-11) → docs/05-roadmap.md § 5.46 (new; Check proposed), docs/06-tasklist.md § M17 (and § Coverage, § Features → milestones: F-68)
- Candidate decision: the narrowest level set *Not following* follows nothing wider at a finish (the plan gate's choice) → docs/review/decisions.md § D-226 (approved at close-out; D-224 marked *Amended by D-226*)
- The `finishoffer` mockup's Follow… sheet drew Mistborn and Cosmere under *Now reading*, and its notes and `design/mockups-index.md`'s row said a finish follows all three → not tracked: done in this PR (plan revision, approved at close-out; `design/mockups.html` § finishoffer, § follow, `design/mockups-index.md` § finishoffer)
- `.claude/rules/schema.md`'s new sentence read as if a skipped level's `off` stopped the walk (schema-reviewer, minor) → not tracked: done in this PR (reworded)
- `test/undo.test.tsx`'s comment describes E10's toast with three follows → not tracked: a component test on mocked data, where the cap it checks holds for any number of follows
- Two finishes at the same moment of a level's last two books can each follow that level (the `left` read is unlocked; schema-reviewer, minor) → not tracked: unchanged by this diff, and needs two concurrent finishes from the one reader
- CI R1 failed `books-dashboard.spec.ts:653` (the loading geometry), a date-dependent test that fails on main's code too from 2026-12-11 → not tracked: fixed on main by PR #459 (another session, fix/books-loading-test-date, merged 2026-12-11); CI on this PR tests its merge with main, so no rebase (drift: merge as-is)

## Plan

Approved 2026-12-11. Owner's answer at the gate: a narrowest level set to *Not following* (`off`) with a book left
**stops the walk** and nothing is followed (option A, as AC-3 says); a level with nothing left is skipped.

**Steps**
1. Tests first in `test/follows.test.ts`: a 5.41 block with its own fixture (subseries W2, 2 books, in series D2,
   4 books, in universe U2, plus a standalone in U2) for AC-1's finish clauses and AC-2 to AC-4; confirm it fails
   on today's code. Rewrite the 2.2h cases that expect three follows to the new rule.
2. `followFinish` (`src/db/writes.ts`): walk subseries → series → universe; skip a level with no live book neither
   read nor DNF; at the first level with one, no row or `tracking` → `reading`, `reading` left, `off` writes
   nothing; then stop. `change.follows` holds at most one follow.
3. Comments that would now be wrong, no behaviour change: `saveBookStatus` and `deckNext` (`src/db/writes.ts`),
   `finishOffer` (`src/db/queries.ts`: the wider levels now reach *Keep going?*), the route
   (`src/app/api/progress/book/route.ts`), and the 2.2h sentence in `.claude/rules/schema.md`.
4. `test/e2e/follows.spec.ts`: the 2.2h toast cases expect the series and universe under *Now reading* after a
   finish; they move to *Keep going?*. Run in w390-light and w360-light.

**Files**
- `src/db/writes.ts`: `followFinish`, its doc comment, `saveBookStatus`' and `deckNext`'s comments
- `test/follows.test.ts`: the 5.41 cases; the 2.2h cases rewritten
- `test/e2e/follows.spec.ts` (not in Files likely touched): the toast cases pinned three follows
- `src/db/queries.ts` (not listed): `finishOffer`'s comment only
- `src/app/api/progress/book/route.ts` (not listed): its comment only
- `.claude/rules/schema.md` (not listed): the rule's text, its one home
- `src/lib/follow-offer.ts` is not touched: its comment mirroring `AUTO_KINDS` stays true

**Test strategy** (`test/follows.test.ts`, describe "a finish follows only the narrowest level (roadmap 5.41)")
- AC-1: a W2 book from Reading → only `subseries:w2:reading`; the standalone → only `universe:u2:reading`; D2
  followed `reading` by hand (and `tracking`) keeps it through a W2 finish and its Undo
- AC-2: W2's last book with D2 holding one left → only `series:d2:reading`
- AC-3: W2 `off` → only W2's `off` row
- AC-4: no prior row → `follows` has one entry and Undo leaves no row; W2 `tracking` → one entry, prior
  `tracking`, Undo restores it
- Regression: `test/on-deck-next.test.ts`, `test/follow-next.test.ts` unchanged and passing
- Manual: the Discworld check under Verification

**Risks**
- `deckNext` with an `off` subseries holding a book left still decks the series' next book (see Follow-ups).

**Revision 1 (close-out, owner, 2026-12-11):** redraw `design/mockups.html` § `finishoffer`'s fifth frame (the
Follow… sheet: Era One alone under *Now reading*; Mistborn and Cosmere under *Keep going?*, in `bookGroupings`'
order; every count unchanged) and add a *Changed (task 5.41)* note there and in § `follow`; reword
`design/mockups-index.md` § `finishoffer`. Files added: `design/mockups.html`, `design/mockups-index.md`.

## Review log

- Verify R1 PASS | touched spec R1 FAIL(1) (follows.spec.ts:559, the 5.9b case pinned the series `reading`) → fixed → R2 PASS
- Spec R1 APPROVE | Schema R1 APPROVE (2 minor: the `deckNext` gap → 5.46; `schema.md` wording → reworded) | Audit R1 PASS (standalone clause a guard of unchanged behaviour) | UI n/a (`ui: false`, no screen or component changed)
- Close-out check R1 CHANGES (mockups.html notes 5401 and 5404 still gave the old rule) → fixed; nit (5.46 in the task list's Coverage and Features rows) → added | R2 CHANGES (the fifth frame's Mistborn and Cosmere rows still drawn at *Reading*) → set to *Not following*
- CI R1 FAIL (books-dashboard.spec.ts:653, w390-light: `.qcard` 13px over its skeleton; fails on main's code too from 2026-12-11, date-dependent) → fixed on main by PR #459 (merged); CI R2 on the merge with main

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2 (R1 PASS; the touched spec R2 after one fix)
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (the `finishoffer` mockup redraw)
