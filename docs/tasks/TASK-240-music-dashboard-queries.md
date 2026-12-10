---
id: TASK-240
title: 9.6 Music dashboard and status (1 of 5) — the reads: Now, Up next, artists to get into, the year, and the three tabs
status: Ready
depends_on: [TASK-232, TASK-234]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-240 — 9.6 Music dashboard and status (1 of 5) — the reads: Now, Up next, artists to get into, the year, and the three tabs

## Goal

The music dashboard and status tabs can be filled from what is already stored: the album you're on, the albums to listen to next, the artists you mean to get into, the year's listening, and what is in flight, up next and done, each album in exactly one place.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.6 Music dashboard and status (M25). Feature F-57. Depends on 9.0, 9.3 and 1.9 (TASK-227, TASK-232–TASK-234; 1.9 is Done). Its **Check:** is AC-1, verbatim.
- **Split, 1 of 5** (reads, a dashboard, its Position card, three status tabs and `/progress`'s rows, as watch's 8.7 and 8.8 split into TASK-195–TASK-200). This part is the reads; TASK-241 draws `/music`, TASK-242 its Position card, TASK-243 `/music/status`, and TASK-244 adds music to `/progress` and ticks 9.6.
- **Nothing is stored beyond what 9.1 defines** (the entry; hard rule 2): every read is a query over the music tables and views, one statement each, taking the Eastern day (D-67), in `src/db/music-queries.ts`, as `src/db/watch-queries.ts` is.
- **The three tabs** (ui.md: every medium has *In flight · Up next · Done*):
  - **In flight:** albums you have started (a track marked, the album not yet listened), and artists followed as `listening` (MR-D15's *Artists · listening* group).
  - **Up next:** to-listen albums from followed artists, oldest added first (TASK-228's plan-gate answer (3)), with *All · New* (*New*: released in the last 90 days, MR-Q10).
  - **Done:** listened albums, by year (the year of the listen; a relisten counts in its own year, D-65); skipped albums under *Stopped* (frame C8).
  - Each album is in one tab. Parked (TASK-234) and *Not for me* albums are in none.
- **The dashboard's slots** (frames C1–C5, `design/MR-C-Music-1.dc.html`; STYLE_GUIDE § 17.4): **Now**, the album you're on with its tracks for the lens (listened, the next one, skipped; MR-D13) and *6 of 11 listened · 1 skipped · next: …*; **Up next**, as the tab, its first few; **Position**, the album's artist's discography in release order with each album's track count, measured against the release types you chose, and the album's tracks (TASK-242 draws it); **Situation**, *Artists to get into* (followed as `want`, the plan defines the order); **Rollup**, the year's albums listened, new artists and relistens.
- **Which album is Now** when several are started (the most recently touched, presumably) is the plan's question, as watch's Now was (D-216 (3)).
- Add the route's query budget in `test/query-budget.test.ts` for `/music` and `/music/status`.
- Decisions: D-65, D-67, D-109, D-177 (MR-D13, MR-D15, MR-Q10, MR-Q11), D-216; data model 2.21. Rules: `.claude/rules/schema.md`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test` over the reads: an album with one listen is in Done, not Up next, and an artist followed as `listening` with two albums to listen is in In flight with both albums in Up next. TASK-243 proves the tab counts and the screenshots on screen; TASK-244's merge ticks 9.6):
an album with one listen is in Done, not Up next; an artist
followed as `listening` with two albums to listen shows in In flight and both
albums in Up next; tab counts equal row counts; the feel-pass screenshots.
- [ ] AC-2: Given albums added on three different days, Up next lists them oldest added first; *New* keeps only those whose release date is within the last 90 days of the given day.
- [ ] AC-3: Given an 11-track album with tracks 1–6 listened and track 7 skipped, Now returns it with 6 listened, 1 skipped and track 8 as next; it is in In flight and not in Up next.
- [ ] AC-4: A parked album and a *Not for me* album are in no tab and no slot; a skipped album is only under Done's *Stopped*.
- [ ] AC-5: Given two listens of one album in 2025 and 2026, the 2026 rollup counts one album listened and one relisten.

## Out of scope

- Every screen (TASK-241, TASK-242, TASK-243) and `/progress` (TASK-244).
- A stored queue or Reorder for Up next (MR-Q10: none).

## Files likely touched

- `src/db/music-queries.ts` — the reads
- `test/music-dashboard.test.ts` (new) — the Check's data clauses and the ACs
- `test/query-budget.test.ts` — `/music` and `/music/status`

## Verification

- Automated: `test/music-dashboard.test.ts` (each tab's membership, Up next's order and *New*, Now's lens counts, parked and hidden left out, the rollup); `npm run test:no-e2e`.
- Manual: `npm run test:db:reset`, seed a fixture, call each read from a test → expected: each album in one tab.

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
