---
id: TASK-157
title: 4.4c A listen's date in Calibre, and a date changed on either side (1 of 2) — #listened_date
status: Review
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: abc6c2f
---

# TASK-157 — 4.4c A listen's date in Calibre, and a date changed on either side (1 of 2) — #listened_date

## Goal

The Calibre sync writes the finish of the latest listen into Calibre's `#listened_date`, the way it writes `#date_read`.

## Context

- Roadmap: `docs/05-roadmap.md` § 4.4c A listen's date in Calibre, and a date changed on either side (M16 in `docs/06-tasklist.md`). Feature F-58. Its **Check:** is AC-1, verbatim; proposed in PR #342 and agreed when it merged (2026-11-25).
- **Split, 1 of 2.** This part writes `#listened_date` out; TASK-158 takes a changed date in, the side that changed winning (D-184).
- **What exists.** `etl/calibre_sync.py` (task 4.4, D-133) writes `COLUMNS = ("#read", "#date_read", "#ledger_status", "#owned")` with `calibredb set_metadata`, `READ_COLUMNS` held back until `CALIBRE_SYNC_READS` is on; `field_value` formats each. The app's side, `src/db/calibre-sync.ts`, answers `holdingsFor` (the latest read's finish and precision) and lists `out` writes per `CALIBRE_COLUMNS`; 4.4b compares a year-only Calibre date by its year.
- **The listen's finish** is the latest `read_events` row with `format = 'audio'` (1.23, D-85), its day at noon Eastern; a year-only finish is kept as 4.4b keeps it; no dated listen clears the column. It is a read, so it waits for `CALIBRE_SYNC_READS` like `#date_read`.
- Rules: `.claude/rules/schema.md` (the sync writes back only through `calibredb`; its column list gains `#listened_date` in this PR). `docs/COMMANDS.md` names the new flag. Decisions: D-133, D-184, D-85.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves its writes, the missing column and the switch, TASK-158 the changed-date clauses):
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
- [x] AC-2: Given `CALIBRE_SYNC_READS` off, `#listened_date` is not written, as `#date_read` isn't, and the run names it as held.
- [x] AC-3: `py etl/calibre_sync.py --listened-column '#my_listen'` writes that column; the default is `#listened_date`.
- [x] AC-4: Given a listen finished `approximate` in 2025 and Calibre's `#listened_date` showing 2025 alone, the run writes nothing for it (4.4b's rule).

## Out of scope

- Taking Calibre's `#listened_date` into the Ledger (TASK-158).
- Creating the column in the owner's Calibre (the owner does it).

## Files likely touched

- `etl/calibre_sync.py` — `#listened_date` in the columns, `--listened-column`, `field_value`.
- `etl/test_calibre_sync.py` — the flag, the held column.
- `src/db/calibre-sync.ts` — `CALIBRE_COLUMNS`, the latest listen in `holdingsFor`, its `out`.
- `test/calibre-sync.test.ts` — AC-1's write clauses, AC-2, AC-4.
- `docs/COMMANDS.md`, `.claude/rules/schema.md` — the new column.

## Verification

- Automated: `test/calibre-sync.test.ts` on the test database; `py -m unittest etl.test_calibre_sync`.
- Manual: none against the owner's library; the owner's first sync with the column shows it in the run's `out`.

## Follow-ups

- Land TASK-158 before `CALIBRE_SYNC_READS` goes on at the books cutover (1.26): from then a Calibre `#listened_date` on a book with no dated listen in the Ledger is cleared, and extract loads Calibre's reads as `text` only (schema review) → docs/tasks/TASK-158-read-date-changed-side-wins.md § Context
- The reads-off test's "a changed Calibre date writes nothing to `read_events`" assertion holds trivially until TASK-158 adds the in-side; it becomes discriminating there (test audit) → docs/tasks/TASK-158-read-date-changed-side-wins.md § Context

## Plan

Approved by the owner, 2026-11-29 (with: approve every command the task needs; run the accept flow once the PR is green).

**Steps**

1. `src/db/calibre-sync.ts`: `#listened_date` in `CALIBRE_COLUMNS` after `#date_read`; `CalibreRecord` gains `dateListened` and `listenedPrecision`, validated as `dateRead` and `precision`; `holdingsFor` adds the latest `audio` read (`finished_on DESC NULLS LAST, id DESC`), so `Holding` gains `listenedOn` and `listenedPrecision`; `out("#listened_date", …)` with 4.4b's year-only rule; no dated listen clears.
2. `etl/calibre_sync.py`: `#listened_date` in `COLUMNS` and `READ_COLUMNS` (held, and named, until `CALIBRE_SYNC_READS`); `--listened-column` (default `#listened_date`) in the lookups; `read_library` reads it with `cal.custom_column` and `cal.read_date` and sends `dateListened`; `field_value` formats it as `#date_read` (the day at noon Eastern); a library without it is named and skipped by the existing missing check.
3. `src/lib/calibre-log.ts`: the label *Date listened*, so the log page doesn't show the raw column name.
4. `docs/COMMANDS.md` (the flag, the column), `.claude/rules/schema.md` (the sync's written columns).

**Files**: the four above, plus `test/calibre-sync.test.ts`, `etl/test_calibre_sync.py`, `test/calibre-sync-command.test.ts` (not in the list: its fixture library lacks the column, so it gains one by default, and two `skippedColumns` assertions follow the column list). `src/lib/calibre-log.ts` is also not in the list. 8 files, no schema, no UI.

**Test strategy**

- AC-1 (write clauses): `test/calibre-sync.test.ts` describe "#listened_date (task 4.4c)": a text read 2026-03-01 and an audio read 2026-05-02 give `#date_read` and `#listened_date` 2026-05-02; a text-only book gets no `#listened_date`; a second run after the write changes nothing; an undated listen clears it; `missingColumns: ["#listened_date"]` is skipped, the run 200. End to end: `test/calibre-sync-command.test.ts`, `#listened_date` in the "named and skipped, exit 0" list.
- AC-2: the command test with `CALIBRE_SYNC_READS` off: `skippedColumns` `#read, #date_read, #listened_date`, the printout names all three; a Python unit test for the held list.
- AC-3: Python, `main`'s default and `write_back` with the lookup `#my_listen`; a command-test run with `--listened-column '#my_listen'` writes the fixture's column.
- AC-4: `test/calibre-sync.test.ts`: an `approximate` 2025 listen against Calibre's `2025` writes nothing.
- The Check's changed-date clauses are TASK-158's.

**Revision 1 (during Phase 2)**: `test/calibre-page.test.tsx` gains one assertion for step 3's label (*Date listened*), so the `src/lib/calibre-log.ts` change has a test that fails without it. Tests only; no new code file.

**Risks**: pinned shapes (`calibre-sync.test.ts` holdings, `calibre-sync-command.test.ts` `skippedColumns`) change with the column list. No stored date changes how it is written or read; only Calibre gets a new value.

## Review log

Verify R1 PASS | CI R1 PASS (every area, 6836f92) | Schema R1 APPROVE (1 minor → follow-up) | Spec R1 CHANGES (the Check's switch clause UNTESTED) → fixed (aa8d16a) | Verify R2 PASS | Spec R2 APPROVE | Schema not re-run (fix touched a test only) | Audit R1 PASS | UI n/a (`ui: false`; one unit-tested label in `src/lib`) | Claude PR review: no issues

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2 (spec), 1 (schema)
- First-pass AC FAILs: 0 (1 UNTESTED clause: the Check's switch clause)
- Plan revisions after approval: 1 (a label assertion in `test/calibre-page.test.tsx`)
