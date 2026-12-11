---
id: TASK-198
title: 8.8 Watch status: In flight · Up next · Done (1 of 3) — /watch/status for films and shows
status: Review
depends_on: [TASK-187]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 652b4719
---

# TASK-198 — 8.8 Watch status: In flight · Up next · Done (1 of 3) — /watch/status for films and shows

## Goal

Watch has the same status screen as comics and books: what you're in the middle of, with shows waiting for a new season, what's next, and what you've finished or stopped.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.8 Watch status: In flight · Up next · Done (M24). Feature F-12, F-66 and F-69. Its **Check:** is AC-1, verbatim.
- Depends on 1.9 (done) and 8.3. **Split, 1 of 3** (the status tabs, `/progress`'s rows, and parking with its review group are three screens and a write). This part is the tabs.
- `/watch/status`, the 1.9 component (`src/components/StatusTabs.tsx`, `src/lib/status-tabs.ts`, as `src/app/books/status/page.tsx` uses it) with film and TV rows (frames B7–B15, `design/MR-B1-Watch-dashboard-2.dc.html`). **In flight:** *Watching* (shows whose `show_progress.state` is `watching`, with the next season) and *Films* (`title_status = watching`); below them *Waiting for a new season* (MR-D15): `caught_up` shows, grey, each with its last season watched (*Severance · S2 watched · returning*). **Up next:** `to_watch` films and shows, oldest added first, with the dashboard's film/TV toggle and genre chips. **Done:** `watched`, most recent first, with `dropped` films and shows collapsed under *Stopped* (`<details class="stopped">`, each with a grey `dropped` badge).
- **Empty slates:** each tab's, with the design § 14 copy and one primary action (`src/components/EmptySlate.tsx`); the `status` mockup gains watch's three (UX-X07, see 1.9).
- A caught-up show with a new season returns to *Watching* (MR-Q8); its toast is 8.9's (TASK-203).
- Decisions: D-177, MR-D15, MR-Q8, UX-X07. Design: B7–B15; mockup `status`.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the whole Check. TASK-199 adds watch's rows to `/progress` and TASK-200 parking; TASK-200's merge ticks 8.8):
a show with 1 of 3 seasons watched is in In flight only; a show with
all seasons watched is in Done with nothing written to `title_status`; a
dropped film appears only under Stopped; the genre filter narrows Up next
without reordering it. A returning show with every season watched is under
*Waiting for a new season*, not in Done.
- [x] AC-2: Given a show with 1 of 3 seasons watched, In flight lists it with its next season *S2*; given a caught-up returning show, it is under *Waiting for a new season*, grey, with its last season, and not in Done.
- [x] AC-3: Given a dropped film and a dropped show, Done's *Stopped* is collapsed, and opening it lists both with grey `dropped` badges.
- [x] AC-4: Each tab with nothing in it shows its empty slate with one primary action.
- [x] AC-5: `/watch/status` meets the UX floor (`docs/04-design.md` § 10. The UX floor): every tab's empty slate, loading and error drawn, the tabs real with `aria-selected`, chips ≥ 24px, nothing `--danger`, contrast in light and dark, screenshots at each `ui.viewports` width.

## Out of scope

- Watch's rows on `/progress` (TASK-199) and parking (TASK-200).

## Files likely touched

- `src/app/watch/status/page.tsx` (new), `src/app/watch/status/loading.tsx` (new) — the tabs
- `src/db/queries.ts` — the three tabs' reads
- `src/components/StatusTabs.tsx`, `src/lib/status-tabs.ts` — film and TV rows
- `design/mockups.html` § `status`, `design/mockups-index.md` — watch's three empty slates
- `test/watch-status-tabs.test.ts` (new), `test/e2e/watch-status.spec.ts` (new)

## Verification

