---
id: TASK-306
title: 5.64 Surprise me
status: Review
depends_on: [TASK-294, TASK-296, TASK-300]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 4311cd7f
---

# TASK-306 — 5.64 Surprise me

## Goal

When you can't choose, one tap picks a book that fits, and says why.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.64 Surprise me (M17; owner intake 2026-12-18). Feature F-65. D-253. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The sheet** is `src/components/PlanSheet.tsx` (a sheet on the phone, the side rail from 1024px), fed by `GET /api/plan/suggestions` and `GET /api/plan/search`. TASK-294 drew it whole: build this part of that frame.
- **The pool** is TASK-300's (the suggestions and *Everything that matches*, under the filters in force and the room left), less the books already shown in this sitting, which the sheet sends. The server draws, with a seed the tests pin. Every fitting book is as likely as another.
- **Why it fits** is put together from facts the row already has: its length against the room, owned on paper, a genre not read this year, its own suggestion reason when it has one. At most three.
- **Nothing fits:** the answer names what to loosen, the filters first, then the room.
- Worked out on request, never stored (hard rule 2).
- The browser suite is near its ceiling (D-161, 6 min a shard): prove in vitest what vitest can, keep new specs to what needs a browser, and read CI's `e2e-budget` summary.
- Decisions: D-253, D-104, D-206, D-222. Rules: `.claude/rules/ui.md`. Design: `design/mockups.html` § `plan` (TASK-294). Hard rules 2 and 6.
- *From TASK-296 (5.58, PR #519):* the filters in force are `filters` in `PlanBody`; read them as words with `planFilterWords(filters, genreName)` and `planFilterSentence(words)`, and as a query with `planFilterQuery(filters)` (`&genre=…&tag=…`, or "" with none), all in `src/lib/plan-filters.ts`. *Nothing fits* can name the filters with the same sentence the sheet's *Nothing matches* uses. *Everything that matches* is paged 20 at a time with `&after=<last id>`, so a pool read is the suggestions plus those pages, not one answer. A book placed under a filter that a later change would hide sits in *Placed just now* (D-262): it is still in the sitting, so don't draw it again.
- *From TASK-301 (5.61, PR #532):* the row of controls is `PlanFilters`, whose `lead` prop puts *Draft my quarter* before *Filter*: *Surprise me* goes there too. The Filter button is found by `.pf-open`, no longer as the row's first button. An open draft stands in for the groups (`drafting` in `PlanBody`), so decide what *Surprise me* does while one is open; `draft.changed()` redraws it after a write. The sheet has one spoken line, `.ps-said`: say the pick through it, not a second live region.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: with three fitting books and one too long for the room, three
draws in one sitting answer the three, each once, and never the long one;
a book held by an unread earlier one is never drawn; with a filter that
leaves none the answer is empty and names the filter; drawing writes
nothing. In the browser (0.11) at 390px: *Surprise me*, *Another*, *Put in
Q1*, Undo, by keyboard, with the pick announced; axe passes.
- [x] AC-2: Given every fitting book shown once, *Another* starts over and says so.
- [x] AC-3: Given an Unlisted book drawn and placed, it moves to To read in that quarter, and Undo puts both back.
- [x] AC-4: Given a book of unknown length, it is never drawn.
- [x] AC-5: Given *Put in* refused because the book was planned elsewhere, the sheet says so and offers *Another*.
- [x] AC-6: The pick: the UX floor (`docs/04-design.md` § 10) is met: its title a heading, the pick announced once, focus staying on *Another*, 44px on the phone, no motion that reduced motion would have to remove; contrast holds in light and dark; nothing resolves to `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- *Surprise me* outside the planning sheet.
- Weighting by taste or mood (L-14).

## Files likely touched

- `src/lib/plan-draft.ts`: the draw, beside the draft's pool
- `src/app/api/plan/draft/route.ts`, or a route beside it
- `src/components/` (new): the pick
- `src/components/PlanSheet.tsx`: its way in
- `test/plan-draft.test.ts`, a component test, `test/e2e/plan-sheet.spec.ts`

## Verification

- Automated: `test/plan-draft.test.ts` (the draws, no repeats, none fits), a component test, one flow at w390-light in `test/e2e/plan-sheet.spec.ts` with axe.
- Manual: in `npm run dev`, *Surprise me* a few times → expected: a different book each time, each one a book you could read next.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- A To read book whose release is after the quarter ends can be drawn, and drafted (approved at plan) → docs/05-roadmap.md § 5.65 (new)
- A row's own *Put in Q1* can plan an Unlisted book a second time when it was planned elsewhere since the sheet was read; it was so before this task → docs/05-roadmap.md § 5.66 (new)
- Decision D-273: what *Surprise me* draws, says and refuses (approved at plan, but for two points the reviews added, agreed by merging: the least shown are drawn first, and a book said *Not now* to can still be drawn) → docs/review/decisions.md § D-273
- Past 200 draws in one sitting a book can come back early, since the request names the last 200 → not tracked: accepted, no sitting is that long
- With book 1 of a series put in from the card and book 2 drawn next, undoing book 1 leaves book 2 on the card → not tracked: accepted, planning out of order by hand is allowed
- Two rounds finished under two different filters, then both taken off, can repeat a book without the line that says so (spec review, not blocking) → not tracked: accepted, each round said so when it began
- A refusal that lands after a filter changed mid-write shows nowhere when no group lists that book (spec review, not blocking) → not tracked: accepted, the card already shows another book
- In `next dev` only, focus lands on a list row after *Take off Long* on the card (UI walk) → not tracked: a production build puts it on *Another*, checked three times
- A suggestion's line with its own "·" makes three reasons read as four (UI walk) → not tracked: accepted, the line reads the same in the groups

## Plan

Approved by the owner on 2026-12-23 ("approve plan with recommendations", given when the task was started; the
recommendations below are the choices taken). The task is `model: sonnet`; it runs in an Opus session, as TASK-301 and
TASK-305 did on the same words.

**Steps**

1. **The draw** (`src/lib/plan-draft.ts`, pure): `surprise({ pool, room, shown, seed, reread })`. A book can be drawn when
   it is To read or Unlisted (with the *A reread* filter in force, Read, planned as a reread), meets the filters, waits for
   no earlier book, and has a known length that fits the room. One is picked by the seed, each as likely, among those not
   in `shown`; when all were shown it starts over, never with the one shown last while another fits. With none, it counts
   what matched and why each fell out: longer than the room, no known length, waiting for an earlier book.
2. **Why it fits**, at most three, in the task's order: *fits the 527k left*, *on your shelf in paper*, *a genre you
   haven't read this year*, then its suggestion's own line when that says something else.
3. **The read** (`quarterSurprise`, `src/db/queries.ts`): `draftPool`, then the drawn book's cover and whether its genres
   are new this year (`plan_sheet`'s *A change of genre* rule). With none and filters in force, the pool is read once
   more without each filter, so the answer offers only a filter whose removal leaves a book; when only taking all of
   them off does, it offers that; when nothing would, the room is what it names.
4. **The route** (`src/app/api/plan/surprise/route.ts`, new): GET `period`, `seed`, `shown` once a book, and the filters.
   No-store, writes nothing; the draft route's 400s and its 409 for a quarter not open yet.
5. **The card** (`src/components/SurpriseMe.tsx`, new): button between *Draft my quarter* and *Filter*; the title an h3
   under the kicker; said once through `.ps-said`; *Another* keeps focus; loading, error with *Try again*, nothing fits.
6. **Placing** goes through `POST` / `DELETE /api/plan/draft` (`placeMany`), not the row's own write: that one adds a
   second plan row when an Unlisted book was planned elsewhere meanwhile, where `placeMany` refuses and names the place
   (AC-5). The placement joins the sheet's own (`placed`), so its row, the toast and the card share one Undo; when the
   card moves on, a placed book the sheet doesn't list joins *Placed just now* (D-262).
7. **In the sheet** (`src/components/PlanSheet.tsx`): on a quarter that is open, as the draft is. *Surprise me* leaves an
   open draft (what was kept waits, D-268 (6)) and *Draft my quarter* closes the card. A filter changed draws again; a
   plan that moved draws again when the book shown no longer fits, or nothing did. Closing the sheet forgets what was
   shown; closing the card doesn't.
8. **Styling** in `src/app/globals.css` with its tokens; the two frames, their note and the undrawn states in
   `design/mockups.html` redrawn to match (the title a heading, no second live region), `design/mockups-index.md` kept right.
9. **Decision** row, "follows D-253, D-267 and D-268": the choices above.

*Revised in review (steps 1 and 4):* `shown` is every draw in order, a book once for each time, not once a book. The
books shown least are drawn first, so a filter taken off mid-sitting never brings one back before the unseen ones.

**Files** (not in "Files likely touched": marked +): `src/lib/plan-draft.ts`, `src/db/queries.ts` +,
`src/app/api/plan/surprise/route.ts`, `src/components/SurpriseMe.tsx`, `src/components/PlanSheet.tsx`,
`src/app/globals.css` +, `design/mockups.html` +, `design/mockups-index.md` +, `test/plan-draft.test.ts`,
`test/surprise-me.test.tsx`, `test/mockup-plan-sheet.test.ts` +, `test/e2e/plan-sheet.spec.ts`.

**Size**: 12 files, no schema change. Not split: it is one read and one card, and the frame and its tests go with them.

**Test strategy**

| AC | Proof |
|---|---|
| AC-1 | `test/plan-draft.test.ts` § Surprise me (three draws, the long one, a held book, a filter that leaves none, writes nothing); `test/e2e/plan-sheet.spec.ts` "5.64 Check" at w390-light by keyboard, with axe |
| AC-2 | `test/plan-draft.test.ts` (starts over), `test/surprise-me.test.tsx` (says so) |
| AC-3 | `test/plan-draft.test.ts` (an Unlisted book drawn, placed and undone on the database) |
| AC-4 | `test/plan-draft.test.ts` (unknown length never drawn, whatever the seed) |
| AC-5 | `test/plan-draft.test.ts` (the 409 names the place), `test/surprise-me.test.tsx` (the line and *Another*) |
| AC-6 | `test/surprise-me.test.tsx` (heading, one spoken line, focus); `test/e2e/plan-sheet.spec.ts` "5.64 AC-6" at six widths, light and dark |

**Risks**: PR #538 (5.62) edits `PlanSheet.tsx`, `globals.css` and the mockup too, so a rebase is likely if it merges first.

**Follow-ups found while planning**: a To read book whose release is after the quarter can be drawn, and drafted.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS (`9515641b`) | R2 stopped, out of date once Spec R2 reported | R3 on `5dee159b`: every suite passed, one of them on a rerun (`eslint-ignores.test.ts` hit its 5 s limit on a loaded machine and passed alone; the views and ETL suites were run after it)
- Schema R1 APPROVE (3 minor: 2 fixed, 1 accepted)
- Spec R1 CHANGES (every AC PASS; 5 wiring fixes, such as the card closed during a write) → R2 CHANGES (AC-2: a round finished under a narrower filter started over unsaid) → R3 APPROVE
- Audit R1 PASS | PR review: no issues
- UI R1 PASS, on the test database with seeded books (a worktree has no passcode for development): all six ACs, 360 to 1280px, light and dark
- CI R1 PASS (`9515641b`) → R2 PASS (`5dee159b`, the whole browser suite)
- Close-out follow-ups check APPROVE | Drift R1 update first (behind 1, PR #541; both added a row to `docs/review/decisions.md`) → rebased, both rows kept | Verify R4 PASS

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 4
- Review rounds: 3
- First-pass AC FAILs: 0 (AC-2 failed in round 2, on a round 1 fix)
- Plan revisions after approval: 1 (`shown`, from the reviews)
