---
id: TASK-199
title: 8.8 Watch status: In flight · Up next · Done (2 of 3) — shows and franchises on /progress
status: Review
depends_on: [TASK-198, TASK-193]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: b3509686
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves none of the Check's clauses (TASK-198 proves them all); it builds the D-109 rows the entry adds. TASK-200's merge ticks 8.8):
a show with 1 of 3 seasons watched is in In flight only; a show with
all seasons watched is in Done with nothing written to `title_status`; a
dropped film appears only under Stopped; the genre filter narrows Up next
without reordering it. A returning show with every season watched is under
*Waiting for a new season*, not in Done.
- [x] AC-2: Given a show with 2 of 3 seasons watched and a franchise with 7 of 14 watched, both are under *In the middle of* with the *Watch* chip, each a link to its sheet or page.
- [x] AC-3: Given a fully watched show and a fully watched franchise, both are under *Completed*; where a `caught_up` show sits follows MR-D23, as the plan confirms.
- [x] AC-4: The *Books* and *Comics* chips list no watch rows.
- [x] AC-5: `/progress` with watch rows meets the UX floor (`docs/04-design.md` § 10. The UX floor): the Watch chip's empty state drawn, the chip a real control with a name and ≥ 24px, contrast in light and dark, screenshots at each `ui.viewports` width.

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

- A nested franchise is its own flat row on `/progress` and a parent's count there is its own titles only, while the franchise page's count (`franchise_tree_progress`, TASK-194) adds its children's, so a parent's row can read fewer titles than its page → not tracked: TASK-194 is merged and archived, so no open task reads it; the owner decides in the PR whether the row should use `franchise_tree_progress` (one CTE change in `progressRows`)
- A franchise whose only progress is a show part-way (no title fully watched) is on no tab, by the plan's rule (some but not all titles watched): raised to the owner in the PR → not tracked: matches the task's stated rule; the owner may widen it
- `show_touch` (`progressRows`) repeats the last-touch CTE of `watch-queries.ts` (D-213 (3)) → not tracked: identical today and pinned by `progress-page.test.ts`' order test and `watch-status-tabs.test.ts`; share it when a fourth read needs it
- `watch_events` has no index on `title_id`, so a franchise row's last-watched subquery scans it once per film → not tracked: personal scale (hundreds of films), the page reads once; add the index if `query-budget` timing ever shows it
- The development database's views were stale (`p.pass_read`), which broke `/progress` there → not tracked: owner approved `npm run db:views` on development in this session, done

## Plan

_Approved by the owner at the invocation ("approve plan with recommendations"), 2026-12-15; the recommended answers below are the ones taken._

**Decisions the plan takes (recommendations)**

