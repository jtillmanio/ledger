---
id: TASK-186
title: 8.3 Lists and season progress (1 of 5) — status at title and season level, the watch log and rewatches
status: Ready
depends_on: [TASK-182]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-186 — 8.3 Lists and season progress (1 of 5) — status at title and season level, the watch log and rewatches

## Goal

You can set a film's or a season's status, date and rating, and a show's rating, and every time you mark something watched it is logged, rewatches included, while a show's own state stays worked out from its seasons.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.3 Lists and season progress (M23). Feature F-51. Its **Check:** is AC-1, verbatim.
- **Split, 1 of 5** (`workflow.splitPolicy: split`: status writes and a log, a list with facts, six filters, saved views with tables of their own, and the views' screen are data, API and UI several times over). This part is the writes. TASK-187 draws the list, TASK-188 the filters, TASK-189 stores saved views, TASK-190 draws them and ticks 8.3.
- **The writes** follow books' (`saveBookStatus`, `undoBookStatus` in `src/db/writes.ts`; `src/components/useBookWrite.ts`): one route for a title or a season (`/api/watch/status`), answering an undo payload. A film takes `to_watch | watching | watched | dropped`, a season the same; a show's own row takes only a rating, notes and `dropped` (2.5b, 2.20: never `watched` or `watching`). A show's rating is set at show level, and each season keeps its own (the entry). Parking is 8.8's (TASK-200).
- **The log** (product § Watch, *rewatch history*): every *watched* mark of a film or a season appends a `watch_events` row; marking something already watched as watched again appends a rewatch whose `rewatch_of` points at the previous event and leaves the status row as it is (as `read_events` is for books, 2.17). Undo removes the event it appended. 8.4's sheets show the history (TASK-191).
- **Dates:** `watched_on` is written as TASK-182's plan settled (proposed: the Eastern day, as books'); confirm at plan time, since it is a date rule.
- Decisions: D-91; data model 2.5b, 2.5c, 2.17, 2.20. Rules: `.claude/rules/schema.md`. Hard rules 2 and 3.
- *From TASK-182 (8.1, PR #421):* `season_status.started_on` exists for 8.7's *Paused* (D-213 (3)): write it, the Eastern day, when a season enters `watching`. `watched_on` and `started_on` are `date` columns holding the Eastern day (D-67), NULL when unknown, with no precision column (D-213 (5)). `title_status` carries `kind` (the title's, by a composite foreign key): write it with the row. A show's row takes only NULL, `dropped` or `parked`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test`: marking every season watched flips the show's derived state to `watched` with nothing written to `title_status`; marking one of three gives `watching` with `next_season = 2`; a film with no seasons reports from `title_status`; marking a watched film watched again appends a second `watch_events` row with `rewatch_of` set to the first and leaves one `title_status` row. TASK-187 to TASK-190 prove the rest, and TASK-190's merge ticks 8.3):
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
- [ ] AC-2: Given a show, setting its own status to `watching` or `watched` answers 400 and writes nothing; setting `dropped` writes it, and its Undo removes it.
- [ ] AC-3: Given a season marked watched, its Undo deletes the `watch_events` row the mark appended and restores the prior `season_status`; given a rewatch, its Undo deletes only the rewatch event.
- [ ] AC-4: A rating outside the scale the plan names, or a write for a soft-deleted or missing title, answers 400 or 404 and writes nothing.

## Out of scope

- Any screen (TASK-187 onward).
- Parking (8.8, TASK-200) and the sheets' history (8.4, TASK-191).
- Episode tracking (data model 2.5c).

## Files likely touched

- `src/db/writes.ts` — the title and season writes, their undos, the log
- `src/app/api/watch/status/route.ts` (new) — the route
- `test/watch-status.test.ts` (new) — the Check's data clauses and the ACs

## Verification

- Automated: `test/watch-status.test.ts`; `npm run test:no-e2e`.
- Manual: None beyond the tests: no screen yet.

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
