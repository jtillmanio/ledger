---
id: TASK-231
title: 9.2 Search and add an artist (2 of 2) — /music/add, trimming the albums on follow, the first run, and music in the navigation
status: Review
depends_on: [TASK-230, TASK-362]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: a7b6b5bc
---

# TASK-231 — 9.2 Search and add an artist (2 of 2) — /music/add, trimming the albums on follow, the first run, and music in the navigation

## Goal

Music is a medium you can switch to: you can search MusicBrainz for an artist, tell same-named artists apart, follow one and trim the albums it lists, and keep the query in the inbox when MusicBrainz fails or finds nothing; with nothing followed, `/music` opens on that search.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.2 Search and add an artist, with the discography (M25). Feature F-55. Its **Check:** is AC-1, verbatim.
- **Split, 2 of 2**; TASK-230 built the routes and the writes. This part's merge ticks 9.2.
- **The screen** is frames C17–C19 (`design/MR-C-Music-2.dc.html`), and the mockup's frames from 9.0 (TASK-227): one search box; each result the artist's name with MusicBrainz's disambiguation (*Genesis (UK rock band)*); an artist already followed shows its state and **Open**, not **Add**. Following opens the trim (C18): the albums it lists, studio albums on, *EPs · Singles · Live · Compilations* as chips, *Not for me* on a row. Search waits for three characters and a pause (500 ms; D-84), as watch's does.
- **States** match 1.3b's and 8.2's (`src/components/WatchSearch.tsx`, `src/lib/use-search.ts`): loading, rate-limited with its countdown, and error, a grey `×` (UX floor), not `⚠`. The error and empty-result states offer **Save to inbox** (C19), `POST /api/inbox` with the query and kind `music` (TASK-230's answer); no freeform path (D-28, `.claude/rules/ui.md`).
- *From the second 2026-12-17 intake (roadmap 9.9, D-246):* 9.9 later adds *From Spotify* and *By hand* beside *Save to inbox* in the error and empty-result states. This task builds *Save to inbox* alone.
- **From a note:** `/music/add?q=…&note=…` puts `q` in the box, searched only when submitted, and sends `note` with the follow (D-64), as `/watch/add` does.
- **First run** (frame C3): with nothing followed, `/music` is a full-width MusicBrainz search with example queries, never a *no items* message. 9.6 makes `/music` the dashboard (TASK-241).
- **Music joins the shell** here, with its first route (9.0's entry is titled *in the shell* but its Check is the mockup; `src/components/StartOn.tsx` and `src/lib/last-medium.ts` say music joins `MEDIA` when it is built). D-178's navigation is already sized for five media (6.25): add `music` to `MEDIA` (`src/lib/last-medium.ts`), and its items to `NAV_ITEMS` (`src/components/nav/items.ts`: the media entry, *Dashboard* and *Add*; *Status* stays disabled until 9.6), with a neutral icon (hue identifies data, never navigation). The *Switch medium* sheet, the tablet rail's well, the icon rail's menu, the sidebar's *Media* list and Settings' *Start on* then list Music; `/`'s redirect and the last-medium cookie (`src/proxy.ts`) follow `MEDIA`. The sheet's per-medium *Now* line and count for music read as the plan says until 9.6 has a Now.
- **Open** links to `/music/artist/[id]`, which 9.3 builds (TASK-233); until it lands the plan picks the target.
- **Redraw** (`ui.redrawFiles`): if the built screen departs from TASK-227's frames, redraw them in the same PR.
- New browser specs carry the `music` area (`// @area: music`; TASK-134, `test/e2e-guard.test.ts` fails a spec with none).
- Decisions: D-28, D-64, D-84, D-177, D-178. Design: C3, C17–C19; `docs/04-design.md` § 10. The UX floor, § 11. Interface; `.claude/rules/ui.md`.
- *From TASK-227 (9.0, PR #499):* the mockup's other frames don't list Music yet. When it joins the navigation here, their bars, wells and sidebars gain it, and `test/e2e/mockup-tablet.spec.ts`'s media list becomes four for every frame (`MUSIC_MEDIA` today applies to the `music…` frames only). C17–C19 (add) are not in the mockup either: 9.0 drew the first run (`musicempty`), and `musicdash`, `musicartist`, `musicalbum`, `musicrank`.
- *From TASK-227 (9.0, PR #499), open question for the plan:* D-178's music items are Dashboard · Status · Artists · Songs · Add (`design/STYLE_GUIDE.md` § 17.1), and the 9.0 frames draw them. No board frame or 9.0–9.7 task was found that builds an *Artists* screen. Roadmap 9.8 (TASK-266, TASK-269: artist lists and Someday) is the likely home but does not name the item: does *Artists* open 9.8's screens, and is it left out of `NAV_ITEMS` until then?
- *From TASK-229 (9.1, PR #502):* `albums.cover_url` is the Cover Art Archive's release-group front (`https://coverartarchive.org/release-group/<mbid>/front-500`), stored without asking whether art exists, so a release group with none answers 404. Every screen that shows a cover needs the no-cover fallback, as books' and Watch's covers have.
- *From TASK-230 (9.2, PR #504):* the routes this screen calls (`src/app/api/music/`): `POST /api/music/search { q }` → `{ query, status: "ok", artists: [{ mbid, name, disambiguation, area, beginYear, followed: { artistId, state } | null }] }` (a followed artist is *Open*, not *Add*); `POST /api/music/artists { mbid, types?, note? }` → `{ ok, artistId, name, disambiguation, created, state, releaseTypes, albums: [{ id, title, releaseType, releaseYear, status }], note, change }`, `DELETE { change }` its Undo (409 once something changed); `POST /api/music/not-for-me { albumIds }` → `{ ok, change }` (C18's trim sends the unpicked albums in one call; 404 or 409 refuse all), `DELETE { change }` its Undo. `types` is any of `studio, ep, single, live, compilation`, never empty; a re-follow with `types` sets them, so C18's chips can re-send the follow (its MusicBrainz answers are cached a week). Failures, on every route: 429 `{ status: "rate_limited", retryIn }` with `Retry-After`, 502 `{ status: "error", reason: "failed" }`, 503 `unconfigured`, 404 `not_found`. `POST /api/inbox` takes kind `music`, and a Music note's Resolve leads to `/music/add?q=…&note=…`; the capture's kind chip (`KIND_CHOICES`) and the Unsure note's resolve menu (`src/app/inbox/page.tsx`) don't offer Music yet, and `test/inbox.test.tsx` pins the chip list.
- *From the architecture review (D-282):* this waits for TASK-362 (6.74). Adding `music` to `MEDIA` then makes the type-check name each lookup that needs a music entry; `/progress` and the parked review have none until TASK-244 and TASK-234, so those entries say so.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser on the test database with MusicBrainz mocked to fail: the screen offers *Save to inbox*, and pressing it writes one inbox row of kind Music whose text is the query and no `artists` row. TASK-230 proves the follow's rows; this part's merge ticks 9.2):
adding an artist with 12 release groups creates 12 albums and makes
no recording requests; adding them again updates without duplicating; a
mocked failure offers *Save to inbox*.
- [x] AC-2: Given MusicBrainz answering *Genesis* with two artists, the results list both with their disambiguation, and an artist already followed shows its state and **Open** in place of **Add**.
- [x] AC-3: Following an artist opens the trim with its studio albums on; turning *EPs* on adds the EPs to the list; *Not for me* on one album takes it off with an Undo toast; the follow's toast names the artist with an Undo, and Undo removes the follow.
- [x] AC-4: Opening `/music/add?q=Genesis&note=<id>` shows *Genesis* in the box with no request sent until **Search**; following a result resolves the note, which leaves the Inbox.
- [x] AC-5: With nothing followed, `/music` shows the search full width with example queries and no *no items* text; at 360px the phone bar's medium button opens *Switch medium* listing Comics, Books, Watch and Music, and choosing Music goes to `/music`; at 1280px the sidebar's *Media* list has Music; Settings' *Start on* offers Music.
- [x] AC-6: `/music/add` and the first run meet the UX floor (`docs/04-design.md` § 10. The UX floor): loading, rate-limited, error and empty-result states drawn, the error a grey `×`, every control a real button or input with a name and ≥ 24px (44px rows on a phone), contrast in light and dark, reduced motion respected, screenshots at each `ui.viewports` width.

## Out of scope

- The artist page and album sheet that *Open* leads to (9.3, TASK-233).
- The dashboard and status tabs (9.6, TASK-241 and TASK-243).
- Mapping music's paths to the `music` area in `scripts/lib/ci-scope.mjs` (until mapped they select every area).

## Files likely touched

- `src/app/music/add/page.tsx` (new), `src/components/MusicSearch.tsx` (new) — the screen, the trim and its states
- `src/app/music/page.tsx` (new), `src/app/music/loading.tsx`, `src/app/music/error.tsx` (new) — the first run
- `src/lib/last-medium.ts`, `src/components/nav/items.ts` — music in `MEDIA` and the navigation
- `test/e2e/music-add.spec.ts` (new) — the Check's browser clause and the ACs, MusicBrainz stubbed at the route
- `test/nav-items.test.tsx`, `test/redirect.test.ts` — music in the items and the redirect

## Verification

- Automated: `test/e2e/music-add.spec.ts` (results with disambiguation, *Open* for a followed artist, the trim, *Save to inbox* on failure, the note, the first run, Music in the switch sheet and the sidebar); `test/nav-items.test.tsx` and `test/redirect.test.ts` with music added, and `test/e2e/shell.spec.ts` still green; `npm run test:no-e2e`.
- Manual: `npm run dev`, open `/music` with nothing followed → expected: the search; follow an artist and trim it → expected: the albums kept, a toast with Undo; at 360px open *Switch medium* → expected: four media.

## Follow-ups

- *Open* becomes a link to the artist page, and the credit names the Cover Art Archive once covers show → docs/tasks/TASK-233-artist-page-and-album-sheet.md § Context
- The dashboard replaces the search on `/music` for someone who follows an artist; the thumb-bar exemption in `shell.spec.ts` and `/music`'s placeholder performance ceilings go with it → docs/tasks/TASK-241-music-dashboard-page.md § Context
- The *Connect Spotify* well and the credit's Spotify sentence on the first run → docs/tasks/TASK-247-spotify-review-screen.md § Context
- The *Artists* tab, left out of the navigation until it has a screen → docs/tasks/TASK-269-artist-list-screens.md § Context
- *From Spotify* and *By hand* go beside *Save to inbox*; `/music/add`'s performance ceilings are placeholders → docs/tasks/TASK-275-music-add-spotify-and-by-hand-screen.md § Context
- `.claude/rules/schema.md` and `.claude/rules/ui.md` name Watch as the only add flow with search alone; Music is one too → docs/OWNER-CHECKLIST.md § Approvals from follow-ups
- AC-6 asks for screenshots at each `ui.viewports` width; CI takes every state at 360, 768, 1024 and 1280px, and only the first run at 412px → not tracked: the wording is the owner's, and 412px has no layout of its own here
- If the server refuses a follow's *Undo* after its chips were taken back, the chips stay taken back → not tracked: accepted as is, the trim shows what the database holds
- The roadmap's 9.2 entry still says the inbox has no Music kind → not tracked: TASK-230 added it, and the entry is finished
- CI warns that the browser suite would take 6.2 minutes a shard, over its 6.0 ceiling → not tracked: the nightly budget issue asks for the trim (D-277)

## Plan

_Approved in advance by the owner at the start of the session ("approve plan with recommendations"), 2026-12-27._

**Steps**

1. **Music in the shell.** `music` in `MEDIA`; the entries the type check then asks for: `ON_PROGRESS` false and null waiting and empty words until TASK-244, `PARKED_GROUP` null until TASK-234, the names, the chip name and *Start on*'s word. `NAV_ITEMS` gains the media entry, *Dashboard*, *Status* (disabled until TASK-243) and *Add*; the `music` icon; `--m` for music in `globals.css`.
2. **The search**, `MusicSearch.tsx`, on `useSearch`: results by name with the disambiguation, else area and year; a followed artist's state and **Open**; loading, rate-limited, error (grey ×) and empty states; *Save to inbox* (kind `music`).
3. **The trim**, `MusicTrim.tsx` (drawing only; `MusicSearch` holds the writes). **Add** follows and opens *Following Genesis* in place of the results: five release-type chips with counts, the kept albums with their year, *Not for me* on each still to listen, *Done* back to the results.
4. **Pages**: `/music/add` (`?q=`, `?note=`), `/music` with its loading and error states, and `musicFollowsAny` in a new `src/db/music-queries.ts`.
5. **Inbox**: *Music* in the capture's kinds and in an Unsure note's *Resolve* links; the route's 400 text names it.
6. **Mockup**: Music in every frame's rail well and sidebar; the capture frames' kinds; `npm run mockups:index`.

**Decisions made here**

- **Open reopens the trim** until TASK-233 builds `/music/artist/[id]`: a re-follow with no `types`, which keeps the state and the types (D-248). A link would be a 404. TASK-233 turns it into the link.
- **`/music` once something is followed** is the same search without the first run's examples, until TASK-241's dashboard.
- **No thumb bar on `/music`**: the `musicempty` frame says so.
- **Writes happen at once, so there is no *Add 7 albums* / *Skip* bar** (C18's checkboxes): this task asks for *Not for me* on a row, and AC-3 for an Undo on each. *Done* closes the trim.
- **The follow's Undo after a chip**: the server refuses the first change once the types moved on (409), so the Undo takes back the chips' changes newest first, then the follow. *Not for me* pushes its own toast, which commits the follow (one toast at a time).
- **The last chip on can't be turned off** (`types` is never empty, D-248): `aria-disabled`, with the reason in text.
- **Artists and Songs are left out of `NAV_ITEMS`**: no built screen; *Artists* is 9.8's to place (TASK-269).
- **The credit says *Catalogue from MusicBrainz.*** alone: no cover or Spotify follow is shown yet.

**Files**: `src/lib/last-medium.ts`, `progress.ts`, `inbox.ts`; `src/components/nav/items.ts`, `nav/Icons.tsx`, `ProgressRows.tsx`, `StartOn.tsx`; `src/app/progress/page.tsx`, `inbox/page.tsx`, `api/inbox/route.ts`, `globals.css`; new `src/components/MusicSearch.tsx`, `MusicTrim.tsx`, `MusicCredit.tsx`, `src/db/music-queries.ts`, `src/app/music/{page,loading,error}.tsx`, `src/app/music/add/{page,loading}.tsx`; `scripts/lib/e2e.mjs` (a placeholder `MUSICBRAINZ_CONTACT`, as Hardcover's token, so a real follow reads the seeded `musicbrainz_cache`); `design/mockups.html` and its index. Not in *Files likely touched*: the lookups (D-282 says the type check names them), the inbox files (TASK-230's note), `e2e.mjs`, the mockup.

**Tests**

- AC-1: `test/e2e/music-add.spec.ts`, the failure, then the inbox row (real `/api/inbox`) and no `artists` row.
- AC-2, AC-3: the same spec, the routes stubbed; AC-3's follow, chips, *Not for me* and both undos also run on the real routes from the seeded cache, so the rows are checked.
- AC-4: the same spec, no request until **Search**, then a real follow from the cache; the note is resolved in the database and gone from `/inbox`.
- AC-5: the same spec (first run, sheet at 360, sidebar at 1280); `test/nav-items.test.tsx`, `test/redirect.test.ts`, `test/settings.test.tsx`, `test/media-lookups.test.ts`, `test/inbox.test.tsx`, `test/loading-states.test.tsx`.
- AC-6: the same spec at `FLOOR`, each state with axe, contrast, target size and a screenshot; reduced motion.
- Mockup: `test/e2e/mockup-tablet.spec.ts` with four media for every frame.

**Test-audit findings**: none. The two on these files (`items.ts:70`, Series' `currentOn`; `inbox.ts:34`, already Fixed) are on code this doesn't change.

**Size**: over 8 files, but most are one-line lookups the type check demands, and this is already part 2 of 2. No schema change.

**Revision 1 (during implementation).** Files added: `scripts/perf/routes.mjs`, `scripts/perf/budget.json` and the two tables in `docs/02-architecture.md`, because `test/perf.test.ts` fails on a page that is neither measured nor exempt (0.14c); both pages start on `/watch/add`'s ceilings until a run measures them. `test/query-budget.test.ts` holds `/music` to one read and `/music/add` to none. `docs/01-product.md` § *kind control* names Music. The comment in `src/components/Capture.tsx` no longer counts three links.

**Revision 2 (after spec review, round 1).** `design/mockups.html` gains `musicadd`, frames C17 and C18 as built, with its row in the index and in `test/mockup-music.test.ts`; `musicempty` gains the three example searches. The trim takes focus only when nothing else has it, a chip's *Retry* turns its own type alone, an emptied box closes the trim, *Undo* on a follow that already existed leaves the artist followed, and *Undo* or *Retry* pressed during another write waits for it. `test/music-add.test.ts` covers `musicFollowsAny`.

## Review log

Verify R1 FAIL(1: `test/perf.test.ts`, the two pages had no performance budget) → R2 PASS | CI R1 PASS | Schema R1 APPROVE (its files untouched since, not re-run)
Spec R1 CHANGES (no mockup frames for C17 and C18; the trim took focus from the box; a chip's *Retry* undid a later chip) → R2 CHANGES (*Not for me*'s *Undo* didn't wait for another write, and no test held one) → both confirmed fixed; one mockup rule reached 9.9's frames, narrowed
Audit R1 PASS | Verify R3 and R4 PASS | CI R2 and R3 PASS | rebased on `main` at ef0dad9f, no conflict, short check PASS (D-275)
UI: ui-verifier NOT RUN (the app refused the passcode in `.ui-passcode`). Instead, not independent: CI's screenshots at 360, 768, 1024 and 1280px, and a throwaway keyboard walk at 390 and 1280px on the test database (focus, target sizes, sideways scroll, console errors), PASS

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 4
- Review rounds: 2, and a confirmation
- First-pass AC FAILs: 0
- Plan revisions after approval: 2
