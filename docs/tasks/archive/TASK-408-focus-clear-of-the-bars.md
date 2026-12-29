---
id: TASK-408
title: 6.96 Keyboard focus is never behind a bar
status: Done
depends_on: []
size: S
model: sonnet
autonomy: unattended
ui: true
lane: pilot
merge: 3
plan_status: checked
planned_at_commit: 28d71493
---

# TASK-408 — 6.96 Keyboard focus is never behind a bar

## Goal

Moving through any screen with the keyboard, you can always see the control you are on.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.96 (M21; screen audit, batch N). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md`, checked on `main` at `ef0dad9f` (nothing in `globals.css` sets a vertical `scroll-padding` for the page):
  - SA-40, § *Every watch screen*: behind the bottom bar; on a run's page at every width, since that bar stays (D-25).
  - SA-55, § *Every screen*: behind the phone's 108px header, going backwards.
- **The change is CSS:** `scroll-padding-top` and `scroll-padding-bottom` on the scrolling root, from `--bar-h` and `--actionbar-h`, which already follow the width and the bar shown, plus the phone's safe area and room for the focus ring.
- `--actionbar-h` is 0 on a desktop dashboard on purpose. `.byhand .field-err` has a `scroll-margin-bottom` of its own (5.19): check the two don't add up to a jump.
- A sheet scrolls inside itself and has its own foot: out of scope unless the plan finds the same fault there cheaply.
- Pattern to follow: `scroll-padding-inline` on `.shelf`, in the same file.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 390, 768 and 1280px, on `/watch`, `/watch/list`,
`/progress`, `/settings` and a run's page: tabbing from the first control to
the last and back with Shift+Tab, no focused control is covered, wholly or in
part, by the header, the rail or the bottom bar.
- [x] AC-2: The test tabs through each page named in the Check in both directions and compares each focused control's box with the bars'; it fails on `main`.
- [x] AC-3: Opening a page at a `#` address still puts its target in view below the header.
- [x] AC-4: Tapping or clicking a control that is in view scrolls nothing.
- [x] AC-5: At 360px with the bar shown, the UX floor's focus rule (`docs/04-design.md` § 10) holds: the whole focus ring shows.

## Out of scope

- Where focus goes after a save (roadmap 6.106).
- The bars' heights or what is on them.

## Files likely touched

- `src/app/globals.css`
- `test/e2e/shell.spec.ts` or `test/e2e/thumb-bar.spec.ts`

## Verification

- Automated: the two-way Tab walk, at the widths in the Check.
- Manual: on `/watch` in a narrow window, press Tab down the page → expected: each focused button is above the bar.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- A detail sheet has the same fault inside itself: at 390px, Shift+Tab up a 14-season show's sheet puts its status buttons and rating under the sheet's own sticky top (`.rsheet-top`), by up to 44px. The cure is this task's: padding on the sheet, dropped while focus is in the sticky part. Written there as a question for its plan → docs/tasks/TASK-436-sheet-inside-laptop-window.md § Context
- Traps for the next screen task: the root's padding covers only the page's own scroll; `scrollIntoView` now stops short of the bars; a new spec with no recorded time can unbalance the shard plan → docs/tasks/TASK-438-short-window-icon-rail.md § Context
- At 390px the UI walk found part of a *Created by* link on `/watch/list` under the line below it → not tracked: seen once and unconfirmed, and nothing here moves a row at rest
- `book-detail.spec.ts:279` fails on this PC with a 0.0001 layout shift → not tracked: the same with the old CSS, and CI passes it
- No test reads the `.names-head` margin → not tracked: one value, the same change as `.iss`, which is tested

## Plan

Lane plan (`docs/AUTO-MERGE.md`), written against `28d71493`. The CSS below was tried in Chromium by injecting it
into the running app: the two-way Tab walk went from covered controls on all five pages to none at 360, 390, 768 and
1280px. The two `.season-foot` rules came later, from the check, and are the one part not tried. An agent that didn't
write the plan checked it; its six findings are settled in the text below.

