---
id: TASK-371
title: 6.78 The browser sends a write one way (2 of 4) — watch, comics and the shell
status: Done
depends_on: [TASK-370]
size: M
model: sonnet
autonomy: attended
ui: false
lane: send
merge: 3
plan_status: checked
planned_at_commit: c30178c7
---

# TASK-371 — 6.78 The browser sends a write one way (2 of 4) — watch, comics and the shell

## Goal

Watch, comics, capture and settings send their writes the one way.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.78 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-7. Decision: D-282.
- **Split, 2 of 4.** TASK-370 wrote `send` and the test's named list.
- `send`'s rules are TASK-370's: a refusal comes back with its status and reason; a dropped connection or a 5xx throws. **Today's callers don't all treat a 5xx that way**, so check each one's message for a 400, a 409, a 500 and a dropped connection before and after.
- Each component keeps its own toast, undo and refresh. No wording changes.
- `src/lib/mark.ts` sends every comics mark, the most used write there. Its Undo puts back the exact earlier date (`prior`), so read that part twice.
- `useSettingsSave.ts` needs `keepalive`, so that a save still finishes as the page closes.
- Over eight files because each has its own copy; each edit is a few lines.
- *From PR #738 (TASK-370, 6.78):* `MusicSearch.tsx` builds its own writes and was in none of the three later parts. Take it here, with `WatchSearch.tsx`, which has the same shape: `test/send.test.ts` lists it under this task.
- *From PR #738 (TASK-370, 6.78):* what `send` (`src/lib/send.ts`) gives you, and its traps:
  - `send<T>(url, method, body, { signal, keepalive })` answers `{ ok: true, body }`, or `{ ok: false, status, error, body }`, where `error` is the route's reason or `null`. A 5xx, a dropped connection and a 2xx that isn't JSON throw. An abort throws an `AbortError`.
  - It parses every 2xx body, so check that each route answers JSON when it saves.
  - An undo throws `refusedUndo(back)` when `back.ok` is false; `undoError(res)` is the old form, for a `Response`.
  - `AddToTitleShelf`, `MusicSearch`, `WatchViews`, `watch-mark.ts` and `useSettingsSave.ts` have a function of their own named `send`, which hides the import. Rename or remove it. TASK-372's `AddBooks`, `AllReads` and `ShelfBooks` have one too.
  - The list in `test/send.test.ts` is compared both ways: a converted file has to come off it.
  - `test/failure-lines.test.tsx` holds each screen's words for a refusal, a 500 and a dropped connection, looked up by method and route. Add a screen's lines there, and run them on the old code first.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part takes its files off the named list):
`npm test`: `send` answers a 400, 404 and 409 with the route's reason and throws
on a 500 and on a dropped connection; a test fails when a component outside
its named list builds a JSON write itself, and that list is empty at the end;
and the component tests pass with their expected messages unchanged.
- [x] AC-2: No file listed below is on the test's named list.
- [x] AC-3: Marking an issue read and undoing it leaves the row exactly as it was, date and precision included.

## Out of scope

- Books (TASK-372) and planning (TASK-373).
- `CheckDates.tsx`, which sends no body.

## Files likely touched

- Watch: `AddToTitleShelf.tsx`, `CheckNewSeasons.tsx`, `ParkedTitleRow.tsx`, `PersonOtherWork.tsx`, `WatchSearch.tsx`, `WatchViews.tsx`, `WhereToWatch.tsx`, `src/lib/watch-mark.ts`
- Comics: `AddIssues.tsx`, `IssueRow.tsx`, `IssueSearch.tsx`, `QueueButton.tsx`, `src/lib/mark.ts`
- Shell: `Capture.tsx`, `ParkedDone.tsx`, `ParkedReviewSetting.tsx`, `useSettingsSave.ts`
- `test/send.test.ts`: the list

## Verification

