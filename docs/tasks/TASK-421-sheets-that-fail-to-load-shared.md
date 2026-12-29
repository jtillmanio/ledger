---
id: TASK-421
title: 6.107 A sheet that can't load says so where you pressed (1 of 2) — the shared way, the shell, Parked, the Library and Add
status: Ready
depends_on: []
size: M
model: opus
autonomy: attended
ui: true
lane: send
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-421 — 6.107 A sheet that can't load says so where you pressed (1 of 2) — the shared way, the shell, Parked, the Library and Add

## Goal

Losing the connection never takes away the page you were reading, and coming back online is enough to carry on.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.107 (M21; screen audit, batch Y). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The finding**, SA-96 in `docs/review/screen-audit.md` § *Every screen*, checked on `main` at `ef0dad9f`. `lazy()` and `dynamic()` remember a failed fetch until the page is reloaded, and nothing catches it but the page's `error.tsx`, or Next's own page where there is none (SA-02).
- **One shared helper**, in place of both: it catches the failure at the control, says so with *Retry*, and fetches again on the next press. `BookStatus.tsx`'s *Move in plan* and *All reads* do the first two by hand: start from them.
- **This task's files**, each with the sheet it opens: `ParkedRow.tsx` and `BookRowMenu.tsx` (plan, follow), `AddBooksButton.tsx`, `AddBooks.tsx` and `BookSearch.tsx` (Add, its plan picker, *Whole series*), `Undo.tsx` (the finish message's offers), `nav/MediaBar.tsx` (*Switch medium*).
- **For the plan gate:** whether a failed fetch of a chunk can be asked for again in the same page at all. The bundler keeps its own memory of a failed chunk, so measure it on a production build before choosing the helper's shape.
- Where the control is a menu item that closes, the message goes beside the menu's button. The finish message must keep its *Undo* whatever its offers do.
- `test/lazy-imports.test.ts` already watches these imports. Roadmap 6.4 (offline) covers queued saves, not this. TASK-234, TASK-311, TASK-321, TASK-371 and TASK-372 change some of these files.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim ; this part proves it for the sheets it names, TASK-422 for the rest):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11), on a production build: with no connection, pressing each
control that opens a sheet for the first time leaves the page as it was, says
beside the control that it couldn't load, and offers *Retry*; back online,
pressing it again, or *Retry*, opens the sheet with no reload; a test fails when
a sheet's code is fetched any other way.
- [ ] AC-2: With the chunk's request blocked, pressing each control named above leaves the page's `h1` and navigation in place, and focus on the control or its message.
- [ ] AC-3: Unblocking it and pressing again opens the sheet; *Retry* does the same.
- [ ] AC-4: With the connection up, the sheets open as before, with the same loading blocks, and the first load of no page grows.
- [ ] AC-5: Given the finish message with its offers' code blocked, *Undo* still works for its full time.
- [ ] AC-6: The message meets the UX floor (`docs/04-design.md` § 10): announced once, 44px *Retry* on a phone, never red on a dashboard; screenshots at each `ui.viewports` width.

## Out of scope

- The other sheets (TASK-422).
- Pages opened as sheets by the router (a book, an issue, a film).
- Working with no connection (roadmap 6.4).

## Files likely touched

- A shared helper in `src/components/`
- `src/components/ParkedRow.tsx`, `src/components/BookRowMenu.tsx`, `src/components/AddBooksButton.tsx`, `src/components/AddBooks.tsx`, `src/components/BookSearch.tsx`, `src/components/Undo.tsx`, `src/components/nav/MediaBar.tsx`

## Verification

- Automated: a unit test for the helper (fails once, then loads), `test/lazy-imports.test.ts`, and a browser test that blocks the chunk on Parked and on the Library.
- Manual: open Parked, turn off the network, press *Plan…* → expected: the list stays and a line says it couldn't load.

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
