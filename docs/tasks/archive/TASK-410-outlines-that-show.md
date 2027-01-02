---
id: TASK-410
title: 6.98 Secondary buttons and the status badge have an outline you can see
status: Done
depends_on: []
size: S
model: sonnet
autonomy: attended
ui: true
lane: shell
merge: 3
plan_status: checked
planned_at_commit: cd5f0234
---

# TASK-410 — 6.98 Secondary buttons and the status badge have an outline you can see

## Goal

A control looks like one, in light and in dark, on every dashboard and list.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.98 (M21; screen audit, batch P). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md` § *Every watch screen* and *List*, checked on `main` at `ef0dad9f`; the owner chose D-71's rule for both:
  - SA-41: `.actionbar.thumb .btn.sec`, `.actionbar.thumb .iconbtn`, `.headverbs .btn.sec`, `.headverbs .iconbtn` and `.shelf .start` set `border-color:var(--rule-2)`. Use `--faint-deco`, or drop the line where the base rule already gives it.
  - SA-43: `.status-toggle` has `border:0`. Give it the same outline, books and Watch together.
- **All of it is `globals.css`, and all of it is shared**: every dashboard, a run's page, the Library and Watch's lists change. Look at each.
- `design/STYLE_GUIDE.md` draws the bar with `--rule-2`. It is a protected file: leave it, and list the difference in the PR's Follow-ups for the design tool. D-71 is the later decision.
- The outline is drawn inside the badge's present size, so no row grows.
- `.status-toggle[aria-expanded="true"]` marks an open badge with a `--rule-2` outline: open and closed must still differ.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11), light and dark: every secondary and icon button in the
bottom bar, in a dashboard's header and on *Up next*'s posters, and the status
badge that opens a control on books' and Watch's rows, has an outline of at
least 3:1 against what is behind it; a badge that opens nothing has none; axe
passes.
- [x] AC-2: The test reads each control's computed outline and background in both themes and works out the contrast; it fails on `main`.
- [x] AC-3: A row's height in the Library and on `/watch/list` is the same before and after, at 390px.
- [x] AC-4: An open badge, a closed one and a focused one can be told apart in both themes.
- [x] AC-5: The UX floor's contrast rule for controls (`docs/04-design.md` § 10) holds; screenshots at each `ui.viewports` width, light and dark.

## Out of scope

- Any colour token's value.
- `design/STYLE_GUIDE.md` (protected).
- Primary buttons, chips and the filled cards' borders.

## Files likely touched

- `src/app/globals.css`
- `test/control-states.test.ts`

## Verification

- Automated: `test/control-states.test.ts`, `npm run test:tokens`, a contrast check in `test/e2e/thumb-bar.spec.ts`.
- Manual: open `/watch/list` in dark → expected: *to watch* looks like a button.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- More controls still have a `--rule-2` outline, against D-71: *Reorder*, *All N* and ‹ › in a slot's heading (`.slot-head .btn`), and the genre row's arrows (`.genre-arrow span`). No Check names them. An open question for that task's plan: fix them there or leave them → docs/tasks/TASK-412-shared-small-faults.md § Context
- `design/STYLE_GUIDE.md` still draws the bar's *+ batch* and a chip with `--rule-2`; D-71 is the later decision → not tracked: a protected file, for the design tool
- On a run's page the *Resume …* button draws its text at the top of its box (seen at 1280px; not from this change) → docs/tasks/TASK-412-shared-small-faults.md § Context
- The test audit doesn't count `.css` as implementation unless told to → not tracked: already tracked in docs/OWNER-CHECKLIST.md § Approvals from follow-ups
- The phone top bar's search and Settings icons have no outline → not tracked: the Check's "dashboard's header" is read as the page header's verbs, as SA-41 lists them (a judgment call in the PR)

## Plan

Lane plan (`docs/AUTO-MERGE.md`), written against `cd5f0234` on Opus, to be built by another session from this text alone.

**What is wrong, read in the code** (`src/app/globals.css`; find each rule by its text, the line numbers are `cd5f0234`'s)

- *Buttons (SA-41):* `.btn.sec` (589) and `.iconbtn` (324) already have a `--faint-deco` border. Five later rules put `--rule-2`
  back (616, 617, 687, 689, 2635). `--rule-2` is under 1.8:1 on every surface, in both themes.
- *Badge (SA-43):* `.status-toggle` (1077) has `border:0`. It is the class of the two badges that open a control, and only those:
  `BookStatus.tsx` and `TitleStatus.tsx`. Every other `.bdg` is a `<span>`.
- *Figures:* `--faint-deco` is at least 3.08:1 in light and 3.51:1 in dark on `--page`, `--surface`, `--raise` and `--overlay`.
  `--ink` against `--faint-deco` is 5.26:1 in light and 3.99:1 in dark.

**Steps**

1. **Tests first** (*Test strategy* below). See each fail on the unchanged CSS for its reason, except those marked *guard*.
2. **`globals.css`, the buttons:** take `border-color:var(--rule-2)` out of `.actionbar.thumb .btn.sec`,
   `.actionbar.thumb .iconbtn`, `.headverbs .btn.sec` and `.shelf .start`, and delete the rule `.headverbs .iconbtn`, which
   holds nothing else. Everything else in those rules stays. The base rules then give the outline.
3. **`globals.css`, the badge:**
   - `.status-toggle`: `border:0` becomes `border:1px solid var(--faint-deco)`, and add
     `padding:calc(.1875rem - 1px) calc(.4375rem - 1px)` (`.bdg`'s padding, less the border). `box-sizing` is `border-box`
     everywhere, so `min-height` already holds the border, and the badge keeps its exact width and height.
   - In `@media (max-width:767px)`, `.title-row .status-toggle,.title-detail .status-toggle` (3422): `padding-inline:.75rem`
     becomes `padding-inline:calc(.75rem - 1px)`.
   - `.status-toggle[aria-expanded="true"]`: `outline:1px solid var(--rule-2)` becomes `border-color:var(--ink)`, as an open
     `.chip.dd` has (1933). The text's colour doesn't change.
   - `.status-toggle:focus-visible` stays: 2px `--brand`, 2px outside, on a closed badge and an open one.
   - The two dark rules with `.bdg.dn` (2575 and 2579): make that selector `.bdg.dn:not(.status-toggle)`, so a grey badge
     with a border has no second hairline inside it. `.tag` and `.stepper` in the same rules stay as they are.
   - **Use a border, not an inset `box-shadow`:** those dark rules beat `.status-toggle`, so a shadow would be lost on grey badges.
   - A short comment on `.status-toggle`: the outline says it is a control (D-71), and is drawn inside its size.
4. **`design/mockups-index.md` § *Not shown, and why*:** a new item 20 after 19: **The status badge's outline (task 6.98).**
   Built, not drawn: a status badge that opens a control has a 1px `--faint-deco` outline inside its size, `--ink` while it
   is open; a badge that opens nothing has no control outline. The mockup draws both as the same `.bdg`. `design/mockups.html` isn't edited:
   its buttons already have `--faint-deco`.
5. Look at each page in *Test strategy*'s table at 390 and 1280px, light and dark, before the PR: all of this is shared.

**Files** (level 3, within `merge: 3`)

| File | Why |
|---|---|
| `src/app/globals.css` | steps 2 and 3 |
| `test/control-states.test.ts` | the rules, read as text |
| `test/e2e/control-outlines.spec.ts`, new (*not in "Files likely touched"*) | the browser test. *Verification* suggests `thumb-bar.spec.ts`; that one runs in every project and has only comics, and this needs comics, books and watch rows, once |
| `design/mockups-index.md` (*not in "Files likely touched"*) | step 4 |

No component, schema, stored date, dependency, service, key or sign-in file.

**Test strategy**

*`test/control-states.test.ts`*, a new describe *control outlines (D-71, task 6.98)*, with the file's `rules`, `compounds` and
`bound`:

| AC | Test |
|---|---|
| AC-1 | *no place gives a secondary or icon button a fainter outline*: of the rules whose last compound matches `.btn.sec`, `.iconbtn` or `.start` and whose earlier compounds match `.actionbar`, `.headverbs` or `.shelf`, none has a `border-color` or a `border`. The base `.btn.sec` `border-color` and `.iconbtn` `border` name `var(--faint-deco)`. Fails on `main` (five rules). This is the only proof for an icon button in a header: no dashboard draws one there today |
| AC-1, AC-4 | *the badge that opens a control has the outline, and no other badge does*: `.status-toggle`'s `border` is `1px solid var(--faint-deco)`; with `[aria-expanded="true"]` its `border-color` is `var(--ink)`; no rule whose last compound matches `.bdg` and not `.status-toggle` sets `border`, `border-color` or `outline`; every rule that ends in `.bdg.dn` and sets a `box-shadow` has `:not(.status-toggle)`. Fails on `main` |

*`test/e2e/control-outlines.spec.ts`*. First line `// @area: shared`, then what it checks. Every test is
`{ tag: "@at-w390-light" }` and sets its own size with `page.setViewportSize` and theme with
`page.emulateMedia({ colorScheme, reducedMotion: "reduce" })`, as `floor` in `error-pages.spec.ts` does (the helpers check one
theme only in a test with an `@at-` tag). **Reduced motion is needed, not decoration:** `.btn` and `.iconbtn` fade their
`border-color` over 100ms, so a colour read just after the theme changes could be the other theme's. `VIEWPORTS` is the six
`ui.viewports` sizes, as `watch-list.spec.ts` has them; `test.setTimeout(120_000)` where a test loops over them.

