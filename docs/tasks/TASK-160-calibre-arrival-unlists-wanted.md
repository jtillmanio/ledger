---
id: TASK-160
title: 5.7b Coming out lets a book go (2 of 2) — Calibre having it makes it Unlisted
status: Review
depends_on: []
size: S
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: b31c18d
---

# TASK-160 — 5.7b Coming out lets a book go (2 of 2) — Calibre having it makes it Unlisted

## Goal

When the Calibre sync finds a book the owner was waiting for, the book becomes Unlisted and leaves Coming out.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.7b (M17). Feature F-37. Its **Check:** is AC-1, verbatim; proposed in PR #342 and agreed when it merged (2026-11-25).
- **Split, 2 of 2.** TASK-159 is *Remove*.
- **D-185.** When `syncCalibre` (`src/db/calibre-sync.ts`) matches a Calibre book to a Ledger book with no `book_status` row, it writes `unlisted`, as it does for a book it creates (D-83), and lists the status change in the run's *in* (`{ field: "status", from: null, to: "unlisted" }`, the created books' shape). A matched book with any status keeps it. Calibre marking it read still follows today's rule for reads.
- **The rules file changes in this PR:** `.claude/rules/schema.md`'s list of what writes `unlisted` ("Only an undo writes `unlisted` (and the Calibre import, 1.18, and a paste …)") gains the sync's match.
- Decisions: D-83, D-133, D-185.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the sync's clauses, TASK-159 *Remove*):
with the test database: *Remove* on a Coming out row sets the book's
`deleted_at`, the row leaves the list and the dashboard line's counts drop
by one, and Undo brings both back. A sync whose payload matches a wanted
book writes its `book_status` as `unlisted`, lists it under *in*, and the
book is gone from Coming out and listed under the Library's *Unlisted*; a
matched book already To read keeps its status. At 360px *Remove* resolves
to no `--danger` colour, and axe passes.
- [x] AC-2: Given a matched book with no status row that Calibre marks read, the result is what today's sync does with a read on a matched book (no `unlisted` row is written over it).
- [x] AC-3: Given the same sync run twice, the second writes nothing for that book and lists nothing under *in*.
- [x] AC-4: `.claude/rules/schema.md` names the sync's match among what writes `unlisted`.

## Out of scope

- Moving the book to Someday (D-185 chose Unlisted).
- Any other status written by the sync.

## Files likely touched

- `src/db/calibre-sync.ts` — the `unlisted` write for a matched book with no status.
- `test/calibre-sync.test.ts` — AC-1's sync clauses, AC-2, AC-3.
- `.claude/rules/schema.md` — the Unlisted writers.

## Verification

- Automated: `test/calibre-sync.test.ts` on the test database.
- Manual: none; the owner's next sync lists any such book under *in*.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- D-86 lists what writes `unlisted` through its *Amended by* notes (D-152, D-166); the sync's match joins them: *(Amended by D-185: the sync's match also writes `unlisted`, for a matched book with no status that Calibre doesn't mark read.)* → docs/review/decisions.md § D-86 (approved at plan)
- AC-2's consequence (schema review R1): a wanted book Calibre already marks read gets no status and no read, so it stays on Coming out, and once `CALIBRE_SYNC_READS` is on the run writes `#read` false over Calibre's read. Whether such a read comes in is 4.4c's question (D-184) → docs/tasks/TASK-158-read-date-changed-side-wins.md § Context
- A *Remove* (TASK-159) committing between the sync's read of the Ledger and its status insert could leave an `unlisted` row on a soft-deleted book (schema review R1) → not tracked: the window is the sync's one transaction, the existing `books` update in the same loop has the same gap, and every reader filters `deleted_at IS NULL`

## Plan

Approved by the owner 2026-11-29.

**Steps**

1. Tests first, `test/calibre-sync.test.ts`, a new describe "a wanted book Calibre has (task 5.7b, D-185)":
   - AC-1: `wanted` (a `releases` row, no status, no Calibre id) and `planned` (To read), both matched by title and author. `wanted`'s `book_status` becomes `unlisted` (precision `none`); its *in* entry holds `{ field: "status", from: null, to: "unlisted" }`; `wantedReleases` lists it before and not after; `listBooks({ status: "unlisted" })` lists it; `planned` stays `to_read` with no status change.
   - AC-2: the same wanted book with Calibre `read: true` and a date: no `book_status` row, no `read_events` row, no status change; it stays wanted.
   - AC-3: the same payload twice: the second run's `snapshot()` is unchanged and its *in* is empty.
2. `src/db/calibre-sync.ts`, the matched loop: the matched books' status rows are read once before it (schema review R1: not a statement per book per run); for one with none, when Calibre doesn't mark the book read (`calibreRead`), `INSERT book_status (status 'unlisted') ON CONFLICT DO NOTHING RETURNING`; the status change goes into *in* only when a row was inserted (a status the app writes meanwhile wins; the status writes don't take `addLock`). The header comment says so.
3. `.claude/rules/schema.md` § Below Someday sits Unlisted: the sync's match (4.4, 5.7b, D-185) joins what writes `unlisted` (AC-4, spec-reviewer).

**Files:** `src/db/calibre-sync.ts`, `test/calibre-sync.test.ts`, `.claude/rules/schema.md`. The run page (`src/lib/calibre-log.ts`) already shows any *in* change, so no UI change.

**Test strategy:** AC-1, AC-2, AC-3 as in step 1; AC-4 by the spec-reviewer reading the rules file.

**Risks:** AC-2 read literally (owner, at the plan gate): a matched wanted book Calibre already marks read gets nothing written, as today, so it stays on Coming out. Its test also passes before this task by design; it fails an implementation that writes `unlisted` regardless of the read. The first live sync unlists every matched status-less Calibre book, each listed under *in* (D-185).

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS | CI R1 PASS (b3c5e06) | Spec R1 APPROVE | Schema R1 APPROVE (4 minor: per-book insert → batched status read; schema.md wrap → fixed; soft-delete race, AC-2 consequence → follow-ups) | Verify R2 PASS | CI R2 PASS (8ad0370) | Spec R2 APPROVE | Schema R2 APPROVE | Audit R1 PASS (AC-1, AC-3 discriminating; AC-2 a guard, fails without the read check) | UI n/a (`ui: false`)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2 (round 2 for the schema review's batching fix)
- First-pass AC FAILs: 0
- Plan revisions after approval: 0 (step 2's batched read was a review fix inside the planned file)
