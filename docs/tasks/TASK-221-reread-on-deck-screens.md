---
id: TASK-221
title: 5.39 A reread can go On deck (2 of 2) — the picker's chip, the Reread tag, the frames
status: Review
depends_on: [TASK-220]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: d1c09c0d
---

# TASK-221 — 5.39 A reread can go On deck (2 of 2) — the picker's chip, the Reread tag, the frames

## Goal

*Plan for…* on a book you've read offers *On deck*. Once it's there, the dashboard's On deck, Status → *Up next* and the planning sheet show it in its place, tagged *Reread*.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.39 A reread can go On deck (M17; owner intake 2026-12-07), *Shown where On deck is* and *Moves keep it a reread* bullets. D-218 (amends D-206). Feature F-23. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Split, 2 of 2.** TASK-220 lifted `planMove`'s refusal and made `onDeck`, `booksUpNext`, the Library's `sort=plan` and `plan_suggestions`' `on_deck` group read reread rows, each with a `reread` flag. This part is the screens. **Its merge ticks 5.39.**
- **The picker:** `src/components/PlanPicker.tsx` hides the *On deck* chip for a reread (`{!book.reread && …}`, with the comment *On deck lists To read books only*). Show it, and name the outcome as the picker names a reread's other targets (*Reread planned for On deck*). Its heading already reads *Read · reread not planned* / *reread · <period>* (5.26).
- **The tag:** a grey **Reread** badge, as 5.26 draws it on a quarter's row (`bdg dn plan-reread`, `src/components/PlanQuarterRows.tsx`) and the sheet draws it (`bdg dn ps-tag`, `src/components/PlanSheet.tsx`). It goes on the dashboard's On deck row (`src/components/OnDeckRow.tsx`), Status → *Up next*'s On deck rows (`src/app/books/status/page.tsx`, with 5.33's handle and ⋯ menu unchanged) and the sheet's *On deck* group. Grey, never red (hard rule 6).
- **The Library's ⋯:** *Plan for…* in a Read book's `⋯` (`src/components/BookRowMenu.tsx`, 5.26) opens the picker. Nothing changes there beyond the picker.
- Design: `design/mockups.html` § `moveplan` (the picker: a Read book's chips with *On deck*), § `bdash` (an On deck row tagged *Reread*) and § `status` (an *Up next* On deck row tagged *Reread*), at phone, tablet and desktop, redrawn **before** the code. `design/mockups-index.md` rows `moveplan`, `bdash` and `status` note it.
- UX floor: `docs/04-design.md` § 10. The UX floor. Interface rules: `.claude/rules/ui.md`.
- Decisions: D-218, D-206, D-210, D-134. Hard rule 6.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim. This part proves the browser half. TASK-220 proves the `npm test` half): (proposed; the owner agrees it by merging or edits it first)
`npm test`: with two books On deck, planning Read book R On deck writes one
row at ordinal 3 with `reread` set and leaves R Read with its rank; `onDeck`
lists R third, marked a reread; `plan_capacity` is unchanged; with today
2026-12-20, moving R to 2027-Q1 (open, 5.34) keeps `reread` and leaves On deck at 1–2, and Undo puts it
back third; *Read again* sets R Reading and leaves no plan row. In the
browser (0.11) at 390 and 1280px: *Plan for…* in a Read book's `⋯` in the
Library offers *On deck*, the dashboard's On deck shows R tagged *Reread*,
axe passes.
- [x] AC-2: Choosing *On deck* in a Read book's picker shows a toast reading *Reread planned for On deck* with Undo. Undo takes it off On deck and the book stays Read. A To read book's picker is unchanged.
- [x] AC-3: With R On deck, Status → *Up next*'s On deck group lists R tagged *Reread* in its rank, with the drag handle and the ⋯ menu. *Move up* on R moves it up one, and after a reload the dashboard's On deck lists the new order.
- [x] AC-4: The planning sheet's *On deck* group lists R tagged *Reread*, with *Put in <quarter>*. Putting it in the open quarter moves it off On deck, and the plan page's quarter row shows it tagged *Reread* (5.26).
- [x] AC-5: `design/mockups.html` § `moveplan`, § `bdash` and § `status` draw the chip and the tag at 360, 834 and desktop. `design/mockups-index.md`'s three rows note it (task 5.39, D-218).
- [x] AC-6: The picker, the dashboard's On deck and Status → *Up next* meet the UX floor (`docs/04-design.md` § 10): the *On deck* chip is a real button with `aria-pressed`, ≥ 44px on a phone; the tag's text meets contrast in light and dark; no computed colour on the dashboard equals `--danger`; screenshots at each `ui.viewports` width.

## Out of scope

- The write and the readers (TASK-220).
- Showing a planned reread in Up next's quarter rows (5.32).
- Offering *On deck* for a reread in the quarter-close review (5.35b).

## Files likely touched

