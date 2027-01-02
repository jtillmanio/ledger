---
id: TASK-393
title: 6.86 A button answers to the words on it
status: Done
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
lane: shell
merge: 3
plan_status: checked
planned_at_commit: f647c3ff
---

# TASK-393 — 6.86 A button answers to the words on it

## Goal

Saying the words on a button presses it, and a screen reader landing on a setting's number hears the number.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.86 (M21; screen audit, batch C). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md`, checked on `main` at `ef0dad9f`:
  - SA-09 (§ *Buttons on several comics screens*): `QueueButton.tsx` names *Read next* `Read ${title} next`. `IssueRecord.tsx` shows *✓ read · Dec 2026* on a button always named *Mark read in (run), issue 5 of 60*.
  - SA-59 (§ *Settings*; owner: put the number in the name): `Stepper.tsx`'s number button is named `Edit ${noun}`. Its value is said by the `<output>` beside it, so the plan says whether that is then heard twice.
  - L-12 (`docs/05-roadmap.md` § *Later*): *Finished it* is named *Finished (title)* in `ThumbBar.tsx`. (`FinishBook.tsx` shows *Finished*, so its name already holds its word.)
- **The issue's read button** is a toggle (`aria-pressed`) with a fixed name, which is the usual pattern. Proposed: its name starts with what it shows (*Read · Dec 2026, in Hickman FF, issue 5 of 60*; *Mark read in …*) and `aria-pressed` goes, since the name now says the state. **Settle at the plan gate.**
- **Where the test goes:** `test/e2e/routes.spec.ts` › *no same-origin link on any page answers 404* already opens every page once. Running the one axe rule there costs little browser time (D-277: a PR fails for adding more than 1 minute). Several specs already list the rule for their own screen.
- **What the rule can't see:** axe skips a button whose words are only symbols, and judges a page as it stands, so the pressed state and open sheets need their own assertions.
- Specs that find a button by its old name change with it: `test/e2e/issue-detail.spec.ts`, `test/e2e/settings.spec.ts`, `test/e2e/queue.spec.ts` among them.
- TASK-371 (Ready) changes how these files send a write; TASK-391 changes the *In Up next* line in `QueueButton.tsx`. Whichever is built later rebases.
- Rules: `.claude/rules/ui.md`; UX floor `docs/04-design.md` § 10 (an accessible name on every control).
- *Settled in the lanes PR, so don't ask again:* the read button's name starts with what it shows, and `aria-pressed` goes.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 390 and 1280px: axe's `label-content-name-mismatch`
finds nothing on any page the route test visits, but for the next-issue strip's
*1 / 8*, excused by name; *Read next* on a run, the read button on an issue and
*Finished it* each have an accessible name that contains the words shown, before
and after a press; and *45* in Settings is named *45, edit minutes a day*.
- [x] AC-2: Every number in Settings, and each in *Fill the plan*, has a name that starts with the value shown and changes with it: press *+* once and the name holds the new number.
- [x] AC-3: Given the names are put back as they were on `main`, the sweep over every page fails and names the page and the button.
- [x] AC-4: § *Later* L-12 in the roadmap keeps only `scrollable-region-focusable`.
- [x] AC-5: The controls meet the UX floor (`docs/04-design.md` § 10): nothing visible moves or changes its words; axe passes at each width it is run at.

## Out of scope

- The next-issue strip (*1 of 8* for *1 / 8*).
- The *Up next* shelf that scrolls and can't take focus (L-12).
- What any button shows.

## Files likely touched

- `src/components/QueueButton.tsx`, `src/components/IssueRecord.tsx`, `src/components/Stepper.tsx`, `src/components/ThumbBar.tsx`
- `test/e2e/routes.spec.ts`, and the specs that use the old names
- `docs/05-roadmap.md` § *Later* L-12

## Verification

