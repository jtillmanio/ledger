---
id: TASK-205
title: 8.9 Refresh shows (3 of 3) — where to watch on screen: dated providers, the filter, JustWatch's credit
status: Review
depends_on: [TASK-204, TASK-190, TASK-191]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 429428f3
---

# TASK-205 — 8.9 Refresh shows (3 of 3) — where to watch on screen: dated providers, the filter, JustWatch's credit

## Goal

A title shows where it streams with the date that was checked, greyed when it's over a month old; the list can be filtered by service; and JustWatch is credited beside TMDB.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.9 Refresh shows: new seasons and where to watch (M24). Feature F-54. Its **Check:** is AC-1, verbatim.
- **Split, 3 of 3**; its merge ticks 8.9.
- **On the sheet** (frame B22, `design/MR-B2-Watch-screens-1.dc.html`): provider names with their date (*Netflix · as of 3 Oct*), greyed and struck through when older than 30 days, and *Check where to watch* (TASK-204's per-title refresh), never fetched on render (MR-Q22).
- **On the list:** *Refresh where to watch · N titles* (TASK-204's bulk refresh) and a *Where to watch* filter beside TASK-188's, reading the latest snapshot; a saved view (TASK-189) can hold it.
- **Attribution:** JustWatch's beside TMDB's at the foot (TASK-183's `TmdbCredit`): the data comes from JustWatch, and attribution is its condition.
- Decisions: D-74, MR-Q22. Design: B22; `docs/04-design.md` § 11. Interface.
- *From TASK-204 (8.9, PR #448):* the data is built. `POST /api/watch/providers` takes `{ titleId }` →
  `{ ok, titleId, region, fetchedAt, providers: [{ provider, kind }] }` (404 no such live title; TMDB's 429
  with `Retry-After`, 404, 502, 503 change nothing), or `{ titleIds }` (1–50) → `{ ok, total, refreshed,
  failed, remaining, retryIn? }`: a bulk refresh stops at TMDB's rate, so the list sends `remaining` again
  after `retryIn` seconds, or says how many it did. A snapshot's date is `title_provider_checks.fetched_at`
  (one row per title and region), which exists even when TMDB lists nothing (*Not streaming · checked 3 Oct*);
  no check row means never checked. A soft-deleted title keeps its `title_providers` rows, so every reader
  (the sheet, the filter) joins `titles` with `deleted_at IS NULL` (hard rule 4).
- *From TASK-197 (8.7, PR #484):* *Where to watch* on the watch dashboard's Now hero (frame B1, a grey link:
  *Where to watch: Disney+ · as of 3 Nov*) isn't drawn: it needs the hero title's snapshot with its check's
  date, one more read on `/watch` (`src/app/watch/page.tsx`, one `Promise.all` wave; the hero is
  `src/components/WatchNow.tsx`). Draw it with this task's states (not checked, nothing listed, older than
  30 days), and raise `test/query-budget.test.ts`'s `/watch` entry from 6 queries to 7 (still one wave).

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, with recorded fixtures: the *Netflix* filter shows only titles whose latest snapshot lists Netflix; the JustWatch attribution renders. TASK-203 and TASK-204 prove the rest; this part's merge ticks 8.9):
with recorded fixtures:
  - a show TMDB now lists with 3 seasons, where 2 were stored, gains one
    `seasons` row, keeps its season statuses, and goes from `caught_up` to
    `watching`;
  - a provider refresh replaces that title's rows and stamps `fetched_at`;
  - the *Netflix* filter shows only titles whose latest snapshot lists Netflix;
  - no page render calls TMDB, and the JustWatch attribution renders.
- [x] AC-2: Given a provider row fetched 31 days ago, the sheet shows it greyed and struck through with its date; fetched yesterday, in normal text.
- [x] AC-3: *Check where to watch* on a sheet refreshes that title and the date updates without a reload; the list's bulk refresh says how many titles it refreshed.
- [x] AC-4: The filter offers only providers present in some title's latest snapshot, and combines with film or TV.
- [x] AC-5: Where to watch meets the UX floor (`docs/04-design.md` § 10. The UX floor): no providers, stale, pending and error states drawn, staleness said in text as well as grey, every control real with a name and ≥ 24px, contrast in light and dark, screenshots at each `ui.viewports` width.

## Out of scope

- A scheduled refresh (7.6), other regions.

## Files likely touched

- `src/components/WhereToWatch.tsx` (new), `src/components/TitleDetail.tsx` — the sheet
- `src/lib/watch-filters.ts`, `src/db/queries.ts`, `src/components/WatchFilters.tsx` — the filter
- `src/app/watch/list/page.tsx` — the bulk refresh
- `src/components/TmdbCredit.tsx` — JustWatch's line
- `test/watch-filters.test.ts`, `test/e2e/where-to-watch.spec.ts` (new)

## Verification

- Automated: `test/watch-filters.test.ts` (the Netflix filter), `test/e2e/where-to-watch.spec.ts` (stale greying, the per-title refresh, the attribution).
- Manual: `npm run dev`, a sheet at 390px → expected: B22's *Where to watch*.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The *Where to watch* filter offers and matches streaming kinds only (flatrate, free, ads), never rent or buy:
  a candidate decision (approved at plan) → docs/review/decisions.md § D-232
- B22 draws *Check now* as an inline link at the end of the row; it is built as a secondary button under it, so
  its target meets the UX floor (44px on a phone) and it can say pending and busy → not tracked: deliberate, the
  UX floor's target rule; said in PR #487
- 8.9 stays unticked: its Check's new-seasons clause is TASK-203's, still Ready; the roadmap sweep ticks 8.9 when
  TASK-203 is accepted → not tracked: `list-roadmap-ticks.ps1` reports 8.9 partial until then
- The dashboard hero's *Where to watch* line was not walked in a browser on the development database (nothing in
  Now there); it is unit-tested and asserted in `test/e2e/watch-dashboard.spec.ts` → not tracked: the owner's
  preview walk (ready gate *Preview walked at 360–412px*) covers it

## Plan

Approved by the owner, 2026-12-14 ("approve plan with recommendations"). Run in an Opus session though the task
is `model: sonnet`: the owner asked for the whole flow in this session.

**Steps**

1. `src/lib/where-to-watch.ts` (new): one pure helper reads a snapshot (`checked_at`, the provider rows, `now`)
   as `never` (no check row), `none` (checked, nothing listed: *Not streaming · checked 3 Oct*), `fresh`, or
   `stale` (checked more than 30 days ago); the names, streaming first (flatrate, free, ads), then *Rent or buy:
   …*; the check's Eastern day, *as of 3 Oct* (`easternDay`, `dayWhen`).
2. `src/db/watch-queries.ts`: `watchTitle` and `watchNow` read the snapshot (the US check's `fetched_at` and the
   rows) inside their own statement, so no page gains a query: `/watch` stays 6 queries in one wave, not the 7
   TASK-197's note expected, and `/watch/title/[id]` stays 1. `watchFacets` adds `providers` (streaming kinds,
   live listed titles, most titles first); `listRows` adds `provider` as an `EXISTS` on `title_providers`
   (US, streaming kinds).
3. The filter offers and matches streaming kinds only (flatrate, free, ads): with rent and buy nearly every film
   is on Apple TV and Amazon (recommendation, approved; a candidate decision at close-out).
4. `src/lib/watch-filters.ts`: `provider=<name>` in `WatchFilter`, `parseWatchFilter`, `watchFilterHref`,
   `withValue`, `filterWords`; `storedFilter` in watch-queries reads it, so a saved view holds it.
   `src/components/WatchFilters.tsx`: a *Where to watch* chip (phone, tablet) and dropdown (rail), as Network's.
5. `src/components/WhereToWatch.tsx` (new, client): the sheet's row (names, *as of*, greyed `--faint` and struck
   `--faint-deco` with *out of date* in words when stale) and *Check where to watch* / *Check now* (`POST
   /api/watch/providers { titleId }`), which updates the row in place, with pending (`aria-busy`) and error
   states (rate-limited with its wait, no key, failed); and `RefreshWhereToWatch`, the list's *Refresh where to
   watch · N titles* over the rows shown, sent 50 at a time, waiting out `retryIn`, then *Refreshed 38 titles ·
   2 couldn't be checked*, and `router.refresh()`.
