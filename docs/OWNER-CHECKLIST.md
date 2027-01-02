# Owner checklist

Things only the owner can do or decide. No agent task waits on an agent guessing
these. Tick them here; START-HERE has the commands.

## Before Phase 0 can finish

- [x] **Create the private GitHub repository** and push (R3-01). *Done, verified
      2026-09-30: the repo is private, `.gitignore` covers `.env`, `seed/` and
      `*.dump`, the `DATABASE_URL` secret is set and the nightly backup is green.* Task 0.2's check
      (a throwaway PR) and the nightly backup both need it. Confirm it is
      **private** — `backup.yml` commits database dumps into it — and that
      `.gitignore` covers `.env`, `seed/`, `*.dump` and any sidecar CSV you would
      not publish. Add the `DATABASE_URL` secret for the backup workflow.
- [x] **Create the test database and set `TEST_DATABASE_URL`** in `.env` (R3-02,
      D-R3-2). START-HERE → *Test database*. Until this is set, `npm test` refuses
      to run — by design. *Done: `npm run test:all` passed locally on 2026-09-30.*

## Releases (START-HERE 10e), before the next merge to `main`

- [x] **Vercel:** turn off *Auto-assign Custom Production Domains* (Settings →
      Environments → Production). Until then a merge still goes live at once.
      *Done: confirmed by the owner, 2026-10-02.*
- [x] **Secrets** `VERCEL_TOKEN` and `NEON_API_KEY`, **variables**
      `VERCEL_SCOPE`, `NEON_PROJECT_ID` and `LEDGER_LIVE=false`. *Done, verified
      2026-10-02 with `gh secret list` / `gh variable list`; also set are
      `VERCEL_AUTOMATION_BYPASS_SECRET` and `PRODUCTION_URL`, which the smoke test
      needs.*
- [x] **One dry run of Release** is green (Actions → Release → Dry run). *Done:
      run 36625396477, 2026-09-29: CI success, no migrations to apply.*
- [x] At Step 14, set the `LEDGER_LIVE` variable to `true` alongside `.env.live`.
      *Done, verified 2026-12-15: `gh variable list` shows `LEDGER_LIVE` `true`,
      set 2026-12-01 at the books cutover (1.26, TASK-061).*
- [x] **Preview databases (10f):** `DATABASE_URL` out of Vercel's Preview
      scope, `LEDGER_LIVE_DB_HOST` in it, Neon's Vercel integration installed.
      Until then, previews of branches that include this change fail to build.
      *Done, verified 2026-10-02: the previews for #37 and #38 built.
      `scripts/vercel-build.mjs` refuses a preview with no integration database,
      with `LEDGER_LIVE_DB_HOST` unset, or with the live host.* *The
      integration does delete a preview's branch when its PR closes, seen
      2026-10-20 on #106: merged 15:09:00 UTC, and from 15:09:12 the still-running
      preview answered every page with `28P01 password authentication failed`
      while Lighthouse was still measuring. So a Lighthouse run that finishes
      after the merge fails for that reason alone; wait for it before merging.*

## Prerequisite audit (data work in `Comics.xlsx`, PREREQS tab)

The dashboards' readiness numbers are wrong until this is done (D-7). Nothing is
blocked on it: 2.4, 2.6 and 2.9 assert relationships, not counts.

- [x] **Break the hard-only cycle** of five runs: `gillen-uncanny`,
      `aaron-watxm`, `remender-xmen`, `axis`, `schism-regensis` (R0-01).