**What planning found (don't rediscover it)**

1. *The variable is on the wrong element.* The page scrolls on `html`, but `--actionbar-h` is set on `body`
   (`body:has(…)`, `globals.css:574`, `:581`, `:587`, and inline by `ChoiceBar.tsx:67`, `:68`, `:75`). On `html` it is
   always `0px`, so `scroll-padding-bottom:var(--actionbar-h)` alone does nothing. It has to move to `:root`. The
   toast region goes on reading it by inheritance.
2. *`--bar-h` is not "what covers the top".* At 768px and up `.bar` is gone, yet `--bar-h` is 64px, then 80px; only a
   dashboard's `.pagehead` sticks there, and only from 1024px. So the padding needs a token of its own.
3. *Padding makes a sticky bar jump.* `.bar`, `.pagehead` and `.add-bar` are `position:sticky`, so a control inside
   one sits in the padding, and the browser scrolls to bring it out. Tried: with the page scrolled to 300px, focusing
   the phone's medium button moved it to 0, and so did opening the *Switch medium* sheet. Dropping the
   padding while focus is inside the bar cures it (tried: 300 stays 300).
4. *Own margins add to the padding.* `#p-12` landed at 238px instead of 124px on the phone, and By hand's error
   kept 74px more room under it than it needs.
5. *One more bar sticks to the window's foot:* `.season-foot` (`globals.css:3605`), *Mark season N watched* on a
   season's full page. It isn't an `.actionbar`, so it needs its own rule: 12 + 44 + 12 = 68px. In a sheet it sticks to
   the sheet, which `html`'s padding doesn't touch.

**Steps**

1. **Test first:** write `test/e2e/focus-bars.spec.ts` (below), run it, and see it fail on the unchanged CSS: the
   five page walks, the 360px, offline and season walks (each naming controls behind a bar), and the AC-3 test (`#ready`
   is at 0). The two AC-4 tests and the By hand one pass there. The `book-search` assertion (step 3) fails too.
2. **`src/app/globals.css`, the bar's height on `:root`.** Change the selectors at lines 574, 581 and 587 from
   `body:has(…)` to `:root:has(…)`, values and media queries unchanged. Leave `body:has(.actionbar.thumb.dash)
   .toast-region` (line 1131) as it is. The comment above `.actionbar` says the variable is for the toast and the
   page's `scroll-padding`, and that it is on `:root` because the page scrolls there.
3. **`src/components/ChoiceBar.tsx`:** the three `document.body.style` calls become `document.documentElement.style`.
4. **`src/app/globals.css`, the padding.** After `:root{--actionbar-h:0px}` and the rules of step 2 (so the block
   reads in one place), add, with a short comment giving findings 2 and 3:

   ```css
   :root{--topbar-h:0px;scroll-padding-top:calc(var(--topbar-h) + 6px);
     scroll-padding-bottom:calc(var(--actionbar-h) + 6px + env(safe-area-inset-bottom,0px))}
   @media (max-width:767.98px){
     :root{--topbar-h:var(--bar-h)}
     :root:has(.sync-strip:not(:empty)){--topbar-h:calc(var(--bar-h) + 28px)}
   }
   @media (min-width:1024px){
     :root:has(.pagehead){--topbar-h:var(--bar-h)}
     :root:has(.pagehead:focus-within){scroll-padding-top:0}
   }
   :root:has(.bar:focus-within){scroll-padding-top:0}
   :root:has(.actionbar:focus-within){scroll-padding-bottom:0}
   :root:has(.title-page .season-foot){scroll-padding-bottom:calc(68px + 6px + env(safe-area-inset-bottom,0px))}
   :root:has(.title-page .season-foot:focus-within){scroll-padding-bottom:0}
   ```

   6px is the ring (2px, 2px away) plus the bar's 1px border and 1px to spare. The `.pagehead:focus-within` rule stays
   inside the 1024px query: below it `.pagehead` doesn't stick and holds the inbox chip, which must keep the padding.
   Extend the *sticky stack* comment (above line 265): whatever is added at the top or bottom of the page joins
   `--topbar-h` or `--actionbar-h`, and its `:focus-within` rule.
5. **`src/app/globals.css`, margins that now add up:**
   - `.iss` (line 720): `scroll-margin-top:1rem`. Keep the 768px rule on line 721 as it is (lands at 86px, was 80).
   - `.names-head` (line 2384): `scroll-margin-top:1rem`.
   - `.byhand .field-err` (line 2198): the selector becomes `.sheet .byhand .field-err`, value unchanged. In a sheet
     the sheet scrolls and `html`'s padding doesn't apply; on the page the padding alone clears the bar. Say so in
     its comment.
   - Leave `.copies[data-list]` (scrolled to with `block:"center"`) and `.rsheet [data-sheet-heading]` (in a sheet).
6. Run the new spec until green, then the checks under *Verification of this plan*.

**Files**

| File | Why |
|---|---|
| `src/app/globals.css` | Steps 2, 4, 5 |
| `src/components/ChoiceBar.tsx` | Step 3. *Not in "Files likely touched"*: it writes the same variable, and on `body` the page wouldn't see it |
| `test/e2e/focus-bars.spec.ts` (new) | The walks. Not in `shell.spec.ts` or `thumb-bar.spec.ts`: `shell.spec.ts` holds `@critical` tests, whose files' whole time counts against a 5-minute cap (`test/e2e-guard.test.ts`) |
| `test/e2e/book-search.spec.ts` | One assertion for step 3 |

No screen looks different at rest, so no mockup is redrawn. Level 3 (`src/app`, `src/components`, tests). No schema,
stored date, dependency or script.

**Test strategy.** `test/e2e/focus-bars.spec.ts` starts with `// @area: shared`. Every test is tagged
`{ tag: "@at-w390-light" }` and sets its own viewport, so each runs once.

*Fixtures*, under ids no other spec uses, made in `beforeAll` and removed in `beforeAll` and `afterAll` (delete
`issue_progress`, `run_issues`, `issues`, `runs`, `titles`, in that order), through `testSql()` from `test/db.ts`:
- 16 films with `film()` from `test/watch-fixtures.ts`, ids `movie-984080` to `movie-984095`, each with a year, `added`
  and `genres: ["Drama"]`, and one show of 3 seasons with `show()`, id `tv-984099`, for the season page.
- 15 runs of the same 30 issues, issue 1 read in each with `markRead(sql, E2E_USER, runId, issueId)`: the first is the
  run page walked, all of them fill `/progress`.
- 14 more runs of one issue each, nothing read, so `/comics/status?tab=next` has a long *ready* list.

*The walk*, `walk(page, key)`: press `key` up to 400 times. After each press read `document.activeElement`: skip `body`
and `NEXTJS-PORTAL` until a control has been seen, stop when one comes round again or focus leaves the page. For each
control outside the bars, record a failure (tag, class, text, box, bar) when its box grown by 4px (the ring)
- overlaps, across and down, a visible `.bar`, `.pagehead`, `.rail`, `.side`, `.actionbar`, `.season-foot` or `.sync-strip` whose
  computed `position` is `sticky` or `fixed` (below 1024px `.pagehead` is `static` and only sits next to the chips), or
- goes past the top or bottom of the window.

Read everything in one `evaluate` after each `keyboard.press`: about 17 ms a control, measured. Every walk also
asserts that it saw more than 20 controls (on the season page, which has few, that it saw every
status button) and that `scrollHeight > innerHeight`, so it
can't pass on an empty or short page. Go down with Tab from a fresh page, then up with Shift+Tab. Wait with `hydrated`
(`helpers.ts`), not `networkidle`. `test.setTimeout(90_000)`.

*Time.* CI's `e2e-budget` job fails a PR that adds more than 60 s of browser time (`scripts/lib/e2e-budget.mjs`), and
only the owner's label lifts it. The new file must total **under 45 s** in Playwright's list output (planning's probe,
about the same work and one more width, took 57 s against `next dev`). Over it: fewer issues on the walked run and
fewer films first, as long as each page still scrolls, the run page to 500 and far enough for `#p-12` to reach the
top; then the offline walk with Shift+Tab only.
Never drop a page, width or direction that AC-1 names.

| AC | Test (in `focus-bars.spec.ts` unless named) |
|---|---|
| AC-1, AC-2 | One test per page, `/watch`, `/watch/list`, `/progress`, `/settings`, `/comics/<run>`: `"<page>: Tab to the last control and Shift+Tab back, none is behind a bar (AC-1, AC-2)"`, each at 390 × 700, 768 × 700 and 1280 × 600. The windows are short so that every page scrolls: at 1280 × 800 `/settings` and `/watch` don't. All five fail on `main` at 390 |
| AC-3 | `"a # address puts its target below the header, and not far below (AC-3)"`: load `/comics/<run>#p-12` at the three sizes; `#p-12`'s top is at or below the foot of what covers the top (108px at 390, 0 above) and less than 40px under it at 390, less than 100px at 768 and 1280. Then at 390 open `/comics/status?tab=next`, set `location.hash = "#ready"` and assert that `#ready` (no margin of its own) starts between 108 and 148px: it is at 0 on `main` |
| AC-4 | `"a tap on a control in view scrolls nothing (AC-4)"`: on the run page at the three sizes, scrolled to 500, stop clicks in a capturing `document` listener (`preventDefault` and `stopImmediatePropagation`, so nothing is written), then `page.mouse.click` the first and the last `main` control that lies wholly between the bars and is what `elementFromPoint` gives at its centre; `scrollY` stays. `"a control in a bar scrolls nothing either (AC-4)"`: `/watch/list` scrolled to 300: at 390 click the medium button, `scrollY` is 300 with the sheet open and after Esc; at 1280 `focus()` on `.headverbs .btn` leaves 300; on `/books/add` at 1280 × 500 in *By hand*, `focus()` on the first `.byhand .add-bar .btn` leaves `scrollY` as it was. Both pass on `main`. The second guards step 4's `:focus-within` rules: take those rules out once and see it fail. The first doesn't depend on them (a mouse click never scrolled in Chromium, with or without) |
| AC-5 | `"at 360px the whole focus ring shows (AC-5)"`: the walk at 360 × 780 on `/watch/list` and the run page, plus the stylesheet's `:root` rule holding `env(safe-area-inset-bottom` in `scroll-padding-bottom` (a test browser has no inset; pattern: `thumb-bar.spec.ts`, *respect the safe area in the stylesheet itself*) |
| Offline strip | `"offline, the strip under the header hides no focused control"`: `/watch/list` at 390 × 700, `context.setOffline(true)` after the load, wait for the strip's *offline*, walk both ways, `setOffline(false)` in `finally` |
| Step 5 | `"By hand's error clears the bar without a jump"`: `/books/add` at 390 × 600, *By hand*, submit the empty form (`requestSubmit()` on the form around `.byhand .add-bar`): the first `.field-err` ends 0 to 30px above the bar's top. It is 16px on `main`, about 90px with the padding but without step 5, and about 5px with both. Not at 390 × 500: there the Title field starts inside the padding, focus centres it, and the gap is 113px either way |
| Goal: any screen | `"a season's page: no control is behind its own button (Goal)"`: `/watch/title/tv-984099/season/1` at 390 × 500, both ways. Planning read this page's code but didn't walk it: if it passes on `main` at 390 × 500, try other heights until a control lands behind the button, and if none does, keep the CSS rule and say in the PR that this test guards it but doesn't prove it |
| Step 3 | `book-search.spec.ts`, *the choice bar and an opened series meet the UX floor*: once the bar is visible, poll until `html`'s computed `--actionbar-h` is the bar's `offsetHeight` in px. (Not `scroll-padding-bottom` against the height: the CSS's 68 + 6px passes that at most widths without step 3) |

*Test-audit findings:* none. `docs/review/test-audit.md` lists nothing on `ChoiceBar.tsx`, and its one on `globals.css`
(U8-emeter-colour) is the progress meter's fill, which this doesn't change.

**Verification of this plan**

- Before `verify.full`, with `node scripts/test-files.mjs`: `focus-bars`, `thumb-bar`, `shell`, `tab-row`,
  `book-search`, `paste-books`, `calibre-page`, `spine`, `status`, `watch-list`, `reorder-drag`, `series`,
  `book-detail`, `issue-detail`, `watch-detail`, `top-books` and `books-dashboard` (`.spec.ts`, in
  `test/e2e/`): they scroll, focus, or measure the bars. CI runs the rest.
- **Tell the test-auditor to restore `src/app/globals.css` and `src/components/ChoiceBar.tsx`** to their pre-task
  versions. `.css` isn't in `testAudit.implementationExtensions`, so it would leave the stylesheet in place and find
  the tests non-discriminating. The two AC-4 tests and the By hand one pass on `main` by design. The proof for the
  second AC-4 test is taking out the `:focus-within` rules, and for By hand taking out step 5's `.field-err` change;
  the first AC-4 test only guards the criterion.
- Manual, for ui-verifier: the task's step on `/watch`, and at 390px scroll `/watch/list` halfway and open and close
  *Switch medium*: the page behind hasn't moved.

**Risks / open questions**

- `:has(…:focus-within)` on `:root` depends on the browser restyling before it scrolls to the focused control. Chromium
  does (tried); the suite has no other browser.
- A `scrollIntoView` or an anchor elsewhere now stops short of the bars. That is intended, and mends `/parked#parked-watch`
  and `/comics/status#ready`, which open under the phone's header today.
- No open question for the owner.

**Size check:** 4 files, one layer. No split.

## Review log

_Filled by /implement-task. One line per round._

- Build: `focus-bars.spec.ts` against the unchanged CSS: the five page walks, 360px, offline, season and AC-3 fail
  (controls behind `.bar` and `.actionbar`, the season's status buttons behind `.season-foot`); the two AC-4 tests and
  By hand's pass, as planned. With the CSS and `ChoiceBar.tsx`: 13 of 13 pass.
- Trimmed for CI's 60 s growth limit, as the plan allows: 12 films, 12 runs of 24 issues, the offline walk Shift+Tab
  only. Local `next dev` times vary (68–76 s for the file) and stay over the plan's 45 s; CI's `e2e-budget` judges.
- `open()` in the spec waits for a `:visible` control: the first `main` control can be a hidden one, which timed out.
- Verify R1 FAIL (`e2e-shards.test.ts`: the new spec, unrecorded, unbalanced the plan) → 50 s entry in
  `shard-times.json` (plan revision) → R2 PASS (`plan-filters.test.ts` once over 5 s under load, passed alone).
  Touched specs pass; `book-detail.spec.ts:279` fails on this PC with the old CSS too.
- Spec R1 APPROVE | Audit R1 PASS (season-foot's `:focus-within` rule then got its own assertion, and one assertion a
  2px tolerance after a one-pixel flake) | UI R1 PASS (390, 768, 1280px; nothing written)
- CI R1 FAIL (`paste-books.spec.ts:172`, `:223`, w1024-light): `scrollIntoView({block:"center"})` now centres above the
  bar, which left the last row half under it; the test's helper centres in the window (plan revision) → Verify R3 PASS

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 3 (`shard-times.json`, the `paste-books` helper, the season-foot assertion)
