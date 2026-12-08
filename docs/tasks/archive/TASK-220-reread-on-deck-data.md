---
id: TASK-220
title: 5.39 A reread can go On deck (1 of 2) — the write, and every On deck reader lists it
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: a84de866
---

# TASK-220 — 5.39 A reread can go On deck (1 of 2) — the write, and every On deck reader lists it

## Goal

A book you've read can be put On deck as a reread, ranked with the rest of On deck. It stays Read with its rank, and every place that lists On deck lists it as a reread.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.39 A reread can go On deck (M17; owner intake 2026-12-07: *The Blade Itself*, *The Lies of Locke Lamora*). D-218, which **amends D-206**'s *never On deck*. Depends on 5.26 and 5.33 (done). Feature F-23. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Split, 1 of 2** (`workflow.splitPolicy: split`): the plan write and four readers; then the picker's chip, the rows' tag and the frames. This part is the data and the API. TASK-221 draws it, and **its merge ticks 5.39**.
- **What refuses it today:** `planMove` (`src/db/writes.ts`) returns null for a reread to `on_deck`, both from Someday and from a period (*On deck lists only To read books, so one there would show nowhere*). Lift both refusals. The rest of `planMove` stands: one reread row per book (the partial unique index on `book_id`), and a book's reread and non-reread rows never share a period.
- **Stored as 5.26's:** a `reading_plan` row at `on_deck` with `reread` set; `book_status` stays Read with its finish and its rank (D-101, D-206). It joins On deck's end (5.33's rank, `placeInPlan` / `shiftPlan`) and counts against nothing: On deck never does (D-37, D-115). Check that `plan_book_words` and `plan_capacity` ignore it as they ignore any On deck row.
- **The readers.** `to_read_level` reads only To read books, so every On deck reader must read the `reread` rows beside it:
  - `onDeck` (`src/db/queries.ts`, the dashboard's On deck);
  - `booksUpNext` (Status → *Up next*'s On deck group, with 5.33's reorder);
  - `listBooks`' `sort=plan` (the Library's `LIBRARY_KEYS.plan`, which ranks On deck by `tl.ordinal`);
  - `plan_suggestions`' `on_deck` group (`etl/views.sql`), which takes `b.status = 'to_read'` only today, and 5.34's planning step that reads it.

  Each answers a `reread` flag for TASK-221's tag. 5.33's reorder helpers (`reorderQuarter`, `moveInQuarter`, `moveToTop`) must treat a reread row as any On deck row. The plan confirms they key on the period, not the status.
- **Read again.** *Read again* (5.26: Read → Reading through `saveBookStatus`) on a book whose reread is On deck takes its On deck row out, closing the gap, and the status write's undo puts it back at its ordinal. A reread planned in a quarter keeps its row when started, as 5.26 built it. That difference is deliberate: On deck is a queue, and a book in hand has left it.
- **Unchanged:** 2.7's overage moves still leave a reread where it is. 5.35b may later offer *On deck* for a reread in its review; that is 5.35b's plan gate.
- Data model: `docs/03-data-model.md` § 2. Decisions (2.9), § 3. Views; `.claude/rules/schema.md` (the four levels, plan helpers, reads are a log). Architecture: `docs/02-architecture.md` § 5. Routes and data access (`POST /api/plan` if its validation also refuses it).
- Decisions: D-218, D-206, D-210, D-37, D-115, D-101. Hard rules 2 and 3.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim. This part proves the whole `npm test` half. TASK-221 proves the browser half): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with two books On deck, planning Read book R On deck writes one
row at ordinal 3 with `reread` set and leaves R Read with its rank; `onDeck`
lists R third, marked a reread; `plan_capacity` is unchanged; with today
2026-12-20, moving R to 2027-Q1 (open, 5.34) keeps `reread` and leaves On deck at 1–2, and Undo puts it
back third; *Read again* sets R Reading and leaves no plan row. In the
browser (0.11) at 390 and 1280px: *Plan for…* in a Read book's `⋯` in the
Library offers *On deck*, the dashboard's On deck shows R tagged *Reread*,
axe passes.
- [x] AC-2: With R On deck third, `booksUpNext`'s On deck group, the Library's `sort=plan` and `plan_suggestions`' `on_deck` group each list R third, with a reread flag. `plan_suggestions` lists R under *On deck* and in no other group.
- [x] AC-3: Moving R from On deck to the top with 5.33's *Move to top* gives On deck R, then the two others, at 1–3. Moving R to Someday removes its On deck row and leaves R Read. Each undo restores the order before it.
- [x] AC-4: *Read again* on R takes its On deck row out and leaves the other two at 1–2. Its undo sets R back to Read and R back third. A reread planned in 2027-Q1 that is started keeps its 2027-Q1 row (5.26 unchanged).
- [x] AC-5: A second reread row for R (On deck while its reread is planned in 2027-Q1) is still refused, writing nothing. `test/plan-reread.test.ts` and `test/on-deck-rank.test.ts` pass apart from the assertions that a reread is refused On deck, which change to this task's rule.

