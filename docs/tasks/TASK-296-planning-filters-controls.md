---
id: TASK-296
title: 5.58 Filter the planning sheet by genre, tag, length and what you own (3 of 3) — the filter controls
status: Review
depends_on: [TASK-294, TASK-295]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: d1888a13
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the browser half):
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
- [x] AC-2: Given *Genre: Horror* and *Short*, the sheet says both in words, each can be removed on its own, and *Clear* brings back the sheet as it opened.
- [x] AC-3: Given a filter and typed text, *Matches* holds only books meeting both.
- [x] AC-4: Given filters that leave nothing, the sheet says so, names them and offers *Clear*.
- [x] AC-5: Given a filter changed twice quickly, the last choice's answer is what shows.
- [x] AC-6: The filters: the UX floor (`docs/04-design.md` § 10) is met: menus that work by keyboard and say their state, 44px on the phone, the number of matches announced politely, focus kept on the control; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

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

- TASK-299: how an open slot sets the sheet's filters (the state in `PlanBody`, `PlanFilters`' props, and a genre's name, which comes from the counts' answer) → docs/tasks/TASK-299-quarter-recipe-screen.md § Context
- TASK-306: how to read the filters in force and their words → docs/tasks/TASK-306-surprise-me.md § Context
- Decision: a placed book that a later filter would hide moves to *Placed just now*, and *Left from Q4* is not filtered → docs/review/decisions.md § D-262 (approved at plan)
- `test/mockup-plan-sheet.test.ts` line 110 matched the mockup's old line (*148 To read books*); it now matches *148 books: 8 have no word count* (plan step 5, the mockup's line corrected to *books*) → not tracked: part of this change, named in the PR body
- The ui-verifier could not walk the sheet on the development database: it is behind on migrations (`db:views` fails on `albums`, so the sheet's tables are missing), and a `db:migrate` is the owner's to run → not tracked: the owner's preview walk covers it

## Plan

_Approved by the owner 2026-12-20, with the nine files, the three choices and the follow-ups. Build on Sonnet (owner)._

**Workspace:** worktree `.claude/worktrees/task-296`, branch `task/5.58-planning-filters-controls`, set up already (`npm ci`, `.env`, `ledger_test_8`, port 3206).

**Choices the owner confirmed**

1. **Placed books.** A book placed and then no longer in the answer after a filter changes (or is cleared) moves to a small section, *Placed just now*, with its *✓ In Q2 · Undo*, so a filtered list never holds a book that doesn't match. Not in the mockup; noted there by step 5. While no filter changes, a placed row stays where it is, as today.
2. ***Left from Q4*** stays drawn under a filter: it is a review to finish, not a suggestion.
3. **Only *Filter* is built** in the action row. *Draft my quarter* (TASK-301) and *Surprise me* (TASK-306) come with their own tasks.

**Steps**

1. `src/lib/plan-filters.ts`: the choices' words (*Short · Medium · Long*; *Paper · Audiobook · Ebook*, never *Physical* here; *Standalone · In a series*), the filters in force in order (genre, tag, length, own, series), their sentence (*Horror and Audiobook*; *A, B and C*), and the query string the sheet appends (encoded; nothing with no filter). No database import.
2. `src/components/ChipMenu.tsx`: `ButtonChoice` gains optional `key` (two genres can share a name on different paths), `count` and `depth` (a sub-genre is indented); the menu gains an optional find field above its choices. Existing callers draw and behave as before. Opening still focuses the current choice, else the first; the arrows, Home and End in the find field don't hijack the text's own keys (ArrowDown goes to the first choice); Esc closes the menu only, never the sheet; choosing returns focus to the chip.
3. `src/components/PlanFilters.tsx` (new), controlled (`filters`, `onFilters`), state in `PlanBody`, so TASK-299 and TASK-306 can set and read it:
   - *Filter* (`aria-expanded`), *Filter · 2* with two in force, in an actions row after the budget line and before *Left from*. Always drawn, so an empty sheet can still be filtered.
   - The panel, a group named *Filters*, opens in place: five fieldsets, *Genre · Tag · Length · Own it · Series*. Genre and Tag are chip menus (*Any genre*, *Any tag*; the one chosen shows its name and count); the rest are `aria-pressed` chips with counts, and pressing the chosen one takes it off. With a genre or tag in force, its menu starts with *Any genre* / *Any tag*. The menu pushes the panel down, as drawn, and scrolls when long. A choice at 0 stays pressable.
   - Counts from `GET /api/plan/filters`, read when the panel opens and when a filter changes; the old counts stay while new ones load; a late answer is dropped; skeletons on the first load; a neutral error with *Try again*. The tag find field asks `&tags=` after a pause and drops late answers. A genre or tag in force missing from the list: a genre's count is 0, a tag's is `total`.
   - The line: *Short is under 80k words, Long is over 150k.* (figures from `PLAN_LENGTHS`), then, only when some have none, *148 books: 8 have no word count, so no length shows them.* (the four `length` figures added up, and `length.unknown`; *books*, not *To read books*, D-259).
   - In force, under the row, panel open or folded: one chip a filter (*Take off* for a screen reader, the word, ×), *Clear*, and *N books match* (`suggestions.length + everything.total`; *1 book matches*) in a polite live region that is always in the tree. Not drawn while typed matches stand in for the groups.
   - Focus: taking a chip off goes to the next chip, else the one before, else *Filter*; *Clear* goes to *Filter*. A genre is named by the answer's `name`, never by splitting its path in the app.
4. `src/components/PlanSheet.tsx`:
   - The suggestions, the search and `next=` (`followOn`) take the filters. The old rows stay, `aria-busy`, until the new answer comes; an answer to older filters is dropped, `followOn`'s and the paging's too. Changing a filter with two or more letters typed runs the search again.
   - Under a filter, *Everything that matches* (heading with `total`) comes after the groups in both views: rows as the search's (`placeTag`), 20 at a time, *More* asking `&after=<last book in the list, hidden or not>`; focus moves to the first new row; a failed page is a neutral line with *Try again*; a repeated id is listed once.
   - Nothing matching: *Nothing matches Horror and Audiobook.* and *Clear the filters*, in place of *Nothing to suggest*. Typed text with no match under filters names both. *View* stays drawn under a filter even when nothing matches, as `filter-none` draws it.
   - *Placed just now* (choice 1): when a filter changes, carry the books placed so far; on the new answer, list those the sheet doesn't draw elsewhere, and empty the *beneath* lists (5.51), since their unplaced books are the answer's to list. A placement still being written when the filter changes joins them. An undone row stays with its *Put in* until the next change, so focus holds.
   - *Clear* brings the groups back as opened; nothing is stored, and closing the sheet drops the filters.
5. `design/mockups.html` § `plan`: the `filters` frame's length line says *148 books*; the notes' *Filter* item, on its own line (so `mockups-index.md`'s line numbers hold), says *books*, the tag menu's find field and *Placed just now*.

**Files**

| File | Why |
|---|---|
| `src/components/PlanFilters.tsx` (new) | The *Filter* button, panel and chips in force |
| `src/components/PlanSheet.tsx` | Filter state, filtered reads, *Everything that matches*, *Placed just now* |
| `src/components/ChipMenu.tsx` (not in the task's list) | Counts, indent, find field; reused rather than copied |
| `src/lib/plan-filters.ts` (not in the list) | The words and the query |
| `src/app/globals.css` | Styles, tokens only |
| `scripts/lib/ci-scope.mjs` (not in the list) | `PlanFilters` joins the books components: one word |
| `design/mockups.html` (not in the list) | Step 5 |
| `test/plan-filter-controls.test.tsx` (new) | The component tests |
| `test/e2e/plan-sheet.spec.ts` | The browser flow and the floor |

**Size:** nine files, one over the split limit. The owner agreed to keep it whole: half a filter panel isn't usable.

**Test strategy** (write each first and see it fail)

- AC-1, browser half: `test/e2e/plan-sheet.spec.ts`, one flow tagged for w390-light and w1280-light, as 5.38c's loop does: choose a genre with nothing typed, *Everything that matches* lists the book; place it in an open quarter (`QT`; next year's quarters are closed), one `reading_plan` row; Undo, none; clear, the groups are back; axe. The `npm test` half is `test/plan-filters.test.ts`, already on main.
- AC-2 to AC-5: `test/plan-filter-controls.test.tsx` (happy-dom, set up as `test/plan-view.test.tsx`): both filters in words, each taken off alone, *Clear*; filter and typed text in one request, and the search run again on a change; nothing matching named with *Clear*; two quick changes answered out of order, the last shown, for the rows, the counts and a page; also *Placed just now* with Undo, paging, the counts' error, `next=` with the filters, and the words and query.
- AC-6: one test in `plan-sheet.spec.ts`, `@at-w390-light`, looping the six `ui.viewports` widths, light and dark: panel open with a menu, filtered, nothing matching; 44px on the phone, names and states, no sideways scroll, contrast, `noDanger`, axe, screenshots. Keyboard and focus go in the AC-1 flow or vitest.
- Other menus unchanged: the existing Library, Watch and group-list specs.

**Risks**

- `e2e-budget` is near its ceiling (D-161): two flow runs and one loop, no more. Never add `e2e-growth` yourself; ask.
- The real genre and tag lists are long: check the menu on the development data at 360px.
- `globals.css` and `ChipMenu.tsx` are shared, so CI runs every area.

## Review log

Verify R1 PASS (after fixing five test bugs of my own) → R2 PASS after the rebase on main | Audit R1 PASS (the component test file fails against the base only as a whole-file load failure; both e2e tests DISCRIMINATING) | Spec R1 CHANGES (*Clear the filters* left focus on the page) → R2 APPROVE | UI R1 NOT RUN (development database behind on migrations; the owner's preview walk stands in) | Schema: not run (no schema, migration, ETL or query change)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2 (before and after the rebase)
- Review rounds: 2 (spec-reviewer)
- First-pass AC FAILs: 1 (AC-4's *Clear the filters* lost focus)
- Plan revisions after approval: 0
