---
id: TASK-370
title: 6.78 The browser sends a write one way (1 of 4) — `send`, and the wrappers that exist
status: Done
depends_on: [TASK-360]
size: M
model: opus
autonomy: attended
ui: false
lane: send
merge: 3
plan_status: checked
planned_at_commit: d5bc2669
---

# TASK-370 — 6.78 The browser sends a write one way (1 of 4) — `send`, and the wrappers that exist

## Goal

There is one way to send a write, and the franchise, plan, listen queue and watch writes use it.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.78 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agreed it by merging PR #627.
- Review: `docs/review/architecture-review.md` § AR-7. Decision: D-282.
- **Split, 1 of 4.** TASK-371 is watch, comics and the shell; TASK-372 is books; TASK-373 is planning, and ticks 6.78.
- **The rules exist:** `franchiseWrite` in `src/lib/franchise-client.ts`. It moves to `src/lib/send.ts` under a neutral name, and takes DELETE as well as POST and PATCH.
- **Later parts need options it lacks:** a `signal` (`AddIssues.tsx`, `IssueSearch.tsx`, `WholeList.tsx`) and `keepalive` (`useSettingsSave.ts`). Add them here.
- **Undo reasons:** TASK-360 (6.70) adds `undoError(res)` in `src/lib/undo-refusal.ts`, which reads a `Response`. A refused undo must still show the route's reason, so give it a way to take `send`'s answer.
- `plan-client.ts` answers a refusal as `{ ok: false, res }`, which `refusal` in `plan-open` puts into words. Its callers follow if that shape changes. `test/plan-client.test.ts` guards `/api/plan`.
- Not writes from the browser, so never on the list: `hardcover.ts`, `metron.ts`, `musicbrainz.ts` and `tmdb.ts` in `src/lib`.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves the `send` clause, with every file still to change on the named list; TASK-373 empties it):
`npm test`: `send` answers a 400, 404 and 409 with the route's reason and throws
on a 500 and on a dropped connection; a test fails when a component outside
its named list builds a JSON write itself, and that list is empty at the end;
and the component tests pass with their expected messages unchanged.
- [x] AC-2: Given a 409 whose body has no reason or isn't JSON, `send` answers the status with no reason, and shows no internal wording.
- [x] AC-3: Given an aborted `signal`, `send` rejects with the abort, which a caller can tell from a dropped connection.
- [x] AC-4: An undo refused with a reason still shows it, for a franchise, a plan move and a watch mark.

## Out of scope

- The other components (TASK-371 to 373).
- One hook for every write: the hooks differ on purpose.
- Reads (`GET`).

## Files likely touched

- `src/lib/send.ts` (new), `src/lib/franchise-client.ts`, `src/lib/plan-client.ts`, `src/lib/listen-queue.ts`, `src/lib/undo-refusal.ts`
- `src/components/WatchWrite.tsx`, and the callers of `franchiseWrite`
- `test/send.test.ts` (new)

## Verification

- Automated: `test/send.test.ts`, `test/plan-client.test.ts`, `test/undo.test.tsx`; `npm run test:no-e2e`.
- Manual: `npm run dev`, mark a film watched and Undo it, then add a book to Listen next and Undo it → expected: the toasts and lists behave as before.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- `MusicSearch.tsx` builds its own writes and was in none of the three later parts, so the list couldn't be emptied without it → docs/tasks/TASK-371-send-watch-comics-shell.md § Context
- What the next part needs: `send`'s contract, and the local functions that hide the import → docs/tasks/TASK-371-send-watch-comics-shell.md § Context
- `undoError(res)`, and `RebalanceSheet`'s own reading of a refusal, go once nothing holds a `Response` → docs/tasks/TASK-373-send-planning.md § Context
- The quarter's list offers *Move* for a book being read, and the picker then refuses it → not tracked: already in TASK-396 (SA-13, AC-2)

## Plan

_Planned by the `send` lane on 2026-12-30 against `main` at `d5bc2669`._

**`send`'s contract** (`src/lib/send.ts`):

```ts
export type Refused = { ok: false; status: number; error: string | null; body: Record<string, unknown> };
export type Answer<T> = { ok: true; body: T } | Refused;
export async function send<T = Record<string, unknown>>(
  url: string, method: "POST" | "PATCH" | "DELETE", body: unknown, options?: { signal?: AbortSignal; keepalive?: boolean },
): Promise<Answer<T>>
```

