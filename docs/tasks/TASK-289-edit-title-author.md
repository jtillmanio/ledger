---
id: TASK-289
title: 5.56 Your own title or author on a Hardcover book (2 of 3) — typing your own title or author
status: Review
depends_on: [TASK-288]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: ba48f6a6
---

# TASK-289 — 5.56 Your own title or author on a Hardcover book (2 of 3) — typing your own title or author

## Goal

You can change a Hardcover result's title or author before adding it, and any book's later on its sheet.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.56 Your own title or author on a Hardcover book (M17; owner intake 2026-12-18). Feature F-15. D-251. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 3** (`workflow.splitPolicy: split`). TASK-288 built the rules; TASK-290 tells you when a source differs.
- **At the add:** a Hardcover result in `BookSearch.tsx` gains *Edit title or author*, opening two fields filled from the result. The add sends both names, yours and Hardcover's (`HardcoverItem`, `src/db/writes.ts`), so the source's is recorded. Unchanged fields record nothing as yours.
- **On the sheet:** `BookDetail.tsx` edits the title and author in place (`InlineText`: Enter saves, Esc leaves it, a failure puts it back with *Retry*), with Undo. *Use Hardcover's* and *Use Calibre's* show only for a name that is yours and differs.
- **Roadmap 3.1** (inline editing, open) lists a book's `title` among its fields: this is that write, and 3.1 carries a note saying so.
- **Draw it first:** the `add` and `bookdetail` frames, phone, tablet and desktop.
- The browser suite is near its ceiling (D-161, 6 min a shard): prove in vitest what vitest can, keep new specs to what needs a browser, and read CI's `e2e-budget` summary.
- Decisions: D-251, D-61, D-94, D-157. Rules: `.claude/rules/ui.md`. Design: `design/mockups.html` § `add`, `bookdetail`. Hard rule 6.
- *From TASK-288 (5.56, PR #525):* the data layer is built (D-264). The add takes Hardcover's name beside yours: `HardcoverItem.hardcoverTitle` / `hardcoverAuthor` (`src/db/writes.ts`; a field equal to Hardcover's, or left out, marks nothing), so this task's route sends both. The sheet's writes exist: `setBookName` (answers `empty`, `taken` naming the book, or `same`), `useSourceName` (*Use Hardcover's* / *Use Calibre's*, null when there is nothing to take) and `undoBookName` (false once the name has moved on); the routes and an undo-token check are this task's.
- *From TASK-288 (5.56, PR #525), open question for the plan:* a name typed on the sheet for a book Calibre doesn't have yet records no source name, so a later sync can't find it by its old name and could create a second book. Seed a `hardcover` row from the name before the edit when the book has a `hardcover_id`? (It may be the workbook's spelling, not Hardcover's.) Also: `setBookName` seeds the `calibre` row's author from the Ledger's spelling; where it differs from Calibre's only in punctuation (*J.K.* / *J. K.*), the first sync rewrites the row once and clears `hidden`.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the add under your own title with Hardcover's details, and the browser half's editing):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: adding Hardcover's *Harry Potter and the Philosopher's Stone*
under *Harry Potter and the Sorcerer's Stone* saves your title with
Hardcover's id, cover and pages. A sync carrying the book under
Hardcover's title links its Calibre id to that book, creates none and
leaves your title. The difference is listed until *Keep mine*, is not
listed after the next sync with the same name, and is listed again when
Calibre's title changes. *Use Calibre's* takes Calibre's title, and later
syncs update it as they do today; its Undo puts yours back. A book whose
name you never typed follows Calibre as now. In the browser (0.11) at 390
and 1280px: the title is edited before the add and on the sheet, the
Inbox row opens the list and goes once it is empty; axe passes.
- [x] AC-2: Given an edited title that matches a book you have by the same author, the result says it is in your library and the add reuses that book.
- [x] AC-3: Given an empty title, the field says *Title is required* beneath it and nothing is sent.
- [x] AC-4: Given a title changed on the sheet, the page behind it shows the new title once the sheet closes; Undo puts the old one back in both.
- [x] AC-5: The edit fields: the UX floor (`docs/04-design.md` § 10) is met: labels above them, 44px controls on the phone, Esc closing the edit and not the sheet, errors tied to their field; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- The difference notice and the Inbox row (TASK-290).
- The rest of 3.1's fields.
- Editing inside 5.55's whole-series list.

## Files likely touched

- `src/components/BookSearch.tsx`, `src/components/AddBooks.tsx`: the fields at the add
- `src/components/BookDetail.tsx`: the fields on the sheet
- `src/app/api/books/route.ts` and the book write's route
- `design/mockups.html`, `design/mockups-index.md`
- `test/add-book.test.ts`, `test/book-detail.test.tsx`, `test/e2e/book-detail.spec.ts`

## Verification

- Automated: `test/add-book.test.ts` (both names saved), `test/book-detail.test.tsx`, one flow in `test/e2e/book-detail.spec.ts` with axe.
- Manual: in `npm run dev`, search *Philosopher's Stone*, change it to *Sorcerer's Stone*, add → expected: your title with Hardcover's cover and pages.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Candidate decision (amends D-264 (2)): a name typed on the sheet for a book with a Hardcover id and no Calibre id keeps the name it had as its `hardcover` row (approved at plan) → docs/review/decisions.md § D-266
- Candidate decision: the book's own author respelled is refused, saying the spelling on file, and an add uses it (found in review) → docs/OWNER-CHECKLIST.md § Approvals from follow-ups
- An add (Search, By hand, a paste) with an author in no Latin letter saves them under the shared id `unknown`, so two such authors become one; the sheet's typed edit refuses such a name, *Use Calibre's* doesn't → not tracked: older than this task, and rare; say if you add such authors
- A book with no author can't have its title changed on the sheet without giving it an author, since a book is its title and author (D-61) → not tracked: TASK-288's rule, kept

## Plan

_Approved by the owner at the start of the session ("approve plan with recommendations"), 2026-12-22._

**Recommendations taken**

- One form for both places: *Title* and *Author*, labels above, Enter saves, Esc or *Cancel* leaves. `InlineText` has no label above its field and puts an empty required text back silently, so it can't meet AC-3 and AC-5. A save that fails keeps what was typed and *Save* reads *Retry*, as the sheet's note does.
- *Use Hardcover's* / *Use Calibre's* sit under their own field in the sheet's form, with the source's name. The notice on the sheet stays TASK-290's. They show for a hidden difference too (*Keep mine* hides the notice, not the way back).
- TASK-288's open question: yes, seed. A name typed on the sheet for a book with a Hardcover id and no Calibre id records the name it had as its `hardcover` row (never over one the add wrote), so a later sync finds the book and makes no second one.
- TASK-288's punctuation note (*J.K.* / *J. K.*): left as it is; one rewrite at the first sync, nothing lost.
- Not split again though it passes 8 files: it is 2 of 3 already, has no migration, and the two halves share the form and the routes.

**Steps**

1. Redraw `add` and `bookdetail` (phone, tablet, desktop).
2. `src/db/writes.ts`: `setBookName` seeds the `hardcover` row. `src/db/queries.ts`: `bookDetail` answers `names`, the sources' differing names, hidden ones included.
3. `parseHardcover` reads `hardcoverTitle` and `hardcoverAuthor`, so `POST /api/books` and `/api/books/bulk` save both names.
4. Routes: `POST /api/books/match` (is this title and author yours already?), `POST` and `DELETE /api/books/name` (type, take a source's, undo; the undo's token is checked).
5. `NameFields` (the form), then *Edit title or author* on a Hardcover result; the edit goes with *Add to*, *Year or quarter…* and the checkbox.
6. `BookName` (the sheet's hero, client): the form, the sources' names, Undo.

**Files:** `design/mockups.html`, `design/mockups-index.md`, `src/db/writes.ts`, `src/db/queries.ts`, `src/lib/book-items.ts`, `src/lib/book-choice.ts`, `src/app/api/books/match/route.ts` (new), `src/app/api/books/name/route.ts` (new), `src/app/api/books/route.ts` (its shape), `src/components/NameFields.tsx` (new), `src/components/BookName.tsx` (new), `src/components/BookSearch.tsx`, `src/components/AddBooks.tsx`, `src/components/BookDetail.tsx`, `src/app/globals.css`, `.claude/rules/schema.md` (the seeded row), the tests below.

**Test strategy**

- AC-1: `test/add-book.test.ts` (both names saved, single and bulk), `test/own-title.test.ts` (the sync half, and the seeded row), `test/e2e/book-detail.spec.ts` (add under your title, then edit on the sheet, 390 and 1280px, axe). The Inbox row is TASK-290's.
- AC-2: `test/add-book.test.ts` (match answers the book; the add reuses it), `test/add-book-sheet.test.tsx` (the result says so).
- AC-3: `test/add-book-sheet.test.tsx`, `test/book-detail.test.tsx`.
- AC-4: `test/e2e/book-detail.spec.ts`.
- AC-5: `test/e2e/book-detail.spec.ts` at every `ui.viewports` width, light and dark; ui-verifier.

**Risks:** the hero gains a row, so the loading skeleton must hold its place (CLS test).

**Follow-ups:** the seeded row changes D-264 (2): a candidate decision.

## Review log

Verify R1 FAIL(4 mockup frame counts) → R2 PASS (the two files; the rest of the suite had passed) | Browser specs R1 FAIL(3: a class name used twice, two test slips) → R2 PASS | Spec R1 CHANGES (an author respelled said it saved and hadn't) → R2 CHANGES (a title-only edit could mark the author yours) → fixed | Schema R1 CHANGES (the same, and it bypassed D-61's check) → R2 CHANGES (as spec's R2) → fixed | Audit R1 PASS | UI: the browser specs at every width, light and dark, and their screenshots read by the implementer; ui-verifier not run (the worktree may not read `.env`), so not independent

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
