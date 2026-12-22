---
id: TASK-290
title: 5.56 Your own title or author on a Hardcover book (3 of 3) — told when a source's name differs
status: Done
depends_on: [TASK-288, TASK-289]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 75697f7d
---

# TASK-290 — 5.56 Your own title or author on a Hardcover book (3 of 3) — told when a source's name differs

## Goal

When Calibre or Hardcover calls a book something else, the app tells you once, and you can hide it or take their name.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.56 Your own title or author on a Hardcover book (M17; owner intake 2026-12-18). Feature F-15. D-251. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 3 of 3** (`workflow.splitPolicy: split`). Its merge ticks 5.56.
- **What differs is derived** (hard rule 2) from your name, the source's and `hidden`: one query both places read.
- **On the sheet:** a grey line, *Calibre calls this “…”*, with *Keep mine* and *Use Calibre's*.
- **In the Inbox:** one row in *Unresolved* for all of them (*2 books are named differently in Calibre*), as *Parked review* and *Series you've started* have (`src/app/inbox/page.tsx`, `src/lib/inbox.ts`). TASK-263 adds a *Calibre* row for held books: keep the two lines apart and worded so they can't be confused. Its **Review** opens the list: ask at plan time whether that is a section of `/settings/calibre` (proposed) or a page.
- The query joins the Inbox's one wave (`test/query-budget.test.ts` holds its count). The dashboards' inbox chip counts notes only and stays so.
- **Draw it first:** the `capture`, `calibre` and `bookdetail` frames.
- The browser suite is near its ceiling (D-161, 6 min a shard): prove in vitest what vitest can, keep new specs to what needs a browser, and read CI's `e2e-budget` summary.
- Decisions: D-251, D-87, D-105, D-133. Rules: `.claude/rules/ui.md`. Design: `design/mockups.html` § `capture`, `calibre`, `bookdetail`. Hard rules 2 and 6.
- *From TASK-288 (5.56, PR #525):* the derived query exists: `bookNameDifferences(bookId?)` in `src/db/queries.ts` (a marked field only, case aside, `hidden` rows and a source with no name left out, live books only), proven in `test/own-title.test.ts`; this task wires it into the sheet and the Inbox's one wave. *Keep mine* is this task's write (`book_source_names.hidden = true`, with its undo; the sync already clears it when the source's name changes, D-264). *Use Calibre's* is `useSourceName` / `undoBookName` (`src/db/writes.ts`).

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves listing, hiding, returning and *Use Calibre's*, and the browser half's Inbox row):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: adding Hardcover's *Harry Potter and the Philosopher's Stone*
under *Harry Potter and the Sorcerer's Stone* saves your title with
Hardcover's id, cover and pages. A sync carrying the book under
Hardcover's title links its Calibre id to that book, creates none and
leaves your title. The difference is listed until *Keep mine*, is not
listed after the next sync with the same name, and is listed again when
Calibre's title changes. *Use Calibre's* takes Calibre's title, and later
syncs update it as they do today; its Undo puts yours back. A book whose
name you never typed follows Calibre as now. In the browser (0.11) at 390
and 1280px: the title is edited before the add and on the sheet, the
Inbox row opens the list and goes once it is empty; axe passes.
- [x] AC-2: Given a book both sources name differently, the sheet shows a line for each and the Inbox counts the book once.
- [x] AC-3: Given *Keep mine* on the last one listed, the Inbox row goes and the heading's count drops by one; Undo brings both back.
- [x] AC-4: Given a soft-deleted book with a difference, it is not counted.
- [x] AC-5: The list, the Inbox row and the sheet's line: the UX floor (`docs/04-design.md` § 10) is met: grey, 44px verbs on the phone named for their book, an empty list that says so; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- Bulk *Use Calibre's* for every book.
- Differences in series, pages or words (the sync's log has Calibre's).

## Files likely touched

- `src/db/queries.ts`: the differences
- `src/app/inbox/page.tsx`, `src/lib/inbox.ts`: the row
- `src/app/settings/calibre/page.tsx`: the list, if the plan keeps it there
- `src/components/BookDetail.tsx`: the line
- `design/mockups.html`, `design/mockups-index.md`
- `test/own-title.test.ts`, `test/calibre-page.test.tsx`, `test/e2e/calibre-page.spec.ts`

## Verification

- Automated: `test/own-title.test.ts` (listed, hidden, returned), `test/calibre-page.test.tsx`, one flow in `test/e2e/calibre-page.spec.ts` with axe.
- Manual: after a sync with a book you renamed → expected: one Inbox row; *Keep mine* clears it, and the next sync doesn't bring it back.

## Follow-ups

