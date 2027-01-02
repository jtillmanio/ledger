---
id: TASK-411
title: 6.99 The Calibre page says what is there
status: Ready
depends_on: [TASK-263, TASK-265]
size: S
model: sonnet
autonomy: unattended
ui: true
lane: calibre
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-411 — 6.99 The Calibre page says what is there

## Goal

You can trust the Calibre page's lists and advice: nothing is cut off silently, and what it tells you to do can be done.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.99 (M21; screen audit, batch Q). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` § *Calibre (`/settings/calibre`)*, checked on `main` at `ef0dad9f`. In `src/app/settings/calibre/page.tsx` unless named:
  - SA-47: `WAITING_WORDS["same title"]` in `src/lib/calibre-log.ts` ends in a colon and the page adds one.
  - SA-48: *Waiting*'s advice is chosen by one test for the whole list. Show each line of advice when a book of its kind is waiting.
  - SA-49: *Waiting*, *Gone from Calibre* and *Skipped* cut at `BOOK_CAP`. Reuse the *and N more books* line of *Came in*, and make it say *1 more book*.
  - SA-100: *Skipped* prints the sync's own code, `comic`, after the count. Give each reason its words, singular and plural, beside `WAITING_WORDS`.
- TASK-263 and TASK-265 add a row and a waiting reason: every kind that exists when this task starts gets its words and its advice.
- What the sync stores doesn't change: only what the page says.
- *From TASK-413 (6.101, PR #766), open question for the plan:* Calibre's 834px frame draws a run's sections as shaded bands and has no *Sync runs* heading; the app has the heading and no bands at every width. Should the tablet differ? Nothing says so today.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
given a sync run with 51 books waiting, 51 gone and 51 skipped, each list says
*and 1 more book* under its first 50; a waiting book whose title is another
author's has one colon; with a near spelling and a second Calibre book both
waiting, the page gives the advice for each; *Skipped* says *87 comics*, and
*1 comic* for one.
- [ ] AC-2: With 50 books in a list, no *more* line shows.
- [ ] AC-3: Given every waiting reason the sync can write, the test finds words for it and no reason's code on the page.
- [ ] AC-4: Given only a second Calibre book waiting, the page says *Remove or rename the duplicate in Calibre* and doesn't mention *Merge*.
- [ ] AC-5: At 360px the UX floor (`docs/04-design.md` § 10) holds: no sideways scroll, text contrast; screenshots at each `ui.viewports` width.

## Out of scope

- Showing more than 50 books, or paging.
- The tablet's back link (roadmap 6.101).
- Matching and what the sync decides.

## Files likely touched

- `src/app/settings/calibre/page.tsx`, `src/lib/calibre-log.ts`
- `test/calibre-page.test.tsx`

## Verification

- Automated: `test/calibre-page.test.tsx`; `test/e2e/calibre-page.spec.ts` still passes.
- Manual: open Settings → Calibre → a run with books waiting → expected: each kind has its own advice.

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
