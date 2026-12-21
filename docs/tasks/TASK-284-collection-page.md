---
id: TASK-284
title: 5.54 Collection: the copies you want and the ones you own (3 of 3) — the Collection page
status: Ready
depends_on: [TASK-280, TASK-282, TASK-283]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-284 — 5.54 Collection: the copies you want and the ones you own (3 of 3) — the Collection page

## Goal

A page in the books nav lists the copies you want and the ones you own, by series, with the gaps showing.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.54 Collection: the copies you want and the ones you own (M17; owner intake 2026-12-18). Feature F-73. D-249. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 3 of 3** (`workflow.splitPolicy: split`). Its merge ticks 5.54.
- **The page** is a new route with `loading.tsx` and `error.tsx`, as `src/app/books/releases` has, and a `NAV_ITEMS` entry (`src/components/nav/items.ts`; a neutral icon). Its tab and format are in the URL. Series open in place, as `SeriesList.tsx` and `SeriesBooks.tsx` do; every name links (5.9b).
- **Each row's verbs:** *Want it* on a gap, *Got it* and *Remove* on a wanted copy, each with an Undo toast, hidden at once and put back on failure (`GotIt.tsx`'s pattern).
- **The row menu and the sheet** gain *I want it on paper* and *I want the audiobook*, gone once that format is owned.
- It is a new page, so it is measured: `docs/02-architecture.md`'s route table, `scripts/perf/budget.json` and the Lighthouse paths gain it (0.14c), and the browser suite's area map (D-173).
- The browser suite is near its ceiling (D-161, 6 min a shard): prove in vitest what vitest can, keep new specs to what needs a browser, and read CI's `e2e-budget` summary.
- Decisions: D-249, D-121, D-120, D-173. Rules: `.claude/rules/ui.md`. Design: TASK-278's Collection frames. Hard rules 4 and 6.
- *From TASK-278 (5.53, PR #508):* the page is *Collection*, `/books/collection`, in the books nav after *Coming out* and before *Add*; it opens on *Want* and *Both*. *Want it* asks the format on *Both* only, and is one tap on *Paper* or *Audiobook*. The format row goes only when a tab is empty on *Both*. *Add a copy* on the sheet gains *I own it · I want it*, which is how you want a nicer edition of a book you own.
- *From TASK-278 (5.53, PR #508):* the other screens' frames don't have *Collection* in their rail, sidebar or tab row yet; add it when the nav item lands. On the mockup's 1024px tablet a tenth books item makes the rail 1094px tall (nine were already 1036px), so *Settings* falls off the frame. The app's `.rail-mid` scrolls: check at 834px that *Search* and *Settings* stay reachable.
- *From TASK-280 (5.53, PR #513):* the sheet's *Add a copy* form is `CopyForm` in `src/components/BookCopies.tsx`, drawn without *I own it · I want it*. `bookDetail` answers `copies` for owned ones alone, so a wanted copy needs its state added there before the sheet can list or hide anything by it.
- *From TASK-282 (5.54, PR #517):* the page reads `collection(tab, { format, today, page })` in `src/db/queries.ts`, one statement: both tabs' counts (`wanted`, `owned`), `series` (each with `owned`, `total` and its books, `state` `own`, `want` or null for a gap), `loose` (the books in no series) and `more`. Its entry in `test/query-budget.test.ts` is 1 query, 1 wave.
- *From TASK-282 (5.54, PR #517):* it answers 50 series or loose books a page (`COLLECTION_PAGE`), and no frame draws a way to the next one: draw it when you build the page.
- *From TASK-282 (5.54, PR #517):* the writes are `/api/books/owned`: POST `{ bookId, format, name, state: "want" }`, PATCH `{ copyId, got: true }` and `{ copyId, remove: true }`, each Undo sending its `change` back. A refusal's 409 carries the words to show. *Got it* on a named copy also takes away an unnamed wanted one (D-260), so refresh the list rather than hide one row.
- *From TASK-283 (5.54, PR #520):* *Add books* has *Want on paper* and *Want the audiobook* (D-261), and `pasted()` in `src/components/AddBooks.tsx` sends a paste to *Want* to `/books/list` because the Collection page isn't there yet: send it to `/books/collection` (the tab *Want*, the format of the paste) once it is.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the browser half):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: with a series of five live books, 1 to 3 owned on paper and 4
wanted on paper, *Own* on *Paper* answers the series with 3 of 5 and books
4 and 5 as gaps, 4 marked wanted; *Want* answers book 4 alone. *Got it* on
4 makes it 4 of 5 and empties *Want*, and Undo restores both. Wanting a
copy changes no `book_status` or `reading_plan` row, and no wanted copy is
in the Library's *Physical* filter or in the sync's `#owned`. A Hardcover
result added to *Want on paper* creates one book with no status and one
wanted copy, and Undo removes both. In the browser (0.11) at 390 and
1280px: the page is reached from the books nav, the tab and the format
survive a reload, *Want it* on a gap moves it to *Want*; axe passes.
- [ ] AC-2: Given nothing owned and nothing wanted, each tab shows its empty state with a way to add.
- [ ] AC-3: Given *Own* on *Paper* for a series with 3 of 5 owned, the row reads *3 of 5 on paper*, opens by keyboard to five books in order, and *Want it* on book 5 marks it wanted without a reload; Undo takes it back.
- [ ] AC-4: The count isn't a meter and nothing on the page fills with `--ready`.
- [ ] AC-5: The Collection page: the UX floor (`docs/04-design.md` § 10) is met: a loading skeleton, the empty and error states, headings in order, 44px targets on the phone, and the tabs a real tab list or links that say which is current; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- Sorting the page (5.48's lists sort; a later idea).
- Comics' collected editions (5.10).
- A dashboard line for it.

## Files likely touched

- `src/app/books/collection/` (new): `page.tsx`, `loading.tsx`, `error.tsx`
- `src/components/nav/items.ts`: the nav item
- `src/components/` (new): the list and its verbs
- `src/components/BookRowMenu.tsx`, `src/components/OwnedToggles.tsx`: *I want …*
- `docs/02-architecture.md`, `scripts/perf/budget.json`: the route
- `test/nav-items.test.tsx`, `test/e2e/collection.spec.ts` (new)

## Verification

- Automated: `test/nav-items.test.tsx`, a component test of the list's states, `test/e2e/collection.spec.ts` (w390-light, w1280-light, axe).
- Manual: in `npm run dev`, open the page from the nav on a phone width → want a gap, tap *Got it* → expected: the count goes up by one; Undo restores it.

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
