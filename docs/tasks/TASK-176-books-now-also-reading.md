---
id: TASK-176
title: 5.29 More than one book in hand: the dashboard shows them all
status: Ready
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-176 — 5.29 More than one book in hand: the dashboard shows them all

## Goal

With two or more books Reading or Listening, the books dashboard's Now names the others in an *Also reading* row, each a link to its book, with a way to all of them on In flight.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.29 (its **Check** is AC-1, verbatim; the Check is still *proposed*: the owner agrees it by merging or edits it first). Owner intake, 2026-12-02: *Can I be reading multiple books at once?* Not a cutover gate.
- Today: `src/app/books/page.tsx` reads `booksInHand` (`src/db/queries.ts`, every Reading or Listening book, most recently started first, 2.2) and draws only `hand[0]` as `BooksNow` (`src/components/BooksNow.tsx`); the others appear nowhere on the dashboard. In flight (`/books/status?tab=inflight`, 1.9, 1.23) lists every one.
- Design: the comics hero's *Also reading* is drawn in the feel pass (`design/STYLE_GUIDE.md` §14.1, *Also reading* as one row with a 32px secondary verb; at 834px and desktop it shares the hero's footer 1 : 1 with *Since Tuesday*; D-40), not in code: `src/app/comics/(dash)/page.tsx` draws a *Mid-run* rows slot instead. So there is no component to copy; this task builds the books one from the style guide. The `bdash` frames in `design/mockups.html` gain it (`ui.redrawFiles`).
- A Listening book carries the headphones glyph (1.23, D-85), as `BooksNow` draws it.
- A name opens the book sheet, an intercepted route (`bookHref`, `src/components/StatusBookRow.tsx`), so Back returns to the dashboard.
- Test pattern: `test/e2e/books-dashboard.spec.ts`, `test/books-dashboard.test.ts`.
- Rules: `.claude/rules/ui.md` (the five slots; nothing red on a dashboard); the UX floor (`docs/04-design.md` § 10).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) in the browser (0.11) at 390 and 1280px: with two books Reading, started 1 Dec and 20 Nov, and one Listening, Now is the 1 Dec book and *Also reading* names the other two, the Listening one with its glyph; a name opens its sheet and Back returns to the dashboard; *All in flight* opens In flight; with one book in hand no *Also reading* is drawn; axe passes.
- [ ] AC-2: The thumb bar's verbs (and the desktop header's) still act on Now's book with *Also reading* drawn (expected: *Finished* names the 1 Dec book).
- [ ] AC-3: *Also reading* lists the others in `booksInHand`'s order and draws no extra round trip (expected: `test/query-budget.test.ts` counts the dashboard's queries unchanged).
- [ ] AC-4: The dashboard meets the UX floor (`docs/04-design.md` § 10) for the row: each name a real link with the title in it, *All in flight* a real link, targets at least 24px (44px on the phone where the style guide's verb is), glyph plus text for a listen, and screenshots at each `ui.viewports` width, light and dark.

## Out of scope

- The comics hero's *Also reading* (drawn in the feel pass, not built): its own work, if the owner wants it.
- Switching which book is Now from the dashboard.
- In flight's rows.

## Files likely touched

- `src/app/books/page.tsx`: pass the others to Now
- `src/components/BooksNow.tsx`: the *Also reading* row
- `src/app/globals.css`: its layout, tokens only
- `test/e2e/books-dashboard.spec.ts`: AC-1, AC-2, AC-4
- `design/mockups.html`, `design/mockups-index.md` (`bdash` frames; `ui.redrawFiles`)

## Verification

- Automated: `test/e2e/books-dashboard.spec.ts` gains AC-1 and AC-2 at 390 and 1280px with axe; `test/query-budget.test.ts` still passes (AC-3).
- Manual: start two books and a listen on the dev database → expected: Now is the newest start, *Also reading* the other two; tap one → its sheet; Back → the dashboard.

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
