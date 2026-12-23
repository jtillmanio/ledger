---
id: TASK-293
title: 5.57 Coming out takes Hardcover's release date, and keeps it current (3 of 3) — the weekly check, and what the page says
status: Done
depends_on: [TASK-291, TASK-292]
size: M
model: opus
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: ca2c2b4b
---

# TASK-293 — 5.57 Coming out takes Hardcover's release date, and keeps it current (3 of 3) — the weekly check, and what the page says

## Goal

Release dates on Coming out follow Hardcover's, and a date that moved says what it was.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.57 Coming out takes Hardcover's release date, and keeps it current (M17; owner intake 2026-12-18). Feature F-37. D-252. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 3 of 3** (`workflow.splitPolicy: split`). Its merge ticks 5.57.
- **What runs it:** nothing in the app runs on a schedule; the owner's PC runs `etl/calibre_sync.py` nightly (4.4d), which calls `POST /api/books/backfill` after the sync. Proposed: that run's last page checks the dates, beside the series facts it already refreshes weekly (5.43, `src/db/backfill.ts`), so `etl/` needs no change. *Check dates* calls the same function.
- **What it asks:** each wanted book (`wantedReleases`' rule) with a `hardcover_id`, up to 50 a request, at most once a week through the cache. `book:<id>` rows hold series answers: the plan says whether the date joins that query or has a key of its own. A book with no Hardcover id gets one from the backfill first.
- **What it writes:** a moved date (the old one kept, the day it moved), or a missing one. A typed date is never written; its difference is shown, derived from what Hardcover last said: the plan says where that is read from, since a page never asks Hardcover.
- *From TASK-291 (5.57, PR #531):* `releases` has `source`, `was_date text` and `moved_on date`; the CHECKs want a source only beside a date, and `was_date` and `moved_on` both or neither. A dated row with no source counts as typed: never replace it. An add's undo refuses once its date or source has changed.
- *From TASK-291 (5.57, PR #531):* a 1 January or 31 December from Hardcover stands for the year alone when shown (source `hardcover` only).
- *From TASK-291 (5.57, PR #531), open question for the plan:* in the dry run Hardcover's date was the stale one for several books (*Omega Canyon* 2023-02-01 against a typed 2027-02-01, *Kingdom of the Forgotten* 2026-01-01 against 2027-02-16). Should a typed date's row offer *Use Hardcover's date* when Hardcover's is a year alone, or already past while yours is still to come?
- *From TASK-292 (5.57, PR #535):* the words are built: `releaseWords` in `src/lib/release-date.ts` says *Out 4 May 2027*, *Out since …* or the year alone (source `hardcover`, 1 January or 31 December), and `ReleaseLine` in `src/components/ReleaseDate.tsx` adds *· Hardcover*. The Coming out page doesn't use them yet: it still prints such a date as a day.
- *From TASK-292 (5.57, PR #535):* a refused date field is red by design (validation), so AC-1's and AC-6's *nothing resolves to `--danger`* is tested on every state but that one.
- **How long *was …* shows:** proposed 30 days after the move.
- **The page** (`/books/releases`): the row's date line, *was 4 Mar*, *Use Hardcover's date* with Undo, and *Check dates* with when it last ran. **Draw it first** in the `releases` frame.
- The browser suite is near its ceiling (D-161, 6 min a shard): prove in vitest what vitest can, keep new specs to what needs a browser, and read CI's `e2e-budget` summary.
- Decisions: D-252, D-62, D-67, D-185, D-224. Rules: `.claude/rules/schema.md`, `.claude/rules/ui.md`. Design: `design/mockups.html` § `releases`. Hard rules 2 and 6.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the check's clauses and the browser half's moved row):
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
- [x] AC-2: Given a date that moved twice, the row says the date before the last move.
- [x] AC-3: Given Hardcover now answering no date for a dated book, the date is kept.
- [x] AC-4: Given a typed date that differs, *Use Hardcover's date* saves it with source `hardcover` and Undo puts yours back, typed.
- [x] AC-5: Given a book you *Got* or removed, it is not asked; a dry run of the backfill changes no `releases` row.
- [x] AC-6: The Coming out page: the UX floor (`docs/04-design.md` § 10) is met: *was …* readable without colour, *Check dates* 44px on the phone with its result announced, the busy and failed states; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- A push or email when a date moves (7.6).
- Dates for books that aren't on Coming out.

## Files likely touched

- `src/db/backfill.ts`, `src/lib/hardcover.ts`: the check
- `src/app/api/releases/route.ts`, `src/app/api/books/backfill/route.ts`
- `src/db/queries.ts`, `src/app/books/releases/page.tsx`, `src/components/GotIt.tsx`: the row
- `design/mockups.html`, `design/mockups-index.md`
- `test/releases.test.ts`, `test/hardcover-backfill.test.ts`, `test/e2e/releases.spec.ts`
- `.claude/rules/schema.md`, `docs/COMMANDS.md`: what the nightly run now does

## Verification

- Automated: `test/releases.test.ts`, `test/hardcover-backfill.test.ts` with a counted mock client, one browser test in `test/e2e/releases.spec.ts` with axe.
- Manual: in `npm run dev`, *Check dates* → expected: what changed is said, and a second tap makes no request.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- A date that is Hardcover's year alone still sits under its January or December, and a book added by ISBN can have its edition's date moved to the book's → docs/05-roadmap.md § 5.57b (new)
- Candidate decision: a typed date's row doesn't show Hardcover's when that is stale or only the year of yours, amending D-252 → docs/OWNER-CHECKLIST.md § Approvals from follow-ups

## Plan

Approved by the owner in the session (2026-12-23, "approve plan with recommendations").

**Decisions the Context left to the plan**
- The date has a cache key of its own, `release:<hardcover id>`, body `{ date }`; `book:<id>` rows keep the series shape `etl/` shares.
- A typed date's difference is read from that cached answer, whatever its age, so no page asks Hardcover.
- *Use Hardcover's date* is not offered when Hardcover's is already past while yours is still to come, nor when it is the year alone of the year you typed. The check still reports both.
- *was …* shows for 30 days after the move, decided in the query. When dates were last checked is the newest `release:` answer of a wanted book: derived, no new column.
- *Check dates* never waits out a 429: it stops and says when to try again. The nightly run waits as the backfill does.

**Steps**
1. `hardcover.ts`: one cached fact per book (series, release date), 50 to a request, 7 days fresh.
2. `backfill.ts`: `refreshReleases` on the run's last page, after the series; `checkReleaseDates` for the button. Every answer is in before anything is written; a write lands only on the row as it was read.
3. `writes.ts` `swapReleaseDate`, `PATCH /api/releases`: *Use Hardcover's date* and its Undo. `POST /api/releases/check`.
4. `wantedReleases` adds the source, the recent old date and Hardcover's differing date; when they were last checked, as a column of the one query (`checked_at`; the page's budget is one query).
5. Draw `releases` in the mockup, then the page: the year alone, *was …*, *Use Hardcover's date*, *Check dates*.
6. Docs: `schema.md`, `COMMANDS.md`, `03-data-model.md` § the 5.57 row.

**Files beyond "Files likely touched"**: `src/db/writes.ts`, `src/app/api/releases/check/route.ts`, `src/lib/release-date.ts`, `src/components/CheckDates.tsx`, `src/components/HardcoverDate.tsx`, `src/components/releasesCall.ts` (GotIt's call, shared), `src/app/globals.css`, `src/app/books/releases/loading.tsx`, `docs/03-data-model.md`, `test/release-check.test.ts`.

**Tests**: AC-1 (check clauses), AC-2, AC-3, AC-5 in `test/release-check.test.ts` (a counted mock client); AC-1's add clauses in `test/add-book.test.ts` and `test/e2e/releases.spec.ts` (built by TASK-291 and TASK-292); AC-4 there and in the browser; AC-6 and the moved row in `test/e2e/releases.spec.ts`.

**Risk**: a book added by ISBN took its edition's date; the check asks for the book's, so the two can differ and read as a move.

**Added after approval**: an add that restores a removed book forgets its cached Hardcover date, so an older answer never moves the new date back (`writeDestination`; found in review).

**Size**: over 8 files, kept whole: it is already part 3 of 3 and has no schema change.

## Review log

Verify R1 FAIL (query-budget.test.ts: 2 queries, 1 allowed) → fixed | Verify R2 PASS | Touched specs FAIL (releases.spec.ts:605, axe target-size: Sort's open menu half covered Check dates) → fixed, PASS | Spec R1 APPROVE | Schema R1 APPROVE (its stale-cache note fixed, with a test) | Audit R1 CHANGES (the moved row not asserted at 390) → fixed | UI not run: ui-verifier needs `.env` in the worktree, which a deny rule keeps Claude from; screenshots and the browser spec instead, not independent | Spec R2 APPROVE (the fixes, the audit's gap and the follow-ups) | Verify R3 FAIL (owner-checklist.test.ts: the new approval had no *after the switch:* reason) → fixed | Verify R4: a setup hook in follows.test.ts timed out on a busy machine (3 tests), the file PASS on its own | CI R1 PASS, R2 PASS (the close-out head) | Claude PR review: no issues

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 4
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 1