- [x] **Break the soft and mixed cycles** in the ~100-run component. **Done
      2026-10-25:** a fresh download passes `--fail-on-cycle` (0 cycles) and
      HANDOFF § Migrated data has the counts. Task 2.11a's
      loader check names each one as a `prereqs,prereq cycle` row in
      `seed/unresolved.csv` (runs first, then hard edges, then soft) after
      `npm run extract`. On the tracked 2026-09-29 `Comics.xlsx` it reports
      **0 cycles** (10 of the worksheet's 13 edges are reversed or deleted
      there): confirm on a fresh download with `npm run extract -- --fail-on-cycle`,
      then record the ready / blocked counts in HANDOFF (2.11a's Check).
      `/comics/<run>` shows a run under "Read these first" only if it is a
      genuine ancestor (the self-listing bug is fixed, R2-04).
- [ ] **Reclassify hard → soft where the dependency is taste, not comprehension.**
      230 of ~440 edges are hard, which leaves most runs blocked. A hard edge
      should mean *this is incomprehensible without that*; a recommendation is a
      soft edge. Work down from the runs with the largest `run_leverage` once 2.6
      exists; before then, start from the runs most often named as prerequisites.

## Decisions waiting on you

- [x] **Rereads (at task 0.8a).** Extract dropped 13 repeated placements in 4
      runs (`zdarsky-asm` had the same seven issues twice in a row). If any were a
      deliberate reread, 0.8a can bring them back with an explicit marker. The
      list is in `seed/unresolved.csv`, reason `repeat placement dropped`.
- [x] **Passcode (R2-12).** `POST /api/login` has no throttle. *Decided
      2026-10-02 (D-36): task 1.11 adds the one-second failure delay before
      cutover.* A passphrase of four or more words in `APP_PASSCODE` was a
      Step 14 gate until D-202 (2026-12-02): the owner's own code stands.
- [x] **Books' reading position (from TASK-017, 1.9, PR #117).**
      Roadmap 1.9 asks for books In flight *with words left*, but nothing
      stores how far into a book you are, so 1.9 shows the word count. If
      you want words left, where should the position live (a page or percent
      on `book_status`, or a log of sessions), and which task builds it? It
      is a schema column, so it waits for your yes.
      *Settled 2026-11-30 at 1.31 (TASK-115): build it; where the position
      lives is that task's plan-gate question → roadmap 1.9b, TASK-167.*
- [x] **Hardcover's matching misses real books (from TASK-084, 4.2, PR #255).**
      The backfill's dry run over 100 development books matched 85, and some
      of the 10 it missed are real books it should find. The title-and-author
      search turns up box sets first (*A Game of Thrones George R .R. Martin*
      lists four bundles and no novel), and *Walter M. Miller Jr.* doesn't key
      the same as *Walter M. Miller*. `enrich:books` (1.14b) and the backfill
      share the rule (D-99), so both miss these. Should a book that matches
      nothing get a second, title-only search, and should an author's
      *Jr.*/*Sr.* be ignored when comparing? Answering changes D-99, so it
      waits for your yes; 1.31 settles it before the cutover.
      *Settled 2026-11-30 at 1.31 (TASK-115): yes to both, a title-only
      search after a miss and authors compared without Jr./Sr. → D-194
      (amends D-99), built by roadmap 4.2b. 1.31's full run goes first under
      D-99; 4.2b's re-run picks up the extra matches from the cache.*
- [x] **The ⋯ row menu on the phone** (from TASK-076, PR #257). The shared
      `.rowmenu-btn` is 32px at every width: the comics queue, the books Up next
      quarters and the other `ReorderList` screens. Top books makes its own 44px
      on the phone, which its AC asked for. The UX floor (`docs/04-design.md`
      § 10) allows a 32px control with a 44px hit area, and the UI verifier
      found no expanded hit area. Should every row menu be 44px on the phone, or
      32px with a 44px hit area? Your answer becomes a small fix task.
      *Settled 2026-11-30 at 1.31 (TASK-115): 32px with a 44px hit area on
      the phone → roadmap 6.34.*
- [x] **A film's start, and when and why a title was dropped (from TASK-198,
      8.8, PR #465).** Frames B7 and B10 (`design/MR-B1-Watch-dashboard-2.dc.html`)
      draw a film's start day (*started 20 Nov*) on In flight, and a drop's
      month and reason (*Dropped after S6 · Mar 2026*, a grey reason line)
      under Stopped. Nothing stores any of the three, so `/watch/status`
      leaves them out. Drawing them needs columns on `title_status` (a start
      date, a dropped date, a reason), a schema change that is your call.
      Should they be stored, and which task builds them?
      *after the switch:* watch isn't part of either cutover, and its rows
      draw without these three facts.
      *Settled 2026-12-15: store all three → roadmap 8.12 (the columns asked at its plan gate).*
- [ ] **A sheet's name in the browser tab (from TASK-404, 6.93, PR #763).** An
      item's own page now has the item's name in the tab. A sheet opened over
      a list still says the kind of thing it shows (*Book · Ledger*, *Issue ·
      Ledger*, *Film or show · Watch · Ledger*, *Season · Watch · Ledger*),
      because the task left sheets out. Should a sheet say the item's own
      name, as its full page does? I'd say yes, as a small task of its own.
      *after the switch:* the tab's name stops no cutover.

## Actions from follow-ups

Things only you can do that a PR left behind: secrets, dashboard and hosting
settings, production data. Claude adds each with where it came from; only you
tick them.

- [x] Once 0.11 (TASK-013) merges, run `npx playwright install chromium` in the
      repo after your next `npm ci`. Without the browser, `npm run test:all`
      fails at the e2e step; CI installs its own (from TASK-013, PR #98).
- [x] Set `METRON_API_TOKEN` (or `METRON_USERNAME` and `METRON_PASSWORD`, as
      in `.env.example`) in Vercel for Preview and Production. Without them Add
      issues' Search answers from your catalog only and says *Metron isn't set up
      here*. Needed before the 1.3b preview can search Metron (from TASK-006,
      PR #75). *Done: `METRON_USERNAME` and `METRON_PASSWORD`, confirmed by the
      owner, 2026-10-20.*
- [x] Create the `ledger-backups` R2 bucket and its bucket-scoped token, and
      add `R2_BACKUPS_ACCESS_KEY_ID`, `R2_BACKUPS_SECRET_ACCESS_KEY` (secrets)
      and `R2_ACCOUNT_ID`, `R2_BUCKET` (variables), as in START-HERE 10d.
      Until then every nightly backup fails at its upload (from D-66,
      `fix/backup-r2`). *Done: confirmed by the owner, 2026-10-20; nightly run
      39428179799 passed "Upload to R2 and prune" and "Restore check".*
- [x] Once a nightly backup is green in R2, decide whether to `git rm -r
      backups/` (it is a protected path, so only on your word). Removing it
      empties the folder, not the history: the old dumps stay restorable from
      git either way (from D-66, `fix/backup-r2`). *Done on the owner's word,
      2026-10-20, in `chore/owner-checklist-backups`; START-HERE 10d's
      "Restoring by hand" now says how to get one back from history.*
- [x] After 1.16 merges, run `npm run db:migrate` against the development
      database (`.env`) so its picked-day reads move to Eastern midnight (until
      then one dated the 1st reads a month early). When Release applies 0012 to
      production, don't save a picked date (range sheet, *Change date…*) until
      it has promoted the new build: the old build still writes a UTC midnight,
      which 0012 has already passed (from TASK-025, PR #94). *Done on
      development, 2026-10-20: all 14 migrations applied, through
      `0013_plan_period`. The production caution stands for the next Release.*
- [x] Decide the 43 `open library` rows in `etl/data/book_review.csv`: `merge`
      takes Open Library's spelling (`keep` is filled in), `separate` keeps yours.
      Some are real typos (*Inheritence*, *Seasons of Mists*), some are Open
      Library's padded titles (*… CD*, *[Dramatized Adaptation]*). Several
      unmatched books are author typos in `Books.xlsx` (*J.R.R. Tolkein*, *Terry
      Pratchet*, *Bernard Cornwall*, *James Ilsington*): fix the cell, or `merge`
      the author row extract proposes. Then `npm run enrich:books` (free from the
      cache except for changed names) and `npm run extract` (from TASK-022,
      PR #130). *Since 1.14b (PR #165), `enrich:books` drops the undecided
      `open library` rows and keeps the decided ones: decide any you care about
      before 1.14b's real run below; the rest lapse with it.*
- [x] After 1.18 merges, settle what the first Calibre run left (from TASK-030,
      PR #150):
      - Decide the 246 `calibre` rows in `etl/data/book_review.csv`. `merge`
        takes Calibre's spelling (`keep` is filled in), and `separate` makes
        them two books. Many are workbook typos (*Rexa Aslan*, *Hitchhikier*,
        *Bernard Cornwall*). Until you decide a row, its Calibre book is held,
        and 14 of them carry a read.
      - Read `seed/calibre_changes.csv` after `npm run extract` (D-93; these
        were `calibre_books` rows in `unresolved.csv`). 98 series and 41 word counts were replaced by
        Calibre's, and 21 series differ from Open Library's (Narnia's
        chronological versus publication order, for one). Where Calibre is
        wrong, fix it in Calibre.
      - Re-run `npm run calibre` when Open Library answers again. 1,898 series
        weren't checked yet (it dropped the connections). The run is free
        from the cache for the rest.
      - Then run `npm run extract`, `npm run enrich:books` and
        `npm run extract`, so the 3,210 new books get their Open Library
        details.
      - *D-94 (2026-10-28):* 1.14b replaces Open Library's details and series
        check with Hardcover's, so the two Open Library re-runs above can wait
        for it instead.
      *Settled 2026-11-30 at 1.31 (TASK-115): done. Every `calibre` row in
      `book_review.csv` is decided (the one row left undecided is a
      `hardcover` one, the 1.14b real-run item below), and the Open Library
      re-runs and details step became that run (D-94).*
- [x] Create a Hardcover API token (hardcover.app, your account's API Access
      page, with the narrowest read scope it offers) and set `HARDCOVER_API_TOKEN` in `.env`.
      1.14b's runs need it. Before 1.4f's preview, set it in Vercel for Preview
      and Production too; without it Add books searches your library only
      (D-94).
- [x] Before 1.14b's real run, fill the missing ISBNs in Calibre: select the
      books with no ISBN, *Edit metadata → Download metadata*, check what it
      found, then `npm run calibre`. About 345 Calibre books have none (fan
      fiction never does) (D-94).
- [x] After 1.14b merges, the real run (from TASK-034, PR #165),
      in this order: `npm run extract` (calibre matches against
      `seed/books.csv`, so it needs a current one), `npm run calibre -- --dry-run`,
      `npm run calibre` (its series check asks Hardcover now
      and rewrites `calibre_books.csv` with a `hardcover` column; until it
      runs, extract notes no series differences), `npm run extract`,
      `npm run enrich:books -- --dry-run`, `npm run enrich:books` (a few dozen
      ISBN requests, then a search for each book with none; 5,000 a day), and
      `npm run extract`. It replaces the 2,061 Open Library rows in
      `book_details.csv`. Then decide the `hardcover` rows in
      `book_review.csv`, write `pick` on one row per book in
      `etl/data/hardcover_review.csv`, and run `enrich:books` and `extract`
      again. A compilation never matches (D-99): a collection like *Brief
      Cases* gets a `hand` row in `book_details.csv` if you want its details.
      Commit the sidecars the run writes. The same order, with what to review
      after each step: `docs/COMMANDS.md` § Refreshing the data. *Since 1.20
      (PR #168): every extract holds the books Hardcover
      doesn't know and Calibre doesn't have, and `enrich:books` still looks
      them up, so decide `etl/data/book_hold.csv` after the last extract,
      below.*
      *Settled 2026-12-01 at 1.31 (TASK-115): the owner ran it on 2026-11-30
      and again on 2026-12-01 after fixing the workbook. `book_details.csv`
      holds 4,204 `hardcover` rows and no `openlibrary` row, the 34
      `hardcover_review.csv` picks are made, and every `book_review.csv` row
      is decided (201 `separate`, 10 `merge`) → done; the sidecars are
      committed with 1.31.*
- [x] After 1.20 merges and 1.14b's real run above, decide the books held in
      `etl/data/book_hold.csv` (from TASK-031, PR #168).
      Each is a workbook book Hardcover doesn't know and Calibre doesn't have:
      until you write `keep` it is no book, with no status, plan or release
      row. 181 were held on 2026-10-30, before the full run (100 of them on
      your to-read lists); the run will match some. `lookup` shows the search
      tried. For a typo, fix the title or author in `Books.xlsx` (or `merge`
      its `book_review.csv` row), then `npm run enrich:books`; for a book you
      want as it is, `keep`; then `npm run extract`.
      *Settled 2026-12-01 at 1.31 (TASK-115): after the run and the workbook
      fixes, 15 of the 181 are still held (unpublished *Coming Out* titles,
      five Dresden short stories, *White Sand* and three Stephen King titles).
      The owner leaves all 15 undecided, so none loads, and will add any
      wanted in the app after the switch. A book added to `Books.xlsx` before
      the final extract is re-checked there → `docs/tasks/TASK-061-books-cutover.md`
      § Context.*
- [x] After 1.18b merges, settle what Calibre's groupings showed (from TASK-032,
      PR #162):
      - Decide the 181 rows in `etl/data/calibre_missing.csv`: workbook books
        Calibre doesn't have. `keep` keeps one out of Calibre; adding it to
        Calibre clears its row at the next `npm run calibre` and `npm run extract`.
        *Since 1.20 (PR #168): all 181 moved to
        `book_hold.csv`, the item above, because none has a Hardcover row yet.
        A book stays in `calibre_missing.csv` only once Hardcover knows it.*
      - Read the new `unresolved.csv` rows after `npm run extract`:
        - Seven workbook universe memberships Calibre doesn't share. *White
          Sand* Vols. 1–3, *White Sand* and *Horneater* aren't in Calibre;
          *The Lightning Theif* (a typo in the Riordanverse tab) and *The Sun
          and the Stars* aren't either.
        - *Of Kings and Killers* / *Of Killers and Kings* and *Of Dawn and
          Darkness* / *Of Darkness and Dawn* are two Calibre books each, merged
          into one Ledger book in `book_review.csv`. Merge them in Calibre, or
          separate the rows.
        - *Wars of Light and Shadow* and *War of Light and Shadow* are two
          series in Calibre, so one subseries sits under both.
        - *The Sunlit Man* has a `#subseries` but no series in Calibre.
      *Settled 2026-12-01 at 1.31 (TASK-115): the 181 went to `book_hold.csv`
      (the item above). The 71 rows `calibre_missing.csv` lists now are books
      Hardcover knows and Calibre lacks; extract only rewrites that list, so
      their decision changes nothing a load carries, and they stay the
      owner's Calibre worklist. Of the `unresolved.csv` rows, *The Lightning
      Theif* and *The Sun and the Stars* are gone; *White Sand* Vols. 1–3 and
      *Horneater* are still reported and stay out of Calibre; the four Will
      Wight books load as four (their merge rows are gone); Calibre has one
      *Wars of Light and Shadow* series; and *The Sunlit Man* has no
      `#subseries` → done.*
- [x] After 1.18c merges, fix four stray genres in Calibre's `#genre` (from
      TASK-033, PR #164). Each loads as a top-level genre today:
      - `l` on *Everything Is Tuberculosis* (John Green), and `i` on *Patterns
        of Evidence: The Exodus* (Timothy P. Mahoney): one letter each.
      - `Ecomonics` on 37 books and `Scie` on one: likely `Economics` and
        `Science`.
      Correct them in Calibre, then run `npm run calibre` and `npm run extract`.
      *Settled 2026-12-01 at 1.31 (TASK-115): no book in `calibre_books.csv`
      has `l`, `i`, `Scie` or `Ecomonics` as a genre or tag → done.*
- [x] Reword roadmap 1.19's **Check:** if you want it to match what was built
      (from TASK-038, PR #179). It says comics *Add* is
      "enabled in all three navs"; at the plan gate you settled that as the two
      bars that draw medium items, the tablet rail and the sidebar. The phone's
      media bar draws no medium items, and its add is the thumb bar's
      *+ Add issues* (D-107). The Check line is yours to change.
      *Settled 2026-11-30 at 1.31 (TASK-115): reworded to the tablet rail and
      the sidebar → PR #373.*
- [x] In the design tool, change `design/STYLE_GUIDE.md` § 9 (*a number you step*):
      the number is typed as well as stepped (a button that opens a numeric
      input), and a held − or + repeats. It still says "rather than type"; D-123
      governs until you do (from TASK-053, PR #202).
      *after the switch:* a design-tool change to a protected file; D-123
      governs meanwhile and nothing the final load carries depends on it → 1.26b.
      *Done, verified 2026-12-15: § 9's Stepper was rewritten in the design tool
      (MR-D18, task 2.0b), "typed or stepped: both are first-class", with a held
      − or + repeating; "rather than type" is gone. One of 1.26b's four.*
- [x] Run `npm run enrich:books` (the real run), then `npm run extract`, and
      commit the sidecars on a branch: until then the committed
      `book_details.csv` holds 1.14b's edition-first counts in `page_count`
      (98 rows), which now load ahead of Calibre's `#pages`, and its 2,000
      `openlibrary` rows give no count (D-130). 1.14c's dry run already cached
      every answer, so the run makes few requests, if any (from TASK-057,
      PR #217).
      *Settled 2026-12-01 at 1.31 (TASK-115): the full run rewrote
      `book_details.csv` with 4,204 `hardcover` rows and no `openlibrary`
      row → done; committed with 1.31.*

- [x] Check what the UI verifier left on the development database (from
      TASK-059, PR #222). During its walk a scripted forced click saved
      *A Court of Wings and Ruin* (Listening, started 3 Nov) as Read today; it
      could not reproduce this with a normal Cancel. It was undone through
      `DELETE /api/progress/book` (the `read_events` row 183 is gone), but the
      finish had set the *A Court of Thorns and Roses* series follow to
      `reading`, and the verifier put it back to `tracking` by guess. Confirm
      Wings and Ruin is Listening with start 3 Nov and no finish, and that the
      series follow is what you had (`tracking` or otherwise); restore from
      your own record if not.
      *Settled 2026-11-30 at 1.31 (TASK-115): done, dropped on the owner's
      word. Development is disposable and is rebuilt from the extract
      (CLAUDE.md), so nothing carries the verifier's guess forward.*

- [x] Fix the stray top-level genres in Calibre (from TASK-088, PR #252):
      `l`, `i`, `Scie` and `Ecomonics` are typos or fragments of a genre
      path, and since 4.5 every top-level genre a book has is a Library chip
      (`Ecomonics` shows today; `l`, `i` and `Scie` will once their books are
      listed). Correct them in Calibre, then `npm run calibre`, `npm run
      extract` and the load your usual sitting uses.
      *Settled 2026-12-01 at 1.31 (TASK-115): fixed in Calibre; none is in
      `calibre_books.csv` now, and the final load carries the corrected
      genres → done.*
- [x] Have a session fix a flaky test on a `fix/` branch (from TASK-088,
      PR #252): `test/reading-log.test.tsx` › *two reads: All reads (2)…*
      waits a fixed 25ms for the lazily loaded reads list (`openReads`), and
      under the full suite's load the list isn't there yet (`list()` is null
      at :680); it passes alone. Waiting for the list (`vi.waitFor`) fixes it.
      *Settled 2026-11-30 at 1.31 (TASK-115): `openReads` now waits for the
      list → PR #372 (`fix/reading-log-flaky-wait`).*
- [x] Reword roadmap 4.5b's first bullet (from TASK-090, PR #259): it still
      says *`books.genre` for a book with none*, a column 4.5 (TASK-089)
      dropped. On deck now puts a book with no Calibre genre in a last
      *No genre* section with no chip, and a chosen genre hides it. Roadmap
      item text isn't edited on a task branch, so the line is yours to change.
      *Settled 2026-11-30 at 1.31 (TASK-115): reworded to the *No genre*
      section → PR #373.*
- [x] Set up the Calibre sync, `npm run calibre:sync` (from TASK-082, 4.4,
      PR #267). In Calibre: create two columns
      (Preferences → Add your own columns): `#ledger_status` (text) and
      `#owned` (comma-separated text, like tags); a missing one is named and
      skipped. Turn on the content server (Preferences → Sharing over the net:
      *Start server automatically*, port 8080) and, under *Advanced*, *Allow
      un-authenticated local connections to make changes*, so the sync can
      write while the Calibre window is open. In `.env`, set
      `CALIBRE_SYNC_URL` to the app the sync should talk to (empty is local
      `npm run dev`); see `.env.example` and `docs/SERVICES.md`. Run it once by
      hand against the dev app with Calibre closed, then open Calibre:
      `#ledger_status` and `#owned` match the Ledger. Then register the weekly
      run and the desktop shortcut once: `powershell -NoProfile
      -ExecutionPolicy Bypass -File scripts/calibre-sync-schedule.ps1
      -Shortcut` (re-running replaces the task; its log is
      `%LOCALAPPDATA%\Ledger\calibre-sync.log`).
      *Settled 2026-11-30 at 1.31 (TASK-115): not set up yet (no sync log on
      2026-11-30); the setup comes before the held sync run 1.26 needs, so it
      is a cutover step, with these steps → TASK-061 § Context.*
- [x] At the books cutover (1.26), set `CALIBRE_SYNC_READS=true` in the env
      file the sync uses (from TASK-082, 4.4, PR #267): until then the sync writes no
      `#read` or `#read_date` into Calibre, because extract still loads
      Calibre's reads (D-87) and a read the Ledger lacks would clear Calibre's.
      *Settled 2026-11-30 at 1.31 (TASK-115): a step of the switch itself,
      already noted there (from TASK-082, PR #267) → TASK-061 § Context; D-196.*
- [x] Decide the workbook's *Coming Out* rows in `etl/data/book_hold.csv` (46
      of them): extract's 1.20 hold keeps every one off the `books` table, and a
      held book loads no `releases` row, so `/books/releases` lists nothing after
      a load (dev, 2026-11-17: 0 `releases` rows) and `docs/cutover-parity.md`
      § `Coming Out` ("Loaded as `releases`") isn't true yet. `keep` on a row
      loads the book and its release on the next extract (from TASK-099, 5.7,
      PR #285).
      *Settled 2026-12-01 at 1.31 (TASK-115): the full run matched most of
      them, and the extract now writes 20 `releases` rows. The 11 *Coming
      Out* books still held (six titles, five Dresden short stories) are
      unpublished; the owner leaves them undecided and will add any wanted in
      the app after the switch → done.*
- [x] Check the **Claude PR review** workflow's token and usage. On PR #315 it
      failed twice (once rerun) after under a second with no cost
      (`result is_error:true`, `modelUsage: {}`), the way an expired
      `CLAUDE_CODE_OAUTH_TOKEN` or a spent allowance fails. PR #313's first run
      failed the same way; other PRs' runs passed. It isn't a required check,
      so nothing is blocked (from TASK-121, 3.4c, PR #315).
      *Settled 2026-11-30 at 1.31 (TASK-115): done; its last ten runs
      (2026-11-28 to 2026-11-30, through PR #371) all passed.*
- [x] Let the **ui-verifier** sign in under auto mode. In TASK-119's walk
      (PR #318) the permission classifier refused its read of `APP_PASSCODE`
      from the worktree's `.env` ("Unauthorized Access"), even after you
      approved it in the session, because a subagent can't see that
      approval. The walk ran only once the main session signed in and handed
      it a session token. A permission rule for that one read (for example
      `PowerShell(Select-String -Path *\.env -Pattern ^APP_PASSCODE=*)` in
      `.claude/settings.local.json`), or a sign-in helper the agent may run,
      would let the next walk start on its own (from TASK-119, 3.5b, PR #318).
      *Settled 2026-11-30 at 1.31 (TASK-115): done on the owner's word: the
      main checkout's `.claude/settings.local.json` allows exactly
      `Select-String -Path .env -Pattern '^APP_PASSCODE='` (and `*.env`), and
      `.claude/project/ui-verifier.md` tells the agent to use that command.*

- [x] Make a books shelf on live (Books → Shelves → New shelf, any name)
      before `LIGHTHOUSE_MODE` goes back on. The `shelf` route measures the
      first shelf `/books/shelves` lists, and each preview copies live: with no
      shelf there, every measured run fails `shelf` as not measured and turns
      the Lighthouse gate red. 0.14c measured it on a shelf made on its own
      preview (from TASK-114, 0.14c, PR #319). Now it blocks 0.13 too: PR
      #332's run 45328350484 failed `shelf` as not measured, and its second run
      waits on a shelf. Claude couldn't make one on the preview, because the
      preview's passcode is the repo secret, not `.env`'s (from TASK-133, 0.13,
      PR #332).
      *after the switch:* `LIGHTHOUSE_MODE` is unset, so no measured run waits
      on it, and the final load would wipe a shelf made now → 1.26b.
      *Done, the owner says, 2026-12-15: a shelf is on live. One of 1.26b's four.*
- [x] Before the Release that carries migration 0035 (from TASK-132, 6.19,
      PR #333): *metadata pending* is now `hardcover_id IS NULL`, and the
      column that kept up to 2,000 live books out of it goes. Those books
      (known only by 1.14's Open Library id) turn pending, and `Cover` /
      `RowCover` draw the dashed pending box ahead of a cover the book has
      (about 1,750 such books on the 2026-11-23 extract). Give them Hardcover
      ids first: the real `npm run enrich:books` run above, then extract and
      a rebuild (production is rebuildable until cutover), or the 4.2
      backfill on live. Then decide whether a pending book with a known
      cover should draw it (a 4.3 question; today pending wins). Run the
      Release at a quiet moment: between its migrate and promote steps the
      old build still reads the dropped column, so book pages error briefly
      (the same window 0027 had).
      *Settled 2026-11-30 at 1.31 (TASK-115): 0035 isn't live yet (the last
      Release, 2026-11-23, came before PR #333); it goes out with the
      cutover, after the full run is in the final extract, at a quiet moment,
      and the pending-cover question rides with it → TASK-061 § Context.*
- [x] Delete `etl/.openlibrary-cache.sqlite` from your main checkout (from
      TASK-132, 6.19, PR #333). Nothing reads it, and `.gitignore` no longer
      lists it, so it shows as untracked until it goes. Never commit it.
      *Settled 2026-11-30 at 1.31 (TASK-115): done; the file is gone from the
      main checkout (checked 2026-11-30).*

- [ ] After 0.13 merges, run its Check's throwaway branch: from `main`, add a
      client import of 5 KB or more, *compressed* (JS counts as transferred),
      to `/books` (or `/books/status`, `/book/[id]`: only those have more than
      5 KB of room under their own-JS ceilings, so elsewhere the ceiling fails
      too and the label can't turn it green). Open a PR, run
      `gh workflow run lighthouse.yml --ref <branch>`: the job should fail
      naming that route's JS growth over main's baseline (PR #332, unless
      another measured PR merged since). Add `perf-growth`: a
      `rejudge` run should re-run that run's `report` job green, with no push
      and no new measure jobs. Then close the PR and delete the branch. The
      Lighthouse workflow is enabled and the label exists since 2026-11-24
      (from TASK-133, 0.13, PR #332).
      *after the switch:* it proves a Lighthouse gate that is switched off
      today, and nothing the final load carries depends on it → 1.26b.
- [x] In the design tool, update `design/STYLE_GUIDE.md` §14.5 (Tablet) to D-190:
      in a short window the rail scrolls only the medium's screens (the well,
      Inbox, Progress and the foot stay), and under 740px tall the whole rail
      scrolls, with no scrollbar. It still says *Below about 1010px tall the
      middle scrolls and the foot stays*; the file is protected, so Claude
      can't edit it (from TASK-149, 6.25, PR #356).
      *after the switch:* a design-tool change to a protected file; D-190
      governs meanwhile and nothing the final load carries depends on it → 1.26b.
      *Done on the owner's word, 2026-12-16 (the design tool closed 2026-12-14): § 14.5's rail note now says D-190's rule, `docs/design-catch-up`. Three of 1.26b's four; the `perf-growth` drill waits for the next checklist review.*
- [x] Decide whether production's Neon compute should keep scaling to zero.
      After five idle minutes the compute suspends, and the next screen waits
      about a second (0.7–1.2 s on development, whatever the page) for it to
      wake: the *some db calls seem to take a second* of 0.14f's intake.
      Warm, every books page spends under 100 ms on its queries
      (`docs/perf/books-server-timing.md`). Keeping it awake is a Neon
      setting (the compute's scale-to-zero, where the plan allows turning it
      off) and costs compute hours; leaving it is free (from TASK-150, 0.14f,
      PR #369).
      *Settled 2026-11-30 at 1.31 (TASK-115): done, decided by the owner:
      keep scaling to zero (free); nothing to change.*
- [x] Decide how ui-verifier signs in for a local walk. Its sign-in step
      (`.claude/kit.json` `ui.auth`) reads `APP_PASSCODE` from `.env`, and the
      auto-mode permission classifier blocked that read, so TASK-165's walk
      didn't run (you chose CI and your preview walk instead). Either add a
      permission rule that allows that one read, or sign in once in the
      Playwright MCP browser before a walk. TASK-166's walk will hit the same
      block (from TASK-165, 6.27, PR #371).
      *Settled 2026-11-30 at 1.31 (TASK-115): done, the permission rule, as
      the item above says.*
- [x] Decide whether the comics run list's count line should match the books
      Library's. It still reads *2 of 5 shown* (`src/app/comics/runs/page.tsx:25`,
      which the copy pass marked as nothing to change), while the Library now reads
      *Showing 2 of 5. Search or filter to narrow the list.* (copy-pass row 51). If
      yes, it is a one-line change with a row added to `docs/review/copy-pass.md`
      (from TASK-166, 6.27, PR #411).
      *after the switch:* a wording choice on a comics screen; nothing the final
      load carries depends on it → 1.26b.
      *Settled 2026-12-16: yes, without the search hint (the run list has no
      search): "Showing 2 of 5." while a filter narrows it, "5 shown" with none →
      copy-pass row 129, `fix/comics-runs-count-line`.*
- [x] In the design tool, apply the copy pass to the protected design files that
      still draw old wording on no built screen, or that no row cites: the comics
      caught-up ledes in `design/Ledger Feel Review.dc.html:449` and
      `design/LedgerDesktop.dc.html:185` still end *Nothing's on the go, and
      that's fine.* (row 21 cut it from the books card), and frame A6 in
      `design/MR-A-Navigation-1.dc.html:22` still has the old medium-sheet footer
      (row 128 now reads *Opens the last medium you used, unless set in Settings →
      Start on.*) (from TASK-166, 6.27, PR #411).
      *after the switch:* a design-tool change to protected files; the app and
      `design/mockups.html` already read the new wording, and nothing the final
      load carries depends on it → 1.26b.
      *Done on the owner's word, 2026-12-16: both comics caught-up ledes lose the aside, and A6 (dark and light) reads row 128's footer, `docs/design-catch-up`.*
- [x] **Create the TMDB account and set `TMDB_API_KEY`** in `.env` and in Vercel
      (Production, and Preview to search on a preview) before 8.2's search can
      answer: themoviedb.org → Settings → API, the API key or the API Read Access
      Token (either works, D-215). Until then the client answers `unconfigured`
      and asks nothing (`docs/SERVICES.md` § TMDB) (from TASK-183, 8.1, PR #425).
      *after the switch:* Watch (Phase 8) needs it, nothing the books cutover's
      final load carries does → 8.2.
      *Done, the owner says, 2026-12-15: set in Vercel; `.env` has it too.*
- [x] **Bring the development database up to date** when you next want
      `npm run dev` to work: `/books` and the Library fail there with
      `relation "quarter_planned" does not exist` and `relation "listed_level"
      does not exist` (migration 0042 and TASK-220's view are not applied), so
      ui-verifier could not walk TASK-221. `/watch` and Watch's search fail there too, with
      `relation "titles" does not exist` (migration 0043, the watch schema, is not applied), so
      ui-verifier walked TASK-185 against a server on the test database instead. `npm run db:migrate`, then
      `npm run db:views`; each asks first (CLAUDE.md) (from TASK-221, 5.39, PR #433; and TASK-185, 8.2, PR #437).
      *after the switch:* the development database is disposable and nothing
      the final load carries depends on it → 1.26b.
      *Ticked on the owner's word, 2026-12-15; not run yet: the owner runs `npm run db:migrate`, then `npm run db:views`.*
- [x] **Redraw frame B16's runtimes in the design tool**: `design/MR-B2-Watch-screens-1.dc.html`
      (protected) writes a film's length *1 h 49*, *2 h 0*, while roadmap 8.3 and the app write *2h 49m*
      (other frames already draw *2h 46m*), so the frame reads the roadmap's form (from TASK-187, 8.3,
      PR #444). *after the switch:* a design-tool change to a protected file; nothing the final load
      carries depends on it → 8.3.
      *Done on the owner's word, 2026-12-16: every watch frame, not only B16 (all four `MR-B` files drew `1 h 49`, 112 lengths), now writes the app's `runtimeWords` form (`1h 49m`, `2h`), `docs/design-catch-up`.*
- [x] **Decide what to do with the `AGENTS.md` that `next dev` writes**: Next 16.5's
      `experimental.agentUpgrade` writes an untracked `AGENTS.md` (upgrade reminders) at the root of
      any checkout that runs `next dev`, so each new worktree shows it as an untracked file, and the
      test auditor refuses to start on a tree that isn't clean. Either set `experimental.agentUpgrade: false`
      in `next.config.ts`, or add `/AGENTS.md` to `.gitignore` (from TASK-187, 8.3, PR #444).
      *after the switch:* tooling only; nothing the final load carries depends on it → 1.26b.
      *Done, verified 2026-12-15: `next.config.ts` sets `experimental.agentUpgrade: false`
      (PR #452). Roadmap 0.18 stays open: its Check also wants a test that pins the key.*
- [x] **Re-register the Calibre sync as a nightly run** once 4.4d is merged (D-224): run
      `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/calibre-sync-schedule.ps1`
      once on your PC. It replaces the weekly *Ledger Calibre sync* task with a nightly one at 03:00
      (`-Time HH:mm` for another hour) that runs a night missed while the PC was asleep or off as
      soon as it's on again. Then `schtasks /Query /TN "Ledger Calibre sync" /V /FO LIST` reads
      *Schedule Type: Daily* and *Start Time: 3:00:00 AM* (from TASK-255, 4.4d,
      PR #473).
      *after the switch:* only when the sync runs on your PC changes; nothing the final load
      carries depends on it → 4.4d.
      *Done, verified 2026-12-15: `schtasks` reads Schedule Type *Daily*, Start Time *3:00:00 AM*;
      its last run, 2026-12-15 03:00, returned 0.*

- [x] **Draw the dashboard's check-for-new-seasons line in the design tool** (from TASK-203, 8.9,
  PR #491): frames B1–B6 omit the grey *Checked 3 days ago · Check for new seasons* line, so it is
  built as the quietest line in the side column, under *2026 so far* (noted under `watchlistpage` in
  `design/mockups.html`). When the frames are next redrawn, add it where you want it; the foot on
  `/watch/status` (B7, B15) and the sheet's *New seasons* row are as drawn or follow B2's rows.
  *after the switch:* a design-tool change to protected frames; watch isn't part of either
  cutover → 8.9.
      *Done on the owner's word, 2026-12-16: B1–B6 and B2s (dark and light) draw `Checked 3 days ago · Check for new seasons` under 2026 so far, as B7's foot draws its line, and the page's notes and `mockups.html` say so, `docs/design-catch-up`.*

- [x] **Set `MUSICBRAINZ_CONTACT`** in `.env` and in Vercel (Production, and Preview to search on a
      preview) before 9.2's search can answer: an email address or a URL MusicBrainz can reach you at,
      which its User-Agent rule requires. It isn't secret, but the repo is public, so it is a setting
      and not code. Until then the client answers `unconfigured` and asks nothing
      (`docs/SERVICES.md` § MusicBrainz) (from TASK-229, 9.1, PR #502).
      *after the switch:* Music (Phase 9) needs it; nothing either cutover carries depends on it → 9.2.
      *Done on the owner's word, 2026-12-18; `.env` holds a value.*

- [ ] **Bring the development database up to date** when you next want
      `npm run dev` to open a book: migration 0057 (`book_copies`) is not applied
      there, so ui-verifier walked TASK-281 against a server on the test database
      instead. `npm run db:refresh` copies production, then migrates and applies
      the views; or `npm run db:migrate`, then `npm run db:views`. Each asks first
      (CLAUDE.md) (from TASK-281, 5.53, PR #516).
      *after the switch:* the development database is disposable and nothing
      either cutover carries depends on it.
- [x] Decide whether Claude's ui-verifier may read `APP_PASSCODE` when it runs
      in a worktree. A deny rule on `.env` blocked it, so it could not walk the
      dev server; until then the preview walk is yours alone (from TASK-299,
      PR #527).
      *Settled 2026-12-26: yes, but not from `.env`, whose deny rule stays. It
      reads `.ui-passcode`, a gitignored file you make that holds the
      `APP_PASSCODE` line alone; make it again if the passcode changes.*
- [ ] Look for planned rereads left behind on books you later set to To read or
      DNF, from before 5.32 took them off for you. In Neon's SQL editor, on
      production: `SELECT p.book_id, p.period, s.status FROM reading_plan p JOIN
      book_status s USING (user_id, book_id) WHERE p.reread AND s.status IN
      ('to_read', 'dnf')`. No rows means nothing to do. A reread you had
      started and then stopped is kept on purpose (D-274). Any other row is
      yours to decide: Claude deletes nothing from `reading_plan` without your
      word
      (from TASK-314, 5.32, PR #548).
      *after the switch:* a leftover row only holds a place in its quarter, and
      nothing either cutover carries depends on it.

- [ ] **Set up GitHub for auto-merge** (D-287, [AUTO-MERGE.md](AUTO-MERGE.md)).
      *after the switch:* it only affects how PRs merge, not the app. Create a
      GitHub App on the account, installed on this repo only, with read and
      write on Contents, Pull requests and Issues. Add its Client ID as the
      variable `MERGE_APP_ID` and its private key as the secret
      `MERGE_APP_KEY`. Then set the variable `AUTO_MERGE` to `report`: the
      gate says on each PR what it would do, and merges nothing.
- [ ] **Get ready to run lanes** (D-287). *after the switch:* it is about your
      PC and phone, not the app. Update Claude Code to 2.1.348 or later, which
      can report when a usage limit resets. Install the GitHub mobile app and
      turn on its push notifications.
- [ ] **Turn on upkeep** (D-289, [UPKEEP.md](UPKEEP.md)). *after the switch:* it
      changes nothing in the app. Add the repo variable `UPKEEP`
      with the value `on`: Dependabot's small updates then merge themselves,
      and a check for unused things and slow CI runs every Monday.
      Then GitHub → Insights → Dependency graph → Dependabot → *Check for
      updates* on the root `package.json`: it has to read the new
      `dependabot.yml` without an error.
- [ ] **Start each upkeep job once** (D-293, D-295, [UPKEEP.md](UPKEEP.md) § Claude
      jobs). *after the switch:* it changes nothing in the app. While no lane runs,
      `npm run lane -- --job <name>` for `debt`, `speed`, `lanes`, `app` and
      `architecture`, and for `cleanup` once the **Upkeep** issue has an entry
      (`docs` has had its run). Merge the PR, or close it if it isn't good enough.
      After one that went well, a running lane starts that job by itself.

## Approvals from follow-ups

Planning-doc edits and candidate decisions waiting for your yes
(`workflow.decisions` is `propose`). Tick one, or say "approve <item>" in a
session, and that session or the next `/track-follow-ups` run makes the change
and notes where it went.

- [ ] Add a roadmap item (next free ID in phase 6, with a **Check:** for you to agree) (from TASK-412, 6.100, PR #764;
      SA-92's last part): after *Try again* on a page, pressed by keyboard, the page's heading takes focus. Today focus
      is on nothing. It reaches every `error.tsx`
      *after the switch:* only where the keyboard's focus lands; nothing in the final load depends on it
- [ ] Record a decision in `docs/review/decisions.md` (next free D-n, amending D-148 (5), following D-210
      and D-211) (from TASK-315, 5.34b, PR #558): *Even out the quarters* is off, with the day the last quarter opens, while any
      quarter of the year isn't open yet. Rejected: evening out over the open quarters only (it takes books out
      of quarters already planned)
      *after the switch:* the rule is built and written in the plan of TASK-315; only recording it waits, and
      nothing in the final load depends on it
- [ ] Record a decision in `docs/review/decisions.md` (next free D-n, amending D-148 (5), following D-224)
      (from TASK-317, 5.45b, PR #561): *Even out the quarters* counts a book in hand you didn't plan. Its words
      left stay in the quarter you're in and the planned books are spread so the four totals come out even with
      it; one bigger than a quarter's share has that quarter to itself. A book finished unplanned doesn't join
      the quarter's read count. Rejected: spreading the planned books as before and adding its words after
      *after the switch:* the rule is built and written in the plan of TASK-317; only recording it waits, and
      nothing in the final load depends on it
- [ ] Record a decision in `docs/review/decisions.md` (next free D-n, following D-224)
      (from TASK-318, 5.45b, PR #566): a book in hand you didn't plan is drawn first in the quarter you're in,
      as a grey link to the book, on the strip, the rail and the quarter list. It has no hue, is never hatched
      or ringed, and never shares a stack with planned books. Rejected: a button that opens the picker (it has no
      plan row to move), and hatching it past the rule (amber is a decision, and it has none to make)
      *after the switch:* the rule is built and written in the plan of TASK-318; only recording it waits, and
      nothing in the final load depends on it
- [ ] Record a decision in `docs/review/decisions.md` (next free D-n, amending D-252's "a difference is shown")
      (from TASK-293, 5.57, PR #536): on *Coming out*, a typed date's row doesn't show Hardcover's when
      Hardcover's has already passed and yours hasn't, or when it is only the year of the day you typed
      *after the switch:* the rule is built and written in the plan of TASK-293; only recording it waits, and
      nothing in the final load depends on it
- [x] Record a decision in `docs/review/decisions.md` (next free D-n, amending `docs/04-design.md` § 5's
      "Cells are links") (from TASK-197, 8.7, PR #484): a telescope cell narrower than the UX floor's 24px
      target is not a link. The watch dashboard's Position card draws each rail as an ordered list whose
      cells carry a screen-reader name ("Andor, watching now, 1 of 2 seasons watched"), and the ladder
      under the rails carries the one link (the show). Rejected: cells as `<a href>` (a 14–18px cell fails
      axe's target-size and § 10's floor) and a hit area wider than the cell (it overlaps the next cell).
      Roadmap 2.5b's comics telescope draws its cells as links, so its plan settles the same question.
      *after the switch:* a line in the decisions log and § 5's sentence; the code and the 2.5 note in
      `docs/05-roadmap.md` already say it, and no load depends on it.
      *Approved 2026-12-15 → D-234 and `docs/04-design.md` § 5.*
- [x] Record a decision in `docs/review/decisions.md` (next free D-n) (from TASK-204, 8.9, PR #448): where
      to watch records each refresh in `title_provider_checks(title_id, region, fetched_at)` beside
      `title_providers`, both stamped with the refresh's one `now()`, so a title TMDB lists nowhere is dated
      too, and a snapshot's date is its check's. Rejected: a `titles.providers_fetched_at` column (`titles`
      keeps TMDB's detail read, with its own `fetched_at`, and has no region) and a sentinel provider row.
      An answer with no `results` object is a failure and empties no snapshot.
      *after the switch:* a line in the decisions log; the code, migration 0048 and data model § 4.1 already
      say it, and no load depends on it.
      *Approved 2026-12-15 → D-235.*
- [x] Record a decision in `docs/review/decisions.md` (next free D-n, amending D-183) (from TASK-216,
      5.36, PR #442): when a finish puts the series' next book On deck (D-218), the finish toast's one chip
      is *On deck: <title>* and every *Now reading* chip goes behind *+N · Follow…*; taking the book back
      off hands the toast's slot back to the narrowest *Now reading* chip. The owner chose this placement at
      TASK-216's plan gate; D-183 says the toast keeps one *Now reading* chip.
      *after the switch:* a line in the decisions log; the code and `finishoffer`'s notes already say it.
      *Approved 2026-12-15 → D-236 (D-183 notes it).*
- [x] Record a decision in `docs/review/decisions.md` (next free D-n, amending D-189) (from TASK-170,
      5.23, PR #400): the plan sheet's search also matches a book's series and universe names, so it no
      longer lists only the Library search's matches; title and author matches come first, then series
      matches in position order, then universe matches in the universe's reading order; at most 20, with
      no word that there are more.
      *after the switch:* a line in the decisions log; the code and 5.23's entry already say it, and no
      load depends on it.
      *Approved 2026-12-15 → D-237 (D-189 notes it).*
- [x] Update `docs/03-data-model.md`'s views and tables lists (from TASK-174, 5.27, PR #398; D-204): the table
      `quarter_keep` (*Keep it* for the quarter you're in, keyed by period, no `user_id`), and the functions
      `quarter_pace_on(p_today)` (what is left against what the days left hold) and `quarter_rest_on(p_today)`
      (the books past it, *Move the rest…*'s).
      *after the switch:* a line of prose; the code and D-204 already say it, and no load depends on it.
      *Approved 2026-12-15 → `docs/03-data-model.md` § 3 (`quarter_pace_on`, `quarter_rest_on`) and § 4.1 (5.27's `quarter_keep`).*
- [x] Update `docs/03-data-model.md` § the views table, `plan_capacity`'s row (from TASK-168, 5.21, PR #395; D-203):
      after "a quarter a quarter of it", add "; the year and quarter you're in count the days left, today
      included, plus the words already read there (`plan_capacity_on(p_today)`; `plan_overage_on` likewise)".
      The row still describes the whole-period rule only.
      *after the switch:* a line of prose; the code and D-203 already say it, and no load depends on it.
      *Approved 2026-12-15 → `docs/03-data-model.md` § 3, `plan_capacity`'s row.*
- [x] Record a decision in `docs/review/decisions.md` (next free D-n, extending D-231) (from TASK-194, 8.5,
      PR #493): the franchise page's progress is a parent's own titles plus its children's, each title
      counted once, read from a new view `franchise_tree_progress`; `franchise_progress` keeps counting a
      franchise's own titles only, so Position (D-179) and a child group's own header are unchanged. The
      *Create* / *Join* offer on adding a film is an inline line under the added film (not a toast), with
      Undo restoring the offer. Deleting a franchise and naming eras are not built (roadmap 8.5 has neither).
      *after the switch:* watch isn't part of either cutover; the code and the task file already say it,
      and no load depends on the record.
      *Approved 2026-12-15 → D-239 (D-231 notes it).*
- [x] Update `docs/03-data-model.md` § 2.5b and § the views table (from TASK-194, 8.5, PR #493): name
      `franchise_tree_progress` beside `franchise_progress` ("a franchise and its children, each title once;
      the franchise page's headline"). The code (`etl/views.sql`) already says it.
      *after the switch:* a line of prose; the view is code, and no load depends on the note.
      *Approved 2026-12-15 → `docs/03-data-model.md` § 2.5b and § 3.*
- [x] Amend TASK-123's AC-5 (from TASK-123, 5.17b, PR #313; owner, 2026-11-20, kept 32px at
      the gate): "the chips are named toggles of at least 44px on a phone" becomes "at least
      32px tall on a phone (design § 10, small buttons), 24px elsewhere". The build and its
      floor test already hold 32px, as every *Add to* chip does (`.addto .chip`). Also say whether
      § 10's "hit area expanded to 44px" is required of these chips: none of the *Add to* chips
      has one today, and the floor test doesn't check it.
      *Settled 2026-11-30 at 1.31 (TASK-115): done, no amendment needed:
      TASK-123 is Done and was accepted at 32px; whether the chips take a
      44px hit area is a question for → roadmap 6.34.*
- [x] Reword the 5.15 row of `docs/03-data-model.md` § 4 (from TASK-127, 5.15,
      PR #304, D-166): `parked_on` is "written by `saveBookStatus` on entering
      Parked and cleared on leaving it", and now an add that unparks a Parked
      book (`promote`) clears it too, and the undos of an add and of leaving
      Parked put it back; the same row's "set only on a book To read, Reading
      or Listening" gains the review's *Unlisted*, which sets `unlisted` from
      Parked only (D-86 amended).
      *Settled 2026-11-30 at 1.31 (TASK-115): approved and written →
      `docs/03-data-model.md` § 4, the 5.15 row (D-166).*
- [x] Amend D-120 in `docs/review/decisions.md` (from TASK-105, 5.12, PR #300):
      the phone's tab row is now the medium's enabled items, then every item of
      the global group (*Inbox*, then *Progress*), not *Inbox* alone. Record a
      new row (next free D-n from `.claude/scripts/next-id.ps1`) and add
      "Amended by D-n" to D-120's row, the only edit to an old row.
      *Settled 2026-11-30 at 1.31 (TASK-115): done already → D-178, which
      amends D-120's tab row (the across-media tail) and is noted on D-120.*
- [x] Record a decision in `docs/review/decisions.md` (next free D-n; from
      TASK-105, 5.12, PR #300; owner, at spec review, 2026-11-20): `/progress`
      draws a *track* row with no meter, `read / total` as text only, because
      D-29 forbids one bar against a whole track. Roadmap 5.12's "each row an
      `.emeter`" holds for every kind but a track; its **Check:** is unchanged.
      D-29 is not amended.
      *Settled 2026-11-30 at 1.31 (TASK-115): approved and recorded → D-195.*
- [x] Record a decision in `docs/review/decisions.md` (next free D-n; from
      TASK-082, 4.4, PR #267): the Calibre sync holds the Ledger's reads back
      until the books cutover. `npm run calibre:sync` writes no `#read` or
      date read into Calibre until `CALIBRE_SYNC_READS=true` (set at 1.26),
      because before then extract still loads Calibre's reads (D-87) and a read
      the Ledger lacks would clear Calibre's. It sends every Calibre book each
      run (the route applies only what changed, so the log's *what went out*
      is complete), and the Hardcover backfill it calls afterwards is not part
      of the sync's log entry. Not chosen: writing reads from day one; sending
      only what changed since the last sync.
      *Settled 2026-11-30 at 1.31 (TASK-115): approved and recorded → D-196.*
- [x] Record a decision in `docs/review/decisions.md` (next free D-n): a lone
      plan-rail block under 24px takes its hit area's missing px from the side
      that has room, not evenly from both: the column's foot or top, or a
      neighbour's px beyond its own 24 and a px of slack (a browser's hit test
      snaps to device pixels and would take it). When neither side has room (a
      30k book between two 110k ones at 230px) it falls back to the even
      split. `hitLift` in `src/lib/plan-rail.ts` (from TASK-069, PR #237).
      *Settled 2026-11-30 at 1.31 (TASK-115): approved and recorded → D-197.*

- [x] Record a decision in `docs/review/decisions.md` (next free D-n): what is
      next in a follow (2.2d). A follow's next book is its lowest-ranked live
      book still open, a list of the statuses that count (to read, unlisted,
      no status row, reading, listening), so read, DNF and any later status
      (5.15's parking) are skipped without a view change; a book with no
      status row counts unread; one in hand at the front means no row.
      *Or keep going* lists a book once, with its narrowest reason
      (subseries, series, universe, author, shelf), never the top of the
      plan. You answered these at TASK-050's plan gate, 2026-11-09 (from
      TASK-050, PR #212).
      *Settled 2026-11-30 at 1.31 (TASK-115): approved and recorded → D-198.*

- [x] Update `docs/05-roadmap.md` line 36 (the preamble on `docs/03-data-model.md`):
      "its decisions keep their numbers, 2.1–2.21" becomes 2.1–2.22, now
      that 1.23 added decision 2.22 (from TASK-043, PR #190).
      *Approved by the owner 2026-11-03*; it waits for a `docs/` PR, because a
      task branch changes only the roadmap's ticks.
      *Settled 2026-11-30 at 1.31 (TASK-115): written → PR #373.*
- [x] Update `docs/03-data-model.md` § 2. Decisions and `docs/HANDOFF.md`
      § What each spreadsheet artifact became: the `To-Read 20XX` tabs row
      becomes "tabs before 2028; later tabs load nothing (D-70)" (from
      TASK-021, PR #97). *Approved by the owner 2026-10-20; done in
      `chore/owner-checklist-backups` (PR #106), both rows.*
- [x] Update `docs/04-design.md` § 10 (the UX floor: "the phone bar is the one
      `Comics · Books · Watch` partial") and § 11 (*Phone navigation is one
      bar*: "plus the search icon on every screen"): D-113 puts a Settings gear
      at the bar's right end, the slot Search (6.1) is drawn in. Both lines
      should name the gear, and say where Search goes when 6.1 lands (from
      TASK-045, PR #193).
      *Settled 2026-11-30 at 1.31 (TASK-115): approved and written against the
      bar as built (D-113, D-178: search left of the gear) →
      `docs/04-design.md` § 10 and § 11.*
- [x] Decide whether the batch and finish sheets' steppers move from `--raise`
      to `--sunk`. STYLE_GUIDE § 9 says `--sunk` ("32px buttons on `--sunk`");
      2.0 follows it on Settings only, scoped in `src/app/globals.css`, and
      the shared `.stepper` (and the mockups' `.stepper`) is still on
      `--raise`. If yes, drop the Settings-only rule and redraw the mockup's
      sheet frames; both are small, and the STYLE_GUIDE is protected, so the
      owner's design tool changes it if the guide is the one that should move
      (from TASK-045, PR #193).
      *Settled 2026-11-30 at 1.31 (TASK-115): done already: the shared
      `.stepper` is on `--sunk` → 6.24, PR #345.*
- [x] Record a decision in `docs/review/decisions.md` (next free D-n, amending
      D-130): an `openlibrary` row's page count is no source, and a `hand` row with no
      count takes Calibre's `#pages` (your plan-gate answers, 2026-11-09). D-130
      names neither; `.claude/rules/schema.md` and TASK-057's Plan already say
      so (from TASK-057, PR #217).
      *Settled 2026-11-30 at 1.31 (TASK-115): approved and recorded → D-199
      (D-130 marked amended).*
- [x] Record a decision in `docs/review/decisions.md` (next free D-n, like D-147
      for 2.8), amending roadmap 2.7's prose and **Check:**. The capacity card,
      Rebalance and the settled banner live on `/books/plan`, never the dashboard
      (your TASK-049 Q2 answer; `docs/04-design.md` § 12). The Check's clause
      becomes "that `/books/plan` renders `.decide.settled` rather than
      `.decide`, and the over-rule part of each block, on the plan page's rail
      and the dashboard's strip, uses `--hatch-settled`, not `--hatch`". The
      prose's "one tap from the books dashboard" and "on the dashboard and the
      plan page" become the plan page. TASK-067 built and tested it that way. If
      you want the card on the dashboard instead, say so, and it moves (from
      TASK-067, PR #248).
      *Settled 2026-11-30 at 1.31 (TASK-115): approved; the card stays on
      `/books/plan` → D-200, and 2.7's prose and Check → PR #373.*
- [x] Add a roadmap item (next free ID in phase 6, with a **Check:** for you to agree): the
      loading skeleton of Progress (`src/app/progress/loading.tsx`)
      draws its chips with `sk-chip` alone (1.85rem), but the loaded chips are 44px tall below 768px, so
      the list jumps about 14px on a phone. `sk-chip sk-dd` is the fix, as the Series and Library skeletons
      have it (from TASK-161, PR #349; found by spec-reviewer).
      *Settled 2026-11-30 at 1.31 (TASK-115): approved and added → roadmap
      6.35 (its Check is proposed, for you to agree).*
- [x] Record a decision in `docs/review/decisions.md` (next free D-n, follows D-215 and D-217) (from TASK-185,
      8.2, PR #437): Search answers a show's season count by reading TMDB's `/tv/{id}` once for each show
      result (at most ten, in parallel, no cache, D-215), because `/search/multi` carries none; the count is the
      highest numbered season, Specials aside, the bound the add itself enforces, so *Watched through* draws one
      choice per season; a show whose read fails shows no *Watched through* and adds with *none*, and never
      fails the search.
      *after the switch:* a line in the decisions log; the code and 8.2's entry already say it, and no load
      depends on it.
      *Approved 2026-12-15 → D-238.*
- [x] Update `.claude/rules/schema.md` § *A to-read book sits at one of four levels* (from TASK-225, 5.38c,
      PR #449; D-220): `reading_plan.added_at` is when a row entered its period, stamped `now()` by the plan
      helpers as a book joins a period (`placeInPlan`, `movePlan` into a period it isn't in, 5.35's carry),
      never by a reorder or *Even out*, and put back by every undo through its token's `addedAt`; a loaded row
      has none. *Recommended* reads it (`plan_suggestions`' `rec_*`). The rule the owner approved at TASK-225's
      plan gate is in `docs/03-data-model.md` § 4.1 and the task's Plan; the rules file is where the next
      writer of a plan row will look.
      *after the switch:* one sentence in the rules file; the code and the data model already say it.
      *Approved 2026-12-15 → `.claude/rules/schema.md`, after the Done planning sentence.*
- [x] Update `docs/02-architecture.md` § 5. Routes and data access (from TASK-258, 5.47, PR #475; D-227 (2)):
      the `/books/shelves` row gains "a *Sort* dropdown, *Name* first, in `?sort=` (task 5.47)", and the
      `/books/series` row "a *Sort* dropdown, *In progress first* first, in `?sort=` beside `?show=` (task
      5.47; `/books/universes` the same)". The plan approved only the `/progress` row, which PR #475 carries.
      *after the switch:* two sentences in the architecture doc; the code, the mockup and `mockups-index.md`
      already say it.
      *Approved 2026-12-15 → `docs/02-architecture.md` § 5, both rows (with `?dir=`, which the pages also read).*
- [ ] Record a decision: the book's own author typed with other punctuation, accents or capitals (*J. K.* for *J.K. Rowling*) is refused on the sheet with the spelling on file, and an add uses that spelling. An author is one slug, and renaming one would change all of their books. Say if you want a way to respell an author (from TASK-289, PR #530).
      *after the switch:* the rule is built and written in `.claude/rules/schema.md`; only recording it, or asking for
      something else, waits, and nothing in the final load depends on it
- [ ] Say whether a quarter's Undo should be refused once the quarter's order has changed since (from TASK-363, 6.76, PR #644).
      The task's AC-2 says all three lists refuse, "as today". Both shelves do. A quarter doesn't today: its Undo sends the
      book back to the place it had, and is refused only once the book has left the quarter. PR #644 keeps that and pins
      it with a test. *Keep it:* AC-2's words are corrected and nothing else changes. *Refuse:* a new roadmap item.
      *after the switch:* nothing in the final load depends on it
- [ ] Update `.claude/rules/schema.md` (*Every add flow offers search or freeform*) and `.claude/rules/ui.md` (*Every add
      surface opens on a segmented control*): both name Watch as the only add flow with search alone and *Save to
      inbox*. Music is one too, until 9.9 adds *From Spotify* and *By hand* (from TASK-231, 9.2, PR #663)
      *after the switch:* these are rules for whoever builds the next screen; nothing in the final load depends on them
- [ ] Record a decision in `docs/review/decisions.md` (next free D-n, adding to D-33 and D-178; the owner chose it in
      issue #689) (from TASK-438, 6.47, PR #693): in a window under 808px tall, the 64px icon rail (1024 to 1279px wide)
      closes up to 44px items with no gaps. The logo, Search and the medium switch stay at the top and *Settings* at the
      foot; the items between them scroll, with a short grey fade at an edge that has more, and their tooltips are drawn
      outside that box. From 808px tall it is as it was. Rejected: closer spacing alone (Books' ten items need 753px even
      then)
      *after the switch:* the rule is built and written in the plan of TASK-438; only recording it waits, and
      nothing in the final load depends on it
- [ ] Add `.css` to `testAudit.implementationExtensions` in `.claude/kit.json` (from TASK-438, 6.47, PR #693). The test
      audit runs new tests against the old code, and that list says which files count as code. A task that is mostly
      `globals.css` leaves the auditor to work it out by hand.
      *after the switch:* it changes only how tests are checked; nothing in the final load depends on it
- [ ] Add a roadmap item (next free 0.n): the merge gate never takes a cancelled CI run for the newest one (from TASK-438,
      6.47, PR #693). A push and the label `review:again` a moment apart start two CI runs in the same second. GitHub
      cancelled the one with the higher number and let the other go on. `currentChecks` in `scripts/lib/merge-gate.mjs`
      goes by the number, so it counted the cancelled run's red marks and left out the live run. The PR then stays blocked
      until something starts CI again. Proposed: a cancelled run replaces nothing while another run of the same workflow
      and event on that commit isn't cancelled, with a test
      *after the switch:* it changes only how a PR merges itself; nothing in the final load depends on it
- [ ] Add a roadmap item (next free ID in phase 6, with a **Check:** for you to agree): *Undo* pressed on a run's page,
      after leaving Add issues, shows the issue gone at once (from TASK-427, 6.111, PR #755; TASK-426's open question).
      The issue is taken back, but the page shows it until it is read again. The undo in `AddIssues.tsx` would call
      `router.refresh()` once its page has gone, and never while it is open, since `pickRun` rewrites the address and a
      refresh could lose the form. `test/metron-search.test.ts`, `test/review-table.test.tsx` and
      `test/issue-search.test.tsx` draw the page with no router and would need one
      *after the switch:* only what the screen shows until the next read; nothing in the final load depends on it
- [ ] Add a roadmap item (next free 0.n): a new browser spec file doesn't fail the shard balance check (from TASK-427,
      6.111, PR #755). A spec with no recorded time is planned at 15 s and priced at nothing by
      `test/e2e-shards.test.ts`, and `test/e2e/add-again.spec.ts` has none yet: a second such file put ten shards 3.4%
      over their mean, past the 3% allowed. Proposed: refresh `test/e2e/shard-times.json` from CI's recordings
      (`npm run e2e:plan`), and have the test price an unrecorded spec as the plan does
      *after the switch:* it changes only the tests; nothing in the final load depends on it
- [ ] Update the design docs that describe two controls' old names (from TASK-393, 6.86, PR #758). A setting's number is now
      named with its value (*45, edit minutes a day*): `design/STYLE_GUIDE.md` (the *Stepper* bullet),
      `design/mockups-index.md` (*a stepper's number is typed or held*) and the `settings` frames of
      `design/mockups.html` (*Edit words a minute* and the like). The issue sheet's button no longer has
      `aria-pressed`; its name starts with what it shows (*Read · Dec 2026, in …*): `docs/04-design.md` § *The issue
      sheet* and the mockup's issue sheet give each row a pressed toggle
      *after the switch:* only what the design docs say; nothing in the final load depends on it
- [ ] Update the sign-in note in `.claude/project/ui-verifier.md` (from TASK-403, 6.93, PR #762): the passcode file can
      hold its value in quotes, and the sign-in page refuses it with the quotes on. The note says to stop when sign-in
      refuses what the file holds. Proposed: it says to take one pair of surrounding quotes off, as the app's own reading
      of `.env` does. In this task's check the verifier did that by itself, against the note as it stands
      *after the switch:* only how a screen check signs in; nothing in the final load depends on it
- [ ] Record a decision in `docs/review/decisions.md` (next free D-n; from TASK-413, 6.101, PR #766): where a width
      shows groups in another order than the markup, CSS grid places them and `reading-flow` makes Tab follow, with no
      second copy of a control, no JavaScript reordering and no positive `tabindex`. Safari and Firefox don't have
      `reading-flow`: on a tablet there, Tab on Settings goes in the phone's order (Reading pace, Parked, Plan,
      Appearance, Data)
      *after the switch:* only a rule for later layouts; nothing in the final load depends on it
- [ ] Update `docs/05-roadmap.md`: 6.67, 6.69 and 6.100 are marked `✅`, which is the task list's mark; the
      roadmap's legend has `☑`. The upkeep script reads `☐ ☑ ◐` only, so it still counts the three as open (noticed by
      TASK-413's close-out check, PR #766). Proposed: change the three marks, nothing else
      *after the switch:* only the planning docs; nothing in the final load depends on it

---

# Closure sweep, 2026-09-20

A pass over R0–R3 against the repo as it stands, checking each review's own
pass criteria rather than its verdict. Verified by running things, not by
reading the ledger. **Verdict: not yet — four items below, then go.**

What is confirmed good: `run_ancestors` is the UNION rewrite and excludes the
target (R2-01, R2-04); `load.ps1`, `load.sh`, `rebuild.ps1` and `rebuild.sh`
all carry the `LEDGER_LIVE` guard (R2-02); `backup.yml` has `set -euo pipefail`
and a size assertion (R2-03); migration `0004` carries both precision columns
with the pairing CHECK and the `run_issues` UNIQUE (D-10, D-12); `--faint` is
`#606979` and `--faint-deco` exists (R0-08); `npx tsc --noEmit` and
`npm run lint` both pass clean; `npm run test:etl` is 36 tests, OK; every
command in CLAUDE.md's block resolves to a real script. `seed/` holds 10,285
issues / 10,822 placements / 259 runs / 1,478 books, matching CLAUDE.md,
README, HANDOFF and ARCHITECTURE.

`npm test` refuses with *TEST_DATABASE_URL is not set* — the guard behaving as
designed, and the reason the SQL and vitest suites could not be re-run here.

## Fix before the first task

- [x] **`/verify` tells the agent to write to the live database (new, HIGH).**
      `.claude/skills/verify/SKILL.md` ends with *"If the schema changed in this
      branch, also confirm the views still apply: `npm run db:push && npm run
      db:views`."* Both target `DATABASE_URL` — `drizzle.config.ts:7` for push,
      `scripts/sql.mjs live` for views — which is the Neon ledger. `db:push`
      alters and drops columns without a migration and has no `LEDGER_LIVE`
      guard, so after Step 14 a routine pre-PR verification can reshape live
      tables. Every review's write-path enumeration (R2 area E) covered
      `load.ps1`, `rebuild` and the API routes; none covered the skill.
      Smallest fix: change those two lines to `npm run test:db:reset` (which
      already applies migrations then `views.sql`, against `TEST_DATABASE_URL`
      only) and delete `db:push` from the skill. Consider also marking
      `db:push` in CLAUDE.md's command block as live-only-by-hand.

- [x] **The authority hierarchy was decided but never written down (R0 pass
      criterion, unmet).** D-1 settled it on 2026-09-20; `grep -i authority
      CLAUDE.md docs/05-roadmap.md` returns nothing. R0's third pass criterion is
      literally "the authority hierarchy is written into CLAUDE.md", and it is
      the rule that stops an agent believing FEATURES over `schema.ts`. Paste
      D-1 into CLAUDE.md as its own short section.

- [x] **16 duplicate issue rows from case-only label variants (one-way door).**
      `seed/unresolved.csv` flags 16 `labels share a slug` rows and every one is
      the same comic spelled two ways: *Journey Into Mystery (2011)* #623–#636
      vs *Journey into Mystery*, *Marvel NOW! Point One* vs *Marvel Now!*, and
      *Marvel Graphic Novel #27: Emperor Doom* vs *… #27 - Emperor Doom*. They
      load as `…-623` and `…-623-2`, so the catalog total is 16 too high and
      reading one leaves its twin unread. Trivial now (fix the spelling in
      `Comics.xlsx`, re-extract, confirm the 16 flags are gone); after cutover
      it means hand-moving `issue_progress` rows with no script to do it. This
      is R2's `issues.id` door, still marked **unsure — owner call**.
      *Done, verified 2026-12-15: the door is D-15, and the 2026-12-02 comics
      extract (from the 2026-12-01 `Comics.xlsx`) writes no `labels share a slug`
      row to `seed/comics_unresolved.csv`; `seed/issues.csv` has one
      `journey-into-mystery-2011-623` and one *Marvel NOW! Point One (2012) #1*.*

- [x] **Confirm the three remaining one-way doors in `decisions.md` (R2 pass
      criterion, unmet).** R2's register has ten doors; `reading_plan`'s PK and
      date precision were since settled in roadmap 1.7 and D-10, and read-state
      grain is settled by 0.8a. Three are still unconfirmed: `issues.id`
      (the item above), **placement-id stability** — 0.8a assigns
      `run_issues.id` as a serial in sheet order, which is only safe because
      nothing reloads after cutover, so write that down — and the **export
      format**, `GET /api/export`, which omits `users` and is your exit ramp.
      One line each in `decisions.md` closes the criterion.

## Before Step 14, not before development

- [x] **The restore drill can't be run on this machine as written.** START-HERE
      10d is the accepted alternative to a restore task (D-14), and it calls
      `createdb`, `psql` and `dropdb`. R3 proved `psql` and `docker` are both
      absent here. Either install the Postgres client tools (you need them for
      the test database anyway) or rewrite 10d around `scripts/sql.mjs`, and
      then actually run it once against a real dump.
      **Resolved 2026-09-29 (D-30):** neither. The nightly backup job restores
      every dump into a scratch Postgres and checks it before committing it, so
      the drill runs in CI and nothing needs installing here.

- [x] Passcode throttle (R2-12) — already listed above, repeated here because it
      is the other Step 14 gate.

## Bookkeeping, no action needed from me to proceed

- [x] **`docs/review/UI_AUDIT_REPORT.md` has no ledger rows.** Its findings were
      never given individual statuses, though several clearly landed (`--faint`
      contrast, the `.emeter` rename, the telescope cell floor, 44px targets —
      all now CLAUDE.md rules). R0's "every prior finding has a status" is met
      for `claude/*.md` (R0-13, accepted unverifiable) but not for this file.
      Either triage it into LEDGER.md or declare it superseded by the CLAUDE.md
      rules and TASKS' UX floor. Residual v3 drift in `design/mockups.html` is
      now down to two `240k` figures and one `Home` tab label.

- [x] **`CLAUDE-CODE.md` and `CLAUDE-CODE-PROMPTS.md` were never reviewed.** No
      review file mentions either, yet they are what you will drive Claude Code
      with. Two stale spots found by spot-check: PROMPTS:834 and :1338 still say
      the plan holds **175 real rows** (D-13 made the plan start empty, and
      roadmap 2.8 was corrected); CLAUDE-CODE.md:2 calls `ci.yml` "the same four
      checks" when the file is one job of eight steps. PROMPTS also still points
      at the absent `claude/*.md` files (R0-13). A read-through of the HORIZON
      prompts against current TASKS is worth one sitting.

- [x] **No closure (C) review was run.** R0–R3 each produced BLOCKER and HIGH
      fixes, which is the protocol's trigger for it. This section is that check,
      done by verification rather than by a fifth review; if you want the formal
      artifact, it would add little beyond the four items above.

- [x] `.claude/settings.local.json` glanced at (R3 process note). It holds six
      permission entries and a `docs/` additional-directory, all benign; no
      `bypassPermissions`. `.claude/settings.json` is the read-guard hook only.

## ~~Still blocked on the two Phase 0 items at the top~~

*Resolved 2026-09-30:* the private repo (R3-01) and the test database (R3-02)
both exist, `npm run test:all` runs locally, and CI runs on every PR (task 0.2).

---

# Second pass, 2026-09-21

Done since yesterday, verified: `/verify` no longer writes to the live database
(it calls `test:db:reset` now); the authority hierarchy is in CLAUDE.md as
*"Which document wins (D-1)"*; the three one-way doors are `decisions.md` D-15,
D-16 and D-17; the UI audit is triaged at the foot of LEDGER.md; the drift in
`CLAUDE-CODE.md` and `CLAUDE-CODE-PROMPTS.md` is fixed (details at the bottom).

## The duplicates are not fixed in the file the ETL reads

- [x] **Re-download the workbook, then re-extract.** `seed/unresolved.csv` was
      last written 2026-09-21 02:04, but every other file in `seed/` is from the
      2026-09-20 15:18 extract, and `etl/data/Comics.xlsx` has not changed since
      14:12 the day before. The local workbook still holds both spellings —
      14 `Journey Into Mystery (2011)` rows against 28 `Journey into Mystery`
      rows, and `Marvel Now! Point One #1` beside `Marvel NOW! Point One #1` —
      and `seed/issues.csv` still carries `journey-into-mystery-2011-623-2` and
      the other 15 twins. So the sheet edits went into Google Sheets and the
      `.xlsx` here is stale, or `unresolved.csv` was tidied by hand. Either way
      the fix is unverified until `npm run extract` runs against a freshly
      downloaded workbook and prints no `labels share a slug` rows.
      *Done, verified 2026-12-15: the comics extract of 2026-12-02, from the
      `Comics.xlsx` downloaded 2026-12-01, prints none (see the item above).*

## The two genuine collisions

Both are the same shape and both have the same answer, because **the label is
the primary key** (`issues.id` is its slug — now D-15). Two different comics may
not share a label, so one of each pair has to be spelled differently in the
sheet. Neither is a reread, so neither is an 0.8a case.

- [x] **`X-23 (2010) #1`, twice in `liu-x-23` at sequences 1 and 2.** Your own
      Notes cell already settles it: sequence 1 is *"A separate one-shot, also
      numbered #1, that reconnects Laura to the NYX cast and sets up the
      ongoing"*, `Recommended`; sequence 2 is the ongoing's #1, `Core`. Rename
      the first to **`X-23: One-Shot (2010) #1`** — or whatever Metron's series
      name for it is, which is the better arbiter — and leave the ongoing alone.
      The note stays useful either way.
      *Done in the sheet (third pass, below): `X-23 (2010) #1 (May)` and
      `#1 (Nov)`, both in `seed/issues.csv` on 2026-12-15.*

- [x] **`X-Men Annual (2023) #1`, twice in `hickman-krakoa` at sequences 411 and
      457.** This one has no note and no type, and 46 placements separate them,
      which is consistent with two different annuals rather than a paste error.
      Look both up in Metron, take each one's canonical series name, and write
      the two distinct labels into the sheet. If it turns out they are the same
      comic in two places, it is a genuine reread instead, and task 0.8a's
      `run_issues.reread` marker is the right home for it — say so and 0.8a will
      drop the UNIQUE deliberately rather than by accident.
      *Done in the sheet (D-19; third pass, below): `X-Men Annual (2023) #1 (Feb)`
      and `#1 (Nov)`, both in `seed/issues.csv` on 2026-12-15.*

  Two riders on both. A hand-disambiguated label will not match Metron exactly,
  so `enrich_comics.py` may later propose renaming it back — reject that
  proposal in `label_review.csv` when it appears, or the collision returns. And
  any sidecar row already keyed to the old label needs rekeying; cheap now,
  since the sidecars are barely populated (D-5).

## Dark Reign: The Cabal — nothing to do

The sheet already says what you want: `hickman-ff` has `Completed = True` for it,
`bendis-dark-reign` has `False`. Today's flag exists only because read state is
still issue-keyed, so extract collapses the two into one global "read" and
reports the disagreement. Task 0.8a keys progress on the placement and the flag
disappears by construction. It is the cleanest fixture in the workbook for that
task, so I would name it in 0.8a's acceptance check:

- [x] **Add to task 0.8a's check:** after `npm run rebuild`, *Dark Reign: The
      Cabal* reads as read in `hickman-ff` and unread in `bendis-dark-reign`,
      and `issue_read_runs` returns `{hickman-ff}` for it.
      *Done: D-26, in 0.8a's Check (roadmap 0.8a, ticked).*

## The two you asked about

**Passcode (R2-12).** Nothing to decide today — it is a Step 14 gate, not a
development one. `POST /api/login` compares the submitted code to `APP_PASSCODE`
with no delay and no attempt limit, and a success hands over `GET /api/export`,
which is the whole ledger. What you need before go-live is one of these, and I
would take the first: set `APP_PASSCODE` in Vercel to **four or more random
words** (long enough that no throttle is needed), or ask for the one-second
delay on a failed attempt as a small task. Say which and I will either write it
into START-HERE Step 14 or add the task.

**The restore drill.** The problem is not the procedure, it is that you cannot
run it: START-HERE 10d calls `createdb`, `psql` and `dropdb`, and R3 proved none
of them are installed here. You need the Postgres client tools anyway if the
test database ends up local rather than a Neon branch, so:

- [x] **Install the PostgreSQL client tools** (the Windows installer's
      *Command Line Tools* component is enough — it gives you `psql`, `pg_dump`,
      `createdb`, `dropdb`), then run START-HERE 10d once against a real dump
      before Step 14. If you would rather not install anything, say so and I
      will rewrite 10d around `scripts/sql.mjs`, which needs only node — but
      `pg_dump` has no node equivalent, and the nightly backup already depends
      on it running in CI rather than here.
      **Superseded 2026-09-29 (D-30):** the drill now runs inside the nightly
      backup job, so the restore no longer needs these tools.

## What I changed in the prompt docs

`CLAUDE-CODE-PROMPTS.md` had nine prompts pointing at `claude/*.md` files that
do not exist (R0-13), so pasting them sent the agent hunting for
`pre-build-review.md`, `dashboard-v4-status.md` and `derived-run-fields.md`.
Each now points at the ledger row, decisions entry or CLAUDE.md rule that
actually holds the content. Also fixed: task 0.3's prompt told the agent to run
`npm run db:push` against "the dev database" and verify with `psql \d+ books` —
the same live-write hazard as the `/verify` one, now `test:db:reset` plus an
information_schema check; task 2.6's prompt described `run_ancestors` as capped
at 20 and asked the agent to confirm it was "raised to 50" (it is 48, and R2-01
rewrote the function entirely, so the prompt now says every old cost figure is
void); and 1.7 and 2.8 still promised 175 real plan rows, which D-13 made empty.
`CLAUDE-CODE.md` described `ci.yml` as "four checks" — it is one job of eight
steps, now listed — and its repo table was missing `.claude/rules/` and the
read-guard hook.

---

# Third pass, 2026-09-23 (S coherence audit)

Decided today (`decisions.md` D-18 … D-23) and written into TASKS, CLAUDE.md,
START-HERE and the prompts: load first, then run both for a month; no rereads
inside a run; prerequisite audit before cutover; finish year derived; unlock
cost counts unread issues; passphrase login now, better sign-in later (6.13).
START-HERE Steps 11–14 were rewritten, and **Step 14 now opens with a checklist
of gates**. The items below are the ones only you can do.

## Still blocking Phase 0 (unchanged)

- [x] **Private GitHub repo** (R3-01) — top of this file. Done 2026-09-30.
- [x] **`TEST_DATABASE_URL`** (R3-02) — top of this file. Done 2026-09-30. PostgreSQL 18 is
      already installed here through scoop (`psql`, `createdb` work), so the
      local option is `createdb ledger_test` plus the line in `.env`.

## Workbook, before cutover

- [x] **Run `py etl/enrich_comics.py --dry-run`, then without it.** Done: the
      sidecars were rekeyed at 01:29–01:45, after the 01:05 extract. An extract
      against the current sidecars reports **0** *keyed by pre-rename label* rows
      (was 5,428) and dates 10,120 issues (was 10,063). **Run `npm run extract`
      once** so `seed/` catches up with them.
- [x] **One `labels share a slug` row is left** in `seed/unresolved.csv`. Must be
      zero before Step 14 (D-15). It is `Ultimate Spider-Man (2000) #12` vs
      `#1⁄2` — not a misspelling: the id slug drops the fraction slash, so *#½*
      becomes `12`. (`Avengers (1998) #1⁄2` has the same shape but nothing to
      collide with.) **Fixed in extract (D-24):** a re-extract reports 0 slug
      collisions. `seed/` shows it after your next `npm run extract`.
- [x] **Relabel `X-Men Annual (2023) #1`** — done in the sheet: `#1 (Feb)` and
      `#1 (Nov)`. `X-23 (2010) #1` likewise became `#1 (May)` and `#1 (Nov)`.
- [x] **Soft and mixed prerequisite cycles** (74 runs in one component; the
      hard-only cycle is gone). A Step 14 gate (D-20). **You don't have to wait
      for 2.11a:** `docs/review/prereq-cycle-worksheet-2026-09-24.csv` lists the
      13 edges (11 soft, 2 hard) where a run "needs" something published after
      it. Deleting or reversing those 13 — any mix — removes every cycle
      (checked). Decide each in the sheet's PREREQS tab, then re-extract:
      2.11a now names every cycle left as a `prereqs,prereq cycle` row in
      `seed/unresolved.csv`. On the tracked 2026-09-29 `Comics.xlsx` there are
      **0** (10 of the 13 reversed or deleted, the graph acyclic). Confirm on a
      fresh download with `npm run extract -- --fail-on-cycle` (exit 0), then
      record the ready / blocked counts in HANDOFF. **Done 2026-10-25:** the
      fresh download passes, and the counts are in HANDOFF § Migrated data.
- [x] **Answer `etl/data/book_review.csv`** (from task 1.13). For each pair,
      decide `merge` (and pick the `keep` spelling) or `separate`. An
      undecided pair loads as two rows. On the 2026-10-08 workbook, expect
      about 110 book, 40 author and 60 series pairs, a one-time pass: a
      decision survives every re-extract. Fixing a typo in the sheet itself
      works too.
      *Done, verified 2026-12-15: all 211 rows carry a decision; the final
      books load used them (1.26, TASK-061).*
- [x] **Run `npm run enrich:books -- --dry-run`, then without it** (from task
      1.14). Then answer the `open library` rows it adds to `book_review.csv`
      and re-extract.
      *Done, verified 2026-12-15: Hardcover took Open Library's place (D-99);
      `etl/data/book_details.csv` holds 4,204 `hardcover` rows, and its
      `hardcover` review rows are decided.*

## Before Step 14

- [x] Set `APP_PASSCODE` in Vercel to four or more random words (D-23).
      → not needed: the owner's own code stands (D-202, TASK-061, 2026-12-02).
- [x] See one **Nightly backup** run go green with its *Restore check* step
      (START-HERE 10d, D-30; a manual run with *check only* ticked does the
      same without a new dump) and open one `/api/export` download.
      → confirmed by the owner before the final load (TASK-061, 2026-12-02).
- [x] **Ready Calibre for the two-way sync** (4.4, D-133), before 4.4 is
      built: create two custom columns, one for the Ledger's status and one
      for what you own (proposed lookup names `#ledger_status`, text, and
      `#owned`, comma-separated like tags; 4.4's plan gate confirms the names),
      and turn on Calibre's content server for this machine only
      (Preferences → Sharing over the net), so the sync can write while the
      Calibre window is open.
      → done: the sync reads and writes both columns against production
      (TASK-061, 2026-12-02).
- [x] **Register the weekly Calibre sync** once 4.4 is built, with the script
      it ships, and run it once by hand (START-HERE Step 14, *Before the
      switch*).
      → done: the task *Ledger Calibre sync* is registered, and the held run
      went by hand against production (TASK-061, 2026-12-02).

## After Step 14's final load

- [x] **Enter your reads in the app** (task 1.13, D-41: no read state loads from
      the workbook). `seed/workbook_reads.csv` lists each 2021–2025 Read-tab
      title with its year and any Top Books rank. Mark each one read through
      1.4c and 1.5; a book never on the master list is added by search. The
      top-10 ranks wait for 3.4.
      *Ticked on the owner's word, 2026-12-15; the owner is still entering them.*

- [x] Settle the old wishlist before the final load (1.27, D-111, amending
      D-39; START-HERE Step 14, *Before the switch*): once 1.27 is built,
      decide every row of `etl/data/wishlist_review.csv` (`create`, `link` or
      `drop`) until `npm run extract` reports none undecided. 1.27 also drops
      the `wishlist` table and the `/books/add?from=wishlist` screen.
      *Done, verified 2026-12-15: all 374 rows carry a decision, and
      `src/db/schema.ts` has no `wishlist` table.*

## Small questions for later, when their task starts

- [x] **1.4:** how similar must two titles be to flag a near-duplicate book?
      (`pg_trgm` similarity; 0.4 is a common starting point.) **0.4 (D-25), in roadmap 1.4.**
- [x] **0.8a:** add *Dark Reign: The Cabal* (read in `hickman-ff`, unread in
      `bendis-dark-reign`) to its check, as suggested in the second pass? **Yes (D-26), in 0.8a's check.**
- [x] **Fraction issue numbers in ids:** should extract slug `#1⁄2` as
      `…-1-2` (or `…-half`) instead of `…-12`? That fixes the last slug
      collision at the root rather than by relabelling in the sheet, and changes
      exactly two issue ids, harmlessly before cutover. It is an identity rule
      (D-15), so it waits for your yes. **Yes (D-24): done in extract, tested.**
- [x] **9 orphaned sidecar rows** (new `unresolved.csv` reason, *sidecar row for
      a label not in the sheet*; none hand-typed): 4 in `cover_dates.csv`, 5 in
      `issue_details.csv`, for labels such as `Punisher: The End` and `Tales to
      Astonish (1959) #90`. Delete them if those comics are gone for good.
      *Done, verified 2026-12-15: the 2026-12-02 comics extract reports no
      sidecar row for a label not in the sheet.*
- [x] **Constraints R2 suggested** (schema changes, so they need your OK):
      `CHECK (type IN ('hard','soft'))` on `prereqs` before 3.3 lets you type
      edges, and the same kind of check on `events.verdict` and `runs.tier`.
      **Yes (D-27): specified in task 0.3's migration, values taken from the
      data** (verdicts are `read-it`, `tie-ins-only`, `summary-is-fine`).

## Optional cleanups — done by Claude, 2026-09-23

- [x] **Row counts in the narrative docs** — HANDOFF, README, FEATURES,
      ARCHITECTURE, `.claude/rules/ui.md` and the schema-reviewer agent now carry
      the 2026-09-23 extract (258 runs, 10,138 issues, 10,758 placements, 438
      edges, 21 levels deep). Dated findings (what the sheet looked like at
      migration) were left as history.
- [x] **Book title index (R2 L-2)** — the btree misnamed `books_title_trgm` is
      replaced by a real trigram index (`pg_trgm`, GIN on `books.title`) that
      the title search and task 1.4 can both use. `etl/views.sql`, asserted in
      `etl/test_views.sql`. Applies to the live database at your next
      `npm run db:views` or rebuild.
- [x] **Owner name / id in the loaders (R2 L-5)** — `load.sh` passes them as psql
      variables (an apostrophe in `OWNER_NAME` is proven safe), and both loaders
      refuse an `OWNER_ID` that isn't a slug. Yours is.
- [x] **Series list on `/books` (R2 L-7)** — prints the total, shows 40, and links
      to *Show all N* keeping your filters. `src/lib/series-list.ts`, tested.
- [x] **Orphaned sidecar rows (R2 L-8)** — extract now reports them (never
      deletes: some could be hand-typed). Tested; the diff against both workbooks
      changed nothing else in the output.
- [x] **Backup vs. a Neon upgrade (R2 L-9)** — the nightly job checks the server's
      major version first and fails with one line naming the change to make.
- [x] **Node version (R3 LOW 6)** — 22 everywhere: `package.json` `engines` (which
      Vercel follows), a new `.nvmrc`, and CI reads it. Your local Node 26 still
      works; npm prints an `EBADENGINE` warning on install.
