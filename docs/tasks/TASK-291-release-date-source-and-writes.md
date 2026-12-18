---
id: TASK-291
title: 5.57 Coming out takes Hardcover's release date, and keeps it current (1 of 3) — where a release date came from
status: Draft
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-291 — 5.57 Coming out takes Hardcover's release date, and keeps it current (1 of 3) — where a release date came from

## Goal

A release date knows whether Hardcover gave it or you typed it, and the add can carry Hardcover's.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.57 Coming out takes Hardcover's release date, and keeps it current (M17; owner intake 2026-12-18). Feature F-37. D-252. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 3** (`workflow.splitPolicy: split`). TASK-292 is the add screen, TASK-293 the weekly check and the page; its merge ticks 5.57.
- **Today** `releases(book_id, release_date text)`: an ISO date, or NULL for *no date yet*. The add's destination carries one date (`{ kind: "release", date }`, `src/lib/book-add.ts`), and `undoRelease` takes the row back only while its date is the one the add wrote.
- **Hardcover:** a `HardcoverBook` gains its release date from the search and from an ISBN's edition. The code reads `release_year` only. Hardcover's public docs refuse automated reads (checked 2026-12-18), so confirm each new field against the live API in a dry run before writing the plan, as TASK-251 did. Committed fixtures are invented, never a recorded answer.
- **Stop and ask at plan time** (schema, and how a date is written; CLAUDE.md). Proposed: `releases.source` (`hardcover` or `hand`, NULL with no date), `releases.was_date`, `releases.moved_on`; today's dates become `hand`. Show the owner, from the dry run, how many of the books on Coming out Hardcover dates on 1 January or 31 December, and ask what such a date means (proposed: kept, and shown as the year alone).
- **Every reader of `release_date`** keeps working: `wantedReleases`, `plan_suggestions`' *Coming out* (it compares the text) and the dashboard's line. The add of a removed book (`restoreRemoved`, 5.7b) takes the new date and source; 5.7c is open and touches the same undo. Production is only as new as the last Release: drop dependent views by `pg_depend` and test the migration against the oldest live `etl/views.sql`.
- **The request says which it is:** a date with its source, or an explicit *no date yet*. A missing choice is a 400. Keep `undoAdd`'s entry able to put back exactly what was there.
- Decisions: D-252, D-35, D-67, D-94, D-185. Rules: `.claude/rules/schema.md`. Hard rule 7.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves adding with Hardcover's date, with a typed one, and the refusal with neither):
(proposed; the owner agrees it by merging or edits it first)
`npm test`, with invented Hardcover answers: adding a result dated
2027-05-04 to *Coming out* writes that date with source `hardcover`; a
date typed over it writes `hand`; a result with no date and no choice is a
400 that writes nothing. A check that answers 2027-06-01 saves it and
keeps 2027-05-04 as the old date; one that fills an empty date marks no
move; a `hand` date is unchanged and the difference is reported; a book
asked less than 7 days ago makes no request; a 429 stops the run and keeps
every date. In the browser (0.11) at 390 and 1280px: the date shows before
the add; the dateless result asks for a date or *No date yet*; a moved
book's row reads *was 4 May*; nothing resolves to `--danger`; axe passes.
- [ ] AC-2: Given the migration over releases with and without dates, every date is unchanged and marked typed, and an undated one has no source.
- [ ] AC-3: Given an edition found by ISBN with a date of its own and a book-level date, the edition's is used (proposed; the plan settles it).
- [ ] AC-4: Given a malformed date from Hardcover, it counts as no date and nothing fails.
- [ ] AC-5: Given an add of Hardcover's date undone, the `releases` row goes, and a book the add had restored from *Remove* ends as it does today (5.7b).
- [ ] AC-6: `docs/03-data-model.md` § 4.1's 5.57 row says *Built* with its migration.

## Out of scope

- The add screen (TASK-292).
- The weekly check (TASK-293).
- A month or a quarter as a release date: the column stays a day or nothing.
- Comics' releases (5.8).

## Files likely touched

- `src/db/schema.ts`, `drizzle/00NN_*.sql`
- `src/lib/hardcover.ts`: the date
- `src/lib/book-add.ts`, `src/app/api/books/route.ts`: the destination's shape
- `src/db/writes.ts`: the release write, its undo, a restored book
- `test/releases.test.ts`, `test/hardcover-search.test.ts`, `test/add-book.test.ts`
- `docs/03-data-model.md`

## Verification

- Automated: `test/releases.test.ts`, `test/hardcover-search.test.ts`, `test/add-book.test.ts`.
- Manual: the plan's dry run → expected: the owner sees how many dates Hardcover has, lacks, or gives as a bare year.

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
