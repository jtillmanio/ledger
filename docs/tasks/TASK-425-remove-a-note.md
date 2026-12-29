---
id: TASK-425
title: 6.110 Let a note go
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
lane: shell
merge: 4
plan_status: none
planned_at_commit:
---

# TASK-425 — 6.110 Let a note go

## Goal

You can throw away a note you jotted, and get it back if you didn't mean to.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.110 (M21; screen audit, batch AB). Feature F-16. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The finding**, SA-95 in `docs/review/screen-audit.md` § *Inbox*, checked on `main` at `ef0dad9f`: a note's one button is *Resolve*, and `/api/inbox` has only POST.
- **Storage:** `inbox.resolved_at` set, with `book_id`, `run_id`, `title_id` and `artist_id` all null. No schema change, and never a hard delete (hard rule 4). The comment above the table in `src/db/schema.ts` says what resolving means: add this case to it.
- **Undo reopens only what this removed.** `reopenNote` in `src/db/writes.ts` already checks that the same thing resolved the note; a note removed and since resolved elsewhere must be refused.
- **For the plan gate:** *Remove* is a grey text button beside *Resolve*, proposed. The rule that lets *Remove* be red (`.claude/rules/ui.md`) isn't needed here: the owner chose grey.
- At 360px the note shares its row with both buttons: TASK-401 (6.91) puts *Resolve*'s choices on their own line. Whichever is second fits the first.
- A write follows `src/db/write-base.ts` and the browser sends it as the other Inbox writes do; TASK-371 changes that, TASK-376 moves the inbox writes, and TASK-231 and TASK-263 change the page.
- Design: `design/mockups.html` § `capture` draws only *Resolve*: draw *Remove* there in the same PR.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 360, 390 and 1280px: pressing *Remove* on a note takes
it off the list and the counts go down by one; *Undo* puts it back in its place
with its text and kind; after a reload a removed note stays gone and a restored
one is there; the note's row is still in the table; axe passes.
- [ ] AC-2: `DELETE /api/inbox` with an open note's id answers 200 and sets `resolved_at`; an unknown id and one already resolved answer 404 and change nothing; without a session, 401.
- [ ] AC-3: Given a note removed and then resolved by an add in another tab, *Undo* is refused with a reason and the add's link stays.
- [ ] AC-4: After *Remove*, focus is on the next note's *Remove*, or on the page's heading when none is left.
- [ ] AC-5: Given a refused save, the note is still there and a message says so with *Retry*.
- [ ] AC-6: The note's row meets the UX floor (`docs/04-design.md` § 10): 44px targets on a phone, a name that says which note, no sideways scroll at 360px; screenshots at each `ui.viewports` width.

## Out of scope

- Editing a note, or a list of removed ones.
- Removing the Inbox's other rows (a review, a quarter to plan).
- What the navigation counts (roadmap 6.102).

## Files likely touched

- `src/db/writes.ts` or the module TASK-376 moved the inbox writes to, `src/app/api/inbox/route.ts`, `src/db/schema.ts` (a comment)
- `src/app/inbox/page.tsx`, `src/components/Capture.tsx`, `src/app/globals.css`
- `design/mockups.html`, `design/mockups-index.md`

## Verification

- Automated: `test/inbox.test.ts`, `test/inbox.test.tsx`, `test/session-gate.test.ts`; a browser test of *Remove* and *Undo*.
- Manual: jot *test*, press *Remove*, then *Undo* → expected: the note goes, then comes back where it was.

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
