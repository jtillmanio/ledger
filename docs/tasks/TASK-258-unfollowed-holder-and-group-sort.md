---
id: TASK-258
title: 5.47 A holder you don't follow isn't a row, and the group lists sort
status: Ready
depends_on: [TASK-252]
size: M
model: opus
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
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
- [ ] AC-2: Given U `off` with no followed level under it and every book read, U is still listed under *Completed* (its own section), and given U with no follow row holding S as in AC-1, U holds S (only a stored `off` stops the roll-up).
- [ ] AC-3: Given Progress sorted by *Name*, a parent's nested rows are A–Z among themselves under it, and *Waiting for the next one* (TASK-252) and *On hold* sort the same way; a sort name the list doesn't know falls back to its default, as `parseSort` does for the Library.
- [ ] AC-4: The four lists meet the UX floor (`docs/04-design.md` § 10): the dropdown's chip names the sort and its direction in text (*Sort: Name, A to Z*), opens and chooses by keyboard, has a 44px target on the phone, and nothing resolves to `--danger`.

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
