---
id: TASK-173
title: 5.26 Plan a reread
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: bff42e24
---

# TASK-173 — 5.26 Plan a reread

## Goal

A book you've read can be planned again for a future quarter or year, from the Library and the plan sheet, and finishing that reread logs a second read and takes it off the plan, with the first read untouched.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.26 (its **Check** is AC-1, verbatim; the Check is still *proposed*: the owner agrees it by merging or edits it first). Owner intake, 2026-12-01, at the books cutover (TASK-061): *Allow read books to be planned (reread); make it easier to add a read book to a future plan from the Library.* Not a cutover gate.
- Today: *Plan for…* (`src/components/BookRowMenu.tsx`) is offered on a To read book only; `planSearch` and `plan_suggestions` leave out a Read book (2.10c, D-189); `POST /api/plan` moves only a To read book; `to_read_level` reads only `to_read`.
- **Stop and ask at plan time** (the entry's own list): how a planned reread is stored (`book_status` holds one status, and a Read book's must stay Read with its rank, D-101); how it counts against capacity (`plan_book_words` counts a Read book only while it has a text read, D-115); how the rail, Status and the dashboard show it; and how finishing it writes the second read (`read_events.reread_of`, 1.5; `saveBookStatus` and `logPastRead`, 1.17c, D-191) and takes it out of the plan. A new column or table is a schema change: stop and ask before adding it (CLAUDE.md). The answers make a decisions row.
- Schema and UI together: under `workflow.splitPolicy` `split`, the plan may split this into the stored reread and its count (data) and the menu and plan sheet (UI), each its own task under this roadmap ID.
- Data model: `.claude/rules/schema.md` (*Reads are a log*, *A to-read book sits at one of four levels*, *A plan entry's year is derived from its period*); write plan rows only through the plan helpers in `src/db/writes.ts`.
- Screens: `blist` (a row's `⋯`), `plan` (the sheet), `moveplan` in `design/mockups.html`; frames that change are redrawn (`ui.redrawFiles`).
- Rules: `.claude/rules/ui.md`, `.claude/rules/schema.md`; the UX floor (`docs/04-design.md` § 10).

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) `npm test`: a Read book planned in 2027-Q2 is listed there and its words count against it once; marking it read again writes a second `read_events` row with `reread_of` set and leaves no plan row; its first read, finish date and rank are unchanged. In the browser at 390px, *Plan for…* is in a Read book's `⋯` in the Library.
- [x] AC-2: Given a Read book planned for a reread, its status in the Library is still *Read* with its finish date, and it appears in no To read count or level chip.
- [x] AC-3: Given a planned reread in 2027-Q2, the plan page's 2027-Q2 rows list it, marked as a reread (copy decided at plan time), and taking it out of the plan leaves its status, reads and rank unchanged.
- [x] AC-4: The Undo of *Plan for…* on a Read book removes the plan row it wrote and nothing else (expected: status, reads and rank as before).
- [x] AC-5: The Library row's `⋯` and the plan sheet meet the UX floor (`docs/04-design.md` § 10) for what this task adds: real menu items with names, focus returning to the `⋯` after the sheet closes, and screenshots at each `ui.viewports` width.

## Out of scope

- Planning a DNF or Parked book back in (5.15's rules stand).
- Comics rereads (D-19: a planned reread inside a run is a note on the placement).
- Planning a reread as a listen: the listen queue (5.14) already does that.
- The plan sheet's search by series (5.23, TASK-170).

## Files likely touched

- `src/db/schema.ts` and a `drizzle/` migration, only after the owner's yes on storage
- `etl/views.sql`: `plan_book_words`, `plan_period` or `to_read_level` as the answer needs
- `src/db/writes.ts`: the plan helpers and `saveBookStatus`'s finish
- `src/db/queries.ts`: `planSearch`, `planRows`, `planRail`
- `src/components/BookRowMenu.tsx`: *Plan for…* on a Read book
- `src/app/api/plan/route.ts`: accept a Read book
- `test/…`: AC-1 to AC-4 (vitest), a browser spec for AC-1's browser half and AC-5
- `design/mockups.html`, `design/mockups-index.md` (`ui.redrawFiles`)

## Verification

- Automated: a vitest against `TEST_DATABASE_URL` for AC-1's data half, AC-2 to AC-4; a browser spec at 390px for *Plan for…* on a Read row; an up → down → up test if a migration drops or retypes a column.
- Manual: plan a Read book for next year's Q2 → expected: it is listed there, still *Read* in the Library; mark it read → expected: *Read 2×*, gone from the plan.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Show a planned reread in the dashboard's *Up next* shelf and Status' Up next tab (`quarterShelf` and `booksUpNext` read `to_read` only) (approved at plan) → docs/05-roadmap.md § 5.32 (with its row in docs/06-tasklist.md)
- The decisions row for the storage, capacity, display, On deck and finishing answers, amending D-189 (the plan sheet's search lists a Read book) (approved at plan) → docs/review/decisions.md § D-206 (and D-189's *Amended by D-206*)
- The `⋯` menu's items are 36px tall on the phones (ui-verifier), under 44px → not tracked: the shared `Menu` component's existing size for every item, above the floor's 24px minimum; this task changed no menu styling
- `etl/test_views.sql` has no case for `plan_book_words`' reread rule (schema-reviewer) → not tracked: `test/plan-reread.test.ts` covers the status mapping and the earliest period per kind against the view

## Plan

Approved by the owner with the recommendations below (2026-12-03: "approve plan and use recommendations").

**Answers to the entry's stop-and-ask list (the decisions row):**

- **Stored**: `reading_plan.reread boolean NOT NULL DEFAULT false` (the schema change, approved with the plan), and a
  partial unique index, one reread row per book (`ON reading_plan (book_id) WHERE reread`; no `user_id`, D-91). A
  Read book's plan row without the flag keeps today's meaning, *planned there and finished*, so the flag is the only
  thing that tells a planned reread from it; it is the owner's intent, not derived (hard rule 2). `book_status` stays
  Read with its finish; the rank stays on its read (D-101).
- **Capacity**: `plan_book_words` counts a reread row while the book is Read (or Reading again) as words still to
  read in its period: `status` reads `to_read` for a Read book's reread row, and the earliest-period rule runs per kind,
  so a done row elsewhere neither hides nor doubles it. Capacity, overage, pace and *Move the rest* follow unchanged.
  `plan_period` and `plan_book_words` gain a trailing `reread` column. `to_read_level` reads only `to_read`, so a
  planned reread is in no To read count or level chip.
- **Shown**: the plan page's quarter rows tag it **Reread** (grey `bdg dn`); the rail and the dashboard's quarter strip
  draw it as an unread block (they read `plan_book_words`); the Library row still reads *Read*. The dashboard's
  *Up next* shelf and Status' Up next tab stay To read only (follow-up).
- **Finished**: *Read again* (Reading) then Read appends the second read with `reread_of` (existing, 1.5, 1.17c);
  any read `saveBookStatus` appends now also takes the book's reread row out of the plan, the quarter closing up,
  in the same transaction, and its undo puts the row back (`unplanned`, the park's mechanism). `logPastRead` (a past
  read) leaves the plan alone.
- **Split**: kept whole (`splitPolicy` is `split`): the roadmap Check spans the stored reread and the Library menu,
  so neither half alone meets it. `autonomy: attended`.

**Steps**

1. Schema: `reread` column + partial unique index on `reading_plan`; `npm run db:generate` (an added column: no down file).
2. `etl/views.sql`: `plan_period` and `plan_book_words` as above.
3. `src/db/writes.ts`: `planMove` infers the kind (from Someday: a `to_read` book as today, a live `read` book with no
   reread row as a reread; between periods and to Someday: the row at `from`'s own flag; to Someday from a reread
   row takes only that row); refuses (null) a move onto a period where the book has a row of the other kind, or a
   placement the PK refuses. `PlanMove` and `PlanPrior` carry `reread`; `placeInPlan`, `restoreToPlan` and
   `undoMoveIn` honour it. `saveBookStatus`: an appended read takes the reread row out (`unplanned`); the park's
   `unplanned` records the flag too.
4. `src/db/queries.ts`: `planRows` (`reread`), `planBook` (`reread_period`), `planSearch` (a Read book with no
   reread row in the target is in, `period` its reread row's).
5. Routes: `api/plan` `parseMove` reads `reread`; `api/progress/book` lets a `read` change carry `unplanned`.
6. UI: `BookRowMenu` *Plan for…* on a Read book; `PlanPicker` `MoveBody` plans a Read book (from its reread row or
   Someday); `PlanSheet` places a Read match through `POST /api/plan`; `PlanQuarterRows` tags **Reread**.
7. Mockups: `blist`'s ⋯ on a Read row and the `plan` row's **Reread** tag (`design/mockups.html`, `mockups-index.md`).

**Files**: `src/db/schema.ts`, `drizzle/00xx_*.sql` + `drizzle/meta/*`, `etl/views.sql`, `src/db/writes.ts`,
`src/db/queries.ts`, `src/app/api/plan/route.ts`, `src/app/api/progress/book/route.ts` (not in the likely list:
the finish's undo carries `unplanned`), `src/components/BookRowMenu.tsx`, `src/components/PlanPicker.tsx`,
`src/components/PlanSheet.tsx` and `src/components/PlanQuarterRows.tsx` (not in the list: the plan sheet and the
plan page's rows), `src/app/globals.css` only if the tag needs a rule, tests, `design/mockups.html`,
`design/mockups-index.md`.

**Test strategy**

- AC-1 (data), AC-2, AC-3, AC-4: `test/plan-reread.test.ts` (vitest, TEST DB): planned in 2027-Q2 → `planRows`
  lists it (`reread`), `plan_capacity_on` counts its words once (with a done row in another quarter); *Read again*
  then Read → a second `read_events` row with `reread_of` = the first, no reread row, first read's finish and rank
  unchanged, and the finish's undo puts the row back; Library (`bookList`) still Read with its finish, no
  `to_read_level` row, To read count unchanged; Someday from the reread row → status, reads, rank, done row unchanged;
  `undoPlanMove` deletes only the row it wrote; refusals (onto a done row's period, a To read book as a reread).
- `test/plan-search.test.ts`: a Read book is a match, with its reread period. Route: `test/` api-plan case for `reread`.
- AC-1 (browser), AC-5: `test/e2e/plan-reread.spec.ts` at 390px: a Read row's ⋯ has *Plan for…*; the picker plans
  it, the toast's Undo takes it back; focus returns to the ⋯; axe. ui-verifier screenshots at every `ui.viewports` width.

**Revision after review (R1, within the plan's files)**: a reread goes in a year or a quarter, never On deck
(`planMove` refuses it, the picker hides the chip; both overage moves leave a reread in place when sending to On
deck), since On deck lists To read books only and a reread there would show nowhere (spec- and schema-reviewer);
*Started* on a workbook-only read no longer takes a reread out; the finish's undo checks for a reread planned
since under the plan lock. `moveplan` gets a notes entry.

**Risks**: `planMove`'s inference must not change a To read book's moves (existing plan tests guard it); the view's
`status` remap is read by capacity, overage, pace and rest (`test/capacity.test.ts`, `quarter-pace.test.ts` rerun).

**Follow-ups (approved at plan)**: show a planned reread in the dashboard's *Up next* and Status' Up next tab →
`docs/05-roadmap.md` (new item under phase 5); the decisions row for the answers above → `docs/review/decisions.md`.

## Review log

Verify R1 FAIL(4: plan-period ×2, plan-acceptance, e2e-shards: tests pinning the old rule, and the shard plan with the new spec unpriced) → R2 PASS | CI R1 PASS (40c0889, every area) | Spec R1 CHANGES (On deck hole; the Check not tested as written) → R2 APPROVE | Schema R1 APPROVE (3 MINOR, fixed) → R2 APPROVE | Verify R3 PASS | CI R2 PASS (c8723ce, every area) | Audit R1 PASS (one non-AC edge test non-discriminating; no change) | UI R1 PASS (six widths; the dev DB took 0038 and views.sql first; data left as found) | Drift R1 update first (behind 1, #402; both changed the mockups and globals.css) → rebased | Verify R4 PASS | CI R3 PASS (1a12291, every area) | Drift R2 merge as-is

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 4
- Review rounds: 2
- First-pass AC FAILs: 0 (the Check's *leaves no plan row* was not tested as written until R2)
- Plan revisions after approval: 1 (review R1: no reread On deck; *Started* on a workbook read; the undo's check under the plan lock)
