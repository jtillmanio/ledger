---
id: TASK-199
title: 8.8 Watch status: In flight · Up next · Done (2 of 3) — shows and franchises on /progress
status: Ready
depends_on: [TASK-198, TASK-193]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-199 — 8.8 Watch status: In flight · Up next · Done (2 of 3) — shows and franchises on /progress

## Goal

The *In the middle of* and *Completed* page includes the shows and franchises you're partway through or have finished, under a Watch chip.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.8 Watch status: In flight · Up next · Done (M24). Feature F-12, F-66 and F-69. Its **Check:** is AC-1, verbatim.
- *From the second 2026-11-02 intake (D-109):* this task adds watch's rows to 5.12's `/progress` (shows and franchises in the middle of and completed), named at its plan gate. **Split, 2 of 3.**
- `/progress` (`src/app/progress/page.tsx`, `src/lib/progress.ts`, `src/components/ProgressRows.tsx`, built by 5.12) has *In the middle of · Completed* and a chip per medium. Watch adds shows (*in the middle of*: `watching`; *completed*: `watched`) and franchises (from `franchise_progress`: some but not all watched; all watched); films only if the plan says so. Frame E9 (`design/MR-E-Review-*.dc.html`, MR-D23) draws them.
- `rowHref` links each row to its sheet or franchise page; `byMedium` and `MediumChip` gain *Watch*.
- Decisions: D-109, MR-D23. Design: E9; mockup `progress`.
- *From TASK-198 (8.8, PR #465), open question for the plan:* which season is a show's "next"? `/watch/status`'s *Watching* (`watchInFlight`, `src/db/watch-queries.ts`) uses `show_progress.next_season`, the lowest unwatched season. The dashboard's Paused (`watchPaused`) prefers the lowest season whose status is `watching`. With S1 watched, S2 `to_watch` and S3 `watching`, the status tab says *S2 next* while the dashboard says S3. `/progress`'s watch rows should pick one rule, and the other screen follow it.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves none of the Check's clauses (TASK-198 proves them all); it builds the D-109 rows the entry adds. TASK-200's merge ticks 8.8):
a show with 1 of 3 seasons watched is in In flight only; a show with
all seasons watched is in Done with nothing written to `title_status`; a
dropped film appears only under Stopped; the genre filter narrows Up next
without reordering it. A returning show with every season watched is under
*Waiting for a new season*, not in Done.
- [ ] AC-2: Given a show with 2 of 3 seasons watched and a franchise with 7 of 14 watched, both are under *In the middle of* with the *Watch* chip, each a link to its sheet or page.
- [ ] AC-3: Given a fully watched show and a fully watched franchise, both are under *Completed*; where a `caught_up` show sits follows MR-D23, as the plan confirms.
- [ ] AC-4: The *Books* and *Comics* chips list no watch rows.
- [ ] AC-5: `/progress` with watch rows meets the UX floor (`docs/04-design.md` § 10. The UX floor): the Watch chip's empty state drawn, the chip a real control with a name and ≥ 24px, contrast in light and dark, screenshots at each `ui.viewports` width.

## Out of scope

- Music and games' rows (9.6, 10.3).

## Files likely touched

- `src/db/queries.ts` — watch's progress rows
- `src/lib/progress.ts` — the Watch chip and hrefs
- `src/components/ProgressRows.tsx` — show and franchise rows
- `test/progress-lib.test.ts`, `test/progress-page.test.ts`, `test/e2e/progress.spec.ts` — the ACs

## Verification

- Automated: `test/progress-lib.test.ts`, `test/progress-page.test.ts`, `test/e2e/progress.spec.ts`.
- Manual: `npm run dev`, `/progress` → *Watch* → expected: E9's rows.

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
