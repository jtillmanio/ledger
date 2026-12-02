---
id: TASK-169
title: 5.22 The plan opens on the quarter you're in
status: Done
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 6b45fcad
---

# TASK-169 — 5.22 The plan opens on the quarter you're in

## Goal

On this year's plan, the quarter you're in comes first and the quarters already over fold away under *Earlier this year*, so in December you don't scroll past three finished quarters to reach the one you're planning.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.22 (its **Check** is AC-1, verbatim; the Check is still *proposed*: the owner agrees it by merging or edits it first). Owner intake, 2026-12-01, at the books cutover (TASK-061): *Reorder quarters based on current date.* Not a cutover gate.
- Today: `src/app/books/plan/page.tsx` passes `capacity.quarters` (Q1–Q4) and `focus` (the quarter you're in, this year only) to `PlanQuarterRows` (`src/components/PlanQuarterRows.tsx`), which draws the focused quarter open and the others as one summary row each, in Q1–Q4 order.
- Screen: `plan` in `design/mockups.html` (`powershell -NoProfile -File scripts/screen.ps1 plan`), task 2.10 / 2.10b's frames; the feel pass doesn't draw this page. *Earlier this year* is new copy: `ui.redrawFiles` means the `plan` frame is redrawn in the same PR.
- A disclosure is a real button with `aria-expanded` (`.claude/rules/ui.md`; the pattern in `src/components/BookStatus.tsx` and `src/components/Capture.tsx`).
- **For the plan:** the plan rail (`PlanRail`) is a time axis drawn Q1 to Q4; the entry names the quarter rows only, so the rail is out of scope unless the owner says otherwise at the plan gate.
- Rules: `.claude/rules/ui.md`; the UX floor (`docs/04-design.md` § 10).

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) in the browser (0.11) at 390 and 1280px, with today 2026-12-01: the 2026 plan shows Q4 first and Q1–Q3 behind a closed *Earlier this year* button that opens them in order, with `aria-expanded` following; the 2027 plan shows Q1–Q4 in order; axe passes.
- [x] AC-2: Given today is in Q2 of this year, then the plan shows Q2, Q3, Q4 in that order and *Earlier this year* holds Q1 alone; given today is in Q1, no *Earlier this year* button is drawn.
- [x] AC-3: Opening a quarter inside *Earlier this year* works as a quarter row does today (its rows, *Plan this quarter…*), and the quarter you're in is still the one drawn open on load.
- [x] AC-4: The plan page meets the UX floor (`docs/04-design.md` § 10): the *Earlier this year* button is a real button with a name, at least 44px tall on the phone, focus stays on it when it opens and closes, and screenshots at each `ui.viewports` width.

## Out of scope

- The plan rail's column order (a time axis; see Context).
- The quarter's room or capacity figures: 5.21 (TASK-168).
- The warning line on the quarter you're in: 5.27 (TASK-174).
- Any other year than the one you're in.

## Files likely touched

- `src/components/PlanQuarterRows.tsx`: the order and the *Earlier this year* group
- `src/app/books/plan/page.tsx`: what it passes (the quarters, `focus`)
- `src/app/globals.css`: the group's styling, with tokens only
- `test/e2e/plan-rail.spec.ts` or a new `test/e2e/plan-quarters.spec.ts`: AC-1, AC-2
- `design/mockups.html`, `design/mockups-index.md`: the `plan` frame redrawn (`ui.redrawFiles`)

## Verification

- Automated: a browser spec for AC-1 and AC-2 with today fixed, at 390 and 1280px, with axe; `test/plan-page.test.tsx` still passes.
- Manual: open `/books/plan` in December → expected: Q4 first, *Earlier this year* closed; open it → Q1, Q2, Q3 in order.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- A browser run can't fix the server's "today", so the browser half of the Check reads the real Eastern day (its Q1 branch runs only January to March); the page test pins 2026-12-01, 2027-05-10 and 2027-02-10 → not tracked: a server test clock would put a test hook on the production date path, and no task has needed one; the pinned page render covers every case

## Plan

