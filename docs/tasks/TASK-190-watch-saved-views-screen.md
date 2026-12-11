---
id: TASK-190
title: 8.3 Lists and season progress (5 of 5) — saved views on the list: save, rename, add by hand, remove, put back
status: Ready
depends_on: [TASK-189]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser: a view saved as studio + film reopens with both filters set and survives a reload; a film added by hand appears with an *added* tag; a removed film is absent from the view and *Put back* restores it. TASK-186 to TASK-189 prove the rest; this part's merge ticks 8.3):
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
- [ ] AC-2: *Save view* with a studio and film chosen, named *Disney Animated*, adds the view to the toolbar row; opening it after a reload sets both filters.
- [ ] AC-3: *Add to view…* on a row that no filter of *Nolan* matches puts it in *Nolan* with a grey *added* tag; *Remove from this view* on a matching row moves it under *Removed · 1*, and *Put back* returns it; each toast's Undo reverses its write.
- [ ] AC-4: *New view* named *Favourites* shows its empty state until a title is added, then exactly that title.
- [ ] AC-5: The views meet the UX floor (`docs/04-design.md` § 10. The UX floor): an empty view and the collapsed *Removed* drawn, every view, menu item and *Put back* a real control with a name and ≥ 24px, contrast in light and dark, screenshots at each `ui.viewports` width.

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
