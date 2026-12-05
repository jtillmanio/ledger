---
id: TASK-201
title: 8.6 Title shelves (1 of 2) — the writes, the kind guard, and Add these to a shelf as one write
status: Ready
depends_on: [TASK-182, TASK-188]
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-201 — 8.6 Title shelves (1 of 2) — the writes, the kind guard, and Add these to a shelf as one write

## Goal

Shelves can hold films and shows in your own order with a note each, a book can't go on a title shelf nor a title on a book shelf, and what a filtered list shows can go on a shelf in one write you can undo.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.6 Title shelves (M24). Feature F-34. Its **Check:** is AC-1, verbatim.
- **Split, 1 of 2** (the writes and a bulk add with its undo, then shelf pages and a list action, are API and UI across more than eight files).
- **As book shelves are** (5.1: `createShelf`, `moveOnShelf`, the note and the name refusal in `src/db/writes.ts`; `src/app/api/shelves/route.ts`, `src/app/api/shelves/[id]/route.ts`), on `shelves.kind = 'titles'` with TASK-182's `shelf_titles` (`ordinal`, `note`; data model 2.5e). Taking a title off closes the gap, as 5.1b does for books.
- **The kind guard** refuses a book on a title shelf and a title on a book shelf, in the write (400).
- **Add these to a shelf…** takes the titles the list shows (TASK-188's filters, or a saved view) in the list's order and adds them to a new or existing title shelf in one write with one undo; after that the shelf doesn't follow the filter. 8.10's person page reuses it (TASK-206).
- Whether a shelf name in use is refused within title shelves or across both kinds: the plan asks (5.1 refuses within book shelves, D-159).
- Decisions: D-159; data model 2.5d, 2.5e. Rules: `.claude/rules/schema.md`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test`: a book cannot be added to a title shelf, and vice versa; *Add these to a shelf…* for three titles adds three `shelf_titles` rows in list order, Undo removes all three, and a title added to the catalog afterwards does not join the shelf. TASK-202 proves the screen and ticks 8.6):
test that a book cannot be added to a title shelf, and vice versa.
A shelf holding a film and a show renders both, in shelf order, each with its
note. *Add these to a shelf…* on a list filtered to three titles adds three
`shelf_titles` rows in list order, Undo removes all three, and a title added
to the catalog afterwards does not join the shelf.
- [ ] AC-2: Adding a title already on the shelf records no second row; the bulk add skips it and keeps the others in list order.
- [ ] AC-3: Moving a title on a three-title shelf keeps ordinals 1–3 contiguous; removing the second closes the gap.
- [ ] AC-4: A title soft-deleted after it was shelved is on no shelf's read.

## Out of scope

- The shelf pages and the list action on screen (TASK-202).
- *Add these to a shelf…* on a person page (8.10, TASK-206).

## Files likely touched

- `src/db/writes.ts` — title shelf writes, the guard, the bulk add and its undo
- `src/app/api/shelves/route.ts`, `src/app/api/shelves/[id]/route.ts` — titles
- `src/db/queries.ts` — a title shelf's read
- `test/title-shelves.test.ts` (new)

## Verification

- Automated: `test/title-shelves.test.ts`.
- Manual: None beyond the tests: no screen yet.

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