- Automated: `test/watch-status-tabs.test.ts` (the tabs' reads), `test/e2e/watch-status.spec.ts` (the Check's clauses in the browser).
- Manual: `npm run dev` at 360px → expected: B7–B15's tabs.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- *Waiting for a new season*'s foot, *Checked 3 days ago · Check now* (frames B7, B8, B15), is 8.9's check; `/watch/status` draws the group without it → docs/tasks/TASK-203-check-for-new-seasons.md § Context (approved at plan)
- B7 and B10 draw a film's start day (*started 20 Nov*) and a drop's month and reason (*Dropped after S6 · Mar 2026*, a grey reason line); nothing stores a film's start, or when or why a title was dropped, so the rows leave them out. Drawing them needs columns (a schema change, the owner's call) → docs/OWNER-CHECKLIST.md § Decisions waiting on you (approved at plan)
- Schema review: *Watching*'s next season is `show_progress.next_season` (the lowest unwatched), while the dashboard's Paused (`watchPaused`) prefers the lowest season marked `watching`; with S1 watched, S2 `to_watch` and S3 `watching` the two screens name different seasons. R3 says "its next season", so this conforms; one rule should win → docs/tasks/TASK-199-watch-on-progress.md § Context
- Schema review: the `touch` CTE in `watchInFlight` aggregates every show's seasons and events, not only the watching ones → not tracked: the same expression as `watchNow` and `watchPaused`, fine at a personal library's size, and the route's perf budget (`scripts/perf/budget.json`) would catch a regression
- Reviews: a few cases the reads handle are not asserted (a soft-deleted show on any tab, a parked or `unknown` show, season 0, R1's year headings) → not tracked: optional coverage on top of tests the audit judged PROVEN for every AC
- UI walk: Up next's filtered-empty slate (*Nothing up next here.* / **Show all**) isn't drawn in design § 14 → not tracked: it reuses the dashboard's own filtered-empty copy (`src/components/WatchUpNext.tsx`)
- UI walk: Done's empty slate says *Finished seasons and films land here* though R1 makes Done titles → not tracked: the copy is frame B13's, verbatim
- UI walk: at 360px the top bar's *Inbox* is cut at the right edge → not tracked: the shared tab row scrolls sideways at narrow widths by design (TASK-052), not this task's screen

## Plan

Approved by the owner (2026-12-11, "approve plan with recommendations").

**Recommendations taken (the spec left these open):**
- **R1. Done is titles, not seasons**: `watched` films and shows whose derived state is `watched`, grouped by the year they were finished (a film's `title_status.watched_on`, a show's latest season `watched_on`), most recent first, the undated under *No year* last; each year's heading counts its rows (*2026 · 2 films · 1 show*). B10 draws season rows, Severance's among them, but the Check puts a mid-way show "in In flight only" and a caught-up one "not in Done": the Check wins, and the mockup's notes say so.
- **R2. Up next** is `to_watch` films (a film with no status row reads `to_watch`) and shows whose `show_progress.state` is `to_watch`, oldest added first; the dashboard's started shows waiting on their next season are In flight here. An `unknown` show (no season known) is on no tab, as the spec says.
- **R3. Rows (B7, B9, B10)**: *Watching* `S4 next · 3 of 5 seasons · Apple TV+` with **Mark S4 watched** (its next season, `markWatched`, with Undo), every `watching` show including the dashboard's Paused; *Films* `Film · 2025 · 2h 17m` with **Mark watched**; *Waiting for a new season* grey, `S2 watched · returning`, a grey `returning` badge, no verb; *Up next* `Show · ABC · 2004 · 6 seasons`, `added Mar 2024`, **Start S1** / **Start** (links, writing nothing); *Done* its date and the rating in mono; *Stopped* a grey `dropped` badge, a show's `Dropped after S6`. A film's start and a drop's date and reason aren't stored, so they are left out (Follow-ups).
- **R4. Up next's** *All · Film · TV* and genre chips are links (`/watch/status?tab=next&kind=&genre=`), chips counted for the kind; each tab's count is the rows it draws.

**Steps**
1. Tests first: `test/watch-status-tabs.test.ts`, the three reads against the TEST database (the Check's data clauses, R1–R2's orders) and the panel's three empty slates rendered with no rows; confirm they fail.
2. `src/db/watch-queries.ts`: `watchInFlight()`, `watchStatusNext(filter)`, `watchDone()`, one statement each, one wave (the task file names `src/db/queries.ts`; every watch read lives in `watch-queries.ts`, TASK-195).
3. `src/components/WatchStatusPanel.tsx` (new): each tab's groups, rows and empty slate (B11–B13: *Nothing on.* / **Open Up next** · *Nothing to watch next.* / **Add a title** · *Nothing watched yet.* / **Go to In flight**), with a small client mark button for *Mark S4 watched* / *Mark watched*.
4. `src/app/watch/status/page.tsx` and `loading.tsx` (new): the 1.9 `StatusTabs`; the error state is `/watch/error.tsx`, the segment's.
5. `src/lib/watch-filters.ts`: `statusNextHref`, `parseUpNext` reused; `src/app/globals.css`: the grey Waiting rows.
6. `src/components/nav/items.ts`: `watch-status` on; `test/nav-items.test.tsx` follows.
7. What a new route needs: `test/query-budget.test.ts` (`/watch/status`: 3 queries, 1 wave), `scripts/perf/routes.mjs` + `scripts/perf/budget.json` (a placeholder ceiling, as 8.2's) + `docs/02-architecture.md` (its perf row, and F-12's row naming the route), `scripts/lib/ci-scope.mjs` (the panel is watch's), `test/e2e/shard-times.json` (the new spec's estimate).
8. `design/mockups.html`: watch's three slates in the `states` frame, a `status` notes entry (R1's departure from B10); `design/mockups-index.md` item 6.
9. `test/e2e/watch-status.spec.ts`, once at w390-light: the Check's clauses, Stopped collapsed then open, Mark with Undo; the floor at every width, light and dark, with the empty, loading and error states swapped in.

**Test strategy**: AC-1/2/3 → `test/watch-status-tabs.test.ts` (reads) + `test/e2e/watch-status.spec.ts` (the Check in the browser, Stopped's badges); AC-4 → the reads test's panel render + the e2e floor swap; AC-5 → the e2e floor test (axe, contrast both themes, chips ≥ 24px, `aria-selected`, nothing `--danger`, loading and error) + ui-verifier's screenshots at every `ui.viewports` width.

**Size**: ~17 files, past 8; most are the registrations every new route carries, two tests and two mockup files. Already 1 of 3; a further split would leave a page without its tabs, so it stays whole. No schema change.

**Risks**: the browser suite sits near D-161's ceiling; if `e2e-budget` fails, `e2e-growth` is asked of the owner, never added unasked.

## Review log

Verify R1 PASS (touched: 98 vitest, watch-status.spec 3/3 at w390-light) | CI R1 PASS (e2e full 10/10, every area; e2e-budget pass) | Schema R1 APPROVE (3 MINOR, none blocking) | Spec R1 APPROVE | Audit R1 PASS (every AC PROVEN) | UI R1 PASS (6 widths, light and dark; Waiting group not buildable from dev data, covered by the spec) | Claude PR review: no issues | Drift R1 update first (behind 2, #463; conflicts in shard-times.json and query-budget.test.ts, both appends) → rebased | Verify R2 FAIL (owner-checklist.test.ts: the new box lacked *after the switch:*) → fixed | Verify R2b PASS

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
