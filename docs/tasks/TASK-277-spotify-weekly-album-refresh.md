---
id: TASK-277
title: 9.9 Albums from Spotify or by hand, and in your order (6 of 6) — the weekly refresh of albums from Spotify
status: Ready
depends_on: [TASK-246, TASK-274, TASK-275, TASK-276]
size: M
model: opus
autonomy: attended
ui: false
lane: music
merge: owner
plan_status: none
planned_at_commit:
---

# TASK-277 — 9.9 Albums from Spotify or by hand, and in your order (6 of 6) — the weekly refresh of albums from Spotify

## Goal

Every week, the albums you added from Spotify are checked against Spotify again: what changed is updated and listed, your own edits are kept, an album Spotify has dropped stays and is reported, and a token that stopped working fails the run so you hear about it.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.9 Albums from Spotify or by hand, and in your order (M25). Feature F-55. Depends on 9.7's weekly job (TASK-246: `scripts/spotify-sync.mjs`, `.github/workflows/spotify-sync.yml`, `src/db/spotify-sync.ts`) and TASK-274's albums from Spotify. Its **Check:** is AC-1, verbatim.
- **Split, 6 of 6; this part's merge ticks 9.9.** It also depends on TASK-275 and TASK-276 only so that it lands last.
- **The refresh** (D-246) is a second step in 9.7's weekly run, after the follows and the new albums. For every live album with *Spotify* as its source, it reads the album by its Spotify id (`GET /albums/{id}` and its tracks; one call per album, since the batch call is gone, paced within Spotify's rate limit):
  - a field you haven't edited (TASK-273's edited fields) that Spotify changed is updated, and the change is listed in the run's summary (`$GITHUB_STEP_SUMMARY`, as the backup job writes one);
  - a field you edited keeps your value, and Spotify's differing value is not written;
  - an album Spotify answers 404 for is reported in the summary and kept, never soft-deleted;
  - a refused token (401, or a failed refresh-token exchange) exits non-zero and writes nothing, so GitHub's failure email says the token needs renewing.
- **Weekly to start** (owner, 2026-12-17, D-246): the job's schedule is TASK-246's; this part changes nothing about it.
- **It writes production**, as TASK-246's job does: TASK-246's plan settled how a run on the branch is kept off production (the ready gate *Changed workflow run on the branch*); follow it, and **stop and ask at plan time** if this step needs anything new.
- **Fixtures** are invented, in Spotify's answer shape (D-246: the repo is public; never captured from the live API).
- Decisions: D-66, D-67, D-103, D-246, D-247. Rules: `.claude/rules/schema.md`, `.claude/rules/git.md` (a changed workflow runs on the branch).
- *From TASK-345 and TASK-346 (6.57, PR #619):* `src/lib/outside.ts` reads a `Retry-After` and turns a client's failure into the route's answer. Use it for Spotify: a test fails when a client reads the header itself.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, against invented Spotify fixtures: a weekly run that renames an album you haven't edited updates and reports it, one you renamed keeps your title, an album gone from Spotify is reported and kept, and a refused token exits non-zero writing nothing. TASK-273, TASK-274 and TASK-276 prove the rest; this part's merge ticks 9.9):
with the test database and invented Spotify fixtures: an artist
MusicBrainz lacks, added from Spotify, has its albums with their Spotify ids
and Spotify as their source, and a 5-track single of 22 minutes is offered as
an EP. A MusicBrainz album whose type is changed to EP keeps it through a
catalog refresh, and so does a chosen edition, whose tracks replace the
album's. Reordering an artist's three to-listen albums to C, A, B makes Up
next's *Continue* read C, A, B, with ordinals 1 to 3. A weekly run whose
fixture renames an album you haven't edited updates it and reports it; one you
renamed keeps your title; an album gone from Spotify is reported and kept; a
refused token exits non-zero, writing nothing. At 360px the reorder's controls
are 44px in both themes, with no axe violation.
- [ ] AC-2: A second run over the same fixture changes nothing and reports no changes.
- [ ] AC-3: A fixture that changes an album's track list (a track added at the end) adds the track and keeps the marks on the tracks that stayed; an album whose tracks you edited keeps your tracks.
- [ ] AC-4: Albums with *MusicBrainz* or *by hand* as their source are never read from Spotify (no call made, by the stubbed client's count).
- [ ] AC-5: With the token refused part-way, after some albums were read, the run exits non-zero and no album row has changed.

## Out of scope

- The job's schedule, secrets and workflow file (TASK-246).
- Re-reading MusicBrainz albums (TASK-229's catalog refresh).
- Removing an album Spotify dropped (D-246: reported, never removed).

## Files likely touched

- `src/db/spotify-sync.ts` — the refresh step
- `src/lib/spotify.ts` — one album and its tracks by id, if TASK-274 didn't add it
- `scripts/spotify-sync.mjs` — the step in the run and its summary
- `test/spotify-refresh.test.ts` (new), `test/fixtures/spotify-refresh-*.json` (new, invented) — the Check's clauses and the ACs

## Verification

- Automated: `test/spotify-refresh.test.ts` (an unedited rename updated and reported, an edited one kept, a 404 reported and kept, a refused token writes nothing, twice is no change, tracks changed, sources skipped); `test/spotify-sync.test.ts` still green; `npm run test:no-e2e`; the workflow run on the branch as TASK-246's plan agreed.
- Manual: with real keys in `.env`, run the sync against the development database twice → expected: the first run's summary lists any changes, the second lists none.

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
