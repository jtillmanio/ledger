---
id: TASK-179
title: 6.37 Covers on the books Done tab
status: Review
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 101ee198
---

# TASK-179 — 6.37 Covers on the books Done tab

## Goal

Every row on the books Done tab, the years' and *Stopped*'s, shows the book's cover before its title, as a Library row does.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.37 (its **Check** is AC-1, verbatim; the Check is still *proposed*: the owner agrees it by merging or edits it first). Owner intake, 2026-12-02: *Covers on Done page in status.*
- Today: `/books/status?tab=done` (`src/app/books/status/page.tsx`, 1.9, 5.5) draws its rows with `StatusBookRow` (`src/components/StatusBookRow.tsx`), which has no cover, and `booksDone` (`src/db/queries.ts`) doesn't read `cover_url`. The Library's rows draw `RowCover` (`src/components/Cover.tsx`, 4.3): a fixed 28×42 box, the small copy (D-192, `coverSrc`, `src/lib/covers.ts`) once it loads, the book's initials (`bookInitials`) without one, the placeholder with *Show covers* off or data reduced (4.3b).
- The tab can list more than a thousand books, so the covers load lazily and the performance budget holds (`docs/02-architecture.md` § 7. Non-functional requirements, *Performance*; bytes, requests and CLS per route are gated).
- **For the plan:** `StatusBookRow` also draws In flight's and Up next's rows. The entry keeps theirs as they are; say at plan time if they should match (a prop on the row, on for Done only, keeps them unchanged).
- Screen: `status` in `design/mockups.html` (books *Done* at 360 with *Stopped* open); its Done frames gain the cover (`ui.redrawFiles`).
- Test pattern: `test/e2e/covers.spec.ts`, `test/e2e/covers-reduced-data.spec.ts`, `test/status.test.ts`.
- Rules: `.claude/rules/ui.md`; the UX floor (`docs/04-design.md` § 10).

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) `npm test`: `booksDone` returns each book's `cover_url`. In the browser (0.11) at 390 and 1280px, light and dark: every Done row, *Stopped* included, has a 28×42 cover box before its title, holding the image for a book with a cover and its initials for one without; with *Show covers* off every box is the placeholder; axe passes.
- [x] AC-2: The Done tab's images load lazily (expected: an image below the fold has `loading="lazy"` and is not requested until it is scrolled near), and no row moves when a cover arrives (expected: CLS on the tab unchanged within the route's budget).
- [x] AC-3: In flight's and Up next's rows are unchanged unless the plan gate decided otherwise (expected: no cover box in them).
- [x] AC-4: The Done tab meets the UX floor (`docs/04-design.md` § 10) for what this adds: the cover is decorative (`alt=""`, the title still the row's name), and screenshots at each `ui.viewports` width.

## Out of scope

- Covers on In flight and Up next (a plan-gate question, see Context).
- The comics Done tab.
- Fetching covers a book lacks (4.1, 4.2's backfill).

## Files likely touched

- `src/db/queries.ts`: `booksDone` reads `cover_url`
- `src/components/StatusBookRow.tsx`: `RowCover` before the text, on for Done
- `src/app/books/status/page.tsx`: pass the cover to the Done and *Stopped* rows
- `test/status.test.ts`: AC-1's `booksDone` half
- `test/e2e/covers.spec.ts` or `test/e2e/status.spec.ts`: AC-1's browser half, AC-2, AC-3
- `design/mockups.html`, `design/mockups-index.md` (`status` Done frames; `ui.redrawFiles`)

## Verification

- Automated: `test/status.test.ts` checks `booksDone`'s `cover_url`; a browser spec at 390 and 1280px, light and dark, with axe, for the boxes, the initials, *Show covers* off and lazy loading.
- Manual: open `/books/status?tab=done` → expected: covers before each title, initials where a book has none, *Stopped* the same.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Every route's loading skeleton should draw what its loaded screen draws (cover boxes, each text line at its size), app-wide; owner at the plan gate, 2026-12-04: *skeleton blocks before loading … for all loaded text on the app too (probably a different task)* → docs/05-roadmap.md § 6.39 (new) (approved at plan)
- `scripts/screen.ps1` and `scripts/screen.sh` print CSS instead of the screen for `status`, `follow`, `finishoffer` and `thisorthat`, and cut `bdash` after its first inner section → docs/05-roadmap.md § 6.40 (new)
- `test/e2e/status.spec.ts` › the loading-skeleton tab strip test read a null `boundingBox` once in a local multi-file run; it passed 12 repeats, the whole file and CI → docs/05-roadmap.md § 6.39 (new)
- The AC-2 layout-shift assertion has no positive control (test-auditor note) → not tracked: the lazy-loading half fails without the change, and the UI walk measured a 0.0002 shift with the first rows' tops unchanged as covers arrived
- `test/e2e/shard-times.json` needed the new spec's time → not tracked: done in this PR (plan revision)

## Plan

Approved 2026-12-04 at the plan gate. The owner widened it there: **In flight's and Up next's `StatusBookRow` rows get the cover too** (Context's plan-gate question; AC-3's *unless the plan gate decided otherwise* is this decision), and **the route's loading skeleton draws the cover box**.

**Steps**

1. **Query.** `booksDone` selects `b.cover_url` and `DoneBook` gains `cover_url: string | null`; `booksInFlight` does the same (`FlyingBook`). `booksUpNext` already selects it (its quarter rows draw `ArtCover`).
2. **Row.** `StatusBookRow` draws `RowCover` (28×42; the image, else `bookInitials(title)`) first, the text in `.rb` after it, the `action` (In flight's *Finished*) still at the end in `.row-verbs`. Every caller passes a book with `cover_url`, so the box is on every row it draws: In flight, Up next's On deck and bare-year rows, Done's years and *Stopped*. The lazy small copy, *Show covers* and reduced data are `CoverImage`'s, unchanged.
3. **Page.** `src/app/books/status/page.tsx` passes nothing new beyond the books (they carry `cover_url`); only touched if a type needs it.
4. **CSS.** `src/app/globals.css`: the cover row's layout (flex, `.75rem` gap, top-aligned, the box at `margin-top:.125rem` as `.book-row > .rcv`), ordered or specific enough to win over `.rows .row:has(> .row-verbs)`; tokens only.
5. **Skeleton.** `src/app/books/status/loading.tsx` draws `BookRowsSkeleton` (the 28×42 `--sunk` box, title, sub-line, control) in place of `RunRowsSkeleton`; check `test/loading-states.test.tsx` and `status.spec.ts`, which import it.
6. **Mockup.** `design/mockups.html`: a `cv rc ph` box before each title in the books In flight frames, Up next's On deck and year-lane rows, and both books Done frames at 360 (*Stopped* open; *Listened*), and a notes line; `design/mockups-index.md`'s `status` entry says so.

**Files** (9; the split threshold is 8, kept whole because two are the mandated redraw pair, `ui.redrawFiles`): `src/db/queries.ts`, `src/components/StatusBookRow.tsx`, `src/app/books/status/page.tsx` (only if needed), `src/app/globals.css` (not in Files likely touched: the row's layout), `src/app/books/status/loading.tsx` (not listed: the owner's skeleton ask), `test/status.test.ts`, `test/e2e/status-covers.spec.ts` (new, `// @area: books`), `design/mockups.html`, `design/mockups-index.md`.

**Revision 1** (2026-12-04, owner approved in session): one line in `test/e2e/shard-times.json` for the new spec (`w390-light|status-covers.spec.ts`), since without a recorded time the shard planner prices it in every project and `test/e2e-shards.test.ts`'s balance check fails. `test/loading-states.test.tsx` is changed as the test strategy says.

**Test strategy**

- AC-1 (query half): `test/status.test.ts` › "booksDone and booksInFlight return each book's cover_url": a Read book with a cover, one without (null), a DNF with a cover, a Reading book with a cover.
- AC-1 (browser half) + AC-3 + AC-4: `status-covers.spec.ts`, one `@at-w390-light` test setting its own viewports (390, 1280) and themes (light, dark): every Done row, *Stopped* opened, has a 28×42 `.rcv` left of its title, `<img alt="">` (lazy) for a cover, initials without; the title link is still the row's name; In flight's row and an On deck row carry the box too; axe (the AXE list `covers.spec.ts` uses) and screenshots.
- AC-1 (*Show covers* off): a second `@at-w390-light` test: cookie `ledger_covers=off`, every Done box the placeholder with its initials, no `img`, zero image requests.
- AC-2: a third `@at-w390-light` test with ~60 old dated Done books with covers: the bottom row's image is `loading="lazy"` and not asked before a scroll; scrolled end to end with the covers held 150 ms, the layout shift stays under 0.1. (Lighthouse loads `/books/status` on In flight, so this is the Done tab's CLS check; say so in the PR.)
- Skeleton: `test/loading-states.test.tsx` (existing) extended, if it doesn't already, so `/books/status`'s loading shell draws `.sk.rcv` boxes.
- Manual: ui-verifier at every `ui.viewports` width, light and dark: the three tabs and the loading shell.
- Seeds use `e2e-sc-` ids, removed in `afterAll` (one worker, not parallel). Suite growth: three single-project tests; main is over D-161's ceiling, so the PR likely needs the owner's `e2e-growth` label (ask, never add).

**Risks / open questions**

- Hydration cost: each row's `CoverImage` is a small client component; Done can draw hundreds. The spine already draws 381; acceptable, and the images stay lazy.
- Vercel: covers come from wsrv.nl (D-192), never Vercel's image optimisation, and another origin, so the route's request budget doesn't move (D-142). `CoverImage` is already in the page's JS (Up next's quarter rows, Listen next), so no JS growth; the HTML gains one small `<span>` with initials per row.
- Existing `status.spec.ts` tests that read a row's structure (`.row-text`, `article.row .row-title`) may need their locators checked, not their assertions.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 FAIL(2: shard balance with the new spec untimed; `eslint-ignores` timed out under load, passes alone) → revision 1 → R2 PASS (vitest 3063 passed, 11 skipped; views ok; ETL 429)
- Local browser, w390-light: `status-covers.spec.ts` 4/4; `status.spec.ts` with its neighbours 65/66 (the skeleton tab strip, one null `boundingBox`), then 12/12 repeats and the file 43/43
- CI R1 PASS on 388f5c5a (run 47389052506: all ten shards, `tests`, `e2e-budget`); Vercel pass; Claude's PR review no issues; Lighthouse switch off
- Spec R1 APPROVE | Schema R1 APPROVE | Audit R1 PASS | UI R1 PASS (all six widths, light and dark; development database: To read → Reading and → DNF on one book, both undone)
- Drift R1 update first (behind 1, #407; conflicts in `docs/06-tasklist.md` and `shard-times.json`, both sides' entries kept; shared e2e code changed) → rebased | Verify R3 PASS (vitest 3065 passed, 11 skipped; ETL 429; `status-covers.spec.ts` 4/4) | CI R2 PASS on 6e62e86f (run 47413421857: all ten shards, `tests`, `e2e-budget`, Vercel) | Drift R2 merge as-is

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 1