*Seed* in `beforeAll`, after a clean; the same clean in `afterAll` (`books-dashboard.spec.ts` refuses to start when another spec
leaves a read or a plan). Use `testSql` and `E2E_USER`, as `plan-reread.spec.ts` does:

- Comics: a run `e2e-outline-run` with one issue, and its `run_queue` row with ordinal 1, as `queue.spec.ts` seeds one.
  The bar and the header come from the global `E2E_RUN_ID` run. The clean removes the run, its queue row and its issue.
- Books, ids `e2e-outline-*`, titles with the word *Quilloutline*: one To read (`book_status`), one Reading
  (`status` `reading`, `started_on` today, `started_on_precision` `exact`: the table refuses a date without its precision, and
  today makes it the dashboard's book; `books-dashboard.spec.ts`'s seed has the insert), one Read (`book_status` and `read_events`), and one more Read that is also planned again: a `reading_plan` row,
  `period` `on_deck`, `reread` true. Insert statements: for the other three, `plan-reread.spec.ts`'s `beforeEach` and `readOnDeck`.
- Watch, with `show`, `season` and `film` from `test/watch-fixtures.ts`: `tv-883001`, two seasons, the first watched and the
  second `watching` since three days ago (so there is something to mark and *+ Add* is the second verb); `movie-883002` and
  `movie-883003`, to watch; `movie-883004`, status `watched`; `movie-883005`, status `dropped`.

