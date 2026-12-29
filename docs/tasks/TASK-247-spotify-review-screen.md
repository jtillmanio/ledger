---
id: TASK-247
title: 9.7 Follow from Spotify (3 of 3) — Spotify follows to review, Added from your Spotify follows, and coming albums on Up next
status: Ready
depends_on: [TASK-246, TASK-241, TASK-243]
size: M
model: sonnet
autonomy: attended
ui: true
lane: music
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-247 — 9.7 Follow from Spotify (3 of 3) — Spotify follows to review, Added from your Spotify follows, and coming albums on Up next

## Goal

You can settle the Spotify follows the sync couldn't match, by choosing the right artist or searching, and you can see which albums the sync added and which are still to come, with *Not for me* on each.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.7 Follow from Spotify: new albums into To listen (M25). Feature F-61. Its **Check:** is AC-1, verbatim.
- **Split, 3 of 3**; its merge ticks 9.7.
- **The review list** is frame C20 in `design/MR-C-Music-2.dc.html`: Spotify follows without exactly one match wait under *Needs you*, each with *Choose* (one of MusicBrainz's candidates, shown with its disambiguation) or *Search* (TASK-231's search, the query prefilled); nothing is guessed (D-103). Settling one follows the artist at `want` through TASK-230's follow, writes what TASK-245's plan gate approved, and has an Undo. Where it lives (an *Artists* screen, a group on `/music/status`, or a row in the Inbox like the parked review's) is the plan's, from TASK-227's frames; the dashboard or Inbox says when some wait.
- ***Added from your Spotify follows*** (frame C7, `design/MR-C-Music-1.dc.html`): a grey line under an album the sync added, on Up next (TASK-241) and `/music/status` (TASK-243), with *Not for me* (TASK-230), which the sync then never re-adds.
- **Coming albums** (STYLE_GUIDE § 17.4): an announced album on Up next is a neutral placeholder with a grey *Coming Mar 14*, and becomes a plain to-listen album on the day (TASK-246, derived). A coming album has no *Mark listened* verb.
- **Reported unfollows** (TASK-245) are shown as the plan says, never applied.
- New browser specs carry the `music` area.
- Decisions: D-28, D-103, D-177. Design: C7, C20; `design/STYLE_GUIDE.md` § 17.4 Music.
- *From TASK-227 (9.0, PR #499):* C20 (the Spotify review) is not in the mockup; redraw it from the boards.
- *From TASK-231 (9.2, PR #663):* the first run (`src/app/music/page.tsx`) shows neither the *Connect Spotify* well nor the credit's Spotify sentence that `musicempty` draws, since nothing connects yet. *Open question for the plan:* add both here, or in TASK-245 with the connection itself.
- *Settled in the lanes PR, so don't ask again:* C20: the boards are the approved drawing. Copy these frames into the mockup in this PR; there is no drawing to wait for. The *Connect Spotify* well and the credit's Spotify sentence are added here, not in TASK-245, which has no screen.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; TASK-245 and TASK-246 prove its clauses against fixtures; this part shows the review list's row for the artist with no link, in the browser, and its merge ticks 9.7):
against recorded fixtures: a followed Spotify artist
whose MusicBrainz record links to it becomes one `want` follow, and one with
no link lands in the review list with no follow. A release group dated after
today is added once as to-listen with its date, and a second run adds
nothing. An album hidden with *Not for me* is not re-added. The job exits
non-zero, writing nothing, when a secret is missing, and no Spotify token
reaches a client component.
- [ ] AC-2: Given a review row with two candidates, *Choose* on one follows that artist at `want`, removes the row, and shows a toast with Undo that puts the row back and the follow away.
- [ ] AC-3: Given an album the sync added, Up next and `/music/status` show *Added from your Spotify follows* under it; *Not for me* takes it off with an Undo.
- [ ] AC-4: Given an album dated after today on the test clock, Up next shows a neutral placeholder with *Coming* and its date (*Coming Mar 14* for an album out on 14 March) and no mark verb; on its day it shows as a plain to-listen album.
- [ ] AC-5: The review list and the new lines meet the UX floor (`docs/04-design.md` § 10. The UX floor): an empty review list (*Nothing to review*), every control a real button naming its artist or album, ≥ 24px (44px rows on a phone), grey text with contrast in light and dark, never `--danger`, reduced motion respected, screenshots at each `ui.viewports` width.

## Out of scope

- The sync, the job and the matching (TASK-245, TASK-246).
- Any write to Spotify (D-103: read-only).

## Files likely touched

- `src/app/music/spotify/page.tsx` (new; or the plan's place), `src/components/SpotifyReview.tsx` (new) — the review list
- `src/app/api/music/spotify/route.ts` (new) — *Choose* and its undo
- `src/components/MusicNow.tsx` or the Up next shelf, `src/components/StatusTabs.tsx` — the source line, the coming placeholder
- `src/db/music-queries.ts` — the review rows, the source, the date
- `test/e2e/music-spotify.spec.ts` (new) — the ACs

## Verification

- Automated: `test/e2e/music-spotify.spec.ts` (a review row and *Choose* with Undo, the source line and *Not for me*, the coming placeholder before and on its day); `npm run test:no-e2e`.
- Manual: `npm run dev` after a local sync → expected: unmatched follows under *Needs you*, synced albums marked *Added from your Spotify follows*.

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
