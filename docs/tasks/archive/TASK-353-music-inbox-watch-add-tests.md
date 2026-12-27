---
id: TASK-353
title: 6.63 The music, inbox and watch-add tests catch a break
status: Done
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 49f32565
---

# TASK-353 — 6.63 The music, inbox and watch-add tests catch a break

## Goal

A broken Undo, hide or resolve in music, the inbox or the watch add fails a test instead of reaching the reading and listening history.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.63 (M21). Feature F-45. Its **Check:** is AC-1, verbatim.
- *Owner, 2026-12-26:* agreed the Check and marked this Ready.
- Findings: `docs/review/test-audit.md`, by ID. The exact edit for each is in `docs/review/test-audit-breaks.md`: grep the ID, and match the text, because line numbers have moved.
- The code they cover: `src/db/music-writes.ts`, `src/db/watch-writes.ts` and the inbox half of `src/db/writes.ts`.
- **Start by making each break and running the vitest suite.** The audit ran only the named test files, so another test may already catch it. If one does, name it in the Review log and write nothing new.
- These are tests for code that already works, so they pass on the code before this task. What proves them is the break (`.claude/project/test-auditor.md` § *Findings from the test audit*).
- U8-music-401: `src/proxy.ts` already refuses a request with no cookie. The route's own guard is what refuses a bad one; test the route handler directly.

| Finding | Level | Tests the audit ran | What to assert |
|---|---|---|---|
| P8-add-undo-film-event | P1 | `test/watch-status.test.ts`<br>`test/watch-add.test.ts` | Add a watched film, log a rewatch that leaves the row unchanged, undo the add, expect 409. |
| U8-follow-undo-rating | P1 | `test/music-add.test.ts` | Rate and note an album, undo the follow, assert the rows stay. |
| U8-follow-undo-state | P1 | `test/music-add.test.ts` | Change the follow before Undo; assert Undo refuses. |
| U8-hide-mixed | P1 | `test/music-add.test.ts` | Hide a mix containing a listened album; assert it is unchanged. |
| U8-listen-today-utc | P1 | `test/music-status.test.ts` | Pass a fixed now in the Eastern evening and assert that date. |
| U8-music-401 | P1 | `test/music-status.test.ts`<br>`test/music-add.test.ts` | Post without a session and expect 401 and no write. Check what src/proxy.ts already covers. |
| U8-reopen-link | P1 | `test/inbox.test.ts`<br>`test/music-add.test.ts`<br>`test/watch-add.test.ts` | Resolve a note elsewhere, then undo; expect it to stay resolved. |
| U8-resolve-twice | P1 | `test/inbox.test.ts` | Resolve twice and assert the first link survives. |
| U8-undo-hide-some | P1 | `test/music-add.test.ts` | Move one album on, then undo; expect refusal. |
| E3-add-retry-noop | P2 | `test/e2e/watch-add.spec.ts` | Press Retry and assert the title is added. |
| P8-watch-future | P2 | `test/watch-status.test.ts`<br>`test/watch-add.test.ts` | Send tomorrow as watchedOn and expect 400 with nothing written. |
| U8-artist-update | P2 | `test/musicbrainz.test.ts`<br>`test/music-add.test.ts` | Re-add an artist with changed facts and assert the update. |
| U8-follow-list-order | P2 | `test/music-add.test.ts` | Albums whose release order opposes their ids. |
| U8-followed-deleted | P2 | `test/music-add.test.ts` | Soft-delete the artist and expect not followed. |
| U8-last-run-order | P2 | `test/inbox.test.ts` | Two dated reads in different runs; expect the latest. |
| U8-lucene | P2 | `test/musicbrainz.test.ts`<br>`test/music-add.test.ts` | Search AC/DC and assert the escaped query. |
| U8-note-too-long | P2 | `test/inbox.test.ts`<br>`test/inbox.test.tsx` | Send MAX_NOTE + 1 characters and expect refusal. |
| U8-tracks-removed-album | P2 | `test/music-add.test.ts` | Load tracks for a soft-deleted album; expect none written. |
| U8-tracks-update | P2 | `test/musicbrainz.test.ts`<br>`test/music-add.test.ts` | Re-read an album with a changed title; assert the stored row. |

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): For each finding listed, applying the break named in `docs/review/test-audit.md` makes at least one test fail, and every test passes without it.
- [x] AC-2: The Review log has one line per finding in the table: its ID, the test that fails with the break, and that the test passes once the break is restored.
- [x] AC-3: Each finding's entry in `docs/review/test-audit.md` has a `- Fixed:` line naming the PR and that test.
- [x] AC-4: The diff changes no app code, unless a new test fails on unbroken code. That is a real bug: a small fix goes in this PR and is named under **What**; a larger one is a follow-up.