- Automated: `test/e2e/routes.spec.ts` (the sweep), `test/e2e/settings.spec.ts`, `test/e2e/issue-detail.spec.ts`.
- Manual: with Windows Voice Access on, say *click Read next* on a run → expected: the run goes to the top of Up next.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Four design docs describe the old names. `design/STYLE_GUIDE.md` (the *Stepper* bullet), `design/mockups-index.md` (*a stepper's number is typed or held*) and the `settings` frames of `design/mockups.html` (*Edit words a minute* and the like, lines 10766 to 10912) give a setting's number without its value, now *45, edit minutes a day*. `docs/04-design.md` § *The issue sheet* and the mockup's issue sheet (lines 11535 and 11552) give each row an `aria-pressed` toggle, now a button whose name starts with what it shows → docs/OWNER-CHECKLIST.md § Approvals from follow-ups

## Plan

_Planned by the `shell` lane on 2027-01-01 against `main` at `f647c3ff`. Line numbers are from that commit._

**What was measured.** A throwaway copy of the sweep below, over 41 pages at 390 and 1280px, flagged exactly four things: *Read next* and the read issue's button (both widths), *Finished it* (1280, where the header draws it) and the five numbers in Settings (both widths). With the names below put in the page, it flagged nothing. It took about 20 s on `next dev`, so it is inside D-277's minute. The same rule on the open issue sheet and on the open recipe editor flagged only the read button and the recipe's counts.

### The names

| Control | Shows | Name on `main` | New name |
|---|---|---|---|
| `QueueButton.tsx:96` | *Read next* | `Read ${title} next` | `Read next, ${title}` |
| `IssueRecord.tsx:82`, unread | *○ Mark read* | `Mark read in ${run}, issue n of N` | the same |
| … read, with a date | *✓ read · Dec 2026* | the same as unread | `Read · Dec 2026, in ${run}, issue n of N` |
| … read, no date (also the moment after a press, before the refresh brings the date) | *✓ read* | the same as unread | `Read, in ${run}, issue n of N` |
| `Stepper.tsx:160` | *45* | `Edit ${noun}` | `${value}, edit ${noun}` |
| `ThumbBar.tsx:148`, `FinishVerb`, header | *Finished it* | `Finished ${title}` | `Finished it, ${title}` |
| … phone bar | *✓ finished* | `Finished ${title}` | the same (it holds its word, and matches `FinishBook.tsx`) |

The words, then a comma, then which one: the form of *Mark S2 watched, Andor* and *Start S1, Lost* (`src/lib/watch-mark.ts`). *+ Up next* (`Add ${title} to Up next`) and the link *In Up next · #1* already pass and stay.

**Is a setting's number heard twice?** In two cases, yes. Someone reading line by line hears it in the button's name and once more from the `<output className="sr-only">`. Someone who types a number and presses Enter can hear it twice too: focus goes back to the button, now named with the new number, as the `<output>` changes. Moving by Tab, or pressing − or +, says it once. The `<output>` stays: it is the live region that says the new number when − or + is pressed, because focus stays on that button and a changed name elsewhere isn't announced. A number said twice costs less than a step not said.

### Steps

1. **Tests first** (steps 3 to 7), run and seen to fail for the old names. Then the source.
2. **The source**, four files:
   - `QueueButton.tsx`: the one `aria-label`.
   - `IssueRecord.tsx`: take `aria-pressed` off. The name is `` `${p.completed ? (p.read_when ? `Read · ${p.read_when},` : "Read,") : "Mark read"} in ${p.run_title}, issue ${p.sequence} of ${p.run_total}` `` (the unread form has no comma before *in*). What the button shows doesn't change. The comment at the top says "Each row's toggle (`aria-pressed`, named with its run and position)": say instead that its name starts with what it shows, which is how its state is said, then its run and position.
   - `Stepper.tsx`: the one `aria-label`. Two comments say the number is "a button named for its row" (line 14, and line 164 above the `<output>`): they now say it is named with its value and its row, and that the `<output>` is what says a step made with − or +. The input's name and *Decrease* / *Increase* stay.
   - `ThumbBar.tsx`, `FinishVerb`: `` where === "header" ? `Finished it, ${book.title}` : `Finished ${book.title}` ``.
3. **The sweep**, a new test in `test/e2e/routes.spec.ts` after *no same-origin link on any page answers 404*, tag `ONCE`, `test.setTimeout(120_000)`, named "a button's name holds the words on it, on every page at 390 and 1280px (6.86)":
   - Its own list of pages, which holds all of the 404 test's. That test isn't changed.
     - Comics: `/comics`, `/comics/runs`, `/comics/status` and its `?tab=next`, `?tab=done`; `/comics/${E2E_RUN_ID}` and its `/add`, `/issue/e2e-comic-1` (read), `/issue/e2e-comic-5` (unread).
     - Books: `/books`; `/books/` `list`, `list?status=to_read&level=someday`, `add`, `collection`, `plan`, `releases`, `series`, `shelves`, `started`, `status`, `status?tab=next`, `status?tab=done`, `top`, `universes`; `/book/${E2E_UNLISTED_ID}`.
     - Watch: `/watch`; `/watch/` `add`, `franchises`, `list`, `shelves`, `status`, `status?tab=next`, `status?tab=done`.
     - The rest: `/inbox`, `/login`, `/music`, `/music/add`, `/parked`, `/progress`, `/settings`, `/settings/calibre`.
   - Before the loop, put a book in hand, or nothing draws *Finished it*: `INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, 'e2e-book-1', 'reading')` through `testSql()` (`../db`; `E2E_USER` from `../../scripts/lib/e2e.mjs`). Delete that row in a `finally`, then `sql.end()`.
   - For each page: `goto` once at 390×844, then `await expect(page.locator('[aria-busy="true"]'), path).toHaveCount(0)`. Without that wait axe judges the loading skeleton. Run the rule, `setViewportSize` 1280×844, run it again, go back to 390. CSS alone chooses the bar or the header, so no reload is needed.
   - The rule: `(await axeBuilder(page)).withRules(["label-content-name-mismatch"]).exclude('a.nextis[aria-label^="Next: "]').analyze()` (`axeBuilder` is exported by `./helpers`). The excluded link is the next-issue strip, *Next · 4 / 12* named *Next: 4 of 12, …*; a comment says so. `exclude` takes a selector that matches nothing.
   - Push `` `${path} at ${width}: ${node.html}` `` for each node of each violation, and end with `expect(bad).toEqual([])`, so one run lists every page and button (AC-3).
   - So that the sweep can't pass with nothing to judge, expect these to be there, **found by the words shown, never by name** (one found by name would fail first with an old name back, and hide the list AC-3 wants): on `/comics/${E2E_RUN_ID}` `page.locator(".queue-verbs button", { hasText: "Read next" })` visible; on `/issue/e2e-comic-1` `.irec-toggle` holding *✓ read*; on `/settings` five `.stepper button.val`; on `/books` at 1280 `page.locator(".headverbs button", { hasText: "Finished it" })` visible.
4. **Before and after a press**, each asserting the exact name and the exact words shown:
   - *Read next*, `test/e2e/queue.spec.ts`. In "+ Up next appends, Read next goes to the top…" (line 376) the button is found as `Read next, ${title}` and shows *Read next*; after the press the link is *In Up next · #1* by name and by text. That test's tag becomes `{ tag: ["@at-w390-light", "@at-w1280-light"] }`, since AC-1 asks for both widths (if its later lines on the list or the dashboard don't hold at 1280, leave it `ONCE` and give the press a small test of its own with that tag). The loop at line 515 takes the new name.
   - The issue button, `test/e2e/issue-detail.spec.ts`. `toggleFor` finds the row, not the name, since the name now changes: `record(page).filter({ has: page.locator(".irec-run", { hasText: run }) }).getByRole("button")`; its `n` and `of` arguments go. In the test at line 144: Byrne's button is *Mark read in (Byrne), issue 2 of 2* and shows *○ Mark read*; after the press it shows `/^✓ read · \w{3} \d{4}$/` and is named `` `Read · ${that date}, in ${BYRNE.title}, issue 2 of 2` ``, the date taken from what it shows; after Undo it is as it was. The third row, read from the start, is *Read · Mar 2025, in (Days), issue 1 of 1*. The other `aria-pressed` checks on these buttons (the LONG row in that test and the next, and the loop at line 290) become the name or the words shown, and one check says no `.irec-toggle` has `aria-pressed`. The two on `chk` (194, 198) are the run page's own tick: leave them.
   - *Finished it*, `test/e2e/books-dashboard.spec.ts`. Add beside `wide`: `` const finishName = (page: Page, title: string) => wide(page) ? `Finished it, ${title}` : `Finished ${title}` ``. Use it in "6.106 AC-1: Finished it hands focus…" (line 1896, which already runs at 390 and 1280): the button shows *✓ finished* or *Finished it* by width and has that exact name, before the press and again after Undo; between the two, *Start (title)* has focus and its name is what it shows. Use it too at lines 1519 and 1520, which also run from 1024px. Line 1520 says a name is absent, so it would pass for any wrong name: make its pattern `` new RegExp(`Finished (it, )?(${NOV}|${EAR})`) ``. The other uses run at 390 only and keep their names.
5. **Settings**, `test/e2e/settings.spec.ts`: `edit` (line 61) finds the button by `^\d+, edit (row)$`, the row lower-cased and escaped; its callers don't change. New test, `ONCE`, "a setting's number is named with its value, and the name follows a step (6.86)": `reset()`, open; *45, edit minutes a day* exactly; then for each of *Minutes a day*, *Words a minute*, *Words per page*, `WEEKS` and `YEARS`, the number's button is named `` `${output}, edit ${row}` ``, one *+* changes the `<output>`, and the name holds the new number. Press each *+* by keyboard (focus it, then Enter): the *Undo* notice can cover the last row's at 390px (SA-98), and a covered click fails. Five settings save on three separate timers, so before `reset()` again poll one query of `reading_settings` until `minutes_per_day`, `words_per_minute`, `words_per_page`, `plan_opens_weeks` and `suggest_author_years` all hold the numbers shown; a later save would otherwise put the row back for the next test.
6. **The open sheets.** The sweep sees pages as they load, so add `"label-content-name-mismatch"` to `AXE` in `issue-detail.spec.ts` (the sheet and the page at 360, 834 and 1280px, light and dark), and pass `[...AXE, "label-content-name-mismatch"]` in the one axe run of `plan-sheet.spec.ts` "5.60 AC-1 (browser)…" made with the recipe editor open. There also expect *3, edit short*, after its two presses of *Increase short*.
7. **The vitest files**:
   - `test/stepper.test.tsx`: `numberBtn` (line 48) becomes `button.val`, and a new test reads the name before and after one *+*, and after a typed number.
   - `test/settings.test.tsx:318`: *45, edit minutes a day*.
   - `test/plan-recipe-screen.test.tsx`: the recipe `saved` (line 315) holds one Long and two Short, so line 410 is *2, edit short*. A new test on the same recipe finds *2, edit short*, presses *Increase short* once and finds *3, edit short* (AC-2's *Fill the plan*).
   - `test/thumb-bar.test.tsx`: the header's name at lines 118 and 170 is *Finished it, The Fifth Season*; the bar's (168) stays.
   - `test/issue-detail.test.tsx:161`: the three names by the table, none with `aria-pressed`, and the test's title says so; the no-date case (line 181) also checks *Read, in Run, issue 1 of 1*.
   - `test/failure-lines.test.tsx`, *a comics write*: the test-audit finding below.
8. **The docs.** Write the bullet under `## Follow-ups` into `docs/OWNER-CHECKLIST.md` § *Approvals from follow-ups*, as the last unticked entry there, in the form of the others (*from TASK-393, 6.86, PR #n*). The roadmap: § *Later* L-12 becomes **One dashboard axe finding outside the specs' rule list**: `scrollable-region-focusable` on the *Up next* shelf, still with its date and source, and the open question of whether to add that rule to the dashboard spec's list and fix it there or give the shelf another keyboard route. The words on `label-content-name-mismatch` go. 6.86 is ticked at close-out, as usual.
9. **Breaks for AC-3**, one at a time, each put back: the old name in `QueueButton`, `IssueRecord`, `Stepper` and `FinishVerb`'s header. Each time the sweep fails and its message has the page and the button. Copy the four messages into the PR.
10. `/verify`, and the specs this changes: `routes`, `queue`, `issue-detail`, `settings`, `books-dashboard`, `plan-sheet`. CI runs the rest.

### Files

- `src/components/QueueButton.tsx`, `IssueRecord.tsx`, `Stepper.tsx`, `ThumbBar.tsx`
- `test/e2e/`: `routes.spec.ts` (the sweep), `queue.spec.ts`, `issue-detail.spec.ts`, `settings.spec.ts`, `books-dashboard.spec.ts`, `plan-sheet.spec.ts`
- `test/`: `stepper.test.tsx`, `settings.test.tsx`, `plan-recipe-screen.test.tsx`, `thumb-bar.test.tsx`, `issue-detail.test.tsx`, `failure-lines.test.tsx`
- `docs/05-roadmap.md` (L-12, and the tick); `docs/06-tasklist.md` (its tick); `docs/review/test-audit.md` (one `Fixed:` line); `docs/OWNER-CHECKLIST.md` (the follow-up)

**Size.** Over 8 files, but the code is four names in four files; the rest is tests that use them. Splitting would leave the sweep failing, or excusing a button, until the last part.

**Level 3**, as `merge: 3` allows: `src/components/**`, tests and docs. No schema, stored date, read or ranking changes, and nothing on the *Owner merges* list is touched. `design/STYLE_GUIDE.md` isn't edited here: no row of the levels names it, so it would make the PR the owner's (see Follow-ups).

### Revision 1: the plan rail (after the test audit)

The measurement above ran with no book planned, so the rail drew nothing. With books planned, the rule flags two shapes of rail control on `/books/plan`, which the sweep visits, so the **Check** isn't met: a column block that shows its title and its count (`<span class="qt">` and `<span class="ql">` with nothing between them, so the words read as *Piranesi65k*), and a folded stack (shows *+4 · 12k* or *+3 more · 600k*, named *4 books, 12k words*). The books dashboard's strip draws the same two components. The test audit found it: the rule added to `plan-sheet.spec.ts` fails at 1280px.

- `src/components/PlanRail.tsx`, a block: a space between the two spans. Both are absolutely placed, so nothing moves. The name (`railName`, `docs/04-design.md` § 6) is unchanged and now holds *title 65k*.
- `src/components/PlanRail.tsx`, a stack that draws its label: its name is the label, a comma, then the name it had: *+4 · 12k, 4 books, 12k words*; in hand, *+2 · 84k, 2 books in hand, not planned, 84k words left*. The label is `stackLabel` (`src/lib/plan-rail.ts`), with `short` as drawn. A stack on the strip too narrow to draw a label keeps its name. `stackName` itself doesn't change.
- `test/e2e/routes.spec.ts`: the sweep plans books of its own in the current quarter (one tall block, and several tiny ones that fold into a stack), deletes them in its `finally`, and expects a block's title and a stack's label to be there on `/books/plan`, found by class and words, never by name.
- `test/plan-rail.test.ts`, `test/plan-page.test.tsx`, `test/e2e/plan-rail.spec.ts`, `test/e2e/books-dashboard.spec.ts`: the stack names they pin, and one vitest case that a block's title and count are separate words and a folded stack's name starts with its label.
- Level stays 3; no acceptance criterion changes. **Judgment call:** a stack's name says its count twice, once as shown and once in words. The other way was to excuse stacks in the sweep as the next-issue strip is, which would change the **Check**.
- AC-3 gets two more breaks, each put back: the space removed, and the stack's old name. Each must make the sweep fail and name `/books/plan` and the control; the messages go in the PR.
- From the plan check, also: the comment on `stackName` (`src/lib/plan-rail.ts`, comment only); `Item`'s local `stackLabel` is renamed so the imported function isn't shadowed; the rule joins the page's axe runs in `plan-rail.spec.ts`, whose books have most rail shapes. The sweep's fixture: one book of 250k (a title shows at 390px from about 140k) and four of 3k, its `reading_plan` rows deleted before its books.

### Test strategy

| AC | Proof |
|---|---|
| AC-1 | `routes` sweep (step 3); the presses in `queue`, `issue-detail` and `books-dashboard` (step 4); *45, edit minutes a day* in `settings` (step 5) |
| AC-2 | `settings` new test, all five numbers; `plan-recipe-screen` and `plan-sheet` for *Fill the plan*; `stepper` for the component they share |
| AC-3 | Step 9's four breaks, and test-auditor's run on the old source |
| AC-4 | Read the L-12 entry: `label-content-name-mismatch` isn't in it, `scrollable-region-focusable` is |
| AC-5 | What each button shows is asserted unchanged in `issue-detail` (the words of its three buttons), `thumb-bar` and `queue`; the axe runs already in the changed specs pass at their widths; ui-verifier's screenshots against `main` |

**Test-audit findings.** `E3-issue-fail-rollback` (P2, open, `docs/review/test-audit.md:330`) is on `IssueRecord.tsx` and no other task lists it, so this task closes it. In `test/failure-lines.test.tsx`, beside "a mark: %s" and over the same failures: render `IssueRecord` with one unread placement (`heading="h2"`, a label, `placements`), press *Mark read*, and expect *That didn't save*, *Retry*, and the button back to *○ Mark read* by its words and its name. `placements` must be one constant array, not one made at each render, or the component takes it for fresh data. Seen to fail with `if (!saved) put(p);` deleted. Then the `Fixed:` line. `E3-queue-add-undo`, on `QueueButton.tsx`, is fixed already; `Stepper.tsx` and `ThumbBar.tsx` have none open.

### Judgment calls, for the PR

- The phone bar's *✓ finished* keeps its name, so the same verb has two names, one for each thing it shows.
- The `<output>` beside a setting's number stays, so the number can be heard twice when you read line by line or after typing one; the reason is above.
- Without `aria-pressed`, a read issue's button takes the ordinary hover of any grey button (`globals.css:2512` left pressed ones out). Nothing changes at rest, and hover is what an unread one already has.
- The sweep leaves out pages for one series, author, shelf, universe, franchise or title, which have no row in the shared seed. Several watch specs already run this rule on theirs.

**Other tasks.** TASK-371 is Done, so its note above no longer matters. TASK-391 changes the *In Up next* line in `QueueButton.tsx`; whichever is built later rebases.

## Review log

_Filled by /implement-task. One line per round._

- Plan check R1 CHANGES (8 points: 2 must fix, 6 minor; all settled) → R2 PASS.
- Spec R1 APPROVE | Audit R1 CHANGES (the plan rail's names fail the rule on `/books/plan`; CI red on `plan-sheet.spec.ts` at 1280px) → Revision 1. Revision check CHANGES (1 must fix: AC-3 breaks for the two new fixes; minors) → all added.
- Plan freshness: only the task file changed since `f647c3ff`.
- One file past the plan's list: `test/settings-leave.test.tsx` finds a setting's number by its old name, so it changes with it (the Context's rule for specs).
- Browser specs R1 FAIL(1, `issue-detail.spec.ts:174`, the test's own reading of the date) → fixed, 10 passed. Verify R1 FAIL(3, `settings-leave.test.tsx`) → fixed → R2 PASS.
- Revision 1 built: both new breaks (the space removed, the stack's old name) failed the sweep on `/books/plan` at 390 and 1280px, and were put back. Browser specs (`routes`, `plan-rail`, `plan-sheet`, `books-dashboard`) 147 passed, 1 skipped; `plan-sheet` 5.60 at 1280px passed. Verify R3 PASS (7979).
- Audit R2 PASS. Spec R2 CHANGES (the strip stack's pinned name in `books-dashboard.spec.ts` held only until 6 January) → fixed in `cff820ea`, seen to hold with and without drawn words → a short re-check of that one change: APPROVE.
- UI R1 NOT RUN (the dev server hit its time limit before the walk) → R2 PASS at 390 and 1280px, read-only, no console errors. The development data had no dated read, no stack on the strip and no stack in hand; the specs cover those.
- CI R1 FAIL(1, `sheet-load.spec.ts` *Finish this series in planning*, e2e full 2/10): not this task's change, `main` failed the same way (run 53167473006). The test measured *Retry* 2 ms after a resize, while the sheet was drawn anew; 3 of 10 local runs failed so. Fixed past the plan's file list, in the test alone (it now reads the height until the button is back, same minimum): 20 of 20, and the whole spec 28 passed.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 2, and one re-check of a single test fix
- First-pass AC FAILs: 1 (AC-1: the plan rail)
- Plan revisions after approval: 1
