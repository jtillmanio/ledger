---
id: TASK-372
title: 6.78 The browser sends a write one way (3 of 4) — books
status: Done
depends_on: [TASK-371]
size: M
model: sonnet
autonomy: attended
ui: false
lane: send
merge: 3
plan_status: checked
planned_at_commit: 9cc44190
---

# TASK-372 — 6.78 The browser sends a write one way (3 of 4) — books

## Goal

Every write from a books screen is sent the one way.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.78 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-7. Decision: D-282.
- **Split, 3 of 4.** TASK-370 wrote `send` and the named list.
- `send`'s rules are TASK-370's: a refusal comes back with its status and reason; a dropped connection or a 5xx throws. **Today's callers don't all treat a 5xx that way**, so check each one's message for a 400, a 409, a 500 and a dropped connection before and after.
- Each component keeps its own toast, undo and refresh. No wording changes.
- `useBookWrite.ts` holds back a refresh and offers a rank or a follow; none of that moves. `CopyRefused` in `OwnedToggles.tsx` already carries a route's reason to the screen.
- A failed book add has three wordings today (TD-31). Keep all three.
- Over eight files because each has its own copy; each edit is a few lines.

*From PR #739 (TASK-371, 6.78):*

- `sendOutside` (`src/lib/send.ts`) is `send` for a route that asks an outside service: a 5xx comes back as a refusal with its `status` and `body`, not as a throw. A books route that asks Hardcover and words its own 502 or 503 needs it. A search also checks that the body has a `status`, so a gateway's own page reads as a failed request.
- A file's own function or variable called `send` hides the import: rename it first.
- A 2xx that isn't JSON throws, also where the caller never read the body before. Check each route answers JSON on success.
- What worked: add each screen's refusal, 500, dropped and refused-Undo cases to `test/failure-lines.test.tsx` and run them green on the old code, commit, then convert.
- An Undo that showed a 409's reason throws `refusedUndo(back)`; one that threw a plain `Error` keeps it.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part takes its files off the named list):
`npm test`: `send` answers a 400, 404 and 409 with the route's reason and throws
on a 500 and on a dropped connection; a test fails when a component outside
its named list builds a JSON write itself, and that list is empty at the end;
and the component tests pass with their expected messages unchanged.
- [x] AC-2: No file listed below is on the test's named list.
- [x] AC-3: A book add refused because the book is already there shows the message it shows today.

## Out of scope

- Planning (TASK-373).
- `CollectionList.tsx`, which builds no JSON body.
- Saying a failed add one way (TD-31).

## Files likely touched

- `AddBooks.tsx`, `AllReads.tsx`, `BookNote.tsx`, `BookPosition.tsx`, `BookSearch.tsx`, `BookShelves.tsx`, `BookStatus.tsx`, `CalibreDecide.tsx`, `NewShelf.tsx`, `OwnedToggles.tsx`, `ParkedRow.tsx`, `PasteBooks.tsx`, `RankSorter.tsx`, `releasesCall.ts`, `sendName.ts`, `ShelfBooks.tsx`, `StartedSeries.tsx`, `TopBooks.tsx`, `useBookWrite.ts`, `WholeList.tsx` in `src/components`
- `src/lib/book-add.ts`, `src/lib/follow-offer.ts`
- `test/send.test.ts`: the list

## Verification

- Automated: `test/send.test.ts`; the books component tests pass unchanged; `npm run test:no-e2e`.
- Manual: `npm run dev`, finish a book, rate it, then Undo → expected: the offers and the toast are as before, and the book goes back as it was.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- For the planning part: `send` takes `PUT`, and which traps held → docs/tasks/TASK-373-send-planning.md § Context
- An add refused because its quarter isn't open yet is worded as a book or shelf that no longer exists, on three screens → docs/review/tech-debt.md § TD-31
- A status button's refused write with a reason (400) shows nothing: the reason is drawn only under an open date control, as before this task → docs/review/tech-debt.md § `src/components`: more on earlier findings
- Roadmap 6.78 isn't ticked here → not tracked: TASK-373 holds the whole Check and ticks it
- The browser test at `test/e2e/plan-sheet.spec.ts:1323` failed on `main` too, on the last day of a quarter → not tracked: fixed on this branch

## Plan

_Planned by the `send` lane on 2026-12-30 against `main` at `9cc44190`._

