---
id: TASK-360
title: 6.70 A refused undo says why
status: Review
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: cb0b652b
---

# TASK-360 — 6.70 A refused undo says why

## Goal

When an Undo can't be done, the message says why, for example that something has changed since.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.70 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Finding: `docs/review/tech-debt.md` § TD-42. Decision: D-281 (5).
- **Today:** `undoTop` in `src/components/Undo.tsx` drops the error. Most undos throw wording that isn't for you (`note undo failed: 500`), so the message of any error must not be shown as it is: only a refusal with a reason meant for you is. `CopyRefused` in `src/components/OwnedToggles.tsx` already works that way for one write.
- A route's reason is the `error` in its 409. Read each one: they were written for a developer as often as for you.
- The toast already has a second line (`detail`).
- Wording: `docs/04-design.md` § 11. Rules: `.claude/rules/ui.md`.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: an undo the route refuses shows *Couldn't undo X* and, under
it, the route's reason; one refused with no reason, or that never reached
the server, shows the first line alone; and no status code or other
internal wording is ever shown.
- [x] AC-2: Given an undo refused with a reason, a screen reader hears both lines once.
- [x] AC-3: Every reason that can be shown is listed in the PR, and each follows `docs/04-design.md` § 11.

## Out of scope

- When an undo is refused: only the words change.
- The message of a write that failed the first time.

## Files likely touched

- `src/components/Undo.tsx`: the second line
- `src/lib/` (new, small): the refusal, and reading its reason
- the undos that already read a reason: `WatchSearch.tsx`, `PersonOtherWork.tsx`, `ParkedTitleRow.tsx`, `WatchWrite.tsx`, `src/lib/franchise-client.ts`, `src/lib/watch-mark.ts`

## Verification

- Automated: new cases for the toast in the undo tests fail on today's code.
- Manual: mark a film watched, change it in a second tab, then Undo in the first → expected: *Couldn't undo* and, under it, why.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

None.

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

Approved in advance by the owner ("approve plan with recommendations", 2026-12-26).

1. New `src/lib/undo-refusal.ts`: `UndoRefused` (its message is the reason) and `undoError(res)`, which answers one for a 409 that has an `error` text, else a plain error.
2. `Undo.tsx`: the failure toast's `detail` is the reason of an `UndoRefused`, else nothing. The toast already sits in one `role="status"` region, so both lines are read once.
3. Every undo that sends a request throws `undoError(res)` when it fails. The refusals that already carry user words (`CopyRefused`, `NameRefused`, `NameGone`) extend `UndoRefused`, and the shelf's own undo uses `undoError`. A releases undo also shows a 404's reason, which that route writes for you. Only the words change: no undo refuses more or less than before.
4. Routes: the refusals written for no reader (lower case, a colon, a quarter code) are rewritten. The approved *Couldn't undo. …* sentences (copy pass, rows 42, 71, 74, 75, 124) stay, and the toast drops their first two words, which its first line has said. Revised after verify.full: `test/copy-pass.test.ts` holds those sentences to the routes.
5. Tests: the toast's three cases and the screen-reader case in `test/undo.test.tsx`; `undoError` on its own; real closures from a few screens; the route sentences.

Files: `src/lib/undo-refusal.ts` (new), `src/components/Undo.tsx`, the components and `src/lib` helpers that hold an undo, the API routes with an undo 409, `src/db/writes.ts` (one message, the listen queue's), tests.

Size: more than 8 files, but one small change repeated, so it is not split.

Test-audit findings: none to close. `E3-title-controls` (`WatchWrite.tsx`) is TASK-355's and `E3-add-retry-noop` (`WatchSearch.tsx`) is TASK-353's. The rest are on functions this task doesn't change.

## Review log

Verify R1 FAIL(copy-pass) → R2 PASS | Spec R1 CHANGES (route sentences untested, OwnedToggles fallback, releases 404, PR list) → R2 APPROVE | Audit R1 PASS | Schema R1 APPROVE | UI PASS (throwaway spec on the test database at 390 and 1280, since ui-verifier can't sign in from a worktree)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 1
