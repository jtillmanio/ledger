---
id: TASK-224
title: 5.38b The series you've started follow themselves, once
status: Done
depends_on: []
size: S
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: ff29f576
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

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with series A (book 1 read, book 2 To read, no follow), B
(`off`, book 1 read, book 2 To read), C (`tracking`, book 1 read, book 2
To read), D (books 1–2 read, nothing left), E (nothing read, books To
read), subseries S1 (book 1 read, book 2 To read, no follow) and universe U
(one book read, one To read, no follow), the backfill follows A, S1 and U
`reading` and writes no other follow row; B stays `off` and C `tracking`;
a second run writes nothing; no `book_status`, `read_events` or
`reading_plan` row changes; afterwards `plan_suggestions` lists A's book 2
under *Next in a series you're reading*.
- [x] AC-2: A series whose only read book is soft-deleted gets no follow, and neither does one whose only unread book is soft-deleted. A series whose read came from a listen (`read_events.format = 'audio'`) is followed. A series whose remaining book is DNF gets no follow; one whose remaining book is Reading is followed.
- [x] AC-3: A series read only through a `read` status with no `read_events` row (a loaded read, `book_reads`' second half) is followed.
- [x] AC-4: The row counts in `book_status`, `read_events`, `reading_plan` and `author_follows` are the same before and after the backfill, and so is every existing follow row's state.
- [x] AC-5: `npm run test:db:reset` applies it cleanly to an empty database, writing no follow row; `npx drizzle-kit migrate` run a second time applies nothing.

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

- Candidate decision: a one-off backfill of production data ships as a drizzle data migration (Release applies it once), `ON CONFLICT DO NOTHING`, base tables only, no down file or undo when nothing is dropped or retyped; settles D-220's *how the backfill runs* (approved by the owner at close-out) → docs/review/decisions.md § D-221
- A book being reread (a `read_events` row, status Reading, Listening or To read) counts as read and as left, so on its own it follows its series; `followFinish` never sees that case (schema-reviewer, minor) → not tracked: raised at the plan gate and accepted with the plan; recorded in the Plan's Risks
- `.claude/rules/schema.md` said 5.38b's backfill was *planned, not built* → not tracked: done in this PR (approved at plan)
- CI on this branch failed two date-dependent browser tests that fail identically on `main` (`books-dashboard.spec.ts:422` and `:514`: Q4's capacity fell under the fixture's 222k on 2026-12-09; `main` also fails `calibre-page.spec.ts:390`, 8 vs 9 days) → not tracked: fixed on its own branch, PR #447 (`fix/e2e-date-dependent-specs`)

## Plan

Approved by the owner, 2026-12-09: the backfill runs as a **data migration** (Release applies it to production once; a second run writes nothing), with **no undo** (it drops and retypes nothing, so no down file; after a Release a backfilled follow can't be told from one written since; *Not following* is the way out).

**Steps**
1. `npx drizzle-kit generate --custom --name=follow_started_series`: an empty `drizzle/0047_follow_started_series.sql`, its journal entry and snapshot.
2. Three `INSERT … SELECT … ON CONFLICT DO NOTHING` statements (`series_follows`, `subseries_follows`, `universe_follows`, `'reading'`), on base tables only (`read_events`, `book_status`, `books`: no views exist when `test:db:reset` migrates, and production's lag). Read = a `read_events` book row (a listen included) or status `read` (what `book_reads` counts); left = a live book with no status or one not `read`/`dnf` (`followFinish`'s test). Series and universe per user; subseries once if any user qualifies (no `user_id`, D-91). An existing row of any state is untouched.
3. `test/follow-started-migration.test.ts` after `test/on-deck-rank-migration.test.ts`: one transaction, rolled back.
4. `.claude/rules/schema.md`: "(D-220; planned, not built)" → names migration 0047.

**Files**
- `drizzle/0047_follow_started_series.sql` (new): the backfill
- `drizzle/meta/_journal.json`, `drizzle/meta/0047_snapshot.json`: drizzle-kit's entry for it
- `test/follow-started-migration.test.ts` (new): AC-1 to AC-5
- `.claude/rules/schema.md`: its line says planned, not built (not in Files likely touched)

**Test strategy** (all in `test/follow-started-migration.test.ts`)
- AC-1: fixtures A–E, S1, U, plus a second user with their own series row; the exact follow set, B `off`, C `tracking`, a second run changes nothing, `plan_suggestions` lists A's book 2 as `next_in_series`.
- AC-2: soft-deleted read book / soft-deleted unread book → none; an audio `read_events` row on a book now Listening again → followed (only the read_events branch can follow it); remaining DNF → none; remaining Reading → followed.
- AC-3: status `read` with no `read_events` row → followed.
- AC-4: row counts of `book_status`, `read_events`, `reading_plan`, `author_follows` (each non-empty) equal before and after; every existing follow row keeps its state.
- AC-5: on an empty database it writes nothing; `drizzle.__drizzle_migrations` holds 0047's hash (`test:db:reset` applied it); a second `drizzle-kit migrate` on the test database adds no row.

**Risks**: a book being reread counts as read and as left, so it alone follows its series (the spec's wording); Parked and Unlisted count as left, as at a finish; 5.38c's migrations may collide on 0047 (drift check).

## Review log

Verify R1 FAIL (tsc: test typing) → R2 PASS | Spec R1 APPROVE | Schema R1 APPROVE (1 minor: a reread book counts as read and left, accepted at the plan gate) | Audit R1 PASS | UI n/a (ui: false, no UI files) | CI R1 FAIL (books-dashboard.spec.ts:422, :514, w390-light; the same on main's run 48232475171, date-dependent) → fixed in PR #447 | Drift R1 merge as-is; rebased on main for #447's fix | Verify R3 PASS (+ books-dashboard, calibre-page specs)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