*The measure*, a function in the spec that takes a `Locator` and runs in `evaluate`. Model it on the closed `parse`, `over`,
`lum`, `ratio` and `behind` in `measureContrast` (`test/e2e/helpers.ts:328`); don't edit `helpers.ts`, which every spec shares.
It returns `{ width, style, edge, ratio }`: the `border-top` width and style, the border colour, and that colour over the
background **of the control's parent and everything above it**, composited over the page, as a contrast ratio. Not the control's
own fill: the Check says *what is behind it*. It throws on a `background-image`, so nothing is passed unmeasured.

*What is measured where.* Each test first asserts the names found, so an empty page can't pass:

| Page | Controls, visible and not `aria-disabled` |
|---|---|
| `/comics` | below 1024px `.actionbar .btn.sec` (*+ batch*), from 1024px `.headverbs .btn.sec` (*+ batch*); `.shelf .start` (*Start*, the first card) |
| `/comics/${E2E_RUN_ID}` | `.actionbar .btn.sec` (*Mark through…*) and `.actionbar .iconbtn` (*Add issues*), at every width |
| `/books` | below 1024px `.actionbar .btn.sec` (*✓ finished*), from 1024px `.headverbs .btn.sec` (*Finished it*); the reading book's `.status-toggle` |
| `/watch` | `.actionbar` or `.headverbs` `.btn.sec` (*+ Add*), as above; `.watch-shelf .start` on both seeded films' cards |
| `/books/list?q=quilloutline` | `.status-toggle` on the four books' rows |
| `/watch/list` | `.status-toggle` in the rows `[data-title-id]` of the show and the first three films |

| AC | Test |
|---|---|
| AC-1, AC-2, AC-5 | One test per page of the table: `goto`, then for each of the six sizes in light and dark: every control has `width` ≥ 1, `style` `solid` and `ratio` ≥ 3; `expectNoHorizontalScroll`; `screenshot()` with the page, width and theme in its name. At 360 and 1280px only, in both themes, also: `contrastFailures` is empty and `expectNoAxeViolations(page, AXE)` passes, with `watch-list.spec.ts`'s `AXE`. Six tests, each failing on `main` at the first control |
| AC-1 | *a badge that opens nothing has no outline*: the *Reread* badge (`.bdg.dn`, not `.status-toggle`) on `/books/list?q=quilloutline&sort=plan`, and *dropped* on `/watch/status?tab=done` after opening `details.stopped`. In light and dark: border width 0, outline style `none`; `box-shadow` is `none` in light, and in dark only the `--rule` hairline, under 3:1 (*Judgment calls*). A guard: it passes on `main` |
| AC-3 | At 390 × 844, on the two lists: read every seeded row's height and its badge's width and height; add a style with `page.addStyleTag` that puts the old box back, each with `!important` (`.status-toggle{border:0;padding:.1875rem .4375rem}` and, for `.title-row .status-toggle`, `padding-inline:.75rem`); read them again and expect the same to within 0.1px. Also the badge's height is 24 in the Library and 44 on `/watch/list`, as on `main`. A guard: nothing grew on `main` either. Prove it by breaking it once: with `border-width:4px` on `.status-toggle` it must fail on both lists, by the badge's width (on `/watch/list` the 44px floor hides a change of height). Say so in the PR for the test-auditor |
| AC-4 | On a To read book's row in the Library and a film's row on `/watch/list`, in light and dark, at 390 × 844, after `hydrated(toggle)`: *closed* has a border of `tokenColour(page, "--faint-deco")` and outline style `none`; *focused* by the keyboard (`toggle.focus()`, then Shift+Tab and Tab) adds a 2px solid outline of `--brand` with a 2px offset; Enter opens it, and with the focus taken off (`blur()`) the border is `--ink`, at least 3:1 against the closed colour, with outline style `none`; *open and focused* has both the `--ink` border and the ring. Load the page again for the second theme, so the badge starts closed. Fails on `main`, at *closed* |

