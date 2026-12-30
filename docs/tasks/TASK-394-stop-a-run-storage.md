---
id: TASK-394
title: 5.69 Stop a run, and start it again (1 of 2) — the table, the writes and the reads
status: Ready
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
lane: comics
merge: owner
plan_status: none
planned_at_commit:
---

# TASK-394 — 5.69 Stop a run, and start it again (1 of 2) — the table, the writes and the reads

## Goal

The app can remember that you gave up on a run, when and why, without touching what you read of it.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.69 (M18; screen audit, batch D: SA-12). Feature F-66. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 2** (schema and UI together, `workflow.splitPolicy: split`). TASK-395 is the screens and ticks 5.69.
- **Decided by the owner, 2026-12-28 (D-286):** one table for parked and stopped runs; a run that needs a stopped one stays blocked; the reason is optional; marking an issue starts the run again.
- **Stop and ask at plan time:** the new table, as 5.69 proposes it. The migration only adds, so it needs no `drizzle/down` file, but the table goes into `src/db/export-tables.ts` in the same PR (Hard rule 7) and carries no `user_id` (Hard rule 3).
- **What to copy:** `book_status.parked_on` for the Eastern day (D-67); the queue's rule that closing up the order and its Undo are one transaction (1.10); `withNote` in `src/components/useBookWrite.ts` with `DELETE /api/progress/book`, whose one Undo takes back a status and its note.
- **Every way an issue gets marked starts the run again:** one tick, a range, a batch, *Mark through…*, and adopting prior reads. They share few functions, so the plan lists them. Unmarking changes nothing here.
- **Which reads leave a stopped run out:** `inFlightRuns`, `inProgressRuns`, `upNext`, `nextUnread` with no run named, `lastTouchedRun` (`src/db/comics-queries.ts`), and *In the middle of* on `/progress` (`src/db/progress-queries.ts`). `doneRuns` keeps finished runs only; the stopped ones are a read of their own.
- **The comics load empties what hangs from a run.** `etl/load-comics.ps1` and `.sh` name each table they clear, on purpose, so the new one joins the list; until the comics cutover (1.28) a load clears what was stopped. The full load clears it through `CASCADE`.
- TASK-376, TASK-382 and TASK-386 (Ready) move the comics writes, reads and mark into modules of their own. Built after them, this goes in those modules.
- *From TASK-386 (6.81, PR #728):* the one tick is `markIssue(userId, placementId, restore?)` in `src/db/comics-writes.ts`, for a mark and for an undo that puts a read back; `unmarkIssue` is the untick. Its check that the placement is live runs before its transaction, not in it. A route under `src/app/api/progress` may import neither `@/db` nor the schema (`test/module-boundaries.test.ts`), so starting the run again goes inside `markIssue`.
- *From TASK-388 (6.82, PR #735):* the runs of *In the middle of* on `/progress` are now `comicsProgress` in `src/db/comics-queries.ts`, beside the other reads that leave a stopped run out; nothing in `src/db/progress-queries.ts` needs a change.
- Data model: `docs/03-data-model.md` § 4 (where 5.16's table is proposed). Rules: `.claude/rules/schema.md`. Decisions: D-67, D-91, D-105, D-286.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves its `npm test` sentence, TASK-395 the browser):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 390 and 1280px: stopping a run read to issue 9 of 28
with a typed reason takes it off *In flight* and lists it under *Stopped · 1* on
*Done* as *stopped at issue 9 of 28* with the reason; marking its next issue puts
it back on *In flight*, and Undo of that mark puts it back under *Stopped*, reason
kept. A run with it as a hard prerequisite still reads *1 run first*. `npm test`:
no `issue_progress` row changes on a stop, its Undo or *Start again*, and the
export test passes with the new table.
- [ ] AC-2: Given a run read to issue 9 of 28 and second in a queue of three, stopping it with a reason writes one row with today's Eastern date, takes it off the queue and leaves the others at 1 and 2; Undo leaves no row and the queue as it was.
- [ ] AC-3: Stopping is refused (409) for a run with nothing read, one that is finished, and one already put away.
- [ ] AC-4: Given a stopped run, marking one of its issues by a tick, a range and a batch each removes the row in the mark's own transaction, and the mark's Undo puts it back with its date and reason.
- [ ] AC-5: A stopped run is in none of the reads named in Context, `run_state` gives it the state it had, and a run that needs it reads `blocked` with the same count as before.
- [ ] AC-6: `etl/load-comics` runs on the test database with a stopped run in it, and the export holds the new table.

## Out of scope

- Any screen (TASK-395).
- Parking a run (5.16): the table allows `parked`, and nothing writes it yet.
- Changing `run_state`, `run_readiness` or any read state.
- Stopping an issue.

## Files likely touched

- `src/db/schema.ts`, `drizzle/` (generated), `src/db/export-tables.ts`
- the comics writes and reads in `src/db/` (`comics-writes.ts`, `comics-queries.ts`)
- a route under `src/app/api/runs/`, and the issue, range and batch mark routes under `src/app/api/progress/`
- `etl/load-comics.ps1`, `etl/load-comics.sh`
- `docs/03-data-model.md`

## Verification

- Automated: vitest over the write, its Undo, the refusals and each kind of mark; the export test; `etl/test_views.sql` unchanged and green.
- Manual: none; TASK-395 shows it.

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
