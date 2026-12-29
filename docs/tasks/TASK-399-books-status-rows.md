---
id: TASK-399
title: 6.89 One look for a book's row on Status
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
lane: books
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-399 — 6.89 One look for a book's row on Status

## Goal

On books' Status you can read every title in full, and a planned book looks the same wherever it is listed.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.89 (M21; screen audit, batch G). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` § *Status (`/books/status`)*, checked on `main` at `ef0dad9f`:
  - SA-20 (owner: one look): a quarter's rows (`PlanQuarter.tsx`, `.qrow`) have a bigger cover with no initials, the author in the counting font, the count run on after the series, and a one-line title on a phone. *On deck*'s (`OnDeckRow.tsx`) have initials, the ordinary font, the count at the right and a title that wraps. **Confirm at the plan gate that *On deck*'s look wins.**
  - SA-65: `.qtitle` cuts *Listen next* (`ListenNext.tsx`) the same way.
  - SA-24 (owner, as suggested): below 768px `StatusBookRow.tsx` puts the word count on a line of its own under the author; *Finished* stays.
- **`.qtitle` and `.qrow` are the comics queue's too** (`QueueList.tsx`), which has no such finding: say in the plan whether comics changes with them, and look at both at 360px.
- **Both lists can be reordered** by handle, menu and keyboard (5.33, 1.10): the handle, the `⋯` menu and the number stay where they are.
- The skeletons draw these rows: `src/app/books/status/loading.tsx` changes with them (TASK-331 compares each to its page).
- Goes well just before or after TASK-401 (6.91), which gives titles the same room on other lists.
- Rules: `.claude/rules/ui.md` (counts stay mono); design `design/mockups.html` § `status`, `queue`; redraw the changed rows there.
- *Settled in the lanes PR, so don't ask again:* *On deck*'s look wins.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 360, 390 and 1280px: on `/books/status`, a quarter's
row and an *On deck* row draw the cover box, author, place in series and word
count in the same places and fonts; no title there or on *Listen next* is cut;
at 390px an *In flight* row has its word count on a line of its own under the
author, with *Finished* still beside it, and at 1280px it is as today; axe
passes.
- [ ] AC-2: Given a planned book with no cover picture, its row in a quarter shows its initials, as *On deck* does.
- [ ] AC-3: Given three books whose titles differ only after 30 characters, all three are told apart on *Listen next* at 360px.
- [ ] AC-4: At 360px, given a 58-character title on *In flight*, the title has at least 170px and nothing overlaps.
- [ ] AC-5: Reordering a quarter, *On deck* and *Listen next* by drag, menu and keyboard works as before.
- [ ] AC-6: The rows meet the UX floor (`docs/04-design.md` § 10): targets, contrast, no sideways scroll at 360px; screenshots at each `ui.viewports` width.

## Out of scope

- A long title on comics' *In flight* (SA-11: left as it is).
- The Library's rows (roadmap 6.91).
- Order, counts or what each list holds.

## Files likely touched

- `src/components/PlanQuarter.tsx`, `src/components/ListenNext.tsx`, `src/components/StatusBookRow.tsx`, `src/components/OnDeckRow.tsx`
- `src/app/books/status/loading.tsx`, `src/app/globals.css`
- `design/mockups.html`

## Verification

- Automated: `test/e2e/status.spec.ts`, `test/e2e/listen-queue.spec.ts`, `test/e2e/reorder-drag.spec.ts`.
- Manual: open Books → Status → Up next on a phone → expected: every title in full, in one kind of row.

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
