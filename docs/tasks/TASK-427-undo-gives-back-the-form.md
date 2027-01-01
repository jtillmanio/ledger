---
id: TASK-427
title: 6.111 Adding again after an Undo works as it did the first time (2 of 2) — the note, and what you typed
status: Ready
depends_on: [TASK-426, TASK-372, TASK-379]
size: M
model: sonnet
autonomy: attended
ui: true
lane: send
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-427 — 6.111 Adding again after an Undo works as it did the first time (2 of 2) — the note, and what you typed

## Goal

Taking back an add puts you where you were before it, ready to correct one thing and add again.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.111 (M21; screen audit, batch AC). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` § *Add issues*, checked on `main` at `ef0dad9f`:
  - SA-102: `AddIssues.tsx` and `AddBooks.tsx` (two places: one book, and several) call `setNoteId(null)` after an add. *Undo* reopens the note in the database and doesn't give its id back to the page.
  - SA-103 (owner: put it back if the box is still empty): the lines, the chosen issues, or *By hand*'s fields are cleared after an add and stay empty after *Undo*.
- **Only if you haven't started on something new:** the box, the choice or the fields are empty, and the same way of adding is open. Otherwise *Undo* leaves the form alone and still gives the note back.
- What comes back is what was sent, choices included (*Use Thor*, a destination), so the second press needs no answers again. Series rules made by the first add stay (3.9).
- The *Undo* can be pressed after the page has gone: then it does what it does today.
- TASK-372 and TASK-379 change the add of a book and its undo; TASK-371 `AddIssues.tsx`.
- *From TASK-426 (6.111, PR #752):* what Add issues looks like now.
  - A searched row's choices are keyed `searched:<label>`, a typed one's `<line>:<label>` (`buildReview`), so what *Undo* gives back is `chosen` and `choices` together, or `text` and `choices`. Taking one issue out calls `forget` (`src/lib/bulk-review.ts`).
  - On *Search*, *Drop* is a button that removes the issue from `chosen`; a chosen result says *✓ Selected* until `waiting` has nothing for it, so choices put back make it *✓ Added* by themselves.
  - After a first add the issue and its series stay in the catalog, also once undone. The page reads its list of series when it loads, so check both: the same page, which can still ask about the series, and one loaded again, which doesn't.
  - `test/e2e/add-again.spec.ts` has the 12-issue run, its seeded Metron answer and the add, *Undo*, add round for both halves: extend it for the clauses left.
- *From TASK-426 (6.111, PR #752), open question for the plan:* pressing the toast's *Undo* on the run's page, after leaving Add issues, takes the issue back in the database, but the page shows it until it is read again: the undo in `AddIssues.tsx` updates its own state and never refreshes the page. Seen on the development app; the same code is on `main`. Should this task fix it, since it changes that undo?

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim ; this part proves the clauses on the note and what you typed, TASK-426 the rest):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11), from a note's *Resolve*, in Add issues and in Add books:
add, press *Undo*, and what you typed or chose is back; add again, and the
message says *inbox note resolved* and the note is gone from the Inbox; an issue
added at the end of a 12-issue run, undone and added again is number 13 both
times; a searched issue from a series not in the catalog asks *Add as a new
series*, and its row doesn't say *✓ Added* until it is answered.
- [ ] AC-2: Given ten pasted lines, one of them wrong, *Undo* shows all ten again and editing one and adding again adds the ten.
- [ ] AC-3: Given new text typed before *Undo* is pressed, that text stays.
- [ ] AC-4: Given a refused *Undo*, neither the form nor the note changes.
- [ ] AC-5: Given several books added at once from a note, then *Undo* and one added alone, the note is resolved by that one.
- [ ] AC-6: Both Adds meet the UX floor (`docs/04-design.md` § 10): what came back is announced once, and focus isn't moved; screenshots at each `ui.viewports` width.

## Out of scope

- Add on Watch and Music.
- The destination after an add.

## Files likely touched

- `src/components/AddIssues.tsx`, `src/components/AddBooks.tsx`, `src/components/BookSearch.tsx` or the *By hand* form, if they hold the fields

## Verification

- Automated: `test/add-issues-run.test.tsx`, `test/add-book-sheet.test.tsx`, `test/inbox.test.ts`; a browser test of the whole round for comics and for books.
- Manual: from a note, add a book by hand, *Undo* → expected: the fields are filled again; add → expected: *inbox note resolved*.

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
