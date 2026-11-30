---
id: TASK-164
title: 6.27 Plainer words on every built screen (1 of 3) — the proposals
status: Review
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 583039d
---

# TASK-164 — 6.27 Plainer words on every built screen (1 of 3) — the proposals

## Goal

Every user-facing string on the built screens is listed beside a plainer version, under written rules, for the owner to mark before anything changes.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.27 Plainer words on every built screen (M21 in `docs/06-tasklist.md`). Feature F-44. Its **Check:** is AC-1, verbatim; proposed in PR #342 and agreed when it merged (2026-11-25).
- Owner intake, 2026-11-24 (*overall wording review: less fluffy, more direct*).
- **Split, 1 of 3.** This part writes `docs/review/copy-pass.md` and changes no string; TASK-165 applies the owner's marks to the books screens, TASK-166 to comics, the shared screens and the rules.
- **What the file holds.** At the top, the rules the pass applies (say what happens; cut asides and adverbs; one sentence where there were two; keep the words the data model uses: Someday, On deck, Unlisted, Parked). Then one table per screen, by `design/mockups-index.md`'s screen IDs: the string, where it lives (`file:line`), the proposal, and a blank *mark* column (*keep*, *take*, or *edit:* with the owner's text). Strings the mockup draws are cited there too (`design/mockups.html` is the copy authority, CLAUDE.md).
- **Where strings live.** `src/app/**` and `src/components/**` (headings, empty states, toasts, menus, sheets, Settings), and the aria names that repeat visible text. Test specs that name strings are listed per string, so TASK-165 and TASK-166 know what moves with each.
- Rules: `.claude/rules/ui.md`. Design: `docs/04-design.md` § 11. Interface; `design/STYLE_GUIDE.md` is protected (changes only with the owner's permission).

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the file and its marks column, TASK-165 and TASK-166 the changes):
`docs/review/copy-pass.md` lists every changed string with its old and new
text and the owner's mark; no string marked *keep* changed; every accepted
string is in `design/mockups.html` where it draws it; the browser suite
passes; the rules are in `docs/04-design.md` § 11.
- [x] AC-2: Given `docs/review/copy-pass.md`, every row names a `file:line` that holds that string on the branch's `main` base (a script or test greps each), and every built screen in `design/mockups-index.md` has a table or a line saying it has no strings to change.
- [x] AC-3: No file under `src/` or `design/` changes in this task's PR.
- [x] AC-4: The rules at the file's top are each one sentence, with one before → after example from the table.

## Out of scope

- Changing any string (TASK-165, TASK-166).
- Screens not built yet (watch, music, games).

## Files likely touched

- `docs/review/copy-pass.md` — new.
- `test/copy-pass.test.ts` — new: every cited `file:line` holds its string (AC-2).

## Verification

- Automated: `test/copy-pass.test.ts`.
- Manual: the owner reads the file and fills the *mark* column → expected: every row marked before TASK-165 starts.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- TASK-165 should know that the rows are pinned to `583039d` and checked there, so applying a mark leaves the String, Where and Base alone. *Specs* is a text match to confirm, and a `design/STYLE_GUIDE.md` cite needs the owner's permission → docs/tasks/TASK-165-copy-pass-books.md § Context
- TASK-166 needs the same note, and that some of its rows cite `src/lib/` and API routes → docs/tasks/TASK-166-copy-pass-comics-shared.md § Context
- Rows under `universes`, `thisorthat`, `moveplan`, `rebalance` and `planmonth` are in neither split's screen list: an open question for TASK-165's plan → docs/tasks/TASK-165-copy-pass-books.md § Context
- The `/watch` placeholder's two lines (*Nothing to watch yet.*, *Save to inbox*) are not proposed → not tracked: task 8.7 redraws `/watch`, and watch is out of this task's scope
- The test-auditor's advisories, a cite up to 3 lines early passing and a section with no rows needing its "No strings to change" line → not tracked: done in this PR (both checks added to `test/copy-pass.test.ts`)

## Plan

