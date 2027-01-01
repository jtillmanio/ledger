---
id: TASK-426
title: 6.111 Adding again after an Undo works as it did the first time (1 of 2) — a run's numbers, and the new series question
status: Done
depends_on: [TASK-371, TASK-376]
size: M
model: opus
autonomy: attended
ui: true
lane: send
merge: 3
plan_status: checked
planned_at_commit: 892c59af
---

# TASK-426 — 6.111 Adding again after an Undo works as it did the first time (1 of 2) — a run's numbers, and the new series question

## Goal

An issue you add, take back and add again gets the number it had, and a searched issue asks a question that fits it.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.111 (M21; screen audit, batch AC). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` § *Add issues*, checked on `main` at `ef0dad9f`:
  - SA-104: an add at the end starts from `Math.max(0, ...placed.map((r) => r.sequence))` in `src/db/comics-writes.ts`, and `placed` includes removed placements. Count from the highest live one.
  - SA-105 (owner: keep the question, change the words): `src/lib/bulk-review.ts` offers *Keep as typed* for every new series, searched or typed. A searched one says *Add as a new series*; a typed or pasted one keeps its words. `IssueSearch.tsx`'s row says *✓ Added* as soon as it is chosen.
- **TASK-080 keeps numbers as they are after a removal, on purpose.** This changes only where an add at the end starts. The write already moves every row above the insertion point up by the batch, removed ones included, so `(run_id, sequence)` stays unique: the constraint is deferred (R0-15). Prove that with a removed row at the end.
- What a removed row's restore does with its old number (a removal's *Undo* after such an add) must still work: the test covers it.
- Waiting for an answer before making a series is deliberate: keep it (the bulk-entry rule in `CLAUDE.md`).
- TASK-376 moves the comics writes, TASK-370 and TASK-371 change how the two components send.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim ; this part proves the clauses on numbering and the series question, TASK-427 the rest):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11), from a note's *Resolve*, in Add issues and in Add books:
add, press *Undo*, and what you typed or chose is back; add again, and the
message says *inbox note resolved* and the note is gone from the Inbox; an issue
added at the end of a 12-issue run, undone and added again is number 13 both
times; a searched issue from a series not in the catalog asks *Add as a new
series*, and its row doesn't say *✓ Added* until it is answered.
- [x] AC-2: Given a run of 12 whose number 13 was removed long ago, a new issue at the end is 13, and undoing that old removal puts its issue back with no two rows sharing a number.
- [x] AC-3: Given an add in the middle of a run, and one at the start, the numbers are as today.
- [x] AC-4: Given a searched issue waiting for its answer, its row says it is chosen and what it waits for, and the panel, the bar and the row agree.
- [x] AC-5: Choosing *Drop* takes the issue out of the panel and its row offers *Add* again.
- [x] AC-6: The question and the row meet the UX floor (`docs/04-design.md` § 10); screenshots at each `ui.viewports` width.

## Out of scope

- Closing holes already in a run's numbers.
- What *Undo* gives back to the page (TASK-427).

## Files likely touched

- `src/db/comics-writes.ts`, `src/lib/bulk-review.ts`
- `src/components/AddIssues.tsx`, `src/components/IssueSearch.tsx`

## Verification

- Automated: `test/bulk-insert.test.ts`, `test/undo.test.tsx`, `test/issue-search.test.tsx`, `test/review-table.test.tsx`.
- Manual: add an issue to the end of a run, *Undo*, add it again → expected: the same number both times.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- What part 2 needs to know of this one: the `searched:` keys and `forget`, the *Drop* button, the `waiting` tag, the browser spec to extend → docs/tasks/TASK-427-undo-gives-back-the-form.md § Context
- Pressing the toast's *Undo* on the run's page, after leaving Add issues, leaves the issue showing until the page is read again (on `main` too) → docs/tasks/TASK-427-undo-gives-back-the-form.md § Context
- An annual chosen from a search that the catalog has under another name, and a Metron label the parser doesn't know, still offer *Keep as typed*: the owner decided the words for a new series only → not tracked: named in the PR's Judgment calls
- Once a question is answered its line keeps the amber *!* beside it, on both halves → not tracked: the mockup draws an answered line so (`design/mockups.html`, `bulk`)

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

**How it works now.** `insertIssuesIntoRun` starts an add at the end from the highest `sequence` of any placement, removed ones too. Everything above the insertion point then moves up by the batch, removed rows included, and `undoInsert` moves it back. `buildReview` doesn't know whether a line was searched or typed. In Add issues the searched lines are the chosen results, one line each in the order chosen, so a review row's `line` is its place in `chosen`.

**Steps**

1. `insertIssuesIntoRun`: with `after === null`, `p` is the highest sequence among the live placements (0 when none is live). The shift already moves a removed row at the end out of the way, so nothing else in the insert changes.

   `undoInsert` has to change with it. An add at the end can now bring back a row whose old number is above `after`, so a row added since (in another tab) can hold that number once the undo has moved it down. Then the row brought back goes past the end, as the rows the insert created do, instead of onto a taken number. With nothing added since, it goes back to its old number as today.
2. `buildReview` takes `searched` (default false). When true, a new series' *keep* option reads *Add as a new series*; the option's id stays `keep`. A searched row's key is `searched:<label>` rather than `<line>:<label>`, so taking one issue out doesn't lose the answer given for the one after it. `forget(choices, rowKey)`, pure and beside it, drops a row's choices and the ones nested under it.
3. `AddIssues`: passes `searched: mode === "search"`. Works out `waiting`, a map from a chosen result's key to what it waits for (*new series*, *volume year*, or nothing more to say), from `review.rows` with `needsChoice`: the same rows the bar counts. Only on *Search* (on *Type it* a row's `line` is a line of the text), and from the question still without an answer, which after *Use Thor* can be the volume year. The panel's heading gets an id and `tabIndex={-1}` for step 5. Taking an issue out, from its result or by *Drop*, goes through one function that removes it from `chosen` and forgets its choices, so adding it again asks again. An *Always use <year>* switch stays as it was: it is about the series, not the issue, and writes nothing until a year is picked again.
4. `IssueSearch`: a chosen result that waits says *✓ Selected* (the panel's own word, and the mockup's) instead of *✓ Added*, is named *Selected <label>*, and carries a tag *needs an answer: new series* that describes the button. Once answered it says *✓ Added* as today.
5. `ReviewTable` takes an optional `onDrop(row)`. With it, *Drop* is drawn once a row, as a button beside the last question's radios, not a radio: a radio is chosen by an arrow key passing over it, and here choosing it takes the row away. It is a `HandOnButton` (6.106): a keyboard press hands focus to the next row's *Drop*, else the one before, else the panel's heading. Only Add issues' *Search* half passes it; *Type it* and *Paste a list* are unchanged.
6. `globals.css`: the radios and the button sit on one line as the pills do now.
7. `design/mockups.html` § `addsearch`: one more phone frame, the waiting row, the question and the held bar, with a note; then `npm run mockups:index`. `docs/04-design.md` § 11's *Decision* row says that on *Search* *Drop* is a button.
8. Browser spec and screenshots.

**Files**

- `src/db/comics-writes.ts`: step 1, and the function's comment
- `src/lib/bulk-review.ts`: step 2
- `src/components/AddIssues.tsx`, `src/components/IssueSearch.tsx`: steps 3 and 4
- `src/components/ReviewTable.tsx` (not in *Files likely touched*): step 5, AC-5
- `src/app/globals.css` (not in the list): step 6
- `design/mockups.html`, `design/mockups-index.md` (not in the list; `ui.redrawFiles`), `docs/04-design.md` (not in the list; one line): step 7
- Tests: `test/bulk-insert.test.ts`, `test/issue-search.test.tsx`, `test/review-table.test.tsx`, new `test/e2e/add-again.spec.ts`

**Test strategy**

- AC-1 (this part): `test/e2e/add-again.spec.ts`: "an issue added at the end of a 12-issue run, undone and added again is number 13 both times" (*Type it*, toast's *Undo*, the number read on the run's page and in the database) and "a searched issue from a series not in the catalog asks Add as a new series, and isn't Added until it is answered" (Metron's answer seeded in `metron_cache`, no request leaves). In `test/bulk-insert.test.ts`, the same two through the route, the same issue and another one. The Inbox and give-back clauses are TASK-427's.
- AC-2: `test/bulk-insert.test.ts` "a number 13 removed long ago doesn't hold its number": a new issue at the end is 13; then the old removal is undone each way it can be: its row made live where it now is, and added again through the insert. No two rows share a number, and the insert's own undo still works. Also "the undo of an add that brought a row back, after another add": A added, undone and added again, C added at the end, then A undone, with C still there and with C undone first. Each answers 200, no number is shared, and the live rows keep their order.
- AC-3: `test/bulk-insert.test.ts` "an add in the middle and one at the start, with a removed row in the run, number as before": a guard against a change, so it passes on the old code too; the existing "Insert after #336" test stays as it is.
- AC-4: `test/issue-search.test.tsx` "a searched issue that waits for its answer": the button, tag, `0 will be added` and *Resolve 1 line to add* together, then all four after the answer.
- AC-5: `test/issue-search.test.tsx` "Drop takes the issue out": the panel is empty, the row offers *Add*, adding again asks again, and another row's answer is kept. `test/review-table.test.tsx`: *Type it* keeps *Keep as typed* and its *Drop* radio.
- AC-6: `add-again.spec.ts`: axe, contrast and no sideways scroll at each width in both themes, *Drop* by keyboard hands focus on, a mouse press moves none, and screenshots of the waiting state at each `ui.viewports` width. ui-verifier walks it at 390 and 1280.

**Test-audit findings:** none. `U4-queue-restore-again` and `U4-queue-lock` are on the queue's functions, which this doesn't change.

**Level:** 3. No schema, migration, stored date, read or ranking. A placement's `sequence` is its place in the run.

**Risks**

- An *Undo* of an older add, pressed after a newer one: still refused when the batch no longer sits where it was put, and otherwise done without sharing a number (step 1, found by the plan check).
- The choices' keys change for searched lines only, and live only in the page's state.

**Size:** six source files and the mockup. The numbering and the question are separate changes, both small, and the task was already cut in two.

**Follow-ups found while planning**

- An annual you chose from a search, when the catalog has it under another name, still offers *Keep as typed*, and so does a Metron label the parser doesn't know. The owner decided the words for a new series only → not tracked: named in the PR's Judgment calls.

## Review log

_Filled by /implement-task. One line per round._

- Plan check (an agent that didn't write it): R1 CHANGES (an undo could put a row it had brought back onto a number another tab had taken) → R2 PASS
- Verify R1 PASS (typecheck, lint, every suite but the browser one; `add-again.spec.ts` in w390-light and w360-light, after one round of fixes to the spec itself). Pushed as c23e3142, PR #752; CI R1 PASS.
- Spec R1 APPROVE, Schema R1 APPROVE. Three cases they named as untested were added: the volume year's words, an undo whose old number a long-removed issue now holds, and the insert's own undo after a long-removed issue came back.
- Audit R1 PASS: 13 unit and 5 browser tests fail on the old code; the AC-3 test and three others are guards, as planned. Its optional case, a second question on *Search*, was added.
- UI R1 PASS (phone-390, desktop-1280, one dark screen), with one minor point: *Drop* took a line of its own when the question had more than one answer → fixed in `globals.css`, with a browser test at 1280.
- Spec R2 (the close-out) CHANGES: that browser test also passed without the fix, since both answers fitted on one line → rewritten with a longer series so the answers take two lines, and seen failing on the old rule. R3 APPROVE.
- Verify R2 PASS (the same chain, and `add-again.spec.ts`).
- CI R2 FAIL (`plan-sheet.spec.ts:988`, w390-light): a fault already on `main`, seen only when the mouse rested on *Make a recipe*. A quiet button (`.pf-quiet`) hovered to the colour of its own words → its own hover in `globals.css`, with a browser test that hovers it and fails on the old rule.
- Verify R3 PASS (the same chain, `add-again.spec.ts` and `plan-sheet.spec.ts`).

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 3
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
