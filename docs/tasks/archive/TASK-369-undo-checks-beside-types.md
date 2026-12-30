---
id: TASK-369
title: 6.77 Every route reads its body the same way (3 of 3) — each undo's check sits beside its type
status: Done
depends_on: [TASK-368, TASK-380]
size: M
model: opus
autonomy: attended
ui: false
lane: split
merge: 2
plan_status: checked
planned_at_commit: 78219d18
---

# TASK-369 — 6.77 Every route reads its body the same way (3 of 3) — each undo's check sits beside its type

## Goal

What an Undo sends back is checked beside the type it checks, so changing one without the other is hard to do.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.77 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-7, step 4. Decision: D-282.
- **Split, 3 of 3**, and this part ticks 6.77. It waits for TASK-380 so that each check goes straight to its final module.
- **Already right:** `isFranchiseChange`, `isFollowChange`, `isHideChange`, `isMusicChange`, `isRemoveChange`, `isAddChange`.
- **To move, with the small checks only they use:** `parked/review` (`validChange`), `progress/book` (`validNote`, `validPlanRow`, `validChange`), its `note`, `position`, `rank` (`validRows`, `validChange`) and `read` (`validCopied`, `validRedate`, `validLogged`), `watch/status` (`validRow`, `validChange`), `watch/views` (`isChange`), `books/owned` (`parseChange`, `parseCopy`) and `plan` (`parseMove`). Look for others with `grep -rnE ': unknown[^)]*\)' src/app/api`.
- **The plan's move may be checked twice:** `parseMove` in `src/app/api/plan/route.ts` and `parsePlanMove` with the plan writes. Compare them. If they accept different things, stop and ask which is right.
- A check in `src/db` may use `src/lib`; it must not import a route.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; TASK-367 and TASK-368 proved it for every route; this part must keep it passing):
`npm test`: a test fails when a route under `src/app/api` defines its own `bad`
or body reader, and every route test passes with its expected answers
unchanged.
- [x] AC-2: A test fails when a file under `src/app/api` defines a check for a type that `src/db` exports.
- [x] AC-3: Given an undo with a field missing, of the wrong kind, or unknown, each route named above answers the status and message it answers today, and writes nothing.

## Out of scope

- What any undo accepts.
- `progress/issue`'s `validPrior`, which moves with its write (TASK-386) if that comes first.

## Files likely touched

- the ten route files above
- the `src/db` modules that own each type: `settings-writes.ts`, `book-status-writes.ts`, `book-read-writes.ts`, `book-copy-writes.ts`, `plan-writes.ts`, `watch-writes.ts`, `watch-view-writes.ts`
- `test/bad-body.test.ts`

## Verification

- Automated: the source test fails on the code before this task; every undo suite passes unchanged; `npm run test:no-e2e`.
- Manual: none; nothing on screen changes.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- `src/db/book-add-writes.ts` is 55 KB with this, so it wants a `largeFiles` line in `.claude/kit.json` → not tracked: `docs/tasks/TASK-385-delete-queries-file.md` § Context already says any module over about 50 KB joins that list
- `progress/issue`'s `validPrior` stays in its route, on a type of the route's own → not tracked: already in `docs/tasks/TASK-386-comics-mark-write.md` § Context, and the source test here fails if that type moves to `src/db` without its check
- The source test sees a check whose return type is written, not one that says only yes or no, nor one inline in a handler → not tracked: none is known to be left, and a check like that is found by the grep in this task's Context

## Plan

_Planned by the `split` lane on 2026-12-30 against `main` at `78219d18`._

**The plan's two move checks accept the same.** `parseMove` and `parsePlanMove` differ in two places only. A `prior` row's period is tested with `isPlanPeriod` in one and with "`isPlanEnd`, but not `someday`" in the other; `src/lib/quarter.ts` defines `isPlanEnd` as `isPlanPeriod`'s pattern plus `someday`, so they are one rule. A book id is 1 to 200 characters in both, written two ways. So `parseMove` goes and the route calls `parsePlanMove`. No question for the owner.

**There are more than ten.** The task's grep finds the ten routes named and these, whose checks AC-2 covers too, word for word ("a check for a type that `src/db` exports"):

