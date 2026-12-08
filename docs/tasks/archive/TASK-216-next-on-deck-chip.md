---
id: TASK-216
title: 5.36 Finishing a book puts the next one On deck (2 of 2) — the finish toast's On deck chip
status: Review
depends_on: [TASK-215]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 0ed8299f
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

- [x] AC-1 (roadmap **Check:**, verbatim. This part proves the browser half. TASK-215 proves the `npm test` half): (proposed; the owner agrees it by merging or edits it first)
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
- [x] AC-2: Given the AC-1 fixture, finishing book 2 from the Library shows a chip whose accessible name contains *On deck* and book 3's title, where the plan placed it (on the toast or behind *+N*). Tapping it, or Enter on it after F6, writes the take-back. Its own toast offers Undo, and Undo puts book 3 back On deck third. After a reload, Status → *Up next*'s On deck lists what the last action left.
- [x] AC-3: A finish that placed nothing (book 4 of 4, or book 3 already in 2027-Q1) draws the toast exactly as before this task: the same chips and the same *+N* count.
- [x] AC-4: The chip appears after a finish from In flight's *Finished* and from the books dashboard's *✓ finished*, as well as from the Library.
- [x] AC-5: `design/mockups.html` § `finishoffer` draws the chip where the plan placed it, at 360, 834 and desktop, before the code. `design/mockups-index.md`'s `finishoffer` row names it, with a notes entry citing task 5.36 and D-218.
- [x] AC-6: The toast and the *Follow…* sheet meet the UX floor (`docs/04-design.md` § 10): the chip is a real button named for its book, ≥ 44px tall on a phone; contrast holds in light and dark; under reduced motion the toast appears without its slide; no computed colour equals `--danger`; screenshots at each `ui.viewports` width.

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

