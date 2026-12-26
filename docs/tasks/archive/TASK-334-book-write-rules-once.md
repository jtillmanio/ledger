---
id: TASK-334
title: 6.49 Each book-write rule is written once
status: Done
depends_on: []
size: S
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-334 — 6.49 Each book-write rule is written once

## Goal

Adding, finishing and parking a book each follow rules that are written in one place, so two copies can't come to disagree. Nothing looks different.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.49 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Findings: `docs/review/tech-debt.md` § TD-04, TD-05, TD-08. Line numbers in the report are at `6225ef53`, and PR #569 has moved some since: find each place by its function's name.
- **The match:** `sameBooks` (a live book) and `removedBooks` (one that *Remove* took off *Coming out*) differ only in their condition. The same text-array builder is written five times: these two, `reorderQuarter` and `setShelfOrder` in `writes.ts`, and `setShelfOrder` in `title-shelf-writes.ts`.
- **A book left at this level:** `deckNext` runs before `followFinish` and judges what it will leave, so both must use one condition. Their lists of levels differ on purpose: `deckNext` never uses universes. PR #569 changed `deckNext`: read it first.
- **Plan rows out:** `saveBookStatusIn` does it for a park, for a first finish and for leaving Read. Only one can run on any write.
- TASK-264 also changes `saveBookStatusIn`: whichever goes second rebases.
- Decisions: D-61 (matching a title and an author), D-69 (plan writes and their locks), D-185, D-218, D-226. Rules: `.claude/rules/schema.md`.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a test fails when `src/db/writes.ts` holds a second copy of the
title-and-author match, of the "a book left at this level" condition or of
the step that takes a book's plan rows out and keeps them for the undo;
the add, follow, On deck, status, reread and Calibre sync tests pass with
their expected values unchanged.
- [x] AC-2: The locks are taken in the order they are today: in `saveBookStatusIn`, the plan's before the listen queue's; the plan says how it was checked.
- [x] AC-3: Given a book on *Coming out* that was removed and one that is live with the same title and author in other letter case, adding that title matches the live one; with only the removed one, it is restored.
- [x] AC-4: Given each of a park, a first finish and a change away from Read, on a book with plan rows, the rows go and the undo puts each back in its place with its date added.

## Out of scope

- TD-16 (the add undos) and TD-15 (old undo tokens): their own batches.
- The books bugs in `docs/review/code-audit.md`.
- Splitting `writes.ts` into modules (the architecture review).

## Files likely touched

- `src/db/writes.ts` — the shared helpers and their uses
- `src/db/title-shelf-writes.ts` — the text array
- `test/write-rules.test.ts` (new) — one copy of each rule
- `test/add-book.test.ts`, `test/status.test.ts` — AC-3 and AC-4, where a case is missing

## Verification

- Automated: `test/write-rules.test.ts` fails on today's `writes.ts`; `npm test`.
- Manual: in `npm run dev`, park a planned book and press *Undo*, then finish a series book and press *Undo* → expected: each is back where it was in the plan.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- None.

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

No plan was written. The owner approved building every card of the review as it stood, without a plan gate (2026-12-25). What was built is in the PR.

## Review log

_Filled by /implement-task. One line per round._

- Verify PASS, 5,622 passed | Schema APPROVE | Spec: one fix asked, a test tied to the date, made
- Audit PASS | CI PASS
- AC-2, how it was checked: by reading `saveBookStatusIn` before and after. The plan's lock is still taken at the same point, inside `inPlan`, before `followFinish` and before the listen queue's. No test would notice the order changing (test audit).
- Merged as 7dbcb32d (PR #581). Accepted by the owner, 2026-12-26.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
