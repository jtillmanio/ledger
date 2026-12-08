---
id: TASK-216
title: 5.36 Finishing a book puts the next one On deck (2 of 2) — the finish toast's On deck chip
status: Ready
depends_on: [TASK-215]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-216 — 5.36 Finishing a book puts the next one On deck (2 of 2) — the finish toast's On deck chip

## Goal

After a finish puts the series' next book On deck, the finish toast says so with a chip, *On deck: The Alloy of Law*, and one tap takes the book back off, with its own Undo.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.36 Finishing a book puts the next one On deck (M17; owner intake 2026-12-07), *The toast says so* bullet. D-218. Feature F-68. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Split, 2 of 2.** TASK-215 built the placement, the finish response that names the placed book, and the take-back route with its undo. This part is the chip and the mockup. **Its merge ticks 5.36.**
- **The capped toast.** The finish toast keeps one *Now reading* chip, the narrowest thing the finish followed, plus *+N · Follow…*, which opens the *Follow…* sheet holding the rest (task 6.24, D-183, MR-D17; `toastShare` and `offerChips` in `src/lib/follow-offer.ts`; `src/components/ToastOffer.tsx`, `src/components/FollowSheet.tsx`). **Stop and ask at plan time:** where the On deck chip goes. Proposed: on the toast in place of the *Now reading* chip, which then moves behind *+N*. The book just placed is the news, and the follow is already undone by *Not following* in the sheet. The other options: on the toast beside the *Now reading* chip (two chips at 360px, against D-183's cap), or behind *+N* only, first in the sheet. Draw the chosen one in the mockup first.
- **Every finish carries it:** the Library's status control (`src/components/BookStatus.tsx`), In flight's *Finished* (`src/components/FinishBook.tsx`, task 2.2f) and the books dashboard's *✓ finished* (2.2). They share the finish toast and its offer (`useBookWrite`, `src/components/FollowOffer.tsx`), so one change should reach all three. The plan confirms it.
- Design: `design/mockups.html` § `finishoffer` (frames at 360, 834 and desktop; the toast and the *Follow…* sheet's fifth 360 frame), redrawn in this PR. `design/mockups-index.md` row `finishoffer`. Screen inventory: `design/mockups-index.md`. Feel pass: `design/STYLE_GUIDE.md` § 14–§ 16 (toasts).
- UX floor: `docs/04-design.md` § 10. The UX floor. Interface rules: `.claude/rules/ui.md`.
- Decisions: D-218, D-183, D-116 (F6 into the toast), D-117. Hard rule 6.
- *From TASK-215 (5.36, PR #434):* the names part 1 chose. `POST /api/progress/book` answers `onDeck: { id, title }` next to `offer` (null when the finish placed nothing), and `change.decked` is `{ bookId, ordinal, prior }` (`prior`: `to_read`, `unlisted` or null). The chip sends that `decked` to `POST /api/plan/decked` `{ decked }`, which answers `{ ok, decked }` (the place it was taken from and the status it left); the chip's Undo sends that answer back to `DELETE /api/plan/decked` `{ decked }`. Both answer 409 when the book has moved since. The finish's own Undo already takes the placement back with the rest of the change.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim. This part proves the browser half. TASK-215 proves the `npm test` half): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with two books already On deck, finishing book 2 of 4 of an
unfollowed series puts book 3 On deck at ordinal 3 and never book 4; the
finish's Undo leaves On deck at 1–2, no follow row and book 2 Reading; the
chip takes book 3 off and leaves the series `reading`; with book 3 in
2027-Q1, or Parked, On deck is unchanged; with the series at `off`, On deck
is unchanged; an Unlisted book 3 goes On deck as To read in the finish's
transaction and the chip puts it back Unlisted; a subseries' next book is
chosen over the series'; finishing book 4 of 4, a DNF and a read loaded
through the ETL add nothing. In the browser (0.11) at 390 and 1280px: the
chip is reachable by keyboard, nothing resolves to `--danger`, axe passes.
- [ ] AC-2: Given the AC-1 fixture, finishing book 2 from the Library shows a chip whose accessible name contains *On deck* and book 3's title, where the plan placed it (on the toast or behind *+N*). Tapping it, or Enter on it after F6, writes the take-back. Its own toast offers Undo, and Undo puts book 3 back On deck third. After a reload, Status → *Up next*'s On deck lists what the last action left.
- [ ] AC-3: A finish that placed nothing (book 4 of 4, or book 3 already in 2027-Q1) draws the toast exactly as before this task: the same chips and the same *+N* count.
- [ ] AC-4: The chip appears after a finish from In flight's *Finished* and from the books dashboard's *✓ finished*, as well as from the Library.
- [ ] AC-5: `design/mockups.html` § `finishoffer` draws the chip where the plan placed it, at 360, 834 and desktop, before the code. `design/mockups-index.md`'s `finishoffer` row names it, with a notes entry citing task 5.36 and D-218.
- [ ] AC-6: The toast and the *Follow…* sheet meet the UX floor (`docs/04-design.md` § 10): the chip is a real button named for its book, ≥ 44px tall on a phone; contrast holds in light and dark; under reduced motion the toast appears without its slide; no computed colour equals `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- The placement, the finish's undo and the take-back's writes (TASK-215).
- Redesigning the capped toast, or 6.24's *+N · Follow…* sheet, beyond placing this one chip.
- A chip for an author's or a universe's next book.
- The series review (5.37).

## Files likely touched

- `src/lib/follow-offer.ts`: the On deck chip, and `toastShare`'s place for it
- `src/components/ToastOffer.tsx`: draws it on the toast
- `src/components/FollowSheet.tsx`: if the chip, or the *Now reading* chip it displaces, moves behind *+N*
- `src/components/FollowOffer.tsx` / `src/components/Undo.tsx`: carry the finish response's placed book into the offer
- `design/mockups.html`, `design/mockups-index.md`: the `finishoffer` frames
- `test/undo.test.tsx` (it tests `toastShare`): the chip's place
- `test/e2e/follows.spec.ts` or `test/e2e/on-deck-next.spec.ts` (new): AC-1's browser half, AC-2 to AC-4, tagged per D-161

## Verification

- Automated: the e2e spec at w390-light and w1280-light (plus `@floor` where it checks contrast, size and axe); `test/undo.test.tsx` for `toastShare`; `test/e2e/follows.spec.ts` still passes.
- Manual: in `npm run dev` on a fixture series (book 2 Reading), *Finished* on book 2 → the toast names book 3 *On deck*; tap the chip → Status → *Up next*'s On deck no longer lists book 3; the chip's Undo → it is back last.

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
