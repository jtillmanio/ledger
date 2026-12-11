---
id: TASK-250
title: 5.42 Or keep going, top down
status: In progress
depends_on: [TASK-248]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 75c42cd5
---

# TASK-250 — 5.42 Or keep going, top down

## Goal

Between books, *Or keep going* lists each next book once and names where it sits from the outside in: *Next in Cosmere › The Stormlight Archive*.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.42 Or keep going, top down (M17; owner intake 2026-12-10). D-224 (2). Depends on 2.2d (done) and 5.41 (TASK-248: with only the narrowest level followed at a finish, fewer levels point at one book). Feature F-68. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Today:** `keepGoing(userId, period, limit)` (`src/db/queries.ts`, type `KeepGoing`) answers one row per *Reading* follow from `follow_next`, and `BetweenBooks` (`src/components/BetweenBooks.tsx`) draws each as *Next in <FollowName> · n of m read* with **Start** (`StartBook`). Two levels pointing at one book list it twice, and a series never names its universe.
- **The change:** one row per book; its reason names the path outermost first, universe › series › subseries, each level the book is in and that has a page linking to it (`FollowName`, 5.9b; a subseries stays text). The count is the narrowest level's. A series in no universe reads its own name, as now. Still at most `KEEP_ROWS` rows (`src/app/books/page.tsx`).
- Design: `design/mockups.html` § `bdash` (*Or keep going*, three books with **Start**, two at 360, under the offer between books; its reason names are links). The mockup's reason line is redrawn with the path before it is built (`ui.redrawFiles`).
- Decisions: D-224, D-108, D-119. Hard rule 6.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with universe C and series S in it both followed `reading`
and both next on book X, the keep-going list holds X once with the path
C › S; a series in no universe is listed with its own name. In the
browser (0.11) at 390 and 1280px: with nothing in hand, the row reads
*Next in Cosmere › The Stormlight Archive*, each name opens its page,
axe passes.
- [ ] AC-2: Given series S with subseries W, both followed `reading` and next on book Y, the list holds Y once, its path S › W, W as text (no link), and its count W's `read / total`.
- [ ] AC-3: Given four distinct next books from four follows and the limit 3, the list holds three distinct books, in `keepGoing`'s existing order.
- [ ] AC-4: *Or keep going* meets the UX floor (`docs/04-design.md` § 10): each path name a real link with an accessible name, **Start** still named *Start <title>*, the reason line wraps rather than truncating at 360px, screenshots at 360, 390 and 1280px.

## Out of scope

- *Next in* under the book in hand (`BooksNow`), which names one follow.
- Changing what a finish follows (TASK-248) or `follow_next`'s choice of book.
- The planning sheet's reasons (5.38c).

## Files likely touched

- `src/db/queries.ts`: `keepGoing` and `KeepGoing` (one row per book, the path)
- `src/components/BetweenBooks.tsx`: the path in the reason line
- `design/mockups.html`, `design/mockups-index.md`: the `bdash` *Or keep going* reason line
- `test/books-dashboard.test.ts`: AC-1's `npm test` half, AC-2, AC-3
- `test/e2e/books-dashboard.spec.ts`: AC-1's browser half, AC-4

## Verification

- Automated: the tests above; `test/e2e/books-dashboard.spec.ts` at w390-light and w1280-light.
- Manual: in `npm run dev` with nothing in hand, the books dashboard's *Or keep going* reads *Next in Cosmere › The Stormlight Archive* on a Stormlight book, each name opening its page.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

## Plan

Approved by the owner at invocation ("approve plan with recommendations", 2026-12-11).

**Reading of the spec (the recommendation approved):** a row's reason stays `keepGoing`'s narrowest
follow (`REASON_ORDER`, one row per book as today); its path is that reason with every wider level of
the book above it, outermost first, followed or not (D-119: position is a fact, not a follow). A
subseries reason is preceded by the book's series and universe, a series reason by its universe, a
universe, author or shelf reason stands alone. No level narrower than the reason is added. The count
stays the reason's (the narrowest level's) `read / total` from `follow_next`. Order and `LIMIT` are
unchanged (AC-3).

**Steps**
1. Tests first (they fail on main): `test/books-dashboard.test.ts`, a describe *Or keep going, top
   down (5.42)*: AC-1 (C and S both Reading, next on X: one row, path C › S, S's count; a series in
   no universe: its name alone; the drawn line reads *Next in Cosmere › The Stormlight Archive · …*
   with both names links), AC-2 (S › W, W text, W's count), AC-3 (four follows, four books, limit 3:
   three distinct ids in the existing order). Update 2.2d/5.9b's keep-going render test (Mistborn is
   in Cosmere, so it now reads *Cosmere › Mistborn*).
2. `src/db/queries.ts`: `KeepGoing` gains `path: { kind; id; name }[]` (outermost first, the reason
   last); `keepGoing` left-joins the book's universe (reason subseries or series) and series (reason
   subseries) and maps them to `path`. Still one query, one wave.
3. `src/components/BetweenBooks.tsx`: the reason line draws `path`, names joined by ` › `, each a
   `FollowName` (a subseries text), then ` · n of m read`. `.keep-why` already wraps (no nowrap).
4. `test/e2e/books-dashboard.spec.ts`: `seedSaga` takes an optional universe and series name; the
   existing FEEL keep-going test seeds *Cosmere › The Stormlight Archive* (both followed Reading),
   asserts the text, two links with their hrefs, the reason not truncated (scrollWidth ≤ clientWidth),
   axe (`floor`), screenshots at every width; one small ONCE test clicks each name to its page.
5. `design/mockups.html` (`bdash`'s four *Or keep going* frames: *Next in Cosmere › Mistborn*, plus a
   notes entry) and `design/mockups-index.md` (the `bdash` row).

**Files:** the five in *Files likely touched*, plus `test/follow-next.test.ts` only if its rows need
`path` (they read id, kind and name, which stay).

**Test strategy:** AC-1 npm half, AC-2, AC-3 → `test/books-dashboard.test.ts` (new describe);
AC-1 browser half, AC-4 → `test/e2e/books-dashboard.spec.ts` (*between books, Or keep going…*, FEEL,
every width; *each path name opens its page*, ONCE).

**Risks:** the e2e budget (memory: grow only on the owner's word): the browser half extends an existing
FEEL test and adds one ONCE test. A pinned list in `etl/test_views.sql` is untouched (no view changes).

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
