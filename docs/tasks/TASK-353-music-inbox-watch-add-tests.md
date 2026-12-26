---
id: TASK-353
title: 6.63 The music, inbox and watch-add tests catch a break
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim): For each finding listed, applying the break named in `docs/review/test-audit.md` makes at least one test fail, and every test passes without it.
- [ ] AC-2: The Review log has one line per finding in the table: its ID, the test that fails with the break, and that the test passes once the break is restored.
- [ ] AC-3: Each finding's entry in `docs/review/test-audit.md` has a `- Fixed:` line naming the PR and that test.
- [ ] AC-4: The diff changes no app code, unless a new test fails on unbroken code. That is a real bug: a small fix goes in this PR and is named under **What**; a larger one is a follow-up.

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
