---
id: TASK-360
title: 6.70 A refused undo says why
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: an undo the route refuses shows *Couldn't undo X* and, under
it, the route's reason; one refused with no reason, or that never reached
the server, shows the first line alone; and no status code or other
internal wording is ever shown.
- [ ] AC-2: Given an undo refused with a reason, a screen reader hears both lines once.
- [ ] AC-3: Every reason that can be shown is listed in the PR, and each follows `docs/04-design.md` § 11.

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
