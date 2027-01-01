---
id: TASK-401
title: 6.91 Titles get the width on a phone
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

# TASK-401 — 6.91 Titles get the width on a phone

## Goal

On a phone you can read every title in a list and tell two books by the same author apart.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.91 (M21; screen audit, batch I). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md`, checked on `main` at `ef0dad9f`:
  - SA-26 (*Top books*, `TopBooks.tsx`): `.qtitle` holds the title to one line. It wraps, and the month or *Rank it* goes under it.
  - SA-80 (a shelf, `ShelfBooks.tsx`; `ShelfTitles.tsx` on Watch has the same rule): the title wraps.
  - SA-36 (*Coming out*, `books/releases/page.tsx`): the date goes under the title.
  - SA-60 (*Ready, not queued*, `comics/status/page.tsx`, `.row-verbs`): the badge goes under the title, as the mockup draws *Your queue*.
  - SA-66 (the Library, `books/list/page.tsx`, `.row-head`): the year and word count go under the title.
  - SA-94 (an Inbox note, `Capture.tsx`, `.resolve`): the three choices go on a line of their own under the note.
- **`.qtitle` has other users**: `PlanQuarter`, `ListenNext` (TASK-399, 6.89) and the comics queue (`QueueList`). Whichever of the two tasks comes second builds on the first's rule; the plan says which lists the shared rule reaches.
- A row that grows taller keeps its menu, its handle and its *Got it* where the thumb finds them now.
- The skeletons draw these rows; TASK-330 and TASK-331 compare each to its page, so a row that gains a line changes its `loading.tsx` too.
- TASK-237, TASK-321, TASK-371 and TASK-372 also change some of these files.
- *From TASK-416 (6.104, PR #746):* on *Coming out*, a failed save's line under *Got it* wraps to the buttons' width below 768px (`globals.css`, `.rel-got .row-sub`), so it takes nothing from the title; the `6.104` test in `releases.spec.ts` holds it. Some titles there still break mid-word at 360px on rows with no message (seen on the development data), which is SA-36.
- Rules: `.claude/rules/ui.md` (phone first); design `design/mockups.html` § `queue`, `releases`, `blist`, `shelves`: redraw the rows that change.
- *From TASK-419 (6.106, PR #749):* AC-3 says *+ Up next* is "still" at least 44px tall; on a phone it is 34px today (`.queue-verbs .btn{min-height:32px}` in `globals.css`). For the plan: this task has to make it 44px, not keep it.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 360 and 390px, given a 58-character title on each of
*Top books*, *Coming out*, a book shelf, a watch shelf, the Library and comics'
*Ready, not queued*: the title is not cut, has at least 170px, and breaks inside
no word; the date, count, badge or button is under it, and nothing overlaps; an
Inbox note keeps its full width while *Books · Comics · Watch* is open under it;
at 1280px each row is as today; axe passes.
- [ ] AC-2: Given two books whose titles differ only after 30 characters, both are told apart on *Top books* and on a shelf at 360px.
- [ ] AC-3: Given a *Ready, not queued* run with soft prerequisites unread, its badge reads in full on its own line at 360px, and *+ Up next* is still at least 44px tall.
- [ ] AC-4: Given a book with no date, no year or no word count, its row has no empty line under the title.
- [ ] AC-5: Given a 200-letter note at 360px, opening *Resolve* changes no line break in the note.
- [ ] AC-6: The changed rows meet the UX floor (`docs/04-design.md` § 10): targets, contrast, no sideways scroll at 360px; screenshots at each `ui.viewports` width.

## Out of scope

- *Up next* and *In flight* on books' Status (TASK-399, roadmap 6.89).
- Watch's Status and dashboard rows (roadmap 6.97).
- A shelf title as a link, and initials for a missing cover (roadmap 6.92).
- A long title on comics' *In flight* (SA-11: left as it is).

## Files likely touched

- `src/app/globals.css`, where most of this is
- `src/components/TopBooks.tsx`, `src/components/ShelfBooks.tsx`, `src/components/ShelfTitles.tsx`, `src/components/Capture.tsx`
- `src/app/books/releases/page.tsx`, `src/app/books/list/page.tsx`, `src/app/comics/status/page.tsx`
- `design/mockups.html`, and the `loading.tsx` of a list whose row gains a line

## Verification

- Automated: `test/e2e/top-books.spec.ts`, `releases.spec.ts`, `shelves.spec.ts`, `title-shelves.spec.ts`, `status.spec.ts`, `book-list-search.spec.ts`, each with a long made-up title.
- Manual: open Comics → Status → Up next on a phone → expected: under *Ready, not queued*, every title in full with its badge below.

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
