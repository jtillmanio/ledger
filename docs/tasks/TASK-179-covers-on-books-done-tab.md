---
id: TASK-179
title: 6.37 Covers on the books Done tab
status: Draft
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-179 — 6.37 Covers on the books Done tab

## Goal

Every row on the books Done tab, the years' and *Stopped*'s, shows the book's cover before its title, as a Library row does.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.37 (its **Check** is AC-1, verbatim; the Check is still *proposed*: the owner agrees it by merging or edits it first). Owner intake, 2026-12-02: *Covers on Done page in status.*
- Today: `/books/status?tab=done` (`src/app/books/status/page.tsx`, 1.9, 5.5) draws its rows with `StatusBookRow` (`src/components/StatusBookRow.tsx`), which has no cover, and `booksDone` (`src/db/queries.ts`) doesn't read `cover_url`. The Library's rows draw `RowCover` (`src/components/Cover.tsx`, 4.3): a fixed 28×42 box, the small copy (D-192, `coverSrc`, `src/lib/covers.ts`) once it loads, the book's initials (`bookInitials`) without one, the placeholder with *Show covers* off or data reduced (4.3b).
- The tab can list more than a thousand books, so the covers load lazily and the performance budget holds (`docs/02-architecture.md` § 7. Non-functional requirements, *Performance*; bytes, requests and CLS per route are gated).
- **For the plan:** `StatusBookRow` also draws In flight's and Up next's rows. The entry keeps theirs as they are; say at plan time if they should match (a prop on the row, on for Done only, keeps them unchanged).
- Screen: `status` in `design/mockups.html` (books *Done* at 360 with *Stopped* open); its Done frames gain the cover (`ui.redrawFiles`).
- Test pattern: `test/e2e/covers.spec.ts`, `test/e2e/covers-reduced-data.spec.ts`, `test/status.test.ts`.
- Rules: `.claude/rules/ui.md`; the UX floor (`docs/04-design.md` § 10).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) `npm test`: `booksDone` returns each book's `cover_url`. In the browser (0.11) at 390 and 1280px, light and dark: every Done row, *Stopped* included, has a 28×42 cover box before its title, holding the image for a book with a cover and its initials for one without; with *Show covers* off every box is the placeholder; axe passes.
- [ ] AC-2: The Done tab's images load lazily (expected: an image below the fold has `loading="lazy"` and is not requested until it is scrolled near), and no row moves when a cover arrives (expected: CLS on the tab unchanged within the route's budget).
- [ ] AC-3: In flight's and Up next's rows are unchanged unless the plan gate decided otherwise (expected: no cover box in them).
- [ ] AC-4: The Done tab meets the UX floor (`docs/04-design.md` § 10) for what this adds: the cover is decorative (`alt=""`, the title still the row's name), and screenshots at each `ui.viewports` width.

## Out of scope

- Covers on In flight and Up next (a plan-gate question, see Context).
- The comics Done tab.
- Fetching covers a book lacks (4.1, 4.2's backfill).

## Files likely touched

- `src/db/queries.ts`: `booksDone` reads `cover_url`
- `src/components/StatusBookRow.tsx`: `RowCover` before the text, on for Done
- `src/app/books/status/page.tsx`: pass the cover to the Done and *Stopped* rows
- `test/status.test.ts`: AC-1's `booksDone` half
- `test/e2e/covers.spec.ts` or `test/e2e/status.spec.ts`: AC-1's browser half, AC-2, AC-3
- `design/mockups.html`, `design/mockups-index.md` (`status` Done frames; `ui.redrawFiles`)

## Verification

- Automated: `test/status.test.ts` checks `booksDone`'s `cover_url`; a browser spec at 390 and 1280px, light and dark, with axe, for the boxes, the initials, *Show covers* off and lazy loading.
- Manual: open `/books/status?tab=done` → expected: covers before each title, initials where a book has none, *Stopped* the same.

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
