---
id: TASK-061
title: 1.26 Cut the books over from the Sheets
status: Review
depends_on: [TASK-018, TASK-020, TASK-036, TASK-051, TASK-057, TASK-058, TASK-059, TASK-060, TASK-062, TASK-063, TASK-064, TASK-065, TASK-066, TASK-067, TASK-068, TASK-069, TASK-070, TASK-071, TASK-072, TASK-074, TASK-075, TASK-076, TASK-077, TASK-081, TASK-082, TASK-083, TASK-084, TASK-088, TASK-089, TASK-090, TASK-091, TASK-092, TASK-093, TASK-094, TASK-095, TASK-096, TASK-097, TASK-098, TASK-099, TASK-100, TASK-106, TASK-107, TASK-108, TASK-109, TASK-110, TASK-111, TASK-114, TASK-115, TASK-116, TASK-126, TASK-127, TASK-128, TASK-129, TASK-130, TASK-131, TASK-132, TASK-133, TASK-134, TASK-135, TASK-136, TASK-137]
size: S
model: sonnet
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 6076c1ba
---

# TASK-061 — 1.26 Cut the books over from the Sheets

## Goal

The app becomes the record for books: production has had its last full load, it refuses every full reload, and `Books.xlsx` is archived read-only. `Comics.xlsx` stays the comics record.

## Context

