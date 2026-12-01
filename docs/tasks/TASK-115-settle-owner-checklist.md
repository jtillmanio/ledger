---
id: TASK-115
title: 1.31 Settle the Owner checklist before the books cutover
status: Review
depends_on: []
size: S
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 047ddde3
---

# TASK-115 — 1.31 Settle the Owner checklist before the books cutover

## Goal

Before the last full load of the books, every open owner decision, action and approval queued by follow-ups is either done and recorded or deferred past the switch with a reason, so nothing the cutover's data depends on is left undecided.

## Context

- Roadmap: `docs/05-roadmap.md` § 1.31 (its **Check** is AC-1, verbatim; the Check is still *proposed*: the owner agrees it by merging or edits it first). Listed in `docs/06-tasklist.md` M9, just before 1.26.
- Owner, 2026-11-14, at 4.2's close-out (TASK-084, PR #255). **The owner decides and runs every command.** Claude's part is to walk the items with the owner, record each outcome in `docs/OWNER-CHECKLIST.md`, and turn every answer that needs code into its own roadmap entry or a note on the task that will do it (`workflow.followUps`, `.claude/skills/track-follow-ups/classify.md`).
- The three sections and their open boxes on `main` at 2026-11-18 (count again when the task starts; these are not a contract): *Decisions waiting on you* (3), *Actions from follow-ups* (15), *Approvals from follow-ups* (8). The other sections of the file (*Before Step 14*, the 2026-09 passes) are not this entry's.
- 4.2's question is the item *Hardcover's matching misses real books (from TASK-084, 4.2, PR #255)* under *Decisions waiting on you*; the matching rule is `src/lib/book-match.ts` (the port of `enrich_books.decide`), shared by `etl/enrich_books.py` and `backfillBooks` (`.claude/rules/schema.md`, the backfill bullet).
- `etl/data/book_details.csv` on `main` holds 2,000 rows with `source` `openlibrary` (2026-11-18). Only the owner's full `npm run enrich:books` run (1.14b, 1.14c, D-94, D-130) replaces them, then `npm run extract`. Hardcover's key is `HARDCOVER_API_TOKEN` (`docs/SERVICES.md`).
- Decisions: D-94 (Open Library gone; Hardcover is the source), D-95 (cutover gated on parity), D-128 (books cut over first), D-130 (page counts from Hardcover), D-139 (the books work pulled ahead of 1.26).
- **1.26 waits on this task** (owner, 2026-11-18): 1.26's roadmap **Depends on** ends with 1.31, its tasklist row names it, and TASK-061 lists TASK-115 in `depends_on`.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) before 1.26's final load, every unticked box under *Decisions waiting on you*, *Actions from follow-ups* and *Approvals from follow-ups* in `docs/OWNER-CHECKLIST.md` is either ticked with where it went, or ends *after the switch:* with a reason; 4.2's Hardcover matching question is answered there; and `etl/data/book_details.csv` on `main` holds no `openlibrary` row (the full `enrich:books` run has replaced them).
- [x] AC-2: A check that runs in `npm run test:no-e2e` (a vitest file or an `etl/test_*.py`, chosen at the plan gate) reads `docs/OWNER-CHECKLIST.md` and fails, naming the item, when any `- [ ]` line in those three sections neither is ticked nor contains *after the switch:* followed by text; and fails, printing the count, when `etl/data/book_details.csv` has any row whose `source` is `openlibrary`. Run against `main` as it is on 2026-11-18 it fails on both; on this branch at merge it passes.
- [x] AC-3: Every ticked item says where it went: a roadmap ID, a `TASK-###`, a decision `D-n`, a PR number, or *done* with the date the owner ran it. Every answer that needs code is a new `docs/05-roadmap.md` entry with its own **Check:** (agreed by the owner) or a note in the Context of the task that will do it, and the checklist line names it.
- [x] AC-4: After the owner's `npm run enrich:books` and `npm run extract`, the PR body records the run's counts (matched, proposals, no match) and the extract's `unresolved.csv` count against the last extract's, and states whether any held book (`book_hold.csv`) changed.

## Out of scope

- Running `enrich:books`, `extract`, `load` or anything else on the owner's behalf: the owner runs every command (the entry says so).
- Building any code an answer asks for: each becomes its own entry or a note on its task (AC-3).
- The checklist's other sections (*Before Step 14*, *After Step 14's final load*, the 2026-09 passes) and 1.26's own steps (TASK-061).
- Changing the Hardcover matching rule here, even if 4.2's answer is "change it": that is a new entry.

