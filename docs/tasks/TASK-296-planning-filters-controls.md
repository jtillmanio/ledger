---
id: TASK-296
title: 5.58 Filter the planning sheet by genre, tag, length and what you own (3 of 3) — the filter controls
status: Ready
depends_on: [TASK-294, TASK-295]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-296 — 5.58 Filter the planning sheet by genre, tag, length and what you own (3 of 3) — the filter controls

## Goal

While planning you can pick a genre, a tag, a length or what you own, and the whole sheet narrows to it.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.58 Filter the planning sheet by genre, tag, length and what you own (M17; owner intake 2026-12-18). Feature F-65. D-253. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 3 of 3** (`workflow.splitPolicy: split`). Its merge ticks 5.58.
- **The sheet** is `src/components/PlanSheet.tsx` (a sheet on the phone, the side rail from 1024px), fed by `GET /api/plan/suggestions` and `GET /api/plan/search`. TASK-294 drew it whole: build this part of that frame.
- **The controls:** the Library's chips and `ChipMenu.tsx` are the app's pattern for a filter with choices. The ones in force show in words, each removable, with *Clear*. `Nothing matches` names the filters and offers to clear them.
- **State** lives in the open sheet. Other parts set it: an open recipe slot (TASK-299), and *Surprise me* reads it (TASK-306). Keep it liftable.
- A book placed under a filter keeps its row and Undo, as today, even when a later filter would hide it (ask at plan time if that reads oddly).
- The browser suite is near its ceiling (D-161, 6 min a shard): prove in vitest what vitest can, keep new specs to what needs a browser, and read CI's `e2e-budget` summary.
- Decisions: D-253, D-104, D-222. Rules: `.claude/rules/ui.md`. Design: `design/mockups.html` § `plan` (TASK-294). Hard rule 6.
- *From TASK-295 (5.58, PR #518):* the reads are built. `src/lib/plan-filters.ts` has the five filters, their choices and the length bands, one choice each (D-259). `GET /api/plan/suggestions` and `/search` take `genre`, `tag`, `length`, `own` (*Paper* is `physical`) and `series`; with one in force the suggestions also answer `everything: { books, total }`, rows shaped as the search's, and *N books match* is `suggestions.length + everything.total`. `&after=<last book shown>` answers the next 20 alone. `next=` takes the filters too. A book a placement releases may belong above the page shown: `next=` or a fresh read has it.
- *From TASK-295 (5.58, PR #518):* `GET /api/plan/filters` answers every choice's count, read when the panel opens and when a filter changes; `&tags=` looks past the 30 tags listed. A genre or tag that would leave none isn't listed, so a genre in force that is missing is 0. A tag in force can also be missing because it isn't among the 30: its count is `total`. The counts take in Unlisted books (D-259; the seed has 3,180 beside 1,077 To read), so the drawn line *148 To read books: 8 have no word count* says *books*, from `length`'s four figures added up and `length.unknown` (`total` is the same sum only with no length chosen).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the browser half):
(proposed; the owner agrees it by merging or edits it first)
`npm test`, with To read books A (`Fantasy.Epic Fantasy`, 60k words, owned
on paper, standalone), B (`Horror`, 200k, book 1 of a series) and C
(`Fantasy`, 200k, tag *heist*): *Genre: Fantasy* leaves A and C in the
suggestions and the matches; adding *Short* leaves A; *Tag: heist* leaves
C; *Own it: Paper* leaves A; *In a series* leaves B, and not its unread
book 2. Each choice's count equals the books it leaves. A book of unknown
length is in no length. In the browser (0.11) at 390 and 1280px: choosing
a genre with nothing typed lists *Everything that matches*, clearing it
brings the groups back, placing a filtered book writes one `reading_plan`
row with Undo; axe passes.
- [ ] AC-2: Given *Genre: Horror* and *Short*, the sheet says both in words, each can be removed on its own, and *Clear* brings back the sheet as it opened.
- [ ] AC-3: Given a filter and typed text, *Matches* holds only books meeting both.
- [ ] AC-4: Given filters that leave nothing, the sheet says so, names them and offers *Clear*.
- [ ] AC-5: Given a filter changed twice quickly, the last choice's answer is what shows.
- [ ] AC-6: The filters: the UX floor (`docs/04-design.md` § 10) is met: menus that work by keyboard and say their state, 44px on the phone, the number of matches announced politely, focus kept on the control; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- The other planning entries' controls (TASK-297 to TASK-306).
- Keeping a filter after the sheet closes.

## Files likely touched

- `src/components/PlanSheet.tsx`, and a new component for the filters
- `src/app/globals.css`: styles, tokens only
- `test/plan-view.test.tsx` or a new component test
- `test/e2e/plan-sheet.spec.ts`

## Verification

- Automated: a component test (states, *Clear*, the late answer), one flow in `test/e2e/plan-sheet.spec.ts` at w390-light and w1280-light with axe.
- Manual: in `npm run dev`, *Plan this quarter…* → *Genre: Horror* → expected: only Horror everywhere on the sheet; place one, Undo.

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
