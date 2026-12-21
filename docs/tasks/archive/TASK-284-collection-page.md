---
id: TASK-284
title: 5.54 Collection: the copies you want and the ones you own (3 of 3) — the Collection page
status: Done
depends_on: [TASK-280, TASK-282, TASK-283]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 8af50f7a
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the browser half):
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
- [x] AC-2: Given nothing owned and nothing wanted, each tab shows its empty state with a way to add.
- [x] AC-3: Given *Own* on *Paper* for a series with 3 of 5 owned, the row reads *3 of 5 on paper*, opens by keyboard to five books in order, and *Want it* on book 5 marks it wanted without a reload; Undo takes it back.
- [x] AC-4: The count isn't a meter and nothing on the page fills with `--ready`.
- [x] AC-5: The Collection page: the UX floor (`docs/04-design.md` § 10) is met: a loading skeleton, the empty and error states, headings in order, 44px targets on the phone, and the tabs a real tab list or links that say which is current; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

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

- Split: the row menu's and the sheet's *I want it on paper · I want the audiobook* (and *I don't want …*, which needs wanted state in the Library query), *Add a copy*'s *I own it · I want it*, the sheet's *Wanted* tag and `bookDetail`'s wanted copies, and the Want tab's empty line about the Library's ⋯ (split approved at plan, under the owner's advance "approve plan with recommendations"; its own item since Revision 2) → docs/05-roadmap.md § 5.54b (new)
- The development database lacks migration 0057 (`book_copies`), so `npm run dev` shows the Collection's error state → not tracked: already tracked in docs/OWNER-CHECKLIST.md § Actions from follow-ups (*Bring the development database up to date*)

## Plan

_Approved 2026-12-20 (owner: "approve plan with recommendations")._

**Split (`workflow.splitPolicy: split`).** The page with the row menu's and the sheet's *I want …* is ~22 files and touches the data layer (the Library query and `bookDetail` need wanted state for *I don't want it on paper* and the sheet's grey *Wanted* tag). This task builds the page; a fourth part of 5.54 (a note under the roadmap entry for `/new-task 5.54`: in roadmap mode Claude writes no task file for new work) takes `BookRowMenu`'s *I want it on paper · I want the audiobook*, the sheet's *Want* line, `CopyForm`'s *I own it · I want it* and `bookDetail`'s wanted copies. 5.54 stays open until that part merges. Still over 8 files: most are the one-line registrations a new route needs (0.14c, D-173).

**Steps**
1. Tests first: `test/nav-items.test.tsx` (Collection after *Coming out*, before *Add*, neutral icon, current on `/books/collection` in every bar); `test/collection-page.test.tsx` (new; `test/collection.test.ts` is TASK-282's query test): the URL parse, the list's states, *3 of 5 on paper*, gaps in order, *Want* rows, the empty states (format row only off on *Both*), no meter and nothing `--ready`; `test/e2e/collection.spec.ts` (new, `@area: books`): from the books nav at 390 and 1280px, tab and format survive a reload, *Want it* on a gap moves it to *Want*, axe.
2. `src/lib/collection.ts` (new): `?tab=want|own`, `?format=paper|audio|both` (default *Want*, *Both*), `?page=n`; `collectionHref`.
3. `src/app/books/collection/{page,loading,error}.tsx` (new): reads `collection()`; head with *Add a book* (Add books on *Want* in the format); *Want · Own* as links with counts and `aria-current`; *Paper · Audiobook · Both* chips; the lede; the empty states as drawn; *More* to the next page.
4. `src/components/Collection.tsx` (new, server-safe: the head, tabs, chips, empty states and pages, so vitest draws them) and `src/components/CollectionList.tsx` (new, client): *Own*'s series rows (the name links to the series, the count is the `aria-expanded` button opening an `<ol>` of its books in order), gaps with *Want it* (on *Both*, a menu *On paper · The audiobook*), wanted rows with *Got it* and a `⋯` *Remove*; every verb through `sendCopies`/`undoCopy` with an Undo toast, hidden at once, put back on failure, then `router.refresh()` (D-260).
5. `src/components/nav/items.ts`, `src/components/nav/Icons.tsx`: `books-collection`, Lucide `package` (neutral).
6. `src/app/globals.css`: the mockup's `cp-*` rules, tokens only.
7. `src/components/AddBooks.tsx` `pasted()`: a *Want* paste lands on the Collection's *Want* in its format (`test/paste-books.test.tsx` pinned the Library).
8. Measured: `scripts/perf/routes.mjs`, `scripts/perf/budget.json` (`collection`, `releases`' ceiling until CI measures it), `docs/02-architecture.md` (route table, performance budget), `scripts/lib/ci-scope.mjs` (`Collection`, `CollectionList` in the books components), `test/query-budget.test.ts` (`/books/collection`: 1 query, 1 wave).
9. `design/mockups.html`, `design/mockups-index.md`: every other books frame's tab row, rail and sidebar gains *Collection* (TASK-278's note); check the app's rail at 834px.

**Test strategy:** AC-1's browser half → `test/e2e/collection.spec.ts`; its `npm test` half is TASK-282's and TASK-283's tests (`test/collection.test.ts`, `test/book-copies.test.ts`, `test/add-book.test.ts`), re-run here. AC-2, AC-3, AC-4 → `test/collection-page.test.tsx` (AC-3's keyboard and *Want it* also in the spec). AC-5 → the spec's axe and the ui-verifier walk at every `ui.viewports` width, light and dark.

**Revision 1 (after approval):** `Collection.tsx` split out of the page so its states are tested in vitest; `paste-books.test.tsx` and `query-budget.test.ts` join because they pin the paste's landing and every page's query budget; *Want it*'s name is *Want it: <title> on paper* (axe `label-content-name-mismatch` on the mockup's *Want <title> on paper*). The icon is Lucide `archive`, the mockup's box (step 5 said `package`). The *Want* slate leaves out the mockup's *or choose I want it on paper from a book's ⋯ in the Library* until that item exists (the fourth part puts it back). Spec review R1 adds `test/loading-states.test.tsx` (the route's skeleton), the error state's test, and `design/mockups-index.md` and `mockups.html` showing what ships.