- An undo's: `books/name`, `books` (its DELETE), `plan/draft`, `plan/rebalance`, `shelves/[id]`, `watch/shelves`, `watch/shelves/[id]`, and `runs/[runId]/issues`, which checks its undo inside DELETE against a type `undoInsert` gives no name.
- A request's, where the type is `src/db`'s: `books` (`AddBookItem`), `books/bulk` (`BookItem`), `plan/draft` (`Place`), `releases` (`DatedRelease`), `watch/titles` (`AddInput`), `music/artists` (`FollowInput`).

They all move. A list of exceptions would make AC-2 untrue.

**What stays, by the rule and not by a list:** a route's parse of its own request, where a `src/db` type is one field of the route's own shape: `parse` in `watch/franchises/[id]`, `watch/views/[id]`, `shelves/[id]` and `watch/shelves/[id]` (which calls the moved undo check), `names` in `books/name/keep`, and `parse` in `books/backfill`.

### Steps

1. **`test/undo-checks.test.ts`** (new), on the code as it is.
   - *AC-3:* a table, one row per undo whose check moves, the ten routes' and the eight others' (`runs/[runId]/issues` too, whose check stops being inline): a token as the write answers it, how the body carries it, the message, the fields that may be missing, and a value no write sends for each field that takes one of a list. For each: the token as it is answers what it answers today on an empty database (409 or 404: so it passed the check, and the table isn't refusing everything); then each field, nested ones too, left out and of the wrong kind; then the unknown values and an unknown extra field. Each answers its status and message, and `counts()` is the same. It passes before the move and after it.
   - *AC-2:* a source test on the syntax tree. A route file has a check for a `src/db` type when a function in it, of any form, takes an `unknown` and its return type names a type imported from `@/db/…`, straight or through the file's own type aliases; or takes a `Record<string, unknown>`, or a parameter with no type written (a callback), and returns such a type itself. A filter that only drops `undefined` (`plan/close`) is no check. With cases of its own, each shape caught and each harmless one not, the parse that wraps a `src/db` type in the route's own shape among them. It fails now, naming each file.
2. **`src/lib/field-checks.ts`** (new): the small checks that a moved check and its route, or two moved checks, both use: `isRecord`, `isId` (1 to `MAX_ID`), `hasOnly` (exactly these keys), and the shelves' `MAX_TEXT`, `isText`, `isStoredText`, `isOrder`, `isRemovalOrder`, which the two shelf routes hold word for word. Checks with another rule (200 characters, say) stay as they are.
3. **Move each check beside its type**, body unchanged, named for the type. What a route's other methods also use is exported from there.

   | Module in `src/db/` | Gets | From `src/app/api/` |
   |---|---|---|
   | `settings-writes.ts` | `isParkedReviewChange` | `parked/review` |
   | `book-status-writes.ts` | `isBookStatusChange`, `isNoteChange` and `MAX_NOTE`, `isNoteChangeOf` (the DNF's: another book's is refused, and the note has no cap), `isPositionChange` and `isPosition`, `isBookRedate`, `WRITABLE_STATUSES` | `progress/book` and its `note`, `position`, `read` |
   | `book-read-writes.ts` | `isRankChange` (on the `isRankRows` there, which `validRows` copies), `isReadCopyChange` and `isCopyId`, `isPastRead` | `progress/book/rank`, `read` |
   | `book-copy-writes.ts` | `parseCopyChange`, `isOwnedFormat`, `isCopyName` | `books/owned` |
   | `book-name-writes.ts` | `parseNameChange` | `books/name` |
   | `book-add-writes.ts` | `parseAddBookItem`; `parseBookItem`; `parseAddedEntry`, which is the DELETE's checks on every field but `note` | `books`, `books/bulk` |
   | `book-release-writes.ts` | `parseDatedRelease` | `releases` |
   | `book-shelf-writes.ts`, `title-shelf-writes.ts` | `ShelfUndo` and `parseShelfUndo`; `TitleShelfUndo`, `parseTitleShelfUndo`, `parseTitleShelfAddChange` | `shelves/[id]`; `watch/shelves/[id]`, `watch/shelves` |
   | `plan-writes.ts` | `parsePlaces`, `parsePlacedMany`, `isBookIds`, `parseUnparked` | `plan/draft`, `books` |
   | `plan-quarter-writes.ts` | `RebalanceUndo` and `parseRebalanceUndo`, on `src/lib/quarter.ts`'s `isQuarter`, not the looser one in `plan-writes.ts` | `plan/rebalance` |
   | `watch-writes.ts`, `watch-view-writes.ts` | `isWatchChange`, `watchTarget`, `parseAddInput`; `isViewChange`, `isViewName` | `watch/status`, `watch/titles`; `watch/views` |
   | `music-writes.ts` | `parseFollowInput` | `music/artists` |
   | `comics-writes.ts` | `InsertUndo`, `isInsertUndo` | `runs/[runId]/issues` |

   No route changes a status, a message or the order it checks in.
4. **Prove the bodies only moved**: `git diff --color-moved=dimmed-zebra` read through, and what isn't a move listed in the PR.
5. The touched suites, then `npx tsc --noEmit`, `npm run lint`, `npm run test:no-e2e`. Close-out: 6.77 ticked, its `docs/06-tasklist.md` row, `Done`, archived.

### Files

The 22 routes and 15 modules above; new: `src/lib/field-checks.ts`, `test/undo-checks.test.ts`. Not `test/bad-body.test.ts`: its cases are bodies no route can read, and it must pass unchanged. Every path is level 2 or below. No existing test changes.

### Tests

| AC | Proof |
|---|---|
| AC-1 | `test/bad-body.test.ts`, unchanged: "no route has its own refusal or body reader, but the named exceptions" and the `ANSWERS` table; every route suite, unchanged |
| AC-2 | `test/undo-checks.test.ts` "no file under src/app/api checks a type src/db exports", and its made-up cases. Fails before step 3 |
| AC-3 | `test/undo-checks.test.ts`, the table: passes before step 3 and after, which is what "answers today" asks. Shown to bite by breaking moved checks and seeing it fail |

**Test-audit findings:** `U2-draft-route-drop`, in the draft's GET, whose list check is renamed: its test is `test/plan-draft.test.ts` "a dropped book is left out of the draft, and of a Swap" (added at review). The other open ones on these files are in writes and reads the plan doesn't change (`test-audit.md` lines 25 to 31).

### Risks

- *Two checks with one name but different rules.* The note's two checks, the two `isQuarter`, a 200 and a 300 character id. The table has a row on each side.
- *A circle of value imports in `src/db`.* `test/module-boundaries.test.ts` catches one. No new import between `src/db` modules goes against the ones there.
- *Size.* About 40 files, past the 8 a task should have, and kept whole: each move is small and mechanical, and AC-2 is only true when all of them have moved.

### Follow-ups found while planning

- `book-add-writes.ts` passes 50 KB with this, so it wants a `largeFiles` line in `.claude/kit.json` → not tracked: `docs/tasks/TASK-385-delete-queries-file.md` § Context already says any module over about 50 KB joins that list.
- `progress/issue`'s `validPrior` stays, on a type of the route's own → not tracked: already in `docs/tasks/TASK-386-comics-mark-write.md` § Context.

## Review log

_Filled by /implement-task. One line per round._

- Plan check R1: four fixes, applied.
- The new test on the code before the move: 69 of 70 passed; the source test failed, naming the 36 checks still in routes. After it: 70 of 70.
- Four moved checks broken on purpose (`isWatchChange`, `parseCopyChange`, `hasOnly`, `isInsertUndo`): the table caught three. A case for an insert's empty undo (and an add's) was added, and it caught all four; the checks were put back.
- Verify R1 PASS (7,207 vitest, 446 ETL). PR #720 opened.
- Spec R1 CHANGES (every AC PASS and every move equivalent; `U2-draft-route-drop` was open on a function the diff touches) → its test added; the table now compares each table's rows, not their number.
- Schema R1 APPROVE (one minor: an insert and its undo had each their own caps) → one pair, in `comics-writes.ts`.
- Verify R2 PASS on that (7,208 vitest, 446 ETL).
- Audit R1 PASS: 29 breaks made on purpose, 21 caught; most of the rest were size limits → cases added for them and for a reread that isn't yes or no (tests only; both files pass).
- Spec R2 APPROVE (R1's finding closed; the close-out's follow-ups and ticks) | UI n/a | Drift R1 merge as-is.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (the test for `U2-draft-route-drop`)