Approved 2026-12-02 by the owner with the recommendations below (run on Opus at the owner's word).

**Steps**
1. `src/lib/plan-rail.ts`: `quarterGroups(quarters, focus, current)` → `{ ahead, earlier }`. In the year you're in (`current`), `ahead` is the quarter you're in and the later ones, `earlier` the ones before it, both Q-ascending; any other year, `ahead` is all four and `earlier` is empty.
2. `src/components/PlanQuarterRows.tsx`: a new `current` prop. Draw `ahead` as today (one open, the rest summary rows), then, only when `earlier` is non-empty, the *Earlier this year* disclosure: a real `<button aria-expanded aria-controls>` with a chevron, starting closed, and a panel (`hidden` while closed) that draws `earlier` with the same quarter renderer, so a quarter opened in it behaves as any quarter row does (its rows, **Move**, *Plan this quarter…*; focus moves to its heading as now). Toggling the group doesn't touch `open`, so focus stays on the button. The room row stays last.
3. `src/app/books/plan/page.tsx`: pass `current={year === thisYear}` (it already computes `focus`).
4. `src/app/globals.css`: `.plan-earlier` and its button with tokens only, 44px tall at every width, as a summary row is; the chevron turns when open; a focus ring.
5. Tests (below), then `design/mockups.html` (a new phone frame for this year in December: Q4 open, *Earlier this year* closed, plus a notes bullet) and `design/mockups-index.md` (the `plan` line names it).

**Files**: the five in *Files likely touched*, plus `src/lib/plan-rail.ts` (the pure split, so AC-2 is a unit test), `test/plan-rail.test.ts`, `test/plan-page.test.tsx` (not listed: its summary-order assertion changes, since Q1 of the year you're in now sits in the group), and a new `test/e2e/plan-quarters.spec.ts`; and (revision 1, after Verify R1) `test/e2e/shard-times.json`, the new spec's recorded time, so the shard plan stays balanced (`test/e2e-shards.test.ts`; as 1.17c did); and (revision 2, spec-reviewer R1) `test/e2e/plan-rail.spec.ts`, whose error-state test waited for this year's first summary row, which in Q4 is hidden in the closed group: it waits for the open quarter's heading instead. 11 files, UI only, no schema: one task, not split (most are tests and the mockup).

**Test strategy**
- AC-1: `test/plan-page.test.tsx` renders the real page with `today` fixed at 2026-12-01: 2026 draws Q4 first, *Earlier this year* `aria-expanded="false"` over a `hidden` panel holding Q1–Q3 in order; 2027 draws Q1–Q4 in order with no button. The browser half (`test/e2e/plan-quarters.spec.ts`, 390 and 1280px, `@at-w390-light`): the server's clock can't be fixed in a browser run, so the spec reads the real Eastern day (today 2026-12-02, which is AC-1's case): this year's quarter first, the button closed, opening shows the earlier quarters in order with `aria-expanded` following, closing hides them; next year Q1–Q4 in order; axe.
- AC-2: `quarterGroups` unit tests in `test/plan-rail.test.ts` (Q2: [2,3,4]/[1]; Q1: [1,2,3,4]/[]; Q4; another year); the page test at 2027-05-10 (Q2) and 2027-02-10 (Q1: no button).
- AC-3: the browser spec opens a quarter in the group: its heading takes focus and *Plan this quarter…* shows; on load the open quarter is this one.
- AC-4: the browser spec: the button's name, 44px at 390, focus stays on it after each toggle, and a screenshot at each of the six `ui.viewports` widths; ui-verifier walks it.

**Risks / open questions**: the browser spec can't pin 2026-12-01 on the server (no test clock; adding one is out of scope); the page test pins it, and the spec asserts against the real date, so in Q1 it checks that no button is drawn. The rail stays Q1–Q4 (Context).

**Follow-ups**: none found at plan time.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 FAIL(1) (`test/e2e-shards.test.ts`: 8-shard balance 1.034, the new spec had no recorded time) → `shard-times.json` (revision 1) | Verify R2 PASS (143 files, 2981 tests) | touched specs (plan-quarters, plan-rail) in w390-light PASS 35/35
- Spec R1 CHANGES (FAIL: `plan-rail.spec.ts:660` waited on a summary row hidden in Q4; PLAN GAP) → fixed (revision 2) → Spec R2 APPROVE
- Audit R1 PASS (every AC PROVEN; Q1 and next-year cases are guards for unchanged behaviour)
- UI R1 PASS (six widths light, 390 and 1280 dark; AC-2 not reachable live in Q4, covered by the page tests; screenshots in the session scratchpad)
- CI R1 FAIL (e2e 4/10: `mockup-tablet.spec.ts:437` and `:467`, w1280-light: the new `plan` phone frame's bar had no Settings gear) → gear restored; mockup-tablet in w1280-light 57/57, the mockup's vitest readers 183/183 | CI R2 PASS (6397cbab: every shard, check, Vercel) | Drift: merge as-is (0 behind)
- Accepted by the owner's standing instruction for this run ("once PR green, run accepted flow"), 2026-12-02

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2 (spec), 1 (audit), 1 (UI)
- First-pass AC FAILs: 0 (one regression in an existing spec, found by spec-reviewer R1)
- Plan revisions after approval: 2 (shard-times.json; plan-rail.spec.ts)
