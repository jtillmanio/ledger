---
id: TASK-226
title: 5.38c Recommended, or by reason (2 of 2) — the switch, the ranked list and the frames
status: Ready
depends_on: [TASK-225, TASK-223]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-226 — 5.38c Recommended, or by reason (2 of 2) — the switch, the ranked list and the frames

## Goal

The planning sheet opens with a switch, *Recommended · By reason*. *Recommended* shows one ranked list, each book with its reason; *By reason* shows today's headings. The sheet remembers which you picked.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.38c Recommended, or by reason: the planning sheet's two views (M17). D-220. Feature F-65. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Split, 2 of 2.** TASK-225 built `reading_plan.added_at`, `reading_settings.plan_view` (through `PATCH /api/settings`) and the ranked order the suggestions answer. This part is the screens. **Its merge ticks 5.38c.**
- **The switch:** a labelled group of two at the top of the sheet, under the lede and above the search (5.23/2.10c's *Title or author* field stays the first control the plan decides; proposed: the search first, then the switch). Copy the radio-group pattern of `src/components/ParkedReviewSetting.tsx` or `src/components/FollowOptions.tsx`: arrow keys move the choice, each option ≥ 44px on a phone. Choosing writes `plan_view` through `PATCH /api/settings`; a failed write puts the choice back and says so, in the neutral error style (never red, ui.md).
- ***Recommended*:** one section headed *Recommended* holding the ranked rows in TASK-225's order, each row as today's suggestion rows (`rowOf` in `src/components/PlanSheet.tsx`: title, words, place line, reason line, *Put in*, *Not now*), five then *More* (`GROUP_SHOWS`). Below it, *Coming out in this period*, *Recently added*, *Fits the room left* and *A change of genre* as today's headings. ***By reason*:** today's sheet, unchanged, with 5.34's *On deck* first on the reminder's quarter (`groupOrder`). *Left from Q4* (5.35) stays first in both.
- Design: `design/mockups.html` § `plan` draws both views at phone, 834px and desktop (the 2.10b sheet frames, plus the switch), **before** the code; `design/mockups-index.md` row `plan` notes it (task 5.38c, D-220). Screen inventory: `design/mockups-index.md`.
- UX floor: `docs/04-design.md` § 10. The UX floor. Interface rules: `.claude/rules/ui.md`.
- Decisions: D-220, D-104, D-210, D-189. Hard rule 6.
- *From TASK-225 (5.38c, PR #449):* what the sheet reads. `GET /api/plan/suggestions?target=…` answers
  `{ suggestions, recommended, view }`: `suggestions` is today's by-reason list, unchanged; `recommended` is the
  ranked list, already in order, each row a `PlanSuggestion` whose `reason`, `detail` and `rank` are its ranked
  source's (`rank` 1… over the whole list; only `next_in_series`, `next_on_shelf`, `from_author`,
  `from_read_author` and `on_deck` occur); `view` is `reading_settings.plan_view`, `recommended` or `by_reason`.
  The sheet needs no second call to switch views, and sorts nothing. Choosing writes `PATCH /api/settings`
  `{ planView }` (400 for any other value). `planSuggestionViews` (`src/db/queries.ts`) is the server-side reader.
- *From TASK-225 (5.38c, PR #449), open question for the plan:* D-220 left "in *By reason*, an On deck book stays
  under *On deck* (proposed)" to the plan gates. *By reason* is unchanged by TASK-225 (its AC-5), so a book that is
  both next in a followed series and On deck still lists under *Next in a series* there (group 1 wins, 2.10b),
  while *Recommended* lists it once with the On deck reason when that was the later touch. Keep it, or move such a
  book under *On deck* in *By reason* (a change to `plan_suggestions`' pick, and to the by-reason suites)?

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim. This part proves the browser half. TASK-225 proves the `npm test` half): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with series S followed `reading` and last read 2026-10-01,
unfollowed author A last read 2026-06-01 (X at 3), and To read book D put
On deck on 2026-11-01, *Recommended* lists D, then S's next book, then A's
book, each once with its reason, and *Coming out* stays its own heading
below; *By reason* lists them under today's headings; a book placed On deck
gets `added_at`, and a loaded On deck row has none; the view chosen is kept
in `reading_settings` and the sheet opens on it after a reload. In the
browser (0.11) at 390 and 1280px: the switch is a labelled group of two
that works by keyboard, nothing resolves to `--danger`, axe passes.
- [ ] AC-2: Given AC-1's fixture with `plan_view` `recommended`, the sheet at 390px shows a *Recommended* section whose rows are D, S's next book and A's book in that order, each with its reason line, and a *Coming out in this period* heading below it when a release falls in the target.
- [ ] AC-3: Choosing *By reason* by keyboard (focus the group, arrow key) shows today's headings with D under *On deck*, S's book under *Next in a series you're reading* and A's under *From authors you've read*; after a reload the sheet opens on *By reason*.
- [ ] AC-4: On the reminder's quarter, *By reason* still puts *On deck* first, and *Left from Q4* comes first in both views when a quarter has just closed.
- [ ] AC-5: `design/mockups.html` § `plan` draws the switch and both views at phone, 834px and desktop; `design/mockups-index.md` row `plan` notes it (task 5.38c, D-220).
- [ ] AC-6: The switch and the *Recommended* section meet the UX floor (`docs/04-design.md` § 10): the switch is a real radio group with a visible label and each option ≥ 44px on a phone; *Recommended* is an `h3` like the other headings; every *Put in* button is named for its book; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- The ranked order, `added_at` and the setting's storage (TASK-225).
- A switch anywhere but the planning sheet; any dashboard, Status or Library change.
- Ranking from reading history and mood (L-14).

## Files likely touched

- `src/components/PlanSheet.tsx`: the switch, the *Recommended* section, the view's write
- `src/app/globals.css`: the switch's styles, if the radio pattern's classes don't fit (tokens only, hard rule 6)
- `design/mockups.html`, `design/mockups-index.md`: both views in the `plan` sheet's frames
- `test/e2e/plan-sheet.spec.ts`: AC-1's browser half, AC-2 to AC-4, AC-6
- `test/plan-page.test.tsx` or a component test: the switch's write and its failure

## Verification

- Automated: `test/e2e/plan-sheet.spec.ts` at w390-light and w1280-light (`@at-w1280-light` for the side rail), plus its `@floor` tests for axe and contrast; the component test.
- Manual: in `npm run dev` → *Plan this quarter…* opens on *Recommended* with the book you last put On deck near the top; switch to *By reason* → today's headings; close and reopen → still *By reason*.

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
