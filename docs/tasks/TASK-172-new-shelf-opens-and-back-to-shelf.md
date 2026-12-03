---
id: TASK-172
title: 5.25 A new shelf opens, and adding to a shelf comes back to it
status: Review
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: f97b8f92
---

# TASK-172 — 5.25 A new shelf opens, and adding to a shelf comes back to it

## Goal

Creating a shelf takes you to it, and adding books to a shelf from its page gives you one tap back to that shelf after each add.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.25 (its **Check** is AC-1, verbatim; the Check is still *proposed*: the owner agrees it by merging or edits it first). Owner intake, 2026-12-01, at the books cutover (TASK-061): *When creating a new shelf, go to that new page. After adding books to a shelf, an easy way to get back to it.* Not a cutover gate.
- Today: *+ New shelf* (`src/components/NewShelf.tsx`, 5.1) posts `POST /api/shelves`, pushes an Undo that deletes the shelf, and calls `router.refresh()`, so you stay on the Shelves list. A shelf's page (`src/app/books/shelves/[id]/page.tsx`) links *+ Add to shelf* to `/books/add?shelf=<id>`, which opens `AddBooks` (`src/components/AddBooks.tsx`) with that shelf chosen; its Cancel already goes back to the shelf (`shelfHref`), but an add has no way back.
- **For the plan:** what the new shelf's Undo does once you are on its page (the shelf it would delete is the page you're on), and where *Back to <shelf>* sits (the add's toast, a line under the results, or both).
- Screens: `shelves` and `add` in `design/mockups.html` (the `add` fifth frame draws *New shelf…*). *Back to <shelf>* is new copy: those frames' notes are updated (`ui.redrawFiles`).
- Test pattern: `test/e2e/new-shelf.spec.ts`.
- Rules: `.claude/rules/ui.md`; the UX floor (`docs/04-design.md` § 10).

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) in the browser (0.11) at 390 and 1280px: *+ New shelf*, a name, *Create* lands on `/books/shelves/<id>` with its empty state; *+ Add to shelf*, one book added from Search, then *Back to <shelf>* lands on the shelf, which lists it; Back from the shelf goes to Shelves; axe passes.
- [x] AC-2: Add books opened from a shelf names the shelf in its heading or its *Add to* choice before anything is added (expected: the shelf's name is visible on open).
- [x] AC-3: Given two books added one after the other from the shelf's Add books, *Back to <shelf>* is offered after each, and the shelf then lists both in the order added.
- [x] AC-4: Add books opened from anywhere but a shelf offers no *Back to …* (expected: the Library's and the dashboard's Add books are unchanged).
- [x] AC-5: The Shelves list, a shelf's page and Add books meet the UX floor (`docs/04-design.md` § 10): *Back to <shelf>* is a real link with the shelf's name in it, 44px on the phone, focus lands on the new shelf's heading after *Create*, and screenshots at each `ui.viewports` width.

## Out of scope

- A shelf's page itself (its rows, follow control, reorder).
- Creating a shelf from Add books' *New shelf…* (5.1): it keeps landing where the add lands today unless the plan says otherwise.
- Shelves of titles (watch).

## Files likely touched

- `src/components/NewShelf.tsx`: go to the new shelf after *Create*
- `src/components/AddBooks.tsx`: name the shelf, offer *Back to <shelf>* after an add
- `src/app/books/add/page.tsx`: the shelf's name for `?shelf=<id>`, if `AddBooks` doesn't have it
- `test/e2e/new-shelf.spec.ts`: AC-1 to AC-4
- `design/mockups-index.md` (`shelves`, `add` notes) and `design/mockups.html` (`ui.redrawFiles`)

## Verification

- Automated: `test/e2e/new-shelf.spec.ts` gains AC-1 to AC-4 at 390 and 1280px with axe.
- Manual: create a shelf → expected: its empty page; *+ Add to shelf*, add a book, *Back to <shelf>* → expected: the shelf lists it.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Candidate decision: an Add books opened from a page replaces that page's history entry, and its way back replaces Add books in turn, so Back from the page skips Add books (owner, at the plan gate) → not tracked: recorded where the screens' copy and layout live, the `add` and `shelves` notes in `design/mockups.html` (PR #401), and in this task's Plan; one screen pair so far, no pattern to log yet
- AC-4 is proven for the Library's sheet and `/books/add`; the dashboard's and the status page's *Add books* sheets are the same `AddBooksButton` path, checked by reading the code (spec-reviewer, test-auditor) → not tracked: no shelf can reach those sheets, so no test would tell them apart

## Plan

Approved 2026-12-03 (owner, at the start of the session; the two open questions answered at the gate).

**Decisions at the gate.**
- *Back from the shelf* is the browser's (and the phone's) Back: *+ Add to shelf*, Add books' Cancel to
  the shelf, *Back to <shelf>* and a paste that lands on the shelf all **replace** the history entry, so
  the stack stays *Shelves → shelf* and Back from the shelf goes to Shelves. Back from Add books itself
  then goes to Shelves too; Cancel still goes to the shelf (owner's choice).
- The new shelf's Undo, once you're on its page: it deletes the shelf as before (refused once it holds
  a book, a description or a follow) and then *replaces* the page with Shelves, so Back never lands on
  a 404. Anywhere else it refreshes, as today.
- *Back to <shelf>* sits in one place: a line under Add to (with the add's error line), above Search,
  shown once an add to the shelf Add books was opened from has gone through (Search, By hand, or one
  that found the book already there), and staying for every add after. Not in the toast: the toast's
  `action` is a button, and AC-5 wants a real link. Add books' *New shelf…* is unchanged (out of scope).

**Steps.**
1. `NewShelf.tsx`: after *Create*, `router.push` to `/books/shelves/<id>` (a push: Back goes to Shelves),
   and mark the shelf in `sessionStorage` so its page focuses its heading; Undo as above.
2. `ShelfBooks.tsx`: `ShelfHeading`, the page's `h1` (`tabIndex={-1}`), focused on arrival when the
   mark names this shelf, the mark then cleared.
3. `shelves/[id]/page.tsx`: `ShelfHeading`; *+ Add to shelf* (header and empty slate, the slate's
   through `action`) with `replace`.
4. `AddBooks.tsx`: `home` (the shelf it was opened from); *Back to <shelf>* (`‹` hidden, name
   `Back to <shelf>`, `replace`) after an add to `home`; Cancel to `home` and a paste to `home` replace.
5. `globals.css`: `.add-back` (the line; its link 44px tall).
6. Tests, then the mockup notes (`shelves`, `add`) and their `mockups-index.md` rows.

**Files.** `src/components/NewShelf.tsx`, `src/components/AddBooks.tsx`, `test/e2e/new-shelf.spec.ts`,
`design/mockups.html`, `design/mockups-index.md` (listed); `src/components/ShelfBooks.tsx` (the heading
that takes focus: not listed), `src/app/books/shelves/[id]/page.tsx` (the heading, the replace: not
listed), `src/app/globals.css` (the 44px line: not listed). `src/app/books/add/page.tsx` is not needed:
`initial` already carries the shelf's name. 8 files.

**Test strategy** (`test/e2e/new-shelf.spec.ts`).
- AC-1: *create, add from the shelf, Back to it, Back to Shelves, at 390 and 1280px* (sets each width
  itself; axe on the shelf, Add books and the shelf with its book; the heading focused after Create).
- AC-2: the same test, and AC-3's: on open, Add to's pressed chip is the shelf's name.
- AC-3: *two adds from the shelf's Add books: Back to <shelf> after each, the shelf lists both in order*
  (DOM order and `shelf_books.position`).
- AC-4: *Add books from the Library's sheet and from /books/add offers no Back to …*, after an add.
- AC-5: a `@floor` test (every width, both themes): the Back line after an add, 44px at phone width,
  a real link named for the shelf; axe, contrast, no sideways scroll; screenshots `shelf-new-empty`,
  `add-back-to-shelf`. Plus *Undo on the new shelf's page goes to Shelves and the shelf is gone*.

**Risks.** `sessionStorage` may throw (private mode): guarded, and then focus just isn't moved.

**Revision 1 (Phase 2).** Two tests pinned the behaviour this task changes on purpose, so they move with it:
`test/e2e/shelves.spec.ts` (*+ New shelf makes one…*: after *Create* it now reads the shelf's heading,
and after Undo the Shelves heading, not the list's link) and `test/paste-books.test.tsx` (*a paste to the
shelf lands on its page*: `router.replace`, not `push`). 10 files with them.

**Follow-ups.** None found at planning.

## Review log

_Filled by /implement-task. One line per round._

- Red run (before code): 4 new tests FAIL as expected (Create stayed on Shelves; no Back to), AC-4's guard PASS
- Verify R1 FAIL (`test/paste-books.test.tsx`: a paste to the shelf now replaces) → fixed (plan revision 1) | Verify R2 PASS | touched specs `w390-light` 24/24
- CI R1 PASS (`check`, e2e full 1–10/10, every area) | Vercel preview PASS | Lighthouse skipped (`LIGHTHOUSE_MODE` off, D-158) | Claude PR review: no issues
- Spec R1 APPROVE | Audit R1 PASS (6 tests discriminating, AC-4 a guard, its mutation caught) | UI R1 PASS (360–1280, axe 0)
- Drift R1 merge as-is (0 behind)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 1
