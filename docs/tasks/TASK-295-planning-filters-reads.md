---
id: TASK-295
title: 5.58 Filter the planning sheet by genre, tag, length and what you own (2 of 3) — the filtered reads and their counts
status: Draft
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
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
- [ ] AC-2: Given no filter, the suggestions, *Recommended* and the search answer exactly what they do today (`test/plan-suggestions.test.ts`, `test/plan-recommended.test.ts` and `test/plan-search.test.ts` pass unchanged).
- [ ] AC-3: Given two filters, a book must meet both; given a genre in another case, the same books.
- [ ] AC-4: Given book 1 of a series On deck, *Everything that matches* can list book 2, as the groups can (5.51).
- [ ] AC-5: Given 45 matching books, three pages list 20, 20 and 5 with no repeat.
- [ ] AC-6: Given an unknown filter or a length that isn't one of the three, the route answers 400.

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
