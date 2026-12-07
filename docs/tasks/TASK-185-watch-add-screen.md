---
id: TASK-185
title: 8.2 Search and add (2 of 2) — /watch/add: search across films and shows, Watched through, Save to inbox
status: Ready
depends_on: [TASK-184]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser on the test database with TMDB mocked to fail: *Save to inbox* writes one inbox row of kind Watch whose text is the query, and no `titles` row. TASK-184 proves the add's rows; this part's merge ticks 8.2):
test that adding a show with 2 seasons creates 1 `titles` row and 2
`seasons` rows from a single TMDB call, and that re-adding updates rather than
duplicating. With TMDB mocked to fail, *Save to inbox* writes one inbox row of
kind Watch whose text is the query, and no `titles` row.
- [ ] AC-2: Given TMDB answering *Dune* with two films and a show, the results list three rows, each with its year and kind, and a title already tracked shows its status and **Open** in place of **Add**.
- [ ] AC-3: Given a three-season show result, choosing *S2* on *Watched through* and pressing **Add** adds it as watching with seasons 1–2 watched, the toast names it with an Undo, and Undo removes it.
- [ ] AC-4: Opening `/watch/add?q=Severance&note=<id>` shows *Severance* in the box with no request sent until **Search**; adding a result resolves the note, which leaves the Inbox.
- [ ] AC-5: With nothing tracked, `/watch` shows the search full width with three example queries and the TMDB attribution, and no *no items* text.
- [ ] AC-6: `/watch/add` and the first run meet the UX floor (`docs/04-design.md` § 10. The UX floor): loading, rate-limited, error and empty-result states drawn, the error a grey `×`, every control a real button or input with a name and ≥ 24px (44px rows on a phone), contrast in light and dark, reduced motion respected, screenshots at each `ui.viewports` width.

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
