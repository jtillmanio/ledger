---
id: TASK-416
title: 6.104 A failed save in the books catalog reads right
status: Done
depends_on: [TASK-372]
size: S
model: sonnet
autonomy: attended
ui: true
lane: send
merge: 3
plan_status: checked
planned_at_commit: 39e32f21
---

# TASK-416 — 6.104 A failed save in the books catalog reads right

## Goal

When a save doesn't go through, the message says what happened in the app's own words and the screen still makes sense.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.104 (M21; screen audit, batch V). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` § *3. Books, the catalog*, checked on `main` at `ef0dad9f`:
  - SA-28: `InlineText.tsx` builds *${label} is as it was* from the box's label, and `ShelfBooks.tsx` passes *Rename shelf*. Other callers pass labels that read well (*Note on …*): look at each.
  - SA-72: `HardcoverDate.tsx` and `GotIt.tsx` mean to say *couldn't reach the server*, but show any `Error`'s message, and a dropped connection is one. Tell a refusal, whose words are the server's, from a connection that failed.
  - SA-76: `ThisOrThat.tsx` always draws *or*, and the second card only while a pick is left.
- **TASK-372 changes `releasesCall.ts`, `ShelfBooks.tsx` and `RankSorter.tsx` and may fix SA-72**: check each of the three again first, and drop what no longer happens, saying so in the PR.
- TASK-236 reuses this sheet for songs, so the fix belongs in `ThisOrThat.tsx`.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
with the connection dropped: renaming a shelf says the shelf's own name is as
it was; *Use Hardcover's date* and *Remove* on *Coming out* say they couldn't
reach the server; and in *Rank it*, after the last pick, no lone *or* is shown,
while it saves or once it has failed.
- [x] AC-2: Given a refusal the server put into words, those words still show, on both controls.
- [x] AC-3: After a failed rename the shelf's old name shows, and *Retry* sends the new one.
- [x] AC-4: After a failed ranking, *Try again* saves the same place without asking the questions again.
- [x] AC-5: The messages meet the UX floor (`docs/04-design.md` § 10): announced once, readable at 360px; screenshots at each `ui.viewports` width.

## Out of scope

- How a write is sent (roadmap 6.78).
- Failed saves on Watch (TASK-407).

## Files likely touched

- `src/components/InlineText.tsx`, `src/components/ShelfBooks.tsx`, `src/components/HardcoverDate.tsx`, `src/components/GotIt.tsx`, `src/components/ThisOrThat.tsx`

## Verification

- Automated: `test/failure-lines.test.tsx`, `test/top-books.test.tsx`, `test/shelves-page.test.tsx`.
- Manual: turn off the network, rename a shelf → expected: the message names the shelf, not *Rename shelf*.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- `ThisOrThat` keeps the last pair on screen while a place saves and after it fails, and *Try again* sends the same place, so the song sorter needs nothing of its own for it. → `docs/tasks/TASK-236-song-sorter.md` § Context
- At 360px some titles on *Coming out* break mid-word on rows with no message (seen in the browser walk on the development data). It is screen audit SA-36, and the task that fixes it needs to keep this task's rule for the line under *Got it*. → `docs/tasks/TASK-401-titles-get-the-width.md` § Context
- The focus work on the books screens needs to know that the *Coming out* row's status line stays mounted, and that the sorter's cards and *Try again* no longer go away. → `docs/tasks/TASK-420-focus-after-a-save-books.md` § Context

## Plan

_Planned by the `send` lane on 2026-12-31 against `main` at `39e32f21`, after TASK-372 (PR #741). Checked by an agent that didn't write it: it holds, with corrections that are in the text below. The agent built the component half in a temp folder, and its tests failed before and passed after as the table says. The browser tests were only read, not run._

**The three findings, checked again.** All three still happen, so none is dropped:

- SA-28: `InlineText.tsx`'s `commit` still says `` `Couldn't save. ${label} is as it was.` `` and `ShelfHeading` still passes `label="Rename shelf"`. `test/failure-lines.test.tsx` pins the wrong words.
- SA-72: TASK-372 didn't fix it. `releasesCall` lets `send`'s own throw through (a `TypeError: Failed to fetch`), and both screens print any `Error`'s message. The same test file pins *Failed to fetch*.
- SA-76: `ThisOrThat.tsx` always draws *or*. After the last pick `next(s)` is null, so the second card goes.

