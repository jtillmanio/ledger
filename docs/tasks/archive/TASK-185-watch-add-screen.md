---
id: TASK-185
title: 8.2 Search and add (2 of 2) — /watch/add: search across films and shows, Watched through, Save to inbox
status: Review
depends_on: [TASK-184]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 62454c3d
---

# TASK-185 — 8.2 Search and add (2 of 2) — /watch/add: search across films and shows, Watched through, Save to inbox

## Goal

You can search films and shows in one box, tell same-named titles apart, add one with the seasons you've already seen, and keep the query in the inbox when TMDB fails or finds nothing; an empty watchlist opens on that search.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.2 Search and add (M23). Feature F-51. Its **Check:** is AC-1, verbatim.
- **Split, 2 of 2**; TASK-184 built the routes and the write.
- **The screen** is frames B25 and B26 (`design/MR-B2-Watch-screens-2.dc.html`), which supersede `watchadd` (D-177): one box; each result a poster, title, year and kind (*Film* · *TV*), so *Dune* (1984), *Dune* (2021) and *Dune: Prophecy* are told apart; neutral grey genre chips with a text label; a tracked title shows its status and **Open**, not **Add**; each show result has a *Watched through* stepper (*none · S1 · S2 · S3*; `src/components/Stepper.tsx`); the status is set at the add.
- **States** match 1.3b's (`src/components/IssueSearch.tsx`, `src/lib/use-search.ts`): loading, rate-limited with its countdown, and error, whose line is a grey `×` (UX floor), not `⚠`. The error and empty-result states offer **Save to inbox**, not *Type it instead*: watch has no freeform path (D-28).
- **From a note:** `/watch/add?q=…&note=…` (1.4b's **Resolve**) puts `q` in the box, searched only when submitted, and sends `note` with the add (D-64).
- **First run** (frame B27): with nothing tracked, `/watch` is a full-width TMDB search with three example queries and the attribution (TASK-183), never a *no items* message. It replaces the 1.8 shell in `src/app/watch/page.tsx`; 1.8b's *Save to inbox* thumb-bar verb there (`src/components/ThumbBar.tsx`, `kind: "empty"`) changes as the plan says, and 8.7 gives the bar its watch configuration (TASK-196).
- **Open** links to `/watch/[id]`, which 8.4 builds (TASK-191); until it lands the plan picks the target.
- **Redraw** (`ui.redrawFiles`): `design/mockups.html` § `watchadd` still draws the TMDB error as `⚠` (from TASK-006, 1.3b, PR #75): redraw it to B26, or point its `design/mockups-index.md` row at B25–B27, as the plan says.
- New browser specs carry the `watch` area (TASK-134; `test/e2e-guard.test.ts` fails a spec with none).
- Decisions: D-28, D-64, D-177. Design: B25–B27; `docs/04-design.md` § 11. Interface; `.claude/rules/ui.md`.
- *From TASK-184 (8.2, PR #427):* the routes' shapes (D-217).
  - **Search**: `POST /api/watch/search` `{ q }` (1 to 200 characters) → `{ query, status: "ok", imageBase, results: [{ id, tmdbId, kind, name, year, posterPath, genres, tracked }] }`.
    - A poster is `${imageBase}${size}${posterPath}`; this task picks the size.
    - `genres` are names for the grey chips, `[]` while TMDB's genre lists can't be read.
    - `tracked` is `{ titleId, status }` for a live title (*Open*, not *Add*): a film's `title_status`, a show's `show_progress` state. Otherwise it is `null`.
  - **Add**: `POST /api/watch/titles` `{ kind: "movie" | "tv", tmdbId, status?, watchedThrough?, note? }`.
    - A film's `status` is `to_watch` (default), `watching` or `watched`; a show's *Watched through S{n}* is `watchedThrough: n`, and 0 or none means *none*. A season past the show's last is a 400.
    - It answers `{ ok, titleId, kind, name, created, status, note, change }`. The Undo sends `DELETE` `{ change }`, which answers 409 once something has changed.
  - **TMDB failing**, both routes: 429 `{ status: "rate_limited", retryIn }` with `Retry-After` (the countdown), 502 `{ status: "error", reason: "failed" }`, 503 `reason: "unconfigured"`, and on the add 404 `reason: "not_found"`.
  - *Save to inbox* is `POST /api/inbox` `{ text: <the query>, kind: "watch" }`.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser on the test database with TMDB mocked to fail: *Save to inbox* writes one inbox row of kind Watch whose text is the query, and no `titles` row. TASK-184 proves the add's rows; this part's merge ticks 8.2):
test that adding a show with 2 seasons creates 1 `titles` row and 2
`seasons` rows from a single TMDB call, and that re-adding updates rather than
duplicating. With TMDB mocked to fail, *Save to inbox* writes one inbox row of
kind Watch whose text is the query, and no `titles` row.
- [x] AC-2: Given TMDB answering *Dune* with two films and a show, the results list three rows, each with its year and kind, and a title already tracked shows its status and **Open** in place of **Add**.
- [x] AC-3: Given a three-season show result, choosing *S2* on *Watched through* and pressing **Add** adds it as watching with seasons 1–2 watched, the toast names it with an Undo, and Undo removes it.
- [x] AC-4: Opening `/watch/add?q=Severance&note=<id>` shows *Severance* in the box with no request sent until **Search**; adding a result resolves the note, which leaves the Inbox.
- [x] AC-5: With nothing tracked, `/watch` shows the search full width with three example queries and the TMDB attribution, and no *no items* text.
- [x] AC-6: `/watch/add` and the first run meet the UX floor (`docs/04-design.md` § 10. The UX floor): loading, rate-limited, error and empty-result states drawn, the error a grey `×`, every control a real button or input with a name and ≥ 24px (44px rows on a phone), contrast in light and dark, reduced motion respected, screenshots at each `ui.viewports` width.

## Out of scope

- The list and its rows (8.3, TASK-187) and the sheet *Open* leads to (8.4, TASK-191).
- A franchise offer for a film in a collection (8.5, TASK-194).
- Mapping watch's paths to the `watch` area in `scripts/lib/ci-scope.mjs` (until mapped they select every area).

## Files likely touched

- `src/app/watch/add/page.tsx` (new), `src/components/WatchSearch.tsx` (new) — the screen and its states
- `src/app/watch/page.tsx`, `src/components/ThumbBar.tsx` — the first run
- `design/mockups.html` § `watchadd`, `design/mockups-index.md` — the redraw
- `test/e2e/watch-add.spec.ts` (new) — the Check's browser clause and the ACs, TMDB stubbed at the route

## Verification

- Automated: `test/e2e/watch-add.spec.ts` (Save to inbox with TMDB failing, the three *Dune* rows, Watched through, `?q=&note=`, the first run).
- Manual: `npm run dev`, search *Dune* at 360px → expected: three distinguishable rows; with the key removed, the grey × and *Save to inbox*.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- 8.4 makes Search's **Open** a link to `/watch/[id]` (this task draws it `aria-disabled` with its reason until the sheet exists) (approved at plan) → docs/tasks/TASK-191-watch-title-sheets.md § Context
- B25's subtitle names a film's director and runtime and a show's creator; the roadmap asks only poster, year and kind, and a film's director needs a details call per result (approved at plan) → not tracked: beyond the roadmap entry; B25 draws it, 8.2 doesn't ask it
- A film is added as *To watch* (B25 draws no film status at the add); *Watching* or *Watched* is set afterwards through 8.3's `/api/watch/status` (approved at plan) → not tracked: 8.3 already owns it
- Candidate decision: Search answers a show's season count by asking TMDB `/tv/{id}` for each show result (no cache, D-215), so *Watched through* draws one choice per season; the count is the highest numbered season, the bound the add enforces (approved at plan; `workflow.decisions` is `propose`) → docs/OWNER-CHECKLIST.md § Approvals from follow-ups (queued)
- The development database lacks the watch schema (migration 0043), so `/watch` and Search fail on `npm run dev` there until it is migrated; ui-verifier walked a server on the test database → docs/OWNER-CHECKLIST.md § Actions from follow-ups (added to the open *Bring the development database up to date* item)
- The `/watch` ceiling (12,400 B of JS, set for the shell) now carries the search, and `watch-add`'s budget is a placeholder copied from `books-add`: neither could be measured → not tracked: Lighthouse is switch-gated (D-158) and a ceiling moves only with a decision; the PR says so, and the first measured run decides
- Search reads the season count of shows you already track too (up to ten TMDB calls a repeat search); skipping them needs a second wave after `trackedTitles` → not tracked: accepted at the schema review; the call is cheap and the extra wave isn't
- *Watched through*'s *none* chip is a few pixels wider than the *S* chips, so a second row starts offset on shows with many seasons → not tracked: a nit; the rows are tidy at every width
- `src/app/watch/add/loading.tsx` is two bars and `test/loading-states.test.tsx` wants more than five skeleton pieces per route → not tracked: the loaded page is a title and a box; its first request is the user's search

## Plan

_Approved by the owner at the plan gate, 2026-12-08 ("approve plan with recommendations": every recommendation below taken)._

**Steps**

1. **Season count in Search** (TASK-184's route, outside the file list: B25 and AC-3 draw *none · S1 · S2 · S3*, one choice per season, and `/search/multi` carries no count). `src/lib/tmdb.ts` gains `showSeasons(ids)`: `/tv/{id}` (no `append_to_response`) for each show result, in parallel, at most 10, reading `number_of_seasons` (Specials not counted). `WatchSearchResult` gains `seasons: number | null`: null for a film, and for a show whose details call failed (that row draws no *Watched through* and adds with *none*). A details failure never fails the search. Vitest first.
2. **`watchTracksAny()`** in `src/db/watch-queries.ts`: `EXISTS` a live `titles` row (`deleted_at IS NULL`, hard rule 4). Vitest first.
3. **`src/components/WatchSearch.tsx`** (client), built on `useSearch` (`src/lib/use-search.ts`: 3 characters and a 500 ms pause, Enter at once), with 1.3b's states from `IssueSearch.tsx`: loading (skeleton rows at the loaded size), rate-limited (countdown, holds, retries once at 0), error (a `role="status"` line, grey `×`, *TMDB didn't answer. Nothing was added.*, **Try again**), empty result. Error and empty result draw B26's *Keep it for later* slate with **Save to inbox** as the one primary (`POST /api/inbox { text: q, kind: "watch" }`; then the slate says it was saved, with a link to the Inbox). 503 *unconfigured* reads as the error. Each result row (B25): poster (`CoverImage`, `${imageBase}w185${posterPath}`, 36×54, a grey placeholder without one), title, *Film* or *Show · N seasons*, year, at most two neutral grey genre chips with text (`--faint` on the chip surface, never `--t*`). An untracked row has **Add**; a show row adds a *Watched through* segmented group (`role="group"`, `aria-pressed` buttons, wrapping): *none*, then *S1*…*S{n}*. A tracked row shows its status badge (`✓ watched`, `◐ watching`, `to watch`; glyph plus text) and **Open**, drawn `aria-disabled` with its reason until 8.4's `/watch/[id]` exists (ThumbBar's `Pending` precedent). **Add** posts `/api/watch/titles` `{ kind, tmdbId, watchedThrough?, note? }`; the toast names the title with **Undo** (`DELETE { change }`, a 409 says why), and the row turns tracked, then back to **Add** on Undo. `note` goes with the first add only (D-64).
4. **`src/app/watch/add/page.tsx`** (new, server): `requireUserId`, `queryParam(q)` as the box's starting text (searched only when submitted, `useSearch`'s `initialQuery`), `noteParam(note)`; `<h1>Add</h1>`, `WatchSearch`, `TmdbCredit`.
5. **`src/app/watch/page.tsx`**: `watchTracksAny()` false → B27, full width: *Watch*, *Films and shows, by the season.*, the big box *Find a film or a show*, its caption, and three example queries (*Severance · Dune · The Bear*, buttons that fill the box and search; the roadmap and AC-5 ask them, B27 doesn't draw them), then `TmdbCredit`; no *no items* copy. True → the header with **+ Add** to `/watch/add` until 8.7's dashboard (TASK-196) fills it. Thumb bar: kept, `kind: "empty"`; the verb is *Save to inbox* on the first run and **+ Add** → `/watch/add` once something is tracked. `ThumbBar.tsx` is unchanged.
6. **Styles** in `src/app/globals.css` (tokens only, hard rule 6): result rows (44px minimum on a phone), the segmented group, the genre chips, the big first-run field, the `×` line.
7. **Redraw** `design/mockups.html` § `watchadd`: the TMDB-error frame's `⚠` becomes the grey `×` line, with B26's copy and *Keep it for later* slate. `design/mockups-index.md`: the `watchadd` and `watchempty` rows point at B25–B27 (D-177).
8. **`test/e2e/watch-add.spec.ts`** (`// @area: watch`), with `/api/watch/search` and `/api/watch/titles` answered by `page.route` (the e2e server has no TMDB key) and `/api/inbox` real.

**Files**: `src/lib/tmdb.ts`*, `src/app/api/watch/search/route.ts`*, `src/db/watch-queries.ts`*, `src/components/WatchSearch.tsx`, `src/app/watch/add/page.tsx`, `src/app/watch/page.tsx`, `src/app/globals.css`*, `design/mockups.html`, `design/mockups-index.md`; tests `test/watch-add.test.ts`*, `test/watch-dashboard.test.ts`*, `test/e2e/watch-add.spec.ts`. (* = not in *Files likely touched*.) `src/components/ThumbBar.tsx` is not changed: only its config on `/watch`.

**Test strategy**

- AC-1: `watch-add.spec.ts` "with TMDB failing, Save to inbox writes one Watch note whose text is the query, and no titles row" (search answered 502; the inbox row and the `titles` count read through `testSql`). The Check's first clause is TASK-184's `test/watch-add.test.ts` (passing on `main`).
- AC-2: `watch-add.spec.ts` "Dune lists two films and a show, each with its year and kind; the tracked one shows its status and Open".
- AC-3: `watch-add.spec.ts` "Watched through S2 on a three-season show adds it with watchedThrough 2; the toast names it and Undo removes it" (asserts the add's body and the Undo's `DELETE { change }`). The rows it writes: TASK-184's "Watched through S2 on a three-season show marks seasons 1 and 2 only".
- AC-4: `watch-add.spec.ts` "?q=Severance&note= fills the box, asks nothing until Search, and sends the note with the add" (a seeded Watch note; no search request before the press). The note leaving the Inbox is the route's: TASK-184's "an open Watch note is resolved and linked to the title by the add" (the e2e server can't reach TMDB, so the browser can't run a real add).
- AC-5: `watch-add.spec.ts` "with nothing tracked, /watch is the search, three example queries and the attribution, and no no-items text"; `watch-dashboard.test.ts` "watchTracksAny is false with no title or only a removed one, true with a live one".
- AC-6: `watch-add.spec.ts` `@floor`: each state drawn (loading, rate-limited countdown, error with a grey `×` and no `⚠`, empty result), axe, 24px and 44px targets, contrast in light and dark, reduced motion, screenshots at every `ui.viewports` width (the spec sets its viewports and theme itself).
- Step 1: `watch-add.test.ts` "a show result answers its season count from one details call each; a failed details call answers null and the search still answers".

**Risks**: up to 10 extra TMDB calls a search (TMDB's limit is about 50 a second; no cache, D-215); the 429 path stays the search call's. `/watch` swaps on a server read, so the first add stays on the first-run search until the next visit (no refresh, so the toast's Undo stays put).

**Size**: 9 source and design files plus 3 tests, past the 8-file line, UI only (no schema). Kept whole (owner, at the gate): steps 1–2 are about 20 lines each and are what AC-3 and AC-5 need, and a third split couldn't ship on its own.

**Revisions after approval (1):** the nav's watch **Add** item is on (`src/components/nav/items.ts`), because `test/perf.test.ts` allows only the two intercept sheets to go unmeasured and a measured route needs a link to tap: with it, `scripts/perf/routes.mjs` gains `watch-add`, `scripts/perf/budget.json` its placeholder budget and `docs/02-architecture.md` its two mirror rows. Also outside the file list, because /watch's first run changes what other tests pin: `test/query-budget.test.ts` (/watch is 1 query, /watch/add none), `test/e2e/shell.spec.ts` and `skeletons.spec.ts`, `test/e2e/shard-times.json` (estimates for the new spec), and `src/app/watch/add/loading.tsx`. The season count is the highest numbered season of `/tv/{id}`'s list rather than `number_of_seasons` (the bound the add enforces), a poster is the existing 40×60 `Cover`, not 36×54, and *Watched through* is a row of separate bordered buttons (the mockup's `.opts`) rather than B25's joined pill, which wrapped raggedly at 360px (UI verifier R1).

## Review log

Verify R1 FAIL (perf page guard, shard balance, e2e-guard's `--list` once under load) → R2 FAIL (architecture's budget mirror, skeletons spec racing the loading `<main>`) → R3 PASS | CI R1 cancelled by the review push → R2 PASS | Audit R1 PASS | Spec R1 CHANGES (AC-6: the first run also at 412, a vacuous × colour assertion) → fixed | Schema R1 APPROVE (3 minor) | UI R1 CHANGES (poster alignment, 360px season chips, error line, year placement; dev database has no watch schema) → fixed | UI R2 PASS (on the test database; `/watch` first run walked) | Verify R4 PASS | CI R3 on the fix head: see the PR

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 4
- Review rounds: 2 (spec, UI; schema and audit once)
- First-pass AC FAILs: 1 (AC-6, the first run at 412; UI layout findings)
- Plan revisions after approval: 1
