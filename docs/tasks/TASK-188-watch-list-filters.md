---
id: TASK-188
title: 8.3 Lists and season progress (3 of 5) — filters: film or TV, genre, network, studio, person, length
status: Ready
depends_on: [TASK-187]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-188 — 8.3 Lists and season progress (3 of 5) — filters: film or TV, genre, network, studio, person, length

## Goal

You can narrow the watchlist to films or shows, a genre, a network, a studio, a person, or a length band, and the filters live in the URL.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.3 Lists and season progress (M23). Feature F-51. Its **Check:** is AC-1, verbatim.
- **Split, 3 of 5.**
- **Filters** (2026-10-20 intake): film or TV; genre; network; studio; person (a director, creator or one of the top-billed cast, through `title_credits`, with the role); length band (*under 2h · 2–3h · over 3h* for films, *one season · 2–4 · 5+* for shows, counted in `show_progress`). Genre, network and studio filter by array containment on TASK-182's GIN indexes. Where to watch joins them in 8.9 (TASK-205).
- **In the URL**, combinable, parsed in one place as the Library's are (`src/lib/library-sort.ts`, D-110). TASK-189 stores exactly this shape, so the plan names it.
- **The desktop filter rail** is frame B19 (`design/MR-B2-Watch-screens-1.dc.html`); phone chips as books' (`src/components/ChipMenu.tsx`, `src/components/GenreRow.tsx`).
- Decisions: D-74, D-110. Design: B19; `docs/04-design.md` § 11. Interface.
- *From TASK-187 (8.3, PR #444):* the list's row and control are `src/components/TitleRow.tsx` and `src/components/TitleStatus.tsx`, its read `watchList()` in `src/db/watch-queries.ts` (one statement: `place` is a show's first network or a film's first studio, `person` the first director or creator). Neither component is named in `MEDIUM_COMPONENTS` (`scripts/lib/ci-scope.mjs`), so a PR touching only them runs every area of the browser suite: name them there under a `watch` key (with `test/ci-scope.test.ts`'s import walk) if this task touches them.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves: the person filter for a director narrows the list to titles crediting them as director, and the network filter *HBO* to titles listing HBO. TASK-189 and TASK-190 prove the views):
test that marking every season watched flips the show's derived state
to `watched` with nothing written to `title_status`; that marking one of three
gives `watching` with `next_season = 2`; and that a film with no seasons still
reports correctly from `title_status`. Marking a watched film watched again
appends a second `watch_events` row with `rewatch_of` set to the first and
leaves one `title_status` row. The person filter for a director narrows the
list to titles crediting them as director, and the network filter *HBO* to
titles listing HBO. A show row shows its season and episode totals from
`show_progress`. A view saved as studio + film reopens with both filters set,
survives a reload, and includes a matching film added after it was saved;
deleting the view changes no title. A film added to that view by hand appears
in it with an *added* tag, though no filter matches it. A matching film
removed from the view is absent there, still appears on the unfiltered list,
and *Put back* restores it. A view with no filters shows exactly its
additions.
- [ ] AC-2: Given films of 1h50, 2h30 and 3h10, *under 2h* shows only the first and *over 3h* only the last; given shows of 1, 3 and 6 seasons, *2–4* shows only the second.
- [ ] AC-3: Choosing film and a studio shows only that studio's films; reloading keeps both filters set.
- [ ] AC-4: A person filter offers an actor billed in a show's top ten and lists that show; an actor billed eleventh is not offered (cast capped at ten).
- [ ] AC-5: The filters meet the UX floor (`docs/04-design.md` § 10. The UX floor): a filter with no matches draws the empty state with a way to clear it, every chip and rail control a real control with a name and ≥ 24px, contrast in light and dark, screenshots at each `ui.viewports` width.

## Out of scope

- Saving a filter as a view (TASK-189, TASK-190).
- Where to watch (8.9, TASK-205) and person pages (8.10, TASK-206).

## Files likely touched

- `src/lib/watch-filters.ts` (new) — parse and build the URL
- `src/db/queries.ts` — the filtered read
- `src/app/watch/page.tsx`, `src/components/WatchFilters.tsx` (new) — chips and the desktop rail
- `test/watch-filters.test.ts` (new), `test/e2e/watch-list.spec.ts` — the Check's filter clauses and the ACs

## Verification

- Automated: `test/watch-filters.test.ts` (each filter and band against fixtures), `test/e2e/watch-list.spec.ts` (the reload and the rail).
- Manual: `npm run dev` at 1280px → expected: B19's rail, the URL carrying each choice.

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
