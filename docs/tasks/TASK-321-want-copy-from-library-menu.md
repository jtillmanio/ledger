---
id: TASK-321
title: 5.54b Want a copy from a book's menu and its sheet (1 of 2) — the Library's row menu
status: Ready
depends_on: [TASK-282, TASK-284]
size: M
model: sonnet
autonomy: attended
ui: true
lane: books
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-321 — 5.54b Want a copy from a book's menu and its sheet (1 of 2) — the Library's row menu

## Goal

From any book's `⋯` in the Library you can say you want it on paper or as an audiobook, or stop wanting it.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.54b (M17; from TASK-284, PR #522). Feature F-73. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 2** (`workflow.splitPolicy: split`; the whole is over eight files). TASK-322 is the book's sheet and ticks 5.54b.
- **The menu** is `src/components/BookRowMenu.tsx`; its owned items come from `useOwnedToggle` and `OWNED_COPY` (`src/components/OwnedToggles.tsx`), and `BookStatus.tsx` hands it what the row owns.
- **The read** is `listBooks` (`src/db/library-queries.ts`), which answers owned copies alone. Add what is wanted beside `owned`, never inside it: the *Physical* filter and the row's line count owned copies only (D-249).
- **The write exists:** `POST /api/books/owned` with `state: "want"` (`wantCopy`), and `PATCH` with `{ undo }` or `{ copyId, remove: true }`, as `src/components/CollectionList.tsx` sends them. Removing needs the wanted copy's id.
- **Ask at plan time:** a format with several wanted copies. Proposed: as with several owned ones, the item opens the book's sheet at its copies.
- **The menu grows by two items**, and 6.22 is still open: near the bottom of a 360px screen its last items already open past the edge. Check that the new ones can be reached; if they can't, say so at the plan and build 6.22 first.
- **The Want tab's empty state** is `EMPTY.want` in `src/components/Collection.tsx`; its comment names 5.54b.
- Decisions: D-249, D-132, D-152. Rules: `.claude/rules/schema.md` (*What you own is a fact about your copy*), `.claude/rules/ui.md`. Design: `design/mockups.html` § `blist`, § `collection`.
- *Settled in the lanes PR, so don't ask again:* with several wanted copies of a format, the item opens the book's sheet at its copies.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the row menu, the filter and the empty tab):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: for a book with no copies, *I want it on paper* in the row
menu writes one wanted paper copy and no `book_status` or `reading_plan`
row, the menu then offers *I don't want it on paper*, and Undo removes the
copy; for a book owned on paper the menu offers no *I want it on paper*
and still offers *I want the audiobook*; the sheet offers the same for the
audiobook, and *I don't want the audiobook* removes the wanted copy, each
with Undo; `bookDetail` answers a wanted
copy with its state, and the Library's *Physical* filter leaves it out;
*Add a copy* on *I want it* with a name, for a book owned on paper, keeps
the owned copy and lists the named one as *Wanted*; the empty *Want* tab
names the Library's ⋯. In the browser (0.11) at 390 and 1280px: a book
wanted from its row menu is on the Collection's *Want*; axe passes.
- [ ] AC-2: Given a book wanted on paper, choosing *I own it on paper* makes that copy the owned one, and the menu then offers no *want it on paper* item either way.
- [ ] AC-3: Given *I don't want it on paper* undone, the wanted copy is back with its name.
- [ ] AC-4: Given a write that fails, the menu's item goes back to what it was and the toast offers *Retry*.
- [ ] AC-5: The menu meets the UX floor (`docs/04-design.md` § 10): every item can be reached at 360px and by keyboard, focus returns to the `⋯`, nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- The book's sheet and *Add a copy* (TASK-322).
- A *Wanted* filter in the Library: the Collection page is that list.

## Files likely touched

- `src/db/library-queries.ts`: `listBooks`
- `src/components/BookRowMenu.tsx`, `src/components/OwnedToggles.tsx`, `src/components/BookStatus.tsx`
- `src/app/books/list/page.tsx`
- `src/components/Collection.tsx`
- `design/mockups.html`
- `test/book-copies.test.ts`, `test/book-copies-ui.test.tsx`, `test/collection-page.test.tsx`, `test/e2e/library-owned.spec.ts`

## Verification

- Automated: `test/book-copies.test.ts` (the query, no status or plan written), `test/book-copies-ui.test.tsx` (the items each way), `test/collection-page.test.tsx` (the empty tab), one flow in `test/e2e/library-owned.spec.ts` with axe.
- Manual: in `npm run dev`, choose *I want it on paper* on a Library row → expected: it is on Collection → *Want*, and its status hasn't changed.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
