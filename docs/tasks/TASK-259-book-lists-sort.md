---
id: TASK-259
title: 5.48 The book lists sort, as the Library does
status: Review
depends_on: [TASK-258]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 85940cb3
---

# TASK-259 — 5.48 The book lists sort, as the Library does

## Goal

Status' *In flight* and *Done*, an author's page and *Coming out* can each be sorted with the Library's sorts, and each list's own order stays the default, one choice away.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.48 The book lists sort, as the Library does (M17; owner intake 2026-12-12). D-227 (2). Depends on 2.2e (done) and 5.47 (TASK-258, which shares the dropdown). Feature F-70. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Today:** `booksInFlight` (Reading before Listening, then title), `booksDone` (Read before DNF, the latest finish first), `authorPage` (the books by year, drawn by `GroupingBooks`) and `wantedReleases` (*Out now*, a group per month, *No date yet*) in `src/db/queries.ts` each have one `ORDER BY`. The Library's order is `libraryOrder(sort, dir)` over `LIBRARY_KEYS` (same file), with `SORTS`/`SORT_INFO` in `src/lib/library-sort.ts` and the dropdown in `src/components/BookSort.tsx` (made general by TASK-258).
- **The change:** each of the four takes the dropdown with the Library's sorts that apply (`series`, `title`, `author`, `length`, `published`, `finished`), less one every row shares (*Author* on an author's page), and its order today first as the named default: *Reading first*, *Latest finish*, *By year*, *Release date*. Any other sort lists one flat list (no month or year headings), each row keeping its date; the default puts the groups back. In the URL beside `?tab=`; nothing stored (hard rule 2). Reuse `libraryOrder`'s keys rather than writing a second ordering.
- **Not sorted** (D-227): *Up next*, *Listen next*, a series page, Top books, a shelf's books.
- Design: `design/mockups.html` § `status` (In flight, Done), § `author`, § `releases`; the Library's *Sort* in § `blist` is the pattern. The mockup draws the dropdown on the four lists at 390 and 1280px before it is built (`ui.redrawFiles`).
- Decisions: D-227, D-110. Hard rules 2, 6.
- *From TASK-258 (5.47, PR #475):* the group lists' dropdown is not in `BookSort.tsx` after all: it is `src/components/ListSort.tsx` (its own file, since `test/ci-scope.test.ts` maps `BookSort` to the books area and `/progress` is shared, D-173), driven by `src/lib/list-sort.ts` (`LIST_SORTS`, `LIST_SORT_INFO`, `LIST_CHOICES` per list, `parseListSort`, `listHref`, `listSortChoices`, `listSortChipText`/`listSortChipName`), and ordered in SQL by `listOrder(sort, dir, cols)` in `src/db/queries.ts` beside `libraryOrder`. The Library's `BookSort` is unchanged; `library-sort.ts` now exports `midSentence`. Two choices 5.48 can take or leave: a dropdown choice names its sort in the URL even when it is the default (so choosing the default is visible as `?sort=<default>`; tabs and chips leave it out), and a direction whose words equal a sort's label (*In progress first*) is not listed twice.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
`npm test`: `booksInFlight`, `booksDone`, `authorPage` and
`wantedReleases` sorted by *Title* list A–Z and by *Length* longest
first, as `libraryOrder` orders them; an author's page offers no
*Author* sort; with no sort named each returns today's order. In the
browser (0.11) at 390 and 1280px: on Status' *In flight* and *Done*, an
author's page and `/books/releases` the *Sort* dropdown names the list's
default first; choosing *Title* lists the rows A–Z and puts `sort=title`
in the URL, and *Coming out* then has no month headings; choosing the
default puts back today's order and its groups; *Up next* has no *Sort*;
axe passes.
- [x] AC-2: Given Status on *Done* sorted by *Title*, switching to *In flight* opens it on its own default (a sort belongs to the tab it was chosen on), and the *Listened* chip (`format=audio`) keeps the sort.
- [x] AC-3: The four lists meet the UX floor (`docs/04-design.md` § 10), as TASK-258's AC-4: the chip names the sort and its direction in text, opens and chooses by keyboard, a 44px target on the phone, nothing resolves to `--danger`.

## Out of scope

- The group lists (TASK-258).
- *Up next* and *Listen next* (your order, D-227).
- A sort on a series page, Top books or a shelf's books.

## Files likely touched

- `src/db/queries.ts`: `booksInFlight`, `booksDone`, `authorPage`, `wantedReleases` take a sort
- `src/lib/library-sort.ts`: which sorts each list offers, its default's name
- `src/app/books/status/page.tsx`, `src/components/StatusTabs.tsx`: the dropdown on *In flight* and *Done*
- `src/app/books/authors/[id]/page.tsx`, `src/components/GroupingBooks.tsx`: the author page's dropdown, flat when sorted
- `src/app/books/releases/page.tsx`: the dropdown, flat when sorted
- `design/mockups.html`, `design/mockups-index.md`: the dropdown on the four lists

## Verification

- Automated: `test/status.test.ts`, `test/author-universe-pages.test.ts`, `test/releases.test.ts` (the sorts on each query); `test/e2e/status.spec.ts`, `test/e2e/author-universe.spec.ts`, `test/e2e/releases.spec.ts` (the dropdown at w390-light and w1280-light, axe).
- Manual: in `npm run dev`, on *Done* choose *Title* → A–Z; on Coming out choose *Title* → one list, then *Release date* → the months come back.

## Follow-ups

- The `/books/status`, `/books/releases` and `/books/authors/[id]` rows name the *Sort* (approved at plan) → docs/02-architecture.md § 5. Routes and data access (done in PR #476)
- The mockup's status screen has no books *Done* frame at desktop, so *Done*'s *Sort* is drawn on its 360 frames and *In flight*'s at 360, 834 and desktop (ui-verifier: placement matches) → not tracked: drawing a new desktop frame is the design tool's, and the built page is walked at every width
- At 360px *Coming out*'s rows break a long title mid-word (*Welco / me to / Rosha / r*) in its default order too (ui-verifier) → not tracked: there before 5.48, seen on the dev data only; named in the PR for the owner's preview walk
- `wantedReleases`' own `ORDER BY` is now `release_date NULLS LAST, title, id`, the same order as the old CASE (spec-reviewer, schema-reviewer) → not tracked: argued equivalent by both reviewers, and the unchanged no-sort tests hold it
- *In flight*'s browser test doesn't choose *Reading first* back from the dropdown, as the other three lists' do (spec-reviewer) → not tracked: the same `parseBookListSort` path, unit-tested, and the suite is at its time ceiling
- A page grouping by adjacent rows would split under a Library sort (schema-reviewer) → not tracked: each page draws its groups only in its own order (`grouped()` and the year map run with no sort named)

## Plan

Approved by the owner, recommendations included (2026-12-13, "approve plan with recommendations").

**Steps**
1. **The sorts each list offers**, in `src/lib/library-sort.ts` beside the Library's `SORTS`/`SORT_INFO` (so the labels and directions are `blist`'s): `BookList` (`inflight`, `done`, `author`, `releases`); each list's default by name (*Reading first* `reading-first`, *Latest finish* `latest-finish`, *By year* `by-year`, *Release date* `release-date`); the Library sorts that apply (In flight: series, title, author, length, published; Done: those and finished; an author's page: series, title, length, published, finished, no *Author*; Coming out: series, title, author, length, published, no *Finished*, a wanted book having no status); `parseBookListSort(list, sort, dir)` (a sort the list doesn't offer or an unknown `dir` is the default); `bookListHref`, `bookListChoices`, `bookListChipText`/`bookListChipName`. The default has no direction to reverse; each Library sort reverses as on `blist`. A dropdown choice names its sort in the URL, the default too (5.47's choice).
2. **The order in SQL.** `booksInFlight`, `booksDone`, `authorPage` and `wantedReleases` take `sort?, dir?`, parse them for their list, and order by `libraryOrder(sort, dir)` (the Library's keys; no second ordering). No sort named is today's exact `ORDER BY`.
3. **The dropdown**: `BookListSort`, a named export of `src/components/BookSort.tsx` through the same `ChipMenu` (`ci-scope` maps `BookSort` to books; the four lists are books routes). In its own `div.filters` row (role group *Order*), as 5.47's; not drawn on an empty slate.
4. **Pages.** Status reads `?sort=`/`?dir=` for *In flight* and *Done* only: sorted, *In flight* is one list (no Reading/Listening headings; each row's control still names Listening), *Done* is the Read books as one list (no year headings) with *Stopped* still folded below in the same order. The *All · Listened* chips keep the sort; the tab links already drop it (AC-2). No *Sort* on *Up next*. The author page draws the row above its books, each keeping its year as the lead; the universe page is unchanged. Coming out sorted is one list with no headings, each row keeping its date.
5. **Skeletons** of the three routes draw the row only if the skeleton-size tests measure it there.
6. **Mockup**: the *Sort* row on books *In flight* and *Done*, `author` and `releases`, phone and desktop frames; the notes; `mockups-index.md`'s three lines.

**Files**: `src/lib/library-sort.ts`, `src/db/queries.ts`, `src/components/BookSort.tsx`, `src/app/books/status/page.tsx`, `src/app/books/authors/[id]/page.tsx`, `src/components/GroupingBooks.tsx`, `src/app/books/releases/page.tsx`, `design/mockups.html`, `design/mockups-index.md`; perhaps the three `loading.tsx` (not listed); `docs/02-architecture.md` (follow-up, not listed). `StatusTabs.tsx` likely unchanged. Tests: `test/status.test.ts`, `test/author-universe-pages.test.ts`, `test/releases.test.ts`, `test/book-list-sort.test.ts` (new), `test/e2e/status.spec.ts`, `test/e2e/author-universe.spec.ts`, `test/e2e/releases.spec.ts`.

**Test strategy**
- AC-1 (`npm test`): a describe in each of `test/status.test.ts`, `test/author-universe-pages.test.ts`, `test/releases.test.ts`: by *Title* A–Z, by *Length* longest first, as `libraryOrder`; `authorPage` asked for *Author* returns *By year*; no sort is today's order. `test/book-list-sort.test.ts`: each list's choices (no *Author* on an author's page), defaults first, parse fallbacks, hrefs.
- AC-1 (browser), AC-2, AC-3: one test each in `status.spec.ts`, `author-universe.spec.ts`, `releases.spec.ts` at `@at-w390-light` and `@at-w1280-light`: the chip names the default first; opened by keyboard, *Title* → `sort=title` and A–Z (Coming out with no month headings); the default → today's order and groups; 44px on the phone; nothing `--danger`; axe. The status test also: no *Sort* on *Up next*; *Done* by *Title* → *In flight* opens on *Reading first*; *Listened* keeps `sort=title`.

**Risks / open questions** (recommendations taken): ~10 files, over the split line; kept whole as one roadmap item with one **Check:** (as 5.47). The dropdown adds client JS to three routes (route byte budget, D-175); the browser suite is near its ceiling (no `e2e-growth` without the owner's word). The task is `model: sonnet`; the owner asked for this session to run it through.

**Follow-ups** (approved at plan): `docs/02-architecture.md` § Routes, the `/books/status`, `/books/releases` and `/books/authors/[id]` rows name the *Sort* (in this PR).

## Review log

Verify R1 PASS (185 files, 3754 tests; Python 445) | Specs R1 FAIL (the 5.48 status test's axe at 1280, panel open over a row target → floor moved before it opens; `status` skeleton test failed once cold, passed on rerun) → R2 PASS | CI R1 PASS (run 49086989380, e2e full 10 shards, e2e-budget pass) | Spec R1 APPROVE | Schema R1 APPROVE (1 minor, answered) | Audit R1 PASS | UI R1 PASS at 360–1280 (In flight rows, Stopped and No date yet not in the dev data: the e2e tests carry them)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1 (specs 2)
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0 (wantedReleases' default written as the equivalent `release_date NULLS LAST`; the three `loading.tsx`, `test/place-links.test.tsx` and `test/query-budget.test.ts` as the plan allowed)
