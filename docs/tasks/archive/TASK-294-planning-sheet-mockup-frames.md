---
id: TASK-294
title: 5.58 Filter the planning sheet by genre, tag, length and what you own (1 of 3) — the whole planning sheet drawn, for 5.58 to 5.64
status: Done
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 7b5444fb
---

# TASK-294 — 5.58 Filter the planning sheet by genre, tag, length and what you own (1 of 3) — the whole planning sheet drawn, for 5.58 to 5.64

## Goal

The mockup draws the planning sheet with everything 5.58 to 5.64 add, so seven features read as one screen and not seven bolted on.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.58 Filter the planning sheet by genre, tag, length and what you own (M17; owner intake 2026-12-18). Feature F-65. D-253. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 3** (`workflow.splitPolicy: split`). TASK-295 filters the reads, TASK-296 builds the filter controls and ticks 5.58. The frames also serve 5.59 (TASK-297), 5.60 (TASK-299), 5.61 (TASK-301), 5.62 (TASK-303), 5.63 (TASK-305) and 5.64 (TASK-306).
- **The sheet today,** top to bottom: the lede, the search, *View* (*Recommended · By reason*), the budget line, *Left from Q4* when due, the groups, *Done* and *Done planning*. It is already long at 360px.
- **What joins it:** filters with their counts and *Everything that matches* (5.58); four new groups (5.59); a recipe with filled and open slots, and its editor (5.60); *Draft my quarter* and the draft with *Keep*, *Swap*, *Drop*, *Reshuffle* and *Add these 6* (5.61); the look back card, open and folded (5.62); *Finish this series* (5.63); *Surprise me* (5.64).
- **Decide with the owner at plan time:** what shows on opening and what is one tap away. Proposed, on opening: the folded look back, the budget, the recipe's slots, one row of *Draft my quarter* · *Surprise me* · *Filter*, then the groups; everything else opens in place.
- Draw the states that carry the rules: no recipe yet, a draft that couldn't fill a slot, no book that fits, a quarter with no look back figures, a book of unknown length.
- 5.31 (the search label says what it searches, open) changes the same field: draw its label too.
- `design/mockups.html` is in `largeFiles`: print the screen with `powershell -NoProfile -File scripts/screen.ps1 plan`. `design/*.dc.html`, `design/tokens.css` and `design/STYLE_GUIDE.md` are protected.
- Decisions: D-253, D-40, D-104, D-210, D-220, D-222. Rules: `.claude/rules/ui.md`; `docs/04-design.md` § 10, § 12. Hard rule 6.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves none of its clauses; it draws what TASK-295 to TASK-306 build):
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
- [x] AC-2: `design/mockups.html` draws the opened sheet at the mockup's phone, 834px tablet and desktop widths with the parts above in the agreed order, and one frame for each part opened (the filters, the recipe's editor, the draft, the look back, *Finish this series*, *Surprise me*).
- [x] AC-3: Each state named in the Context is drawn in at least one phone frame.
- [x] AC-4: Every control on a phone frame is at least 44px, nothing is red, no line says *behind*, and the frames use only tokens `src/app/globals.css` defines.
- [x] AC-5: `design/mockups-index.md` row `plan` names each new frame with the task that builds it; no file under `protectedPaths` changes.

## Out of scope

- Any code (TASK-295 to TASK-306).
- The plan rail and the rest of `/books/plan`.

## Files likely touched

- `design/mockups.html`: § `plan`
- `design/mockups-index.md`: its row

## Verification

- Automated: `npm run verify:docs`; `test/e2e/mockup-tablet.spec.ts` in CI.
- Manual: open `design/mockups.html` at phone, tablet and desktop widths → expected: the owner agrees the order on opening.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Decision: the planning sheet's order on opening and what is one tap away, amending D-222 → docs/review/decisions.md § D-254 (approved at plan)
- 5.31: the new frames already draw its label → docs/05-roadmap.md § 5.31 (approved at plan)
- The phone's tab row draws *Top* 43px wide in every other mockup frame; these frames hold it at 44px → not tracked: the mockup's shared markup, and the app's tab row has its own tests