- Automated: `test/send.test.ts`; the watch, comics, capture and settings component tests pass unchanged; `npm run test:no-e2e`.
- Manual: `npm run dev`, mark an issue read and Undo; stop the server and mark another → expected: the first goes back as it was, and the second says it couldn't save, as today.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- For the books part: `sendOutside` exists, and which traps held → docs/tasks/TASK-372-send-books.md § Context
- A run in flight that is queued reads *In Up next · #N* on its page, and the *Up next* tab doesn't list it → docs/tasks/TASK-391-comics-small-faults-lists.md § Context
- Roadmap 6.78 isn't ticked here → not tracked: TASK-373 holds the whole Check and ticks it
- Only the issue search has a test that its request carries the abort signal; the add-issues check and the watch and music searches pass the signal untested → not tracked: all four pass it, as they did before this task

## Plan

_Planned by the `send` lane on 2026-12-30 against `main` at `c30178c7`._

Eighteen files stop calling `fetch` for a write and call `send` (`src/lib/send.ts`). Every toast, message, undo and refresh stays as it is. Reads (`GET`) keep their `fetch`: `PersonOtherWork` and `AddIssues` each have one.

### One addition to `send.ts`: `sendOutside`

`send` throws on a 5xx. Four screens say something different for a 502 and a 503 (*TMDB didn't answer* against *no TMDB key is set*): `CheckNewSeasons`, `WhereToWatch`, `WatchSearch`, `MusicSearch`. `send`'s own rule is the roadmap's **Check:** and doesn't change, so these four call a second function beside it:

```ts
/** What `send` throws on a 5xx. Its message is internal; `answer` is what the route said. */
class ServerFailed extends Error {
  readonly answer: Refused;
  constructor(message: string, answer: Refused) {
    super(message);
    this.name = "ServerFailed";
    this.answer = answer;
  }
}

/**
 * `send` for a route that asks an outside service, whose 5xx says why (TMDB failing is a 502, no key a 503): it comes
 * back as a refusal too. Only a dropped connection and an answer that can't be read throw.
 */
export async function sendOutside<T = Record<string, unknown>>(…send's own parameters…): Promise<Answer<T>> {
  try {
    return await send<T>(url, method, body, options);
  } catch (e) {
    if (e instanceof ServerFailed) return e.answer;
    throw e;
  }
}
```

In `send`, read the text before looking at the status, build the refusal once, and on a 5xx `throw new ServerFailed(…)` with the same message as today (`${method} ${url} ${status}`). `ServerFailed` isn't exported. The guard already leaves `send.ts` out. `send.ts` isn't in *Files likely touched*: say so in the PR's **Judgment calls**.

### Steps

1. **Tests first, on the old code.** Write the message and undo tests and AC-3's test (see *Test strategy*) and run them before any source change. They hold today's behaviour, so they must **pass**. If one fails, the expectation is wrong: correct the test, never the message. Commit them.
2. **`sendOutside`**: its tests (they fail), then the code.
3. **Convert**, a group at a time (watch, comics, shell, then `MusicSearch`), by the table below. After each group run its tests and take its files off `STILL_BY_HAND` in `test/send.test.ts`; when the block is empty, its comment line goes too.
4. **Test-audit finding** and the breaks (below), each break put back.
5. **Follow-up note** in TASK-372, then `/verify`.

**The pattern**, for a write and its undo:

```ts
const res = await send<{ change: X }>(url, "POST", body);   // a 5xx or a drop throws: the caller's catch says its line
if (!res.ok) { …today's words, from res.status and res.error… }
const { change } = res.body;
// in the undo:
const back = await send(url, "DELETE", { change });
if (!back.ok) throw refusedUndo(back);                        // was: throw await undoError(back)
```

- `undoError` stays in `undo-refusal.ts`: books and planning use it until TASK-373. Remove only its import from the files converted here.
- An undo that throws a plain `Error` today (`mark.ts`, `IssueRow`, `QueueButton`) keeps a plain `Error`, or it would start showing a route's reason.
- Where a file has its own function called `send`, rename or remove it **first**: it hides the import, and TypeScript may not complain.
- Every route below answers JSON on every 2xx (each was read), so `send` can parse it.

| File | What changes |
|---|---|
| `AddToTitleShelf.tsx` | Its own `send` becomes `add` (still passed as the sheet's `send` prop). One `try` round `send(TITLE_SHELVES_API, "POST", { titleIds, ...to })`, a throw → `failed(to)`. A 409 with `res.body.reason === "taken"` → `{ refused: res.error ?? "That name can't be used." }`; any other refusal → `failed(to)`. Undo: `PATCH { undo: change }`. `JSON_HEADERS` goes |
| `CheckNewSeasons.tsx` | `post` goes; the loop calls `sendOutside("/api/watch/seasons", "POST", …)`. Refused → `seasonsFailureWords(res.status, retryIn)`, with `res.body.retryIn as number \| undefined`. The `catch` and its words stay |
| `WhereToWatch.tsx` | Both calls (the row's `check` and the refresh of the list) use `sendOutside("/api/watch/providers", …)`. Refused → `failureWords(res.status, res.body)` |
| `ParkedTitleRow.tsx` | `decide`: a 400 or 404 → `` res.error ? `Not saved: ${res.error}.` : "Not saved." ``; any other refusal throws, as today |
| `PersonOtherWork.tsx` | `add` and its undo. Refused → the 429 line or *Couldn't add X*, as today. The `GET` stays |
| `WatchSearch.tsx` | Search: below. `saveToInbox`: throw when refused. `add` and its undo: as `PersonOtherWork` |
| `WatchViews.tsx` | Its own `send`, its `Answer` type and `undoChange`'s `fetch` go; `undoChange(change)` stays as a small function that calls `send` and throws `refusedUndo`. The answer is `res.body.change`. `create` and `rename`: `if (res.error !== null && (res.status === 409 \|\| res.status === 400)) return res.error;`, then throw for any other refusal. `remove` sends `{}` as its body (the route reads none) |
| `src/lib/watch-mark.ts` | Its own `send` goes; `send("/api/watch/status", "POST", …).catch(() => null)` keeps its shape, then `if (!res?.ok)`. Undo: `refusedUndo` |
| `AddIssues.tsx` | The dry-run check passes `{ signal: controller.signal }`; its `catch` already leaves an abort alone. The confirm, and the undo, which then reads `context` from `back.body`. `pickRun`'s `GET` stays |
| `IssueRow.tsx` | `changeDate`'s `PATCH`. Its undo uses `postProgress(…)`, whose `.ok` still reads the same |
| `IssueSearch.tsx` | `send("/api/metron/search", "POST", …, { signal })`, throw when refused, else `res.body` |
| `QueueButton.tsx` | `queueCall` calls `send`, throws a plain `Error` when refused, answers `res.body`. `QueueList` calls it unchanged |
| `src/lib/mark.ts` | `postProgress(body)` returns `send<{ prior?: PriorRead \| null }>("/api/progress/issue", "POST", body)`. In `markPlacement` only the line that reads `prior` changes (`const { prior = null } = res.body;`). **`kept`, `restore`, `remember`, `back` and the undo's order don't change.** `markRangeRead`'s `POST` and `DELETE` on `/api/progress/range` each still throw a plain `Error` when refused: without the undo's, issues would show as unread that are still read, and no type error would say so |
| `Capture.tsx` | A 400 → `res.error ?? EMPTY_NOTE` under the field; any other refusal throws |
| `ParkedDone.tsx` | `POST /api/parked/review` sends `{}` (the route reads no body). Undo: `DELETE { change }` |
| `ParkedReviewSetting.tsx` | `saveCadence`: `PATCH /api/settings`, a plain `Error` when refused |
| `useSettingsSave.ts` | `patch` calls `send("/api/settings", "PATCH", body, { keepalive: true })` **and throws a plain `Error` when refused**, as today: the hook's `catch` puts the value back and offers Retry, and no type error would show it missing. The hook's inner `send` becomes `sendUnsent`, at its three places (its declaration, `saveInTurn`, `saveNow`). **Nothing may be awaited before `patch`**: the request has to leave in the same tick as the page closes, and `send` calls `fetch` before its first `await` |
| `MusicSearch.tsx` | The module's own `send` goes. Search: below. `saveToInbox`, `follow`, `takeBack`, `hide` and its undo call `send`. `follow` keeps answering a string on failure: the 429 line, or `` `${failed}. ${nothing}.` `` |

**The two searches.** Their fetcher answers the route's body for a 2xx, 429, 502 or 503, and throws otherwise (`useSearch` then says the search failed):

```ts
const res = await sendOutside<Answer>("/api/watch/search", "POST", { q: query }, { signal });
if (res.ok) return res.body;
// A gateway's own error page has no `status`: that is a failed request, not TMDB's answer.
if ([429, 502, 503].includes(res.status) && typeof res.body.status === "string") return res.body as Answer;
throw new Error(String(res.status));
```

`Answer` here is each file's own type. `MusicSearch` is the same with `/api/music/search`.

### Messages, before and after

The same words for a 400, 404, 409, 429, 500, 502, 503 and a dropped connection. These edges differ. No route here answers the first three; the last needs a connection cut at the wrong moment. Put them in the PR:

- A 2xx that isn't JSON counts as a dropped connection. A comics or watch mark toasts *didn't save* where it raised an unhandled error.
- A watch view refused with no reason says *Couldn't make X.* (or *rename*) with Retry. Today it prints an internal line (`POST /api/watch/views 409`) under the field.
- A refusal whose reason is blank gives the screen's own line, not an empty one (`AddToTitleShelf`, `Capture`, and `ParkedTitleRow`'s *Not saved.*).
- An answer cut part-way through counts as dropped. `CheckNewSeasons` and `WhereToWatch` then say *Couldn't reach the Ledger. Try again.*, not *TMDB didn't answer*. The writes and undos that don't read a 2xx body today (settings, the inbox saves, the undos) say they failed, though they saved, as a franchise change does since PR #738.

### Files

- Source, the eighteen above, and `src/lib/send.ts`
- Tests: `send.test.ts`, `failure-lines.test.tsx`, `spine-marks.test.tsx`, `reorder-moves.test.tsx`, `settings-leave.test.tsx`; `add-issues-run.test.tsx` only if `AddIssues` is easier to render there
- Docs: `docs/review/test-audit.md` (one `Fixed:` line), `docs/tasks/TASK-372-send-books.md` § Context (the follow-up), this file

**Size.** Over 8 files, as the task says: each holds its own copy of the same few lines, and it is already part 2 of 4.

**Level 3**: `src/lib`, `src/components`, `test/`, `docs/`. No route, schema, migration, service, key, dependency or workflow; no drawing; no change to what is stored, how a date is written or read, or what is ranked. `mark.ts` sends the same body to the same route. If the work turns out to need anything else, stop: it is the owner's.

### Test strategy

Local tests use `TEST_DATABASE_URL` only. No browser spec is added or changed; CI runs them on the PR.

| AC | Proof |
|---|---|
| AC-1, `send` | `test/send.test.ts`, there today: a 400, 404 and 409 with the reason; throws on a 500 and a 503, and on a dropped connection. New, against the same local server: "sendOutside answers a %i with its status and body" (502, 503, and a 409 as `send` does); "sendOutside answers a 2xx as send does"; "sendOutside throws on a dropped connection and an abort", the abort as an `AbortError`; and a 502 that isn't JSON comes back with an empty body |
| AC-1, the guard | Same file, there today: `describe("no file builds its own JSON write")`, `it("but the ones still to change")`. The list isn't empty yet: books and planning are on it until TASK-373 |
| AC-1, messages | Every component test passes with its expected messages untouched. New cases in `test/failure-lines.test.tsx`, by its `writes` table, passing on the old code first: the table below |
| AC-2 | The guard compares the list with the source **both ways**: a converted file left on it fails, and so does one taken off unconverted. A file neither converted nor taken off passes, so also check that the TASK-371 block is gone |
| AC-3 | `test/spine-marks.test.tsx`, the real route and database: "a read taken off and put back by Undo is the same row, %s" for an exact, an approximate and an undated read (`completed_at` null, precision `none`): untick, Undo, and the whole `issue_progress` row (`SELECT *`) equals what it was; "an issue marked read and undone has no row again"; "Change date undone puts back the date and its precision" for an approximate read. The file's `read` helper writes `exact` only: give it a precision |
| `keepalive` | `test/settings-leave.test.tsx`: a save's request carries `keepalive: true`. Nothing checks it today |

**Lines to hold in `failure-lines.test.tsx`.** Where a component test already holds one, don't repeat it: grep `test/` for the words first. **A test with a 500 doesn't cover a refusal**: `send` throws on the 500 by itself, so only a 4xx reaches the file's own `if (!res.ok)`. The file's stubbed `fetch` answers a `GET` it doesn't know with a book: a shelf sheet needs `GET /api/watch/shelves` to answer `{ shelves: […] }`, a person's page needs `GET /api/watch/person/<id>` to answer `{ status: "ok", results: […] }`, and the run page needs `matchMedia` stubbed, as `spine-marks.test.tsx` does.

| Screen | Refused | 500 | Dropped |
|---|---|---|---|
| Add to a shelf | 409 `taken`: the reason, in the sheet; 404: *Couldn't add to the shelf. Nothing changed.* | the same *Couldn't* line | the same |
| Check for new seasons | 429 *TMDB asked us to slow down. Try again in N s.*; 503 *New seasons can't be checked: no TMDB key is set.* | *TMDB didn't answer. Try again.* (502 too) | *Couldn't reach the Ledger. Try again.* |
| Where to watch, the row and the list | 429; 404 *TMDB doesn't know this title.*; 503 *Where to watch can't be checked: no TMDB key is set.* | *TMDB didn't answer. Try again.* (502 too) | *Couldn't reach the Ledger. Try again.* |
| A person's other work, and an add from watch search | 429 *TMDB is busy. Nothing was added; try again in a moment.*; 404 *Couldn't add X. Nothing was added.* | *Couldn't add X. Nothing was added.* | the same |
| Watch search and music search, the search | 429, 502 and 503: their three lines | the search failed | the same |
| Music: follow, open, a chip | 429 *MusicBrainz is busy. …*; 404 *Couldn't … Nothing was added.* or *Nothing changed.* | the *Couldn't* line | the same |
| Music: *Not for me* | 404 or 409: *Couldn't take X off. Nothing changed.* | the same | the same |
| Save to inbox, from watch and music search | 400: *Couldn't save it. Try again.* | the same | the same |
| A comics mark | 400 or 404: *That didn't save*, with Retry | the same | the same |
| A range mark | 400: *That didn't save. Check your connection and try again.*, in the sheet | the same | the same |
| Watch views: make, rename, delete, a title | 409 on make and rename: the reason under the field; else *Couldn't …* | *Couldn't …* | the same |
| A watch mark | *X didn't save* | the same | the same |
| Add issues, check and confirm | *Couldn't check your catalog. Your lines are still here.*; *Couldn't add them. Your lines are still here.* | the same | the same |
| Issue search | *Metron didn't respond.* | the same | the same |
| Up next | *Couldn't add X to Up next.* | the same | the same |
| Change date | *That didn't save. Check your connection and try again.* | the same | the same |
| Capture | 400: the reason | *Couldn't save it. Your note is still here.* | the same |
| The parked review's end | *Couldn't record the review.* | the same | the same |
| Parked cadence and reading pace | **a 400**: *Couldn't save …*, and the old value is back | the same | the same |

Some lines are printed with a curly apostrophe (`WatchSearch`, `MusicSearch`): copy each from its source, not from here.

**An Undo refused says the route's reason** (a 409 with a reason; the words appear in the toast), one case each: add to a shelf, a parked title, a person's other work, an add from watch search, a watch view, a watch mark, add issues, the parked review's end, a music follow and *Not for me*. **An Undo that is plain today stays plain**: a comics mark's and a range's, refused with a 409 and a reason, say they couldn't undo, show no reason, and leave the rows on screen as they were.

**Breaks**, one at a time, each seen to fail and put back: `restore: prior` left out of `mark.ts`'s `back` (AC-3); `restore: prior` left out of `IssueRow`'s undo (AC-3); `keepalive` left out; one converted file's `throw refusedUndo(back)` removed; `sendOutside` changed to `send` in `CheckNewSeasons`; one file put back on the list (AC-2).

**Test-audit finding** (P2, open, no other task lists it): **E3-queue-add-undo**, *Undo after + Up next takes the run off again*. Its browser test can't tell; the component over the real queue route can. In `test/reorder-moves.test.tsx`, which already has that route and database: render `QueueButton` for a run not in the queue, press **+ Up next**, read its row, press **Undo**, read that it is gone. Make the finding's break (remove `await queueCall("DELETE", { runId });`), see it fail, put it back, and add `- Fixed: PR #<n>, test/reorder-moves.test.tsx "<name>"` under the finding. **E3-rate-retry-once** names `WatchSearch.tsx:120`, but that code now lives in `src/lib/use-search.ts`, which this task doesn't change: leave it open. Leave **E3-issue-fail-rollback** open too: its code is `IssueRecord.tsx`, which calls `markPlacement` and isn't edited.

**In the browser** (`ui: false`, but UI files change, so ui-verifier walks it at phone-390 and desktop-1280, on the development database, left as found): mark an issue read and Undo; mark a watch title and Undo; **+ Up next** and Undo; change a setting and change it back; capture a note with nothing in it (the refusal). Then the task's Manual step.

### Risks

- **`mark.ts` is the most used write.** Its undo and its memory of unticked reads aren't edited, and AC-3's tests run before and after.
- **Double taps**: `markPlacement`, `CheckNewSeasons` and `WhereToWatch` hold a tap while one is out. `send` settles one or two microtasks later than `res.json()` did; the held state is released in the same places, so nothing else moves.
- **A faked `fetch`** has to answer a real `Response` (`send` reads `text()`). The mocks in the component tests for these screens do.

### Follow-ups, to place at close-out

- For the books part: `sendOutside` exists, and which traps held → `docs/tasks/TASK-372-send-books.md` § Context, headed `*From PR #<n> (TASK-371, 6.78):*`
- Roadmap 6.78 isn't ticked here: TASK-373 finishes it.

## Review log

_Filled by /implement-task. One line per round._

- Plan check R1 (2026-12-30, an agent that didn't write it): files, level, `sendOutside` and the finding passed; three text fixes asked for (a refused setting must still throw; lines for a comics and a range mark refused with a 4xx; *Not for me* has no busy line) and seven notes. All taken.
- Verify R1 PASS (2026-12-30): tsc, lint, `test:no-e2e` (289 files, 7550 tests, 20 skipped). Each planned break failed its test and was put back.
- Spec R1 APPROVE (PR #739) | Audit R1 PASS (old source: only the `sendOutside` cases and the list fail) | UI R1 PASS (phone-390, desktop-1280; development data left as found). The audit named three gaps outside the ACs: two got tests (a view refused with no reason, a refused *Change date* Undo), each seen to fail; the third is in Follow-ups.
- Verify R2 PASS (2026-12-30, with the three added cases): tsc, lint, `test:no-e2e` (289 files, 7553 tests, 20 skipped). Spec close-out check APPROVE.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1 (and the close-out check)
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
