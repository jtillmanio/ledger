---
id: TASK-288
title: 5.56 Your own title or author on a Hardcover book (1 of 3) — a name that is yours, and the sync that respects it
status: Draft
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the `npm test` half):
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
- [ ] AC-2: Given a title typed and an author not, the sync keeps the title and updates the author as it does today.
- [ ] AC-3: Given your title equal to the source's, case aside, no difference is listed.
- [ ] AC-4: Given a Calibre book that matches one book by its source name and another by title and author, the exact title and author wins and the run's report names the other.
- [ ] AC-5: Given *Use Calibre's* where another live book has that title and author, it is refused with that book's title and changes nothing.
- [ ] AC-6: A sync over an unchanged library writes nothing for a book with a typed name and lists nothing under *in*.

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
