---
id: TASK-202
title: 8.6 Title shelves (2 of 2) — watch shelves on screen, and Add these to a shelf… on the list
status: Review
depends_on: [TASK-201, TASK-190, TASK-191]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: ed33fc7b
---

# TASK-202 — 8.6 Title shelves (2 of 2) — watch shelves on screen, and Add these to a shelf… on the list

## Goal

You can see your watch shelves, open one with its films and shows in your order with their notes, and put everything a filtered list shows onto a shelf.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.6 Title shelves (M24). Feature F-34. Its **Check:** is AC-1, verbatim.
- **Split, 2 of 2**; its merge ticks 8.6.
- **The same UI as book shelves** (`src/app/books/shelves/page.tsx`, `src/app/books/shelves/[id]/page.tsx`, `src/components/ShelfList.tsx`, `src/components/ShelfBooks.tsx`, `src/components/NewShelf.tsx`): description, per-title note, reorder. Frame B30 (`design/MR-B2-Watch-screens-2.dc.html`) draws watch shelves; where they live (proposed `/watch/shelves`) and whether watch's nav gains *Shelves* are the plan's.
- *From TASK-201 (8.6, PR #479):* the writes are built, under `/api/watch/shelves` (`GET` the picker's shelves, `POST { name }` a new shelf, `POST { titleIds, shelfId | newShelf }` *Add these…*, `PATCH { undo }`) and `/api/watch/shelves/[id]` (`PATCH` description, `{ titleId, note | to | remove }` and `{ undo }`, `DELETE` a new shelf's undo); reads are `titleShelves` and `titleShelfDetail` in `src/db/watch-queries.ts`. D-229 records the name rule and the 400. Rename and delete (5.49) are not written for title shelves: the entry doesn't ask for them, so the screen offers neither unless the owner adds them.
- **Add these to a shelf…** on the filtered list (frame B18, `design/MR-B2-Watch-screens-1.dc.html`), with a shelf picker and *New shelf…*, and one toast with one Undo.
- **A shelf or a view:** a shelf is yours and changes only when you change it; a saved view keeps itself current (the entry). The copy says so where you choose.
- Decisions: D-159, D-177. Design: B18, B30.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser: a shelf holding a film and a show renders both, in shelf order, each with its note. TASK-201 proves the data; this part's merge ticks 8.6):
test that a book cannot be added to a title shelf, and vice versa.
A shelf holding a film and a show renders both, in shelf order, each with its
note. *Add these to a shelf…* on a list filtered to three titles adds three
`shelf_titles` rows in list order, Undo removes all three, and a title added
to the catalog afterwards does not join the shelf.
- [x] AC-2: On the list filtered to three titles, *Add these to a shelf…* → *New shelf…* named *Nolan* makes the shelf with the three in list order, and the toast's Undo removes them.
- [x] AC-3: *Add to shelf…* on a title's sheet lists title shelves only, never book shelves.
- [x] AC-4: Reordering a shelf's titles keeps the new order after a reload.
- [x] AC-5: Watch shelves meet the UX floor (`docs/04-design.md` § 10. The UX floor): no shelves and an empty shelf drawn, loading and error, reorder by keyboard as well as drag, every control real with a name and ≥ 24px, contrast in light and dark, screenshots at each `ui.viewports` width.

## Out of scope

- Following a title shelf (2.2c follows book shelves only).

## Files likely touched

- `src/app/watch/shelves/page.tsx` (new), `src/app/watch/shelves/[id]/page.tsx` (new) — the list and a shelf
- `src/components/ShelfTitles.tsx` (new), `src/components/ShelfList.tsx` — titles
- `src/app/watch/list/page.tsx`, `src/components/TitleDetail.tsx` — *Add these to a shelf…*, *Add to shelf…*
- `test/e2e/title-shelves.spec.ts` (new)

## Verification

- Automated: `test/e2e/title-shelves.spec.ts`.
- Manual: `npm run dev` at 360px → expected: B30's shelf and B18's action.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- B18's *N of these already on it* per shelf, and the submit's count of only the new ones (*Add 5 to …*), need each shelf's member ids in `GET /api/watch/shelves`; this task's button counts what is shown and the toast says how many were already on it (approved at plan) → docs/tasks/TASK-206-watch-person-pages.md § Context
- The development database lacks migration 0052 (`shelves.deleted_at`, task 5.49), so `/watch/shelves` errors there until it is migrated; the UI walk ran against this worktree's test database instead → not tracked: the owner's `npm run db:refresh` (or a migrate of `.env`'s database) brings it up to date; nothing in this PR causes it

## Plan

Approved 2026-12-14 (owner: "approve plan with recommendations").

**Steps**
1. Watch nav gains *Shelves* (`/watch/shelves`, after Franchises, as B30 draws); `src/components/nav/items.ts`.
2. `/watch/shelves`: your title shelves by name, each row *N titles · X films, Y shows* (B30); `titleShelves` adds
   derived `films` and `shows` counts (hard rule 2). No shelves: an empty slate whose one action is *+ New shelf*.
   `loading.tsx`, `error.tsx`.
3. `/watch/shelves/[id]`: the name (plain heading; title shelves have no rename or delete, D-229), the description
   in place, the count, *+ Add to shelf* (opens `/watch/list`, where titles are added), then `ShelfTitles`:
   `ReorderList` rows (poster, name, *film · 2016* / *show · 2012*, the note in place) with *Remove from shelf* and
   Undo; an empty shelf is an empty slate. A missing, deleted or book shelf is a 404. `loading.tsx`, `error.tsx`.
4. Shared: `NewShelf` takes `medium: "books" | "titles"` (API and page); `ShelfBooks`' `shelfWrite` and
   `ShelfDescription` take the route base, so title shelves reuse them.
5. `AddToTitleShelf`: a button and a lazily loaded picker sheet (B18): `GET /api/watch/shelves` on open; your title
   shelves as radio rows plus *New shelf…* (a name field); submit *Add 3 to Nolan*; the caption says the shelf is
   yours and won't follow the filter, unlike a saved view; one toast, one Undo (`PATCH { undo }`); a name in use is
   refused under the field.
6. Watch list: a ghost *Add these N to a shelf…* under the rows while a view or a filter is on and rows show (B16),
   sending the shown ids in list order.
7. Title sheet (`TitleDetail`, *Your record*): a *Shelves* row with *Add to shelf…*, the same picker for one title.
8. `test/query-budget.test.ts` lists both new pages; `design/mockups.html` gains a `watchshelves` section (B30) and
   *Add these…* on `watchlistpage`, `design/mockups-index.md` marks 8.6 drawn (ui.redrawFiles).

**Files**: `src/components/nav/items.ts`; `src/app/watch/shelves/{page,loading,error}.tsx` (new);
`src/app/watch/shelves/[id]/{page,loading,error}.tsx` (new); `src/components/ShelfTitles.tsx` (new);
`src/components/AddToTitleShelf.tsx`, `src/components/TitleShelfSheet.tsx` (new); `src/components/NewShelf.tsx`,
`src/components/ShelfBooks.tsx` (shared writes); `src/db/watch-queries.ts` (counts); `src/app/watch/list/page.tsx`;
`src/components/TitleDetail.tsx`; `src/app/globals.css` (a few rules); `test/e2e/title-shelves.spec.ts` (new);
`test/title-shelves.test.ts`, `test/query-budget.test.ts`; `design/mockups.html`, `design/mockups-index.md`.
Not in *Files likely touched*: `ShelfList.tsx` is not changed (the watch list is its own small page); NewShelf,
ShelfBooks, watch-queries, nav, globals.css, query-budget and the mockups are.

**Plan revisions after approval** (each forced by a check or the framework, none widening scope):
- `src/lib/title-shelves.ts` (new): the shared words (`shelfCounts`, `titleKindLine`); Next refuses extra exports
  from a page file, and a client module's functions can't be called on the server.
- `src/components/TitleShelfHeading.tsx` (new): the shelf page's heading, focused once after *+ New shelf*
  (`useMadeShelfFocus`, pulled out of `ShelfBooks`' heading into `NewShelf`).
- The shelf page builds poster URLs: `src/lib/tmdb.ts` is `server-only`, so `ShelfTitles` can't import it.
- Repo-wide registers a new page or component must join, each enforced by a test: `scripts/perf/routes.mjs` and
  `scripts/perf/budget.json` (measure `/watch/shelves`), `test/perf.test.ts` (`/watch/shelves/[id]` unmeasured:
  live holds no title shelf), the budget and route rows in `docs/02-architecture.md`, `scripts/lib/ci-scope.mjs`
  (`InlineText` and `ShelfBooks` now shared; the four new components watch's), `test/e2e/shard-times.json` (the
  spec's measured time, as 8.8 did), and `docs/review/copy-pass.md` (a `watchshelves` section).
- The UI walk found *Add these 1 to a shelf…* when a filter leaves one title: it reads *Add this one to a
  shelf…*, and its sheet says the title *joins* (`AddToTitleShelf`, `test/add-to-title-shelf.test.tsx`).

**Test strategy**
- AC-1: `title-shelves.spec.ts` › *a shelf renders a film and a show in shelf order with notes* and › *Add these to
  a shelf adds the three in list order, Undo removes them, a later title stays off* (DB asserted in the spec).
- AC-2: › *New shelf… named Nolan makes the shelf with the three, and Undo removes them*.
- AC-3: › *the sheet's Add to shelf… lists title shelves only*.
- AC-4: › *a keyboard move keeps its order after a reload*.
- AC-5: › *the floor* (no shelves, an empty shelf, axe, contrast, screenshots at each ui.viewports width, light and
  dark); loading and error files reviewed by the ui-verifier.
- `test/title-shelves.test.ts`: `titleShelves` counts films and shows, never a deleted title.

**Risks**: the browser suite is over its time budget (D-161), so the spec is kept to ~6 tests; no `e2e-growth`
label without the owner's word. Size: over 8 files, kept whole as the split's second half (most are small
loading and error states).

**Follow-ups**: B18's *N of these already on it* and the *Add 5* pre-count need each shelf's member ids in the GET;
the button counts what is shown and the toast says how many were already on it (approved at plan).

## Review log

_Filled by /implement-task. One line per round._

Verify R1 FAIL(3: ci-scope, e2e-shards, perf registers) → R2 PASS → R3 PASS (after the 1-title copy fix) | Audit R1 PASS | Spec R1 CHANGES (AC-5 loading/error UNTESTED; copy-pass line moved) → R2 APPROVE | Schema R1 APPROVE | UI R1 NOT RUN (dev DB lacks migration 0052) → R2 PASS on the worktree's test DB (one copy nit fixed: *Add these 1*) | CI R1 green (run 49367768808, all 10 shards)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 2
- First-pass AC FAILs: 0 (AC-5's loading and error states UNTESTED at spec R1)
- Plan revisions after approval: 5
