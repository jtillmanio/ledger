---
id: TASK-440
title: 6.72 The books load goes (2 of 2) — the load, its tests and its docs
status: Ready
depends_on: [TASK-439, TASK-415]
size: L
model: opus
autonomy: attended
ui: false
lane: calibre
merge: owner
plan_status: none
planned_at_commit:
---

# TASK-440 — 6.72 The books load goes (2 of 2) — the load, its tests and its docs

## Goal

The code that could only refill development from the frozen `Books.xlsx` is gone, and nothing tells you to run it.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.72 (M21). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- TD-48 in `docs/review/tech-debt.md`; D-281 (6).
- **It waits.** The books cutover was 2026-12-02, so the month of running both ends about 2027-01-02, and only when START-HERE's *The month after* says it is done. **Ready since 2026-12-28 on the owner's word; don't start it before then.**
- **Size L, one PR:** nearly all of it is deletion, and half of it deleted would leave commands that point at nothing.
- **What goes:** `extract_books` and what only it uses in `etl/extract.py`; the books half of `etl/calibre.py`; `etl/enrich_books.py`; `etl/load.ps1`, `etl/load.sh`, `etl/rebuild.ps1`, `etl/rebuild.sh`; the npm scripts `extract`, `enrich:books`, `calibre`, `seed` and `rebuild` with their bash twins; and their tests.
- **What stays:** `npm run extract:comics`, `npm run load:comics` and their bash twin; the comics sidecars and their check; the Calibre sync; `db:refresh`. Development becomes `db:refresh`, then `load:comics`.
- **`etl/data/wishlist_review.csv` stays** until the owner says they are done with it: they add its series by hand (D-296). `Books.xlsx` is protected and stays.
- **It waits for TASK-415**, whose Check runs the books import that this deletes. **For the owner:** or cut that half from TASK-415 and let this go first.
- **Names to clear:** `CLAUDE.md`, `README.md`, `docs/COMMANDS.md`, `docs/START-HERE.md`, `docs/SERVICES.md`, `docs/HANDOFF.md`, the numbered docs, `.claude/kit.json`, `.claude/rules/schema.md`, `.claude/project/schema-reviewer.md` and the deny rules in `.claude/settings.json`. **Ask at the plan gate** about the past: `docs/archive/`, Done tasks, `docs/review/` and ticked roadmap entries are history, and proposed to stay as they are.
- `db:refresh` copies production, so the guards on production are kept as they are (hard rule 5). Rules: `.claude/rules/schema.md`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the clauses on the comics load and on names that are gone; TASK-439 the rest):
(proposed; the owner agrees it by merging or edits it first) the
Calibre sync's tests pass with their expected values unchanged and its dry
run works with `etl/extract.py` out of reach; `npm run extract:comics` and
`npm run load:comics` against the test database give the rows they gave
before; and no npm script, doc or `.claude/` file names a command that is
gone.
- [ ] AC-2: On the test database, the comics tables hold the same rows, table by table, after `extract:comics` and `load:comics` as before the change, and no books table is touched.
- [ ] AC-3: A test reads every npm script name in the living docs and `.claude/` and fails on one `package.json` doesn't have.
- [ ] AC-4: `npm run test:no-e2e` and `npm run verify:docs` pass, with no test file left that tests only what is gone.
- [ ] AC-5: `load:comics` still refuses each value of the live flag it refuses today.
- [ ] AC-6: The PR lists each deleted file, and each thing in it that something else still used and where that went.

## Out of scope

- The comics load (1.28b, after the comics cutover).
- Production, in any way.
- Deleting `Books.xlsx` or a CSV another open task reads.

## Files likely touched

- `etl/extract.py`, `etl/calibre.py`, `etl/enrich_books.py` and the four load and rebuild scripts
- `package.json`, `CLAUDE.md`, `README.md`, the docs above, `.claude/`
- `etl/test_extract.py`, `etl/test_calibre.py`, `etl/test_enrich_books.py`, `etl/test_cutover_parity.py`, `test/load-scripts.test.ts`, `test/rebuild-extract-args.test.ts`

## Verification

- Automated: `npm run test:etl`, `test/load-scripts.test.ts` for the comics load, and the new check of script names.
- Manual: the owner runs `npm run db:refresh` then `npm run load:comics` on development → expected: both finish and the app opens.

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
