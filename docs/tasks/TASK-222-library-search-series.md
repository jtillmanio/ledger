---
id: TASK-222
title: 5.40 The Library search finds a series and a universe
status: Review
depends_on: []
size: S
model: sonnet
autonomy: unattended
ui: true
plan_status: approved
planned_at_commit: d1c09c0d
---

# TASK-222 — 5.40 The Library search finds a series and a universe

## Goal

Typing a series', subseries' or universe's name into the Library's search lists every book of it, in series order, read ones included.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.40 The Library search finds a series and a universe (M17; owner intake 2026-12-07: *Library searches series*). D-218. Depends on 5.24 and 5.23 (done). Feature F-70. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Today:** `listBooks`' `q` (`src/db/queries.ts`) matches `b.title ILIKE` or `a.name ILIKE` only, so *Stormlight* finds nothing. 5.23 taught the plan sheet's search (`planSearch`, same file) the series' and universe's names; this is the same for the Library. The pattern to copy is `planSearch`'s match on `bs.name` and `u.name`.
- **What it matches:** the series' name (`book_series`, already joined as `s`), the subseries' name (`book_subseries`, joined on `b.subseries_id`; add the join) and the universe's name (`book_universes`, already joined as `u`), besides the title and author. 5.24's rule stands: a search lists every status, Unlisted and Parked included, and a chip narrows its matches.
- **Order:** the Library's sort orders the matches, as it orders any search. The default is *Series*, `s.name` then `b.series_position` (`DEFAULT_SORT` in `src/lib/library-sort.ts`, D-110), so a series' books come in position order with no new ordering rule.
- `librarySearch` (Add books' own-catalog match, title and author by word) is a different function and is not changed.
- Data model: `.claude/rules/schema.md` (soft delete). Decisions: D-218, D-110, D-84. Hard rule 4.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
`npm test`: searching *Stormlight* lists every live book of *The
Stormlight Archive*, a Read one included, in position order under the
default sort; *Cosmere* lists the books in that universe; a subseries'
name lists its books; a title and an author match as before; a
soft-deleted book is not listed. In the browser (0.11) at 390 and 1280px:
typing a series' name on `/books/list` lists its books, tapping *Read*
keeps only its read ones, axe passes.
- [x] AC-2: Given a fixture series *Stormlight Archive* with books at positions 1–3 (2 Read, 1 and 3 To read) and one soft-deleted book at position 4, `listBooks` with `q = 'stormlight'` (any case) returns exactly books 1, 2, 3 in that order.
- [x] AC-3: With `q` naming the series and the *Read* status chip on, `listBooks` returns book 2 only. With `sort=title`, the same search returns the three books in title order.
- [x] AC-4: A search matching one book's title and another book's series lists both. A book is never listed twice when its title and its series both match.
- [x] AC-5: `/books/list` with a series' name typed meets the UX floor (`docs/04-design.md` § 10) as the Library already does: axe passes at 390 and 1280px, and nothing on the page resolves to `--danger`.

## Out of scope

- A row for the series itself linking to its page (D-218, not chosen).
- Add books' search (`librarySearch`) and the plan sheet's (`planSearch`, done in 5.23).
- Searching by genre or by shelf name.

## Files likely touched

- `src/db/queries.ts`: `listBooks`' `q` clause and the subseries join
- `test/library-sort.test.ts`, or a new `test/library-search.test.ts`: AC-1's `npm test` half, AC-2 to AC-4
- `test/e2e/book-list-search.spec.ts`: AC-1's browser half, AC-5

## Verification

- Automated: the unit test above; `test/e2e/book-list-search.spec.ts` at w390-light and w1280-light; `test/library-page.test.tsx` and `test/library-sort.test.ts` still pass.
- Manual: in `npm run dev`, type a series' name on `/books/list` → its books are listed in position order; tap *Read* → only its read books stay.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- `listBooks`' `q` doesn't escape LIKE wildcards (a typed `%` or `_` matches anything), where `planSearch` does; left as is, since the Check keeps a title and an author matching "as before" (approved at plan) → not tracked: owner's call at the plan gate (2026-12-08)
- The development database (`.env` `DATABASE_URL`) lacks 5.39's `listed_level` view, so `/books/list` fails on `npm run dev` there and the ui-verifier could not run; refreshing it is `npm run db:views`, which CLAUDE.md has the owner OK first → not tracked: a routine dev-database refresh the owner runs when wanted; CI and the test database are unaffected
- `planSearch`'s doc comment says it doesn't match a subseries' name, which the Library's search now does (D-218); the two differ on purpose → not tracked: no code or behaviour to change

## Plan

Approved by the owner 2026-12-08 (attended, Opus session); implementation runs in a Sonnet session (`model: sonnet`).

**Steps**

1. Write `test/library-search.test.ts` (vitest, the setup of `test/library-sort.test.ts`: `truncateAll`, `requireTestUrl`, `listBooks` imported after `DATABASE_URL` points at the test database) and confirm it fails today for the expected reason: a series, subseries or universe name finds nothing.
2. `src/db/queries.ts`, `listBooks`: add `LEFT JOIN book_subseries ss ON ss.id = b.subseries_id`, and widen the `q` clause to `b.title ILIKE … OR a.name ILIKE … OR s.name ILIKE … OR ss.name ILIKE … OR u.name ILIKE …` (the pattern `planSearch` uses on `bs.name` and `u.name`). Every join is one row per book, so a book matching on two of them is listed once. The order stays `libraryOrder`'s: the default Series sort (`s.name`, `b.series_position`, D-110) gives position order with no new rule. The status, Unlisted and Parked clauses are unchanged (5.24: a search lists every status, a chip narrows it).
3. `test/e2e/book-list-search.spec.ts`: fixture an E2E series under a name the rest of the suite doesn't use (e.g. `E2E Kestrelspire Saga`), with three books at positions 1–3 whose titles don't contain it, one Read and two To read; clean the series row in `clean()` after the books. New tests tagged `@at-w390-light` (the file's `ONCE`), each setting its viewport, at 390 and 1280px: typing the series' name lists its three books in position order; tapping *Read* keeps only the Read one; `expectNoAxeViolations`, `contrastFailures` empty, and nothing in `main` resolves to `--danger` (the check in `test/e2e/author-universe.spec.ts`'s `floor`, with `tokenColour`).

**Files**

- `src/db/queries.ts`: `listBooks`' subseries join and `q` clause
- `test/library-search.test.ts` (new): AC-1's `npm test` half, AC-2 to AC-4
- `test/e2e/book-list-search.spec.ts`: AC-1's browser half, AC-5

No schema change; no screen redrawn (`design/mockups.html` untouched: the list looks the same, it only matches more).

**Test strategy**

- AC-1 (`npm test`), in `test/library-search.test.ts`: *Stormlight* lists every live book of the series, a Read one included, in position order; *Cosmere* lists books of two series in that universe; a subseries' name lists its books; a title and an author still match; a soft-deleted book is not listed.
- AC-1 (browser) and AC-5: the new `book-list-search.spec.ts` tests at 390 and 1280px (`node scripts/test-files.mjs test/e2e/book-list-search.spec.ts`, w390-light and w360-light).
- AC-2: positions 1–3 (2 Read, 1 and 3 To read) and a soft-deleted 4; `q: 'STORMLIGHT'` and `'stormlight'` each return exactly `[1, 2, 3]`.
- AC-3: the series' name with `status: 'read'` returns `[2]`; with `sort: 'title'` the three in title order.
- AC-4: one book matching by title and another by series are both listed; a book whose title and series both match is listed once.
- Still green: `test/library-page.test.tsx`, `test/library-sort.test.ts`, `test/soft-delete.test.ts`, `test/unlisted.test.ts`, `test/parked.test.ts`.

**Risks**

- A short query now matches more (any series or universe name containing it): the intended behaviour. The 500-row cap is unchanged.
- Grep `test/` for `listBooks` callers that pin an exact result for a `q` which would now also hit a series or universe name.

## Review log

Verify R1 PASS (tsc, lint, `test:no-e2e`; `book-list-search.spec.ts` 14 passed at w390-light and w360-light) | Schema R1 APPROVE | Spec R1 APPROVE | Audit R1 CHANGES (the soft-deleted-book test could pass on an empty result) → fixed to an exact list; every AC DISCRIMINATING, the other tests unchanged, so no re-audit | UI R1 NOT RUN (the development database lacks 5.39's `listed_level` view, so `/books/list` fails there; `npm run db:views` needs the owner's OK; the browser half, axe and the `--danger` check ran in the e2e spec at 390 and 1280px on the test database) | CI R1 pending at close-out

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1 (spec, schema), audit 1, UI not run
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
