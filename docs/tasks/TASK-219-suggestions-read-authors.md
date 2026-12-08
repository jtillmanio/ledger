---
id: TASK-219
title: 5.38 Suggestions from authors you've read lately (1 of 2) — the window setting and the group
status: Ready
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-219 — 5.38 Suggestions from authors you've read lately (1 of 2) — the window setting and the group

## Goal

When you plan a quarter or a year, the suggestions include the next unread books by authors you've read in the past few years, even if you don't follow them, each saying why: *You've read 3 by Joe Abercrombie · last in 2025*. How many years back counts is your setting.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.38 Suggestions from authors you've read lately (M17; owner intake 2026-12-07, rewritten 2026-12-08). D-220, which **amends D-218**'s two-or-more-or-a-top-ten rule. Depends on 2.10b and 2.10c (done). Feature F-65. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Split, 1 of 2** (`workflow.splitPolicy: split`: a new column and the suggestion function, then the Settings field, the sheet's copy and the frames). This part is the column, the settings API and `plan_suggestions`. TASK-223 draws it, and **its merge ticks 5.38**.
- **Why:** 2.10b's *From authors you're reading* lists only authors followed `reading`, and an author is never followed for you (D-117), so the group is nearly always empty.
- **The group's authors:** not followed `reading`, with a live book read (`book_reads`; a listen counts, D-85) finished in the **past X years**, counting back from `p_today`, the Eastern day the sheet is opened on (D-67). An undated read (precision `none`, NULL `finished_on`) counts in no window. Followed authors stay in group 3 whatever their last read.
- **X is a setting.** Proposed `reading_settings.suggest_author_years smallint NOT NULL DEFAULT 3` (`docs/03-data-model.md` § 4.1, 5.38's row). **Stop and ask at plan time** (a new column, CLAUDE.md): the column, and its range (proposed 1–20). `reading_settings` already has `user_id`; the new column carries none of its own (D-91). It is set through `PATCH /api/settings` (`src/app/api/settings/route.ts`, `src/lib/settings.ts`'s `parseSettingsPatch`, as 5.34's `planOpensWeeks`). `plan_suggestions` already joins `reading_settings` for `words_per_page`, so it can read X there: the function's signature and its returned columns stay as they are (no `DROP FUNCTION`, D-203). Confirm at the plan.
- **Which books:** each author's unread books under 2.10c's series order (`plan_suggestions`' `held` rule: the first unread book of each series or subseries; a standalone book earliest published first), To read or Unlisted (flagged `unlisted`, 1.22), never Parked. The author read most recently first, then by name. **Asked at plan time** (proposed in D-220): books with no status row are listed too, as group 3 lists them; and a book On deck stays under *On deck*, never this group, so the sheet's *On deck* keeps your own picks (D-37).
- **The reason line:** *You've read N by <author> · last in <year>*, N the author's distinct live books read (a reread counts once), the year that of the latest read.
- **Where it goes:** `plan_suggestions` (`etl/views.sql`) gains a group straight after `from_author`, reason `from_read_author`; the groups after it renumber, and `on_deck` keeps its exemption from the series order (the `picked` CTE's `c.grp = 4` becomes 5). `SUGGESTION_REASONS` (`src/db/queries.ts`) gains it in the same position, and so must `GROUP_NAMES` (`src/components/PlanSheet.tsx`, *From authors you’ve read*), which is typed by the reasons and won't compile without it. That one line is the only UI in this part; TASK-223 does the rest.
- **Existing fixtures (found in TASK-219's first plan, 2026-12-08):** several tests in `test/plan-suggestions.test.ts` give one author (`au`) reads and unrelated To read books, so those books would move into the new group: `checkFixture`'s `n-3` and `od`, the genre test's `hor` and `rom`, the subseries test's `ps-1`. Keeping their assertions unchanged means giving those tests' read books another author (fixture only). `etl/test_views.sql`'s pinned `plan_suggestions` row list gains the new group's rows (its `zz-fn-b` author has reads). Check the other suites that call `planSuggestions` too: `test/on-deck-rank.test.ts`, `test/parked.test.ts`, `test/reread-on-deck.test.ts`, `test/releases.test.ts`, `test/capacity.test.ts`, `test/plan-page.test.tsx`.
- Data model: `docs/03-data-model.md` § 3. Views (`plan_suggestions`' row, which this task updates: nine groups), § 4. Proposed additions. `.claude/rules/schema.md` (Parked, Unlisted, reads are a log, a date with its precision).
- Decisions: D-220, D-218, D-108, D-104, D-117, D-189, D-85, D-67, D-203. Hard rule 2.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim. This part proves the `npm test` half, the settings route standing in for Settings' field. TASK-223 proves the browser half): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with X at 3 and today 2026-12-08, unfollowed author A with a
read finished 2025-03-01 (book 1 of series S) and books 2 and 3 of S To
read is listed under *From authors you've read* with book 2, not book 3,
and the reason *You've read 1 by A · last in 2025*; author B, last read
2022-06-01, is not listed, and is once X is 5; author W followed `reading`
is under *From authors you're reading* only; an Unlisted book of A is
tagged; a Parked book is never listed; A's book On deck stays under *On
deck*; no book is listed twice. In the browser (0.11) at 390px the group's
heading and reason line show, Settings saves X, axe passes.
- [ ] AC-2: With X at 3 and today 2026-12-08, an author whose latest read finished 2023-12-08 is listed and one whose latest finished 2023-12-07 is not; an author whose only read has no date is not; an author whose only read is a listen (`format = 'audio'`) is listed.
- [ ] AC-3: Given author A read last on 2026-05-01 and author C read last on 2025-01-01, both with unread books, A's suggestions come before C's in the group, and within A, a standalone published in 2010 comes before one published in 2015. An author with one book read twice reads *You've read 1 by …*, and with a text read and a listen of two books, *You've read 2 by …*.
- [ ] AC-4: An Unlisted unread book of A is listed with `unlisted` set. A's book 2 of S is listed under *Next in a series you're reading* instead, and not under the new group, once S is followed `reading`. Per the plan gate's answer on books with no status row (proposed: listed, as group 3 lists them), a status-less book of A is listed under the new group.
- [ ] AC-5: `reading_settings.suggest_author_years` defaults to 3; `PATCH /api/settings` with a value inside the range the plan gate sets saves it and `plan_suggestions` uses it on the next call; one outside the range answers 400 and saves nothing. `plan_suggestions`' returned columns are unchanged (`etl/test_views.sql`'s column assertion passes untouched).
- [ ] AC-6: `test/plan-suggestions.test.ts`, `test/plan-search.test.ts` and the other suites that call `planSuggestions` pass with their assertions unchanged apart from the new group's position (fixture changes listed in the PR); the *On deck* group is still exempt from the series order (2.10c's Check still holds); `etl/test_views.sql` passes with the new group's rows in its pinned list.

## Out of scope

- The Settings field, the sheet's empty-state line and the mockup frames (TASK-223).
- The started-series backfill (5.38b, TASK-224) and the *Recommended* view (5.38c, TASK-225, TASK-226).
- Following authors automatically (D-117, D-220).
- Changing *Next in a series you're reading*, *Keep going* or the dashboard's *Next* rows.
- A star rating for books (D-3).

## Files likely touched

- `src/db/schema.ts`, `drizzle/<new migration>.sql`, `drizzle/meta/*`: `reading_settings.suggest_author_years`
- `etl/views.sql`: `plan_suggestions` gains the group, and its header comment the rule
- `src/db/queries.ts`: `SUGGESTION_REASONS`, `PlanSuggestion`'s status comment
- `src/lib/settings.ts`, `src/app/api/settings/route.ts`: the setting's parse, bounds and save
- `src/components/PlanSheet.tsx`: `GROUP_NAMES` gains the reason (compile only)
- `test/plan-suggestions.test.ts`: AC-1 to AC-4, AC-6's fixtures
- `etl/test_views.sql`: the pinned row list
- `test/settings.test.tsx` or the settings route's test: AC-5
- `docs/03-data-model.md` § 3. Views: `plan_suggestions`' row

## Verification

- Automated: `test/plan-suggestions.test.ts`; the settings route's test; `etl/test_views.sql`; `npm run test:db:reset` applies the migration and loads `etl/views.sql` cleanly; the other suites that call `planSuggestions`.
- Manual: in `npm run dev`, with an unfollowed author read within the last three years and one To read book → `GET /api/plan/suggestions?target=<the quarter you're in>` lists that book with reason `from_read_author` and the detail *You've read N by <author> · last in <year>*.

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
