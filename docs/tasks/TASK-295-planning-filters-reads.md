---
id: TASK-295
title: 5.58 Filter the planning sheet by genre, tag, length and what you own (2 of 3) — the filtered reads and their counts
status: Review
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: ba24353b
---

# TASK-295 — 5.58 Filter the planning sheet by genre, tag, length and what you own (2 of 3) — the filtered reads and their counts

## Goal

Suggestions, search and the rest of your list can be asked for by genre, tag, length, what you own, and standalone or series.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.58 Filter the planning sheet by genre, tag, length and what you own (M17; owner intake 2026-12-18). Feature F-65. D-253. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 3** (`workflow.splitPolicy: split`). TASK-294 drew it; TASK-296 builds the controls and ticks 5.58.
- **Reads today:** `planSuggestionViews` and `planSearch` (`src/db/queries.ts`). The filters narrow both, and `planNext`, before *five, then More* cuts a group. One filter shape is parsed in one place and refused with a 400 when malformed.
- **Where each comes from:** genre through `book_genre_levels` at any level (`Fantasy` finds `Fantasy.Epic Fantasy`, D-98), tag from `books.subjects`, length from the words the sheet counts (`plan_book_words`' rule, estimates included), owned from `owned_copies` and `calibre_id`, series from `books.series_id`.
- 5.53 (TASK-279) is not waited for: read what you own from `owned_copies` as it is, or from `own` copies if TASK-279 has landed.
- ***Everything that matches*:** To read and Unlisted books the groups don't list, not planned in the target, under 2.10c's `held` rule, 20 at a time. `held` lives inside `plan_suggestions`: the plan says how both share it rather than copy it.
- **Counts:** each choice's count is what would be left with the other filters as they are. Many tags have one book, so ask at plan time how the list of tags is kept short (proposed: the 30 with most To read books, the rest by typing).
- **Length bands** are constants in one module the recipe (5.60) and the draft (5.61) share.
- `plan_suggestions` is a function: changed columns need its `DROP FUNCTION` (the file's note, D-203). Keep its cost near today's (about 26 ms at 1.4k books, by the `held` note in `etl/views.sql`) and say the new figure in the PR.
- Decisions: D-253, D-98, D-104, D-149, D-189, D-220. Rules: `.claude/rules/schema.md`. Hard rules 2 and 4.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the `npm test` half):
(proposed; the owner agrees it by merging or edits it first)
`npm test`, with To read books A (`Fantasy.Epic Fantasy`, 60k words, owned
on paper, standalone), B (`Horror`, 200k, book 1 of a series) and C
(`Fantasy`, 200k, tag *heist*): *Genre: Fantasy* leaves A and C in the
suggestions and the matches; adding *Short* leaves A; *Tag: heist* leaves
C; *Own it: Paper* leaves A; *In a series* leaves B, and not its unread
book 2. Each choice's count equals the books it leaves. A book of unknown
length is in no length. In the browser (0.11) at 390 and 1280px: choosing
a genre with nothing typed lists *Everything that matches*, clearing it
brings the groups back, placing a filtered book writes one `reading_plan`
row with Undo; axe passes.
- [x] AC-2: Given no filter, the suggestions, *Recommended* and the search answer exactly what they do today (`test/plan-suggestions.test.ts`, `test/plan-recommended.test.ts` and `test/plan-search.test.ts` pass unchanged).
- [x] AC-3: Given two filters, a book must meet both; given a genre in another case, the same books.
- [x] AC-4: Given book 1 of a series On deck, *Everything that matches* can list book 2, as the groups can (5.51).
- [x] AC-5: Given 45 matching books, three pages list 20, 20 and 5 with no repeat.
- [x] AC-6: Given an unknown filter or a length that isn't one of the three, the route answers 400.

## Out of scope

- The controls (TASK-296).
- Filtering the Library by tag or length.
- A saved filter (L-13's question).

## Files likely touched

- `etl/views.sql`: what the two reads share
- `src/db/queries.ts`: the reads, the rest of the list, the counts
- `src/lib/plan-filters.ts` (new): the shape, its parser and the length bands
- `src/app/api/plan/suggestions/route.ts`, `src/app/api/plan/search/route.ts`
- `test/plan-filters.test.ts` (new)

## Verification

- Automated: `test/plan-filters.test.ts`, and the three suites above unchanged.
- Manual: none beyond the tests: no control yet.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- TASK-296: the shape the routes take and answer, and the panel's *148 To read books* line, which counts Unlisted books too now → docs/tasks/TASK-296-planning-filters-controls.md § Context (approved at plan)
- TASK-297: a new group is a branch of `plan_sheet`, not of the `plan_suggestions` wrapper → docs/tasks/TASK-297-better-suggestion-reasons.md § Context (approved at plan)
- TASK-300: the draft's pool is one `plan_sheet` call → docs/tasks/TASK-300-quarter-draft-and-batch-placing.md § Context (approved at plan)
- `plan_sheet` beside `plan_suggestions` in the views table → docs/03-data-model.md § 3. Views (approved at plan)
- Decision: what a filter's count counts, one choice a filter, and how the tag list is kept short → docs/review/decisions.md § D-259 (approved at plan)
- Schema review: two case spellings of an accented genre might count a book twice → not tracked: it doesn't (`book_genre_levels` folds them), and a test shows it

## Plan

_Approved by the owner, 2026-12-20 ("approve with recommendations"): both questions take the recommendation._

**Answered at the gate**

1. A choice's count is every book the sheet would list with it, To read and Unlisted alike (the seed: 1,077 and 3,180), so the number matches what is shown. The roadmap's body says *To read books*; its Check says *equals the books it leaves*, and the Check wins.
2. The tag list is the 30 tags with the most books under the other filters, the rest by typing.

**Steps**

1. `test/plan-filters.test.ts`, failing.
2. `src/lib/plan-filters.ts`: five filters, one choice each, the length limits (*Short* under 80k, *Medium* 80k to 150k, *Long* over 150k), one parser; an unknown, repeated or blank filter is a 400.
3. `etl/views.sql`: `plan_suggestions`' body moves to `plan_sheet(…, p_rest)`, which can also list everything else, so both share one `held`. `plan_suggestions` is a wrapper with the same arguments and columns.
4. `src/db/queries.ts`: the groups, *Recommended*, `planNext` and `planSearch` take the filters; *Everything that matches* in the Library's series order, 20 at a time, each page after the last book shown; the counts.
5. The routes: suggestions and search take the filters; a new `GET /api/plan/filters` answers the counts.
6. Time the call before and after on 4,400 made-up books in the test database; the figures go in the PR.

**Files**: `etl/views.sql`, `src/db/queries.ts`, `src/lib/plan-filters.ts` (new), `src/app/api/plan/suggestions/route.ts`, `src/app/api/plan/search/route.ts`, `test/plan-filters.test.ts` (new); not in *Files likely touched*: `src/app/api/plan/filters/route.ts` (new, the counts), `etl/test_views.sql` (pins `plan_sheet`).

**Test strategy**: AC-1 and AC-3 to AC-6 in `test/plan-filters.test.ts`, one `describe` each; AC-2 the three existing suites, unchanged.

**Risks**: typed search still finds book 2 of an unread series, as today (2.10c); only the suggestions and *Everything that matches* hold it back.

**Size**: 8 files, no schema, no screen. No split.

## Review log

_Filled by /implement-task. One line per round._

Verify R1 PASS | CI R1 PASS (every area) | Spec R1 APPROVE (2 optional notes: the paging comment, a search test) | Schema R1 APPROVE (3 minor: one disproved by a test, two said in comments) | Verify R2 PASS | Audit R1 PASS (41 of 43 fail on the old code, the other two by design; one title corrected) | UI n/a (no screen) | Follow-ups check R1 CHANGES (two sentences in the notes to TASK-296 and TASK-300) → fixed in its words | Verify R3 PASS | Reviewers not re-run: the fixes are comments, tests and notes

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0 (the held rule is worked out once a series, for speed, inside step 3's file)
