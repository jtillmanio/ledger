---
id: TASK-218
title: 5.37 The series you were partway through (2 of 2) — the review, its Inbox row and the frames
status: Ready
depends_on: [TASK-217]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-218 — 5.37 The series you were partway through (2 of 2) — the review, its Inbox row and the frames

## Goal

An Inbox row, *Series you've started · N*, opens a list of those series grouped by when you last read them. On each row you tap *On deck* to queue its next book, or *Skip*. Each choice has an Undo, and the row goes once the list is empty.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.37 The series you were partway through: one review, to On deck (M17; owner intake 2026-12-07), *Where* and *Not drawn yet* bullets. D-218. Feature F-68. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Split, 2 of 2.** TASK-217 built the list (its rows, groups and count), the reviewed record and the route for *On deck*, *Skip* and their undos. This part is the screens. **Its merge ticks 5.37.**
- **Stop and ask at plan time:** a page or a sheet. Proposed: a page, `/books/started`, because the list may run to a hundred series or more. The Inbox row links to it, and so does the Series list (`src/app/books/series/page.tsx`, 5.9c) while the list has rows. The alternative is a sheet over the Inbox, as 5.35's review is (`src/components/QuarterCloseSheet.tsx`).
- **The Inbox row** copies 5.15's *Parked review* and 5.34's *Plan Qn* rows (`src/app/inbox/page.tsx`, `src/lib/inbox.ts`): a `books` badge, *Series you've started · N*, present while N > 0. It joins the Inbox's waiting count. No push, no nudge copy, never red (D-105).
- **Each row:** the series' name with its universe (2.2j's place line, linked as 5.9b links names); *read 3 of 6*; the next book's title and words, estimated counts marked as 2.2b marks them, Unlisted tagged as 1.22 tags it; then *On deck* and *Skip*, each naming the series. A decision's toast reads *Book 2 On deck · Undo* or *Skipped A · Undo*, through the 1.2 Undo stack. The row leaves the list and focus moves to the next row's first button, or to the page heading when none is left.
- **Empty state:** with nothing left, the page says so in the feel pass's caught-up voice (`design/STYLE_GUIDE.md` § 14–§ 16). The Inbox row is gone after a reload.
- Design: `design/mockups.html` gains the list (new screen, proposed `data-id="started"`) and the Inbox row (§ `inbox` or `dashextras`, wherever the Inbox's rows are drawn), at phone, tablet and desktop widths, **before** the code. `design/mockups-index.md` lists them. Screen inventory: `design/mockups-index.md`.
- UX floor: `docs/04-design.md` § 10. The UX floor. Interface rules: `.claude/rules/ui.md`.
- Decisions: D-218, D-105, D-134, D-183. Hard rule 6.
- *From TASK-217 (5.37, PR #436):* the review reads and writes through `/api/books/started`.
  - `GET` answers `{ series, count }`. Each row is a `StartedSeries` (`src/db/queries.ts`): `series_id, name, universe, read, total, book_id, title, words, estimated, unlisted, last_read_on, group`, with `group` one of `this_year | last_year | earlier | no_date`, already in display order.
  - `POST { seriesId, bookId, decision: "on_deck" | "skip" }` answers `{ ok, undo }`. `bookId` is the row's `book_id`. It answers 409, writing nothing, when the series has changed since the list was read or was reviewed already.
  - `DELETE { undo }` is the toast's Undo, 409 once it has moved on.
  - The Inbox row's count is `startedSeriesCount(userId, day)`, and the page's rows are `startedSeries(userId, day)`. Both take the Eastern day (`today()`).
  - A series whose first unread book is Parked is not listed. That is 5.36's *never a book Parked*, which the next-book rule follows (spec review R1). Raise it at the plan gate if the owner wants a Parked book passed over instead.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim. This part proves the browser half. TASK-217 proves the `npm test` half): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with series A (book 1 read in 2025, books 2–3 To read), B
(books 1–2 read, book 3 Unlisted), C (book 1 read, book 2 in 2026-Q4), D
(books 1–3 read), E (`off`, book 1 read, book 2 To read) and F (`tracking`,
book 1 read, book 2 To read), the list holds A with book 2, B with book 3
tagged *Unlisted*, and F, and not C, D or E; A is under *Last year*. *On
deck* on A puts book 2 at the end of On deck, sets A `reading` and takes A
off the list; its Undo puts back all three. *Skip* on F writes no plan or
status row and F stays off the list after a reload; its Undo lists it
again. In the browser (0.11) at 390 and 1280px: the Inbox row opens the
list, each button works by keyboard, nothing resolves to `--danger`, axe
passes.
- [ ] AC-2: Given AC-1's fixture, the Inbox shows one row whose text includes *Series you've started* and the list's count (3). Its badge is `books`. With every series decided, a reload shows no such row, and the Inbox's waiting count drops by one.
- [ ] AC-3: On the list, each row shows the series' name, *read X of Y* from the fixture, and the next book's title. B's row carries the *Unlisted* tag. Rows sit under their group headings in TASK-217's order.
- [ ] AC-4: *On deck* on A shows a toast naming A's book 2 with Undo, and A's row leaves. Focus goes to the next row's *On deck* button. Undo returns A's row to its place. After the last row is decided, the list shows its empty state.
- [ ] AC-5: `design/mockups.html` draws the list (with the groups, a row's *Unlisted* tag and the empty state) and the Inbox row at 360, 834 and desktop. `design/mockups-index.md` lists them with a notes entry citing task 5.37 and D-218.
- [ ] AC-6: The list and the Inbox row meet the UX floor (`docs/04-design.md` § 10): loading and error states drawn (`loading.tsx`, `error.tsx` if it is a page); every button is a real button named for its series, ≥ 44px on a phone row; group headings are headings; contrast holds in light and dark; no computed colour equals `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- The list's query, the reviewed record and the writes (TASK-217).
- A bulk *On deck for all*, or for a whole group (D-218, not chosen).
- Reordering On deck from this page (Status → *Up next* does it, 5.33).
- The finish toast's On deck chip (TASK-216).

## Files likely touched

- `src/app/books/started/page.tsx`, `loading.tsx`, `error.tsx` (new, if a page): the list
- `src/components/StartedSeries.tsx` (new): the rows, their buttons and toasts
- `src/app/inbox/page.tsx`, `src/lib/inbox.ts`: the row and the waiting count
- `src/app/books/series/page.tsx`: the link while the list has rows (if a page)
- `design/mockups.html`, `design/mockups-index.md`: the frames
- `test/e2e/started-series.spec.ts` (new): AC-1's browser half, AC-2 to AC-4, tagged per D-161
- `test/inbox.test.ts`: the row's line and count

## Verification

- Automated: `test/e2e/started-series.spec.ts` at w390-light and w1280-light (plus `@floor` for contrast, size and axe); `test/inbox.test.ts` and `test/inbox.test.tsx`.
- Manual: in `npm run dev` with a series of which book 1 is read and book 2 To read → the Inbox lists *Series you've started*; open it, *On deck* on that series → Status → *Up next* lists book 2 last in On deck; Undo → the row is back.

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
