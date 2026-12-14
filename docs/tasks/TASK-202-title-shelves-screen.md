---
id: TASK-202
title: 8.6 Title shelves (2 of 2) — watch shelves on screen, and Add these to a shelf… on the list
status: Ready
depends_on: [TASK-201, TASK-190, TASK-191]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-202 — 8.6 Title shelves (2 of 2) — watch shelves on screen, and Add these to a shelf… on the list

## Goal

You can see your watch shelves, open one with its films and shows in your order with their notes, and put everything a filtered list shows onto a shelf.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.6 Title shelves (M24). Feature F-34. Its **Check:** is AC-1, verbatim.
- **Split, 2 of 2**; its merge ticks 8.6.
- **The same UI as book shelves** (`src/app/books/shelves/page.tsx`, `src/app/books/shelves/[id]/page.tsx`, `src/components/ShelfList.tsx`, `src/components/ShelfBooks.tsx`, `src/components/NewShelf.tsx`): description, per-title note, reorder. Frame B30 (`design/MR-B2-Watch-screens-2.dc.html`) draws watch shelves; where they live (proposed `/watch/shelves`) and whether watch's nav gains *Shelves* are the plan's.
- *From TASK-201 (8.6, PR #479):* the writes are built, under `/api/watch/shelves` (`GET` the picker's shelves, `POST { name }` a new shelf, `POST { titleIds, shelfId | newShelf }` *Add these…*, `PATCH { undo }`) and `/api/watch/shelves/[id]` (`PATCH` description, `{ titleId, note | to | remove }` and `{ undo }`, `DELETE` a new shelf's undo); reads are `titleShelves` and `titleShelfDetail` in `src/db/watch-queries.ts`. D-229 records the name rule and the 400. Rename and delete (5.49) are not written for title shelves: the entry doesn't ask for them, so the screen offers neither unless the owner adds them.
- **Add these to a shelf…** on the filtered list (frame B18, `design/MR-B2-Watch-screens-1.dc.html`), with a shelf picker and *New shelf…*, and one toast with one Undo.
- **A shelf or a view:** a shelf is yours and changes only when you change it; a saved view keeps itself current (the entry). The copy says so where you choose.
- Decisions: D-159, D-177. Design: B18, B30.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser: a shelf holding a film and a show renders both, in shelf order, each with its note. TASK-201 proves the data; this part's merge ticks 8.6):
test that a book cannot be added to a title shelf, and vice versa.
A shelf holding a film and a show renders both, in shelf order, each with its
note. *Add these to a shelf…* on a list filtered to three titles adds three
`shelf_titles` rows in list order, Undo removes all three, and a title added
to the catalog afterwards does not join the shelf.
- [ ] AC-2: On the list filtered to three titles, *Add these to a shelf…* → *New shelf…* named *Nolan* makes the shelf with the three in list order, and the toast's Undo removes them.
- [ ] AC-3: *Add to shelf…* on a title's sheet lists title shelves only, never book shelves.
- [ ] AC-4: Reordering a shelf's titles keeps the new order after a reload.
- [ ] AC-5: Watch shelves meet the UX floor (`docs/04-design.md` § 10. The UX floor): no shelves and an empty shelf drawn, loading and error, reorder by keyboard as well as drag, every control real with a name and ≥ 24px, contrast in light and dark, screenshots at each `ui.viewports` width.

## Out of scope

- Following a title shelf (2.2c follows book shelves only).

## Files likely touched

- `src/app/watch/shelves/page.tsx` (new), `src/app/watch/shelves/[id]/page.tsx` (new) — the list and a shelf
- `src/components/ShelfTitles.tsx` (new), `src/components/ShelfList.tsx` — titles
- `src/app/watch/list/page.tsx`, `src/components/TitleDetail.tsx` — *Add these to a shelf…*, *Add to shelf…*
- `test/e2e/title-shelves.spec.ts` (new)

## Verification

- Automated: `test/e2e/title-shelves.spec.ts`.
- Manual: `npm run dev` at 360px → expected: B30's shelf and B18's action.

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