- Roadmap: `docs/05-roadmap.md` § 1.26 Cut the books over from the Sheets (M9, last; D-95; amended 2026-11-08 by D-128: the books cutover; 2026-11-10 by D-139: the books work pulled ahead; 2026-11-23 by D-172: nine more entries). The entry and its **Check:** are the contract. It is START-HERE Step 14 as an entry, so the switch has a box and a Check like any other work. Feature F-02.
- **The owner runs every command; Claude never runs one against `.env.live`** (CLAUDE.md). START-HERE Step 14 is the runbook: *Before the switch — every box ticked*, *The switch*, *The month after*, *Until Step 14b: comics from the sheet*. Every box in *Before the switch* is ticked first, including that adding a run and marking reads feel faster than the sheet.
- **Depends on** (the entry's paragraph, which `etl/test_cutover_parity.py` reads): 1.25 (TASK-036); 1.14c (TASK-057) and 1.17b (TASK-058, TASK-059); 1.29 (TASK-060); 2.11a (TASK-018) and 1.11 (TASK-020), done; and every open entry `docs/cutover-parity.md` names for `Books.xlsx`: 2.2b (TASK-051, done) and 2.3 (TASK-063, TASK-064, TASK-065), 3.4 (top books, TASK-074, done), 4.4 (the two-way Calibre sync, D-133; TASK-081, TASK-082, TASK-083), 5.1 (shelves, the Dark Tower reading order; TASK-095, TASK-096, TASK-097, done) and 5.7 (books coming out; TASK-099, TASK-100, done); 5.17 (what you own, D-132; TASK-092, TASK-093, TASK-094); and the entries the owner pulled ahead on 2026-11-10 (D-139): 2.2j (TASK-062), 2.2k (TASK-116), 2.7 (TASK-066, TASK-067), 2.8 (TASK-068), 2.10 (TASK-069, TASK-070), 2.10b (TASK-071, TASK-072), 3.4b (TASK-075, TASK-076, TASK-077, done; TASK-091), 4.2 (TASK-084, done), 4.5 (TASK-088, TASK-089, done), 4.5b (TASK-090, done), 5.5 (TASK-098, done), 5.14 (TASK-106, done; TASK-107) and 5.15 (TASK-108, TASK-109, TASK-110, TASK-127, TASK-111); and 1.31 (TASK-115), the Owner checklist settled (owner, 2026-11-14; confirmed as a gate 2026-11-18). And the entries the owner pulled ahead on 2026-11-23 (D-172): 0.13 (TASK-133) with 0.14c (TASK-114), 0.15 (TASK-134, TASK-135, TASK-136), 4.4b (TASK-128), 4.6 (TASK-129), 5.18 (TASK-130), 6.19 (TASK-131, TASK-132), and 6.21 (TASK-137) with 6.23 (TASK-126). Every entry named here now has its task files, all in `depends_on`.
- **What the switch is (D-128).** The export and the extract still read both workbooks; the last full load of production happens here; `LEDGER_LIVE=true` goes on straight after, in `.env.live` and the repo variable, so `rebuild` and the full `load` refuse from then on. Only `Books.xlsx` is archived read-only, with the app's URL at the top. `Comics.xlsx` stays the record for comics: 1.29's comics-only load refreshes production's comics from it until 1.28. From here extract no longer loads books, so Calibre's changes arrive through 4.4's sync. The wishlist is settled before the final load, by extract (1.27, D-111).
- **Claude's part.** Before the owner starts: confirm every **Depends on** entry is ticked and the parity check passes on `main`. After the owner reports the switch: tick 1.26 in the roadmap on the day of the switch and record it in `docs/STATUS.md`. No code changes, so CLAUDE.md's *no task merges without a test that would have failed before it* is met by `etl/test_cutover_parity.py`, which fails while a gating entry is open, and by the Check, which the owner runs. The plan says whether anything more is needed.
- The month of running both (D-18) follows the tick, with its *Done when* in Step 14; it is not this entry's box.
- **Rehearsed on development first, then rebuilt in the app** (owner, 2026-11-25; D-186). The final load starts the plan, shelves, owned copies, the listen queue, Parked and DNF statuses, the inbox and the Calibre near-spelling decisions empty. START-HERE Step 14 now has *In the app, after the load*: the steps to put them back in the app, and the minimum test of the books screens. *Before the switch* gains a box: the owner runs *The switch* and that list against development first. AC-3 covers the box; this task's acceptance criteria are unchanged.
- Decisions: D-95, D-128, D-129, D-18, D-111, D-133, D-132, D-139, D-172, D-186.
- *From TASK-084 (4.2, PR #255):* the owner added 1.31 (*Settle the Owner checklist before the books cutover*, 2026-11-14) to 1.26's **Depends on** paragraph: every open Owner checklist item is settled, or marked for after the switch, before the final load. AC-2's check of the paragraph covers it.
- *From TASK-082 (4.4, PR #267):* `npm run calibre:sync` writes no `#read` or `#read_date` into Calibre until `CALIBRE_SYNC_READS=true` is set in the env file the sync uses. The owner sets it at the switch, once extract no longer loads Calibre's reads (D-87, D-133); `docs/OWNER-CHECKLIST.md` § Actions from follow-ups has the item.
- *From TASK-083 (4.4, PR #270):* before `CALIBRE_SYNC_READS` is turned on, the write-back loses a finish's precision. A date-read column that displays a year alone reads back as July 1st `approximate`, and the sync compares days (`src/db/calibre-sync.ts`, `out("#date_read", …)`), so an exact Ledger finish differs and is rewritten every run. Compare by the column's display precision there, or say so on the *Calibre* page.
- *From TASK-158 (4.4c, PR #367):* from `CALIBRE_SYNC_READS=true`, a read's date changed in Calibre comes in (D-184, D-193), compared with `calibre_sync_reads`, the record each sync leaves. The final load keeps that table (no foreign key to `books`), so run `npm run calibre:sync` at least once with the reads still held before the switch: the first sync after it then compares with that run, and Calibre's listen dates (which extract loads as `text` reads) and a read Calibre marks on a book the Ledger lacks one of come in instead of being cleared. With no record, the first sync takes nothing in and writes the Ledger's dates over Calibre's.
- *From TASK-115 (1.31, PR #375):* the Calibre sync isn't set up on the owner's machine yet (no `%LOCALAPPDATA%\Ledger\calibre-sync.log` on 2026-11-30), and the held sync run the note above asks for needs it. Set it up before that run, with the steps in the ticked *Set up the Calibre sync* item in `docs/OWNER-CHECKLIST.md` § Actions from follow-ups (from TASK-082, PR #267): the `#ledger_status` and `#owned` columns in Calibre, its content server allowing local changes, `CALIBRE_SYNC_URL` in `.env`, one run by hand with Calibre closed, then `scripts/calibre-sync-schedule.ps1 -Shortcut`.
- *From TASK-115 (1.31, PR #375):* migration 0035 (6.19, PR #333) isn't in production yet: the last Release (2026-11-23, `7530fd8e`) came before it. It makes *metadata pending* `hardcover_id IS NULL`, so a live book known only by 1.14's Open Library id turns pending and `Cover` / `RowCover` draw the dashed box over its cover. Release it with the cutover, after 1.31's full `enrich:books` run is in the extract the final load carries, and at a quiet moment: between the Release's migrate and promote steps the old build still reads the dropped column, so book pages error briefly (as 0027's did). If a book is still pending after that, whether a pending book with a known cover draws it is an open question (today pending wins).
- *From TASK-115 (1.31, PR #375):* the full `enrich:books` run, the `hardcover_review.csv` picks and the `book_hold.csv` decisions are settled in 1.31, before the switch (owner, 2026-11-30). The final extract here may still hold a book added to `Books.xlsx` since then (a workbook book Hardcover doesn't know and Calibre doesn't have, 1.20): read `etl/data/book_hold.csv` after that extract and write `keep` on any new row you want loaded before the final load, as 1.31 did.
- *From TASK-115 (1.31, PR #375):* two more steps for START-HERE Step 14's *In the app, after the load* (owner, 2026-12-01). The extract can't do them, so the final load arrives without them. **Rank the Top Books it couldn't place:** the Top Books tab names a title with no author, so a title two books share loads no rank. Rank 2023 #2 *Dark Age* (Pierce Brown, not James Wilde) and 2022 #7 *Dead Beat* (Jim Butcher, not Leigh Bardugo) in the app. Then read `seed/unresolved.csv`'s `top books rank names …` rows from the final extract and rank any still listed there: 2021 #4 *A Christmas Carol*, 2021 #5 *Bad Blood*, 2021 #9 *Killing Jesus* and 2022 #8 *The 7½ Deaths of Evelyn Hardcastle* were there on 2026-11-30, unless the workbook's spellings were fixed since. **Follow *The Themis Files*:** its three books are only in Calibre, so their reads load but the Series tab's group matches nothing and no follow loads (`Series-tab group matches nothing`). Follow the series in the app.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): the owner, after the switch: `npm run rebuild -- -EnvFile .env.live`
and `.\etl\load.ps1 seed-final -EnvFile .env.live` both refuse, naming
`LEDGER_LIVE`; `gh variable get LEDGER_LIVE` prints `true`; 1.29's comics-only
load still runs against production and leaves every books table's row count
as it was; `Books.xlsx` carries its archive name and opens read-only, with the
app's URL at the top; and the books read this year, on `/books/status` in
production, match the frozen sheet.
  *(The last clause was waived by the owner on 2026-12-02; see the Review log.)*
- [x] AC-2: Before the owner starts, every entry named in 1.26's **Depends on** paragraph is ticked (☑) in `docs/05-roadmap.md`, and `py -m unittest etl.test_cutover_parity` passes on `main` (its real-file test included).
- [x] AC-3: Every box under START-HERE Step 14 *Before the switch* is ticked, each confirmed by the owner, before the final load runs.
- [x] AC-4: The commit that ticks 1.26 in `docs/05-roadmap.md` is dated the day of the switch, and `docs/STATUS.md` says the app is the record for books and `Comics.xlsx` is still the record for comics until 1.28.

## Out of scope

- 1.28, the comics cutover, and `LEDGER_COMICS_LIVE`.
- The month of running both (D-18).
- Running any command against `.env.live`, or suggesting a load or rebuild of production once `LEDGER_LIVE` is set.
- Any change to `load`, `rebuild` or the comics-only load.

## Files likely touched

- `docs/05-roadmap.md` — the 1.26 tick, on the day of the switch.
- `docs/06-tasklist.md` — the row's Done cell.
- `docs/STATUS.md` — the books cutover recorded.

## Verification

- Automated: `py -m unittest etl.test_cutover_parity` (AC-2) on `main` before the switch.
- Manual (owner, START-HERE Step 14): every *Before the switch* box ticked → the final extract and load → `LEDGER_LIVE=true` in `.env.live` and the repo variable → `Books.xlsx` archived. Then AC-1's checks → expected: both refuse naming `LEDGER_LIVE`, the variable prints `true`, the comics-only load leaves the books' row counts unchanged, and this year's books match the frozen sheet.

## Follow-ups

- 6.30 was built for a visit in the same page load (PR #384); whether a hard load of `/inbox` after a session in books should draw Books too is the owner's question before 6.30 is ticked → docs/05-roadmap.md § 6.30
- The books fixes the owner found walking production (On deck search, plan search, quarter order, shelves, the queue on the dashboard, Top Books spacing, rereads) → not tracked: already tracked in docs/05-roadmap.md § 5.21–5.26 and § 6.36 (PR #385); their task files come from `/new-task 5.21 5.22 5.23 5.24 5.25 5.26 6.36`
- Settings and the sidebar reset the medium to Comics → not tracked: fixed in PR #384 (6.30)
- The Calibre sync against production failed three ways: calibredb's output decoded as cp1252, Vercel Authentication's login wall, and Vercel's 4.5 MB request limit → not tracked: fixed in PRs #380, #386 and #389
- A library past about 7,800 books outgrows the gzipped sync body → not tracked: far off; PR #389's Follow-ups names it and the 413 names the limit
- The hydration warning naming `cz-shortcut-listen` → not tracked: the ColorZilla browser extension's attribute, not the app's
- The books read this year on `/books/status` don't match the frozen sheet yet: the owner is entering this year's reads by hand → not tracked: the owner's choice, START-HERE Step 14 *In the app, after the load* step 9
- `APP_PASSCODE` is still the owner's numeric code, not four or more words, which D-23 made a Step 14 gate; the owner, 2026-12-02: "I don't think I need this to be four words" → docs/review/decisions.md § D-202 (new, approved at close-out, 2026-12-02; amends D-23, with START-HERE Step 6's table, 10e's two passcodes and Step 14's box, docs/OWNER-CHECKLIST.md § Before Step 14, docs/review/LEDGER.md § R2-12 and a note on docs/05-roadmap.md § 6.13 updated to match)
- The Owner checklist's *Before Step 14* items for the backup's restore check, Calibre's columns and the weekly sync were still unticked though done → docs/OWNER-CHECKLIST.md § Before Step 14 (ticked)
- Development's `.env` has `LEDGER_LIVE=true`, which START-HERE Step 14 keeps `false`; `test/server-timing.test.ts` fails locally while it is → not tracked: the owner's local file, named in the final report

## Plan

Approved by the owner, 2026-12-01. No code changes.

**Steps**

1. Preflight (done 2026-12-01): every `depends_on` task is Done; every entry in 1.26's **Depends on** paragraph is ☑ in `docs/05-roadmap.md`; `py -m unittest etl.test_cutover_parity` passes on `main` (19 tests, real file included). AC-2 met before the owner starts.
2. Fix two gaps in START-HERE Step 14 found at planning, in a separate `docs/` PR that merges before the switch (owner's choice), so `main`'s runbook is right on the day:
   - **Production's schema first.** Migrations 0035 and 0036 aren't in production (last Release 2026-11-23, `7530fd8e`). `etl/load.ps1` doesn't migrate, and Release refuses to migrate while `LEDGER_LIVE` isn't `true` (`scripts/lib/release.mjs`, `releaseProblems`). So *The switch* rebuilds production from `main` (`npm run rebuild -- -EnvFile .env.live`, Step 13's before-cutover path) straight before the final load, and Release runs straight after `LEDGER_LIVE=true`, back to back: between the rebuild and the promote, the live build reads a column 0035 dropped.
   - **A held sync before the reads go on.** Step 6 and *In the app* step 1 read as one sync with `CALIBRE_SYNC_READS=true`. With no `calibre_sync_reads` record in production, that run takes nothing in and writes the Ledger's dates over Calibre's (`src/db/calibre-sync.ts`, `takeReads`; TASK-158's note). Step 6 becomes one run with the reads held (`.env`'s `CALIBRE_SYNC_URL` at production, its `APP_PASSCODE` production's), then `CALIBRE_SYNC_READS=true` and the run in *In the app* step 1.
3. Walk the owner through Step 14 (given at the plan gate: *Before the switch*, *The switch*, *In the app, after the load*, the minimum test, AC-1's checks). The owner runs every command; Claude runs nothing against `.env.live`.
4. On the day the owner reports the switch and AC-1's results: tick 1.26 in `docs/05-roadmap.md` and its row's Done cell in `docs/06-tasklist.md`; regenerate `docs/STATUS.md` from the roadmap (recount, and say the app is the record for books and `Comics.xlsx` the record for comics until 1.28). AC-4 asks for the STATUS.md change, and the kit's rule is that it is regenerated from the roadmap, never hand-edited: a regeneration meets both. All in commits dated that day; then close out and open the PR.

**Files**

- `docs/START-HERE.md` (step 2, its own `docs/` PR; not in *Files likely touched*).
- `docs/05-roadmap.md`, `docs/06-tasklist.md`, `docs/STATUS.md` (step 4, switch day).
- This task file.

**Test strategy**

- AC-1: the owner's manual checks after the switch (the roadmap Check).
- AC-2: `etl/test_cutover_parity.py`, which fails while a gating entry is open; passed on `main` 2026-12-01.
- AC-3: the owner confirms each *Before the switch* box.
- AC-4: the tick commit's date and STATUS.md's text, checked by spec-reviewer.

**Risks / open questions**

- The comics steps stay in a books cutover (owner asked, 2026-12-01): the final full load also replaces production's comics, so `Comics.xlsx` is exported fresh; the comics-only load on development is a *Before the switch* box; and the comics-only load against production is part of the Check. Metron enrichment is optional for the switch.
- `model: sonnet`; the owner chose to carry on in this Opus session (docs only).

## Review log

- Preflight 2026-12-01: AC-2 PASS (every **Depends on** entry ☑; `etl.test_cutover_parity` 19 PASS on `main`). Plan step 2's START-HERE fixes merged first, in their own `docs/` PR (#376).
- The switch, 2026-12-02 (the owner ran every command): *Before the switch* boxes confirmed (AC-3), the passcode box excepted: the owner switched with the numeric code and, asked at close-out, dropped the four-word requirement (D-202, amending D-23), so the box is no longer a gate; the backup's restore check and export confirmed by the owner at close-out; final extract and load; `LEDGER_LIVE=true`; Release; the held Calibre sync, after three sync fixes (#380, #386, #389, each merged and released first).
- AC-1, the owner's checks, 2026-12-02: PASS for every clause but the last. `npm run rebuild -- -EnvFile .env.live` and the full load both refuse, naming `LEDGER_LIVE`; `gh variable get LEDGER_LIVE` prints `true`; the comics-only load ran against production and none of 27 books counts moved (before and after compared); `Books.xlsx` is renamed `Books (archive, to 2026-12)`, every tab protected, with the URL in row 1. **The last clause FAILED and was waived by the owner on 2026-12-02:** this year's books on `/books/status` don't match the frozen sheet, because none of this year's reads are entered yet. The owner enters them by hand and asked for 1.26 to be ticked with the clause open. It is met once they are entered (START-HERE Step 14 *In the app, after the load*, step 9, and the minimum test's first box).
- Close-out, 2026-12-02, docs only: `npm run verify:docs` PASS, run again after the passcode edits, the last of them (10e's wording) included (vitest 415 passed, 5 skipped, 10 files, `owner-checklist` included; `etl.test_cutover_parity` 19, with 1.26 ticked). Spec R1 CHANGES (the AC-1 waiver not stated plainly; AC-3's passcode box; STATUS.md claiming the reads were on) → fixed → R2 CHANGES (D-202's approval mark, roadmap 6.13's body, Metrics) → fixed → R3 CHANGES (10e's edit untraced) → fixed → APPROVE.

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2 (docs only; again after the passcode edits)
- Review rounds: 4
- First-pass AC FAILs: 2 (AC-1's last clause, waived by the owner; AC-3's passcode box, dropped by D-202)
- Plan revisions after approval: 0
