---
id: TASK-200
title: 8.8 Watch status: In flight · Up next · Done (3 of 3) — Parked for films and shows, and the review
status: Done
depends_on: [TASK-198, TASK-191]
size: M
model: opus
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 429428f3
---

# TASK-200 — 8.8 Watch status: In flight · Up next · Done (3 of 3) — Parked for films and shows, and the review

## Goal

You can park a film or a show to put it away on purpose; it leaves every watch tab and slot, and comes back in the one parked review, where you keep it, put it back on To watch, or take it off the watchlist.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.8 Watch status: In flight · Up next · Done (M24). Feature F-12, F-66 and F-69. Its **Check:** is AC-1, verbatim.
- **Split, 3 of 3**; its merge ticks 8.8. F-66; D-105, D-182.
- **Storage** was asked at TASK-182's plan gate (the entry: *a `title_status` value or a row of its own*); use what was approved. A film or a show is parked, never a season.
- **Where it shows:** *Park* on the status control of a title's sheet (TASK-191) and row (TASK-187), grey when chosen (MR-D24), with an Undo. A parked title is on none of the three tabs (TASK-198), never under the dashboard's derived *Paused*, and in neither Now nor Up next (TASK-195's reads gain the filter).
- **The review** (5.15, D-182): `/parked` (`src/app/parked/page.tsx`, `src/components/ParkedRow.tsx`) gains a *Watch* group, in navigation order, longest parked first, with its age and watch's verbs **Keep parked · To watch · Off the watchlist**, each one write with Undo. The one cadence, *Done reviewing*, the Inbox's *Parked review* row and its count cover watch too (`src/lib/inbox.ts`, `src/lib/parked.ts`); the watch dashboard's rollup shows *Review N parked →* while the review is due (frames F1–F4, `design/MR-F-Unbuilt-1.dc.html`). What *Off the watchlist* writes (a soft delete, or a status) is the plan's question.
- Decisions: D-105, D-182, MR-D24. Design: F1–F4; mockup `parked`.
- *From TASK-182 (8.1, PR #421):* parked is stored as `title_status.status = 'parked'` with `title_status.parked_on` (the Eastern day), set exactly while parked (`title_status_parked_on_check`), for a film or a show, never a season (D-213 (1)). `show_progress.state` is `parked` for a parked show, read before the seasons.
- *From TASK-195 (8.7, PR #426):* the dashboard's reads (`src/db/watch-queries.ts`) already leave parked titles out. Now, Up next and *Paused* take a show by its `show_progress.state` (`watching`, or `to_watch` for Up next), so `parked` is never one of them. Now takes a film whose status is `watching`, and Up next one whose status is `to_watch` or has no status row. So *TASK-195's reads gain the filter* needs no new code: prove it here (AC-2's dashboard half), with a parked film and a parked show in `test/watch-dashboard.test.ts`.
- *From TASK-192 (8.4, PR #480):* frames B20–B22 draw the status as one segmented row under the hero (*To watch · Watching · Watched · Dropped · Park*), which the film and show sheets don't yet follow: they keep TASK-191's `TitleStatus`, open, in *Your record* (the season sheet, new in 8.4, has the segmented row, three statuses). *Park* is this task's to add to the sheets; match the frames' row there, or keep `TitleStatus`'s order, in its plan.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves none of the Check's clauses (TASK-198 proves them all); it builds the entry's *Parked* paragraph, and its merge ticks 8.8):
a show with 1 of 3 seasons watched is in In flight only; a show with
all seasons watched is in Done with nothing written to `title_status`; a
dropped film appears only under Stopped; the genre filter narrows Up next
without reordering it. A returning show with every season watched is under
*Waiting for a new season*, not in Done.
- [x] AC-2: Parking a `to_watch` film takes it off Up next on `/watch/status` and the dashboard, and its Undo puts it back in the same place.
- [x] AC-3: Given a film parked four months ago and a book parked two weeks ago, `/parked` lists *Books* then *Watch*, each with its age; *To watch* returns the film to Up next, with an Undo.
- [x] AC-4: With the review due and only a parked show, the Inbox's *Parked review* row counts 1 and the watch dashboard's rollup shows *Review 1 parked →*; after *Done reviewing* both are gone.
- [x] AC-5: *Park* and the watch group meet the UX floor (`docs/04-design.md` § 10. The UX floor): grey, never `--danger`, every verb a real button naming its title, ≥ 24px (44px on a phone row), contrast in light and dark, screenshots at each `ui.viewports` width.

## Out of scope

- Parking a season (never).
- Music and games' groups (9.3, 10.1).

## Files likely touched

- `src/db/writes.ts` — park, unpark, their undos
- `src/components/TitleStatus.tsx` — *Park*
- `src/db/queries.ts`, `src/lib/parked.ts`, `src/lib/inbox.ts` — the watch group, the filters, the counts
- `src/app/parked/page.tsx`, `src/components/ParkedRow.tsx` — the group and its verbs
- `src/app/watch/page.tsx` — the rollup line
- `test/watch-parked.test.ts` (new), `test/e2e/parked-review.spec.ts`

## Verification

- Automated: `test/watch-parked.test.ts` (park, the tabs and slots, the review's verbs, the counts), `test/e2e/parked-review.spec.ts`.
- Manual: `npm run dev`, park a show → expected: gone from the tabs, listed under *Watch* on `/parked`.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Settings' *Review parked items* becomes *Review parked items, every medium* (E17; `mockups-index.md` gives it to 8.8, 9.3, 10.3); `test/e2e/settings.spec.ts` pins the label. (approved at plan) → `docs/tasks/TASK-234-music-parked.md` § Context
- The task's Context named the frames `design/MR-E-Review-*.dc.html`; F1–F4 are in `design/MR-F-Unbuilt-1.dc.html`. (approved at plan) → not tracked: corrected in this task file's Context
- Candidate decision: watch's review verbs are the roadmap's (*To watch*, *Off the watchlist*), and *Off the watchlist* is a soft delete of the title, history kept. (approved at plan) → `docs/review/decisions.md` § D-233
- A title taken *Off the watchlist* and added again comes back parked (schema-reviewer): a re-add fills only what is empty. → not tracked: by design under D-217, recorded in D-233
- The Inbox row's *Review* button is 34px high on a phone, and the dashboards' *Review N parked →* line 24px (ui-verifier). → not tracked: both sizes predate this task (unchanged in its diff) and meet the 24px floor; the phone row target is the shared `btn sec sm`
- A parked show's sheet still reads "0 of 5 seasons · next S1" in its header (ui-verifier). → not tracked: F1–F4 draw no parked sheet header; the pressed *Park* shows the state, and the start stays as a parked book's does (D-105)

## Plan

Approved by the owner, 2026-12-14 ("approve plan with recommendations"). Recommendations taken: the verbs are the roadmap's and AC-3's (*Keep parked · To watch · Off the watchlist*; the roadmap outranks F1's *Up next · Off my list*), with F1's *Pick it back up* in *To watch*'s place for a show parked mid-way (the same write); *Off the watchlist* is a soft delete of the title (F4's "removed, history kept"), no schema change; *Park* follows *Dropped* in `TitleStatus`'s order (B20's segmented row is not this task's); each dashboard's line counts its own medium (F4); kept whole though over 8 files (part 3 of a split, no schema; Park without its review would strand a parked title).

**Steps**
1. `src/db/watch-writes.ts`: `parked` joins a film's and a show's settable statuses. Park from a film `to_watch`/`watching` (no row reads `to_watch`), a show whose `show_progress` state is `to_watch`/`watching` (`TITLE_PARKS_FROM`); else `RefusedWatch`. Entering parked stamps `parked_on` with the Eastern today; leaving clears it (existing), the undo puts back the row (existing). New `removeParkedTitle(titleId)` (soft delete, parked only, under `lockAdd`) and `undoRemoveParkedTitle(change)` (refuses once changed).
2. `src/lib/parked.ts`: `titleParkable(state)`, the browser's twin of `TITLE_PARKS_FROM`.
3. `src/db/watch-queries.ts`: `parkedTitles()`, longest parked first, with what the row says (film year; a show's seasons, last watched, mid-way). `src/db/queries.ts`: `parkedReview` gains `books` and `watch`; `parked` is their sum (the due rule reads it).
4. `src/components/TitleStatus.tsx`: *Park* after *Dropped*, `opt dnf` (grey), shown while parkable or parked; for a show a second press clears it (NULL).
5. `src/app/parked/page.tsx` + new `src/components/ParkedTitleRow.tsx`: a *Watch* group (`#parked-watch`) after *Books*, verbs *Keep parked* (no write, folds), *To watch* / *Pick it back up* (`POST /api/watch/status`: a film `to_watch`, a show NULL) and *Off the watchlist*, each with Undo; the empty slate only with nothing parked; *Done reviewing* counts both.
6. New `src/app/api/parked/watch/route.ts`: POST `{ titleId }` → *Off the watchlist*; DELETE `{ change }` → its undo.
7. `src/components/ParkedReviewLine.tsx` takes `count` and `href`; `src/app/books/page.tsx` passes the books' count; `src/app/watch/page.tsx` draws *Review N parked →* in the rollup (`/parked#parked-watch`); `src/lib/inbox.ts` + `src/app/inbox/page.tsx`: the row counts every medium, a badge per medium, *across two media* when both.
8. `design/mockups.html` + `design/mockups-index.md`: `parked` gains the Watch group, `capture`'s row its watch badge (`ui.redrawFiles`).

**Files**: the 13 source files above (new: `ParkedTitleRow.tsx`, `api/parked/watch/route.ts`; not in *Files likely touched*: `watch-writes.ts` (the watch writes live there, not `writes.ts`), `watch-queries.ts`, `ParkedReviewLine.tsx`, `books/page.tsx`, `inbox/page.tsx`, the route, the mockup), `src/app/globals.css` if the rollup line needs a rule; tests below.

**Test strategy**
- AC-1: TASK-198's tests (`test/watch-status-tabs.test.ts`) stay green; nothing here changes the tabs' reads.
- AC-2: `test/watch-parked.test.ts` "parking a to_watch film takes it off Up next on /watch/status and the dashboard; its Undo puts it back in the same place"; `test/watch-dashboard.test.ts` a parked film and a parked show in none of Now, Up next, Paused.
- AC-3: `test/watch-parked.test.ts` (order, To watch + undo, Off the watchlist + undo, the park-from rules, the twin); `test/e2e/parked-review.spec.ts` "Books then Watch, each with its age; To watch returns the film to Up next with an Undo".
- AC-4: `test/watch-parked.test.ts` (counts, due); e2e: Inbox row 1, watch rollup *Review 1 parked →*, gone after *Done reviewing*.
- AC-5: e2e: Park grey and named, the watch verbs ≥ 44px on a phone and ≥ 24px, no `--danger`, contrast light and dark, screenshots at each `ui.viewports` width (folded into the AC-3/AC-4 tests to spare the e2e budget).

**Risks**: a removed title re-added comes back parked (a re-add fills only what is empty, D-217); a season mark on a parked show leaves it parked (`show_progress` reads parked first); the e2e budget (D-161).

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 FAIL(3: ci-scope map, 2 query budgets) → R2 PASS → R3 PASS (after the schema fixes)
- CI R1 PASS (2953e215, every e2e shard, Vercel)
- Schema R1 APPROVE (3 minors fixed: `removedAt` normalised, `for no key update`, a stale-undo test; 1 by design, D-233)
- Spec R1 CHANGES (follow-up destinations, close-out work) → close-out check CHANGES (D-232 taken on main by TASK-205; renumbered D-233) → fixed
- Audit R1 CHANGES (1 NON-DISCRIMINATING: the park refusal test passed at base) → strengthened, checked against base's message by hand (not an independent re-audit)
- CI R2 FAIL (books-dashboard date bomb, on main too; fixed in #490) → R3 PASS (rebased on #490, e2e:full, every shard)
- UI R1 PASS (360–1280, light; dark at 390, 1280); AC-3's aged order and `/books`' line not reproducible on dev data (`/books` fails on dev's lagging views), both proven by `test/e2e/parked-review.spec.ts`

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 1 (schema, spec, audit, UI), plus the close-out check
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
