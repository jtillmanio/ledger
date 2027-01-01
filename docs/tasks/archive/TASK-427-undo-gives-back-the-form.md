---
id: TASK-427
title: 6.111 Adding again after an Undo works as it did the first time (2 of 2) — the note, and what you typed
status: Done
depends_on: [TASK-426, TASK-372, TASK-379]
size: M
model: sonnet
autonomy: attended
ui: true
lane: send
merge: 3
plan_status: checked
planned_at_commit: 6b1e019d
---

# TASK-427 — 6.111 Adding again after an Undo works as it did the first time (2 of 2) — the note, and what you typed

## Goal

Taking back an add puts you where you were before it, ready to correct one thing and add again.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.111 (M21; screen audit, batch AC). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` § *Add issues*, checked on `main` at `ef0dad9f`:
  - SA-102: `AddIssues.tsx` and `AddBooks.tsx` (two places: one book, and several) call `setNoteId(null)` after an add. *Undo* reopens the note in the database and doesn't give its id back to the page.
  - SA-103 (owner: put it back if the box is still empty): the lines, the chosen issues, or *By hand*'s fields are cleared after an add and stay empty after *Undo*.
- **Only if you haven't started on something new:** the box, the choice or the fields are empty, and the same way of adding is open. Otherwise *Undo* leaves the form alone and still gives the note back.
- What comes back is what was sent, choices included (*Use Thor*, a destination), so the second press needs no answers again. Series rules made by the first add stay (3.9).
- The *Undo* can be pressed after the page has gone: then it does what it does today.
- TASK-372 and TASK-379 change the add of a book and its undo; TASK-371 `AddIssues.tsx`.
- *From TASK-426 (6.111, PR #752):* what Add issues looks like now.
  - A searched row's choices are keyed `searched:<label>`, a typed one's `<line>:<label>` (`buildReview`), so what *Undo* gives back is `chosen` and `choices` together, or `text` and `choices`. Taking one issue out calls `forget` (`src/lib/bulk-review.ts`).
  - On *Search*, *Drop* is a button that removes the issue from `chosen`; a chosen result says *✓ Selected* until `waiting` has nothing for it, so choices put back make it *✓ Added* by themselves.
  - After a first add the issue and its series stay in the catalog, also once undone. The page reads its list of series when it loads, so check both: the same page, which can still ask about the series, and one loaded again, which doesn't.
  - `test/e2e/add-again.spec.ts` has the 12-issue run, its seeded Metron answer and the add, *Undo*, add round for both halves: extend it for the clauses left.
- *From TASK-426 (6.111, PR #752), open question for the plan:* pressing the toast's *Undo* on the run's page, after leaving Add issues, takes the issue back in the database, but the page shows it until it is read again: the undo in `AddIssues.tsx` updates its own state and never refreshes the page. Seen on the development app; the same code is on `main`. Should this task fix it, since it changes that undo?

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim ; this part proves the clauses on the note and what you typed, TASK-426 the rest):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11), from a note's *Resolve*, in Add issues and in Add books:
add, press *Undo*, and what you typed or chose is back; add again, and the
message says *inbox note resolved* and the note is gone from the Inbox; an issue
added at the end of a 12-issue run, undone and added again is number 13 both
times; a searched issue from a series not in the catalog asks *Add as a new
series*, and its row doesn't say *✓ Added* until it is answered.
- [x] AC-2: Given ten pasted lines, one of them wrong, *Undo* shows all ten again and editing one and adding again adds the ten.
- [x] AC-3: Given new text typed before *Undo* is pressed, that text stays.
- [x] AC-4: Given a refused *Undo*, neither the form nor the note changes.
- [x] AC-5: Given several books added at once from a note, then *Undo* and one added alone, the note is resolved by that one.
- [x] AC-6: Both Adds meet the UX floor (`docs/04-design.md` § 10): what came back is announced once, and focus isn't moved; screenshots at each `ui.viewports` width.

## Out of scope

- Add on Watch and Music.
- The destination after an add.

## Files likely touched

- `src/components/AddIssues.tsx`, `src/components/AddBooks.tsx`, `src/components/BookSearch.tsx` or the *By hand* form, if they hold the fields

## Verification

- Automated: `test/add-issues-run.test.tsx`, `test/add-book-sheet.test.tsx`, `test/inbox.test.ts`; a browser test of the whole round for comics and for books.
- Manual: from a note, add a book by hand, *Undo* → expected: the fields are filled again; add → expected: *inbox note resolved*.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- *Undo* pressed on the run's page, after leaving Add issues, takes the issue back but the page shows it until it is read again (TASK-426's open question). The undo in `AddIssues.tsx` would call `router.refresh()` once its page has gone, and never while it is open, since `pickRun` rewrites the address and a refresh could lose the form. `test/metron-search.test.ts`, `test/review-table.test.tsx` and `test/issue-search.test.tsx` draw the page with no router and would need one → `docs/OWNER-CHECKLIST.md` § Approvals from follow-ups (queued: a new roadmap item carries a **Check:**, which only you merge)
- A new browser spec file can fail the ten-shard balance check, since a spec with no recorded time is planned at 15 s and priced at nothing (`add-again.spec.ts` has none yet) → `docs/OWNER-CHECKLIST.md` § Approvals from follow-ups (queued)

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

**How it works now.** The server is right already: the DELETE behind each *Undo* reopens the note (`reopenNote`), and an add sent with a note resolves it. Only the page forgets.

- `AddIssues.tsx` `confirm()`: after an add it runs `setNoteId(null)`, clears `chosen` (on *Search*) or `text` (on *Type it*), `choices` and `after`. Its `undo` only sets the run's placements and searches again.
- `AddBooks.tsx`: `addOne` (one book: a result's button, or *By hand*) and `addChosen` → `addedSeveral` (the checked books) each run `setNoteId(null)`. `addedSeveral` unchecks what was sent. *By hand*'s fields live in `ByHand.tsx`, which empties them (`setV(EMPTY)`, `setFrom(null)`) when `onSubmit` answers true.
- A single add from *Search* clears nothing you typed: its *Undo* already gives the result its button back. Only the note is missing there. *Paste a list* leaves the page after its add and never carries a note: nothing to do.
- Add to, a *Coming out* date and a result's typed name aren't cleared by an add, so they are still there after *Undo*. (A new shelf becomes *New shelf…* with its name again: `unmade`, as today.)

**The rules the steps follow**

- *The note* comes back after every *Undo* that succeeded and whose add had resolved it (`done.note`, `resolved`, `result.note` not null), whatever the form holds.
- *The form* comes back only if, when the undo's answer arrives, the same way of adding is open and it is empty: `text.trim() === ""`, no chosen issue, no checked book, or every *By hand* field blank. What comes back is the state at the press that sent it, as typed (`85,000`, not `85000`).
- A refused *Undo* throws before any of this, so nothing changes (AC-4).
- Nothing moves focus. One visually hidden live line says what came back.

**Steps**

1. `AddIssues.tsx`, the note. In `confirm()` replace `setNoteId(null)` by `if (done.note != null) setNoteId(null)`: only the add that resolved the note forgets it, so an add that was still out can't drop a note an *Undo* gave back meanwhile. (A note the server says it didn't resolve was resolved elsewhere; sending it again does nothing, `resolveNote`.) In `undo`, after the `ok` check: `if (done.note != null) setNoteId(done.note)`.
2. `AddIssues.tsx`, the form.
   - At the press, keep `const sent = { mode, text, chosen, choices, after }` (the closure's values).
   - Keep what the form is now in a ref, set in an effect as `AddBooks.tsx`'s `checkedNow` is: `{ runId: ctx.run.id, mode, empty }`, where `empty` is about the open half only, and is false while another add is out (`saving`), since that add's answer clears the choices and the place.
   - In `undo`, when `mode` is `sent.mode` and `empty`: `setChosen(sent.chosen)` on *Search*, `setText(sent.text)` on *Type it*; then `setChoices((c) => ({ ...c, ...sent.choices }))`. Do it in the same tick as `setCtx`, before `searchRef.current?.rerun()`. The choices' keys (`searched:<label>`, `<line>:<label>`, `always:<series>`) fit again because the lines are the same.
   - *The rules that add wrote.* `confirm()` puts `done.rules` into the page's `rules`, and then a bare *Captain America #1* takes the rule's year with no question. The lines put back would lose their *Volume year* answers, and a second line answered with another year would silently go in under the rule's. So lines put back are read as they were when sent: add `const [held, setHeld] = useState<VolumeRule[]>([])` and `asked = useMemo(() => rules.filter((r) => !held.includes(r)), [rules, held])`, and give `asked` to `parseBulk` and `buildReview` in place of `rules`. Build the rules `confirm()` adds once, as `const wrote = …`, so the same objects go into `rules` and `held`. Keep `held` in `sent`. When the form is put back: `setHeld([...sent.held, ...wrote])`. After every add that succeeds: `setHeld([])`, so the next paste isn't asked again. `sent.held` matters on the second round: the server answers `rules: []` for a rule it already has (`addVolumeRules`), so a second *Undo* must hold the first round's rule too. The database keeps the rule throughout (3.9).
   - *Insert after*, only while the run is still the one added to: a place picked since the add stays; otherwise the sent one comes back with the form. Either only if it is 0 or a live placement in the answer's `context`; else the end (`null`). This also stops the place being an issue the *Undo* has just taken out, which the server refuses with a 400.
   - If you changed the run since, the lines still come back (the form never belonged to a run: changing it keeps your lines today), and the place is left alone.
3. *Undo* after the page has gone: change nothing. The Context says it "does what it does today", and that answers TASK-426's open question: the run's page that keeps showing the issue is a follow-up (below). Setting state on a page that has gone does nothing, and the refs are null or unused, so no guard is needed.
4. `ByHand.tsx`, a way to put the fields back. Export `type HandTyped = { v: Values; from: { id: string; name: string } | null }` and `type ByHandHandle = { putBack: (typed: HandTyped) => boolean }`. `onSubmit` gets a second argument, `typed: HandTyped`, the values as they are in the fields and the series the link named. Take `ref?: Ref<ByHandHandle>` and use `useImperativeHandle` with no dependency list, as `IssueSearch.tsx` does: `putBack` answers false when any field has text, else sets `v` and `from`, clears `errors`, and answers true. It doesn't focus anything.
5. `AddBooks.tsx`, the note. In both places replace `setNoteId(null)` as in step 1, by the answer's own `note` (a result's button and the bar can be out together, both with the note, and only one resolves it); in `tell`'s undo and in `addedSeveral`'s undo, after `undoAdd` succeeds, give back `resolved` / `result.note` when it isn't null.
6. `AddBooks.tsx`, the form.
   - Keep the open mode in a ref (`modeNow`), set in an effect beside `checkedNow`.
   - *By hand*: `addByHand(item, typed)` passes `addOne` a last, optional `back: () => void`, which `addOne` passes to `tell`; `tell`'s undo calls it after `undoAdd`. `back` does `if (modeNow.current === "hand" && handForm.current?.putBack(typed))` and then says so (step 7). `handForm` is the ref given to `<ByHand>`. The handle is the form on screen, so a form opened afresh by *Add it by hand* with a title isn't overwritten.
   - Checked books: in `addedSeveral`'s undo, when `modeNow.current === "search"` and `checkedNow.current.length === 0`, `setChosen(sent)`. `setOutcomes(others)` and `setAdded(others)` stay as they are, so each result has its button again and its checkbox is ticked.
7. What came back is said once. In each of the two components add `const [said, setSaid] = useState("")` and `<p className="sr-only" role="status">{said}</p>`, always mounted, near the top so that the absolute line never lengthens the page: in `AddIssues` right after the `.seg` control; in `AddBooks` as the fragment's first child, before `<div className="addb">`, because `.addb` is `hidden` while the sheet shows the plan picker and a hidden live region isn't read. Set it only when the form came back; set it to `""` at the start of every add, so the next time is read again. Words:
   - *Type it*: *Your lines are back.*
   - *Search* in Add issues: *Your selected issue is back.* / *Your 3 selected issues are back.*
   - *By hand*: *What you typed is back.*
   - Checked books: *Your checked book is back.* / *Your 3 checked books are back.*

   Don't use `notify` for it: a toast would replace the *Undo* of an add made since.
8. Comments: the header comments of `AddIssues`, `AddBooks` and `ByHand`, and *A note is resolved once* (three places), say what *Undo* now gives back (6.111).
9. Existing tests that pin the old behaviour, changed on purpose:
   - `test/inbox.test.tsx` "starts with the text in Search, resolves the note with the first insert, and the undo reopens it": #338 is chosen again after *Undo*, and the next insert carries `note: 3`. Its mock answers `note` for the first insert only: make it answer `body.note ?? null`. "a second add from the same screen carries no note" (no *Undo* between) stays as it is.
   - `test/add-book-sheet.test.tsx` "from a note, the bar's add sends it once…": after *Undo* the box is ticked already, so drop the second `tick()`; the second body has `note: 5`.
   - `test/e2e/book-search.spec.ts` "two results checked in one search…": after *Undo* the bar is back with *Add 3 to Physical copy*. Assert that, then press *Clear*, before the whole-series part; otherwise *Select all* reads *Unselect all*.
10. Browser specs and screenshots (below), then the local checks.

**Files**

- `src/components/AddIssues.tsx`: steps 1, 2, 7, 8
- `src/components/AddBooks.tsx`: steps 5 to 8
- `src/components/ByHand.tsx` (the *By hand* form the task names without its path): steps 4, 8
- Tests: `test/add-issues-run.test.tsx`, `test/review-table.test.tsx`, `test/inbox.test.tsx`, `test/add-book-sheet.test.tsx`, `test/e2e/add-again.spec.ts`, `test/e2e/book-search.spec.ts`, and a new block in `test/e2e/add-books-owned.spec.ts`
- Revised while building (1): the books browser tests were planned as a new `test/e2e/add-again-books.spec.ts`. A second spec with no recorded time put the ten-shard plan 3.4% over its mean (`test/e2e-shards.test.ts` allows 3%), so they sit in `add-books-owned.spec.ts` (area `shared`, Add books). The shard times are CI's recordings and aren't written by hand.
- Not changed: `BookSearch.tsx` (it holds none of the fields), the routes, `src/db/`, and `design/mockups.html`: after *Undo* the screen looks as it did before the add, which is drawn, and the new line is only heard.

**Test strategy** (write each first and see it fail)

- AC-1, in the browser, `test/e2e/add-again.spec.ts` (`@at-w390-light`). Seed a comics note in `inbox` (`E2E_USER` from `scripts/lib/e2e.mjs`), removed in `clean()`. Check that its *Resolve* link on `/inbox` leads to `/comics/<some run>/add?q=…&note=<id>`, then open this spec's own run with that query, as `music-add.spec.ts` does: the link leads to the run touched last, which other specs move.
  - "an issue typed at the end…": extend it. Add, toast *inbox note resolved*, number 13; *Undo*; the box holds the line again without typing; add; *inbox note resolved* again; number 13; the note isn't on `/inbox`.
  - "a searched issue in a new series…": extend it. After *Undo*, with no reload, the issue is chosen, *Add as a new series* is still checked and its row says *✓ Added*; add; number 13. Then *Undo* again and go on with the reload part that is there.
- AC-1 for books, `test/e2e/add-books-owned.spec.ts`. Seed two library books and a books note, and remove them all after. Names start `E2E Regain`. The note's text becomes Search's text, so make it words both titles hold, and seed one `hardcover_cache` row as `add-books-owned.spec.ts` does, key `search:<the note's text in lower case>`, body `{ found: 0, hits: [] }`, a day old: both books come from the library, and with no matching row the search would ask the live service.
  - "a book typed by hand from a note, taken back and added again": press *Resolve* on `/inbox`; *By hand*; title, author, words `85,000`; add; *inbox note resolved*; *Undo*; the three fields read as typed; add; *inbox note resolved*; the note isn't on `/inbox`.
  - AC-5, "two checked books added from a note, taken back, then one alone": after *Undo* both are ticked; press one result's own button; its toast says *inbox note resolved*, and `inbox.book_id` is that book.
