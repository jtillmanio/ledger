---
id: TASK-187
title: 8.3 Lists and season progress (2 of 5) — the watch list: rows with their facts, derived progress, inline status
status: Ready
depends_on: [TASK-186, TASK-185]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser: a show row shows its season and episode totals from `show_progress`. TASK-186 proves the writes, TASK-188 the filters, TASK-189 and TASK-190 the views):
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
- [ ] AC-2: Given a show with 1 of 3 seasons watched and 28 episodes in all, its row reads *1 of 3 seasons*, *3 seasons · 28 episodes* and next *S2*; given a 169-minute film, its row reads *2h 49m*.
- [ ] AC-3: Choosing *Watched* on a season from the list writes it without a reload, the row's progress moves on, and the toast's Undo puts both back.
- [ ] AC-4: A film's director shows on its second line, and a show's creator on its.
- [ ] AC-5: The watch list meets the UX floor (`docs/04-design.md` § 10. The UX floor): empty (TASK-185's first run), loading skeleton and error states drawn, the status control a real control with a name and ≥ 24px (44px on a phone row), contrast in light and dark, screenshots at each `ui.viewports` width.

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
