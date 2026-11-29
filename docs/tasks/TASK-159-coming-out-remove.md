---
id: TASK-159
title: 5.7b Coming out lets a book go (1 of 2) — Remove
status: Review
depends_on: []
size: M
model: opus
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: f6e23ec
---

# TASK-159 — 5.7b Coming out lets a book go (1 of 2) — Remove

## Goal

A book on Coming out can be removed from its row's menu, and Undo brings it back.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.7b Coming out lets a book go: Remove, and Calibre having it (M17 in `docs/06-tasklist.md`). Feature F-37. Its **Check:** is AC-1, verbatim; proposed in PR #342 and agreed when it merged (2026-11-25).
- **Split, 1 of 2.** This part is *Remove*; TASK-160 is the sync writing Unlisted when Calibre has the book.
- **D-185.** *Remove* soft-deletes the book (hard rule 4): on Coming out it has no status by definition (`wantedReleases`, `src/db/queries.ts`), so nothing else holds it. Undo clears `deleted_at`. The add flows' undos already soft-delete books they created (`src/db/writes.ts`, `undoAddBooks`): the pattern. A book that gained a status or a plan row since is refused (409), never removed.
- **What exists.** `src/app/books/releases/page.tsx` draws each row inside `GotIt` (`src/components/GotIt.tsx`), with no `⋯` menu; `src/components/BookRowMenu.tsx` and `src/components/Menu.tsx` are the row menus elsewhere; the dashboard's line is `src/components/ComingOutLine.tsx`. *Remove* is grey, never `--danger` (6.24, D-177).
- Design: `design/mockups.html` § `releases`; the frame gains the menu (`ui.redrawFiles`). Rules: `.claude/rules/ui.md`. UX floor: `docs/04-design.md` § 10. The UX floor. Decisions: D-35, D-185, D-177.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves *Remove*, TASK-160 the sync):
with the test database: *Remove* on a Coming out row sets the book's
`deleted_at`, the row leaves the list and the dashboard line's counts drop
by one, and Undo brings both back. A sync whose payload matches a wanted
book writes its `book_status` as `unlisted`, lists it under *in*, and the
book is gone from Coming out and listed under the Library's *Unlisted*; a
matched book already To read keeps its status. At 360px *Remove* resolves
to no `--danger` colour, and axe passes.
- [x] AC-2: Given a book removed from Coming out, it appears in no Library filter, search or plan suggestion, and its `releases` row is kept.
- [x] AC-3: Given a removed book that a later add brings back (Add books finds it by title and author), it is restored, never created twice.
- [x] AC-4: Coming out meets the UX floor (`docs/04-design.md` § 10. The UX floor): the menu is a named button, 44 px targets at phone widths, focus moves to the next row after a removal, contrast in both themes, and screenshots at each `ui.viewports` width, light and dark.

## Out of scope

- The sync writing Unlisted (TASK-160).
- Removing a book from anywhere but Coming out.

## Files likely touched

- `src/db/writes.ts` — `removeWanted` and its undo, under the add flows' lock.
- `src/app/api/releases/route.ts` — new: `DELETE` (remove) and its undo; or a new action on `src/app/api/books/route.ts` (the plan's).
- `src/app/books/releases/page.tsx`, `src/components/GotIt.tsx` — the row's `⋯` menu with *Remove*.
- `src/app/globals.css` — tokens only.
- `design/mockups.html`, `design/mockups-index.md` — `releases` gains the menu.
- `test/releases.test.ts`, `test/e2e/releases.spec.ts` — AC-1's *Remove* clauses, AC-2 to AC-4.

## Verification

- Automated: `test/releases.test.ts` on the test database; `test/e2e/releases.spec.ts` with axe at 360px and 1280px, light and dark.
- Manual: `npm run dev`, Coming out → `⋯` → *Remove* → Undo → expected: the row leaves and comes back, the dashboard's count with it.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The Calibre sync's title-and-author match (4.4) should treat a book removed from Coming out as AC-3's adds do (restore it), or a removed book that lands in Calibre is created twice (approved at plan for TASK-160's Context; TASK-160 merged as #363 while this PR was in CI, so it went to a new item) → docs/05-roadmap.md § 5.7c (new)
- *Remove*, then an add to *Coming out* that restores the book, then that add's Undo, deletes the release, so a later add no longer restores the book and its old date is gone (spec- and schema-reviewer, minor; matches the approved plan) → docs/05-roadmap.md § 5.7c (new)
- *Remove* refuses only a status or a plan row: a wanted book on a shelf, with an owned format or on the listen queue is hidden from those while removed, and Undo brings it back; a restoring add to the shelf or format it already has is then refused its own undo (schema-reviewer, minor) → not tracked: accepted at plan (D-185: nothing else holds a wanted book), and refusing is the safe outcome
- A removed book restored by an add to a shelf keeps its release and no status, so it is back on Coming out, as any live wanted book put on a shelf is (schema-reviewer, minor) → not tracked: the same as today's shelf add of a wanted book
- Paste a list's review (`bookMatches`) shows a removed book as new; the confirm restores the old row with its own cover and series (schema-reviewer, minor) → not tracked: the review's *new* is what the reader sees (the book isn't in their library), and the confirm never makes a second row
- `removedBooks`' `NOT EXISTS book_status` clause has no test that fails without it (test-auditor, mutation M5) → not tracked: defensive, nothing in the app gives a removed book a status
- The empty state's *Add a book* link is 34px tall at phone widths, under 44px (ui-verifier; code this task didn't touch, above the 24px floor) → not tracked: pre-existing, 5.7's empty state, outside this task
- `test/reading-log.test.tsx` › "drawn open with its read count …" failed once in verify R1 under full-suite load, then passed 3 of 3 alone and in R2 → not tracked: one-off, not reproduced

## Plan

Approved by the owner with the session's recommendations (2026-11-29).

**Steps**

1. `src/db/writes.ts`: `removeWanted(userId, bookId)` and `undoRemoveWanted(userId, bookId)`, each one transaction
   under `addLock` (an add looks books up by title and author, and AC-3 restores through it), the book locked
   `FOR UPDATE` (a status write takes it `FOR NO KEY UPDATE`, so it waits, as `undoRelease` relies on). Remove:
   a live book with a `releases` row and no status row and no plan row → `deleted_at = now()`; the `releases`
   row and any shelf row stay (hidden while the book is). Undo: the same book, soft-deleted, still with its
   `releases` row, no status and no plan row → `deleted_at = NULL`. Each answers `removed`/`restored`, `gone`
   (no such wanted book: 404) or `held` (a status or plan row: 409), writing nothing when refused.
2. AC-3, in the same file: `sameBooks`' miss falls back to a **removed** book (soft-deleted, with a `releases`
   row, no status row) of that title and author, compared the same way (`lower()`, D-61). `addBook` and
   `addBooks` restore it (`deleted_at = NULL`) instead of creating a second row, and list it in `created`,
   so the add's own undo soft-deletes it again, exactly as for a book it made. A Coming out add to a
   restored book writes its date over the old one (`writeDestination`'s release branch updates the row of a
   book in `created`), so the undo's date check holds.
