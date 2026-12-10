---
id: TASK-197
title: 8.7 Watch dashboard (3 of 3) — Position: the franchise → seasons telescope card
status: Ready
depends_on: [TASK-196, TASK-193]
size: M
model: opus
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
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

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser: the franchise rail renders 7 of 14 for a seeded Star Wars franchise. TASK-195 and TASK-196 prove the rest; this part's merge ticks 8.7):
test that a show with season 1 watched and season 2 watching appears
once in Now and not in Up next; that a show with every season watched appears in
neither; that the genre filter narrows the queue without changing its order; and
that the franchise rail renders 7 of 14 for a seeded Star Wars franchise.
A show untouched for 29 days renders under *Paused* in grey, and one touched
yesterday does not. The feel-pass screenshots.
- [ ] AC-2: Given the seeded 14-title franchise with 7 watched, the coarse rail reads *7 of 14* and marks the current show, and the card's stripe is the franchise's hue.
- [ ] AC-3: Given a show in no franchise, the card draws one rail of its seasons and no franchise heading.
- [ ] AC-4: `SeasonRowsSkeleton` at 360px is within 2px of the drawn season rows' height.
- [ ] AC-5: The Position card meets the UX floor (`docs/04-design.md` § 10. The UX floor): its counts and names are text a screen reader reads, not colour alone, contrast in light and dark, reduced motion respected, screenshots at each `ui.viewports` width.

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
