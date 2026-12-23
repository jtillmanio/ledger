---
id: TASK-324
title: 5.57b A year alone, and an edition's own date (1 of 2) — the year's own group
status: Review
depends_on: [TASK-293]
size: S
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 440a5b22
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the year alone, TASK-325 the edition):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a book dated 2027-01-01 by Hardcover is listed under *2027*, after
every month of 2027, and not under *Out now* on 2027-02-01; the same date
typed is under *January 2027*; a book added by an ISBN whose edition is dated
2027-05-04, its book 2026-11-03, keeps 2027-05-04 with no move after a check.
- [x] AC-2: Given a book dated 2027-12-31 by Hardcover, it is under *2027* too, and on 2028-01-01 both it and one dated 2027-01-01 are under *Out now*.
- [x] AC-3: Given books in December 2027, in 2027 alone and in January 2028, the groups run *December 2027*, *2027*, *January 2028*.
- [x] AC-4: Given *Sort* on anything but *Release date*, the page is one list with no headings, as today.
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

- The Collection's date, *Finish this series*' *not out* and `plan_suggestions`' *Coming out* and *Catch up* still read a year alone as 1 January or 31 December (approved at plan) → docs/05-roadmap.md § 5.57c
- `.claude/rules/schema.md` says a year alone is "derived when shown", and not that it has its own group or when it is out (approved at plan) → .claude/rules/schema.md § A release date says where it came from

## Plan

_Approved by the owner in the /implement-task command (2026-12-23: "approve plan with recommendations")._

**Steps**

1. `src/lib/release-date.ts`: `YEAR_ALONE`, the rule's pattern as text, is its one description: `isYearAlone(date, source)` and the query's `~` both read it. `isReleased(date, source, day)`: a year alone is out once its year is over (2028-01-01 for *2027*), any other date from its own day. `releaseWords` says *Out since* by it.
2. `src/db/queries.ts`, `wantedReleases`: `grp` is the year for a year alone until that year is over, then `out`. The page's own order sorts a year alone as the end of its year: after 31 December, before the next 1 January. The dashboard's line counts these groups, so it follows.
3. `src/app/books/releases/page.tsx`: the heading for a year group is the year; the comments say so. No new markup.
4. `design/mockups.html` § `releases`: a *2027* group on the three populated frames, the *Order* and 5.57 notes, a 5.57b note; `design/mockups-index.md`'s row.

**Files**: the four above; `test/releases.test.ts`, `test/release-date.test.ts`; `test/e2e/releases.spec.ts` (not in "Files likely touched": the 5.57 floor test gains a year-alone book, no new test). At close-out: `.claude/rules/schema.md`, `docs/05-roadmap.md`, `docs/06-tasklist.md` (the follow-ups).

**Which other readers follow the rule now**: the Coming out page, the dashboard's line and the add's words. The Collection's date, *Finish this series*' *not out* and `plan_suggestions` don't: 5.57c. *Use Hardcover's date* keeps its own staleness rule, which `test/release-check.test.ts` pins (*2026* isn't offered over a typed February 2027).

**Test strategy**

- AC-1: `test/releases.test.ts`, "AC-1: a year alone is under its year, after its months…" (the edition half is TASK-325's).
- AC-2: the same file, "AC-2: 31 December is the year alone too…".
- AC-3: the same file, "AC-3: December 2027, 2027, January 2028" on the query and on the page.
- AC-4: the same file, "AC-4: any other sort is one list…".
- AC-5: `test/releases.test.ts` (an `h2` with its count) and `test/e2e/releases.spec.ts`, the 5.57 floor test, at every width; ui-verifier's screenshots.
- One rule: `test/releases.test.ts`, "the query and release-date.ts agree…"; `test/release-date.test.ts` has the pure rule.

**Risks**: the order is a text comparison (`2027-12-32`), as every date here already is. A typed or undated row must not change.

**Size check**: 4 source files, no schema change.

## Review log

Verify R1 FAIL (3 mockup index tests) → fixed | Verify R2 not completed (machine loaded; owner sent the suites to CI) | Audit R1 PASS | Spec R1 APPROVE | Schema R1 APPROVE | CI R1 PASS (tests, 10/10 e2e) | UI not run (no .env in the worktree; a deny rule blocked copying it)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2 (neither complete locally)
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
