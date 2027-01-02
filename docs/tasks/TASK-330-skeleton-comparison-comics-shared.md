---
id: TASK-330
title: 6.39 Every loading skeleton draws what its screen draws (1 of 3) — the comparison, comics and the shared screens
status: Ready
depends_on: [TASK-423]
size: M
model: opus
autonomy: attended
ui: true
lane: shell
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-330 — 6.39 Every loading skeleton draws what its screen draws (1 of 3) — the comparison, comics and the shared screens

## Goal

Opening a comics screen, the Inbox, Parked, Progress or Settings shows grey blocks where the rows and covers are about to be, and nothing jumps when they arrive. A new screen can't skip the check.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.39 (M21; owner, at TASK-179's plan gate, 2026-12-04). Feature F-44. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 3** (`workflow.splitPolicy: split`: 43 `loading.tsx` files). This part builds the comparison and brings its own 12 files up to it; TASK-331 does the 18 for books, TASK-332 the 13 for watch and ticks 6.39.
- **This part's routes:** `/comics`, `/comics/runs`, `/comics/[runId]`, `/comics/[runId]/add`, `/comics/status`, an issue as a page and as a sheet (`src/app/@modal/`), `/inbox`, `/parked`, `/progress`, `/settings`, `/settings/calibre`.
- **The list** is one module both the browser spec and a vitest test read: a `loading.tsx` per entry, the path to open, the selector of its first row and of that row's cover, if it draws one. Until 332 an entry may instead say which task will compare it.
- **"First row" needs a meaning where a screen has no list** (the add screens, Settings, a detail sheet). Proposed: the first block of content under the heading (the search box, the first settings row, the detail's cover and title). The plan lists the choice for each route.
- **Seen while reading, to confirm by measuring:**
  - `/comics` draws a telecard, which no loaded screen has until 2.5b. The page opens on its count line, two links, *Mid-run* and its rows.
  - `/progress` draws its filter chips at 1.85rem; loaded they are 44px under 768px (roadmap 6.35, still open, no task). The Check can't pass there without that fix, so it is made here, to 6.35's own numbers (AC-4). If 6.35 lands first, AC-4 is already met.
- **Two screens whose height depends on the data:**
  - `/comics/runs` allows for 13 lines of track chips, which is the real library's count. The test seed has far fewer tracks: give the comparison enough of them, never shrink the skeleton to fit the seed.
  - `/comics/[runId]`: by `RunSkeleton`'s own comment the spine starts anywhere from 450px to 8,700px down, so no skeleton fits every run. Proposed: compare against a fixture run whose header is the typical one the skeleton draws. **Settle at the plan gate.**
- **How to measure** is already worked out in `test/e2e/skeletons.spec.ts`: render the skeleton to static markup and swap it into the loaded page's `<main>` once it has hydrated.
- **Browser time:** a PR fails for adding more than 1 minute (D-277). About a dozen specs already compare one screen's row height with its skeleton's (`progress`, `parked-review`, `settings`, `calibre-page` among this part's): move those into the comparison rather than running both. Colours don't move boxes, so check dark in place (D-161) instead of loading each route twice.
- **CI areas (D-173):** a spec that imports every `loading.tsx` makes any change to one run that spec's area too (`scripts/lib/ci-scope.mjs`). The plan says whether the comparison is one shared spec or one per area.
- Decisions: D-161, D-173, D-277. Rules: `.claude/rules/ui.md`. Design: `design/STYLE_GUIDE.md` § 9 (*Skeletons*), `docs/04-design.md` § 14 (*Everywhere*); screens `home`, `runs`, `spine`, `status` in `design/mockups.html`. Hard rule 6.
- *Settled in the lanes PR, so don't ask again:* a run's skeleton is compared with a fixture run whose header is the typical one it draws. TASK-423 moves the `loading.tsx` files first, so this task depends on it.
- *From TASK-413 (6.101, PR #766), open question for the plan:* Settings' skeleton is off from the loaded page beyond its columns. Measured at `d3edefae`, before 6.101: its first group starts at 80px where the loaded one starts at 120 (768px and up), 186 against 220 (360px); from 768px *Start on*'s row is 66px against 51.5 and *Suggest authors…*' row 80.5 against 62. 6.101's test in `test/e2e/settings.spec.ts` (*the skeleton's groups stand in the loaded columns*) compares each group's x and width only, so heights and tops are still to compare.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves it for its 12 files, TASK-331 and TASK-332 the rest):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 360 and 1280px, light and dark: for every route
with a `loading.tsx`, the skeleton's first row is within 4px of the
loaded first row's top and height, and has a `--sunk` box of the loaded
cover's size where that row draws a cover; `npm test` fails for a
`loading.tsx` the comparison doesn't list; axe passes.
- [ ] AC-2: Given a `loading.tsx` anywhere under `src/app` that the list doesn't name, `npm test` fails and prints its path; an entry whose file is gone fails too. Every entry not compared yet names TASK-331 or TASK-332.
- [ ] AC-3: `/comics`' skeleton draws no telecard, and its first run row stands where the loaded *Mid-run* list's first row does, within 4px, given a run in progress.
- [ ] AC-4: At 360px `/progress`' skeleton chips are 44px tall, as the loaded ones are, and the first list row's top moves by no more than 1px when the page replaces the skeleton (6.35's Check).
- [ ] AC-5: `test/e2e/status.spec.ts`' *the loading skeletons hold the tab strip's size* measures only a visible strip, and passes 10 repeats in a row alongside other specs.
- [ ] AC-6: The skeletons meet the UX floor (`docs/04-design.md` § 10): each page is `aria-busy` and says *Loading* once, the shimmer stops under reduced motion, nothing scrolls sideways at 360px; screenshots at each `ui.viewports` width.

## Out of scope

- Books and watch screens (TASK-331, TASK-332).
- The telescope card's own skeleton: `TelecardSkeleton` stays for 2.5b, which puts it back on `/comics` with the card.
- Any change to a loaded screen: the skeleton follows the screen.
- Skeletons inside sheets that load their own data (the planning sheet, Add books).

## Files likely touched

- the list of routes (new, beside the browser specs) and the vitest test that holds it to `src/app` (new, or in `test/loading-states.test.tsx`, which pins the telecard on `/comics` and changes with AC-3)
- `test/e2e/skeletons.spec.ts`, `test/e2e/status.spec.ts`, and the specs whose own comparison moves
- `src/components/Skeleton.tsx`, `src/app/globals.css`
- `src/app/comics/(dash)/loading.tsx`, `src/app/progress/loading.tsx`, and those of this part's others that measure off

## Verification

- Automated: the comparison in the browser at 360 and 1280px with axe; the vitest test of the list; `test/loading-states.test.tsx`.
- Manual: in `npm run dev` with the network throttled, open Comics, Progress and Settings on a phone width → expected: grey blocks first, then the page in the same places.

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
