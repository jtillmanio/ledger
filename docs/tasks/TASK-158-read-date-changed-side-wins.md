---
id: TASK-158
title: 4.4c A listen's date in Calibre, and a date changed on either side (2 of 2) — the side that changed wins
status: Review
depends_on: [TASK-157]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 87f294b
---

# TASK-158 — 4.4c A listen's date in Calibre, and a date changed on either side (2 of 2) — the side that changed wins

## Goal

From the books cutover, a read or listen date changed in Calibre comes into the Ledger, unless the Ledger changed it too, in which case the Ledger's stands and the run says so.

## Context

- Roadmap: `docs/05-roadmap.md` § 4.4c (M16). Feature F-58. Its **Check:** is AC-1, verbatim; proposed in PR #342 and agreed when it merged (2026-11-25).
- **Split, 2 of 2.** TASK-157 writes `#listened_date` out.
- **D-184** (amends D-133): for `#date_read` and `#listened_date`, compare Calibre's value with what it held at the end of the last run. Changed in Calibre only: re-date that read (the latest read, or the latest listen) through `redateBookRead` (`src/db/writes.ts`, 1.17b), and list it under *in*. Changed in the Ledger only: written out, as now. Both: the Ledger's is written and the run lists the conflict. A cleared Calibre date never unreads a book: a conflict. Only with `CALIBRE_SYNC_READS` on; before, reads come only through extract (D-87).
- **Stop and ask at plan time: the last value.** The run log (`calibre_syncs.report`) stores what changed (`in`, `out`), not every book's value. If the last value can't be read from it, keeping it is a new record, which is a schema change (CLAUDE.md). The plan states which, and asks before any migration.
- **What exists.** `syncCalibre` in `src/db/calibre-sync.ts` (one transaction, one log row); `src/lib/calibre-log.ts` and `src/app/settings/calibre/page.tsx` draw each run's changes.
- Rules: `.claude/rules/schema.md` (Calibre is the source of truth for a book's data; the Ledger's reads; rank moves only through the rank helpers: a re-date that moves a ranked read leaves its year, `leaveYear`). Decisions: D-133, D-184, D-87, D-169.
- *From TASK-160 (5.7b, PR #363), open question for the plan:* the sync now makes a matched book with no status row Unlisted, unless Calibre marks it read (D-185; AC-2, read literally by the owner at TASK-160's plan gate). Such a book, typically a wanted one on Coming out that Calibre already marks read, gets nothing written: no status, no read, so it stays on Coming out, and with `CALIBRE_SYNC_READS` on the run would write `#read` false back over Calibre's read. Does a Calibre read on a Ledger book with no read count as *changed in Calibre only* under D-184, so it comes in as the book's first read (and status `read`), or is it left as it is?
- *From TASK-157 (4.4c, PR #365):* land before `CALIBRE_SYNC_READS` goes on at the books cutover (1.26). From then TASK-157's write clears a Calibre `#listened_date` on any book with no dated listen in the Ledger, and extract loads Calibre's reads as `text`, never `audio`, so a listen date the owner keeps only in Calibre would be wiped unless this task's in-side has landed (schema review of PR #365).
- *From TASK-157 (4.4c, PR #365):* the reads-off command test (`test/calibre-sync-command.test.ts`, "holds the Ledger's reads back … #listened_date with them") asserts the Check's switch clause (a changed Calibre `#read_date` and `#listened_date` write nothing to `read_events`). It holds trivially until this task adds the in-side, so it becomes discriminating here; keep it passing, and give it a changed date on each column if the fixture changes (test audit of PR #365). The fixture library has a `listened_date` column, and `Fixture.dateListened` sets Calibre's value.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the changed-date and conflict clauses, TASK-157 the writes):
with
the test database and `CALIBRE_SYNC_READS` on: a book with a text read
finished 2026-03-01 and an audio read finished 2026-05-02 gets `#date_read` and
`#listened_date` 2026-05-02, and a book with only a text read gets no
`#listened_date`. On the next run, with Calibre's `#listened_date` changed to
2026-05-09 and the Ledger unchanged, the audio read finishes 2026-05-09 and the
report lists it under *in*, with nothing out for that column; with both sides
changed, the Ledger's date is written and the report lists the conflict. A
library without `#listened_date` is named and skipped, and the run succeeds.
With `CALIBRE_SYNC_READS` off, a changed Calibre date writes nothing to
`read_events`.
- [x] AC-2: Given Calibre's `#date_read` changed to another year on a ranked read and the Ledger unchanged, the read is re-dated and leaves its old year's ranking in the same transaction (`leaveYear`, D-169).
- [x] AC-3: Given Calibre's date cleared on a read book, the book stays read, its date is unchanged, and the report lists the conflict.
- [x] AC-4: Given the first run after this change (no earlier value to compare), nothing is taken in and the Ledger's dates are written, as before.

## Out of scope

- Any other Calibre column changing direction (status and owned stay the Ledger's).
- Showing conflicts anywhere but the run's report and its existing page listing.

## Files likely touched

- `src/db/calibre-sync.ts` — the comparison, the re-date, the conflict entries.
- `src/db/writes.ts` — `redateBookRead` reused under the sync's transaction.
- `src/lib/calibre-log.ts` — conflict entries read for the page, if the report shape gains a kind.
- `test/calibre-sync.test.ts` — AC-1's changed-date clauses, AC-2 to AC-4.
- `src/db/schema.ts`, `drizzle/` — only if the owner approves a record of last values.

## Verification

- Automated: `test/calibre-sync.test.ts` on the test database (two runs per case, with `CALIBRE_SYNC_READS` on and off).
- Manual: after the cutover, the owner changes one `#date_read` in Calibre and syncs → expected: the run's log lists it under *in* and the book's date line shows Calibre's day.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The books cutover: run one sync with the reads held before the switch, so the first sync after it has a record and Calibre's listen dates and reads come in rather than being cleared (approved at plan) → docs/tasks/TASK-061-books-cutover.md § Context
- Candidate decision: the record of both sides keyed on Calibre's id and kept through the cutover load; a Calibre-only read or listen comes in; conflicts are notes (approved at close-out: "go with recommendations") → docs/review/decisions.md § D-193
- The data model doc's table of additions lacks the new table (approved at close-out: "go with recommendations") → docs/03-data-model.md § 4.1 By task
- In the one run straight after a write, Calibre showing its old value again reads as a failed write (the Ledger's is written again, no note) → not tracked: accepted as is; documented in D-193, the AC-3 test and the Plan
- The record keeps the Ledger's day, not its precision: a precision alone changed in the Ledger is not a change (schema review R1) → not tracked: accepted as is; documented in `takeReads`
- No test pins the early ranking lock's guard (`readsMayMove`; test audit note) → not tracked: a locking detail with no observable result; the order is recorded in comments at the lock and in `takeReads`

## Plan

Approved 2026-11-29. Owner's answers at the plan gate:

- **The last value is a new table** (the schema ask): the run log holds only what a run asked to write, where it differed, and `out` is no proof a write landed (a held column, a failed `calibredb`). `calibre_dates (book_id → books ON DELETE CASCADE, column, calibre_id, calibre_value text, ledger_value date)`, PK `(book_id, column)`, no `user_id` (D-91), in `export-tables.ts`. Two values per book and column, what Calibre showed and what the Ledger held at the end of the run, so a failed write (Calibre still showing its old value) is not read as a change in Calibre. Every run records them, held runs included, so the cutover has a baseline; only the first run after this deploys has none (AC-4).
- **A Ledger book with no read that Calibre marks read or dates** (TASK-160's question): Calibre's read comes in as the book's first read (`text`, status `read`), on any run with the read columns not held, unless the record says the Ledger had a read at the last run (a read undone in the Ledger still goes out cleared).
- **A conflict is a line in the run's notes** (the page and the command already list notes; no UI change).

Steps:

1. Tests first, `test/calibre-sync.test.ts`, a new describe: AC-1's changed-date clause (Calibre's `#listened_date` 2026-05-09, the Ledger unchanged → the audio read finishes 2026-05-09, listed under *in*, nothing out for the column), its conflict clause (both changed → the Ledger's written, a conflict note) and its switch clause (`#date_read`/`#listened_date` held → nothing to `read_events`); AC-2 (a ranked read moved to another year leaves its year, ranks close up); AC-3 (a cleared date: still read, date unchanged, a conflict note, the Ledger's written back); AC-4 (no record: nothing in, the Ledger's written); the no-read book (first read in; not when the Ledger had a read at the last run). `test/calibre-sync-command.test.ts`'s reads-off test keeps passing, with a changed date on each column.
2. `src/db/schema.ts`: `calibre_dates`; `npm run db:generate` (an added table: no down file); `src/db/export-tables.ts`.
3. `src/db/writes.ts`: `redateBookRead`'s finished-read body becomes `redateReadIn(tx, userId, …)`, used by it and by the sync under the sync's transaction. Lock order addLock → ranking → book; nothing takes them reversed (add flows never rank).
4. `src/db/calibre-sync.ts`: read the records and the Ledger's dates before any write; per book and date column: Calibre changed only → re-date the latest read (`#date_read`) or the latest listen (`#listened_date`), listed under *in*; the Ledger changed only → out, as now; both → out plus a conflict note; cleared in Calibre → a conflict note, the Ledger's written back; no in-side for a column in `missingColumns` (held or absent); the no-read book as above. Write the records at the end of the run. If both columns would re-date one read to different days: a conflict, the Ledger's kept.
5. Comparisons use 4.4b's rule (a Calibre year alone is in step with any day in it); a Calibre year re-dates to its July 1st `approximate`, as extract reads it: no change to how a date is stored or interpreted.

Files: `src/db/calibre-sync.ts`, `src/db/writes.ts`, `src/db/schema.ts`, `drizzle/00xx_*.sql` + `drizzle/meta/*`, `src/db/export-tables.ts`, `test/calibre-sync.test.ts`, `test/calibre-sync-command.test.ts`. Not touched (vs Files likely touched): `src/lib/calibre-log.ts` (conflicts are notes).

Test strategy: every AC in `test/calibre-sync.test.ts` on the test database, two runs per case; the switch clause also in `test/calibre-sync-command.test.ts`; the table in the export via `test/export-tables.test.ts`.

Revisions agreed during implementation (owner, 2026-11-29):

1. **The record is one row per book, keyed on Calibre's id, with no foreign key**: `calibre_sync_reads (calibre_id PK, calibre_date_read, calibre_listened, ledger_read, ledger_date_read, ledger_listened)`. One row per book because the first-read rule needs the Ledger's read flag (an undated read and no read both leave a null date). Keyed on `calibre_id` because the books cutover's last load truncates `books` CASCADE: a `book_id` foreign key would leave the first sync after the cutover with no record (AC-4's first run), and the Calibre-only dates would be cleared after all.
2. **A listen only Calibre dates comes in** (TASK-157's note): with a record that says the Ledger had no listen, the read finishing that day becomes `audio` (`makeListenIn`, new), else a listen is logged beside the book's reads, unranked (`logPastReadIn`). A book not read: a note.
3. **The first-read rule applies once a record exists** (AC-4: the first run takes nothing in). Held runs record too, so the cutover has one.
4. `saveBookStatus` and `logPastRead` get the same `…In(tx)` twin as `redateBookRead`, and `rankingLock` is exported, so the sync makes the app's writes inside its own transaction.
5. Files added to the list: `test/db.ts` (`truncateAll` empties the new table, which no longer goes with `books`), `test/comics-load.test.ts` (the table is books-side; its every-table check), `.claude/rules/schema.md` (the sync's rule, amended by D-184).
6. A known limit, documented in the tests: the record keeps what Calibre showed *before* a run's write, so in the one run straight after a write, Calibre showing its old value again reads as a failed write (the Ledger's is written again, no note). Nothing in the Ledger is lost.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS | CI R1 PASS (5c132c2)
- Spec R1 CHANGES (ranking lock after book rows, D-169) | Schema R1 CHANGES (the same, and a book row asked for after the listen lock) → fixed in a96a995
- Verify R2 PASS | Spec R2 APPROVE | Schema R2 APPROVE | CI R2 (a96a995) see the PR
- Audit R1 PASS (every AC PROVEN; the guard cases discriminate under mutation) | UI: not run (`ui: false`, no UI files)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2
- First-pass AC FAILs: 0 (one rule finding, the lock order, in R1)
- Plan revisions after approval: 6 (the record's shape and key, the listen rule, the first-read rule's record gate, the `…In(tx)` twins, three more files, the documented limit), each agreed with the owner
