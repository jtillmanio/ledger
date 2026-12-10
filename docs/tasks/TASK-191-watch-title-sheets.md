---
id: TASK-191
title: 8.4 Detail sheets — film, show, season (1 of 2) — film and show sheets, over the list or as a page
status: Review
depends_on: [TASK-187]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: e02074fb
---

# TASK-191 — 8.4 Detail sheets — film, show, season (1 of 2) — film and show sheets, over the list or as a page

## Goal

Opening a film or a show from the list shows its detail as a sheet over the list, or as a full page on a direct visit, with its seasons, your record and its rewatch history, all read from what is stored.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.4 Detail sheets — film, show, season (M23). Feature F-29. Its **Check:** is AC-1, verbatim.
- **Split, 1 of 2** (two intercepted routes, each with a page twin and loading and error files, and two sheet components are more than eight files). This part is the film and show sheets; TASK-192 the season sheet.
- **Routes:** `/watch/[id]` intercepted as `src/app/@modal/(.)watch/[id]` over the list, and `src/app/watch/[id]` on a direct load or refresh, as the book sheet is (`src/app/@modal/(.)book/[id]`, `src/app/book/[id]`, `src/components/RouteSheet.tsx`, `src/components/Sheet.tsx`). Next.js 16: `params` is async (CLAUDE.md).
- **What it shows** (frames B20–B22, `design/MR-B2-Watch-screens-1.dc.html`, superseding `titledetail`, *Show detail — seasons*): poster or still; facts (year, network or studio, length, genres, director or creator, top cast); your record with TASK-186's status control (*Dropped* fills grey when chosen, MR-D24; *Park* joins it with 8.8, TASK-200); a show's season list with each season's status; and the rewatch history from `watch_events`. Where to watch (B22) is 8.9's (TASK-205).
- **No TMDB call** on render (`.claude/rules/ui.md`): a test fails if the client is called while a sheet renders.
- Decisions: D-34 (a sheet opens another in place), D-177, MR-D24. Design: B20–B22; `docs/04-design.md` § 13. Detail sheets.
- *From TASK-186 (8.3, PR #424):* the status write (`POST /api/watch/status`, `src/db/watch-writes.ts`) sets a watch's day only when it marks it watched; **re-dating a watch, the first or a rewatch, is this sheet's** (D-214 (2)), on its `watch_events` row. A rewatch leaves `title_status` / `season_status` as the first watch left them, so the status row's `watched_on` is the first watch's while the log holds every one. Open question for the plan: a row already `watched` with no `watch_events` row (a seed or an import) gives its first rewatch `rewatch_of = NULL`, and the history would show one watch: backfill an event for it, or read the status row's day as the first watch.
- *From TASK-185 (8.2, PR #437):* Search's **Open** on a tracked title is drawn today as an `aria-disabled` button with the title "A title's page arrives with 8.4" (`src/components/WatchSearch.tsx`, the `Open` button beside the status badge). This task makes it a link to `/watch/[id]` for the result's `tracked.titleId`, drops the reason, and updates `test/e2e/watch-add.spec.ts` ("Dune lists two films and a show…", which asserts `aria-disabled`).
- *From TASK-187 (8.3, PR #444):* the watch list's row (`src/components/TitleRow.tsx`) draws its title as plain text: this task makes it the link that opens the sheet (over the list, a page on a direct load), as the books status rows' `bookHref` does.
- *From TASK-187 (8.3, PR #444):* the list's control (`src/components/TitleStatus.tsx`) shows a watched film's stored day as text (*Watched 1 Dec 2026*), and its *Watched on* input is the day the next Watched mark sends (today by default), not the stored one; ui-verifier read that as the saved day not showing. Showing and re-dating each watch's day is this sheet's (D-214 (2)); once it exists, the list's control could drop the input or name it for the mark it serves.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser: the back button dismisses the sheet and restores list scroll position; a direct visit to `/watch/tv-1396` renders the full page; the sheet renders from cached `titles` and `seasons` with no TMDB call. TASK-192 adds the season sheet and ticks 8.4):
test that the back button dismisses the sheet and restores list
scroll position; that a direct visit to `/watch/tv-1396` renders the full page;
and that the sheet renders from cached `titles` and `seasons` with no TMDB call.
- [x] AC-2: Given a film watched twice, its sheet lists both watches with their dates, the second marked as a rewatch.
- [x] AC-3: Given a show with three seasons, its sheet lists them with their statuses, and changing one there shows on the list row once the sheet closes.
- [x] AC-4: A missing or soft-deleted id renders the not-found state, as a missing book does.
- [x] AC-5: The sheets meet the UX floor (`docs/04-design.md` § 10. The UX floor): loading and error states drawn, focus moves into the sheet and back on close, Escape closes it, every control has a name and is ≥ 24px, contrast in light and dark, reduced motion respected, screenshots at each `ui.viewports` width.

## Out of scope

- The season sheet (TASK-192).
- Where to watch (8.9, TASK-205), franchises on the sheet (8.5, TASK-194) and person links (8.10, TASK-206).
- Parking (8.8, TASK-200).

## Files likely touched

- `src/app/@modal/(.)watch/[id]/page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx` (new) — the intercepted sheet
- `src/app/watch/[id]/page.tsx`, `loading.tsx`, `error.tsx` (new) — the page
- `src/components/TitleDetail.tsx` (new) — film and show
- `src/db/queries.ts` — the detail read and history
- `design/mockups.html` § `titledetail`, `design/mockups-index.md` — redrawn to B20–B21 or pointed at them
- `test/e2e/watch-detail.spec.ts` (new) — the Check's clauses and the ACs

## Verification

- Automated: `test/e2e/watch-detail.spec.ts` (back restores scroll, the direct visit, no TMDB call with the client stubbed to fail the test).
- Manual: `npm run dev`, open a show from the list at 390px and press back → expected: the list where it was.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Re-dating a watch, the first or a rewatch (D-214 (2)): no AC here asks for it, and it is a write, a route and tests of its own (a re-date can change which watch is the first, and so the status row's day). A new roadmap item with a proposed Check, its build-order row, and the list control's *Watched on* input (TASK-187's note) folded into it → docs/05-roadmap.md § 8.4b (new) (approved at plan)
- The title route is `/watch/title/[id]` (D-157's rule; frame B24), the Check's `/watch/tv-1396` redirecting there, and re-dating's move to 8.4b amending D-214 (2): a decision, `docs/04-design.md` § 13's `/watch/[id]` corrected, and a note in roadmap 8.4's body naming the routes → docs/review/decisions.md § D-223 (approved at plan)
- TASK-192: its season route is `/watch/title/[id]/season/[n]`, under this one; B21's 44px tick column on the season rows is theirs to add; and two open questions for its plan: its AC-3's `/watch/tv-1396/season/2` needs a redirect of its own, and whether the sheets follow B20–B22's segmented status row under the hero (ui-verifier) → docs/tasks/TASK-192-watch-season-sheet.md § Context (approved at plan; the questions added at review)
- TASK-194's franchise rows are to link `/watch/title/[id]`, not `/watch/[id]` (spec-reviewer) → docs/tasks/TASK-194-franchise-page.md § Context
- TASK-196's move of the list to `/watch/list` takes `watch-detail.spec.ts`'s `goto("/watch")` with it, and `/watch/title/[id]` is to be measured once live holds titles (listed unmeasured in `test/perf.test.ts`) → docs/tasks/TASK-196-watch-dashboard-page.md § Context
- `watch_events` has no index on `title_id` or `season_id`, so the sheet's history (and the list) scan it per item (schema-reviewer, MINOR; from 8.1's migration 0043) → not tracked: negligible at one person's volume, as TASK-023 left the follows' columns; add one if a watch route shows in the performance budget
- ui-verifier's walk added Breaking Bad (`tv-1396`) and Arrival (`movie-329865`) to the development database through the app, set back to *to watch*, with their watches left in the log (the app has no remove yet) → not tracked: the development database is disposable; `npm run db:refresh` resets it

## Plan

_Approved 2026-12-09 at e02074fb ("approve plan with recommendations")._

**Steps**

1. **Read** (`src/db/watch-queries.ts`): `watchTitle(id)`, one statement, null for a missing or soft-deleted title. The title's facts (year, runtime, TMDB status, genres, network or studio, overview, poster), its directors or creators and its top five cast (billing order), its record (a film's `title_status` or a show's `show_progress` state; the title's rating and notes; a film's first-watch day), a show's totals, watched count and next season, its seasons from 1 (number, name, episodes, air year, status, started and watched days, rating), and the history: every `watch_events` row of the film or of the show's seasons, with its season number, oldest first (an undated watch first, as `watchBefore` orders them), then id; plus, for a film or season whose status is `watched` and none of whose events carries the status row's day, that day as its first watch (no backfill, no write: as `book_reads` reads a read status with no log row). Each item's first is *First watch*, the rest *Rewatch*. A season `watching` adds *Watching since {day}*.
2. **Component** (`src/components/TitleDetail.tsx`): `TitleDetail` and `TitleDetailSkeleton`, the book sheet's one layout (design § 13, frames B20–B21): the hero (poster from `DEFAULT_IMAGE_BASE`, the title in Newsreader, *Directed by* / *Created by*, the facts line, genre tags, a show's progress), About (overview, or *No overview yet.*), Details (released, runtime or seasons and episodes, studio or network, directors or creators, cast, TMDB status), Seasons (a show: each season with episodes, year, status as glyph and text, its day and rating), *Your record* (the list's `TitleStatus`, open; the notes as text), *Watch history* (the list, or *Not watched yet*).
3. **`TitleStatus`** takes `expanded` (open on first render), so the sheet draws it open as `BookDetail` draws `BookStatus`.
4. **Routes**: `src/app/@modal/(.)watch/title/[id]/` `layout.tsx` (`RouteSheet`, labelled *Film* or *Show* by the id's prefix), `page.tsx`, `loading.tsx`, `error.tsx`; `src/app/watch/title/[id]/` `page.tsx` (with `generateMetadata`), `loading.tsx`, `error.tsx`; `src/app/watch/[id]/page.tsx` redirects a `movie-n` / `tv-n` id to `/watch/title/{id}`, anything else not found.
5. **Links**: `TitleRow`'s title links to `/watch/title/{id}`; `WatchSearch`'s *Open* on a tracked result is a link there, its reason dropped.
6. **Styles** in `src/app/globals.css` (tokens only) for what `.detail` doesn't already draw: the poster box, the season rows, the history rows.
7. **Mockup**: `design/mockups.html` § `titledetail` and `design/mockups-index.md` point at B20–B22 as built by 8.4 (the frame kept as superseded, not redrawn).
8. **Tests**, written first (below), then `verify.full` and the touched specs.

**Files**: the eight route files above (new); `src/components/TitleDetail.tsx` (new); `src/db/watch-queries.ts` (the read; the task said `queries.ts`, but the watch reads live here); `src/components/TitleRow.tsx`, `src/components/WatchSearch.tsx` (links; **not in Files likely touched**, named by the task's Context notes); `src/components/TitleStatus.tsx` (`expanded`; **not listed**); `src/app/globals.css` (**not listed**); `design/mockups.html`, `design/mockups-index.md`; `test/watch-detail.test.tsx` (new), `test/e2e/watch-detail.spec.ts` (new), `test/e2e/watch-add.spec.ts`, `test/query-budget.test.ts`, `test/loading-states.test.tsx` (**not listed**: each pins a route list or the old *Open*).

**Test strategy**

- AC-1: `test/e2e/watch-detail.spec.ts` — "Back closes the sheet with the list's scroll and focus where they were"; "a direct visit to /watch/tv-1396, and a refresh, render the full page"; "the sheet asks TMDB nothing" (every `api.themoviedb.org` request from the page fails the test; the content is the seeded rows). `test/watch-detail.test.tsx` — "the sheet and the page render from the stored rows with fetch failing the test" (the server's half: both route pages rendered with `fetch` stubbed to throw and record).
- AC-2: `test/watch-detail.test.tsx` "a film watched twice lists both, the second a rewatch"; spec "a film watched twice shows both watches, the second a rewatch".
- AC-3: `test/watch-detail.test.tsx` "a show with three seasons lists each with its status"; spec "changing a season on the sheet shows on the list row once it closes".
- AC-4: `test/watch-detail.test.tsx` "a missing or soft-deleted id reads null"; spec "a missing or removed title renders the not-found page".
- AC-5: spec "the floor": focus on the heading and back on the row link by Esc, the close and Back; named controls ≥ 24px (44px on a phone); axe; contrast light and dark; no movement under reduced motion; screenshots at each `ui.viewports` width, light and dark; the loading and error states drawn (`swapMain`, as `watch-list.spec.ts`). `test/loading-states.test.tsx` adds both loading files; `test/query-budget.test.ts` budgets `/watch/title/[id]` at one query.
- D-157: spec "/watch/add is not caught by the sheet".

**Risks**: `router.refresh()` from the sheet must re-render the list behind it (AC-3); the book sheet's writes show it does, and the spec proves it here. `/watch/[id]` as a redirect is a dynamic segment beside static ones, but with no intercept on it (D-157's clash was the intercept's rewrite).

**Size**: about 20 files, 8 of them thin route files copied from the book's; already the first half of a split, so kept whole.

**Revisions after approval**

1. `TitleDetailSkeleton` lives in its own file, `src/components/TitleDetailSkeleton.tsx` (new): `TitleDetail` imports `src/lib/tmdb.ts`, which is `server-only`, so the browser spec could not import the skeleton beside it for the loading-state swap.
2. `test/perf.test.ts` lists the three new pages as unmeasured with their reasons (task 0.14c: the live database has no titles until the owner adds some, and `/watch/[id]` is a redirect), and `test/e2e/shard-times.json` gets the new spec's times so the shard plan stays balanced: neither was in the plan's file list.
3. `test/loading-states.test.tsx` lists only the page's loading file, not the sheet's: that test asserts a `<main aria-busy>` shell, which a sheet's loading has no reason to draw (the book sheet's isn't listed either). The browser spec's loading swap covers the sheet's.

## Review log

Verify R1 FAIL(3: query budget fixture, unmeasured pages, shard balance) → R2 PASS | Audit R1 PASS | Spec R1 CHANGES (plan gap: the sheet's loading file) → fixed | Schema R1 APPROVE (4 MINOR: cast tiebreak, comment, season 0 history test fixed; index not tracked) | UI R1 PASS | Verify R3 after the review fixes

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 1 (spec, schema, UI in parallel), plus the close-out check
- First-pass AC FAILs: 0
- Plan revisions after approval: 3 (the skeleton's own file; perf.test.ts and shard-times.json; loading-states lists the page only)
