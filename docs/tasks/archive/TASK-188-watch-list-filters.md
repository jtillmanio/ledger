---
id: TASK-188
title: 8.3 Lists and season progress (3 of 5) — filters: film or TV, genre, network, studio, person, length
status: Done
depends_on: [TASK-187]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: e02074fb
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves: the person filter for a director narrows the list to titles crediting them as director, and the network filter *HBO* to titles listing HBO. TASK-189 and TASK-190 prove the views):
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
- [x] AC-2: Given films of 1h50, 2h30 and 3h10, *under 2h* shows only the first and *over 3h* only the last; given shows of 1, 3 and 6 seasons, *2–4* shows only the second.
- [x] AC-3: Choosing film and a studio shows only that studio's films; reloading keeps both filters set.
- [x] AC-4: A person filter offers an actor billed in a show's top ten and lists that show; an actor billed eleventh is not offered (cast capped at ten).
- [x] AC-5: The filters meet the UX floor (`docs/04-design.md` § 10. The UX floor): a filter with no matches draws the empty state with a way to clear it, every chip and rail control a real control with a name and ≥ 24px, contrast in light and dark, screenshots at each `ui.viewports` width.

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

- TASK-189 stores `WatchFilter` as a view's `filters`: its shape, the parser and builder, and `watchList(filter)` (approved at plan) → docs/tasks/TASK-189-watch-saved-views-data.md § Context
- TASK-196 moves the list to /watch/list: `WATCH_LIST_PATH` is the one constant, and the page, its loading state and the specs move together (approved at plan) → docs/tasks/TASK-196-watch-dashboard-page.md § Context
- B19 draws the rail's *Filter* heading above the *All · Film · TV* segment; the page draws the segment first, then the heading above the rest of the rail. For the owner's preview walk → not tracked: cosmetic, the owner's call on the walk
- watchPeople folds case in JS (`toLowerCase`) and in Postgres (`lower`), and does no accent folding, so *Penelope* won't find *Penélope* (schema-reviewer, minor) → not tracked: accepted as is; a few thousand people, revisit if a miss is reported

## Plan

Approved 2026-12-09 with the recommendations below (owner: "approve plan with recommendations").

**The URL shape** (`src/lib/watch-filters.ts`, the one parser, D-110; TASK-189 stores this `WatchFilter` as its `filters`):
`kind=movie|tv` · `genre=<name>` (repeatable; all must match, `genres @> ARRAY[…]`; B16 draws *Genre · 2*, B19 two
genre chips on) · `network=<name>` · `studio=<name>` (each `@>` on its GIN index) · `person=<people.id>` with
optional `role=director|creator|cast` (no role: any credit) · `length=` a band that belongs to the kind:
`under-2h | 2-3h | over-3h` (film runtime < 120 · 120–180 · > 180 min) or `1 | 2-4 | 5-plus` (show
`show_progress.total_seasons`). Unknown values are dropped, never an error; a band without its kind is ignored.
`parseWatchFilter(searchParams)`, `watchFilterHref(filter)` (fixed key order, empty = the bare path),
`toggleGenre`, `WATCH_LIST_PATH = "/watch"` (TASK-196 moves the list to /watch/list: one constant).

