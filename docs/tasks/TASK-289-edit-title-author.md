---
id: TASK-289
title: 5.56 Your own title or author on a Hardcover book (2 of 3) — typing your own title or author
status: Ready
depends_on: [TASK-288]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the add under your own title with Hardcover's details, and the browser half's editing):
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
- [ ] AC-2: Given an edited title that matches a book you have by the same author, the result says it is in your library and the add reuses that book.
- [ ] AC-3: Given an empty title, the field says *Title is required* beneath it and nothing is sent.
- [ ] AC-4: Given a title changed on the sheet, the page behind it shows the new title once the sheet closes; Undo puts the old one back in both.
- [ ] AC-5: The edit fields: the UX floor (`docs/04-design.md` § 10) is met: labels above them, 44px controls on the phone, Esc closing the edit and not the sheet, errors tied to their field; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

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