- AC-2, `test/add-issues-run.test.tsx` (the real routes on the test database): "ten lines, one wrong: Undo shows all ten, and editing one adds the ten". Add ten typed lines; *Undo*; the box holds the same ten lines; change one line; add; the run holds the nine and the corrected one, not the wrong one, and the toast says *10 issues added*.
- AC-2's choices, `test/review-table.test.tsx`: "Undo gives back the answers and the place": a *Captain America* line with its year picked and *Always use* on, *Insert after* Thor #336; add; *Undo*; the year is still checked, the place still reads *after Thor (1966) #336*, and the second POST equals the first. The file's default mock never answers `rules`, which would hide the fault step 2 names: here it answers the first POST's `rules: body.rules`, and `[]` after.
  - "two lines of one series keep their two years": *Captain America #1* as 2004 with *Always use* on, *#5* as 1968; add; *Undo*; both years are still checked and the second POST's `labels` equal the first's; *Undo* again, and the same a third time (`sent.held`). Then type *Captain America #2*: it isn't asked for a year.
  - "a place picked since the add stays; one that has gone is the end": the insert answers a `context` with the new placement in it, the DELETE one without it (the default mock answers `thorRun()` for both). Pick the new issue as the place after the add, *Undo*, and the next POST has `after: null`.
