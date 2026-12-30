---
id: TASK-267
title: 9.8 Artist lists by genre, Someday, and genres you approve (2 of 6) — the tables, the backlog and Someday reads, and the list writes
status: Ready
depends_on: [TASK-266, TASK-230, TASK-363]
size: M
model: opus
autonomy: attended
ui: false
lane: music
merge: 4
plan_status: none
planned_at_commit:
---

# TASK-267 — 9.8 Artist lists by genre, Someday, and genres you approve (2 of 6) — the tables, the backlog and Someday reads, and the list writes

## Goal

The database holds your genre lists with their artists in your order, an artist's approved genres and your genre mapping; the backlog and Someday are worked out from them, and starting an artist takes them off their list.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.8 Artist lists by genre, Someday, and genres you approve (M25). Feature F-55. Depends on 9.2 (TASK-230's follow write) and TASK-266's frames. Its **Check:** is AC-1, verbatim.
- **Split, 2 of 6.** This part is the tables, the reads and the list writes. TASK-268 writes genres, TASK-269 and TASK-270 draw the screens, TASK-271 changes Up next and ticks 9.8.
- **The rules** (D-242): a list is named for one of your genres and holds followed artists in an authored order, contiguous from 1, written only through its helpers, as `listen_queue` is (`queueListen`, `moveListen`, `removeListen`, `restoreListen` in `src/db/listen-writes.ts`, with the deferred UNIQUE on the order; `.claude/rules/schema.md` § the listen queue). An artist is on one list at most. Adding joins the end. The backlog (each list in order, its first artist *next*) and Someday (followed at `want`, on no list) are derived, never stored (hard rule 2), like books' Someday (D-37, `to_read_level`).
- **Starting takes an artist off.** TASK-230's follow write setting `listening` removes the artist's list row in the same transaction, and its Undo puts them back at their place, as entering Listening takes a book off `listen_queue` (`saveBookStatus`, `unqueueListen`). Unfollowing removes the row the same way.
- **Stop and ask at plan time** for every table and column (CLAUDE.md *Stop and ask*; the entry). Questions:
  1. **The lists' shape:** `artist_lists(id, name, deleted_at)` with `artist_list_artists(list_id, artist_id UNIQUE, ordinal)`, or another; whether a list is soft-deleted (shelves are, D-227).
  2. **How lists are ordered among themselves** on the backlog: by name, or an authored order of their own.
  3. **An artist's genres** (D-243: your genres are your lists' names): `artist_genres(artist_id, list_id)`, so a genre exists only while its list does, or a genre table apart from lists.
  4. **The mapping:** `music_genre_map(mb_genre PRIMARY KEY, list_id NULL, ignored)` or similar, where *ignored* records D-243's *ignore*.
  5. **Reads in `etl/views.sql` or `src/db/music-queries.ts`:** a `music_someday` view, or the query alone.
- No `user_id` (D-91, hard rule 3). Every new table joins `src/db/export-tables.ts` (hard rule 7). A soft-deleted artist keeps its list row and every read filters it out (hard rule 4). The migration only adds tables, so no down file; it is the next free number when the plan is written. Production is only as new as the last Release: views that depend on others are dropped by `pg_depend`, and the migration is tested against the oldest live `etl/views.sql`.
- `docs/03-data-model.md` § 4.1's 9.8 row says *Built* with the migration number, and § 2.21 gains the lists (D-242, D-243); `docs/DIAGRAMS.md` § 1 is redrawn.
- Decisions: D-37, D-91, D-227, D-242, D-243. Rules: `.claude/rules/schema.md`. Hard rules 2, 3, 4 and 7.
- *From TASK-266 (9.8, PR #505):* the frames draw *+ New list* (`musicbacklog`, and *+ New list…* in Someday's *Put on a list* and the genre picker): a list is a new genre of yours (D-243), but no 9.8 part names the write that creates, renames or deletes a list. The frames draw the lists by name (Hip hop, Metal, Post-hardcore) pending question 2.
- *From the architecture review (D-282):* this waits for TASK-363 (6.76). A move on an artist list calls its function (`src/lib/order.ts`) and writes the positions 1 to N, instead of copying `listen_queue`'s range shift.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test` over the writes and reads: the backlog's order and *next*, Someday holding C alone, starting B and its Undo, contiguous ordinals after a move, and the export test with the new tables. TASK-268 proves the genre clauses, TASK-269 the 360px clause; TASK-271's merge ticks 9.8):
with the test database: three artists followed at `want`, two put on
*Metal* in the order B, A. The backlog shows *Metal* with B then A, B marked
*next*; Someday holds C alone. Starting B takes it off *Metal* (A is first,
ordinal 1), and its Undo puts B first again. An artist whose MusicBrainz genre
is *progressive metal*, with the mapping *progressive metal → Metal*, is
suggested *Metal* and has no genre until it is accepted; once accepted,
*Metal*'s *Add from Someday* lists it before an artist with no genre. Moving an
artist on a list keeps the ordinals contiguous, the export test passes with the
new tables, and at 360px the list screen's controls are 44px in both themes
with no axe violation.
- [ ] AC-2: Given A on *Metal*, putting A on *Hip hop* moves it there (the end of *Hip hop*, *Metal*'s ordinals closing up) and its Undo puts it back where it was; a second list row for one artist is refused by the database.
- [ ] AC-3: Unfollowing an artist on a list removes its list row in the same transaction and the unfollow's Undo restores it at its place; an artist followed as `listening` is in neither the backlog nor Someday; a soft-deleted artist is in neither, and its list row remains.
- [ ] AC-4: Removing the first of three artists from a list leaves ordinals 1, 2 in the old order; a concurrent move and remove on one list leave the ordinals contiguous (two transactions, `npm test`).
- [ ] AC-5: No new table or column carries a `user_id`; every new table is in `src/db/export-tables.ts` (`test/export-tables.test.ts`); `npm run test:db:reset` and `test/migrations-check.test.ts` pass; `docs/03-data-model.md` § 4.1's 9.8 row says *Built* with the migration number.

## Out of scope

- Suggesting or accepting genres, and the mapping's writes (TASK-268).
- Routes and screens (TASK-269, TASK-270).
- Up next and the dashboard (TASK-271).
- A stored Someday state (D-242: derived).

## Files likely touched

- `src/db/schema.ts`, `drizzle/00NN_*` (hand-edited for the deferrable unique), `drizzle/meta/*` — the tables
- `etl/views.sql` — the Someday or backlog view, if the plan chooses one
- `src/db/export-tables.ts` — the tables
- `src/db/music-writes.ts` — the list helpers and their undos; the follow write's list removal
- `src/db/music-queries.ts` — the backlog and Someday reads
- `test/music-lists.test.ts` (new) — the Check's data clauses and the ACs
- `docs/03-data-model.md` § 2.21 and § 4.1, `docs/DIAGRAMS.md` § 1 — marked built, redrawn

## Verification

- Automated: `test/music-lists.test.ts`, `test/export-tables.test.ts`, `test/migrations-check.test.ts`; `npm run test:no-e2e`.
- Manual: `npm run test:db:reset` → expected: migrates cleanly; with three fixture artists, the backlog and Someday reads return the Check's rows.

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
