---
id: TASK-297
title: 5.59 Better reasons: catch up, owned and unread, waiting longest, like your favourites
status: Review
depends_on: [TASK-279, TASK-296]
size: M
model: opus
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 8af50f7a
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

- [x] AC-1 (roadmap **Check:**, verbatim):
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
- [x] AC-2: Given a series whose new book is out already and not got, or comes out seven months after the target ends, it isn't in *Catch up*; of two that are, the one out sooner comes first.
- [x] AC-3: Given a book that qualifies for *Owned and unread* and *Waiting longest*, it is listed once, in the earlier group.
- [x] AC-4: Given 5.58's *Short* filter, each new group holds only short books.
- [x] AC-5: The existing groups' rows and order are unchanged for a fixture with nothing in the four new ones (`test/plan-suggestions.test.ts`).
- [x] AC-6: The new groups: the UX floor (`docs/04-design.md` § 10) is met: each an `h3` in the sheet's heading order, its reason line readable on its own, *Put in* named for its book; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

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

- Like your favourites names one favourite on the seed: all ten rows read *Like Light Bringer, #1 in 2026* (a common genre path, ties by title); proposed: at most two books per favourite, the favourites in turn → docs/05-roadmap.md § 5.59b (new; its row in docs/06-tasklist.md § M17 and § Coverage F-65)
- Catch up offered a book not out yet as the next one's catch-up (spec review) → not tracked: done in this PR (plan revision 5)
- Like your favourites at rank 10, the edge of the top ten, was untested (test audit) → not tracked: done in this PR (a test in test/plan-suggestions.test.ts)
- plan_sheet costs about 89 ms on the seed against main's 61 ms (123 ms before the genre lookup was narrowed) → not tracked: reported in PR #521 for the owner to judge
- The development database is behind main's migrations (no `albums`), so `db:views` fails there; the UI walk ran on the test database with the seed instead → not tracked: the owner refreshes development (`npm run db:refresh`) when they choose

## Plan

Approved by the owner with its recommendations, 2026-12-20 (`/implement-task TASK-297`, "approve plan with recommendations").

**Steps**

