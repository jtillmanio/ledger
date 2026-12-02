---
id: TASK-173
title: 5.26 Plan a reread
status: Draft
depends_on: []
size: M
model: opus
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) `npm test`: a Read book planned in 2027-Q2 is listed there and its words count against it once; marking it read again writes a second `read_events` row with `reread_of` set and leaves no plan row; its first read, finish date and rank are unchanged. In the browser at 390px, *Plan for…* is in a Read book's `⋯` in the Library.
- [ ] AC-2: Given a Read book planned for a reread, its status in the Library is still *Read* with its finish date, and it appears in no To read count or level chip.
- [ ] AC-3: Given a planned reread in 2027-Q2, the plan page's 2027-Q2 rows list it, marked as a reread (copy decided at plan time), and taking it out of the plan leaves its status, reads and rank unchanged.
- [ ] AC-4: The Undo of *Plan for…* on a Read book removes the plan row it wrote and nothing else (expected: status, reads and rank as before).
- [ ] AC-5: The Library row's `⋯` and the plan sheet meet the UX floor (`docs/04-design.md` § 10) for what this task adds: real menu items with names, focus returning to the `⋯` after the sheet closes, and screenshots at each `ui.viewports` width.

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
