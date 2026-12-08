---
id: TASK-219
title: 5.38 Suggestions from authors you've read
status: Draft
depends_on: []
size: M
model: opus
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-219 — 5.38 Suggestions from authors you've read

## Goal

When you plan a quarter or a year, the sheet suggests the next unread books by authors you've already read a lot of, or loved, even if you don't follow them. Each suggestion says why: *You've read 3 by Joe Abercrombie*.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.38 Suggestions from authors you've read (M17; owner intake 2026-12-07). D-218, which **amends D-108** for this group only. Depends on 2.10b, 2.10c and 3.4b (all done). Feature F-65. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Why:** 2.10b's *From authors you're reading* lists only authors followed `reading`. An author is never followed for you (D-117), so the group is nearly always empty.
- **The group's authors:** those not followed `reading` with **two or more live books read** (`book_reads`, distinct books, so a reread counts once and a listen counts, D-85), **or one read in a year's top ten** (`read_events.year_rank` ≤ 10, 3.4b, D-101; books have no star rating, D-3).
- **Which books:** each author's unread books under 2.10c's series order (`plan_suggestions`' `held` rule: the first unread book of each series or subseries; a standalone book earliest published first), To read or Unlisted (tagged, 1.22), never Parked. Authors with more books read come first, then the one read most recently. A book shows in its first group only (2.10b's rule), so an author's book that is next in a followed series stays under *Next in a series you're reading*.
- **The reason line:** *You've read N by <author>* when N ≥ 2, else *<title> was in your <year> top ten*, naming the ranked read (its best rank, then the latest year, when there are several).
- **Where it goes:** `plan_suggestions` (`etl/views.sql`) stays one function and gains a group straight after `from_author`, reason `from_read_author`. The groups after it renumber. `on_deck` keeps its exemption from the series-order rule (2.10c), so check the exemption follows the renumbering. `SUGGESTION_REASONS` (`src/db/queries.ts`) and `GROUP_NAMES` (`src/components/PlanSheet.tsx`) gain it in the same position. The sheet's empty-state line (*Suggestions come from what you follow as Reading, …*) names authors you've read too. 5.34's reminder still puts *On deck* first (`groupOrder`).
- **Migrations vs a lagging production:** this only replaces a function body in `etl/views.sql` (`CREATE OR REPLACE`, same signature and columns), so no migration. Confirm the returned columns don't change; if they had to, the function needs `DROP FUNCTION … CASCADE` first (D-203's note).
- Design: `design/mockups.html` § `plan` (the planning sheet's frames, 2.10b) gains the group with a reason line, at phone, tablet and desktop. `design/mockups-index.md` row `plan` notes it.
- UX floor: `docs/04-design.md` § 10. The UX floor. Data model: `docs/03-data-model.md` § 3. Views. `.claude/rules/schema.md` (Parked, Unlisted, reads are a log, ranks belong to a read).
- Decisions: D-218, D-108, D-104, D-117, D-189, D-101, D-85, D-3. Hard rules 2 and 6.
- *From TASK-219's plan gate (5.38, docs/5.38-recommended-intake), 2026-12-08:* the owner widened 5.38 into a *Recommended* list (D-220). The roadmap entry 5.38 is rewritten (authors read in the past X years, X a setting) and split into 5.38, 5.38b (started series follow themselves, once) and 5.38c (*Recommended* or *By reason*). This file's Goal, Context and acceptance criteria follow the old **Check:**, so it is back to Draft: regenerate it with `/new-task 5.38` (and 5.38b, 5.38c) before it is planned. No code was written.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
`npm test`: author X with two books read (book 1 of series S and a
standalone) and books 2 and 3 of S To read is listed under *From authors
you've read* with book 2, not book 3, and the reason *You've read 2 by X*;
author Y with one read, ranked 4th in 2025, and one To read book is listed;
author Z with one unranked read is not; author W followed `reading` is
under *From authors you're reading* only; a Parked book is never listed and
no book is listed twice. In the browser (0.11) at 390px the group's heading
and reason line show; axe passes.
- [ ] AC-2: Author Y's book carries the reason *<Y's ranked title> was in your 2025 top ten*. An author with one book read twice (a reread) and nothing ranked is not listed. An author with one book read as text and another listened to is listed, with *You've read 2 by …*.
- [ ] AC-3: Given X with three books read and Y with two, both with unread books, X's suggestions come before Y's in the group. With two authors at the same count, the one with the later finish comes first.
- [ ] AC-4: An Unlisted unread book of X is listed with `unlisted` set (the sheet's *Unlisted* tag). X's book 2 is listed under *Next in a series you're reading* instead once series S is followed `reading`, and not under the new group.
- [ ] AC-5: `test/plan-suggestions.test.ts` and `test/plan-search.test.ts` pass unchanged apart from the new group's position; the *On deck* group is still exempt from series order (2.10c's Check still holds). `design/mockups.html` § `plan` draws the group and `design/mockups-index.md` notes it (task 5.38, D-218).
- [ ] AC-6: The planning sheet meets the UX floor (`docs/04-design.md` § 10) for the new group: its heading is a heading at the same level as the others; each row's *Put in Q2* is a real button named for its book, ≥ 44px on a phone; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- Following authors automatically (D-117 keeps them manual; D-218 ruled it out).
- Changing *Next in a series you're reading*, *Keep going* or the dashboard's *Next* rows, which still read follows only (D-108).
- The series review (5.37) and On deck at a finish (5.36).
- A star rating for books (D-3).

## Files likely touched

- `etl/views.sql`: `plan_suggestions` gains the group, and its header comment the rule
- `src/db/queries.ts`: `SUGGESTION_REASONS`
- `src/components/PlanSheet.tsx`: `GROUP_NAMES`, the empty-state line
- `design/mockups.html`, `design/mockups-index.md`: the group in the `plan` sheet's frames
- `test/plan-suggestions.test.ts`: AC-1's `npm test` half, AC-2 to AC-5
- `test/e2e/plan-sheet.spec.ts`: AC-1's browser half, AC-6

## Verification

- Automated: `test/plan-suggestions.test.ts`; `test/e2e/plan-sheet.spec.ts` at w390-light (plus `@floor` for axe and contrast); `npm run test:db:reset` loads `etl/views.sql` cleanly.
- Manual: in `npm run dev` with an unfollowed author of whom two books are read and one To read → *Plan this quarter…* lists that book under *From authors you've read*, reading *You've read 2 by <author>*.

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
