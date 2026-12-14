---
id: TASK-192
title: 8.4 Detail sheets — film, show, season (2 of 2) — the season sheet, opening in place with ‹ Show
status: Review
depends_on: [TASK-191]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: b3f984d0
---

# TASK-192 — 8.4 Detail sheets — film, show, season (2 of 2) — the season sheet, opening in place with ‹ Show

## Goal

From a show's sheet you can open one season in place, with its own status, date, rating and history, and go back to the show.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.4 Detail sheets — film, show, season (M23). Feature F-29. Its **Check:** is AC-1, verbatim.
- **Split, 2 of 2**; its merge ticks 8.4.
- **Route:** `/watch/[id]/season/[n]`, intercepted and as a page, like TASK-191's.
- **Frames B23–B24** (`design/MR-B2-Watch-screens-1.dc.html`): the season sheet opens in place of the show's with *‹ Show* (D-34), and shows the season's episode count, air year and overview, its status, date and rating (TASK-186), and its watch history.
- Decisions: D-34, D-177. Design: B23–B24; `docs/04-design.md` § 13. Detail sheets.
- *From TASK-191 (8.4, PR #451):* the film and show sheets live at `/watch/title/[id]` (D-223, D-157: an intercept at `/watch/[id]` would catch `/watch/add` and the screens to come), so the season route goes under it, `/watch/title/[id]/season/[n]`, intercepted as `src/app/@modal/(.)watch/title/[id]/season/[n]` and as a page; `/watch/[id]` is a redirect page (`src/app/watch/[id]/page.tsx`). The show sheet's season rows (`li.title-season` in `src/components/TitleDetail.tsx`) are drawn without B21's 44px tick column, since the status control on the sheet writes each season: adding it is the season rows' when they open the season sheet. `watchTitle` (`src/db/watch-queries.ts`) already reads each season's status, days, rating and the history with its `season_number`.
- *From TASK-191 (8.4, PR #451), open question for the plan:* AC-3 asks for a direct visit to `/watch/tv-1396/season/2`, which today's redirect (`/watch/[id]` only) leaves not found: add a `/watch/[id]/season/[n]` redirect beside it, or read the AC as `/watch/title/tv-1396/season/2`?
- *From TASK-191 (8.4, PR #451), open question for the plan:* frames B20–B22 draw the status as a segmented row (*To watch · Watching · Watched · Dropped*) under the hero, with *Your rating* and the note before the history; TASK-191 drew the list's `TitleStatus`, open, in *Your record* after Seasons, in the book sheet's order (ui-verifier, PR #451). Match the frames on the season sheet, and bring the show sheet with it, or keep the book sheet's order on both?
- *From TASK-196 (8.7, PR #457):* the watch dashboard's *Start S{n}* (Up next cards, and the thumb bar when nothing is under way) links to the show sheet's season row, `/watch/title/[id]#season-n`: `startHref` in `src/lib/watch-filters.ts`, with `src/components/SeasonAnchor.tsx` scrolling the row into view. Repoint `startHref` to `/watch/title/[id]/season/[n]` once the season sheet exists, drop `SeasonAnchor` if nothing else lands on a `#season-n`, and update `test/e2e/watch-dashboard.spec.ts`'s Start test (it asserts the `#season-3` URL and that the row is in view) and `test/thumb-bar.test.tsx`'s start link.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the season sheet's share of the Check: it renders from cached `seasons` with no TMDB call, and back from it returns to the show's sheet. TASK-191 proves the rest; this part's merge ticks 8.4):
test that the back button dismisses the sheet and restores list
scroll position; that a direct visit to `/watch/tv-1396` renders the full page;
and that the sheet renders from cached `titles` and `seasons` with no TMDB call.
- [x] AC-2: From a show's sheet, opening *Season 2* replaces the sheet's content with the season's, and *‹ Show* returns to the show's sheet.
- [x] AC-3: A direct visit to `/watch/tv-1396/season/2` renders the full page; a season number the show doesn't have renders not-found.
- [x] AC-4: Marking the season watched there appends one `watch_events` row, and the show's progress on its sheet moves on.
- [x] AC-5: The season sheet meets the UX floor (`docs/04-design.md` § 10. The UX floor): loading and error states, *‹ Show* a real link with a name and ≥ 24px (44px on a phone), focus handled on open and back, contrast in light and dark, screenshots at each `ui.viewports` width.

## Out of scope

- Episodes (data model 2.5c).

## Files likely touched

- `src/app/@modal/(.)watch/[id]/season/[n]/page.tsx` (new), `src/app/watch/[id]/season/[n]/page.tsx` (new) — the routes
- `src/components/SeasonDetail.tsx` (new) — the sheet
- `src/db/queries.ts` — the season's read
- `test/e2e/watch-detail.spec.ts` — the ACs

## Verification

- Automated: `test/e2e/watch-detail.spec.ts` (in place, back, the direct visit, a mark).
- Manual: `npm run dev`, a show's sheet at 390px → *Season 2* → *‹ Show* → expected: back on the show.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- B20–B22's segmented status row under the hero (with *Park*) on the film and show sheets, which keep TitleStatus in *Your record*: the season sheet has it here → docs/tasks/TASK-200-watch-parked.md § Context (approved at plan)
- B21's 44px tick column on the show sheet's season rows, and B23's *Change* on a season's days, are not added: the season sheet and *Your record* write a season, and re-dating is 8.4b's → docs/05-roadmap.md § 8.4b (approved at plan)
- Frame B23 draws *Dropped* on a season; a season takes three statuses only (D-213, D-214 (3)), so it is not drawn → not tracked: the schema decides (D-1), and D-213 already says so
- Candidate decision: the season sheet is a route under the title's, drawn in the same sheet; a route opened inside a route sheet is a hop (a push), Back and *‹ show* unwind one, every close unwinds all (`RouteSheet` `scope`); a pane stays D-171's; a browser Forward is not counted → docs/review/decisions.md § D-230 (approved at plan; its number was D-228 in the plan, which TASK-252 had taken, then D-229, which TASK-201 (PR #479) took)
- `watchTitle`'s seasons JSON now carries each season's overview and note on the show sheet too, which only the season sheet draws (schema-reviewer, MINOR) → not tracked: one statement still, a few hundred bytes for one person's show; narrow it in `watchSeason` if a watch route shows in the performance budget
- `useWatchWrite`'s `if (saving) return` reads the render's state, so two taps in one tick could both post (schema-reviewer, MINOR) → not tracked: lifted unchanged from TASK-187's `TitleStatus`, and a single tap's re-render comes first in practice
- Main's CI has been red since #477 (task 5.50): `test/e2e/series.spec.ts:706`, *a finished series offers Reread…*, fails in `floor()` at line 158 (`page.locator("main")` is two elements while `/progress` still shows its loading `<main aria-busy>`), at w390-light in both of this PR's CI attempts and on main's #477 and #478; this PR's browser suite is otherwise green → not tracked: it is task 5.50's test, not this diff's; reported to the owner in the PR
- The season sheet is not B23 to the pixel (ui-verifier): the status row is three pills, not one connected track; *‹ show* is a bordered button on its own row, not an inline text link beside the title; the history is a list card; *Rate* is a select → not tracked: the owner's preview walk judges it against B23, and a restyle waits for that verdict

## Plan

_Approved 2026-12-14 at b3f984d0 ("approve plan with recommendations", given with the invocation): every recommendation below is adopted._

**Open questions, answered**

- **`/watch/tv-1396/season/2`** (TASK-191's question 1): add `src/app/watch/[id]/season/[n]/page.tsx`, a redirect beside `/watch/[id]` (D-223 (2)): a `tv-n` id and a whole season number go to `/watch/title/{id}/season/{n}`, anything else is not found. AC-3 stays verbatim.
- **Segmented status row** (question 2): the season sheet draws B23's row (*To watch · Watching · Watched*; *Dropped* is not drawn, a season takes three only: `season_status` CHECK, D-213, D-214 (3)). The film and show sheets keep their accepted order (`TitleStatus`, open, in *Your record*): reordering them is a restyle of shipped screens that no AC here asks for, and *Park* (TASK-200) joins that row.
- **`‹` label**: B23 and D-34 name where you came from, so the link reads *‹ {show name}* with the name *Back to {show name}* (as `RouteSheet`'s panes). The task's *‹ Show* is that control.

**Steps**

1. **Read** (`src/db/watch-queries.ts`, where the watch reads live; the task said `queries.ts`): `watchSeason(id, n)` is `watchTitle(id)` narrowed (one statement, the same history rules): null for a missing or removed title, a film, or a season the show doesn't have (season 0, Specials, included). `DetailSeason` gains `overview` and `notes`.
2. **Routes**: `src/app/@modal/(.)watch/title/[id]/season/[n]/` `page.tsx`, `loading.tsx`; `src/app/watch/title/[id]/season/[n]/` `page.tsx` (`generateMetadata`), `loading.tsx`; `src/app/watch/[id]/season/[n]/page.tsx` (the redirect). The title's `error.tsx` files already catch the season's (neutral, *Try again*).
3. **`RouteSheet`** (`src/components/RouteSheet.tsx`): the sheet takes `scope` (`/watch/title/{id}`) and stays while the path is the scope or under it, so show and season swap in one sheet. A route opened inside it is a **hop** (D-34: a route push, Back unwinds one level): the sheet counts hops (an in-sheet link says so first; any other path change inside the scope is a traversal) and every close goes back `hops + 1` entries (plus a pane's). On a deeper path the sheetbar's label gives way to a slot the back link is portaled into.
4. **Components**: `SeasonDetail` (server: heading, facts line, overview, *Your record*, History, as the page and the sheet), `SeasonDetailSkeleton`; client `SeasonStatus` (the segmented row, a rating select, the footer *Mark season N watched*, which reads *Mark season N watched again* once watched); `SeasonLink` (the show's season row opens the season: a real link, one hop) and `SeasonBack` (*‹ show*: in a sheet one hop deep it is `router.back()`, so the history unwinds; otherwise a push; on the full page an ordinary link). `useWatchWrite` and `RatingSelect` are lifted out of `TitleStatus` into `src/components/WatchWrite.tsx` so both controls share one write path (status POST, undo toast, refusal); `TitleStatus` behaves as before.
5. **`TitleDetail`**: each season row's name is a `SeasonLink` (≥ 44px on a phone); `#season-n` ids and `SeasonAnchor` go. **`startHref`** points *Start S{n}* at `/watch/title/{id}/season/{n}`.
6. **Styles** (`globals.css`, tokens only): the back slot, the season sheet's footer bar, the row links. **Mockup**: `design/mockups.html` § `titledetail` stays as superseded; `design/mockups-index.md` names B23–B24 as built.
7. **Tests, first**, then `verify.full` and the touched specs.

**Files**: the six route files and `SeasonDetail`, `SeasonDetailSkeleton`, `SeasonStatus`, `SeasonLink`, `SeasonBack`, `WatchWrite` (new); `RouteSheet.tsx`, `TitleStatus.tsx`, `TitleDetail.tsx`, `watch-queries.ts`, `watch-filters.ts`, `globals.css`, `scripts/lib/ci-scope.mjs` (the new components named `watch`, `SeasonAnchor` out), `design/mockups-index.md`; deleted `SeasonAnchor.tsx`. **Not in Files likely touched**: all but the routes, `SeasonDetail` and the spec (named by the Context notes or needed by the above). Tests: `test/watch-detail.test.tsx`, `test/e2e/watch-detail.spec.ts`, `test/e2e/watch-dashboard.spec.ts` and `test/thumb-bar.test.tsx` (the Start link), `test/query-budget.test.ts`, `test/loading-states.test.tsx`, `test/perf.test.ts` (unmeasured routes), `test/e2e/shard-times.json`.

**Test strategy**

- AC-1: spec "the season sheet asks TMDB nothing, and Back returns to the show's sheet"; `watch-detail.test.tsx` "the season sheet and page render with fetch failing the test".
- AC-2: spec "opening Season 2 replaces the sheet's content, ‹ show returns, Back too, and Close from the season goes to the list" (the hop count).
- AC-3: spec "/watch/tv-1396/season/2 renders the full page; season 9, 0, `x` and a film's id are not found"; `watchSeason` null cases in `watch-detail.test.tsx`.
- AC-4: spec "marking the season watched appends one watch_events row, and the show's sheet moves on" (a DB count, then back to *2 of 3 seasons · next S3*).
- AC-5: spec "the floor": focus on the heading on open, on the season's row link back, Esc, named controls ≥ 24px (44px on a phone), axe, contrast light and dark, nothing `--danger`, screenshots at each `ui.viewports` width; loading drawn (`swapMain`).
- Start link: `watch-dashboard.spec.ts` asserts `/season/3` and the season sheet; `thumb-bar.test.tsx` the new href.

**Risks**: the intercept must catch a soft navigation from the show's sheet (the spec proves it); the show's sheet must be fresh after a season write (`router.refresh()` clears the client cache; if Back still shows the old one, `SeasonBack` refreshes after it). **Size**: about 28 files; the second half of a split, mostly thin route files copied from TASK-191's, so kept whole as it was.

**Revisions after approval**

1. `test/e2e/shard-times.json` is not touched (the plan listed it): the new specs' times come from CI's run, and `e2e-budget` is the check that says when to update it.
2. `SeasonLink` and `SeasonBack` are plain anchors on a full page (no sheet open), after the browser spec showed that a soft link there is intercepted into a sheet over the page: a change to steps 4–5, recorded in D-230 (4).

## Review log

_Filled by /implement-task. One line per round._

Verify R1 PASS | CI R1 FAIL (`series.spec.ts:706`, task 5.50's test, red on main since #477) → rerun FAIL, same test, not this diff | Audit R1 PASS (all five ACs PROVEN; the thumb-bar fixture edit is a pass-through, the Start link is proven by the `startHref` unit test and the dashboard spec) | Spec R1 CHANGES (D-228 was TASK-252's) → renumbered D-230 → follow-ups check pending | Schema R1 APPROVE (2 MINOR, not tracked) | UI R1 CHANGES (the season sheet inherited the show sheet's scroll at 412 and 1280, its heading under the sheetbar) → `RouteSheet` keeps a scroll per route, headings get `scroll-margin-top`, spec added → R2 not re-walked: the spec proves the scroll, the rest of R1 passed

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1 local PASS (two CI attempts red on main's test)
- Review rounds: 2 (spec R1 and its follow-ups check, UI R1: each CHANGES, then fixed)
- First-pass AC FAILs: 0
- Plan revisions after approval: 2
