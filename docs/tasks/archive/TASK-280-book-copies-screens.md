---
id: TASK-280
title: 5.53 Name your copies, and say which one you listened to (3 of 4) — your copies on the sheet and in the row menu
status: Done
depends_on: [TASK-279]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: c528b993
---

# TASK-280 — 5.53 Name your copies, and say which one you listened to (3 of 4) — your copies on the sheet and in the row menu

## Goal

On a book's sheet you can name a copy, add a second one, and remove one, each with Undo.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.53 Name your copies, and say which one you listened to (M17; owner intake 2026-12-18). Feature F-73, F-58. D-249. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 3 of 4** (`workflow.splitPolicy: split`). TASK-279 built the writes; TASK-281 asks which copy a listen was and ticks 5.53.
- **Today:** `src/components/OwnedToggles.tsx` draws two toggles on the sheet (`BookDetail.tsx`) and shares its write with the Library row's `⋯` (`BookRowMenu.tsx`, `useOwnedToggle`).
- **The sheet** lists the book's copies by format, each with its name and a menu to rename or remove it, and *Add a copy*. With one unnamed copy or none it reads as today. `InlineText` is the app's edit-in-place pattern.
- **The row menu** stays two toggles. For a book with several copies of a format, its toggle can't say which one to remove, so it opens the sheet instead (as TASK-278 drew it).
- The sheet follows its own writes: 3.5c (`docs/05-roadmap.md` § 3.5c) is open, so check what it has settled before adding local state.
- The browser suite is near its ceiling (D-161, 6 min a shard): prove in vitest what vitest can, keep new specs to what needs a browser, and read CI's `e2e-budget` summary.
- Decisions: D-249, D-132, D-152, D-157. Rules: `.claude/rules/ui.md`. Design: `design/mockups.html` § `bookdetail`, `blist` (TASK-278). Hard rule 6.
- *From TASK-278 (5.53, PR #508):* what the frames settle (`bookdetail`, `blist`): one unnamed copy keeps today's *Owned* line and its two toggles, with a grey *Name or add a copy* under them that opens the list in place. The list replaces the toggles once a copy has a name or a format has two: by format, each copy with its name (*No name* without one) and a `⋯` holding *Rename · Remove this copy*, then *Add a copy*. The Library row's menu item for a format with several copies is *Audiobook copies (2)…*, which opens the sheet.
- *From TASK-279 (5.53, PR #509):* the writes are on `/api/books/owned`: `POST { bookId, format, name }` adds a copy (`name` null for none), `PATCH { copyId, name }` renames, `PATCH { copyId, remove: true }` removes, each answering `{ change }`, which `PATCH { undo: change }` sends back (409 once something changed). A taken name is a 409 in the mockup's words, with the copy's `name`. `bookDetail` still answers formats, not copies: add them there. Two things the toggle's client (`OwnedToggles.tsx`) must handle once a copy can have a name: dropping one that has a name or a listen answers a `change` beside `prior`, and its Undo must send that, since `prior` would bring back an unnamed copy; and a toggle's own Undo posts `owned: false`, which would drop a copy named meanwhile. A drop with several copies is a 409.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the browser half's adding, renaming and removing. TASK-279 proves the data half, TASK-281 the finish):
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
- [x] AC-2: Given a book with one unnamed audiobook copy, *Add a copy* named *Full cast* lists two audiobook copies; Undo leaves one.
- [x] AC-3: Given a name another audiobook copy of the book has, the field says so beneath it and nothing is saved.
- [x] AC-4: Given a book with two audiobook copies, its Library `⋯` opens the sheet at its copies and writes nothing; with one, the toggle works as before.
- [x] AC-5: The sheet's copies: the UX floor (`docs/04-design.md` § 10) is met: each rename and remove control is named for its copy, targets are 44px on the phone, Esc cancels a rename and leaves the sheet open, focus returns to the copy's control; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- The finish's question and *All reads* (TASK-281).
- *I want it …* (TASK-284).
- Changing the Library's *Owned* filter or its line.

## Files likely touched

- `src/components/OwnedToggles.tsx`: the copies
- `src/components/BookDetail.tsx`, `src/components/BookRowMenu.tsx`: where they are drawn
- `src/db/queries.ts`: `bookDetail` answers the copies
- `src/app/globals.css`: their styles, tokens only
- `test/book-detail.test.tsx`, `test/e2e/book-detail.spec.ts`

## Verification

- Automated: `test/book-detail.test.tsx` (states and the refused name), `test/e2e/book-detail.spec.ts` (add, rename, remove, Undo at w390-light and w1280-light, axe).
- Manual: in `npm run dev`, open *Harry Potter and the Sorcerer's Stone* → add *Full cast* beside the copy you have → expected: both listed; Undo removes it.

## Follow-ups

- The phone tab row's Inbox count streams in after the row and moves *Progress* 8px; `book-detail.spec.ts`'s *opens with no layout shift* fails under `next dev` for it, before this task too → docs/05-roadmap.md § 6.43 (new; Check proposed) and its row in docs/06-tasklist.md
- A book's page loaded directly draws the last medium's nav, or Comics → docs/05-roadmap.md § 6.44 (new; Check proposed) and its row in docs/06-tasklist.md
- The Library row's `⋯` menu opens below the fold on the phone, and its items are 36px → docs/05-roadmap.md § 6.41
- What the finish's question can read: `bookDetail`'s `copies`, and the browser fixture → docs/tasks/TASK-281-listen-names-its-copy.md § Context
- The *Add a copy* form has no *I own it · I want it*, and the sheet reads owned copies alone → docs/tasks/TASK-284-collection-page.md § Context
- An unnamed wanted copy makes the toggle's write do nothing → not tracked: already in TASK-282 § Context, from TASK-279
- Focus on two rare paths in `BookCopies.tsx`: undoing an add while its copy is being renamed leaves focus on the page, and a save that lands while another form is open moves focus out of it → not tracked: nothing is lost or written wrong, and each takes a second action within a save or a toast
- `main` fails `test/hardcover-series.test.ts`: the series list from Hardcover read the dropped `owned_copies` → not tracked: fixed in PR #511, whose commit this branch carries until it merges

## Plan

Approved by the owner with the request ("approve plan with recommendations", 2026-12-18).

**Steps**

1. **Data.** `bookDetail` answers `copies` (`id`, `format`, `name`; owned ones, paper first, then in the order added). `listBooks` answers how many copies of each format (`copies`). `setOwned` answers the `change` of a copy it adds, as it already does for one it drops that had a name or a listen.
2. **The toggles' Undo** (`useOwnedToggle`): sends the `change` back when the write answered one, else `prior`. A refusal with several copies says the route's words, with no *Retry*.
3. **The sheet's copies** (`BookCopies.tsx`): with no named copy and at most one of each format, today's toggles and one button, *Name or add a copy* (*Add a copy* with none); otherwise the list by format, each copy's `⋯` holding *Rename · Remove this copy*, then *Add a copy* with its format and optional name. Each write shows once the server has it (the new copy's id and a taken name are its answers), refreshes the page and pushes a toast with Undo. A refused name is said under its field in grey and keeps the text. Esc closes the field, not the sheet, and focus goes back to the copy's `⋯`.
4. **The row menu**: a format with several copies reads *Audiobook copies (2)…* and opens `/book/{id}#copies`, where the sheet's copies take focus; one copy keeps its toggle.
5. Styles in `globals.css`, tokens only.

**Files**

- `src/components/BookCopies.tsx` (new, not in *Files likely touched*): the list and its forms, apart from `OwnedToggles.tsx` so 500 Library rows don't load them
- `src/components/OwnedToggles.tsx`: the toggles' Undo, the shared undo call
- `src/components/BookDetail.tsx`, `src/components/BookRowMenu.tsx`: where they are drawn
- `src/components/BookStatus.tsx`, `src/app/books/list/page.tsx` (not in the list): hand the row menu its counts
- `src/db/queries.ts`; `src/db/writes.ts` and `src/app/api/books/owned/route.ts` (not in the list): the toggle's `change`
- `src/app/globals.css`
- Tests: `test/book-detail.test.tsx`, `test/book-copies-ui.test.tsx` (new), `test/book-copies.test.ts`, `test/owned-copies.test.ts`, `test/e2e/book-detail.spec.ts`, `test/e2e/library-owned.spec.ts`
- `test/e2e/quarter-close.spec.ts` (added after approval: it leaned on books another spec left in its shard, and this task's new tests moved them)

No frame is redrawn: TASK-278 drew these in `bookdetail` and `blist`.

**Test strategy**

- AC-1 (this part) and AC-2: `test/e2e/book-detail.spec.ts`, one flow at w390-light and w1280-light that adds, renames and removes a copy, each with Undo; `test/book-copies-ui.test.tsx` for the requests and the Undo.
- AC-3: `test/book-copies-ui.test.tsx`: the refusal under the field, the text kept, no copy added.
- AC-4: `test/book-copies-ui.test.tsx` for the menu's items and its writes, `test/e2e/library-owned.spec.ts` for the sheet opening at its copies.
- AC-5: `test/e2e/book-detail.spec.ts`, one floor test over the six `ui.viewports` widths, light and dark, with axe, contrast, sizes, `--danger` and screenshots.

**Risks**

- The sheet's heading takes focus as it opens (`useSheetFocus`), so the copies must take it after.
- The rows behind the sheet are drawn by the server: the copies follow their own writes and take the server's on the refresh (3.5c has settled nothing to build on yet).

**Size check**: 10 source files, over the 8-file line. Kept whole: it is already part 3 of 4, and four of the files are pass-throughs or a comment.

## Review log

Verify R1 PASS (one browser test fails with and without this change: 6.43) | Schema R1 APPROVE | Spec R1 CHANGES (AC-5: the list took a pressed toggle's place and its focus) | CI R1 FAIL (quarter-close.spec.ts:286, w390-light and w1280-light: its fixture had nothing to suggest and leaned on another spec's books) → both fixed | Verify R2 PASS (same one) | Spec R2 APPROVE | CI R2 PASS | Audit R1 CHANGES (AC-5: dark contrast unproven) → dark pass added, with two small fixes from Spec R2 | UI R1 PASS (on the test database: development lacks TASK-279's migration) | Verify R3 PASS (same one) | Audit R2 PASS | Spec R3 APPROVE, follow-ups too | CI R3 PASS

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 3
- First-pass AC FAILs: 1 (AC-5)
- Plan revisions after approval: 1 (`test/e2e/quarter-close.spec.ts`)