## Out of scope

- The picker's *On deck* chip on a Read book, the rows' *Reread* tag and the frames (TASK-221).
- 5.32's planned reread in Up next's quarter rows, and 5.35b's quarter-close review of a reread.
- Capacity rules for On deck (unchanged: it counts against nothing).

## Files likely touched

- `src/db/writes.ts`: `planMove`'s two refusals; *Read again* takes an On deck reread out, and its undo
- `src/db/queries.ts`: `onDeck`, `booksUpNext`, `listBooks`' plan sort read reread rows and answer the flag
- `etl/views.sql`: `plan_suggestions`' `on_deck` group
- `src/app/api/plan/route.ts`: only if its validation refuses a reread On deck too
- `test/plan-reread.test.ts`: AC-1's `npm test` half, AC-2 to AC-5 (or a new `test/reread-on-deck.test.ts`)

## Verification

- Automated: `test/plan-reread.test.ts` (or the new file), `test/on-deck-rank.test.ts`, `test/plan-suggestions.test.ts`, `test/library-sort.test.ts`; `npm run test:db:reset` loads `etl/views.sql` cleanly.
- Manual: on the test database with a Read book and two On deck books, `POST /api/plan` moving the Read book from Someday to `on_deck` → `GET /books/status?tab=next` lists it third in On deck.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- On deck also lists a Read book's reread, read through `listed_level` → docs/03-data-model.md § 3. Views (approved at plan)
- The four levels: On deck also lists a Read book's reread (`listed_level`) → .claude/rules/schema.md § A to-read book sits at one of four levels (approved at plan)
- A Read book set to DNF, To read or Unlisted keeps its reread row (5.26's, now On deck too): hidden by `listed_level` but holding an ordinal, so a reorder of the visible rows can refuse, and To read shows it as a plain To read book. Take the reread row out on any move off Read (schema review, minor) → docs/05-roadmap.md § 5.32

## Plan

Approved 2026-12-07 (owner's standing approval with Claude's recommendations, in the session).

**Steps**

1. `etl/views.sql`: a view `listed_level` (`user_id, book_id, level, period, year, quarter, ordinal, reread`), right after `to_read_level`: its rows (`reread` false) and each Read book's reread row at `on_deck` (`reread` true). `plan_suggestions`' `on_deck` group reads it, so a Read book's On deck reread is listed there in its rank with `status = 'read'`, and the answered `period` is `on_deck` for it (the sheet's *Move here* then moves the reread row). The target test takes 5.26's `planSearch` rule: for a year target, a Read book's done rows don't hide it. Signature unchanged (`test_views.sql` pins it).
2. `src/db/writes.ts`: `planMove` lifts both On deck refusals (the one-reread rule and "never on a row of the other kind" stay). `saveBookStatus`: Read → Reading or Listening takes the book's reread row at `on_deck` out (closing the gap) into `unplanned`, which `undoBookStatus` already restores at its ordinal; a reread in a quarter or year keeps its row. `moveOverage` and `moveQuarterOverage` skip reread rows when the target is On deck, which `planMove`'s refusal did before (2.7 unchanged).
3. `src/db/queries.ts`: `onDeck` and `listBooks`' `sort=plan` read `listed_level`; `booksUpNext` also lists a Read book's On deck reread row; each answers `reread: boolean`. `planSuggestions` answers `reread` (`status = 'read'`), and `PlanSuggestion.status` admits `"read"`.
4. Tests (below).

