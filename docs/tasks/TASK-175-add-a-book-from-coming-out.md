---
id: TASK-175
title: 5.28 Add a book from Coming out
status: Review
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: bff42e24
---

# TASK-175 — 5.28 Add a book from Coming out

## Goal

Coming out has its own *Add a book*, which opens Add books over the page already set to *Coming out* with its date field, so a book you're waiting for is added without leaving the page or choosing *Coming out* again.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.28 (its **Check** is AC-1, verbatim; the Check is still *proposed*: the owner agrees it by merging or edits it first). Owner intake, 2026-12-02: *Add to coming out from coming out page.* Not a cutover gate.
- Today: `/books/releases` (`src/app/books/releases/page.tsx`, 5.7, D-35) has no add control once it lists a book, and its empty state's *Add a book* (`EmptySlate`) links to `/books/add` on its default destination.
- `AddBooksButton` (`src/components/AddBooksButton.tsx`, 1.4c) opens Add books as a sheet over the page with a `target`; `AddBooks` (`src/components/AddBooks.tsx`) already has a `{ kind: "release" }` target (5.7), which shows the release date field, and *Paste a list* switches a release target to Someday (release is Search and By hand only).
- The sheet's add writes the book and its release; the page must show it without a reload (`router.refresh()` after the add, as other sheets do), and the add's toast already carries Undo.
- Screen: `releases` in `design/mockups.html` (360 populated and empty, 834, desktop) and `add`'s fourth phone frame (*By hand* with *Coming out*); the header's *Add a book* is new: the `releases` frames are redrawn (`ui.redrawFiles`).
- Test pattern: `test/e2e/releases.spec.ts`.
- Rules: `.claude/rules/ui.md`; the UX floor (`docs/04-design.md` § 10).

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) in the browser (0.11) at 390 and 1280px: on `/books/releases` with books listed, *Add a book* opens the sheet with *Coming out* pressed and the release date field shown; a book added By hand with a date next month lists under that month once the sheet closes, and Undo removes it; with nothing listed, the empty state's *Add a book* opens the same sheet, not `/books/add`; focus returns to the button; axe passes.
- [x] AC-2: A book added from the sheet with *No date yet* lists under *No date yet* once the sheet closes, without a reload.
- [x] AC-3: Switching the sheet to *Paste a list* behaves as Add books does today from anywhere else (expected: the target falls back as 5.7 made it; nothing new).
- [x] AC-4: Coming out meets the UX floor (`docs/04-design.md` § 10): *Add a book* is a real button with a name, 44px on the phone, the empty state keeps one primary action, and screenshots at each `ui.viewports` width.

## Out of scope

- *Got it* and *Remove* on a row (5.7, 5.7b): unchanged.
- Release dates on books already in the Library: editing a date is the book sheet's.
- Paste a list with release dates.

## Files likely touched

- `src/app/books/releases/page.tsx`: the header's button and the empty state's
- `src/components/EmptySlate.tsx`: only if it can't hold a button in place of a link
- `test/e2e/releases.spec.ts`: AC-1 to AC-3
- `design/mockups.html`, `design/mockups-index.md` (`releases` frames; `ui.redrawFiles`)

## Verification

- Automated: `test/e2e/releases.spec.ts` gains AC-1 to AC-3 at 390 and 1280px with axe.
- Manual: on `/books/releases`, *Add a book*, By hand with a date next month → expected: it lists under that month once the sheet closes; Undo → gone.

## Follow-ups

- Loading always draws *Add a book*'s box beside the heading, so a page that loads empty (its action in the slate) shifts the header slightly (spec-reviewer, not blocking) → not tracked: loading can't know the list's length; the populated page, the common case, keeps its geometry.
- With *No date yet* ticked, the release date field stays enabled (ui-verifier) → not tracked: 5.7's `ReleaseDate` as designed; typing a day unticks *No date yet*, and the add lands under *No date yet* as it should.

## Plan

Approved 2026-12-03 (owner pre-approved the plan and its recommendations at the session's start).

### Steps

1. `src/app/books/releases/page.tsx`: the heading and *Add a book* share a header row (`.rel-head`); the button is
   `AddBooksButton` with `target={{ kind: "release" }}`, label *Add a book*, `btn sec sm` (each row's *Got it* is
   the screen's primary blue verb, so the header's is secondary, as the Library's *Add books* is). The empty
   state's action is the same button through `EmptySlate`'s `action`, `btn sm` (its one primary action). Add
   books in a sheet already refreshes the page after an add and after its Undo, and *Paste a list* already
   falls back from Coming out to Someday (5.7): no change to `AddBooks`.
2. `src/app/globals.css`: `.rel-head` a wrapping flex row, the heading taking the free space; `.rel-add` 44px on a
   phone, 32px from 768px (as *Got it*).
3. `src/app/books/releases/loading.tsx`: the header row with a placeholder for the button beside the heading's
   bar, so the loaded header doesn't jump.
4. Tests (below), then `design/mockups.html` `releases` frames redrawn: the header's *Add a book* on the 360
   populated, 834 and desktop frames; the empty frame's action a `<button>`; a *Task 5.28 (TASK-175)* note.
   `design/mockups-index.md`'s `releases` row says so.

### Files

- `src/app/books/releases/page.tsx`: the header's button and the empty state's
- `src/app/globals.css`: `.rel-head`, `.rel-add` (not in Files likely touched)
- `src/app/books/releases/loading.tsx`: the button's placeholder (not in Files likely touched)
- `test/releases.test.ts`: the empty state's action is a dialog button now; the populated header has one (not in Files likely touched)
- `test/e2e/releases.spec.ts`: AC-1 to AC-4
- `design/mockups.html`, `design/mockups-index.md`: `releases` redrawn (`ui.redrawFiles`)

`src/components/EmptySlate.tsx` needs no change: it already takes `action`.

### Test strategy

- AC-1: `test/e2e/releases.spec.ts` › "5.28 AC-1: Add a book opens the sheet on Coming out; By hand next month lists
  under that month, Undo removes it, focus returns" and "5.28 AC-1: the empty state's Add a book opens the same
  sheet, not /books/add", both `@at-w390-light` and `@at-w1280-light`, axe with the sheet open.
- AC-2: "5.28 AC-2: No date yet lists under No date yet without a reload" (390 and 1280).
- AC-3: "5.28 AC-3: Paste a list falls back to Someday as 5.7 made it" (390).
- AC-4: "5.28 AC-4: Add a book is a real, named button, 44px on a phone; the empty state keeps one action" (`@floor`,
  every width, screenshots `5.28-releases-add`, `5.28-releases-empty`); `test/releases.test.ts` "empty: …" and
  "the header's Add a book …" pin the markup.

**Risks**: Undo is pressed after the sheet closes; the toast is the app's (`UndoProvider`), outside the sheet.

**Follow-ups**: none at plan.

## Review log

- Verify R1 PASS (tsc, lint, test:no-e2e; releases.spec.ts at w390-light and w1280-light, status.spec.ts) | CI R1 PASS (every area, 10 shards) | Audit R1 PASS (7 tests, each fails on base) | Spec R1 APPROVE | UI R1 PASS (six widths; empty state left to CI, unreachable on dev data) | Claude PR review: no issues

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
