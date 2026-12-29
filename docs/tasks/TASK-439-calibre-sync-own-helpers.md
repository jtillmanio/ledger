---
id: TASK-439
title: 6.72 The books load goes (1 of 2) — the Calibre sync stands on its own
status: Ready
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
lane: calibre
merge: owner
plan_status: none
planned_at_commit:
---

# TASK-439 — 6.72 The books load goes (1 of 2) — the Calibre sync stands on its own

## Goal

The weekly Calibre sync no longer needs anything from the old books load.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.72 (M21). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- TD-48 in `docs/review/tech-debt.md`; D-281 (6).
- **It waits.** The books cutover was 2026-12-02, so the month of running both ends about 2027-01-02, and only when START-HERE's *The month after* says it is done. **Ready since 2026-12-28 on the owner's word; don't start it before then.**
- **What the sync takes today:** `etl/calibre_sync.py` imports `calibre` and `enrich_books`; `etl/calibre.py` imports `enrich_books` and `extract`, and `enrich_books` imports `extract`, which brings pandas. The audit counts `load_env` from `enrich_books`, five names from `calibre`, and a few small helpers of `extract` under those.
- They move to one small module that imports only the standard library. The old files import them from there until TASK-440 deletes them, so nothing is written twice in between.
- `etl/check_sidecars.py` imports `extract` as well; it stays, since the comics load does (roadmap 1.28b).
- TASK-265 changes the sync. No database is touched: the dry run reads the Calibre library, and the owner runs it.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the clauses on the Calibre sync; TASK-440 the rest):
(proposed; the owner agrees it by merging or edits it first) the
Calibre sync's tests pass with their expected values unchanged and its dry
run works with `etl/extract.py` out of reach; `npm run extract:comics` and
`npm run load:comics` against the test database give the rows they gave
before; and no npm script, doc or `.claude/` file names a command that is
gone.
- [ ] AC-2: Given a test that makes `import extract`, `import enrich_books` and `import pandas` fail, `etl/calibre_sync.py` still imports and its tests pass.
- [ ] AC-3: Each moved helper is declared once under `etl/`.
- [ ] AC-4: `npm run calibre`, `npm run enrich:books` and `npm run extract` still pass their own tests.
- [ ] AC-5: `etl/calibre_sync.py`'s options, exit codes and printed lines are unchanged.

## Out of scope

- Deleting anything (TASK-440).
- What the sync matches or writes.

## Files likely touched

- a new small module under `etl/`
- `etl/calibre_sync.py`, `etl/calibre.py`, `etl/enrich_books.py`, `etl/extract.py`
- `etl/test_calibre_sync.py`, `etl/test_calibre.py`

## Verification

- Automated: `npm run test:etl`; `test/calibre-sync-command.test.ts`.
- Manual: the owner runs the sync's dry run with `etl/extract.py` renamed for the moment → expected: the report it gave before.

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
