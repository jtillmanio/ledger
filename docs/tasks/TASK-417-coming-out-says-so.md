---
id: TASK-417
title: 6.105 A book on *Coming out* says so
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
lane: books
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-417 — 6.105 A book on *Coming out* says so

## Goal

A book you're waiting for says when it comes out, and Add never offers what it won't do.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.105 (M21; screen audit, batch W). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` § *Coming out*, checked on `main` at `ef0dad9f`:
  - SA-73: `planWords` in `BookDetail.tsx` reads a missing status as *to read* and `bookFacts` doesn't read the release date. Read it, and say the date as the list does, at its stored precision (*2027*, *Jan 2027*, *12 Jan 2027*).
  - SA-74: `BookSearch.tsx` and `AddBooks.tsx` offer *Add to Coming out* for a book with a status. D-162 decided the add changes nothing; the owner chose to say where the book is instead of the button.
- **Coming out is a book with no status and a release date ahead** (5.7, D-162); a date that has passed is another case. The plan says what the sheet shows then, from the list's own rule, not a new one.
- Pressing *To read* on such a book still works as it does today. An `unlisted` book (5.42) isn't the same as one with no status: keep its own words.
- The words for a place already exist: `placeTag` in `src/lib/format.ts`. Use them in Add.
- TASK-322 changes `BookDetail.tsx` and `queries.ts`, TASK-372 the two Add files.
- Rules: `.claude/rules/schema.md` (release dates), `.claude/rules/ui.md`; design `design/mockups.html` § `releases`, `bookdetail`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
given a book on *Coming out* for 12 Jan 2027, its sheet and its page say *Coming
out · 12 Jan 2027* where the badge is, with no status pressed; given a book on
Someday, Add with *Coming out* chosen says *On Someday* and has no *Add to Coming
out* for it.
- [ ] AC-2: Given dates known to the year, the month and the day, the sheet says each as the list does.
- [ ] AC-3: Given a book with a status and a release date, the sheet says its status as today.
- [ ] AC-4: In Add with *Coming out* chosen: a book being read, one planned for a quarter, one read and one on Someday each say so; one already on *Coming out* says that; a new book keeps its button.
- [ ] AC-5: With any other destination chosen, Add is as today.
- [ ] AC-6: The sheet and Add meet the UX floor (`docs/04-design.md` § 10); screenshots at each `ui.viewports` width.

## Out of scope

- Moving a book from Someday to *Coming out*.
- Checking or changing release dates.

## Files likely touched

- `src/db/queries.ts` (`bookFacts`) or the module it moved to, `src/components/BookDetail.tsx`, `src/components/BookStatus.tsx` if it presses *To read*
- `src/components/BookSearch.tsx`, `src/components/AddBooks.tsx`

## Verification

- Automated: `test/book-detail-query.test.ts`, `test/book-detail.test.tsx`, `test/add-book-sheet.test.tsx`, `test/e2e/releases.spec.ts`.
- Manual: open a book from *Coming out* → expected: *Coming out* and its date, no *Someday*.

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