- Candidate decision, amending D-183: when a finish puts the series' next book On deck, the finish toast's one chip is *On deck: <title>*, not the narrowest *Now reading* chip, and every *Now reading* chip goes behind *+N · Follow…* (the owner chose this placement at the plan gate). Taking the chip off hands the slot back to *Now reading*. → docs/OWNER-CHECKLIST.md § Approvals from follow-ups
- The `finishoffer` frames no longer draw a *Now reading* chip's own toast (*Not following Era One*, was frame 2); the behaviour is unchanged and `follows.spec.ts` still covers it. → not tracked: informational, the notes entry says so
- The dev-database data the ui-verifier changed through the app (Gentleman Bastard's books 2 and 3, and two read rows on book 2) is not fully back as found; no UI route deletes a read. → not tracked: for the owner, in the final report (dev database only)

## Plan

Approved 2026-12-08 (owner, at the plan gate). **Placement (the Context's stop-and-ask):** the *On deck* chip
replaces the *Now reading* chip on the toast, and every *Now reading* follow moves behind *+N · Follow…* into the
sheet. When the chip is taken, its own toast carries the chips left, capped again, so the narrowest *Now reading*
chip is back on the toast.

**Finding:** the Library's status control, In flight's *Finished* and the dashboard's *✓ finished* all build their
toast in `useBookWrite` (`src/components/useBookWrite.ts`), so the chip is added in one place.

### Steps

1. **Mockup first (AC-5).** `design/mockups.html` § `finishoffer`: in the first frame (360), the 834 frame and the
   desktop frame, the toast row is *On deck: The Hero of Ages ×* and *+5 · Follow…* (Era One joins the hidden).
   Frame 2 becomes the chip's own toast: *The Hero of Ages: off On deck* · *back to Someday*, Undo, then *Now
   reading* Era One and *+4 · Follow…*. In the fifth frame (the sheet), Era One joins *Now reading*. The desktop
   frame's focus ring moves to the chip. A notes entry cites task 5.36 and D-218. `status`' books *Finished* toast,
   drawn "as `finishoffer` draws it", gets the same chip. `design/mockups-index.md`: the `finishoffer` and `status`
   rows name it.
2. **`src/lib/follow-offer.ts`:** `deckChip(onDeck, decked, then)`, a `FollowChip` with `row: "deck"`. Its take
   POSTs `/api/plan/decked` `{ decked }`, and its entry's Undo DELETEs with the answer's `decked`. The label is
   *{title}: off On deck*, and the detail comes from `prior`: *back to Someday* (to_read), *back to Unlisted*, or
   *back to no status* (null). `then` runs after the take and after the undo. `toastShare` keeps the deck chip
   when there is one; `hidden` is then every *Now reading* chip followed by the rest, in order.
3. **`src/components/Undo.tsx`:** `FollowChip.row` gains `"deck"`, and `isFollowChip` counts it (the doc says so).
4. **`src/components/useBookWrite.ts`:** `BookWritten.onDeck: OnDeck | null`. When `onDeck` and `change.decked`
   are both present, the deck chip goes first in the finish's chips, with `then` = `router.refresh()`.
5. **`src/components/ToastOffer.tsx`:** a kept deck chip draws without the *Now reading* label (the row isn't
   that group), as *On deck: {title} ×*, with an sr-only prefix giving the accessible name *Take off On deck:
   {title}*. `FollowSheet` is unchanged: the deck chip is never in `hidden`.
6. **`test/e2e/follows.spec.ts` fixture:** Book Three goes in 2027-Q1 in `beforeEach`, so its finishes place
   nothing and its 6.24 toasts stay as drawn (part of AC-3's evidence).
7. **`test/e2e/on-deck-next.spec.ts` (new)** and **`test/undo.test.tsx`**: the tests below.

### Files

- `design/mockups.html`, `design/mockups-index.md`: the frames (step 1). The `status` toast is not in "Files
  likely touched", but it is the same file and would drift otherwise.
- `src/lib/follow-offer.ts`, `src/components/Undo.tsx`, `src/components/useBookWrite.ts`,
  `src/components/ToastOffer.tsx`: the chip.
- `test/undo.test.tsx`, `test/e2e/follows.spec.ts`, `test/e2e/on-deck-next.spec.ts` (new): the tests.
- Not touched: `FollowSheet.tsx`, `FollowOffer.tsx` (the deck chip never reaches the sheet).

### Test strategy

- **AC-1 (browser half), AC-6:** `on-deck-next.spec.ts`, a `@floor` test with `@at-w390-light`: the chip is
  reached by F6 and Tab, nothing resolves to `--danger`, axe passes, the chip is ≥ 44px tall, contrast holds in
  light and dark, the toast appears without its slide under reduced motion, screenshots.
- **AC-2:** a behaviour test. Finish book 2 from the Library: the chip is named for *On deck* and book 3. F6, then
  Enter on it, writes the take-back (no `reading_plan` row, the series still `reading`). Its Undo puts book 3 back
  On deck after the fixture's two books, last. After a reload, *Up next*'s On deck matches.
- **AC-3:** a behaviour test. Finishing book 4 of 4, and finishing book 2 with book 3 in 2027-Q1, show the toast's
  *Now reading* chip and *+N* exactly as 6.24 drew them. `follows.spec.ts` still passes.
- **AC-4:** behaviour tests, one each from In flight's *Finished* and from the books dashboard's *✓ finished*.
- **AC-5:** the spec-reviewer reads the frames and the index rows (manual).
- **Unit:** `test/undo.test.tsx`: `deckChip`'s take sends `{ decked }`, its entry's label and detail for each
  `prior`, its Undo sends back the answer; `toastShare` keeps the deck chip and hides every *Now reading* chip.

### Risks

- Other specs may leave books On deck in the shared test database, so "third" is checked against the fixture's
  two books and as the last row, not as a fixed ordinal.
- Size: 9 files, more than the 8 the size check allows. Kept whole (owner, at the plan gate): it is already 2 of 2,
  there is no schema change, the mockup must land in the same PR before the code, and `Undo.tsx` and
  `ToastOffer.tsx` are small edits.

## Review log

_Filled by /implement-task. One line per round._

Verify R1 PASS (an earlier run was invalidated: an e2e `--list` rebuilt the test database under it; re-run clean) | CI R1 PASS (a64a990c) | Spec R1 CHANGES (roadmap Check: keyboard reach at 1280 was untested; AC-6: no 412 screenshot) → fixed in 71073f68 (the keyboard test also runs at w1280-light; the floor test is @feel) | CI R2 PASS (71073f68, every shard) | Audit R1 PASS (AC-3's tests are guards by design) | UI R1 PASS (390, 412, 1280 and the rest; light and dark at 360 and 1280) | Spec R2 not re-run: its two fixes touched only the e2e spec and shard times, and the auditor and CI covered both

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2 (the first invalidated, not failed)
- Review rounds: 1 (spec-reviewer R1 CHANGES, fixed; auditor and ui-verifier PASS)
- First-pass AC FAILs: 0 (two coverage gaps found by the spec-reviewer: roadmap Check at 1280, AC-6 at 412)
- Plan revisions after approval: 0 (two files outside the plan's list, `books-dashboard.spec.ts` for AC-4 and `shard-times.json` for the new spec, are named in the PR)
