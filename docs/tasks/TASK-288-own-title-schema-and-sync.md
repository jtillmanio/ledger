---
id: TASK-288
title: 5.56 Your own title or author on a Hardcover book (1 of 3) — a name that is yours, and the sync that respects it
status: Review
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 52af0e9e
---

# TASK-288 — 5.56 Your own title or author on a Hardcover book (1 of 3) — a name that is yours, and the sync that respects it

## Goal

A title or author you typed is kept through every sync, and the book still finds its match in Calibre.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.56 Your own title or author on a Hardcover book (M17; owner intake 2026-12-18). Feature F-15. D-251. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 3** (`workflow.splitPolicy: split`). TASK-289 is where you type it, TASK-290 is where you are told a source differs; its merge ticks 5.56.
- **Today** the sync sets every matched book's title and author from Calibre (`change("title", …)`, `src/db/calibre-sync.ts`) and matches on `calibre_id`, then title and author (`planRun`), else holds a near spelling (D-89). So a book under your own title would be renamed, or first created a second time.
- **Stop and ask at plan time** (schema). Proposed: `books.title_by_hand` and `books.author_by_hand` booleans, and `book_source_names(book_id, source, title, author, hidden)`. Ask: whether a source row is kept for every Hardcover add, or only for a book with a typed name (proposed: only those).
- **The sync:** a book matched by a source's name links its `calibre_id`, keeps your title or author, and takes everything else as now. A changed source name clears `hidden`. `src/lib/calibre-match.ts` is where names are compared.
- **The other readers of a title:** the backfill writes a match only while title and author are as read (`src/db/backfill.ts`); Add books' *your book, not a second copy* test already goes by `hardcover_id`; a book's id is never regenerated (D-61). `etl/extract.py` loads no books after the cutover, so it isn't changed.
- **The writes:** set your title or author (an author is found or made by name, as an add's is), and take a source's, which clears the mark; each with its Undo. A name another live book has (title and author, D-61) is refused and names it.
- TASK-264 and TASK-265 also change `planRun`: whichever lands second rebases. Production is only as new as the last Release: drop dependent views by `pg_depend` and test the migration against the oldest live `etl/views.sql`.
- `.claude/rules/schema.md` § Calibre is the source of truth gains the exception in this PR, and `docs/03-data-model.md` § 4.1's 5.56 row says *Built*.
- Decisions: D-251, D-61, D-87, D-89, D-90, D-133. Rules: `.claude/rules/schema.md`. Hard rules 2, 3 and 7.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the `npm test` half):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: adding Hardcover's *Harry Potter and the Philosopher's Stone*
under *Harry Potter and the Sorcerer's Stone* saves your title with
Hardcover's id, cover and pages. A sync carrying the book under
Hardcover's title links its Calibre id to that book, creates none and
leaves your title. The difference is listed until *Keep mine*, is not
listed after the next sync with the same name, and is listed again when
Calibre's title changes. *Use Calibre's* takes Calibre's title, and later
syncs update it as they do today; its Undo puts yours back. A book whose
name you never typed follows Calibre as now. In the browser (0.11) at 390
and 1280px: the title is edited before the add and on the sheet, the
Inbox row opens the list and goes once it is empty; axe passes.
- [x] AC-2: Given a title typed and an author not, the sync keeps the title and updates the author as it does today.
- [x] AC-3: Given your title equal to the source's, case aside, no difference is listed.
- [x] AC-4: Given a Calibre book that matches one book by its source name and another by title and author, the exact title and author wins and the run's report names the other.
- [x] AC-5: Given *Use Calibre's* where another live book has that title and author, it is refused with that book's title and changes nothing.
- [x] AC-6: A sync over an unchanged library writes nothing for a book with a typed name and lists nothing under *in*.

## Out of scope

