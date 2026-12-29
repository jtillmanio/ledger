---
id: TASK-239
title: 9.5 Which albums you favour (2 of 2) — the artist page sorted by Favourites
status: Ready
depends_on: [TASK-238, TASK-233]
size: S
model: sonnet
autonomy: attended
ui: true
lane: music
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-239 — 9.5 Which albums you favour (2 of 2) — the artist page sorted by Favourites

## Goal

On an artist's page you can sort their albums by how much you favour them, and each album says how its songs rank: its median rank, how many are in your top 10, and how many are ranked.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.5 Which albums you favour (M25). Feature F-56. Its **Check:** is AC-1, verbatim.
- **Split, 2 of 2**; TASK-238 built `album_rank`. This part's merge ticks 9.5.
- **The screen** is frame C10 in `design/MR-C-Music-2.dc.html`: the artist page (TASK-233) with a sort control *Year · Favourites*; sorted by *Favourites*, each row adds its median rank in mono, its songs in your top 10, and *n of N ranked*; an album with nothing ranked sorts last and says *none ranked*. The sort reads `album_rank` through `src/db/music-queries.ts`; nothing is stored. Whether the choice is remembered (a cookie, as `ledger_covers` is, D-156) or reset on each visit is the plan's.
- New browser specs carry the `music` area.
- Decisions: D-75, D-177. Design: C10; `design/STYLE_GUIDE.md` § 17.4 Music.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; TASK-238 proves the order; this part shows *4 of 11 ranked* on the page, and its merge ticks 9.5):
a fixture ranking in which album A holds ranks 1–3 and album B
ranks 4–8 orders A first. An album with unranked songs counts only its ranked
ones, and says *4 of 11 ranked*.
- [ ] AC-2: Given album A holding ranks 1–3, album B ranks 4–8 and album C none, choosing *Favourites* lists A, B, C; choosing *Year* lists them by year again.
- [ ] AC-3: An 11-track album with 4 songs ranked reads *4 of 11 ranked* on its row, with its median rank in mono.
- [ ] AC-4: The sort control meets the UX floor (`docs/04-design.md` § 10. The UX floor): a real segmented control with a name, ≥ 24px (44px on a phone), the chosen option shown by more than colour, contrast in light and dark, screenshots at each `ui.viewports` width.

## Out of scope

- The view (TASK-238) and the song list (TASK-237).
- Favourites on the dashboard (9.6 draws none).

## Files likely touched

- `src/components/ArtistAlbums.tsx` — the sort and the row's rank line
- `src/db/music-queries.ts` — the artist's albums with `album_rank`
- `test/e2e/music-artist.spec.ts` — the ACs

## Verification

- Automated: `test/e2e/music-artist.spec.ts` (*Favourites* orders A, B, C; *4 of 11 ranked*); `npm run test:no-e2e`.
- Manual: `npm run dev`, rank some songs, open the artist, choose *Favourites* → expected: the album with the best ranks first.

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
