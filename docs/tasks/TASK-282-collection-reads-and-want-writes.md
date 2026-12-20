---
id: TASK-282
title: 5.54 Collection: the copies you want and the ones you own (1 of 3) — the reads, and wanting a copy
status: Review
depends_on: [TASK-279]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: ba24353b
---

# TASK-282 — 5.54 Collection: the copies you want and the ones you own (1 of 3) — the reads, and wanting a copy

## Goal

The app can record that you want a copy, turn it into one you own, and say how much of each series you own.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.54 Collection: the copies you want and the ones you own (M17; owner intake 2026-12-18). Feature F-73. D-249. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 3** (`workflow.splitPolicy: split`). TASK-283 adds the *Want* destinations to Add books, TASK-284 builds the page and ticks 5.54. TASK-278 drew it.
- **Writes:** want a copy, *Got it* (`want` → `own`) and *Remove*, each with an Undo that restores the exact copy. The same format and name can't be both wanted and owned (TASK-279's unique key): wanting a copy you own without naming it is refused, saying so.
- **A book with no status:** proposed, wanting a copy writes none, and *Got it* gives a book with no status `unlisted` in the same transaction (D-152), which also takes it off Coming out, as the sync does (5.7b, D-185). **Stop and ask at plan time**, since `.claude/rules/schema.md` lists every writer of `unlisted`. Check what a book with no status and no `releases` row shows as elsewhere (`plan_suggestions`' author groups list them).
- **Reads:** by series, *owned of total* for a format, the books in order with `own`, `want` or neither; then the books in no series by author. Totals are live books, derived (hard rule 2). Only series with a copy or a wanted copy are listed. *Both* counts a book owned in either format (proposed).
- Page the lists and keep the queries in one wave (`docs/02-architecture.md` § 7; `test/query-budget.test.ts`): the owner may mark hundreds of books.
- Decisions: D-249, D-121, D-132, D-152, D-185, D-35. Rules: `.claude/rules/schema.md`. Hard rules 2, 3 and 4.
- *From TASK-278 (5.53, PR #508), open question for the plan:* you want an unnamed audiobook, then mark the format owned from the row menu, the sheet or the sync. Should that turn the wanted copy into the owned one, as *Got it* does? The frames assume so: *I want the audiobook* is gone once the format is owned (proposed yes).
- *From TASK-279 (5.53, PR #509):* `book_copies.state` is there with no writer of `want`, and `renameCopy`, `removeCopy` and `undoCopyChange` act on `own` copies only (`lockCopy`), so a wanted copy's remove and Undo need them widened, with the state in the `change`. Owning a format whose *unnamed* copy is wanted (`setOwned`, `writeDestination`) writes nothing today, because the wanted row holds the unique key, while the toggle answers as if it had saved: whatever the question above settles has to close that. A name a wanted copy holds is refused with *You already have an audiobook called X.*, which is not true of a copy you only want: word that case.
- *From TASK-281 (5.53, PR #516), open question for the plan:* a read names only an owned audiobook copy (`checkListenCopy`), but `bookDetail`'s history joins the copy by id alone, whatever its `state`. *Got it*'s Undo takes a copy from `own` back to `want`, and a listen may have named it in between. Should that Undo refuse, as `undoOwned` does once a read names the copy it wrote, or empty the read's copy (proposed: refuse)?

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the `npm test` half but for the Hardcover add, which TASK-283 proves):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: with a series of five live books, 1 to 3 owned on paper and 4
wanted on paper, *Own* on *Paper* answers the series with 3 of 5 and books
4 and 5 as gaps, 4 marked wanted; *Want* answers book 4 alone. *Got it* on
4 makes it 4 of 5 and empties *Want*, and Undo restores both. Wanting a
copy changes no `book_status` or `reading_plan` row, and no wanted copy is
in the Library's *Physical* filter or in the sync's `#owned`. A Hardcover
result added to *Want on paper* creates one book with no status and one
wanted copy, and Undo removes both. In the browser (0.11) at 390 and
1280px: the page is reached from the books nav, the tab and the format
survive a reload, *Want it* on a gap moves it to *Want*; axe passes.
- [x] AC-2: Given a book To read and planned, wanting it on paper, *Got it* and each Undo leave its status and plan rows as they were.
- [x] AC-3: Given a book with no status, *Got it* leaves it owned and Unlisted, and its Undo leaves it wanted with no status.
- [x] AC-4: Given an owned unnamed paper copy, a wanted paper copy named *Folio Society* is kept beside it, and the series counts the book once.
- [x] AC-5: Given a soft-deleted book with a copy, it is in neither tab and in no total.
- [x] AC-6: Given a wanted book with a release date after today, *Want* answers the date; with one past or none, no date.

## Out of scope

- The page and the row menu (TASK-284).
- Add books (TASK-283).
- A price, a shop link or a priority on a wanted copy.
- A release date for a wanted edition of a book that is already out.

## Files likely touched

- `src/db/writes.ts`: want, got it, remove, and their undos
- `src/db/queries.ts`: the two lists
- `src/app/api/books/owned/route.ts`: the new changes
- `test/collection.test.ts` (new), `test/query-budget.test.ts`
- `.claude/rules/schema.md`: who writes a wanted copy and `unlisted`

## Verification

- Automated: `test/collection.test.ts`, `test/owned-copies.test.ts`.
- Manual: none beyond the tests: no screen yet.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- An add to *Physical copy* or *Audiobook* should use up an unnamed wanted copy as the toggle does, and its Undo restore it (approved at plan) → docs/tasks/TASK-283-add-to-want-destinations.md § Context
- `undoOwned` doesn't look at a created book's start or place before it deletes its Unlisted status (so since 5.17; found by the spec review) → docs/tasks/TASK-283-add-to-want-destinations.md § Context
- Wanting a copy is `wantCopy`, with two refusals the Add books review has to word → docs/tasks/TASK-283-add-to-want-destinations.md § Context
- *Remove* on Coming out soft-deletes a book you want or own a copy of; proposed: refuse (approved at plan) → docs/tasks/TASK-283-add-to-want-destinations.md § Context
- The reads' shape, the writes' bodies and refusals, the paging no frame draws and the query-budget entry → docs/tasks/TASK-284-collection-page.md § Context
- Decision: what *Got it* writes, and what a wanted copy with no name means (approved at plan, but for two details from the spec review, which the row marks) → docs/review/decisions.md § D-260
- The 5.53 row said *want* has no writer until 5.54 (approved at plan) → docs/03-data-model.md § 4. Proposed additions
- `collection()` scans the copies once per book shown, about 60 ms at 2,200 copies (schema review) → not tracked: fine at the hundreds expected; the unique index on the book is there if it ever isn't

## Plan

_Approved by the owner 2026-12-20 ("approve with recommendations")._

**Settled at the gate**

1. *Got it* gives a book with no status `unlisted` in the same transaction, which takes it off Coming out; a book with one keeps it. Its Undo removes that status, and refuses once it has changed.
2. Owning the format uses up an *unnamed* wanted copy: through the toggle, or *Add a copy* even with a name. (Applied at the spec review to *Got it* on a named copy too.) A *named* wanted copy stays wanted. The sync writes no copies.
3. *Got it*'s Undo refuses once a read names the copy.
4. Wanting an unnamed copy of a format you own under any name is refused, asking for a name.
5. On *Both*, a book owned in either format counts once.

A wanted book with no status shows as *To read* in the Library and can be in plan suggestions, as a Coming out book does today: left as it is.

**Steps**

1. Tests first: `test/collection.test.ts` (new); `test/book-copies.test.ts` and `test/owned-copies.test.ts` for the state a copy's `change` now carries.
2. `src/db/writes.ts`: want a copy, *Got it*, *Remove* on a wanted copy, and their undos. No undo leaves an unnamed wanted copy beside an owned one of the format.
3. `src/app/api/books/owned/route.ts`: POST `state: "want"`, PATCH `got: true`; a name a wanted copy holds reads *You already want an audiobook called X.*
4. `src/db/queries.ts`: one statement per tab: series, then books in none by author; both tab counts; 50 series or loose books a page; a release date only after today.
5. `.claude/rules/schema.md`: who writes `want` and `unlisted`.

No migration, no UI. `test/query-budget.test.ts` counts pages, so its entry is TASK-284's.

**Test strategy**: AC-1 to AC-6, each refusal and each undo in `test/collection.test.ts`, through the route and the queries; the sync's `#owned` through `runCalibreSync`'s route as `test/book-copies.test.ts` does.

## Review log

Verify R1 PASS | CI R1 PASS | Spec R1 CHANGES (*Got it* on a named copy left an unnamed want; its Undo could delete a changed status; schema.md) → fixed | Schema R1 APPROVE | PR review: no issues | Verify R2 PASS | Spec R2 APPROVE | Schema R2 APPROVE | Audit R1 PASS (one assertion added) | Verify R3 PASS | Follow-ups R1 CHANGES (two bullets) → fixed | UI: none, no screen changed

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
