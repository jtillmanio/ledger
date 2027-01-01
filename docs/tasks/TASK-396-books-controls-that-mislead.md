---
id: TASK-396
title: 6.87 Books controls say what is so
status: Ready
depends_on: [TASK-435]
size: S
model: sonnet
autonomy: attended
ui: true
lane: books
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-396 — 6.87 Books controls say what is so

## Goal

Plan offers *Move* only where a book can move and room only where there is time left, and a book's page always sits under Books.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.87 (M21; screen audit, batch E). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` § *2. Books, daily use*, checked on `main` at `ef0dad9f`:
  - SA-13: `PlanQuarterRows.tsx` draws *Move* on every row. `PlanPicker.tsx` then refuses a book in hand: *Only a book on your to-read list, or one you've read, can be planned*, with only *Close*. The audit left the choice open. Proposed: the button goes, because the write refuses the move too and 1.21 keeps a book in hand where it is. **Settle at the plan gate.**
  - SA-14: `mediumOf` (`src/lib/last-medium.ts`) reads the first part of the address, and `/book/…` isn't `/books/…`. The bar, rail, sidebar and frame all use it, and so does `src/proxy.ts`, which remembers the medium: after this, opening a book counts as using Books.
  - SA-16: `PlanRail.tsx` prints `{kWords(-over)} room` for any quarter that isn't over capacity, the ended ones too. A quarter that ended over still says by how much.
- **The rail's blocks** open the same picker on a tap, and a drag moves a book. It already knows the books in hand (`inHand`): say in the plan what a tap on one does.
- TASK-231 (Ready, PR #663) adds music to `MEDIA`; its pages are all under `/music`.
- `test/redirect.test.ts` covers the proxy's cookie.
- Rules: `.claude/rules/ui.md`; design `design/mockups.html` § `plan`, `design/Plan Rail Spec.dc.html`; `docs/04-design.md` § 6 and § 10. Decisions: D-203 (the current year counts the time left), D-210.
- *Settled in the lanes PR, so don't ask again:* *Move* isn't drawn for a book in hand. TASK-435 makes SA-14's change to `mediumOf` first, so this task depends on it: check that it holds, and leave `last-medium.ts` alone.
- *From TASK-435 (6.44, PR #688):* `mediumOf` answers `books` for `/book/{id}`. `test/redirect.test.ts` holds it (*a book's own page is Books'* and *sets books for a book's own page, over comics*), and so does `test/e2e/shell.spec.ts` (*a book opened directly, with no medium cookie, names Books…*). So AC-3, and the *shows the Books menu* part of AC-1, need only a check. Still this task's: AC-1's browser check that `/` then opens Books (it does so already, seen by hand).
- *From TASK-420 (6.106, PR #750):* Undo of a move made from a rail block or stack leaves focus where it was: `PlanRail.tsx`'s own return of focus covers only the move.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 390 and 1280px: on `/books/plan`, a planned book being
read or listened to has no *Move*, and a To read book beside it has; `/book/<id>`
opened directly, with Comics used last, shows the Books menu, and `/` then opens
Books; with today in Q4, Q1 to Q3's columns say no *room* and Q4's does; axe
passes.
- [ ] AC-2: No control on `/books/plan` opens the sheet that says *Only a book on your to-read list, or one you've read, can be planned*, for a book Reading or Listening, by its row or its block on the rail.
- [ ] AC-3: `mediumOf("/book/x")` is `books`; `/inbox`, `/settings` and `/progress` still belong to no medium.
- [ ] AC-4: An ended quarter that finished over its capacity still says *over 40k*, and shows the words planned as before.
- [ ] AC-5: The changed parts meet the UX floor (`docs/04-design.md` § 10): a row without *Move* keeps its height and lines up with its neighbours; screenshots at each `ui.viewports` width.

## Out of scope

- Letting a book in hand be moved to another quarter.
- What an ended quarter's books do next (5.35, 5.68).
- The other small faults on Plan (TASK-397).

## Files likely touched

- `src/components/PlanQuarterRows.tsx`, `src/components/PlanRail.tsx`
- `src/lib/last-medium.ts`

## Verification

- Automated: `test/e2e/plan-quarters.spec.ts`, `test/e2e/plan-rail.spec.ts` (the room), `test/e2e/shell.spec.ts` (a book opened directly), `test/redirect.test.ts`.
- Manual: use Comics, then open a book from a bookmark → expected: the Books menu.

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
