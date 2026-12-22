---
id: TASK-292
title: 5.57 Coming out takes Hardcover's release date, and keeps it current (2 of 3) — the add shows the date, or says there is none
status: Ready
depends_on: [TASK-287, TASK-291]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-292 — 5.57 Coming out takes Hardcover's release date, and keeps it current (2 of 3) — the add shows the date, or says there is none

## Goal

Adding a book to Coming out fills in its release date, and says so plainly when Hardcover has none.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.57 Coming out takes Hardcover's release date, and keeps it current (M17; owner intake 2026-12-18). Feature F-37. D-252. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 3** (`workflow.splitPolicy: split`). TASK-291 built the write; TASK-293 keeps the dates current.
- **Today** `ReleaseDate.tsx` draws one date field beside the destination in `AddBooks.tsx`, and every result added takes it.
- **Change:** with *Coming out* chosen, each Hardcover result shows its own date, and the field moves to the result being added, filled in. A result with none reads *No release date on Hardcover* and its *Add to Coming out* opens the field with *No date yet* beside it. *By hand* keeps the one field.
- **Adding several** (TASK-287): the bar says *2 have no release date*, and lists them to fill in or mark *No date yet* before it writes.
- *From TASK-286 (5.55, PR #523):* the add of several already takes a day per book: each `picked` item may carry `releaseDate` (`YYYY-MM-DD`, or null for *No date yet*); an item without one gets the destination's `date`. The entry's `dates` names the books dated apart from it, and the undo (`undoRelease`) checks each release against its own day, so filling the dates needs no write change, only the screen sending them.
- *From TASK-287 (5.55, PR #528):* the add of several is built. `AddBooks` holds the choice (`Chosen` in `src/lib/book-choice.ts`) and `addChosen` sends it; for *Coming out* every checked book gets the one date in the field, and with none chosen nothing is sent and the field takes focus. `ChoiceBar`'s opened list (*N checked*) is where a date each, and *2 have no release date*, would go; a `Chosen` carries no date yet.
- *From TASK-291 (5.57, PR #531):* the write is built. Each Hardcover result and listed book carries `releaseDate` (`YYYY-MM-DD` or null). The request is `{ kind: 'release', date, source: 'hardcover' | 'hand' }`, or `date: null` alone for *No date yet*; a picked item's `releaseDate` now needs a `releaseSource` beside it (this amends TASK-286's note above: with neither key it still takes the destination's day). `destinationOf` takes the source as its third argument and sends `hand` without one; `chosenOf` drops the result's date today.
- *From TASK-291 (5.57, PR #531):* Hardcover often dates a book 1 January when it knows only the year (147 of the 500 most-read 2025 books; 2 of the 19 on Coming out). Such a date, or a 31 December, is kept as given and shown as the year alone (*Out 2027 · Hardcover*), derived when shown and only for source `hardcover`. An ISBN, series or author answer cached before TASK-291 was released has no date for up to 7 days.
- A date already past is fine: the book lands under *Out now*, and the result says *Out since …*.
- **Draw it first** in the `add` frame: a dated result, a dateless one, the open field, and the several case.
- The browser suite is near its ceiling (D-161, 6 min a shard): prove in vitest what vitest can, keep new specs to what needs a browser, and read CI's `e2e-budget` summary.
- Decisions: D-252, D-35, D-67, D-94. Rules: `.claude/rules/ui.md`. Design: `design/mockups.html` § `add`. Hard rule 6.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the browser half's add):
(proposed; the owner agrees it by merging or edits it first)
`npm test`, with invented Hardcover answers: adding a result dated
2027-05-04 to *Coming out* writes that date with source `hardcover`; a
date typed over it writes `hand`; a result with no date and no choice is a
400 that writes nothing. A check that answers 2027-06-01 saves it and
keeps 2027-05-04 as the old date; one that fills an empty date marks no
move; a `hand` date is unchanged and the difference is reported; a book
asked less than 7 days ago makes no request; a 429 stops the run and keeps
every date. In the browser (0.11) at 390 and 1280px: the date shows before
the add; the dateless result asks for a date or *No date yet*; a moved
book's row reads *was 4 May*; nothing resolves to `--danger`; axe passes.
- [ ] AC-2: Given a dated result, one tap adds it with that date and the toast names the date.
- [ ] AC-3: Given a dateless result, its add writes nothing until a date or *No date yet* is chosen, and the line is tied to the field for a screen reader.
- [ ] AC-4: Given three checked results, one dateless, choosing *No date yet* for it adds all three in one add with one Undo.
- [ ] AC-5: Given another destination, no result shows a release date.
- [ ] AC-6: The date on a result and its field: the UX floor (`docs/04-design.md` § 10) is met: the missing date said in words and not by colour alone, 44px controls on the phone, a labelled date field; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- The Coming out page's rows (TASK-293).
- Guessing a date from the year.

## Files likely touched

- `src/components/BookSearch.tsx`, `src/components/AddBooks.tsx`, `src/components/ReleaseDate.tsx`
- `design/mockups.html`, `design/mockups-index.md`: § `add`
- `test/add-book-sheet.test.tsx`, `test/e2e/releases.spec.ts`

## Verification

- Automated: `test/add-book-sheet.test.tsx` (dated, dateless, several), one flow in `test/e2e/releases.spec.ts` with axe.
- Manual: in `npm run dev`, Coming out → *Add a book* → a book not out yet → expected: its date is there; one with no date asks.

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
