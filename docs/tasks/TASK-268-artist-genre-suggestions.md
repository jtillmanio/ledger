---
id: TASK-268
title: 9.8 Artist lists by genre, Someday, and genres you approve (3 of 6) — MusicBrainz suggests genres, you accept them, and the mapping
status: Ready
depends_on: [TASK-267, TASK-229]
size: M
model: opus
autonomy: attended
ui: false
lane: music
merge: 2
plan_status: none
planned_at_commit:
---

# TASK-268 — 9.8 Artist lists by genre, Someday, and genres you approve (3 of 6) — MusicBrainz suggests genres, you accept them, and the mapping

## Goal

When you add an artist, the Ledger suggests which of your genres they belong to from MusicBrainz's genres, and saves a genre only once you accept it; *Add from Someday* puts the artists carrying a list's genre first.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.8 (M25). Feature F-55. Its **Check:** is AC-1, verbatim.
- **Split, 3 of 6.** TASK-267 built the tables; this part is the suggestion, the accept and the mapping writes, and their routes. TASK-270 draws them.
- **The rule** (D-243): your genres are your lists' names. MusicBrainz's genres are finer and only suggest: through your mapping (a MusicBrainz genre → one of yours), else a name match (your genre's name is a word of theirs: *Metal* in *progressive metal*, never *Metal* for *rock*). Nothing is written to the artist until you accept a suggestion or pick a genre by hand, the rule CLAUDE.md sets for AI-generated issue labels, applied to an API's. An artist can carry several genres. Accepting or picking writes no mapping (D-243's *not chosen*: an artist tagged *rock* and *progressive metal* accepted as *Metal* would map *rock* to *Metal*); the mapping is written only from Settings, one MusicBrainz genre at a time, or *ignored*.
- **Where the genres come from.** TASK-229's client (`src/lib/musicbrainz.ts`, paced at one request a second, cached in TASK-228's cache table) looks the artist up with `inc=genres`. Whether TASK-230's add already asks for it in the same request, or this part adds one cached lookup per artist, is the plan's; either way a MusicBrainz failure or an artist with no genres suggests nothing, and the add still succeeds (9.2's error states).
- **The unmapped list** (Settings, TASK-270): the MusicBrainz genres on followed artists that have no mapping and are not ignored, each with how many of your artists carry it; derived, never stored.
- **Add from Someday's order**: Someday artists carrying the list's genre, then those with no approved genre; an artist whose genres are all others' is left out. Within each group, the plan picks (by name, or when followed).
- Routes inside the passcode gate (`src/proxy.ts`), modelled on watch's and TASK-230's music routes: a 400 on a bad body, every write with an Undo.
- Decisions: D-53, D-242, D-243. Rules: `.claude/rules/schema.md`.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test`: the suggestion through the mapping, no genre until accepted, and *Add from Someday*'s order once accepted. TASK-267 and TASK-269 prove the rest; TASK-271's merge ticks 9.8):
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
- [ ] AC-2: Given lists *Metal* and *Hip hop* and no mapping, a recorded MusicBrainz artist fixture with genres *southern hip hop* and *trap* suggests *Hip hop* by name match; one with *rock* alone suggests nothing; an `ignored` mapping for a genre suggests nothing from it.
- [ ] AC-3: Accepting a suggestion writes the artist's genre and no mapping row; picking a genre by hand does the same; each Undo removes exactly the row it wrote; a genre for an artist or list that doesn't exist answers 400 and writes nothing.
- [ ] AC-4: Given followed artists tagged *djent* (two) and *progressive metal* (one, mapped), the unmapped read lists *djent* with 2 and not *progressive metal*; mapping *djent → Metal* removes it from the read and makes the next *djent* artist suggest *Metal*.
- [ ] AC-5: A mocked MusicBrainz failure, or an artist with no genres, suggests nothing and leaves the add's follow and albums written; no lookup is sent twice for one artist within the cache's lifetime.

## Out of scope

- The screens: the suggestion on the add screen and artist page, and Settings' mapping (TASK-270).
- Learning the mapping from accepts (D-243, *not chosen*).
- Suggesting genres for books, watch or games.

## Files likely touched

- `src/lib/musicbrainz.ts` — the artist lookup's genres, if TASK-229's doesn't parse them
- `src/lib/music-genres.ts` (new) — the suggestion: the mapping, then the name match
- `src/db/music-writes.ts` — accept, pick, map, ignore, and their undos
- `src/db/music-queries.ts` — the unmapped read and *Add from Someday*'s read
- `src/app/api/music/genres/route.ts` (new) — the routes
- `test/music-genres.test.ts` (new), `test/fixtures/musicbrainz-artist-genres*.json` (new) — the Check's genre clauses and the ACs

## Verification

- Automated: `test/music-genres.test.ts`; `npm run test:no-e2e`.
- Manual: with `npm run dev`, add an artist MusicBrainz tags *progressive metal* with a *Metal* list → expected: the add's answer carries the suggestion and the artist has no genre until it is accepted.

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