- `src/components/PlanPicker.tsx`: the *On deck* chip for a Read book, its outcome's words
- `src/components/OnDeckRow.tsx`: the *Reread* tag
- `src/app/books/status/page.tsx`: the tag on Up next's On deck rows
- `src/components/PlanSheet.tsx`: the tag in the *On deck* group (if not already drawn for a Read book's suggestion)
- `design/mockups.html`, `design/mockups-index.md`: the frames
- `test/e2e/plan-reread.spec.ts`: AC-1's browser half, AC-2 to AC-4, tagged per D-161
- `test/e2e/plan-picker.spec.ts`: the To read picker unchanged

## Verification

- Automated: `test/e2e/plan-reread.spec.ts` at w390-light and w1280-light (plus `@floor` for axe, contrast and sizes); `test/e2e/plan-picker.spec.ts`, `test/e2e/books-dashboard.spec.ts` and `test/e2e/status.spec.ts` still pass.
- Manual: in `npm run dev`, a Read book's `⋯` → *Plan for…* → *On deck* → the dashboard's On deck lists it last, tagged *Reread*; Undo → gone, and the book is still Read with its rank.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The development database is behind (`quarter_planned` and `listed_level` don't exist there), so `npm run dev` fails on `/books` and the Library and ui-verifier could not walk this task; it needs `db:migrate` and `db:views`, which ask first → docs/OWNER-CHECKLIST.md § Actions from follow-ups
- AC-4 reads *Put in <quarter>*; the sheet's On deck rows answer *Move here* (TASK-220, the owner's plan-gate answer 1), and the test asserts that → not tracked: the owner edits the AC or merges as is; said in the PR
- The Library row's *Reread* tag sits beside the title, so at 360px the title wraps to two lines beside it; the owner reads it at the preview walk → not tracked: accepted as is for now, the owner's call at the preview walk
- `next dev` writes an untracked `AGENTS.md` into the worktree, and test-auditor refuses to run with it there (moved aside by hand this once) → not tracked: owner said nothing about ignoring it; a `.gitignore` line is the fix if wanted

## Plan

Approved 2026-12-08 by the owner, with Claude's recommendations on the three open questions (below). Worktree `.claude/worktrees/task-5.39-reread-on-deck-screens`, branch `task/5.39-reread-on-deck-screens`, test database `ledger_test_7` (port 3205, `.env.worktree`).

**Owner's answers at the plan gate**

1. **AC-4's *Put in <quarter>* reads *Move here*.** Every row in the sheet's *On deck* group, To read or a reread, answers `period: 'on_deck'` (TASK-220, pinned in `test/reread-on-deck.test.ts`), so `PlanSheet`'s `Row` draws *planned · On deck* and **Move here** into the sheet's target. The sheet is not changed; AC-4's test asserts *Move here*. The AC's text is left as written (the owner may edit it); the PR says so.
2. **The Library's `sort=plan` row is tagged *Reread* too**, as roadmap 5.39's *Shown where On deck is* bullet says (the roadmap outranks the task file's Context). `listBooks` already answers `reread`; the row draws the same grey badge after its title when it is set. The `blist` frame is not redrawn.
3. **`booksUpNext` answers the reread row's status and finish** (`src/db/queries.ts`), so Up next's On deck row draws R's status control as *Read* with its finish date, not `BookStatus`'s default *To read*.

**Steps**

1. Frames first: `design/mockups.html` § `moveplan` (a Read book's chips with *On deck*), § `bdash` (an On deck row tagged **Reread**) and § `status` (an *Up next* On deck row tagged **Reread**, with its handle and ⋯), at 360, 834 and desktop, each with a notes entry (task 5.39, D-218); `moveplan`'s 5.26 note that a Read book has no *On deck* chip is amended. `design/mockups-index.md`'s three rows say so.
2. `src/components/PlanPicker.tsx`: drop `{!book.reread && …}` and its comment, so a Read book's picker offers *On deck*. The toast already reads *Reread planned for On deck* (`endName`). A To read book's picker is unchanged.
3. The tag: a grey `bdg dn` **Reread** badge (as `plan-reread` on the plan page's quarter row) after the title on `OnDeckRow` (the dashboard; its prop becomes `DeckBook`), on `StatusBookContent` (`StatusRowBook.reread`; it serves Up next's ranked On deck rows through `PlanQuarter`, whose `QuarterBook` carries `reread`, and the rows drawn with a genre chip chosen through `StatusBookRow`), passed from `src/app/books/status/page.tsx`; and on the Library row (`src/app/books/list/page.tsx`) when `b.reread`. `PlanSheet` already tags it (`s.status === "read"`): no change. Spacing in `src/app/globals.css` only if the badge needs it beside a title.
4. `booksUpNext` answers `status`, `finished_on` and `finished_on_precision` (the names the page's `control()` reads); `PlanQuarter` passes them to the On deck row's `BookStatus` (only when not `to_read`, as the Library does), and `status/page.tsx`'s `control()` already takes them for the genre-chosen rows.
5. Tests (below). Grep `test/` for every name the diff adds (CLAUDE override: some tests pin lists).

**Files**

- `design/mockups.html`, `design/mockups-index.md`: the frames and their notes
- `src/components/PlanPicker.tsx`: the *On deck* chip for a Read book
- `src/components/OnDeckRow.tsx`: the tag on the dashboard's On deck row
- `src/components/StatusBookRow.tsx`: the tag in `StatusBookContent`
- `src/components/PlanQuarter.tsx`: `reread` and the status fields through to the On deck row
- `src/app/books/status/page.tsx`: passes `reread` (and the status fields) to Up next's On deck rows
- `src/app/books/list/page.tsx`: the Library row's tag (answer 2; not in "Files likely touched")
- `src/db/queries.ts`: `booksUpNext`'s status and finish (answer 3; not in "Files likely touched")
- `src/app/globals.css`: badge spacing, only if needed
- `test/e2e/plan-reread.spec.ts`: AC-1's browser half, AC-2 to AC-4, AC-6
- Not touched: `src/components/PlanSheet.tsx` (already tags it), `test/e2e/plan-picker.spec.ts` (it already plans a To read book On deck; it must still pass)
- **As built:** `src/app/books/status/page.tsx` needed no edit: its rows are spread (`{ ...b, ordinal }`) into `PlanQuarter` and passed whole to `StatusBookRow`/`control()`, so `booksUpNext`'s new `reread`, `status` and `finished_on` columns reach them. `design/mockups.html` also gains a new 834px *Up next* frame (the screen had none for On deck), so AC-5's three widths are all drawn.

**Test strategy** (all in `test/e2e/plan-reread.spec.ts`; the TEST database's On deck is empty at the spec's start, workers 1, so seed two To read books On deck and R lands third, inside the dashboard's `DECK_ROWS` of 3)

- AC-1 (browser half) and AC-2, tagged `@at-w390-light` and `@at-w1280-light`: › "Check (5.39): Plan for… on a Read book offers On deck; it lands third, a reread, still Read; the dashboard lists it tagged Reread; Undo takes it off". The existing *Check* test's `expect(chip(sheet, "On deck")).toHaveCount(0)` becomes the new rule, so it fails before the change. The Library row (`sort=plan`) shows the tag (answer 2).
- AC-2's "a To read book's picker is unchanged": `test/e2e/plan-picker.spec.ts` (plans a To read book On deck, toast *Moved to On deck*) still passes.
- AC-3: › "Up next's On deck lists R tagged Reread with the handle, the ⋯ and a Read status control; Move up moves it; after a reload the dashboard follows".
- AC-4: › "the planning sheet's On deck group tags R and Move here puts it in the open quarter; the plan page's row tags it" (answer 1).
- AC-5: no test; spec-reviewer and the owner read the frames.
- AC-6: the FEEL test grows: the *On deck* chip is a `BUTTON` with `aria-pressed`, ≥ 44px tall on a phone; axe and `contrastFailures` pass on the picker, the dashboard's On deck and Up next, light and dark; no computed colour on the dashboard equals `--danger`; screenshots at each width.
- Before `verify.full`: `node scripts/test-files.mjs test/e2e/plan-reread.spec.ts` (w390-light and w360-light) and with `-- --project=w1280-light` for the `@at-w1280-light` test; `plan-picker.spec.ts`, `books-dashboard.spec.ts`, `status.spec.ts` and `book-list-search.spec.ts` still pass (CI runs them whole).

**Risks**: `booksUpNext`'s new columns could change a test that pins its row shape (grep `test/` for `booksUpNext`). The dashboard shows 3 On deck rows: a test that leaves On deck books behind would push R off it (each spec cleans up its own books).

**Size**: about 11 files, UI and one query, no schema: kept whole as the second half of a split (the frames ship in the same PR).

## Review log

Verify R1 PASS (tsc, lint, `test:no-e2e`) | CI R1 PASS (ba155b8) | Schema R1 APPROVE (minor: pin `booksUpNext`'s new columns → test added) | Spec R1 CHANGES (AC-5: no 360px frames for `bdash`, `moveplan`) → R2 APPROVE (also the close-out follow-ups, ticks and Done cell check) | Audit R1 NOT RUN (untracked `AGENTS.md` from `next dev`, moved aside) → R2 CHANGES (AC-4 seeded by SQL, non-discriminating) → fixed, plans through the picker → R3 PASS (the AC-4 test only, fails on main's `PlanPicker`) | UI R1 NOT RUN (the development database lacks `quarter_planned` and `listed_level`; nothing was written; the FEEL screenshots at w360 read by hand instead) | CI R2 PASS (adce313) | Drift R1 update first (behind 1; conflict in docs/06-tasklist.md, both changed src/db/queries.ts) → rebased | Verify R3 PASS, with plan-reread and book-list-search specs at w390, w360, w1280 | CI R3 PASS (d23965a, every project; Vercel pass; Lighthouse skipped, its switch is off)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 3
- Review rounds: 2
- First-pass AC FAILs: 1 (AC-5, the 360px frames)
- Plan revisions after approval: 0 (`status/page.tsx` needed no edit, and a 834px *Up next* frame was added: both noted under Plan, *As built*)
