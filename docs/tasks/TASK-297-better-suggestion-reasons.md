---
id: TASK-297
title: 5.59 Better reasons: catch up, owned and unread, waiting longest, like your favourites
status: Ready
depends_on: [TASK-279, TASK-296]
size: M
model: opus
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-297 — 5.59 Better reasons: catch up, owned and unread, waiting longest, like your favourites

## Goal

The planning sheet suggests books to catch up on before a sequel, ones you own and haven't read, ones that have waited longest, and ones like your favourites.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.59 Better reasons: catch up, owned and unread, waiting longest, like your favourites (M17; owner intake 2026-12-18). Feature F-65. D-253. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Kept as one task: each group is a branch of one SQL function and a heading on a sheet that already draws groups, as 5.38 was.
- **Where:** `plan_suggestions` (`etl/views.sql`: `cand`, `picked`, `rec_source`), `SUGGESTION_REASONS` in `src/db/queries.ts`, `GROUP_NAMES` and `groupOrder` in `src/components/PlanSheet.tsx`. *Catch up* is first; *On deck* first on the due quarter (5.34) and *Left from* (5.35) keep their rule: ask at plan time which leads when both apply.
- **Catch up** reads `releases` as *Coming out* does: text compared, never cast. The new book is one with no status, which is what Coming out lists. *2 to go* counts the unread books before it. It is exempt from nothing: 2.10c's hold picks its next book.
- **Like your favourites** reads `read_events.year_rank` up to 10 (D-101, D-122) and a book's narrowest direct genres (`book_genre_levels`). A common genre would flood it: the plan's dry run on the development database shows the first ten rows and the owner judges them.
- **Waiting longest** reads `books.added_at` (D-104), NULL for every book loaded at the cutover. Ask at plan time how those tie (proposed: by published year).
- In *Recommended*, *Catch up* needs a date to rank by beside the others' *last touched* (proposed: it leads the list). The other three stay headings below, as *Fits the room left* does.
- `plan_suggestions` is a function: changed columns need its `DROP FUNCTION` (the file's note, D-203). Keep its cost near today's (about 26 ms at 1.4k books, by the `held` note in `etl/views.sql`) and say the new figure in the PR.
- The browser suite is near its ceiling (D-161, 6 min a shard): prove in vitest what vitest can, keep new specs to what needs a browser, and read CI's `e2e-budget` summary.
- Decisions: D-253, D-37, D-101, D-104, D-108, D-220, D-249. Rules: `.claude/rules/schema.md`, `.claude/rules/ui.md`. Design: `design/mockups.html` § `plan` (TASK-294). Hard rules 2 and 6.
- *From TASK-295 (5.58, PR #518):* `plan_suggestions` is now a wrapper: the groups are `plan_sheet`'s (`etl/views.sql`), so a new group is a branch of its `cand`, before group 10, *everything*, which must stay last. The filters apply to every group with no more work (AC-4). It takes 77 ms at 4,400 books, the seed's size, in the test database (328 ms before), so compare with that and not the 26 ms at 1.4k.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`, target 2027-Q1: series S with book 1 read, 2 and 3 To read and
book 4 on Coming out for 2027-05-04 suggests book 2 under *Catch up*, with
*2 to go*, and not book 3; with book 4 undated it isn't in that group. A
To read book owned on paper that no earlier group lists is under *Owned
and unread*; one only in Calibre isn't; a wanted copy doesn't count.
*Waiting longest* lists a book with no added date before one added
2026-12-05. With a Horror book ranked 2nd in 2025, an unread Horror book
is under *Like your favourites* naming it, and with it ranked 11th it
isn't. No book is listed twice, and none of the four lists a Read, DNF or
Parked book.
- [ ] AC-2: Given a series whose new book is out already and not got, or comes out seven months after the target ends, it isn't in *Catch up*; of two that are, the one out sooner comes first.
- [ ] AC-3: Given a book that qualifies for *Owned and unread* and *Waiting longest*, it is listed once, in the earlier group.
- [ ] AC-4: Given 5.58's *Short* filter, each new group holds only short books.
- [ ] AC-5: The existing groups' rows and order are unchanged for a fixture with nothing in the four new ones (`test/plan-suggestions.test.ts`).
- [ ] AC-6: The new groups: the UX floor (`docs/04-design.md` § 10) is met: each an `h3` in the sheet's heading order, its reason line readable on its own, *Put in* named for its book; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- Mood, or learning from the whole history (L-14).
- A setting to turn a group off.
- The dashboard's *Next in* and *Or keep going*.

## Files likely touched

- `etl/views.sql`: `plan_suggestions`
- `src/db/queries.ts`: the reasons
- `src/components/PlanSheet.tsx`: names and order
- `test/plan-suggestions.test.ts`, `test/plan-recommended.test.ts`, `test/e2e/plan-sheet.spec.ts`

## Verification

- Automated: `test/plan-suggestions.test.ts`, `test/plan-recommended.test.ts`, `test/view-plans.test.ts`; one browser assertion added to an existing `test/e2e/plan-sheet.spec.ts` flow.
- Manual: in `npm run dev`, *Plan this quarter…* → *By reason* → expected: the new headings with books whose reasons hold up.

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