## Plan

_Approved by the owner in advance, 2026-12-18 ("approve plan with recommendations"): each question below takes its recommendation._

**The order on opening** (the question the Context leaves to plan time), drawn for Q1 2027 on 2 Jan, with the plan due and Q4 closed:

1. The look back, folded to one line. Only on the quarter the plan is due for; 5.62's Check has it show first. It comes before the search there; on any other sheet the search stays the first control (D-222).
2. The search, labelled *Title, author, series or universe* (5.31), then *View*, as D-222 places them.
3. The budget line.
4. The recipe: what is filled in one line of text, each open slot a button. *Change recipe* opens the editor in place.
5. One row: *Draft my quarter* · *Surprise me* · *Filter*.
6. *Left from Q4* when due, then the groups (*Catch up* first, then *On deck*, the other three new ones, the rest), then the foot.

One tap away, opening in place: the filters, the recipe's editor, the look back, *Surprise me*. The draft stands in for the groups, and its foot replaces the sheet's. *Finish this series* replaces the sheet's body, with *Back to planning*.

**Steps**

1. `test/mockup-plan-sheet.test.ts`, failing: the frames, their order, the states, the 44px rule, tokens, no red, no *behind*, the index row.
2. A `Task 5.58` CSS block in `design/mockups.html`, tokens only, with one rule holding every phone control at 44px.
3. The frames, after 5.35's and before the notes, each with a `data-part`: the opened sheet at phone, 834px and desktop; each part opened, on a phone; the draft on the desktop and the filters at 834px too, where the width changes them.
4. The states: no recipe yet, a draft that couldn't fill a slot, no book that fits, a quarter with no look back figures, a book of unknown length.
5. Notes: one entry per part, with the task that builds it.
6. `design/mockups-index.md`: row `plan`, and the pinned line ranges that move.
7. Measure every phone control at 390 and 360px, axe, both themes, in a browser.

**Files**: `design/mockups.html`, `design/mockups-index.md`, `test/mockup-plan-sheet.test.ts` (not in *Files likely touched*: no task merges without a test that failed before it), this file; at close-out `docs/review/decisions.md` and `docs/05-roadmap.md` § 5.31 (a note).

**Test strategy**: AC-1 proves nothing here, by its own words. AC-2 to AC-5: `test/mockup-plan-sheet.test.ts`, one `describe` each. AC-4's 44px is also measured in a browser by hand, once.

**Risks**: `design/mockups.html` is shared with TASK-278's branch (another section). Sample figures must agree across the frames, so the test checks the draft's and the series' sums.

**Size**: 6 files, no schema, no app code. No split.

## Review log

Verify R1 FAIL (no test ran: vitest can't find its runner from a lowercase `c:\`; the first push went out on it, and PR #507 was a draft until R2) → R2 PASS; not run again after the later frame fix, the close-out and the rebase (owner, 2026-12-18): the mockup tests only, and CI | Spec R1 CHANGES (a book outside the filters in `surprise-none`, an impossible swap in `draft-slot`, filled slots unnamed, the left-out book missing in `lookback-none`) → R2 APPROVE | Audit R1 PASS (57 of 57 fail on the old mockup; 66 of 70 mutations caught) | Schema, UI reviewers n/a (no app code) | Follow-ups check APPROVE | Drift R1 update first (a conflict in `design/mockups-index.md` with TASK-278's line ranges, #508) → rebased, the ranges recomputed | CI R1 PASS (core projects: the push came while the PR was a draft) → R2 PASS on the rebased head (every project)

Measured by hand in Chromium, 390 and 360px, light and dark: every phone control at least 44 × 44px, none overlapping, no sideways scroll; axe reports nothing inside the sheets (its hits are the mockup's shared nav, links drawn without an href).

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