1. **A show's "next" season is the season under way, else the first unwatched** (the dashboard's Paused rule: S1 watched, S2 `to_watch`, S3 `watching` → S3). One SQL rule in `src/db/watch-queries.ts` is used by `watchPaused`, `watchInFlight` (so `/watch/status` follows it) and `progressRows`. No view change.
2. **Rows:** a show is a row (`kind: show`, `medium: watch`), read/total = seasons watched / seasons (1 and up); a franchise is a row (`kind: franchise`), read/total = `franchise_progress` watched/total titles, flat (no nesting; `franchise_progress` counts own titles only, nested franchises are TASK-194's question). Films are not rows (a film has no fraction; E9 draws franchise and show only).
3. **Sections (MR-D23, E9):** show `watching` → *In the middle of*; `caught_up` → the existing collapsed *Waiting for the next one* group, its row saying *Waiting for a new season*; `watched` → *Completed*; `dropped`, `parked`, `to_watch`, `unknown` on no tab. Franchise with some but not all titles watched → in the middle; all watched and two titles or more → *Completed*, except a franchise holding a `caught_up` show, which waits (a returning show is not done, the Check's last sentence). A franchise's next is its first unwatched title in release order, not dropped or parked (*Andor S2*, or a film's name).
4. **Links:** a show opens `/watch/title/<id>`. **A franchise has no page yet** (TASK-194 builds it, proposed `/watch/franchise/[id]`; nav `/watch/franchises` is disabled), so by `rowHref`'s own rule (null where no page exists) a franchise row is text for now. AC-2's "each a link" is therefore met for shows only; TASK-194 gets a follow-up to turn the franchise's href on, in one line in `rowHref`. Flagged to the owner in the final report.
5. **Chip:** `MEDIUMS` gains `watch` after `comics` (E9's order; *Music*, *Games* join with 9.6, 10.3). Glyph `tv`; empty state per chip: *Nothing in the middle.* / *Nothing completed yet.* with *Open Watch* → `/watch`.
6. Sorting and the finish month: a show's `last_on` is its last touch (`watchInFlight`'s rule), a franchise's the latest over its titles; completed rows carry that month.

**Steps**
1. Tests first (red): `test/progress-page.test.ts` (rows per section, counts = views, Check's fixtures, caught_up, dropped/parked/film absent, franchise sections and next, read-only), `test/progress-lib.test.ts` (chip, `byMedium`, `rowHref`, `kindLabel`), `test/progress-rows.test.tsx` (glyph, badge, no link on a franchise, empty state), `test/watch-status-tabs.test.ts` (the S1/S2/S3 case, one rule on both screens).
2. `watch-queries.ts`: the shared next-season rule; `watchInFlight` and `watchPaused` use it.
3. `queries.ts`: `ProgressRow` gains `watch` / `show` / `franchise`; two CTEs, `show_rows` and `franchise_rows`, in `progressRows`.
4. `lib/progress.ts`, `components/ProgressRows.tsx`, `app/progress/page.tsx`: the chip, hrefs, kind words, glyph, waiting label, empty state.
5. `test/e2e/progress.spec.ts`: Watch chip, rows, empty state, the floor (axe, 24px chip, contrast, screenshots at each width) via the spec's existing helpers.
6. Redraw `design/mockups.html` § `progress` and `design/mockups-index.md` (the Watch chip and E9's two rows), as `ui.redrawFiles` asks.

**Files:** `src/db/queries.ts`, `src/db/watch-queries.ts`, `src/lib/progress.ts`, `src/components/ProgressRows.tsx`, `src/app/progress/page.tsx`, `design/mockups.html`, `design/mockups-index.md`, `test/progress-lib.test.ts`, `test/progress-page.test.ts`, `test/progress-rows.test.tsx`, `test/watch-status-tabs.test.ts`, `test/e2e/progress.spec.ts` (all but the last two and the mockups are in or beside "Files likely touched"; `watch-queries.ts`, `watch-status-tabs.test.ts` come from TASK-198's open question).

**Plan revision 1 (spec review R1, 2026-12-15):** three files beyond the list above, each for a reason the plan left out. `src/components/nav/items.ts` and `test/nav-items.test.tsx`: D-224 (4) opens the nav's *Progress* on the medium you came from, and `progressNavHref` said watch had no chip "until its rows (8.8)"; with the chip, a Watch screen opens it. `src/app/progress/loading.tsx`: the skeleton draws the chips, so it draws four, at the loaded size. Counted in Metrics.

**Plan revision 2 (rebase onto main, 2026-12-15):** TASK-194 merged (#493) while this PR was open and shipped the franchise page, `/watch/franchise/[id]` (`franchiseHref`, `src/lib/franchises.ts`). Decision 4 above (a franchise row is text until the page exists) no longer holds: `rowHref` now links a franchise to its page, so AC-2's "each a link" is met for shows and franchises. Files: `src/lib/progress.ts` (one case and one import), `test/progress-lib.test.ts`, `test/progress-rows.test.tsx`, `test/e2e/progress.spec.ts` (the three assertions that pinned text), and `design/mockups.html` and `design/mockups-index.md` (the Star Wars row gets its chevron and the two notes stop saying "text"). Counted in Metrics. The nested-franchise question is open in Follow-ups: the page counts a parent's children, the row does not.

**Test strategy:** AC-1 → `progress-page.test.ts` "the Check: 1 of 3 watched is in the middle only, all watched Completed, nothing written to `title_status`, a dropped film on no tab, a caught-up show waiting" (the filter and Up next clauses are TASK-198's). AC-2 → `progress-page.test.ts` + `progress-rows.test.tsx` (show a link; franchise text, see 4). AC-3 → `progress-page.test.ts` completed + caught_up. AC-4 → `progress-page.test.ts`/`progress-lib.test.ts` `byMedium`. AC-5 → `e2e/progress.spec.ts`.

**Risks:** the shared next-season rule changes which season `/watch/status`'s verb marks when a later season is under way (intended); `etl/views.sql` is untouched (no catalog-column pin). Size: 6 source files + docs, no schema, under the split limit.

**Follow-ups (planned)**
- TASK-194: link the franchise row once the page exists → `docs/tasks/TASK-194-franchise-page.md` § Context.
- A nested franchise's rows on `/progress` and a parent's progress (TASK-193's open question) → TASK-194 § Context.

## Review log

_Filled by /implement-task. One line per round._

Verify R1 PASS (193 files, 3981 tests; progress e2e 28 at w390-light and w360-light) | CI R1 FAIL (mockup-tablet.spec.ts:510, w1280-light: the new Watch frames marked Progress current in a phone tab row) → fixed (frames drawn without a tab row) | Schema R1 CHANGES (MAJOR: a film with no title_status row read `watched` NULL, so `franchise_next` skipped it) → fixed with a test | Spec R1 CHANGES (the plan lacked 3 files: nav href, its test, the skeleton) → Plan revision 1 | Verify R2 PASS (3982 tests) | CI R2 PASS (every e2e shard, tests, e2e-budget, Vercel) | Audit R1 PASS (every AC PROVEN or guarded; no required changes) | UI R1 PARTIAL (dev views stale → owner approved `db:views`; then chip, heading, empty states, nav href, nothing red, no sideways scroll PASS at 360–1280, light and dark; show and franchise rows NOT walked: the development database has no watch rows, covered by the e2e spec on the test database and the owner's preview walk)
## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 2
