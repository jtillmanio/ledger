---
id: TASK-171
title: 5.24 A Library search finds every book
status: Done
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 6b45fcad
---

# TASK-171 — 5.24 A Library search finds every book

## Goal

Typing in the Library's search box finds any book you have, whatever filter was chosen before; a filter tapped while searching narrows the matches, and clearing the search puts the earlier filters back.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.24 (its **Check** is AC-1, verbatim; the Check is still *proposed*: the owner agrees it by merging or edits it first). Owner intake, 2026-12-01, at the books cutover (TASK-061): *Right now it only searches On deck. I should be able to find every book from this screen.* Not a cutover gate.
- Today: `/books/list` (`src/app/books/list/page.tsx`, 1.22, 2.2e) passes `status`, `genre`, `q`, `level` and `owned` together to `listBooks` (`src/db/queries.ts`), and `BookListSearch` (`src/components/BookListSearch.tsx`) replaces `?q=` while keeping the rest of the URL, so a search runs inside whatever chips are chosen. The chips' links come from `libraryHref` (`src/lib/library-sort.ts`).
- A search already lists Unlisted and Parked books when no status is chosen (1.21, 5.15, D-86, D-152); with this change it lists every status: Read, DNF, Reading, Listening, To read at any level, Unlisted, Parked.
- **For the plan:** how *the filters it replaced* are remembered so clearing the search restores them (the URL, so Back and a reload agree, is the natural place), and which chips draw as current while a search is typed (none, until one is tapped).
- Screen: `blist` in `design/mockups.html` (frames for 1.22's search); its notes gain this behaviour (`ui.redrawFiles`).
- Test pattern: `test/e2e/book-list-search.spec.ts`, `test/library-page.test.tsx`.
- Rules: `.claude/rules/ui.md`; the UX floor (`docs/04-design.md` § 10).

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) in the browser (0.11) at 390 and 1280px: on `/books/list` with *To read → On deck* chosen, typing the title of a Read book lists it; tapping *Read* then keeps it and *To read* drops it; clearing the search shows *To read → On deck* again; axe passes.
- [x] AC-2: Given *Physical* (owned) and a genre chip chosen, typing the title of a book that is neither owned on paper nor in that genre lists it; clearing the search puts both chips back as chosen.
- [x] AC-3: With a search typed, a Parked book, an Unlisted book and a DNF book whose titles match are each listed, with their badges as today.
- [x] AC-4: A reload or Back with a search typed shows the same rows as before it (expected: what the search replaced survives in the URL, not in component state alone).
- [x] AC-5: The Library meets the UX floor (`docs/04-design.md` § 10): the chips stay real links with `aria-current` on the one chosen, the empty search result is drawn, and screenshots at each `ui.viewports` width.

## Out of scope

- The plan sheet's search (`planSearch`): 5.23 (TASK-170).
- *Start reading* on a search result's row: 5.30 (TASK-177).
- Global Search across media (6.1).
- The sort select and its direction: unchanged.

## Files likely touched

- `src/app/books/list/page.tsx`: what a search passes to `listBooks`, which chips are current
- `src/components/BookListSearch.tsx`: what typing and clearing write to the URL
- `src/lib/library-sort.ts`: `libraryHref` carrying the replaced filters
- `src/db/queries.ts`: `listBooks`, only if a search must ignore a filter there
- `test/e2e/book-list-search.spec.ts`: AC-1 to AC-4
- `design/mockups-index.md` (`blist` notes) and `design/mockups.html` if a frame changes (`ui.redrawFiles`)

## Verification

- Automated: `test/e2e/book-list-search.spec.ts` gains AC-1 to AC-4 at 390 and 1280px with axe; `test/library-page.test.tsx` and `test/use-search.test.ts` still pass.
- Manual: choose *To read → On deck*, type a Read book's title → expected: it is listed; clear → expected: *To read → On deck* again.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- A search over the whole Library with no match still reads *Nothing matches. Try a broader filter.*, though no filter is chosen then → not tracked: accepted as is: it is the list's one empty state (1.22, D-84), unchanged by this task, drawn as AC-5 asks, and still true once a chip narrows a search; the owner can raise a search-specific line if it reads badly in use

## Plan

Approved 2026-12-02 by the owner with the recommendations below ("in the same way" as TASK-169: on Opus, no questions).

