---
id: TASK-171
title: 5.24 A Library search finds every book
status: Draft
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-171 — 5.24 A Library search finds every book

## Goal

Typing in the Library's search box finds any book you have, whatever filter was chosen before; a filter tapped while searching narrows the matches, and clearing the search puts the earlier filters back.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.24 (its **Check** is AC-1, verbatim; the Check is still *proposed*: the owner agrees it by merging or edits it first). Owner intake, 2026-12-01, at the books cutover (TASK-061): *Right now it only searches On deck. I should be able to find every book from this screen.* Not a cutover gate.
- Today: `/books/list` (`src/app/books/list/page.tsx`, 1.22, 2.2e) passes `status`, `genre`, `q`, `level` and `owned` together to `listBooks` (`src/db/queries.ts`), and `BookListSearch` (`src/components/BookListSearch.tsx`) replaces `?q=` while keeping the rest of the URL, so a search runs inside whatever chips are chosen. The chips' links come from `libraryHref` (`src/lib/library-sort.ts`).
- A search already lists Unlisted and Parked books when no status is chosen (1.21, 5.15, D-86, D-152); with this change it lists every status: Read, DNF, Reading, Listening, To read at any level, Unlisted, Parked.
- **For the plan:** how *the filters it replaced* are remembered so clearing the search restores them (the URL, so Back and a reload agree, is the natural place), and which chips draw as current while a search is typed (none, until one is tapped).
- Screen: `blist` in `design/mockups.html` (frames for 1.22's search); its notes gain this behaviour (`ui.redrawFiles`).
- Test pattern: `test/e2e/book-list-search.spec.ts`, `test/library-page.test.tsx`.
- Rules: `.claude/rules/ui.md`; the UX floor (`docs/04-design.md` § 10).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) in the browser (0.11) at 390 and 1280px: on `/books/list` with *To read → On deck* chosen, typing the title of a Read book lists it; tapping *Read* then keeps it and *To read* drops it; clearing the search shows *To read → On deck* again; axe passes.
- [ ] AC-2: Given *Physical* (owned) and a genre chip chosen, typing the title of a book that is neither owned on paper nor in that genre lists it; clearing the search puts both chips back as chosen.
- [ ] AC-3: With a search typed, a Parked book, an Unlisted book and a DNF book whose titles match are each listed, with their badges as today.
- [ ] AC-4: A reload or Back with a search typed shows the same rows as before it (expected: what the search replaced survives in the URL, not in component state alone).
- [ ] AC-5: The Library meets the UX floor (`docs/04-design.md` § 10): the chips stay real links with `aria-current` on the one chosen, the empty search result is drawn, and screenshots at each `ui.viewports` width.

## Out of scope

- The plan sheet's search (`planSearch`): 5.23 (TASK-170).
- *Start reading* on a search result's row: 5.30 (TASK-177).
- Global Search across media (6.1).
- The sort select and its direction: unchanged.

## Files likely touched

- `src/app/books/list/page.tsx`: what a search passes to `listBooks`, which chips are current
- `src/components/BookListSearch.tsx`: what typing and clearing write to the URL
- `src/lib/library-sort.ts`: `libraryHref` carrying the replaced filters
- `src/db/queries.ts`: `listBooks`, only if a search must ignore a filter there
- `test/e2e/book-list-search.spec.ts`: AC-1 to AC-4
- `design/mockups-index.md` (`blist` notes) and `design/mockups.html` if a frame changes (`ui.redrawFiles`)

## Verification

- Automated: `test/e2e/book-list-search.spec.ts` gains AC-1 to AC-4 at 390 and 1280px with axe; `test/library-page.test.tsx` and `test/use-search.test.ts` still pass.
- Manual: choose *To read → On deck*, type a Read book's title → expected: it is listed; clear → expected: *To read → On deck* again.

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
