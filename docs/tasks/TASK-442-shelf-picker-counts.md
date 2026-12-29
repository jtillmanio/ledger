---
id: TASK-442
title: 8.6b The shelf picker counts what each shelf already holds
status: Ready
depends_on: [TASK-202, TASK-206]
size: M
model: sonnet
autonomy: attended
ui: true
lane: watch
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-442 — 8.6b The shelf picker counts what each shelf already holds

## Goal

Before you add a list to a shelf, you can see how much of it is there already and how many titles will be new.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.6b (M24). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The read:** `GET /api/watch/shelves` answers `titleShelves` (`src/db/watch-queries.ts`), which has counts and no ids. The picker is `src/components/TitleShelfSheet.tsx`, opened by `AddToTitleShelf.tsx`, which holds the ids shown. It is asked when the picker opens, never while a page loads (task 0.9).
- `titleShelves` also serves the shelves page, which has no use for ids: proposed, the ids come only with this route's read.
- **Frame B18** (`design/MR-B2-Watch-screens-1.dc.html`) draws the count after the shelf's own (*11 titles · 4 of these already on it*), only where it isn't none, and *Add 5 to …* counting the new ones.
- **For the plan gate:** the frame doesn't draw a shelf that holds them all. Proposed: the button reads *All 5 are already on it* and can't be pressed.
- **A third place shares the picker:** *Add to shelf…* on a title's sheet, for one title. *1 of these already on it* reads badly there: proposed, *Already on it*.
- A new shelf counts every title. The count can be out of date by the time you press; the toast still says what happened. `design/mockups.html` § `watchshelves` draws the picker: redraw it in this PR if it differs, then recompute the index's line ranges. Rules: `.claude/rules/ui.md`.
- *Settled in the lanes PR, so don't ask again:* the button reads *All 5 are already on it* (with the real number) and can't be pressed.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
with a title shelf holding 2 of 5 listed titles, the picker shows
*2 of these already on it* beside that shelf and its submit reads *Add 3 to
<shelf>*; submitting writes 3 `shelf_titles` rows and Undo removes those 3
only.
- [ ] AC-2: Given a shelf with none of the listed titles, its row shows only its own count and the submit counts them all; given *New shelf…*, the same.
- [ ] AC-3: Given a shelf holding every listed title, nothing can be sent, and the button says why in words. (As the plan gate settles it.)
- [ ] AC-4: Given a soft-deleted title that was on the shelf, it is in no count.
- [ ] AC-5: The person's page and the filtered list show the same counts for the same titles, and a title's sheet says whether that one is on each shelf.
- [ ] AC-6: The picker meets the UX floor (`docs/04-design.md` § 10): each radio's name holds its count, a change in the button's words is announced once, the loading and failed states stay; screenshots at each `ui.viewports` width.

## Out of scope

- Book shelves.
- Taking titles off a shelf from the picker.
- Showing which titles are already there.

## Files likely touched

- `src/db/watch-queries.ts`, `src/app/api/watch/shelves/route.ts`
- `src/components/TitleShelfSheet.tsx`, `src/components/AddToTitleShelf.tsx`
- `design/mockups.html`, `design/mockups-index.md`

## Verification

- Automated: `test/title-shelves.test.ts`, `test/add-to-title-shelf.test.tsx`, `test/e2e/title-shelves.spec.ts`.
- Manual: on `/watch/list` with a filter on, open *Add these to a shelf…* → expected: the counts match the shelf's own page.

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