## Out of scope

- The audit's other findings, and rewriting tests that already catch their break.
- Changing how any of this code behaves, apart from AC-4's exception.

## Files likely touched

- `test/e2e/watch-add.spec.ts`
- `test/inbox.test.ts`
- `test/inbox.test.tsx`
- `test/music-add.test.ts`
- `test/music-status.test.ts`
- `test/musicbrainz.test.ts`
- `test/watch-add.test.ts`
- `test/watch-status.test.ts`
- `docs/review/test-audit.md` — the `Fixed:` lines

Not every one will change: some findings name two files and need one test.

## Verification

- Automated: the tests in AC-2, then `npm run test:no-e2e`, and the touched browser specs with `node scripts/test-files.mjs <specs>`.
- Manual: `git diff main -- src etl` → expected: empty, or only a fix named in the PR.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- U8-music-401's break removes only the POST guard, so the test's 401 for an undo (DELETE) was never seen to fail → not tracked: the assertion is there; the finding names the write only
- U8-reopen-link's test covers a note's book link, not the run, title and artist branches of the same condition in `reopenNote` → not tracked: the finding's break removes the whole condition, and the test catches that

## Plan

Approved in advance by the owner in the `/implement-task` arguments, 2026-12-26 (*approve plan with recommendations*). The task is `model: sonnet`; it ran on Opus, because the same arguments asked for no stops.

**Steps**

1. Make all 19 breaks at once and run the whole vitest suite. A finding no failing test traces back to is not caught by any test yet. A test that fails is traced to its break, and that finding gets no new test.
2. Write the tests below, one finding at a time. Each passes on unbroken code.
3. For each finding alone: make its break, run its test, see it fail on an assertion, put the file back, see it pass. `git diff -- src etl` is empty after each.
4. Add the `Fixed:` lines and the Review log's line per finding.