### What is decided

1. **The rename's message names the text that stayed**, not the shelf's `name` prop. `commit(text, prior)` already holds it. After one rename has saved and before the refresh lands, the prop is the older name, so it would be wrong.
2. **`releasesCall` turns a dropped connection into words**, once, for both screens. After it, every error `releasesCall` throws carries words written for you: the server's, *the server refused it*, or *couldn't reach the server*. An undo is unaffected: its toast shows only an `UndoRefused`'s message (`Undo.tsx`, `undoTop`).
3. **In *Rank it* both cards stay** after the last pick (SA-76 allows both or neither). Hiding both would take away the card just pressed, and keyboard focus with it, on every ranking. The cards are `aria-disabled` once the picks are done: while it saves, *Saving…* under them says why, and after a failure the error line does.

### Steps

1. **Tests first** in `test/failure-lines.test.tsx` (see *Test strategy*). Run them and see the ones marked *fails before* fail for the reason given.
2. **`src/components/InlineText.tsx`**: a new optional prop, `kept?: (text: string) => string`, beside `saved`. Its comment: what a failed save says stayed, made from the old text; left out, it is `label`. In `commit`'s `catch`:

   ```ts
   } catch (e) {
     setShown(prior);
     const stayed = kept && prior ? kept(prior) : label;
     if (e instanceof Refused) undo.notify(e.message);
     else undo.fail({ label: `Couldn't save. ${stayed} is as it was.`, retry: () => void commit(text, prior) });
   }
   ```

   Nothing else in it changes: `setShown(prior)` already brings the old text back, and *Retry* already sends the new one. The `Refused` branch stays as it is.
3. **`src/components/ShelfBooks.tsx`**, `ShelfHeading` only: pass `kept={(text) => text}`. `label="Rename shelf"` stays: it is the field's accessible name, and `test/e2e/shelves.spec.ts` reads it. The other callers keep the default, since their labels read well: *Note on …* (`ShelfBooks.tsx`, `ShelfTitles.tsx`) and *Description of …* (`ShelfDescription`).
4. **`src/components/releasesCall.ts`**: catch what `sendOutside` throws and throw words in its place:

   ```ts
   const res = await sendOutside("/api/releases", method, body)
     .catch(() => { throw new Error("couldn't reach the server"); });
   ```

   The `if (!res.ok)` part doesn't change: a 404 or 409 with words is an `UndoRefused`, and any other refusal is an `Error` with the route's words or *the server refused it*. Its doc comment says that every message it throws can be shown. An answer that is a 2xx but not JSON throws in `sendOutside` too, and says the same. `src/lib/send.ts` doesn't change.
5. **`HardcoverDate.tsx` and `GotIt.tsx`**: the message is `` `Not saved: ${(e as Error).message}` `` and `` `Not removed: ${(e as Error).message}` ``. The fallback that could never show goes.
6. **`GotIt.tsx`, announced once (AC-5)**: its `role="status"` element is added to the page together with its words, which a screen reader may not announce. Keep it mounted, as `HardcoverDate`'s is:

   ```tsx
   <span className={problem ? "row-sub" : "sr-only"} role="status">{problem}</span>
   ```

   `sr-only` is out of the flow, so an empty one adds no gap to `.rel-got` and no row changes height. Don't use `:empty{display:none}`: that takes the region away again.
7. **`src/components/ThisOrThat.tsx`**, in `Sorter` and `pick` (songs reuse it, so nothing goes in `RankSorter.tsx`):
   - `const [asked, setAsked] = useState<number | null>(null);`: the ranked item the last pick asked about.
   - `const at = s ? next(s) ?? asked : null;`. In `pick`, call `setAsked(next(s))` beside `setSort(after)`. So `other` stays the last item asked about, with its own `#n`, and the second card's button is never unmounted.
   - Draw *or* only with the second card: put both in one `{other && (<>…</>)}`.
   - Both cards get `busy={(s !== null && done(s)) || undefined}` in place of `busy`: `pick` already ignores a press then. `busy` stays for the other buttons.
   - *Try again* stays while it is trying: `const [failedOnce, setFailedOnce] = useState(false);`, set to true in `settle`'s `catch`, and the button shows on `failedOnce && s?.rank` in place of `error && s?.rank`. Today it goes on each press, since `settle` clears `error`, so keyboard focus falls out of the sheet and Esc stops closing it. It is `aria-disabled` while it saves, as it is written now.
   - The error line still clears on *Try again* and comes back if it fails again, so each failure is announced once.
   - `ThisOrThat`'s doc comment says that the last pair stays, unavailable, while a place saves and after it fails.