- AC-3 (what fails on the old code is the note: today the text stays and the note is lost). `test/add-issues-run.test.tsx` "text typed before Undo stays" and "another half open: the form is left alone", both asserting that the next insert carries the note. `test/add-book-sheet.test.tsx`: the same for a title typed in *By hand*, and for a book checked since. Once with the undo's answer held back and the text typed meanwhile.
- AC-4: a 409 to the DELETE, in `test/inbox.test.tsx` for Add issues and for *By hand*, and in `test/add-book-sheet.test.tsx` for the checked books: the form stays empty, no line is said, and the next add carries no note. That much is true today, so each goes on: that next add's own *Undo* succeeds and gives its form back, which fails on the old code.
- AC-5: also `test/add-book-sheet.test.tsx`: two checked from `note={5}`, *Undo*, one added by its own button: that body has `note: 5`.
- *By hand*, `test/add-book-sheet.test.tsx`: from a gap row, the second add after *Undo* carries the same `seriesId`; a *Title is required* error is gone when the fields come back.
- The note and an add still out, `test/inbox.test.tsx`: add with the note, type and send a second add and hold its answer, press *Undo* on the first, then let the second answer: the third add carries the note (step 1).
- AC-6: in both specs, a `FLOOR` test after *Undo*: `expectNoHorizontalScroll`, `expectNoAxeViolations`, `contrastFailures`; one test pinned to `w390-light` that takes a screenshot at each of the six `ui.viewports` widths, as "the waiting issue, at every width" does (`6.111-add-issues-back-<width>`, `6.111-add-books-back-<width>`); exactly one live region (`[aria-live], [role=status], [role=alert]`) holds the words; and the element focused before *Undo* is focused after it, using `F6` and `Enter` on the toast. Unit tests in `test/add-issues-run.test.tsx` and `test/add-book-sheet.test.tsx`: the line is empty before, set after *Undo*, and empty again once the next add is sent. ui-verifier walks both forms at 390 and 1280.
- `test/inbox.test.ts` (named under Verification) already proves the server's half and needs no change.

