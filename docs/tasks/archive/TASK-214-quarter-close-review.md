---
id: TASK-214
title: 5.35 Close a quarter (2 of 2) — the review: the dashboard line, the Inbox row, the sheet and the carried toast
status: Done
depends_on: [TASK-213, TASK-212]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 8180759f
---

# TASK-214 — 5.35 Close a quarter (2 of 2) — the review: the dashboard line, the Inbox row, the sheet and the carried toast

## Goal

After a quarter ends, the books dashboard says which books carried over (with Undo) and offers a short review of the ones left. You decide each book there, or in the plan sheet when the next quarter's plan is due too.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.35 (M17), *Where* and *Not drawn yet* bullets. D-210, D-105. Feature F-23. Its **Check:** is the contract.
- **Split, 2 of 2.** TASK-213 built the carry, the decisions and `quarterClose`. This part draws them, and **its merge ticks 5.35**.
- **One branch (owner, 2026-12-05):** the tasks of 5.33, 5.34 and 5.35 (TASK-207 to TASK-214) may be built on one branch and one PR.
- **The carried notice.** After a carry, the dashboard says *2 books carried into Q1 2027* with Undo (TASK-213's carry undo). The plan says whether it is the app's Undo toast or a line that stays for the day.
- **The line and the Inbox row.** While the review is due, the books dashboard's rollup slot (`src/app/books/page.tsx`, `data-slot="rollup"`, beside 5.15's and 5.34's lines) shows a grey *Close Q4 2026: 3 books left →*, and the Inbox (`src/app/inbox/page.tsx`, `src/lib/inbox.ts`) lists one *Close Q4 2026* row at its top, as TASK-212's reminder does. No nudge copy, never red (`.claude/rules/ui.md`). The plan sets their order against the other lines and rows.
- **The sheet.** Both open one sheet listing the carried books (each with Undo) and the books to decide. Each book to decide has four verbs, each a real button naming its book and each one write with an Undo toast: *Next quarter*, *On deck*, *Someday*, *Park*. Deciding the last book closes the review.
- **One step with 5.34.** When TASK-212's *Plan Q1 2027* is due too, the two are one step: the plan sheet (`src/components/PlanSheet.tsx`) opens with a *Left from Q4* group first, carrying the same four verbs, and the separate *Close* line folds into the *Plan* line. The plan says how the two lines read together.
- **Not drawn yet.** `design/mockups.html` gains the line (§ `bdash`), the Inbox row (§ `capture`), the review sheet and the *carried* notice, and *Left from Q4* in the planning sheet (§ `plan`), at phone, tablet and desktop widths. `design/mockups-index.md` lists them (`ui.redrawFiles`).
- Design: `design/STYLE_GUIDE.md` § 14 (the five slots); `docs/04-design.md` § 10 The UX floor, § 12 The dashboards; the parked review's rows (`src/components/ParkedRow.tsx`, task 5.15) as the pattern for a row of verbs.
- Decisions: D-210, D-105, D-40, D-139.
- *From TASK-213 (5.35, PR #419), for the plan:* what the data part built (D-210). `carryEndedQuarter(userId, day)` runs from the books dashboard's server render only (after `endedQuarterInHand`); the Inbox's and the plan page's renders don't call it, so this part adds it where its row and sheet render. `quarterClose(userId, day)` answers `{ quarter, into, due, decide, carried }`; `carried` is derived (in hand in the quarter you're in, started before its first day) with no record of the run, so it misses a book carried with no start date and has no recorded ordinal for a per-book Undo: the carry's own undo is the `moves` `carryEndedQuarter` answers, which only the render that ran it holds, and a book still Reading in the ended quarter carries again on the next render. `POST /api/plan/close { bookId, to: 'next' | 'on_deck' | 'someday' | 'park' }` answers `{ move }` (undo: `DELETE /api/plan/close { move }`) or, for `park`, `{ change }` (undo: `DELETE /api/progress/book { change }`); `DELETE { moves }` undoes a whole carry. 404 for a book that isn't To read and planned in the ended quarter.
- *From TASK-213 (5.35, PR #419), open question for the plan:* a Read book's planned reread that hasn't started (`status = 'read'`, `reread = true`) in the ended quarter is neither carried (not in hand) nor in `decide` (not To read), so it stays there for good. D-210 says *each other unread book is decided*; should the review list it, with the same four verbs (*On deck* takes no reread, 5.26)?

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, in the browser at 390 and 1280px: the dashboard line opens the sheet; each verb's Undo puts the book back in 2026-Q4; nothing resolves to `--danger`; axe passes. TASK-213 proves the `npm test` half): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with today 2027-01-01, a 2026-Q4 holding Reading A third,
Listening B fifth, a Read C and To read E and F, and a 2027-Q1 holding
G and H: running the close puts A, B, G and H in 2027-Q1 at 1–4 and
leaves C, E and F in 2026-Q4; running it again changes nothing; its Undo
restores both quarters exactly. The review is due and lists E and F;
deciding E *Next quarter* puts it fifth in 2027-Q1, F *Someday* removes
its plan row and leaves it To read, and then the review is not due. In
the browser (0.11) at 390 and 1280px: the dashboard line opens the
sheet; each verb's Undo puts the book back in 2026-Q4; nothing resolves
to `--danger`; axe passes.
- [x] AC-2: Given today 2027-01-01 and Check's fixture, the first visit to the books dashboard says *2 books carried into Q1 2027* with Undo. Pressing Undo puts A and B back in 2026-Q4, and the *Up next in Q1* shelf no longer lists them.
- [x] AC-3: With the review due, the rollup slot shows *Close Q4 2026: 2 books left →* in grey and the Inbox's first rows include *Close Q4 2026*. Both open the sheet listing E and F, each with *Next quarter*, *On deck*, *Someday* and *Park*. After both are decided, the line and the row are gone.
- [x] AC-4: With 2027-Q1's *Plan* reminder also due (TASK-212), the dashboard shows one line, and it opens the plan sheet with *Left from Q4* first, listing E and F with the same four verbs. Deciding E *Next quarter* there adds E to the quarter's plan in the sheet.
- [x] AC-5: `design/mockups.html` draws the line (`bdash`), the Inbox row (`capture`), the review sheet, the *carried* notice and *Left from Q4* in the planning sheet (`plan`) at phone, tablet and desktop widths, and `design/mockups-index.md` lists them (task 5.35).
- [x] AC-6: The line, the Inbox row and the sheet meet the UX floor (`docs/04-design.md` § 10): the sheet draws its loading and error states; every verb is a real button naming its book, ≥ 24px (44px on a phone row); focus returns to the line when the sheet closes; contrast in light and dark; no computed colour on the dashboard or the sheet equals `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- The carry, the decisions' writes and the due rule (TASK-213).
- The *Plan* reminder itself and *Done planning* (TASK-212).
- Reviewing quarters older than the one just ended, unless TASK-213's plan made them part of the review.

## Files likely touched

- `src/components/QuarterCloseLine.tsx` (new, as `ParkedReviewLine.tsx`) — the dashboard line and the carried notice
- `src/components/QuarterCloseSheet.tsx` (new) — the review sheet and its verbs
- `src/app/books/page.tsx` — reads `quarterClose`, draws the line and the notice
- `src/app/inbox/page.tsx`, `src/lib/inbox.ts` — the *Close Qn* row
- `src/components/PlanSheet.tsx` — *Left from Q4* first when both are due
- `design/mockups.html`, `design/mockups-index.md` — the frames
- `test/e2e/quarter-close.spec.ts` (new) — AC-1's browser half, AC-2 to AC-4; `test/inbox.test.ts` — the row

## Verification

- Automated: `test/e2e/quarter-close.spec.ts` at w390-light and w1280-light with axe, pinning today to 2027-01-01 on the test database; `test/inbox.test.ts`.
- Manual: on the test database with today pinned to a quarter's first day, the books dashboard shows the carried notice and the *Close* line. The sheet's verbs each move a book, and each Undo puts it back.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- A Read book's planned reread that hasn't started, left in a quarter that ended, is never reviewed (approved at plan) → `docs/05-roadmap.md` § 5.35b
- The carried books have no per-book Undo, against the roadmap's *each with Undo*: there is no recorded ordinal and the carry runs again for a book still Reading; the toast's Undo takes the whole carry back → not tracked: a decision the owner accepts by merging, see the PR
- The carry's Undo lasts for the visit (`?carry=off`): the next visit carries a book still Reading in the ended quarter again → not tracked: TASK-213's stated design, recorded in the PR
- F-23's row in `docs/01-product.md` doesn't name 5.34b or 5.35b → not tracked: a planning-doc edit that needs the owner's approval

## Plan

*Approved at the plan gate (owner, 2026-12-07: "approve plan with recommendations"; every question below took its recommendation).*

**Steps**

1. `src/lib/quarter-close.ts` (pure): `closeLine(close)` (*Close Q4 2026: 3 books left*), `folds(planDue, close)` (the review folds into the plan step when `close.due && planDue === close.into`), `leftFrom(close)` (*2 left from Q4*).
2. `carryOnRender(userId, day, skip)` (peek, carry, log a failure; answers the carry or null) lives in a new `src/db/carry.ts`, not `writes.ts` as first planned: it needs `endedQuarterInHand` from `queries.ts`, and `writes.ts` and `queries.ts` import nothing of each other (revision after approval, 2026-12-07). The books dashboard, the Inbox and the plan page call it (213's follow-up); `?carry=off` skips it for one visit.
3. `CarriedNotice` (client, `src/components/CarriedNotice.tsx`): pushes one Undo toast, *2 books carried into Q1 2027*, whose Undo is `DELETE /api/plan/close { moves }` and then `router.replace` of the same URL with `?carry=off`, so the refresh doesn't carry them again.
4. `CloseRows` (client, `src/components/CloseRows.tsx`): one row per book to decide, four real buttons (*Next quarter*, *On deck*, *Someday*, *Park*), each `POST /api/plan/close`, a toast and a row *✓ … · Undo* (a move's `DELETE { move }`, a park's `DELETE /api/progress/book { change }`), a neutral line when a write fails. Used by the sheet and by the plan sheet's group.
5. `QuarterCloseSheet.tsx` (client): `CloseOpener` (a button that opens the shared `Sheet`; the dashboard line and the Inbox row are its two faces). The sheet fetches `GET /api/plan/close` (skeletons while it loads, a neutral error with *Try again*), lists the carried books read-only, then `CloseRows`; all decided reads *Nothing left to decide*.
6. `QuarterCloseLine.tsx` (server, the line) and the Inbox row; `PlanReminderLine` takes `left` for the folded line (*Plan Q1 2027 · 2 left from Q4 →*). Order in the rollup slot: Coming out, Close, Plan, Parked review, progress link. Inbox: Close row, Plan row, Parked review; the folded case is the Plan row alone with *started 1 Jan · 2 left from Q4*.
7. `PlanSheet.tsx`: `figures.leftFrom` (the ended quarter, only when it folds); the sheet on the due quarter opens with a *Left from Q4* group first (`CloseRows` on `GET /api/plan/close`), above *On deck*.
8. Pages: `books/page.tsx`, `inbox/page.tsx` and `books/plan/page.tsx` read `quarterClose` in their one wave and call `carryOnRender` first; budgets bumped with the reason in `docs/02-architecture.md`.
9. Mockups: `design/mockups.html` (`bdash` line and carried toast, `capture` row, the review sheet, `plan` *Left from Q4*) at phone, tablet and desktop; `design/mockups-index.md`.
10. Tests and CSS (`.close-line`, `.cl-verbs`, tokens only).

**Files** (beyond *Files likely touched*): `src/lib/quarter-close.ts`, `src/db/writes.ts` (`carryOnRender`), `src/components/CarriedNotice.tsx`, `CloseRows.tsx`, `PlanReminderLine.tsx`, `src/app/books/plan/page.tsx`, `src/app/globals.css`, `test/query-budget.test.ts`, `docs/02-architecture.md`, `test/e2e/shard-times.json`.

**Test strategy**
- AC-1/AC-2 (browser): `test/e2e/quarter-close.spec.ts`: the carry's toast and Undo (A, B back in the ended quarter, shelf without them); each verb's Undo puts the book back; axe; no `--danger`.
- AC-3: the spec (line, row, sheet, both decided, gone) and `test/inbox.test.ts` (the row, the folded case).
- AC-4: the spec (one line, sheet opens on *Left from Q4*; E *Next quarter* shows *In Q1 · Undo*), and `test/plan-page.test.tsx` (the group first).
- AC-5: `test/mockups.test.ts`-style check if one exists, else the frames by eye and `design/mockups-index.md`.
- AC-6: the spec's floor checks (names, 24/44px, focus back, contrast, loading and error states by a failed route).
- `test/quarter-close-ui.test.ts` (new): the pure helpers.

**Questions, taken at their recommendation**
- *Carried notice:* a toast with Undo (the carry's `moves` live only in the render that ran it, and the Undo window is 8s as TASK-213 built it), not a line that stays. Its Undo adds `?carry=off` so the refresh doesn't carry again; a fresh visit does (a book still Reading in the ended quarter carries, as 213 says).
- *Per-book Undo on carried rows:* none. There is no recorded ordinal and the carry would run again; the sheet lists them read-only. The whole carry's Undo is the toast's. (Deviation from the Context's *each with Undo*; no AC asks for it.)
- *Unstarted planned reread in the ended quarter:* not listed here. Listing it changes `decide` and the due rule, which are TASK-213's and out of scope; it stays reachable from the plan page's Move. → follow-up, roadmap 5.35b.
- *AC-2's shelf clause:* *the Up next shelf no longer lists them* can never fail, because the shelf (`quarterShelf`) lists To read books only and A and B are Reading and Listening. The spec asserts the shelf lists neither before and after the Undo, and the Undo is proved on the plan rows. (Deviation from the AC's wording.)
- *Where the Inbox row is tested:* `test/quarter-close-screens.test.ts` (which pins 2027-01-01), not `test/inbox.test.ts`.
- *Day pinning:* a browser can't fix the server's day, so the spec derives the ended quarter and the quarter you're in from today (always defined), sets `plan_opens_weeks` to 0 so the quarter you're in is the one due, and the roadmap's 2027-01-01 numbers stay with TASK-213's vitest. (Deviation from *Verification*'s pinning.)

**Risks**: the Undo window (8s) in the spec; focus when the opener leaves the page after the last decision (falls to the page heading); the budgets of three routes grow by one query each.

**Follow-ups (approved at plan)**
- A Read book's planned reread left in an ended quarter is never reviewed → `docs/05-roadmap.md` § 5.35b (new item).

## Review log

Verify R1 PASS | CI R1 cancelled by the review-fix push | Spec R1 CHANGES (AC-2 shelf clause UNTESTED, carry.ts and the Inbox test's place unrecorded) → fixed, recorded in the Plan | Schema R1 APPROVE | Audit R1 PASS (AC-5 is by eye; the browser test now writes the toast's words out) | UI: not run (sign-in needs the passcode, which the session may not read; the spec covers the floor at 360, 834 and 1280px, light and dark) | Drift R1 merge as-is | CI R2 PASS (all ten shards)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1 (R1 PASS: 160 files, 3200 tests)
- Review rounds: 1 (spec CHANGES, fixed in one commit; schema APPROVE; audit PASS with a note)
- First-pass AC FAILs: 0 (the spec reviewer's AC-2 shelf clause was UNTESTED)
- Plan revisions after approval: 1 (`carryOnRender` in `src/db/carry.ts`, not `writes.ts`)