Twenty-two files stop calling `fetch` for a write and call `send` (`src/lib/send.ts`). Every toast, message, undo and refresh stays as it is. Reads (`GET`) keep their `fetch`: `AddBooks` and `BookShelves` each read `/api/shelves`, `RankSorter` reads the ranking.

### One addition to `send.ts`: `PUT`

*Add a past read* (`AllReads.tsx`, `useLogPastRead`) is a `PUT`, and `send`'s `method` is `"POST" | "PATCH" | "DELETE"`. Add `"PUT"` to that union (`sendOutside` takes its parameters from `send`, so it follows). Nothing else in `send` changes but one comment: `sendOutside`'s now also serves a screen that shows a 5xx's own words (`releasesCall`). `send.ts` isn't in *Files likely touched*: say so in the PR's **Judgment calls**.

### Steps

1. **Tests first, on the old code.** Write the message, undo and AC-3 tests (see *Test strategy*) and run them before any source change. They hold today's behaviour, so they must **pass**. If one fails, the expectation is wrong: correct the test, never the message. Commit them.
2. **`PUT`**: add it to `test/send.test.ts`'s `it.each(["POST", "PATCH", "DELETE"] as const)`. vitest doesn't check types, so what fails is `npx tsc --noEmit`; then the type.
3. **Convert**, a group at a time, by the table below: (a) adds: `book-add.ts`, `AddBooks`, `PasteBooks`, `ParkedRow`, `BookSearch`, `WholeList`; (b) reads and status: `useBookWrite`, `BookStatus`, `AllReads`, `BookNote`, `BookPosition`; (c) shelves, copies, names, releases: `BookShelves`, `NewShelf`, `ShelfBooks`, `OwnedToggles`, `sendName`, `releasesCall`; (d) the rest: `RankSorter`, `TopBooks`, `StartedSeries`, `CalibreDecide`, `follow-offer.ts`. After each group run its tests and `npx tsc --noEmit`, and take its files off `STILL_BY_HAND` in `test/send.test.ts`; when the block is empty, its `// TASK-372: books` line goes too.
4. **The breaks** (below), each put back.
5. **Follow-up note** in TASK-373, then `/verify`.

**The pattern**, for a write and its undo:

```ts
const res = await send<{ change: X }>(url, "POST", body);   // a 5xx or a drop throws: the caller's catch says its line
if (!res.ok) { …today's words, from res.status, res.error and res.body… }
const { change } = res.body;
// in the undo:
const back = await send(url, "DELETE", { change });
if (!back.ok) throw refusedUndo(back);                        // was: throw await undoError(back)
```

