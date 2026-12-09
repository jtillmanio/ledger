---
id: TASK-187
title: 8.3 Lists and season progress (2 of 5) — the watch list: rows with their facts, derived progress, inline status
status: Review
depends_on: [TASK-186, TASK-185]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: a667785c
---

# TASK-187 — 8.3 Lists and season progress (2 of 5) — the watch list: rows with their facts, derived progress, inline status

## Goal

The watchlist lists every film and show with its year, network or studio, length and director or creator, a show's progress in seasons, and its status, date and rating editable in place.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.3 Lists and season progress (M23). Feature F-51. Its **Check:** is AC-1, verbatim.
- **Split, 2 of 5**; TASK-186 built the writes.
- **Where:** the list is `/watch` (in place of TASK-185's first run once anything is tracked) until 8.7 moves it to `/watch/list` (TASK-196). Frame B16 (`design/MR-B2-Watch-screens-1.dc.html`) draws it; the season is the unit everywhere (D-179).
- **A row:** the title; in grey its year, its network or studio and its length, a film's runtime (*2h 49m*) or a show's *3 seasons · 28 episodes* from `show_progress`; a director or creator on the second line; a show's derived progress, *2 of 3 seasons*, and its next unwatched season, never a stored status. Status, date and rating inline at title and season level (how a show row opens its seasons is the plan's), through TASK-186's route, with an Undo toast (`src/components/Undo.tsx`).
- **The status control** follows books' (`src/components/BookStatus.tsx`): *To watch · Watching · Watched · Dropped*, *Dropped* grey (MR-D24).
- **The read:** titles with `show_progress`, their status rows and the first director or creator (`src/db/queries.ts`), `deleted_at IS NULL` (hard rule 4).
- New browser specs carry the `watch` area (TASK-134; `test/e2e-guard.test.ts` fails a spec with none).
- Decisions: D-177, D-179, MR-D24. Design: B16; `docs/04-design.md` § 11. Interface.
- *From TASK-186 (8.3, PR #424):* the row's inline status, day and rating write through `POST /api/watch/status` (`{ titleId | seasonId, status?, watchedOn?, rating?, notes? }`, answering `{ change }`; `DELETE { change }` is the Undo, 409 once it has moved on). A rating is 0.5 to 5 in half steps (D-214). *Watched* on something already watched **appends a rewatch** (by design, roadmap 8.3), so a double tap logs two watches: the control should make a rewatch a deliberate choice (a confirm, or a distinct *Watched again*), not a repeat of the same tap. A show's row takes only `dropped` (or `null`), a rating and notes; its progress is `show_progress`'s.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser: a show row shows its season and episode totals from `show_progress`. TASK-186 proves the writes, TASK-188 the filters, TASK-189 and TASK-190 the views):
test that marking every season watched flips the show's derived state
to `watched` with nothing written to `title_status`; that marking one of three
gives `watching` with `next_season = 2`; and that a film with no seasons still
reports correctly from `title_status`. Marking a watched film watched again
appends a second `watch_events` row with `rewatch_of` set to the first and
leaves one `title_status` row. The person filter for a director narrows the
list to titles crediting them as director, and the network filter *HBO* to
titles listing HBO. A show row shows its season and episode totals from
`show_progress`. A view saved as studio + film reopens with both filters set,
survives a reload, and includes a matching film added after it was saved;
deleting the view changes no title. A film added to that view by hand appears
in it with an *added* tag, though no filter matches it. A matching film
removed from the view is absent there, still appears on the unfiltered list,
and *Put back* restores it. A view with no filters shows exactly its
additions.
- [x] AC-2: Given a show with 1 of 3 seasons watched and 28 episodes in all, its row reads *1 of 3 seasons*, *3 seasons · 28 episodes* and next *S2*; given a 169-minute film, its row reads *2h 49m*.
- [x] AC-3: Choosing *Watched* on a season from the list writes it without a reload, the row's progress moves on, and the toast's Undo puts both back.
- [x] AC-4: A film's director shows on its second line, and a show's creator on its.
- [x] AC-5: The watch list meets the UX floor (`docs/04-design.md` § 10. The UX floor): empty (TASK-185's first run), loading skeleton and error states drawn, the status control a real control with a name and ≥ 24px (44px on a phone row), contrast in light and dark, screenshots at each `ui.viewports` width.

## Out of scope

- Filters (TASK-188), saved views (TASK-189, TASK-190), the sheet (8.4, TASK-191) and the move to `/watch/list` (8.7, TASK-196).
- Where to watch on a row (8.9, TASK-205).

## Files likely touched

- `src/app/watch/page.tsx`, `src/app/watch/loading.tsx` — the list
- `src/components/TitleRow.tsx` (new), `src/components/TitleStatus.tsx` (new) — the row and its control
- `src/db/queries.ts` — the list's read
- `src/lib/format.ts` — runtime and season/episode wording
- `test/watch-list.test.ts` (new), `test/e2e/watch-list.spec.ts` (new) — the read, the wording, an inline write

## Verification

- Automated: `test/watch-list.test.ts` (the read and the wording), `test/e2e/watch-list.spec.ts` (the totals, an inline mark and its Undo).
- Manual: `npm run dev` with two titles added → expected: the facts in grey and a season marked from the list.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Frame B16 writes a film's runtime *1 h 49*, the roadmap and AC-2 *2h 49m* (other frames use *2h 46m*): the list follows the roadmap; the frame is redrawn in the design tool (approved at plan) → docs/OWNER-CHECKLIST.md § Actions from follow-ups
- The row's title opens the film or show sheet once 8.4 builds it: today it is plain text (approved at plan) → docs/tasks/TASK-191-watch-title-sheets.md § Context
- The row's director or creator links to their person page once 8.10 builds it: today it is plain text (approved at plan) → docs/tasks/TASK-206-watch-person-pages.md § Context
- `TitleRow` and `TitleStatus` are only the watch routes' components but aren't named in `MEDIUM_COMPONENTS` (`scripts/lib/ci-scope.mjs`), so a later PR touching only them runs every area of the browser suite → docs/tasks/TASK-188-watch-list-filters.md § Context
- The watch list's own frame in `design/mockups.html` (and its `design/mockups-index.md` row), owed by 8.3 (mockups-index § Nov 2026, mediums review: "— (new) the watch list and saved views … B16–B19 · 8.3"), isn't drawn here: the list is still gaining its filters (TASK-188) and saved views (TASK-189, TASK-190), so the last of them draws it once, B16–B19 whole (spec-reviewer R1) → docs/tasks/TASK-190-watch-saved-views-screen.md § Context
- `watchTracksAny()` (`src/db/watch-queries.ts`) has no caller in the app now that the list's one read decides the first run; it stays, with its test, because TASK-196's dashboard on `/watch` needs exactly that check again once the list moves to `/watch/list` (spec-reviewer R1); the move's other files are named there too → docs/tasks/TASK-196-watch-dashboard-page.md § Context
- The control's *Watched on* input is the day the next Watched mark sends (today by default), not the stored day, which shows as text (*Watched 1 Dec 2026*); ui-verifier read it as the saved day not showing. Showing and re-dating each watch's day is the history sheet's (D-214 (2)) → docs/tasks/TASK-191-watch-title-sheets.md § Context
- `next dev` (Next 16.5's `experimental.agentUpgrade`) writes an untracked `AGENTS.md` in each new worktree, which stopped the test auditor's clean-tree check once; moved out of the tree by hand here → docs/OWNER-CHECKLIST.md § Actions from follow-ups
- The UI walk's two adds (Interstellar, Severance) were taken back with their Undo, which soft-deletes the `titles` rows, so two soft-deleted titles remain in the development database → not tracked: the development database is disposable (`npm run db:refresh` replaces it), and no screen shows a soft-deleted title

## Plan

_Approved 2026-12-08 (owner: "use all recommendations for plan and approve plan")._

**Steps**
1. `watchList()` in `src/db/watch-queries.ts`: one statement, every live title (hard rule 4), films and shows, ordered by name: kind, id, name, year, place (a show's first network, a film's first studio), runtime, poster, the first director (film) or creator (show) by ordinal then name, the film's `title_status` (none reads `to_watch`) or the show's `show_progress` state, its rating and watched day, and for a show `show_progress`'s totals, watched count and next season, and its seasons ≥ 1 (id, number, episodes, air year, status, rating) as JSON. Nothing stored (hard rule 2).
2. Wording in `src/lib/format.ts`: `runtimeWords(169)` → *2h 49m* (*2h*, *45m* at the edges), `seasonsWords(3, 28)` → *3 seasons · 28 episodes* (singular forms; no episodes → *3 seasons*), `seasonProgress(1, 3)` → *1 of 3 seasons*.
3. `src/components/TitleRow.tsx` (server): `RowCover` from TMDB's documented image base (no API call at render), the title, *Directed by* / *Created by* on the second line, the grey facts line (*2024 · A24 · 2h 49m*, *2022 · HBO · 3 seasons · 28 episodes*), a show's *1 of 3 seasons · next S2*, then the control.
4. `src/components/TitleStatus.tsx` (client), BookStatus's shape: the badge (the stored film status, the show's derived state) is the button that opens the panel. A film: *To watch · Watching · Watched · Dropped* (`aria-pressed`, Dropped the grey `.dnf` stop, MR-D24); once watched, Watched is pressed and does nothing, and a separate *Watched again* logs the rewatch (TASK-186's note). A show: one line per season with *To watch · Watching · Watched* (and *Watched again*), then the show's own *Dropped* toggle (sends `dropped` / `null`). The day: a *Watched on* date input (today by default, never after; cleared = unknown) sent with a Watched mark (D-214 (2)); a *Rating* select (0.5–5 in halves, *—* clears; D-214 (1)) for the film, the show and each season. Every write goes through `POST /api/watch/status`, then `router.refresh()` (no reload), and pushes an Undo whose inverse is `DELETE { change }`; a 409 or failure says so through the toast's `fail`. 44px options on a phone.
5. `/watch` (`page.tsx`): `watchList()` replaces `watchTracksAny()` (still one query, one wave); with rows it draws the list under a mono count; with none, TASK-185's first run, unchanged.
6. `loading.tsx` paints the list's rows (`BookRowsSkeleton`: cover box, title, sub-line, badge); new `error.tsx`: a neutral line with a grey ×, *Try again*.
7. CSS in `globals.css` for the row and season lines, tokens only (hard rule 6).

**Files**: `src/db/watch-queries.ts` (the read; *flagged*: the task named `queries.ts`, but watch's reads live here since TASK-195), `src/lib/format.ts`, `src/components/TitleRow.tsx` (new), `src/components/TitleStatus.tsx` (new), `src/app/watch/page.tsx`, `src/app/watch/loading.tsx`, `src/app/watch/error.tsx` (new, *flagged*: AC-5's error state), `src/app/globals.css` (*flagged*), `test/watch-list.test.ts` (new), `test/e2e/watch-list.spec.ts` (new), `test/loading-states.test.tsx` and `test/query-budget.test.ts` (*flagged*: /watch's skeleton pieces and the budget's comment move with it).

**Test strategy**
- AC-1 (this task's part): `test/e2e/watch-list.spec.ts` › "a show row reads its totals from show_progress…" (seeded show: 10 + 10 + 8 episodes); `test/watch-list.test.ts` › the read reports show_progress's totals, derived state and next season, and a film's status from title_status.
- AC-2: `test/watch-list.test.ts` › the wording (*1 of 3 seasons*, *3 seasons · 28 episodes*, *2h 49m*) and the read's fields; the browser spec reads them on the rows.
- AC-3: the spec › choosing Watched on S2 writes `season_status` without a reload, the row reads *2 of 3 seasons · next S3*; Undo puts the row and the database back.
- AC-4: the read test (first director / creator, by ordinal) and the spec (the second lines).
- AC-5: the spec's FLOOR test (axe, contrast, 24/44px targets, no horizontal scroll, screenshots at each layout, light and dark); the loading skeleton (`loading-states.test.tsx`) and the error state (rendered and checked in the browser, as started-series.spec does).

**Revision 1 (after approval)**: `test/e2e/shard-times.json` gains the new spec's time (`w390-light|watch-list.spec.ts`, 20 s), as earlier task PRs did for theirs: without it the committed 10-shard plan priced the spec at the default and `test/e2e-shards.test.ts` failed its 3% balance (verify R1).

**Risks**: a show with many seasons makes a long panel (it only opens on demand); the list holds every title in one read (fine at hundreds; filters are TASK-188's).
**Size**: 12 files counting tests, over the 8 the split rule names; kept whole (owner's "use all recommendations"): this is already 2 of 5, and the extra files are CSS, an error boundary and two lines in existing tests.

## Review log

- Verify R1 FAIL (2: `reading-log.test.tsx` counts the `.date-line` rules, a redundant one of mine removed; `e2e-shards.test.ts` 10-shard balance, the new spec's time added: plan revision 1) → R2 PASS | touched specs PASS (21, w390-light and w360-light)
- CI R1 PASS (every area, e2e full 1–10/10, `tests`, `check`, Vercel) | Claude PR review: no issues
- Spec R1 CHANGES (follow-ups only: the owed mockup frame unrecorded; `watchTracksAny` unsettled) → bullets added; re-checked in the close-out follow-ups check | Schema R1 APPROVE | Audit R1 NOT RUN (tree not clean: the task-file bullets, and `next dev`'s `AGENTS.md`) → R2 PASS | UI R1 PASS (all six widths, light and dark; no console errors)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1 (spec-reviewer's follow-ups re-checked at close-out)
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (`test/e2e/shard-times.json`)