3. `src/app/api/releases/route.ts` (new): `DELETE { bookId }` is *Remove*, `POST { bookId, restore: true }`
   its undo; 400 malformed, 404 `gone`, 409 `held`.
4. `src/components/GotIt.tsx`: the row gains a `⋯` (`Menu`, named `More for <title>`) after *Got it*, one item
   *Remove*, grey (no `danger`, 6.24, D-177). Toast `Removed <title> from Coming out`, whose Undo posts the
   restore and shows the row again; a refused remove keeps the row and says so in the neutral line. Focus,
   after a removal, goes to the next row's `⋯`, else the previous row's, else the `h1`.
5. `src/app/globals.css`: `.rel-got` lays *Got it* and the `⋯` side by side; the menu's items are 44px on a
   phone in a Coming out row. Tokens only.
6. `design/mockups.html` § `releases` (every populated frame) and `design/mockups-index.md`: the `⋯` after *Got it*.
7. Tests (below).

**Files**: `src/db/writes.ts`, `src/app/api/releases/route.ts` (new), `src/components/GotIt.tsx`,
`src/app/globals.css`, `design/mockups.html`, `design/mockups-index.md`, `test/releases.test.ts`,
`test/e2e/releases.spec.ts`. `src/app/books/releases/page.tsx` stays as it is (the menu lives in `GotIt`).

**Test strategy**

- AC-1 (*Remove* clauses): `test/releases.test.ts` › "5.7b Remove" — DELETE sets `deleted_at`, the book leaves
  `wantedReleases` and `comingOutCounts` drops by one, POST restore brings both back; a book with a status or
  a plan row is refused 409 and keeps `deleted_at` NULL; an undo after an add restored it is refused.
  `test/e2e/releases.spec.ts` › "5.7b Remove …" — `⋯` → *Remove* → the row leaves with no reload, the dashboard
  line drops by one, Undo brings both back; *Remove* resolves to no `--danger` at 360px; axe passes.
- AC-2: `test/releases.test.ts` › removed book is in no `librarySearch` filter or query, no `planSuggestions`,
  and its `releases` row is kept.
- AC-3: `test/releases.test.ts` › Add books by hand (`addBook`) and a paste (`addBooks`) of the removed title and
  author restore the same row (one `books` row of that title), and the add's undo soft-deletes it again.
- AC-4: `test/e2e/releases.spec.ts` FLOOR test — the `⋯` is a named button, 44px at phone widths and its item
  44px, focus to the next row's `⋯` after a removal, contrast both themes, screenshots at every width.

**Risks**: a wanted book on a shelf hides from it while removed (D-185: nothing else holds it; Undo brings
it back). The adds' fallback is the one change to a shared path; it touches only soft-deleted books that
have a `releases` row and no status, which nothing but *Remove* leaves.

**Size**: 8 files, no schema; kept whole.

**Follow-ups**: the Calibre sync's title-and-author match (4.4) should treat a removed book as AC-3's adds do,
or a removed book that lands in Calibre is created twice → TASK-160 § Context.

## Review log

_Filled by /implement-task. One line per round._

Verify R1 FAIL(1: reading-log.test.tsx, load flake, unrelated) → R2 PASS | Spec R1 CHANGES (follow-up bullet had no destination; placed at close-out) | Schema R1 APPROVE (4 minor, in Follow-ups) | Audit R1 PASS (6 mutations; M5 survives, a defensive clause) | UI R1 PASS empty state at 6 widths × 2 themes; Remove flow NOT RUN (the dev database has no Coming out book; covered by test/e2e/releases.spec.ts locally at w390/w360/w1280 and in CI at every project) | CI R1 PASS (check, e2e full 10/10 every area, Vercel, Claude review: no issues) | Close-out follow-ups check APPROVE | Drift R1 update first (behind 1; both changed design/mockups*.md/html, main changed src/db/calibre-sync.ts) → rebased | Verify R3 PASS (and releases.spec.ts, w390-light) | CI R2 PASS | Drift R2 update first (TASK-160 merged as #363: a conflict in its moved task file, main changed src/db/calibre-sync.ts) → rebased, the conflict resolved to main's side; the two TASK-160 follow-ups re-placed as roadmap 5.7c (new); 5.7b ticked in the roadmap and task list (TASK-160 Done)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2 (R1 one unrelated flake)
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