**Files**

- `etl/views.sql`: `listed_level`; `plan_suggestions`' `on_deck` group, period and target test
- `src/db/writes.ts`: `planMove`; `saveBookStatus`'s *Read again*; the two overage moves
- `src/db/queries.ts`: `onDeck`, `booksUpNext`, `listBooks`, `planSuggestions` and their types
- `test/reread-on-deck.test.ts` (new): AC-1 (`npm test` half) to AC-5
- `test/plan-reread.test.ts`: the *never On deck* test changes to this task's rule (AC-5); `moveQuarterOverage` leaves a reread
- `etl/test_views.sql`: `listed_level` lists a Read book's On deck reread and no other Read book's row
- Not touched: `src/app/api/plan/route.ts` (its validation doesn't refuse a reread On deck).

**Plan revisions after approval** (under the owner's standing approval, explained in the session)

1. `src/app/api/progress/book/route.ts`: the status undo's validator took `unplanned` only from a park or a finished reread, so *Read again*'s undo through the route would be a 400. It now also takes one reread row at `on_deck` from a Read book's write to Reading or Listening.
2. `drizzle/down/0013_plan_period.sql`: it drops each view over `plan_period` by name before dropping it; `listed_level` joins that list (`test/plan-period-migration.test.ts` failed without it).
3. `planSearch` (`src/db/queries.ts`) answers `reread` too (a Read book, so placing it plans a reread), since `PlanSearchHit` shares `PlanSuggestion`'s fields and the plan sheet builds one row type from both; no UI file changes.

**Test strategy**

- AC-1: `test/reread-on-deck.test.ts` › "plans a Read book On deck third, a reread, Read and ranked; onDeck lists it; capacity unchanged; 2027-Q1 and back; Read again" (today faked to 2026-12-20, the real open-quarter rule).
- AC-2: same file › "booksUpNext, the Library's plan sort and plan_suggestions list it third with the flag, and in no other group".
- AC-3: same file › "Move to top and Someday, each undone".
- AC-4: same file › "Read again takes it off On deck; its undo puts it back third; a 2027-Q1 reread started keeps its row".
- AC-5: same file › "a second reread row is refused"; `test/plan-reread.test.ts` and `test/on-deck-rank.test.ts` pass.

**Risks**: a Read book with a done row at `on_deck` (it was On deck when read) can't take a reread there (the primary key; "never on a row of the other kind"), as today. Asserted in AC-5's test.

**Size**: 6 files, views and queries, no UI, no schema column: one task.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 FAIL(2): `plan-period-migration.test.ts` (0013's down file didn't drop `listed_level`) → fixed; `e2e-guard.test.ts` (a Playwright transform-cache temp file open error, Windows) → passes on re-run | Verify R2 PASS (`eslint-ignores.test.ts` timed out at 5 s under load, unrelated to the change, passes alone)
- Spec R1 CHANGES (Follow-ups bullet had two destinations and none at its end; optional: plan revision 3's `planSearch.reread` untested) → both fixed | Schema R1 APPROVE (one minor → roadmap 5.32) | Audit R1 PASS (8/12 new tests, the changed plan-reread and plan-search tests and `test_views.sql` fail against the base; the 4 that pass are guards the ACs call unchanged)
- Spec R2 APPROVE (both round-1 findings fixed) | Close-out follow-ups check APPROVE (3 placed, 0 ticks; 5.39's task list row partial, TASK-221 Ready) | Claude PR review: no issues
- CI R1 PASS (7b0913a, every area, 10 shards) | Drift R1 merge as-is | CI R2 PASS (close-out head 0c11b9d) | Vercel pass | Lighthouse skipped (`LIGHTHOUSE_MODE` off) | Drift R2 merge as-is | Accepted on the owner's standing instruction (accept when green)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2 (spec R2 is the close-out check)
- First-pass AC FAILs: 0
- Plan revisions after approval: 3
