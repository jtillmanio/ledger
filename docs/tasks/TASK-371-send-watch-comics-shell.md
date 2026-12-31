---
id: TASK-371
title: 6.78 The browser sends a write one way (2 of 4) — watch, comics and the shell
status: Ready
depends_on: [TASK-370]
size: M
model: sonnet
autonomy: attended
ui: false
lane: send
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-371 — 6.78 The browser sends a write one way (2 of 4) — watch, comics and the shell

## Goal

Watch, comics, capture and settings send their writes the one way.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.78 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-7. Decision: D-282.
- **Split, 2 of 4.** TASK-370 wrote `send` and the test's named list.
- `send`'s rules are TASK-370's: a refusal comes back with its status and reason; a dropped connection or a 5xx throws. **Today's callers don't all treat a 5xx that way**, so check each one's message for a 400, a 409, a 500 and a dropped connection before and after.
- Each component keeps its own toast, undo and refresh. No wording changes.
- `src/lib/mark.ts` sends every comics mark, the most used write there. Its Undo puts back the exact earlier date (`prior`), so read that part twice.
- `useSettingsSave.ts` needs `keepalive`, so that a save still finishes as the page closes.
- Over eight files because each has its own copy; each edit is a few lines.
- *From PR #738 (TASK-370, 6.78):* `MusicSearch.tsx` builds its own writes and was in none of the three later parts. Take it here, with `WatchSearch.tsx`, which has the same shape: `test/send.test.ts` lists it under this task.
- *From PR #738 (TASK-370, 6.78):* what `send` (`src/lib/send.ts`) gives you, and its traps:
  - `send<T>(url, method, body, { signal, keepalive })` answers `{ ok: true, body }`, or `{ ok: false, status, error, body }`, where `error` is the route's reason or `null`. A 5xx, a dropped connection and a 2xx that isn't JSON throw. An abort throws an `AbortError`.
  - It parses every 2xx body, so check that each route answers JSON when it saves.
  - An undo throws `refusedUndo(back)` when `back.ok` is false; `undoError(res)` is the old form, for a `Response`.
  - `AddToTitleShelf`, `MusicSearch`, `WatchViews`, `watch-mark.ts` and `useSettingsSave.ts` have a function of their own named `send`, which hides the import. Rename or remove it. TASK-372's `AddBooks`, `AllReads` and `ShelfBooks` have one too.
  - The list in `test/send.test.ts` is compared both ways: a converted file has to come off it.
  - `test/failure-lines.test.tsx` holds each screen's words for a refusal, a 500 and a dropped connection, looked up by method and route. Add a screen's lines there, and run them on the old code first.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part takes its files off the named list):
`npm test`: `send` answers a 400, 404 and 409 with the route's reason and throws
on a 500 and on a dropped connection; a test fails when a component outside
its named list builds a JSON write itself, and that list is empty at the end;
and the component tests pass with their expected messages unchanged.
- [ ] AC-2: No file listed below is on the test's named list.
- [ ] AC-3: Marking an issue read and undoing it leaves the row exactly as it was, date and precision included.

## Out of scope

- Books (TASK-372) and planning (TASK-373).
- `CheckDates.tsx`, which sends no body.

## Files likely touched

- Watch: `AddToTitleShelf.tsx`, `CheckNewSeasons.tsx`, `ParkedTitleRow.tsx`, `PersonOtherWork.tsx`, `WatchSearch.tsx`, `WatchViews.tsx`, `WhereToWatch.tsx`, `src/lib/watch-mark.ts`
- Comics: `AddIssues.tsx`, `IssueRow.tsx`, `IssueSearch.tsx`, `QueueButton.tsx`, `src/lib/mark.ts`
- Shell: `Capture.tsx`, `ParkedDone.tsx`, `ParkedReviewSetting.tsx`, `useSettingsSave.ts`
- `test/send.test.ts`: the list

## Verification

- Automated: `test/send.test.ts`; the watch, comics, capture and settings component tests pass unchanged; `npm run test:no-e2e`.
- Manual: `npm run dev`, mark an issue read and Undo; stop the server and mark another → expected: the first goes back as it was, and the second says it couldn't save, as today.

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