6. `src/components/TitleDetail.tsx`: a *Where to watch* row in *Your record* (B22). `src/components/WatchNow.tsx`:
   the hero's grey link *Where to watch: Disney+ · as of 3 Nov* (B1) in the same states.
   `src/app/watch/list/page.tsx`: the bulk refresh under the rows.
7. `src/components/TmdbCredit.tsx`: *Where to watch: JustWatch.* after TMDB's sentence, as B1, B20 and B22 draw it.
   `src/app/globals.css`: the row, the stale state, the hero link.
8. `design/mockups.html` `watchlistpage` frame and `design/mockups-index.md`: the *Where to watch* chip and the
   bulk refresh, redrawn (ui.redrawFiles).

**Files**: the eight steps' files; not in *Files likely touched*: `src/lib/where-to-watch.ts`,
`src/db/watch-queries.ts` (where the reads are; `queries.ts` has none), `src/components/WatchNow.tsx` (TASK-197's
note), `src/app/globals.css`, the two design files, and the tests below.

**Test strategy**

- AC-1: `test/watch-filters.test.ts` *the Netflix filter shows only titles whose latest snapshot lists Netflix*
  (a removed title and a rent-only one left out); `test/e2e/watch-credit.spec.ts` and
  `test/e2e/watch-add.spec.ts`'s credit text with JustWatch's sentence; `test/where-to-watch-screen.test.tsx`
  renders `TmdbCredit` with it.