**Files**: the eight test files under *Files likely touched* less `test/inbox.test.tsx` (the note's length is refused by the route, in `test/inbox.test.ts`), and `docs/review/test-audit.md`.

**Test strategy**

| Finding | Test file | How |
|---|---|---|
| P8-add-undo-film-event | `test/watch-add.test.ts` | The film is in the catalog with no status row, so the add's `created` is false and only the guard on the film's newest watch can refuse. An add that made the title is already refused by its watch count. |
| U8-follow-undo-rating | `test/music-add.test.ts` | A rating alone, then notes alone, on a row still to listen: 409, rows and follow kept |
| U8-follow-undo-state | `test/music-add.test.ts` | The follow is `listening` since: 409, follow and rows kept |
| U8-hide-mixed | `test/music-add.test.ts` | One album to listen and one listened: 409, both unchanged |
| U8-listen-today-utc | `test/music-status.test.ts` | `saveAlbumStatus` at 9:30 pm Eastern, already the next day in UTC |
| U8-music-401 | `test/music-status.test.ts` | The handlers with no valid session: 401 for a write and an undo, nothing changed |
| U8-reopen-link | `test/inbox.test.ts` | The note is linked to a run since: the book add's undo leaves it resolved to the run |
| U8-resolve-twice | none new | Step 1 found it caught already, by `test/books-picked.test.ts` and `test/watch-add.test.ts` |
| U8-undo-hide-some | `test/music-add.test.ts` | Two hidden, one listened since: 409, the other stays hidden |
| E3-add-retry-noop | `test/e2e/watch-add.spec.ts` | The failed-add test goes on to press Retry: a second request, and the title is added. No new browser test. |
| P8-watch-future | `test/watch-status.test.ts` | `saveWatchStatus` called directly. The route refuses a future day before the write sees it, so no POST can show this guard missing. |
| U8-artist-update | `test/musicbrainz.test.ts` | Every fact changed on a second save: one row, same id, new facts |
| U8-follow-list-order | `test/music-add.test.ts` | Titles whose ids sort against their release dates |
| U8-followed-deleted | `test/music-add.test.ts` | A followed artist, soft-deleted: the search answers `followed: null` |
| U8-last-run-order | `test/inbox.test.ts` | Two dated reads, the later one marked first |
| U8-lucene | `test/musicbrainz.test.ts` | The request sent for `AC/DC` |
| U8-note-too-long | `test/inbox.test.ts` | `MAX_NOTE` saves; one more is a 400 and writes nothing |
| U8-tracks-removed-album | `test/music-add.test.ts` | 404, MusicBrainz not asked, no track written |
| U8-tracks-update | `test/musicbrainz.test.ts` | A second save with a new title, length and recording: the same row, the new facts |

**Test-audit findings**: the 19 above. No source file changes, so no others come with it.

**Risks / open questions**: none. If a new test fails on unbroken code, AC-4 decides.

**Size check**: M, eight files, tests and one doc.

**Follow-ups**: none found while planning.

## Review log

Verify R1 PASS (tsc, lint, test:no-e2e; watch-add.spec.ts at w390-light and w360-light) | Spec R1 APPROVE | Audit R1 PASS (19 of 19 breaks caught, made again by the auditor) | CI R1 PASS | Close-out check APPROVE | CI R2 PASS (docs only)

Step 1, all 19 breaks at once over the whole vitest suite (2026-12-26): three tests failed. Two are U8-resolve-twice's. The third, `music-status.test.ts` "a listen's day is today, Eastern, when left out", catches U8-listen-today-utc only when the suite runs in the Eastern evening, so that finding still got a test with a fixed clock.

Each break made alone in the file its test covers, the test seen to fail on an assertion, the file restored and the test seen to pass:

- P8-add-undo-film-event: `test/watch-add.test.ts` "a film's undo refuses once a rewatch is logged on it, though the row is unchanged": fails with the break, passes restored.
- U8-follow-undo-rating: `test/music-add.test.ts` "the undo refuses, keeping every row, once an album it wrote has %s, though it is still to listen" (both cases, a rating and notes): fails with the break, passes restored.
- U8-follow-undo-state: `test/music-add.test.ts` "the undo refuses, changing nothing, once the follow itself has changed": fails with the break, passes restored.
- U8-hide-mixed: `test/music-add.test.ts` "one listened album among several refuses them all, changing none": fails with the break, passes restored.
- U8-listen-today-utc: `test/music-status.test.ts` "today is the Eastern day in the evening, when UTC is already on the next": fails with the break, passes restored.
- U8-music-401: `test/music-status.test.ts` "answers 401 for a write, a track's mark or an undo with no valid session, changing nothing": fails with the break, passes restored.
- U8-reopen-link: `test/inbox.test.ts` "undoing the add leaves alone a note something else has resolved since": fails with the break, passes restored.
- U8-resolve-twice: `test/books-picked.test.ts` "a note resolved already is left as it was, the answer names none, and Undo leaves it resolved (AC-4)" (already caught; nothing new written): fails with the break, passes restored.
- U8-undo-hide-some: `test/music-add.test.ts` "the undo of several refuses, changing none, once one of them has moved on": fails with the break, passes restored.
- E3-add-retry-noop: `test/e2e/watch-add.spec.ts` "a failed add says so with Retry and leaves the row as it was; Retry adds it (AC-3)" (extended and renamed): fails with the break, passes restored.
- P8-watch-future: `test/watch-status.test.ts` "the write itself refuses tomorrow as a watch day, by the Eastern calendar, and writes nothing": fails with the break, passes restored.
- U8-artist-update: `test/musicbrainz.test.ts` "adding an artist again updates every fact MusicBrainz has changed, on the same row": fails with the break, passes restored.
- U8-follow-list-order: `test/music-add.test.ts` "answers the albums in release order, not their ids' order": fails with the break, passes restored.
- U8-followed-deleted: `test/music-add.test.ts` "a followed artist since removed answers as not followed": fails with the break, passes restored.
- U8-last-run-order: `test/inbox.test.ts` "of two runs with a dated read, a comics note goes to the later read's, whichever was marked first": fails with the break, passes restored.
- U8-lucene: `test/musicbrainz.test.ts` "a name with Lucene's special characters is asked for as text": fails with the break, passes restored.
- U8-note-too-long: `test/inbox.test.ts` "refuses a note one character too long, writing nothing, and takes one at the limit": fails with the break, passes restored.
- U8-tracks-removed-album: `test/music-add.test.ts` "404s a removed album, asking MusicBrainz nothing and writing no track": fails with the break, passes restored.
- U8-tracks-update: `test/musicbrainz.test.ts` "a re-read writes what MusicBrainz has changed about a track onto its row": fails with the break, passes restored.

All 19 pass on unbroken code, so AC-4's exception wasn't needed.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
