---
id: TASK-203
title: 8.9 Refresh shows (1 of 3) — Check for new seasons, on the dashboard and a show's sheet
status: Review
depends_on: [TASK-196, TASK-191]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 2716b7b1
---

# TASK-203 — 8.9 Refresh shows (1 of 3) — Check for new seasons, on the dashboard and a show's sheet

## Goal

When you ask, the app re-reads every show that is still running, adds any new seasons without touching what you've marked, and tells you which shows have one.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.9 Refresh shows: new seasons and where to watch (M24). Feature F-54. Its **Check:** is AC-1, verbatim.
- Backlog intake, 2026-10-20; D-74. Depends on 8.1 and 8.3. **Split, 1 of 3** (new seasons, a providers table and its refresh, and providers on screen with a filter and attribution are API, schema and UI). This part is new seasons.
- **Check for new seasons**, on the watch dashboard and on a show's sheet, re-reads `/tv/{id}` through TASK-183's client for each show whose `tmdb_status` isn't *Ended* or *Canceled*, within TMDB's rate. It adds the new `seasons` rows and updates `tmdb_status`; existing season rows and every status row stay as they are. A new season turns a `caught_up` show back to `watching` (derived), and the toast names it: *Severance S3 is listed* (frame B8, `design/MR-B1-Watch-dashboard-2.dc.html`; MR-Q8).
- **The pattern** is 5.8's *Checked 3 days ago · Check now* (the entry): a grey line with its date, refreshed only on the press, never on a page render (MR-Q22; `.claude/rules/ui.md`).
- A daily cron for it is a later option, with 7.6.
- Decisions: D-74, MR-Q8, MR-Q22. Design: B8.
- *From TASK-198 (8.8, PR #465):* `/watch/status`'s In flight draws *Waiting for a new season* (caught-up returning shows, `WatchStatusPanel.tsx`) without its foot, *Checked 3 days ago · Check now* (frames B7, B8, B15). That foot is this task's check: it belongs under the Waiting group too, alongside the dashboard and the show's sheet.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, with recorded fixtures: a show TMDB now lists with 3 seasons, where 2 were stored, gains one `seasons` row, keeps its season statuses, and goes from `caught_up` to `watching`; and that no page render calls TMDB. TASK-204 and TASK-205 prove where to watch; TASK-205's merge ticks 8.9):
with recorded fixtures:
  - a show TMDB now lists with 3 seasons, where 2 were stored, gains one
    `seasons` row, keeps its season statuses, and goes from `caught_up` to
    `watching`;
  - a provider refresh replaces that title's rows and stamps `fetched_at`;
  - the *Netflix* filter shows only titles whose latest snapshot lists Netflix;
  - no page render calls TMDB, and the JustWatch attribution renders.
- [x] AC-2: Given an *Ended* show and a *Returning Series* show, *Check for new seasons* requests only the returning one.
- [x] AC-3: Given season 1 stored as watched with a rating, a refresh that rewrites season 1's overview keeps its `season_status` row and rating.
- [x] AC-4: The dashboard's line says when it last checked, in grey; with TMDB failing, the press shows an error line and writes nothing.
- [x] AC-5: *Check for new seasons* meets the UX floor (`docs/04-design.md` § 10. The UX floor): pending, done and error states drawn, the button real with a name and ≥ 24px, the toast announced (`aria-live`), contrast in light and dark, screenshots at each `ui.viewports` width.

## Out of scope

- Where to watch (TASK-204, TASK-205).
- A scheduled refresh (7.6).

## Files likely touched

- `src/db/watch-catalog.ts` (or `src/db/writes.ts`) — the refresh, keeping statuses
- `src/app/api/watch/refresh/route.ts` (new) — the press
- `src/components/CheckNewSeasons.tsx` (new), `src/app/watch/page.tsx`, `src/components/TitleDetail.tsx` — the line, the button and the toast
- `test/watch-refresh.test.ts` (new), `test/fixtures/tmdb-*.json` — the fixtures

## Verification

- Automated: `test/watch-refresh.test.ts` (the Check's new-season clause, statuses kept, ended shows skipped); a browser spec that fails on any TMDB request during a render.
- Manual: `npm run dev` with a caught-up fixture show → *Check for new seasons* → expected: the toast, and the show back under *Watching*.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The dashboard's *Checked 3 days ago · Check for new seasons* line isn't drawn in B1–B6, so it is built as the quietest line in the side column; the frames want it → docs/OWNER-CHECKLIST.md § Actions from follow-ups
- The toast follows B8's drawn copy (*Severance season 3 is out.*), not this task's *Severance S3 is listed* (B8 outranks the task text, D-177) → not tracked: noted in design/mockups.html's 8.9 note
- A daily cron for the check stays with 7.6 → not tracked: already tracked in docs/05-roadmap.md § 7.6

## Plan

Approved 2026-12-15 (owner: "approve plan with recommendations"). No schema change: *last checked* is the
stamp `writeTitle` already puts on `titles.fetched_at` at every re-read.

**Steps**
1. Fixture `test/fixtures/tmdb-tv-three-seasons.json`: `tmdb-tv-two-seasons.json`'s Severance with season 3
   added and season 1's overview rewritten. Write `test/watch-refresh.test.ts` first (fails: no route).
2. `src/lib/watch-seasons.ts` (client-safe): `ENDED_STATUSES` (`Ended`, `Canceled`), `stillRunning(status)`,
   `checkedWords(at, now)` (*Not checked yet* · *Checked just now* (< 1 h) · *today* · *yesterday* · *n days
   ago*, by the Eastern day, D-67) and `foundWords(found)` (the toast: B8's *Severance season 3 is out.* /
   *Severance is back in Watching · S3 next*; several shows *New seasons for 3 shows.* naming each).
3. `src/db/watch-seasons.ts`: `checkSeasons(titleIds?)`: the live shows whose `tmdb_status` isn't Ended or
   Canceled (NULL counts as running), optionally narrowed to ids; `readTitle('tv', …)` ten at a time (TMDB's
   rate, as `refreshProviders`); a 429 stops cleanly with `remaining` + `retryIn`. Each answer in its own
   transaction: lock the live title row, read its stored season numbers (≥ 1) and `show_progress.state`,
   `writeTitle` (catalog only: no status row touched, no season deleted), read the state again. Answers
   `{ total, checked, found: [{ titleId, name, seasons, back, next }], failed, remaining, retryIn? }`. A failed
   read writes nothing.
4. `src/db/watch-queries.ts`: `seasonsCheck()` → `{ shows, checked_at }` (running live shows; the oldest
   `fetched_at`, NULL if any was never read); `watchTitle` adds `fetched_at`.
5. `src/app/api/watch/seasons/route.ts` (flag: the file list said `api/watch/refresh`; `seasons` sits beside
   `providers` and says what it refreshes): POST `{}` (every running show) or `{ titleIds }` (1–50: the
   sheet's one show, or `remaining` after a wait). 503 without a key (asks nothing), 400 otherwise.
6. `src/components/CheckNewSeasons.tsx` (client): the grey line with its date and a real button (`btn sec sm`,
   ≥ 24px, named *Check now for new seasons* where the visible text is *Check now*); pending (*Checking
   TMDB…*, `aria-busy`), done (*Checked just now*, *No new seasons.* or the toast via `useUndo().notify`, which
   is the `aria-live` region; no Undo, B8), error (*TMDB didn't answer. Try again.*, the old date kept);
   waits out a 429 and resends `remaining`; `router.refresh()` after.
7. Placements: the dashboard's side column after *2026 so far*, while any show is running (*Checked 3 days ago
   · Check for new seasons*); `/watch/status` In flight, the foot of *Waiting for a new season* (B7/B8, the
   TASK-198 note); a running show's sheet, *Your record* (*New seasons · Checked 3 days ago · Check now*, B2).
   CSS in `globals.css`, tokens only.
8. `design/mockups.html` + `design/mockups-index.md`: the built note (as 8.8 and TASK-205 did).
9. `test/check-new-seasons.test.tsx` (words, line, states) and `test/e2e/check-new-seasons.spec.ts` (kept small,
   the e2e budget: one flow, the POST answered from the fixture with the row written to TEST so the show
   moves to Watching; one floor test pinned to `@at-w390-light` over the six widths, light and dark).

**Files**: the 2 new lib/db files, the route, the component, `watch-queries.ts`, `watch/page.tsx`,
`watch/status/page.tsx`, `WatchStatusPanel.tsx`, `TitleDetail.tsx`, `globals.css`, the mockups pair, the fixture
and 3 test files. Over 8: kept whole on purpose (recommendation): this is already 1 of 3, and the press is useless
without its three placements; no schema.

**Test strategy**
- AC-1 (Check clause): `watch-refresh.test.ts` › "a show TMDB lists with 3 seasons gains one season row, keeps
  its statuses and goes from caught_up to watching"; › "no page render calls TMDB" (renders `/watch`,
  `/watch/status`, `/watch/title/[id]` with the key set and fetch counting: zero calls); the e2e flow adds a
  `page.route` guard on `api.themoviedb.org`.
- AC-2: › "only the returning show is requested, never the Ended or Canceled one".
- AC-3: › "a refresh rewriting season 1's overview keeps its season_status row and rating".
- AC-4: `check-new-seasons.test.tsx` › the line's words and grey class; `watch-refresh.test.ts` › "TMDB failing
  writes nothing" (seasons, `fetched_at` unchanged); e2e › the error line.
- AC-5: e2e floor test (axe incl. `button-name`/`target-size`/`label-content-name-mismatch`, contrast, the
  `aria-live` toast, screenshots at each `ui.viewports` width, light and dark, pending/done/error).

**Risks**: the toast copy follows B8 (*Severance season 3 is out.*), not the task's *Severance S3 is listed*
(B8 is the drawn copy, D-177); the dashboard placement isn't drawn in B1–B6, so it is the quietest line the
side column holds; the dashboard and status reads gain one query each (check the query-budget tests).

## Review log

Verify R1 FAIL(1: e2e-shards balance, the new spec unpriced) → R2 PASS (after pricing it) | Drift R1 update first (behind 1; both changed TitleDetail.tsx and shard-times.json) → rebased | Verify R3 PASS | Audit R1 PASS (self-run, not independent: M1 ended shows asked → 3 tests fail; M2 `back` never true → 1 fails; M3 no new-season detection → 4 fail; the independent test-auditor hit the account usage limit) | Spec R1 and Schema R1: reviewer agents hit the usage limit (resets 5:50am ET); checklists run by hand, not independent

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3 (1 fail: the new spec unpriced in shard-times.json)
- Review rounds: 1 (not independent: reviewer agents rate-limited)
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