- TASK-263's *Calibre* row shares the Inbox with this task's *Book names* row: the query count is now 8, the wording must stay apart, and its button needs the phone's 44px rule → docs/tasks/TASK-263-calibre-waiting-inbox-row.md § Context (approved at plan)
- Candidate decision: one line a source, *Keep mine* refused for a name not shown, the list on the Calibre page, and its known gap → docs/review/decisions.md § D-269 (approved at plan)

## Plan

_Approved by the owner at the start of the session ("approve plan with recommendations"), 2026-12-22. The session ran on Opus, not the task's `model: sonnet`: the owner asked for no stops._

**Recommendations taken**

- **The list is a section of `/settings/calibre`**, *Named differently*, between *Sync runs* and *Not in Calibre*, not a page of its own. The Inbox's **Review** opens it there (`#named-differently`). Empty, it says so.
- **The Inbox row is titled *Book names***, its line *2 books are named differently in Calibre* (*in Hardcover*, or *in Calibre or Hardcover* when both have one), so it can't be read as TASK-263's *Calibre* row (*3 books waiting for a decision*).
- **One line a source.** `hidden` is one flag per book and source, so a source whose title and author both differ is one line, *Calibre calls this “…” by …*; *Keep mine* hides both and *Use Calibre's* takes both, in one write with one Undo.
- **Keep mine names what it hides**: it sends the names the line showed and is refused once the source's name has changed since, or differs in a field the line didn't show.
- The sheet's form keeps its own *Use Calibre's* after *Keep mine* (TASK-289): the notice goes, the way back stays.
- Not split again though it passes 8 files: it is 3 of 3 already, has no migration, and both places share one line component.

**Steps**

1. `src/db/queries.ts`: `bookNameDifferences` also answers the book's title and `hidden`; `bookDetail`'s names say which are hidden.
2. `src/db/writes.ts`: `keepBookName` (*Keep mine*), `unkeepBookName` (its undo), and `useSourceName` takes `both`.
3. Routes: `POST` and `DELETE /api/books/name/keep` (new); `/api/books/name` accepts `field: 'both'`.
4. `src/lib/source-names.ts` (new): a book's rows as one line a source, and the wording.
5. `SourceNameLine` (new), in the sheet's hero (`BookName`) and in the Calibre page's list (`NamedDifferently`, new).
6. The Inbox row, its query in the page's one wave.
7. Redraw `capture`, `calibre` and `bookdetail`; tests throughout.

**Files:** the ones above, `src/app/inbox/page.tsx`, `src/lib/inbox.ts`, `src/app/settings/calibre/page.tsx` and `loading.tsx`, `src/components/BookName.tsx`, `src/app/globals.css`, `design/mockups.html`, `design/mockups-index.md`, `.claude/rules/schema.md` (the new write), the tests below.

**Test strategy**

- AC-1: `test/own-title.test.ts` (listed, *Keep mine*, returned, *Use Calibre's*, Undo), `test/e2e/calibre-page.spec.ts` (the Inbox row opens the list and goes once it is empty, 390 and 1280px, axe).
- AC-2: `test/calibre-page.test.tsx` (the Inbox counts the book once), `test/book-detail.test.tsx` (a line each).
- AC-3: `test/calibre-page.test.tsx` (row and heading, Undo), the browser flow.
- AC-4: `test/own-title.test.ts`, `test/calibre-page.test.tsx`.
- AC-5: `test/e2e/calibre-page.spec.ts` at every `ui.viewports` width, light and dark.

**Follow-ups:** a note for TASK-263 (the Inbox's query count, the two rows' wording); a candidate decision (one line a source, where the list lives).

## Review log

Verify R1 FAIL(4: the mockup index's line ranges, moved by the redraw) → R2 PASS (those files and the SQL tests; the rest had passed) → R3 PASS (after the lock fix, with the close-out) | Browser specs R1 FAIL(1: a test that swapped markup in before the new list hydrated) → R2 FAIL(1: the Inbox row's Review was under 44px on the phone) → R3 FAIL(1: measured before the sheet had streamed in) → R4 PASS | Spec R1 APPROVE | Schema R1 APPROVE, two minors fixed (*Keep mine* takes the add lock; refused for a difference not shown) | Audit R1 PASS | UI: the browser specs at every width, light and dark, and their screenshots read by the implementer; ui-verifier not run (it needs the passcode in `.env`, which Claude may not read), so not independent | CI R1 FAIL (`e2e-budget` only: main's suite is at 59.9 of 60 min and this task adds 18.6 s) → the owner approved the `e2e-growth` label, and trims the suite in another session → R2 PASS (rebased on #532)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (*Keep mine* is also refused for a difference its line didn't show)
