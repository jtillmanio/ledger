---
id: TASK-166
title: 6.27 Plainer words on every built screen (3 of 3) — comics, shared screens and the rules
status: Done
depends_on: [TASK-165]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: caed394f
---

# TASK-166 — 6.27 Plainer words on every built screen (3 of 3) — comics, shared screens and the rules

## Goal

The comics and shared screens use the accepted wording, and the voice rules are written into the design doc for screens to come.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.27 (M21). Feature F-44. Its **Check:** is AC-1, verbatim; proposed in PR #342 and agreed when it merged (2026-11-25).
- **Split, 3 of 3.** Applies the remaining marked rows: comics (`home`, `runs`, `spine`, `range`, `addsearch`, `bulk`, `queue`, `issuedetail`, `batch`), and the shared screens (`progress`, `capture`, `settings`, `calibre`, `states`, `apistates`, the shell and Undo toasts), and writes the rules from `docs/review/copy-pass.md`'s top into `docs/04-design.md` § 11. Interface. `design/STYLE_GUIDE.md` is protected: it changes only with the owner's permission, asked in the plan. This is the last part: its PR ticks 6.27.
- **Size.** As TASK-165: more than eight source files, and the plan splits it first.
- Rules: `.claude/rules/ui.md`. UX floor: `docs/04-design.md` § 10. The UX floor.
- *From TASK-164 (6.27, PR #368):* the rows in `docs/review/copy-pass.md` are as of commit `583039d`, and `test/copy-pass.test.ts` checks each `file:line` there (`git show`), so applying a mark leaves the row's String, its Where and the Base line alone, and the test stays green. *Specs* matches by text, and a shared first sentence can name another string's test, so confirm each one. Some rows cite `src/lib/` (`bulk`, `calibre`, the listen-queue toast) and API routes, since the screens show those strings. The `shared` section holds the shell's rows (the undo toast, the medium sheet). Rows under `universes`, `thisorthat`, `moveplan`, `rebalance` and `planmonth` are in neither split's list: an open question in TASK-165's plan.
- *From TASK-165 (6.27, PR #371):* the owner answered that question at TASK-165's plan gate: those five sections were applied there, with rows 21–90, 93–94 and 116–126. `capture` (rows 91–92) is still this task's. Each applied section has an `*Applied:* TASK-165` line under its table, and `test/copy-pass.test.ts` › *applied rows say the new text where they live* checks every section with that line, so give this task's sections the same line. The feel pass's comics caught-up ledes (`design/Ledger Feel Review.dc.html:449`, `design/LedgerDesktop.dc.html:185`) still end *Nothing's on the go, and that's fine.*: TASK-165 cut that sentence from the books card (row 21, the owner's *edit: (cut the line)*), and no comics row names it.
- *From TASK-165 (6.27, PR #371), open question for the plan:* the books Library's count line now reads *Showing 2 of 5. Search or filter to narrow the list.* (row 51), and the comics run list still says *2 of 5 shown* (`src/app/comics/runs/page.tsx:25`, which the copy pass marked as nothing to change). Should the run list match? Also, two loading skeletons were sized to the old wording's line wraps (TASK-165 plan revisions 1 and 2), so a comics string that changes its wrap may move its skeleton: run each changed screen's loading-geometry spec at every width.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part completes it):
`docs/review/copy-pass.md` lists every changed string with its old and new
text and the owner's mark; no string marked *keep* changed; every accepted
string is in `design/mockups.html` where it draws it; the browser suite
passes; the rules are in `docs/04-design.md` § 11.
- [x] AC-2: Given each *take* or *edit* row for a comics or shared screen, the string on the screen is the row's new text, at 360px and 1280px.
- [x] AC-3: `docs/04-design.md` § 11. Interface holds the rules, each with its example, and every row in `docs/review/copy-pass.md` is marked applied or *keep*.
- [x] AC-4: The changed screens meet the UX floor (`docs/04-design.md` § 10. The UX floor): no new truncation at 360px, and screenshots at each `ui.viewports` width, light and dark.

## Out of scope

- Books screens (TASK-165).
- Watch, music and games, which aren't built.

## Files likely touched

- `src/app/comics/**`, `src/app/progress/**`, `src/app/settings/**`, `src/app/inbox/**`, `src/components/*` (the ones the marks name) — the strings.
- `design/mockups.html` — the same strings.
- `docs/04-design.md` — the rules.
- `test/e2e/*.spec.ts` — the specs that name a changed string.
- `docs/review/copy-pass.md` — each applied row ticked.

## Verification

- Automated: the browser specs that name the strings; `test/copy-pass.test.ts` updated.
- Manual: `npm run dev`, walk comics and Settings at 360px → expected: the accepted wording, nothing cut off.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The comics run list still reads *2 of 5 shown* (`src/app/comics/runs/page.tsx:25`), while the books Library now reads *Showing 2 of 5. Search or filter to narrow the list.* (row 51). Should the comics line match? (approved at plan) → docs/OWNER-CHECKLIST.md § Actions from follow-ups
- The feel pass's comics caught-up ledes (`design/Ledger Feel Review.dc.html:449`, `design/LedgerDesktop.dc.html:185`) still end *Nothing's on the go, and that's fine.*, the aside TASK-165 cut from the books card (row 21). No built screen shows it, and the files are protected, so they change in the design tool. Frame A6 (`design/MR-A-Navigation-1.dc.html:22`, protected) still draws the old medium-sheet footer that row 128 replaced, too (spec-reviewer). (approved at plan) → docs/OWNER-CHECKLIST.md § Actions from follow-ups
- The comics dashboard's Up next card reads *Nothing queued — pick from 82 ready runs* (`src/components/QueueShelf.tsx:29`), while the Up next tab now reads *Nothing queued. Pick from 82 ready runs.* (ui-verifier) → not tracked: the copy pass reviewed the card (`home`, 42 strings) and proposed no change; the owner's run-list question above covers the same kind of mismatch
- Row 20 has a plural wording no row lists (*Other labels already use the IDs … would get, so they would be saved with -2. Rename them.*) → not tracked: approved at plan

## Plan

Approved 2026-12-04 (the owner pre-approved it with the run: *approve plan*). Kept **whole**, over `splitPolicy: split`, as TASK-165 was: every edit is a string, with no layout or schema change, and one PR means one CI run and one screenshot walk. Run on Opus, not the task's `model: sonnet`: the owner started it in this session with every gate pre-approved.

**Rows:** 1–20, 91–92, 95–115 and 127–128 of `docs/review/copy-pass.md`, all marked *take*: `home`, `spine`, `range`, `addsearch`, `bulk`, `capture`, `calibre`, `queue`, `issuedetail`, `states` (its books error pages too: the section is this task's) and `shared`. The sections that say *No strings to change* (`runs`, `progress`, `settings`, `telescope`, `krakoa`, `batch`, `dashextras`, `apistates`) have no rows and stay as they are.

**Answers to the open questions**
- The run list keeps *2 of 5 shown*: the copy pass marked `runs` as nothing to change, and AC-1 lists only changed strings with a row. Matching the books line is a follow-up for the owner.
- `design/STYLE_GUIDE.md` is not touched: no row of this part cites it, and the rules live in `docs/04-design.md` § 11. The feel pass's comics caught-up ledes (*Nothing's on the go, and that's fine.*) are in the protected `.dc.html` files and on no built screen: a follow-up for the design tool.

**Steps**
1. Tests first. `test/copy-pass.test.ts`: an *Applied:* TASK-166 line under each of the eleven sections above turns the existing *applied rows say the new text where they live* red. Add *every row is applied or marked keep* (AC-3) and *the rules are in `docs/04-design.md` § 11, each with its example* (AC-3, AC-1). Point the unit and browser specs that pin an old string at the new one.
2. Apply the strings in `src/`: `comics/(dash)/page.tsx` (1, 2: the link reads *runs with only soft prerequisites left*), `comics/[runId]/page.tsx` (3), `IssueRow.tsx` (4), `RangeSheet.tsx` (5), `IssueSearch.tsx` (6–10, 16), `AddIssues.tsx` (11–13, 17), `api/runs/[runId]/issues/route.ts` (14, 15), `lib/bulk-review.ts` (18–20), `inbox/page.tsx` (91, 92), `settings/calibre/page.tsx` (95–97), `lib/calibre-log.ts` (98), `comics/status/page.tsx` (99, 100 cut), `IssueRecord.tsx` (101), the 16 `error.tsx` files (102–115), `Undo.tsx` (127), `nav/MediumSheet.tsx` (128).
   - Row 12: the applied check reads all of `AddIssues.tsx` for *Staged*, so its `Staged` type and `setStaged` are renamed (`Chosen`, `setChosen`; the variable `staged` became `chosen`). No behaviour change.
   - Row 20: the proposal is the one-clash sentence, written whole. With several clashes it reads *Other labels already use the IDs … would get, so they would be saved with -2. Rename them.*
3. `design/mockups.html`: the same strings where it draws them. That covers rows 7, 9, 12 (heading and note), 95 and 98 (two each), 99, 100, 101 (two), 10 (its two *Type it instead* ledes, which aren't cited), and 92's books sentence (two ledes; their comics half names New Run, unbuilt, and stays). The cited mockup lines have drifted since `583039d`, but the test reads the file whole.
4. `docs/04-design.md` § 11: a new *11.10 Voice* with the six rules, each with its example. In `docs/review/copy-pass.md`, the *Applied:* lines, and the intro's last paragraph says the rules moved.
5. Run each changed screen's specs at w390-light and w360-light, with the loading-geometry ones (`status.spec.ts`, `calibre-page.spec.ts`, `settings.spec.ts`), then `verify.full`.

**Files:** the ~33 `src/` files above, `design/mockups.html`, `docs/04-design.md`, `docs/review/copy-pass.md`, `test/copy-pass.test.ts`, and the specs that name an old string: `issue-search.test.tsx`, `e2e/issue-search.spec.ts`, `inbox.test.ts`, `inbox.test.tsx`, `calibre-decide.test.tsx`, `calibre-page.test.tsx`, `e2e/calibre-page.spec.ts`, `issue-detail.test.tsx`, `book-detail.test.tsx`, `series-books.test.tsx`, `series-list.test.tsx`, `shelves-page.test.tsx`, `universes-list.test.tsx`, `undo.test.tsx`, `nav-items.test.tsx`, `e2e/author-universe.spec.ts`, `e2e/parked-review.spec.ts`, `e2e/plan-rail.spec.ts`, `e2e/progress.spec.ts`, `e2e/series.spec.ts`, `e2e/universes.spec.ts`, `e2e/add-books-owned.spec.ts`. Outside "Files likely touched": `src/lib/`, `src/app/api/` and the books `error.tsx` files, which the rows cite.

**Test strategy:** AC-1 and AC-2 → `copy-pass.test.ts` › *applied rows say the new text where they live* (app and mockup), and the screen specs above render each string; the browser suite in CI. AC-3 → the two new `copy-pass.test.ts` tests. AC-4 → the loading-geometry specs at every width in CI, and ui-verifier's screenshots at the six `ui.viewports` widths, light and dark.

**Risks:** a string that changes its wrap moves a skeleton, as in TASK-165 (step 5 runs those specs first). Row 2's link text is longer.

## Review log

- Verify R1 PASS (unit files 373; touched browser specs w390-light and w360-light, 306) | verify.full R1 PASS (3067 passed, 11 skipped) | CI R1 PASS (every shard, every width, light and dark; Vercel pass)
- Spec R1 APPROVE (advisories: the plan named the rename `Picked`, the code `Chosen`, fixed in the plan; frame A6, added to the design-tool follow-up) | Schema not run (string literals only in `src/lib/` and one API route; no SQL, schema, views or ETL) | Audit R1 PASS (21 unit and 11 browser failures against the base `src/`) | UI R1 PASS (six widths, light and dark; rows 2, 4–8, 13–16, 18–20, 99, 102–115 and 127 are error, action or empty states the dev data didn't reach)
- CI R2 FAIL on the close-out (owner-checklist.test.ts: the two new open items lacked *after the switch:*) → fixed | the 11 tests that read the close-out docs PASS | CI R3 PASS (tests, check, Vercel; e2e reused from R1, D-145) | Drift merge as-is

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0 (one close-out CI failure: the Owner checklist format)
- Plan revisions after approval: 0 (the rename's name corrected in the plan to match the code)
