---
id: TASK-232
title: 9.3 Albums: listened, rated, logged (1 of 3) — the album and track writes, the listen log and relistens
status: Ready
depends_on: [TASK-230]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-232 — 9.3 Albums: listened, rated, logged (1 of 3) — the album and track writes, the listen log and relistens

## Goal

Each album can be marked to listen, listened or skipped, with a date and a rating, and every listen is logged, a relisten linked to the one before; marking an album listened marks its unmarked tracks too, and every write can be undone.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.3 Albums: listened, rated, logged (M25). Feature F-55. Depends on 9.2 (TASK-230). Its **Check:** is AC-1, verbatim.
- **Split, 1 of 3** (status writes and a log, two screens, and Parked across `/parked` are data, UI and a shared review, as 8.3 and 8.8 split for watch). This part is the writes and their route; TASK-233 draws the artist page and the album sheet; TASK-234 adds *Park*, and its merge ticks 9.3.
- **The status write**, `POST /api/music/status`, modelled on watch's (`src/db/watch-writes.ts`, `src/app/api/watch/status/route.ts`, TASK-186): an album is to listen, listened or skipped, with a date and a rating (and notes); one `album_status` row per album, rewritten, never duplicated. **Every listen appends a `listen_events` row**, and a relisten links to the previous one, as 8.3's rewatch does (`watch_events.rewatch_of`).
- **Track marks** (MR-Q9, `design/STYLE_GUIDE.md` § 17.4): marking an album listened marks every unmarked track listened; a skipped track stays skipped. A track can be marked listened or skipped on its own (C11's tick rows). The storage is TASK-228's plan-gate answer (1); if it approved no track state, stop and ask before writing this part's plan.
- **Dates** are the Eastern day (D-67), as TASK-228's plan gate answered (9).
- **Undo** puts back exactly what a write changed (the status row, the event, the track marks), and is a 409 once something else has changed, as watch's and books' undos are.
- `artist_progress` and `album_progress` (TASK-228) count an album once however many listens it has: the Check's last clause.
- Decisions: D-65 (each listen counts in its own year), D-67, D-75, D-213; data model 2.21. Rules: `.claude/rules/schema.md`.
- *From TASK-228 (9.1, PR #500):* track marks are `album_track_status(track_id, status IN ('listened', 'skipped'))`, no row being unmarked; a listen's date lives only in `listen_events.listened_on` (the Eastern day, NULL when unknown), and `album_status` carries no date; parking sets `album_status.parked_on`, which `album_status_parked_on_check` holds set exactly while `parked`.
- *From TASK-230 (9.2, PR #504):* every write to an artist's follow or its albums' `album_status` in `src/db/music-writes.ts` takes the artist's follow lock first (`lockFollow`, an advisory lock, after the catalog's when it takes both), so a follow, its undo and *Not for me* never interleave; this task's status writes should take it too (schema review). The follow writes bare `to_listen` rows and its undo refuses once one has changed; *Not for me* is set only from to listen, and its undo refuses once a row it created has a rating or notes.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves all of it with `npm test`. TASK-234's merge ticks 9.3):
marking an album listened twice appends two events and leaves one
status row, and `artist_progress` counts the album once.
- [ ] AC-2: Given an album listened once, marking it listened again appends a `listen_events` row whose relisten link names the first; the first has none.
- [ ] AC-3: Given an 11-track album with track 4 skipped and tracks 1–3 listened, marking the album listened leaves track 4 skipped and marks tracks 5–11 listened; its Undo puts tracks 5–11 back unmarked and removes the event.
- [ ] AC-4: A rating outside the approved range (0.5 to 5 in half steps, D-244) and a status outside the approved values answer 400 and write nothing; an Undo sent after a later write to the same album answers 409 and changes nothing (route tests).

## Out of scope

- The artist page, the album sheet and any screen (TASK-233).
- *Park* and the parked review (TASK-234).
- The dashboard's and status tabs' reads (9.6).

## Files likely touched

- `src/db/music-writes.ts` — the album status, the event, the track marks, their undos
- `src/app/api/music/status/route.ts` (new) — the route
- `test/music-status.test.ts` (new) — the Check and the ACs

## Verification

- Automated: `test/music-status.test.ts` (two listens, one row, the relisten link, track marks with a skip kept, the undos and their 409, `artist_progress` counting once); `npm run test:no-e2e`.
- Manual: `npm run dev`, mark an album listened through the route twice → expected: two `listen_events` rows, one `album_status` row.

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
