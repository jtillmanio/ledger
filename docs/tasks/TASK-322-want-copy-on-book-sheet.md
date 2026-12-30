---
id: TASK-322
title: 5.54b Want a copy from a book's menu and its sheet (2 of 2) — the book's sheet
status: Ready
depends_on: [TASK-321]
size: M
model: sonnet
autonomy: attended
ui: true
lane: books
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-322 — 5.54b Want a copy from a book's menu and its sheet (2 of 2) — the book's sheet

## Goal

A book's sheet shows the copies you want beside the ones you own, and lets you want another edition of a book you have.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.54b (M17; from TASK-284, PR #522). Feature F-73. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 2.** Its merge ticks 5.54b.
- **The read** is `bookDetail` (`src/db/book-detail-queries.ts`), whose copies are the owned ones. A copy gains its `state`; `owned` keeps counting owned copies alone.
- **The sheet's copies** are `src/components/BookCopies.tsx`: the two toggles while nothing has a name, else the list, and `CopyForm`, whose comment says wanting is 5.54's. The words for the format items are TASK-321's.
- **Readers of those copies that must stay owned-only:** `src/components/WhichCopy.tsx`, since a listen can name only an audiobook you own, and `COPIES` counts in the Library's menu.
- **The server's rule:** no unnamed wanted copy beside an owned one of its format (`wantCopy` refuses). So *I want it* on a format you own needs a name, and the form says that under the field before sending.
- *Got it* on a wanted copy lives on the Collection page (`gotCopy`). **Ask at plan time** whether the sheet's wanted row offers it too (proposed yes: it is one existing write).
- Decisions: D-249, D-258, D-132. Rules: `.claude/rules/schema.md`, `.claude/rules/ui.md`. Design: `design/mockups.html` § `bookdetail`.
- *Settled in the lanes PR, so don't ask again:* yes, the sheet's wanted row offers *Got it*.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the sheet and `bookDetail`):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: for a book with no copies, *I want it on paper* in the row
menu writes one wanted paper copy and no `book_status` or `reading_plan`
row, the menu then offers *I don't want it on paper*, and Undo removes the
copy; for a book owned on paper the menu offers no *I want it on paper*
and still offers *I want the audiobook*; the sheet offers the same for the
audiobook, and *I don't want the audiobook* removes the wanted copy, each
with Undo; `bookDetail` answers a wanted
copy with its state, and the Library's *Physical* filter leaves it out;
*Add a copy* on *I want it* with a name, for a book owned on paper, keeps
the owned copy and lists the named one as *Wanted*; the empty *Want* tab
names the Library's ⋯. In the browser (0.11) at 390 and 1280px: a book
wanted from its row menu is on the Collection's *Want*; axe passes.
- [ ] AC-2: Given a book owned on paper, *Add a copy* on *I want it* with no name sends nothing and says a name is needed, with the form still open.
- [ ] AC-3: Given a wanted audiobook and no owned one, finishing a listen offers no copy to name.
- [ ] AC-4: Given a wanted copy, *Remove this copy* takes it off, and Undo puts it back as wanted with its name.
- [ ] AC-5: The sheet meets the UX floor (`docs/04-design.md` § 10): *Wanted* is text in a grey tag, *I own it · I want it* is a real radio group with a name, 44px on the phone, focus returns as it does for owned copies, contrast holds in light and dark; screenshots at each `ui.viewports` width.

## Out of scope

- Renaming a wanted copy: `renameCopy` acts on owned ones alone.
- The Collection page.

## Files likely touched

- `src/db/book-detail-queries.ts`: `bookDetail`
- `src/components/BookCopies.tsx`, `src/components/OwnedToggles.tsx`, `src/components/BookDetail.tsx`, `src/components/WhichCopy.tsx`
- `src/app/globals.css`, `design/mockups.html`
- `test/book-detail-query.test.ts`, `test/book-copies-ui.test.tsx`, `test/e2e/book-detail.spec.ts`

## Verification

- Automated: `test/book-detail-query.test.ts` (a copy's state), `test/book-copies-ui.test.tsx` (the tag, the form, its refusal), one flow in `test/e2e/book-detail.spec.ts` with axe.
- Manual: in `npm run dev`, on a book you own, add a copy you want named *Folio* → expected: it is listed as *Wanted* under the one you own.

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
