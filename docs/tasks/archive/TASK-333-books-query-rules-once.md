---
id: TASK-333
title: 6.48 Each books query rule is written once
status: Done
depends_on: []
size: S
model: sonnet
autonomy: unattended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-333 — 6.48 Each books query rule is written once

## Goal

Which read is a book's latest, how its words are counted and which formats you own are each decided in one place, so changing a rule changes it on every screen. Nothing looks different.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.48 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Findings: `docs/review/tech-debt.md` § TD-01, TD-02, TD-06. Line numbers in the report are at `6225ef53`, and PR #569 has moved some since: find each place by its function's name.
- **Latest read, 8 copies:** `listBooks`, `booksUpNext`, `booksListenNext`, `booksDone`, `bookFacts`, `seriesPage`, `authorPage`, `universePage`. Three select only the start; selecting all four columns everywhere is fine.
- **Words, 4 copies beside `bookWords()`:** `quarterLookBack`, `parkedBooks`, `planBook`, `booksInHand`. The "is it an estimate" test is in `parkedBooks`, `planBook`, `planSearch` and `seriesToFinish`; the first two turn SQL's NULL into false in TypeScript.
- **Formats you own, 2 copies beside `ownedAs()`:** `bookFacts` and `libraryMatches`. `listBooks` builds its list from the join its filter uses: leave it.
- The pattern to copy is `bookWords()` in the same file: a small function that returns a `sql` fragment.
- Decisions: D-94 and D-115 (the 50-page floor, and that a stored estimate is trusted whatever the page count), D-132 and D-249 (what counts as owned). Rules: `.claude/rules/schema.md`; hard rules 2 and 4.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a test fails when `src/db/queries.ts` holds a second copy of
the latest-read join, of the words-per-page rule or of the owned-formats
list (the Library list's own, which its filter shares, aside); every books
test that was there passes with its expected values unchanged.
- [x] AC-2: Given a book with 49 pages and no word count, `parkedBooks`, `planBook` and `booksInHand` answer no words for it, and with 50 pages they answer 50 times your words per page.
- [x] AC-3: Given a book with no word count and no pages, `parkedBooks` and `planBook` answer `estimated: false`, not null.
- [x] AC-4: `test/query-budget.test.ts` and `test/view-plans.test.ts` pass with no limit raised.

## Out of scope

- The same words rule in `etl/views.sql`: the `etl` session of the tech debt review looks at it.
- Splitting `queries.ts` into modules (the architecture review).
- Any change to what a rule says.

## Files likely touched

- `src/db/queries.ts` — the fragments and their uses
- `test/query-fragments.test.ts` (new) — one copy of each rule
- `test/parked.test.ts` or `test/queries.test.ts` — AC-2 and AC-3, where a case is missing

## Verification

- Automated: `test/query-fragments.test.ts` fails on today's `queries.ts`; `npm test`.
- Manual: open a Read book's sheet, Parked and the plan sheet in `npm run dev` → expected: the same dates, words and formats as before.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- None.

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

No plan was written. The owner approved building every card of the review as it stood, without a plan gate (2026-12-25). What was built is in the PR.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 FAIL (`query-budget`: it counted SQL fragments as queries; the counter was fixed, no limit raised) | R2 PASS, 5,615 passed | Spec APPROVE, schema APPROVE
- Audit PASS (read, not run) | CI PASS
- Merged as 87871b95 (PR #580). Accepted by the owner, 2026-12-26.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
