---
id: TASK-213
title: 5.35 Close a quarter (1 of 2) — carry what's in hand, and the decisions for the rest
status: Ready
depends_on: [TASK-207, TASK-210]
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-213 — 5.35 Close a quarter (1 of 2) — carry what's in hand, and the decisions for the rest

## Goal

When a quarter ends, the books you're reading or listening to move into the next quarter on their own. Every other unread book left in it waits for you to choose where it goes, and each choice can be undone.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.35 Close a quarter: carry what you're reading, decide the rest (M17; owner intake 2026-12-04), *What carries* and *What is decided* bullets. D-210. Depends on 5.34 (TASK-209 to TASK-212), 5.33 (TASK-207, TASK-208), 5.15 and 5.22 (done). Feature F-23. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Split, 1 of 2** (`workflow.splitPolicy: split`: plan rewrites with no tap, an idempotent run and its undo, four verbs; then a line, an Inbox row and a sheet). This part is the data and the API. TASK-214 draws the review, and **its merge ticks 5.35**.
- **One branch (owner, 2026-12-05):** the tasks of 5.33, 5.34 and 5.35 (TASK-207 to TASK-214) may be built on one branch and one PR.
- **Why:** today a finished quarter's unread books stay in it, folded under *Earlier this year* (5.22, `quarterGroups` in `src/lib/plan-rail.ts`), and count against nothing current.
- **What carries.** When a quarter ends, its books Reading or Listening (1.23), and a planned reread being read (5.26, `reading_plan.reread`, D-206), move into the next quarter in their old order. Read and Stopped books stay where they are: a read book's row says where it was read. **Stop and ask at plan time** (it rewrites `reading_plan` rows without a tap, which CLAUDE.md asks about first, and nothing in the app runs on a schedule: `vercel.json` has no cron, and the GitHub schedules are backup, CI and preview cleanup). How the move runs. Proposed: the first request on or after the new quarter's first Eastern day (D-67) runs it once, in one transaction under the plan's lock (`inPlan`, `src/db/writes.ts`), and running it again changes nothing. The other way is a scheduled job. Also: whether carried books go to the top of the next quarter or its end (proposed: the top, ahead of what was planned there, because they are in hand); and how *once* is known (derived from what is left in the ended quarter, or a row per closed quarter: a new table, so ask).
- **What is decided.** Every other book left in the ended quarter (To read, never started) is listed for a choice, each one write with Undo: **Next quarter** (joins the end of the quarter you're in now: `planMove`), **On deck** (joins its end, TASK-207), **Someday** (the plan row goes, the status stays: `moveToSomeday`), or **Park** (5.15's park through `saveBookStatus`). Until it is decided, a book stays in the old quarter. Each undo (`undoPlanMove`, `undoBookStatus`) puts it back at its ordinal there. TASK-209's closed-quarter check doesn't block the carry or *Next quarter*: the quarter you're in is open.
- **When the review is due.** While any such book is left in the quarter that just ended. Derived, never stored (hard rule 2). One query (proposed `quarterClose(userId, today)`) answers the carried books from the last run, the books to decide, and whether it is due, for TASK-214's line, Inbox row and sheet. The plan says whether quarters ended before the last one count too (proposed: only the quarter just ended).
- Data model: `docs/03-data-model.md` § 2. Decisions (2.9), § 4 (if the plan adds a table). `.claude/rules/schema.md` (the four levels, Parked). Architecture: `docs/02-architecture.md` § 5 (the route).
- Decisions: D-210, D-37, D-105, D-203, D-204, D-206, D-67, D-91. Hard rules 2, 3 and 4.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the whole `npm test` half: the close's carry, running it again, its Undo, the review listing E and F, *Next quarter* and *Someday*, and the review no longer due. TASK-214 proves the browser half): (proposed; the owner agrees it by merging or edits it first)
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
- [ ] AC-2: With today 2026-12-31, the close moves nothing. On 2027-01-01, two concurrent first requests produce one carry: 2027-Q1 holds each carried book once, with contiguous ordinals.
- [ ] AC-3: A planned reread being read in 2026-Q4 carries with A and B, keeping `reread`. A Stopped book stays in 2026-Q4. After the carry, 2026-Q4's remaining books are at contiguous ordinals 1–N.
- [ ] AC-4: Deciding E *On deck* puts it at On deck's end (TASK-207's rank), and deciding F *Park* writes `parked` and removes its plan row. The undo of each puts the book back in 2026-Q4 at its ordinal, To read. A decision on a book that isn't in the ended quarter answers 404 and writes nothing.
- [ ] AC-5: With every leftover book decided, the review is not due. With 2026-Q4 holding only Read books, it is not due on 2027-01-01.

## Out of scope

- The dashboard line, the Inbox row, the sheet and the *carried* toast (TASK-214).
- Planning the next quarter itself (5.34) and its *Done planning* (TASK-210).
- Carrying books out of a bare year, or into a quarter other than the next one.
- A push or email notice (D-105; 7.6).

## Files likely touched

- `src/db/writes.ts` — the carry, its undo, and the four decisions through the existing helpers
- `src/db/queries.ts` — `quarterClose`: carried, to decide, due
- `src/lib/quarter-close.ts` (new, pure) — which quarter just ended for a given today, and the carried order
- `src/app/api/plan/close/route.ts` (new) — GET the review, POST a decision and its undo, the carry's undo
- where the carry is triggered (per the plan's answer: a server read on the books routes, or a scheduled job)
- `docs/02-architecture.md` § 5 — the route
- `test/quarter-close.test.ts` (new) — AC-1's `npm test` half, AC-2 to AC-5

## Verification

- Automated: `test/quarter-close.test.ts`, pinning today; `test/plan-reread.test.ts` and `test/parked.test.ts` still pass.
- Manual: on the test database (`npm run test:db:reset`, then a fixture with a book Reading in last quarter's plan and today pinned to the new quarter's first day), the first books page load moves it to the current quarter's top, and the review lists the To read ones.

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
