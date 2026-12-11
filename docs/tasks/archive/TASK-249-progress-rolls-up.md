---
id: TASK-249
title: 5.41 Follow the narrowest thing you're reading (2 of 2) — Progress rolls up to the outermost holder
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: e575a5d1
---

# TASK-249 — 5.41 Follow the narrowest thing you're reading (2 of 2) — Progress rolls up to the outermost holder

## Goal

On `/progress`, everything you're reading appears under the universe or series that holds it (Cosmere with Stormlight inside, Discworld with its subseries inside), each row saying in words what kind of thing it is.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.41 Follow the narrowest thing you're reading; what holds it rolls up (M17; owner intake 2026-12-10). D-224 (1), **amends D-119**'s same-section nesting. Depends on 5.12, 2.2h, 5.38b (all done). Feature F-69. Its **Check:** is the contract; the owner agrees it by merging or edits it first. TASK-248 is the other half (a finish follows only the narrowest level).
- **Today:** `progressRows` (`src/db/queries.ts`) lists each books level from its own follow (`reading` with a book left → *In the middle of*, `tracking` part-read → *On hold*, all read → *Completed*) and gives a row a parent only when the parent is listed in the same section (the final `LEFT JOIN listed p ON p.section = l.section`). So Discworld (`tracking`, On hold) leaves its subseries (`reading`, 5.38b) standing alone, and Cosmere (`tracking`) is only in the collapsed On hold group.
- **The change:** the row is the outermost thing holding something you follow *Reading*. A universe holds its series by the existing `series_universe` majority rule; a series holds its subseries. What it holds is nested beneath it with its own `read / total`, whatever its own follow; a parent's section is the most active of what it holds (*In the middle of*, then *On hold*, then *Completed*). Derived from the follows beneath it, never from reads (D-108) and never stored (hard rule 2). A parent's own follow still decides only its `next` (`follow_next`).
- **Kind in text:** each row names its kind, *Universe*, *Series*, *Series · 6 subseries*, as the grey kind badge `ProgressRows` already draws, never on hover alone (design § 10).
- **Asked at the plan gate (the roadmap's Stop and ask):** whether a parent set *Not following* (`off`) still shows as the row holding a child (proposed yes: structure, not a suggestion).
- Design: `design/mockups.html` § `progress` (rows nest, the grey kind badge, *On hold* collapsed); the mockup draws the rolled-up rows at 390, 768 and 1280px before it is built (`ui.redrawFiles`). STYLE_GUIDE §17.7. Screen inventory `design/mockups-index.md` § `progress`.
- Decisions: D-224, D-119, D-109, D-108, D-118. Hard rules 2, 4, 6.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim. This part proves the `progressRows` half of the `npm test` clause and the browser half. TASK-248 proves the finish clauses): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with universe U `tracking` holding series S followed
`reading` (book 1 read, book 2 To read), and series D `tracking` holding
subseries W followed `reading` (one book read, one To read),
`progressRows` lists U under *In the middle of* with S nested beneath it,
and D with W nested beneath it, and neither S nor W stands alone;
finishing a book in subseries W2 of series D2 in universe U2, none
followed, writes a `reading` follow for W2 only; finishing a standalone
in U2 follows U2; a series followed by hand keeps its follow through a
finish in its subseries. In the browser (0.11) at 390 and 1280px: each
row names its kind in text, a nested row sits inside its parent's row,
axe passes.
- [x] AC-2: Given AC-1's fixture plus series T in U, `tracking` with one book read and one To read, then T is nested under U (not in *On hold*), and U's section is *In the middle of*.
- [x] AC-3: Given universe V whose only series R is completed (every book read) and nothing in V followed `reading`, then V and R are under *Completed* exactly as today.
- [x] AC-4: A series holding subseries reads *Series · n subseries* with n its live subseries; a universe reads *Universe*; a series in no universe with no subseries reads *Series*.
- [x] AC-5: `/progress` meets the UX floor (`docs/04-design.md` § 10): the nested rows are inside their parent's list item, every row's name is a link where it has a page and text where it hasn't (a subseries), contrast and targets as the page has them, nothing resolves to `--danger`, screenshots at 390, 768 and 1280px.

## Out of scope