*If axe fails on something `main` also has*, and it isn't one of these controls: use that page's own spec's `AXE` for that page,
and list the fault as a follow-up. Don't fix it here.

*Time:* a PR that adds more than 60 seconds to the browser suite is refused (`scripts/lib/e2e-budget.mjs`), and only the owner can
allow more. Read the new spec's total in its own run. Over about 45 seconds, run axe and `contrastFailures` at 360px only on the
pages where 1280px draws nothing new (the run page and the two lists); keep every size's measure and screenshot.

*Run:* `node scripts/test-files.mjs test/control-states.test.ts test/e2e/control-outlines.spec.ts`, `npm run test:tokens`, then
`verify.full` in the background. CI runs every other spec. *ui-verifier* at 390 and 1280px on the six pages. *Manual* (owner, on
the preview): the task's *Verification* step.

**Test-audit findings:** none. Those that name `TitleStatus.tsx`, and `U8-emeter-colour` in `globals.css`, are about code this
plan doesn't change.

**Risks**

- The phone's bar is glass: 90% of a surface colour over whatever scrolls behind it. Over dark content in light mode the outline
  can fall to about 2.7:1 against the glass, while the button's own fill keeps 3.39:1 inside it. The test measures the bar over the
  page. Raising it means a token's value, which is out of scope.
- The badge's own fill (`--sunk`) is 2.79:1 against the outline in light. What is outside the outline is at least 3.08:1.

**Size check:** S holds: 4 files, one of them styling.

**Judgment calls** (copy into the PR)

- "A badge that opens nothing has none" is read as no control outline. In dark, a grey badge keeps its 1px `--rule` hairline
  (about 1.2:1), which `design/STYLE_GUIDE.md` §4.1 uses to lift a surface. The green
  readiness badge (`.bdg.out`, *○ ready · N soft unread*) keeps its `--ready` ring: that is a state, drawn on purpose
  (`docs/04-design.md` § 11).
- An open badge has an `--ink` outline, as an open filter chip does.
- "What is behind it" is the row, the bar or the card, not the badge's own fill.
- The mockup isn't redrawn: a line in its index records the badge.

**At close-out:** write the first of the *Follow-ups* above into TASK-412's Context, tick 6.98 in `docs/05-roadmap.md` and its Done cell in
`docs/06-tasklist.md` only as `.claude/rules/git.md` and `docs/AUTO-MERGE.md` allow.

## Review log

_Filled by /implement-task. One line per round._

- 2027-01-02, plan check by an agent that didn't write it: changes needed, all settled in the plan. The dark measure could read a colour mid-fade (reduced motion added); the suite's time limit (axe at two widths, not six); the green readiness badge's ring; the Reading book's seed; what to do with an axe fault `main` already has; four small wordings. CSS steps, level, files and figures confirmed.
- 2027-01-02, build: the new tests failed on the old CSS (7 browser, 2 text) and pass on the new; the AC-3 guard failed on both lists with a 4px border (by 6px of badge width). Beyond the plan's files: `test/e2e/shard-times.json` (the new spec's time, or the balance test fails). The run page's axe pass leaves out `label-content-name-mismatch`, which `routes.spec.ts` already excuses for the next-issue strip. Verify R1 FAIL (`e2e-shards.test.ts` balance) → R2 PASS.
- 2027-01-02, PR #761: CI R1 PASS (122d27f3) | Spec R1 APPROVE | Audit R1 PASS | UI R1 PASS (390 and 1280px, light and dark) | schema-reviewer n/a (CSS only) | Close-out check APPROVE | the docs-reading tests PASS (311).

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (`shard-times.json`)
