---
id: TASK-176
title: 5.29 More than one book in hand: the dashboard shows them all
status: In progress
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 35775c53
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

Approved by the owner at invocation (2026-12-03, "approve plan and use recommendations"). Session runs on Opus against `model: sonnet`; the owner's instruction to finish the task here is the go-ahead.

**Steps**
1. `BooksNow` takes `others: InHandBook[]` (default `[]`) and, when non-empty, draws an exported `AlsoReading` row: *Also reading ·* (muted kick), each other book's title a link to `bookHref(id)` (`scroll={false}`, the intercepted sheet) separated by `·`, a Listening one with `<Headphones label="Listening"/>` inside its link (glyph plus text: its name is title + *Listening*), then *All in flight*, a `btn sec` link to `/books/status?tab=inflight`.
2. `src/app/books/page.tsx` passes `hand.slice(1)`: no new query (AC-3); the thumb bar's config still reads `hand[0]` (AC-2).
3. `globals.css`, tokens only, from the drawn comics row (`tb-also`: 44px row, muted kick): on the phone the hero's last row, under the foot; from 768px the foot and *Also reading* split the footer 1 : 1 (§14.5, §14.6, as *Since Tuesday* | *Also reading*), either one alone full width. Titles wrap in full (2.2j), links ≥ 24px tall, *All in flight* 44px on the phone and 32px from 768px.
4. Tests (below), then the `bdash` reading frames (390, 834, desktop) gain the row; `mockups-index.md` notes it.

**Files**
- `src/components/BooksNow.tsx`: `others` prop, the `AlsoReading` row
- `src/app/books/page.tsx`: pass the others
- `src/app/globals.css`: the row and the footer split
- `test/books-also-reading.test.tsx` (new; not in Files likely touched): the row's order, glyph and absence, rendered
- `test/e2e/books-dashboard.spec.ts`: AC-1, AC-2, AC-4
- `design/mockups.html`, `design/mockups-index.md`: `ui.redrawFiles`

**Test strategy**
- AC-1: `books-dashboard.spec.ts` › *more than one in hand (5.29)* › Now is the 1 Dec book, Also reading names the 20 Nov book then the listen, its glyph; a name opens the sheet and Back returns; All in flight opens In flight (at 390 and 1280); one in hand draws no row; axe (FEEL and DESK tests).
- AC-2: same describe › *Finished* (thumb bar, header at 1280) names the 1 Dec book.
- AC-3: `test/books-also-reading.test.tsx` (order as passed, none drawn with `[]`); `test/query-budget.test.ts` unchanged (`/books` 15 queries, 1 wave).
- AC-4: the FEEL test's floor (24px targets, 44px verb on the phone, axe, contrast, no sideways scroll, nothing red) and screenshots in every project, light and dark.

**Risks**: mockup specs may pin `bdash` frame structure (grep before the redraw).

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
