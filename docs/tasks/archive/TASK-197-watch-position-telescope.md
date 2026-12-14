---
id: TASK-197
title: 8.7 Watch dashboard (3 of 3) — Position: the franchise → seasons telescope card
status: Done
depends_on: [TASK-196, TASK-193]
size: M
model: opus
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: ed33fc7b
---

# TASK-197 — 8.7 Watch dashboard (3 of 3) — Position: the franchise → seasons telescope card

## Goal

The watch dashboard shows where the show you're watching sits: its franchise's titles in release order above its seasons, or its seasons alone when it's in no franchise.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.7 Watch dashboard (M24). Feature F-53. Its **Check:** is AC-1, verbatim.
- **Split, 3 of 3**; its merge ticks 8.7.
- **The card** (D-179, frames B1–B6, `design/MR-B1-Watch-dashboard-1.dc.html`): the coarse rail is the franchise's titles in release order, headed **FRANCHISE · release order**, marked by the franchise's hue as the card's 3px stripe and a swatch (TASK-182's `hue`); the fine rail is the show's seasons; the unit badge reads *seasons*. Two levels, so the component drops a rail and keeps the bracket: the horizontal 2-rail geometry of comics' no-block fallback (`docs/04-design.md` § 5. The telescope, § 5.1 Which variant to draw). A show in no franchise draws the 1-rail variant (STYLE_GUIDE § 2.7). No episode rail.
- **The telescope is not built yet** (roadmap 2.5 and 2.5b are open; nothing in `src/components/` draws one). This card may be the first. **Ask at plan time** whether it builds the shared component to `design/Telescope Spec.dc.html` for 2.5 to reuse, or draws only what the card needs.
- **The skeleton:** 1.8d's `SeasonRowsSkeleton` (`src/components/Skeleton.tsx`) was measured against a fixture of the mockup's markup; re-measure it against the season rows drawn here, within 2px at 360px (from TASK-027).
- Decisions: D-31, D-179. Design: `design/Telescope Spec.dc.html`; `docs/04-design.md` § 5. The telescope; B1–B6.
- *From TASK-195 (8.7, PR #426):* the Check's franchise is `seedStarWars(sql, day)` in `test/watch-fixtures.ts`: 14 titles in release order, 7 watched (six films, and The Mandalorian caught up), and Andor (`STAR_WARS.andor`) with season 1 watched and season 2 started three days before `day`, so it is in Now. `test/watch-dashboard.test.ts` proves it reads 7 of 14 in `franchise_progress`. Wire it into the browser seed (`test/e2e/global-setup.ts`) here. Adding it changes the watch first-run state the existing watch specs expect, so they need a look too. The Position read (the Now show's franchise and its titles in release order) is this task's: TASK-195 left it out.
- *From TASK-196 (8.7, PR #457):* *Where to watch* on the Now hero (frame B1) is not drawn: it needs the hero title's provider snapshot (`title_providers`, TASK-204, read with its `title_provider_checks` date), one more read on `/watch`, which TASK-196 left out. Add it here with the Position read, and raise `test/query-budget.test.ts`'s `/watch` entry (5 queries, 1 wave today) to match. The dashboard is `src/app/watch/page.tsx` (one `Promise.all` wave), the hero `src/components/WatchNow.tsx`; the Position card goes between `.dash-main`'s Now and Up next.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser: the franchise rail renders 7 of 14 for a seeded Star Wars franchise. TASK-195 and TASK-196 prove the rest; this part's merge ticks 8.7):
test that a show with season 1 watched and season 2 watching appears
once in Now and not in Up next; that a show with every season watched appears in
neither; that the genre filter narrows the queue without changing its order; and
that the franchise rail renders 7 of 14 for a seeded Star Wars franchise.
A show untouched for 29 days renders under *Paused* in grey, and one touched
yesterday does not. The feel-pass screenshots.
- [x] AC-2: Given the seeded 14-title franchise with 7 watched, the coarse rail reads *7 of 14* and marks the current show, and the card's stripe is the franchise's hue.
- [x] AC-3: Given a show in no franchise, the card draws one rail of its seasons and no franchise heading.
- [x] AC-4: `SeasonRowsSkeleton` at 360px is within 2px of the drawn season rows' height.
- [x] AC-5: The Position card meets the UX floor (`docs/04-design.md` § 10. The UX floor): its counts and names are text a screen reader reads, not colour alone, contrast in light and dark, reduced motion respected, screenshots at each `ui.viewports` width.

## Out of scope

- The comics telescope (2.5, 2.5b) beyond what this card needs.
- An episode rail (data model 2.5c).

## Files likely touched

- `src/components/WatchPosition.tsx` (new; or a shared `Telescope.tsx`, as the plan says) — the card
- `src/app/watch/page.tsx` — the slot
- `src/db/queries.ts` — the franchise and seasons for the card
- `src/components/Skeleton.tsx` — the re-measure
- `test/e2e/watch-dashboard.spec.ts` — the rail and the 1-rail variant

## Verification

- Automated: `test/e2e/watch-dashboard.spec.ts` (*7 of 14*, the 1-rail variant, the skeleton measure).
- Manual: `npm run dev` at 360px and 1280px → expected: the card as B1 (one rail) and B2 (two rails).

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- *Where to watch* on the Now hero (frame B1: *Where to watch: Disney+ · as of 3 Nov*, a grey link), TASK-196's note:
  one more read on `/watch` (`title_providers` with its `title_provider_checks` date) and the query budget's `/watch`
  entry raised by one. It belongs with TASK-205, which builds the snapshot's reads and its stale, empty and pending
  states. (approved at plan) → docs/tasks/TASK-205-where-to-watch-screen.md § Context
- `src/components/telescope/layout.ts` already exists in roadmap 2.5's shape (allocate, overflow, layoutRail,
  fitLabel, isStub, with § 5.3's numbers in `test/telescope-layout.test.ts`); 2.5 adds `niceStep` to it, and 2.5b
  settles how a comics cell under 24px meets the floor while being a link → docs/05-roadmap.md § 2.5
- Candidate decision: a telescope cell under 24px is not a link; each rail is a named list and the ladder carries the
  link (differs from `docs/04-design.md` § 5's "Cells are links") → docs/OWNER-CHECKLIST.md § Approvals from follow-ups
- `watchPosition` builds the card's data for every show Now holds, though the page draws the first (schema-reviewer's
  minor) → not tracked: Now holds a handful of shows for one user; the extra rows cost nothing measurable
- B1's design caption *A show in no franchise draws one rail: its seasons.* → not tracked: an annotation on the frame,
  not copy the card shows
- A film as the Now hero gets no Position card → not tracked: no frame draws one, and a film has no seasons rail
- `test/e2e/skeletons.spec.ts`'s run-rows and plan-rail tests fail together on a cold local `next dev` (a hydration
  redraw over the staged markup) and pass alone → not tracked: local dev server only; CI runs against a build and is
  green

## Plan

Approved by the owner with the recommendations below (2026-12-14, "approve plan with recommendations").

**Steps**

1. `src/components/telescope/layout.ts` (new): the pure geometry of design §5, `allocate(counts, W, gap, min)` and
   `overflow()` (head ± 2 kept, at most two stubs), plus the label-fit rule (STYLE_GUIDE §2.4). The shared part 2.5
   reuses; this card draws only what it needs (no scrub, no ticks, no head pill: B2 draws none of them).
   *Open question at plan time, answered: build the shared geometry, draw only the card.*
2. `watchPosition(day)` in `src/db/watch-queries.ts`: one statement. For each show Now holds (Now's own filter), its
   seasons (number, status) and its franchise: id, name, hue, `franchise_progress`'s total and watched, and its live
   titles in release order (a film 1 unit, a show its seasons; watched as `franchise_progress` counts it; a show's
   watched share of seasons). A show in two franchises takes the nested one (it has a `parent_id`), then by id.
3. `src/components/WatchPosition.tsx` (new, client): *Where you are* (B1, B2). Franchise: the 3px stripe and swatch in
   `franchiseHue`, *Franchise · release order*, the unit badge *seasons*, the FRAN rail (the show is the head cell,
   its watched share filled), the bracket to the SHOW rail of its seasons (watched filled, the season under way the
   head), then the ladder (*Star Wars · 7 of 14 watched*, *Andor · season 2 of 2*, the name a link to its sheet). No
   franchise: the 1-rail variant, kick *{show} · seasons*, the ladder's FRAN row *In no franchise*. The rail's width is
   measured (ResizeObserver) and laid out by `allocate()`; before that, flex draws the same widths (basis `--tele-min`,
   grow the count), so nothing moves. Floored cells carry the dot; overflow folds into stubs.
4. `src/app/watch/page.tsx`: the read joins the one wave; the card follows Up next in `.dash-main` (B1/B2 and the five
   slots' order: now → next → position; TASK-196's note said between Now and Up next, the frames win). It draws the
   first show in Now; with no show in Now there is no card.
5. AC-4: the dashboard's season rows are Paused's (a show at its season). Move them into
   `src/components/WatchPaused.tsx`, reshape `SeasonRowsSkeleton` to them, and measure it against the component in
   `test/e2e/skeletons.spec.ts`; delete `test/e2e/fixtures/season-rows.html`.
6. Styles in `src/app/globals.css` under `.watch-pos` (the old `.tele`/`.ladder` classes are the comics mockup's).

**Recommendations taken (deviations from the task text)**

- Rail cells are not links: 14–18px cells fail the UX floor (nothing interactive under 24px) and axe's target-size.
  Each rail is an `<ol>` a screen reader reads (*A New Hope, watched*), the ladder names both, the show links.
- The Star Wars seed goes in the Position test itself, not `test/e2e/global-setup.ts` (TASK-195's note): the browser
  suite is one serial worker, and a global seed breaks the first-run tests (watch-add, watch-dashboard) and Up next's
  order in the other watch specs.
- *Where to watch* on the hero (TASK-196's note) moves to TASK-205, which builds the snapshot's reads and states.
- Size: about 12 files, most of them tests; kept whole, as it is already the third part of a split.

**Files**

- `src/components/telescope/layout.ts` (new) — the geometry
- `src/components/WatchPosition.tsx` (new) — the card
- `src/components/WatchPaused.tsx` (new, not in the likely list) — Paused's rows, for the skeleton's measure
- `src/db/watch-queries.ts` — `watchPosition` (the task listed `queries.ts`; watch's reads live here)
- `src/app/watch/page.tsx` — the slot
- `src/app/globals.css` — the card (not in the likely list)
- `src/components/Skeleton.tsx` — the re-measure
- `test/telescope-layout.test.ts` (new), `test/watch-dashboard.test.ts`, `test/query-budget.test.ts` (`/watch` 6, 1 wave)
- `test/e2e/watch-dashboard.spec.ts`, `test/e2e/skeletons.spec.ts`, `test/e2e/fixtures/season-rows.html` (deleted)
- `test/watch-fixtures.ts` — its header's note on the browser seed

**Test strategy**

- AC-1, AC-2: `watch-dashboard.spec.ts` › *Position: the franchise rail renders 7 of 14 for a seeded Star Wars franchise,
  marks Andor, and carries the franchise's hue*; the read in `watch-dashboard.test.ts` › *Position: the franchise →
  seasons telescope's read*.
- AC-3: `watch-dashboard.spec.ts` › *Position: a show in no franchise draws one rail of its seasons and no franchise
  heading*; the read's null franchise.
- AC-4: `skeletons.spec.ts` › *the season rows skeleton is Paused's rows' size, row for row*.
- AC-5: the Position franchise test in `watch-dashboard.spec.ts` (axe, contrast light and dark, no motion in either
  preference, screenshots at every `ui.viewports` width; the 1-rail card in the dashboard's floor test); `allocate()` in `telescope-layout.test.ts` (§5.3's numbers).

**Risks**

- The browser suite's budget (D-161) is over on main; new browser tests are kept to two plus the reworked floor.
  If `e2e-budget` fails, the `e2e-growth` label is the owner's call.

**Revision 1 (close-out).** `layout.ts` takes roadmap 2.5's API, so 2.5 extends it rather than rewriting it:
`allocate(counts, W, gap, min)` returns `{i, x, w, floored}`, `overflow(counts, head, W, gap, min)` returns cells and
`{stub, side, from, to, count, sum, x, w}` stubs, `fitLabel` returns `""` when nothing fits, plus `isStub` and
`layoutRail` (one or the other by § 5.1). The 1-rail card also keeps the ladder's counts on one line at 360px and hides
the *seasons* unit badge from screen readers (the kick already says it).

## Review log

- Verify R1 FAIL(1) (control-states: literal radii) → R2 PASS → R3 PASS (after revision 1)
- Audit R1 PASS (advisories taken: the motion assertion; the plan's test names)
- Spec R1 CHANGES (the follow-up's destination) → fixed | Schema R1 APPROVE (minor: a drift test, added)
- UI R1 NOT RUN (no show in Now on the dev data) → R2 PASS, the 1-rail card at every width, light and dark; the
  2-rail card is proved by the browser suite's screenshots; the dev data restored as found
- CI R1 PASS (564f8f37) → R2 PASS (72290659) → R3 FAIL(1) (94f39ef5: watch-views' Favourites add, a spec this PR doesn't touch, on code R2 passed) → re-run PASS

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 1 (spec, schema, audit), 2 (UI)
- First-pass AC FAILs: 0
- Plan revisions after approval: 1
