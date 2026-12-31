---
id: TASK-325
title: 5.57b A year alone, and an edition's own date (2 of 2) — an ISBN's edition keeps its date
status: Ready
depends_on: [TASK-293, TASK-324]
size: M
model: opus
autonomy: attended
ui: false
lane: books
merge: 4
plan_status: approved
planned_at_commit: 9cc44190
---

# TASK-325 — 5.57b A year alone, and an edition's own date (2 of 2) — an ISBN's edition keeps its date

## Goal

A book you added by its ISBN keeps that edition's release date, and the weekly check never swaps it for the hardback's.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.57b (M17; from TASK-293, PR #536). Feature F-37. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 2.** Its merge ticks 5.57b.
- *Settled by the owner, 2026-12-31 (D-296), so don't ask again:* Hardcover's edition id is stored on `releases`, so the check asks for that edition and follows its moves. Storing the ISBN stays ruled out: D-249 (3), *no ISBN is stored*.
- **Where the edition's date comes from:** the ISBN search (`EDITIONS_QUERY` in `src/lib/hardcover.ts`), which gives the edition's date before the book's. The add sends `releaseDate` and `releaseSource`, so whatever marks the edition travels with them.
- **The check** is `refreshReleases` (`src/db/backfill.ts`), one answer per book, cached as `release:<id>`. An edition needs its own key and its own query.
- **Also reads the cached book date:** `wantedReleases`' `hardcover_date`, which offers *Use Hardcover's date*.
- A new column is added to the export by its table already; the migration is additive. Books added before this keep the book's date.
- Decisions: D-252, D-249 (3), D-91. Rules: `.claude/rules/schema.md`. Hard rules 5 and 7.
- *From TASK-350 (6.61, PR #621; TD-26 in `docs/review/tech-debt.md`):* while `src/lib/hardcover.ts` is open, correct the comment at its top that describes finished work as still to come, and remove `seriesByBook` and `seriesOfBooks`, which only tests use; the series tests call what the backfill calls.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the edition):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a book dated 2027-01-01 by Hardcover is listed under *2027*, after
every month of 2027, and not under *Out now* on 2027-02-01; the same date
typed is under *January 2027*; a book added by an ISBN whose edition is dated
2027-05-04, its book 2026-11-03, keeps 2027-05-04 with no move after a check.
- [ ] AC-2: Given a book added by title, the weekly check still follows the book's date and records its move.
- [ ] AC-3: Given an ISBN whose edition has no date, the add takes the book's date and the check follows the book.
- [ ] AC-4: Given an edition-dated book whose date you then type over, it is a typed date from then on, and no check writes it.
- [ ] AC-5: Given an edition-dated add undone and made again, the second add's row has the same date and mark.
- [ ] AC-6: Given a Hardcover answer with no such edition, the date stays and the report counts the book as not checked.

## Out of scope

- Choosing an edition from a list.
- Storing an ISBN.

## Files likely touched

- `src/db/schema.ts` and a migration in `drizzle/`, as the owner picks
- `src/lib/hardcover.ts`: the edition's identity and its query
- `src/db/backfill.ts`: `refreshReleases`
- `src/lib/book-add.ts`, `src/lib/book-items.ts`: `parseReleaseDay` and the add's shape
- `src/db/book-release-writes.ts`, and `src/db/book-add-writes.ts` with `src/db/book-add-undo.ts` for the add's release: the release write and its undo
- `test/release-check.test.ts`, `test/hardcover-search.test.ts`, `test/releases.test.ts`

## Verification

- Automated: `test/release-check.test.ts` (the Check's edition, the book's own move), `test/releases.test.ts` (the add, its undo). No test asks Hardcover: fixtures only.
- Manual: in `npm run dev`, add a book to Coming out by a paperback's ISBN, then press *Check dates* → expected: the paperback's date stays.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

## Plan

_Planned on 2026-12-31 against `main` at `9cc44190`. The owner approves it by merging the PR that adds it, before any code._

**The column:** `releases.edition_id integer`, nullable: the Hardcover edition the date is from. NULL is the book's date, a typed one, or none. A CHECK allows it only on a Hardcover date: `edition_id IS NULL OR source IS NOT DISTINCT FROM 'hardcover'` (a plain `=` would let a NULL source through). The migration only adds, so there is no down file. The export takes the column with its table.

**Steps**

1. Tests first; see AC-1's third clause fail with the date moved to 2026-11-03.
2. `src/db/schema.ts` and `npm run db:generate`.
3. `src/lib/hardcover.ts`:
   - `EDITIONS_QUERY` asks for the edition's `id`. `HardcoverBook` gains `editionId`, set only when the date is the edition's own (AC-3).
   - `BookFact` says which list its answer is in. A new `EDITION_RELEASE_FACT` asks `editions` by id and caches `edition:<id>`. For an edition Hardcover lacks it reads as undefined, so the check counts it as failed (AC-6); `RELEASE_FACT` reads that as no date and is unchanged.
   - The comment at the top, the key list above `HOLD_KEY`, and `seriesByBook` and `seriesOfBooks` removed (TD-26). `backfill.ts` calls `factOfBooks(SERIES_FACT, …)`, so the series tests do too.
4. The add carries it as `edition`, optional, beside the date and source: `releaseOf`, `chosenOf`, `destinationOf` and `parseReleaseDay`, sent as `releaseEdition` in a list of books. With `hand`, or no date, an edition is a 400. A date you typed has none.
5. `book-add-writes.ts` and `book-add-undo.ts`: written on insert and on a book brought back; part of `sameDay`; in `Restored`, where a missing one from an open tab counts as none. Bringing a book back also forgets `edition:<id>` in the cache, as it does `release:<id>`.
6. `swapReleaseDate` clears it both ways.
7. `refreshReleases`: rows with an edition ask by edition, the rest by book, and every answer is in before the first write, as now. The update also requires the edition to be the one read.
8. `wantedReleases`: *last checked* reads the edition's row for a book that has one. `hardcover_date` is only for a typed date, so it keeps the book's.
9. `docs/schema-notes.md` § *A release date says where it came from*: the column and the new key.

**Files not in *Files likely touched*,** and why

- `src/lib/release-date.ts`, `src/lib/book-choice.ts`, `src/components/AddBooks.tsx` (the lines that build what an add sends): the edition starts in the search's answer, in the browser. Nothing on the screen changes, so `ui: false` stands.
- `src/app/api/books/bulk/route.ts`: its comment and its 400 list the shape.
- `src/db/shared-queries.ts`: step 8.
- `test/hardcover-series.test.ts` (step 3); `test/books-picked.test.ts` and `test/add-book-sheet.test.tsx` (step 4).
- `docs/schema-notes.md`: step 9. `.claude/rules/schema.md` stays true as it is, and changing it would hand the merge to the owner.

**Tests**

- AC-1: `release-check` "an ISBN's edition keeps its date after a check": a search by ISBN, the add and the check, all against fixtures. The two year-alone clauses are proved by TASK-324's tests in `releases`; name them.
- AC-2: `release-check` "a book added by title still follows the book", with an edition's book beside it in the same run, and an edition that moves records its own move.
- AC-3: `hardcover-search` "an edition with no date gives the book's date and no edition", then the check follows the book.
- AC-4: `releases` "a typed date drops the edition": Remove, then add with a typed date; and *Use Hardcover's date* with its Undo. A check then writes nothing.
- AC-5: `releases` "added, undone and added again": same date and edition; and a book brought back from *Remove*, whose undo puts its old edition back.
- AC-6: `release-check` "an edition Hardcover no longer has": the date stays, `failed` is 1, and nothing moves.

**Risks**

- An ISBN searched in the week before this goes live is answered from the cache without the edition's id. That add follows the book, as today. Accepted.
- One more request a week to Hardcover for each 50 editions.
- `editions(where: {id: {_in: …}})` hasn't been asked for real. Confirm it once against Hardcover's API before building on it, and stop with a question if it is refused.

**Size:** 13 source files and a migration, over the usual 8. Most are a line or two passing one value along, and a column nothing fills would prove nothing by itself, so it isn't split. **Follow-ups:** none expected.

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
