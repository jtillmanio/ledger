---
id: TASK-306
title: 5.64 Surprise me
status: Ready
depends_on: [TASK-294, TASK-296, TASK-300]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-306 — 5.64 Surprise me

## Goal

When you can't choose, one tap picks a book that fits, and says why.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.64 Surprise me (M17; owner intake 2026-12-18). Feature F-65. D-253. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The sheet** is `src/components/PlanSheet.tsx` (a sheet on the phone, the side rail from 1024px), fed by `GET /api/plan/suggestions` and `GET /api/plan/search`. TASK-294 drew it whole: build this part of that frame.
- **The pool** is TASK-300's (the suggestions and *Everything that matches*, under the filters in force and the room left), less the books already shown in this sitting, which the sheet sends. The server draws, with a seed the tests pin. Every fitting book is as likely as another.
- **Why it fits** is put together from facts the row already has: its length against the room, owned on paper, a genre not read this year, its own suggestion reason when it has one. At most three.
- **Nothing fits:** the answer names what to loosen, the filters first, then the room.
- Worked out on request, never stored (hard rule 2).
- The browser suite is near its ceiling (D-161, 6 min a shard): prove in vitest what vitest can, keep new specs to what needs a browser, and read CI's `e2e-budget` summary.
- Decisions: D-253, D-104, D-206, D-222. Rules: `.claude/rules/ui.md`. Design: `design/mockups.html` § `plan` (TASK-294). Hard rules 2 and 6.
- *From TASK-296 (5.58, PR #519):* the filters in force are `filters` in `PlanBody`; read them as words with `planFilterWords(filters, genreName)` and `planFilterSentence(words)`, and as a query with `planFilterQuery(filters)` (`&genre=…&tag=…`, or "" with none), all in `src/lib/plan-filters.ts`. *Nothing fits* can name the filters with the same sentence the sheet's *Nothing matches* uses. *Everything that matches* is paged 20 at a time with `&after=<last id>`, so a pool read is the suggestions plus those pages, not one answer. A book placed under a filter that a later change would hide sits in *Placed just now* (D-262): it is still in the sitting, so don't draw it again.
- *From TASK-301 (5.61, PR #532):* the row of controls is `PlanFilters`, whose `lead` prop puts *Draft my quarter* before *Filter*: *Surprise me* goes there too. The Filter button is found by `.pf-open`, no longer as the row's first button. An open draft stands in for the groups (`drafting` in `PlanBody`), so decide what *Surprise me* does while one is open; `draft.changed()` redraws it after a write. The sheet has one spoken line, `.ps-said`: say the pick through it, not a second live region.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: with three fitting books and one too long for the room, three
draws in one sitting answer the three, each once, and never the long one;
a book held by an unread earlier one is never drawn; with a filter that
leaves none the answer is empty and names the filter; drawing writes
nothing. In the browser (0.11) at 390px: *Surprise me*, *Another*, *Put in
Q1*, Undo, by keyboard, with the pick announced; axe passes.
- [ ] AC-2: Given every fitting book shown once, *Another* starts over and says so.
- [ ] AC-3: Given an Unlisted book drawn and placed, it moves to To read in that quarter, and Undo puts both back.
- [ ] AC-4: Given a book of unknown length, it is never drawn.
- [ ] AC-5: Given *Put in* refused because the book was planned elsewhere, the sheet says so and offers *Another*.
- [ ] AC-6: The pick: the UX floor (`docs/04-design.md` § 10) is met: its title a heading, the pick announced once, focus staying on *Another*, 44px on the phone, no motion that reduced motion would have to remove; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- *Surprise me* outside the planning sheet.
- Weighting by taste or mood (L-14).

## Files likely touched

- `src/lib/plan-draft.ts`: the draw, beside the draft's pool
- `src/app/api/plan/draft/route.ts`, or a route beside it
- `src/components/` (new): the pick
- `src/components/PlanSheet.tsx`: its way in
- `test/plan-draft.test.ts`, a component test, `test/e2e/plan-sheet.spec.ts`

## Verification

- Automated: `test/plan-draft.test.ts` (the draws, no repeats, none fits), a component test, one flow at w390-light in `test/e2e/plan-sheet.spec.ts` with axe.
- Manual: in `npm run dev`, *Surprise me* a few times → expected: a different book each time, each one a book you could read next.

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
