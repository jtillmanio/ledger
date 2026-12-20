---
id: TASK-281
title: 5.53 Name your copies, and say which one you listened to (4 of 4) — which copy a listen was
status: Review
depends_on: [TASK-279, TASK-280]
size: M
model: opus
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: d0ae7d02
---

# TASK-281 — 5.53 Name your copies, and say which one you listened to (4 of 4) — which copy a listen was

## Goal

Finishing an audiobook you own twice asks which one you listened to, and the read remembers it.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.53 Name your copies, and say which one you listened to (M17; owner intake 2026-12-18). Feature F-73, F-58. D-249. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 4 of 4** (`workflow.splitPolicy: split`). Its merge ticks 5.53.
- **The write:** a finish goes through `saveBookStatus` (`src/db/writes.ts`), which appends the `read_events` row with `format = 'audio'` from Listening. The copy is the read's, so it is written there and undone with it (`undoBookStatus` deletes the appended read). A copy must be an owned audiobook copy of that book, else 400.
- **The question** shows only when the book has more than one owned audiobook copy. It belongs to the finish's step (`FinishBook.tsx`, 1.17b's date fields) and never blocks: *Not sure* saves no copy. Finishing from a place with no sheet saves with no copy; it can be set later.
- **Later:** *All reads* (`AllReads.tsx`, `useReads.tsx`) shows and changes a listen's copy, with Undo. A text read has none.
- The Calibre sync brings in a listen with no copy (4.4c), and `logPastRead` may name one (ask at plan time; proposed yes, the same field).
- The browser suite is near its ceiling (D-161, 6 min a shard): prove in vitest what vitest can, keep new specs to what needs a browser, and read CI's `e2e-budget` summary.
- Decisions: D-249, D-85, D-131, D-191, D-184. Rules: `.claude/rules/schema.md` § Reads are a log, `.claude/rules/ui.md`. Design: TASK-278's frames. Hard rules 3 and 6.
- *From TASK-278 (5.53, PR #508):* the question is drawn as the third field of the finish's step, after *Started* and *Finished*: a radio group with *Not sure* first and chosen (`blist`). *In flight*'s one-tap *Finished* saves no copy.
- *From TASK-278 (5.53, PR #508), open question for the plan:* *Add a past read* naming a copy (this Context's proposal) isn't drawn: either use the same field there, or leave it to *All reads*.
- *From TASK-279 (5.53, PR #509):* `read_events.copy_id` exists, with no writer. Removing a copy empties it and the removal's Undo names the copy again on each read that names none since. Write it under the book's lock (`lockBook`), as `saveBookStatus` does, so a copy's removal can't slip in. `undoOwned` refuses once a read names the copy it wrote, but locks only the books it created: with a writer of `copy_id` it should lock the books in `added` too, before that check.
- *From TASK-280 (5.53, PR #513):* `bookDetail` answers `copies` (id, format, name; owned ones), so the sheet's finish can draw the question from it; the Library's `listBooks` answers only how many of each format (`copies`), so a row's finish knows whether to ask but not the names. `test/e2e/book-detail.spec.ts` has the fixture (*E2E Bsw Copied*, `stockCopies`).

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the finish with a copy chosen, its Undo, and the browser half's question):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a book with an unnamed `audio` copy from before the migration
keeps it, and up → down → up leaves every book with the formats it had.
*The Sorcerer's Stone* given audiobook copies *Jim Dale* and *Full cast*
has two copies; a second *full cast* is refused. The Library's *Audiobook*
filter lists the book once and the sync's `#owned` names `audio` once. A
finish from Listening with *Full cast* chosen stores that copy on the
read; its Undo removes the read. Deleting the copy keeps the read with no
copy, and the delete's Undo puts both back. In the browser (0.11) at 390
and 1280px: the sheet adds, renames and removes a copy, each with Undo;
finishing a listen of that book asks which copy, and finishing one with a
single copy doesn't; axe passes.
- [x] AC-2: Given *Jim Dale* and *Full cast* owned, finishing from Listening with *Full cast* stores that copy on the new read, the book's reads count goes up by one, and the series' progress total doesn't change.
- [x] AC-3: Given a copy of another book, a wanted copy or a paper copy, the write is a 400 and nothing changes.
- [x] AC-4: Given *Not sure*, the read has no copy, and *All reads* can then set *Jim Dale*, with Undo back to none.
- [x] AC-5: The question and *All reads*' copy control: the UX floor (`docs/04-design.md` § 10) is met: the choice is a labelled radio group worked by keyboard, 44px on the phone, with *Not sure* chosen at first; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- Which copy you are listening to before you finish.
- Ranking two versions apart: a rank is the read's (D-101) and already can differ.

## Files likely touched

- `src/db/writes.ts`: the finish, its undo, and setting a read's copy
- `src/app/api/progress/book/route.ts`, `src/app/api/progress/book/read/route.ts`: the field
- `src/components/FinishBook.tsx`, `src/components/AllReads.tsx`, `src/components/useReads.tsx`
- `test/reading-log.test.ts`, `test/reading-log.test.tsx`, `test/e2e/audiobooks.spec.ts`

## Verification

- Automated: `test/reading-log.test.ts` (the write, the refusals, the Undo), `test/reading-log.test.tsx` (the question shows for two copies and not for one), `test/e2e/audiobooks.spec.ts` (one finish, axe).
- Manual: in `npm run dev`, finish a listen of a book with two audiobook copies → expected: asked which; *All reads* says it.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Candidate decision D-258: a past read asks which copy too, and *All reads (1)* shows for a lone listen of a book with several audiobook copies → docs/review/decisions.md § D-258 (approved at plan)
- The rule that a read can name its copy now has writers → .claude/rules/schema.md § What you own is a fact about your copy (approved at plan)
- A read can name only a copy you own, but the book's history reads a copy's name whatever its state: if an owned copy can go back to wanted (*Got it*'s Undo), that needs settling → docs/tasks/TASK-282-collection-reads-and-want-writes.md § Context
- The finish step's *Save* and *Cancel* are 34px on the phone outside the book's sheet, with no larger hit area, as before this task → docs/05-roadmap.md § 6.34
- The development database lacks migration 0057, so `npm run dev` can't open a book there → docs/OWNER-CHECKLIST.md § Actions from follow-ups

## Plan

Approved by the owner with the task ("approve plan with recommendations", 2026-12-19).

1. **The finish:** `saveBookStatus` takes `copyId` and writes it on the read it appends, under the book's lock. Refused (`RefusedStatus`, 400, nothing written) unless the read appended is a listen and the copy is an owned audiobook copy of that book. Its Undo, unchanged, deletes the read. `POST /api/progress/book` takes the field.
2. **Set later:** `setReadCopy` and `undoReadCopy` in `src/db/writes.ts`; `PATCH /api/progress/book/read` `{ bookId, readId, copyId }` and `DELETE { copied }`. A text read is a 400, a read that isn't the book's a 404, an undo after the copy moved or went a 409.
3. **A past read names its copy** (the open question, answered yes): `logPastRead` takes `copyId`, and the same question shows under *Format* when *Listened* is chosen. `bookLogState` gains the copy, so that Undo refuses once it has changed.
4. **`undoOwned`** locks the books in `added`, in id order, before it looks for a read naming a copy.
5. **Reads:** `bookReads` answers `copy_id`; `GET /api/progress/book/read` answers the book's owned audiobook `copies` too; `bookDetail`'s history names the copy, drawn *Listened · Full cast* on the sheet.
6. **UI:** `WhichCopy`, one radio group (*Not sure* first, then each copy, *No name* without one), drawn only with two audiobook copies or more: third in the finish's step (`BookStatus`), in *Add a past read*, and behind a listen's *Listened · …* button in *All reads* with its own Save, toast and Undo. *In flight*'s one tap saves no copy.
7. **A single listen can be corrected:** *All reads (1)* shows for one listen when the book has two audiobook copies or more, else AC-4 has no way in.

**Files:** as listed above, plus `src/components/WhichCopy.tsx` (new), `src/components/BookStatus.tsx` (the finish's step is there, not in `FinishBook.tsx`, which doesn't change), `src/components/useBookWrite.ts`, `src/components/BookDetail.tsx`, `src/db/queries.ts`, `src/app/globals.css` (44px), `test/book-copies.test.ts` (the lock), `test/book-detail.test.tsx`, `design/mockups.html` (notes), `.claude/rules/schema.md`, `docs/review/decisions.md`.

**Tests:** AC-1 and AC-2, AC-3, AC-4 in `test/reading-log.test.ts` § *which copy a listen was*; the question, *All reads* and the past read in `test/reading-log.test.tsx`; the undo's lock in `test/book-copies.test.ts`; the browser half, the keyboard, 44px, contrast, axe and screenshots in `test/e2e/audiobooks.spec.ts`. The rest of AC-1 is TASK-279's and TASK-280's tests (`book-copies.test.ts`, `book-copies-migration.test.ts`, `book-detail.spec.ts`).

**Size:** over 8 files, no schema; kept whole, being the last of four parts already split.

## Review log

Verify R1 FAIL (2 in `book-detail-query.test.ts`, pinning a history row's shape) → fixed | Verify R2 PASS, `audiobooks.spec.ts` too | Spec R1 CHANGES (a copy cleared on a text read answered 200; an edit to `docs/03-data-model.md` outside the plan) → both fixed | Schema R1 APPROVE | CI R1 cancelled by the next push | Audit R1 PASS | Verify R3 PASS | CI R2 PASS | Spec R2 APPROVE | Schema R2 APPROVE | UI R1 PASS (on the test database: development lacks migration 0057) | Follow-ups check APPROVE

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
