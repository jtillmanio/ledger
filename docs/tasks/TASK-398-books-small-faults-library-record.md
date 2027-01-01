---
id: TASK-398
title: 6.88 Small faults on the books screens (2 of 2) — the Library, Status and a book's record
status: Ready
depends_on: [TASK-397]
size: M
model: sonnet
autonomy: attended
ui: true
lane: books
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-398 — 6.88 Small faults on the books screens (2 of 2) — the Library, Status and a book's record

## Goal

The Library always shows what is chosen and a way back, and a book's record never says something twice or something untrue.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.88 (M21; screen audit, batch F). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 2.** This part ticks 6.88.
- **The findings**, in `docs/review/screen-audit.md` § *2. Books, daily use*, checked on `main` at `ef0dad9f`:
  - SA-15: `src/app/books/list/page.tsx` starts the word count with ` · ` whether or not a year stands before it.
  - SA-19: the same page ends at *Nothing matches. Try a broader filter.*, also with no books at all. `EmptySlate` is the pattern; TASK-391 does the same on the run list.
  - SA-67: `GenreRow.tsx` never scrolls to the chosen chip on load. `src/components/nav/TabRow.tsx` is the example the audit names.
  - SA-21: `.stopped summary` has no arrow. Books and watch both use it; *Earlier this year* on Plan has the chevron to copy.
  - SA-22: in *Your record* the status control draws its small badge as well as its buttons (`BookStatus.tsx`, `expanded`). The mockup (`bookdetail`) draws only the buttons.
  - SA-70: `FinishDate.tsx` says *Saved as …* above the reason it won't save. A day before 1900 is told *Type the year in full, like 2024*: for a full year say *Pick a day from 1900 on.* The control also dates comics reads and watches.
  - SA-107 (owner: the button's word): `WORDS` in `src/lib/follow-offer.ts` and the line in `FollowSheet.tsx` say *Tracking* where the button says *On hold* (D-118). Something not part-read keeps *Tracking*. The mockup (`follow`) still draws the old line.
- *From TASK-420 (6.106, PR #750):* parking a book from its own sheet over a filtered list takes away the row that opened the sheet, so closing the sheet leaves focus on nothing (`useSheetFocus` in `Sheet.tsx` gives it back only to an opener that is still there).
- TASK-321 (Ready) changes the Library row's menu, TASK-372 (Ready) `follow-offer.ts`, TASK-330 maybe `globals.css`. Roadmap 6.28 adds *All genres* to the same row. Whichever is built later rebases.
- Rules: `.claude/rules/ui.md`; design `design/mockups.html` § `blist`, `status`, `bookdetail`, `follow`; `docs/04-design.md` § 14 (*Everywhere*). Decisions: D-118.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; TASK-397 proves the clauses on Plan):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 360, 390 and 1280px: with one book in the year and no
quarter, Plan's card and button say *it*, not *them*; *Rebalance* offers *Move 4
books*; a first plan's message is *Planned for Q1 2027*; a Library row with no
year starts its count with no dot; a filter with no match offers one way back; a
chosen genre is in view on load; a future day is never *Saved as*; *On hold*'s
message says *On hold*; and axe passes on each screen.
- [ ] AC-2: A Library row shows *~80k* with no year, and *2024 · 80k* with one. Given a search or a filter that matches nothing, the list shows an empty slate with one action that clears it. Given no books at all, its action is *Add books*.
- [ ] AC-3: Opening `/books/list?genre=<the last genre in the row>` at 390 and 1280px shows that chip whole, clear of the arrows, and doesn't move the page down.
- [ ] AC-4: *Stopped* on books' and watch's *Done* has a chevron that turns when it opens, still under reduced motion. *Your record* names the status once, in the sheet and on the full page.
- [ ] AC-5: Given a future day or one before 1900, *Add a past read* shows only the reason, and *Save* sends nothing.
- [ ] AC-6: The changed parts meet the UX floor (`docs/04-design.md` § 10); screenshots at each `ui.viewports` width.

## Out of scope

- The year and count beside a long title (SA-66, roadmap 6.91).
- *All genres* and counts (6.28).
- Renaming the stored `tracking` state.

## Files likely touched

- `src/app/books/list/page.tsx`, `src/components/GenreRow.tsx`, `src/components/BookStatus.tsx`, `src/components/FinishDate.tsx`, `src/components/FollowSheet.tsx`
- `src/lib/follow-offer.ts`
- `src/app/globals.css`, `design/mockups.html`

## Verification

- Automated: `test/e2e/library-genres.spec.ts`, `test/e2e/book-list-search.spec.ts`, `test/e2e/past-read.spec.ts`, `test/e2e/follows.spec.ts`; vitest for `finishReason` and the message's word.
- Manual: open the Library filtered to a genre far along the row → expected: its chip is in view.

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
