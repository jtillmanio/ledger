---
id: TASK-194
title: 8.5 Franchises (2 of 2) — the franchise page: Release · Chronological, the tree, and making one by hand
status: Ready
depends_on: [TASK-193, TASK-185, TASK-191]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser: adding a film in a TMDB collection offers to create or join that franchise; a hand-made franchise accepts both a film and a show. TASK-193 proves the data; this part's merge ticks 8.5):
test that adding a film in a TMDB collection offers to create or join
that franchise; that a hand-made franchise accepts both a film and a show; and
that `franchise_progress` counts a fully-watched show as watched via
`show_progress`.
- [ ] AC-2: Given a franchise with three films, one with no chronology, *Chronological* lists two in story order and the third under *unplaced in chronology*; *Release* lists all three by release.
- [ ] AC-3: Each child row is a link to its title's sheet; the page's progress reads `watched / total` from `franchise_progress`.
- [ ] AC-4: Adding a film in a collection shows *Create* or *Join*, and accepting puts it on the franchise page.
- [ ] AC-5: The franchise page meets the UX floor (`docs/04-design.md` § 10. The UX floor): an empty franchise, loading and error drawn, the toggle a real control (a tablist or `aria-pressed`) ≥ 24px, nothing told by the hue alone, contrast in light and dark, screenshots at each `ui.viewports` width.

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
