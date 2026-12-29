---
id: TASK-237
title: 9.4 Rank an artist's songs (3 of 3) — the ranked songs, by artist or year, with handles and Move to…
status: Ready
depends_on: [TASK-236]
size: M
model: sonnet
autonomy: attended
ui: true
lane: music
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-237 — 9.4 Rank an artist's songs (3 of 3) — the ranked songs, by artist or year, with handles and Move to…

## Goal

You can see your ranked songs, for one artist or one year, and put any song where you want it: by dragging its handle with a mouse, or with *Move to…* on touch and the keyboard; a song can also be taken out of the ranking.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.4 Rank an artist's songs (M25). Feature F-56. Its **Check:** is AC-1, verbatim.
- **Split, 3 of 3**; its merge ticks 9.4.
- **The list** is frames C15 (phone, the *Move to…* sheet) and C16 (desktop, drag handles) in `design/MR-C-Music-2.dc.html`: one ranking viewed by artist or year (MR-Q12, as TASK-235's plan gate settled it), each row its rank in mono, the song, its album and a handle; *Not ranked yet* at the foot with *Rank it* (TASK-236's sorter).
- **Direct reorder**, as books' Top does (`src/components/TopBooks.tsx`, `src/components/ReorderList.tsx`, 3.4b and 5.9b): drag by a handle only with a fine pointer (`(pointer:fine)`, `.claude/rules/ui.md`), and *Move to…* for touch and keyboard: a numeric field with *Top · Up one · Down one* (`design/STYLE_GUIDE.md` § 17.4). `ReorderList` already has the handle, a long-press drag and a ⋯ menu of *Move to top · Move up · Move down*; the numeric field is new, and whether it joins `ReorderList` for every list or stays music's is the plan's. Each move and *Unrank* is TASK-235's write, with an Undo toast.
- **Where it lives** (`/music/songs`, a tab on the artist page, or both) and its navigation item are the plan's, from TASK-227's frames.
- New browser specs carry the `music` area.
- Decisions: D-101, D-122, D-177 (MR-Q12). Design: C15, C16; mockup `top`; `design/STYLE_GUIDE.md` § 17.4 Music.
- *From TASK-227 (9.0, PR #499):* C15 and C16 (the song list) are not in the mockup; redraw them from the boards. The ranker is drawn (`musicrank`), and its frames put *Songs* in music's navigation.
- *Settled in the lanes PR, so don't ask again:* C15 and C16: the boards are the approved drawing. Copy these frames into the mockup in this PR; there is no drawing to wait for.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; TASK-235 and TASK-236 prove its clauses; this part shows the result on the list, contiguous ranks after *Unrank*, and its merge ticks 9.4):
ranking five songs through the sorter, with scripted answers, gives
the expected order in at most 8 picks. Stopping and reopening resumes with the
placed songs kept. Ordinals stay contiguous after a song is unranked.
- [ ] AC-2: Given five ranked songs, *Move to…* on rank 4 with `1` entered shows it at rank 1 and the others at 2–5, with an Undo toast; *Unrank* on rank 2 shows ranks 1–4 and the song under *Not ranked yet*.
- [ ] AC-3: At 1280px with a mouse, dragging rank 5's handle above rank 1 reorders the list the same way; at 390px no handle is drawn and *Move to…* is on each row.
- [ ] AC-4: Given ranked songs by two artists from albums of 1991 and 2005, the artist view lists only that artist's songs in rank order, and the year view only that year's.
- [ ] AC-5: The list meets the UX floor (`docs/04-design.md` § 10. The UX floor): empty (*nothing ranked yet*, one action: *Rank songs*), loading drawn, every control a real button or input with a name, ≥ 24px (44px rows on a phone), keyboard reorder without a pointer, contrast in light and dark, reduced motion respected, screenshots at each `ui.viewports` width.

## Out of scope

- Album favourites and the artist page's *Favourites* sort (9.5).
- The sorter itself (TASK-236).

## Files likely touched

- `src/app/music/songs/page.tsx` (new; or the artist page's tab, as the plan says), `src/components/RankedSongs.tsx` (new) — the list
- `src/components/ReorderList.tsx` — reused for handles and *Move to…*
- `src/components/nav/items.ts` — the item, if the list gets one
- `test/e2e/music-songs.spec.ts` (new) — the ACs

## Verification

- Automated: `test/e2e/music-songs.spec.ts` (*Move to…*, *Unrank* with contiguous ranks, drag with a fine pointer, no handle on a phone, by artist and by year); `npm run test:no-e2e`.
- Manual: `npm run dev`, rank a few songs, open the list → expected: rank order; at 1280px drag a handle → expected: reorder with Undo.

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
