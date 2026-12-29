---
id: TASK-443
title: 8.12 A film's start, and when and why a title was dropped (1 of 2) — the columns, the writes and the reads
status: Ready
depends_on: [TASK-198]
size: M
model: opus
autonomy: attended
ui: false
lane: watch
merge: 4
plan_status: none
planned_at_commit:
---

# TASK-443 — 8.12 A film's start, and when and why a title was dropped (1 of 2) — the columns, the writes and the reads

## Goal

The Ledger remembers the day you started a film, and the day and the reason you gave up on a film or a show.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.12 (M24). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Stop and ask before writing the migration:** three new columns on `title_status` and two stored dates. Proposed: `started_on date`, `dropped_on date`, `drop_reason text`.
- **Three questions for the plan gate.** (1) Does each date carry a precision, as books' do (D-10)? Proposed: no; both are stamped as the day itself, as `parked_on` and `season_status.started_on` are. (2) Is *after S6* stored? Proposed: no; it comes from `season_status` already (hard rule 2). (3) Is the reason its own column, or the title's `notes`? Proposed: its own, so a drop's undo can't lose a note.
- **The writes** are `saveWatchStatus` and `undoWatchStatus` (`src/db/watch-writes.ts`), which already stamp and clear `parked_on` and a season's `started_on`. The change they answer carries the row before, so the undo has what it needs.
- Books keep a start through a finish: say in the plan whether a film's start stays when it is Watched. Nothing is filled in for films already Watching or titles already dropped: their days aren't known.
- **A start changes an order:** `watchNow` (`src/db/watch-queries.ts`) puts films after the seasons because a film has none. Say in the plan where a film with a start now goes.
- Eastern days (D-67). New columns only, so no `drizzle/down` file is due; no `user_id` (D-91). TASK-445 and TASK-394 add migrations as well: whichever comes second regenerates its own. Rules: `.claude/rules/schema.md`; `docs/03-data-model.md` § 2 (2.20).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves what is stored and undone; TASK-444 what is drawn):
(proposed) test that marking a film *Watching* stores today's
Eastern day and In flight shows *started* with it; that dropping a show with a
reason stores the day and the reason, and *Stopped* draws its month and the
reason line; that the drop's Undo clears both; and that a title with none of
the three draws as it does today.
- [ ] AC-2: Given a film *Watching* since yesterday marked *Watching* again, its start stays yesterday's; moved to *To watch* and back, it is today's.
- [ ] AC-3: Given 11:30 pm Eastern on 30 November, the stored day is 30 November.
- [ ] AC-4: Given a dropped show cleared to no status, its day and its reason are gone, and that change's undo brings both back; a rating or a note is never touched.
- [ ] AC-5: The database refuses a drop day on a title that isn't dropped, and a start on a show.
- [ ] AC-6: The status route takes a reason only with `dropped`, trims it, stores an empty one as none, and answers 400 for one that is too long.
- [ ] AC-7: The reads for *In flight* and *Stopped* answer the new fields, NULL where there is none.

## Out of scope

- Drawing any of it (TASK-444).
- Changing a day already recorded (8.4b).
- A season's own drop.

## Files likely touched

- `src/db/schema.ts`, `drizzle/` (one migration)
- `src/db/watch-writes.ts`, `src/db/watch-queries.ts`
- `src/app/api/watch/status/route.ts`
- `docs/03-data-model.md`, `docs/DIAGRAMS.md`

## Verification

- Automated: `test/watch-status.test.ts`, `test/watch-status-tabs.test.ts`.
- Manual: none: nothing is drawn yet.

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