Specs to run before pushing: `add-again.spec.ts`, `add-books-owned.spec.ts`, `book-search.spec.ts`.

**Test-audit findings:** none on these three files.

**Level:** 3 (`src/components/**` and tests). No schema, route, stored date, read, ranking, service or dependency.

**Risks**

- The undo's answer comes later than the press. The form is looked at when it comes, through the refs, never through the closure.
- `add-book-sheet.test.tsx` and the book specs have other *Undo* steps after a checked add. Those read for this plan don't look at the choice afterwards, except the ones in step 9. One that fails for this reason is updated, not worked round.
- After the first add the same page still asks about a new series, since its list of series is read on load. The answer that comes back settles it.

**Size:** three source files, all screens; the rest are tests. The roadmap item was already cut in two, and the note and the form share the same undo closures, so it isn't split again.

**Judgment calls** (for the PR)

- TASK-426's open question, whether this task should fix the run's page that still shows an issue taken back after you left Add issues: no, since the Context says *Undo* after leaving "does what it does today". It is proposed as an item of its own.
- Lines put back ask for their volume year again, already answered, even when the first add saved *Always use*; the saved rule itself stays. So *Always use* turned on for a different year after *Undo* adds the issue under that year but doesn't change the saved rule; changing a saved rule is 3.9's.
- A run, an *Add to* or a place you changed between the add and *Undo* stays yours; the lines or fields still come back.
- The line that says what came back is heard, not shown.

