---
id: TASK-373
title: 6.78 The browser sends a write one way (4 of 4) — planning
status: Done
depends_on: [TASK-372]
size: M
model: sonnet
autonomy: attended
ui: false
lane: send
merge: 3
plan_status: checked
planned_at_commit: 1166cb0b
---

# TASK-373 — 6.78 The browser sends a write one way (4 of 4) — planning

## Goal

Every write in the app is sent the one way, and a component that builds its own fails a test.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.78 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-7. Decision: D-282.
- **Split, 4 of 4**, and this part ticks 6.78.
- `send`'s rules are TASK-370's: a refusal comes back with its status and reason; a dropped connection or a 5xx throws. **Today's callers don't all treat a 5xx that way**, so check each one's message for a 400, a 409, a 500 and a dropped connection before and after.
- Each component keeps its own toast, undo and refresh. No wording changes.
- `PlanSheet.tsx` has eleven calls, some of them reads, which stay. The file is guarded: read it in ranges.
- A closed quarter's refusal is put into words by `plan-open`. Keep them.
- *From PR #738 (TASK-370, 6.78):* `refusal` (`plan-open`) now takes `send`'s refusal. `RebalanceSheet.tsx` still holds a `Response`, so it reads the body itself where it calls `refusal`: that goes when it calls `send`. Its own `send` hides the import. `undoError(res)` in `src/lib/undo-refusal.ts` goes once nothing holds a `Response`; `refusedUndo` stays.

*From PR #741 (TASK-372, 6.78):*

- `send` takes `PUT` too (`PlanRecipe` sends one).
- A refusal doesn't throw, and TypeScript notices a missing `!res.ok` only where the body is read as its success type: not on an undo or a write whose answer is ignored.
- A file's own `send` hides the import: rename it first. A 2xx that isn't JSON throws.
- A helper that both reads and writes has to split: the `GET` stays a plain `fetch` with no `content-type` and no `JSON.stringify`, or the list still counts the file.
- Tests the audit needed: a 500 case doesn't cover a refusal; for each status a file singles out, also give **another** status the route's words and check they don't show, or a widened condition passes.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part empties the named list):
`npm test`: `send` answers a 400, 404 and 409 with the route's reason and throws
on a 500 and on a dropped connection; a test fails when a component outside
its named list builds a JSON write itself, and that list is empty at the end;
and the component tests pass with their expected messages unchanged.
- [x] AC-2: The test's named list is empty, and given a component that builds a JSON write itself the test fails and names the file.
- [x] AC-3: A move into a quarter that is over shows the words it shows today.

## Out of scope

- Reads (`GET`).
- Splitting `PlanSheet.tsx`.

## Files likely touched

- `CarriedNotice.tsx`, `CloseRows.tsx`, `FinishSeries.tsx`, `LookBack.tsx`, `PlanDraft.tsx`, `PlanRecipe.tsx`, `PlanSheet.tsx`, `RebalanceSheet.tsx` in `src/components`
- `test/send.test.ts`: the list

## Verification

- Automated: `test/send.test.ts`; the plan component tests pass unchanged; `npm run test:no-e2e`.
- Manual: `npm run dev`, move a book between quarters and Undo; review a quarter that ended → expected: as before.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- An Unlisted or Parked book put into a quarter that isn't open yet, from a planning sheet left open, says *That book has already been moved.*, a fourth screen that drops the route's words → `docs/review/tech-debt.md` § TD-31
- What is left of TD-38 now that every JSON write goes through `send` (`CheckDates` sends no body and stays as it is, TASK-371): one shared `/api/settings` save, and the watch, shelf, rank and quarter-close routes called from two or three places → `docs/review/tech-debt.md` § TD-38
- TD-39 was already done by roadmap 6.58 and is now marked so → `docs/review/tech-debt.md` § TD-39
- AC-3's "a quarter that is over" reads two ways; both keep today's words and both are tested → not tracked: the task is done, and the PR's Judgment calls say how it was read

## Plan

_Planned by the `send` lane on 2026-12-31 against `main` at `1166cb0b`._

The last eight files stop calling `fetch` for a write and call `send` (`src/lib/send.ts`). Every toast, message, undo, refresh and focus move stays as it is, and so does each request's route, method and body. Then the test's list is empty and `undoError` goes.