**Revision 2 (close-out, from the follow-ups check):** the fourth part is a new roadmap item, 5.54b, with its own proposed **Check:**, not a note under 5.54. 5.54 already has task files and its **Check:** proves none of that work, so a task copying it could pass without building any (`classify.md` destination 4, as 5.34b, 5.35b and 5.45b). 5.54 is therefore ticked here instead of staying open. `test/e2e/mockup-tablet.spec.ts` joins: it pinned the mockup's books rail.

**Risks:** the e2e budget (one spec, few tests); the rail's height at 834px.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 FAIL(1: e2e-shards imbalance 1.038, no shard times for the new spec) → R2 PASS (shard-time estimates) → R3 PASS (after *Try again*'s size) → R4 PASS (rebased on #521: 213 files, 4723 tests)
- Browser, local: R1 FAIL(2: axe label-content-name-mismatch on *Want it*; the nav's aria-current count took in the Want tab) → R2 PASS at w390, w360 and w1280
- Audit R1 PASS (note: the nav test ran no axe at 390px → added)
- Spec R1 CHANGES(4: loading-states, the error test, mockups-index, mockups.html's nav) → R2 APPROVE
- UI R1 BLOCKED: the development database lacks migration 0057 (`book_copies`), so only the error state showed; *Try again* was 41px on a phone → fixed (`cp-retry`)
- UI R2, on the test database at every `ui.viewports` width, light and dark: CHANGES (a book's title link was 19px tall → fixed at 24px, with a check in the floor test; *Got it* answered 500 because the walk's seed had no `users` row, not a defect) → R3 PASS (*Got it* and its Undo at 390 and 1280px, the title links at 360, 390, 768 and 1280px)
- Follow-ups check R1 CHANGES (the split needed its own roadmap item) → R2 APPROVE
- CI R1 cancelled by the next push; R2 FAIL(1: `mockup-tablet.spec.ts` pinned the books rail to nine screens) → fixed → R3 PASS (every width, light and dark)
- PR review (Claude) CHANGES(1: an inherited name such as constructor, given as the format in the URL, was read as a format) → fixed, with a test → verify R5 and CI R4 PASS

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 5
- Review rounds: spec 2, audit 1, UI 3
- First-pass AC FAILs: 1 (AC-1: axe on *Want it*'s name)
- Plan revisions after approval: 2
