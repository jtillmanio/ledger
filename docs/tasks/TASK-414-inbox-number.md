---
id: TASK-414
title: 6.102 The Inbox number counts what waits there
status: Ready
depends_on: []
size: S
model: opus
autonomy: attended
ui: true
lane: shell
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-414 — 6.102 The Inbox number counts what waits there

## Goal

The number beside *Inbox* tells you whether there is anything to do there.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.102 (M21; screen audit, batch T). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` § *Inbox*, checked on `main` at `ef0dad9f`:
  - SA-56: `nav/InboxCount.tsx` reads `inboxCount`, which counts notes. `src/app/inbox/page.tsx` works out `waiting` from the notes and the rows above them.
  - SA-58: the line at the foot of that page names comics and books only. Add Watch in the same words as books. A music note (9.2) needs its own if TASK-231 is Done.
- **The cost comes first.** The navigation is drawn on every page. The plan measures the combined read on the test database and against `docs/02-architecture.md` § 7. **If it is too dear, the owner's second choice is no number at 0**: then the Check's first clause changes, with the owner's word.
- One function gives both numbers, so they can't drift again. The dashboards' chip keeps `inboxCount` (roadmap 1.8's rule: notes only).
- The count streams inside `<Suspense>` and a failed read draws nothing: keep both. Roadmap 6.43 is about it arriving late; TASK-263 adds a row that must be counted. The navigation's count is `inboxCount` (`src/db/shared-queries.ts`).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
given one note, a quarter to plan and a parked review due, the navigation and
the Inbox's heading both say 3, and with nothing waiting both say 0; the
dashboards' chip still counts notes only; the line under the list says what
resolving a watch note does.
- [ ] AC-2: Given each kind of row the page can show (a note, a quarter to close, one to plan, a parked review, started series, and any added since), the two numbers are equal; the test covers each kind alone and all together.
- [ ] AC-3: Where the page folds two rows into one, the number counts one.
- [ ] AC-4: `test/query-budget.test.ts` states the navigation's new cost, and no page's own read is repeated.
- [ ] AC-5: Resolving the last thing takes the navigation's number to 0 without a reload, wherever it does today.
- [ ] AC-6: The line and the number meet the UX floor (`docs/04-design.md` § 10); screenshots at each `ui.viewports` width.

## Out of scope

- The number arriving after the tab row (roadmap 6.43).
- Removing a note (roadmap 6.110).

## Files likely touched

- `src/components/nav/InboxCount.tsx`, `src/app/inbox/page.tsx`
- `src/db/shared-queries.ts` (`inboxCount`)

## Verification

- Automated: `test/inbox.test.ts`, `test/query-budget.test.ts`.
- Manual: with a quarter waiting to be planned and no notes, look at the navigation → expected: *Inbox 1*.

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
