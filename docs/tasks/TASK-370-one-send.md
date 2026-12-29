---
id: TASK-370
title: 6.78 The browser sends a write one way (1 of 4) — `send`, and the wrappers that exist
status: Ready
depends_on: [TASK-360]
size: M
model: opus
autonomy: attended
ui: false
lane: send
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-370 — 6.78 The browser sends a write one way (1 of 4) — `send`, and the wrappers that exist

## Goal

There is one way to send a write, and the franchise, plan, listen queue and watch writes use it.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.78 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-7. Decision: D-282.
- **Split, 1 of 4.** TASK-371 is watch, comics and the shell; TASK-372 is books; TASK-373 is planning, and ticks 6.78.
- **The rules exist:** `franchiseWrite` in `src/lib/franchise-client.ts`. It moves to `src/lib/send.ts` under a neutral name, and takes DELETE as well as POST and PATCH.
- **Later parts need options it lacks:** a `signal` (`AddIssues.tsx`, `IssueSearch.tsx`, `WholeList.tsx`) and `keepalive` (`useSettingsSave.ts`). Add them here.
- **Undo reasons:** TASK-360 (6.70) adds `undoError(res)` in `src/lib/undo-refusal.ts`, which reads a `Response`. A refused undo must still show the route's reason, so give it a way to take `send`'s answer.
- `plan-client.ts` answers a refusal as `{ ok: false, res }`, which `refusal` in `plan-open` puts into words. Its callers follow if that shape changes. `test/plan-client.test.ts` guards `/api/plan`.
- Not writes from the browser, so never on the list: `hardcover.ts`, `metron.ts`, `musicbrainz.ts` and `tmdb.ts` in `src/lib`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the `send` clause, with every file still to change on the named list; TASK-373 empties it):
`npm test`: `send` answers a 400, 404 and 409 with the route's reason and throws
on a 500 and on a dropped connection; a test fails when a component outside
its named list builds a JSON write itself, and that list is empty at the end;
and the component tests pass with their expected messages unchanged.
- [ ] AC-2: Given a 409 whose body has no reason or isn't JSON, `send` answers the status with no reason, and shows no internal wording.
- [ ] AC-3: Given an aborted `signal`, `send` rejects with the abort, which a caller can tell from a dropped connection.
- [ ] AC-4: An undo refused with a reason still shows it, for a franchise, a plan move and a watch mark.

## Out of scope

- The other components (TASK-371 to 373).
- One hook for every write: the hooks differ on purpose.
- Reads (`GET`).

## Files likely touched

- `src/lib/send.ts` (new), `src/lib/franchise-client.ts`, `src/lib/plan-client.ts`, `src/lib/listen-queue.ts`, `src/lib/undo-refusal.ts`
- `src/components/WatchWrite.tsx`, and the callers of `franchiseWrite`
- `test/send.test.ts` (new)

## Verification

- Automated: `test/send.test.ts`, `test/plan-client.test.ts`, `test/undo.test.tsx`; `npm run test:no-e2e`.
- Manual: `npm run dev`, mark a film watched and Undo it, then add a book to Listen next and Undo it → expected: the toasts and lists behave as before.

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