8. **Browser tests** (see below), then `/verify` with the three changed specs.

Nothing is redrawn: `design/mockups.html` draws none of these failed states, and the states it does draw don't change.

### Files

| File | Why |
|---|---|
| `src/components/InlineText.tsx`, `ShelfBooks.tsx` | Steps 2 and 3 |
| `src/components/releasesCall.ts` | Step 4. **Not in *Files likely touched***, though SA-72 names it |
| `src/components/HardcoverDate.tsx`, `GotIt.tsx` | Steps 5 and 6 |
| `src/components/ThisOrThat.tsx` | Step 7 |
| `test/failure-lines.test.tsx` | Component tests |
| `test/e2e/shelves.spec.ts`, `test/e2e/releases.spec.ts`, `test/e2e/top-books.spec.ts` | One browser test each: the screenshots and the floor. **Not in *Files likely touched*** |
| `docs/tasks/TASK-236-song-sorter.md` | The follow-up note, at close-out |

`test/top-books.test.tsx` and `test/shelves-page.test.tsx`, which *Verification* names, render the pages and hold none of these messages: run them, don't change them.

**Level 3**: `src/components/**`, `test/**`, `docs/**`. No route, schema, migration, stored date, ranking rule, service, dependency or workflow. If the work turns out to need one, stop: it is the owner's.

**Size.** Ten files and a note, over the eight that ask for a split. Six are source files with a few lines each, and one **Check:** covers them all, so it stays whole.

**Test-audit findings:** none. `docs/review/test-audit.md` names none of these source files.

### Test strategy

**`test/failure-lines.test.tsx`** (`writes`, `press`, `says`, `reads`, `sorter` and `DROPPED` are its own helpers). What was sent is in `vi.mocked(fetch).mock.calls`, since `sent` keeps only the method and the route. Add `ShelfDescription` to the file's `ShelfBooks` import.

