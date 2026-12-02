---
id: TASK-172
title: 5.25 A new shelf opens, and adding to a shelf comes back to it
status: Ready
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-172 — 5.25 A new shelf opens, and adding to a shelf comes back to it

## Goal

Creating a shelf takes you to it, and adding books to a shelf from its page gives you one tap back to that shelf after each add.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.25 (its **Check** is AC-1, verbatim; the Check is still *proposed*: the owner agrees it by merging or edits it first). Owner intake, 2026-12-01, at the books cutover (TASK-061): *When creating a new shelf, go to that new page. After adding books to a shelf, an easy way to get back to it.* Not a cutover gate.
- Today: *+ New shelf* (`src/components/NewShelf.tsx`, 5.1) posts `POST /api/shelves`, pushes an Undo that deletes the shelf, and calls `router.refresh()`, so you stay on the Shelves list. A shelf's page (`src/app/books/shelves/[id]/page.tsx`) links *+ Add to shelf* to `/books/add?shelf=<id>`, which opens `AddBooks` (`src/components/AddBooks.tsx`) with that shelf chosen; its Cancel already goes back to the shelf (`shelfHref`), but an add has no way back.
- **For the plan:** what the new shelf's Undo does once you are on its page (the shelf it would delete is the page you're on), and where *Back to <shelf>* sits (the add's toast, a line under the results, or both).
- Screens: `shelves` and `add` in `design/mockups.html` (the `add` fifth frame draws *New shelf…*). *Back to <shelf>* is new copy: those frames' notes are updated (`ui.redrawFiles`).
- Test pattern: `test/e2e/new-shelf.spec.ts`.
- Rules: `.claude/rules/ui.md`; the UX floor (`docs/04-design.md` § 10).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) in the browser (0.11) at 390 and 1280px: *+ New shelf*, a name, *Create* lands on `/books/shelves/<id>` with its empty state; *+ Add to shelf*, one book added from Search, then *Back to <shelf>* lands on the shelf, which lists it; Back from the shelf goes to Shelves; axe passes.
- [ ] AC-2: Add books opened from a shelf names the shelf in its heading or its *Add to* choice before anything is added (expected: the shelf's name is visible on open).
- [ ] AC-3: Given two books added one after the other from the shelf's Add books, *Back to <shelf>* is offered after each, and the shelf then lists both in the order added.
- [ ] AC-4: Add books opened from anywhere but a shelf offers no *Back to …* (expected: the Library's and the dashboard's Add books are unchanged).
- [ ] AC-5: The Shelves list, a shelf's page and Add books meet the UX floor (`docs/04-design.md` § 10): *Back to <shelf>* is a real link with the shelf's name in it, 44px on the phone, focus lands on the new shelf's heading after *Create*, and screenshots at each `ui.viewports` width.

## Out of scope

- A shelf's page itself (its rows, follow control, reorder).
- Creating a shelf from Add books' *New shelf…* (5.1): it keeps landing where the add lands today unless the plan says otherwise.
- Shelves of titles (watch).

## Files likely touched

- `src/components/NewShelf.tsx`: go to the new shelf after *Create*
- `src/components/AddBooks.tsx`: name the shelf, offer *Back to <shelf>* after an add
- `src/app/books/add/page.tsx`: the shelf's name for `?shelf=<id>`, if `AddBooks` doesn't have it
- `test/e2e/new-shelf.spec.ts`: AC-1 to AC-4
- `design/mockups-index.md` (`shelves`, `add` notes) and `design/mockups.html` (`ui.redrawFiles`)

## Verification

- Automated: `test/e2e/new-shelf.spec.ts` gains AC-1 to AC-4 at 390 and 1280px with axe.
- Manual: create a shelf → expected: its empty page; *+ Add to shelf*, add a book, *Back to <shelf>* → expected: the shelf lists it.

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
