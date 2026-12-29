---
id: TASK-416
title: 6.104 A failed save in the books catalog reads right
status: Ready
depends_on: [TASK-372]
size: S
model: sonnet
autonomy: attended
ui: true
lane: send
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-416 — 6.104 A failed save in the books catalog reads right

## Goal

When a save doesn't go through, the message says what happened in the app's own words and the screen still makes sense.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.104 (M21; screen audit, batch V). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` § *3. Books, the catalog*, checked on `main` at `ef0dad9f`:
  - SA-28: `InlineText.tsx` builds *${label} is as it was* from the box's label, and `ShelfBooks.tsx` passes *Rename shelf*. Other callers pass labels that read well (*Note on …*): look at each.
  - SA-72: `HardcoverDate.tsx` and `GotIt.tsx` mean to say *couldn't reach the server*, but show any `Error`'s message, and a dropped connection is one. Tell a refusal, whose words are the server's, from a connection that failed.
  - SA-76: `ThisOrThat.tsx` always draws *or*, and the second card only while a pick is left.
- **TASK-372 changes `releasesCall.ts`, `ShelfBooks.tsx` and `RankSorter.tsx` and may fix SA-72**: check each of the three again first, and drop what no longer happens, saying so in the PR.
- TASK-236 reuses this sheet for songs, so the fix belongs in `ThisOrThat.tsx`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
with the connection dropped: renaming a shelf says the shelf's own name is as
it was; *Use Hardcover's date* and *Remove* on *Coming out* say they couldn't
reach the server; and in *Rank it*, after the last pick, no lone *or* is shown,
while it saves or once it has failed.
- [ ] AC-2: Given a refusal the server put into words, those words still show, on both controls.
- [ ] AC-3: After a failed rename the shelf's old name shows, and *Retry* sends the new one.
- [ ] AC-4: After a failed ranking, *Try again* saves the same place without asking the questions again.
- [ ] AC-5: The messages meet the UX floor (`docs/04-design.md` § 10): announced once, readable at 360px; screenshots at each `ui.viewports` width.

## Out of scope

- How a write is sent (roadmap 6.78).
- Failed saves on Watch (TASK-407).

## Files likely touched

- `src/components/InlineText.tsx`, `src/components/ShelfBooks.tsx`, `src/components/HardcoverDate.tsx`, `src/components/GotIt.tsx`, `src/components/ThisOrThat.tsx`

## Verification

- Automated: `test/failure-lines.test.tsx`, `test/top-books.test.tsx`, `test/shelves-page.test.tsx`.
- Manual: turn off the network, rename a shelf → expected: the message names the shelf, not *Rename shelf*.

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