| AC | Test | Before the change |
|---|---|---|
| AC-1, AC-3 | *a book shelf itself*, the existing "a rename: %s": expect *Couldn't save. Epics is as it was.* and that the `h1` reads *Epics* | Fails: *Rename shelf is as it was* |
| AC-1 | New, "a second rename that fails names the shelf as it is now": `writes.PATCH = [200, { change: {} }]`, rename to *Sagas*, *Renamed to Sagas* shows. Then `DROPPED`, press *Sagas*, type *Tales*, Enter → *Couldn't save. Sagas is as it was.* (The test's router refreshes nothing, so the `name` prop is still *Epics*.) | Fails |
| AC-3 | New, "Retry sends the new name": the rename dropped, the `h1` reads *Epics*; then `writes.PATCH = [200, { change: {} }]`, press *Retry* → *Renamed to Sagas*, the `h1` reads *Sagas*, and the last request's body is `{"name":"Sagas"}` | Passes: it holds what already works |
| AC-1 | New, "a description keeps its label": `ShelfDescription` with `DROPPED` → *Couldn't save. Description of Epics is as it was.* | Passes: it holds the default |
| AC-1, AC-2 | *a book that is coming out*, the `failures` table: *the connection dropped* expects *couldn't reach the server*, and a new row, *an answer that isn't JSON* (`[200, "<html>"]`), expects the same. The 404, 409, 400 and 500 rows stay as they are: they are AC-2, on both controls. Both tests also expect no *Failed to fetch* | The two rows fail, on both controls |
| AC-5 | New, "Remove's line is announced": before the press `.rel-got [role="status"]` is there and empty; after the failure the same element (`toBe`) holds the words. (A bare `[role="status"]` would find the toast's region.) The same for `HardcoverDate`, on `.rel-theirs [role="status"]` | *Remove* fails: there is none before. `HardcoverDate` passes |
| AC-1 | *ranking a book*, new, `it.each` over the last pick on the first card and on the second: open `sorter` with `PLACING`'s `subject` and **one** ranked read, so one pick settles it. Wait for *Which did you like more?*, then stub `fetch` with a promise the test rejects by hand (`new TypeError("Failed to fetch")`). After the pick: *Saving…*, two `.tot-card`, one `.tot-or`. Reject it: `NOT_SAVED`, still two cards and one *or*, the second still tagged *#1*, both `aria-disabled`, and exactly one `[role="alert"]` (AC-5) | Fails: one card beside *or* |
| AC-4 | New, "Try again sends the same place, asking nothing again": after a dropped placement, a press on either card sends nothing. *Try again* with `DROPPED` again: the button is the same element (`toBe`). *Try again* with a 200 (the body the *a placement* undo case uses) → *Ranked Dune*. All three requests have the same body, with `rank` | Fails: the button is a new element after the second failure |

**Browser tests**, one per spec, each tagged with that file's `ONCE` (it writes, and sets its own viewport). Stop a request with `page.route(…, (route) => route.abort())`. Each takes a `screenshot` at the six `ui.viewports` (360×780, 390×844, 412×915, 768×1024, 1024×768, 1280×800), in light and dark: at each width, for each of `light` and `dark`, call `page.emulateMedia({ colorScheme })`, then run `expectNoHorizontalScroll`, `expectNoAxeViolations(page, AXE)`, `contrastFailures` (expect `[]`) and the check for red below, and take `6.104-<what>-<width>-<scheme>`. The loop has to do both themes itself: an `@at-` tag, which `ONCE` is, turns off the helpers' own second theme. Start each test with `test.slow()`, since twelve rounds don't fit the 30-second default. These are AC-5, with AC-1 in a real browser:

- **Nothing red.** `shelves.spec.ts` and `top-books.spec.ts` have a `floor()` that looks inside `main` only, and neither the toast nor the sheet is in it. Use `colouredWith(page, ".toast", "--danger")` and `colouredWith(page, ".sheet", "--danger")` from `helpers.ts`, and expect `[]`. In `releases.spec.ts` use its own `dangerIn(page)`.

- **`shelves.spec.ts`**, "6.104: a rename that didn't save names the shelf, and Retry saves it". Abort `**/api/shelves/${FIVE.id}`, counting the requests. Rename `FIVE`: the toast reads *Couldn't save. E2E Sh Five is as it was.*, and the heading and `shelfRow` keep the old name. The toast lasts 8 seconds, so at each width set the size, press *Retry*, wait for the count to go up and the toast to be back, then `hover()` it for the checks. One *Retry* a width is enough: hover holds the toast, and a change of theme doesn't close it. Last, `unroute` and press *Retry*: `shelfRow` has the new name. `beforeEach` makes the shelves again.
- **`releases.spec.ts`**, "6.104: Use Hardcover's date and Remove say they couldn't reach the server", inside `withDates`. Abort `**/api/releases`. On the *E2E Date Typed* row press *Use Hardcover's date*, then *Remove* in its ⋯ (`more(page, TYPED_TITLE)`). Every row now has a status element, so scope both to this one: `rowOf(page, TYPED_TITLE).locator('.rel-theirs [role="status"]')` reads *Not saved: couldn't reach the server*, and `rowOf(page, TYPED_TITLE).locator('.rel-got [role="status"]')` reads *Not removed: couldn't reach the server*. Both lines stay, so only the viewport and the theme change between screenshots. The stored date is still yours (`2097-05-04`, `hand`), and `removedAt(CHECKED.typed)` is false.
- **`top-books.spec.ts`**, "6.104: a ranking that didn't save keeps both cards, and Try again saves it". On 1986's page open *Rank it* on `SORT_UNRANKED`. Route `**/api/progress/book/rank` to a handler that waits until the test lets it go, then aborts; each request gets its own release, as `answer = resolve` does in `releases.spec.ts`'s 5.57 AC-4 test. With the keyboard, Enter on the second card at *#2* and again at *#3*. While it waits: *Saving…*, two cards, the second focused. Let it go: the alert (`sorter(page, SORT_UNRANKED).getByRole("alert")`, since Next has an alert of its own on the page), two cards, *or* between them, the second card still focused. Resize for the screenshots, with the axe list `SHEET_AXE` on `.sheet` (it is local to the floor test: move it up to the file's constants). Then *Try again* by keyboard: it waits, still focused; let it go, and it fails again, still focused. `unroute`, *Try again*: `sorted()` is `[...SORT_RANKED, SORT_UNRANKED]` ranked 1 to 4.

Run only these locally: `node scripts/test-files.mjs test/e2e/shelves.spec.ts test/e2e/releases.spec.ts test/e2e/top-books.spec.ts -- -g "6.104"`. CI runs the rest. Look at the 360px screenshots yourself: each message is whole and readable.

**Manual** (the PR's *Manual verification (owner)*): with the network off, rename a shelf → the message names the shelf. *Use Hardcover's date* and *Remove* → *couldn't reach the server*. Rank a book to its last pick → both books stay, and *Try again* saves it once the network is back.

### Risks

- A drawn toast or a resize could close or redraw something in the browser tests. If a state doesn't survive the resize, set it up again at that width; don't drop the width.
- A fixed toast can make axe's `target-size` fail on something behind it (`helpers.ts` says so). If it does in `shelves.spec.ts`, run that one rule with `.toast-region` as `include`, and the others on the whole page.
- `.tot-card[aria-disabled="true"]` has a *progress* cursor, so with a mouse the cards show it after a failure too. Left as it is: `globals.css` stays out of this (but see Revision 1, below, for one rule about another line).

### Judgment calls (for the PR)

- Both cards stay in *Rank it*, rather than neither.
- *Try again* keeps its place while it tries, and *Remove*'s line is mounted from the start: neither is in the audit's finding; both are part of saying a failure properly (AC-4, AC-5).
- An answer that can't be read counts as *couldn't reach the server*, as it does on every other screen (TASK-372).

### Follow-ups

- TASK-236 (songs, no plan yet): `ThisOrThat` keeps the last pair on screen while a place saves and after it fails, and *Try again* sends the same place, so songs need nothing of their own for it. → `docs/tasks/TASK-236-song-sorter.md` § Context, needs no approval

### Revision 1 (in the build, 2026-12-31)

`src/app/globals.css` joins the files, one rule below 768px: `.rel-got .row-sub` takes the buttons' width and adds none of its own. The 360px screenshot showed *Not removed: couldn't reach the server* widening the column to its 45% cap, so the row's title broke mid-word (*Dat / e / Typ / ed*). Any long refusal did that before this task, and AC-5 asks for the row to be readable at 360px. The releases browser test holds it: it failed at 144px against 111px of buttons, then passed. Still level 3.

## Review log

_Filled by /implement-task. One line per round._

- Tests before the change: 16 of the component tests failed for the reasons the plan gave; after it, 363 pass in the three files. Browser specs `6.104` (w390-light): 3 PASS.
- Verify R1 PASS | Spec R1 APPROVE | Audit R1 PASS | UI R1 not run (the dev server hit its time limit) → R2 PASS | Close-out check APPROVE
- The audit's note that *Try again* keeping its place was held by reading only: with `error &&` put back in its condition, "Try again sends the same place" fails on the button's identity; restored.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 1
