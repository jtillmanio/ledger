---
id: TASK-194
title: 8.5 Franchises (2 of 2) — the franchise page: Release · Chronological, the tree, and making one by hand
status: Review
depends_on: [TASK-193, TASK-185, TASK-191]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: b3509686
---

# TASK-194 — 8.5 Franchises (2 of 2) — the franchise page: Release · Chronological, the tree, and making one by hand

## Goal

A franchise has a page listing its films and shows in release or story order with their combined progress, and you can make one, nest it, add to it, and accept the offer when you add a film in a collection.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.5 Franchises (M23). Feature F-52. Its **Check:** is AC-1, verbatim.
- **Split, 2 of 2**; its merge ticks 8.5.
- **The page** (frames B28–B29, `design/MR-B2-Watch-screens-2.dc.html`, superseding `franchise`): the order toggle *Release · Chronological* above the tree it reorders; child rows are links (`<a class="row" href="/watch/[id]">`, TASK-191); with *Chronological* chosen, a title with a null `chronology_ordinal` sits in an *unplaced in chronology* group; combined progress from `franchise_progress`; the franchise's hue (TASK-182) as its swatch.
- **Making one:** create, name, nest, add a title (from its sheet), reorder; and the offer after an add (TASK-185's screen shows TASK-193's offer).
- Where the page lives (proposed `/watch/franchise/[id]`) and how a sheet reaches it: the plan says.
- Decisions: D-177. Design: B28–B29; `docs/04-design.md` § 11. Interface.
- *From TASK-191 (8.4, PR #451):* a title's sheet is at `/watch/title/[id]` (D-223), not `/watch/[id]`, which only redirects: the child rows link to `/watch/title/[id]` (`titleHref` in `src/components/TitleRow.tsx`), with `scroll={false}` as the list's do, so a tap opens the sheet over the page.
- *From TASK-193 (8.5, PR #483):* the writes are in `src/db/franchise-writes.ts` and the routes `POST /api/watch/franchises` (`{ name, parentId? }`, `{ fromTitle }` to accept the add's `offer`, `{ undo }`) and `PATCH /api/watch/franchises/[id]` (`{ name }`, `{ parentId }`, `{ titleId, add | remove: true }`, `{ titleId, release: n }`, `{ titleId, chronology: n | null }`). Each answers a `change` for the Undo (D-231). Two things the page's read must handle. First, `franchise_titles` keeps the row of a title removed (soft-deleted) since, so filter `titles.deleted_at`, as `franchise_progress` does. Second, `franchise_progress` counts a franchise's own titles only, not its children's.
- *From TASK-193 (8.5, PR #483), open question for the plan:* should a parent's progress include its children's titles? If so, it is a view change in `etl/views.sql`, never a stored count.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser: adding a film in a TMDB collection offers to create or join that franchise; a hand-made franchise accepts both a film and a show. TASK-193 proves the data; this part's merge ticks 8.5):
test that adding a film in a TMDB collection offers to create or join
that franchise; that a hand-made franchise accepts both a film and a show; and
that `franchise_progress` counts a fully-watched show as watched via
`show_progress`.
- [x] AC-2: Given a franchise with three films, one with no chronology, *Chronological* lists two in story order and the third under *unplaced in chronology*; *Release* lists all three by release.
- [x] AC-3: Each child row is a link to its title's sheet; the page's progress reads `watched / total` from `franchise_progress`.
- [x] AC-4: Adding a film in a collection shows *Create* or *Join*, and accepting puts it on the franchise page.
- [x] AC-5: The franchise page meets the UX floor (`docs/04-design.md` § 10. The UX floor): an empty franchise, loading and error drawn, the toggle a real control (a tablist or `aria-pressed`) ≥ 24px, nothing told by the hue alone, contrast in light and dark, screenshots at each `ui.viewports` width.

## Out of scope

- Position on the dashboard (8.7, TASK-197) and franchises on `/progress` (8.8, TASK-199).

## Files likely touched

- `src/app/watch/franchise/[id]/page.tsx` (new), `loading.tsx`, `error.tsx` — the page
- `src/components/FranchiseTree.tsx` (new) — the toggle and the tree
- `src/components/WatchSearch.tsx`, `src/components/TitleDetail.tsx` — the offer and *Add to franchise…*
- `src/db/queries.ts` — the page's read
- `design/mockups.html` § `franchise`, `design/mockups-index.md` — redrawn to B28–B29 or pointed at them
- `test/e2e/franchise.spec.ts` (new)

## Verification

- Automated: `test/e2e/franchise.spec.ts` (the offer, a hand-made franchise holding a film and a show, the toggle and the unplaced group).
- Manual: `npm run dev`, add a film in a collection → expected: the offer; the page at 360px and 1280px as B28–B29.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Record a decision (D-n, extending D-231): the page's progress is a parent's own plus its children's titles, each once, from `franchise_tree_progress`; `franchise_progress` is unchanged; the offer is an inline line, not a toast → docs/OWNER-CHECKLIST.md § Approvals from follow-ups (queued, `decisions: propose`)
- `docs/03-data-model.md` § 2.5b and the views table name `franchise_tree_progress` → docs/OWNER-CHECKLIST.md § Approvals from follow-ups (queued)
- AC-3 reads "from `franchise_progress`"; the page headline reads `franchise_tree_progress` (equal for a franchise with no children; each child group reads its own `franchise_progress`) → not tracked: the approved plan (recommendation 2) chose it, and the test checks the equality
- The offer's "Open it" link is on the inline offer line, not the toast (`useUndo().push` has no link field) → not tracked: noted in the Review log, behaviour covered by the e2e
- Deleting a franchise and naming eras are not built (roadmap 8.5 asks for neither) → not tracked: not in the roadmap entry; the owner can add an item if wanted
- `test/e2e/franchise.spec.ts` runs `DELETE FROM franchises` on the test database in its floor test (safe at `workers: 1`) → not tracked: accepted; other specs seed their own franchises

## Plan

_Approved by the owner with the recommendations below (2026-12-15, "approve plan with recommendations"), in a worktree `task-8.5-franchise-page` on `task/8.5-franchise-page`._

**Recommendations taken (the open questions):**
1. **Where it lives:** the page is `/watch/franchise/[id]`; the index `/watch/franchises` (the disabled *Franchises* nav item, B28's *‹ Franchises* back link, the `franchise` mockup's list) is turned on, with *+ New franchise*, and is the only place a franchise is made by hand. A sheet reaches a franchise through a *Franchises* row (a link per franchise the title is in, and *Add to franchise…*).
2. **A parent's progress includes its children's titles,** as a **new** view `franchise_tree_progress` (distinct live titles over the franchise and its children, the same watched rule as `franchise_progress`), never a stored count. `franchise_progress` is untouched, so Position and the dashboard keep their counts; a child's group header reads its own `franchise_progress`; a franchise with no children reads the same from both.
3. **Groups:** nothing stores an era name, so B28/B29's named groups are the franchise's **children** (one level of nesting, 2.5d), each with its titles under its name, and *unplaced in chronology* is the one extra group. Order toggle is client state (initial `?order=chronological`), both orders sorted from one read.
4. **Edit order** (B29's button) is one mode: rename, *Part of…* (nest), per-row *Move up/down*, *Remove*, and *Place it* on an unplaced row (to the end of story order). Every write answers a change and pushes the Undo (D-231).
5. **The offer** is an inline line under the add's result row (a toast would expire before it is read): *Create the Dune franchise* / *Join Dune*, `POST /api/watch/franchises { fromTitle }`; its toast has Undo and the page link.
6. Reads go in a new `src/db/franchise-queries.ts` (watch reads are already 1,161 lines in `watch-queries.ts`), not `queries.ts`; the title sheet's franchises ride in `watchTitle`'s statement (no extra query).
7. Size: more than 8 files, but one screen family and the second half of a split already; kept whole on the owner's approval, not split again.

**Steps** (tests first, each fails before the code):
1. `etl/views.sql`: `franchise_tree_progress`. `test/franchise-page.test.ts`: tree read (own titles + children, both orders, unplaced), a removed title left out, tree progress incl. a title in parent and child counted once and a show counted via `show_progress`, a franchise with no children equal to `franchise_progress`.
2. `src/db/franchise-queries.ts`: `franchiseDetail(id)`, `franchiseList()`; `watchTitle` gets `franchises`; `GET /api/watch/franchises` (the picker's list).
3. Pages: `franchise/[id]` (+ loading, error), `franchises` (+ loading, error); nav item on, current on both routes.
4. Components: `FranchiseTree` (toggle, tree, edit mode), `NewFranchise`, `AddToFranchise` (+ sheet), the offer in `WatchSearch`, *Franchises* row in `TitleDetail`; styles in `globals.css` from tokens.
5. `test/e2e/franchise.spec.ts`; mockups `franchise` frame pointed at B28–B29 (as 8.7's was), `mockups-index.md`.

**Files:** `etl/views.sql`; `src/db/franchise-queries.ts` (new), `src/db/watch-queries.ts` (`watchTitle`); `src/app/api/watch/franchises/route.ts` (GET); `src/app/watch/franchise/[id]/{page,loading,error}.tsx`, `src/app/watch/franchises/{page,loading,error}.tsx` (new); `src/components/{FranchiseTree,NewFranchise,AddToFranchise,FranchiseSheet}.tsx` (new), `WatchSearch.tsx`, `TitleDetail.tsx`, `nav/items.ts`; `src/app/globals.css`; `design/mockups.html`, `design/mockups-index.md`; tests: `test/franchise-page.test.ts`, `test/e2e/franchise.spec.ts`, `test/nav-items.test.tsx`, `test/query-budget.test.ts` (if it pins the title sheet).

**Test strategy:** AC-1 → e2e (the offer's *Create* and *Join*; a hand-made franchise holding a film and a show) + `franchises.test.ts`'s existing show_progress test; AC-2 → `franchise-page.test.ts` (order) + e2e (toggle); AC-3 → e2e (links, `watched / total` equals the view); AC-4 → e2e (*Join* accepted, the film on the page; *Create*'s label and body); AC-5 → e2e floor test (empty, loading, error, toggle ≥ 24px with `aria-pressed`, axe, shots at each width, light and dark).

**Risks:** the toggle reorders rows client-side, so the page needs no refetch; *Create* writes need TMDB, so e2e routes that POST and the data half stays TASK-193's tests; a new view reaches production only through Release (`views.sql`), and the page reads it, so a deploy before Release isn't a case: Release runs views.


## Review log

_Filled by /implement-task. One line per round._

Verify R1 FAIL(2: perf architecture row, shard-times pricing) → R2 PASS (an accidental second concurrent run on the same test DB failed 20 files; re-run alone: 20/20 pass) | Audit R1 PASS | Spec R1 APPROVE | Schema R1 APPROVE (1 MINOR: the view runs a LATERAL DISTINCT per franchise; fine at this count, the `/watch/franchises` perf budget would show it) | UI: ui-verifier not run (the development database lacks `franchise_tree_progress`; applying views there asks first); the e2e floor test is the walk (6 widths, light and dark, axe, contrast, loading/error/empty) | CI: see PR #493

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
