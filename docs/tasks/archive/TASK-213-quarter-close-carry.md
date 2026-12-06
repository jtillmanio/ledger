---
id: TASK-213
title: 5.35 Close a quarter (1 of 2) — carry what's in hand, and the decisions for the rest
status: Done
depends_on: [TASK-207, TASK-210]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 805b6480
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

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the whole `npm test` half: the close's carry, running it again, its Undo, the review listing E and F, *Next quarter* and *Someday*, and the review no longer due. TASK-214 proves the browser half): (proposed; the owner agrees it by merging or edits it first)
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
- [x] AC-2: With today 2026-12-31, the close moves nothing. On 2027-01-01, two concurrent first requests produce one carry: 2027-Q1 holds each carried book once, with contiguous ordinals.
- [x] AC-3: A planned reread being read in 2026-Q4 carries with A and B, keeping `reread`. A Stopped book stays in 2026-Q4. After the carry, 2026-Q4's remaining books are at contiguous ordinals 1–N.
- [x] AC-4: Deciding E *On deck* puts it at On deck's end (TASK-207's rank), and deciding F *Park* writes `parked` and removes its plan row. The undo of each puts the book back in 2026-Q4 at its ordinal, To read. A decision on a book that isn't in the ended quarter answers 404 and writes nothing.
- [x] AC-5: With every leftover book decided, the review is not due. With 2026-Q4 holding only Read books, it is not due on 2027-01-01.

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

- The carry must also run on the Inbox's and the plan page's renders, and `quarterClose.carried` is derived with no record of the run (no per-book Undo ordinal, misses a carried book with no start date). (approved at plan) → `docs/tasks/TASK-214-quarter-close-review.md` § Context
- A Read book's planned reread that hasn't started, in the ended quarter, is neither carried nor listed to decide; D-210 says every other unread book is decided. → `docs/tasks/TASK-214-quarter-close-review.md` § Context (open question for the plan)
- A carried planned reread whose book already has a non-reread row in the quarter you're in is only deleted from the old quarter (nothing is inserted, so the reread is lost from the plan; its undo restores it) → not tracked: needs a Read book with a historical row in the quarter it is to be reread in, and the move's undo puts it back
- Only the quarter just ended is closed: a book still Reading in an older quarter stays there if the dashboard wasn't opened for a whole quarter → not tracked: the stated D-210 scope (Decision 3)

## Plan

*Approved by the owner 2026-12-06 ("approve plan with recommendations"; every proposal in Context taken).*

### Decisions