Approved by the owner 2026-11-30, with two answers: a row only for a string
with a proposed change, plus a line per screen counting the strings reviewed
and kept; and this worktree's own test database, `ledger_test_4` (created).

**Steps**
1. Inventory, with a throwaway script in the session's scratchpad (never
   committed): JSX text, string props (`aria-label`, `title`, `placeholder`,
   toast and error text) and user-facing literals in `src/app/**` and
   `src/components/**`, with `file:line`; grouped by `design/mockups-index.md`
   screen ID.
2. Built vs not built: one section per built screen; every other ID in one
   *Not built* list, so each ID in the index is accounted for.
3. `docs/review/copy-pass.md`: the rules at the top, each one sentence with one
   before → after example from the tables (AC-4); the base commit the line
   numbers refer to (`583039d`); one table per screen,
   `# · String · Where · Proposal · Specs · Mark`, *Where* naming every
   `file:line` (the mockup's line too where it draws the string), *Mark* blank
   (*keep*, *take*, *edit:* …). `…` in a string stands for an interpolated
   value. Under each table, a line counting the strings reviewed and kept.
4. `test/copy-pass.test.ts` (AC-2, AC-4): parse the tables; each cited
   `file:line` holds its string in `git show <base>:<file>` (whitespace
   collapsed, entities decoded, the fragments around each `…` in order, in
   that line and the next 3); every index ID is a section or in *Not built*;
   every mark cell is blank or *keep* / *take* / *edit:*; every rule is one
   sentence with a `→` example. Pinning to the base keeps a later UI PR that
   shifts lines from turning `main` red (CI's `tests` job checks out with
   `fetch-depth: 0`).
5. AC-3: `git diff --name-only origin/main...HEAD` names nothing under `src/` or
   `design/`.

**Files**
- `docs/review/copy-pass.md` — new: the rules and the proposals.
- `test/copy-pass.test.ts` — new: AC-2 and AC-4.

**Test strategy**
- AC-1 (this part: the file and its blank marks column): `test/copy-pass.test.ts`
  › *every row has a mark cell*; the owner's marks are the manual step.
- AC-2: `test/copy-pass.test.ts` › *every cited file:line holds its string at the
  base* and › *every screen in the index has a section or is listed not built*.
- AC-3: the diff check above, recorded in the PR.
- AC-4: `test/copy-pass.test.ts` › *every rule is one sentence with a before → after
  example from the tables*.

**Risks**: volume (~21k lines of UI, proposals by hand); a string split across
JSX lines (the 4-line window); a string drawn only in the mockup (cited with its
app twin, or not at all when the app has none).

**Follow-ups**: none at plan.

**Plan revision 1 (spec review R1, owner's standing "go with recommendations",
2026-11-30).** Roadmap 6.27 says every user-facing string on the built screens,
which is wider than this file's Context (`src/app/**`, `src/components/**`), and
the roadmap wins (D-1). The inventory also covers the strings the screens show
from `src/lib/` (review lines, the Calibre log's headings, toasts), with rows
under the screen that shows them, and the design files the feel pass draws
(`design/Ledger Feel Review.dc.html`, `design/LedgerDesktop.dc.html`,
`design/STYLE_GUIDE.md`) are cited beside `design/mockups.html`. Same two files.

## Review log

- Verify R1 PASS (750c320) | CI R1 PASS (every area, 10 shards) | Claude PR review: no issues
- Spec R1 CHANGES (label grammar in src/lib, the Staged heading, the src/lib sentence, the feel-pass note in a proposal; spec gap: src/lib strings) → plan revision 1 → Verify R2 PASS | CI R2 PASS (7c2e17a) | Spec R2 APPROVE
- Audit R1 PASS (advisories: a cite up to 3 lines early passed; a section with no rows unchecked) → both checks added → Verify R3 PASS (b9de880)
- Schema review: n/a (no schema, query or ETL change). ui-verifier: n/a (no UI change)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 2 (spec), 1 (audit)
- First-pass AC FAILs: 1 (AC-1, partial: src/lib strings and two rule-4 words missed)
- Plan revisions after approval: 1
