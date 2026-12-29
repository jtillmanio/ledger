---
id: TASK-331
title: 6.39 Every loading skeleton draws what its screen draws (2 of 3) — books
status: Ready
depends_on: [TASK-330]
size: M
model: sonnet
autonomy: attended
ui: true
lane: shell
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-331 — 6.39 Every loading skeleton draws what its screen draws (2 of 3) — books

## Goal

Opening any books screen shows grey blocks where its rows and covers are about to be, and nothing jumps when they arrive.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.39 (M21). Feature F-44. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 3.** TASK-330 built the comparison, its list of routes and the meaning of "first row". This part turns every books entry from *TASK-331* into a real one and fixes what measures off.
- **This part's 18 files:** the dashboard (`/books`), `add`, `authors/[id]`, `collection`, `list`, `plan`, `releases`, `series`, `series/[id]`, `shelves`, `shelves/[id]`, `started`, `status`, `top`, `universes` and `universes/[id]` under `src/app/books/`, and a book as a page (`src/app/book/[id]/`) and as a sheet (`src/app/@modal/(.)book/[id]/`).
- **Most already hold a row's height**, to 2px, in their own specs (`series`, `shelves`, `universes`, `author-universe`, `started-series`, `top-books`, `books-dashboard`). What those rarely check is where the first row *starts*, which is where the chips, sort row and tabs above it drift. `library-sort.spec.ts` lets a chip row be 6px off; the Check allows 4.
- **A row can carry lines a skeleton can't know** (*metadata pending*, an *over* badge, a second author line). Measure the row an ordinary book draws, as `test/e2e/skeletons.spec.ts` does for the Library.
- **Browser time:** a PR fails for adding more than 1 minute (D-277). Move a spec's own skeleton comparison into the shared one rather than running both.
- If measuring finds more than about 8 files to change, say so in the plan: the fixes are small, but the split is the owner's call.
- Decisions: D-161, D-173, D-277. Rules: `.claude/rules/ui.md`. Design: `design/STYLE_GUIDE.md` § 9 (*Skeletons*); screens `bdash`, `blist`, `plan`, `status` in `design/mockups.html`, the rest by `design/mockups-index.md`. Hard rule 6.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves it for the 18 books files):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 360 and 1280px, light and dark: for every route
with a `loading.tsx`, the skeleton's first row is within 4px of the
loaded first row's top and height, and has a `--sunk` box of the loaded
cover's size where that row draws a cover; `npm test` fails for a
`loading.tsx` the comparison doesn't list; axe passes.
- [ ] AC-2: No entry in the list of routes still names TASK-331.
- [ ] AC-3: Given the Library at 360 and 1280px with the seeded books, the first row's top is within 4px of the skeleton's, past the search box, the status chips, the *Owned* and *Sort* row and the genre row.
- [ ] AC-4: Given a book opened as a sheet and as a page, the skeleton's cover box and title line are within 4px of the loaded ones, top and height.
- [ ] AC-5: The skeletons meet the UX floor (`docs/04-design.md` § 10): each page is `aria-busy` and says *Loading* once, the shimmer stops under reduced motion, nothing scrolls sideways at 360px; screenshots at each `ui.viewports` width.

## Out of scope

- Watch screens (TASK-332).
- Any change to a loaded screen: the skeleton follows the screen.
- The right column's 72px gap at 1024px and up (roadmap 6.38).
- Skeletons inside sheets that load their own data (the planning sheet, Add books).

## Files likely touched

- the list of routes and the comparison TASK-330 adds
- the `loading.tsx` files above that measure off, `src/components/Skeleton.tsx`, `src/app/globals.css`; `GroupingSkeleton` (`src/components/GroupingBooks.tsx`) and the book sheet's skeleton (`src/components/BookDetail.tsx`) if theirs do
- the books specs whose own comparison moves; `test/loading-states.test.tsx` where a piece changes

## Verification

- Automated: the comparison in the browser at 360 and 1280px with axe; the vitest test of the list.
- Manual: in `npm run dev` with the network throttled, open the Library, the plan and a book on a phone width → expected: grey blocks first, then the page in the same places.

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