1. Tests first, failing: the Check's fixture and AC-2–AC-5 in `test/plan-suggestions.test.ts`; Catch up leading *Recommended* in `test/plan-recommended.test.ts`; the four headings in an existing `test/e2e/plan-sheet.spec.ts` flow.
2. `etl/views.sql` `plan_sheet`: four branches of `cand`, and the pick staged so a capped group gives the books past its cap back to the groups below. Its columns don't change, so the `DROP` stays as it is and there is no migration.
3. `src/db/queries.ts`: `SUGGESTION_REASONS` becomes 13, in the order the sheet shows them; its docs.
4. `src/components/PlanSheet.tsx`: `GROUP_NAMES`, `RANKED`, and `groupOrder` with the three new groups following *On deck* wherever it is (the mockup's due-quarter frame).

**Which group takes a book** (one group per book, in this order): catch_up, next_in_series, next_on_shelf, from_author, from_read_author, on_deck, owned_unread, like_favourites (the first 10), coming_out, recently_added, fits_room, genre_change, waiting_longest (the first 10), everything. **Shown** (mockup `plan`, TASK-294): Catch up first; Owned and unread, Waiting longest, Like your favourites after On deck; the rest as today. On the due quarter: *Left from* (unchanged, above the groups), Catch up, On deck, the three, then the rest. As with On deck first on the due quarter today, the order shown and the order that takes a book differ for Waiting longest: it lists what nothing else does.

**Recommendations (approved)**

- R1 Waiting longest: To read books no other group lists, the oldest 10 (every To read book qualifies, so above Coming out it would empty four groups and break AC-5). No `added_at` first, *On your list since before the app*, tied by published year (none last), then title; dated, *On your list since Dec 5, 2026*.
- R2 Like your favourites: To read books sharing an author, or a direct genre path (case aside, `book_genre_levels.direct`), with a read ranked 1–10 in any year (`read_events.year_rank`); the best favourite named (lowest rank, then latest year): *Like Piranesi, #2 in 2025*; the 10 best only, so a common genre can't empty the groups below.
- R3 Catch up: a series' new book with no status and a release dated (text, never cast) after today and before the target's end plus six months; the candidates are its earlier unread books (To read, Unlisted or no status), 2.10c's hold keeping the first; *2 to go* counts the unread books (no status, To read, Unlisted, Parked) before the new one. *Catch up: book 4 is out 4 May · 2 to go*, the year added when it isn't the target's. Soonest release first. Series positions only (subseries out).
- R4 Owned and unread: To read or Unlisted, an `own` copy on paper or audio; *On your shelf in paper*, *Yours as an audiobook*, *On your shelf in paper, and as an audiobook*.
- R5 *Recommended*: Catch up leads, soonest release first; a book that is a catch-up takes that reason there.

**Files**: `etl/views.sql`, `src/db/queries.ts`, `src/components/PlanSheet.tsx`, `test/plan-suggestions.test.ts`, `test/plan-recommended.test.ts`, `test/e2e/plan-sheet.spec.ts`; `test/plan-filters.test.ts` only if a test expected a leftover To read book under *Everything that matches*, which Waiting longest now takes up to 10 of (not in Files likely touched).

**Test strategy**: AC-1 the Check's fixture (vitest); AC-2 two catch-ups and the out-already and seven-months series; AC-3 owned and undated; AC-4 `planSuggestionViews` with the *Short* filter; AC-5 the nine old groups' rows pinned for a fixture with nothing in the new four (`test/plan-suggestions.test.ts`); AC-6 one browser assertion (h3s in order, *Put in* named for its book) plus ui-verifier screenshots at the six `ui.viewports`.

**Cost and dry run**: `EXPLAIN ANALYZE` on the seed in the TEST database against the 77 ms; Like your favourites' first ten rows from the seed in the TEST database (not development: no database outside the rules is touched) go in the PR for the owner to judge.

**Risks**: a filter applies after the caps, so under *Short* Waiting longest shows only the short books of its 10; the rest are under *Everything that matches*.

**Revisions after approval** (the owner's standing approval for this task; each explained in the PR)

1. `test/plan-view.test.tsx` (not in the list): the thirteen headings' order, the due quarter's, and *Recommended*'s are proven in vitest rather than the browser (D-161's budget); the browser keeps one assertion.
2. 5.51's rows beneath a placed one lost a row when an answer landed late, found by the touched spec's run (`plan-sheet.spec.ts:1044`, 2 runs in 4 in w390-light): book 1 placed again draws book 2 at once, so book 2 can be placed before book 1's answer comes, and that answer, read with the render that asked, dropped book 2. `src/components/PlanSheet.tsx` `followOn`: an answer is stale once a newer ask for the same follow is out, and what is placed or beneath another row is read as it is now. Proven in `test/plan-view.test.tsx` (both orders, and book 1's Undo after).
3. Fixtures that assumed a To read book no group lists is *Everything that matches*'s: `test/plan-filters.test.ts` fills Waiting longest with ten older books that no filter matches (`waitingFull`), and its Check's A, owned on paper, is Owned and unread's; `test/e2e/plan-sheet.spec.ts`'s 5.58 filter book is Unlisted.
4. `etl/test_views.sql` (not in the list): its `plan_sheet` rest check had the To read book under *Everything that matches*; that book is Waiting longest's now, so the check's rest book is Unlisted and a second check pins the To read one under Waiting longest.
5. Catch up skips an earlier book that isn't out yet (its own release after today), found by the spec review: with books 1–2 read and books 3 and 4 both coming, book 3 was offered as book 4's catch-up. R3 says the earlier *unread* books; a book not out can't be read. `test/plan-suggestions.test.ts` › *R3: an earlier book that isn't out yet…* (fails on the code before).

## Review log

Verify R1 FAIL(9 plan-filters) → R2 FAIL(tsc) → R3 FAIL(test_views) → R4 PASS → R5 PASS (after revision 5) | Audit R1 PASS | Spec R1 APPROVE (edge case fixed: revision 5) | Schema R1 APPROVE (2 stale comments fixed) | UI R1 PASS (6 viewports, light and dark) | CI R1 green (full e2e, 10 shards) | Claude PR review: no issues

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 5 (3 failed, all fixed)
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 5