**Steps**
1. `src/lib/watch-filters.ts`: the type, parse, build, band table, words for each chip. Unit-tested pure.
2. `src/db/watch-queries.ts`: `watchList(filter = {})` gains the WHERE clauses in its one statement (person through
   `EXISTS` on `title_credits`, role when given; length on `runtime` / `sp.total_seasons`); `watchFacets(person?)`,
   one statement: tracked total, films, shows, the genres, networks and studios in the live catalog (most titles
   first), and the chosen person's name; `watchPeople(q)`: up to 8 (person, role) pairs whose name matches, with
   their title count, from `title_credits` (so only what the add path stored: cast is TMDB's top ten, `CAST_LIMIT`).
3. `src/app/api/watch/people/route.ts` (new): GET `?q=` (2+ characters) → `watchPeople`, inside the gate.
4. `src/components/WatchFilters.tsx` (new, client): from the facets and the current filter, builds every link in the
   browser (the Library's byte-budget pattern, D-175). Phone and tablet: *All · Film · TV* segment, then
   `ChipMenu` chips *Genre*, *Network*, *Studio*, *Person*, *Length* (length only once a kind is chosen), in a
   `GenreRow`-style scroll row. Desktop ≥ 1024: B19's rail in an aside (*Film or TV* segment, genre chips that
   wrap, *Network or studio* dropdown with a divider, *Person* field, *Length* segment). The person field is a
   combobox over `/api/watch/people` (3+ characters per ui.md's add rule is for external APIs; this one is ours:
   2); a chosen person shows as *Christopher Nolan · director* with a named clear button.
5. `src/app/watch/page.tsx`: reads `searchParams`, runs `watchList(filter)` and `watchFacets` together (one wave);
   lede *4 of 12 match.* when filtered; no match → the empty state, one line and *Clear filters* (a link to the
   bare path); no titles at all → the first-run search, as now. Desktop grid as `.dash-cols` (`--aside-w`).
6. `src/app/watch/loading.tsx`: a filter-row placeholder at the loaded height, so the skeleton spec still matches.
7. `src/app/globals.css`: the rail and chip row, tokens only.
8. `scripts/lib/ci-scope.mjs`: `watch: ["WatchFilters", "TitleRow", "TitleStatus"]` and the `src/app/api/watch/`
   routes under the watch area (TASK-187's note), with `test/ci-scope.test.ts`.
9. `test/query-budget.test.ts`: `/watch` becomes 2 queries, 1 wave.

**Files**: the nine above plus the tests. Not in "likely touched": `watch-queries.ts` (not `queries.ts`: the watch
reads live there since TASK-187), the people route, `loading.tsx`, `globals.css`, `ci-scope.mjs`, `query-budget`.

**Test strategy**
- AC-1 (the Check's two clauses): `test/watch-filters.test.ts` › "a person filter with role director lists only
  titles crediting them as director" (the same person cast elsewhere is left out) and › "network HBO lists only
  titles listing HBO".
- AC-2: `test/watch-filters.test.ts` › "length bands: 1h50/2h30/3h10 films, 1/3/6-season shows".
- AC-3: unit › "film + studio"; `test/e2e/watch-list.spec.ts` › "Film and a studio from the chips narrow the list,
  the URL carries both, a reload keeps them".
- AC-4: unit › "watchPeople offers a show's tenth-billed actor and the filter lists the show; an eleventh in TMDB's
  answer is never stored, so never offered" (through `src/lib/tmdb.ts`'s mapper and the add writer);
  e2e › "typing an actor offers them; choosing one lists the show".
- AC-5: e2e › "a filter with no matches draws the empty state and Clear filters"; › "the filters meet the floor at
  every width, light and dark" (real named controls, ≥ 24px, 44px on a phone chip, axe, contrast, screenshots per
  `ui.viewports`, the rail at 1024/1280).
- Parse/build round trip and bad values: unit.

**Risks**: other specs that open `/watch` (skeletons, shell, thumb-bar, markup) see the new chip row: run them in the
touched-spec pass. Facets add a query: budget updated, still one wave.

**Size check**: 7 source files plus tests, no schema: kept whole.

**Follow-ups (approved at plan)**: TASK-189 gets the `WatchFilter` shape and function names; TASK-196 gets
`WATCH_LIST_PATH` (moving the list is one constant).

**Plan revisions after approval (2, in the checkpoint commit)**:
- Step 4: the phone and tablet chips wrap in a row (`.filters`, as B16 draws them) instead of scrolling in a
  `GenreRow`-style row: a dropdown inside an `overflow-x` container is clipped.
- Step 4: the rail has a *Network* and a *Studio* dropdown, not one *Network or studio* dropdown with a divider:
  `ChipMenu` keys a choice on its label, and a network and a studio can share a name (Netflix, HBO).

## Review log

Verify R1 PASS | Audit R1 PASS | Spec R1 APPROVE | Schema R1 APPROVE | UI: not run by ui-verifier (screenshots of the 360, 390 and 1280 states read by hand from the spec's run; not independent) | Drift R1 update first (behind 2; conflicts in globals.css, watch-queries.ts, TASK-196) → rebased | Verify R2 PASS | CI R1 FAIL (settings.spec.ts:256, w390-light: my .sk-seg rule overrode Settings' skeleton) → renamed .sk-kindseg | Verify R3 PASS (touched specs, 70) | CI R2 FAIL (ci-scope.test.ts: 8.4's @modal/(.)watch route reaches TitleStatus, unmapped) → mapped | Verify R4 PASS (180 files)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 4
- Review rounds: 1
- First-pass AC FAILs: 0 (one browser-spec failure on the way: *Clear filters* was 41px, fixed to 44px before the first push)
- Plan revisions after approval: 2
