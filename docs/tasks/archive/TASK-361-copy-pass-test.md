---
id: TASK-361
title: 6.71 The finished copy pass stops pinning its words to files
status: Done
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 2e7fe088
---

# TASK-361 — 6.71 The finished copy pass stops pinning its words to files

## Goal

Moving a message to a shared component no longer turns a test red over wording that was settled long ago.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.71 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Finding: `docs/review/tech-debt.md` § TD-66. Decision: D-281 (7). It retires part of the check TASK-165 and TASK-166 were accepted on (roadmap 6.27).
- **To remove** from `test/copy-pass.test.ts`: *applied rows say the new text where they live*, with its `MOVED` map, and *every screen in the index has a section or is listed not built*. **To keep:** the check on the rules in `docs/04-design.md` § 11.
- The other checks read a finished record at its own commit. Decide at plan time whether any still earns its place (proposed: keep them; they never change).

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test` passes with a finished message moved to another file, and with a
screen in `design/mockups-index.md` that `docs/review/copy-pass.md` doesn't
list; it still fails when a rule is missing from `docs/04-design.md` § 11.
- [x] AC-2: No doc or `.claude/` file still says a new screen needs a line in `docs/review/copy-pass.md`.

## Out of scope

- The wording itself, and `docs/review/copy-pass.md`'s rows.
- TD-33 (the 27 *Couldn't load* files), which this makes easier.

## Files likely touched

- `test/copy-pass.test.ts`
- any doc that names the two checks

## Verification

- Automated: `test/copy-pass.test.ts`; the PR shows the rules' check failing with one rule taken out.
- Manual: none; nothing on screen changes.

## Follow-ups

- Two comments still give the removed check as a reason: `src/components/TopEmpty.tsx:3` and `src/components/PlanSheet.tsx:66` → docs/review/tech-debt.md § What to do, in order (*No card*)
- The `musicupnext` variant's line in the copy-pass record no longer has to go with the variant → docs/tasks/TASK-271-music-start-next.md § Context
- A settled item in the Owner checklist speaks of adding a row to the copy-pass record → not tracked: settled 2026-12-16, and it is about one changed string, not a new screen
- *The rules check names a rule taken out* removes head and example together, so it doesn't show that each half is checked on its own (test audit, optional) → not tracked: the audit saw the main rules check catch each half edited alone in § 11

## Plan

Approved by the owner in the brief (2026-12-26: "approve plan with recommendations", no input needed). Claude read "no input needed" as also covering this `model: sonnet` task running in an Opus session; the owner didn't say so in as many words.

**Steps**
1. `test/copy-pass.test.ts`: remove *applied rows say the new text where they live* with its `MOVED` map, and *every screen in the index has a section or is listed not built* with `INDEX`. Remove `holdsString`'s `gap` and *the applied check's gap stops a …*: only the first check used them. Rewrite the header comment.
2. Keep the checks that read the finished record at its own commit (the recommendation in Context).
3. Keep the rules check on `docs/04-design.md` § 11, moved into a `missingRules(design)` function, and add a test that takes each rule out in turn and expects it named.
4. `docs/review/copy-pass.md`: the intro no longer says the test checks the app's text, and *Not built* says a new screen needs no line. No row changes.
5. `docs/review/tech-debt.md` § TD-66: a *Done* line, since the finding says each new mockup screen needs a line. Its own text stays as found.

**Files:** the three above and this file. No `src/`, schema or UI file.

**Test strategy**
- AC-1, a moved message and an unlisted screen: run the old and the new test file against a tree with both changes made; the old one fails, the new one passes. Then restore the tree.
- AC-1, a missing rule: *the rules check names a rule taken out of § 11*, and one run with a rule deleted from the real doc.
- AC-2: grep `docs/`, `.claude/`, `CLAUDE.md` and `design/` for the copy pass.

**Test-audit findings:** none on `test/copy-pass.test.ts`.

**Risks:** a finished message can now be reworded without this test noticing. That is D-281 (7)'s intent; the screens' own specs still name the strings they assert.

## Review log

Verify R1 PASS | Spec R1 APPROVE (note: the new test pinned whole rule lines) → fixed in 20b3fc49 | Verify R2: tsc, eslint and `copy-pass.test.ts` PASS locally, the full suites in CI | Audit R1 PASS (on 20b3fc49) | Schema, UI n/a | Close-out check APPROVE | Drift: merge as-is | CI PASS on 20b3fc49 | Accepted 2026-12-26 on the owner’s instruction in the brief (“once PR is green run accept flow”)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