- 2xx: `ok: true` with the body. 4xx: `ok: false` with the status, the route's reason (`null` when there is none, it is blank, or the body isn't JSON) and the body, for a route that says more than a reason (`refusal` reads `reason: "closed"`).
- Throws on a 5xx, on a dropped connection (before the answer or part-way through it), and on a 2xx that isn't JSON. Every write route answers JSON on a 2xx. Today a plan move, a listen write and a watch mark already throw there; a franchise write would toast a success whose Undo can't work.
- An abort rejects with the signal's own reason, also while the body is being read: the body is read as text outside any `catch`, then parsed.

### Steps

1. **Tests first, seen to fail**: `test/send.test.ts`.
2. **`send.ts`**, by the contract above.
3. **`undo-refusal.ts`**: `refusedUndo({ status, error })` answers what an undo throws for `send`'s refusal (a 409 with a reason is an `UndoRefused`, anything else a plain `Error`). `undoError(res)` stays for the callers TASK-371 to 373 convert, and calls it.
4. **`franchise-client.ts`**: `franchiseWrite` and `Wrote` go; `undoFranchiseChange` and `franchiseUrl` stay. Its five callers call `send`. `FranchiseEdit`'s own `send` becomes `save`, since the import has that name.
5. **`plan-client.ts`**: its private `send` goes. `Sent` is `{ ok: true; move } | Refused`. `refusal` (`plan-open.ts`) takes `{ status, body }` and is no longer async. Its callers follow: `OnDeckRow`, `PlaceThem`, `PlanPicker`, `PlanSheet`'s `write` (the plan move only), `RailDrag`. `RebalanceSheet` still holds a `Response` until TASK-373, so it reads the body where it calls `refusal`.
6. **`listen-queue.ts`** and **`WatchWrite.tsx`** call `send`.
7. **The guard** in `test/send.test.ts`, and `test/plan-client.test.ts`'s *undoes an add only through undoAdd* also looks for `send("/api/books", "DELETE"`, which its pattern would miss from now on.
8. Breaks, one at a time, each put back; then `/verify`.

**Messages, before and after.** Same words for a 400, a 404, a 409, a 500 and a dropped connection. The 5xx of a plan move now throws instead of coming back as a refusal; each caller's `catch` says the same line as its fallback did (`failure-lines.test.tsx` holds a 500 and a dropped connection side by side). These edges differ; no route answers the first two:

- A watch write refused with a 400 whose body isn't JSON says *That wasn't saved.* in place of the *didn't save* toast. So does one whose reason is blank or isn't text, which used to be printed after it.
- A franchise refusal with a blank reason gives the fallback line, not an empty one.
- A connection cut part-way through an answer always counts as dropped. `undoMove`, `reorder` and the watch Undo don't read a 2xx body today, so there a cut one now says it failed though it saved, as `sendMove` and the marks do already. The same goes for a franchise change and its Undo, which today take a cut 2xx, or one that isn't JSON, for a success. A franchise 4xx cut off gives the *couldn't* toast with Retry, not the refusal line.

### Files