- What a finish follows (TASK-248).
- The *Waiting for the next one* group (5.43, TASK-252).
- Comics runs and tracks, which have no levels.
- Changing any stored follow row.

## Files likely touched

- `src/db/queries.ts`: `progressRows` (the parent link and section roll-up) and `ProgressRow`'s kind label data
- `src/components/ProgressRows.tsx`: nesting whatever the parent's own state, the kind text
- `src/app/globals.css`: only if the nested row needs a rule it lacks
- `design/mockups.html`, `design/mockups-index.md`: the `progress` frames redrawn
- `test/progress-page.test.ts`: AC-1's `progressRows` clauses, AC-2 to AC-4
- `test/progress-rows.test.tsx`: the kind text and nesting markup
- `test/e2e/progress.spec.ts`: AC-1's browser half, AC-5

## Verification

- Automated: the tests above; `test/e2e/progress.spec.ts` at w390-light and w1280-light.
- Manual: in `npm run dev` on the development copy, open `/progress?medium=books` → Cosmere is a row with The Stormlight Archive inside it; Discworld is a row with its subseries inside it; no subseries stands alone.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- `docs/02-architecture.md`'s `/progress` route row still says rows nest under a parent (D-119) without the roll-up: name the outermost holder of a *Reading* follow as the row (D-224) (approved at plan) → docs/02-architecture.md § 5. Routes and data access
- TASK-252 (*Waiting for the next one*) reads `progressRows`, whose sections are now a tree's (the most active of what the outermost holder holds): it decides where a waiting series inside a rolled-up universe goes (approved at plan) → docs/tasks/TASK-252-progress-waiting.md § Context
- The development copy has no *Reading* follow, so the manual step's Cosmere › Stormlight and Discworld › subseries can't be seen there (ui-verifier; the dev copy shows Cosmere, Discworld and the rest in *On hold*, correctly) → not tracked: the owner's preview walk reads production's follows; `npm run db:refresh` brings them to development when the owner wants
- A nested subseries row has no chevron column, so its meter and `read / total` sit about 14px further right than its parent's (ui-verifier, at 768 and 1280) → not tracked: unchanged by this task (a row with no page has never drawn a chevron, task 5.12), and the mockup draws it so
- *Series · 1 subseries* reads with the plural noun (ui-verifier) → not tracked: "subseries" is its own plural

## Plan

Approved 2026-12-11 (owner: "approve plan with recommendations"; the plan-gate question answered as proposed: a parent set *Not following* still shows as the row holding a child).

**Steps**
1. `progressRows` (`src/db/queries.ts`), still one read-only statement: each books level keeps today's own section (`book_rows`). Each hierarchy row carries its holders: a series its universe (`series_universe`, the majority rule), a subseries its series and that series' universe. A row whose own section is *middle* pulls its holders in, whatever their follow (`off` included). Every shown row's parent is its nearest shown holder (no same-section condition, amending D-119 per D-224), its root the outermost shown holder; the tree's section is the most active of its members' own sections (middle, then on hold, then completed) and every member takes it. `next` only from `follow_next` and only when the section is *middle*; `finishedMonth` only when *completed*. New `ProgressRow.subseries`: a series' live subseries (a `book_subseries` with a live book), 0 for any other kind. Authors, shelves, runs and tracks unchanged.
2. `kindLabel(row)` in `src/lib/progress.ts`: *Universe*, *Series*, *Series · n subseries*, *Subseries*, *Author*, *Shelf*, *Run*, *Track*. `ProgressRows.tsx` draws it in the grey `.prog-kind` badge; the nesting markup (`li > ul.prog-kids > li`) is unchanged.
3. `design/mockups.html` § `progress`: the phone, tablet and desktop frames draw the rolled-up tree (a universe at *Tracking* holding a series at *Reading*, a series holding a subseries) with the kind text; the notes say the outermost holder is the row (D-224). `design/mockups-index.md` § `progress` the same.
4. Tests, written first (below), then `verify.full`.

