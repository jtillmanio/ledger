---
id: TASK-218
title: 5.37 The series you were partway through (2 of 2) — the review, its Inbox row and the frames
status: Review
depends_on: [TASK-217]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 85fb7fb0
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

- [x] AC-1 (roadmap **Check:**, verbatim. This part proves the browser half. TASK-217 proves the `npm test` half): (proposed; the owner agrees it by merging or edits it first)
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
- [x] AC-2: Given AC-1's fixture, the Inbox shows one row whose text includes *Series you've started* and the list's count (3). Its badge is `books`. With every series decided, a reload shows no such row, and the Inbox's waiting count drops by one.
- [x] AC-3: On the list, each row shows the series' name, *read X of Y* from the fixture, and the next book's title. B's row carries the *Unlisted* tag. Rows sit under their group headings in TASK-217's order.
- [x] AC-4: *On deck* on A shows a toast naming A's book 2 with Undo, and A's row leaves. Focus goes to the next row's *On deck* button. Undo returns A's row to its place. After the last row is decided, the list shows its empty state.
- [x] AC-5: `design/mockups.html` draws the list (with the groups, a row's *Unlisted* tag and the empty state) and the Inbox row at 360, 834 and desktop. `design/mockups-index.md` lists them with a notes entry citing task 5.37 and D-218.
- [x] AC-6: The list and the Inbox row meet the UX floor (`docs/04-design.md` § 10): loading and error states drawn (`loading.tsx`, `error.tsx` if it is a page); every button is a real button named for its series, ≥ 44px on a phone row; group headings are headings; contrast holds in light and dark; no computed colour equals `--danger`; screenshots at each `ui.viewports` width.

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

- The started-series review is a page (`/books/started`), not a sheet over the Inbox: a decisions-log row (approved at plan) → `docs/review/decisions.md` § D-219
- The development database (`.env`) is behind main: it lacks 5.34's `quarter_planned` and this task's `started_series`, so the Manual step in `npm run dev` needs `npm run db:migrate` and `npm run db:views` against it first (the UI walk ran on the TEST database instead) → not tracked: the owner's local database, not repo work; named in the PR and the final report
- The `capture` tablet frame's *Plan Q1 2027* row (TASK-212) still draws its button 44px, where the code draws 32px from 768px, the mismatch this task fixed on the row beside it (spec review R2) → not tracked: a drawing nit in another task's row; the code is what runs, and the next redraw of that frame picks it up

## Plan

Approved 2026-12-08 (owner: "approve plan with recommendations"; implemented on Opus at the owner's word).

**A page, not a sheet** (the plan-time question): `/books/started`, because the list may run past a hundred
series. Reached from the Inbox row and, while the list has rows, a grey line on the Series list.

Steps:
1. Mockups first: `design/mockups.html` gains `data-id="started"`: 360px (*This year*, *Last year*, an
   *Unlisted* row), 360px after a decision (toast), 360px caught-up empty state, 834px and desktop; the
   `capture` screen's first 360/834/desktop frames gain the *Series you've started* row; the `series` list
   frames gain the grey line. `design/mockups-index.md` lists them, notes citing 5.37 and D-218.
2. `startedSeries` also answers the universe's id (a join in the query, no view change), so the universe links.
3. `src/lib/inbox.ts`: `startedSeriesLine(n)`, *3 series to decide*.
4. `src/app/inbox/page.tsx`: `startedSeriesCount` in the one `Promise.all`; the row (`books` badge,
   **Review** → `/books/started`) while N > 0, counted in the waiting count. No push, no nudge, never red.
5. `/books/started`: `page.tsx`, `loading.tsx`, `error.tsx`; `src/components/StartedSeries.tsx` draws the
   groups (`h2`) and rows (*Universe · Series* linked, *read 3 of 6*, next title and words, `~` estimated,
   grey *Unlisted*), *On deck* and *Skip* named for the series, 44px on a phone. A decision's toast
   (*‹Book› On deck* / *Skipped ‹Series›*, Undo through 1.2); the row leaves, focus to the next row's *On
   deck* or the `h1`; Undo puts it back in place. Empty: *All caught up.* with one action.
   `src/app/globals.css` for the rows.
6. Series list (`src/app/books/series/page.tsx`, `src/components/SeriesList.tsx`): *Review N series you've
   started →* while N > 0.
7. `docs/02-architecture.md` § routes: `/books/started`.

Tests: `test/e2e/started-series.spec.ts` (A–F as in the Check; AC-1 browser half, AC-3, AC-4 at w390 and
w1280, keyboard, no `--danger`, axe; AC-6 `@floor` contrast, 44px, screenshots); `test/inbox.test.ts`
(AC-2: the row and count against the TEST database, the waiting count by one);
`test/started-series-screens.test.tsx` (new; focus hand-off, toast copy, Undo back in place, empty state,
named buttons); the Inbox-rendering tests' query mocks gain `startedSeriesCount`
(`test/inbox.test.tsx`, `test/plan-reminder.test.ts`, `test/quarter-close-screens.test.ts`);
`test/query-budget.test.ts` (`/inbox` 7, `/books/series` 3, `/books/started` 1). AC-5 by spec-reviewer.

Risks: the browser suite's database may already list series of its own: the spec marks those reviewed for its
run and deletes its rows after, so counts are exact and the data is left as found.

Size: ~16 files, past 8, kept whole: already the second half of a split, UI only (no schema), and half the
files are one-line mock or budget edits.

Plan revisions after approval (both small guards the new screen trips, found in Phase 2):
1. `docs/review/copy-pass.md` gains a `## \`started\`` section (*No strings to change, built after the copy
   pass*): `test/copy-pass.test.ts` requires every screen in the index to have a section or be listed not built.
2. `test/perf.test.ts`'s `UNMEASURED` lists `/books/started` with its reason (its only links are drawn only while
   it lists a series, so no perf tap has a link that is always there); every page must be measured or listed.
   `docs/02-architecture.md`'s performance and query budget prose say the same.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 FAIL (shard plan lacked the new spec; perf.test pinned the unmeasured list) → R2 PASS → R3 PASS → R4 PASS (170 files, 3,409 tests; e2e started-series + series 44 passed)
- CI R1 FAIL (series.spec skeleton offset at w360/768/1024/1280: the Series line under the chips moved the list) → line moved under the list → CI R2 PASS (10/10 shards, tests, Vercel)
- Spec R1 CHANGES (AC-1 keyboard at 1280 untested; tablet Inbox row drawn 44px) → R2 APPROVE
- Schema R1 APPROVE (2 minor: `deleted_at` on the books join, sentinel cleanup; both taken) → R2 APPROVE
- Audit R1 PASS (AC-1–AC-4, AC-6 proven; AC-5 by spec review)
- UI R1 NOT RUN (development database behind main) → R2 PASS on the TEST database, every `ui.viewports` width, light and dark

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 4 (1 FAIL) + 2 CI rounds (1 FAIL)
- Review rounds: 2
- First-pass AC FAILs: 2 (AC-1 keyboard at 1280; AC-5 tablet frame)
- Plan revisions after approval: 2
