---
id: TASK-190
title: 8.3 Lists and season progress (5 of 5) — saved views on the list: save, rename, add by hand, remove, put back
status: Done
depends_on: [TASK-189]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 88b3272d
---

# TASK-190 — 8.3 Lists and season progress (5 of 5) — saved views on the list: save, rename, add by hand, remove, put back

## Goal

From the watch list you can save the current filters as a named view, open it again, add titles by hand or remove them, and see which are there by hand and which were removed.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.3 Lists and season progress (M23). Feature F-51. Its **Check:** is AC-1, verbatim.
- **Split, 5 of 5**; its merge ticks 8.3.
- **The toolbar row** above the controls holds the views; *Save view* names the current filters; each view can be renamed or deleted; *New view* starts empty and takes additions (frames B16–B18, `design/MR-B2-Watch-screens-1.dc.html`).
- *Add to view…* on any title's row (and its sheet once 8.4 lands, TASK-191); *Remove from this view* on a matching row hides it there only; rows there by hand carry a grey *added* tag; removed titles list under a collapsed *Removed · 2*, each with *Put back*. Each write has an Undo (`src/components/Undo.tsx`).
- The owner's examples (*Disney Animated*, *DCOM*, *Nolan*) are illustrations; any combination of TASK-188's filters can be saved.
- *Add these to a shelf…* (B18) is 8.6's (TASK-202).
- Decisions: D-177. Design: B16–B18; `docs/04-design.md` § 11. Interface.
- *From TASK-187 (8.3, PR #444):* the watch list's own frame in `design/mockups.html`, and its `design/mockups-index.md` row, are owed by 8.3 (mockups-index § Nov 2026, mediums review: "— (new) the watch list and saved views … B16–B19 · 8.3") and not drawn yet: TASK-187 left it to the last 8.3 part, so B16–B19 (rows, filters, views, *added*, *Removed*) are drawn once, whole, from what TASK-187, TASK-188 and this task build (standing rule 6). The list's runtime reads *2h 49m* (the roadmap's wording), not B16's *1 h 49*.
- *From TASK-189 (8.3, PR #456, D-224):* the data is built. Reads (`src/db/watch-queries.ts`): `watchViews()` (id, name, filters, by name) for the toolbar, and `watchViewList(id)` → `{ view, rows: ListRow & { added }, removed }`, or null. `rows` are the members, `added` is the grey tag, and `removed` is *Removed · N*, listing removed titles the filters would show. `watchViewList` is two reads one after the other (the view's filters, then its list), so a page that opens a view adds one wave to `/watch`'s query budget (`test/query-budget.test.ts`); raise it with a reason there, or read `watchViews()` and the list together. Writes: `POST /api/watch/views` `{ name, filters? }` (*Save view*, *New view*); `PATCH /api/watch/views/[id]` `{ name }` | `{ titleId, add: true }` | `{ titleId, remove: true }` | `{ titleId, putBack: true }`; `DELETE /api/watch/views/[id]`. Each answers `{ ok, change }`, and the Undo toast sends `POST /api/watch/views { undo: change }`: 409 once something moved since, 409 for a name in use (the error text says which), 404 for no view or no live title. Removing a hand-added title that no filter matches leaves no Put back (it isn't under *Removed*): *Remove* on an *added* row reads as taking it out.
- *From TASK-196 (8.7, PR #457):* the watch list moved from `/watch` to `/watch/list` (`src/app/watch/list/page.tsx`; `/watch` is now the dashboard). `WATCH_LIST_PATH` in `src/lib/watch-filters.ts` is the one place the path lives, and `watchFilterHref` builds `/watch/list?…`; the nav's *List* item (`watch-list` in `src/components/nav/items.ts`) points there. Saved views open on `/watch/list`, and the specs use `test/e2e/watch-list.spec.ts`'s new paths.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser: a view saved as studio + film reopens with both filters set and survives a reload; a film added by hand appears with an *added* tag; a removed film is absent from the view and *Put back* restores it. TASK-186 to TASK-189 prove the rest; this part's merge ticks 8.3):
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
- [x] AC-2: *Save view* with a studio and film chosen, named *Disney Animated*, adds the view to the toolbar row; opening it after a reload sets both filters.
- [x] AC-3: *Add to view…* on a row that no filter of *Nolan* matches puts it in *Nolan* with a grey *added* tag; *Remove from this view* on a matching row moves it under *Removed · 1*, and *Put back* returns it; each toast's Undo reverses its write.
- [x] AC-4: *New view* named *Favourites* shows its empty state until a title is added, then exactly that title.
- [x] AC-5: The views meet the UX floor (`docs/04-design.md` § 10. The UX floor): an empty view and the collapsed *Removed* drawn, every view, menu item and *Put back* a real control with a name and ≥ 24px, contrast in light and dark, screenshots at each `ui.viewports` width.

## Out of scope

- *Add these to a shelf…* (8.6, TASK-202).
- Saved views on other lists (2.9).

## Files likely touched

- `src/components/WatchViews.tsx` (new) — the toolbar row, save, rename, delete
- `src/components/TitleRow.tsx`, `src/components/Menu.tsx` — *Add to view…*, *Remove from this view*, the *added* tag
- `src/app/watch/page.tsx` — the views and *Removed · N*
- `test/e2e/watch-views.spec.ts` (new) — the Check's browser clauses and the ACs

## Verification

- Automated: `test/e2e/watch-views.spec.ts`.
- Manual: `npm run dev` at 360px and 1280px → expected: the toolbar row as B16–B17, *Removed · N* collapsed.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- B18's *Add these to a shelf…* on the filtered list is 8.6's, not this part's → docs/tasks/TASK-202-title-shelves-screen.md § Context (already there)
- After a toast's *Undo*, focus falls back to the action bar rather than the control that made the write: the shared toast's behaviour (`src/components/Undo.tsx`), the same on every screen → not tracked: not this task's code, and no screen's floor asks otherwise
- `truncateAll` (`test/db.ts`) doesn't empty `watch_views` → not tracked: the two suites that seed views (`test/watch-views.test.ts`, `test/query-budget.test.ts`) empty it themselves
- The development database lacked migration 0050 (TASK-189's `watch_views`), so the first UI walk couldn't run → not tracked: fixed in this session with `npm run db:migrate` against development
- `filterWords` uses the chips' own words, so a length reads *Under 2h* mid-line where B16 writes *under 2 h*, and a person filter shows the name without its role → not tracked: cosmetic, no AC or frame asks for it (spec-reviewer round 2, non-blocking)
- A filter chip changed inside a view leaves the view for the plain filtered list (there is no PATCH for a view's filters) → not tracked: by design, written in the `watchlistpage` frame's notes (`design/mockups.html`)

## Plan

Approved by the owner with the recommendations below (2026-12-11, `/implement-task TASK-190 (approve plan with recommendations)`).

**Steps**
1. `src/lib/watch-filters.ts`: `?view=<id>` is the one key a saved view takes (`watchViewHref(id)`, `parseViewId(params)`); a view's link is `/watch/list?view=<id>`, and a filter chip changed inside a view goes to the plain filtered list (the view's filters are its own; no PATCH for filters exists).
2. `src/db/watch-queries.ts`: export `watchViewRows(view)` (the second half of `watchViewList`, which now calls it), so the page reads `watchViews()` once for the toolbar and the open view's filters, then the view's rows with the facets: no view, one wave (list, facets, views: 3 queries); a view, two waves (views, then rows and facets: 3 queries). `test/query-budget.test.ts` adds a `/watch/list?view` route at `{ queries: 3, waves: 2 }` with its reason, and `/watch/list` rises to 3 queries, 1 wave.
3. `src/components/WatchViews.tsx` (new, client): the toolbar row `role="group" aria-label="Saved views"` as B16: *All* and each view are links (`aria-current` on the open one), then *+ Save view* when the list is filtered and no view is open, otherwise *+ New view* (a view with no filters); the open view gets a `⋯` menu (*Rename…*, *Delete view*). One name sheet (the shared `Sheet`) serves save, new and rename, a 409's reason under the field (`field-err`). Also `TitleViewMenu` (a row's `⋯`: *Add to view…*, which opens a sheet listing the other views; *Remove from this view* in a view) and `PutBack`. Every write pushes an Undo (`POST /api/watch/views { undo }`) and refreshes or navigates (save/new → the view; delete → the plain list; their undo back). The sheets load lazily, as `ToastOffer` does, to keep `/watch/list`'s own JS near its ceiling. *(Revision 1, in Phase 2: the lazy sheets need a module of their own, so they are `src/components/WatchViewSheets.tsx` (new), an eleventh file.)* *(Revision 2, in Phase 3: two suites pin what the branch adds. `test/e2e/shard-times.json` gets the new spec's time (the shard plan's balance, as #457 did), and `docs/review/copy-pass.md` a `watchlistpage` section (every screen in the index has one).)* *(Revision 3, in Phase 5: spec-reviewer and the UI walk both read *1 in Favourites, plus 1 added by hand* as two titles. The lede is now B16's whole line, *N in View: Film · Drama, plus M added by hand.*, the view's filters in words (`filterWords` in `src/lib/watch-filters.ts`), and a view with no filters reads *N in View.*)* *(Revision 4, in Phase 5: spec-reviewer round 2 asked for the branches the browser spec doesn't reach; `test/watch-filters.test.ts` gets a pure `filterWords` test.)*
4. `src/components/TitleRow.tsx`: the grey `added` badge (`bdg kind`, B16) beside the title, and an optional row menu slot.
5. `src/app/watch/list/page.tsx`: reads the view; the chips show its filters (AC-2); the lede reads *N in **View**, plus M added by hand.* (B19's wording; Revision 3, in step 3, gives the shipped line); an empty view is a `--raise` empty slate (*Nothing in Favourites yet.* with one action, *Open the whole list*); *Removed from this view · N* is a native `<details>` at the foot (collapsed, B16; open, B17), each row with *Put back*. An unknown `?view=` opens the plain list.
6. `src/app/globals.css`: the views row, the `added` badge, the fold and the row `⋯` (tokens only, 44px targets).
7. `test/e2e/watch-views.spec.ts` (new, `@area: watch`, run once at w390-light): the Check's browser clauses and AC-2 to AC-5, including the floor's screenshots at every `ui.viewports` width, light and dark.
8. `design/mockups.html` + `design/mockups-index.md`: a new `watchlistpage` frame (phone 360) drawn from what 8.3 built (rows, the filters, the views row, *added*, *Removed* open), its notes naming B16–B19 and what differs (*2h 49m*, the views as links, *+ New view*, the view's `⋯`); the index's "— (new) the watch list and saved views" row marked **drawn** for 8.3.

**Test strategy**: AC-1 (browser clauses), AC-2, AC-3, AC-4 and AC-5 → `test/e2e/watch-views.spec.ts` (one test per AC, plus a floor test); the two-wave read → `test/query-budget.test.ts`. The Check's non-browser clauses are TASK-186–189's tests, already merged.

**Size check**: 10 files (8 code and tests, 2 for the mockup redraw `ui.redrawFiles` requires). Kept whole on the recommendation: this is already the 5th part of a split, and the redraw belongs in the same PR (standing rule 6).

**Risks**: `/watch/list`'s JS ceiling (12,400 B; Lighthouse only while `LIGHTHOUSE_MODE` is on); the e2e budget (main is over D-161's ceiling: an `e2e-growth` label is the owner's word, asked, never assumed).

**Follow-ups (approved at plan)**: none found at planning.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 FAIL(2: copy-pass had no `watchlistpage` section; e2e-shards balance 1.0308 with the new spec unpriced) → R2 PASS → R3 invalid (read page.tsx mid-edit) → R4 FAIL(1: axe target-size on `.view-add`, the sticky media bar over the views row after the row-menu step) → R5 PASS but 9 deadlocks in `test/follows.test.ts` from a test file run beside it on the same database (alone: 88/88) → R6 PASS (rebased on main at a33a715e, head 9138dab5: 181 files, 3605 tests; the spec 5/5)
- CI R1 PASS (2e422cc4, run 48812134746) → R2 PASS (9138dab5: every e2e shard, e2e-budget, check, tests, Vercel)
- Audit R1 PASS
- Spec R1 APPROVE (note: the lede counted *added by hand* twice) → R2 APPROVE (lede fixed; notes taken: plan step 5 pointer, a `filterWords` unit test)
- Schema R1 APPROVE (minor: a stale `listRows` comment, fixed)
- UI R1 NOT RUN (development lacked migration 0050; `npm run db:migrate`) → R2 CHANGES (AC-2–AC-5 PASS at every width, light and dark; the lede defect) → fixed in 8f37bdeb → R3 APPROVE (the lede with filters, plus added by hand, and with none, at 360 and 1280, light and dark; no console errors; development left as found)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 6 (R3 invalid)
- Review rounds: 2
- First-pass AC FAILs: 0 (one copy defect, the lede, found in review)
- Plan revisions after approval: 4