**Files**
- `src/db/queries.ts`: `progressRows`' roll-up, `ProgressRow.subseries`
- `src/lib/progress.ts`: `kindLabel`
- `src/components/ProgressRows.tsx`: the kind text
- `design/mockups.html`, `design/mockups-index.md`: the `progress` frames redrawn (`ui.redrawFiles`)
- `test/progress-page.test.ts`: AC-1 (`progressRows` clauses), AC-2, AC-3, AC-4's count; the two D-119 same-section tests rewritten to the roll-up
- `test/progress-rows.test.tsx`: AC-4's text per kind
- `test/progress-lib.test.ts` (not in Files likely touched): its row helper gains `subseries`
- `test/e2e/progress.spec.ts`: the fixture universe moves to *Tracking* so the nest test proves the roll-up; kind text; AC-1's browser half and AC-5 through the existing FLOOR tests (every width, axe) and screenshots. No new browser tests (the suite budget).

**Test strategy**
- AC-1: `progress-page.test.ts` "the Check: U tracking holds S reading, D tracking holds W reading…"; browser: `progress.spec.ts` "a series nests beneath the universe…" and the FLOOR floor test (390 and 1280 in CI's full run).
- AC-2: `progress-page.test.ts` "a tracking series beside a reading one nests under the universe, not On hold".
- AC-3: `progress-page.test.ts` "a universe whose only series is completed, nothing reading: both Completed, as today".
- AC-4: `progress-page.test.ts` "subseries counts live subseries"; `progress-rows.test.tsx` "each row names its kind in text".
- AC-5: `progress.spec.ts` FLOOR tests (axe, contrast, targets, nothing red, screenshots at each width); `progress-rows.test.tsx` link vs text.

**Plan revision 1 (after review):** `src/app/globals.css` (named in Files likely touched, "only if the nested row needs a rule it lacks"): `.prog-item .rh` wraps, so a long kind (*Series · 1 subseries*) drops beneath a nested row's name at 360px instead of squeezing it onto three lines. Found when the browser fixture's PART gained a subseries (the spec review's note that no fixture drew the longest kind); the skeleton-size test now measures the run and the shelf, whose headers stay on one line. A unit test for a subseries skipping an undrawn series to nest under the universe (the schema review's note) joined `test/progress-page.test.ts`.

**Risks**: a completed series inside a universe that is on hold or in the middle now sits under it, off the *Completed* tab (the roadmap's "whatever its own follow" and "most active of what it holds"). Size: 9 files, no schema; kept whole (four are tests, two the mandated redraw).

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS (3602 tests; progress.spec.ts w390/w360 19 passed) | CI R1 PASS (4a2ac46c, every shard) | Claude PR review: no issues
- Spec R1 CHANGES (close-out only: Follow-ups bullets lacked destinations; every AC PASS) | Schema R1 APPROVE (3 MINOR: no skip-level test, taken; no index on books.subseries_id, negligible; own section not exposed, intended)
- Plan revision 1 (the long kind wraps beneath the name; skip-level unit test) | progress.spec.ts R2 FAIL (skeleton size at w360: PART's name squeezed) → fixed | Verify R2 PASS (3603) | CI R2 PASS (1fedec1d, every shard)
- Audit R1 PASS (every AC PROVEN; AC-3 and "only Reading pulls" GUARD by design; the wrap's name-height check DISCRIMINATING, 72px at base)
- UI R1 PASS on what the dev copy shows (360–1280: kind words, nesting, links, no scroll, wrap, axe 0, ~0.5 s); the manual step's Reading case not showable there (no Reading follow in development) → owner's preview walk
- Spec R2 APPROVE (the round-2 diff, plus the close-out follow-ups check: 2 placed, 3 not tracked, no ticks due); schema not re-run (no `src/db/` change since its APPROVE)
- Drift R1 update first (behind 2; main changed test/e2e/helpers.ts) → rebased on 88b3272d, which accepted TASK-248 (#461): 5.41 ticked in the roadmap and the task list | Verify R3 PASS (3603; progress.spec.ts 19 passed) on the rebased head | CI R3 PASS (c052d6c6, every shard) | Drift R2 merge as-is
- Accepted 2026-12-11 on the owner's standing instruction for this run ("run accepted flow once PR is green"); the owner's preview walk is still theirs before merging

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2 (spec), 1 (schema, audit, UI)
- First-pass AC FAILs: 0
- Plan revisions after approval: 1
