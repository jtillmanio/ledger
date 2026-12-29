---
id: TASK-402
title: 6.92 Small faults on the books catalog screens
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

# TASK-402 — 6.92 Small faults on the books catalog screens

## Goal

The books lists read right in their corners: short stories, short titles, empty lists and books with no cover.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.92 (M21; screen audit, batch J). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` § *3. Books, the catalog*, checked on `main` at `ef0dad9f`:
  - SA-30: `formatWords` (`src/lib/format.ts`) rounds 1–499 to *0k*. It says *<1k*; 0 stays *0k*, for a total of nothing. Every screen with a count follows, so look for a caller that puts *~* or *est* before it.
  - SA-31: `.group:has(.menu-wrap)` stops clipping, and `.ghead` has a fill, so its corners are square. Round the heading itself; the card must not clip the open menu (6.25).
  - SA-32: `.book-link` has a minimum height but no minimum width.
  - SA-78: `.cp .plink` has no minimum height.
  - SA-34 (owner: link it): a shelf's titles are plain text in `ShelfBooks.tsx`. Use the link `ShelfTitles.tsx` and the other book lists use, `prefetch={false}` included.
  - SA-81: the same row draws `Cover`; the other lists draw `RowCover`, with initials.
  - SA-75: `.slate` touches the heading on *Coming out* and the line above it on *Started*.
  - SA-77: `TopEmpty.tsx` is a bare line; the other empty lists use the `--raise` panel (`EmptySlate`).
  - SA-79: `Collection.tsx`'s `EMPTY.own` has a title for each format and one body, about paper. Give the body the same three.
- A shelf's row can be dragged and has a menu: the link must not start a drag or be started by one, as on `ShelfTitles.tsx`.
- TASK-321 changes `Collection.tsx`'s *Want* text and TASK-372 `ShelfBooks.tsx`: whichever is second keeps the first's.
- Rules: `.claude/rules/ui.md`; design `design/mockups.html` § `shelves`, `collection`, `toprated`, `releases`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 360, 390 and 1280px: a 300-word story says *<1k* on
*Started*; the *Want* card's heading keeps to the card's rounded corners; the
link on a book called *It*, and an author's under *Not in a series*, are at
least 24px both ways; an empty *Coming out* and an empty *Top books* are the
usual raised panel with a gap above it; *Own* with *Audiobook* chosen and
nothing in it says how to add an audiobook; on a shelf, a title opens its book
and a book with no cover shows its initials; axe passes.
- [ ] AC-2: `formatWords` gives *0k* for 0, *<1k* for 1 and 499, *1k* for 500 and 1,499, and every larger count as today.
- [ ] AC-3: On a shelf, a title opens the book's sheet and Back returns to the shelf; dragging a row by its handle still moves it.
- [ ] AC-4: *Own* empty says, for *Paper*, *Audiobook* and *Both*, only ways that add that format; each way it names exists in the app.
- [ ] AC-5: With the *Want* card's menu open at 390px, every choice in it can be pressed.
- [ ] AC-6: The changed parts meet the UX floor (`docs/04-design.md` § 10): empty states, targets, contrast; screenshots at each `ui.viewports` width.

## Out of scope

- A shelf title cut to one line (TASK-401, roadmap 6.91).
- *+ New shelf*'s place with nothing on it, and the other findings the owner chose to leave (SA-35, SA-82).
- *I want it on paper* in the Library's menu (TASK-321).

## Files likely touched

- `src/lib/format.ts`, `src/app/globals.css`
- `src/components/ShelfBooks.tsx`, `src/components/Collection.tsx`, `src/components/TopEmpty.tsx`
- `src/app/books/releases/page.tsx`, `src/app/books/top/page.tsx`

## Verification

- Automated: `test/format.test.ts`, `test/collection-page.test.tsx`, `test/e2e/shelves.spec.ts`, `test/e2e/top-books.spec.ts`, `test/e2e/releases.spec.ts`, `test/e2e/collection.spec.ts`.
- Manual: open Books → Shelves → a shelf → tap a title → expected: the book's sheet opens.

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
