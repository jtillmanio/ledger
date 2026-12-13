---
id: TASK-258
title: 5.47 A holder you don't follow isn't a row, and the group lists sort
status: Review
depends_on: [TASK-252]
size: M
model: opus
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 7a11472a
---

# TASK-258 — 5.47 A holder you don't follow isn't a row, and the group lists sort

## Goal

A universe or series you set to *Not following* stops appearing on Progress just because something inside it is followed, and Progress, Series, Universes and Shelves can each be sorted, with today's order one choice away.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.47 A holder you don't follow isn't a row, and the group lists sort (M17; owner intake 2026-12-12). D-227 (1), (2); **amends D-224 (1)** as TASK-249's plan gate settled it. Depends on 5.41 (done), 5.43 (TASK-252, which changes `progressRows` too: build after it merges), 2.2e (done). Feature F-69. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Today, the holder:** `progressRows` (`src/db/queries.ts`) works out each books level's `own_section` (`book_rows`), then `pulled` draws the series and universe holding any level in the middle "whatever its own follow, `off` included" (TASK-249's plan gate). The progress views read `off` as `follow_state` NULL, the same as no follow row, so `book_rows.follow_state` can't tell them apart: read `series_follows` / `universe_follows` for `state = 'off'` (as `bookFollows`' `off` set does, a little above `progressRows`).
- **The change, the holder:** `pulled` leaves out a series or universe followed `off`. What it held is then a root, or nests under the next holder out that is drawn: `placed` already joins `up_series` and `up_universe` separately, so a subseries whose series is `off` falls through to its universe. An `off` level still appears through its own `own_section` (*Completed* needs no follow, D-109). A holder with no follow row, or `tracking`, rolls up as before.
- **Today, the order:** Progress: `ORDER BY l.last_on DESC NULLS LAST, l.name, l.kind, l.id`, and `ProgressRows` nests by `parentId`. Series (`seriesList`) and Universes (`universesList`): in progress, then not started, then completed, then by name. Shelves (`shelfList`): `lower(name)`. The Library's sort is `src/lib/library-sort.ts` (`SORTS`, `SORT_INFO`, `parseSort`, the dropdown's choices) drawn by `src/components/BookSort.tsx`, carried in `?sort=` and `?dir=` (2.2e, D-110).
- **The change, the order:** a *Sort* dropdown in the Library's pattern on `/progress`, `/books/series`, `/books/universes` and `/books/shelves`, with the group sorts: the list's default first (*Recently read* on Progress, *In progress first* on Series and Universes, *Name* on Shelves), then *Recently read*, *Name*, *Most read* (read ÷ total, highest first), *Fewest left* (total less read, fewest first), each reversible as the Library's sorts are. Progress sorts each section's roots, and each parent's nested rows among themselves; the comics rows (runs, tracks) sort with the books rows. Kept in the URL beside `?medium=` (Progress) and `?show=` (Series, Universes); nothing stored (hard rule 2). Share the dropdown with the Library rather than copying it: 5.48 (TASK-259) reuses it for the book lists.
- Design: `design/mockups.html` § `progress`, § `series` (the Series list), § `universes`, § `shelves` (screen ids as `design/mockups-index.md` lists them; the Library's *Sort* chip and dropdown in § `blist` is the pattern). The mockup draws the dropdown on the four lists at 390 and 1280px before it is built (`ui.redrawFiles`). STYLE_GUIDE §17.7 (Progress rows).
- Decisions: D-227, D-224, D-109, D-110, D-118, D-119. Hard rules 2, 4, 6.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with universe U set *Not following* (`off`) holding series S
followed `reading` (book 1 read, book 2 To read), `progressRows` lists S
under *In the middle of* as a root and lists no U row; with U `tracking`
instead, U holds S as 5.41 built; with series D `off` in universe C
`tracking`, D's subseries W followed `reading` nests under C and no D row
is listed. `progressRows`, `seriesList`, `universesList` and `shelfList`
sorted by *Name* list their rows A–Z, by *Fewest left* by total less
read, ascending, by *Most read* by read ÷ total, descending, and with no
sort named in today's order. In the browser (0.11) at 390 and 1280px: on
`/progress`, `/books/series`, `/books/universes` and `/books/shelves`
the *Sort* dropdown names the list's default first; choosing *Name*
reorders the rows and puts `sort=name` in the URL; choosing the default
puts back today's order; axe passes.
- [x] AC-2: Given U `off` with no followed level under it and every book read, U is still listed under *Completed* (its own section), and given U with no follow row holding S as in AC-1, U holds S (only a stored `off` stops the roll-up).
- [x] AC-3: Given Progress sorted by *Name*, a parent's nested rows are A–Z among themselves under it, and *Waiting for the next one* (TASK-252) and *On hold* sort the same way; a sort name the list doesn't know falls back to its default, as `parseSort` does for the Library.
- [x] AC-4: The four lists meet the UX floor (`docs/04-design.md` § 10): the dropdown's chip names the sort and its direction in text (*Sort: Name, A to Z*), opens and chooses by keyboard, has a 44px target on the phone, and nothing resolves to `--danger`.

## Out of scope

- Sorting the book lists (Status' tabs, an author's page, Coming out): 5.48, TASK-259.
- Cascading *Not following* down a universe's series (not chosen, D-227).
- Storing a sort choice; the URL is the only memory, as the Library's.
- Changing which sections exist or what each counts (TASK-252 owns *Waiting*).

## Files likely touched

- `src/db/queries.ts`: `progressRows` (`pulled` skips an `off` holder; the order), `seriesList`, `universesList`, `shelfList` (the order)
- `src/lib/library-sort.ts` (or a sibling `src/lib/list-sort.ts`): the group sorts and their parsing
- `src/components/BookSort.tsx`: made general for a list's own sorts
- `src/app/progress/page.tsx`, `src/app/books/series/page.tsx`, `src/app/books/universes/page.tsx`, `src/app/books/shelves/page.tsx`: read `?sort=`/`?dir=`, draw the dropdown
- `design/mockups.html`, `design/mockups-index.md`: the dropdown on the four lists

## Verification

- Automated: `test/progress-page.test.ts` (the `off` holder, AC-1's first half, AC-2, AC-3), `test/library-sort.test.ts` or a new `test/list-sort.test.ts` (the group sorts on the four queries), `test/e2e/progress.spec.ts`, `test/e2e/series.spec.ts`, `test/e2e/universes.spec.ts` and `test/e2e/shelves.spec.ts` (the dropdown at w390-light and w1280-light, axe).
- Manual: in `npm run dev`, set a universe holding a series you're reading to *Not following* → on `/progress` the series stands alone; on each of the four lists choose *Name*, then the default → the order changes and comes back.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The group lists' dropdown landed in its own `ListSort.tsx`, driven by `list-sort.ts` and `listOrder`, not in `BookSort.tsx` as TASK-259's Context says; two URL and label choices 5.48 can take or leave → docs/tasks/TASK-259-book-lists-sort.md § Context
- The `/progress` row says D-227's holder rule and the *Sort* (approved at plan) → docs/02-architecture.md § 5. Routes and data access (done in this PR)
- The `/books/series` and `/books/shelves` rows could say their *Sort* too (not approved at plan; the follow-ups check) → docs/OWNER-CHECKLIST.md § Approvals from follow-ups (queued for approval)
- `test/progress-lib.test.ts` was listed in the plan but needed no change (spec-reviewer) → not tracked: `progressHref` now calls `listHref`, which `test/list-sort.test.ts` covers
- AC-3's unknown sort is asserted on `parseListSort`, not through a page (test-auditor) → not tracked: every page parses through it, and ui-verifier checked `?sort=bogus` and `?dir=bogus` in the browser
- *Recently read*'s lateral per row on Series, Universes and Shelves (schema-reviewer) → not tracked: it runs only when that sort is chosen, and `test/query-budget.test.ts` passes
- A universe set *On hold* that holds a series being read is drawn under *In the middle of* (ui-verifier) → not tracked: 5.41's rule (D-224), a tree takes the most active section of what it holds

## Plan

Approved by the owner, recommendations included (2026-12-12, "approve plan with recommendations").

**Steps**
1. **The `off` holder.** In `progressRows`, `pulled` leaves out a series with a `series_follows` row `state = 'off'` and a universe with a `universe_follows` row `state = 'off'` (`NOT EXISTS`, as `finishOffer` reads `off`). `shown` and `placed` are unchanged, so what an `off` holder held is a root or nests under the next drawn holder out (`up_universe`). Docstring and the step's comment say so (D-227 (1), amending D-224 (1)).
2. **The group sorts** in a new `src/lib/list-sort.ts`, shared by the four lists and ready for 5.48: one table of sorts (`in-progress` *In progress first*, `recent` *Recently read*, `name` *Name*, `most-read` *Most read*, `fewest-left` *Fewest left*), each with its opening direction and the words for both (*A to Z · Z to A*, *Most recent first · Oldest first*, *Most read first · Least read first*, *Fewest left first · Most left first*, *In progress first · Completed first*); each list's own order of them, default first (Progress: recent, name, most-read, fewest-left; Series and Universes: in-progress, recent, name, most-read, fewest-left; Shelves: name, recent, most-read, fewest-left); `parseListSort(list, sort, dir)` (an unknown sort or dir is the list's default, as `parseSort`); `listHref(list, params, sort, dir)` (the default sort and its own direction left out of the URL, `?medium=`/`?tab=`/`?show=` kept); `listSortChoices`, `listSortChipText`, `listSortChipName` (*Sort: Name*, named *Sort: Name, A to Z*). `library-sort.ts` exports its `midSentence` for reuse; nothing of the Library's behaviour changes.
3. **The order in SQL.** `progressRows(userId, sort?, dir?)`, `seriesList(userId, show, sort?, dir?)`, `universesList(...)`, `shelfList(userId, sort?, dir?)` each end in `ORDER BY ${sql.unsafe(order)}`, the string built from a whitelist as `libraryOrder` is: key with `(key IS NULL)` first (nothing read sorts last either way), then today's tie-break ascending. No sort named is today's exact `ORDER BY`. *Most read* `read::numeric / NULLIF(total, 0)`; *Fewest left* `GREATEST(total - read, 0)`; *Recently read* the latest dated finish over the list's live books (`book_reads`, a lateral per row; Progress already has `last_on`); *Name* `lower(name)`; *In progress first* reversed puts the buckets the other way, names still A to Z. Progress' one `ORDER BY` covers books and comics rows together, so each section's roots and each parent's children (kept in list order by `nestRows`) are sorted.
4. **The dropdown.** `BookSort.tsx` gains `ListSort({ list, params, sort, dir })`, a client component through the same `ChipMenu` (choices built in the browser, D-175). Each list draws it in its own `div.filters` row (role group *Order*), under the medium chips on Progress, under *Started · All* on Series and Universes, under the lede on Shelves: the chip rows scroll sideways and would clip the menu, and a 360px row has no room for it. Not drawn on the empty slates.
5. **The links keep the sort.** `progressHref(tab, medium, sort?, dir?)` so the tabs and medium chips keep it; the *Started · All* chips likewise (`SERIES_HREF`/`UNIVERSES_HREF` become functions of the sort). The *Series · Universes* tabs don't carry it.
6. **Pages** read `?sort=`/`?dir=` (first value of an array), parse per list, pass to query and component. **Loading skeletons** of the four gain the sort row (`sk-chip sk-dd`), so the skeleton-size tests still hold.
7. **Mockup**: the *Sort* row on `progress`, `series`, `universes`, `shelves` at the phone (390/360) and desktop frames; the `progress` note's "*Not following* included" sentence rewritten to D-227's rule; `mockups-index.md`'s four lines. `docs/02-architecture.md`'s `/progress` row likewise (approved at plan).

**Files**: `src/db/queries.ts`; `src/lib/list-sort.ts` (new); `src/lib/library-sort.ts` (export `midSentence`, not listed); `src/lib/progress.ts` (`progressHref` keeps the sort, not listed); `src/components/BookSort.tsx`; `src/components/SeriesList.tsx`, `UniversesList.tsx`, `ShelfList.tsx` (draw the row; not listed, the pages render through them); the four `page.tsx`; the four `loading.tsx` (not listed: the skeleton is the loaded size); `src/app/globals.css` only if the row needs spacing (not listed); `design/mockups.html`, `design/mockups-index.md`; `docs/02-architecture.md` (not listed: its `/progress` row says the old rule). Tests: `test/progress-page.test.ts`, `test/list-sort.test.ts` (new), `test/progress-lib.test.ts`, `test/e2e/progress.spec.ts`, `series.spec.ts`, `universes.spec.ts`, `shelves.spec.ts`.

**Test strategy**
- AC-1 (holder half), AC-2: `test/progress-page.test.ts` § the outermost holder: U `off` holding S reading → S a middle root, no U row; U `tracking` → U holds S; D `off` in C `tracking`, W reading → W under C, no D row; U `off`, nothing followed, every book read → U in Completed; U with no follow row holds S. The old "a universe set Not following still holds a series" test is rewritten to the new rule.
- AC-1 (sort half), AC-3: `test/list-sort.test.ts`: fixtures with distinct names, read and totals; each of the four queries by *Name* (A–Z and reversed), *Fewest left*, *Most read*, *Recently read*, and with no sort equal to today's order; Progress by *Name*: a parent's children A–Z under it, On hold and Waiting sorted too, comics rows among the books rows; `parseListSort` unknown sort/dir → default, a sort another list has (`in-progress` on Shelves) → default; `listHref` omits the default.
- AC-1 (browser), AC-4: one test in each of the four specs at `@at-w390-light` and `@at-w1280-light`: the chip names the default (*Sort: Recently read* / *In progress first* / *Name*), accessible name with its direction; opened by keyboard (Enter, ArrowDown), *Name* chosen → `sort=name` in the URL and the rows A–Z; the default chosen → today's order and no `sort=`; 44px chip on the phone; axe; nothing `--danger`. Skeleton-size tests updated for the new row.

**Risks / open questions** (recommendations taken): size is 13 source files and 7 tests, over the split line; kept whole because 5.47 is one roadmap item with one **Check:** (the holder change is ~10 lines, three of the files are skeletons, two the mandated redraw). Sort words for the group lists are *A to Z* (AC-4's), the Library keeps its *A–Z*. Ties sort A to Z in every sort and direction. The `pulled` change can't make a tree lose its section: an `off` holder with its own section is still drawn by it.

**Follow-ups** (approved at plan): none yet beyond the architecture row in step 7.

**Revisions during implementation** (within the approved recommendations; each named in the PR):
1. `ListSort` is its own component, `src/components/ListSort.tsx`, not an export of `BookSort.tsx`: `test/ci-scope.test.ts` maps `BookSort` to the books area (D-173), and `/progress` is shared. Both draw the same `ChipMenu`.
2. A choice in the dropdown names its sort in the URL even when it is the default (`?sort=name` on Shelves): the Check's "choosing *Name* … puts `sort=name` in the URL" holds on Shelves too, where *Name* is the default. The tabs and chips still leave a default sort out.
3. *In progress first* is both a sort and its ascending direction's words, so its direction line isn't listed twice (a duplicate label and React key); *Completed first* is the reverse, and the chip reads *Sort: Completed first* then.
4. Tests not listed: `test/query-budget.test.ts` (the Shelves page now takes `searchParams`), `test/series-list.test.tsx` and `test/universes-list.test.tsx` (their skeletons draw the *Sort* chip).

## Review log

Verify R1 FAIL(3: ci-scope mapped `BookSort` to books, two skeleton chip counts) → R2 PASS | Browser R1 FAIL(2: *In progress first* listed twice in the menu) → R2 PASS | Schema R1 APPROVE (2 MINOR: a comment, answered; the laterals, not tracked) | Spec R1 APPROVE | Audit R1 PASS (21 of 30 sort cases and every e2e test fail on base; the AC-2 tests are guards) | UI R1 PASS (6 viewports; Shelves' chip by e2e only, the dev data has no shelves) | CI run 49072324673 green | Claude PR review: no issues

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 1 (AC-1 browser: the duplicate menu label on Series and Universes)
- Plan revisions after approval: 4