## Files likely touched

- `docs/OWNER-CHECKLIST.md`: each item ticked with where it went, or *after the switch:* with a reason
- `etl/data/book_details.csv`: rewritten by the owner's `npm run enrich:books` run
- `etl/data/book_review.csv`, `etl/data/hardcover_review.csv`, `etl/data/book_hold.csv`: as the run and the owner's decisions leave them
- `test/owner-checklist.test.ts` or `etl/test_owner_checklist.py`: AC-2's check
- `docs/05-roadmap.md`, other `docs/tasks/TASK-*.md`: new entries and notes for answers that need code (AC-3)

## Verification

- Automated: AC-2's check, run on `main`'s files (fails on both counts) and on the branch (passes); `npm run test:no-e2e` green.
- Manual (owner): walk each open item; run `npm run enrich:books -- --dry-run`, then the full run, then `npm run extract` → expected: `book_details.csv` has no `openlibrary` row, and `git diff --stat etl/data/` shows only the sidecars the run writes.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The Context's 2026-11-18 counts (3 / 15 / 8) are out of date (40 open on 2026-11-30); they were never a contract → not tracked: informational (approved at plan)
- The four checklist items that wait for the switch (§ 9's stepper and § 14.5's rail in the design tool, a books shelf on live, 0.13's throwaway-branch check) → `docs/05-roadmap.md` § 1.26b
- Set the Calibre sync up before the held sync run; release migration 0035 with the switch; re-read `book_hold.csv` after the final extract → `docs/tasks/TASK-061-books-cutover.md` § Context
- The walk's answers that need code: words left on In flight → `docs/05-roadmap.md` § 1.9b and `docs/tasks/TASK-167-words-left-in-flight.md` (Draft, at the owner's request: "create a task for this"); the title-only search and *Jr.* (D-194) → § 4.2b; the row menu's hit area → § 6.34; Progress's skeleton chips → § 6.35
- The decisions the approvals settled → `docs/review/decisions.md` § D-194 to D-200 (approved at the walk: each a ticked Owner checklist item)
- After the final load, rank the Top Books the extract couldn't place (a title two books share, or a spelling no book has) and follow *The Themis Files* (its books are only in Calibre) → `docs/tasks/TASK-061-books-cutover.md` § Context

## Plan

Approved by the owner 2026-11-30 (at `047ddde3`: 40 open boxes, 3 decisions, 24 actions, 13 approvals; `book_details.csv` 2,000 `openlibrary` + 98 `hardcover`).

1. **AC-2 test first**: `test/owner-checklist.test.ts` (vitest, no database, like `copy-pass.test.ts`). It parses the three sections, each `- [ ]` item with its wrapped lines and sub-bullets, and fails naming the item's opening words when one lacks `*after the switch:*` followed by text; and it reads `etl/data/book_details.csv` and fails printing the count of rows whose `source` is `openlibrary`. Confirmed failing on `main`'s files (40 items, 2,000 rows) before the walk.
2. **Pre-check every item against the repo** so the walk asks only what is open.
3. **Walk the 40 items with the owner**, four questions at a time, each with a recommended outcome: *done* → ticked with `*Settled 2026-11-30: <what, date> → <where>.*`; *approve* (approvals) → the decisions-log row (D-194 onward, `next-id.ps1`) or the `03-data-model.md` / `04-design.md` edit written on this branch, ticked naming it; *needs code* → a new roadmap entry with a **Check:** the owner agrees, or a note in the Context of the task that will do it, ticked naming it; *defer* → `*after the switch:* <reason>`, left unticked.
4. **4.2's Hardcover question** answered and recorded there; "change it" becomes a new entry plus a proposed D-n, never built here. The owner decides whether the full run waits for it.
5. **The owner runs** `enrich:books -- --dry-run`, the full run and `extract`; decides `hardcover_review.csv` picks and `book_hold.csv`; runs `enrich:books` and `extract` again. Claude commits the sidecars by path and records AC-4's counts (matched, proposals, no match; `unresolved.csv` against 56 from the 2026-11-23 extract; `book_hold.csv` changes).
6. **Verify** (`verify.full` in the background), then the PR, spec-reviewer, schema-reviewer (sidecars), test audit, close-out. No ui-verifier (`ui: false`).

