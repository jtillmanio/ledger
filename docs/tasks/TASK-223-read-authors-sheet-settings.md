---
id: TASK-223
title: 5.38 Suggestions from authors you've read lately (2 of 2) — the group in the sheet, Settings' field and the frames
status: In progress
depends_on: [TASK-219]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: ff29f576
---

# TASK-223 — 5.38 Suggestions from authors you've read lately (2 of 2) — the group in the sheet, Settings' field and the frames

## Goal

The planning sheet shows *From authors you've read* with each book's reason line, and Settings lets you choose how many years back an author counts. The sheet's empty state names authors you've read among where suggestions come from.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.38 Suggestions from authors you've read lately (M17). D-220. Feature F-65. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Split, 2 of 2.** TASK-219 built the column `reading_settings.suggest_author_years`, its `PATCH /api/settings` key, the `from_read_author` group in `plan_suggestions`, and the one `GROUP_NAMES` line the types need. This part is the screens. **Its merge ticks 5.38.**
- **The sheet** (`src/components/PlanSheet.tsx`): the group renders as every group does (`section.ps-group[data-reason]`, an `h3` heading, rows with *Put in Q2* and *Not now*), so no new component. The empty-state line (*Suggestions come from what you follow as Reading, On deck, releases and your to-read list.*) gains *authors you’ve read*. 5.34's reminder still puts *On deck* first (`groupOrder`).
- **Settings' field:** *Suggest authors read in the past N years*, a number field in the plan settings beside *Open the next quarter: N weeks before* (`src/components/PlanOpensSetting.tsx`, `src/app/settings/page.tsx`), saving through `PATCH /api/settings` with the key and range TASK-219 chose; its error shows as the plan setting's does. The field copies `PlanOpensSetting`.
- Design: `design/mockups.html` § `plan` (the planning sheet's 2.10b frames at phone, 834px and desktop) gains the group with a reason line, after *From authors you're reading*; § `settings` gains the field. `design/mockups-index.md` rows `plan` and `settings` note it (task 5.38, D-220). Screen inventory: `design/mockups-index.md`.
- UX floor: `docs/04-design.md` § 10. The UX floor. Interface rules: `.claude/rules/ui.md`.
- Decisions: D-220, D-104, D-210. Hard rule 6.
- *From TASK-219 (5.38, PR #443):* the range is 1–20 (`SUGGEST_AUTHOR_YEARS_BOUNDS` and `DEFAULT_SUGGEST_AUTHOR_YEARS` = 3 in `src/lib/settings.ts`; the column's CHECK matches). `readingSettings()` and the `PATCH /api/settings` answer carry `suggestAuthorYears`, so the Settings page can pass it to the field as `PlanOpensSetting` takes `planOpensWeeks`. A value out of range answers 400 `suggestAuthorYears is a whole number from 1 to 20`. `GROUP_NAMES.from_read_author` already reads *From authors you’ve read*. The detail line is *You've read N by <author> · last in <year>*, with a straight apostrophe as the other details have.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim. This part proves the browser half. TASK-219 proves the `npm test` half): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with X at 3 and today 2026-12-08, unfollowed author A with a
read finished 2025-03-01 (book 1 of series S) and books 2 and 3 of S To
read is listed under *From authors you've read* with book 2, not book 3,
and the reason *You've read 1 by A · last in 2025*; author B, last read
2022-06-01, is not listed, and is once X is 5; author W followed `reading`
is under *From authors you're reading* only; an Unlisted book of A is
tagged; a Parked book is never listed; A's book On deck stays under *On
deck*; no book is listed twice. In the browser (0.11) at 390px the group's
heading and reason line show, Settings saves X, axe passes.
- [ ] AC-2: Given an unfollowed author read last year with one To read book, the planning sheet at 390px shows a section whose heading reads *From authors you’ve read*, after *From authors you’re reading* when both have rows, and the book's row shows the reason *You've read 1 by <author> · last in <year>* and a *Put in Q…* button that places it.
- [ ] AC-3: In Settings, setting *Suggest authors read in the past N years* to 5 and leaving the field saves it: a reload shows 5, and an author last read four years ago now appears in the sheet's group. A value outside the range shows the field's error and saves nothing.
- [ ] AC-4: With nothing to suggest, the sheet's empty state reads *Suggestions come from what you follow as Reading, authors you’ve read, On deck, releases and your to-read list.*
- [ ] AC-5: `design/mockups.html` § `plan` draws the group with a reason line in the 2.10b sheet frames at phone, 834px and desktop, and § `settings` draws the field; `design/mockups-index.md` rows `plan` and `settings` note it (task 5.38, D-220).
- [ ] AC-6: The sheet's new group and the Settings field meet the UX floor (`docs/04-design.md` § 10): the group's heading is an `h3` like the others; each row's *Put in* button is a real button named for its book, ≥ 44px on a phone; the field has a visible label; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- Which authors and books the group lists, and its order (TASK-219).
- The *Recommended* view (5.38c, TASK-225, TASK-226) and the backfill (5.38b, TASK-224).
- Any dashboard change.

## Files likely touched

- `src/components/PlanSheet.tsx`: the empty-state line
- `src/components/` (a new setting field copying `PlanOpensSetting.tsx`) and `src/app/settings/page.tsx`: Settings' field
- `design/mockups.html`, `design/mockups-index.md`: the group in the `plan` sheet's frames, the field in `settings`
- `test/e2e/plan-sheet.spec.ts`: AC-1's browser half, AC-2, AC-4, AC-6 (an unfollowed author with reads in its fixture)
- `test/e2e/settings.spec.ts`: AC-3
- `test/settings.test.tsx` or a new component test: the field's save and error

## Verification

- Automated: `test/e2e/plan-sheet.spec.ts` and `test/e2e/settings.spec.ts` at w390-light, plus their `@floor` tests for axe and contrast; the field's component test.
- Manual: in `npm run dev` with an unfollowed author read within three years and one To read book → *Plan this quarter…* lists that book under *From authors you've read*, reading *You've read N by <author> · last in <year>*; Settings → set the years to 1 → the author read two years ago leaves the group.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

## Plan

Approved 2026-12-09 (owner: "approved with sonnet and recommendations": option A for AC-3, implement on Sonnet).

**What's already there.** TASK-219 built the group end to end: `GROUP_NAMES.from_read_author` reads *From authors you’ve read* and `groupOrder` derives from `GROUP_NAMES`, so the sheet already draws `section.ps-group[data-reason="from_read_author"]` with its `h3`, rows, *Put in* and *Not now*, after `from_author`. The sheet's code change is the empty-state line only.

**Steps**
1. Tests first, each confirmed failing for the expected reason (below).
2. `src/components/PlanSheet.tsx`: the empty-state line reads *Suggestions come from what you follow as Reading, authors you’ve read, On deck, releases and your to-read list.*
3. New `src/components/SuggestAuthorYearsSetting.tsx`, copying `PlanOpensSetting.tsx`: a `Stepper` with `SUGGEST_AUTHOR_YEARS_BOUNDS` (1–20, `src/lib/settings.ts`), saving `{ suggestAuthorYears }` through `PATCH /api/settings` 500 ms after the last change (or on pagehide/unmount), saves queued one at a time, the Undo toast whose Undo saves the value stored before, `router.refresh()` after a save, and a failed save putting the value back with the failed-write line and Retry. Copy: the row's name (`.k`) *Suggest authors read in the past*, the line under it *3 years* (*1 year* at 1); stepper group label *Years back for authors you've read*; toast *Suggest authors read in the past 5 years* (*… past year* at 1); failed line *Couldn't save Suggest authors read in the past. It's back to what it was.* Nothing red.
4. `src/app/settings/page.tsx`: `<SuggestAuthorYearsSetting initial={settings.suggestAuthorYears} />` under `PlanOpensSetting` in the *Plan* group; the page's doc comment names it (task 5.38, TASK-223).
5. `design/mockups.html`: § `plan`, the 2.10b sheet frames at phone (line ~3820), 834px (~3830) and desktop (~3889) each gain a *From authors you’ve read* group after *From authors you’re reading* (adding that group to the phone and desktop frames where it isn't drawn, so the order shows), one row with the reason line *You've read 3 by Joe Abercrombie · last in 2025*, and a notes entry (task 5.38, TASK-223, D-220); § `settings`, the field under *Open the next quarter* in all three frames (*Suggest authors read in the past*, *3 years*, a stepper 1–20) and a notes entry. `design/mockups-index.md` rows `plan` and `settings` note both (task 5.38, TASK-223, D-220).

**Files**
- `src/components/PlanSheet.tsx`: the empty-state line
- `src/components/SuggestAuthorYearsSetting.tsx` (new): the field
- `src/app/settings/page.tsx`: places the field
- `design/mockups.html`, `design/mockups-index.md`: the frames and their index rows
- `test/e2e/plan-sheet.spec.ts`: AC-1 (browser half), AC-2, AC-4, AC-6
- `test/e2e/settings.spec.ts`: AC-3, AC-6 (the field's floor)
- `test/suggest-author-years-setting.test.tsx` (new): the field's save, Undo, bounds and failed save

**Test strategy**
- AC-1 browser half, AC-2: `plan-sheet.spec.ts`, new test "5.38 AC-1, AC-2: From authors you've read lists the next book of an unfollowed author read last year, with its reason, after From authors you're reading; Put in places it". `seed()` gains an unfollowed author `ra` with a `book_reads` row finished a year before today (Eastern) on series `ra` book 1 (status read), books 2 and 3 To read: the group's `h3` reads *From authors you’ve read*, it follows `from_author` in DOM order, holds `ra-2` and not `ra-3`, the row's `.ps-why` reads `You've read 1 by <name> · last in <year>`, and *Put in Q…* writes the plan row. Axe/contrast/screenshots come from the existing "AC-6: screenshots at 360, 834 and 1280px" sweep, which now draws the group (it is in the shared seed). Existing tests that count groups or rows are checked against the new fixture rows.
- AC-3: `settings.spec.ts`, new describe "Suggest authors read in the past (TASK-223)": typing 5 and leaving the field sends one `{"suggestAuthorYears":5}`, a reload shows 5 and `reading_settings.suggest_author_years` is 5; with an unfollowed author read four years ago and a To read book, the sheet's group lacks it at 3 and holds it at 5; typed 25 commits 20 with *The highest is 20* and typed 0 at 1 shows *The lowest is 1*, and no PATCH ever carries a value outside 1–20 (option A: the stepper's bound reason is the field's error). Component test: the default line, a save after 500 ms, Undo saving the prior value, a failed save putting the value back with Retry.
- AC-4: the existing "AC-6: the empty state is a panel with one action" asserts the new `.ps-empty-sub` text.
- AC-5: manual, the mockup at the UI check (ui-verifier reads the frames).
- AC-6: the 5.38 test asserts the heading is an `h3`, the row's *Put in* is a `button` whose name includes the title and is ≥ 44px below 768px, and `noDanger` on the group; the settings describe has a FLOOR test (a visible label, named stepper buttons, contrast, axe, no sideways scroll) and a screenshot at every `ui.viewports` width, light and dark; ui-verifier screenshots at each width.

**Risks / open questions**
- AC-3's *a value outside the range shows the field's error and saves nothing*: settled at the plan gate as option A (the stepper clamps; the bound reason is the error; nothing out of range is ever sent). The AC's text stays as written; the PR says how it was proved.
- The shared seed's new author must not move other groups' counts (On deck's five-then-More, the empty-group focus test).
- The e2e date: the read is dated from `today()` minus one and four years, so the year in the reason line is computed, never a literal.

**Size check:** 8 files, UI only, no schema: within the limit.

**Follow-ups:** none planned.

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
