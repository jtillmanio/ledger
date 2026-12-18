---
id: TASK-278
title: 5.53 Name your copies, and say which one you listened to (1 of 4) — the frames, for 5.53 and 5.54
status: Review
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 7b5444fb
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
- [x] AC-2: `design/mockups.html` draws the Collection page's *Want* and *Own* tabs, each with its empty state, at the mockup's phone, 834px tablet and desktop widths, and `scripts/screen.ps1` prints it.
- [x] AC-3: The `bookdetail`, `blist` and `add` frames draw the copies, the row menu and the *Want* destinations above, and a frame draws the listen question.
- [x] AC-4: Every control on a phone frame is at least 44px, the frames use only tokens `src/app/globals.css` defines, and no file under `protectedPaths` changes.
- [x] AC-5: `design/mockups-index.md` names each new or changed frame with the task that builds it (TASK-280, TASK-281, TASK-283, TASK-284).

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

- What the sheet's frames settle: one unnamed copy keeps today's line and toggles, *Name or add a copy* opens the list, the list's `⋯` is *Rename · Remove this copy*, the menu item is *Audiobook copies (2)…* (approved at plan) → docs/tasks/TASK-280-book-copies-screens.md § Context
- Where the question is drawn (third field of the finish's step), and that *In flight*'s one-tap *Finished* saves no copy (approved at plan); the spec review added that *Add a past read* naming a copy isn't drawn, an open question for its plan → docs/tasks/TASK-281-listen-names-its-copy.md § Context
- *Add to* is drawn as two rows, *Add to* and *Or a copy* (approved at plan) → docs/tasks/TASK-283-add-to-want-destinations.md § Context
- The page's name, route and nav place; the rails, sidebars and tab rows of the other frames still lack *Collection*; *Want it* on *Both* asks the format; *I own it · I want it* in *Add a copy* (approved at plan); a tenth books item makes the mockup's tablet rail 1094px tall against 1024 → docs/tasks/TASK-284-collection-page.md § Context
- Open question: owning a format you want unnamed should turn the wanted copy into the owned one, as *Got it* does (approved at plan) → docs/tasks/TASK-282-collection-reads-and-want-writes.md § Context

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

Approved by the owner 2026-12-18 ("approve plan with recommendations"). Worktree `.claude/worktrees/task-278`, branch `task/5.53-copies-mockup-frames`.

**Recommendations taken at approval** (the Context's plan questions, then what the frames had to settle)

1. **The page is *Collection*, `/books/collection`**, in the books nav after *Coming out* and before *Add*: the two pages about books you don't have yet sit together, and no item you use daily moves along the phone's tab row. It opens on *Want* and *Both*.
2. **One unnamed copy looks as it does today**: the *Owned* line and its two toggles. One grey button under them, *Name or add a copy*, opens the list in place. The list replaces the toggles once a copy has a name or a format has two: by format, each copy with its name (*No name* without one) and a `⋯` (*Rename · Remove this copy*), then *Add a copy*.
3. **Add books' *Add to* becomes two rows**: *Add to* (Someday to Coming out), then *Or a copy* (*Physical copy · Audiobook · Want on paper · Want the audiobook*). Still one choice, no extra tap, and the four copies don't run on from the plan's chips on a phone.
4. **The question is a third field of the finish's step** on the status control, after *Started* and *Finished*: a radio group with *Not sure* first and chosen.
5. ***Want it* asks the format only on *Both***; on *Paper* or *Audiobook* it is one tap.
6. **A wanted nicer edition** (5.54: wanting and owning one format at once, when the names differ) goes through *Add a copy*, whose form gains *I own it · I want it*. No part names a way in.
7. **Place links stay inline text links** on the phone, as on every books row: AC-4's 44px is every button, chip, radio, tab, menu item and link that stands alone.

**Steps**

1. **Test first**: `test/mockup-copies.test.ts` (vitest, the files as text, modelled on `test/mockup-artist-lists.test.ts`). It fails before the change.
2. **CSS**: a `Task 5.53, 5.54` block, tokens only, with one `.cp` rule holding every phone control at 44px.
3. **`bookdetail`**: the first phone and desktop frames gain *Name or add a copy* and *Want*; new frames draw the copies listed with a `⋯` open, *Add a copy* with a name refused, and a rename with the Undo toast (phone), and the list at 834px and desktop.
4. **`blist`**: the `⋯` of a book with two audiobook copies, the `⋯` with *I want it on paper* and *I want the audiobook*, the listen question, and *All reads* with *Listened · Full cast* (phone); the menu and the question on the desktop.
5. **`add`**: the two rows in all seven frames; new phone frames for Search on *Want on paper* and *Paste a list* on *Want the audiobook*.
6. **`collection`** (new): *Want*, *Own*, and each one's empty state at phone, 834px and desktop; two more phone frames (after *Got it*, with `⋯` open; *Own* on *Both* with *Want it*'s choice open).
7. **`design/mockups-index.md`**: the new row, the three changed rows, and the music rows' line ranges (a test pins them). **`docs/review/copy-pass.md`**: `collection` under *Not built*.
8. **Verify**: the new test, the other tests that read the mockup, `verify.full`, `npm run verify:docs`, `test/e2e/mockup-tablet.spec.ts`, and a one-off Playwright pass (not committed) measuring 44px, sideways scroll and axe on every changed frame, light and dark.

**Files**: `design/mockups.html`, `design/mockups-index.md` (listed); not listed: `test/mockup-copies.test.ts` (the merge rule), `docs/review/copy-pass.md` (its test fails on an index id it doesn't list), `test/paste-books.test.tsx` (it counts `add`'s frames), this task file. Nothing under `protectedPaths`, no code.

**Test strategy**: AC-1 none (TASK-279 to TASK-284 prove it). AC-2 to AC-5: `test/mockup-copies.test.ts`; AC-4's 44px also measured once in a browser.

**Size**: design and docs only, one sitting; no split.

**Risks**: another branch drawing in `design/mockups.html` takes an append conflict. The other screens' rails, sidebars and tab rows don't gain *Collection* here: TASK-284 adds the nav item and redraws them.

## Review log

Verify R1 PASS (4,235 vitest, 445 Python; `mockup-tablet.spec.ts` 57) | Spec R1 CHANGES (*Want*'s series names 26px on the phone; a pasted-list string the app doesn't use; no way back from a tab empty on one format) → fixed, Verify R2 PASS (4,236) | Spec R2 APPROVE, recommending the tablet's series names at 32px → done | Audit R1 PASS (37 of 61 fail on the pre-task files) | PR review: no issues | CI R1 and R2 PASS | Verify R3 PASS on the close-out tree (4,236) | Follow-ups check APPROVE

Schema reviewer and ui-verifier: not applicable (no schema, no app UI). Every changed frame was measured once in Chromium, light and dark (44px, sideways scroll, axe). The author line in the sheet's header, drawn before this task, is 26px on the phone and stays: the floor for a text link is 24px (`docs/04-design.md` § 10).

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 2 (spec), 1 (audit)
- First-pass AC FAILs: 1 (AC-4)
- Plan revisions after approval: 0
