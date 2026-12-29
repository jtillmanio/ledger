---
id: TASK-246
title: 9.7 Follow from Spotify (2 of 3) — the weekly sync: coming albums into To listen, and the job that runs it
status: Ready
depends_on: [TASK-245]
size: M
model: opus
autonomy: attended
ui: false
lane: music
merge: owner
plan_status: none
planned_at_commit:
---

# TASK-246 — 9.7 Follow from Spotify (2 of 3) — the weekly sync: coming albums into To listen, and the job that runs it

## Goal

Every week, without you opening the app, the albums your followed artists have announced or released land on To listen, each once, an announced one with its date, and an album you said *Not for me* to never comes back.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.7 Follow from Spotify: new albums into To listen (M25). Feature F-61. Its **Check:** is AC-1, verbatim.
- **Split, 2 of 3.** TASK-245 built the Spotify client and the matching; this part is the sync and the job; TASK-247 draws it and ticks 9.7.
- **What's coming** (the entry; D-103): for each followed artist (followed here, whether matched from Spotify or not, as the plan confirms), a new release group of the types TASK-230 keeps (studio albums by default) is added to To listen. One dated after today shows *Coming Mar 14* and turns into a plain to-listen album on the day: derived from its date and the Eastern day (D-67), never a stored flag (hard rule 2). It needs a full release date (TASK-228's plan-gate answer (6)).
- **The Spotify album list** (`GET /artists/{id}/albums`) adds the Spotify link to an album, and adds any album MusicBrainz doesn't have yet, matched on title and date first; whether such an album gets a catalog row without an MBID (`albums.mbid` is UNIQUE, perhaps NOT NULL) is a schema question: **stop and ask at plan time**. *From the second 2026-12-17 intake (D-246):* it does. Such an album is stored with its Spotify id and *Spotify* as its source; the columns are still this plan gate's (or TASK-245's).
- **What the sync added says so**: *Added from your Spotify follows* (stored as the album's source, or derived; asked with the schema), with TASK-230's *Not for me*. **A hidden album is never re-added**, and a second run adds nothing.
- **Automatic means a schedule, and a schedule can't type the passcode.** Proposed (the entry, D-103): a GitHub Actions job, **weekly** to start (owner, 2026-12-17, D-246; it was nightly), `.github/workflows/backup.yml`'s pattern, that runs the sync script against the database directly, so no new route joins `/api/health` outside the gate. It writes production, so **stop and ask at plan time** (CLAUDE.md: touching any database that is not `TEST_DATABASE_URL`). Not chosen: a Vercel cron route (a second route outside the passcode gate); syncing when `/music` opens (no page render calls an API). The ready gate *Changed workflow run on the branch* would run it: the plan says how that run is kept off production (a dry run that writes nothing, or a preview branch's database), and the owner agrees it.
- **Missing secrets**: the job exits non-zero, **writing nothing**, when any of `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REFRESH_TOKEN` (or the database URL) is missing; the whole run is one transaction, or the plan says how a half-run is avoided.
- **Keys**: the three secrets are kept as GitHub secrets (and in `.env` for a local run), never sent to the browser, and listed in `docs/SERVICES.md` in the same PR (names only, never values; CLAUDE.md), with `.env.example`. Setting them in GitHub is the owner's: an item in `docs/OWNER-CHECKLIST.md` § Actions from follow-ups.
- **How the script runs** (a `.mjs` that imports the TypeScript writes, or `tsx`, or Python as the Calibre sync is) is the plan's; `npm run` gets an entry in `docs/COMMANDS.md`.
- *From the second 2026-12-17 intake (D-246):* the repo is public, so the Spotify fixtures are written in Spotify's answer shape with invented artists and albums, never captured from the live API. Roadmap 9.9 later adds its weekly re-read of albums sourced from Spotify to this job; keep the runner open to a second step.
- Decisions: D-66 (the backup job's pattern), D-67, D-75, D-103, D-246. Rules: `.claude/rules/schema.md`, `.claude/rules/git.md` (a changed workflow runs on the branch).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, against recorded fixtures: a release group dated after today is added once as to-listen with its date and a second run adds nothing, an album hidden with *Not for me* is not re-added, and the job exits non-zero, writing nothing, when a secret is missing. TASK-245 proves the follow, review-list and token clauses; TASK-247's merge ticks 9.7):
against recorded fixtures: a followed Spotify artist
whose MusicBrainz record links to it becomes one `want` follow, and one with
no link lands in the review list with no follow. A release group dated after
today is added once as to-listen with its date, and a second run adds
nothing. An album hidden with *Not for me* is not re-added. The job exits
non-zero, writing nothing, when a secret is missing, and no Spotify token
reaches a client component.
- [ ] AC-2: Given a followed artist whose fixture has a live album and a studio album both new, with default types, the run adds only the studio album; with *Live* on for that artist, both.
- [ ] AC-3: Given an album in Spotify's list with no MusicBrainz release group of the same title and date, the run adds it as the plan approved, with its Spotify link; given one that matches, it adds only the link.
- [ ] AC-4: A release group dated 2027-03-14 reads as coming on 2027-03-13 and as a plain to-listen album on 2027-03-14 (Eastern days), with nothing rewritten between the two.
- [ ] AC-5: `.github/workflows/spotify-sync.yml` (or the plan's name) runs weekly (D-246) and by hand, read-only to GitHub, one run at a time; `docs/SERVICES.md` and `.env.example` name the three secrets; the Owner checklist has the item to set them.

## Out of scope

- The review list's screen and the *Added from your Spotify follows* line (TASK-247).
- Following, unfollowing or saving anything on Spotify (read-only, D-103).
- New-release browsing (`browse/new-releases`, gone for Development Mode apps).

## Files likely touched

- `src/db/spotify-sync.ts` — the release groups, Spotify's album list, the adds
- `scripts/spotify-sync.mjs` (new; or the plan's runner) — the job's entry, the secret check
- `.github/workflows/spotify-sync.yml` (new) — the weekly job
- `src/db/schema.ts`, `drizzle/0054_*` — an album without an MBID and its source, if approved
- `docs/SERVICES.md`, `.env.example`, `docs/COMMANDS.md`, `docs/OWNER-CHECKLIST.md` — the secrets, the command, the owner's item
- `test/spotify-sync.test.ts` (new) — the Check's clauses and the ACs

## Verification

- Automated: `test/spotify-sync.test.ts` (a future release group added once, a second run adds nothing, hidden never re-added, the types, Spotify-only albums, the coming date, a missing secret exits non-zero with no row written); `npm run test:no-e2e`; the workflow run on the branch as the plan agreed.
- Manual: with real keys in `.env`, run the sync against the development database twice → expected: albums added on the first run, nothing on the second.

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
