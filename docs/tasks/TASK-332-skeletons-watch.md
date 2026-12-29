---
id: TASK-332
title: 6.39 Every loading skeleton draws what its screen draws (3 of 3) — watch
status: Ready
depends_on: [TASK-331]
size: M
model: sonnet
autonomy: attended
ui: true
lane: shell
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-332 — 6.39 Every loading skeleton draws what its screen draws (3 of 3) — watch

## Goal

Opening any film or show screen shows grey blocks where its rows and covers are about to be, and nothing jumps when they arrive. Every screen in the app is now held to it.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.39 (M21). Feature F-44. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 3 of 3; ticks 6.39.** TASK-330 built the comparison and its list of routes; TASK-331 did books.
- **This part's 13 files:** the dashboard (`/watch`), `add`, `franchise/[id]`, `franchises`, `list`, `person/[id]`, `shelves`, `shelves/[id]`, `status`, `title/[id]` and `title/[id]/season/[n]` under `src/app/watch/`, and a title and a season as sheets (`src/app/@modal/(.)watch/title/`).
- **What the specs check today:** `watch-dashboard` the still and the shelf's size, `watch-list` and `watch-status` that the pieces are drawn, `franchise` how many rows, `watch-detail` where the title sits sideways. None holds a first row's top.
- `/watch/add` draws a heading and one box. The loaded screen has more under it (`src/components/WatchSearch.tsx`); measure it first.
- **Browser time:** a PR fails for adding more than 1 minute (D-277). Move a spec's own skeleton comparison into the shared one rather than running both.
- Decisions: D-161, D-173, D-277. Rules: `.claude/rules/ui.md`. Design: `design/STYLE_GUIDE.md` § 9 (*Skeletons*); the watch screens in `design/mockups.html`, by `design/mockups-index.md`. Hard rule 6.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; with this part it holds for all of them):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 360 and 1280px, light and dark: for every route
with a `loading.tsx`, the skeleton's first row is within 4px of the
loaded first row's top and height, and has a `--sunk` box of the loaded
cover's size where that row draws a cover; `npm test` fails for a
`loading.tsx` the comparison doesn't list; axe passes.
- [ ] AC-2: The list of routes has no way left to put a route off: every `loading.tsx` under `src/app` is compared, and `npm test` fails for one that isn't.
- [ ] AC-3: Given a title and a season, each opened as a sheet and as a page, the skeleton's cover box and title line are within 4px of the loaded ones, top and height.
- [ ] AC-4: The skeletons meet the UX floor (`docs/04-design.md` § 10): each page is `aria-busy` and says *Loading* once, the shimmer stops under reduced motion, nothing scrolls sideways at 360px; screenshots at each `ui.viewports` width.

## Out of scope

- Any change to a loaded screen: the skeleton follows the screen.
- Screens not built yet (music, games, *To read someday*): the test makes each one list its own.
- Search results' own loading rows on `/watch/add`.

## Files likely touched

- the list of routes and the comparison TASK-330 adds
- the `loading.tsx` files above that measure off, `src/components/Skeleton.tsx`, `src/components/TitleDetailSkeleton.tsx`, `src/components/SeasonDetailSkeleton.tsx`, `src/app/globals.css`
- the watch specs whose own comparison moves; `test/loading-states.test.tsx` where a piece changes

## Verification

- Automated: the comparison in the browser at 360 and 1280px with axe; the vitest test of the list.
- Manual: in `npm run dev` with the network throttled, open Watch, the list and a show's season on a phone width → expected: grey blocks first, then the page in the same places.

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
