---
id: TASK-205
title: 8.9 Refresh shows (3 of 3) — where to watch on screen: dated providers, the filter, JustWatch's credit
status: Ready
depends_on: [TASK-204, TASK-190, TASK-191]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, with recorded fixtures: the *Netflix* filter shows only titles whose latest snapshot lists Netflix; the JustWatch attribution renders. TASK-203 and TASK-204 prove the rest; this part's merge ticks 8.9):
with recorded fixtures:
  - a show TMDB now lists with 3 seasons, where 2 were stored, gains one
    `seasons` row, keeps its season statuses, and goes from `caught_up` to
    `watching`;
  - a provider refresh replaces that title's rows and stamps `fetched_at`;
  - the *Netflix* filter shows only titles whose latest snapshot lists Netflix;
  - no page render calls TMDB, and the JustWatch attribution renders.
- [ ] AC-2: Given a provider row fetched 31 days ago, the sheet shows it greyed and struck through with its date; fetched yesterday, in normal text.
- [ ] AC-3: *Check where to watch* on a sheet refreshes that title and the date updates without a reload; the list's bulk refresh says how many titles it refreshed.
- [ ] AC-4: The filter offers only providers present in some title's latest snapshot, and combines with film or TV.
- [ ] AC-5: Where to watch meets the UX floor (`docs/04-design.md` § 10. The UX floor): no providers, stale, pending and error states drawn, staleness said in text as well as grey, every control real with a name and ≥ 24px, contrast in light and dark, screenshots at each `ui.viewports` width.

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
