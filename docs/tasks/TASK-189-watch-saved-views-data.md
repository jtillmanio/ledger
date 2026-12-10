---
id: TASK-189
title: 8.3 Lists and season progress (4 of 5) — saved views: storage and membership, filter ∪ added − removed
status: Ready
depends_on: [TASK-188]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-189 — 8.3 Lists and season progress (4 of 5) — saved views: storage and membership, filter ∪ added − removed

## Goal

A named view keeps its filters and the titles you added or removed by hand, and its members are always worked out when read, never stored.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.3 Lists and season progress (M23). Feature F-51. Its **Check:** is AC-1, verbatim.
- **Split, 4 of 5.**
- **Stop and ask at plan time** (the entry): 2.9's views are stored URLs, and a URL is the wrong place for a list of title ids. Proposed: `watch_views(id, name, filters jsonb)` and `watch_view_titles(view_id, title_id, kind IN ('added', 'removed'))`, both exported (hard rule 7). The entry's draft has `user_id`; D-91 drops it (hard rule 3). `filters` is TASK-188's URL shape.
- **Membership is computed in the query** (hard rule 2): *filter ∪ added − removed*. A view with no filters is entirely hand-picked; a title added later that matches joins on its own.
- **2.9 is not built** (`docs/05-roadmap.md` § 2.9 owns saved views for the run list and the master list, *the same component and storage*). This task stores watch's views first; the plan says whether the API and component are shaped for 2.9 to reuse, and that note goes to 2.9 as a follow-up.
- **Writes:** create, rename, delete (deleting a view changes no title), add, remove, put back; each with an Undo payload.
- Decisions: D-91, D-110. Data model § 4.1's 8.3 row. Rules: `.claude/rules/schema.md`.
- *From TASK-188 (8.3, PR #453):* `filters` is `src/lib/watch-filters.ts`'s `WatchFilter`: `{ kind?: "movie" | "tv"; genres?: string[] (every one must match); network?; studio?; person?: people.id; role?: "director" | "creator" | "cast"; length?: band }`, where a band belongs to the kind (films `under-2h | 2-3h | over-3h`, shows `1 | 2-4 | 5-plus`) and a band with no kind is dropped. Read a stored one through `parseWatchFilter(new URLSearchParams(watchFilterHref(filters).split("?")[1]))`, or store the object and run it through `watchList(filter)` (`src/db/watch-queries.ts`), which already takes it; `watchFilterHref(filter)` builds the link that reopens it, and `toggleGenre`, `withKind`, `withValue` and `withPerson` change one key. Validate `filters` on write with the parser's rules: unknown values are dropped, never an error.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test`: a view saved as studio + film reopens with both filters set and includes a matching film added after it was saved; deleting the view changes no title; a film added by hand is a member though no filter matches it; a matching film removed from the view is absent there and still on the unfiltered list, and *Put back* restores it; a view with no filters holds exactly its additions. TASK-190 proves the screen and ticks 8.3):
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
- [ ] AC-2: No new table carries a `user_id`; both are in `src/db/export-tables.ts`; a title soft-deleted after it was added by hand is a member of no view.
- [ ] AC-3: Renaming a view to a name already in use among views (case and spacing aside) is refused with 409 and writes nothing, as 5.1 refuses a shelf name.
- [ ] AC-4: Adding a title the filter already matches stores no `added` row (or the plan's equivalent), so removing it later hides it.

## Out of scope

- The views' screen (TASK-190).
- Saved views on the run list and the Library (2.9).
- Order or notes on a view (a shelf's, 8.6).

## Files likely touched

- `src/db/schema.ts`, `drizzle/0042_*` — the two tables, if approved
- `src/db/export-tables.ts` — both
- `src/db/queries.ts` — membership
- `src/db/writes.ts`, `src/app/api/watch/views/route.ts` (new), `src/app/api/watch/views/[id]/route.ts` (new) — the writes
- `test/watch-views.test.ts` (new) — the Check's data clauses and the ACs

## Verification

- Automated: `test/watch-views.test.ts`, `test/export-tables.test.ts`.
- Manual: None beyond the tests: no screen yet.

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
