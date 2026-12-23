---
id: TASK-324
title: 5.57b A year alone, and an edition's own date (1 of 2) — the year's own group
status: Ready
depends_on: [TASK-293]
size: S
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-324 — 5.57b A year alone, and an edition's own date (1 of 2) — the year's own group

## Goal

A book Hardcover knows only the year of sits under that year on Coming out, not under January or December, and isn't called out before the year is over.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.57b (M17; from TASK-293, PR #536). Feature F-37. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 2** (`workflow.splitPolicy: split`: the second half may need a schema change, this one doesn't). TASK-325 is the edition's date and ticks 5.57b.
- **The groups** come from `grp` in `wantedReleases` (`src/db/queries.ts`), and the page (`src/app/books/releases/page.tsx`) cuts the rows into groups in the order they come, so the order has to change with the group: a year alone comes after that year's December and before the next January.
- **The rule for a year alone** is `yearAlone` in `src/lib/release-date.ts`: `source = 'hardcover'` and a 1 January or 31 December. The query needs the same rule in SQL; keep one description of it and a test that holds them together.
- **When it is out:** the day the year is over (proposed: 2028-01-01 for *2027*). A typed date is never a year alone.
- **Other readers of `release_date`:** the Collection's date (`collection`), 5.63's *not out* rule (`seriesToFinish`) and `plan_suggestions`' *Coming out* and *Catch up* reasons, which would say *Out 1 Jan*. The plan says which follow this rule now; the rest are follow-ups.
- Decisions: D-252, D-35. Rules: `.claude/rules/schema.md` (*A release date says where it came from*), `.claude/rules/ui.md`. Design: `design/mockups.html` § `releases`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the year alone, TASK-325 the edition):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a book dated 2027-01-01 by Hardcover is listed under *2027*, after
every month of 2027, and not under *Out now* on 2027-02-01; the same date
typed is under *January 2027*; a book added by an ISBN whose edition is dated
2027-05-04, its book 2026-11-03, keeps 2027-05-04 with no move after a check.
- [ ] AC-2: Given a book dated 2027-12-31 by Hardcover, it is under *2027* too, and on 2028-01-01 both it and one dated 2027-01-01 are under *Out now*.
- [ ] AC-3: Given books in December 2027, in 2027 alone and in January 2028, the groups run *December 2027*, *2027*, *January 2028*.
- [ ] AC-4: Given *Sort* on anything but *Release date*, the page is one list with no headings, as today.
- [ ] AC-5: The page meets the UX floor (`docs/04-design.md` § 10): the year is a real heading with its count, nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- An edition's own date (TASK-325).
- Changing the stored date: it stays as Hardcover gave it (D-252).

## Files likely touched

- `src/db/queries.ts`: `wantedReleases`
- `src/app/books/releases/page.tsx`
- `src/lib/release-date.ts`
- `design/mockups.html` § `releases`
- `test/releases.test.ts`, `test/release-date.test.ts`

## Verification

- Automated: `test/releases.test.ts` (the groups and their order on the Check's days), `test/release-date.test.ts` (the rule in SQL and in TypeScript agree).
- Manual: in `npm run dev`, open Coming out with a book Hardcover dates by year → expected: it is under the year's own heading.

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