- AC-2: `test/where-to-watch-screen.test.tsx` (31 days stale, yesterday fresh, the words); the e2e (greyed and
  struck at 31 days, normal at 1).
- AC-3: `test/e2e/where-to-watch.spec.ts` with the POST fulfilled from a recorded answer: the date updates
  without a reload; the bulk refresh says how many it refreshed.
- AC-4: `test/watch-filters.test.ts` (the facets offer only providers some live title lists; provider + kind
  combine; the key round-trips through the URL and `storedFilter`); the e2e chooses Netflix with Film.
- AC-5: the e2e's floor test (axe, contrast in light and dark, the four states, screenshots at each
  `ui.viewports` width); `test/watch-detail.test.tsx` and `test/watch-dashboard.test.ts` for the reads.

**Risks**: about 12 files besides tests, over the split threshold; kept whole (owner-approved recommendation):
it is already the last of a three-way split, every piece reads the one helper, and there is no schema change.
The new spec may trip `e2e-budget`; `e2e-growth` needs the owner's word, so ask.

**Follow-ups**: the streaming-only filter, a candidate decision → `docs/review/decisions.md` (propose at
close-out).

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS (f715151e) | CI R1 PASS (all ten e2e shards, e2e-budget, tests, Vercel; run 49437558938)
- Schema R1 APPROVE | Spec R1 APPROVE (note: `whereLine` unused outside its test → removed, 356fb1cb)
- Audit R1 CHANGES (AC-5 UNPROVEN: the pinned floor test checked light only; bulk refresh's retry and failed count
  untested) → fixed (b87a2fbb) → Audit R2 PASS
- UI R1 PASS (all six widths, light and dark; the hero's line not walked: nothing in Now on the development
  database; one real bulk refresh wrote snapshots for movie-329865 and tv-1396 there)
- Close-out check R1 CHANGES (decisions.md's *next new decision* pointer still named D-232) → R2 APPROVE
- Spec, schema: not re-run after 356fb1cb and b87a2fbb (a test-only change and a removed unused export; no file
  either reviewed for its verdict changed behaviour)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1 (plus the touched specs after each fix)
- Review rounds: spec 1, schema 1, audit 2, UI 1
- First-pass AC FAILs: 1 (AC-5's dark contrast unproven)
- Plan revisions after approval: 0
