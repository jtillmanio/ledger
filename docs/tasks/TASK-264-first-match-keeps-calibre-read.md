---
id: TASK-264
title: 4.9 A book the sync matches for the first time keeps Calibre's read
status: Ready
depends_on: []
size: S
model: opus
autonomy: attended
ui: false
lane: calibre
merge: owner
plan_status: none
planned_at_commit:
---

# TASK-264 — 4.9 A book the sync matches for the first time keeps Calibre's read

## Goal

A book you finish before its first Calibre sync (a wanted book, or one already on your list) comes into the Ledger as Read with Calibre's date, instead of having its read wiped from Calibre and the book left Unlisted.

## Context

- Roadmap: `docs/05-roadmap.md` § 4.9 (M16). Its **Check:** is AC-1, verbatim. Owner, 2026-12-16 (D-234); not a cutover gate.
- **The defect today** (`src/db/calibre-sync.ts`): a newly matched book has no `calibre_sync_reads` record, so `takeReads` skips it (`if (!h || !was) continue`). The write-back then sends the Ledger's *not read* (`out("#read", …)`, `dateOut("#date_read", …)`) over Calibre's read. On the next run Calibre shows it unread, so a wanted book becomes Unlisted (5.7b, D-185), and the read is gone from both sides. TASK-160's follow-up foresaw it and routed it to 4.4c, whose answer (D-184) brings the read in only once a record exists.
- **D-234:** a matched book with no record reads as if the last run had left neither side a read: 4.4c's first-read branch (`firstReads && !was.ledgerRead && calibreRead(rec).read` → `saveBookStatusIn`, status `read`) and new-listen branch (`now && !was.ledgerListened` → `makeListenIn` / `logPastReadIn`) run for it in the same run. The re-date branches do not: a book the Ledger has a read of keeps D-184's first-run rule (the Ledger's goes out).
- **Locks (the plan must keep the order):** `syncCalibre` takes `rankingLock` only when `calibre_sync_reads` has any row; `takeReads` returns when `prior.size === 0` and locks only the books with a record (`touched`). Both must include a first-matched book, so the ranking lock still comes before any book's row, then the book rows in id order, then the listen lock (the function's own comment).
- The status write for a wanted book: `withStatus` is read before `takeReads`, and the `unlisted` insert is skipped when `calibreRead(rec).read` (TASK-160 AC-2), so a first-matched wanted book Calibre marks read reaches `takeReads` with no status, and `saveBookStatusIn` makes it Read.
- Tests that change: `test/calibre-sync.test.ts` *a wanted book Calibre marks read … (AC-2)* (5.7b) and *not on the first run, with no record (AC-4)* (4.4c) now expect Calibre's read in.
- `.claude/rules/schema.md` (the Calibre bullet: "a Calibre read on a book the Ledger has none of … come in once a record says the Ledger had none") and the Unlisted bullet ("a matched book with no status row that Calibre doesn't mark read") are updated to D-234 in this PR.
- TASK-265 (4.10) also edits `planRun` in the same file; whichever merges second rebases.
- Decisions: D-87, D-133, D-184, D-185, D-234.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): with the test database, a wanted book (a `releases` row, no status,
no Calibre id) and a To read book, each matched for the first time by a
payload that marks it read on 2026-12-10, `exact`: after one sync each is Read
with one `read_events` row (2026-12-10, `exact`, `text`) and listed under *in*
(status and read), the wanted book has left Coming out, and the run's *out*
has no `#read` or `#date_read` write for either. The same payload dating a
listen on 2026-12-12 also logs an `audio` read on that day. A second identical
sync writes nothing for them. A first-matched wanted book Calibre doesn't mark
read is Unlisted, and a first-matched book with a Ledger read sends that read
out, as before.
- [ ] AC-2: Given a first-matched book Calibre dates with a year alone (`2026`), it becomes Read on 2026-07-01, `approximate` (data model 2.17), as a created book's is.
- [ ] AC-3: Given the read columns held (`missingColumns` names `#date_read` and `#listened_date`), a first match takes nothing in, as today.
- [ ] AC-4: Given a run with no `calibre_sync_reads` rows at all and one first-matched book Calibre marks read, the run takes the ranking lock before any book row (a test that a concurrent rank write waits, or the lock order asserted as the file's other lock tests do).
- [ ] AC-5: `.claude/rules/schema.md` states D-234's rule where it states 4.4c's and 5.7b's.

## Out of scope

- Re-dating a read the Ledger already has on a first match (D-184 stands).
- A book created by the sync (it already takes Calibre's read, 1.18, 4.4).
- Holding a first match for a decision, or any UI.
- 4.10's new waiting kind.

## Files likely touched

- `src/db/calibre-sync.ts` — `takeReads` (a missing record read as none), the lock conditions in `syncCalibre` and `takeReads`
- `test/calibre-sync.test.ts` — AC-1 to AC-4, and the two tests that change
- `.claude/rules/schema.md` — AC-5

## Verification

- Automated: `test/calibre-sync.test.ts` on the test database (AC-1 to AC-4); the existing 4.4c and 5.7b tests, amended.
- Manual: none in the app; the owner's next sync that brings in a book already read in Calibre lists *status → read* under *in* on Settings → Calibre, and Calibre keeps its date.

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