- New: `src/lib/send.ts`, `test/send.test.ts`
- `src/lib/`: `undo-refusal.ts`, `franchise-client.ts`, `plan-client.ts`, `plan-open.ts` (`refusal`), `listen-queue.ts`
- `src/components/`: `WatchWrite.tsx`; `AddToFranchise.tsx`, `FranchiseEdit.tsx`, `FranchiseTree.tsx`, `NewFranchise.tsx`, `WatchSearch.tsx` (the callers of `franchiseWrite`); `OnDeckRow.tsx`, `PlaceThem.tsx`, `PlanPicker.tsx`, `PlanSheet.tsx`, `RailDrag.tsx`, `RebalanceSheet.tsx` (the callers of `sendMove` and `refusal`)
- Tests: `plan-client.test.ts`, `plan-open.test.ts`, `undo.test.tsx`, `watch-taps.test.tsx`, `failure-lines.test.tsx`; `plan-view.test.tsx` (added after the test audit: *Put in*'s refusals)
- Docs: `docs/review/test-audit.md` (two `Fixed:` lines), the follow-up notes below

**Size.** Over 8 files, but each caller changes one or two lines, because the shape it reads changes. The task names them ("its callers follow"). Leaving some behind would need two shapes at once.

**Level 3**: `src/lib`, `src/components`, `test/`, `docs/`. No drawing changes, no stored date, read or ranking changes, no route, schema, service or key.

### Test strategy

| AC | Proof |
|---|---|
| AC-1, `send` | `test/send.test.ts`, against a real HTTP server on this machine, no faked `fetch`: "answers a %i with the route's reason" (400, 404, 409); "throws on a 500"; "throws when the connection drops, before the answer or part-way through it"; "sends the method, the JSON body and its header"; "answers a 2xx with its body, and throws on one that isn't JSON" |
| AC-1, the guard | Same file: "no file but the named ones builds a JSON write itself" compares every file under `src/` but `src/app/api`, `send.ts` and the four outside services with the list, both ways, so a converted file has to come off; "names a component that builds one, and not one that only reads or uses send" runs the detector on written samples. The detector: a file with `fetch(` and either `JSON.stringify` or a `content-type` header |
| AC-1, messages | Every component test passes with its expected messages untouched. Lines no test holds today get one, passing on the old code first: in `failure-lines.test.tsx` the 500 for an On deck row; in the same file, a watch write's 400 (*That wasn't saved: …*) and the franchise lines of `AddToFranchise`, `FranchiseEdit`, `FranchiseTree`, `NewFranchise` and an add's offer (its 429). Two tests of the shapes themselves change, no words: `plan-client.test.ts` reads a refused move's `status` and `body` in place of `res`, and `plan-open.test.ts` gives `refusal` those two in place of a `Response` |
| AC-2 | `send.test.ts`: "a 409 with %s has no reason" (no `error`, a blank one, one that isn't text, `null`, an HTML page, an empty body). The screen: `failure-lines.test.tsx`, a picker move refused with words that aren't for you still says its own line (there today) |
| AC-3 | `send.test.ts`: "an aborted signal rejects with the abort", before the answer and part-way through the body, beside a dropped connection, which isn't an `AbortError` |
| AC-4 | `undo.test.tsx`: "shared undo helpers carry the reason a 409 gives" already holds a franchise and a plan move; it gains the listen queue's. On screen, real routes and database: `watch-taps.test.tsx`, "an Undo refused says the route's reason" for a watch mark and a franchise change; `failure-lines.test.tsx`, the same for an On deck row's plan move |
| `keepalive` | `send.test.ts`: the options reach `fetch` (one stubbed call) |

AC-4 holds today, so its tests pass on the old code too; breaks show they can fail: `refusedUndo` without its reason, each caller's `throw` taken out.

**Test-audit findings** (both P2, no other open task lists them), in `test/watch-taps.test.tsx`, over the real routes:

- E3-franchise-verbs (`AddToFranchise`'s `add` changes): rename, *Unplace*, *Remove*, and the add's Undo, each read back from the database.
- E3-nest-undo (`FranchiseEdit`'s `send` changes): "goes back with the toast's Undo" is there already; make the break, see it fail, add the `Fixed:` line.

**Follow-ups**

- `MusicSearch.tsx` builds its own writes and is in none of the three later parts, so the list can't be emptied without it → `docs/tasks/TASK-371-send-watch-comics-shell.md` § Context (it converts `WatchSearch`, the same pattern)
- `undoError(res)` and `RebalanceSheet`'s reading of a refusal go once nothing holds a `Response` → `docs/tasks/TASK-373-send-planning.md` § Context
- What the next part needs (the contract, the traps) → `docs/tasks/TASK-371-send-watch-comics-shell.md` § Context

## Review log

- Plan check R1 CHANGES (4 points) → R2 PASS.
- Verify R1 PASS (7,390 vitest) | Spec R1 APPROVE (two edges missing from the plan's list → added) | Audit R1 PASS (two lines no test held, `RailDrag` and `PlanSheet` → tests added, both breaks caught) | UI R1 PASS (phone-390, rail drag at desktop-1280; a season stood in for a film, since development holds none) | Schema n/a.
- CI R1 PASS (every area) on bcfb9123 | Claude's PR review: no issues.
- Verify R2 PASS (7,398 vitest, on the added tests and the close-out) | Close-out check APPROVE.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (`test/plan-view.test.tsx`)
