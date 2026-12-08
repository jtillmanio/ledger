---
id: TASK-224
title: 5.38b The series you've started follow themselves, once
status: Ready
depends_on: []
size: S
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-224 — 5.38b The series you've started follow themselves, once

## Goal

Every series, subseries and universe you've read some of and haven't finished is followed as Reading, once, so the planning sheet's *Next in a series you're reading* offers its next book. Anything you set to *Not following* or *Tracking* stays as you set it.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.38b The series you've started follow themselves, once (M17; owner 2026-12-08, at TASK-219's plan gate). D-220, which **amends D-117**'s *past reads are not backfilled* and D-108. Depends on 2.2h and 1.15 (done). Feature F-65. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Why:** a finish in the app follows its series, subseries and universe (2.2h), but almost every read came in through the books cutover's load, so most of what you're partway through follows nothing.
- **What it follows:** every series, subseries and universe with a live book read (`book_reads`, a listen included, D-85) and a live book neither read nor DNF (2.2h's test at a finish, `saveBookStatus`), and **no follow row**, gets a `reading` follow. A stored `off` stays off; a `tracking` follow stays (*On hold*, D-118). `series_follows` and `universe_follows` are keyed `(user_id, …)`, so each users row gets its own; `subseries_follows` has no `user_id` (D-91).
- **Only follow rows are written.** No `books`, `book_status`, `read_events` or `reading_plan` row changes (CLAUDE.md's *stop and ask* covers deleting or rewriting those, and this does neither).
- **Stop and ask at plan time:** how it runs. Proposed: a data migration (`drizzle/<new>.sql`, through `drizzle-kit migrate`), so Release applies it to production exactly once (D-18, `.claude/rules/git.md` § Merging) and `npm run test:db:reset` applies it to an empty test database, where it writes nothing. It inserts with `ON CONFLICT DO NOTHING`, so it can't overwrite a follow written between the build and the Release. It drops and retypes nothing, so it ships no down file (`.claude/rules/schema.md`); the plan says whether an undo is wanted anyway. The pattern for testing a migration's SQL against fixtures is `test/on-deck-rank-migration.test.ts` (run inside one transaction, rolled back).
- **Production lags** (memory: migrations vs a lagging production): the migration runs against production at the last Release's schema, so it reads only tables and views that exist there (`book_reads`, the follow tables) or uses the base tables directly.
- On the development copy of production, 2026-12-08: 11 series, 2 subseries and 3 universes would be followed; 9 series and 3 universes keep `tracking` or `off`.
- Afterwards nothing follows from an extract, a load or 4.4's sync (D-117 stands); 5.37's review stays as built; the dashboard isn't changed, but its *Next in* and *Or keep going* (2.2d) read follows, so they list what this follows (owner: fine).
- Data model: `.claude/rules/schema.md` (follows: authored and stored, `off`, D-117's finish rule, which names this backfill); `docs/03-data-model.md` § 2. Decisions.
- Decisions: D-220, D-117, D-118, D-108, D-18, D-91. Hard rules 2 and 3.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with series A (book 1 read, book 2 To read, no follow), B
(`off`, book 1 read, book 2 To read), C (`tracking`, book 1 read, book 2
To read), D (books 1–2 read, nothing left), E (nothing read, books To
read), subseries S1 (book 1 read, book 2 To read, no follow) and universe U
(one book read, one To read, no follow), the backfill follows A, S1 and U
`reading` and writes no other follow row; B stays `off` and C `tracking`;
a second run writes nothing; no `book_status`, `read_events` or
`reading_plan` row changes; afterwards `plan_suggestions` lists A's book 2
under *Next in a series you're reading*.
- [ ] AC-2: A series whose only read book is soft-deleted gets no follow, and neither does one whose only unread book is soft-deleted. A series whose read came from a listen (`read_events.format = 'audio'`) is followed. A series whose remaining book is DNF gets no follow; one whose remaining book is Reading is followed.
- [ ] AC-3: A series read only through a `read` status with no `read_events` row (a loaded read, `book_reads`' second half) is followed.
- [ ] AC-4: The row counts in `book_status`, `read_events`, `reading_plan` and `author_follows` are the same before and after the backfill, and so is every existing follow row's state.
- [ ] AC-5: `npm run test:db:reset` applies it cleanly to an empty database, writing no follow row; `npx drizzle-kit migrate` run a second time applies nothing.

## Out of scope

- Following authors or shelves (authors come from 5.38's window; shelves are hand-made; D-117, D-220).
- Following from an extract, a load or the Calibre sync after this (D-117 stands).
- Any change to 5.37's review, the dashboard, or the planning sheet's code.
- Running it against production: Release does that, started by the owner.

## Files likely touched

- `drizzle/<new migration>.sql`, `drizzle/meta/*`: the backfill (if the plan gate keeps it a migration)
- `test/<name>-migration.test.ts` (new, after `test/on-deck-rank-migration.test.ts`): AC-1 to AC-5

## Verification

- Automated: the new migration test; `npm run test:db:reset`; `test/migrations-check.test.ts`.
- Manual: after a Release, the owner opens the Series list → series partway read show *Reading*; one set to *Not following* before the Release still shows *Not following*.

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
