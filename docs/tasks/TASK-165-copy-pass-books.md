---
id: TASK-165
title: 6.27 Plainer words on every built screen (2 of 3) — the books screens
status: Review
depends_on: [TASK-164]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 8487428
---

# TASK-165 — 6.27 Plainer words on every built screen (2 of 3) — the books screens

## Goal

The books screens use the plainer wording the owner accepted, and the mockup says the same.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.27 (M21). Feature F-44. Its **Check:** is AC-1, verbatim; proposed in PR #342 and agreed when it merged (2026-11-25).
- **Split, 2 of 3.** TASK-164 listed the strings and the owner marked them; this applies the *take* and *edit* rows for the books screens (`bdash`, `status`, `plan`, `blist`, `add`, `shelves`, `series`, `author`, `top`, `releases`, `parked`, `bookdetail`, `finishoffer`, `follow` in `design/mockups-index.md`). TASK-166 does the rest.
- **Size.** If the marked rows touch more than eight source files, the plan splits this task by screen group before any code (`workflow.splitPolicy` is `split`).
- Each changed string changes in `src/` and in `design/mockups.html` in the same PR (CLAUDE.md: the mockup is the copy authority), and the specs that name it follow it.
- Rules: `.claude/rules/ui.md`. UX floor: `docs/04-design.md` § 10. The UX floor.
- *From TASK-164 (6.27, PR #368):* the rows in `docs/review/copy-pass.md` are as of commit `583039d`, and `test/copy-pass.test.ts` checks each `file:line` there (`git show`), so applying a mark leaves the row's String, its Where and the Base line alone, and the test stays green. A row's *Where* also cites the feel-pass files (`design/Ledger Feel Review.dc.html`, `design/LedgerDesktop.dc.html`) where they draw the same words. A `design/STYLE_GUIDE.md` cite (rows 21 and 22) is in a protected file and changes only with the owner's permission. *Specs* matches by text, and a shared first sentence can name another string's test, so confirm each one.
- *From TASK-164 (6.27, PR #368), open question for the plan:* `docs/review/copy-pass.md` has rows under five books screens that neither this task's list nor TASK-166's names: `universes`, `thisorthat`, `moveplan`, `rebalance` and `planmonth`. Do they belong here?

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves it for the books screens):
`docs/review/copy-pass.md` lists every changed string with its old and new
text and the owner's mark; no string marked *keep* changed; every accepted
string is in `design/mockups.html` where it draws it; the browser suite
passes; the rules are in `docs/04-design.md` § 11.
- [x] AC-2: Given each *take* or *edit* row for a books screen, the string on the screen is the row's new text, at 360px and 1280px.
- [x] AC-3: Given an aria name that repeated the visible text, it says the new text too (axe's `label-content-name-mismatch` passes).
- [ ] AC-4: The changed screens meet the UX floor (`docs/04-design.md` § 10. The UX floor): no new truncation or wrapping at 360px, and screenshots at each `ui.viewports` width, light and dark.

## Out of scope

- Comics, shared and Settings strings (TASK-166).
- Any string marked *keep*, or any layout change.

## Files likely touched

- `src/app/books/**`, `src/components/*` (the books components the marks name) — the strings.
- `design/mockups.html` — the same strings.
- `test/e2e/*.spec.ts` — the specs that name a changed string.
- `docs/review/copy-pass.md` — each applied row ticked.

## Verification

- Automated: the browser specs that name the strings (`npm run test:e2e` locally for the changed specs, the full suite in CI); `test/copy-pass.test.ts` updated to the new text.
- Manual: `npm run dev`, walk each books screen at 360px → expected: the accepted wording, nothing cut off.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The feel pass's comics caught-up ledes (`design/Ledger Feel Review.dc.html:449`, `design/LedgerDesktop.dc.html:185`) still end *Nothing's on the go, and that's fine.* after this task. They draw the comics dashboard, which is TASK-166's, and the copy pass has no comics row for that sentence (approved at plan). The same note tells TASK-166 which sections this task applied and that its own need an `*Applied:*` line → docs/tasks/TASK-166-copy-pass-comics-shared.md § Context
- Open question: the books Library's count line now reads *Showing 2 of 5. …* (row 51), while the comics run list still says *2 of 5 shown* (`src/app/comics/runs/page.tsx:25`, marked as nothing to change). Should it match? Also: two loading skeletons were sized to the old wording's wraps (plan revisions 1–2), so TASK-166 should run each changed screen's loading-geometry spec at every width → docs/tasks/TASK-166-copy-pass-comics-shared.md § Context
- ui-verifier couldn't sign in: the auto-mode permission classifier blocked its read of `APP_PASSCODE` from `.env` (the `ui.auth` step), so a local walk needs a permission rule or the owner signing in first → docs/OWNER-CHECKLIST.md § Actions from follow-ups
- Some code comments still describe the old copy (`BooksNow.tsx:40`, `PlanQuarterRows.tsx:40`, `PlanSheet.tsx:131`) → not tracked: comments, not strings any screen shows
- `.between-band.none .between-line` became unreachable when row 21 cut the line → not tracked: done in this PR (plan revision 2)

## Plan

Approved 2026-11-30. The owner kept the task **whole**, over `splitPolicy: split`: every edit is a string, with no layout or schema change, and one PR means one CI run and one screenshot walk instead of seven. The unassigned books rows (`moveplan`, `universes`, `thisorthat`, `rebalance`, `planmonth`) come here. The owner gave permission to edit the protected feel-pass files for rows 21–22 (`design/Ledger Feel Review.dc.html`, `design/LedgerDesktop.dc.html`) and, by marking row 21 *take*, `design/STYLE_GUIDE.md:747`.

**Rows:** 21–90, 93–94 and 116–126 of `docs/review/copy-pass.md`, all marked *take*. Rows 91–92 (`capture`) stay with TASK-166.

**Steps**
1. **Test first.** `test/copy-pass.test.ts` gains a test, *applied rows say the new text where they live*. For every section with an `*Applied:* TASK-165` line under its table, it reads each cited file at HEAD and checks three things:
   - the proposal is there (`holdsString`, with `…` as a placeholder);
   - the old string is gone from every cited `src/` file and from `design/mockups.html`;
   - for a *(cut the line)* row, only that the old string is gone.

   Feel-pass files are checked for the new text only, because their unbuilt comics ledes keep the old line. Add the `*Applied:*` lines and confirm the new test fails on the old code.
2. **Update the specs that hold an old string** to the new text, and confirm they fail first. The list comes from a `git grep` of `test/` for each row:
   - `e2e/`: books-dashboard, status, place-them, plan-sheet, plan-rail-drag, book-search, rebalance, plan-picker, skeletons;
   - vitest: books-dashboard, thumb-bar, undo, plan-page, add-book, reading-log, add-book-sheet, paste-books, plan-acceptance, plan-rail.

   Confirm each match is the row's own string. A shared ". Nothing changed." can name another string's test, and `over capacity` in `plan-acceptance` and `plan-rail` may be a code term, not the legend.
3. **Change the strings in `src/`** (47 files): one row at a time, at its cited line and anywhere else the same sentence is built (`git grep` the old text). An aria name that repeats the visible text (`aria-label`, `title`) changes with it.
4. **Change the design files** at every cited line:
   - `design/mockups.html`;
   - `design/Ledger Feel Review.dc.html` 143, 776 and 864 (books), and `design/LedgerDesktop.dc.html` 371 and 379 (books). The comics ledes at 449 and 185 keep their line;
   - `design/STYLE_GUIDE.md:747`, the *After* cell.
5. **Run `verify.full`**, then the touched specs in `w390-light`.
6. **ui-verifier** walks every changed books screen at the six `ui.viewports` widths, light and dark, with axe: the new text shows, nothing is truncated or newly wrapping at 360px, and `label-content-name-mismatch` passes.

**Files:** the 47 `src/` files the rows cite:
- `src/components/`: BetweenBooks, BooksNow, OnDeckRow, FinishBook, ThumbBar, PlaceThem, PlanSheet, PlanQuarterRows, YearDecision, PlanPicker, RailDrag, FinishDate, OwnedToggles, BookShelves, FollowOptions, FollowOffer, ToastOffer, ByHand, BookSearch, PasteBooks, AddBooks, NewShelf, ShelfList, UniversesList, GroupingBooks, RankSorter, GotIt, ParkedRow, ParkedDone, BookDetail, RebalanceSheet, RailLegend;
- `src/app/books/`: page, status/page, plan/page, list/page, shelves/[id]/page, top/page, releases/page;
- `src/app/parked/page`;
- `src/app/api/`: plan, plan/rebalance, books, books/bulk, shelves/[id], releases;
- `src/lib/listen-queue.ts`.

Plus `design/mockups.html`, the two feel-pass `.dc.html` files, `design/STYLE_GUIDE.md`, `docs/review/copy-pass.md` (the `*Applied:*` lines), `test/copy-pass.test.ts` and the specs in step 2. Not in *Files likely touched*: the feel-pass files and STYLE_GUIDE (owner's permission), `src/lib/listen-queue.ts` and the `src/app/api/` routes (their messages show on screen).

**Test strategy**
- AC-1: `copy-pass.test.ts` › *applied rows say the new text where they live*, and the existing *every cited file:line holds its string at the base*, which stays green because the String, Where and Base cells don't change. The browser suite runs in CI.
- AC-2: the step-2 specs, which assert the new text on screen; the e2e ones run at all widths in CI. ui-verifier also checks at 360px and 1280px.
- AC-3: the e2e axe scans in CI, and ui-verifier's axe run.
- AC-4: ui-verifier screenshots at each viewport, light and dark.

**Row 21 (owner, at the plan gate):** rows 21 and 22 would both have read "No books in progress." on the same screen, so row 21 became *edit: (cut the line)*. The between-books card ends after the finish (*You finished … in nine days.*), and where its line was only that sentence (`design/mockups.html:2685`) the empty `<p>` goes. The *After* cells at `design/STYLE_GUIDE.md:747` and `design/Ledger Feel Review.dc.html:864` become *Between books.* Step 1's test reads an *edit:* row's text instead of the proposal.

**Plan revision 1 (owner, 2026-11-30, during Verify):** row 24's shorter foot (*… at your pace*) now fits one line at 360px, so the books loading skeleton's second foot bar made it 5px taller than the loaded hero (`e2e/books-dashboard.spec.ts` › *the loading state is the loaded geometry*). The owner chose a one-line skeleton: `src/components/Skeleton.tsx` drops the second bar in `BooksNowSkeleton`, and `src/app/globals.css` drops the `.sk-now-foot.two` rule it no longer uses.

**Plan revision 2 (owner, 2026-11-30, CI R1):** row 64's new empty-slate line fits one line at 768px where the old took two, so Add books' sheet came out 2.75px shorter than its loading skeleton (`e2e/add-books-loading.spec.ts`, w768-light; every other width measured 0). The owner chose to hold the slate's paragraph at two lines' height: `PasteBooks.tsx` gives the slate a `paste-slate` class, and `globals.css` adds `.paste-slate p{min-height:2lh}`. The same edit drops `.between-band.none .between-line`, which row 21 left unreachable (spec-reviewer note).

**UI walk (owner, 2026-11-30):** ui-verifier could not sign in, because the permission classifier blocked it from reading `APP_PASSCODE` in `.env`. The owner chose to skip the local walk. AC-3 and AC-4 rest on CI's full browser suite (axe, screenshots at every width, light and dark) and the owner's preview walk at 360–412px.

**Risks:** A few new strings are longer (rows 23, 73, 79, 81, 94), so check the 360px wrap. Plan rows 29–42 are hard to reach on screen, so the specs carry them.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 FAIL (top-books.test.tsx, universes-list.test.tsx: old empty-state text; e2e-guard EPERM and an eslint-ignores timeout under load, both green alone) → fixed | Verify R2 PASS | Touched specs w390-light R1 FAIL (books-dashboard.spec.ts:650, loading skeleton 5px taller) → plan revision 1 | Touched specs R2 PASS | Verify R3 PASS
- Spec R1 APPROVE | Audit R1 PASS (19 vitest + 15 e2e failures on the pre-task code) | UI R1 NOT RUN (sign-in blocked; owner: skip, CI + preview walk)
- CI R1 FAIL (add-books-loading.spec.ts:44, w768-light: sheet 2.75px shorter than its skeleton) → plan revision 2 | add-books-loading + paste-books w768/w390/w1280 PASS | Verify R4 PASS | Spec R2 APPROVE (fix diff only; the auditor's and UI's files were not re-run: the fix is CSS and a class name, covered by the CI rerun) | CI R2 PASS (every shard, every project)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 4 (plus touched-spec rounds 2, CI rounds 2)
- Review rounds: spec 2, audit 1, UI 0 (not run)
- First-pass AC FAILs: 2 (AC-4's loading geometry: the Now foot's skeleton, and Add books' sheet at 768)
- Plan revisions after approval: 2
