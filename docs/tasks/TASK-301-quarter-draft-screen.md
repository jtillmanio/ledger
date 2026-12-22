---
id: TASK-301
title: 5.61 Draft my quarter (2 of 2) — the draft on the sheet
status: Ready
depends_on: [TASK-299, TASK-300]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-301 — 5.61 Draft my quarter (2 of 2) — the draft on the sheet

## Goal

One tap drafts your quarter; you keep, swap and reshuffle until you like it, then add it all.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.61 Draft my quarter (M17; owner intake 2026-12-18). Feature F-65. D-253. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 2** (`workflow.splitPolicy: split`). Its merge ticks 5.61.
- **The sheet** is `src/components/PlanSheet.tsx` (a sheet on the phone, the side rail from 1024px), fed by `GET /api/plan/suggestions` and `GET /api/plan/search`. TASK-294 drew it whole: build this part of that frame.
- **The draft stands in for the groups** while it is open, with the total against the budget, the slots it fills, and each pick's *Keep*, *Swap* and *Drop*. *Add these 6* is the one primary button. Closing the sheet or *Not now* drops the draft; ask at plan time whether closing with books kept should ask first (proposed no: nothing was saved).
- **After accepting,** the sheet says what was added with one Undo, and the rail behind it follows (`figures`).
- Offered for an open quarter with room; with none, it says so and offers 2.7's *Accept as a stretch year* as the budget line does today.
- The browser suite is near its ceiling (D-161, 6 min a shard): prove in vitest what vitest can, keep new specs to what needs a browser, and read CI's `e2e-budget` summary.
- Decisions: D-253, D-144, D-204, D-210, D-222. Rules: `.claude/rules/ui.md`. Design: `design/mockups.html` § `plan` (TASK-294). Hard rule 6.
- *From TASK-300 (5.61, PR #529):* the route is `/api/plan/draft` (D-267). GET `?period=&seed=&keep=&drop=` and the sheet's filters answers a draft. A swap sends `draft=` (every book in the draft, in order) and `swap=` (one of them) in place of `keep=`, with the same `period`, `seed`, `drop` and filters; `keep=` with them is a 400, so the screen remembers what was kept. POST `{ period, books: [{ id, reread }] }` accepts and answers `{ ok, undo }`; DELETE `{ undo }` takes it back. A closed quarter, or a book changed since, is a 409.
- *From TASK-300 (5.61, PR #529):* two seeds can give the same draft, so for AC-2 *Reshuffle* should try further seeds until a pick changes, with a limit.
- *From TASK-300 (5.61, PR #529):* the screen has to say three things: `after` on a pick names the earlier books it follows, so dropping one of those drops it too; `takenOut` lists what a swap took out with the pick; `unkept` lists kept books let go, and why.
- *From TASK-300 (5.61, PR #529), known gap:* a slot can stay open though a book fits it, when book 2 of a series is On deck and fits only a later slot, and book 3 took an earlier one. It is rare, and the slot is reported open; AC-4's line shouldn't claim that no book fits in that case.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the browser half):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: with 500k of room and a recipe of one long and two short, the
draft fills those slots first, totals at most 500k, holds no book twice,
none already planned, Read (but a reread slot's), DNF or Parked, and no
book whose series has an earlier unread one outside the draft. The same
seed gives the same draft; another seed with two books kept returns both.
*Swap* answers a book not in the draft that fits the room. With too few
books the slot stays open and the draft says so. Drafting writes nothing;
accepting six writes six plan rows at the quarter's end in the draft's
order, promoting an Unlisted one, and one Undo restores the quarter and
the status. A closed quarter is a 409. In the browser (0.11) at 390 and
1280px: draft, keep two, reshuffle, swap one, accept, Undo; the changes
are announced; axe passes.
- [ ] AC-2: Given two kept picks, *Reshuffle* leaves them where they are and changes at least one other when another fits.
- [ ] AC-3: Given *Swap* with nothing else that fits, the pick stays and its row says so.
- [ ] AC-4: Given a draft that left a slot open, the slot says why in a line (*No short book fits the 40k left*).
- [ ] AC-5: Given the 409 of a book planned elsewhere, the sheet names it and offers a new draft, keeping what was kept.
- [ ] AC-6: The draft: the UX floor (`docs/04-design.md` § 10) is met: each control named for its book, 44px on the phone, what changed announced once, focus kept on the row's place after *Swap* and *Drop*, reduced motion respected; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- Dragging picks into an order: the quarter's own list does that.
- Keeping a draft between visits.

## Files likely touched

- `src/components/` (new): the draft
- `src/components/PlanSheet.tsx`: its way in, and the groups giving way
- `src/app/globals.css`: styles, tokens only
- a new component test, `test/e2e/plan-sheet.spec.ts`

## Verification

- Automated: a component test (keep, swap, drop, reshuffle, the 409), one flow in `test/e2e/plan-sheet.spec.ts` at w390-light and w1280-light with axe.
- Manual: in `npm run dev`, *Draft my quarter* → keep two → *Reshuffle* → *Add these …* → expected: the rail shows them; Undo empties them again.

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