**Roadmap text edits** that approvals ask for (1.19's Check, 4.5b's bullet, the preamble's 2.1–2.22, 2.7's prose and Check) go in **one separate `docs/` PR** from this session (a task branch changes only roadmap ticks and new items); each is ticked naming that PR.

**Files**: `test/owner-checklist.test.ts` (new); `docs/OWNER-CHECKLIST.md`; `docs/review/decisions.md`; `docs/05-roadmap.md` (new entries only); other `docs/tasks/TASK-*.md` Context notes; possibly `docs/03-data-model.md`, `docs/04-design.md` (approved edits); the owner's sidecars `etl/data/book_details.csv`, `hardcover_review.csv`, `book_review.csv`, `book_hold.csv`, maybe `calibre_books.csv`.

**Test strategy**: AC-2 → `test/owner-checklist.test.ts` (fails on `main`, passes at merge). AC-1, AC-3 → that test plus spec-reviewer reading each tick's destination. AC-4 → the PR body.

**Risks**: the test is red until every item is settled and the run committed, so the push waits for step 5 (not the end of Phase 3). If 4.2's answer is "change it" before cutover, the full run waits or runs twice.

**Revisions after approval** (owner, 2026-11-30 to 2026-12-01):

- D1's answer ("create a task for this") made `docs/tasks/TASK-167-words-left-in-flight.md` (Draft) for the new 1.9b, beside the roadmap entry.
- Two side PRs instead of one: #373 (`docs/`, the roadmap rewording) and #372 (`fix/`, the flaky `openReads` wait an approval asked for).
- `.claude/project/ui-verifier.md`'s sign-in line names the one passcode command the owner's gitignored `.claude/settings.local.json` now allows (A17/A24, "add it for me").
- `docs/06-tasklist.md`: a row for each of the five new entries (1.26b in M9, 4.2b in M16, 1.9b → TASK-167 in M17, 6.34 and 6.35 in M21), mapped to their features, with the Coverage counts, as earlier task branches did (spec review).
- TASK-061 Context notes for the cutover: the Calibre sync set up first, 0035 released with the switch, `book_hold.csv` re-read after the final extract, and the after-load steps the extract can't do (Top Books ranks, *The Themis Files* follow).
- `etl/data/Books.xlsx` is committed at the owner's request (2026-11-30: "I updated the workbook", to go with the sidecars): the owner's own corrected workbook, which Claude never edited. It is a protected path (hard rule 1), and this is the owner's exception for this PR only.
- Claude, with the owner's approval, tidied the sidecars mechanically: `seperate` → `separate`, the `stale review` rows dropped from `book_review.csv`, and the `no such book` rows dropped from `book_details.csv`.

## Review log

_Filled by /implement-task. One line per round._

Verify R1 FAIL (`npm ci` stopped clearing `node_modules`: a running dev server held Next's SWC binary; restored with `npm install`, lockfile unchanged) → R2 PASS (tsc, lint, 2,968 vitest + 419 Python) | Audit R1 PASS (both real-file tests fail on `main`'s files: 40 unsettled, 2,000 `openlibrary` rows) | Schema R1 APPROVE | Spec R1 CHANGES (task-list rows for the five new entries, Plan revisions, the TASK-061 follow-up untraced) → R2 with the close-out check CHANGES (mark the decisions bullet approved; say TASK-167 was the owner's request) → R3 APPROVE

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 3
- First-pass AC FAILs: 0 (spec R1's changes were bookkeeping, not an AC)
- Plan revisions after approval: 7 (see the Plan's *Revisions after approval*)
