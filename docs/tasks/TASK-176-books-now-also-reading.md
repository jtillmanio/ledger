---
id: TASK-176
title: 5.29 More than one book in hand: the dashboard shows them all
status: Review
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

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) in the browser (0.11) at 390 and 1280px: with two books Reading, started 1 Dec and 20 Nov, and one Listening, Now is the 1 Dec book and *Also reading* names the other two, the Listening one with its glyph; a name opens its sheet and Back returns to the dashboard; *All in flight* opens In flight; with one book in hand no *Also reading* is drawn; axe passes.
- [x] AC-2: The thumb bar's verbs (and the desktop header's) still act on Now's book with *Also reading* drawn (expected: *Finished* names the 1 Dec book).
- [x] AC-3: *Also reading* lists the others in `booksInHand`'s order and draws no extra round trip (expected: `test/query-budget.test.ts` counts the dashboard's queries unchanged).
- [x] AC-4: The dashboard meets the UX floor (`docs/04-design.md` § 10) for the row: each name a real link with the title in it, *All in flight* a real link, targets at least 24px (44px on the phone where the style guide's verb is), glyph plus text for a listen, and screenshots at each `ui.viewports` width, light and dark.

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

- The loading skeleton holds the one-book hero, so with more than one book in hand the page grows by the 44px *Also reading* row once it loads (spec-reviewer, R1, non-blocking) → not tracked: the skeleton is drawn before the read, so it can't know how many books are in hand; it draws the common case, as it does for *Next in* and *where the book sits*
- The comics hero's *Also reading* (out of scope here) → not tracked: already tracked in docs/05-roadmap.md § 2.4 (the hero's *Also reading* row, from TASK-017) and § 1.9 ("The *Also reading* row is 2.4's")
- ui-verifier R1: the listen's glyph sat at the link box's far edge when its title wrapped → not tracked: done in this PR (Review round 2: the title and glyph are one inline span; the FEEL test now pins the glyph after the last letter with a wrapping title)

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

- Verify R1 PASS (tsc, lint, test:no-e2e; 5.29 specs at w390, w768, w1280; whole books-dashboard spec at w390, 62/62; mockup-tablet at w1280, 57/57) | CI R1 PASS (PR #404, every area, 10 shards)
- Spec R1 APPROVE | Audit R1 PASS (no blocking finding; the one-in-hand e2e test is a guard, the vitest test proves the absence)
- UI R1 PASS (AC-1, AC-2, AC-4 at 360–1280, light and dark; no console errors; dev data restored: three To read · Someday books started and put back) with one note: the listen's glyph drifts when its title wraps → fixed | Verify R2 PASS (and the 5.29 specs at w390, w768, w1280)
- Close-out check R1 CHANGES (comics bullet named a path with no edit) → reworded as not tracked → R2 APPROVE; spec and schema not re-run for round 2: the fix touches the row's markup, its CSS and its test only, no AC or rule changes (D-97); schema-reviewer n/a throughout (no schema, view, query or ETL change)
- Drift R1 update first (behind 1, #403: a migration on main only; mockups.html and globals.css changed on both sides) → rebased cleanly | Verify R3 PASS (and the whole books-dashboard spec at w390, 62/62; 5.29 at w768 and w1280; mockup-tablet at w1280, 57/57) | CI R2 on the rebased head

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 2 (UI R1 note fixed in R2)
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