**Follow-ups found while planning:** one, in *Follow-ups* above; the close-out commit writes it to its place.

## Review log

_Filled by /implement-task. One line per round._

- Plan check (an agent that didn't write it): R1 CHANGES (lines put back would be read under the series rule the first add saved, so a second line's year could change unseen; refreshing the run's page went against the Context, now a follow-up; AC-3 and AC-4 tests that passed on the old code) → R2 PASS, with two small additions taken
- Verify: R1 FAIL (1, the ten-shard balance: a second browser spec with no recorded time) → R2 PASS (7,919 vitest, 20 skipped; lint, types, views, ETL), with the changed browser specs passing
- PR #755 opened. Spec R1 APPROVE (level 3, no `hold`), with one untested case noted: a choice made on *Search* before *Undo*. Its test is added to `test/inbox.test.tsx`. Its close-out note: a new roadmap item carries a **Check:**, which only the owner merges, so the follow-up is queued in the Owner checklist instead
- Audit R1 PASS (all 19 changed unit tests and 9 browser tests fail without the change). Its one suggested test, Add books with another way of adding open at *Undo*, is added to `test/add-book-sheet.test.tsx`
- UI R1 PASS at 390 and 1280 on the development app (By hand, two checked books, Add issues' two halves; no console errors). The note's *Resolve* round was skipped there, since a note can't be deleted in the app: the browser specs prove it. Seen, and left as it is: after *Undo*, Add issues' rows read *Restore — was removed*, which is what they are (TASK-426)
- Close-out check APPROVE (follow-ups, ticks, level 3). Verify R3 PASS on the close-out tree (7,921 vitest, 20 skipped); the browser specs haven't changed since they passed

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 1 (spec, audit, UI)
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (where the books browser tests sit)