**The URL model (the Context's question).** Starting a search (the box puts a `q` where there was none) moves the filters chosen (`status`, `level`, `genre`, `owned`) into one param, `was` (their own query string, e.g. `was=status%3Dto_read%26level%3Don_deck`), so the search runs over the whole Library; `listBooks` already lists every status, Unlisted and Parked included, when `q` is set and no status is (no query change). Every chip, the level row, the genre chips and the Owned and Sort dropdowns carry `q` and `was` while a search is typed, so a chip tapped then narrows the matches. Typing on (the `q` changes) keeps `was` and the chips tapped. Clearing the search (under 3 characters, or empty) drops `q` and puts back what `was` holds (nothing, when the search started with nothing chosen) in place of the chips tapped during the search; the sort stays throughout. In the URL, so a reload and Back agree (AC-4). While a search is typed, no chip is current until one is tapped (*Everything* too: the search covers everything, and nothing was chosen).

**Steps**
1. `src/lib/library-sort.ts`: `was` in `LibraryParams` and in `libraryHref`'s fixed order (after `q`); `searchHref(current, query)`, the pure rule above (start, type on, clear); `genreChipHref` keeps `q` and `was` while a search is typed (it dropped the search before).
2. `src/components/BookListSearch.tsx`: `go()` builds its URL with `searchHref` from the current query string.
3. `src/app/books/list/page.tsx`: read `was`; while `q` is set every chip link carries `q` and `was` (`libraryHref`, the level row, the genre chips, `BookOwned` and `BookSort` params); *Everything* isn't current while searching. The empty state stays as drawn.
4. `design/mockups.html` `blist` notes (the 1.22 bullet's "keeping the chips chosen" is superseded: a bullet for 5.24) and `design/mockups-index.md`'s `blist` line. No frame changes: the search frames draw the box, not the chips' state.

**Files**: the four above (the three code files are in *Files likely touched*; `src/db/queries.ts` is not touched), plus `test/library-page.test.tsx` (not listed: `searchHref` and chip-link unit tests, and its chip-href pin at "keeps sort and dir on every chip", whose `q=the` now rides on the chips) and `test/e2e/book-list-search.spec.ts` (AC-1 to AC-5; its test "a chip already chosen stays in the URL…" pins the old behaviour and changes); and (revision 1) `test/e2e/shard-times.json`, the spec's w390-light time raised for its new tests (as 5.22 did; the shard balance test still passes); and (revision 2) `test/e2e/library-sort.spec.ts`, two pins of the old behaviour: typing after *To read* kept `status=to_read` in the URL (now `was=status%3Dto_read`), and a `?q=` URL with no chip drew *Everything* current (now none, as the plan says). 9 files, UI only, no schema.

**Test strategy**
- AC-1: `test/e2e/book-list-search.spec.ts`, at 390 and 1280px: a Read book and an On deck book made here; with *To read → On deck* chosen, typing the Read book's title lists it; *Read* keeps it, *To read* drops it; clearing shows *To read → On deck* chosen again with the On deck book; axe.
- AC-2: the same spec: *Physical* and a genre chosen, a book with neither is listed by its title; clearing puts both back (the URL and `aria-current`/*Owned: Physical*). Plus `searchHref` unit tests in `test/library-page.test.tsx`.
- AC-3: the same spec: a Parked, an Unlisted and a DNF book matching one search are each listed with their badges.
- AC-4: the same spec: reload and Back (via a book's sheet) with a search typed show the same rows; unit: `was` survives in every chip link.
- AC-5: the same spec: chips are links with `aria-current` on the one tapped, the empty search result drawn, screenshots at each `ui.viewports` width; ui-verifier walks it.

**Risks**: the URL gains a nested query string (`was`): readable enough, and only while a search is typed. The page route's byte budget: chips carry `q`/`was` only while searching, so the default page is unchanged.

**Follow-ups**: none found at plan time.

## Review log

_Filled by /implement-task. One line per round._

- Touched specs R1 FAIL (seed: an On deck plan row takes no ordinal) → fixed | R2 book-list-search 12/12 | Verify R1 PASS (143 files, 2979 tests) | touched specs R3 FAIL (`library-sort.spec.ts:156` and `:342` pinned the old behaviour) → updated (revision 2) | R4 library-sort + library-owned 19/19
- Spec R1 APPROVE (one note: the spec's header comment → fixed)
- Audit R1 PASS on every AC (two notes accepted as labelled: `library-page.test.tsx` "without a search no link carries was" is a guard, and the six-width screenshot test is AC-5's screenshots, not proof of behaviour)
- UI R1 PASS at six widths light and 390/1280 dark (the dev library has no DNF book; the spec's seeded DNF row covers AC-3's DNF); manual axe 0 violations; no console errors
- CI R1 (ad48a73b) cancelled by the next push | CI R2 PASS (738ab253: every shard, check, Vercel)
- Close-out check R1 CHANGES (the follow-up's "not tracked" reason pointed at 6.27, whose books pass is Done) → reason rewritten → R2 checked by Claude, not independently (the reviewer hit the usage limit): resolved
- Drift R1 update first (main took #396, task 5.22: both changed the mockups and shard-times.json) → rebased cleanly; `blist`'s index range moved with 5.22's frame | Verify R2 FAIL (books-dashboard.test.ts:413 timed out at 5s under load; passes alone) → Verify R3 PASS (143 files, 2988 tests) | touched specs 23/23 | CI R3 PASS (a95d1b71) | Drift: merge as-is
- Accepted by the owner's standing instruction for this run ("in same way" as TASK-169: once the PR is green, run the accepted flow), 2026-12-02

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1 (plus the touched specs twice)
- Review rounds: 1 (spec), 1 (audit), 1 (UI)
- First-pass AC FAILs: 0 (two pins of the old behaviour in library-sort.spec, found by the local spec run)
- Plan revisions after approval: 2 (shard-times.json; library-sort.spec.ts)