**How AC-3 is read.** "A quarter that is over" fits two cases, and both keep today's words, so nothing needs deciding: a quarter **not open yet** refuses, and the route's *Q2 2027 opens 18 Mar.* is shown (the Context's "closed quarter"); a quarter **already over** still takes books (`isQuarterOpen`), and the toast says *Put in Q1 2027*. Tests hold both. Say so in the PR's **Judgment calls**.

### Steps

1. **Tests first, on the old code.** Write the message, undo and AC-3 cases (*Test strategy*, "New cases") and run them before any source change. They hold today's behaviour, so they must **pass**. If one fails, the expectation is wrong: correct the test, never the message. Commit them.
2. **Convert** by the table below, in this order: `CarriedNotice`, `CloseRows`, `LookBack`, `PlanRecipe`; `FinishSeries`, `PlanDraft`; `RebalanceSheet`; `PlanSheet`. After each file run its tests and `npx tsc --noEmit`, and take it off `STILL_BY_HAND` in `test/send.test.ts`.
3. **The guard**, once the list is empty (*The guard*, below).
4. **`undoError` goes** from `src/lib/undo-refusal.ts`, and `test/undo.test.tsx`'s seven uses change (*`undoError`*, below). In `src/lib/send.ts` only the header comment changes: "but the ones test/send.test.ts still lists" is no longer true.
5. **The breaks** (below), each seen to fail and put back.
6. `/verify`, then the close-out: this part ticks roadmap 6.78 and its row in `docs/06-tasklist.md`.

**The pattern**, for a write and its undo:

```ts
const res = await send<{ undo: unknown }>(url, "POST", body);   // a 5xx or a drop throws: the caller's catch says its line
if (!res.ok) { …today's words, from res.status, res.error and res.body… }
const { undo } = res.body;
// in the undo:
const back = await send(url, "DELETE", { undo });
if (!back.ok) throw refusedUndo(back);                            // was: throw await undoError(back)
```

- **Every refusal has to be handled**, and TypeScript says so only where `res.body` is read as its success type: not in an undo, `savePace`, `saveView` or `decide`. Without the check a refused write looks saved.
- `send` is the right one everywhere here, never `sendOutside`: none of these routes asks an outside service.
- Every route below answers JSON on every 2xx (each was read), so `send` can parse it.
- The reads stay plain `fetch` with no `content-type` and no `JSON.stringify`. In these files both appear only in the writes, so nothing else has to move.

### What changes, file by file

"Throws" means a plain `Error`.

| File | What changes |
|---|---|
| `CarriedNotice.tsx` | The undo: `send("/api/plan/close", "DELETE", { moves })`; refused → `refusedUndo`. The `router.replace` with `carry=off` stays after it |
| `CloseRows.tsx` | `decide`: `send<{ move?: PlanMove; change?: unknown }>("/api/plan/close", "POST", { bookId: b.id, to })`. `!res.ok`: status 404 → *That book has already been decided.* and `router.refresh()`; any other refusal → *Couldn’t save that.* The undo picks its route by `change !== undefined`, as today: `/api/progress/book` with `{ change }`, else `/api/plan/close` with `{ move }`; refused → `refusedUndo`. The `json` constant goes |
| `LookBack.tsx` | `savePace`: `send("/api/settings", "PATCH", { minutesPerDay })`; refused → throw a **plain** `Error`, not `refusedUndo`: its Undo is `savePace` again and shows no reason today. `GET /api/plan/look-back` stays |
| `PlanRecipe.tsx` | `putRecipe`: `send<{ before: RecipeSlot[]; after: RecipeSlot[] }>("/api/plan/recipe", "PUT", body)`; refused → `refusedUndo` (keep the comment); return `res.body`. The two `GET`s stay |
| `FinishSeries.tsx` | The `GET` keeps `answer(res)`. The class `Refused` goes: `answer` throws `new UndoRefused(body.error)`, and both `instanceof Refused` become `instanceof UndoRefused`. `plan()`: `send<{ undo: unknown }>("/api/plan/series", "POST", { series: series.id, period, ...split })`; refused → `throw refusedUndo(res)`, which is an `UndoRefused` with the route's words for a 409 and a plain `Error` otherwise, exactly `answer`'s rule. Its undo: `send("/api/plan/draft", "DELETE", { undo })`; refused → `refusedUndo`. `JSON_HEADERS` goes |
| `PlanDraft.tsx` | The `GET`s keep `answer(res)`, and the class `Refused` stays, since it carries `books`. `add()`: `send<{ undo: unknown }>("/api/plan/draft", "POST", …)` with today's body; a 409 with `res.error` → `throw new Refused(res.error, ids)`, any other refusal throws. `ids` is `(res.body.books as { id: string }[] \| undefined)?.map((b) => b.id) ?? null`: *Draft again* drops those books, so they must still arrive. Its undo → `refusedUndo`. The `json` constant goes |
| `RebalanceSheet.tsx` | Its own `send` hides the import: **replace it first** with `const rebalance = <T,>(method: "POST" \| "DELETE", body: unknown) => send<T>("/api/plan/rebalance", method, body);`. `decide`: the same line over `rebalance`'s answer (`ok` → null, 409 → `fits`, else `failed`; a throw → `failed`). `takeBackAccept` and `move`'s undo → `refusedUndo`. `move`'s `refused` becomes `(res: Refused) => string` (the type from `@/lib/send`), no longer async; for a 5xx `move` now throws, and `press`'s `catch` says the same *Couldn't do that.* In `QuarterRebalanceBody`: `(res) => refusal(res, FAILED)`. In `RebalanceBody`: `(res.status === 409 ? res.error : null) ?? FAILED`. Fix `takeBackAccept`'s and `move`'s comments only if they no longer hold. `GET /api/plan/rebalance` stays. **One test pins the old source**: `test/rebalance-closed.test.tsx`, "one list, one read, one write and one pressed button in the rebalance sheets", counts `'fetch("/api/plan/rebalance"'` once. Change that string to `'send<T>("/api/plan/rebalance"'` in the same commit; the other three stay. It pins the source, not a message, and is the only existing assertion that changes outside `send.test.ts` and `undo.test.tsx` |
| `PlanSheet.tsx` (guarded: read in ranges) | Six writes in four functions (lines 293, 805, 818, 1184, 1205, 1215). `saveView`: `send("/api/settings", "PATCH", { planView: view })`; refused → throw. `donePlanning`: `send<{ recorded: boolean }>("/api/plan/planned", "POST", { period: target })`; refused, **whatever the status** → `setPlanning(res.error ?? "Couldn’t record it.")` and return (the closed quarter's refusal is a **400** here); its undo, `DELETE` with `{ period: target }` → `refusedUndo`. `write`: `send<AddedEntry>("/api/books", "POST", …)`; 409 → `"moved"`, any other refusal throws; the rest of `write` stays. `writeDrawn`: `send<{ undo: unknown }>("/api/plan/draft", "POST", …)`; a 409 with `res.error` → `{ refused: res.error }`, any other refusal throws; its undo → `refusedUndo`; `headers` goes. The five `GET`s stay (lines 368, 481, 575, 676, 877) |

### The guard

In `test/send.test.ts`:

- `const STILL_BY_HAND: string[] = [];` stays, as the Check's named list, with its comment: nothing is added, a new write calls `send`.
- Take the filter out into `const byHand = (sources: [file: string, text: string][]) => sources.filter(([, text]) => buildsOne(text)).map(([file]) => file).sort();`. The tree test reads each file and expects `byHand(…)` to equal the list; its name becomes "and the list of the ones that do is empty". `NOT_A_SCREEN` and the count over 300 stay.
- New: "names a component that builds one": `byHand` given `["src/components/New.tsx", <a write through send>]` and `["src/components/Old.tsx", <a fetch with a JSON body>]` answers `["src/components/Old.tsx"]`.
- The file's header comment and the list's say the list is empty.

### `undoError`

`refusedUndo` stays; the `Response` twin and its comment go. In `test/undo.test.tsx`, `describe("an undo that is refused says why")` builds its errors with `undoError(answer(…))`. Replace that with a helper that goes the way a screen does, and keep every expectation:

```ts
/** What a screen's Undo throws for this answer: `send`'s own error, or the refusal's. */
const undoing = async (answered: Response): Promise<Error> => {
  fetchMock.mockImplementationOnce(async () => answered);
  try {
    const back = await send("/api/x", "DELETE", {});
    return back.ok ? new Error("it was not refused") : refusedUndo(back);
  } catch (e) { return e as Error; }
};
```

`grep -rn undoError src test` is then empty.

### Messages, before and after

The same words for a 400, 404, 409, 500 and a dropped connection. These edges differ; no route here answers the first four, and the last needs a connection cut at the wrong moment. Put them in the PR:

- A 2xx that isn't JSON counts as a dropped connection, also where nothing read the body before (the undos, the pace, the view, *Keep it*, *Accept*).
- *Done planning*, on a 5xx with a JSON `error`, says *Couldn’t record it.* Today it would print the server's words. The route's 500 has none.
- *Surprise me*'s *Put in*, on a 409 with no reason, says *Couldn’t place it.* Today it says nothing.
- A blank reason gives the screen's own line, not an empty one (all but the quarter's rebalance, whose `refusal` reads the body as before).
- A 2xx whose body is cut part-way through counts as dropped. Where nothing read the body before, the screen says today that it saved; it will say that it failed, though it saved.

### Files

- Source: the eight components; `src/lib/undo-refusal.ts` (`undoError` goes) and `src/lib/send.ts` (one comment). The last two aren't in *Files likely touched*; the Context's *From PR #738* note asks for the first. Say so in **Judgment calls**.
- Tests: `send.test.ts`, `undo.test.tsx`; new cases in `close-rows.test.tsx`, `finish-series-screen.test.tsx`, `look-back-card.test.tsx`, `plan-draft-screen.test.tsx`, `plan-recipe-screen.test.tsx`, `plan-view.test.tsx`, `rebalance-closed.test.tsx`, `surprise-me.test.tsx`, `failure-lines.test.tsx`
- Docs: `docs/05-roadmap.md` (the 6.78 tick only) and `docs/06-tasklist.md` (its Done cell), `docs/review/tech-debt.md` (the follow-ups), this file

**Size.** Over 8 files, as the task says: each holds its own copy of the same few lines, and it is already part 4 of 4.

**Level 3**: `src/lib`, `src/components`, `test/`, `docs/`. No route, schema, migration, service, key, dependency or workflow; no drawing; no change to what is stored, how a date is written or read, or what is ranked. If the work turns out to need anything else, stop: it is the owner's.

### Test strategy

Tests use `TEST_DATABASE_URL` only. No browser spec is added or changed; CI runs them on the PR.

| AC | Proof |
|---|---|
| AC-1, `send` | `test/send.test.ts`, there today: "answers a %i with the route's reason" (400, 404, 409); "throws on a %i, whatever it says" (500, 503); "throws when the connection drops, before the answer or part-way through it" |
| AC-1, the guard and the empty list | Same file, `describe("no file builds its own JSON write")`: the tree test, with the list empty |
| AC-1, messages | Every component test passes with its expected messages untouched, and the new cases below |
| AC-2 | The empty list, and "names a component that builds one". On the old code the tree test with an empty list fails and names the eight files |
| AC-3, not open yet | There today: `rebalance-closed.test.tsx` "the quarter's sheet shows the server's reason, stays open and offers no undo" and "so does the year's"; the routes in `plan-closed-writes.test.ts`. New: *Done planning*, *Finish this series* and *Add these*, each refused with `reason: "closed"` (below) |
| AC-3, already over | The rule the routes use (`assertOpen`), there today: `plan-open.test.ts` "a bare year, On deck, Someday and a quarter already over are never closed". New: a book put in a quarter from the year's sheet says *Put in Q1 2027* (below) |

**New cases**, each in the file whose fixtures it needs. "The three failures" are a refusal with words the screen must **not** show (`{ error: "internal words" }`), a 500 (`new Response(null, { status: 500 })`: words in it would fail on the old code for *Done planning*), and a dropped connection (the fake throws `TypeError("Failed to fetch")`). A 500 alone doesn't cover a refusal: `send` throws on it by itself. Skip a case a test there already holds.

Two things about the harnesses. The toast cuts a leading "Couldn't undo. " off a reason (`Undo.tsx`, `reason`), so fake an undo's 409 as `{ error: "It has moved since." }` unless the case gives its own words. And `plan-view.test.tsx` has to grow: `draw` takes optional figures and a target (today `FIGURES` and `TARGET`); its `fetch` throws "unexpected fetch" for `/api/plan/planned`, `/api/books`, `/api/plan/rebalance` and `suggestions?target=2027`, so each new case wraps the default with `fetchMock.getMockImplementation()`, as `describe("6.78: Put in that didn't save")` there does; an Unlisted book is `{ ...suggestion(…), unlisted: true }`.

| File | Case | Expected |
|---|---|---|
| `close-rows.test.tsx` | A verb: a 400 and a 409 with words, a 500, a drop | *Couldn’t save that.*, the buttons stay, no *already been decided*, `onDecided` not called |
| | The row's *Undo* refused with a 409, for a move and for a park | *Couldn’t undo it: it has moved since.*, and the row stays decided |
| | The **toast's** *Undo* refused with a 409 and a reason | *Couldn't undo …* with the reason under it |
| | New `describe`: `CarriedNotice` with `into="2027-Q1"` and one move (one array, made outside the render) | *1 book carried into Q1 2027*; *Undo* sends `DELETE /api/plan/close { moves }` and `router.replace` gets an address holding `carry=off`. Refused with a 409 and a reason: the reason shows and `replace` isn't called. Add `router.replace.mockReset()` to the file's `beforeEach`, which doesn't reset it today |
| `finish-series-screen.test.tsx` | *Put…*: a 409 `{ reason: "closed", error: "Q1 2027 opens 1 Jan." }` | The words, and *Look again* |
| | A 404 with words, and a drop | *Couldn’t plan them. Nothing was saved.*, no *Look again* |
| | The read refused with a 409 and a reason; with a 404 and words | The reason; *Couldn’t load what’s left of the series.* |
| | In `describe("from the planning sheet")`, with its `plan` and `enter`: the toast's *Undo* refused with a 409 and a reason (the harness's `DELETE` answer becomes settable) | The reason shows under *Couldn't undo* |
| `look-back-card.test.tsx` | The pace: a 400 with words, a drop | *Couldn’t save your pace. It’s still 45.* |
| | Its *Undo* refused with a 409 and a reason | *Couldn't undo Planning at 31 minutes a day.*, and **no** reason |
| `plan-draft-screen.test.tsx` | *Add these*: a 409 `closed` with its words | The words |
| | A 400 with words, a drop | *Couldn’t add them. Nothing was saved.*, the draft stays |
| | The toast's *Undo* refused with a 409 and a reason | The reason shows under *Couldn't undo* |
| `plan-recipe-screen.test.tsx` | *Save recipe*: a 400 with words, a drop | *Couldn’t save the recipe.*, the draft of it stays, no toast |
| | *Undo* refused with a 409 `{ error: "The recipe has changed since." }` | The reason shows under *Couldn't undo Recipe saved.* |
| `plan-view.test.tsx` | The view: a 400 with words, a drop | *Couldn’t save the view. It’s back to Recommended.* |
| | *Done planning* (`{ ...FIGURES, due: TARGET }`): a **400** `{ reason: "closed", error: "Q2 2027 opens 18 Mar." }` | The words, the sheet stays open, no toast |
| | A refusal with no words, a 500, a drop | *Couldn’t record it.* |
| | Recorded (`{ recorded: true }`), then its *Undo* refused with a 409 and a reason; `{ recorded: false }` | *Q2 2027 planned*, then the reason; *Q2 2027 was already planned* with no Undo |
| | An Unlisted book's *Put in* (`unlisted: true`, so it goes to `POST /api/books`): a 409 with words; a 400 with words, a 500, a drop | *That book has already been moved.*; *Couldn’t place it.* |
| | The same book from the **year's** sheet (target `2027`, its `suggestions?target=2027` answered), the chip `.ps-chip[data-to="2027-Q1"]` pressed (AC-3) | The body is `{ item: { use }, destination: { kind: "period", period: "2027-Q1" } }`; the toast says *Put in Q1 2027*; its *Undo* sends `DELETE /api/books`. An answer with `added: []` says *It’s already planned in Q1 2027, and it is on your to-read list now.* |
| | *Accept as a stretch year* in the budget line (figures with the year and the quarter over capacity): saved, then the toast's *Undo* refused with a 409 and a reason (`takeBackAccept`) | The reason shows |
| `surprise-me.test.tsx` | *Put in*: a 400 with words, a drop | *Couldn’t place it.* |
| | The toast's *Undo* refused with a 409 and a reason (`onTakeBack`) | The reason shows |
| `rebalance-closed.test.tsx` | A move, on both sheets: a 400 with words, a drop | *Couldn't do that.* |
| | A 409 with words and no `reason`: the quarter's sheet; the year's sheet | *Couldn't do that.*; the words |
| | *Keep it* and *Accept*: a 400 with words, a drop | *Couldn't keep it.*; *Couldn't accept it.* |
| | A 409 with words: *Keep it*; *Accept* | *Couldn't keep it.*; *2027 fits now. No action is needed.* |
| | A move's toast *Undo* refused with a 409 and a reason (the harness answers `DELETE` with the figures today: give it its own answer) | The reason shows |
| `failure-lines.test.tsx` | The line's own *Undo*, `YearDecision` (`state="settled"`) and `QuarterPaceLine` (`kept: true`): a 409 with words, a 500, a drop | *Couldn't undo it.* |

Read each line in its source before typing it: apostrophes are curly in some files and straight in `RebalanceSheet.tsx`.

**Breaks**, one at a time, each seen to fail and put back: the refusal's `throw` removed from `savePace`, from `saveView` and from `putRecipe`; `refusedUndo` used in `savePace`; `CloseRows`' 404 widened to any refusal; `CloseRows`' undo check removed; `donePlanning`'s refusal limited to a 409; `PlanDraft`'s `ids` replaced by `null` (held by "AC-5: a book planned elsewhere since is named; Draft again keeps the rest of what was kept"); `write`'s 409 widened to any refusal; `writeDrawn`'s 409 widened; `decide`'s 409 widened; the year's `refused` given the quarter's `refusal`; each remaining undo's `throw refusedUndo(back)` removed (`CarriedNotice`, `FinishSeries`, `PlanDraft`, `donePlanning`, `writeDrawn`, `takeBackAccept`, `move`); one converted file put back to `fetch` (AC-2).

**Test-audit findings:** none. No entry in `docs/review/test-audit.md` or its breaks file names code in the ten source files.

**In the browser** (`ui: false`, but UI files change, so ui-verifier walks it at phone-390 and desktop-1280, on the development database, left as found): in the planning sheet, put a book in and Undo; *Draft my quarter*, *Add these*, Undo; change the recipe, Save, Undo; switch the view and switch it back. Then the task's Manual step. A state the data doesn't have (a quarter to review, a quarter that won't fit) is said in the PR as not walked: the component tests above hold it.

### Risks

- **`PlanSheet` is the largest component.** Only its six writes change; the order of what follows a saved placement doesn't.
- **Timing.** `send` settles one or two microtasks later than `res.json()` did. The tests' `flush` loops 20 to 60 times; one that falls short gets a longer loop, never a changed message.
- **A faked `fetch`** has to answer a real `Response` (`send` reads `text()`), and a new one for each call. Every fake in these files does.
- **Tasks on the same files**, all Ready: TASK-313, 316, 397 and 432 in the `books` lane, and TASK-422 later in this one. `npm run drift` at close-out says whether to rebase.

### Follow-ups, to place at close-out

- An Unlisted or Parked book put in a quarter that isn't open yet, from a planning sheet left open, says *That book has already been moved.*: a fourth screen that drops the route's words → `docs/review/tech-debt.md` § TD-31, added to *The screens too*
- Every JSON write now goes through `send` (`CheckDates` sends no body and stays as it is, TASK-371), so what is left of TD-38 is one shared `/api/settings` save (`LookBack`, `PlanSheet`, `ParkedReviewSetting`, `useSettingsSave`) and the watch and shelf routes called from two or three places → `docs/review/tech-debt.md` § TD-38. Check it with a grep before writing it
- `PlanSheet` and `BookShelves` both call `undoAdd` already, so TD-39 is done → `docs/review/tech-debt.md` § TD-39, marked the way that file marks a finished finding

## Review log

_Filled by /implement-task. One line per round._

- Plan check R1 (2026-12-31, an agent that didn't write it): the per-file table, routes, messages, breaks, guard, level and scope passed. One must-fix (a test in `rebalance-closed.test.tsx` that counts the old `fetch` in the source), five should-fix (the count of `PlanSheet`'s writes and reads, the test cited for a quarter already over, a mock never reset, the prefix the toast cuts off, TD-38's wording) and four notes. All taken.
- Verify R1 PASS (tsc, lint, 7,767 tests) | Spec R1 APPROVE (one unlisted edge, added to the PR) | Audit R1 PASS (five rules with no case; cases added) | UI R1 PASS (phone-390, desktop-1280; no ended quarter to review, so that step was not walked)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