- `undoError` stays in `undo-refusal.ts`: planning uses it until TASK-373. Remove only its import from the files converted here.
- **Every refusal has to be handled, and TypeScript only says so where `res.body` is read as its success type.** It doesn't where the answer isn't read (every undo, `CalibreDecide`, `releasesCall`), nor where it is cast or read untyped (`sendCopies`' `as T`, `sendName`). Without the `if (!res.ok)` a refused write looks saved.
- Three files have their own `send`, which hides the import: rename or remove it **first** (`AddBooks`, `useSetCopy` in `AllReads`, `ShelfMenu` in `ShelfBooks`).
- Every route below answers JSON on every 2xx (each was read), so `send` can parse it.

"Throws" below means a plain `Error` unless it says otherwise.

| File | What changes |
|---|---|
| `src/lib/book-add.ts` | `undoAdd`: `send("/api/books", "DELETE", …)`, the same body; refused → `refusedUndo` |
| `AddBooks.tsx` | Its own `send(item, day, key, goes, unsure)` becomes `addOne`, at its declaration and two callers (`addPick`, the By hand submit). In it, `POST /api/books`: a refusal with status 409 → `res.body.reason === "taken" && res.error` → `refuse(res.error)`; `"series"` with an error → `unsure(res.error)`; any other 409 → *That book or shelf no longer exists. Search again.*, each returning null; any other refusal throws → *Couldn't add it.* `nameResult`, `POST /api/books/match`: refused → `return`. The add of several, `POST /api/books/bulk`: 409 or 400 → `taken` with an error → `refuse`, else `setChosenError(res.error ?? "Couldn't add them.")`; any other refusal throws. `GET /api/shelves` stays |
| `PasteBooks.tsx` | `check`: refused → throw. `confirm`: 409 → `taken` with an error → `refused?.(res.error)`, `setSaving(false)`, return; `series` with an error → `setFailed(res.error)`, `setSaving(false)`, return; any other 409 → `setAnswers(new Map())` and throw `Error("gone")`, which the `catch` reads; any other refusal throws |
| `ParkedRow.tsx` | `PlanBody`'s `plan`, `POST /api/books/bulk`: 409 → *That book is no longer in your library.*; any other refusal as today's `!res.ok` → *Couldn't plan it.* |
| `BookSearch.tsx` | `POST /api/books/search` with `{ signal }`, refused → throw, else `res.body`. The route answers 200 with a `status` when Hardcover is busy or down, so plain `send` is right |
| `WholeList.tsx` | `POST /api/books/search/list` with `{ signal: request.signal }`, refused → throw. Its `catch` already leaves an abort alone |
| `useBookWrite.ts` | `POST /api/progress/book`: 400 → `return { refused: res.error ?? "the server refused it" }`; any other refusal throws. The undo → `refusedUndo`. `withNote`: refused → **throw**. `onSaved`, the refresh hold-back, the sorter and the follow offer don't move |
| `BookStatus.tsx` | The one `fetch`, in `save()`: 400 → `` setRefused(`Not saved: ${res.error ?? "the server refused it"}.`) ``; any other refusal throws → its `catch` |
| `AllReads.tsx` | `useRedate`: 400 → `{ refused: res.error ?? "the server refused it" }`, any other refusal throws. `useSetCopy`: its inner `send` goes; the same two branches. `useLogPastRead`: `"PUT"`; **400 or 409** → `refused`, any other throws. Their three undos → `refusedUndo` |
| `BookNote.tsx` | `postNote`: 400 → `throw new NoteRefused(res.error ?? "the note was refused")`; any other refusal throws. `undoNote` → `refusedUndo` |
| `BookPosition.tsx` | The same with `PositionRefused(res.error ?? "the position was refused")` and `undoPosition` |
| `BookShelves.tsx` | `putOn`, `POST /api/books`: refused → throw. `takeOff`'s `call`, `PATCH /api/shelves/<id>`: refused → `refusedUndo`, as today for both the write and its undo; `if (!change) throw` stays. `JSON_HEADERS` goes. `GET /api/shelves` stays |
| `NewShelf.tsx` | Book and title shelves, by its `api` prop. 409 or 400 → `setWhy(res.error ?? "That name can't be used.")` and focus; any other refusal, or no `res.body.shelf`, throws. Undo: `send(…, "DELETE", {})` (today it sends no body; neither route reads one) → `refusedUndo` |
| `ShelfBooks.tsx` | `shelfWrite`'s `call`, `PATCH ${api}/<id>`: refused → for an undo `refusedUndo`; else a 409 with an error → `throw new Refused(res.error)`, any other throws. `if (!change) throw` stays. `ShelfMenu`: its inner `send` goes; the delete refused → throw, its undo → `refusedUndo` |
| `OwnedToggles.tsx` | `sendCopies`, `/api/books/owned`: 409 with an error → `throw new CopyRefused(res.error)`, any other refusal throws, else `res.body as T`. Its callers, `CollectionList` among them, don't change |
| `sendName.ts` | From `res.body`: `POST` refused, with an error and (`reason === "taken"` or a `field`) → `NameRefused(res.error, field ?? "title")`; an error with a 404 → `NameGone("This book is no longer in your library.")`, with a 409 → `NameGone(res.error)`; any other refusal throws. A 2xx → `res.body.change ?? null`. Also sends *Keep mine* (its `url`) |
| `releasesCall.ts` | **`sendOutside`, not `send`.** `GotIt` and `HardcoverDate` print the message of whatever it throws, so a 500 has to keep the route's words or *the server refused it*; `send` would throw `DELETE /api/releases 500` onto the screen. `if (!res.ok)` → the last line of today's function, from `res.status` and `res.error` |
| `RankSorter.tsx` | `call(method, url, body)` splits. The `GET` (`/api/progress/book/rank?readId=`) stays a plain `fetch`, with no `content-type` and no `JSON.stringify` (or the guard still counts the file); not ok → throw. `POST` and `DELETE` → `send`, refused → `refusedUndo`, else `res.body` |
| `TopBooks.tsx` | `rankCall(method, body)`: refused → `refusedUndo`, else `res.body` |
| `StartedSeries.tsx` | `POST /api/books/started`: 409 → its *changed since the list was read* line; any other refusal → *Couldn't save that.* Undo → `refusedUndo`. `JSON_HEADERS` goes |
| `CalibreDecide.tsx` | `POST /api/calibre/decide`: refused → **throw** |
| `src/lib/follow-offer.ts` | `postFollow`: refused → throw a **plain** `Error`: its undo is `postFollow` again and shows no reason today. `deckChip`'s take, `POST /api/plan/decked`: throw; its undo → `refusedUndo` |

### Messages, before and after

The same words for a 400, 404, 409, 500 and a dropped connection. These edges differ. No route here answers the first three; the last needs a connection cut at the wrong moment. Put them in the PR:

- A 2xx that isn't JSON counts as a dropped connection, also where nothing read the body before (the undos, `CalibreDecide`, `releasesCall`) or a missing one was let through (`sendName`).
- A 400 (or a past read's 409) with a body that isn't JSON says *Not saved: the server refused it.* for a status, a re-date, a copy and a past read. Today it says the connection line.
- A blank reason gives the screen's own line, not an empty one.
- An answer cut part-way through counts as dropped: a write or undo that doesn't read a 2xx body today says it failed, though it saved.

### Files

- Source: the twenty-two above, and `src/lib/send.ts`
- Tests: `send.test.ts`, `failure-lines.test.tsx`, `add-book-sheet.test.tsx`; `paste-books.test.tsx` and `started-series-screens.test.tsx` only if a case is easier to render there
- Docs: `docs/tasks/TASK-373-send-planning.md` § Context and `docs/review/tech-debt.md` § TD-31 (the follow-ups), this file

**Size.** Over 8 files, as the task says: each holds its own copy of the same few lines, and it is already part 3 of 4.

**Level 3**: `src/lib`, `src/components`, `test/`, `docs/`. No route, schema, migration, service, key, dependency or workflow; no drawing; no change to what is stored, how a date is written or read, or what is ranked: each file sends the same body to the same route. If the work turns out to need anything else, stop: it is the owner's.

### Test strategy

Local tests use `TEST_DATABASE_URL` only. No browser spec is added or changed; CI runs them on the PR.

| AC | Proof |
|---|---|
| AC-1, `send` | `test/send.test.ts`, there today: "answers a %i with the route's reason" (400, 404, 409); "throws on a %i, whatever it says" (500, 503); the dropped connection. New: `PUT` in "%s sends the JSON body and its header, and answers the route's body" |
| AC-1, the guard | Same file, there today: `describe("no file builds its own JSON write")`, `it("but the ones still to change")`. The list isn't empty yet: planning is on it until TASK-373 |
| AC-1, messages | Every component test passes with its expected messages untouched. New cases in `test/failure-lines.test.tsx`, by its `writes` table, passing on the old code first: the table below |
| AC-2 | The guard compares the list with the source **both ways**: a converted file left on it fails, and so does one taken off unconverted. A file neither converted nor taken off passes, so also check that the TASK-372 block is gone |
| AC-3 | Such an add is a 2xx with `created` and `added` empty, and the toast says *Already in your library* with where it is, and no Undo. `test/add-book-sheet.test.tsx` holds it today: "a book you already have says so, and with nothing written there is nothing to undo", "a book you have on your list, or Unlisted, gets nothing…", "a search result says Add to Coming out and sends the date; a book already coming out says so", "an add of several that writes nothing still says the note is resolved". New there, on the old code first: "a book already on the shelf, already owned or already wanted says which", one case each for a shelf (*already on Cosmere*), an owned format (`OWNED_HAVE`) and a wanted copy (`WANT_HAVE`), and that no Undo is offered |
| TD-31's wordings | A 409 with no `reason` keeps each screen's words. Single add: *That book or shelf no longer exists. Search again.*; paste: *A selected book or shelf no longer exists. Review your list and try again.* (both new); an add of several: the route's own words (held in `add-book-sheet.test.tsx`) |

**Lines to hold in `failure-lines.test.tsx`.** Where a component test already holds one, don't repeat it: grep `test/` for the words first. **A test with a 500 doesn't cover a refusal**: `send` throws on the 500 by itself, so only a 4xx reaches the file's own `if (!res.ok)`. The file's stubbed `fetch` answers a `GET` it doesn't know with a book: `BookShelves` and `AddBooks` need `GET /api/shelves` to answer `{ shelves: […] }`, `RankSorter` needs its `GET` to answer `{ read, ranked, year }`, and `BookStatus` and `AllReads` may need `GET /api/progress/book/read?bookId=` to answer `{ reads, copies }`. Its `next/navigation` mock has no `replace`, which the undo of a new shelf and the delete of a shelf call: add it.

| Screen | Refused | 500 | Dropped |
|---|---|---|---|
| A single add, from search and By hand | 409 with no reason: the *no longer exists* line; 400: *Couldn't add it.* | *Couldn't add it.* | the same |
| Paste, the confirm | 409 with no reason: *A selected book or shelf no longer exists…*; 400: *Couldn't add them. Your lines are still here.* | *Couldn't add them…* | the same |
| A book's status | 400: *Not saved: X.*; 404: the connection line | the connection line | the same |
| The start offered right after *Reading* is pressed: `BookStatus`'s own `fetch`, `POST /api/progress/book/read`. Let `POST /api/progress/book` answer 200 with `{ change: {}, start: { on: "2027-01-02", precision: "exact" }, finish: null, format: null, offer: null, note: null }`, then pick another day and Save. (*Started* on a book already being read is `useBookWrite`'s write, not this one) | the same two | the same | the same |
| A re-date, and a copy | the same two | the same | the same |
| Add a past read | 400 **and 409**: *Not saved: X.*; 404: the connection line | the connection line | the same |
| Why you stopped (`withNote`) | 400: its failure line; no *Reason saved* toast | the same | the same |
| A book's note | 400: *The note didn't save: X.*; 404: *The note didn't save. Check your connection and try again.* | the second line | the same |
| A book's position | the same with *The position* | the same | the same |
| A Parked book's *Plan…* | 400: *Couldn't plan it.* (its 409, 500 and drop are there today) | there today | there today |
| A book's name (`BookName`), and *Keep mine* (`SourceNameLine`) | 404 with an error: *This book is no longer in your library.*, no Retry; 400 with an error and no `field`: *The name didn't save. Check your connection and try again.* (`SourceNameLine`: *That didn't save. Check your connection and try again.*) | the second line | the same |
| A copy you own (`OwnedToggles`) | 404: *Couldn't save X.*, Retry, and the toggle is back | the same | the same |
| A book's shelves, on and off | 404: *Couldn't save X.*, Retry, and the toggle is back | the same | the same |
| New shelf | 409: the reason under the field, 409 with none: *That name can't be used.*; 404: *Couldn't make X.* | *Couldn't make X.*, Retry | the same |
| A shelf's name | 409: the reason in a toast; 404: *Couldn't save. … is as it was.* | the second line | the same |
| Delete a shelf | 404: *Couldn't delete X. It is as it was.* | the same | the same |
| Remove from Coming out (`GotIt`), Hardcover's date (`HardcoverDate`) | 404 and 409: *Not removed: X.* or *Not saved: X.*, with the route's words | the route's words; with no words, *the server refused it*; **never `/api/releases`** | the `fetch` error's own message, as today |
| Move a book in the ranking (`TopBooks`) | 404 or 409: *Couldn't move X. It's back where it was.* | the same | the same |
| Place a book (`RankSorter`): the load, and the placement | the load: *Couldn't load YEAR's ranking.*; the placement: its line today | the same | the same |
| Series you've started | 409: its *changed since* line; 400: *Couldn't save that.* | *Couldn't save that.* | the same |
| Calibre | **a 409**: *Couldn't save that. It is still waiting.*, and neither button is pressed | the same | the same |
| Follow, and the On deck chip | 404: *Couldn't save X.*, Retry | the same | the same |

Read each line in its source before typing it: some are shortened here, and some may be printed with a curly apostrophe.

**An Undo refused says the route's reason** (a 409 with a reason; the words appear in the toast), one case each unless a test holds it: an add, a book's name, a book's status, a re-date, a copy, a past read, a note, a position, a new shelf, a book put on or taken off a shelf, a shelf's name, a shelf's delete, a ranking move, a placement, a started series. `undo.test.tsx` holds `shelfWrite`'s, the releases' and the On deck chip's. **An Undo that is plain today stays plain**: a follow's, refused with a 409 and a reason, says it couldn't undo and shows no reason.

**Breaks**, one at a time, each seen to fail and put back: `sendOutside` changed to `send` in `releasesCall`; the `throw` for a refusal removed from `CalibreDecide`; `withNote`'s `throw` for a refusal changed to `return`; `sendCopies`' refusal check removed; the 409 left out of `useLogPastRead`; `refusedUndo` used in `postFollow`; one converted undo's `throw refusedUndo(back)` removed; `AddBooks`' *Already in your library* branch given an Undo (AC-3); one file put back on the list (AC-2).

**Test-audit findings:** none open names code this task changes (each open finding's break was checked against the twenty-two files and `send.ts`), so no `Fixed:` line is due.

**In the browser** (`ui: false`, but UI files change, so ui-verifier walks it at phone-390 and desktop-1280, on the development database, left as found): add a book you already have (the AC-3 toast); put a book on a shelf and Undo; make a shelf and Undo; save a note on a book and Undo; make a shelf with a name in use (the refusal). Then the task's Manual step.

### Risks

- **`useBookWrite` is the most used write.** Only its three calls change; what follows a saved status keeps its order, and `undo.test.tsx`, `reading-log.test.tsx` and the rank and follow tests run before and after.
- **Timing.** `send` settles one or two microtasks later than `res.json()` did. Tests with fake timers (`add-book-sheet.test.tsx`) may need one more flush in a helper; never a changed message.
- **A faked `fetch`** has to answer a real `Response` (`send` reads `text()`). The mocks in the books tests do.

### Follow-ups, to place at close-out

- For the planning part: `send` takes `PUT` (`PlanRecipe` sends one), and which traps held → `docs/tasks/TASK-373-send-planning.md` § Context, headed `*From PR #<n> (TASK-372, 6.78):*`
- An add into a quarter that isn't open yet is refused with `reason: "closed"` and words that say when it opens; a single add and a paste say a book or shelf no longer exists instead, and a Parked book's *Plan…* says *That book is no longer in your library.* The routes are right; the fix is in the three screens. No wording changes here → `docs/review/tech-debt.md` § TD-31
- Roadmap 6.78 isn't ticked here: TASK-373 finishes it.

## Review log

_Filled by /implement-task. One line per round._

- Plan check R1 (2026-12-31, an agent that didn't write it): the per-file table, files, level, `closed` follow-up and audit claim passed; four fixes to the tests asked for (the right request for `BookStatus`'s own write; a `withNote` break that can't survive; rows for a book's name and for a copy refused with a 404) and four notes. All taken.
- Verify R1 PASS (2026-12-31): tsc, lint, `test:no-e2e` (289 files, 7700 tests, 20 skipped). Each planned break failed its test and was put back.
- Spec R1 APPROVE (PR #741); its note that no test held the On deck chip's refused-Undo reason got an assertion, seen to fail.
- Audit R1 CHANGES REQUIRED (refusals no test reached: a releases Undo's 409, the add of several's statuses, a 404's words on a shelf rename and a copy) → tests added, each seen to fail → R2 PASS.
- UI R1 PASS (phone-390, desktop-1280; development data left as found, soft-deleted test rows aside). The rank placement wasn't walked: its toast replaces the finish's Undo.
- Verify R2 (2026-12-31, with the added cases): tsc and lint pass; `test:no-e2e` 7708 passed, 20 skipped, and one timeout in `plan-filters` while the browser walk ran; that file alone then passed 46 of 46. The timeout stops the chain before `test:views` and `test:etl`, so both ran by themselves afterwards: pass (446 ETL tests).
- CI (PR #741): failed on `7ae105e8` and `9238e550`, each on one test, `test/e2e/plan-sheet.spec.ts:1323` (w390-light, a click timeout), with 187 others in that shard passing. It fails the same way on `main` at `4b67f350`, so it isn't this branch's.
- CI fix (2026-12-31, asked by the lane): the same test failed on `9bcaa57b`, and on `main` at `09b6f7dd`. Cause: the quarter you're in counts only its days left, so on its last day the spec's filler book was about 11k words, short enough to fill the recipe's Short slot before the test could. The spec's pace is raised so the filler is long on every day. A test fix only; no app code changed.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2 (audit; spec and UI passed the first)
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
