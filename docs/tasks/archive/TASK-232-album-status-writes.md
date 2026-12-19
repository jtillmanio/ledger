---
id: TASK-232
title: 9.3 Albums: listened, rated, logged (1 of 3) — the album and track writes, the listen log and relistens
status: Done
depends_on: [TASK-230]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 06ba63aa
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves all of it with `npm test`. TASK-234's merge ticks 9.3):
marking an album listened twice appends two events and leaves one
status row, and `artist_progress` counts the album once.
- [x] AC-2: Given an album listened once, marking it listened again appends a `listen_events` row whose relisten link names the first; the first has none.
- [x] AC-3: Given an 11-track album with track 4 skipped and tracks 1–3 listened, marking the album listened leaves track 4 skipped and marks tracks 5–11 listened; its Undo puts tracks 5–11 back unmarked and removes the event.
- [x] AC-4: A rating outside the approved range (0.5 to 5 in half steps, D-244) and a status outside the approved values answer 400 and write nothing; an Undo sent after a later write to the same album answers 409 and changes nothing (route tests).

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

- The write's shape, and an open question: an album marked listened before its tracks have loaded, or while they load, has nothing to mark, so they load unmarked; the track load takes no follow lock (schema review R1) → docs/tasks/TASK-233-artist-page-and-album-sheet.md § Context (approved at plan)
- Parking's hooks: a status write already clears `parked_on` on leaving Parked, and `parked` is refused until TASK-234 → docs/tasks/TASK-234-music-parked.md § Context (approved at plan)
- A hidden album takes no status here, so *Bring back* needs its own write → docs/tasks/TASK-273-album-shaping-schema-and-writes.md § Context (approved at plan)
- The status write's rules in the data model → docs/03-data-model.md § 2. Decisions (2.21) (approved at plan)
- Candidate decision: what an album's status write sets, and what its Undo compares → docs/review/decisions.md § D-257 (approved at plan)
- Schema review R1: after *listened* then back to *to listen*, a follow's Undo still takes the bare row away; the listens and track marks stay → not tracked: accepted as is, nothing is lost and a new follow writes the row again
- Schema review R1: a NUL character in `notes` reaches Postgres and answers 500, as in watch's status route → not tracked: accepted as is, no keyboard types one and nothing is written
- Test audit: ordering listens by id alone still passed the tests → not tracked: done in this PR (a sixth listen in *links a listen to the one just before its day*)

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

Approved 2026-12-19 in advance ("approve plan with recommendations").

**Recommendations taken**

1. A write sets `to_listen`, `listened` or `skipped`. `parked` is TASK-234's and `not_for_me` is *Not for me*'s: both are a 400. An album *Not for me* takes no status here (a 400): bringing one back is 9.9's (D-248 (3)). Its rating and notes may change. Leaving `parked` clears `parked_on` (its CHECK), as watch's does.
2. Every *listened* appends a `listen_events` row on `listenedOn` (today, Eastern, when left out; NULL when unknown; never after today), its `relisten_of` the listen just before that day, in 8.3's order. On an album already listened the status row stays as it is.
3. *Listened*, first or again, marks the album's unmarked tracks listened; marked ones stay. No other status touches a track.
4. A track takes `listened`, `skipped` or NULL (unmark), and never changes its album's status.
5. One undo for both: the change carries the album's state as the write left it (the row, the newest listen, the listened and skipped tracks), and the undo refuses with a 409, changing nothing, once any of it differs.
6. The rating is watch's `isRating` (D-244): one scale, one check.

**Steps**

1. Write `test/music-status.test.ts`; run it and see it fail (no route).
2. `src/db/music-writes.ts`: `saveAlbumStatus`, `saveTrackMark`, `undoMusicStatus`, `isMusicChange`, each write under the artist's follow lock (`lockFollow`).
3. `src/app/api/music/status/route.ts`: POST `{ albumId, status?, listenedOn?, rating?, notes? }` or `{ trackId, status }`; DELETE `{ change }`.
4. Run the test, then `verify.full`.

**Files:** `src/db/music-writes.ts`; `src/app/api/music/status/route.ts` (new); `test/music-status.test.ts` (new). At close-out: `docs/03-data-model.md` § 2.21, `docs/review/decisions.md`, and Context notes in TASK-233, TASK-234 and TASK-273.

**Tests** (all in `test/music-status.test.ts`, through the route)

- AC-1: "two listens append two events, leave one status row, and artist_progress counts the album once".
- AC-2: "a relisten names the listen before it; the first names none", and the order by day.
- AC-3: "marks tracks 5–11, leaves track 4 skipped, and its undo puts them back and removes the event".
- AC-4: the refusals (rating, status, day, shape), each writing nothing; the undo's 409 after each kind of later write.

**Risks:** an album whose tracks haven't loaded has none to mark (a follow-up for TASK-233). No schema change, no UI. Size M, three files.

## Review log

_Filled by /implement-task. One line per round._

Verify R1 PASS | CI R1 PASS (10 shards, Claude's PR review: no issues) | Spec R1 APPROVE | Schema R1 APPROVE (4 minor) | Audit R1 PASS (one gap: listens ordered by day) → test added, fails under the mutation | Drift R1 update first (behind 1; main changed `src/db/`) → rebased | Verify R2 PASS (a first try failed to start: vitest under a lowercase c: path) | CI R2 PASS | Follow-ups check R1 CHANGES (D-257 in the wrong table, the TASK-273 note) → fixed

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
