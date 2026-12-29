---
id: TASK-276
title: 9.9 Albums from Spotify or by hand, and in your order (5 of 6) — the artist page and album sheet: type, one release, bring back, edit, edition and reorder
status: Ready
depends_on: [TASK-273, TASK-274, TASK-233]
size: M
model: sonnet
autonomy: attended
ui: true
lane: music
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-276 — 9.9 Albums from Spotify or by hand, and in your order (5 of 6) — the artist page and album sheet: type, one release, bring back, edit, edition and reorder

## Goal

On an artist's page you can put the albums you'll listen to in your own order, add one release the toggles leave out, and bring back an album you hid. On an album's sheet you can change its type, pick its edition, and edit an album you added from Spotify or by hand.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.9 Albums from Spotify or by hand, and in your order (M25). Feature F-55. Depends on 9.3's artist page and album sheet (TASK-233: `src/app/music/artist/[id]/page.tsx`, `src/components/ArtistAlbums.tsx`, `src/components/AlbumSheet.tsx`) and TASK-273's writes. Its **Check:** is AC-1, verbatim.
- **Split, 5 of 6.** This part is the routes and the screens for TASK-273's writes. TASK-277 is the refresh and ticks 9.9.
- **The screens** are TASK-272's frames (D-247):
  - **The artist page** (C9): the to-listen albums in your order, a handle under a fine pointer and *Move to…* on touch and keyboard, as 9.4's ranker (TASK-236) and 9.8's lists (TASK-269) do; the releases the type toggles leave out, each with *Add to To listen*; a *Not for me* album with *Bring back*.
  - **The album sheet** (C11): *Type* on any album; *Edition* on a MusicBrainz album, listing its releases (loading its tracks through TASK-229's paced client, with 1.3b's loading, rate-limited and error states); *Edit* on an album from Spotify or by hand (title, type, date, cover, tracks); the source line (*From Spotify* with a link to open it in Spotify, *Added by hand*).
  - Every write answers with an Undo toast, as the other music writes do.
- **Routes** for TASK-273's writes (`src/app/api/music/…`), one per verb or one with a verb field, as the plan chooses; answers follow D-217's shapes.
- **Redraw** (`ui.redrawFiles`): if the built screens depart from TASK-272's frames, redraw them in the same PR.
- New browser specs carry the `music` area (`// @area: music`).
- Decisions: D-177, D-178, D-217, D-246, D-247. Design: TASK-272's frames, C9, C11, C15–C16; `docs/04-design.md` § 10. The UX floor, § 11. Interface; `.claude/rules/ui.md`.
- *From TASK-272 (9.9, PR #515):* the frames are `musicorder` (the artist page) and `musicalbumedit` (the sheet); redraw `musicartist` and `musicalbum` from them. *To listen* is its own group above *Everything else* (started, listened, skipped, parked, each with its badge), and *Sort* orders only the second; an album must never be counted and shown nowhere. *Move to…* is the ⋯ menu's *Move to top · Move up · Move down*, as `ReorderList` and 9.8's lists have it, so AC-2's *choosing first* is *Move to top*. The page ends with *Missing an album?*, *From Spotify* and *By hand* for this artist (the desktop's *+ Add albums* opens the same two), which TASK-274 allows and no acceptance criterion here names.
- *From TASK-272 (9.9, PR #515), open question for the plan:* *Edit*'s cover is drawn as a pasted image link, left empty to keep Spotify's. Is a link enough, and which hosts may it name? The line *Your marks follow each song* under the editions is TASK-273's proposal (its question 2): redraw it if that plan decides otherwise.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser: at 360px the reorder's controls are 44px in both themes, with no axe violation. TASK-273 proves the type, edition and order clauses, TASK-274 the Spotify and EP clauses, TASK-277 the weekly run's; TASK-277's merge ticks 9.9):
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
- [ ] AC-2: Given an artist with to-listen albums A, B, C, *Move to…* on C, choosing first, shows C, A, B on the artist page and after a reload; the toast's Undo restores A, B, C.
- [ ] AC-3: Given a live album the toggles leave out, *Add to To listen* puts it at the end of the to-listen albums; a *Not for me* album's *Bring back* puts it on To listen with an Undo toast.
- [ ] AC-4: On a MusicBrainz album's sheet, *Type* changed to *EP* reads *EP* after a reload; *Edit* is absent. On an album added by hand, *Edit* changes its title, and the sheet reads *Added by hand*.
- [ ] AC-5: The artist page and album sheet's new controls meet the UX floor (`docs/04-design.md` § 10): the edition list's loading, rate-limited and error states drawn, every control at least 44px at 360px in both themes, real controls with names (the handle and *Move to…* named for their album), reduced motion honoured, and no axe violation; screenshots at each `ui.viewports` width.

## Out of scope

- The writes and the columns (TASK-273); adding from Spotify or by hand (TASK-274, TASK-275).
- Editing a MusicBrainz album's title, date, cover or tracks (D-247).
- 9.8's genre lists (TASK-269) and 9.4's song ranker (TASK-236).

## Files likely touched

- `src/components/ArtistAlbums.tsx` — the order, the handles and *Move to…*, the left-out releases, *Bring back*
- `src/components/AlbumSheet.tsx` — *Type*, *Edition*, *Edit*, the source line
- `src/components/AlbumEditForm.tsx` (new), `src/components/EditionPicker.tsx` (new) — the edit form and the edition list
- `src/app/api/music/albums/[id]/route.ts` (new, or the plan's place) — the verbs
- `design/mockups.html`, `design/mockups-index.md` — a redraw, if the screens depart from TASK-272's frames
- `test/e2e/music-artist.spec.ts` — the ACs and the 360px clause

## Verification

- Automated: `test/e2e/music-artist.spec.ts` (*Move to…* and its Undo, the handle with a mouse, one release added, *Bring back*, the type, *Edit* only on an album you added, axe at 360px light and dark); `npm run test:no-e2e`.
- Manual: `npm run dev`, open an artist with three to-listen albums, drag the last to the top → expected: it stays first after a reload, and `/music`'s *Continue* lists it first.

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
