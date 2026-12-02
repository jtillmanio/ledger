---
id: TASK-175
title: 5.28 Add a book from Coming out
status: Draft
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) in the browser (0.11) at 390 and 1280px: on `/books/releases` with books listed, *Add a book* opens the sheet with *Coming out* pressed and the release date field shown; a book added By hand with a date next month lists under that month once the sheet closes, and Undo removes it; with nothing listed, the empty state's *Add a book* opens the same sheet, not `/books/add`; focus returns to the button; axe passes.
- [ ] AC-2: A book added from the sheet with *No date yet* lists under *No date yet* once the sheet closes, without a reload.
- [ ] AC-3: Switching the sheet to *Paste a list* behaves as Add books does today from anywhere else (expected: the target falls back as 5.7 made it; nothing new).
- [ ] AC-4: Coming out meets the UX floor (`docs/04-design.md` § 10): *Add a book* is a real button with a name, 44px on the phone, the empty state keeps one primary action, and screenshots at each `ui.viewports` width.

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