1. **How the move runs: on the first request.** `carryEndedQuarter(userId, day)` runs on the books dashboard's server render, before its wave, from the new quarter's first Eastern day (D-67). A cheap peek (one query, no transaction) answers "nothing to carry" on every other load; only a hit opens the transaction under the plan's lock (`inPlan`) and re-reads, so two first requests make one carry. Nothing is scheduled (no cron; `vercel.json` has none). The other pages that show the plan (the plan page, the status screen, the Inbox) are not wired here: TASK-214 adds the Inbox's with its row; a plan page opened first shows the old quarter until the dashboard is.
2. **Carried books go to the top** of the next quarter, in their old order (1…k), ahead of what was planned there. A carried book already in the next quarter just leaves the old one and keeps its place.
3. **"Once" is derived, never stored** (hard rule 2, and no new table): the carry moves the ended quarter's books that are Reading or Listening (a planned reread being read is one: its row keeps `reread`), so a second run finds none. Read, Stopped (DNF) and To read books stay. Only the quarter just ended counts (`endedQuarter(day)`: the one before the quarter `day` is in).
4. **The carry's undo** is the existing `undoPlanMoves` over the `PlanMove`s the carry answers, each `prior.ordinal` taken at the moment that book left (ascending), so undoing last first restores both quarters exactly. Because "once" is derived, a book still Reading in the ended quarter is carried again on the next request: the undo is for the moment, and says so in its route doc.
5. **Decisions** (`decideLeftover`): the book must be To read, live, with a plan row in the ended quarter, else 404. *Next quarter* is `planMove(ended → the quarter you're in)` (its end), *On deck* `planMove(→ on_deck)`, *Someday* `planMove(→ someday)` (the row goes, the status stays), *Park* `saveBookStatus(parked)`. Each answers its own undo payload: a `move` for `undoPlanMove`, a `change` for `undoBookStatus`.
6. **The review** (`quarterClose(userId, day)`, one statement): the ended quarter and the one you're in, `decide` (To read books with a plan row in the ended quarter, in order), `carried` (books Reading or Listening in the quarter you're in whose start is before its first day: they were in hand at the boundary; derived, with no record of the run), and `due` (any `decide`). TASK-214 draws it.
7. **The route** `/api/plan/close`: GET the review; POST `{ bookId, to: 'next' | 'on_deck' | 'someday' | 'park' }`; DELETE `{ moves }` (the carry's undo), `{ move }` or `{ change }`.

### Steps

1. `src/lib/quarter-close.ts` (pure): `quarterBefore`, `endedQuarter(day)`, `quarterStart(period)`; unit tests inside `test/quarter-close.test.ts`.
2. `src/db/writes.ts`: `carryEndedQuarter` (peek, then the locked carry) and `decideLeftover`, with their types.
3. `src/db/queries.ts`: `quarterClose`.
4. `src/app/api/plan/close/route.ts`: GET, POST, DELETE, validating bodies as `/api/plan` does.
5. `src/app/books/page.tsx`: `await carryEndedQuarter` before the wave (a failure is logged and the page draws).
6. `test/query-budget.test.ts` (`/books`: 16 → 17 queries, 1 → 2 waves) and `docs/02-architecture.md` (the route; the budget with its reason).
7. `test/quarter-close.test.ts`: the roadmap Check's `npm test` half and AC-2 to AC-5.

### Files

- `src/lib/quarter-close.ts` (new), `src/db/writes.ts`, `src/db/queries.ts`, `src/app/api/plan/close/route.ts` (new), `test/quarter-close.test.ts` (new), `docs/02-architecture.md`: as listed in Files likely touched.
- `src/app/books/page.tsx` (**not listed**, but "where the carry is triggered" is): the one trigger.
- `test/query-budget.test.ts` (**not listed**): `/books` budget.

### Test strategy

- AC-1 (`npm test` half): `test/quarter-close.test.ts`, day 2027-01-01: 2026-Q4 holds X1, X2, A (Reading, 3rd), Y, B (Listening, 5th), C (Read), E and F (To read); 2027-Q1 holds G and H. Run the carry: 2027-Q1 is A, B, G, H at 1–4 and 2026-Q4 keeps the rest contiguous; a second run changes nothing (rows compared before and after); its undo restores both quarters' exact (book, ordinal) lists. `quarterClose`: due, listing E and F; E *Next quarter* lands fifth; F *Someday* has no plan row and is still To read; then not due.
- AC-2: day 2026-12-31 moves nothing; two concurrent `carryEndedQuarter` calls on 2027-01-01 leave each carried book once with contiguous ordinals.
- AC-3: a planned reread being read carries with `reread` kept; a DNF stays; the remainder is 1…N.
- AC-4: *On deck* lands at On deck's end; *Park* writes `parked` and removes the plan row; each undo (`undoPlanMove`, `undoBookStatus`) puts the book back in 2026-Q4 at its ordinal, To read; a book not in the ended quarter, or not To read, answers 404 and writes nothing (through the route handler).
- AC-5: all decided → not due; 2026-Q4 holding only Read books → not due.
- `test/query-budget.test.ts` runs the books page; `test/plan-reread.test.ts`, `test/parked.test.ts` and the books-dashboard tests still pass.

### Revisions after approval

- **Decision 7, the route's DELETE.** It takes `{ moves }` (the carry's undo) and `{ move }` (a decision's), not `{ change }`: *Park*'s undo is a status change, which `DELETE /api/progress/book` already takes back with the `change` the POST answers, validation and all. Duplicating that validation here would drift; the route's doc says where it goes.
- **Step 2, the peek.** `carryEndedQuarter` always opens its transaction and reads under the lock; the cheap "anything in hand?" read is `endedQuarterInHand` in `src/db/queries.ts` (raw SQL, called by the dashboard before the carry), so the query-budget test counts it: `/books` 17 queries in 2 waves, not the 16 in 1 wave the plan guessed.
- `parsePlanMove` (`src/db/writes.ts`) keeps a planned reread's flag, so the carry's undo through the route restores a reread as one (a planned file; `/api/plan/rebalance` shares it, harmlessly).

### Risks / open questions

- A page render now writes (once per quarter, idempotently, under the plan lock); the rest of the render waits one round trip more on /books (one query on every other day).
- The undo of a carry is momentary (Decision 4).
- 8 files: at the size line, not over.

### Follow-ups (approved at plan)

- TASK-214 needs the carry on the Inbox's and the plan page's server renders too, and the per-book Undo of a derived `carried` list has no recorded ordinal (`quarterClose.carried` is derived): its plan settles both. → `docs/tasks/TASK-214-*.md` § Context (placed at close-out)


## Review log

Verify R1 PASS | CI R1 cancelled by the next push | Audit R1 PASS (a mutation of parsePlanMove's reread handling fails exactly the AC-3 route undo) | Spec R1 CHANGES (two plan deviations unrecorded; code and ACs pass) → recorded under Revisions after approval | Schema R1 APPROVE (5 minors, none blocking) | UI n/a (ui: false)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1 (spec-reviewer CHANGES, paperwork only; schema-reviewer APPROVE)
- First-pass AC FAILs: 0
- Plan revisions after approval: 3 (see Revisions after approval)
