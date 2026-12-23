---
id: TASK-292
title: 5.57 Coming out takes Hardcover's release date, and keeps it current (2 of 3) — the add shows the date, or says there is none
status: Done
depends_on: [TASK-287, TASK-291]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 37ea5315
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the browser half's add):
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
- [x] AC-2: Given a dated result, one tap adds it with that date and the toast names the date.
- [x] AC-3: Given a dateless result, its add writes nothing until a date or *No date yet* is chosen, and the line is tied to the field for a screen reader.
- [x] AC-4: Given three checked results, one dateless, choosing *No date yet* for it adds all three in one add with one Undo.
- [x] AC-5: Given another destination, no result shows a release date.
- [x] AC-6: The date on a result and its field: the UX floor (`docs/04-design.md` § 10) is met: the missing date said in words and not by colour alone, 44px controls on the phone, a labelled date field; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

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

- The words for a release date are built and the Coming out page doesn't use them yet, so a date that stands for a year alone still prints as a day there → docs/tasks/TASK-293-release-date-weekly-check.md § Context
- *Nothing resolves to `--danger`* leaves out a refused date field, which is red by design (validation), as the reviewers noted → docs/tasks/TASK-293-release-date-weekly-check.md § Context
- A library result can't say whether Hardcover has a date for it, so its add always asks → not tracked: as it was before; TASK-293's weekly check fills a missing date in
- ui-verifier couldn't sign in: a deny rule blocks reading `.env` for the passcode → not tracked: a permission setting, the owner's call; reported to them

## Plan

Approved by the owner in the /implement-task request ("approve plan with recommendations"). The task is `model: sonnet`; run on Opus 5.6, since the same request asked for no input.

1. `src/lib/release-date.ts` (new): the field's value, `releaseOf` (what an add sends: your choice, else Hardcover's date; Hardcover's own date typed back is `hardcover`) and `releaseWords` (*Out 4 May 2027*, *Out since …*, a 1 January or 31 December from Hardcover as its year alone, *No date yet*).
2. `ReleaseDate.tsx`: takes an id suffix, the book it is for and a describing line, so more than one can be on the page. The one field stays for *By hand* only.
3. `BookSearch.tsx`: with *Coming out* chosen, each Hardcover result shows its date line. A dated one adds in one tap and has *Change date*; a dateless one's add opens the field, tied to *No release date on Hardcover*. A library result opens the field too, with no claim about Hardcover, because the search doesn't say.
4. `ChoiceBar.tsx`, `book-choice.ts`, `WholeList.tsx`: a checked book keeps Hardcover's date; the bar says *2 have no release date*, and its opened list has a field for each. Listed rows show the date line.
5. `AddBooks.tsx`: holds each book's choice by key, sends a day per book, and names the date in the toast.
6. `globals.css`; the `add` frames and notes in `design/mockups.html` and `design/mockups-index.md`.

**Files not in "Files likely touched":** `src/lib/release-date.ts` (new), `src/lib/book-choice.ts`, `src/components/ChoiceBar.tsx`, `src/components/WholeList.tsx` (TASK-287's note puts the several case there), `src/app/globals.css`, `test/release-date.test.ts` (new), `test/book-choice.test.ts`.

**Tests:** this part of AC-1, and AC-2 to AC-5, in `test/add-book-sheet.test.tsx`; the source and the words in `test/release-date.test.ts`; AC-1's browser half and AC-6 in `test/e2e/releases.spec.ts` (one flow, one floor test).

**Size:** over 8 files, but one screen with no schema change, and already part 2 of a three-way split; kept whole.

**Recommendations taken:** *Change date* is a second button, so a dated result still adds in one tap; a dateless add opens the field first and is refused under it on the second press.

## Review log

_Filled by /implement-task. One line per round._

Verify R1 FAIL (7: mockup frame counts and index line ranges) → fixed | Verify R2 stopped for the spec review's fix | Verify R3 PASS, 45 browser tests | Spec R1 APPROVE (a cleared field left the row saying a date the add wouldn't send → fixed, with a test) | Audit R1 PASS | PR review no issues | CI R1 PASS (533b8229) | UI not run: sign-in needs the passcode, and reading `.env` is denied; screenshots from the browser suite read at 360, 768 and 1280 instead (*Change date* off the right edge at 768 → fixed) | Verify R4 PASS | Spec R2 APPROVE (the two small fixes) | Follow-ups check APPROVE | CI R2 PASS | Drift R1 update first (behind 1; main changed src/db/queries.ts, src/db/writes.ts) → rebased | Verify R5 PASS | CI R3 PASS | Schema n/a

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 5
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