- The fields and the notices (TASK-289, TASK-290).
- Writing your title back into Calibre (D-133's list of columns stands).
- Your own series or universe name (Calibre owns them, D-90).

## Files likely touched

- `src/db/schema.ts`, `drizzle/00NN_*.sql`, `src/db/export-tables.ts`
- `src/db/calibre-sync.ts`, `src/lib/calibre-match.ts`: matching and keeping
- `src/db/writes.ts`: the name writes and their undos
- `test/calibre-sync.test.ts`, `test/calibre-match.test.ts`, `test/own-title.test.ts` (new)
- `.claude/rules/schema.md`, `docs/03-data-model.md`, `docs/DIAGRAMS.md`

## Verification

- Automated: `test/own-title.test.ts`, `test/calibre-sync.test.ts`, `test/calibre-match.test.ts`, `test/export-tables.test.ts`.
- Manual: `npm run test:db:reset` → expected: migrates cleanly.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- TASK-289: the add's `hardcoverTitle` / `hardcoverAuthor` and the sheet's `setBookName`, `useSourceName`, `undoBookName` exist in `src/db/writes.ts`; the routes and the undo-token check are TASK-289's (approved at plan) → docs/tasks/TASK-289-edit-title-author.md § Context
- TASK-289, open question for its plan: a sheet edit seeds no `hardcover` row, so a book Calibre doesn't have yet can't be found by its old name; and `setBookName` seeds the `calibre` author from the Ledger's spelling (spec review R1, non-blocking) (approved at plan) → docs/tasks/TASK-289-edit-title-author.md § Context
- TASK-290: `bookNameDifferences()` exists in `src/db/queries.ts`; *Keep mine* (`hidden = true`) and its undo, and the UI, are TASK-290's (approved at plan) → docs/tasks/TASK-290-source-name-differs-notice.md § Context
- Decision: the 5.56 schema answer, marks on `books` and `book_source_names` rows only for a book with a typed name (approved at plan) → docs/review/decisions.md § D-264

## Plan

Approved by the owner 2026-12-21 ("approve plan with recommendations"): the schema as proposed, and a source row
kept **only for a book with a typed name** (the recommendation asked at the plan gate).

**Steps**
1. Schema, migration `0059` (additive, no down file): `books.title_by_hand`, `books.author_by_hand` (boolean NOT
   NULL default false); `book_source_names(book_id → books ON DELETE CASCADE, source CHECK IN ('hardcover',
   'calibre'), title NOT NULL, author NOT NULL, hidden NOT NULL default false, PK (book_id, source))`. No
   `user_id` (D-91). `CATALOG_TABLES` gains it; `etl/test_views.sql`'s catalog-column list gains the two marks.
2. Matcher (`src/lib/calibre-match.ts`): `LedgerIndex` takes optional source names. Order: Calibre id, exact
   title+author, a source's name (`via: "source"`), then near spellings. When the exact pair wins and a source
   name points at another book, the match says which (`alsoSource`). The calibre.py fixture is unchanged.
3. Sync (`src/db/calibre-sync.ts`): `loadLedger` reads the marks and the source names of live books. A matched
   book keeps a typed title or author; the rest as now. For a marked book the `calibre` row is inserted, or
   updated only when Calibre's name changed (which clears `hidden`); an unchanged library writes nothing. AC-4's
   other book is a `report.notes` line.
4. Writes (`src/db/writes.ts`), each under the book's lock: `setBookName` (author found or made by slug, as an
   add's; empty title refused; a title and author another live book has refused, naming it, D-61; seeds the
   `calibre` row from the name before the edit when the book has a Calibre id and none); `useSourceName`
   (takes the source's title or author, clears that mark, refused on a taken name, AC-5); `undoBookName`
   (refuses once the book moved on or the old name is taken). `HardcoverItem` gains optional
   `hardcoverTitle` / `hardcoverAuthor`: a typed name is created with its marks and a `hardcover` row
   (`createBooks`). Route and UI are TASK-289's.
5. Derived (`src/db/queries.ts`): `bookNameDifferences()`, the marked names on live books that differ from a
   source's, case aside, not hidden. Nothing stored (hard rule 2); TASK-290 reads it.
6. Docs: `.claude/rules/schema.md` § Calibre is the source of truth gains the exception; `docs/03-data-model.md`
   § 4.1's 5.56 row says *Built*; `docs/DIAGRAMS.md` § 1 gains the table and marks.

**Files**: `src/db/schema.ts`, `drizzle/0059_*.sql` + `drizzle/meta/*`, `src/db/export-tables.ts`,
`src/lib/calibre-match.ts`, `src/db/calibre-sync.ts`, `src/db/writes.ts`, `src/db/queries.ts` (not in "Files
likely touched": AC-1's listing and AC-3 need the derived query), `etl/test_views.sql` (not listed: pins the
catalog columns), `test/own-title.test.ts` (new), `test/calibre-match.test.ts`, `.claude/rules/schema.md`,
`docs/03-data-model.md`, `docs/DIAGRAMS.md`.

**Test strategy**: AC-1 (`npm test` half: the add under your title, the sync linking by Hardcover's name, the
difference listed / not after the same name / listed again, *Use Calibre's* and its Undo, later syncs, an untyped
book), AC-2, AC-3, AC-5, AC-6 (rows' `xmin` unchanged, nothing under *in*) → `test/own-title.test.ts`. AC-4 →
`test/calibre-match.test.ts` (the order) and `test/own-title.test.ts` (the note). `test/export-tables.test.ts`
as is. Manual: `npm run test:db:reset` migrates cleanly.

**Risks**: about 13 files, but schema only and no UI, already split 1 of 3: kept whole. *Keep mine*'s write is
TASK-290's: the test sets `hidden` in SQL. TASK-264/265 also change `planRun` (both Ready, unplanned): whichever
lands second rebases.

**Follow-ups**: TASK-289 Context note (the add's two fields and the sheet's writes exist; a `hardcover` row on a
sheet edit isn't seeded); TASK-290 Context note (`bookNameDifferences` exists; *Keep mine* and the UI are
theirs); a decisions row for the schema answer.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS | CI R1 PASS (every area, 10 shards; Vercel pass) | Schema R1 APPROVE (2 MINOR: a lost space; an "Unknown" source author *Use Calibre's* could take) | Spec R1 APPROVE (asked for a test for the empty-author fix) → fixed, ecfb5a8b | Verify R2 PASS | CI R2 PASS | Schema R2 APPROVE | Spec R2 APPROVE | Audit R1 PASS (one non-discriminating matcher test strengthened at close-out)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2 (both PASS)
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 0 (one file outside the list, `test/comics-load.test.ts`, which pins every table)
