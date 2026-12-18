---
id: TASK-278
title: 5.53 Name your copies, and say which one you listened to (1 of 4) — the frames, for 5.53 and 5.54
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-278 — 5.53 Name your copies, and say which one you listened to (1 of 4) — the frames, for 5.53 and 5.54

## Goal

The mockup draws named copies, the listen question, the Collection page and the new *Want* destinations, so every later part has a frame to match.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.53 Name your copies, and say which one you listened to (M17; owner intake 2026-12-18). Feature F-73, F-58. D-249. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 4** (`workflow.splitPolicy: split`). TASK-279 builds the table and its writes, TASK-280 the copies on the sheet and the row menu, TASK-281 which copy a listen was (its merge ticks 5.53). 5.54 (TASK-282 to TASK-284) builds the page from the same frames.
- **Draw, for 5.53:** a book's *Copies* on its sheet (`bookdetail`; today one *Owned* line from `OwnedToggles`), with two audiobook copies, *Jim Dale* and *Full cast*, and add, rename and remove; the Library row's `⋯` for a book with several copies of one format; the finish's *Which one did you listen to?* with *Not sure*; *All reads* with *Listened · Full cast*.
- **Draw, for 5.54:** the Collection page, *Want · Own*, *Paper · Audiobook · Both*, a series with gaps and *Want it*, a wanted book not out yet with its date, *Got it*, and each tab's empty state; Add books' *Add to* with *Want on paper* and *Want the audiobook*; *I want it on paper* and *I want the audiobook* in the row menu and on the sheet.
- **Ask at plan time:** the page's name and place in the books nav (proposed *Collection*, `/books/collection`; the phone's tab row already holds nine books items), and how the sheet shows one unnamed copy, which should look as it does today.
- `design/mockups.html` is in `largeFiles`: print a screen with `powershell -NoProfile -File scripts/screen.ps1 <data-id>`. New screens get a `data-id` and a row in `design/mockups-index.md`. `design/*.dc.html`, `design/tokens.css` and `design/STYLE_GUIDE.md` are protected: read, never edited.
- Decisions: D-249, D-121, D-132, D-152, D-40. Rules: `.claude/rules/ui.md`. Hard rule 6.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves none of its clauses; it draws what TASK-279 to TASK-284 build):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a book with an unnamed `audio` copy from before the migration
keeps it, and up → down → up leaves every book with the formats it had.
*The Sorcerer's Stone* given audiobook copies *Jim Dale* and *Full cast*
has two copies; a second *full cast* is refused. The Library's *Audiobook*
filter lists the book once and the sync's `#owned` names `audio` once. A
finish from Listening with *Full cast* chosen stores that copy on the
read; its Undo removes the read. Deleting the copy keeps the read with no
copy, and the delete's Undo puts both back. In the browser (0.11) at 390
and 1280px: the sheet adds, renames and removes a copy, each with Undo;
finishing a listen of that book asks which copy, and finishing one with a
single copy doesn't; axe passes.
- [ ] AC-2: `design/mockups.html` draws the Collection page's *Want* and *Own* tabs, each with its empty state, at the mockup's phone, 834px tablet and desktop widths, and `scripts/screen.ps1` prints it.
- [ ] AC-3: The `bookdetail`, `blist` and `add` frames draw the copies, the row menu and the *Want* destinations above, and a frame draws the listen question.
- [ ] AC-4: Every control on a phone frame is at least 44px, the frames use only tokens `src/app/globals.css` defines, and no file under `protectedPaths` changes.
- [ ] AC-5: `design/mockups-index.md` names each new or changed frame with the task that builds it (TASK-280, TASK-281, TASK-283, TASK-284).

## Out of scope

- Any code (TASK-279 to TASK-284).
- The planning sheet's frames (TASK-294).

## Files likely touched

- `design/mockups.html`: the frames
- `design/mockups-index.md`: their rows

## Verification

- Automated: `npm run verify:docs`; `test/e2e/mockup-tablet.spec.ts` in CI.
- Manual: open `design/mockups.html` at phone, tablet and desktop widths → expected: each screen above, in light and dark.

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
