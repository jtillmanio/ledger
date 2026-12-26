---
id: TASK-361
title: 6.71 The finished copy pass stops pinning its words to files
status: Ready
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-361 — 6.71 The finished copy pass stops pinning its words to files

## Goal

Moving a message to a shared component no longer turns a test red over wording that was settled long ago.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.71 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Finding: `docs/review/tech-debt.md` § TD-66. Decision: D-281 (7). It retires part of the check TASK-165 and TASK-166 were accepted on (roadmap 6.27).
- **To remove** from `test/copy-pass.test.ts`: *applied rows say the new text where they live*, with its `MOVED` map, and *every screen in the index has a section or is listed not built*. **To keep:** the check on the rules in `docs/04-design.md` § 11.
- The other checks read a finished record at its own commit. Decide at plan time whether any still earns its place (proposed: keep them; they never change).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test` passes with a finished message moved to another file, and with a
screen in `design/mockups-index.md` that `docs/review/copy-pass.md` doesn't
list; it still fails when a rule is missing from `docs/04-design.md` § 11.
- [ ] AC-2: No doc or `.claude/` file still says a new screen needs a line in `docs/review/copy-pass.md`.

## Out of scope

- The wording itself, and `docs/review/copy-pass.md`'s rows.
- TD-33 (the 27 *Couldn't load* files), which this makes easier.

## Files likely touched

- `test/copy-pass.test.ts`
- any doc that names the two checks

## Verification

- Automated: `test/copy-pass.test.ts`; the PR shows the rules' check failing with one rule taken out.
- Manual: none; nothing on screen changes.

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
