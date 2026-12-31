# 05 — Roadmap

The build plan, phase by phase. **The checkboxes here are the source of truth
for project status**, and each entry's **Check:** is the contract for its work.
`.claude/kit.json` runs the kit in roadmap mode (`workflow.roadmap`):
`/new-task <IDs>` copies an entry's **Check:** verbatim as the task's first
acceptance criterion, and the PR that finishes the task ticks its box here.
`docs/STATUS.md` is a rollup of these boxes, never a second source.

One task per Claude Code session. Each is scoped to fit in a single context
window and ends with a check that returns pass or fail: without one, "looks
done" is the only signal available and you become the verification loop.

- **Legend.** ☐ todo · ☑ done · size: S = under an hour, M = a sitting, L = a
  weekend.
- **IDs are permanent.** Decisions, reviews, branches, commits and task files
  cite them (`task/1.3-bulk-entry-parser`, a task file titled `1.3 …`), so an
  ID is never renumbered or reused. Build order is not ID order: the
  milestones in [06-tasklist.md](06-tasklist.md) put the IDs in the order
  they are built, and say why.
- **Which cutover.** Since 2026-11-08 there are two (D-128): 1.26 cuts the
  books over, then 1.28 the comics, with 1.29's comics-only load between them.
  Where an entry says *cutover* without saying which, it means the cutover of
  the workbook its data comes from: a books entry's is 1.26, a comics entry's
  1.28. The tasklist's *Build order* puts the books first (D-129).
- **A done entry is short.** It keeps its line, its **Check:** and where it was
  built. The entry as it was written is in
  [archive/TASKS.md](archive/TASKS.md) and its task file.
- **Print one entry** with `powershell -NoProfile -File scripts/task.ps1 <id>`
  (`scripts/task.sh` in bash) rather than reading this file whole.
- **An entry with no Check** (some of Phases 5–7) gets one written and agreed
  with the owner, here, before `/new-task` converts it (follow-up from PR #57).
- **A UI task** meets the UX floor (design §10) and follows design §2 on which
  design file wins. Figures in the mockups are sample data (D-7): no Check
  asserts a figure copied out of a mockup or out of prose.
- **Every task** follows the standing rules
  ([06-tasklist.md § Standing rules](06-tasklist.md#standing-rules-for-every-task)).

Document names in short form: *product* is [01-product.md](01-product.md),
*architecture* [02-architecture.md](02-architecture.md), *data model*
[03-data-model.md](03-data-model.md) (its decisions keep their numbers, 2.1–2.22),
*design* [04-design.md](04-design.md), *roadmap* this file, *tasklist*
[06-tasklist.md](06-tasklist.md).

## Phases

| Phase | Goal | Milestones | Done |
|---|---|---|---|
| [0 Foundation (prerequisites for everything else)](#phase-0--foundation-prerequisites-for-everything-else) | Every later check has a runner, CI and a schema that can hold per-run read state; the app is measured on every preview. | M1, M2 (0.11 in M6, 0.13 in M9) | 13 / 14 |
| [1 Daily use (build before anything clever)](#phase-1--daily-use-build-before-anything-clever) | Everything needed to stop using the Sheets: marking, adding, the inbox, dates, the shell and clean book data. **Cutover is two entries (D-128): 1.26 cuts the books over (START-HERE Step 14), after the rest of Phase 1, 2.11a and 1.11 and every entry 1.25's parity audit names for `Books.xlsx`, with the books entries the owner pulled ahead (D-132, D-133, D-139); 1.28 cuts the comics over later, after what it names for `Comics.xlsx`.** | M3–M9 (1.28 in M13) | 40 / 45 |
| [2 The pace engine](#phase-2--the-pace-engine) | Answer "is 2027 overcommitted" and "what does this run really cost": the pace engine, the books and comics dashboards, the telescope and unlock cost. | M10–M12 (2.11a in M7) | 10 / 25 |
| [3 Editing](#phase-3--editing) | Maintain the catalog in the app: inline edits, runs, prerequisites, eras, detail sheets and adding at scale. | M13–M15 | 0 / 15 |
| [4 Enrichment](#phase-4--enrichment) | Metron, Open Library and Hardcover backfill, and real covers. A prerequisite for Phase 7. | M16 | 0 / 6 |
| [5 Remaining surfaces](#phase-5--remaining-surfaces) | The remaining list and detail surfaces: shelves, tracks, editions, releases and series pages. | M17, M18 | 0 / 16 |
| [6 Polish, in any order](#phase-6--polish-in-any-order) | Polish, in any order. | M19–M21 (6.2b in M12) | 1 / 21 |
| [7 AI-assisted curation (after Phase 4, not before)](#phase-7--ai-assisted-curation-after-phase-4-not-before) | Claude proposes, Metron verifies, you approve. Only after Phase 4. | M22 | 0 / 8 |
| [8 Watchlist: film and television](#phase-8--watchlist-film-and-television) | Films, shows, seasons and franchises. Needs only Phase 0, so it can be pulled forward. | M23, M24 | 0 / 10 |
| [9 Music](#phase-9--music) | A fourth medium, last (D-75). | M25 | 0 / 8 |
| [10 Games](#phase-10--games) | A fifth medium, a planning tool for what to play: search, a queue by the platform you'll play on, and the games you're waiting for (D-102). | M26 | 0 / 7 |

Unscheduled ideas, each behind an open question, are under *Later*. The 2026-10-20 intake placed 25 owner additions across these phases, and the 2026-10-26 books intake added 1.21–1.23, 4.4 and L-4 and amended 1.18 and 5.1 (product § Owner additions). The 2026-10-27 review of 1.18 added 1.18b, 1.18c, 6.18 and L-5 (D-90, D-91). The switch to Hardcover (2026-10-28, D-94) added 1.14b, 1.4f and 6.19 and amended 1.18b, 1.20, 1.22, 2.1, 4.2, 4.3, 4.4, 5.1 and 7.7. Cutover became an entry of its own the same day (D-95): 1.25 audits the Sheets for parity, and 1.26 is the switch. The 2026-11-01 intake added 3.4b, 5.14, 9.7, Phase 10 (games) and L-6–L-7 (D-101–D-103); none of them is a cutover gate. The 2026-11-02 intake added 2.10b, 5.15, 5.16, 10.6 and L-8 and amended 2.10, 7.6, 8.8, 9.3 and 10.1 (D-104–D-106); none of them is a cutover gate either. A second 2026-11-02 intake added 2.2c, 2.2d, 2.2e, L-9 and L-10, rewrote 5.12 as one page for every medium, and amended 2.2, 2.10b, 5.11, 6.10 and L-1 (D-108–D-110): only a follow you set to *Reading* counts as reading. Later that day the wishlist moved into extract (D-111): 1.27 settles it before the final load, 1.24 is removed, and 1.26 no longer promotes it on production. The 2026-11-05 intake added 2.0b, 2.2f–2.2i, 4.5b, 5.17, 6.21 and L-11, and amended 2.2c, 2.2d, 3.4b and 5.12 (D-117–D-125): a finish follows a book's series, subseries and universe, the phone gets a tab row, and the Top books page replaces the Library's year chips; none of them is a cutover gate. The 2026-11-08 intake split the cutover, books first (D-128, D-129): 1.26 is the books cutover and 1.28 the comics cutover, with 1.29's comics-only load between them. It added 1.14c (page counts from Hardcover, words from Calibre, D-130) and 1.17b (dates asked when they happen, and every read re-datable, D-131), widened 5.17 to physical and audiobook copies (D-132), made 4.4 a two-way sync run by hand or weekly (D-133), and pulled 1.14c, 1.17b, 1.29, 4.4 and 5.17 ahead of 1.26. The 2026-11-09 intake added 2.2j (a book row names its universe and series, D-134); it is not a cutover gate. The 2026-12-18 books intake added 5.53 to 5.64 (named copies and the Collection page, adding several at once, your own titles, Hardcover's release dates, and seven ways to plan a quarter better, D-249 to D-253).

---

## Phase 0 — Foundation (prerequisites for everything else)

**Goal:** Every later check has a runner, CI and a schema that can hold per-run read state; the app is measured on every preview. **Milestones:** M1, M2 (0.11 in M6).

### ☑ 0.1 Test harness · S
Vitest and a guarded test database: `TEST_DATABASE_URL` only, the schema from the migrations, and `npm run test:all` running every suite. The entry as built: [archive/TASKS.md](archive/TASKS.md).

**Check:** with `TEST_DATABASE_URL` set, `npm run test:all` passes; with it unset,
`npm test` fails immediately naming the variable. **This task blocks every other
task.** The owner sets `TEST_DATABASE_URL` once (START-HERE).

### ☑ 0.2 CI · S
One CI job, `check`, runs the typecheck, lint, test-database reset, every suite and the build on each PR, with `TEST_DATABASE_URL` and nothing else. Done 2026-09-30. The entry as built: [archive/TASKS.md](archive/TASKS.md).

**Check:** open a throwaway PR, confirm the `check` job goes green and that
breaking a view definition turns it red.

### ☑ 0.3 Schema additions · M
Migration `0005_schema_additions`: `reading_settings`, `eras`, `volume_rules`, typed `shelves` with `shelf_books`, the book metadata columns and `deleted_at`. Done 2026-10-01. The entry as built: [archive/TASKS.md](archive/TASKS.md).

**Check:** `drizzle-kit generate` produces one migration. On a **fresh** test
database, `npm run test:db:reset` (which runs `drizzle-kit migrate`) applies
clean, and `drizzle-kit push` then reports no diff — `push` alone never runs the
generated file, so a bad `ALTER` would pass it and fail the next rebuild (R3-11).
*(As run on 2026-10-01, push never reports no diff in this repo, on `main` either:
it offers to drop every view and index `etl/views.sql` creates, and it reads
composite primary keys and unique constraints back from
`information_schema.constraint_column_usage` without an order, so it re-creates
whichever ones come back shuffled — `blocks` and `run_issues` constraints this
task never touched included. What the check is for is met by `test:db:reset`
running the migration itself and the vitest test reading the catalog.)*
A vitest test reads `information_schema.columns` and asserts each new column and
type (`psql` is not needed and not assumed), and that inserting a prereq of type
`Hard`, a run of tier 7 and an event verdict of `skip` each violate their CHECK.
Existing tests pass, and `npm run rebuild` still loads every row.

### ☑ 0.4 Soft-delete everywhere · S
Every read filters `deleted_at IS NULL`, with partial indexes; a soft-deleted placement keeps its read mark. The entry as built: [archive/TASKS.md](archive/TASKS.md).

**Check:** a test that soft-deletes a run and asserts it disappears from
`listRuns` but its issues and prereq edges still exist. A second test soft-deletes
a placement that has a progress row and asserts the row survives, and that
restoring the placement brings the read mark back. A third soft-deletes a
placement, re-adds the same issue to the run, and asserts one `run_issues` row
(the original id, `deleted_at` NULL) and the progress row intact.

### ☑ 0.5 Volume-year normalization · S
`volume_map.csv` (66 approved rules) applied by extract, with trailing-year labels reordered. The entry as built: [archive/TASKS.md](archive/TASKS.md).

**Check:** re-ran `etl/extract.py --volume-map`, diffed `issues.csv` against
the previous extract — zero labels changed, row count held at 10,131. Only
`volume_map.csv` itself changed (two stale rows removed; 67→66 rules, 61→60
series).

### ☑ 0.6 Derived run span, cover dates, reviewed whys · M
`run_span` derives a run's series and years from its issues; cover dates and reviewed whys come from sidecars. The entry as built: [archive/TASKS.md](archive/TASKS.md).

**Check:** `etl/test_views.sql` passes (series grouping, point issues, freeform
labels, publication-span years, an issue edit changing the span, both CHECK
constraints); `py -m unittest discover -s etl -p "test_*.py"` passes (label
parsing, volume choice, hand dates never overwritten, cache makes a re-run free,
dry run writes nothing, why decisions). Both run under `npm run test:all` (0.1); they
are not ported to vitest.

### ☑ 0.7 One issue per comic, credits, story titles, label review · M
One `issues` row per comic, placed by `run_issues`; `creators`, `issue_credits`, story titles and the label review (migration `0003`). The entry as built: [archive/TASKS.md](archive/TASKS.md).

**Check:** `py -m unittest discover -s etl -p "test_*.py"` passes (one issue with
two placements; Completed in one run but not another loads read and is flagged;
a repeated label is two placements of one issue; negative issue numbers keep
distinct ids; only accepted renames apply, stale ones are flagged; role mapping;
hand credits own their role; hand story titles survive; rekey moves hand rows;
review decisions survive unchanged proposals; wrong-volume proposal; details
pass cached). `etl/test_views.sql` passes on an empty and a loaded database
(shared issue read in both runs and counted once per track; credit line from
credits only with the 25% line; uncredited run has null lines; story-title
CHECK; duplicate label rejected; role CHECK; deleting an issue cascades its
placements and credits). A migrate-from-zero schema is identical to
`drizzle-kit push` from `schema.ts`, and `0003` applied to a loaded `0002`
database keeps all 76 progress rows.

### ☑ 0.8a Read state per run — schema, ETL and views · M
Read state keys on the placement: `issue_progress.placement_id`, `issue_read_runs`, per-run rollups (migration `0007_placement_progress`). Done 2026-10-02. The entry as built: [archive/TASKS.md](archive/TASKS.md).

**Check:** `etl/test_views.sql` and vitest: an issue placed in runs A and B,
marked read in A, is read in A's `run_progress` and unread in B's; `issue_read_runs`
returns `{A}`. A prerequisite run whose issues are all read *elsewhere* is still
unfinished for `run_readiness`. `issue_read_runs` reports an `approximate` first
read as `approximate`. A crossover in two runs of one track counts once
in `track_issue_counts` and reads as read once either placement is. Reordering a
run leaves every `issue_progress` row pointing at the same issue. `py -m unittest`
covers the extract change, and `npm run rebuild` loads 76 progress rows, every one
with a NULL date and precision `none`. **Real-data fixture** (owner, D-26): after
the rebuild, *Dark Reign: The Cabal (2009) #1* reads as read in `hickman-ff` and
unread in `bendis-dark-reign` (the sheet ticks it in one and not the other), and
`issue_read_runs` returns `{hickman-ff}` for it; the extract no longer reports
it as `completed in one run, not another`.

### ☑ 0.8b Read state per run — the spine · S
The spine's grey *read in …* hint for an issue read in another run. Done 2026-10-02. The entry as built: [archive/TASKS.md](archive/TASKS.md).

**Check:** render test: B's spine row carries `read in A`; a row read here shows no
hint, a row read only elsewhere shows it, and every `.chk` has an accessible name
and `aria-pressed`.

### ☑ 0.9 Page performance — measure, find the cause, fix it · M
Slow navigation measured and fixed: each page's queries in one wave, run-filtered views, a `loading.tsx` per data route, and the performance budget (architecture § Operational posture). Done 2026-10-04. The entry as built: [archive/TASKS.md](archive/TASKS.md).

**Check:** the PR carries the before/after table for the routes above, cold and
warm, on the preview. The per-page query count is recorded and the guard test
passes. `EXPLAIN` output for any view changed shows the run filter applied early.
`/verify` is green and the migration checks pass unchanged (no schema change
unless the owner approved one).

### ☑ 0.10 Lighthouse on every preview · M
`.github/workflows/lighthouse.yml` measures every preview against `scripts/perf/budget.json`. Done 2026-10-07. The entry as built: [archive/TASKS.md](archive/TASKS.md).

**Check:** on this task's own PR the workflow runs against the PR's preview,
posts the table and attaches the reports as artifacts. On a throwaway branch, a
`<Link href="/api/export">` put back in the nav fails the job with that request
named, and removing it turns the job green. A `workflow_dispatch` run with a URL
works. Neither secret appears in any log, and no report leaves GitHub.

### ☑ 0.11 Browser test harness — Playwright and axe · M
Playwright and axe in Chromium at six widths, light and dark: `npm run test:e2e` (D-72). Task file: [TASK-013-browser-test-harness.md](tasks/archive/TASK-013-browser-test-harness.md).

**Check:** `npm run test:e2e` signs in with the test passcode and loads a seeded
run's spine at 360, 390, 412, 768, 1024 and 1280px, light and dark, and passes.
A fixture page with an unnamed `<button>` makes the axe step fail on
`button-name`. The no-horizontal-scroll helper fails on a fixture that
overflows at 360px. CI runs the suite on the PR against `TEST_DATABASE_URL`
only, and `git.md`'s *Test on the branch* lists it.

### ☑ 0.12 A redeploy of a skipped preview builds · S
Found on PR #76 (task 1.4, 2026-10-12). Not in a sitting: a `chore/` branch
whenever it bites next. `scripts/vercel-ignore.mjs` says *a redeploy changes
nothing, so it always builds*, but Vercel's `VERCEL_GIT_PREVIOUS_SHA` is the
branch's last **successful** deployment, not the commit being redeployed. A
commit whose own build was skipped (docs-only since the last build) is skipped
again on **Redeploy**, because the diff against that older deployment is still
docs-only. On PR #76 the owner's Redeploy of `1726706` was cancelled exactly so,
against `dfefc67`. Harmless while the earlier deployment holds the same app
code, as it did there; it leaves no way to force a build, such as one that picks
up a changed environment variable.

- **What.** Give a redeploy a route to build. That might be an environment
  variable or a deployment property the script reads, if Vercel exposes one, or
  a documented way to force a build (START-HERE). Fix the header comment to say
  what the script actually compares against.

**Check:** a redeploy, or the documented force route, of a commit whose own
build was skipped builds it. A docs-only push after a build is still skipped.
`scripts/vercel-ignore.mjs`'s header says what `VERCEL_GIT_PREVIOUS_SHA` is.
*(Check proposed by task 1.4's close-out; the owner agrees it by merging PR #76
or edits it first.)*

### ☑ 0.13 Gate a preview on what its PR adds, not on a ceiling it must raise · M
Owner, 2026-11-10 (D-142). 0.10 set each route's budget at its measurement
plus 20%. Since then seven PRs have raised them (#115, #147, #193, #197, #201, #222, #224),
the last three by about 5%, under 1% and 51 bytes, so the next feature starts
at its ceiling and a raise is routine, not a decision. The raise history in
`docs/02-architecture.md` § Performance budget shows four causes: the headroom
shrinks with each raise; every route's JS budget carries the shared framework
and layout chunks (about 140 KB of each route's JS), so one shell change edits
every row; `/books/list`'s requests count the preview's Open Library
covers (three requests each, through archive.org), which is the data, not the
code; and nothing tells a PR that adds weight from the app growing steadily.
This entry changes what fails the job. What is measured, the PR comment, the
route handler check, CLS and accessibility stay as 0.10 built them.

- **Growth over main fails.** Against the baseline the report already fetches
  (main's last green run), a route fails when its JS grows by more than 3,000
  bytes, its document + RSC by more than 10% and 1,500 bytes, or its requests
  by more than 3. A PR with the `perf-growth` label passes, and the comment
  lists that growth as accepted. The owner adds the label; Claude asks for it in
  the PR body under **Perf growth** with the reason (`docs/GIT-PR.md`), and
  never adds it. Adding the label re-reports without a new push. With no
  baseline (none yet, or its artifact expired) the growth check is skipped and
  the comment says so.
- **Ceilings are loose, and raised by decision.** `scripts/perf/budget.json`
  holds the shared JS once (the scripts every measured route loads) and, per
  route, only that route's own JS, document + RSC and requests. Each is the
  measurement on this entry's preview plus 25%, or plus one PR's growth limit
  where that is larger (D-175). A ceiling is raised only with a
  decision (D-n), not in a feature's PR.
- **Only the app's requests count.** Requests to another origin (cover images
  and their redirects) are reported, not budgeted. Document + RSC bytes already
  leave them out.
- **The baseline lasts.** The merged numbers artifact (`lighthouse-metrics`,
  numbers only) is kept 90 days instead of 14. The per-route reports stay at 14:
  they hold the rendered pages.
- **The architecture doc keeps the rule, not the history.** § Performance
  budget keeps the table, the growth limits and how a ceiling is raised. Its
  paragraphs on each raise, PR #80 to #224, move to a new
  `docs/perf-budget-history.md` (`docs/archive/` is frozen), which the section
  links.
- **After 1.30**, so that 1.30's budgets land first and this entry measures from
  them.
- *From TASK-112 (0.14, PR #280):* since 0.14 a Lighthouse load blocks the RSC
  prefetches and counts neither them nor their bytes (D-160), so this entry's
  measurement is prefetch-free. A growth check against a baseline from before
  0.14 shows a drop, not growth.

**Check:** (proposed; the owner agrees it by merging or edits it first)
`test/perf.test.ts` covers the growth gate on fixture metrics: a route 3,001
bytes of JS over the baseline fails, naming the route, the growth and the
baseline's PR, and 3,000 passes; the `perf-growth` label turns that failure into
accepted growth in the comment; no baseline skips the check and the comment says
so; a request to another origin counts toward no budget. `scripts/perf/budget.json`
holds the shared JS once and `test/perf.test.ts` holds the table in
`docs/02-architecture.md` to it. On a throwaway branch, a client import of
5 KB or more on one route fails the Lighthouse job with that route named, and
adding the label turns the job green with no new push. The job passes on this
entry's own PR, and `lighthouse-metrics` is kept 90 days.

### ☑ 0.14 A measured deploy costs a third of what it did · M
Owner, 2026-11-17 (D-158). The Vercel account's Fluid Active CPU reached about
3h33m of the Hobby plan's 4 h in 30 days, shared with another project, and
ledger's half was Lighthouse: about 22 s per measured deploy (Nov 16,
7am–7pm: 15 deploys). `LIGHTHOUSE_MODE` is off until each run is cheap.
Each route costs `RUNS` (3) Lighthouse loads plus `RUNS` tap runs, and each
tap run loads its source page fresh and waits for every prefetch, so about 78
full page loads a deploy. Each load also fires Next's `<Link>` prefetches (the
nav's four links rendered 2.3K times each in that window, `/comics/[runId]`
4.6K: about 60% of the CPU) and, with no favicon in the app, a `/_not-found`
render (781).

- **One pass per route.** `RUNS` is 1: one Lighthouse load and one tap run.
  Bytes, requests, CLS, accessibility and route handlers are what the job
  gates; timings are reported, never gated.
- **No prefetch in the Lighthouse load.** Its Next RSC prefetch requests
  (`_rsc=`) are blocked. The tap run keeps them: it waits for them on purpose,
  and it is where a route handler requested by a prefetch is caught.
- **No render for the browser's own requests.** A placeholder static icon and a
  static `robots.txt` (disallow all), outside the proxy matcher, so neither
  renders `/_not-found` nor redirects to `/login`.

**Check:** a hand run on this entry's PR (`gh workflow run lighthouse.yml --ref
<branch>`) measures every route with one Lighthouse load and one tap run and
passes. No Lighthouse load's network log holds a `_rsc=` request. On a
throwaway branch, a `<Link href="/api/export">` put back in the nav still fails
the job with that request named. On the preview, `/favicon.ico` (or the app
icon) and `/robots.txt` answer 200 with no redirect to `/login`. Vercel
Observability shows no `/_not-found` invocation during the run, and the run's
Active CPU is a third or less of a 3-run measurement.

### ☑ 0.14b Automatic runs are debounced and capped · M
Owner, 2026-11-17 (D-158). Pushes in quick succession each get measured, and a
busy month has no ceiling (37 measured deploys on 2026-11-10). Hand runs are
the owner's decision and always measure.

- **Debounce.** An automatic run waits a few minutes after the preview deploys,
  then measures only if its commit is still the PR's head; otherwise it says
  why and loads nothing.
- **Monthly cap.** Automatic measured runs stop once a calendar month's count
  reaches the repo variable `LIGHTHOUSE_MONTHLY_CAP` (a default when unset),
  and the PR comment says so. A hand run measures past it.
- **Nothing here turns `LIGHTHOUSE_MODE` on.**

**Check:** tests pin both rules: a commit that is no longer the PR's head after
the wait is not measured, and with a cap of N the next automatic run that month
is skipped, with a PR comment giving the reason. A `dry_run` hand run on the PR
prints what an automatic run would decide (wait and cap) and loads no page.
Nothing turns `LIGHTHOUSE_MODE` on.

---

### ☑ 0.14c Every page is measured · M
Owner, 2026-11-17. Since Lighthouse was switched off (D-158), 5.1 drew
`/books/shelves` and a shelf's page and 5.7 drew `/books/releases`, and none of
them has a route in `scripts/perf/routes.mjs` or a budget. Five older pages
never had one either: `/books/add`, `/books/top`, a book's page (`/book/[id]`),
a run's *Add* (`/comics/[runId]/add`) and `/settings/calibre`. The guard in
`test/perf.test.ts` checks only top-level folders (`/books` is measured, so
everything under it passes), which is how all eight got past it.

- **Every page gets a route and a budget**, each with a tap from a screen that
  links to it.
- **Budgets are measured, not guessed.** Each comes from a measured run of the
  branch's preview: with the switch still off, one hand run (D-158), which the
  owner allowed on 2026-11-23 so the entry needn't wait for the switch.
- **The guard checks every depth.** A page that is deliberately not measured
  is listed with its reason.
- **Nothing here turns `LIGHTHOUSE_MODE` on.**

**Check:** `scripts/perf/routes.mjs` and `scripts/perf/budget.json` have a route
for each of `/books/releases`, `/books/shelves`, a shelf's page, `/books/add`,
`/books/top`, a book's page, a run's *Add* and `/settings/calibre`, each with a
tap from a screen that links to it, and each budget comes from a measured run
of the branch's preview (a hand run while `LIGHTHOUSE_MODE` is off; owner,
2026-11-23), not copied from another route. `test/perf.test.ts` fails when any `page.tsx` under `src/app/`, at any
depth, is neither measured by a route nor listed as unmeasured with a reason.
Nothing in this entry turns `LIGHTHOUSE_MODE` on.

---

### ☑ 0.14d A plan-only run is never main's baseline · S
From TASK-113 (0.14b, PR #317). The report compares a PR with main's last run:
`baselineRun` in `scripts/perf/lib/perf.mjs` takes the newest green
`lighthouse.yml` run on the last merged PR's head. Since 0.14b, more runs end
green without measuring: a commit past the monthly cap, a dry run, and (as
before) an unchanged app. When the newest green run on that head is one of
them, `report` finds no `lighthouse-metrics` artifact and the comment says
there is no baseline, though an earlier run on the same head measured.

- **The baseline is a run whose `report` job ran**, read from the run's jobs
  (the `report` job concluded success), not just the run's conclusion.
- *Absorbed by TASK-133 (0.13, PR #332), at the owner's plan gate:*
  `baselineRun` reads the `report` job, and `findBaseline` also reads every
  commit of the merged PR, not just its head (a docs-only close-out never has a
  preview), walking back past unmeasured PRs for 90 days. The Check is
  `test/perf.test.ts` › "passes over a newer green run that measured nothing".

**Check:** `test/perf.test.ts` feeds `baselineRun` a merged PR's head with an
older green run whose `report` job ran and a newer green run whose `measure`
and `report` jobs were skipped, and it returns the older one; with only the
skipped one, it returns null.

---

### ☑ 0.14e Series, author and universe pages are measured · S
From TASK-114 (0.14c, PR #319). 0.14c's guard found four pages beyond the
eight it measured: `/books/series` (5.9), a series' page `/books/series/[id]`
(5.9), an author's page `/books/authors/[id]` and a universe's page
`/books/universes/[id]` (5.11). 0.14c lists them as unmeasured, each with
this item as its reason, in `test/perf.test.ts`'s `UNMEASURED`.

- **Each gets a route and a budget**, as 0.14c's did: a tap from a screen that
  links to it (*Series* in the books medium's nav; a series row; an author's
  or a universe's name), and a path resolved at run time (`resolve`) where the
  id is the owner's data.
- **Budgets are measured, not guessed**: from a measured run of the branch's
  preview (automatic with the switch on, or a hand run), plus about 5%. Nothing
  here turns the switch on.

**Check:** `scripts/perf/routes.mjs` and `scripts/perf/budget.json` have a route
for each of `/books/series`, a series' page, an author's page and a universe's
page, each with a tap from a screen that links to it and a budget from a
measured run of the branch's preview (automatic or by hand); the four are
gone from `UNMEASURED` in `test/perf.test.ts`, which still passes on the real
`src/app`, and the PR's Lighthouse comment shows a tap time for each.

### ☑ 0.14f The books screens that wait a second are timed and explained · S
Owner intake, 2026-11-24 (*some db calls seem to take a second*). 0.14c
measures what a page costs the browser on the preview; nothing times the
server's side of a books screen against a real database, cold and warm, so a
slow query, a wave that could run in parallel and a database waking from idle
all look the same from the phone.

- **Time it where it happens.** Each books route in `scripts/perf/routes.mjs`
  is loaded against the **development** database twice: once after it has sat
  idle past Neon's suspend, once straight after. The server's time for each
  query wave is recorded (`Server-Timing`, or the query log the plan picks).
  Production is never timed by this.
- **Name the cause of each slow screen.** A route over 500 ms warm gets a
  cause: a query (with its `EXPLAIN`), waves that could run as one, or the
  database waking. A cause fixed by one query change is fixed here; anything
  larger becomes a roadmap entry, and an index is a migration that asks first.

**Check:** (proposed; the owner agrees it by merging or edits it first)
`docs/perf/books-server-timing.md` lists every books route with its cold and
warm server time against development and a cause for each one over 500 ms
warm; each fix made here has a test that would have failed before it (a query
count in `test/query-budget.test.ts`, or an `EXPLAIN` assertion), and a second
run recorded in the same file shows each fixed route under 500 ms warm.

---

### ☑ 0.15 The browser suite runs by area, with a critical set always · L
Owner, 2026-11-20 (from the shard-time work after TASK-127, PR #304; **amends
D-80, D-141 and D-161**). Every ready PR runs every project of every spec: main's
suite is 2,084 test runs and 51.6 minutes, 6.5 a shard at eight against D-161's
6.0 ceiling, and watch, music and games (8.8, 9.3, 10.1) each add a medium's
worth. Trimming the same suite (balanced shards, fewer duplicate projects) buys a
few minutes once; this entry makes the cost of a PR follow what the PR touches.

- **Every spec belongs to one area**: `books`, `comics`, `watch`, `music`,
  `games`, or `shared` (the shell, the thumb bar, the status control, Add books,
  settings, the sheets and every other control more than one medium uses). A
  folder or a tag, whichever `playwright.config.ts` and `scripts/lib/e2e.mjs` can
  read; a spec with none fails a test, so a new one can't leave the suite.
- **A path selects the areas it can break.** `scripts/lib/ci-scope.mjs` maps a
  changed path to areas: a medium's routes, components and specs select that
  medium; **anything shared or unmapped selects every area**: `src/db/**`,
  `src/lib/**`, `etl/views.sql`, the shared components, `src/app/globals.css`,
  `src/proxy.ts`, `package.json` and the lockfile, Next and Playwright config,
  `test/e2e/helpers.ts`, `.github/**`. The map fails toward *all*, never toward
  *none*, and the scope job prints which areas it chose and why.
- **A critical set always runs**, tagged `@critical`, at the core projects, in
  every PR whatever it touches: sign-in, each medium's dashboard loading, the
  add flow, a status write and its Undo, the navigation between media, and an
  error state. It is small (a few minutes of suite time in total) and each
  medium that lands adds its own entries to it.
- **A PR runs its affected areas at full scope** (every project the tags say,
  D-161) **plus the critical set**. A push to `main` runs everything, and so does
  a PR labelled `e2e:full`, one that selects every area, and a scheduled nightly
  run on `main`: the net under the map. A PR the owner or Claude judges risky
  (a refactor with no clear area) gets the label before merge, since a failure
  found only after merge means reverting `main`.
- **The time budget follows the area** (D-161): each area is compared with
  `main`'s recording of that area, so growth in one medium is named and a
  one-area PR can't fail on another's size. The per-shard ceiling applies to the
  run that PR actually made.
- **Not chosen:** running the core projects only on PRs: it saves about 22% of
  the suite (the 360, 412 and 1024 px checks) and grows with every medium just
  the same.

**Check:** tests pin the map and the plan: a change only under a medium's own
routes, components and specs selects that medium and the critical set, and
runs none of another medium's specs; a change under `src/db/`, `etl/views.sql`,
`src/lib/`, a shared component, `globals.css`, `package.json`, the Playwright
config or `.github/` selects every area; an unmapped path selects every area; a
docs-only change still skips the suite (D-145); a push to `main` and the
`e2e:full` label select every area; the critical set runs at the core projects
in every PR; a spec file with no area fails `test/e2e-guard.test.ts`. The
scope job's log and summary name the areas chosen and why. On a branch that
changes only a comics screen, CI runs the comics specs and the critical set and
no books spec, and its browser time is under half of a full run's.
`.claude/rules/git.md`'s *Test on the branch* section says which PRs run what.
Decision row recorded (next free D-n), amending D-80, D-141 and D-161.
*(Check proposed by Claude; the owner agrees it by promoting the entry, or edits it first.)*

---

### ☐ 0.16 An area run takes the shards its plan needs · S
From TASK-136 (0.15, PR #329; owner, 2026-11-23, D-174 (4)). The `e2e` matrix
in `.github/workflows/ci.yml` is ten shards whatever the areas, so an area run
builds the app ten times for a few minutes of tests: comics-only, PR #328, ran
2.1 minutes of suite time on 15.1 job-minutes, against main's 57.3.

- **The scope job sizes the matrix** from the run's own plan (its areas and
  the critical set, priced by `test/e2e/shard-times.json`): enough shards that
  none passes the 6-minute ceiling (D-161), at most ten, and ten for a run
  over every area. The shards' names, `E2E_SHARD`, the budget's `SHARDS` and
  `e2e-shards.mjs balance` read the same number.

**Check:** `test/ci-scope.test.ts` pins the shard count: a plan over every
area gets ten; a plan whose units total 9 minutes gets two; no plan gets a
shard past the ceiling when fewer than ten would leave one past it.
`test/e2e-budget.test.ts` still keeps the budget's `SHARDS` equal to the
matrix's. On a branch that changes only a comics screen, CI runs fewer than
ten `e2e` shards, and the `e2e-budget` job passes.
*(Check proposed by Claude; the owner agrees it by merging, or edits it first.)*

---

### ☑ 0.17 The floor runs once per phone layout · S
Owner, 2026-12-04 (**amends D-161 and D-167**). `main` alone is over D-161's
ceiling: 61.6 minutes over 2,230 test runs, 6.2 a shard at ten (run
47285526687), so every PR fails `e2e-budget` and needs the `e2e-growth` label
(#404, #405, #406), and the label no longer tells a PR that grew from one that
didn't. Of the 61.6, `@floor` tests are 19.6 minutes at five widths and `@feel`
tests 15.1 at six. 360 and 390 are one layout (D-33: no breakpoint under 768),
and 360 is the tighter, which is why D-161 already left 412 to `@feel` alone.

- **`@floor` runs at 360, 768, 1024 and 1280**; `@feel` adds 412. Neither runs
  at w390-light, which keeps the behaviour tests and the `@at-w390-light` ones.
  768, 1024 and 1280 stay: each is a layout of its own (D-33).
- **w360-light joins the core projects**, so a local run (and `/verify`) still
  checks the floor at a phone width.
- **A floor test that resized to 360 only in w390-light** (add-books-owned,
  paste-books) drops that branch: w360-light runs the test itself.
- Priced with run 47285526687's times: 221 tests lose their w390-light run,
  6.2 minutes, leaving 55.4, 5.5 a shard.
- **Not chosen:** dropping 1024 or 1280 (separate layouts, D-33); dropping 412
  from `@feel` (design §10 asks the feel pass at every width it names); more
  shards (each repeats about a minute of setup, and the wall time barely
  moves).

**Check:** `test/e2e-guard.test.ts` pins `E2E_FLOOR` as w360, w768, w1024 and
w1280 light, `E2E_FEEL` as those and w412-light, and `E2E_CORE` with
w360-light; a `@floor` or `@feel` test runs at no w390 project unless it says
`@motion`, `@touch` or `@at-`. No spec branches on
`project.name === "w390-light"` inside a `@floor` or `@feel` test. On the
PR's full CI run, the `e2e-budget` summary shows the suite at most 6.0
minutes a shard at ten and the job passes without the `e2e-growth` label.
`test/e2e/shard-times.json` is refreshed from that run. Decision row recorded
(next free D-n), amending D-161 and D-167.
*(Check proposed by Claude; the owner agrees it by merging, or edits it first.)*

---

### ☑ 0.17b The heaviest floor tests stop repeating their flows · M
From 0.17 (owner, 2026-12-04). After 0.17 the suite is about 5.5 minutes a
shard at ten, under the ceiling by about 4.5 minutes of suite time: a few
tasks' worth. Most of the costliest tests are floor or behaviour tests that
carry a whole flow (keys, a write, its Undo) through every project they run
in, though only the screen they reach changes with the width: follows' past
read logged from To read (52 s over its projects), its finish from Reading
(29 s), library-owned's toggles (62 s), shelves' Remove from shelf and
new-shelf's Back to <shelf> (27 s each).

- **Split each into its floor half and its flow half**: the floor half reaches
  the state by the shortest path (a seed, a URL, one click) and checks it at
  the floor's projects; the flow half (keys, writes, Undo) runs once,
  `@at-w390-light`, as each spec's `ONCE` already does. No assertion is
  dropped: each moves to one of the two halves.
- Chosen from a `main` run's `e2e-times` artifact, the costliest first, until
  the suite is at least 2 minutes under `main`'s.

**Check:** On the PR's full CI run, the tests the PR changes are at least 2.0
minutes under `main`'s same tests, with every assertion kept and no test
dropped: every split test's assertions are in its floor half or its flow half,
and the PR lists each split with its time before and after.
`test/e2e/shard-times.json` is refreshed from that run.
*(Check proposed by Claude; reworded by the owner at close-out, 2026-12-04,
PR #409: the whole suite against one `main` run swings by about 3 minutes from
run to run, more than the 2.0 asked. PR #409's two runs: −2.9 and −3.0 min on
the tests it changed, −0.5 min on the whole suite each time.)*

### ☐ 0.18 `next dev` leaves nothing untracked in the tree · S

*From 5.38 (TASK-223, PR #446).* `next dev`, and so every local browser-spec
run (`scripts/e2e.mjs` starts it), writes an untracked `AGENTS.md` (the Next.js
agent-upgrade reminder, `experimental.agentUpgrade`) into the repo root. The
kit's test-auditor refuses to start on a tree with any untracked file, so after
any local UI run it stops until the file is deleted by hand, and the next dev
server writes it again.

- **Stop the file being written, or ignore it**, whichever the guide in
  `node_modules/next/dist/docs/` supports for this Next version: a config key,
  else a `.gitignore` line. It is generated, never the repo's own.
- **Not chosen:** having the auditor skip untracked files (a kit change that
  would hide a task's own stray files).

**Check:** In a clean checkout, `npm run dev` started and one page served, then
a browser spec run with `node scripts/test-files.mjs test/e2e/settings.spec.ts`,
leave `git status --porcelain` printing nothing; `test/e2e-guard.test.ts` (or a
new test) pins the config key or the ignore line. *(Check proposed by Claude at
TASK-223's close-out; the owner agrees it by merging or edits it first.)*
### ☑ 0.19 The browser suite is back under its ceiling · M

*From 8.7 (TASK-196, PR #457).* `main`'s run 48498199173 (068caf5d) took 60.3
minutes over 2,202 test runs: 6.03 minutes a shard at ten, over D-161's 6.0
ceiling, up from about 5.5 after 0.17b's trim (PR #409) as later tasks added
their tests. `e2e-budget` counts every test `main` also ran at `main`'s time, so any
PR that runs the whole suite now fails it before its own tests are counted:
PR #457 added 0.2 minutes and needs the owner's `e2e-growth` label. Area runs
(0.15) pass until an area's shards reach the ceiling too.

- **Trim as 0.17b did**: the costliest tests first, from a `main` run's
  `e2e-times` artifact, each split into its floor half and its flow half, or a
  flow repeated across projects run once `@at-w390-light`. No assertion is
  dropped.
- **Not chosen here:** raising the ceiling (D-161 is the owner's) or more
  shards (each adds about a minute of setup).

**Check:** On the PR's full CI run, the tests the PR changes, or whose shared
helpers it changes, are at least 3.0 minutes under `main`'s same tests, with
every assertion kept and no test dropped; the PR lists each change with its
time before and after, and `test/e2e/shard-times.json` is refreshed from that
run. *(Check proposed by Claude at TASK-196's close-out, reworded before
merge: `e2e-budget` prices every test `main` also ran at `main`'s time, so a
PR that speeds up existing tests, in a helper or a wait, cannot show it there
or pass without the label; the saving reaches every later PR once the first
`main` run after the merge becomes their baseline. The owner agrees it by
merging or edits it first.)*

### ☑ 0.20 A test's reset leaves no files behind · M

Owner, 2026-12-23. `npm test` took 1,604 s on the owner's machine, and a test
database held 1.09 million files. Both have one cause: `truncateAll`
(`test/db.ts`) is a `TRUNCATE … CASCADE` over 68 tables, and PostgreSQL gives
every truncated table, index and sequence a new file, empty or not: 325 files
and about 290 ms a call on Windows, 3,104 calls a run. The old files go only
once a checkpoint has synced the new ones, and all worktrees share one
checkpointer: checkpoints took up to 59 minutes, and the growing folder made
each `TRUNCATE` slower still, until tests ran past their 5 s limit. The files do
clear by themselves afterwards; recreating the database only empties the folder
until the next run.

- **Delete the rows instead**: only from tables that hold some, with foreign
  keys off for the statement, and their sequences set back in place. The
  tables covered stay those the `TRUNCATE` cascaded to.
- **Drop the second `TRUNCATE`** six test files run before each test: it names
  only tables `truncateAll` already clears.
- **Not chosen:** a database per vitest worker (more files through the same
  checkpointer, new databases for every worktree; look again only if 0.20 and
  0.20b leave the suite too slow); `fsync = off` on the test server (each
  machine's own setting, and the files are still made).

**Check:** `test/db-reset.test.ts` fails on the reset before this change and
passes after it: with rows in tables `truncateAll` names, in one it reaches
only by cascade and in one with a used serial column, one call leaves them
empty and the next serial value at its start; no table, index or sequence it
clears changes its file on disk (`pg_relation_filenode`); and the tables and
sequences it covers are exactly those the old `TRUNCATE … RESTART IDENTITY
CASCADE` rewrote. `npm test` runs every test `main` runs with none newly
skipped, passes five times in a row, and passes in two worktrees at once. The
PR gives `npm test`'s time on the owner's machine before and after, the two
runs back to back, with the after at most half the before, and CI's vitest time
beside `main`'s. *(Check proposed by Claude, 2026-12-23; the owner
agrees it by merging or edits it first.)*

### ☑ 0.20b Test files that need no database run in parallel · S

From 0.20's measurements (owner, 2026-12-23). `vitest.config.ts` runs all 230
files one at a time because they share a database, but 97 of them (2,026 tests)
never open one: with the database unreachable all of them passed, in 18 to 23 s
at six at a time. In one trial run of each, the suite took 412 s with 0.20's
reset and 334 s with this as well.

- **Two vitest projects**: `no-database`, in parallel, then `database`, one
  file at a time as now. A file's own text decides which it is in, so a new
  file needs no list.
- **A file in the wrong one fails by name**: in `no-database` both database
  URLs name a host that cannot exist, so nothing there reaches the test
  database, or the development one `.env` names.

**Check:** `npm test` runs the files that need no database in parallel, then
the rest one at a time, and the two together run every test `main` runs, with
none newly skipped. A test holds that every test file is in exactly one of the
two, and that a file naming `testSql`, `requireTestUrl` or
`TEST_DATABASE_URL` is in the one-at-a-time one. A file in the parallel one
that opens a connection fails with an error naming the no-database project, and
reaches neither the test nor the development database. `npm test` passes five
times in a row, and in two worktrees at once; the PR gives its time before and
after, the two runs back to back, with the after the shorter. *(Check proposed by Claude, 2026-12-23; the owner
agrees it by merging or edits it first.)*

### ☑ 0.21 Two worktrees set up at once never share a test database · S

From TASK-374 (6.79, PR #657). `scripts/worktree-slot.mjs` gives a worktree the
first test database no other checkout's `.env.worktree` names. On 2026-12-27
two sessions ran it within minutes of each other, both got `ledger_test_2`, and
each reset the other's rows in the middle of its tests. The choice and the claim
have to be one step, for example a lock held on the test server while the script
reads the claims and writes its own.

**Check:** a test starts the claim for two worktrees at the same moment, ten
times, and they get different databases and ports each time; a claim whose
worktree is gone doesn't block the next. *(Check proposed by Claude, 2026-12-27;
the owner agrees it by merging or edits it first.)*

### ☐ 0.22 A filter-count test fits its time limit on a busy PC · S

From TASK-428 (0.21, PR #690). `test/plan-filters.test.ts` "each choice's count
is the books it leaves" asks for every filter choice one after another, five
times over, in one test. It takes 3.3 s of its 5 s limit on a quiet PC, and
timed out once in a full local run on 2026-12-29. The limit stays: it is there
to catch a slow query (`vitest.config.ts`).

**Check:** no test in `test/plan-filters.test.ts` takes over 1.5 s when the file
runs alone on the owner's PC, and together they still compare every choice's
count under the same five filters, in the groups and in the rest. *(Check
proposed by Claude, 2026-12-29; the owner agrees it by merging or edits it
first.)*

---

## Phase 1 — Daily use (build before anything clever)

**Goal:** Everything needed to stop using the Sheets: marking, adding, the inbox, dates, the shell and clean book data. **Cutover is two entries (D-128): 1.26 cuts the books over (START-HERE Step 14), after the rest of Phase 1, 2.11a and 1.11 and every entry 1.25's parity audit names for `Books.xlsx`, with the books entries the owner pulled ahead (D-132, D-133, D-139); 1.28 cuts the comics over later, after what it names for `Comics.xlsx`.** **Milestones:** M3–M9 (1.28 in M13).

**Build order.** The entries below keep the order they were written in,
which is not the order they are built in. The IDs predate the reviews that fixed the order (R3-10, R3-12,
D-20, D-31), and decisions, reviews, branches and commits cite them, so they
stay. Milestones M3–M9 in [06-tasklist.md](06-tasklist.md) are START-HERE's
sittings 3–9: the order each is built in, and why.

### ☑ 1.2 Undo · S
An undo stack in memory, `Ctrl+Z` and an undo toast for marks, ranges and status changes. Task file: [TASK-001-undo.md](tasks/archive/TASK-001-undo.md).

**Check:** test asserts mark → undo restores exact prior state, including
`completed_at`. Test that an entry pushed with an arbitrary inverse closure runs
it on undo, so the stack is not coupled to progress rows. A mark's toast reads
the label, then the run's new read count *of* its total *in* the run's title.

### ☑ 1.1 Range marking · M
Range marking through the range sheet and `POST /api/progress/range`, with five date modes and one undo. Task file: [TASK-002-range-marking.md](tasks/archive/TASK-002-range-marking.md).

**Check:** test marks sequences 5 through 200 of a run in one call and asserts
196 `issue_progress` rows, one per placement, in one round trip. Marks go to
this run's placements only (0.8a): an issue in the range also placed in another
run stays unread there. A range containing four placements that already carry a
March date leaves those four dates untouched (`DO NOTHING`). Spread over 10
placements writes non-decreasing dates from start to end with precision
`approximate`; No date writes NULL and `none`. A request whose `placementIds`
include an id from another run is rejected and writes nothing. Adopting 9 prior
reads writes 9 placements with `completed_at` equal to their original read dates
(NULL where those were undated) and the same precision (an `approximate` prior
read stays `approximate`), in one request, and one undo removes exactly
those 9. At 1280px, a click on the fifth row and a shift-click on the
twenty-second opens the sheet counting 18 placements. Manually: open
`hickman-krakoa` (641 issues), mark a 100-issue range, confirm no visible stall.

### ☑ 1.6 Resume pointer · S
A derived resume pointer per run in progress, and the spine hero's next-issue strip. Task file: [TASK-003-resume-pointer.md](tasks/archive/TASK-003-resume-pointer.md).

**Check:** test with a run where issues 1-5 and 7 are read; assert the pointer
returns issue 6. Mark issue 6 read in a different run holding it and assert the
pointer still returns 6. Render the spine hero for that run and assert that the
strip names issue 6 with its ordinal and its placement note, that its link's
accessible name starts *Next: 6 of*, and that it contains no element styled
`--brand` other than the Resume button. Mark every placement read and assert
that the strip is gone and the fully-read badge is rendered.

### ☑ 1.3 Bulk issue entry — parser and validation · M
The pure bulk-entry parser and its validation rules. Task file: [TASK-004-bulk-entry-parser.md](tasks/archive/TASK-004-bulk-entry-parser.md).

**Check:** unit tests for the parser against a fixture of 40 lines covering
every rule above, including the 8-volume Captain America case; `#1-12` expands to
12 in order; a line already in the run is flagged *skip*. No database is touched.

### ☑ 1.3c Bulk issue entry — review table and insert · M
The review table and the insert for pasted labels. Task file: [TASK-005-bulk-entry-review-insert.md](tasks/archive/TASK-005-bulk-entry-review-insert.md).

**Check:** integration test that pastes 24 lines into an empty run and asserts 24 issues in order, and that
a line matching an existing label adds a placement without a second `issues`
row. Test that the count in the header equals expanded lines minus duplicates
for the fixture paste (10 − 1 = 9), and that choosing *Insert after #336* places
the new sequences after it and renumbers later ones without touching their
progress rows. Pasting a label whose placement in this run was soft-deleted
restores the original row (same id, progress intact) and inserts nothing.

### ☑ 1.3b Add issues from a Metron search · M
Add issues from a live Metron search: your catalog first, responses cached. Task file: [TASK-006-metron-search-add.md](tasks/archive/TASK-006-metron-search-add.md).

**Check:** with a recorded Metron fixture: a search for `thor 337-340` returns 4
results in order; adding them creates 4 `issues` rows carrying `metron_id` and
`cover_date_source = 'metron'`, plus 4 placements; re-searching shows all 4 as
"already in this run"; an issue already in another run is reused, not
duplicated. A Metron failure renders the freeform fallback and writes nothing.
No page render calls Metron (assert through a mocked client that counts calls).
A mocked 429 with `Retry-After: 40` renders the rate-limited status line with
the countdown and a working *Type it instead*, and makes no second request
before it elapses.

### ☑ 1.4 Books bulk entry · M
Paste a list of books, with trigram near-duplicates flagged. Task file: [TASK-007-books-bulk-entry.md](tasks/archive/TASK-007-books-bulk-entry.md).

**Check:** paste a fixture of 15 lines where 9 exist and 6 don't; assert 6
inserts and 9 matches, zero duplicates. A line one letter off an existing title
(similarity ≥ 0.4) is flagged with that match and is not merged.

### ☑ 1.4c Add a book by search or by hand, to a destination · M
One add sheet for books: Open Library search or by hand, to a destination. Task file: [TASK-008-add-book-search-hand.md](tasks/archive/TASK-008-add-book-search-hand.md).

**Check:** adding an Open Library result to the Cosmere shelf creates one
`books` row with `open_library_id` and one `shelf_books` row; adding the same
book again, from search or by hand with the same title and author, reuses it
and says so; a by-hand book with no pages saves with null word count and still
lands in Someday (`to_read`, no plan row); an Open Library failure leaves By
hand working and writes nothing. (*On deck* is asserted in 1.7 and *Year or
quarter…* in 2.3, not here.)

### ☑ 1.4b Quick-capture inbox · S
The quick-capture inbox (`inbox`, migration `0010`) and its resolve flow. Task file: [TASK-009-quick-capture-inbox.md](tasks/archive/TASK-009-quick-capture-inbox.md).

**Check:** test that an inbox row saves with only `raw_text` set, and that
resolving it links `book_id` or `run_id` and stamps `resolved_at`. A note tagged
Watch resolves into a `/watch/add` URL carrying its text. `/inbox` lists only
unresolved notes, newest first, and the dashboard chip and `Inbox (N)` link to
it.

### ☑ 1.4d Promote the wishlist into Someday · S
D-39. `wishlist` holds 497 lines from the workbook's old To-Read tab that never
became books (`First Law - Joe Abercrombie`, with a genre; none links a
`book_id`). Nothing shows them. This task runs them once through 1.4's
paste-a-list review, so each becomes an ordinary Someday book (D-37:
`book_status = to_read`, no plan row) or is dismissed. Depends on 1.4.
*Since D-111 (2026-11-02):* the wishlist is settled by extract before the
final load instead (1.27), and 1.27 removes this screen.

- **A one-off screen**, `/books/add?from=wishlist`: the unresolved lines
  (`book_id IS NULL`) pre-filled into the *Paste a list* review, in workbook
  order, grouped by genre. Every line gets 1.4's treatment: matched against
  your library, then flagged when a title is within `similarity >= 0.4`
  (D-25), else proposed as new. Nothing is created without your accept, and a
  line can be edited before it is accepted.
- **The parser takes the sheet's form.** The lines use `Title - Author` with a
  plain hyphen, not 1.4's em dash; both parse. A line that names a series
  rather than a book (*First Law*, *The Warlord Chronicles*) is flagged
  *series?*, and you edit it to a book or dismiss it.
- **Accepting** creates or reuses the `books` row, writes `book_status =
  to_read` if the book has no status yet, and sets `wishlist.book_id`. One
  transaction per line. **Dismissing** deletes the line; the nightly backup
  still holds it.
- **When to run it.** The screen works on any database, but the promotion is
  done on production **after Step 14's final load** (OWNER-CHECKLIST): a load
  truncates `books` and would erase anything promoted before it. The table and
  `extract.py`'s `wishlist.csv` go in a later `chore/` PR, once the screen
  shows nothing left (D-39).

**Check:** a fixture of five wishlist lines — one matching an existing book,
one a letter off an existing title, one series name, two new — shows one match,
one near-duplicate flag, one *series?* flag and two proposed creations, and
writes nothing until accepted. Accepting all but the series line creates two
books at Someday (`to_read`, no plan row), links all four `wishlist.book_id`
values, and leaves an existing book's status untouched. `Title - Author` and
`Title — Author` parse the same. A dismissed line is gone from the screen and
from the table.

### ☑ 1.5 Dated reading log · M
Finish dates with their precision, `read_events` and *Change date…* (migration `0011`). Task file: [TASK-010-dated-reading-log.md](tasks/archive/TASK-010-dated-reading-log.md).

**Check:** test asserts a book finished 2024-03-11 appears in both a March 2024
query and a 2024 query; that reading it again creates a second `read_events`
row with `reread_of` set and leaves the first intact; and that `book_status`
still reports one current status. A backfilled year lands as `YYYY-07-01` with
precision `approximate`, and a date with the wrong precision violates the CHECK.
Test that marking a book `read` from the master list writes the event and leaves
an existing rating intact (R0-C1), and that `to_read → reading → read`
round-trips through the UI. A book marked read through the UI on 2026-10-02
appears under the 2026 year chip and in `books_by_year` for 2026; a `read` book
with no date appears under *No year*. Choosing *Year only* for 2019 in the
finish-date control stores `2019-07-01` / `approximate`, never `exact`, and
*No date* stores NULL / `none`. `finished_year` no longer exists. Up →
down → up preserves the rows, including their precision.

### ☑ 1.7 One period column on `reading_plan` · M
`reading_plan.period` with ordered quarters, and four to-read levels (migration `0013_plan_period`). Task file: [TASK-011-plan-period-column.md](tasks/archive/TASK-011-plan-period-column.md).

**Check:** test that `2027-Q1` reads back as year 2027, quarter 1, level
`quarter`; `2027` with a null quarter and level `year`; `on_deck` with a null
year and level `on_deck`; that `2027-Q5`, `2027-03` and `someday` are rejected by
the constraint, and so are a quarter row with a null ordinal and a year row with
one. `to_read_level` puts a `to_read` book with no plan row at `someday`, and a
book planned both `2027` and `on_deck` at `year`. The migration composes the
legacy columns without losing a row (a fixture with a two-year book keeps both
rows), and up → down → up restores them, asserting row values; the down raises
while an `on_deck` row exists. Ordinals: adding three books to `2027-Q1` gives
1–3; adding one to `2027-Q2` gives it 1 there; moving Q1's #2 to Q2 leaves Q1 at
1–2 and makes it Q2's 2; moving a quarter book to `2027` or `on_deck` gives it a
null ordinal and closes the gap; *move to top* on Q1's #2 gives a contiguous 1–2
with it first. Two concurrent reorders of one quarter never leave duplicate
ordinals, and after up → down → up every quarter is 1…N again.
`plan_granularity` no longer exists. Adding a book *On deck* from the add sheet
writes the book and its plan row in one transaction.

### ☑ 1.8a Design tokens and control states · M
`design/tokens.css` (palette 1c) in `globals.css`, the control-state matrix and the extended `test:tokens`. Task file: [TASK-012-tokens-control-states.md](tasks/archive/TASK-012-tokens-control-states.md).

**Check:** `npm run test:tokens` passes, and is proven to fail three ways: dark
`--sunk` set back to `#232935` (elevation), light `--faint-deco` set to `#98a1b0`
(outline contrast; 1c's is `#878b9c`), and a `font-size:10px` rule added to `globals.css`. A test
parses `globals.css` and asserts every class in the state-matrix list above has a
`(hover:hover)` hover rule, an `:active` rule, a `:focus-visible` rule and an
`[aria-disabled="true"]` rule. `grep -oE 'border-radius:[^;]+' src/app/globals.css
| sort -u` returns only `var(--r-*)` values and `50%` (circles). Screenshot `/comics` at 360px in both
themes before and after: the layout is unchanged, only the values move.

### ☑ 1.8 App shell · L
The app shell: the phone media bar, the tablet rail, the desktop sidebar, local icons and `Inbox (N)` (PR #109). Task file: [TASK-014-app-shell.md](tasks/archive/TASK-014-app-shell.md).

**Check:** screenshot at 360px, 768px, 834px and 1280px; assert no horizontal scroll
exists at any of them. At 768px and 834px the page renders the navigation rail, no top
media bar and no sidebar; each rail item shows a visible text label and is at
least 56px tall; every dashboard renders `.actionbar` with 48px controls and 12px of padding above and below them (amended by D-78). The rendered
HTML references no external host for an icon, font or script, and every `<svg>`
inside a button is `aria-hidden` while the button has a name. At 1100px the sidebar is
64px wide, each item has an accessible name, and focusing an item from the
keyboard shows its tooltip at once. At 1280px the sidebar is 224px wide; at
1440px the content box is 1056px wide and centred in the space beside it. At
1024px and up no dashboard renders the *in inbox* chip and the sidebar's Inbox
shows the count. At 360px *Watch* renders untruncated in the media bar, and the
phone `/comics` has at most one solid `--brand` fill above the fold. No computed
`color` inside `.bar` or `.side` equals `--ready`. With the page scrolled 400px,
every sticky element other than `.bar` and, from 1024px, the dashboard's `.pagehead` band has a computed `top` of at least
`--bar-h` (amended by D-78). The rendered HTML contains no U+26B2. Test that every phone route renders
exactly the same media nav.

### ☑ 1.8c Dashboard routes and the `/` redirect · M
`/comics`, `/comics/runs`, `/books/list`, and `/` redirecting to the last medium touched (PR #108). Task file: [TASK-026-dashboard-routes-redirect.md](tasks/archive/TASK-026-dashboard-routes-redirect.md).

**Check:** Test that `/` redirects to the last-touched medium and to `/comics`
for a user with no history. Test that a request carrying a garbage `rt_session`
cookie redirects a page to `/login` and answers a route handler 401 (R2-11). A
render test asserts that `/books/list` and `/comics/runs` print the query's
total, not the row count, for a fixture where the two differ, and no
same-origin link on any page answers 404.

### ☑ 1.8e Tablet frames to the feel pass · S
Depends on 1.8. Added at 1.8's close-out (owner, 2026-10-20), to be built next.
1.8's four 834px frames (`home`, `spine`, `bdash` and `status` in
`design/mockups.html`) draw the shell's geometry (the 72px rail, 32px padding,
the 40/44 title, the 48px thumb bar) around the phone's content reflowed into
one column. This task redraws their bodies to the feel pass: STYLE_GUIDE 14.5 and
Feel Review 10c, with `design/screenshots/tablet/01-comics-768-dark.png` and
`02-comics-768-light.png` as the picture for `home` (the Now hero, the Up next
shelf, the position telescope). `spine`, `bdash` and `status` have no tablet
PNG, so they follow 14.5's text. The mockup and its index only: no app code, and
the dashboards themselves are built by their own tasks (2.x). 1.8 capped the
telescope's width in the 834 frame's CSS (`svg.tele`) for the old drawing; the
redraw removes the cap.

**Check:** At `data-vp="tab"`, each of the four 834px frames' `.frame-in` has
`scrollWidth` equal to `clientWidth`. `home`'s frame draws the hero with its
cover 150px wide and 225px tall beside the number, run and lens (not stacked
above them); the Up next shelf shows five covers with a 16px gap; *Since
Tuesday* and *Also reading* share one row; the telescope is horizontal, with its
ladder in three columns. In `home` and `bdash` the side-rail blocks sit below
the main column as two columns in a 1.5 : 1 ratio. Each frame's thumb bar is
48px tall and its rail 72px wide. `design/mockups-index.md` still lists the four
frames, and its *Viewport frames* note no longer says the body is not redrawn.

### ☑ 1.8d Failed writes, skeletons and row markup · M
Task file: [TASK-027-failed-writes-skeletons-markup.md](tasks/archive/TASK-027-failed-writes-skeletons-markup.md). Split out of 1.8 (owner, 2026-10-19). Depends on 1.8, because the axe run
covers the finished chrome. From 1.8's text, this task owns *A failed write is
never silent* (the revert and the error toast; the sync pill is 1.8's), the
**Skeletons** bullet and the **Markup rules** bullet. The telecard, plan rail
and season rows have no loaded component yet (2.5b, 2.2b, 8.7), so their
skeletons are measured against fixtures built from the mockup's markup. 1.8b
then places the error toast above the thumb bar.

**Check:** A spine tick whose write fails (a mocked 500) reverts the tick and
raises the error toast with *Retry*, and *Retry* re-sends the same request.
Skeletons for the telecard, run rows, plan rail and season rows render within
2px of the loaded geometry at 360px, and their shimmer stops under
`prefers-reduced-motion`. An axe-core run over each dashboard reports no
`nested-interactive`, `button-name` or `link-name` violations.

### ☑ 1.8b Thumb bar and contrast · S
Depends on 1.8 and 1.8d (the error toast it places). Split out of 1.8 (R3-12).

The **thumb bar**: on every dashboard **and on the run detail** (`Mark #141 read ·
Mark through… · +`, design §14 → Run detail); this task owns the component
and its placement on both, 1.1 fills *Mark through*. The left slot is always
the medium's mark verb (`Mark #141 read`, `Log progress`, `Mark S2 watched`); `.btn` in it is 44px, `.iconbtn`
and the sheet close are 44px. `+ batch` opens the **batch sheet**: *Mark next
N* (stepper), *Mark through…*, *Log a session*. The undo toast is
`role="status" aria-live="polite"` and lasts 8 seconds, paused on hover or
focus.

`.actionbar` is fixed to the bottom of the viewport with a 44px minimum target and
`env(safe-area-inset-bottom)` respected.

**Slots** (D-25): 1 is the medium's mark verb, primary; 2 is the medium's second
verb (`+ batch` comics, `✓ finished` books, `+ Add` watch; `Mark through…` on the
run detail); 3 is search (`aria-label="Search (Ctrl K)"`) on dashboards and the
status screen, `+` *Add issues* on the run detail. **At 1024px and wider the
three dashboards move the same verbs into the page header, primary last, and
render no bottom bar; the run detail keeps the bottom bar at every width.**
The header's buttons are 44px with `--r-md`, in DOM and visual order *Search ·
+ batch · Mark #141 read* (books *Search · Finished it · Log pages*; an empty
state *Search · Start {next}*, with no batch or finish verb because nothing is
in hand). A primary label that does not fit truncates with an ellipsis and
keeps the full text in its accessible name. On the run detail at 1024px and up
the bar is glass across the content area with its buttons held to the 720px
column, 48px, primary first (STYLE_GUIDE §14.6). A
tablet (768–1023px) keeps the bottom bar on the dashboards too: it is a touch
device held in two hands (D-33, amending D-25's 900px).

**The mark verb names the issue, never the reading-order position** (M-10):
*Mark #141 read* is allowed only when the run spans one series; otherwise the
full label, *Mark X-Men (2019) #8 read*, truncated with a `title`. The same
rule applies to *Resume* on the run hero.

From the style guide (D-31; STYLE_GUIDE §9, Review N):

- **The bar.** Glass, like the header (1.8). The primary slot is `flex:1`, 44px
  (48 on a tablet), radius `--r-lg` 12 (FP-D10), `--brand` / `--on-brand`, and
  truncates with an ellipsis; `+ batch` is 44px
  with a 1px `--rule-2` ring; search is 44×44 with the drawn magnifier.
  `padding-bottom: max(12px, env(safe-area-inset-bottom))`, so the Android
  gesture bar never covers the verb (F2).
- **The toast sits above the bar, one at a time** (UX-N05, F3). It is pinned at
  `bottom: calc(var(--actionbar-h) + 8px + env(safe-area-inset-bottom))`. A new
  toast replaces the old one and commits the old one's action. It uses
  `--toast-bg` / `--toast-ink` with Undo in `--toast-link` 700 (SG-D3), its
  second line in `--toast-muted` (1.2's copy), and a 2px
  `--brand` countdown bar runs along its bottom edge over the 8 seconds and
  pauses with the timer. It enters with a 12px rise over `--dur-4`.
  At 1024px and up a dashboard has no bar to clear, so the toast sits at the
  bottom centre of the content box, 24px up; on the run detail it stays above
  the bar (STYLE_GUIDE §14.6).
- **The mark answers back** (P2; D-40, FP-D7; STYLE_GUIDE §14.3; Feel Review §3,
  and `design/LedgerComics.dc.html`, where it is live). One small client
  component wraps the thumb bar's mark button and owns four states, calling the
  existing optimistic mark action — it adds no second write path:

  | t | State |
  |---|---|
  | 0 | **Press.** Scale .97, brightness .88, `--dur-1`. The write goes out optimistically. |
  | 120ms | **Confirm.** The button turns `--ready` / `--on-ready` and reads *✓ #141 read*. The counts on screen tick (each number rises 70% with a fade, `--dur-4`), the run rail's segment grows and its head pill slides (`--dur-4`), and the toast enters. On the dashboard (2.4) the lens cell fills (scale .5 → 1.12 → 1, `--dur-4`) and a `✓ read` stamp lands on the hero cover. |
  | + `--dur-hold` | **Hold.** The green stays for 600ms. This is kept under reduced motion. |
  | 1.3s | **Next.** The next issue slides in from 20px right; if it is read elsewhere it carries the dashed grey hint, never green. The button returns to `--brand` with the next label. On the dashboard the marked cover joins the *Since Tuesday* stack. |

  Keyframes for the cell fill, count tick, cover slide, toast enter and toast
  countdown live in `globals.css`, all on `--dur-*` and `--ease-out`. Under
  reduced motion every state still appears, in the same order, with no movement.
  A failed write reverts the tick and raises the error toast (1.8d, R1-07): the
  green never holds over a failure. It replaces UX-N21's `.chk` sequence on the
  thumb bar; a spine `.chk` tap keeps the `.chk` fill (`--dur-2`). The component
  is used on the dashboards and the run detail.

**Check:** screenshot at 360px; assert the primary action button is within the
bottom 96px. At 360px the toast's bounding box does not intersect the primary
`.actionbar .btn`; two marks in a row leave exactly one toast on screen and the
first mark committed. Under emulated `prefers-reduced-motion` the `.chk`'s
computed `transition-duration` is `0s`. `getComputedStyle` reports at least
44px for every `.actionbar .btn` and `.iconbtn`, and a contrast script reports at least 4.5:1 for every
rendered text node outside an inactive control (`aria-disabled` or `:disabled`, WCAG 1.4.3) by its computed colour against its computed background (not a list
of token pairs: a literal `#fff` on `--brand` is 2.51:1 in dark mode, M-02) and 3:1
for the unchecked control ring, in both themes; `npm run test:tokens` passes. At
1280px no dashboard renders `.actionbar` and the header holds the primary verb; at
834px every dashboard renders it, with the primary action inside the bottom
96px; the run detail renders it at all three widths. At 1280px a dashboard's toast is
centred on the content box with its bottom edge 24px above the viewport's, and
at 1100px a primary verb whose label is truncated keeps the full label as its
accessible name. On a fixture run spanning two series the
thumb bar's verb contains the series name. **The mark storyboard:** with a
fake clock, a mark shows press at 0, the `--ready` button reading *✓ {label}
read* at 120ms and still at 700ms, and the next label in `--brand` after 1.3s;
under emulated `prefers-reduced-motion` the same four states appear at the same
times with every `animation-duration` and `transition-duration` at `0s`; a
mark whose write fails never shows the confirm state for longer than the
revert. Each `.actionbar .btn`'s computed `border-radius` is 12px.

### ☑ 1.10 Comics Up next queue · M
Requirement change, Sept 2026. data model 2.16, product § Requirement changes. One
ordered list of runs per user, open-ended: add, reorder, remove. No years,
quarters or capacity — do not add them. Mockups: the feel pass's comics
dashboard (Feel Review §2) for the shelf, and "Status — in flight, up next, done"
for the list. Depends on 0.8.

- `run_queue(user_id, run_id, ordinal, added_at)`, with primary key
  `(user_id, run_id)` and `UNIQUE (user_id, ordinal) DEFERRABLE INITIALLY
  DEFERRED`. Ordinals are contiguous from 1. Reorder and remove rewrite them in
  one transaction.
- `run_queue_state` view: the queue joined to `run_progress` and
  `run_readiness`, carrying state (`unstarted` / `reading` / `read`),
  readiness and the blocked-by count. The dashboard and the status screen both
  read it.
- **Add** from the run detail (*+ Up next*, which appends, and *Read next*,
  which goes to the top), run-list rows, the dashboard's *Ready when you are*
  rows (§15; it was *Unlocked and waiting*), and the status screen's *Ready, not queued*. A run that's already
  queued shows *In Up next · #3* rather than the button. Placeholder and
  soft-deleted runs can't be queued.
- **Reorder** by drag handle (long press on the phone) and *Move to top*.
  **Remove** from the row menu, with the 1.2 undo toast.
- **Dashboard: a cover shelf** (slot 2; D-40, FP-D2; STYLE_GUIDE §7 `shelf`,
  §14.1; Feel Review §2). The unstarted queued runs face out as covers
  (`--cover-shelf` 112, 2:3, `--sh-cover`, `--r-cover`) in queue order, each
  with its position number in a chip on `--overlay`, a two-line title, mono
  meta and its readiness badge, unchanged. **Start** is on the first card. The
  shelf scrolls horizontally (`scroll-snap-type: x mandatory`) and bleeds to
  the frame edge; a tablet shows five covers with a 16px gap. At 1024px and
  up it stops at main's edge instead, because a bleed would run under the side
  rail (FP-D18): four full covers and 80px of a fifth at 1024, five and a 16px
  sliver at 1280. There, under `(hover:hover) and (pointer:fine)` and only
  while the row overflows, ‹ › buttons page it by the number of visible
  covers; ‹ is disabled at the start. Touch scrolls it. The slot head
  carries the count and **Reorder**, which opens the existing reorderable
  queue list — **the same queue row** as the status tab (M-08): the named
  `button.drag` handle and the `⋯` row menu — so drag and the keyboard
  sequence live there and never on a cover. Until 4.3 a card shows the
  neutral cover placeholder. When the queue is empty: "Nothing queued —
  pick from N ready runs" (N computed, see 2.4), which links to *Ready, not
  queued*.
- ***Start* navigates, it never writes** (R1-08). It goes to
  `/comics/[runId]#p-1` — the run's first unread placement. The only controls
  that write progress are the spine's `.chk` and the thumb bar's mark verb, so a
  mistap on the dashboard cannot silently start a run. (Watch's equivalent is
  named for its target, *Start S1*, 8.7.)
- Starting or finishing a queued run changes nothing in `run_queue`. The view
  moves it between tabs, and unmarking a run back to zero restores it to its
  old place.

The queue is keyboard-operable: the drag handle is `<button class="drag"
aria-label="Reorder Simonson — Thor, position 2 of 12"
aria-describedby="dnd-help">`; Space lifts, arrows move, Space drops, Esc
cancels, announced through an `aria-live` region. The row menu offers *Move to
top · Move up · Move down · Remove*. Below the queue, *Ready, not queued* is its
own group with **+ Up next** per row. Mockup: `queue` (Up next, lifted row with menu, Done → Stopped, empty queue).

**Check:** adding three runs gives ordinals 1–3; *Read next* on a fourth puts it
at 1 and shifts the rest; moving #3 to the top gives a contiguous 1–4; removing
#2 leaves 1–3 with no gap, and undo restores the exact prior order. Marking one
placement of a queued run moves it out of the dashboard's Up next and into In
flight while its `run_queue` row is unchanged. Queuing a blocked run succeeds
and `run_queue_state` reports its blocked-by count. Queuing a placeholder is
rejected. Two concurrent reorders never leave duplicate ordinals. The documented
keyboard sequence (Space, Down, Down, Space) moves a row from position 2 to 4
with contiguous ordinals, and Esc mid-lift leaves the order unchanged. The
dashboard shelf renders the queue's unstarted runs in ordinal order with
**Start** on the first card only and no drag handle on any card, and
**Reorder** reaches a list where that keyboard sequence works. At 1280px the
shelf ends at main's edge, not the viewport's; with a fine pointer and twelve
queued runs ‹ › render and › moves it by five covers, and with three queued
runs they do not render.

### ☑ 1.9 Status screens: In flight · Up next · Done · M
Requirement change, Sept 2026. design §11. `/comics/status` and
`/books/status`, a single component with three tabs in this order and with these
names. The tab is in the URL (`?tab=inflight|next|done`). Film and TV follow in
8.8. Mockup: `design/mockups.html` → "Status — in flight, up next, done".
Depends on 0.8a, 1.8 and 1.10 — build the queue first.

| Tab | Comics | Books |
|---|---|---|
| In flight | Runs partly read, most recently touched first, each with its resume pointer (1.6) and a one-tap *Read #N* | `book_status = reading`, with words left |
| Up next | The queue (1.10) in your order, unstarted runs only, draggable. Then *Ready, not queued*: `ready_all` then `ready_hard` runs in track → block order, each with **+ Up next**, cost and leverage once 2.6 lands | The plan by level (D-37): each quarter in date order, its rows in `ordinal` order and reorderable with 1.10's queue row — the named `button.drag` handle and the `⋯` menu (*Move to top · Move up · Move down*) — within that quarter only (moving elsewhere is 2.3's sheet); after a year's quarters, its bare-year lane (unordered, by title; grey until 2.8); then **On deck** (unordered, by title). Someday is not listed: a closing row, *Someday · N books*, opens the master list's *To read* filter at that level |
| Done | Finished runs, latest `run_state.finished_at` first, **undated last** (`NULLS LAST` — every pre-cutover read is precision `none`, S-14) | `read`, grouped by year finished, *No year* last; DNF collapsed under *Stopped* |

Every progress meter fills with `--ready` (D-26), on this screen and every other;
there is one `.meter` style.

**The master list learns the levels.** For the *Someday* row to land somewhere,
this task gives `/books/list`'s *To read* filter a level control — *All ·
Quarter · Year · On deck · Someday* — read from 1.7's `to_read_level`, with
`?level=` in the URL.

Each tab label carries its count. Apart from the queue's order and each
quarter's order, nothing is stored; every row comes from `run_queue_state`,
`run_progress`, `run_readiness`, `plan_period`, `to_read_level` and
`book_status`. The dashboard's *Also reading* row (in the hero, D-40), the
*Up next* shelf's head and *Ready when you are → All N* link to the matching
tab, N computed.

*From TASK-017 (1.9, PR #117):* `book_status` holds no reading
position, so *with words left* has nothing to subtract from: until one is
stored, books In flight shows the book's word count. Where a position would
live is an open question in the Owner checklist (Decisions waiting on you).
The *Also reading* row is 2.4's; until then 1.9 links the dashboard's
*Mid-run* head to `?tab=inflight`.

**The bare-year lane is neutral until 2.8** (R1-10). Amber means a decision you
have not made, and it must clear when you make one — but nothing in Phase 1 can
give a plan row a quarter (2.3 is the picker, 2.8 is the bulk flow). So in this
task the lane renders grey with its count and no button. It turns amber and
gains *Place them* when 2.8 lands; put the flip in 2.8's check.

Tabs are `role="tablist"` links (`<a role="tab" href="?tab=next"
aria-selected>`) with arrow-key navigation. The resume button is labelled with
its target (*Read New Mutants (2019) #9*), truncated with a `title`. DNF and
dropped items sit in a collapsed `<details class="stopped"><summary>Stopped ·
3</summary>` at the foot of Done. Every tab has an empty state with exactly one
primary action (design §14). Books *Up next* is empty until a book is put
On deck (1.7) or planned (2.3): the plan starts empty (D-13), and 1.4c alone adds
only to Someday. So its action in this task is **Add a book** (the 1.4c sheet),
never a link to a picker that does not exist yet; 2.3 changes it to *Plan a
book* (S-L5).

**The tab strip** (STYLE_GUIDE §9, UX-N22): 44px tabs, counts in mono 11, the
selected tab `--ink` 600 with a 2px `--m-*` underline, the rest `--muted` 500.
The underline is one element per tablist that slides between tabs (`--dur-2`);
under reduced motion it moves without easing. **Every tab's empty slate is
drawn** (UX-X07): nine in all, three per medium, each with the design §14
copy and one primary action. The mockup has comics' three; this task adds
books' three and 8.8 adds watch's, closing *Not shown* #6.

**Check:** seeded test: a run with 3 of 10 placements read is in In flight and
not in Up next, even if it is queued; queued unstarted runs appear first, in
queue order; a ready run that isn't queued appears under *Ready, not queued*
and not above it; a queued blocked run appears in the queue with its amber
badge; an unqueued blocked run appears in neither section; a run with all placements read
is in Done; a run whose issues are all read *in other runs* is not in Done
(0.8); a run finished with undated reads sorts below one finished last week. A book planned `2027` appears after 2027's quarters and before
On deck, with no drag handle. Three books planned `2027-Q1` render in ordinal
order, and the keyboard sequence (Space, Down, Space) on the first leaves that
quarter at a contiguous 1–3 with it second; a lift never carries a row into
another quarter. A `to_read` book with no plan row is not on the tab, is counted
in *Someday · N books*, and appears when that row opens the master list at
`?status=to_read&level=someday`.
A DNF book appears only under Stopped. Tab counts equal row counts.
Each tablist contains exactly one underline element. Screenshot at 360px,
including every empty tab.

### ☑ 1.11 Slow down failed sign-ins · S
`POST /api/login` compares the passcode and answers at once, so nothing slows
a guessing loop (R2-12). D-23 made a four-or-more-word `APP_PASSCODE` the
defence and ruled out a throttle task. The owner reversed that half on
2026-10-02 (D-36). **Built in Phase 1's last sitting, with 2.11a, before
cutover**: from Step 14 the database is the only record. Today every
deployment, production included, also sits behind Vercel Authentication
(START-HERE 10e); this task must not assume that stays on.

- A failed sign-in waits one second before its `303` to `/login?error=1`. The
  wait is the same for a wrong passcode, an empty one and a wrong-length one.
  A correct one is never delayed.
- Stateless: the wait lives in the route handler, never in an in-memory
  counter, which a serverless instance does not keep and another instance
  never sees. Parallel requests can still guess in parallel, and the passphrase
  stays the defence against that. A per-client lockout would need a table: a
  schema change, so ask the owner first, and it is not part of this task.
- 6.13 replaces the passcode with real sign-in and keeps this delay on every
  failed credential.

**Check:** a vitest drives the route handler with fake timers. A wrong
passcode's response is still pending at 999 ms and resolves at 1000 ms, to
`/login?error=1` with no `rt_session` cookie. An empty one and a wrong-length
one behave the same. A right passcode resolves without advancing the timers
and sets the cookie. No test waits on a real clock.

### ☑ 1.12 Load the volume map into `volume_rules` · S
Coverage check, 2026-10-08; the load half of 3.9. **Built in Phase 1's last
sitting, before cutover.** 0.3 created `volume_rules` ("`volume_map.csv`,
editable in the app"), but nothing fills it: `etl/extract.py` applies the
approved rules in `etl/data/volume_map.csv` to labels and never writes them
to `seed/`, so `load` has nothing to copy and the table is empty. After Step
14's final load, `load` never runs again, so a rule not in the table by then
could only come back by hand through 3.9's editor.

- `etl/extract.py` writes `seed/volume_rules.csv` from the same approved rows
  `load_volume_map` reads: series text verbatim, `run_id` (NULL for an any-run
  rule), `issue_from` / `issue_to` (NULL for any issue), `year`. A row the map
  flags (`approved with no year`) is not written.
- `etl/load.ps1` and `etl/load.sh` copy it, after `runs` (its `run_id` is a
  foreign key), and `npm run rebuild`'s row counts list it.
- No schema change. Labels are already normalized by extract.
- **The bulk-entry review's *Always use 2004 for Captain America* switch**
  (mockup `bulk`; owner, 2026-10-09: built here, not in 1.3c). On a row
  flagged *ambiguous volume* (1.3), the switch stages an any-run, any-issue
  rule (`run_id` and `issue_from` / `issue_to` NULL) that 1.3c's confirm
  writes in the same transaction as the insert. 1.3c's caller passes the
  table's rules to the parser, so a series with a rule is no longer flagged.
  3.9's editor is still the only way to change or remove a rule.

**Check:** `npm run test:etl` covers a fixture map holding a run-scoped rule,
an any-run rule and an approved row with no year, and asserts that
`seed/volume_rules.csv` holds exactly the first two, with `run_id` NULL on the
second. `npm run rebuild` (development) reports a `volume_rules` count equal to
the approved rows in `volume_map.csv`.

### ☑ 1.13 Book extract — one book per title and author, a merge review, no workbook reads · M
Book extract: one book per title and author, the merge review in `book_review.csv`, and no read state from the workbook (D-41). Task file: [TASK-021-book-extract-merge-review.md](tasks/archive/TASK-021-book-extract-merge-review.md).

**Check:** `npm run test:etl` covers a fixture workbook in which:
- two books share a title under different authors and load as two rows, with
  one `same title` review row;
- an authorless To-Read sighting joins its one authored match;
- a one-letter typo by the same author is proposed and not merged, and after
  `decision = merge` it loads as one book under the `keep` spelling with its
  status;
- `Vol 1` / `Vol 2` is not proposed;
- a decision survives a second extract;
- a Read tab with a count row and a summary block, a Top Books tab and a
  `Completed` tick create no book and no `read` row, and `workbook_reads.csv`
  lists the title block and nothing below the count row;
- the King tab's word count loads;
- a `Read 2031` tab is discovered.

### ☑ 1.14 Open Library details for the workbook's books · M
The Open Library half of 4.2, moved before cutover (D-44), the
way 0.6 and 0.7 moved Metron. **Built in sitting 8, after 1.13.** The
workbook's books load with only what was typed: no cover, page count or Open
Library id on any of them, and a published year on 202. The pre-cutover shape
is a sidecar that extract folds in, so the data survives every re-extract.

- **`etl/enrich_books.py`**, modelled on `enrich_comics.py`:
  - `--dry-run` first;
  - a SQLite cache, `etl/.openlibrary-cache.sqlite` (gitignored; added to
    git.md's never-commit list), that is resumable;
  - Open Library's courtesy rate, with a real `User-Agent` naming the app
    (architecture § Metadata sources);
  - `npm run enrich:books`.
- **Matching.** It searches by title and author. A book is matched only when
  exactly one work has that title and author after `clean()` / `key()`. When
  the top result is a near spelling by the same author (similarity ≥ 0.4), it
  is proposed, not matched: the script appends a `book` row with
  `reason = open library` to 1.13's `book_review.csv`. Accepting it renames
  the book in extract, and the next enrich run rekeys `book_details.csv`.
  Anything else stays unmatched and is listed in the run's report with its
  candidates.
- **`etl/data/book_details.csv`**, keyed by title and author, holds
  `open_library_id` (the work key), `page_count` (`number_of_pages_median`),
  `cover_url` and `published_year`, plus `source` (`openlibrary` or `hand`).
  A `hand` row is never overwritten. Extract folds it into `books`.
  `published_year` fills only where the workbook has none.
- **No word count is stored from pages.** 2.1 estimates a missing count as
  `page_count × 275` and marks it `estimated` itself. ISBNs stay out, because
  `books` has no column for one.
- Covers are stored as URLs only. Whether to hotlink or cache them is 4.3's
  question.

**Check:** a dry run over 100 books reports the match rate and writes nothing.
`npm run test:etl`, with recorded responses and no network, covers:
- an exact match fills `page_count`, `cover_url` and `open_library_id`;
- a `hand` row survives a rerun;
- a near spelling writes a review row and no details;
- two candidate works match nothing;
- an accepted rename rekeys the details row;
- a workbook `published_year` is not replaced.

Then a real run over the catalog with the cache warm. The PR reports how many
were matched, proposed and unmatched, and `npm run rebuild` (development)
loads the details.

### ☑ 1.15 Track series, authors and universes · M
Book-ingest review, 2026-10-08 (product B6). **Schema; build attended in
sitting 8, after 1.13.** The workbook's Series tab is a list of what the owner
follows, and it mixes three kinds:
- series (*A Song of Ice and Fire*, *Red Rising*);
- universes that span series (*Cosmere*, *Grishaverse*; the Riordanverse is
  its own tab);
- authors (*Michael Crichton*, *Blake Crouch*).

Only series have a home (`book_series`, `series_progress`). A universe is a
fact about the work, like a film franchise, not a shelf (D-42).
Shelves stay the owner's free-form lists.

- **Schema.**
  - `book_universes(id, name)` and a nullable `books.universe_id`.
  - Three narrow follow tables, `series_follows`, `author_follows` and
    `universe_follows`. Each is keyed `(user_id, <entity>_id)` with
    `state IN ('tracking', 'reading')`.
  - The state is authored and stored (D-43): it stays `reading`
    between books until the owner changes it. A follow row is per-user, so it
    is never a column on the catalog table.
  - All four tables go in `src/db/export-tables.ts` (the follows in
    `USER_TABLES`), and both loaders truncate and copy them. No column is
    dropped or retyped, so no down file.
- **Views (`etl/views.sql`).**
  - `author_progress` takes the shape of `series_progress`: books listed and
    read per author, live books only, and a book with no status counts as
    unread.
  - `universe_progress` is the same per universe.
  - Each of the three progress views gains a `follow_state` column, NULL when
    not followed. Whether it is done is derived (read = listed), never stored.
- **Seed (extract).**
  - The Cosmere and Riordanverse tabs become universes, every row a member.
  - A Series-tab group that names neither a series nor an author (after
    1.13's review) becomes a universe only when it is on extract's hand list,
    `UNIVERSE_GROUPS` (Grishaverse; owner at 1.15's plan gate, 2026-10-26:
    the tab's other unmatched groups are misspelled or unlisted series), and
    the books listed under it in the Series tab are its members.
  - Every Series-tab group and the four author tabs become a follow at
    `tracking`. The tab's `Completed` column is not read.
  - A group that matches nothing goes to `unresolved.csv`, and its name is
    offered in `book_review.csv` so a near spelling can be merged.
  - A book listed under a group fills a missing `word_count` from the tab's
    count, source `stated`, never replacing one (owner, 2026-10-26).
- **Not here:** the control that changes a follow's state, and pages for
  authors and universes. 5.9 draws series; the rest is 5.11.

**Check:**
- `etl/test_views.sql`:
  - `author_progress` and `universe_progress` count read and listed books
    and exclude a soft-deleted book;
  - a book with no status counts as unread;
  - the `state` CHECK rejects any other value;
  - `follow_state` is NULL for an entity nobody follows.
- `npm run test:etl`: a fixture Series tab with one series, one author, one
  universe group and one unmatched name seeds exactly three follows at
  `tracking` and one `unresolved` row, and the Cosmere tab's books carry
  `universe_id = 'cosmere'`.
- `test/export-tables.test.ts` passes with the four tables.
- `npm run test:db:reset` migrates from zero.

### ☑ 1.16 Dates in `America/New_York` · M
Dates stored and shown in `America/New_York` (migration `0012`, D-67). Task file: [TASK-025-dates-in-new-york.md](tasks/archive/TASK-025-dates-in-new-york.md).

**Check:** a vitest at `2026-10-31T21:30-04:00` marks *Today* and the row
reads October 31 in the spine and the toast. A row stored before the change
reads the same calendar day after it. A `none`-precision row is still `none`
with a NULL date. The up → down → up test asserts row values, if a migration
is used.

### ☑ 1.18 Calibre: word counts, series, tags and reads for the books · M
Backlog intake, 2026-10-20; D-73. **Built in sitting 8, after 1.14** (and
after 1.15, which does not need it): it checks Calibre against 1.14's Open
Library answers and reuses that task's cache. The owner's Calibre library has
what no API does, real word counts from the Count Pages plugin, plus series,
tags, summaries, ISBNs and read dates.

*Amended 2026-10-26 (owner, D-83):* the command can be re-run until cutover, and
a Calibre book the Ledger doesn't have is created at **Unlisted** (1.21, D-86) instead
of being left out. After cutover the sync moves into the app (4.4).

*Amended 2026-10-27 (owner, D-87, at TASK-030's review):* **Calibre is the
source of truth for a book's data and its reads.** The owner edits Calibre and
nothing else, so a Calibre value replaces the workbook's, an Open Library
disagreement is reported rather than gating the fill, and every Calibre read
loads. Nothing waits on a decision except a near spelling, since two near
titles can be two books. Every disagreement is reported. The bullets and the
**Check** below are the amended contract.

- **`etl/calibre.py`** (`npm run calibre`):
  - It is given the library folder (`--library "C:/Users/…/Calibre Library"`,
    or `CALIBRE_LIBRARY` in `.env`).
  - It copies `metadata.db` to a temp file and opens the copy read-only
    (`mode=ro`), so a running Calibre is never locked or written.
  - It finds custom columns by lookup name (`#words`, `#read` and `#date_read`
    by default, each overridable by a flag), never by `custom_column_N`.
  - `--dry-run` reports the match rate and writes nothing.
- **Matching is 1.13's.** A Calibre book is a workbook book when title and
  author match after `clean()` / `key()`; a Calibre book with several authors
  matches on any of them. A near spelling (≥ 0.5, or one title the other plus
  a `: subtitle`; D-89, amended 2026-10-27 from 1.13's 0.4), or one title
  under another author, appends a `book_review.csv` row with `reason = calibre`, as 1.14
  does, with `keep` pre-filled with Calibre's spelling (D-87): `merge` renames
  the workbook's book to Calibre's, `separate` creates Calibre's. The Calibre
  book is held until the row is decided. Anything else is reported as
  unmatched, with its candidates.
- **A Calibre book that matches nothing is created** (D-83, amending D-73,
  which left it to 1.4c). Extract writes a `books.csv` row from Calibre's
  title, author, series and word count, with a `book_status` row at `unlisted`
  (1.21), or at `read` when Calibre has it read. 1.20's hold does not apply
  to it: having it is the owner's say-so (owner, at TASK-030's plan gate). A
  Comic record is skipped and listed; a Fan Fiction record comes in with
  `book_type` `Fan Fiction` (owner, at the plan gate).
- **`etl/data/calibre_books.csv`** is keyed by Calibre's title and author: the
  word count, series and index, ISBN, tags, type, the read flag and date, what
  Open Library said of the series (`confirmed`, and its own series when it
  differs). Calibre is the only source of its values (D-87). Extract folds it
  in after every workbook value:
  - `word_count`, as `stated`, replacing the workbook's. A workbook count that
    differs by more than 10% is reported in `unresolved.csv`.
  - `series` and `series_index` replace the workbook's, and a different
    workbook series is reported. A series Open Library contradicts still
    fills, and the disagreement is reported. Open Library is asked through
    1.14's client and cache; Hardcover has no client yet (4.2).
  - `tags` and `comments` are for `books.subjects` and `books.summary`
    (design §13), and the ISBN needs a `books.isbn`. **Stop and ask**
    before adding any of the three columns (CLAUDE.md). Until then tags and
    the ISBN stay in the CSV and do not load, and comments stay out of the
    public repo (owner, at the plan gate).
- **Reads load as Calibre has them** (D-87, amending D-73's review). A book
  Calibre marks read, or gives a date read, is one `read_events` row plus the
  `book_status` projection 1.5 defines; the date read becomes `finished_on`,
  as its Eastern day (D-67): `exact`, `approximate` for a column shown
  without its day, and July 1st `approximate` for a year-only one. A book
  already read keeps its read, and the second Calibre read is reported, not
  merged.
- Nothing ever writes to Calibre. The CSV is committed like the other
  sidecars; `metadata.db` and its temp copy never are.
- **Re-runnable until cutover** (owner, 2026-10-26). Run it after any change
  to the library: a new Calibre book appends its row, a changed one is
  rewritten in place, a removed one goes, a run over an unchanged library
  changes no sidecar byte, and the run prints what changed since the last
  one. After cutover extract stops, and nothing local may write the live
  database (D-18), so the sync moves into the app: 4.4.

**Check:** `npm run test:etl`, with a fixture `metadata.db` built by the test
(two books, `#words` and `#date_read` custom columns) and recorded API answers,
shows:
- an exact match fills a `stated` word count where the workbook had none, and
  replaces a workbook count that differs, reporting it when it is more than
  10% off;
- a series Open Library agrees with fills; one it contradicts also fills, and
  the disagreement is in `unresolved.csv`;
- a near spelling writes a `book_review.csv` row;
- a Calibre book matching nothing becomes one `books.csv` row with an `unlisted`
  status, and a second run over the same fixture leaves every sidecar
  byte-identical;
- a book Calibre has read loads one `read_events` row with its date and
  precision and a `read` status, and a book it hasn't read loads none;
- the fixture file's bytes and modified time are unchanged after the run.

Then a dry run over the real library, with the matched, proposed and unmatched
counts reported in the PR.

### ☑ 1.18b Calibre: universes, subseries, page counts and the Calibre id · M
Owner, 2026-10-27, after TASK-030's review; D-90. **After 1.18.** The owner's
Calibre library has two more grouping columns, `#superseries` and
`#subseries`, each a Calibre series column with its own index, and `#pages`
on about 4,500 books. `#superseries` is what the Ledger calls a universe,
with a reading order across series.

- **`etl/calibre.py`** reads `#superseries`, `#subseries` and `#pages` by
  lookup name (each overridable by a flag, as 1.18's columns are) and
  Calibre's book id, into new `calibre_books.csv` columns.
- **Schema** (approved by the owner 2026-10-27, D-90): `books.universe_position`;
  `book_subseries(id, name, series_id)` with `books.subseries_id` and
  `books.subseries_position`; `books.calibre_id`, unique where set (D-91).
  `book_subseries` joins `src/db/export-tables.ts`. Nothing is dropped or
  retyped.
- **Universes come from Calibre.** A book's `#superseries` sets its
  `universe_id`, and the index its `universe_position`. The workbook's
  universe tabs and the Series tab's universe groups only set
  `universe_follows` (D-43); a workbook membership Calibre doesn't share, and
  a followed universe with no Calibre books, are reported in `unresolved.csv`.
- **Subseries** set `subseries_id`, under the book's series, and
  `subseries_position`. One subseries name under two series is reported.
- **Page count:** `#pages` replaces Open Library's `page_count` (1.14), which
  still fills a book Calibre gives none. Word count stays Calibre's (1.18).
- **The Calibre id.** Every Calibre book the Ledger has gets its
  `calibre_id`. A book renamed in Calibre is matched on its id, stays the
  same book and takes Calibre's new title, and the rename is reported.
- **Books not in Calibre** stay books. Each workbook book with no Calibre id
  is a row in `etl/data/calibre_missing.csv` (title, author, the workbook tabs
  that list it, `decision`). `keep` silences it on later runs; a book added to
  Calibre leaves the file on the next run. The run prints how many are
  undecided.

*Amended 2026-10-28 (D-94):* 1.14b moves `book_details.csv` from Open
Library to Hardcover after this task. The Check's *Open Library page count* is
the details sidecar's page count, whichever source wrote it.

**Check:** `npm run test:etl`, with 1.18's fixture `metadata.db` given
`#superseries`, `#subseries` and `#pages` columns, shows:
- a book with a superseries loads that universe and its position, and a
  workbook universe membership Calibre doesn't share is in `unresolved.csv`;
- a book with a subseries loads it under its series, with its position;
- `#pages` replaces an Open Library page count, and Open Library still fills a
  book with no `#pages`;
- every Calibre book loads its `calibre_id`, and a fixture book renamed
  between two runs is still one book, with the new title;
- a workbook book Calibre doesn't have is one `calibre_missing.csv` row and
  still one `books.csv` row; `keep` survives a re-run; adding the book to the
  fixture library removes its row;
- a second run over the same fixture leaves every sidecar byte-identical.

`npm run test:db:reset` applies the migration. Then a dry run over the real
library, with the superseries, subseries and page counts filled and the
`calibre_missing.csv` count in the PR.

### ☑ 1.18c Calibre genres · M
Owner, 2026-10-27; D-90. **After 1.18b.** Calibre's `#genre` is multi-valued
and hierarchical (127 values; `Fantasy.Epic Fantasy`, `Young
Adult.Fantasy.Romantasy`). `books.genre` holds one value, from the workbook's
Read tab columns.

- **Schema** (stop and ask at the plan gate): `book_genres(book_id, genre)`,
  one row per Calibre genre, the full dotted path kept as Calibre writes it.
  It joins `src/db/export-tables.ts`.
- Calibre's genres replace the workbook's. `books.genre` stays until the
  screens that read it move to `book_genres`, which this task lists; a book
  with no Calibre genre keeps the workbook's.

**Check:** `npm run test:etl`, with the fixture given a `#genre` column, shows
a book with two Calibre genres loads two `book_genres` rows with their full
paths, a book with none keeps its workbook genre, and a re-run is
byte-identical. Then the real library's genre count in the PR.

### ☑ 1.14b Hardcover details for the books, by ISBN · M
Owner, 2026-10-28; D-94. **After 1.18c, before 1.20**, and before its real run
the owner fills the missing ISBNs in Calibre (*Download metadata*, then
`npm run calibre`). 1.14 matched Open Library by title and author, and Open
Library's titles are noisy enough that the match needed a review queue and
still picked graphic novels and omnibuses. Calibre holds an ISBN for 3,948
of its 4,393 books.

- **`etl/enrich_books.py` asks Hardcover**, not Open Library, keeping 1.14's
  shape: `--dry-run` (100 books, writes nothing), `--offline`, a resumable
  SQLite cache `etl/.hardcover-cache.sqlite` (gitignored, and added to git.md's
  never-commit list), `npm run enrich:books`. The token is
  `HARDCOVER_API_TOKEN` from `.env` (named in `.env.example`); without it the
  script stops and says so, except `--offline`. It sends a `User-Agent` naming
  the app, keeps to the `RateLimit` headers and waits out a 429's
  `Retry-After`.
- **By ISBN first.** A book's ISBN is its `calibre_books.csv` row's. One
  request asks for a batch of editions by `isbn_13` or `isbn_10` (a top-level
  query is one request, however many ISBNs it lists); an edition found is a
  match, and its book is the work.
- **Then by title and author**, for a book with no ISBN or no edition for it:
  Hardcover's search, one request a book. A result is matched only when it
  has the book's title and one of its authors after `clean()` / `key()` and
  is not a `compilation`. A near spelling by the same author (D-92's 0.5, or
  a `: subtitle`) is a `book_review.csv` row with `reason = hardcover`, never
  matched. For the plan gate: whether a pair whose titles are the same words
  reordered is never proposed (*Of Darkness and Dawn* / *Of Dawn and
  Darkness* score 1.00 and are two books).
- **`book_details.csv`** gains `hardcover_id` (the book's id). A matched
  row's `page_count` (the edition's pages, else the book's), `cover_url` (the
  edition's image, else the book's) and `published_year` (the book's release
  year) come from Hardcover with `source = hardcover`; `open_library_id` is no
  longer filled, and a `hand` row is never touched. Extract loads
  `hardcover_id` into `books.hardcover_id` (the column exists) and folds the
  rest in as 1.14 does: Calibre's `#pages` still wins (D-90), and the year
  fills only where the workbook has none.
- **The series cross-check** 1.18's `calibre.py` makes against Open Library
  (`calibre_changes.csv`'s `open library series differs`, D-93) compares
  Hardcover's series and position instead. Whether `calibre.py` asks through
  this client or extract compares the two sidecars is the plan's.
- Rows with `source = openlibrary`, and undecided `open library` review rows,
  are replaced by the run; decided `book_review.csv` rows stay. Removing Open
  Library's code is 6.19's.

**Check:** `npm run test:etl`, with recorded Hardcover answers, shows: two
fixture books with ISBNs match in one request and write `hardcover_id`,
`page_count`, `cover_url` and `published_year` with `source = hardcover`; a
book with no ISBN matches by title and author; a near spelling is a
`book_review.csv` row with `reason = hardcover` and no details row; a
`compilation` result never matches; a `hand` row is unchanged; a book with
Calibre `#pages` keeps them over Hardcover's; a 429 waits its `Retry-After`
and the run resumes; an `--offline` re-run leaves every sidecar
byte-identical; without `HARDCOVER_API_TOKEN` only `--offline` runs. Then a
dry run over the real books, with the counts matched by ISBN, matched by
title, proposed and unmatched in the PR.

### ☑ 1.4e Paste a list: title and author in their own cells · S
Backlog intake, 2026-10-20 (owner: *adding books isn't "title - author", it's
two fields*). *By hand* already has two fields. *Paste a list* still wants
`Title - Author` on one line, and its review shows the line as typed.

- The paste also takes two columns copied from a spreadsheet: a line with a
  tab splits at its first tab, title then author (`src/lib/book-parse.ts`). The
  dash grammar still works.
- The review table (1.4's `ReviewTable`) shows **Title** and **Author** as
  separate cells, each editable in place. Editing either re-runs that line's
  match (your library, then the near-duplicate check, D-25) before *Add*. A line
  with no author shows an empty Author cell with its reason under it, instead
  of *Add one after a dash*.
- The label and empty-state copy become *One book per line: Title - Author, or
  paste two columns (title, author)*, and the mockup's `add` frame follows
  (standing rule 6).

**Check:** a vitest parses `Piranesi\tSusanna Clarke` and `Piranesi - Susanna
Clarke` to the same title and author, and a tab-split line whose title has a
dash in it keeps the dash in the title. In the browser (0.11), editing the
Author cell of a line with no author clears its reason, and the line adds with
that author. Each cell has an accessible name (*Title, line 3*). Screenshots at
360px and 1280px.

### ☑ 1.4f Add books searches Hardcover · M
Owner, 2026-10-28; D-94. **After 1.4e, before 1.22.** 1.4c's *Search* lists
Open Library's top ten works as they come, edition labels, series suffixes
and omnibuses with them.

- **`src/lib/hardcover.ts`** replaces `src/lib/openlibrary.ts` in
  `POST /api/books/search`: Hardcover's `search` for books, ten results, one
  request a search, sent on submit (or as 1.22 has it), server-side with
  `HARDCOVER_API_TOKEN`, never in a response or a `NEXT_PUBLIC_` variable.
  Without the token, Search answers from your library only and says
  *Hardcover isn't set up here*, as Add issues does for Metron.
- **Cached** in a new `hardcover_cache` table (approved by the owner
  2026-10-28, D-94): `key`, `body`, `fetched_at`, as `open_library_cache`
  is, fresh for 7 days (D-62), a 429's `Retry-After` kept as its `hold` row.
  Rebuildable, so not in `src/db/export-tables.ts`. The migration only adds.
- **What lists.** A `compilation` is not listed. A result shows its title,
  with Hardcover's `subtitle` kept apart (the plan proposes how it reads), its
  author, its series and position, its year, and *est N words* from its pages
  as now. A query that is an ISBN (10 or 13 digits, hyphens allowed) lists
  that edition's book alone.
- **Adding a result** writes `hardcover_id`, `cover_url`, `page_count` and
  `published_year`. A result your library already holds (by `hardcover_id`,
  or by title and author, D-61) lists as your book, not a second copy.
- **The copy follows the source** (D-94): *From Hardcover*, *Hardcover · est
  174k words*, *Matched against your library first, then Hardcover*.
- **The docs it changes:** `.claude/rules/ui.md` (*Hardcover is
  backfill-only* goes), data model 2.15's add flows, architecture § Metadata
  sources. Open Library's code stays until 6.19.

**Check:** in the browser (0.11), with recorded Hardcover answers: searching
`piranesi` lists Hardcover's results under *From Hardcover*, and a compilation
in the recorded answer is not listed; adding one creates one `books` row with
`hardcover_id` and its cover, and adding it again reuses it and says so; the
same search again makes no request; a recorded 429 shows the rate-limited
state while your library's results still list; an ISBN-13 lists one result.
A vitest shows that with no token the route answers from the library with no
request, and that no response carries the token.

### ☑ 1.17 Started and finished: a start date for books, a derived span for runs · M
Backlog intake, 2026-10-20 (owner: *books: date started and ended; comics: a
run's date started and ended*). **Before cutover, in sitting 9**, for 1.5's
reason: a start date that isn't captured from the first day can't be
recovered later. Finish dates exist already (1.5). What's missing is when a
read began.

- **Books: a stored start, with its precision.** Proposed:
  `book_status.started_on` with `started_on_precision`, and the same pair on
  `read_events`, under data model 2.17's rule (NULL exactly when `none`).
  The start of a read in progress lives on `book_status`. Finishing copies it
  onto the new `read_events` row, so a reread keeps its own start (data model 2.18). **Stop and ask at plan time** (new columns, CLAUDE.md). No column is
  dropped or retyped, so there is no down file.
- **Writes go through `saveBookStatus`.** Entering *Reading* stamps today's
  Eastern day (1.16) as `exact`, unless a start already exists. The status
  control's date line gains *Started …* beside *Finished …*, both editable with
  1.5's picker (*Today · Pick a day · Year only · No date*). A start after the
  finish is refused, with the reason under the control.
- **Runs: derived, never stored.** `run_state` gains `started_at`, beside
  `finished_at`: the earliest dated read of the run's own placements. Undated
  reads (`none`) don't count, so a run with only undated reads has no start.
- **Where it shows:** the book row's meta, the run hero's span line (*Started
  Mar 2026*, or *Mar–Sep 2026* once finished) and 1.9's Done rows. Days taken
  (*16 days*) is computed in the query, never stored. 3.5's book sheet shows
  both dates (noted there).
- Extract loads no start dates (D-41). Calibre's come only through 1.18
  (which loads Calibre's reads as Calibre has them, D-87).

**Check:**
- Setting a book to Reading writes `started_on` as today in Eastern, `exact`.
- Finishing it appends a `read_events` row carrying the same start.
- Rereading it sets a fresh `started_on` and leaves the first read's row as it
  was.
- A start after the finish is refused and writes nothing; a `none` start has a
  NULL date.
- `etl/test_views.sql`: `run_state.started_at` is the earliest dated read of the
  run's own placements, ignores a read of the same issue in another run and a
  `none` read, and is NULL for a run with no dated read.
- `npm run test:db:reset` migrates from zero.

### ☑ 1.19 Comics Add remembers the last run · S
*From 1.8b (TASK-015, PR #114):* design §14 *Bulk add*,
**Remember the last run** you added to, so consecutive adds don't re-navigate.
1.8 ships the comics *Add* nav item `enabled: false` (`src/components/nav/items.ts`),
because no comics route adds without a run (TASK-014's open question; TASK-005's
note). This item remembers the run that last got an issue (per user, through
the existing add flow; where it is kept is the plan's to propose, and a new
column means stop and ask), and turns the item on so it lands on that run's
`/comics/{runId}/add`. With no run added to yet, it lands on `/comics/runs`.
Depends on 1.8 and 1.3c. **The Check below is proposed** (1.8b's plan, 2026-10-22).

**Check:** after adding an issue to run A from `/comics/A/add`, the comics *Add*
nav item is enabled in the two navs that draw medium items, the tablet rail
and the sidebar, and links to `/comics/A/add` (the phone's media bar draws no
medium items; its add is the thumb bar's *+ Add issues*, D-107); after a
later add to run B it links to `/comics/B/add`; for a user who has added
nothing it links to `/comics/runs`. A soft-deleted run is never the target.

### ☑ 1.20 Hold books with no Open Library match for review · M
*From fix/skip-placeholder-books (owner, 2026-10-26):* the owner doesn't want
a book loaded that Open Library has never heard of until they have looked at
it. On 2026-10-26, 804 of the 1,352 books extract loads had no
`book_details.csv` row (678 of them on the to-read lists, 126 only on the
author tabs or Coming Out).
Extract holds such a book out of `books.csv` and lists it in a review file
(title, author, tabs, the Open Library search it tried) with a blank
`decision`; `keep` loads it on the next extract, and a held book's status,
plan, release and universe rows wait with it. A book with an Open Library row
loads as today. Placeholder titles are already skipped
(`workbook_placeholders.csv`). For the plan gate: what a held to-read book is
in the meantime (out of Someday until kept), whether `hand` rows in
`book_details.csv` count as a match, and how 1.18's Calibre matches count.
Depends on 1.14. **The Check below is proposed** (owner, 2026-10-26).
*Amended 2026-10-28 (D-94):* it follows 1.14b, so a match is a
`book_details.csv` row from Hardcover: the hold is for a book Hardcover
doesn't know, and the review file lists the Hardcover lookup it tried (the
ISBN, or the search).

**Check:** `npm run test:etl`: a fixture book with no `book_details.csv` row is
not in `books.csv` and is listed in the review file with an empty decision,
and none of its status, plan or release rows load; `decision = keep` loads it
on the next extract with its status; a book with a `book_details.csv` row
loads unchanged; extract prints how many books are held.

### ☑ 1.21 Unlisted: the books you have but haven't put on your list · S
Backlog intake, 2026-10-26 (owner: *give all [Calibre] books a default status
below Someday … available during search, but not in my face on any list*).
D-83; named *Unlisted*, stored `unlisted`, by D-86 (it was *Owned*). **Built
in sitting 8, before 1.18**, which creates Calibre's other books at this
level. The ladder becomes Quarter · Year · On deck · Someday · **Unlisted**.
Someday keeps its line, *on your to-read list, not planned*. Unlisted is *in
your library, not on your list*.

- A fifth `book_status.status` value, `unlisted`, beside `to_read`,
  `reading`, `read` and `dnf`, with no CHECK on the column (owner, at
  TASK-029's plan gate: no migration). No column is added, dropped or retyped.
- **Out of the way.** `to_read_level` reads only `to_read`, so an Unlisted book
  has no level and is on no plan rail, capacity sum, dashboard slot or status
  screen, and in no year total. The master list's *Everything* leaves it out,
  and a fifth chip, *Unlisted · N*, shows only them. The progress views
  (`series_progress`, `author_progress`, 5.12's) count it as unread, as they
  count a book with no status today.
- **Found by search.** The master list's search, the add sheets' library
  search and 6.1 find it, tagged *Unlisted* (1.22).
- **One verb to promote it.** An Unlisted row and its sheet offer *Add to
  Someday* (writes `to_read`, with Undo) beside 1.4c's other destinations.
  Adding an Unlisted book through 1.4c to Someday or On deck moves it there
  instead of reporting it as already there; a shelf leaves it Unlisted.

**Check:** with a fixture of one `unlisted`, one `to_read` and one `read` book,
*Everything* lists two and the *Unlisted* chip lists one with the count 1; a
master-list search for the Unlisted book's title finds it; `to_read_level`, the
status screens and the plan rail never return it; *Add to Someday* writes one
`to_read` row and Undo puts back `unlisted`; a series holding one read and one
Unlisted book reads `1 / 2`.

### ☑ 1.22 Search as you type, and where each result comes from · M
Backlog intake, 2026-10-26 (owner: *search on finish typing, not just Enter …
any time there is a search (add books, filtering, etc), after a few characters
and a delay in typing … make it clear in search results where the result came
from (Open Library or Calibre/my list)*). D-84. Depends on 1.21 for the
*Unlisted* tag.

- **When it searches.** Every search box in the app (today the master list,
  Add books and Add issues) searches once the text is at least 3 characters
  and typing has paused for 500 ms. Enter still searches at once. A newer
  query aborts the older one's request, and a late answer to an old query is
  dropped. Under 3 characters, the results clear instead of searching.
- **The external APIs.** This amends `.claude/rules/ui.md`'s *searched when the
  user submits a search in Add* to *when the user submits or pauses typing*
  (D-84); this task edits the rule. Answers stay cached (D-53, D-62), so
  retyping a query asks no API, and the rate-limited states of 1.3b and 1.4c
  are unchanged. Add issues is the expensive case, because one search is up
  to ten Metron calls (D-60). The plan proposes whether its Metron half waits
  until the label parses as complete (`thor 337-340`, not `thor 33`), and the
  PR says which.
- **The master list** searches by replacing `?q=` without a history entry per
  keystroke, so one Back leaves the list rather than taking letters off.
- The hint *Searches when you press Enter* becomes *Searches as you type*.
- **Where each result comes from.** Every result row carries a source tag,
  in text and not colour alone: a library book shows where it sits (*Someday*,
  *On deck*, *Q1 2027*, *Reading*, *Read*, *Unlisted*), an Open Library result
  *Open Library*, a Metron result *Metron*. The group heads *In your library*
  and *From Open Library* stay. A *Calibre* tag on a book that is also on your
  list needs the Ledger to remember which books Calibre matched (for example
  `books.calibre_id`), a new column: **stop and ask** at plan time. Until then
  a Calibre-only book shows as *Unlisted*.
  *Amended 2026-10-27 (D-90):* 1.18b adds `books.calibre_id`, so the *Calibre*
  tag reads it and this task adds no column.
- *Amended 2026-10-28 (D-94):* it follows 1.4f, so the outside results are
  Hardcover's: the source tag reads *Hardcover* and the group head *From
  Hardcover*, and the Check's *recorded Open Library answers* are Hardcover's.

**Check:** in the browser (0.11), with recorded Open Library answers: typing
`pir` and pausing lists results without Enter; typing `pi` and pausing makes no
request; typing `piranesi` quickly makes one request, not six; a library result
shows its level tag and an Open Library result its source tag, each part of the
row's accessible name; the master list narrows as you type, and one Back leaves
it. A vitest with fake timers shows the older request aborted when a newer
query starts.

### ☑ 1.23 Audiobooks: listening, and a listen that counts as a read · M
Backlog intake, 2026-10-26 (owner: *audiobook listening: a separate status
under books, a separate column on a book if I've listened to it, shown only if
I'm listening or have listened … it counts as completed, but I want separate
stats and an icon to make it clear it was listened to or is being listened to;
the book summary shows reads and listens as different things*). D-85. **Before
cutover, in sitting 9**, for 1.5's and 1.17's reason: a finish logged without
saying it was a listen can't be told apart later.

- Proposed: a `listening` value of `book_status.status` (in progress, by ear),
  and `read_events.format` (`text` | `audio`, NOT NULL, default `text`, with a
  CHECK), so every read already logged is `text`. **Stop and ask at plan time**
  (a new column, and a new status meaning, CLAUDE.md). No column is dropped or
  retyped, so there is no down file.
- **A listen is a read.** Finishing from *Listening* sets `read` and appends a
  `read_events` row with `format = audio` through `saveBookStatus`, so series,
  author and universe progress, the Read filter and year totals count it as
  they count any read. A second listen is a reread (data model 2.18).
- **Said with a glyph.** A drawn headphones glyph with an `aria-label`
  (*Listened*, *Listening*) sits beside the status wherever a book's status
  shows: the master list, the status screens, search results (1.22) and the
  sheet. A book only ever read on the page shows none.
- **Listening is its own group.** The status control offers *Listening* beside
  *Reading*, and the books In flight screen (1.9) lists *Listening* as its own
  group after *Reading*.
- **The book's summary counts them apart:** *Read 2× · Listened 1×* on its
  master-list row and its sheet (3.5, noted there). The *Listened* part appears
  only when the book has a listen or is being listened to.
- **Separate stats, derived.** `books_by_year` gains a listened count beside
  its total (from `read_events.format`, never stored); the total still
  includes listens. 2.2's *2026 so far* and 6.2's charts show the split (noted
  there).
- **For the plan gate:** whether a listen counts against the year's reading
  capacity (2.1's word budget) or runs alongside it; whether a book can be
  Reading and Listening at once when you switch format mid-book (proposed: no,
  one in-progress state); whether a listen records its length.

**Check:**
- Setting a book to *Listening* and then finishing it writes `read` and one
  `read_events` row with `format = audio`; every read logged before the
  migration is `text`.
- `series_progress` counts the listened book as read.
- `books_by_year` returns a total that includes the listen, and a listened
  count of 1.
- In the browser (0.11), the row shows the headphones glyph with the accessible
  name *Listened*; a book only read on the page shows none; a book with two
  reads and one listen says *Read 2× · Listened 1×*.
- In flight lists a Listening book under *Listening*, not *Reading*.
- `npm run test:db:reset` migrates from zero.

### 1.24 — removed 2026-11-02 (D-111)
It made a wishlist accept on 1.4d's screen move one of 1.18's Unlisted books
to Someday, with an undo of the accept. It was built (TASK-042) and closed
unmerged (PR #182) when the owner moved the wishlist into extract: its rule,
an exact match to an Unlisted book loads at `to_read`, is 1.27's now. The
number is not reused.

### ☑ 1.25 Sheets parity audit · S
From the owner, 2026-10-28 (D-95). Cutover freezes both Sheets, so anything
the owner still does in them stops the day after unless the app does it. The
M1–M9 gate was drawn from the plan, not from the Sheets, and it already
misses some things: Step 14 says catalog and prerequisite edits are made in
the app from cutover on, but that is 3.1–3.3; the To-Read tabs budget a year
and its quarters by word count, which is 2.0, 2.1, 2.2, 2.2b and 2.3; the
top books per year are 3.4. The audit finds the rest instead of guessing.

From a fresh export of both workbooks, `docs/cutover-parity.md` lists every
tab, what the owner reads or does there today, and for each use one of: a
ticked roadmap entry that does it; an open entry, which joins 1.26's
**Depends on** and is pulled into M9's order; or *won't carry*, with the
owner's reason. A use no entry covers gets an entry written here and agreed
with the owner first, like any entry with no Check. Tabs of one shape (the
`Read 20XX` and `To-Read 20XX` tabs) may share a section that names each.
No code. Depends on nothing, and the earlier it runs the better: its list
decides how far away cutover is. Re-read it against the final export before
1.26.

**Check:** every tab name a fresh export of `etl/data/Comics.xlsx` and
`etl/data/Books.xlsx` holds (`py -c "import pandas as pd; [print(n) for f in
('etl/data/Comics.xlsx', 'etl/data/Books.xlsx') for n in
pd.ExcelFile(f).sheet_names]"`) appears in `docs/cutover-parity.md`; every use
listed there ends in a roadmap ID or *won't carry* with a reason; the file
says the owner signed it off, and when; and 1.26's **Depends on** names every
open ID it lists.

### ☑ 1.27 Extract resolves the wishlist, before cutover · M
From the owner, 2026-11-02 (D-111, amending D-39; replaces 1.24). The old
To-Read tab's lines (`wishlist`, 497 of them) were to be promoted on
production after the final load through 1.4d's review screen,
`/books/add?from=wishlist`, which nothing in the app links to. Most of them
are questions (a near spelling, a series name, a line with no author), the
kind extract's review sidecars already settle before any load. So
`npm run extract` settles them, and the final load carries the answer.

- A line naming a seed book by its exact title and author (D-61, compared as
  extract compares books) is that book. An Unlisted one, a book only Calibre
  has (1.18, D-86), loads at `to_read` (Someday: no plan row, D-37); a book at
  any other status keeps it.
- Every other line is a row of `etl/data/wishlist_review.csv` (`genre`,
  `raw_entry`, `title`, `author`, `reason` new|similar|series|no author,
  `near`, `similarity`, `decision`), keyed by `raw_entry`. `near` is the
  closest seed book (≥ 0.5 trigram similarity, D-92). `decision` is `create`
  (a new book from the row's `title` and `author`, which the owner may edit,
  at `to_read`), `link` (the line is the `near` book: an Unlisted or
  statusless one loads at `to_read`) or `drop`. Decided rows survive every
  run, as `book_review.csv`'s do (D-68); an undecided row loads nothing and is
  rebuilt each run; the run prints how many are undecided. A row whose line
  has left the workbook is reported stale.
- Once it lands: the `wishlist` table (a migration with
  `drizzle/down/<tag>.sql`, and its `src/db/export-tables.ts` entry),
  `seed/wishlist.csv`, and 1.4d's screen go: the `?from=wishlist` branch of
  `src/app/books/add/page.tsx`, `src/components/WishlistReview.tsx`,
  `src/components/WishlistLoading.tsx`, `src/lib/wishlist-review.ts`,
  `src/app/api/books/wishlist/route.ts`, `acceptWishlist` and
  `dismissWishlist` in `src/db/writes.ts`, `unresolvedWishlist` and
  `seriesNames` in `src/db/queries.ts`, their CSS and tests, and the
  `wishlist` row in `design/mockups-index.md`.

Depends on 1.18 and 1.21 (done). Cutover (1.26) waits until no row is
undecided. Open question for the plan: about 386 lines need a decision (on
the 2026-11-02 development data), so whether a `reason` gets a default the
owner can take in bulk (`drop` every `series` row, `create` every `new` one)
rather than deciding each row. **The Check below is proposed.**

**Check:** `etl/test_*.py`: an extract over a To-Read tab holding an exact
match to a seed book, an exact match to a Calibre-only book, a near spelling,
a series name and a line with no author writes `wishlist_review.csv` with a
row for each of the last three and none for the first two; the Calibre-only
book loads at `to_read` with no `reading_plan` row, and the matched book's
status is unchanged; rows decided `create`, `link` and `drop` load a new
`to_read` book, the `near` book at `to_read`, and nothing; a second run keeps
every decision and leaves the file byte for byte. The migration passes an
up → down → up test on the TEST database; `wishlist` appears nowhere in
`src/`; `npm run test:all` is green.

### ☑ 1.14c Page counts from Hardcover, word counts from Calibre · S
Owner, 2026-11-08 (D-130; amends 1.14b and 1.18b). **Before 1.26.** 1.18b
made Calibre's `#pages` replace Hardcover's page count (D-90), but `#pages` is
estimated from the ebook file and runs well above print, so a book with no word
count gets an inflated `pages × words per page` estimate. And Calibre's ISBN is
often an ebook edition's, so the matched edition's count can be inflated too.

- **`etl/enrich_books.py`** keeps both Hardcover counts in `book_details.csv`:
  the book's (its default edition's) and the matched edition's, each in its own
  column (names are the plan's). Where the cache already holds the answer it is
  reused; the plan says what a re-fetch of the rest costs against Hardcover's
  5,000 a day.
- **Extract's order:** a `hand` row; else Hardcover's book-level count; else
  the matched edition's; else Calibre's `#pages`. Word counts don't change:
  Calibre's `stated` count wins (D-87), and an estimate still comes only from a
  page count of 50 or more (`book_words`).
- **Add books (1.4f)** stores the book-level count first, then the edition's,
  from the answer it already fetches. 4.4's sync does the same for a book
  Calibre creates.
- The real run reports, in the PR, how many books' page counts changed and how
  many estimated word counts moved with them.
- The same PR rewrites `.claude/rules/schema.md`'s *Calibre owns a book's
  groupings, its page count and its id* to this order.

**Check:** (proposed; the owner agrees it by merging or edits it first)
`npm run test:etl`, with recorded Hardcover answers: a fixture book with a
Hardcover book-level count, a different edition count and a Calibre `#pages`
loads the book-level count; one with only an edition count loads that; one
Hardcover gives none loads `#pages`; a `hand` row is unchanged; every word
count is still Calibre's; an `--offline` re-run leaves every sidecar
byte-identical. `etl/test_views.sql`: a book with no word count estimates from
the loaded page count. A vitest test: a book added from a Hardcover result
stores the book-level count. Then a dry run over the real books, with the
counts in the PR.

### ☑ 1.17b Dates when you start and finish, and on every read · M
Owner, 2026-11-08 (D-131; extends 1.17). **Before 1.26.** 1.17 stamps a start
silently when a book enters *Reading*, and its date line edits only the latest
read. The owner wants to be asked at the moment, and to fix any read later.

- **Reading asks the start.** Setting *Reading* or *Listening* writes the
  status and today's Eastern start at once, as now, and opens the *Started*
  picker on *Today*: *Today* or Esc keeps it, another day re-dates it. One
  Undo restores what was there before.
- **Read asks both.** Setting *Read* opens *Started* (the stored start, else
  *No date*) and *Finished* (*Today*) together; confirming writes both, and a
  start after the finish is refused with 1.17's reason.
- **Every read.** The date line gains *All reads (n)* when a book has more than
  one read: each read with its format glyph (1.23), its *Started* and
  *Finished*, each editable with 1.5's picker. Re-dating an earlier read
  changes its `read_events` row only; re-dating the latest keeps `book_status`
  in step, through `saveBookStatus` or a sibling helper in `src/db/writes.ts`
  (the plan's). 4.4 sends the latest finish to Calibre.
- **Where.** The Library row (as now), the books dashboard's *Now* and the
  status screens (In flight, Up next, Done). Not search results.
- **Stop and ask at plan time** if the plan changes how a stored date is
  written or interpreted (CLAUDE.md). No new column is proposed.
- **Not drawn yet.** The status control's frames in `design/mockups.html` gain
  the two pickers and the read list before they are built.

**Check:** (proposed; the owner agrees it by merging or edits it first) in the
browser (0.11): setting a book to *Reading* opens *Started* on *Today*; picking
an earlier day writes that `started_on`, `exact`, and Undo restores the status
and start before. Setting it to *Read* opens both; confirming writes one
`read_events` row carrying both dates; a start after the finish is refused and
writes nothing. A book with two reads lists both under *All reads (2)*;
re-dating the first changes only its `read_events` row, and re-dating the
second changes it and `book_status`. The same control works from *Now* on
`/books` and from `/books/status`; a search result has none. axe passes at
every width.

### ☑ 1.17c Log a past read of a book already read · S
Owner intake, 2026-11-24 (*ability to add a "read" date in the past*).
Marking a book Read already takes any past finish: 1.17b's *Finished*
picker, as a day, a month or a year. What it can't do is add a read. *Read*
on a book already Read re-dates its latest read (1.5), so a 2019 read can't be
logged beside a 2024 one.

- **Where.** The date line (1.17b), with one read or *All reads (n)*, gains
  *Add a past read*: *Started* (optional) and *Finished*, with 1.5's picker,
  and the format, text or audio (1.23).
- **The write.** One new `read_events` row, through a helper in
  `src/db/writes.ts`. A read that finishes after the latest keeps
  `book_status` in step as 1.17b does; an earlier one leaves `book_status`
  alone. No rank is written (3.4b: ranks move only through the rank helpers).
  Undo deletes the row and puts `book_status` back. How `reread_of` chains a
  read logged before others is the plan's, and it asks first if that rewrites
  an existing row.
- **Stop and ask at plan time** if it changes how a stored date is written or
  interpreted (CLAUDE.md). No new column is proposed.
- 4.4's sync sends the latest finish, so a past read that becomes the latest
  changes `#date_read` on the next run.

**Check:** (proposed; the owner agrees it by merging or edits it first) with
the test database, a book read 2024-03-10 gets a past read finished
2019-06-01: it has two `read_events` rows, `book_status` still finishes
2024-03-10, and `book_reads` counts the book in 2019 and in 2024; Undo leaves
one row. A past read finished 2025-01-05 moves `book_status`'s finish to
2025-01-05. In the browser (0.11) at 360px, *Add a past read* opens both
pickers, a start after the finish is refused and writes nothing, and axe
passes.

### ☑ 1.29 Refresh production's comics from `Comics.xlsx`, books untouched · M
Owner, 2026-11-08 (D-128). **Before 1.26.** From the books cutover on,
`LEDGER_LIVE=true` makes `rebuild` and the full `load` refuse, and both would
truncate every progress table, the books' included. But `Comics.xlsx` stays
the record for comics until 1.28, so production's comics need a load of their
own.

- **Extract, comics only.** A flag on `npm run extract` (its name is the
  plan's) reads `Comics.xlsx` and the comics sidecars and writes only the
  comics seed files; the books seed is neither read nor written.
- **A comics-only load** (its own script with `.ps1` and `.sh` twins, or a
  switch on `load`: the plan's) truncates and reloads the comics catalog and
  comics progress in one transaction: runs, tracks, blocks, prerequisites,
  events, issues, placements, credits, `issue_progress`, `edition_progress`,
  the queue, the volume map and eras. It never truncates, cascades into or
  writes a books table. The plan lists every table that references a run, an
  issue or a placement (the inbox's links, comic `read_events` rows) and what
  happens to it.
- **It runs while `LEDGER_LIVE` is true,** and refuses once a second flag
  (proposed: `LEDGER_COMICS_LIVE`) is true in the env file, naming it and
  changing nothing; 1.28 sets it. It asks before running, as `rebuild` does,
  and only the owner runs it against `.env.live` (CLAUDE.md).
- Marks made in the app's comics screens between 1.26 and 1.28 are replaced
  by the next comics load, as before cutover: the sheet is the comics record
  until 1.28 (D-128).
- The same PR teaches the new command to `.claude/kit.json`'s
  `destructiveGuard`, CLAUDE.md's *Production is disposable*,
  `docs/COMMANDS.md` and START-HERE Step 14.

**Check:** (proposed; the owner agrees it by merging or edits it first) on the
test database, loaded from fixtures, with a book read, a plan row, a follow and
a shelf written: the comics-only load replaces a changed run, issue, placement
and read mark, and every books table has the same rows before and after; it
runs with `LEDGER_LIVE=true`, and with `LEDGER_COMICS_LIVE=true` it refuses,
naming the flag, and changes nothing; the comics-only extract writes no books
seed file; `npm run test:etl` passes.

### ☑ 1.30 Bring the Library and Now back under their JS budgets · M
Owner, 2026-11-10 (PR #222, 1.17b). The book status control now asks the dates
(*Started* after *Reading*, *Started* and *Finished* together for *Read*) and
sits on Now and every status row. Its client code ships with every Library row
and with the dashboard, and took `/books` to 175,918 bytes of JS and
`/books/list` to 171,581 bytes and 65 requests. PR #222 raised the budgets to
177,000, 173,000 and 65 as a stopgap (`docs/02-architecture.md` § Performance
budget); this entry brings them back, so the next feature does not start from
a raised ceiling.

- **Measure first.** The plan says where the bytes are: the control's two
  pickers and their reasons, `FinishDate`, the start re-date, what each Library
  row hydrates. PR #222's attempt (the read list as a lazy chunk) saved under
  250 bytes and added a request, so guesses are not enough.
- **Then load less of it up front.** For example the pickers and their logic
  only when a row is opened, one component shared with the sheets that use
  `FinishDate`, or the control drawn from the server until it is touched. The
  plan picks, and keeps the control's behaviour and tests as they are.
- **Put the budgets back.** `scripts/perf/budget.json` and the table in
  `docs/02-architecture.md` return to `/books` 175,000 and `/books/list`
  170,000 bytes and 64 requests, with a line saying why they were raised and
  when they came back.

**Check:** (proposed; the owner agrees it by merging or edits it first) on the
branch's Vercel preview, Lighthouse's median of three measures `/books` at no
more than 175,000 bytes of JS and `/books/list` at no more than 170,000 bytes
and 64 requests; the budget table and `scripts/perf/budget.json` show those
numbers again; the Lighthouse job passes; and the status control's tests
(`test/reading-log.test.tsx`, `test/e2e/start-dates.spec.ts`) pass unchanged.

### ☑ 1.31 Settle the Owner checklist before the books cutover · S
Owner, 2026-11-14, at 4.2's close-out (TASK-084, PR #255). Follow-ups have
been queuing owner decisions and actions in `docs/OWNER-CHECKLIST.md`
(*Decisions waiting on you*, *Actions from follow-ups*, *Approvals from
follow-ups*). Some of them change the books data the last load carries,
for example the full `npm run enrich:books` run (1.14b, 1.14c) and 4.2's
question about the shared Hardcover matching rule. This entry is the
sitting where every open item is settled before 1.26. The owner decides and
runs every command. An answer that needs code becomes its own entry or a
note on the task that will do it, and an item that can wait says so.

**Check:** (proposed; the owner agrees it by merging or edits it first)
before 1.26's final load, every unticked box under *Decisions waiting on
you*, *Actions from follow-ups* and *Approvals from follow-ups* in
`docs/OWNER-CHECKLIST.md` is either ticked with where it went, or ends
*after the switch:* with a reason; 4.2's Hardcover matching question is
answered there; and `etl/data/book_details.csv` on `main` holds no
`openlibrary` row (the full `enrich:books` run has replaced them).

### ☑ 1.26 Cut the books over from the Sheets · M
From the owner, 2026-10-28 (D-95). START-HERE Step 14 as an entry, so the
switch has a box and a Check like any other work: a fresh export and extract,
the last load of production, `LEDGER_LIVE=true` in `.env.live` and in the
repo variable, both Sheets renamed as archives and set read-only with the
app's URL at the top. The wishlist is settled before the final load, by
extract (1.27, D-111), not on production after it. The owner runs every
command; Claude never runs one against `.env.live`
(CLAUDE.md). Every box in Step 14's *Before the switch* is ticked first,
including that adding a run and marking reads feel faster than the sheet.
The entry is ticked on the day of the switch. The month of running both
(D-18) follows it, with its *Done when* in Step 14.

*Amended 2026-11-08 (D-128): the books cutover.* The export and the extract
still read both workbooks, the last full load of production happens here, and
`LEDGER_LIVE=true` goes on straight after, so `rebuild` and the full `load`
refuse from then on. Only `Books.xlsx` is archived read-only. `Comics.xlsx`
stays the record for comics: 1.29's comics-only load refreshes production's
comics from it until 1.28, the comics cutover. The month of running both
compares the books. From here extract no longer loads books, so Calibre's
changes arrive through 4.4's sync, built before the switch.

*Amended 2026-11-10 (D-139): the books work of Next and Later comes first.*
The owner pulled fourteen more books entries ahead, so the app the books
switch to already plans, ranks, shelves, parks and queues: what the plan
rail shows can be acted on, and what the owner records from the first day
has a place. Only 2.1b, 3.5 and the read-only pages (5.9, 5.11, 5.12, 4.3,
Phase 6) stay after the switch.

*Amended 2026-11-23 (D-172): nine more entries before the switch.* The owner
pulled ahead the entries converted to tasks that day: the Calibre sync's
year-only date and near spellings (4.4b, 4.6), Parked through every undo
(5.18), Open Library removed (6.19), the preview's growth gate and the
browser suite by area (0.13, 0.15), and where the book sits redesigned
(6.21). They come with the two entries those build on: 0.14c (every page
measured, which 0.13's ceilings start from) and 6.23 (the design review
whose drawing 6.21 builds). 0.13 and 0.14c finish only with
`LIGHTHOUSE_MODE` on (D-158), and 6.23 is the owner's session in Claude
Design, so the switch now waits on both.

*Amended 2026-11-25 (D-186): rehearsed on development first.* The final load
starts the plan, shelves, owned copies, the listen queue, Parked books, the
inbox and the Calibre decisions empty, so the switch has an *In the app, after
the load* list in Step 14. Before production, the owner runs *The switch*
against development and then that list, which doubles as the minimum test of
the books screens; Step 14's *Before the switch* gains the box. The entries
from the 2026-11-24 intake (0.14f, 1.17c, 2.0c, 2.10c, 4.3b, 4.4c, 5.7b, 5.9c,
5.11b, 6.26, 6.27) are not gates unless the owner pulls one ahead.

**Depends on:** 1.25; the open Phase 1 entries the books need (1.14c, 1.17b)
and 1.29, so the comics can still be refreshed after the switch; 2.11a and
1.11 (done); and every open entry `docs/cutover-parity.md` names for
`Books.xlsx` (1.25): 2.2b and 2.3 (the year and quarter budget, after 2.0, 2.1
and 2.2), 3.4 (top books), 4.4 (the Calibre sync), 5.1 (shelves, the Dark
Tower reading order) and 5.7 (books coming out); 5.17 (what you own), which
the owner pulled ahead (D-132); and the entries the owner pulled ahead on
2026-11-10 (D-139): 2.2j and 2.2k (the book's row and the books page), 2.7,
2.8, 2.10 and 2.10b (editing and planning the year), 3.4b (ranking as you
finish), 4.2, 4.5 and 4.5b (Hardcover backfill and Calibre's genres), and
5.5, 5.14 and 5.15 (DNF with a reason, the listen queue, Parked); and 1.31
(the Owner checklist settled, owner 2026-11-14); and the entries the owner
pulled ahead on 2026-11-23 (D-172): 0.13 and 0.15 (the preview's growth gate,
the browser suite by area), with 0.14c, which 0.13 builds on; 4.4b and 4.6
(the Calibre sync's year-only date, a near spelling decided on the page); 5.18
(Parked through every undo); 6.19 (Open Library removed); and 6.21 (where the
book sits, redesigned), with 6.23, whose drawing it starts from.

**Check:** the owner, after the switch: `npm run rebuild -- -EnvFile .env.live`
and `.\etl\load.ps1 seed-final -EnvFile .env.live` both refuse, naming
`LEDGER_LIVE`; `gh variable get LEDGER_LIVE` prints `true`; 1.29's comics-only
load still runs against production and leaves every books table's row count
as it was; `Books.xlsx` carries its archive name and opens read-only, with the
app's URL at the top; and the books read this year, on `/books/status` in
production, match the frozen sheet.

### ☐ 1.26b After the books cutover: the owner items that waited · S
Owner, 2026-11-30, at 1.31's walk of the Owner checklist (TASK-115). Four
items under *Actions from follow-ups* in `docs/OWNER-CHECKLIST.md` wait for
the switch, because nothing the final load carries depends on them:
`design/STYLE_GUIDE.md` § 9's typed and held stepper (D-123) and § 14.5's
short-window rail (D-190), both changed in the design tool because the file
is protected; a books shelf on live, made after the final load so the load
doesn't wipe it, before `LIGHTHOUSE_MODE` goes back on (0.14c, 0.13); and
0.13's throwaway branch, which proves the JS-growth gate and its
`perf-growth` label. The owner does each; Claude ticks it in the checklist
with where it went.

**Depends on:** 1.26.

**Check:** (proposed; the owner agrees it by merging or edits it first) after
1.26, the four boxes in `docs/OWNER-CHECKLIST.md` § Actions from follow-ups
whose *after the switch:* names 1.26b are ticked, each with the date it was
done or where it went; `design/STYLE_GUIDE.md` § 9 no longer says "rather
than type" and § 14.5 no longer says *Below about 1010px tall the middle
scrolls and the foot stays*; and `/books/shelves` on live lists at least one
shelf.

### ☐ 1.28 Cut the comics over from the Sheets · S
Owner, 2026-11-08 (D-128). START-HERE Step 14's comics half, after the books
cutover: a fresh `Comics.xlsx` export and a comics-only extract, the last
comics-only load of production (1.29), `LEDGER_COMICS_LIVE=true` in
`.env.live` (and wherever else 1.29 reads it), and `Comics.xlsx` renamed as an
archive, read-only, with the app's URL at the top. The owner runs every
command. Every box in Step 14's comics *Before the switch* is ticked first,
including that adding a run and marking reads feel faster than the sheet. A
month of running both for comics follows (D-18).

**Depends on:** 1.26, 1.29; and every open entry `docs/cutover-parity.md`
names for `Comics.xlsx` (1.25): 3.1, 3.2, 3.3 (catalog and prerequisite
edits) and 5.10 (recording a trade bought), with 5.6, which 5.10 depends on.

**Check:** the owner, after the switch: the comics-only load refuses against
`.env.live`, naming `LEDGER_COMICS_LIVE`; `Comics.xlsx` carries its archive
name and opens read-only; and the runs finished, on `/comics/status` in
production, match the frozen sheet.

### ☐ 1.28b Remove the comics load · M
From the tech debt review (TD-51, `docs/review/tech-debt.md`; owner,
2026-12-26, D-281: the comics rebuild stays until the comics cutover). Once the
month of running both for comics is over, about 3,900 lines load nothing: the
comics half of `etl/extract.py`, `load-comics` in both shells, and the scripts,
tests and data files only they use. 4.1 and 4.3 still plan work in
`etl/enrich_comics.py`, so the plan first settles whether its Metron part stays
or moves to TypeScript.

**Depends on:** 1.28 and its month of running both; 4.1 and 4.3 settled.

**Check:** (proposed; the owner agrees it by merging or edits it first)
`npm run verify`'s chain passes with the comics load gone; no npm script, doc or
`.claude/` file names a command that is gone; and what 4.1 and 4.3 still need
runs as it did.

### ☑ 1.9b Where you are in a book: words left on In flight · M
Owner, 2026-11-30, at 1.31's walk of the Owner checklist (TASK-115), from
TASK-017 (1.9, PR #117). Roadmap 1.9 asks for books In flight *with words
left*, but nothing stores how far into a book you are, so In flight shows the
book's word count. This entry stores a reading position and shows words left.
Where the position lives is the plan gate's question: a page or a percent on
`book_status`, or a log of reading sessions (which 6.12's timer would also
write). Either is a schema change, so the plan stops for the owner's yes
(CLAUDE.md); it is read state, so it lives on a progress table, never on
`books`, and carries no `user_id` (D-91). Words left is derived in
`etl/views.sql`, never stored. A listen (1.23) asks the same question in
minutes; whether this entry answers it too is the plan's.

**Check:** (proposed; the owner agrees it by merging or edits it first) in
the browser (0.11) at 390px, light and dark: a book Reading with a word count,
its position set to 40% through the app, shows words left equal to 60% of its
word count on its In flight row (`/books/status?tab=inflight`), and after the
position moves to 75% it shows 25%; the position survives a reload; a Reading
book with no position still shows its word count; axe passes.

---

## Phase 2 — The pace engine

**Goal:** Answer "is 2027 overcommitted" and "what does this run really cost": the pace engine, the books and comics dashboards, the telescope and unlock cost. **Milestones:** M10–M12 (2.11a in M7).

### ☑ 2.0 Settings · S
R1-05. The screen that owns `reading_settings`, and the reason 2.1 onward have
inputs at all. Nothing in any phase built it, and it was missing from
the route table (architecture § Routes and data access); every capacity figure on the books dashboard, the
plan rail, the move sheet and the rebalance sheet reads from it, so without this
they are stuck on a seeded guess. Mockup: `settings`.

`/settings`: minutes a day and words a minute. There is no plan granularity:
the plan is quarters only (D-38), and 1.7 drops `plan_granularity`. The 0.3
migration creates the table; this task seeds one row per user (45 min/day, 185
wpm — the workbook's figures) and lets it be edited. Controls are real (design §14 → Settings): the minutes stepper is two
labelled buttons around an `<output>`, switches are `role="switch"`. The volume
map line reads *67 rules · 61 series*. They look as STYLE_GUIDE §9 draws them: a
36×20 switch (on: `--brand` track, `--on-brand` knob; off: `--sunk` with a
`--faint-deco` ring and a `--muted` knob) in a 44px row; a `role="group"` stepper
of 32px buttons on `--sunk` with a mono `<output>`.

Later tasks extend this screen and do not create it: 2.1b adds *Measured from
sessions* and **Use these**, 6.11 adds the density toggle. (2.7's stretch-year
acceptance is its own `plan_acceptance` table and banner, not a Settings field —
R3-14.)

*Export* moves here from the nav: 1.8's sidebar and rail carry it at their foot, and the phone has no *Export* until this screen does (owner, 2026-10-19; from TASK-014).

**Check:** test that a user with no row gets the seeded defaults and that 2.1's
capacity view reflects an edit — changing 45 to 60 min/day moves the 2027 figure
— without a redeploy. The stepper is a button group with an accessible name, and
the page has one `<h1>`.

### ☑ 2.0b Type a setting, and hold to step · S
Owner intake, 2026-11-05 (owner: *settings: modify the number directly with
numpad; maybe hold down button goes faster*). D-123. Depends on 2.0.

- **Type it.** The number in a stepper is a button named for its row (*Edit
  minutes a day*). A tap swaps it for an `<input inputmode="numeric">` with the
  value selected, so a phone opens its numpad. Enter or leaving the field
  commits; Esc puts the old value back; an empty field or anything that isn't
  a number changes nothing. A value past a bound commits the bound and shows
  the reason the stepper already gives (*The highest is N*).
- **Hold to go faster.** Pressing and holding − or + repeats after 400ms, and
  speeds up the longer it is held. It stops at a bound, on release, and when
  the pointer leaves or is cancelled. A tap is still one step, and a keyboard
  press still steps once.
- **One save.** Both go through `PaceSettings`'s existing wait, one save 500ms
  after the last change, so a long hold is one `PATCH` with the final value.
- **Not drawn yet.** The mockup's `settings` frame gains the input, and
  `design/STYLE_GUIDE.md` § 9 (*a number you step*) comes from the design tool
  after this: it is a protected file, and D-123 governs until then.

**Check:** component tests: typing 45 and Enter in *Minutes a day* changes it
to 45; a value over the maximum commits the maximum and shows the reason; Esc
and an empty field leave the value as it was; with fake timers, a hold repeats,
repeats faster after its first second, and stops at the bound and on release; a
tap steps once. `PaceSettings`: a hold sends one `PATCH`, carrying the final
value. In the browser (0.11), the input has `inputmode="numeric"`, focus
returns to the number after a commit, and axe passes. Screenshots at 360px and
1280px.

### ☑ 2.0c A pace change reaches the plan without a reload · S
Owner intake, 2026-11-24 (*changing reading time updates plan*; 2026-11-25:
*I wanted it to happen automatically, not need a new load*). Capacity is
derived from the pace on every render (`plan_capacity`, hard rule 2), but
`PaceSettings` saves with a `fetch` and leaves the client's router cache
alone. So the Plan screen and the books dashboard, opened again with Back or
from the nav, can show the capacity from before the change until a reload.

- After a save succeeds, the app drops its cached screens (`router.refresh()`,
  or the Next 16 way the plan reads in `node_modules/next/dist/docs/`), so the
  next visit to Plan or the dashboard renders at the new pace. A failed save
  changes nothing beyond 2.0's failed-write line.
- Nothing stored changes: the pace stays the only input, and nothing is
  recomputed on save.

**Check:** (proposed; the owner agrees it by merging or edits it first) in the
browser (0.11): open Plan and note this year's capacity, go to Settings and
change *Minutes a day* from 45 to 90; Plan reached with the browser's Back, and
again from the nav, shows the capacity for 90 minutes without a reload, and the
books dashboard's budget line agrees. A save that fails (the route answering
500) leaves the capacity as it was.

### ☑ 2.1 Capacity view · M
Depends on 1.7 and 2.0.

`reading_settings` (minutes/day, words/minute) plus a view summing planned word
counts per year and per quarter against capacity. A bare-year row counts against
its year and no quarter; On deck and Someday count against nothing (D-37). Word counts
missing a `stated` value fall back to `page_count × 275`, marked `estimated`.
Annual capacity is minutes/day × words/minute × the days in the year (45 × 185
× 365 = 3,038,625 words; a quarter is a quarter of that, ≈ 760k).

*From TASK-022 (1.14, PR #130):* `page_count` comes
from Open Library's `number_of_pages_median`, which can be far off: *Harry
Potter and the Sorcerer's Stone* has 16 (a picture-book edition), and a few more
sit under 100. At `× 275` that is a 4,400-word estimate, so the plan should say
how 2.1 treats an implausible page count (a floor, a flag, or a `hand` row in
`book_details.csv`, which enrich never overwrites).
*Amended 2026-10-28 (D-94):* after 1.18b and 1.14b a page count is Calibre's
`#pages`, else the owner's edition's from Hardcover by ISBN, so the
picture-book case should be rarer; the plan still says how an implausible
count is treated.

**Check:** test with 45 min/day at 185 wpm over 2027 and a fixture plan of
3.58M words returns 118% ± 1% (3,585,000 / 3,038,625), and reports what share
rests on estimates. (The check once said 4.1M, which is 135%: S-06.)

### ☐ 2.1b Reading sessions — after-the-fact entry · S
Depends on 2.0.

**Scope cut by D-8** (was M). The point of this task is honest *input* to the
capacity engine: two numbers the owner typed once, replaced by observed ones.
That needs a way to record a session and a way to apply the result — not a
timer. The start/stop timer, the timer chip and the *Tonight* card defer to
**6.12**, which keeps the argument and drops the surface area.

In scope: a session sheet with an **after-the-fact minutes entry** ("read 35
minutes"), attach-to (book or run) and a delta (pages or issues); `/session`;
Books' *Log progress* and the batch sheet's *Log a session* open it.
`Recalculate from sessions` in Settings (2.0) replaces the typed wpm and
minutes/day with observed values behind an explicit **Use these**, and the
capacity card flags when the setting has drifted from reality. Mockup:
`session` — build the right-hand entry path, not the timer. product #20.

*From 1.8b (TASK-015, PR #114):* the batch sheet
(`src/components/BatchSheet.tsx`) ships *Log a session · Log* as
`aria-disabled="true"`, with the reason *Sessions aren't here yet.* Enable it
here to open the session sheet, and drop the reason.

Out of scope, deferred to 6.12: the start/stop timer and its persistence, the
**timer chip** in the thumb bars and sidebar footer, the **Tonight** fit card,
and *Estimated time to finish* on the run hero and in-flight rows. Those last
two were already gated behind "at least five sessions exist", so nothing
regresses by moving them: with no timer there is no runaway-session problem to
solve in HORIZON (R1-12 defers with them).

*From TASK-049 (2.2, PR #196):* until sessions exist, the
books dashboard's Now shows the page count, the start and the time left for
the whole book, with no `p. n of N` and no meter (owner, at 2.2's plan gate),
and its *Log progress* / *Log pages* verb is `aria-disabled` with the reason
*Logging pages arrives with sessions (2.1b)*. Give Now its position and its
6px `--ready` meter here, and enable the verb to open the session sheet.

*From TASK-167 (1.9b, PR #405):* a book's position is already stored:
`book_status.position_percent`, a whole percent set from the books In flight
row (D-207), with words left derived in the `book_position` view. A
session's page delta moves that percent (pages over the book's
`page_count`) rather than storing a second position, and Now's *p. n of N*
and meter read it.

**Check:** test that 10 sessions totalling 400 minutes over 20 days with known
word counts computes minutes/day and wpm within 1% of hand-calculated values,
and that Settings shows the drift rather than silently overwriting — **Use
these** is the only thing that changes the stored setting. A session entered
with implausible minutes still saves but is shown, not hidden, in the
*Measured from sessions* list.

### ☑ 2.2 Books dashboard · M
Five slots in this order, per the feel pass (D-40; STYLE_GUIDE §14.1–§14.2,
Feel Review §4), which replaces "Books — v4" in `design/mockups.html` on layout
and copy: **Now** (the book in hand, or *Between books*); **Up next in Qn**, a
cover shelf of the current quarter's books in `ordinal` order with **Reorder**
(1.9's quarter list); **This quarter**, the single-quarter strip (FP-D8);
**On deck**; and **2026 so far**. Depends on 1.7, 1.8, 2.1 and, for the
sittings line, 2.1b.

*From 1.8e (TASK-028, PR #111):* the 834px `bdash`
frame in `design/mockups.html` is drawn from this feel pass at tablet width
(STYLE_GUIDE §14.5): the horizontal hero around a 150 × 225 cover, *Up next in
Q4*, *This quarter*, and *On deck* | *2026 so far* stacked below as two columns,
1.5 : 1. Build the 768–1023px layout from it.

*From 1.23 (2026-10-26 intake):* **Now** shows a book being listened to as it
shows one being read, with the headphones glyph, and *2026 so far* gives
listens beside reads (*31 finished · 6 listened*), from `books_by_year`'s
listened count.

*From the second 2026-11-02 intake (D-108, D-110):* **Now** gains 2.2d's
*Next in* line, and **Between books** its *Or keep going* rows, both from
`follow_next`; build them with 2.2d, not here. The master list stops being
`/books`: it is the Library (2.2e), which lands first or with this entry, so
the list keeps a nav item.

- **Now** is the only large thing (`--r-hero`, the art band on `--art` once
  4.2 stores it): the cover (`--cover-hero`), the title in Newsreader
  (`--fs-hero-name`), the author, `p. 212 of 468` in mono, a 6px `--ready`
  meter, and *Started 21 Sep · about 30 pages a sitting · 7 sittings* once 2.1b
  has sessions. Time left is still evenings at your own session length, never a
  date: *at your set pace* before sessions exist and *at your measured pace*
  after. It is never blank and never hidden.
- **Between books** (§14.2; §15) replaces the old empty state. A 72px cover of
  the last finished book with a `--ready` check, a `✓ finished · Sun` badge,
  *Between books.*, a line saying what you finished and how long it took
  (*You finished Piranesi on Sunday, 245 pages in nine days. Nothing's on the
  go, and that's fine.*, from 1.5's dated reads; an undated finish says what,
  not when), the top of the current quarter's plan (the lowest-ordinal
  `to_read` book, D-37), and *Pick something else*. The thumb bar's verb starts
  the top of the plan, named.
- **This quarter** (FP-D8) is one strip for the current quarter against the
  760k rule: *Q4 2026 · 3 of 7 read · 615k planned · 760k a quarter*. The full
  plan rail stays on `/books/plan` (2.10); 2.2b's rail component draws this
  strip as a one-quarter rail.
- **2026 so far** is three this-year counts on `--raise` (books, pages, new
  authors), one line, linking to Stats (6.2). Never the backlog.

**Desktop** (§14.6; Feel Review §11d; `design/screenshots/desktop/07…10`): Now,
*Up next in Qn* and *This quarter* in main; *On deck* (Situation) and *2026 so
far* in 1.8's side rail. The hero has 2.4's geometry with a 168×252 cover, the
title at 32/36 (`--fs-hero-name-desk`), the page count at 32/36 mono, and the
meter under the lens's 480px cap. The shelf gets ‹ › only when it overflows
(1.10). *This quarter*'s strip fills its card's inner width, each block k / 760
of it, with the 760k rule at the right edge. *On deck* rows hide **Plan** at
rest and reveal it on row hover or `:focus-within` with a fine pointer, as
2.4's *+ Up next* (FP-D15). *Between books* drops *Finished it* from the header
and names the top of the plan in full on the primary; below about 1100px it
truncates and keeps the full title in its accessible name. No capacity card and
no *Place them* at any width until the question below is answered.

*From 1.8b (TASK-015, PR #114):* 1.8b builds and
unit-tests `ThumbBar`'s books configuration (`src/components/ThumbBar.tsx`):
the bar *Log progress · ✓ finished · search*, and the header *Search · Finished
it · Log pages*. Since `/books` was still a redirect, nothing renders it yet.
Render it here, wrapped in `VerbsProvider`, as the comics dashboard is.

**Open, stop and ask before building** (the feel pass is silent): the old
dashboard had a capacity card with **Rebalance** and **Accept** (2.7) and an
amber unplaced-entries card with **Place them** (2.8). The feel pass draws
neither. Where those decisions surface now — an amber card in slot 4 when one
is open, the strip's own badge, or `/books/plan` only — is the owner's call.

**The capacity number is amber past 100%, never red**, and the word "behind"
does not appear anywhere on this screen.

**Check:** the feel-pass screenshots (the header's widths, themes and
reduced-motion and reduced-transparency passes) of reading and *Between books* —
no horizontal scroll, the capacity rule legible, the primary action inside the
bottom 96px. The five slots render in the order above. Nothing on the screen
resolves to `--danger`. With nothing reading, Now renders *Between books* naming
the last finished book, and its offer is the current quarter's lowest-ordinal
book that is still `to_read` (D-37), named on the button; with nothing ever
finished it omits the finished line. The strip's planned total equals 2.1's
figure for that quarter. *2026 so far* has three counts, all this year.
At 1280px *On deck* and *2026 so far* are in the side rail, and **Plan** follows
2.4's hover rule for *+ Up next*.

### ☑ 2.2b The plan rail · M
Depends on 2.2 (the slot) and 1.7. Split out of 2.2 (R3-12). Since D-40 the
dashboard shows one quarter of it (FP-D8, 2.2's *This quarter* strip); the
four-column rail is `/books/plan`'s (2.10). The component and its rules below
are the same for both.

A quarter is a column, a book is a block sized by its word
  count, and a dashed rule across all four columns is the quarterly capacity
  (760k at the current settings). Blocks stack from the foot of the column in
  the quarter's `ordinal` order (D-37), so the cumulative total crosses the rule
  at the end of your order: blocks whose cumulative total crosses the rule are
  hatched, and they are always the books you ranked last. Every block is a `<button>` with an accessible name (*Piranesi, 65k
  words, estimated, Q1 2027*) and at least a 24×24px hit area, merging sub-24px
  neighbours into a `+N · Nk` stack button; estimated counts (`data-wc="estimated"`)
  have a dotted top edge and a `~` prefix, with a legend tag. There is no month
  layout (D-38). A fifth lane behind a dashed border holds `plan_period` rows
  whose period is a bare year; it has no order (D-37) and stacks largest at the
  foot. On deck and Someday are not on the rail, because they count against no
  capacity. Tapping a block opens the picker sheet from 2.3.

**One rail markup** (M-07), the same on the dashboard and the plan page (2.10): `button.qb` with the book's genre hue in `--hue` (one book, one
hue), `.over` for a block past the rule, `.un` for a fifth-lane entry (a button,
not decoration), `data-wc` for estimated counts. No inline fills. Quarter footers
carry an amber *over Nk* badge or a grey *Nk room* badge — never green (M-06).
**On the phone the footer shows only the amber overage** (`+132k`); the grey
room badge is desktop only, because *56k room* wraps in a 62px column (SG-D11).

**Geometry** (STYLE_GUIDE §3; `design/Plan Rail Spec.dc.html` A4.1, A4.2): the rail
is 230px tall on the phone and 300px on desktop, scaled so 1000k fills a quarter
column; columns sit 6px apart on the phone, 10px on
desktop. The fifth lane is 52px on the phone and 150px on desktop (*2027 · no
quarter*), with a 1px dashed `--blocked` left border and `.un` blocks in
`--blocked-soft` with a dashed `--blocked` ring. A block is radius 3 with a 3px
`--hue` left edge on `--reading-soft`, gap 2. Only **the part of a block above
the rule** takes `--hatch` over `--blocked-soft`, and that block's ring turns
`--blocked`; its label sits on a `--surface` chip over the hatch. The capacity
rule is 1.5px dashed `--ink-2`. Two or more adjacent sub-24px blocks merge into
one stack button (`--raise`, dashed `--faint-deco`, `+N` over `Nk`, height the
sum or 24px, whichever is larger); a lone sub-24px block keeps its drawn height
and gets a 24px `::after` hit area.

1.8d's `PlanRailSkeleton` was measured against a fixture of the mockup's markup; re-measure it against this component, within 2px at 360px (from TASK-027).

*As built (TASK-051; D-135 to D-138):* a block sits at its cumulative words and a
short block or stack keeps its drawn height, its 24px hit area a real box rather
than an `::after`; the scale is fixed at 1000k a column and overflow folds into
a `+N more` stack; the strip is the rail on its side with the feel pass's fills.
Until 2.3 a book block opens its Library row and a stack is `aria-disabled` with
its reason shown.

**Check:** a quarter whose books total 892k against a 760k capacity renders
exactly the blocks past 760k as hatched, and those are the quarter's highest
ordinals; moving the last hatched book to the top of the order renders it plain
and leaves the quarter's total unchanged. A book with `period = '2027'`
renders in the fifth lane and in no column. A block straddling the rule is
hatched above the rule and plain below it. Every interactive element inside
`.planrail` measures at least 24×24 CSS px, an estimated book renders the dotted
edge and `~` label, the rail renders without horizontal page overflow at 360px,
and no *Quarter | Month* control renders anywhere. At 360px no quarter footer renders a *room* badge; at 1280px an
under-capacity quarter does. Nothing resolves to `--danger`. Screenshot at 360px
and 412px.

### ☑ 2.2c Follow what you're reading: the control, and an offer when you finish · M
Owner intake, 2026-11-02 (owner: *a follow option where I can manually say
I'm reading this author or this universe, not I happened to read one book of
it … upon finishing a book, in addition to marking the date, also give option
to follow the author, the universe or the shelf if it has one*). D-108.
Depends on 1.15 (the follow tables) and 1.5 (the finish). Takes the follow
control out of 5.11, so that 2.2d and 2.10b have something to read before the
author and universe pages exist.

*Amended by the 2026-11-05 intake (2.2h, D-117):* a finish now follows the
series, subseries and universe itself, and the offer keeps the author and
shelves. What's built here stands until 2.2h lands.

- **Only *Reading* means reading** (D-108, sharpening D-43). A series, author,
  universe or shelf counts as one you're reading only when its follow is
  `reading`, set by you. Having read one book of it never does: no suggestion,
  *Next in* line or *In the middle of* row infers it from `series_progress`
  or any other progress view. Those views still say how far along you are.
  `tracking` stays what it was: you want to know about it, not that you're on
  it. Every follow 1.15 loaded is `tracking`, so nothing is *Reading* until you
  set it.
- **The control.** *Reading · Tracking · Not following*, a `role="radiogroup"`
  writing `series_follows`, `author_follows`, `universe_follows` or
  `shelf_follows`. *Not following* deletes the row. Each change is one write
  with an undo (1.2) that restores the previous state, row or no row. Until
  the series, author and universe pages exist (5.9, 5.11), it is reached from
  *Follow…* in a book's row menu in the Library (2.2e), and on the book's
  sheet once 3.5 draws it. *Follow…* opens a sheet listing that book's series,
  author, universe and each shelf it is on, each with its control and its
  `read / total` in mono.
- **Shelves can be followed.** A shelf is the owner's own reading order (5.1),
  so following one as *Reading* means working through it. Proposed:
  `shelf_follows(shelf_id, state)`, `state IN ('tracking', 'reading')`, no
  `user_id` (D-91), in `src/db/export-tables.ts`, and a `shelf_progress` view
  (books listed and read per shelf, live books only, with `follow_state`),
  which 5.12 then reads. **Stop and ask at plan time** (a new table).
- **The offer at the finish.** Setting a book to *Read* (1.5's *Finished*)
  saves at once, as today; then the toast that carries its undo gains a second
  line, *Keep going?*, with one chip per thing the book belongs to that isn't
  already *Reading*: its series and universe while either still has an unread
  live book, its author, and each shelf it is on with a book left (*Mistborn ·
  series*, *Brandon Sanderson*, *Cosmere*). A chip sets *Reading* with its own
  undo. Ignoring the offer writes nothing, and the offer never blocks the
  finish. It sits beside 3.4b's *Rank it in 2026* when both apply, and moves
  into 5.4's closing card once that exists. Finishing the last unread book of
  something you follow as *Reading* offers *Done with Mistborn* instead, which
  sets it back to *Tracking* (D-43: *Reading* stays set until you change it,
  so the app asks rather than changing it for you).
- **Not drawn yet.** The mockup gains the *Follow…* sheet and the finish
  offer at phone, tablet and desktop widths before they are built, and
  `design/mockups-index.md` lists them.

**Check:** `npm test`: setting *Reading* on a series writes one
`series_follows` row at `reading`, *Not following* deletes it, and Undo
restores the earlier state; the same for an author, a universe and a shelf.
Finishing book 2 of 4 of an unfollowed series in the Cosmere, on a shelf with
a book left, offers the series, the author, the Cosmere and the shelf;
finishing book 4 of 4 does not offer the series; a series already *Reading* is
not offered; finishing the last unread book of a *Reading* series offers *Done
with* it, and taking it writes `tracking`; dismissing the offer writes no
follow row. `shelf_progress` counts read and listed books per shelf and skips
a soft-deleted book. The export test passes with `shelf_follows`. In the
browser (0.11), the offer's chips are reachable by keyboard and axe passes.
Screenshots at 360px and 1280px.

### ☑ 2.2d Next in what you're reading, on the dashboard · M
Owner intake, 2026-11-02 (owner: *how is current universe/author reading
showing up on continue reading or "Add books to plan" recommendation?*; asked,
the owner chose the dashboard and the plan sheet). D-108. Depends on 2.2 (the
dashboard) and 2.2c (the follows it reads).

*From the 2026-11-05 intake (2.2h, D-117):* when 2.2h lands first,
`follow_next` also lists each subseries followed as `reading`, its next book
being the lowest unread `subseries_position`, and the *Next in* line prefers
the subseries, then the series, the universe and the author. 2.2g's rows sit
above that line.

- **One derived list, read everywhere.** Proposed view `follow_next(kind,
  entity_id, name, book_id, read, total)` in `etl/views.sql`: for each series,
  universe, author and shelf followed as `reading`, its next book. Next is the
  lowest unread `series_position` for a series, the lowest
  `universe_position` for a universe, the lowest `ordinal` for a shelf, and
  for an author the earliest `published_year`, then title. Unread means
  `to_read` or `unlisted`; a book read, DNF or parked (5.15) is skipped. A
  follow whose next book is the one you're reading now has no row, and nor
  does a follow with nothing left. Nothing is stored (hard rule 2).
- **Under Now.** When the book in hand belongs to something you follow as
  *Reading*, the hero gains one grey line under its meter, *Next in Mistborn:
  The Well of Ascension*, linking to that book. One line only: the series
  first, then the universe, then the author.
- **Between books.** Under the top of the plan, *Or keep going* lists up to
  three rows from `follow_next`, most recently read first, each with its
  reason (*Next in Red Rising · 3 of 6 read*) and **Start** (sets the book
  `reading`, with undo). *Pick something else* stays. The top of the plan is
  still the primary, and the thumb bar's verb still starts it.
- **The plan sheet reads the same view.** 2.10b's first three groups are
  `follow_next`'s rows, so the dashboard and the sheet can't disagree.
- No nudge copy, no streaks, nothing amber or red: a follow you haven't
  touched in months is listed as calmly as one you touched yesterday.
- **Not drawn yet.** The feel pass (D-40) draws Now and *Between books*
  without these lines; the mockup's `bdash` frames gain them at phone,
  tablet and desktop widths before they are built.

**Check:** `etl/test_views.sql`: with a series followed `reading`
whose books 1–2 are read and 3–4 `to_read`, `follow_next` lists book 3 only;
the same series at `tracking`, or unfollowed with 2 read, has no row; an
author followed `reading` lists their earliest unread book; a shelf followed
`reading` lists its lowest unread ordinal; a DNF next book is skipped; a
series whose next book is `reading` has no row. In the browser (0.11), with
nothing reading, *Between books* lists book 3 under *Or keep going*, **Start**
sets it `reading` and Undo restores `to_read`; reading book 2 of a `reading`
series, Now shows *Next in* naming book 3. Nothing on the dashboard resolves
to `--danger`. Screenshots at 360px and 1280px.

### ☑ 2.2e Library: its own page, sorted as well as filtered · S
Owner intake, 2026-11-02 (owner: *Library view is own page, not home of
books dashboard that also includes sorting options, not just filtering*).
D-110. No dependency. Build it before 2.2 or with it, because 2.2 is the
change that makes `/books` the dashboard.

- **Its name is Library.** The master list's heading, its nav item and every
  link to it say *Library*. 2.2 points the *Books* switch and `/books` at the
  dashboard; this entry adds a *Library* item to the books section of every
  bar that lists books' screens (`src/components/nav/items.ts`), enabled now.
  Proposed: it stays at `/books/list` (ui.md's list screen one level down);
  the route's name is asked at plan time.
- **Sort, not only filter.** A *Sort* control beside the filters: a select on
  the phone, in the filter rail from 1024px. The orders:
  - **Series**, the default and today's order (series, then position, then
    title);
  - **Title**, A to Z;
  - **Author**, by name, then title;
  - **Length**, longest first (an estimated count sorts by its estimate and
    keeps 2.2b's `~` mark);
  - **Published**, newest first;
  - **Finished**, most recent first (meant for *Read*; under another filter a
    book with no finish comes last);
  - **Plan order**, on *To read*: quarters in order and by ordinal, then bare
    years, On deck and Someday (D-37, through `to_read_level`);
  - **Recently added**, once `books.added_at` exists (2.10b proposes it;
    whichever task is built first asks).

  Each order reverses (*↑ ↓*). The sort is in the URL
  (`?sort=length&dir=asc`), combines with every filter and the search, keeps
  the match count, and survives a reload. NULLs sort last in either
  direction. It is SQL in `listBooks`, never a sort in the app.
- This absorbs 6.10's *sort by word count*; 6.10 keeps the rest.
- **Not drawn yet.** The mockup's `blist` gains the *Sort* control and the
  *Library* name at phone, tablet and desktop widths before it is built.

**Check:** `npm test`: `listBooks` with `sort=length` returns the
longest book first and a book with no word count last, and `dir=asc` reverses
the order with the empty one still last; `sort=title` with `status=read` keeps
only read books; `sort=plan` on *To read* lists 2027 Q1's books by ordinal
before 2027 Q2's, and Someday's after On deck's. In the browser (0.11),
choosing *Length* updates the URL and the order and survives a reload; the
nav shows *Library* at 768px and 1280px, current on `/books/list`; at 360px the *Books* switch is current there and the page's heading reads *Library*.
Screenshots at 360px and 1280px.

### ☑ 2.2f Finish a book from In flight · S
Owner intake, 2026-11-05 (owner: *a way to finish a book from the status
tab*). Depends on 1.9, 1.5 and 2.2c. `StatusBookRow` is plain text today, so a
book in hand can only be finished from the Library.

- Each *Reading* and *Listening* row on `/books/status` gains **Finished**,
  named for the book (*Finished The Alloy of Law*). It is the Library's finish,
  not a second one: `saveBookStatus`, the undo toast with *Keep going?*, and a
  listen logged as `audio` (D-112). One tap writes today, with no date step; a
  different date is set from the Library's *Finished* (owner, 2026-11-06).
- The book moves to Done and each tab's count follows. In flight has no other
  status control: DNF, Parked and the rest stay where they are.
- **Not drawn yet.** The mockup's `status` frame gains it, at phone, tablet and
  desktop widths, before it is built.

**Check:** in the browser (0.11), **Finished** on a *Reading* row writes `read`
and one `read_events` row with `format = text`, and on a *Listening* row one
with `format = audio`; the toast carries *Keep going?*; Undo restores the status
and leaves no read; the book moves from In flight to Done and both tabs' counts
equal their rows. The button is reachable by keyboard, axe passes and nothing
resolves to `--danger`. Screenshots at 360px and 1280px.

### ☑ 2.2g Where the book sits, in Now · M
Owner intake, 2026-11-05 (owner: *hierarchy for currently reading dashboard.
Universe/author, series, sub series. How to show? Super series and sub series in
flight should be shown in some way*; asked, the owner chose stacked meters, to
be redesigned later). D-119. Depends on 2.2 and 2.2h (`subseries_progress`).
6.21 redesigns it; this is the working version, not the final drawing.

- **One thin row per level the book belongs to**, under the meter and above
  2.2d's *Next in* line, outermost first: the universe (D-90: Calibre's
  superseries is the universe), or with no universe the author when followed as
  *Reading*; then the series; then the subseries. Each row is the name, an
  `.emeter` filled with `--ready`, and `read / total` in mono.
- **At most three rows, and no empty one.** A level the book lacks draws
  nothing, and a standalone by an unfollowed author draws none. *Between books*
  draws none.
- **Position is a fact, not a follow.** Each row reads `universe_progress`,
  `series_progress`, `author_progress` or `subseries_progress`, whether or not
  that level is followed. D-108 stops a progress view from saying what you're
  *reading*; it never stopped one saying how far along you are. Nothing is stored
  (hard rule 2).
- Now stays the one large thing: these rows use the rollup's type sizes, not the
  hero's. A *Listening* book draws them too.
- **Not drawn yet.** The mockup's `bdash` frames gain the rows at phone, tablet
  and desktop widths before they are built.

**Check:** in the browser (0.11), a book in hand in a universe, a series and a
subseries renders three rows in that order, each `read / total` equal to its
view's; a book in a series alone renders one row; a standalone by an unfollowed
author renders none; a standalone by an author followed `reading` renders the
author's row; *Between books* renders none. Every meter fills with `--ready`,
nothing resolves to `--danger`, and there is no horizontal scroll at 360px. The
five slots keep their order. Screenshots at 360px, 834px and 1280px.

### ☑ 2.2h Finishing a book follows it · M
Owner intake, 2026-11-05 (owner: *is anything automatically followed upon
reading? Maybe should be for series/sub/super and universe, manual for author.
Can manually opt out. Difference between actively following and still in the
middle of but on hold*; asked, the owner chose automatic at the finish, with
every level still settable by hand, and On hold derived from Tracking). D-117,
D-118; **amends D-108 and 2.2c**. Depends on 2.2c. Build it before 2.2d, whose
`follow_next` then has followed subseries to read.

- **Automatic at the finish.** A finish in the app (setting a book to *Read*,
  from *Reading* or *Listening*) also sets the book's series, subseries and
  universe to `reading`, each only while it has an unread live book left, in
  the same transaction. Authors and shelves are never automatic: they stay
  *Keep going?* chips. Only a finish does this: nothing follows from an extract,
  a loaded read or 4.4's Calibre sync, and past reads are not backfilled.
- **A Tracking follow is raised.** Proposed: finishing a book of something at
  `tracking` sets it to `reading`, because you've just read it. Otherwise the
  series loaded from the sheet, all `tracking` (1.15), would never follow
  themselves. **Stop and ask at plan time.**
- **By hand still works.** The *Follow…* sheet and its control stay, for any
  level, before or after a finish.
- **Opting out sticks.** 2.2c's *Not following* deletes the row, so the next
  finish would follow it again. Proposed: on `series_follows`,
  `subseries_follows` and `universe_follows`, *Not following* keeps the row with
  a new `state` value, `off`, which every reader treats as no follow
  (`follow_state` NULL). Author and shelf follows, never automatic, keep deleting
  theirs. **Stop and ask at plan time** (a CHECK change on two tables, and a
  change to 2.2c's write).
- **The toast says what happened.** *Now reading Mistborn · Cosmere*, one chip
  each: a chip turns that one to *Not following*, with its own undo. *Keep
  going?* keeps the author and shelf chips. The finish's Undo undoes the finish
  and restores each follow it changed. *Done with Mistborn* on a last unread
  book is unchanged (D-43).
- **Subseries are followable.** Proposed: `subseries_follows(subseries_id,
  state)`, as `shelf_follows`, no `user_id` (D-91), in
  `src/db/export-tables.ts`, and a `subseries_progress` view (books listed and
  read per subseries, live books only, with `follow_state`). The *Follow…* sheet
  lists the subseries with its control and `read / total`. **Stop and ask at
  plan time** (a new table).
- **On hold is a label, not a state** (D-118). The control's middle choice still
  stores `tracking`. It reads *On hold* while the thing is partly read (at least
  one read, at least one unread) and *Tracking* otherwise. To pause something,
  you set it there. It is derived at display, never stored (hard rule 2), and
  5.12 lists it as its own group.
- **Not drawn yet.** The mockup's `follow` and `finishoffer` frames change at
  phone, tablet and desktop widths before they are built.

**Check:** `npm test`: finishing book 2 of 4 of an unfollowed series, in a
subseries and a universe with books left, writes `reading` for all three and no
author or shelf follow; the finish's Undo restores the book and leaves no follow
row; finishing book 4 of 4 writes no series follow; a series at `tracking` is
raised to `reading`, and Undo restores `tracking`; a series set to *Not
following* stays out at the next finish; a chip turns one follow off and leaves
the others; a DNF writes no follow; a read loaded through the ETL writes no
follow. The subseries control writes a row at each state, and the export test
passes with `subseries_follows`. `subseries_progress` counts read and listed
books and skips a soft-deleted book. The control reads *On hold* at 1 of 4 read
and *Tracking* at 0 of 4 and 4 of 4, with the same stored value. In the browser
(0.11), the toast's chips are reachable by keyboard and axe passes. Screenshots
at 360px and 1280px. This replaces the part of 2.2c's Check where a finish only
offers the series and the universe.

### ☑ 2.2i Every screen from a phone: the tab row · M
Owner intake, 2026-11-05 (owner: *some of the manual checks have me go to a
specific link. Make sure all of those links are available to get to through the
UI and not just putting into the url bar*, and *link for books by status (or
redo the dashboard so that's already on there)*; asked, the owner chose a tab
row). D-120; **amends D-77**. Depends on 1.8. No later entry needs it first, but
it is the phone's way to every screen, so it goes early.

The phone's bar draws the media switch and the gear only (D-77, D-113), so at
360px nothing links to Books *Status* or *Add* at all, and Comics *Status* has a
link only while something is mid-run.

- **A tab row under the media bar**, below 768px only, part of the sticky bar:
  the current medium's enabled items from `NAV_ITEMS` (R1-06), then *Inbox*. A
  task that flips an item on (Plan, Shelves, Top) adds it here with nothing else
  to do. Hue never identifies it (ui.md), and the current item has
  `aria-current="page"`.
- It scrolls sideways inside itself, never the page, with the current item
  scrolled into view. Targets are 44px tall.
- On a screen with no medium (`/inbox`, `/settings`) it draws the last medium's
  items (`mediumFor`, R1-13's cookie).
- `--bar-h` grows on the phone, and every sticky offset and skeleton that reads
  it follows, so CLS stays under the budget (0.10). The thumb bar and the five
  slots don't move. The tablet rail and desktop sidebar already list these items
  and don't change.
- **Manual checks walk the UI.** Standing rule 8 (`docs/06-tasklist.md`): a
  task's manual check says what to tap from a dashboard, not a URL to type.
- **Not drawn yet.** The mockup's phone frames gain the row, and
  `design/mockups-index.md` notes it, before it is built.

**Check:** a browser test at 360px, built from `NAV_ITEMS`, so a newly enabled
item is covered without editing it: from each medium's dashboard, every enabled
item of that medium, *Inbox* and *Settings* is reached by tapping links, with no
direct navigation. The current item has `aria-current="page"`. With every books
item enabled, the page has no horizontal overflow at 360px. The row is not
rendered at 768px or wider. Each item measures at least 44px tall, and axe
passes. 0.10's CLS budget holds on `/books/list` and `/comics`. Screenshots at
360px and 412px, light and dark.

### ☑ 2.2j The universe and series on a book's row · S
Owner intake, 2026-11-09 (owner: *on deck shows the series or sub series or
super series (smartly picked, whichever makes sense)*; asked, the owner chose
the universe, then the series, and the same line on Up next, the status tabs,
the Library and the plan sheet). D-134. Depends on 2.2 (On deck and *Up next
in Qn*). Pulled ahead of 1.26 by the owner (D-139).

- **One line, one rule.** A book row's second line is the author, then its
  place: the universe (D-90: Calibre's superseries), then the series and
  `#position` (*Brandon Sanderson · Cosmere · Mistborn #4*). With no universe
  it is the series alone (*Robot #2*); with no series, the universe alone, with
  no number (*First Law World*); with neither, the author alone. A series with
  no position drops the `#`. When the series name already contains the
  universe's, case-insensitively, the universe is dropped (*Magic Tree House
  #3*, not *Magic Tree House · Magic Tree House #3*).
- **The subseries isn't on this line.** 2.2g draws it in Now; a row names the
  two levels everyone recognises.
- **One helper, read everywhere.** A pure function in `src/lib/format.ts`
  (proposed: `bookPlace`) builds the line, and replaces `bookSub`'s series
  part and the Library's inline join, so a book reads the same on every
  screen. Its queries add the universe's name: `onDeck`, `quarterShelf`,
  `listBooks`, `booksInFlight`, `booksUpNext`, `booksDone`. Nothing is stored
  (hard rule 2).
- **Where:** On deck and *Up next in Qn* on the dashboard (neither shows a
  series today); the status tabs and the Library (today *Series #n*, which now
  gains the universe). 2.10b's suggestion rows use it when built. The plan
  rail's blocks have no second line, so 2.2b is unchanged.
- The line wraps rather than truncates: *The Chronicles of Thomas Covenant the
  Unbeliever* has to stay readable at 360px.
- **Not drawn yet.** The mockup's `bdash` frames show the line on On deck and
  Up next at phone, tablet and desktop widths before it is built.

**Check:** `npm test`: `bookPlace` returns *Cosmere · Mistborn #4* for a book
with both, *Robot #2* for a series alone, *First Law World* for a universe
alone, an empty place for neither, *Mistborn* for a series with no position,
and *Magic Tree House #3* when the series name contains the universe's;
`onDeck` and `quarterShelf` return the universe's name. In the browser (0.11),
an On deck row and an *Up next* row for *The Alloy of Law* read *Brandon
Sanderson · Cosmere · Mistborn #4*, and the same book reads the same on its
status tab and in the Library. There is no horizontal scroll at 360px, axe
passes, and nothing resolves to `--danger`. Screenshots at 360px and 1280px.

### ☑ 2.2k The books page scrolls sideways with a full Up next shelf · S
*Pulled ahead of 1.26 by the owner (D-139).*

Found by TASK-051's UI check, not caused by it (the shelf's CSS is unchanged
since 2.2): at 360, 390 and 412px, once four or more books are planned in the
quarter, `/books` is wider than the viewport (`scrollWidth` 392 to 640), and at
768px with seven. Hiding the *Up next* `ul.shelf` clears it, hiding the *This
quarter* strip doesn't; the shelf scrolls sideways inside its box
(`overflow-x:auto`), and something in it escapes that box (the visually hidden
span is the suspect). With a short shelf there is none, which is why 2.2's
empty-dev-data checks missed it.

**Check:** with six books planned in the current quarter, `/books` at 360px,
390px and 412px has `documentElement.scrollWidth` equal to the viewport width
(`expectNoHorizontalScroll`); the *Up next* shelf scrolls inside its own box and
no card is clipped by the page. The same at 768px with seven. axe passes and
nothing resolves to `--danger`.

*(Check proposed by TASK-051; the owner agrees it by merging, or edits it.)*

### ☑ 2.2l The universe and series on Add books' search results and the plan sheet · M
*Noticed by TASK-062 (2.2j); owner's call at its plan gate, 2026-11-12: left out of 2.2j. The plan sheet was added at its close-out, the same day.*

Add books' search results (`src/components/BookSearch.tsx`) build their own
second line, *author · series #n · pages*, so a library hit there doesn't name
its universe, and it is the one builder of a book's line outside `bookSub`
(2.2j's source scan exempts it by name). A library hit should read *author ·
universe · series #n*, as every other books row does (D-134), followed by its
pages. A Hardcover hit has no universe to name. Depends on 2.2j; `librarySearch`
adds the universe's name as 2.2j's queries do. The plan sheet
(`src/components/PlanPicker.tsx`, 2.3) names the book it moves in its header,
*author · words*; the 2026-11-09 intake asked for the same line on the plan
sheet, and 2.2j left it, so it reads *author · universe · series #n* there
too, followed by its words.

**Check:** `npm test`: given a book by Brandon Sanderson in universe *Cosmere*,
series *Mistborn* at 4, with `page_count` 330, its library hit has the line
*Brandon Sanderson · Cosmere · Mistborn #4 · 330 pages*, built from
`bookSub` and followed by its pages; a hit with no universe reads as it does
today; a Hardcover hit is unchanged. 2.2j's source scan no longer exempts
`BookSearch.tsx`. The plan sheet's header for that book reads *Brandon
Sanderson · Cosmere · Mistborn #4* followed by its words. In the browser (0.11)
a long series name wraps at 360px in both, with no horizontal scroll, and axe
passes.

*(Check proposed by TASK-062; the owner agrees it by merging, or edits it.)*

### ☑ 2.3 Plan editor · M
Depends on 1.7 and 2.1.

One picker sheet, three entry points: **Move** on a plan-page row, **Plan
for…** in the master list, and **Year or quarter…** when adding a new book (same
sheet, minus the "currently planned" badge). Mockup: `design/mockups.html`,
"Move / add to plan".

*From 1.4c (TASK-008, PR #77):* the Add books sheet
draws *Year or quarter…* in its *Add to* row `aria-disabled`, with the reason
*Year or quarter… arrives with the plan editor.* (the copy since 1.7, which
enabled *On deck*; `src/components/AddBooks.tsx`), and leaves out the mockup's
secondary *Year or quarter…* button on a search result row. This task enables the chip and
adds that button; the add itself is `POST /api/books`, whose `destination`
gains the plan level.

*From 1.7 (TASK-011, PR #96):* a quarter's ordinals count
every `reading_plan` row, a soft-deleted book's included, while `plan_period`
hides that book, so a planned book removed from the library would leave a
visible gap (1, 3). Nothing soft-deletes a planned book yet; whatever first
does should take its plan rows out through `takeOutOfPlan` / `moveToSomeday`
(`src/db/writes.ts`), or this task's lists re-rank.

*From 1.7 (TASK-011, PR #96):* undoing an add from a
search result clears the toast but leaves that row reading *✓ Added to …*
(disabled), so it can't be re-added without searching again (1.4c's
behaviour, seen at every destination). This task reworks those result-row
buttons; reset the row when its add is undone.

*From 1.21 (TASK-029, PR #143):* undoing a status change on a book that had no
status row (`undoBookStatus`, `src/db/writes.ts`) deletes the row even when the
book has been planned since, leaving a plan row with no `book_status`. Today
only a status toast left open while the book is planned in another tab reaches
it; this task makes planning a book an everyday action. 1.21 made the undo
refuse when it would put an Unlisted book back under a plan row; make the
no-prior case refuse the same way (or keep the row as a bare `to_read`, as the
undo already does when the row has gained a rating or a note).

Sheet contents: the four to-read levels (D-37). One row of chips: the next five
years, then **On deck** and **Someday**. Choosing a year opens a second row:
**No quarter yet** (a bare-year entry) and **Q1–Q4**. There is no month step
(D-38). Each year and quarter chip shows that period's current word total so the
choice is made with the budget visible, not checked after the fact. A live
preview card shows the target's total after the move (Q3 with a 118k book: *533k
of 760k*) and turns **amber** if it would go over capacity (*Q1 → 1,010k of 760k
· over 250k*), offering *Accept as a stretch year* — never red. The mockup's
Q1–Q4 chips (892k, 704k, 415k, 268k) are sample data; the seed has no plan
(D-13), so tests build their own. **On deck** and **Someday** skip the quarter
row and show no budget, because neither counts against capacity. **Someday**
is how a book leaves the plan: it deletes the plan row and keeps the book
`to_read`, never deletes the book, and pushes an undo entry onto the 1.2 stack
like every other row-removing action. The primary button names the target
(*Move to Q3 2027*, *Move to Someday*).

**Order (D-37).** Every write goes through 1.7's helpers: a book placed in a
quarter, from Move or from *Year or quarter…*, joins the **end** of that
quarter's order, and a quarter it left closes up. Bare-year and On deck entries
take no position. The sheet does not ask for one; a quarter's order is changed
on the Up next tab (1.9). Undoing a move restores the exact prior order.

**Check:** test that moving a 150k-word book from 2027 Q1 to 2028 Q2 changes
both periods' totals correctly and that the preview reflects the destination
period before the move is confirmed. The moved book takes 2028 Q2's last
ordinal, 2027 Q1 stays contiguous, and undo puts it back at its old position.
Test that On deck and Someday need no year or quarter; that Someday clears the
book's `reading_plan` row without touching `book_status`; that *No quarter yet*
writes a bare year; and that the sheet writes one `period` value, never a year
independent of a quarter and never a month. **Flip (R3-08):** 1.4c's add sheet
now offers *Year or quarter…* through this picker, and adding a book to a year
or quarter writes its `book_status` and `reading_plan` rows in one transaction;
1.9's empty Books *Up next* action becomes *Plan a book*.

*From 2.2b (TASK-051, PR #214):* until this lands, a rail block (the dashboard's
*This quarter* strip, and the rail on 2.10's page) is a `button` in a GET form
to `/books/list?q=<title>`, its book's Library row, and a `+N` stack is an
`aria-disabled` button with its reason shown (`PlanRail.tsx`, D-137). This task
swaps both for the picker sheet and the list sheet, the strip included, and drops
the stack's reason line.

### ☐ 2.4 Comics dashboard · L
Five slots in this order, per the feel pass (D-40; STYLE_GUIDE §14.1, §15, §16;
Feel Review §2, with `design/LedgerComics.dc.html` as the live component), which
replaces "Comics — v4" in `design/mockups.html` on layout and copy. Depends on
1.6, 1.8, 1.8b, 1.10, 2.5b and 2.6.

*From TASK-017 (1.9, PR #117):* the hero's *Also reading* row
links to `/comics/status?tab=inflight` (*Also reading → All*, design §11.2).
1.9 links the *Mid-run* head there in the meantime; the hero replaces it.

*From 1.8e (TASK-028, PR #111):* the 834px `home`
frame in `design/mockups.html` is drawn from Feel Review §10c (STYLE_GUIDE
§14.5): the horizontal hero, *Since Tuesday* | *Also reading* in one row, a
five-cover shelf, the telescope at W = column − 84 with a three-column ladder,
and *Ready when you are* | *2026 so far* below, 1.5 : 1. Build the 768–1023px
layout from it.

*From TASK-086 (4.3, PR #271):* the hero's cover is the run's cover by D-155:
the `issues.cover_url` of its lowest-`sequence` live placement that has one
(`upNext`'s lateral in `src/db/comics-queries.ts`), the neutral placeholder only when
none does; draw it with `ArtCover` at `--cover-hero`. TASK-086 builds no hero
and no *Since Tuesday* stack, so no `--cover-stack` token exists yet: take the
30px width from `design/tokens.css` when this builds the stack.

| Slot | Content |
|---|---|
| 1 Now | **The hero** (P1, P3; FP-D3, FP-D4). The only large thing on the page, radius `--r-hero` 20, on the `--art` band once 4.3 stores it (`--surface` until then). The cover at `--cover-hero` (112, 2:3, `--sh-cover`), the kicker *Up now*, the issue number in mono `--fs-hero-num` 44/48, the story title in Newsreader italic 19/23 (`issues.story_title`; omitted when null), and the run · credit line. Then the **This stretch** lens: 24 cells, one per issue around the resume pointer (fewer on a shorter run), run-relative and never catalogue-relative, read-here cells `--ready`, read-elsewhere cells dashed grey, the head cell ringed with `--halo`, ends labelled (`#130 … #153`) and the count *45 of 381 read*. Then the **Since Tuesday** stack: up to four covers of the issues marked since your last visit, with the count. Then **Also reading**: the other runs in flight as one row with a 32px secondary verb (*Astonishing X-Men 11 / 25 · Read #12*). |
| 2 Next | The Up next cover shelf (1.10), **Start** on the first card, **Reorder** on the slot head. |
| 3 Position | The telescope card (2.5b), unchanged: horizontal, 14px minimum cell, plus the ladder (FP-D1). |
| 4 Situation | **Ready when you are** (§15; it was *Unlocked and waiting*): at most three rows, each with **+ Up next**, then an *All N* text link. |
| 5 Rollup | **2026 so far**: three this-year counts on `--raise`, in one line of numbers. Never the catalogue. |

The lede is a sentence, not a tally (§15): *14 issues since Tuesday. Next up:
Days of Future Past.*, not *2 runs in flight · 12 up next · 41 ready to start*.
**Removed from the dashboard** (FP-D4): *Rest of this block* (the ladder carries
it), *The frontier* (it moves to the run list, 2.9) and the provenance line (it
moves to Stats, 6.2). So **no catalogue total appears on this screen at all**,
not even as provenance.

Candidate run rows carry **cost and leverage**, not tier: "4,173 to unlock ·
opens 2" (§15; it was *costs 4,173*), with *opens N* from 2.6's `run_opens`,
and an owned-edition tag where one exists. (None does until 5.6 fills
`edition_issues` and 5.10 records what is collected: until then the tag is
absent, never a zero, and this task's check does not depend on it.) Blocked
runs keep the amber badge stating what is missing.

**Tablet** (§14.5; Feel Review §10c): the hero turns horizontal around a 150px
cover (`--cover-hero` at 768px), with the number at 56/60, the story, the run
and the lens to its right; *Since Tuesday* and *Also reading* share one row,
split in two; the shelf shows five covers; the telescope keeps its phone sizing
with `W` = column − 2 × 20 − 44 (548 at 768) and the ladder in three columns;
*Ready when you are* and *2026 so far* stack below as two columns, 1.5 : 1.

**Desktop** (§14.6; Feel Review §11a–c; `design/screenshots/desktop/01…06`):
the five slots keep their DOM order, with Now, Next and Position in main and
Situation and Rollup in 1.8's sticky side rail. The hero is horizontal and
never wider than main: a 168×252 cover from 1280px (`--cover-hero`) and
150×225 from 1024px, padding and gap 24/28 at 1280 and 20/24 at 1024, the
number at 56/60 (`--fs-hero-num-desk`), and the lens in the text column,
capped at 480px (`--lens-max`, about 18px a cell). *Since Tuesday* and *Also
reading* split the footer 1 : 1, and Also reading stays in Now. The telescope
takes its desktop sizes with `W` = main − 2 × 20 − 72 (544 at 1280, 480 at
1024) and the ladder in three columns. *Ready when you are* rows hide
**+ Up next** at rest and reveal it on row hover or `:focus-within`, the row
turning `--raise` over `--dur-1` (FP-D15); with a coarse pointer it always
shows. The meta truncates while the verb shows, the row's accessible name
carries the full text, and *N more are one soft read away* sits under the
*All N* link. The mark (1.8b) plays on the header button. *All caught up*
keeps Situation in the side rail, and the shelf's first card has no **Start**,
because the header carries that verb.

**The mark lands here** (1.8b): the lens cell fills, the stamp lands on the
cover, the three counts tick, the next issue slides in, and the marked cover
joins the stack. Undo (1.2) reverses all of it.

**`<RunStateBadge state hardLeft softLeft>`** (`src/components/RunStateBadge.tsx`)
renders the five states of the `run_state` view (already in `etl/views.sql`)
everywhere a run appears — dashboard, run list, status, search, queue — with a glyph as well as colour and an `aria-label`
with the full sentence (design §11):

| State | Badge | Colour |
|---|---|---|
| `blocked` | `⊘ N runs first` | amber |
| `ready_hard` | `○ ready · N soft unread` | green outline |
| `ready_all` | `● ready` | green fill |
| `reading` | `◐ n / N`, no prerequisite badge | blue |
| `read` | `✓ read · date`, or `✓ read` when `finished_at` is NULL (undated reads, S-14) | grey |

Badges are mono 11/14 600, radius 6 (`--r-sm`), 4×8 padding; `blocked`,
`ready_hard` and `read` carry a 1px ring, and `blocked` is a button that opens
*Why blocked?* (STYLE_GUIDE §9). The telecard itself is radius 16, a 1px `--rule`
ring, a 3px identity stripe and `--sh-1`, no longer `--sh-2` (UX-N04); its kicker
is mono `--faint` caps (SG-D7, UX-X06).

The telescope card's foot row, when the next block has no name, shows *Block 3
has no name yet* with a **Name it** button. The inbox chip stays beside the `h1`
below 1024px; from 1024px the sidebar's Inbox carries the count (FP-D16).

**All caught up** (FP-D13; §14.2, §15; Feel Review §10a) is the empty state with
no run in flight. The Now slot keeps its shape: a 72px cover of the last
finished run with a `--ready` check, the badge `✓ caught up · 1 Oct`, *All
caught up.*, a line saying what you finished (*You finished Uncanny X-Men on
Sunday… Nothing's on the go, and that's fine.*), the top of Up next with its
readiness badge, and *Pick something else*. Position is the telescope's empty
variant (track rail only, no head, no brackets) **without its own Start
button**, because the thumb bar's verb is *Start {top of Up next}*. The lede is
*All caught up.* With the queue empty too, the offer and the verb are *Pick from
N ready runs*, linking to *Ready, not queued* (M-11). **The *Coming out* list
waits for 5.8**: it lists the next release of each run you follow, with the date
in mono `--ink-2` and a grey *in N days* chip (a date has no colour meaning), and
it needs 5.8's follows and release cache. Until 5.8, the caught-up state has no
*Coming out* list and no release in its lede.

**Every readiness count is computed** (R1-02, D-7). *Ready when you are → All
N* and *Pick from N ready runs* take their numbers from
`run_state`; no literal appears in copy. The reviewed mockups say 41, but in the
current extract **most runs carry a hard prerequisite** (172 of 258 were
`blocked` on 2026-09-23 — a snapshot, not a number to test against), so
*Ready when you are* is a much shorter list than the mockup draws. That is a
data fact, not a layout change — the slot keeps its position and its design, and
the list should grow once the prerequisite audit (2.11a + OWNER-CHECKLIST, D-20)
reclassifies over-hard edges.

*From 1.10 (TASK-016, PR #115):* slot 2's shelf is built
(`src/components/QueueShelf.tsx`), and from 1024px the dashboard already has
main + side rail (`.dash-cols`, `--aside-w`) with *Ready when you are* in the
rail, so the shelf stops at main's edge. 2.4 builds the rest around it: its
`<RunStateBadge>` replaces `QueueBadge` on the shelf and the queue row, the rail
rows' **+ Up next** becomes the FP-D15 hover reveal, and
`src/app/comics/(dash)/loading.tsx` gains the shelf's geometry (it has none yet).

**Check:** the feel-pass screenshots (the header's widths, themes and
reduced-motion and reduced-transparency passes) of rest, the mark storyboard,
*All caught up*, offline and loading. The five slots render in the order above.
Test that a run whose readiness is
`ready_hard` renders the green-outline `○ ready · 1 soft unread` badge and still
appears in *Ready when you are*; that the slot never renders more than three rows;
that a blocked run appears only in the dimmed
state with its true cost; and that no element on the page renders `--danger`.
On a 381-issue fixture run with 45 read the lens renders 24 cells, every one an
issue of that run, the head cell at the resume pointer, and its count reads *45
of 381*; on a 10-issue run it renders 10. The *Since Tuesday* stack holds at most
four covers and its count equals the marks since the fixture's last visit.
Snapshot test of `<RunStateBadge>` for all five states, driven by a fixture
that puts one run in each state (never by naming a real run — the seed moves
under the audit, S-11): the `ready_hard` run renders outlined green, the
`blocked` one amber, an undated `read` run `✓ read` with no date, and no
`reading` row carries a prerequisite badge, and the telecard's `reading` badge is
`◐ n / N` like every other (M-04). The phone and desktop telecard badge
markup is identical. At no width does the page text contain the catalogue
total. With no run in flight the page renders *All caught up.*, the telescope's
empty variant with no button inside it, and the thumb bar's verb names the top
of Up next; with an empty queue as well, the offer links to *Ready, not queued*.
At 1280px Now, Next and Position are in main and Situation and Rollup in the
side rail, in that DOM order; the hero is no wider than main and the lens no
wider than 480px; with a fine pointer *+ Up next* is hidden at rest and shows on
row hover and on keyboard focus inside the row, and with touch emulated it shows
at rest.

### ☐ 2.5 The telescope · M

*From 1.8a (task/1.8a-tokens-control-states):* in `design/mockups.html` the telescope frame's stub label overlaps the run-rail end label (`+10 runs · 244` over `244`, `+11 runs · 238` over `641`), phone and desktop. It predates 1.8a's 11px floor; the real geometry (`layout.ts`) should fold or drop the label, never overlap it.

*From TASK-197 (8.7, PR #484):* `src/components/telescope/layout.ts` exists, built for the watch dashboard's
Position card in the shape below: `allocate`, `overflow(counts, head, W, gap, min)`, `layoutRail` (one or the
other, by § 5.1), `fitLabel` and `isStub`, with `test/telescope-layout.test.ts` holding § 5.3's numbers. This
item adds `niceStep` and its own Check's tests to it rather than writing it again. One open question for 2.5b's
plan: the watch card's rail cells are not links, because a 14–18px cell is under the UX floor's 24px target
(axe's target-size); its rails are lists a screen reader reads and the ladder carries the link. The comics cells
are `<a href>` here (and design § 5), so 2.5b settles how a cell under 24px meets the floor.

Split (R3-12): **2.5 is `layout.ts` and its unit tests** (pure geometry, no DOM);
**2.5b** draws the rails and the ladder from it. The comics "now" slot: three
**horizontal** rails stacked top to bottom — the track's blocks, the block's runs,
the run's issues — with brackets connecting the highlighted cell of each rail to
the full width of the next. A head marker sits at the resume pointer.
Underneath, a ladder naming what the picture shows: track and block ordinal,
block name and run ordinal, run and issue position. DIAGRAMS 3b.

**Horizontal at every width, phone portrait included** (D-31, SG-D1). A rail is
a `role="slider"`, and on a phone a vertical rail's drag is the same gesture as
page scroll; a horizontal one has no competing gesture, takes about 124px of
height instead of about 354, and moves *Also in flight* above the fold. The
algorithm does not change; the axis does. Spec: `design/STYLE_GUIDE.md` §2,
drawn in `design/Telescope Spec.dc.html` (A1.1–A3.3) by `design/Telescope.dc.html`,
whose `alloc()` is the reference implementation to port.

**No new tables and no new views.** `block_progress` ordered by `block_number`
is the track rail; `run_progress` joined to `block_position` and ordered by
`run_ordinal` is the block rail; `run_progress` plus the resume pointer is the
run rail; `block_position` supplies both ordinals for the ladder.

The real work is legibility, not data: a minimum cell width so a 6-issue run
beside a 381-issue one does not vanish, ruler ticks on the issue rail at a
readable interval rather than one hairline per issue, and a run with no block
falling back to a two-rail view without breaking (the 2026-09-23 extract has
none, so the tests build one).

**Geometry** (design §5, DIAGRAMS 3b) lives in
`src/components/telescope/layout.ts`, exporting
`allocate(counts, W, gap = 2, min = 14)`, `overflow(counts, head, W, gap, min)`
and `niceStep(total, W)`. Both layout functions return items with an `x` and a
width `w`: a cell `{ i, x, w, floored }`, or a stub `{ stub: true, from, to,
count, sum, x, w }`.

- `W` is the rail's width: the frame minus page gutters, card padding and the
  rail-key gutter (`--tele-gutter`, 44px phone / 72px desktop). It is 250px at a
  360px frame, 282 at 390 and 832 at 1000.
- `min` is 14px on the phone, 16px on desktop (`--tele-min`). Each cell gets
  `min`, then a proportional share of what remains:
  `w = min + count/total × (avail − n·min)`, `avail = W − gap·(n−1)`.
- A cell is **floored** when its proportional share, `count/total × avail`, is
  under `min`: it is drawn wider than its data, and says so (SG-D10).
- When `n · min > avail`, `overflow` keeps the head cell and two neighbours
  either side (the window shifts at an edge so five are always kept) at `min`
  or wider and folds the rest into at most two stubs, one before and one after,
  each `min` wide. A stub carries its run or block count and summed issue count
  as data; they are rendered in its accessible name, the ladder and the popover,
  not as inline text (SG-D9).
- Ticks are `niceStep(total / floor(W / 6))` from 1, 2, 5, 10, 20, 50, 100, a
  major tick every fifth, and the legend prints the computed value.
- Read state is run-length segments read from the `run_read_segments` view
  (`etl/views.sql`: `is_read`, `from_ordinal`, `to_ordinal`, `len`, already built
  and tested); `src/db/comics-queries.ts` only selects from it. A second grey dashed
  layer marks placements `issue_read_runs` reports read elsewhere, which arrives
  with 0.8 (that task changes the view's predicate to the placement).
- The head label reads `42 / 381 · #141`, ordinal first, on the rail and in the
  ladder.
- **Inline labels are fitted, not squeezed** (STYLE_GUIDE §2.4). Candidates are
  tried longest first (track: `1 · Foundations` → `1`, an unnamed block `block 3`
  → `3`; block: `Claremont · 381` → `Claremont` → `381`) and the first whose
  `chars × 5.9px` (sans) or `× 6.7px` (mono) `+ 12px` fits is used; if none fits
  the cell has no text and its name lives in the ladder, the `<title>`, the
  `aria-label` and the popover. `layout.ts` exports the fitter as `fitLabel`.
- Text is HTML or CSS-px (11px minimum), colours are classes, the `<svg>` has a
  `<desc>`, the ladder is `role="list"`. Each cell is an `<a href>` with a
  `<title>`; each rail is a `role="slider"` that scrubs by drag and arrow keys
  and navigates to `/comics/[runId]#p-[ordinal]` on release. The ordinal is the
  one `run_read_segments` numbers by (`ROW_NUMBER` over live placements by
  `sequence`), and the spine row with `id="p-[ordinal]"` shows the same number
  in its ordinal gutter (3.6b), so the reader lands on the number they scrubbed
  to.
- Variants: `data-rails="2"` (no block), `data-state="empty"` (no run in flight),
  the fully-read run, and the 641-issue Krakoa density. Their rules are in
  design §5 *Rail count and fallbacks*.
- Coarse-rail header: **TRACK · prerequisite order** (watch, 8.7: **FRANCHISE ·
  release order**).

**Check:** unit tests for `layout.ts`, fixtures built in the test:
(a) `allocate([6, 381], 282, 2, 14)` gives widths 17.9 and 262.1 (±0.1) and marks
the 6-issue cell floored; at `W = 832, min = 16` it gives 28.4 (still floored)
and 801.6.
(b) A 60-cell rail at `W = 282` with the head at index 27 renders exactly five
cells (indices 25–29) and two stubs, the first folding 25 cells and the second
30, each stub's `sum` equal to its folded counts' total; with the head at index 0
it still keeps five cells and folds the rest into one stub.
(c) Widths plus gaps equal `W` ± 0.5px for every rail in (a), (b) and the
seven-block track `[664, 214, 301, 268, 352, 211, 170]`.
(d) `niceStep` returns one of 1, 2, 5, 10, 20, 50, 100: 10 for 381 issues at
`W = 282`, 5 at `W = 832`, 20 for 641 at `W = 282`.
(e) `fitLabel` returns `1 · Foundations` for a 120px cell, `1` for a 20px one,
and the empty string when not even the number fits.

### ☐ 2.5b The telescope — SVG and ladder · M
Depends on 2.5 and 0.8a. Draws the three rails and the ladder from `layout.ts`'s
output, with the head marker, read-state segments and the variants listed in
2.5, as STYLE_GUIDE §2.1 and §2.5–§2.8 specify:

- **Geometry sheet.** Tier rails (track, block) are 18px tall on the phone and
  20px on desktop (`--tele-rail`); the run rail 24 / 28 (`--tele-run`); brackets
  16 / 20 deep (`--tele-bracket`). Cells are radius 3 (`--r-cell`) with a 1px
  inset `--faint-deco` edge on `--sunk`. The rail keys *TRACK · BLOCK · RUN* sit
  in the fixed left gutter, so no label can collide with a bracket.
- **Head.** The head cell gets a 1.5px inset `--brand` ring plus `--halo`, the one
  glow in the system. On the run rail the head is a 2px `--ink` line running 4px
  above and below the rail with a 2px `--surface` halo, and a 20px pill (mono
  11/20 600, `--brand-soft` / `--brand-ink`, 1px `--brand` ring) centred on it and
  clamped inside the rail.
- **Brackets** are trapezoids from the head cell's edges to the full width of the
  rail below: `--brand` at 8% fill, 1px edges at 50%, `aria-hidden`.
- **Segments.** A read segment is full rail height in `--ready` with 3px outer
  corners; a read-elsewhere placement is an inset box (3px top and bottom) with a
  1px dashed `--muted` edge and no fill; unread is a gap.
- **Track and block cells** fill from the left with their own share read. A
  partly filled cell's label starts after the fill (`padding-left = fill + 6px`)
  so text never straddles green and grey; a full cell's text is `--on-ready`.
  A floored cell carries a centred 4px dot (`--muted`, or `--on-ready` over a
  fill) and the legend reads *• shown at minimum width*.
- **Stubs** are `min` wide, `--surface` with a 1px dashed `--faint-deco` edge.
  The accessible name is *+25 runs · 687 issues — open list*; hover or focus
  shows a popover (*+30 runs after · 843 issues · Enter opens the block list
  sheet*); activating one opens the block's run list as a sheet (the intercepted
  route), scrolled to the first folded run. The ladder's BLOCK row reads
  *run 28 of 60*.
- **States** (STYLE_GUIDE §2.8; `Telescope Spec` A3). Hover, pointer only: the
  cell lifts to `--raise` with an `--ink-2` edge and a tooltip on `--overlay`
  (`--sh-2`); the phone has no hover, and the same text is in the ladder and the
  accessible name. Pressed: `--line` fill, 1px down, `--dur-1`. Focus:
  `--focus-ring`; the rail's slider focus rings the whole run rail. **Scrub**:
  dragging or arrowing draws a dashed 2px `--brand` ghost head and a pill on
  `--overlay` reading `200 / 381 · #299`; the brackets' lower edges follow the
  ghost's cell (`--dur-3`, `--ease-out`); the real head does not move until a
  mark. On a mark the new segment grows over `--dur-4`. Under reduced motion the
  ghost jumps and nothing eases.
- **Keys.** Arrow keys step one cell (run rail: one issue; Shift+arrow: one tick).
- **Where it sits** (D-40, FP-D1). On the comics dashboard the telescope is its
  own card in slot 3, *Where you are*, not part of the Now card, and the
  component is otherwise unchanged. It also leads the run detail, under the
  run's art band and above the spine (Feel Review §6). The ladder's BLOCK row
  carries what the dashboard's removed *Rest of this block* slot said (*run 2 of
  5 · 3 runs left in the block*). **On a dashboard the empty variant has no
  button** (FP-D13): the thumb bar carries *Start {top of Up next}*. Elsewhere
  it keeps its one primary action.
- **Fully read keeps a way on** (design §5 *Fully read*, A2.3; follow-up
  from PR #69, task 1.6). Its action is secondary: *Next in block · {run}*,
  the block's next unread run (the same run 2.12's *Start {next in block}*
  names). It navigates and never writes (R1-08). If no run in the block is
  unread, the action is left out. 1.6 drew the run page's fully-read badge
  without this action, because it needs the block logic built here.
- **The mockup follows** (standing rule 6): `design/mockups.html`'s telescope
  frames on `home`, `telescope`, `krakoa`, `watchlist`, `dashextras` and `states`
  are redrawn horizontal in this PR, from the same geometry, and the vertical
  drawings are removed.

1.8d's `TelecardSkeleton` was measured against a fixture of the mockup's markup; re-measure it against the telecard drawn here, within 2px at 360px (from TASK-027). The `/comics` loading screen also ends in `RunRowsSkeleton`, whose rows have no `.measure` meter: a Mid-run row is about 10px taller once loaded, so the page shifts as it arrives. Give the skeleton that row's geometry too (from TASK-027).

**Check:** on a fixture (not the seed, which changes under the audit — S-11): a
track of 7 blocks whose block 1 holds 5 runs, the second of them 381 issues with
41 read. The ladder reads "block 1 of 7", "run 2 of 5", "issue 42 of 381", and
the rail pill `42 / 381 · #141`. Render it for a run with `block_id IS NULL` and
assert two rails, no crash, the same bracket depth and run-rail height as the
3-rail render, a ladder with no BLOCK row, and an italic *no block* cell as the
track rail's head. Render it for a block containing a 6-issue run and assert
that cell is at least 14px wide at 390px and carries the floored dot. A 60-run
block renders two stubs whose accessible names state their run and issue
counts. Screenshot at 360px. A run with a gap in its reads renders two green
segments and a grey dashed one at the read-elsewhere placement. A fully read run
renders a solid green run rail, no head marker and a grey `✓ read` badge.
Releasing a scrub on the run rail at 200 navigates to `#p-200`, and once 3.6b
has landed, the target row's gutter reads 200. With
no run in flight the telescope renders the track rail only and no brackets,
with one primary button off a dashboard and none on one (FP-D13). Tabbing through the phone frame reaches track, block and run
cells in order, each with the `--focus-ring`, and no text renders below 11px at
390px. At 360px the telescope's rails fit without horizontal overflow.

### ☐ 2.6 Unlock cost, leverage and the frontier · M
Three views the comics dashboard needs, all derived, none stored. Supersedes and
absorbs the old 6.2b.

- `run_unlock_cost` — per user, **the issues still left to read** to finish
  this run (D-22): the run's own unread placements plus the unread placements of
  every run in `run_ancestors()`. `run_ancestors()` excludes the run itself
  (R2-04), so the run's own share is added explicitly. It shrinks as you read: a
  ready run whose prerequisites are all read costs exactly its own unread count.
- `run_leverage` — how many runs a given run is a direct prerequisite for, and
  how many transitively. The direct count equals the number of `prereqs` rows
  naming it (`claremont-xmen` was 13 on 2026-09-23).

**The 4,642 figure is withdrawn** (R1-01, D-7). It was computed when
`ewing-defenders` had a 98-run closure; on 2026-09-20 the graph gave it 160
ancestors because a cyclic component (103 runs then, 74 on 2026-09-23) made
every member reachable from every other. A check asserting a literal would be
"fixed" by bending the view until it matched. **Costs are only meaningful once
the prerequisite audit is done** (2.11a + OWNER-CHECKLIST, before cutover,
D-20). The closure is correct as written; until the audit the number it yields
is a property of a broken graph, not of the view.
- `frontier` — per user: runs fully ready, runs one soft prereq short, tracks
  never started, and editions owned that cover a ready run. Plus the cheapest
  block to close (fewest issues remaining to finish an entire block) and the next
  event on the path with its distance in issues. **Editions owned** needs
  `edition_issues` (5.6) and collected flags (5.10), both later phases: until
  those rows exist the tile is hidden, not drawn as zero, and 5.10's check
  covers it.

- `run_opens` — **what a run opens** (D-40; the checklist's step 8). For run
  R, the runs that name R as a direct prerequisite and whose readiness, from
  the existing readiness view and counting R as read, is `ready_hard` or
  `ready_all`. For a finished run that is simply their readiness now: *What this
  opened* (2.12). Ordered **same block as R first, then by queue position
  (1.10), then track order**. It answers the count and the rows, so a screen
  takes the count plus the first three. **The `opens N` figure on every run row
  comes from this view** (2.4, 2.9), not from `run_leverage`'s direct count,
  which can include dependents still blocked by something else. Derived, never
  stored, in `etl/views.sql` (a view, or a function taking the run if a view
  cannot express "counting R as read").

Two surfaces read them. **Why blocked?**: the amber `⊘ N runs first` badge is a
button that opens `/comics/[runId]/path` (an intercepted sheet) listing the
cheapest ordered chain — run, own cost, running total, hard/soft — with *+ Up
next all*, computed from `run_ancestors()`. **Unlock preview**: the `opens N`
tag is an `aria-expanded` button that expands `run_opens`' rows, marking which
become `ready_all` and which `ready_hard`. Copy is *N to unlock*, never *costs
N* (D-40, §15). Mockup: `path`.

*From 1.10 (TASK-016, PR #115):* the Up next shelf and the
queue list draw a blocked run's badge from `run_queue_state.blocked_by`, the
*direct* hard prerequisites still unread (`src/components/QueueBadge.tsx`). Once
`run_ancestors` gives the transitive count, the badge reads that, and on the
shelf it becomes the *Why held?* button the feel pass draws.

*From TASK-080 (3.5, PR #334; D-176):* 3.5's Check also asks that opening *Why
blocked?* from inside an issue sheet leaves exactly one sheet in the DOM and
that Back returns to the issue sheet. That clause is this entry's to prove,
since it builds the sheet. Opened from inside the issue sheet (a blocked run's
badge on a *Your record* row, `src/components/IssueRecord.tsx`), *Why blocked?*
is a pane in the issue sheet's dialog (`RouteSheet`'s `useRoutePane`, D-171),
not a second route sheet; its browser test opens it there and asserts one
`[role="dialog"]`, and that Back shows the issue sheet again.

**Check:** relational, not literal (D-7). On a purpose-built fixture — A ← B ← C
plus one soft edge — `run_unlock_cost(A)` equals A's unread placements plus B's
and C's; a run with no prerequisites costs exactly its own unread count; marking
one issue of B read lowers A's cost by one; a fully read run with read
prerequisites costs 0. Against the full seed: every run's cost equals its own
unread count plus the unread counts summed over `run_ancestors()`, no run appears
in its own ancestor set, and the closure query runs in under 200ms across every
run. Each run's direct `run_leverage` equals its count of `prereqs` rows.
`frontier` counts change correctly when the last issue of a prerequisite run is
marked read. The path for `ewing-defenders` ends at the run itself, its running
total equals that run's `run_unlock_cost`, and soft links are marked skippable;
the unlock preview for `claremont-xmen` lists exactly its `run_opens` rows,
split by resulting state, and never more than its direct leverage. On a fixture
where R is the hard prerequisite of A (nothing else), B (also hard-blocked by
an unread S) and C (soft only), `run_opens(R)` is A and C and not B; reading S
adds B; with A in R's block and C queued, A comes before C.

### ☑ 2.7 Rebalance, and accepting an overage · M
*Pulled ahead of 1.26 by the owner (D-139).*

The catch-up affordance, on the plan page (`/books/plan`, D-200). A sheet with four
peers, not three ways to shrink the plan:

1. **Move the overage into the next year** — and show what the next year then
   holds. The overage moves; it does not leave.
2. **Move it to On deck** — out of the year and its capacity, still next in
   line (D-37). Longest titles suggested first; nothing deleted.
3. **Even out the quarters** — same books, redistributed. Fixes the shape, not
   the total.
4. **Accept it as a stretch year** — persisted as a row in a new table,
   `plan_acceptance(user_id → users, year int, accepted_at timestamptz NOT NULL,
   accepted_total bigint NOT NULL)`, primary key `(user_id, year)` (R3-14). A row
   rather than a column on `reading_settings` because acceptance is per year and
   keeps its own date and figure; a later change that pushes the year past
   `accepted_total` re-raises the flag by comparing to it. *Undo acceptance* deletes
   the row. This task's migration creates the table.

**Order (D-37).** The overage is the books past each quarter's rule, which are
the end of that quarter's order (2.2b), so options 1 and 2 offer the books you
ranked last. A book moved into a quarter joins the end of it. *Even out the
quarters* keeps the year's order: it reads Q1's books in ordinal order, then
Q2's, and so on, and refills the quarters in that sequence.

Accepting turns the amber to a settled grey card stating what was accepted and
when, with an Undo. **Persistence is the whole feature** — an indicator that
comes back next week is one the user learns to ignore.

The sheet's four options are equal-weight buttons, each showing a before/after
delta (*2028 then holds 45 books*). Once accepted, the banner reads *2027
accepted as a stretch year on 14 Sep · Undo* in a calm state, on the plan
page. Mockup: `rebalance` (the sheet and the settled state); the legacy red classes `.capnum.over` and `.pace
.big.behind` are deleted. **Settling keeps the data honest** (`Plan Rail Spec`
A4.2): the overage is still drawn, but its hatch turns from `--hatch` to the grey
`--hatch-settled` and the legend reads *over, accepted (settled)*; only the held
state clears.

**Check:** test that accepting 2027 at 118% stores the acceptance with a date and
that `/books/plan` renders `.decide.settled` rather than `.decide`, and the
over-rule part of each block, on the plan page's rail and the dashboard's
strip, uses `--hatch-settled`, not `--hatch`; that Undo
removes it; that a later change pushing 2027 past the accepted total re-raises
the flag; and that "even out the quarters" leaves the year's book count
unchanged and never puts a book ahead of one that was ahead of it before.

### ☑ 2.8 Place the unquartered · M
*Pulled ahead of 1.26 by the owner (D-139).*

Plan rows with a year and no quarter — a bare `2027`. The plan starts empty (R0-04), so this flow serves whatever the owner has added without choosing a quarter; the count is always derived from `plan_period`, never a literal. A bulk flow on the books
dashboard: one book at a time, largest first (the lane has no order, D-37), four quarter
buttons each showing that quarter's current word total, plus Skip and Stop. A
placed book joins the end of that quarter's order. It never leaves the dashboard. Mockup:
`bdash`, third frame (the sheet and its closing card).

The end state is honest, not congratulatory: placing every unplaced book of a year
does not make that year fit, and the closing card says so when it doesn't.

**Check:** the bare-year lane turns amber and gains *Place them* here (1.9 rendered it grey). Test that placing a book writes `period = '2027-Q3'` with Q3's next ordinal,
that the fifth lane's count drops by one; that Skip advances without writing; that
stopping mid-way leaves the remainder untouched; and that the closing card
states the year is still over capacity when it is.

### ☐ 2.9 Run list, grouped track → block · M
Two levels of grouping, always — settles HANDOFF §8 open question 5. Track
headers carry the hue and the runs-read count; block bands inside carry the
block's issue count and read count and reuse the spine's era-band component.
Depends on 2.6.

Every row carries *N to unlock* and *opens N* (D-40, §15) from `run_unlock_cost` and
`run_opens` instead of a tier badge; tier moves to the sort control alongside
unlock cost, leverage, issue count and start year. Cost badges are amber, never
red. Blocked rows keep the dimming and gain the count of runs in the way. Runs
with `block_id IS NULL` (none in the 2026-09-23 extract, but the schema allows
them) group under **No block** at the foot of their track.

The blocked switch reads *Show N hard-blocked* (N computed) and hides `blocked`
runs only; `ready_hard` rows are never hidden by it. **N is most of the list,
not 27** (R1-02): on 2026-09-23, 172 of 258 runs were `blocked`, so the switch
hides most of the list rather than a tail of it. Default it to **shown** — a
filter that removes two-thirds of the catalog by default is one the owner will
not remember turning on. Revisit the default once the prerequisite audit (D-20)
has reclassified over-hard edges.

A toolbar row above the controls holds **saved views** — named URL-param filters
(*Ready · owned · under 60 issues · X-Men or Thor*) — with *Save view* in the
desktop filter rail. This task owns saved views for both lists; 6.10 adds only
the master list's *Fits Q2* chip and *Pick one* and does not rebuild them.
*From 8.3 (TASK-189, PR #456, D-224):* the watch list's saved views were built
first, and their storage is watch's own (`watch_views`, `watch_view_titles`:
the hand-picked titles are real foreign keys to `titles`, so no table is shared
across lists, data model 2.5e). What this task can reuse: a name in use refused
in the write under a table lock (5.1's rule), the name's slug as a never
regenerated id, filters stored as the list's own parsed URL shape (as
`storedFilter` does), and the routes' shape, where every write answers a change
that `POST … { undo: change }` puts back. The toolbar component is TASK-190's
to shape; this task decides at its plan gate whether to store URLs or follow
that pattern.
Block bands use the `.emeter` meter, which must render at 5px on desktop. Rows
carry the five-state badge from 2.4.

**The frontier lives here now** (D-40, FP-D4; it left the dashboard). Above
the first track, a compact *Frontier* group shows 2.6's `frontier` tiles —
runs fully ready, runs one soft prereq short (the `ready_hard` outline), tracks
never started, owned editions covering a ready run (hidden until 5.6 and 5.10;
see 2.6), the cheapest block to close and the next event on the path — each a
link into this list, filtered.

**Long lists keep their bearings** (UX-N16). The track header is sticky at
`top: var(--bar-h)` (1.8's sticky stack), so the track you are scrolling through
stays named. A partly read row says what is left (*108 left*), not a fraction
(*11 / 25*). The sort control is a `.select` in the controls row with the five
orders above.

**Check:** test that a track with four blocks renders four bands in
`block_number` order and that a block-less run appears in the No block group;
that sorting by unlock cost puts a 13-issue run with a large unread closure
below a 44-issue run whose prerequisites are all read (fixture); that the
blocked switch hides **exactly** the rows
whose `run_state = 'blocked'` and no others, whatever that count is (D-7); and
that no element renders `--danger`. Screenshot at 360px. On the
desktop frame every block band shows a 5px-high `.emeter`, and hiding
hard-blocked runs leaves every `ready_hard` row in place. On the phone, scrolled
to the middle of a track, that track's header is fully visible below `.bar`.
The frontier group's counts equal 2.6's `frontier` view, and a row's *opens N*
equals its `run_opens` count.

### ☑ 2.10 Plan page as the full-size rail · M
*Pulled ahead of 1.26 by the owner (D-139).*

Same geometry as the books dashboard, taller, with each block's title and word
count legible inside it. Depends on 1.7, 2.1 and 2.2.

Only the quarter in focus expands to rows with Move on each, in that quarter's
`ordinal` order (D-37), the same order its blocks stack from the foot of the
column; the other three are summary rows carrying their total, book count and
room. A block dropped on another quarter (desktop drag, below) joins the end of
its order, and one dropped on the fifth lane takes none, like Move; reordering
inside a quarter stays on the Up next tab (1.9). The fifth lane is a drop
target as well as a list. One consolidated empty state — "893k of room across
Q2–Q4" with Suggest — instead of one per empty quarter. Over-budget badges are
amber. *Suggest* opens 2.10b's planning sheet (D-104), so it arrives with
2.10b.

The desktop plan rail supports drag-to-move: a ghost block and a live readout
(*Q3 +118k → 533k / 760k*) before release, with the Move sheet as the keyboard
and phone alternative. As drawn in `Plan Rail Spec` A4.4: the ghost is rotated
−1.5° on `--sh-2` with a 2px dashed `--brand` outline, the source slot keeps a
dashed placeholder, and the readout is an `output.dropdelta` with `aria-live`.
Hover on a block shows a popover with name, words and the estimated flag. Drag
and hover need a mouse or trackpad (`(pointer:fine)`); phone and tablet keep
the tap to the Move sheet (D-33). The estimated-count treatment from
2.2 applies here too, including on plan rows, master-list `.rm` values and the book
detail Words field.

**Check:** test that the sum of the rendered block heights in a quarter equals
that quarter's word total to the pixel rounding; that a book crossing the
capacity line renders hatched and the one below it does not; that expanding Q2
collapses Q1; and that the rail and the dashboard render identical totals from
the same query. Screenshot at 360px and 1280px.

*From 2.2b (TASK-051, PR #214):* the rail component exists (`src/components/PlanRail.tsx`,
`src/lib/plan-rail.ts`); this page draws it with the four columns and the fifth lane.
2.2b proved its four-column items (the Check's columns, fifth lane and footers at
360px and 1280px) on a staged render in a real browser, since this page didn't exist:
re-run them here on the real page (`test/e2e/plan-rail.spec.ts`). Three things 2.2b
saw and left: a lone block just under 24px beside a block just over it leaves the
neighbour only part of its own hit area (a 30k book beside a 110k one), so check
that case; `PlanRailSkeleton` has no legend, so the page shifts by the legend's
height when the rail loads; and the full-size rail has room for a title in each
block, so it can drop the labels' 16px floor (D-135, D-138).

### ☑ 2.10b Plan a year or a quarter, with suggestions · M
*Pulled ahead of 1.26 by the owner (D-139).*

Owner intake, 2026-11-02 (owner: *the ability to create a yearly/quarterly
plan … while creating a plan, the app gives suggestions: next book in a
series or shelf I'm reading, maybe recently added, others you think of*).
D-104. Depends on 2.3 (the picker and its writes), 2.10 (the page and its
*Suggest*), 1.15 (follows), 1.21 (Unlisted), and 2.2c and 2.2d (the
*Reading* follows and `follow_next`).

*Amended by the second 2026-11-02 intake (D-108):* the first three groups
read only what you follow as *Reading*. A series or shelf you happen to have
read one book of is no longer inferred into them; it shows nowhere on the
sheet unless another group lists it.

*From TASK-050 (2.2d, PR #212):* `follow_next`
as built is one row per follow (`kind` subseries, series, universe, author or
shelf), with the follow's `read`, `total` and `last_read_on` (its latest dated
finish); a book with no status row counts unread. One book can be next in
several follows (its series and its universe); the dashboard's `keepGoing`
lists it once, with the narrowest reason, and leaves out the top of the
quarter's plan, but the view itself does neither, so the sheet's groups choose
for themselves. Subseries rows exist too: group 1 can read them beside series
and universe.

There is no plan object to create, and this task adds none: a year's plan is
the `reading_plan` rows whose period falls in it (D-37). What's missing is a
way to fill a year or a quarter in one sitting, instead of one book at a time
from the master list. **Books only**: planning comics runs by period is
*Later* § L-8.

- **Where it starts.** `/books/plan` gains *Plan 2027…* in its header (any of
  2.3's five years) and *Plan this quarter…* on each quarter's summary row;
  2.10's *Suggest* opens it at the quarter with the most room. It is a sheet
  on the phone and the side rail from 1024px, so each placement is seen
  landing on the rail.
- **The budget stays in view.** The target's total against capacity, as 2.3's
  preview reads it (*533k of 760k*), updates after every placement. Over
  capacity it turns amber and offers 2.3's *Accept as a stretch year*; never
  red, and the word "behind" appears nowhere.
- **Suggestions, grouped by why.** Each group is a short list (five, then
  *More*); each row is the book's title, author with its universe and series
  (2.2j's line, D-134) and word count (estimated
  counts marked as in 2.2b), a reason line, and *Put in Q2* naming the target
  (for a year target, the bare year and the four quarter chips). A group with
  nothing in it is left out. In this order:
  1. **Next in a series you're reading:** `follow_next`'s row (2.2d) for each
     series and universe followed `reading` (*Next in Red Rising · you've
     read 3 of 6*).
  2. **Next on a shelf you're reading:** `follow_next`'s row for each shelf
     followed `reading` (2.2c; 5.1 builds the shelves UI).
  3. **From authors you're reading:** unread books by an author followed
     `reading`, earliest published first, `follow_next`'s first.
  4. **On deck:** already next in line (D-37).
  5. **Coming out in this period:** books whose `releases` date (5.7) falls in
     the target.
  6. **Recently added:** books added in the last 90 days. `books` records no
     date added: **stop and ask at plan time** (proposed `books.added_at
     timestamptz`, NULL for every row loaded before it, so the group starts
     empty and fills as books are added in the app).
  7. **Fits the room left:** to-read books whose word count fits the target's
     remaining room, largest first, so a quarter fills without tipping over.
  8. **A change of genre:** to-read books in a top-level genre you haven't
     read this year (`book_genre_tree` at depth 1, `books.genre` for a book
     with none, D-98).

  A book shows in the first group that lists it, never twice. Unlisted books
  appear in groups 1–3 with 1.22's *Unlisted* tag, because owning the next
  book of a series is the point; placing one writes `to_read` and its plan
  row in one transaction (1.21's promote). A book already in the plan shows
  its period and *Move here* instead. Read, reading and DNF books never
  appear, nor parked ones once 5.15 lands.
- **Derived, never stored** (hard rule 2): the suggestions are a query
  (proposed view `plan_suggestions(book_id, reason, detail, rank)` in
  `etl/views.sql`), run when the sheet opens, not cached. *Not now* hides a
  suggestion for this sitting only; whether a dismissal should outlast it (a
  table) is a plan-gate question, proposed no.
- **Every write is 2.3's.** *Put in Q2* goes through `placeInPlan`, joining
  the end of the quarter's order (D-37); a bare year takes no position. Each
  placement pushes an undo onto the 1.2 stack, its row reads *✓ In Q2 ·
  Undo*, and the sheet stays open for the next.
- No AI: the suggestions are rules over your own data.
- **Not drawn yet.** The mockup gains the planning sheet on `plan`, at
  phone, tablet and desktop widths, before it is built, and
  `design/mockups-index.md` lists it.

**Check:** with a fixture of a `reading` series with books 1–2 read and 3–4
`to_read`, a shelf followed `reading` whose first book is read, an author
followed `reading` with one unread book, an On deck book, an Unlisted book 3
of another `reading` series whose books 1–2 are read, an unfollowed series
with books 1–2 read and 3 `to_read`, and a DNF book, the sheet for 2027 Q2
lists book 3 and not book 4 under *Next in a series*, the shelf's second book
under *Next on a shelf*, the author's book, the On deck book, and the Unlisted
book tagged *Unlisted*; it lists the unfollowed series' book 3 under none of
the first three groups, never lists the DNF book, and no book twice. *Put in Q2* on
book 3 writes one `reading_plan` row at Q2's last ordinal, the budget line
shows the new total, and Undo removes the row. Placing the Unlisted book
writes its `to_read` status and its plan row in one transaction. With 100k of
room left, *Fits the room left* lists no book over 100k. Nothing on the sheet
resolves to `--danger`. Screenshots at 360px and 1280px.

### ☑ 2.10c Suggestions keep series order, and the sheet can search · M
Owner intake, 2026-11-24 (*I tried it and it gave me multiple later books in
series I hadn't started yet; no search on Plan this quarter*). Of 2.10b's eight
groups, only *Next in a series* and *Next on a shelf* read `follow_next`, which
offers a follow's first open book. *More from*, *Coming out*, *Recently
added*, *Fits the room left* and *A change of genre* take any To-read book (or
any unread book of the author), so book 4 of a series is offered while books
1–3 sit unread (`plan_suggestions`, `etl/views.sql`). The sheet has no search,
so a book no group offers can't be planned from it.

- **Series order in every group.** No group suggests a book whose series or
  subseries has an earlier live book still unread: no status, To read, Unlisted
  or Parked. A book in hand (Reading, Listening), read or DNF counts as
  started. *On deck* is the exception: it is the owner's own pick (D-37) and is
  listed as it is. Universe order isn't used: a universe's later series start
  fresh.
- **Search.** The sheet gains a search field, its first control. It finds what
  the Library's search finds (1.22: title or author, as you type), less read
  and DNF books and those already planned in the target, each with its place
  line (2.2l) and the suggestions' *Put in* / *Move here*. Placing one writes
  what placing a suggestion writes (an Unlisted or Parked book moves to To
  read, 1.21, 5.15).
- Derived, never stored (hard rule 2); `plan_suggestions` stays one function.

**Check:** (proposed; the owner agrees it by merging or edits it first) with
the test database: a series with books 1–4, none followed, all To read, each
50k words, and 200k of room left: the sheet for 2027 Q2 suggests book 1 under
*Fits the room left* and never books 2–4 in any group; with book 1 read it
suggests book 2 and not 3–4; with book 1 Reading, book 2; book 3 put On deck is
listed under *On deck*. An author followed Reading lists only the first unread
book of each of the author's series under *More from*. Typing two letters of a
title in the sheet's search lists that book with its place line and no read
book; *Put in Q2* on it writes one `reading_plan` row and Undo removes it.
Screenshots at 360px and 1280px; axe passes.

### ☑ 2.11a Prerequisite cycle check · S
D-7, and the loader half of R0-01. Split from the old 2.11 (R3-15; every other mention of "2.11" in the docs means this task plus the owner checklist): what is left
here is agent work with a pass/fail check; the judgement calls about 230 hard
edges are the owner's, in `docs/OWNER-CHECKLIST.md`, and no task waits on an
agent guessing them.

**Built before cutover, in Phase 1's last sitting (D-20)**, although it is
numbered here. It depends on nothing in Phase 2, and the owner needs its output
to do the audit in `Comics.xlsx` before the sheet is frozen at Step 14.

Add the loader check D-2 left open. `etl/extract.py` runs a Tarjan pass over the
extracted prereq edges (all edges, hard and soft) and reports every component
larger than one, naming its runs (hard edges first in the message):

- **By default it reports and carries on**: one `prereqs,prereq cycle` row per
  component in `unresolved.csv` and a red count on the console. The audit takes
  weeks, and `npm run rebuild` must keep working meanwhile (0.8a's check runs it).
- **`--fail-on-cycle` exits non-zero** instead. START-HERE Step 14's final
  extract uses it, so cutover cannot load a cyclic graph. After cutover the
  loader never runs again, and 3.3 holds the invariant in the app.

**Check:** `py -m unittest` covers a fixture whose PREREQS contain a cycle and
asserts that extract writes the `prereq cycle` rows and exits 0 by default, and
exits non-zero naming the runs with `--fail-on-cycle`. Against the real
workbook, once the owner has finished the checklist, `npm run extract --
--fail-on-cycle` passes: a Tarjan pass over `prereqs.csv` finds no component
larger than one, and no run appears in its own `run_ancestors()` (the view
already excludes it, R2-04, so a cycle can no longer hide behind that). Record
the resulting ready / blocked counts in HANDOFF so the dashboards' prose matches
the data.

**2.4, 2.6 and 2.9 render numbers that are wrong until the owner's checklist is
done.** They are buildable without it (D-7: their checks are relational).

### ☐ 2.12 Run and block completion · M
D-40 (P6; FP-D11, FP-D14; STYLE_GUIDE §14.4, §15; Feel Review §7 and §10b).
Finished things stay visible: the run page after its last mark says what you
finished and what it opened. Depends on 1.8b, 2.5b and 2.6 (`run_opens`); 4.3
brings the key art and the `--art` band, and until then both are the neutral
placeholder on `--surface`. Nothing here is stored: *finished* is `run_state =
'read'`, its date is `run_state.finished_at`, and *opened* is `run_opens`.

**Run complete** (FP-D11), on `/comics/[runId]` when every placement is read
here:

- A centred band: the key art at 120 × 180, a grey `✓ read · Oct 2026` badge
  (the five-state `read` badge, unchanged: grey, never green), *Finished.* in
  Newsreader 44/46, *Uncanny X-Men, all 381 issues.*, and the date span with its
  duration (*Mar 2025 – Oct 2026 · 19 months*, from the first and last dated
  reads; undated reads give no span, S-14).
- A card holding the run rail fully green and the block rail. **The run rail
  fills once, left to right, over `--dur-fill`** when you arrive from the last
  mark; any later visit draws it already full, and reduced motion draws it full
  at once.
- **What this opened**: `run_opens`' count and first three rows, each with its
  readiness badge, then *All N newly ready*.
- One closing `line` (Newsreader italic 18/26). It may name a record (*The
  longest run you've finished so far.*), computed, never a goal, and is omitted
  when no record applies.
- Verbs: *Start {next in block}* (the block's next unread run; navigates, never
  writes, R1-08) and *Not now*.

**Block complete** (FP-D14) steps the same screen up a level when the run you
just finished was the block's last unread run: the block's covers fanned out
(60 × 90, overlapping by 16), a grey badge, `X-Men · block 1 of 7`, *Foundations,
done.* (an unnamed block reads *Block 3, done.*), the run count, issue count and
span. The track rail is the record: its cell fills over `--dur-fill`, then the
head ring moves to the next block over `--dur-4`. Then *The block* (its runs,
each with a `--ready` check), *What this opened* across the block, a closing
line, and *Start block 2* · *Not now*.

**Desktop** (§14.6; Feel Review §11e–f; `design/screenshots/desktop/11…14`):
both states sit in the run detail's centred 720px column (1.8). The band is
inside the column with `--r-xl` corners, not full-bleed (FP-D17); phone and
tablet stay full-bleed. The key art is 160×240, and the block fan 80×120
overlapping by 20. Block complete puts *The block* and *What this opened* side
by side. The thumb bar stays (D-25): glass across the content area, its buttons
held to the 720 column, 48px, primary first (*Start {next}* · *Not now*), with
120px of bottom padding on main to clear it.

Copy is STYLE_GUIDE §15's: *Finished. Uncanny X-Men, all 381 issues. Mar 2025 –
Oct 2026.*; *Foundations, done. Five runs and 664 issues, ending with
Excalibur.* No confetti, no streak, no exclamation mark. 5.4's rating and note
sit at the foot of this screen when 5.4 lands.

**Open, stop and ask:** on a later visit to a run that closed its block, does
the page show the block state or the run state? The feel pass draws only the
moment after the mark.

**Check:** on a fixture block of three runs, marking the last placement of the
first renders *Finished.*, the grey `✓ read` badge with no green fill, the full
run rail, and *What this opened* whose count equals `run_opens` and whose rows
are its first three in order. Under emulated reduced motion the rail is full on
first paint. A run with undated reads renders no date span. Marking the last
placement of the block's last unread run renders *done.* with every run of the
block listed and checked. Nothing on either screen resolves to `--danger`, and
neither contains a catalogue total. At 1280px the band's box lies inside the
720px column with rounded corners, and the thumb bar renders with *Start* first.
The feel-pass screenshots of both states.

---

## Phase 3 — Editing

**Goal:** Maintain the catalog in the app: inline edits, runs, prerequisites, eras, detail sheets and adding at scale. **Milestones:** M13–M15.

### ☐ 3.1 Inline field editing · M
Click a field, type, blur to save. No modals, no save buttons. Optimistic with
rollback, same pattern as `IssueRow.tsx`.

**The editable fields are an allow-list, by entity** (R3-16). Anything not listed
is not editable inline, and the PATCH route rejects any other key with 400:

| Entity | Screen | Editable fields |
|---|---|---|
| Run | `/comics/[runId]` hero | `title`, `why` (sets `why_source = 'hand'`), `notes`, `tier` |
| Placement | run spine row | `type`, `notes` |
| Issue | issue sheet | `story_title` (source `hand`), `cover_date` (source `hand`) |
| Book | `/books/[id]` and master-list row | `title`, `series_position`, `genre`, `page_count`, `word_count` (source `stated`), `notes` |

Never inline-editable, because they are derived or per-user: anything in
`run_span`, `run_credit_line`, `run_progress`; `book_status` (its own control, 1.5);
`issue_progress`; `reading_plan` (2.3's picker); any `*_source` column directly.

**One `.editable` field, six states** (UX-N06; product § Editing principles, principle 1): *idle*;
*hover*, desktop only, a 16px pencil in `--muted`; *editing*, a 2px `--brand`
ring with Esc and Enter hints; *saving*, an inline `.spin`; *saved*, a ✓ that
fades after 1.5s; *error*, a `--danger` ring and message, the value reverted, and
**Retry**. The error state is the only red, and it never appears on a dashboard
field. The book Words field carries its `stated | estimated` flag in every
state. The mockup draws the six on `bookdetail` (Words) and `spine` (the run
*why*, an era name) in this PR.

*From TASK-096 (5.1, PR #284):* `src/components/InlineText.tsx` is the pattern
already in the app, on a shelf's notes and description: a button that reads as
its text, a textarea on tap, blur or Enter saves, Esc leaves it as it was,
shown at once and rolled back on failure with *Retry* and an Undo per save.
It has the idle, editing and error behaviour but not the hover pencil, the
saving spinner, the saved ✓ or the red error ring; this task can grow it into
`.editable` rather than build a second one.

*From the 2026-12-18 intake (5.56, D-251):* a book's `title` edited inline is a
name you typed, so it goes through 5.56's write (marked yours, kept by the sync,
with what the sources call it), not a plain column update; the author is edited
there too. Whichever lands second reuses the first.

**Check:** test asserts a failed PATCH restores the prior value in the DOM and
renders the error state with a working Retry; that Esc while editing restores the
value without a request; and that no `.editable` inside a dashboard route renders
`--danger`.

### ☐ 3.2 Create and edit runs · M
Including track assignment. New runs get a slug ID derived from the title,
editable, uniqueness-checked. **No series, year, writer or artist fields** — the form shows
`run_span.series_issues`, the year span and `run_credit_line` read-only, and
they fill in as issues are added and credited (tasks 0.6 and 0.7). The mockup's
New run screen shows this as a read-only "Credits — fills in from issue
credits" row.

**Hand-edited only here.** The why field is typed by the owner and saving stores
`why_source = 'hand'`. **"Draft why" moved to 7.5** (R3-17): it needs 7.1's
`proposals` table and Anthropic client, and Phase 7 is gated after Phase 4, so
pulling them forward would have this task build a half of 7.1 that 7.1 then
presents as new. 7.1 owns the table and the client; 7.5 adds the button.

*New Run* becomes a second **Resolve** choice for a comics inbox note, beside
Add issues, and `/inbox`'s footnote goes back to the mockup's "Resolving a
comics note opens New Run"; a run created from a note resolves it in the same
transaction, as the add flows do (D-64; from TASK-009, 1.4b, PR #80).

**Other publishers** (2026-10-20 intake: *add DC and other publishers' comics,
like Walking Dead and Invincible*). Nothing in the catalog is Marvel-specific:
labels, the parser, Metron and the volume map all take any publisher. The one
Marvel default is `tracks.publisher` (`DEFAULT 'Marvel'`). So the track
assignment here can also **create a track**, with a name and a publisher
(*Marvel · DC · Image · Other…*), and the run list's track filter shows a
non-Marvel track like any other.

**Check:** create a run, assign two tracks, assert it appears under both filters;
assert saving a why stores `hand`, and that nothing in this task calls Anthropic.
A track created here with publisher *Image* stores it, and a run assigned to it
appears under that track's filter.

### ☐ 3.3 Prereq editor · M
Add and remove edges, hard or soft, with **cycle detection**. After cutover this
is the only thing that keeps the graph acyclic (2.11a's loader check no longer
runs), so it rejects any edge, hard or soft, that would close a cycle of any
length: the same invariant as 2.11a, "no strongly connected component larger
than one". The message names the runs in the cycle it would create.

**What the editor looks like** (UX-N14): editing an existing run's prerequisites
is search to add, a hard/soft segmented control per edge, and *Remove*. A
rejected edge shows *Adding Claremont — X-Men would create a loop* with the loop
drawn as a short path (the `path` component: *X-Men → Excalibur → X-Men*).
`--danger` marks only the rejected control and its message; nothing was written.
The mockup's `newrun` gains an edit-mode frame and a cycle-error frame.

*From 6.23 (2026-11-24, D-177):* frame F7 in `design/MR-F-Unbuilt-1.dc.html`
draws editing a run's *Read first*, with the loop error naming the runs in it.
It supersedes `newrun`'s prerequisites (`design/mockups-index.md` § *Nov 2026,
mediums review*).
**Check:** test asserts adding A→B when B→A exists is rejected with a clear
message, and that adding A→D when D→C→B→A exists (a four-run cycle, soft edges
included) is rejected naming all four.

### ☑ 3.5 Detail sheets — books and issues · M
`/books/[id]` and `/comics/[runId]/[issueId]` as **intercepted routes**: a
bottom sheet on phone and tablet and a centred modal on desktop when arrived at from a
list, a full page on direct load or refresh. Not a hover preview — hover does
not exist on Android, which is the primary device. design §13;
mockups "Book detail sheet".

Content: summary, genre, year, page and word count with the
`stated`/`estimated` flag, notes, shelf membership, plan placement, reread
history. The run page stays a full page — too dense for a sheet.

*From 1.23 (2026-10-26 intake):* the reread history counts reads and listens
apart (*Read 2× · Listened 1×*), each listen marked with the headphones glyph.
The *Listened* line appears only when there is a listen or the book is being
listened to.

*From 2.10 (TASK-069, PR #237):* the Words field takes the estimated-count
treatment from 2.2 (`~65k` and the dotted edge, `docs/04-design.md` § 14 →
Plan). 2.10 applied it to the plan rail, the plan rows and the Library's
`.rm` values; no detail sheet existed to draw it on.

From the 2026-10-20 intake: *Your record* shows the start date beside the
finish (1.17), and each read in *History* shows both, with the days taken
derived. The series name is a link to its series page (5.9). If 1.18 already
added `books.summary` and `books.subjects`, this task reads them and adds
neither.

**How the sheet moves and stacks** (UX-N10, N12, N25; STYLE_GUIDE §7):

- It is `--overlay`, radius 16 at the top, a 36×4 grab handle, a 44px close,
  over `--scrim` (which may blur 2px). The sheet itself is never glass.
- Phone: it enters `translate-y-full → 0` over `--dur-4` `--ease-out` while the
  scrim fades in over `--dur-3`; it follows a drag 1:1 and dismisses past 30% of
  its height or a flick over 0.5px/ms, otherwise springs back; exit is
  `--dur-3` `--ease-in`. A tablet (768–1023px) gets the same bottom sheet,
  centred and at most 640px wide (D-33). Desktop modal (1024px and up): opacity
  and `scale(.98 → 1)` over `--dur-2`. Reduced motion: an opacity-only change.
- **One sheet at a time** (D-34). A sheet opened from inside a sheet *replaces*
  it, with a back chevron naming where you came from (*‹ Uncanny X-Men #141*);
  it is a route push, so Back unwinds one level. Two sheets are never on screen
  together.
- As a progressive enhancement, the row's cover morphs into the sheet's hero
  cover through the View Transitions API (`view-transition-name: cover-{id}`);
  without support it is the plain enter. Dismissing restores the list's scroll
  position (already in the check).
- **Read again** (the book half of UX-N24): a read book's *History* offers *Read
  again*, which starts a `read_events` row with `reread_of` set (1.5). Runs get
  no second pass: a reread inside a run is a note on the placement (D-19).

The issue sheet lists **every run that places the issue, with its position and
its read state in that run** (0.8). Read runs show a green tick and a date,
unread runs a grey ring, and the run you came from is marked *this run*. Each
line can mark that placement read, so a reader can deliberately carry a read
across runs one at a time. Nothing marks them all.

Adds `books.summary`, `books.subjects` and `issues.story_arc` — fields the
enrichment APIs already return and the app currently discards. Issue credits
(`issue_credits`) and `issues.story_title` already exist from task 0.7, and the
story arc is in every Metron detail page `enrich_comics.py --details` cached, so
it costs no requests.

The issue sheet uses the shared layout — hero, story title, credits by role,
story arc, *Your record* (a table of placements: run · position · read state ·
date, each row with its own `aria-pressed` toggle, no *mark all*), and
collecting editions. The spine's grey `+N` hint and every issue row link to it.
The master list's collapsed row is a summary; its full record is this sheet, not
a separate page. DNF, when chosen in the status editor, is grey. Mockup:
`issuedetail`.

Credits on the sheet are selective; the table is not. All six roles stay in
`issue_credits`. The sheet shows **Writer, Penciller** (role `artist`) and
**Inker** (only when the issue has one) by default, and **Cover** only when the
cover artist differs from the penciller. Colorist and letterer sit under a
*More credits* disclosure. `run_credit_line` is unchanged (writer and artist
only). Check: an issue whose cover artist is its penciller renders no Cover
row; one with a different cover artist renders it; an issue with no inker
credit renders no Inker row; colorist and letterer are inside the disclosure.

**Dates on the issue sheet** (Oct 2026, spine v2; mockup `issuedetail`). The
phone spine row does not carry a release date (3.6b), so the sheet is where a
phone reader finds it. A *Dates* group lists **Cover date** (`issues.cover_date`,
`Mon YYYY`) and, when it differs, **Published**, the on-sale date. Both are grey
catalogue facts. The cover date exists today. **The publication date does not:**
it needs `issues.store_date` plus a `store_date_source` (`metron | hand`, the same
CHECK pair as `cover_date`), filled from Metron's `store_date` by
`enrich_comics.py` into `cover_dates.csv`, and it is a schema change. **Stop and
ask the owner before adding it.** Until it is approved, only the cover date row
renders. Links to reading sources, if they ever arrive, go on this sheet and
nowhere else (STYLE_GUIDE §12, *Considered, not adopted*).

**Check:** test that the back button dismisses the sheet and restores list
scroll position; that a direct visit to `/books/{id}` renders the full page;
that a book with no summary renders without a layout shift; and that the sheet
and the master list's inline editor write status through the same code path.
Test that an issue placed in three runs, read in one, lists three runs with one
read, and that marking a second from the sheet writes exactly one
`issue_progress` row. Opening *Why blocked?* from inside an issue sheet leaves
exactly one sheet in the DOM, and Back returns to the issue sheet. An issue
with a `cover_date` renders *Cover date* in `Mon YYYY`. An undated issue
renders no *Dates* group and no `—`.

### ☑ 3.5b The book sheet's own writes · M
*Split from 3.5 at TASK-079's plan gate (owner, 2026-11-16; PR #275).* The book
sheet (`/book/{id}`, D-157) shows your notes, what you own, where the book sits
in your plan and its shelves as text. This item makes each one editable there,
each one write with an Undo, through the routes that already exist:

- **Notes**: an editor in *Your record*, through TASK-074's
  `POST /api/progress/book/note` (a book with no status row is refused, as the
  route does today).
- **What you own** (5.17, D-121, D-132): the row menu's two toggles, *I own it on
  paper* and *I own the audiobook*, through `POST /api/books/owned`, as the
  Library's `⋯` does (TASK-093). The ebook stays Calibre's, never toggled.
- **Planned for** *Move* (the plan picker, 2.3) and **Shelves** *Edit*, from the
  mockup `bookdetail`; a sheet opened from the sheet replaces it (D-34).
- **The dashboards' book rows** (Now, On deck, the plan shelf, Top books) open the
  sheet, as the Library's and the status tabs' rows do since 3.5.

**Check:** test that saving a note from the sheet writes `book_status.notes`
once and its Undo puts the old note back; that each owned toggle writes or
deletes exactly one `owned_copies` row and its Undo reverses it; that opening
*Move* from the sheet leaves exactly one sheet in the DOM; and that a book row on
each books dashboard opens `/book/{id}` as a sheet.

### ☐ 3.5c The book sheet follows its own writes · S
*From TASK-119 (3.5b, part 2, PR #318).* Two things the sheet's writes leave
behind, and one link that doesn't reach it yet, each found at a plan gate or
in a UI walk:

- **The rows follow a status change without a reload.** After *Listening* is
  chosen on the sheet's status control, *Planned for*, its *Move* and *Listen
  next*'s *Queue to listen* stay on screen until a reload hides them (TASK-107's
  UI walk, 2026-11-19; TASK-119's, 2026-11-22). The rows should follow the
  status the control just wrote.
- **Where the book sits in Listen next** (from TASK-107, 5.14, PR #298; left
  out of TASK-119 at its plan gate): the *Listen next* line says *#2 in Listen
  next* for a queued book, with a *Remove* (`DELETE /api/listen-queue`) and its
  Undo, instead of offering *Queue to listen* again. `booksListenNext` has the
  order.
- **Now's *Next in* line opens the book's sheet** (from TASK-120, 3.5b part 3,
  PR #320; kept out of it as "stays"): it still links to the Library's search
  (`BooksNow.tsx`, "the Library row until 3.5's sheet"). `NextIn` carries the
  book's id, so it can link to `/book/{id}` as the hero's title now does.

*From TASK-080 (3.5, PR #334; ui-verifier):* in the route sheet at 1280px, Tab
from the last control stayed on it instead of wrapping to the first (nothing
outside the dialog took focus). The trap is `RouteSheet`'s `useSheetFocus`,
shared by the book and issue sheets; check it wraps both ways.

**Check:** (proposed; the owner agrees it by merging or edits it first) in the
browser (0.11), choosing *Listening* on a to-read book's sheet hides *Planned
for*, *Move* and *Queue to listen* without a reload, and its Undo brings them
back; a book second in Listen next shows *#2 in Listen next* on its sheet, and
*Remove* deletes its one `listen_queue` row, closing the gap, with an Undo that
puts it back at 2; axe passes; screenshots at 360px and 1280px.

### ☐ 3.5d The cover morphs into the sheet's hero · S
*From TASK-080 (3.5, part 3, PR #334; left out at its plan gate).* 3.5 named it
a progressive enhancement and neither sheet built it: a row's cover morphs into
the sheet's hero cover through the View Transitions API
(`view-transition-name: cover-{id}`), the book's from a Library or dashboard
row, the issue's from its spine row; without support, or under reduced motion,
the sheets enter as they do now. Next 16 offers it only through React's
experimental `<ViewTransition>` and `experimental.viewTransition` in
`next.config.ts` (`node_modules/next/dist/docs/01-app/02-guides/view-transitions.md`),
a flag that reaches every route, so it is built once for both sheets.

**Check:** (proposed; the owner agrees it by merging or edits it first) in the
browser (0.11), opening a book from the Library and an issue from its spine
runs one view transition whose old and new elements are the row's cover and the
sheet's hero (`view-transition-name: cover-{id}`); Back runs it in reverse; with
`prefers-reduced-motion: reduce`, or with no `document.startViewTransition`,
none runs and the sheet opens as before; the rest of the sheets' tests pass
unchanged.

### ☑ 3.4 Book ratings and top-books reorder · S
Rating, notes, and the top-books rank reorder. **Status and finish date moved to
1.5** (R1-03) — they are a daily-use flow and could not wait for Phase 3.

**Check:** test that setting `year_rank = 3` demotes whatever held rank 3.

### ☑ 3.4b Rank a book when you finish it, and every year's top ten · M
Owner intake, 2026-11-01 (owner: *a way to rank books for each year as I
finish them and then see my top 10 at the end of the year (and for past
years)*). D-101. Depends on 3.4 and 1.5; after 1.23, a listened book is ranked
like any read, with its glyph. 3.4 is pulled ahead of cutover by 1.25, and
this entry by the owner (D-139).

- **Every book of a year is ranked, not just ten** (D-101, amending D-3's cap).
  A year's ranks are contiguous from 1, like 1.10's queue (data model 2.16).
  The top ten is the first ten, read off the order, never stored apart.
- **A rank belongs to a read, not to a book.** A book read in 2024 and reread
  in 2026 can rank in both years, which one `book_status.year_rank` can't
  hold. Proposed: the rank moves to the read (`read_events.year_rank`, the
  year being the read's finish year), and `book_status.year_rank` is dropped,
  with a down file. **Stop and ask at plan time** (a column added, a column
  dropped, CLAUDE.md). 3.4's reorder writes the same column, so if 3.4 lands
  first this task moves its writes too.
- **Ranked at the finish.** Setting a book to *Read* (1.5) offers *Rank it in
  2026* beside the undo toast, and in 5.4's closing card once that exists. It
  opens a *This or that* placement against the year's ranked books: pick one
  of two, binary insertion, so a year of 34 books places a new one in at most
  6 picks. *Skip* leaves the read unranked, and the Top books screen lists
  it under *Not ranked yet* with the same control. The sorter is the one 9.4
  draws; whichever task is built first builds it as a shared component.
- **Every year, not only this one.** The Top books screen (mockup `top`) gains
  a year switcher over every year with a finished read. This year says *so
  far*. Each year shows its top ten, a divider, then every other book read
  that year: the rest of the ranks, then *Not ranked yet*. Nothing is
  collapsed, so the page is the year's whole list (D-122).
  The workbook's past ranks, kept in `seed/workbook_reads.csv` (product B4),
  load into the reads they belong to.
- **Books move** (2026-11-05 intake; owner: *can move books around*). Any
  book moves anywhere in its year with 1.10's reorder controls, across the
  divider too: a move past it changes what's in the top ten, the year's ranks
  stay contiguous, and it has an undo. Moving an unranked read in ranks it.
- **It replaces the Library's year chips** (2026-11-05 intake, D-122). When this
  lands, the Library's year chips and *No year* go, along with `listBooks`'s
  `year` filter. A read with no finish date keeps a home (R2-08): the year
  switcher ends with *No year*, listed and unranked. The Library's *Finished*
  sort stays.

**Check:** `npm test`: placing a new read into a year of six ranked
reads with scripted answers takes at most 3 picks and leaves ranks 1–7
contiguous, and its undo restores the six as they were; *Skip* writes no rank;
a book read in two years holds a rank in each; moving a book from rank 12 to
rank 3 leaves ranks contiguous and puts it in the top ten, and its undo restores
the order. In the browser (0.11), a past year lists its first ten, a divider,
then every other book read that year, with none collapsed; an unranked read
shows under *Not ranked yet*; a read with no date shows under *No year*; and the
Library renders no year chip. The up → down → up migration test passes.

### ☑ 3.4c A re-dated read leaves its old year's ranking · S
From TASK-077 (3.4b, PR #260), approved at its plan gate (owner, 2026-11-14).
Depends on 3.4b. A ranked read re-dated into another year, or to no date
(`redateBookRead`, a *Finished* correction through `saveBookStatus`, *All
reads*), carries its `year_rank` today: a gap in the year it left and a tie in
the year it joined, until the next rank write to each heals them
(`yearRanking` orders by rank, then the read's id; TASK-075). Instead, the
re-date takes the read out of its old year's ranking in the same transaction,
closing the gap (as `rankRead(…, null)` does), and lands unranked in its new
year, under *Not ranked yet*; its undo puts the date and the old year's ranks
back as they were. A re-date within the same year keeps the rank.

**Check:** `npm test`: re-dating the read ranked 3 of five in 2025 into 2024
leaves 2025 ranked 1–4 contiguous, the read unranked in 2024 and 2024's ranks
unchanged; re-dating it to no date does the same with no year; one undo of
either restores 2025's five ranks and the read's date; re-dating it to another
day of 2025 keeps it at 3.

### ☐ 3.6 Eras on the run detail · M
The era bands in `design/mockups.html` → "Run detail — eras" have no data behind
them: the workbook has no era column and `etl/extract.py` never mentions one.
Depends on the `eras` table from 0.3.

Add, remove, rename and reorder eras on a run; drag an issue boundary to move it
between eras. `era_progress` mirrors `block_progress` so the spine renders each
band's count and bar from a view rather than counting in the component. A run
with no eras renders a flat spine — that is the default and it is not an empty
state.

Eras are named, blocks are numbered: an era is a story, a block is a position.
Do not give eras a number field.

Spine navigation, once eras exist: each era header is a `<button
aria-expanded aria-controls>` with a chevron; finished eras of a run over 100
issues collapse to *38 / 38 · all read · Show*; a sticky `<nav class="erachips">`
of chips under the hero (*Phoenix ✓ · DoFP 4/22 · Brood 0/19*) jumps between
them; on a run of 300+ rows a `<nav class="minimap">` (sticky right edge on the
phone, in the desktop rail) shows era boundaries, green read stretches and grey
dashed read-elsewhere ticks. Mockups: `spine` (header, chips) and `krakoa` (minimap).

The sticky pieces join 1.8's stack (UX-N05, F1): the era chips sit at `top:
var(--bar-h)` and the minimap below them, never at `top:0` under the header. An
era header is a `--raise` band with a 52×5 `.emeter`, a mono count and a
chevron; it expands with `grid-template-rows: 0fr → 1fr` over `--dur-3` and the
chevron turns 90° over `--dur-2` (UX-N10). Spine rows have `--line` dividers and
no zebra striping; the green ticks are the rhythm (STYLE_GUIDE §5).

**Check:** test that reordering eras renumbers `ordinal` contiguously; that
deleting an era sets its placements' `run_issues.era_id` to null rather than
deleting them (an era is a stretch of one run's reading order, so it belongs on
the placement, not the issue);
that `era_progress` returns 4 of 22 for a seeded era with 22 issues and 4 read;
and that a run with zero eras renders every issue in document order with no
band. Screenshot the run detail at 360px with and without eras. On the phone,
scrolled 400px, the era chips are fully visible below `.bar`.

### ☐ 3.6b Spine rows — ordinal gutter and release dates · S
Oct 2026, spine v2. Depends on 0.8b (the row markup) and 3.6 (eras). The specs
are in STYLE_GUIDE §5.1 (row anatomy, the gutter, the truncation budget and the
date column), and the mockups are `spine` and `krakoa`.

**The ordinal gutter.** Each spine row leads with its placement's ordinal: a
24px column on a phone and 32px from the 900px step (`--ord-w`), 11/14 mono
`--muted`, tabular and right-aligned, before the `.chk`. The `data-next` row's
ordinal is `--brand-ink` 600. The number is the `ROW_NUMBER() OVER (ORDER BY
sequence)` over the run's live placements, which is what `run_read_segments`
uses and what the head pill `42 / 381 · #141` shows. Compute it in
`src/db/comics-queries.ts` and never store it. It is **not** the raw `sequence` that
0.8b's row prints in its trailing column today: that column becomes the cover
(4.3), and its number moves here (SG-D14).

- The gutter is `aria-hidden`. The ordinal joins the row's accessible name
  through a visually hidden prefix on the label: *42 of 381, Uncanny X-Men
  #141*. The `.chk` keeps *Mark Uncanny X-Men #141 read in this run*: the
  mark verb names the label, never the ordinal (M-10).
- Each row carries `id="p-[ordinal]"`, the target of 2.5's scrub release and
  1.10's links.
- Era headers carry no ordinal. Compact density (6.11) keeps the gutter.
- A run of 1,000 or more placements sets `data-ord-digits="4"`, which widens
  the phone gutter to 32px.

**The release date** (`issues.cover_date`, as `Mon YYYY`, grey, never a
progress signal; blank when undated):

| Width and density | Shown |
|---|---|
| Under 1024px, comfortable | Not on the row; in the issue sheet (3.5) only |
| 1024px and up, comfortable or compact | A right-aligned 56px column before the cover (`--rdate-w`), 11/14 mono `--muted`, one line |
| Any width, with the run's *Show release dates* on | An `.inote`-style caption (12/16 `--muted`, date in mono) after the note, or on its own line |

*Show release dates* is off by default and is meant for runs whose reading order
is not publication order. **Open question; stop and ask before building it.** It
is a per-user choice about one run, so it cannot be a column on `runs`
(`.claude/rules/schema.md`: never add a per-user boolean to a catalog table). The options are
a per-user per-run table, which 3.6c's *Hide read* could share (a schema change,
and it joins `src/db/export-tables.ts`), or no setting at all: show the caption
automatically when the run's cover dates are not monotonic in `sequence`, which
a view can derive.

**Check:** render test on a fixture run of five placements where the second is
soft-deleted. The gutter reads 1–4 contiguously, matches `run_read_segments`'
ordinals, and each row's `id` is `p-` plus that number. The head row's ordinal
has the `--brand-ink` class and no other row's does. Each row's accessible name
starts *N of 4,*, and no `.chk` name contains the ordinal. Era headers render no
`.ord`. At 1280px every row with a `cover_date` has an `.rdate` reading `Mon
YYYY`, and an undated one has an empty cell. At 390px no row renders `.rdate`.
Screenshot the spine at 360px with `Marvel Graphic Novel (1982) #5` and
`Astonishing X-Men (2004) Annual #1` as labels. Both truncate the series with
an ellipsis and keep `#5` and `#1`, no row is taller than 48px when it has one
line of text, and the page has no horizontal overflow. Record the label width
measured at 360px in the PR; STYLE_GUIDE §5.1 estimates 196px.

### ☐ 3.6c Hide read in this run · S
Oct 2026, spine v2. Depends on 0.8a (read state per placement, done), 3.6 (era
collapse) and 3.6b (the gutter). The spec is in STYLE_GUIDE §9 *Hide read*, and
the mockups are `spine`, `krakoa` and `states`.

A *Hide read* chip sits in the spine's sticky toolbar beside the era chips, never
in the thumb bar. It is a real `<button aria-pressed>`, and when on it is D4's
neutral inverse (`--ink` / `--page`), never a `--brand` fill.

- It hides rows whose **placement in this run** is read. A row whose issue is
  read only in another run stays visible, with its grey hint (data model 2.14).
- Finished eras still collapse. Inside a partly read era, each contiguous
  stretch of hidden rows becomes one stub row in its place: a 44px dashed
  `--faint-deco` row on `--surface`, reading *+3 read · Show*. It is a `<button
  aria-expanded>` named *3 read issues hidden, 39 to 41. Show*, and it reveals
  that stretch only (SG-D15). The stretches are `run_read_segments`' read
  segments clipped to the era, so the app does no counting of its own.
- The gutter keeps the real ordinals, so the gap shows what is hidden.
- A row ticked while the toggle is on stays visible until the undo toast closes
  or the page is left, then folds into its stub. Range marks (1.1) behave the
  same way.
- When no issue row is visible, the list is the empty slate: *All 381 read in
  this run*, *Hide read is on.*, and one primary action, *Show all 381*, which
  turns the toggle off. Collapsed era headers stay under it.
- The minimap and the telescope keep drawing the whole run.

**Persisted per run, per user. Open question; stop and ask before building
it.** The spine is server-rendered, so the first paint must already be
filtered, which rules out `localStorage` (it would flash every hidden row and
shift the page). The options:

- a per-user per-run preferences table, which 3.6b's *Show release dates*
  could share. It is a schema change, it goes into `src/db/export-tables.ts`'
  `USER_TABLES`, and it is never a column on `runs`.
- a cookie listing the run ids with the toggle on: no schema change, but it is
  per device, not per user, and it has a size ceiling.

**Check:** fixture run with an era of 22 placements: ordinals 1–3 and 7 read
here, ordinal 5 read only in another run. With the toggle on, the era renders
two stubs (*+3 read* before ordinal 4, *+1 read* between 6 and 8), row 5
with its `read in …` hint, and rows 4, 6 and 8 onward. The gutter reads 4, 5, 6,
8. Activating the first stub reveals 1–3 and leaves the second stub closed. The
toggle's `aria-pressed` is `true`. Reloading the page keeps the toggle on for
that run and off for a second run that never had it turned on. Ticking row 4
leaves it visible until the toast closes, then it joins the first stub, which
reads *+4 read*. A fully read run with the toggle on renders the slate with
exactly one primary button, and pressing it sets `aria-pressed="false"` and
renders every row. No element in the toolbar has a `--brand` background.

### ☐ 3.7 Archive and restore · S
product § Editing principles, principle 3, *archive, don't delete*; Review N UX-N15. Depends on 0.4
(soft delete) and 3.2. 0.3 and 0.4 give runs, placements and books a
`deleted_at` and filter it everywhere; no task gave the user the control. This
one does, on the run list and the book master list.

- **Archive** sits in each row's and each detail page's `⋯` menu. It is grey, not
  red: nothing is deleted, and `--danger` stays for *Remove* and *Drop*. It
  raises the undo toast (1.2).
- A **Show archived (N)** switch at the foot of `/comics/runs` and `/books/list`
  shows archived rows at reduced opacity, each with **Restore**.
- Restoring clears `deleted_at`; reading history was never touched, so it comes
  back as it was.
- *From 1.19 (TASK-038, PR #179):* the comics *Add* nav
  item holds the run last added to in `ShellFrame` state (D-107), and the
  server drops an archived run only on a full load. Archiving the run *Add*
  points at should also tell the shell (or refresh it), so *Add* doesn't lead
  to an archived run's *Add issues* until the next reload.

**Check:** test that archiving a run with read placements hides it from the run
list, the dashboards and the status tabs; that restoring it brings it back with
every `issue_progress` row intact; that Undo on the toast restores it the same
way; and that no archive or restore control renders
`--danger`. Both lists show the switch with the right count.

### ☐ 3.8 Blocks: assign, order, name · M
Coverage check, 2026-10-08; product C4 and Part 3 (*edit everything*). The
workbook placed every run in a block, and extract loaded `blocks(track_id,
number, name?)`, `runs.block_id` and `runs.sequence` from it. 3.2 creates runs
and assigns tracks, but no task moves a run between blocks, orders it within
one, or names a block (`name` is nullable precisely so blocks "get named
later"). After cutover the workbook cannot do it either. Depends on 2.9 (the
block bands it edits), 3.1 (the inline-field pattern) and 1.2 (undo).

- **On `/comics/runs`**, each block band's `⋯` menu offers **Rename** (3.1's
  inline field; empty clears the name back to *Block N*) and **Add block
  after**. Each run row's `⋯` menu offers **Move to block…** (a sheet listing
  the track's blocks and *No block*) and **Move up · Move down** within its
  block, the same keyboard route as 1.10's queue. Drag is a `(pointer:fine)`
  extra, never the only route.
- **What is written:** `runs.block_id`, and `runs.sequence` contiguous from 1
  within the block; `blocks.number` contiguous from 1 within the track, so
  `(track_id, number)` stays unique. A moved run joins the end of its new
  block. Every write raises 1.2's undo toast.
- Removing a block is not in this task: `blocks` has no `deleted_at`, and
  adding one is a schema change (ask first).
- Phase 3, so standing rule 5's adversarial review applies.

**Check:** moving a run to another block sets its `block_id`, appends it at the
end of that block, leaves both blocks' sequences contiguous from 1, and changes
`block_position` for that run to match. *Move up* swaps two sequences and
nothing else. Renaming a block shows the name on the run-list band and on the
telescope's block rail; clearing it shows *Block N* again. *Add block after*
block 2 renumbers the later blocks with `(track_id, number)` still unique.
Undo restores the previous block and sequence. No derived count is written.

### ☐ 3.9 Volume map editor · S
Coverage check, 2026-10-08 (the owner chose an editor over cutting the
table). Depends on 1.12 (which fills `volume_rules`), 1.3 and 1.3c (the parser
and review table it feeds) and 2.0 (Settings). The volume map is the approved
answer to "which volume does a bare `Captain America #1` mean in this run",
and after cutover it can no longer be edited as a CSV.

- **`/settings/volumes`**, linked from Settings' volume-map line (2.0, whose
  counts are computed, D-7): the rules grouped by series, each showing its run
  (or *any run*), its issue range (or *any issue*) and its year. **Add**,
  **Edit** and **Remove**. Remove deletes the row and raises the undo toast:
  `volume_rules` is configuration with no reading history and no
  `deleted_at`; adding one is a schema change (ask first).
- **A rule that overlaps** another for the same series and scope is refused,
  `aria-disabled` with the reason shown (*Overlaps X-Men · any run · #1–200*).
  1.12 writes *Always use* rules by select-then-insert with no unique key
  (case-sensitive on `series`), so a stale tab could write a duplicate: the
  editor dedupes, or a unique expression index is added here.
- **The parser reads it.** 1.12 already applies the rules in the parser (the
  run's own rule before an any-run rule, only inside the rule's issue range,
  annual rules under `<Title> Annual`), so a covered label is not flagged. This
  entry is left with the review row pre-selecting that year and saying *from
  the volume map*, and the user changing it; nothing is written without 1.3c's
  accept. With no matching rule, the row is flagged for a pick as before.
- **Nothing is relabelled.** Rules apply to labels entered after the edit;
  existing `issues` rows change only through an accepted label review
  (`.claude/rules/schema.md`).
- The mockup gains the screen (standing rule 6).

*From 6.23 (2026-11-24, D-177):* frame F8 in `design/MR-F-Unbuilt-1.dc.html`
draws the volume map editor, under Settings.
**Check:** `Captain America #1` typed into a run with a run-scoped rule to 2018
pre-selects `Captain America (2018) #1` marked *from the volume map*; the same
label in another run, with only an any-run rule to 1998, pre-selects 1998; with
no rule it is flagged for a pick as before. A rule overlapping an existing one
for the same series and scope is refused with its reason shown. Editing a rule
changes no existing `issues` row. The Settings line's counts equal the table's.

### ☐ 3.10 Add from a series' issue list · M
Backlog intake, 2026-10-20 (owner: *when creating or changing a run, add many
issues from one series at once: show every issue, then check them*). Today
*Search* in Add issues asks Metron one number at a time, ten a search at most
(D-60), and a longer stretch is *Type it*'s range (`#1-60`). This adds a third
way in: browse a series. Depends on 1.3b, 1.3c and 3.2.

- **Pick a series, then a volume.** The search box takes a series name. The
  results are series (name, volume year, publisher, issue count): your own
  catalog's first (*in 3 runs*), then Metron's `series/?name=`. Every publisher
  Metron carries is offered (DC, Image, Skybound), not only Marvel.
- **See the whole volume and check what you want.** One list in issue-number
  order, from your catalog and Metron's `series/{id}/issue_list`. That is pages
  of 100, so a 300-issue volume is three requests, cached in `metron_cache`
  (D-53) and paced by its 20 a minute. Each row has the number, the cover date,
  the story title when known, and its state: *in this run* (checked and
  locked), *in 2 other runs*, or new. **Select a range:** tap the first, then
  *Through here* on the last, or shift-click with a fine pointer. *Select all*
  and *None* sit above the list.
- **This amends D-60's rejection** of walking an issue list. That was the wrong
  tool for a typed number range, and it is the right one for browsing one
  volume. Record the amendment in the decisions log at the plan gate.
- **Then the existing path.** *Review N issues* hands the checked issues to
  1.3c's review table and insert, at the add flow's insertion point. Labels
  are in the bulk-entry grammar and carry their Metron ids. The label rule is
  unchanged: nothing is written without the accept. 3.11 arranges them.
- Loading, rate-limited and error states are 1.3b's, and *Type it instead*
  stays the escape.

**Check:** with a recorded Metron fixture for a 120-issue volume:
- opening it makes two `issue_list` requests, and opening it again makes none;
- issues already in the run render checked and locked;
- selecting #10 through #24 checks fifteen rows, and *Review 15 issues* makes
  fifteen review rows and writes nothing until accepted;
- accepting inserts fifteen placements in order, with one undo;
- a non-Marvel volume (Image's *Invincible (2003)*, in the fixture) goes the
  same way and its labels parse;
- no page render calls Metron.

### ☐ 3.11 Arrange issues in the reading order · M
Backlog intake, 2026-10-20 (owner: *when adding issues, drag them into order,
not all landing in one place*). Today every staged issue lands at the add
flow's one insertion point, in staged order. Real reading orders interleave,
with tie-ins between main-series issues. No task reorders existing
placements either. Depends on 1.3c and 3.10.

- **The review shows the issues in place.** Before the insert, 1.3c's review
  gains an *Arrange* step: the run's spine around the insertion point, with the
  staged rows, marked *new*, among the existing ones.
- **Moving a row.** With a fine pointer, drag by a named handle (`button.drag`,
  as in 1.10's queue). On every device, the row's `⋯` menu offers *Move up ·
  Move down · Place after…* (a picker over the run's placements by label), and
  the keyboard takes Space, arrows, Space (1.10's pattern). A staged row can go
  anywhere in the run. An existing placement can move too, which makes this the
  run's reorder (product § Editing principles).
- **One write.** *Insert* writes every new placement at its own sequence, and
  every moved one at its new sequence, in one transaction. Sequences stay
  contiguous (the deferred unique, R0-15), and one undo puts every sequence
  back. Read state is untouched, because it keys on the placement, not the
  position (data model 2.14). Proposed, to confirm at plan time: a row moved
  across an era boundary takes the era it lands in, and the row says so before
  the write.
- Outside an add, the run's `⋯` menu offers *Reorder issues*, the same step
  with nothing staged.

**Check:**
- Staging three issues and placing them after #3, #7 and #12 inserts each
  there, in one transaction, with contiguous sequences.
- Undo restores the prior order and removes the three.
- Moving an existing read placement keeps its `issue_progress` row and its read
  state.
- The keyboard sequence moves a row one place; the drag handle and the menu
  reach the same result.
- Screenshots at 360px and 1280px.

### ☐ 3.12 Issue previews in Add issues · S
Backlog intake, 2026-10-20 (owner: *when searching for an issue to add, hover
shows its summary, writer and so on*). A search result shows a label and a
date. What the issue is about takes Metron's detail page. Depends on 1.3b.

- **Expand, not only hover.** Each result has a *Details* disclosure
  (`aria-expanded`). It opens on a tap. With a fine pointer it also opens on a
  300ms hover. Hover is never the only route (UX floor). Expanded, it shows the
  cover, story title, writer and artist (the roles 3.5 shows), Metron's summary
  and the series' publisher.
- **One request, on demand.** Expanding asks Metron's `issue/{id}` once,
  through 1.3b's client and `metron_cache`. Expanding the same issue again
  makes no request. A hover that ends before the answer arrives leaves the
  cache filled and shows nothing stale. The rate-limited and error states are
  1.3b's, inside the disclosure.
- Expanding writes nothing to the catalog. The issue's details arrive with it
  on add, as 1.3b's insert does today, and its summary through 4.1's
  `issues.summary` once that column exists.

**Check:** with a mocked client:
- expanding a result makes one detail request and shows the story title,
  credits and summary;
- expanding it again makes none;
- with touch emulated, the disclosure opens on a tap;
- a mocked 429 renders the rate-limited line inside the disclosure;
- expanding writes no row.

---

## Phase 4 — Enrichment

**Goal:** Metron, Open Library and Hardcover backfill, and real covers. A prerequisite for Phase 7. **Milestones:** M16.

### ☐ 4.1 Metron backfill · M
`etl/enrich_comics.py`. Resolve `issues.label` to a Metron issue, store
`metron_id`, `cover_url`, `cover_date`. Respect 20 req/min and 5,000/day, honor
`Retry-After` on 429, cache to SQLite, resumable. **Never overwrite a
hand-entered value.**

**Mostly done in 0.6 and 0.7:** the script backfills `metron_id`, `cover_date`
and `cover_url`, proposes label corrections, and with `--details` fills story
titles and credits — all into sidecar CSVs that extract folds into the load.
What remains is the after-cutover shape: once the database is the source of
truth there is no re-extract, so enrichment must write to `issues` and
`issue_credits` directly for issues added in the app, with the same rule that a
`hand` value is never replaced.

**Label renames after cutover** (R2 out-of-horizon, S-L3). An accepted label
review changes `issues.id`, which is the label's slug (D-15). With no re-extract,
this task's write path renames in one transaction: `issues.id` and `label`, then
every row that references the old id (`run_issues.issue_id`, `issue_credits`,
and anything added since). Progress keys on the placement from 0.8a, so it does
not move. A rename whose new slug already exists is refused, never suffixed.

**An issue's summary** (2026-10-20 intake: *more context for the important
issues in a run*). Metron's issue detail carries a `desc`, already in every
detail page `--details` cached, so it costs no requests. Store it as
`issues.summary` with `summary_source` (`metron | hand`, the same CHECK pair as
`cover_date`), shown on 3.5's issue sheet and in 3.12's preview, and never
replacing a `hand` one. This is a schema change: **stop and ask** before adding
it. It is the factual half of an issue's context. Why the issue sits in *this*
run is the placement's note, which 7.8 drafts.

**Check:** dry run against 50 issues reports match rate and writes nothing.
Then a real run of 200 with the cache warm.

### ☑ 4.2 Open Library and Hardcover backfill · M
*Pulled ahead of 1.26 by the owner (D-139):* built before the switch, so a book
added in the app after it is backfilled from the first day. The after-cutover
shape below is still the shape; it runs against production from 1.26 on.

Page counts, covers, ISBNs from Open Library; series position from Hardcover.

**The Open Library pass for the workbook's books moved to 1.14** (D-44)
and runs before cutover into `book_details.csv`. What remains is
the after-cutover shape, like 4.1's: once the database is the source of truth
there is no re-extract, so a book added in the app without Open Library data
(by hand, or before an outage cleared) is backfilled straight into `books`, with
the same rule that a `hand` value is never replaced. Hardcover's series position
and the art tone below stay here. ISBNs need a column `books` doesn't have:
stop and ask before adding one.

*From TASK-022 (1.14, PR #130):* 1.14's real run
matched 549 of 1,354 books and left 314 **ambiguous**: Open Library often holds
duplicate works with the identical title and author (*Peace Talks*, *Jade War*,
each Harry Potter), and the 1.14 Check matches nothing when two do. Whether to
pick one (the work with the most editions, say) is an owner decision this item
should ask before reusing the rule; the candidates are in the run's report
(`npm run enrich:books -- --offline`).

*Amended 2026-10-28 (D-94):* Hardcover replaces Open Library here too. The
backfill fills a book with no `hardcover_id` from Hardcover, by ISBN where
one is known, with 1.14b's matching, and Open Library is gone (6.19).
Hardcover's series and position fill nothing over Calibre's (D-87). The
*ambiguous* question above came from Open Library's duplicate works, which
Hardcover's one record per book should mostly remove; the plan rechecks it
against 1.14b's run.

**Calibre after cutover** is 4.4 (D-83, amending this paragraph's D-73 path):
an in-app sync from an uploaded `metadata.db`, through a review. This task's
backfill never fills a book from Calibre.

**Book covers get an art tone too** (D-40, FP-D6), for the books Now hero
(2.2) and *Between books*: the same extraction and clamp as 4.3, run at ingest
on the Open Library cover. Storing it (for example `books.art_d` / `art_l`) is a
schema change, deferred by the owner on 2026-10-05: **stop and ask** before
adding the columns, with 4.3's answer in hand so books and comics match.

**Check:** dry run over 100 books; report match rate and conflicts against
existing `series_position`. Once the columns are approved: every book with a
cover has both tone strings or neither, and 4.3's clamp tests cover the
shared extractor.

### ☐ 4.2b A title-only search after a miss, and authors without *Jr.* · S
Owner, 2026-11-30, at 1.31's walk of the Owner checklist (TASK-115),
answering 4.2's question (TASK-084, PR #255): D-194, amending D-99. 4.2's dry
run over 100 development books matched 85, and some of the misses are real
books: the title-and-author search for *A Game of Thrones* returns four box
sets and no novel, and *Walter M. Miller Jr.* doesn't key as *Walter M.
Miller*. The rule is shared (`etl/enrich_books.py` and `src/lib/book-match.ts`,
the backfill), so both change together: a book that the ISBN lookup and the
title-and-author search leave unmatched gets one title-only search, whose
results must still match the title and one of the book's authors; and an
author's generational suffix (*Jr.*, *Sr.*, *II*, *III*) is dropped on both
sides when comparing. A `compilation` still never matches, and two matches
are still `hardcover_review.csv` rows. `.claude/rules/schema.md` (the
`book_details.csv` bullet and the backfill bullet, which say "one
title-and-author search") changes with it. After it merges the owner re-runs
`npm run enrich:books` (the extra searches are its only new requests) and
`npm run extract`, and commits the sidecars, before 1.26's final load if it
lands first.

**Check:** (proposed; the owner agrees it by merging or edits it first) the
shared rule's vitest and Python tests both show a book by *Walter M. Miller
Jr.* matching a Hardcover book by *Walter M. Miller*, and the reverse; a book
whose ISBN finds nothing and whose title-and-author search returns only
`compilation` results makes one title-only search and matches the novel it
returns, while one whose title-only results have no author in common stays
unmatched; and the backfill's dry run over the same 100 development books
matches more than 85.

### ☑ 4.3 Covers in the UI · S
Lazy-loaded, aspect-locked, graceful when null. Do not let a missing cover
shift layout.

Rows created freeform and not yet enriched render `data-enrich="pending"`: a
dashed cover outline and a *metadata pending* line, on the spine, the master
list and book detail.

*From 1.4c (TASK-008, PR #77):* that much is built.
`src/components/Cover.tsx` draws `data-enrich="pending"` and its line on the
spine (an issue with no `metron_id`), the master list (a book with no
`open_library_id` or `hardcover_id`, which is every workbook book until 1.14),
and the Add books and Add issues search results. A spine row only gets a
cover box when it is pending, and a master-list row with no cover draws none.
This task makes every row's box the same: real covers, the neutral
placeholder, and the 28×42 size.

*Amended 2026-10-28 (D-94):* a book's cover is Hardcover's image URL (1.14b,
1.4f), hotlinked, which answers 1.14's *hotlink or cache*. This task measures
it (the master list's Lighthouse run); if the covers load poorly, they move to
R2, where the backups already live, under a later decision.

*From TASK-040 (1.4f, PR #174):* a library book's Open Library cover URL
can redirect to archive.org and fail to load: one did on `/books/add` in the
2026-10-31 walk (`archive.org/download/l_covers_0010/…`), and drew no cover.
Hardcover's covers loaded. Count such books when this task measures covers.

1.8d's `/books/list` loading screen draws run rows (a title and a sub-line), not a book row's cover and status controls. When the master list's rows get their covers here, draw that geometry in the screen's skeleton so it holds the layout (from TASK-027).

**A missing cover is neutral** (UX-X05, M-01, L-01). The placeholder is `--sunk`
with mono initials in `--muted` and a faint ring (dark: white at 10%); the
mockup's `.k1`–`.k8` gradient covers, including the red `.k2`, go. A row carries
its track or genre hue once — the `.edge` stripe or the tag, not both.

**Spine rows get real covers** (Oct 2026, spine v2; STYLE_GUIDE §9 *Cover in a
row*; mockups `spine`, `krakoa` and `states` → *Covers in a row*). The source is
`issues.cover_url`, which already exists. Metron's issue-list `image` goes to
`etl/data/issue_details.csv` through `enrich_comics.py` and is loaded by extract;
it is never hand-entered, and nothing new is stored.

- The box is fixed at 28×42, and 20×30 in compact (`--cv-row-w` /
  `--cv-row-h`, SG-D13). That keeps the 48px row: `.cv.s` at 36×54 made spine
  rows 54px tall. It has radius `--r-cell` and a 1px inset `--rule` ring.
- The `<img>` has `loading="lazy"`, `decoding="async"`, explicit `width` and
  `height`, and `alt=""`, because the label beside it carries the name.
- A cover never glows and is never tinted: covers are data, shown as they are.
- States: loading is a `--sunk` skeleton of the same box. No `cover_url` gives
  the neutral text placeholder (the issue number, `141`, `GN5`: SG-D14 moved
  the ordinal to the gutter). A freeform row gets `data-enrich="pending"`.
  Under `prefers-reduced-data: reduce`, or with **Settings → Appearance → Show
  covers** off (default on, beside 6.11's density toggle), it is always the
  placeholder and no image is requested.
- The next-issue strip (1.6) uses the same rules.

*From TASK-045 (2.0, PR #193):* 2.0 ships Settings without
*Show covers* (owner, 2026-11-04): the mockup draws the switch, but nothing
reads it until covers are in the UI, and `docs/03-data-model.md` § 4.1 leaves
where it is kept (`reading_settings.show_covers`, which exists, or a device
setting) to this task. This task adds the switch to Settings → Appearance
with whatever stores it.

**Open questions; stop and ask:**

- **Hotlink or cache.** `cover_url` points at Metron's image host. An `<img>`
  is not an API call, but a page render would then depend on a third party's
  image server. The options are hotlinking, or `next/image` with a
  `remotePatterns` entry so Vercel caches small resized copies. The second
  needs a config change and has a cost. Read
  `node_modules/next/dist/docs/` for the version-16 image API first.
- **Where *Show covers* is stored.** A `reading_settings` column is a schema
  change; a cookie is per device. Turning covers off to save data is arguably a
  per-device choice.

Glass is unchanged. Covers scrolling under the header are the worst case D12
was already sized for (STYLE_GUIDE §8).

**Covers lead the feel pass** (D-40, P1; STYLE_GUIDE §4.2, §7). Outside the
spine row (which stays 28×42, SG-D13), a cover is 2:3 at the `--cover-*` widths
— hero 112 (150 from 768px), shelf 112, dashboard row 36, stack 30 — with
`--r-cover` 4 and `--sh-cover`, whose 1px edge stops a dark cover merging into
a dark card. The same lazy, aspect-locked, neutral-placeholder rules apply. The
run detail leads with the run's key art on a full-bleed `--art` band, above the
telescope and the spine (Feel Review §6); the comics hero (2.4) and completion
(2.12) use the same art.

**Cover art tone, `--art`** (FP-D6; the checklist's step 4). Deferred by the
owner on 2026-10-05: it is a schema change, so **stop and ask before adding the
columns**, with the open questions below.

- **At ingest, never at render** (no page render calls out, `.claude/rules/ui.md`). In
  `enrich_comics.py`, after the cover URL is known: downsample the cover to
  about 32 × 48, average in OKLab while skipping near-black (L < .12) and
  near-white (L > .95) pixels, and convert to oklch. A cover with nothing left
  after the skip gives no tone.
- **Clamp to two strings**, exactly: dark `oklch(min(L,.30) min(C,.06) h)` and
  light `oklch(max(L,.92) min(C,.035) h)`. The bounds are why every text token
  keeps 4.5:1 on it; `test:tokens` already proves that at every 30° of hue.
- **Stored with the cover**, both or neither (for example `art_d`, `art_l`
  beside `issues.cover_url`, paired like `cover_date`/`cover_date_source`, and
  carried through `issue_details.csv` so a re-extract keeps them). Rendered
  inline as `--art-d` / `--art-l` on a `[data-art]` element; `globals.css`
  already resolves `--art` from them per theme and falls back to `--surface`
  when either is missing.
- **A one-off backfill** for covers already stored (an `enrich_comics.py` mode,
  `--dry-run` first, cached like every other Metron fetch).
- **It carries no state** and can be switched off: **Settings → Appearance →
  Ambient colour** sets `data-ambient="off"` on the root (`globals.css` already
  honours it), stored wherever *Show covers* is.

Open questions for that conversation: which cover is a run's **key art** (the
first placement's? the head's? a chosen one?), and so where a run's tone lives;
and whether the setting is per device (a cookie, like *Show covers* may be) or
per user.

**Done when** (once approved) every run with a cover has both strings, and unit
tests over the clamp pass: a saturated dark cover clamps to L .30 and C .06; a
pale one to L .92 and C .035; a greyscale cover keeps C 0 and some hue; an
all-black or all-white cover, and a missing cover, give no tone and render
`--surface`.

**Check:** Lighthouse CLS under 0.1 on the books page. No cover placeholder
renders a gradient or an identity hue, and no row renders both an `.edge` and a
`.tag .sq`. On the spine, a row whose issue has a `cover_url` renders one
`<img loading="lazy" alt="">` inside a 28×42 box, and a row without one renders
the issue number in the same box. Swapping one for the other changes no row's
height (CLS under 0.1 on a 381-row spine). With `prefers-reduced-data: reduce`
emulated, or *Show covers* off, the spine makes zero image requests. No cover
element carries a `box-shadow` that resolves to `--halo`.

### ☑ 4.3b Covers load small, behind their placeholder · S
Owner intake, 2026-11-24 (*covers take a second to come in (at least add the
loading text image)*). `CoverImage` hotlinks the full-size Hardcover image into
a 40×60 box and drops the placeholder the moment it starts, so the box is
blank until the bytes arrive.

- **The placeholder stays until the image has loaded** (`onLoad`); then the
  image takes its place in the same box, so nothing moves. An image that fails
  stays the placeholder, and with *Show covers* off or data reduced none is
  requested, as now (4.3).
- **A small image.** Each box asks for an image at most twice its CSS width.
  The plan names how: a resize the source's CDN offers, else Next's image
  optimizer (and what it costs on Vercel's plan), else a stored thumbnail.
  The cover URL in the database is unchanged.
- A fade, if any, uses the motion tokens, and none under reduced motion.

**Check:** (proposed; the owner agrees it by merging or edits it first) in the
browser (0.11), with cover responses held back: a Library row's cover box shows
the placeholder, and its bounding box is the same before and after the image
is released; once released, the image shows. The image requested for a 40-px
box is at most 80 px wide. A cover that fails leaves the placeholder. The
Library stays within its budget in `scripts/perf/budget.json`.

### ☑ 4.4 Sync with Calibre, both ways: one command, by hand or weekly · M
Backlog intake, 2026-10-26 (owner: *Calibre link/import, recurring*). D-83.
Depends on 1.18 and 1.21, and only on cutover otherwise, so it can be pulled
ahead of 4.1–4.3. Extract stops at cutover and nothing local may write the
live database (`LEDGER_LIVE`, D-18), so 1.18's re-runnable command ends there.
This puts the same sync in the app.

- **Choose the file.** A *Sync from Calibre* screen (where it lives, under
  2.0's Settings or the books menu, is the plan's) takes `metadata.db` from the
  Calibre library folder. A Vercel function accepts at most 4.5 MB in a
  request and a library's `metadata.db` can be larger, so the proposal is that
  the browser reads the file (sql.js, WebAssembly) and sends only the fields
  1.18 reads: title, author, word count, series and index, ISBN, tags,
  comments, the read flag and date. The plan checks the limit, and whether a
  server-side read (`node:sqlite`) through Blob storage is simpler.
- **Matching is 1.18's**, in a TypeScript twin of `etl/calibre.py`'s, tested
  against the same fixtures, as `src/lib/issue-slug.ts` twins extract's ids
  (D-59, D-61).
- **A review, then writes.** One screen lists what the sync would do, each
  row accept or reject, and nothing is written until *Apply*: new books (to
  be created at Unlisted), word counts to fill (only where none is stored, never
  over a hand value), series and ISBN disagreements with Open Library, and new
  reads (D-73). A decided row is remembered, so the next sync doesn't ask
  again. Where that memory lives is the plan's to propose; a new table means
  stop and ask, and joins `src/db/export-tables.ts` (hard rule 7).
  *Amended 2026-10-27 (D-87):* Calibre is the source of truth for a book's
  data and reads, so the review is a preview of replacements, not a gate on
  each: a Calibre word count or series replaces the stored one, a book added
  in the app from Open Library (1.4c) takes Calibre's data once it is in
  Calibre, reads load as Calibre has them, and each replacement and Open
  Library disagreement is listed before *Apply*. A near spelling still waits
  for a merge or separate decision.
  *Amended 2026-10-28 (D-94):* read *Open Library* in this item as
  Hardcover: the ISBN and series disagreements are Hardcover's, and a book
  added in the app comes from Hardcover (1.4f).
  *Amended 2026-10-27 (D-90):* the sync also carries what 1.18b and 1.18c
  read (the superseries as a universe and its position, the subseries, page
  counts, genres) and matches on `books.calibre_id` before title and author.
  A book with no `calibre_id` is listed under a *Not in Calibre* filter,
  derived from the missing id, so the owner can add it to Calibre.
- The file is read and discarded: nothing stores `metadata.db`, and nothing
  writes to Calibre. Fetching it from Google Drive instead of an upload is
  *Later* § L-4.

*Rewritten 2026-11-08 (D-133), and pulled ahead of 1.26.* The owner wants
the sync two-way and automatic but light, so it is no longer an upload in the
app with a review before *Apply*. Where the text above disagrees, this wins;
the old Check is replaced.

- **One command, both ways.** `npm run calibre:sync` on the owner's PC reads a
  temp copy of `metadata.db` (`etl/calibre.py`'s reading, reused), sends what
  changed since the last sync to the app through a route inside the passcode
  gate (signed in with the passcode like a browser; `/api/health` stays the
  one open route), then takes back what the Ledger holds for each Calibre book
  and writes what differs into Calibre with `calibredb`. While the Calibre
  window is open it writes through Calibre's content server on localhost (an
  Owner checklist item turns it on), otherwise to the library folder. Any new
  key or setting goes in `.env.example` and `docs/SERVICES.md` in the same PR.
- **When.** A desktop shortcut runs it on demand, and a script registers a
  weekly Windows Task Scheduler run, which the owner runs once. Nothing else
  runs in the background.
- **Calibre → Ledger** (Calibre wins, D-87): new books at Unlisted (D-83); the
  title, author, series and index, subseries, universe, genres, tags, word
  count, ISBN and Calibre id of the books it has, matched on `calibre_id`
  first, then title and author (1.18's rules, twinned in TypeScript where the
  app applies them). A new book's page count follows D-130 (1.14c), from
  Hardcover through the app's client. A near spelling waits on the *Calibre*
  page for a merge or separate decision; where that decision is kept is the
  plan's. A book gone from Calibre stays a book, and is listed.
- **Ledger → Calibre:** `#read` (the book has a read), `#date_read` (the latest
  read's finish; how an `approximate` or `none` finish is written is the
  plan's), the Ledger's status in a new `#ledger_status` column, and 5.17's
  owned formats in a new `#owned` column. Not the start date. The owner
  creates the two columns; a missing one is named and skipped.
- **Reads, from the books cutover on: the Ledger wins.** A Calibre change to
  `#read` or `#date_read` since the last sync is overwritten with the Ledger's
  and listed. A book new to the Ledger takes Calibre's read as its first read,
  as 1.18 loads one. Before 1.26 extract still loads Calibre's reads (D-87),
  and the plan says what the write-back may touch until then.
- **The log.** Each run is kept by the app and listed on a *Calibre* page
  under Settings: when it ran, what came in, what went out, what waits. The
  books dashboard shows a plain line (*Calibre last synced 9 days ago*) once
  the last run is more than 7 days old; nothing red (hard rule 6).
- A new table (the log, a remembered decision) means stop and ask at plan
  time, and joins `src/db/export-tables.ts` (hard rule 7).
- **Never the owner's real library in a test.** Tests use a fixture library
  copied to a temp folder, and the test database.
- The same PR rewrites `.claude/rules/schema.md`'s *Calibre is the source of
  truth for a book's data and its reads* (which says nothing writes to
  Calibre) and data model 2.19 to match, and adds the command to
  `docs/COMMANDS.md`.

**Check:** with a
fixture library in a temp folder and the test database: four books, one
matching a Ledger book with a changed title and word count, one the Ledger
lacks and marked read, one whose `#date_read` was changed in Calibre after the
Ledger logged a different read, and one the Ledger has read and owns on paper.
One run creates one Unlisted book with one `read_events` row; renames the
matched book and replaces its `stated` word count; overwrites the changed
`#date_read` with the Ledger's and lists it; writes `#read`, `#date_read`,
`#ledger_status` and `#owned` for the book read in the Ledger; and is one log
entry listing each change. A second run changes nothing on either side and
logs that nothing changed. A missing `#owned` column is named and skipped. In
the browser (0.11), the *Calibre* page lists the run, and the dashboard's line
shows when the last run is 8 days old and not when it is 6.

### ☑ 4.4b A year-only Calibre date isn't rewritten every sync · S
*From TASK-082 and TASK-083 (4.4, PR #267, PR #270; the schema review), carried
until now only in TASK-061's Context. Owner, 2026-11-23. The Check is a
proposal: agreed when merged, or edit it first.*
When the owner's date-read column shows a year alone (a display format with
no `M`), `etl/calibre.py`'s `read_date` sends the year, and the route's
`calibreRead` (`src/db/calibre-sync.ts`) makes it July 1st, `approximate`
(data model 2.17). The write-back compares days (`out("#date_read", …)`), so
a Ledger finish on any other day of that year differs. The command writes it
into Calibre at noon Eastern, the next run reads the column back as the year,
and the sync writes it again: every run lists the book under *Went out to
Calibre* and calls `calibredb` for it. This doesn't matter while
`CALIBRE_SYNC_READS` is off, which holds the reads back. The owner turns it on
at the books cutover (1.26), so this lands before the switch.

- **Compare at the precision Calibre's value has.** When Calibre's date came
  as a year alone, the write-back compares years: a Ledger finish in that year
  is the same and nothing goes out; one in another year, or no finish, goes out
  as it does today, the Ledger's day. A column that shows the day compares days,
  as now. A column that shows the month and year already carries the stored day
  (`read_date` keeps it, `approximate`), so it compares days too.
- **A new book is unchanged.** A book new to the Ledger still takes a year-only
  read as July 1st, `approximate`, as extract loads one (data model 2.17).
- **Not chosen:** the command sending a year-only column's stored day. That
  fixes the comparison too, but a new book would then take an arbitrary stored
  day as its finish, where extract and data model 2.17 give July 1st.

**Check:** (proposed; the owner agrees it by merging or edits it first) `npm
test` on the test database, with no column skipped: a Calibre record whose
date read is the year `2024` and a Ledger book finished 2024-03-14 (`exact`)
returns no `#date_read` write and logs none under what went out, and a second
run over the same records writes nothing either; the same record with the
Ledger finish on 2023-11-02 returns one `#date_read` write, `2023-11-02`; a
day-precise Calibre date of 2024-07-01 against the Ledger's 2024-03-14 returns
one write, as today; a book new to the Ledger from the year-only record has one
read finished 2024-07-01, `approximate`.

### ☑ 4.4c A listen's date in Calibre, and a date changed on either side · M
Owner intake, 2026-11-24 and 2026-11-25 (D-184; **amends D-133**, under which
the Ledger's reads always win from the books cutover). The owner's Calibre
gains a date column, `#listened_date`. From the cutover, a date changed in
Calibre (`#date_read` or `#listened_date`) comes into the Ledger instead of
being overwritten, unless the Ledger changed it too.

- **`#listened_date`.** The sync writes the finish of the latest `audio` read
  (`read_events.format`, 1.23) the way it writes `#date_read`: its day at noon
  Eastern, a year-only finish kept as 4.4b keeps it, cleared when the book has
  no dated listen. `calibre_sync.py` gains `--listened-column` (default
  `#listened_date`); a library without the column is named and skipped.
- **The side that changed wins** (D-184), for both date columns. The sync
  compares Calibre's value with what it held at the end of the last run.
  Changed in Calibre only: Calibre's date re-dates that read (the latest read,
  or the latest listen) through 1.17b's helper, the write an edit in the app
  makes, and the run lists it under *in*. Changed in the Ledger only: written
  out, as now. Changed on both: the Ledger's is written and the run lists the
  conflict. A date cleared in Calibre on a read book never unreads it; it is
  listed as a conflict.
- **Where the last value comes from is the plan's.** From the run log
  (`calibre_syncs`) if it holds every book's value; otherwise from a record of
  what each run left, which is a schema change and asks first.
- **From the cutover only.** Until `CALIBRE_SYNC_READS` is on, reads come only
  through extract (D-87), and Calibre's dates change nothing in the Ledger.
- **Stop and ask at plan time** if it changes how a stored date is written or
  interpreted (CLAUDE.md).

**Check:** (proposed; the owner agrees it by merging or edits it first) with
the test database and `CALIBRE_SYNC_READS` on: a book with a text read
finished 2026-03-01 and an audio read finished 2026-05-02 gets `#date_read` and
`#listened_date` 2026-05-02, and a book with only a text read gets no
`#listened_date`. On the next run, with Calibre's `#listened_date` changed to
2026-05-09 and the Ledger unchanged, the audio read finishes 2026-05-09 and the
report lists it under *in*, with nothing out for that column; with both sides
changed, the Ledger's date is written and the report lists the conflict. A
library without `#listened_date` is named and skipped, and the run succeeds.
With `CALIBRE_SYNC_READS` off, a changed Calibre date writes nothing to
`read_events`.

### ☑ 4.4d The Calibre sync runs nightly · S
Owner intake, 2026-12-10 (D-224, **amends D-133**'s *once a week*). The owner
expected a nightly sync and found the last on Sunday 2026-12-06: 4.4's
`scripts/calibre-sync-schedule.ps1` registers *Ledger Calibre sync* weekly,
Sunday 09:00. Not a cutover gate. Depends on 4.4.

- **Daily**, at an hour the script takes (proposed `-Time 03:00` by default),
  and **a missed run runs when the PC is next on**: schtasks' `/SC DAILY` has
  no such setting, so the plan picks between `Register-ScheduledTask` with
  `-StartWhenAvailable` and a schtasks XML definition. `-Day` goes.
- Registering again still replaces the task, never adds a second, and the
  desktop shortcut is unchanged. Nothing else runs in the background (D-133
  stands).
- The owner re-runs the script once to replace the weekly task: an Owner
  checklist item, and `docs/COMMANDS.md` and START-HERE say nightly.

**Check:** (proposed; the owner agrees it by merging or edits it first)
`npm test` (`test/calibre-sync-schedule.test.ts`, the scheduler faked as
now): registering asks for a daily run at 03:00 set to start when available
after a missed start, `-Time 21:30` asks for 21:30, registering twice leaves
one task, and `-WhatIf` registers nothing; the real scheduler is never
touched by the test.

### ☑ 4.5 Calibre's genres on every screen · M
*Pulled ahead of 1.26 by the owner (D-139).*

From 1.18c (TASK-033), 2026-10-30; D-98. **After 1.18c.** 1.18c loads every
Calibre genre into `book_genres` (one row per book and full dotted path,
`Young Adult.Fantasy.Romantasy`; 126 in the owner's library) and leaves
`books.genre` the workbook's single value, which is what the screens still
read: the master list's genre chips, its genre filter and the genre on each
row (`src/db/queries.ts` `listBooks`, `src/app/books/list/page.tsx`), and the
`books_by_year` view (`etl/views.sql`, read by `yearSummary`). Items not built
yet that read a book's genre should take `book_genres` from the start: 2.2b's
genre hue on the plan rail, 3.1's genre field, 3.5's book sheet and 6.2's
genre mix.

- Each reader takes a book's genres through the `book_genre_tree` view, which
  1.18c added: Calibre's genres cascade, so a book tagged `Fantasy.Epic
  Fantasy` alone is in `Fantasy` too. `books.genre` counts only for a book
  with no Calibre genre (D-98). How a dotted path is shown (its last segment
  or the whole path), which level a chip, a year total or a hue groups by, and
  how 43 top-level genres map onto the eight identity hues are asked at the
  plan gate.
- Then drop `books.genre` (extract, the loaders, `etl/test_views.sql`'s
  catalog list) with `drizzle/down/<tag>.sql` and an up → down → up test. An
  index on `book_genres(genre)` comes with the first query that filters by it.

**Check:** with one book given `book_genres` rows `Fantasy.Epic Fantasy` and
`Young Adult.Fantasy.Romantasy` and another with none and `books.genre` `Sci-Fi`,
the master list's genre filter finds the first under `Fantasy`, `Fantasy.Epic
Fantasy` and `Young Adult` and the second under `Sci-Fi`, and `books_by_year`
counts each; after the drop
migration no query, view or loader names `books.genre`, and up → down → up keeps
every `book_genres` row.

### ☑ 4.5b On deck by genre · S
*Pulled ahead of 1.26 by the owner (D-139).*

Owner intake, 2026-11-05 (owner: *filter on deck by genre, ie rank next up by
genre*; asked, the owner chose filtering and grouping, not a stored ranking).
D-124. Depends on 4.5 and 1.9.

- **Chips and sections.** Status → *Up next*'s On deck group gains a chip per
  top-level genre that has an On deck book, and sections by top-level genre
  (`book_genre_tree` at depth 1, D-98); a book with no Calibre genre sits in a
  last *No genre* section with no chip, and a chosen genre hides it (4.5,
  TASK-089, dropped `books.genre`). The chip is in the URL. A book in two top-level genres is in both sections and
  counts once on the tab.
- **Nothing is stored.** On deck stays unordered (D-37); inside a section,
  books run by series, then title.
- **The Library's genre chips keep the filter.** They drop `status` and `level`
  today, so *To read · On deck* then *Fantasy* loses On deck. A genre chip keeps
  both.

**Check:** with On deck books in `Fantasy.Epic Fantasy` and `Sci-Fi`, and one in
both, Status → *Up next* renders a *Fantasy* and a *Sci-Fi* section, the book in
both is in each, and the tab counts it once; the *Fantasy* chip leaves only
*Fantasy*, survives a reload and writes nothing. In the Library, *To read · On
deck* then a genre chip lists only that genre's On deck books. Screenshots at 360px and 1280px.

### ☑ 4.6 Decide a waiting Calibre near spelling on the Calibre page · S
*From task 4.4 part 3 (TASK-083, PR #270). The Check is a proposal: agreed when merged, or edit it first.*
The *Calibre* page lists what a sync holds (a near spelling, or two Calibre
books on one Ledger book) but nothing in the app decides one.
`decideCalibrePair` (`src/db/writes.ts`, 4.4) stores a *merge* or *separate* per
Calibre book in `calibre_decisions`, and the next sync applies it (D-89, D-133).

- **A button for each answer** on each waiting entry of the newest run: an API
  route inside the gate around `decideCalibrePair`, and a client component with
  a real button each, named for its book (*Merge "Piranesi!" into Piranesi*,
  *Keep "Piranesi!" separate*), 44px on the phone. Neither is red: a merge
  renames (D-87) and is undone by deciding again.
- **An entry stops waiting once decided.** Derived from `calibre_decisions`,
  never stored on the log. A decided entry reads *Merged* or *Kept separate*
  and keeps its buttons, so the answer can be changed before the next sync.
- No new table: `calibre_decisions` exists (4.4).
- *Noted with it (task 4.4 part 3, TASK-083, PR #270):* the sync's report doesn't
  record whether a book it created brought a new author with it, so the page
  can't flag a stray new spelling (a Calibre author spelled a new way creates a
  new author: the app keeps no author merges) without guessing. The route would
  record a `newAuthor` flag on each `created` entry and the page would mark it.
  Its own Check, when it is done: a created book whose author the Ledger lacked
  carries the flag and the page marks it; one with a known author doesn't.

**Check:** with the test database, a run whose report has one waiting near
spelling and the Ledger book it is near: *Merge* writes one `calibre_decisions`
row, `merge`, with that book's id; *Separate* writes `separate` with none; a
second press changes nothing; the next sync (`POST /api/calibre/sync`) renames
the book or creates a new one to match, and logs it. In the browser the entry
reads *Merged* or *Kept separate* after the press, each button is named for its
book and 44px at 360px, and axe reports no violation.

### ☑ 4.6b Flag a book the sync created under a new author · S
*From task 4.6 (TASK-129, PR #326), which left 4.6's *Noted with it* paragraph undone. The Check is a proposal: agreed when merged, or edit it first.*
A Calibre author spelled a new way creates a new author when the sync creates
the book (the app keeps no author merges), and the *Calibre* page can't tell a
stray new spelling from a known author: a run's report names a created book by
its title, and the page shows the author the book has today.

- **The sync records it.** Each `created` entry in the report carries
  `newAuthor`, true when the book's author did not exist before the run. It is
  read from the run, not stored on the book (hard rule 2), and a report stored
  before this change has no such key.
- **The page marks it.** A created book whose entry says `newAuthor` shows
  *new author* beside its author, in text (never colour alone); an entry with
  no key shows no mark. No button: whether to merge two authors is not an
  action the app has.

**Check:** with the test database, a sync whose payload creates one book by an
author the Ledger lacks and one by a known author: the report's first `created`
entry carries `newAuthor: true` and the second `newAuthor: false`; the *Calibre*
page marks the first *new author* beside its author and not the second; a stored
run whose `created` entries have no `newAuthor` key shows no mark and no error.
At 360px the mark has contrast 4.5:1 in both themes and axe reports no violation.

### ☐ 4.7 A Hardcover match is the book, not its adaptation or a part of it · S
*From task 5.43 (TASK-251, PR #467), found at its plan gate's dry run against the API (2026-12-11). The Check is a proposal: agreed when merged, or edit it first.*
Two books in `etl/data/book_details.csv` are matched to the wrong Hardcover
book: *Guards! Guards!* (Terry Pratchett) to 469704, *Guards! Guards!: The
Play*, and *The Eye of the World* (Robert Jordan) to 474308, *The Eye of the
World, Part 2 of 2: To The Blight*. A wrong match brings the wrong page count
and cover (D-130), and since 5.43 the wrong series (the play is in *Discworld
Stage Adaptations*). Not a cutover gate.

- **Find how each matched** (its ISBN, a title search through 1.14b's
  `: subtitle` rule, D-99, or a `pick` in `hardcover_review.csv`) before
  changing a rule, and fix it where it happens: in `etl/enrich_books.py`'s
  `decide` and its port, `src/lib/book-match.ts` (4.2), together, so the
  backfill can't make the same match.
- **A part or an adaptation is never the book**: a Hardcover title that is the
  book's title plus *The Play*, *Part n of m* or a boxed set is no match by
  title, and is not proposed. A genuine `: subtitle` (*Piranesi: …*) still
  matches as now.
- **The title test is started** (from TASK-285, 5.55, PR #510):
  `partOrAdaptation` in `src/lib/book-match.ts` knows *: The Play*, *Part n of
  m*, *(n of m)*, *[Dramatized Adaptation]* and a boxed set, for the series and
  author lists; `decideMatch` doesn't ask it yet. It reads the title only:
  *Lords and Ladies*, the novel, has the subtitle *Play*. Hardcover's own
  `is_partial_book` and `canonical_id` (a second record names the one it
  repeats) also say it, for a request that asks for them.

**Check:** `npm test`: `decide` and `decideMatch`, given a search whose results
are *Guards! Guards!: The Play* and *Guards! Guards!* by Terry Pratchett, match
*Guards! Guards!*; given only *The Eye of the World, Part 2 of 2: To The
Blight*, they match nothing and propose nothing; 1.14b's subtitle tests still
pass. After `npm run enrich:books` and `npm run extract`, `book_details.csv`'s
rows for *Guards! Guards!* and *The Eye of the World* name Hardcover books
whose titles carry neither *The Play* nor *Part 2 of 2*.

### ☐ 4.8 A Calibre book waiting for a decision shows in the Inbox · M
*Owner, 2026-12-16, reviewing how the sync finds a book you were waiting for. Not a cutover gate. The Check is a proposal: agreed when merged, or edit it first.*
The sync holds a near spelling, one title under another author, or two Calibre
books on one Ledger book until the owner acts (4.4, 4.6), and a held book takes
none of Calibre's changes meanwhile. Only the *Calibre* page lists them, and
nothing sends the owner there: its one pointer, the books dashboard's grey
*Calibre last synced …* line, shows only when the last sync is more than seven
days old, which the nightly sync (4.4d) never lets happen.

- **One row in the Inbox's *Unresolved*** while the newest sync run waits on
  anything, beside *Parked review* and *Series you've started* (5.15, 5.37) and
  built as they are: *Calibre*, a *books* badge, *3 books waiting for a
  decision* (*1 book* for one), and **Review**, a link to `/settings/calibre`
  named *Review Calibre books waiting*. The heading counts the row once; the
  dashboards' inbox chip still counts notes only.
- **The count is derived, never stored:** the newest run's `waiting` entries,
  less each near spelling or same-title entry `calibre_decisions` has decided
  (read as `waitingDecisions` reads it, so a merge into a removed book is
  still waiting). A *two Calibre books* entry has no answer in the app and
  counts until a sync no longer lists it. No run, or a newest run waiting on
  nothing, shows no row.
- Its query joins the Inbox's one wave (task 0.9). Nothing on the *Calibre*
  page changes.

**Check:** with the test database, a newest sync run whose report waits on two
near spellings and one *two Calibre books* entry: the Inbox's *Unresolved*
shows one *Calibre* row reading *3 books waiting for a decision*, its
**Review** links to `/settings/calibre`, and the heading counts it once.
*Merge* on one near spelling makes it *2 books waiting for a decision*; a
newer run waiting on nothing removes the row and the heading drops by one; no
run at all shows no row. At 360px **Review** is 44px in both themes, and axe
reports no violation.

### ☐ 4.9 A book the sync matches for the first time keeps Calibre's read · S
*Owner, 2026-12-16, the same review (D-234). Not a cutover gate. The Check is a proposal: agreed when merged, or edit it first.*
A matched book with no `calibre_sync_reads` record takes nothing in (4.4c's
AC-4), and the run sends the Ledger's read out. For a book the Ledger has no
read of, that writes *not read* over Calibre's read: a wanted book you finish
before its first sync loses its read in Calibre, and the next run, seeing it
unread, makes it Unlisted (5.7b). The read is then gone from both sides.

- **A first match reads as if the last run left neither side a read**
  (D-234): `takeReads` (`src/db/calibre-sync.ts`) treats a matched book with no
  record as one whose record says the Ledger had no read and no listen, so
  4.4c's first-read and new-listen branches run for it in the same run, and the
  write-back sends only what still differs. Only those two branches: a book
  the Ledger has a read of keeps today's rule (the Ledger's goes out).
- **A wanted book Calibre marks read becomes Read, not Unlisted**, and leaves
  Coming out; one Calibre doesn't mark read is Unlisted, as now.
- Two tests change with it: 5.7b's AC-2 (`test/calibre-sync.test.ts`, *a
  wanted book Calibre marks read*) and 4.4c's *not on the first run, with no
  record* (a book with no Ledger read) both now expect Calibre's read to come
  in.

**Check:** with the test database, a wanted book (a `releases` row, no status,
no Calibre id) and a To read book, each matched for the first time by a
payload that marks it read on 2026-12-10, `exact`: after one sync each is Read
with one `read_events` row (2026-12-10, `exact`, `text`) and listed under *in*
(status and read), the wanted book has left Coming out, and the run's *out*
has no `#read` or `#date_read` write for either. The same payload dating a
listen on 2026-12-12 also logs an `audio` read on that day. A second identical
sync writes nothing for them. A first-matched wanted book Calibre doesn't mark
read is Unlisted, and a first-matched book with a Ledger read sends that read
out, as before.

### ☐ 4.10 A Calibre book by an author you're waiting on waits for a look · M
*Owner, 2026-12-16, the same review (D-235). Not a cutover gate. The Check is a proposal: agreed when merged, or edit it first.*
The sync holds a near spelling (same author, titles at least half alike, or a
`: subtitle`) and a same title under another author (4.4, D-89). Anything else
is created. A wanted book whose title changed before release (*Book Three*,
then its real name), or arrives with extras (*Wind and Truth (The Stormlight
Archive, Book 5)*), is neither: the sync creates a second book, Unlisted, and
the wanted one sits on Coming out under *Out now* with nothing to say why.

- **A new waiting kind, *maybe the book you're waiting for*** (D-235): when
  the plan for a record is *create* and one of its authors, after `cleanKey`,
  has a wanted book released on or before 30 days after the run's Eastern day,
  the record waits instead, proposing that book: the closest title by
  `trigramSimilarity`, then the earliest release date. A stored `separate`
  creates it, as for every held pair. The pure matcher
  (`src/lib/calibre-match.ts`, kept with `etl/calibre.py` by
  `test/fixtures/calibre-match.json`) does not change: the rule sits in the
  sync's plan (`planRun`), which reads the wanted books with the Ledger.
- **Decided as 4.6's are:** *Merge* and *Keep separate* on the *Calibre* page,
  through `decideCalibrePair`; a merge renames the wanted book to Calibre's
  spelling and gives it the id on the next sync, which then makes it Unlisted,
  or Read under 4.9. The page words the entry *Maybe the book you're waiting
  for:* and the wanted book's title, and 4.8's Inbox row counts it as
  decidable.
- An undated wanted book, or one due later, holds nothing: the book is created
  as now.

**Check:** with the test database and today 2026-12-16, a wanted book *Book
Three* by an author, releasing 2026-12-20, and a payload with *The Hollow
Crown* by the same author: the run creates no book for it and lists it under
*Waiting* as *Maybe the book you're waiting for: Book Three*, with *Merge* and
*Keep separate*. *Merge*, then a sync: *Book Three* is renamed *The Hollow
Crown*, takes the Calibre id, is Unlisted and has left Coming out. *Keep
separate*, then a sync: *The Hollow Crown* is created Unlisted and *Book
Three* stays on Coming out. With the wanted book releasing 2027-03-01, or
undated, the first sync creates *The Hollow Crown* as today. 4.8's Inbox row
counts the waiting entry. At 360px axe reports no violation.

---

## Phase 5 — Remaining surfaces

**Goal:** The remaining list and detail surfaces: shelves, tracks, editions, releases and series pages. **Milestones:** M17, M18.

Not every item in Phases 5–7 has a **Check:** yet (follow-up from PR #57).
`/new-task` copies an item's Check as its first acceptance criterion, so an
item without one gets a Check written and agreed with the owner, here, before
it is converted.

- ☑ 5.1 Shelves (books only): create, add items, reorder · M. **+ Add to
  shelf** opens the 1.4c sheet with the shelf preselected: search your library
  and Open Library (Hardcover after 1.4f, D-94), or add by hand. A book not yet in the catalog is created
  first, then shelved. Each shelf shows its **next three unread** in shelf
  order, not just the next one (design §14 → Shelves). Pulled ahead of 1.26
  by the owner (D-139), whole: the Dark Tower's reading order is a shelf
  before `Books.xlsx` freezes (`docs/cutover-parity.md`).
  - **Context on a shelf** (2026-10-20 intake: *a context field, why a book is
    on it, like the Dark Tower reading order*). Proposed: `shelves.description`
    and `shelf_books.note`, and `shelf_titles.note` in 8.6. **Stop and ask**
    before adding them. The shelf page shows its description under its name,
    and each book's note under its row (*After Wizard and Glass: sets up the
    Wolves*), edited in place with 3.1's pattern. A shelf's order makes it a
    reading order across series and authors, the Dark Tower with its tie-ins,
    and a part-read shelf counts as *in the middle of* (5.12).
  - **Check (the context part):** a note saves, survives a reload and renders
    under its row; a shelf with no description renders no empty line; a note
    on one shelf does not appear on another shelf holding the same book.
  - **A new shelf from the add sheet** (2026-10-26 intake: *create a new
    shelf; right now I can only add to an existing one*). 1.4c's *Shelf…*
    picker ends with *New shelf…*: a name field, then the book goes on the new
    shelf in the same write, and one Undo removes both. A name already in use
    is refused, with the reason under the field. This part is small enough to
    pull ahead of the rest of 5.1 if the owner asks.
  - **Check (the new-shelf part):** *New shelf…* with a new name writes one
    `shelves` row and one `shelf_books` row; Undo leaves neither; a name
    already in use writes nothing and says why.

- ☑ 5.1b **Take a book off a shelf** · M. *From TASK-119 (3.5b, part 2):*
  the book sheet's *Shelves Edit* needs to take a book off a shelf, and no
  write does that today: 5.1 built create, add, reorder, a note and a
  description (`src/db/writes.ts`), never removal (owner, 2026-11-18). Depends
  on 5.1.
  - **The write.** Taking a book off a shelf deletes its `shelf_books` row and
    closes the gap, so the shelf's ordinals stay contiguous from 1, as
    `moveOnShelf` keeps them. Its undo puts the row back at its old place with
    its note, and refuses, changing nothing, once the shelf's order has moved
    since (as `undoShelfMove` does). The book itself, its status, its plan and
    its place on any other shelf are untouched. `shelf_books` has no
    `deleted_at`: like `owned_copies` and a plan row, a shelf placement is the
    owner's opinion, not a catalog row, so removing it deletes the row (the
    plan gate confirms this against Hard rule 4; a new column is a stop-and-ask).
  - **Where.** `PATCH /api/shelves/{id}` (or a `DELETE` with the book, chosen
    at the plan gate), and the shelf page's `⋯` *Remove from shelf* beside
    *Move to top · Move up · Move down* (`ReorderList` already offers the
    caller's *Remove*), with an Undo toast. 3.5b's *Shelves Edit* (TASK-119)
    uses the same write.
  - **Not drawn yet.** The mockup's `shelves` frame gains the `⋯`'s *Remove
    from shelf* and its toast before it is built.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    on the test database, taking the third of five books off a shelf deletes
    its one `shelf_books` row and leaves the shelf's ordinals 1–4 contiguous;
    its Undo puts the row back at 3 with its note and the others back where
    they were; the book, its status, its plan and its place on another shelf
    are unchanged throughout; an Undo after the shelf has been reordered since
    answers 409 and changes nothing. In the browser (0.11), the shelf page's
    `⋯` *Remove from shelf* takes it off with an Undo toast; axe passes;
    screenshots at 360px and 1280px.

- ☐ 5.2 Tracks page from `track_progress` · S. `/comics/tracks`: 37 tracks, each
  drawn as a row of its blocks (D-29: cells sized by each block's issue count,
  14px floor, each filled by its own share read, `read / total` as text, counting
  `DISTINCT issue_id`), a *never opened · 24* group,
  and a link to the run list pre-filtered by track. The sidebar's Tracks link
  targets it. **Read runs stay visible** (D-40, P6): each track ends with a
  cover shelf of its finished runs, latest first, so finishing a run adds to
  something rather than removing a row. Mockup: `tracks`.

- 5.3 — removed 2026-09-24 (review M-O3): it duplicated 3.6, which builds add,
  remove, rename, reorder and boundary drag for eras. The number is not reused.

- ☐ 5.4 Ratings and post-read notes on runs · S. **The finish moment**
  (UX-N13, product #8/#11): marking a run's last placement, or setting a book
  to *Read* (3.4 owns the book rating), offers a rating (five 44px targets), a
  one-line note and *Skip*. For a run it sits at the foot of 2.12's completion
  screen (D-40), and the mark's undo toast stays, because it carries Undo. The
  rating control never fills `--ready`; it is an opinion, not progress. No celebration.
  *From TASK-098 (5.5, PR #283):* the card is built: `src/components/ClosingCard.tsx`
  (a labelled field opening on what is stored, *Save* and *Skip*, Esc as *Skip*,
  *Retry* on a failed save), with a book's DNF reason as its first use. Its save
  replaces the status's toast with one entry whose Undo takes back both writes in
  one transaction (`withNote` in `useBookWrite`, `DELETE /api/progress/book` with
  `note`), so the toast keeps the one Undo; a run's rating and note will want the
  same shape over the mark's undo.

- ☑ 5.5 DNF with a reason field · S. DNF opens the same closing card as 5.4
  with a reason field instead of a rating; DNF stays grey (UX-N13).
  *Pulled ahead of 1.26 by the owner (D-139), without 5.4:* 5.5 builds the
  closing card for a book, and 5.4 reuses it for a run's rating and note.
  The reason is the book's note, `book_status.notes`, written through 3.4's
  note write: no new column (owner, 2026-11-15).
  **Check:** setting a book to DNF opens the closing card with a reason field
  and *Skip*; a typed reason saves, survives a reload and shows under the
  book's *Stopped* row on Done; *Skip* leaves the DNF with no reason; Undo of
  the DNF restores the prior status and the prior reason; nothing on the card
  or the row resolves to `--ready` or `--danger`.

- ☐ 5.6 `edition_issues` parser: `"Avengers #500-503 and Avengers Finale"` into join rows · M
  *From TASK-080 (3.5, PR #334):* the issue sheet's *Collected in* (mockup
  `issuedetail`, design § 13) is not drawn until these rows exist: nothing says
  which editions collect an issue. Once they do, `issueDetail`
  (`src/db/comics-queries.ts`) answers them and `IssueDetail.tsx` draws the section
  after *Your record*, each edition with its type and an *owned* badge from
  `edition_progress.collected`.

- ☑ 5.7 **Books coming out** · M. D-35; product B1, B5; Review N UX-N26.
  Depends on 1.4c and 1.8. `/books/releases`: the books you want when they
  come out, read from the `releases` table (`book_id`, `release_date`; the
  workbook's *Coming Out* tab, 44 rows on the 2026-09-23 extract) that only the
  v1 home page ever showed, and that page goes when 1.8c makes `/` a redirect.
  - **What counts as wanted, with no new column:** a `releases` row whose book
    has no `book_status` row for you. **Got it** writes `book_status = to_read`
    (the book moves to Someday and off this one) and raises the undo
    toast. If the owner wants a separate per-user *want* row instead, that is a
    schema change: ask before building (CLAUDE.md).
  - **The list:** *Out now* first (a release date on or before today, not yet
    got), then one group per month, then *No date yet*. Each row: cover, title,
    author, series position, the date in mono, and **Got it**. The month
    grouping is the calendar view product B5 asked for; a month grid is not
    built.
  - **Adding:** 1.4c's add sheet gains a *Coming out* destination with a
    release-date field (a date, or *no date yet*). The book row is created or
    reused as usual, then the `releases` row.
  - **Notify me is in the app, not a push:** the books dashboard's rollup slot
    gains a line, *2 out now · 3 coming this month →*, linking here, so the
    five slots keep their order. The digest email stays 7.6.
  - The sidebar and navigation rail gain *Coming out* under Books (flip its
    `NAV_ITEMS` flag, R1-06); add `/books/releases` to the architecture's route
    table. The mockup gains a `releases` screen, phone, tablet and desktop, with
    its empty state (*Nothing coming out · Add a book*).
  - **Check:** a released-yesterday book with no status renders under *Out now*;
    one due next month under that month; *Got it* writes one `to_read` row and
    removes the row from the list, and Undo restores it; a book already `read`
    never appears. The dashboard line's counts equal the list's. Screenshot at
    360px, 834px and 1280px.

- ☑ 5.7b **Coming out lets a book go: Remove, and Calibre having it** · S.
  Owner intake, 2026-11-24 and 2026-11-25 (D-185). A book stays on Coming out
  while it has no status (5.7), and *Got it* is the only way off. The owner's
  rule: it stays until it is got, removed, or Calibre adds it.
  - **Remove.** Each row's `⋯` menu gains *Remove*, grey and never `--danger`
    (6.24): it soft-deletes the book (hard rule 4), which has no status by
    definition, so it leaves every list, and the toast's Undo restores it.
  - **Calibre adds it.** When the sync (4.4) matches a Calibre book to a
    Ledger book with no status row, it writes `unlisted`, as it does for a book
    it creates (D-83), and lists the change in the run's *in*. So a wanted book
    leaves Coming out on the first sync after it lands in Calibre. A book with
    any status is left as it is. `.claude/rules/schema.md`'s list of what
    writes `unlisted` gains it.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    with the test database: *Remove* on a Coming out row sets the book's
    `deleted_at`, the row leaves the list and the dashboard line's counts drop
    by one, and Undo brings both back. A sync whose payload matches a wanted
    book writes its `book_status` as `unlisted`, lists it under *in*, and the
    book is gone from Coming out and listed under the Library's *Unlisted*; a
    matched book already To read keeps its status. At 360px *Remove* resolves
    to no `--danger` colour, and axe passes.

- ☑ 5.7c **A book removed from Coming out comes back, never twice** · S.
  From TASK-159 (5.7b, PR #364; D-185). *Remove* soft-deletes a wanted book
  and keeps its `releases` row, and an add of its title and author restores
  that row instead of creating a second one (`removedBooks`,
  `restoreRemoved` in `src/db/writes.ts`). Two paths still miss it:
  - **The Calibre sync** (4.4) matches only live books, and skips a removed
    one only by its Calibre id, which a wanted book never has
    (`planRun`, `src/db/calibre-sync.ts`): a removed book that lands in
    Calibre is created a second time. It restores the removed book instead,
    then writes `unlisted` as it does for any matched book with no status
    (5.7b).
  - **An add's undo.** *Remove*, then an add to Coming out that restores the
    book, then that add's Undo, deletes the release (`undoRelease`, as for a
    book the add made), so the book is no longer one an add restores, and
    its old date is gone. The add's entry records the date it replaced, and
    the undo puts it back.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    with the test database: a sync whose payload has the title and author of
    a book removed from Coming out restores that `books` row (one row of
    that title, no second), writes its `book_status` as `unlisted` and lists
    it under *in*; and *Remove*, then a Coming out add of the same title and
    author, then that add's Undo, leaves the book soft-deleted with its
    original `release_date`, so a later add restores it again.

- ☐ 5.7d **Two cases where a removed book still isn't brought back** · S.
  From TASK-307 (5.7c, PR #542).
  - **A near spelling.** The Calibre sync brings a removed book back by its
    Calibre id, its title and author, or a source's name; a near spelling of
    it, or its title under another author, is created as a second book
    instead of waiting for a decision as a live book's would (`planRun`,
    `src/db/calibre-sync.ts`).
  - **An add's undo refused.** *Remove* leaves a book's shelf places and
    Calibre id, and an add's undo refuses (409) a book that has either
    (`undoRelease`, `src/db/book-add-undo.ts`), so a restored book with one can't be
    taken off again by *Undo*.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    with the test database: a sync whose payload has a near spelling of a
    removed book's title, by its author, lists it under *waiting* and creates
    no second `books` row; and *Remove* of a wanted book that is on a shelf,
    then a Coming out add of it, then that add's Undo, answers 200 and leaves
    the book soft-deleted, its original `release_date` and its shelf place
    kept.

- ☐ 5.8 **Comic issues coming out, for the runs you follow** · M. D-35 (this
  reverses the product doc's *Not building: upcoming-issue tracking*). Depends on 1.3b,
  1.3c and 5.7 (the screen pattern). `/comics/releases`: new issues in a series
  you follow, offered for adding to a run. **Nothing reaches `issues` or
  `run_issues` without your explicit accept** (CLAUDE.md: Metron-proposed
  labels pass the bulk-entry parser and an accept, like AI labels).
  - **Settle the schema with the owner first** (CLAUDE.md, stop and ask). It
    needs a per-user follow — which Metron series, and the run new issues go
    to (proposed: `series_follows(user_id, metron_series_id, series_label,
    run_id)`) — and somewhere to hold what Metron reported before you accept
    it, which is not `issues` (proposed: a cache table keyed by Metron issue id,
    with the label, store date and cover, plus a per-user dismissal). Every new
    table goes into `GET /api/export` (standing rule 7).
  - **Following:** the run hero's `⋯` menu offers *Follow new issues of X-Men
    (2019)* for the series of the run's last placement; `/comics/releases`
    lists what you follow, each with *Unfollow*.
  - **Checking is a search you start, never a page render** (`.claude/rules/ui.md`: the one
    live path is an add flow). The screen renders from the cache with *Checked
    3 days ago · Check now*; *Check now* asks Metron for each followed series'
    issues with a store date from 30 days ago onward, through 1.3b's
    server-side client, rate limit, cache and rate-limited state. A daily cron
    is a later option, alongside 7.6, not this task.
  - **The list:** *Out now*, *This month*, *Later*. Each row: cover, the label in
    the bulk-entry grammar, the store date, the run it would join, and **Add to
    Claremont — Uncanny X-Men**, which opens 1.3b's staged review with the
    issue appended after the run's last placement (change the run or the
    position there). *Not for me* dismisses it for you. An issue already placed
    in that run never appears.
  - The comics dashboard's rollup slot gains *2 new issues out →*; the sidebar
    and rail gain *Coming out* under Comics; add `/comics/releases` to
    the route table (architecture § Routes and data access); the mockup gains the screen and its empty state
    (*Follow a series from a run's ⋯ menu*).
  - *From 6.23 (2026-11-24, D-177):* frames F5 and F6 in
    `design/MR-F-Unbuilt-1.dc.html` draw `/comics/releases` and reviewing a
    Metron check before anything is added. The check runs only when you tap
    *Check now* (MR-Q21).
  - **Check:** with a recorded Metron fixture, *Check now* for one followed
    series stores its three upcoming issues and writes nothing to `issues`;
    accepting one through the review creates exactly one `issues` row (with
    `metron_id`) and one placement at the end of the followed run, and it leaves
    the list; *Not for me* hides an issue for that user only; no page render
    calls Metron (the mocked client counts calls). A mocked 429 renders the
    rate-limited line and makes no second request before `Retry-After`.

- ☑ 5.9 **Series page from `series_progress`** · M. Coverage check,
  2026-10-08; product B6 (the workbook's Series tab). The view has existed
  since the first load and nothing shows it. `/books/series`: every series
  with its author, `books_read / total_books` in mono and an `.emeter` filled
  with `--ready`, in progress first, then not started, then complete. Each row
  names the **next unread** book, the lowest `series_position` not read
  (derived in the query, never stored), and links to `/books/list?series=<id>`
  (this task adds that filter if the list lacks it). A series whose read count
  exceeds a stated `total_books` (the R2 `pct > 1` case) draws a full meter and
  the true counts. The sidebar and navigation rail gain *Series* under Books
  (flip its `NAV_ITEMS` flag, as 5.7); the mockup gains the screen with its
  empty state (*No series yet · Add a book*).
  - **Every series is a link, to a page of its own** (2026-10-20 intake:
    *series are clickable*; this makes 5.9 an M). Each row links to
    `/books/series/[id]`, not to the list filter. The page lists the series'
    books in `series_position` order, each with its status and dates, and
    marks the next unread. A position between 1 and `total_books` with no book
    in the catalog is a grey gap row (*#4 not in your library · Add*), which
    opens 1.4c with the series named. Wherever the app prints a series name (a
    list row, 3.5's sheet, the books dashboard) it links here. 5.11 adds the
    follow control to this page.
  - **Check:** a series with 3 of 5 books read renders `3 / 5` and a meter
    filled with `--ready`; one with NULL `total_books` counts its listed books;
    a soft-deleted book is not counted; the next-unread line names the
    lowest-position unread book, and a complete series has none. The row's link
    shows only that series' books. A series holding positions 1, 2 and 4 of 4
    renders a gap row for #3, and a series name in a list row links to its
    page. Screenshot at 360px, 834px and 1280px.

- ☑ 5.9b **Every other place line links its names** · M. *From TASK-125
  (5.9, PR #330):* 5.9 linked the series, author and universe names in the
  Library rows, *where the book sits*, the *On deck* rows and the book sheet,
  through `BookPlace` (`src/components/BookPlace.tsx`), and listed the rest
  here (approved at its plan, 2026-11-23). Depends on 5.9, 5.11.
  - **The rest of the place lines.** The Up next cards (`PlanShelf`), the
    status rows (`StatusBookRow`), the plan screens (`PlanQuarter`,
    `PlanQuarterRows`, `PlanSheet`, `PlanPicker`), Top books, Coming out,
    Parked, Listen next, Add books' search results, Now's *Next in* and the
    follow sheet's rows still print the names as text. Each draws its place
    line through `BookPlace` (a plain `<a>` where a route's byte budget is
    tight, `<Link prefetch={false}>` elsewhere); the queries behind them gain
    `author_id`, `universe_id` and `series_id`, and the mockup draws `a.plink`
    on each.
  - **A gap row fills By hand.** A series page's gap row *Add* (TASK-102)
    opens Add books with Search holding the series' name
    (`/books/add?q=<name>`). By hand could open with *Series* and *#* filled
    from the gap: `src/components/ByHand.tsx`, through `AddBooks.tsx` and a
    new parameter on `src/app/books/add/page.tsx`.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    on the Up next cards, the status rows, the plan screens, Top books, Coming
    out, Parked, Listen next, Add books' results, Now's *Next in* and the
    follow sheet's rows, a book's series name is a link named by the series
    alone to `/books/series/<id>`, and its author and universe names link to
    their pages; a book with no series draws no series link. A gap row's
    *Add* for #3 opens By hand with the series named and `3` in *#*. Every
    route it changes stays within its byte budget (`scripts/perf/budget.json`).
    Screenshots at 360px and 1280px.

- ☑ 5.9c **The Series list opens on what you've started** · S. Owner
  intake, 2026-11-24 (*do we need to load the whole series list, or just ones
  started and finished?*) and 2026-11-25. `/books/series` lists every series
  you have a book in (`seriesList`, `books_listed > 0`), most never started.
  Depends on 5.9.
  - **Started by default.** The list opens on the series with a book read, in
    hand or DNF, or followed (Tracking or Reading). A chip row, *Started* ·
    *All*, real links (`?show=all`), each with its count. In progress first, as
    now. The query reads only the rows the chip shows: the cut is in SQL, not
    a filter in the app.
  - **The Library's foot line goes.** *All series →* at the foot of
    `/books/list` (5.9, TASK-125) is removed: the books nav's *Series* reaches
    the page (owner, 2026-11-25).
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    with the test database, three series: one with a read book, one followed
    Tracking with none read, and one with only To-read books. `/books/series`
    lists the first two and not the third, *All* lists all three, and each
    chip shows its count. The Library has no *All series* link, and the nav's
    *Series* opens the page. Screenshots at 360px and 1280px; axe passes.

- ☐ 5.10 **Editions: collected and read** · M. Coverage check, 2026-10-08;
  product § The owner's list's *Master* row. Depends on 5.6. The workbook's Master tab (178
  trades and omnibuses) was loaded as `editions`, with per-user
  `edition_progress(collected, read)`, and has had no page since; after cutover,
  buying a trade could not be recorded. `/comics/editions`: each edition's
  title, type, year and issue text, with **Collected** and **Read** toggles
  (`aria-pressed`) writing `edition_progress`, and a *Collected* filter. An
  edition whose `issues_text` 5.6 could not parse is listed with a grey
  *issues not parsed* flag. **Add edition** is by hand (no API covers
  editions), matching your own editions first, with the issue text going
  through 5.6's parser. An edition's *Read* never marks an issue read: issue
  reads are per placement (`.claude/rules/schema.md`), and nothing propagates. 3.5's issue sheet
  links its collecting editions here. This is what turns on 2.6's *editions
  owned* frontier tile and 2.4's owned-edition tag.
  - **Collected in, on the run page** (2026-10-20 intake: *collected in:
    omnibus or TPB?*). The run page gains a *Collected in* group: each edition
    whose `edition_issues` cover any of the run's placements, with its type
    (`editions.book_type`: *Omnibus*, *Trade Paperback*, *Epic Collection*),
    how much of this run it covers (*#1–24 of 60*, derived in a view), and
    *Collected*. A stretch no edition covers reads *#25–60 not in an edition
    you've listed*. Editions you have never listed are not discovered here
    (Later § L-3).
  - **Check:** toggling *Collected* writes one `edition_progress` row for the
    user and survives a reload; toggling *Read* writes no `issue_progress` row.
    The frontier's owned-editions tile counts an edition only when it is
    collected and its `edition_issues` cover a ready run, and is hidden while
    no `edition_issues` rows exist. An unparsed edition is listed with the flag.
    Adding an edition by hand creates one `editions` row and its
    `edition_issues` through 5.6's parser. A run whose #1–24 one collected
    omnibus covers shows it under *Collected in* as *#1–24 of 60*, and the
    uncovered stretch as *#25–60*.

- ☑ 5.11 **Author and universe pages, and the follow control** · M. Follow-up
  from PR #58 (1.15's *Not here*); D-42, D-43; product B6. Depends on 1.15
  and 5.9. 1.15 adds `author_progress`, `universe_progress` and the three
  follow tables, and 5.9 draws series. This task draws an author page and a
  universe page in 5.9's shape: `read / total` in mono, an `.emeter` filled
  with `--ready`, and the next unread book (derived in the query, never
  stored). It also adds the control that sets a follow's state on all three
  kinds of page: *Tracking · Reading · Not following*, a `role="radiogroup"`
  writing `series_follows`, `author_follows` or `universe_follows` for the
  user. *Reading* stays set until it is changed (D-43). Done is never stored.
  *Amended by the second 2026-11-02 intake (D-108):* 2.2c builds the control
  and its writes (shelves included); this task places it on the author and
  universe pages, and 5.9 on the series page, and builds no control of its
  own.
  *From TASK-023 (1.15, PR #134):* nothing
  sets a book's `universe_id` after the load, and Grishaverse loads with no
  member books (the books its Series-tab group lists are reads, which D-41
  never loads), so its page would show 0/0 until a book can be put in a
  universe; settle where that happens at this task's plan gate. The first
  vitest suite that writes `book_universes` adds it to `truncateAll` in
  `test/db.ts`, which today clears it only through `books`' CASCADE.
  - **Check:** an author page and a universe page list their books with the
    counts from their views. Setting *Reading* writes one follow row for the
    user, survives a reload, and shows in the view's `follow_state`. *Not
    following* deletes the row. No count or state column is added.

- ☑ 5.11b **Universes: every universe in one list** · S. Owner intake,
  2026-11-24 (*where are universes?*) and 2026-11-25 (*yes, let's build the
  universe list*). A universe's page (5.11) is reached only from its name on a
  book row; nothing lists them. Depends on 5.9c, whose chips it copies.
  - **`/books/universes`.** Every universe with a live book: its name linking
    to its page, `read / total` with a `--ready` meter from
    `universe_progress`, its follow state, and how many series it holds. In
    progress first, then by name, as the Series list orders. *Started* ·
    *All*, as 5.9c.
  - **Reached from Series.** The Series page gains a tab row, *Series* ·
    *Universes*, real links with `aria-current` on the open one, so the books
    nav gains no item (6.25 is fitting the rails to five media). The mockup
    draws a `universes` frame before it is built, and the route gets a perf
    route and budget, as 0.14e's pages do.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    with the test database, three universes: one with a read book, one followed
    with none read, and one with only To-read books. `/books/universes` lists
    the first two, *All* adds the third, and each row links to
    `/books/universes/<id>` with `read / total` equal to `universe_progress`'s.
    The Series page's *Universes* tab opens it and carries `aria-current`
    there. `scripts/perf/routes.mjs` and `budget.json` have a route for it.
    Screenshots at 360px and 1280px; axe passes.

- ☑ 5.12 **In the middle of, and completed: one page for every medium** · M.
  Backlog intake, 2026-10-20 (owner: *series, authors and tracks I'm in the
  middle of*, where "tracks" means both universes and ordered shelves);
  rewritten by the second 2026-11-02 intake (owner: *a page to see all the
  things I'm in the middle of, and have completed*; asked, the owner chose
  every medium). D-109, D-108. Depends on 1.9, 1.15, 2.2c and 2.2d; watch,
  music and games join in their own phases (8.8, 9.6, 10.3).
  - **One page, `/progress`, two tabs: *In the middle of · Completed***, in
    the global part of the nav beside Inbox, with a chip per medium (*All ·
    Books · Comics*, and *Watch*, *Music* and *Games* once they exist). It
    replaces this entry's old plan of a group on 1.9's books *In flight*
    tab: In flight keeps the books and runs in hand, and this page holds the
    bigger things they belong to.
  - **What counts is derived, never stored** (hard rule 2), and for books it
    follows D-108: only a *Reading* follow puts something in the middle.
    - **Books, In the middle of:** each series, universe, author and shelf
      followed `reading` with an unread live book, from `series_progress`,
      `universe_progress`, `author_progress` and 2.2c's `shelf_progress`.
      Having read one book of something you don't follow never lists it.
    - **Books, On hold** (2026-11-05 intake, D-118): a collapsed group under
      them, with its count: everything followed `tracking` with at least one
      read and one unread, labelled as 2.2h's control labels it. It is
      *In the middle of* without being on the go, so nothing here reaches
      `follow_next`.
    - **Books, Completed:** each series, universe and shelf with two or more
      live books, every one read (a standalone isn't a series), and each
      followed author with every listed book read. A follow isn't needed:
      completing something is a fact.
    - **Comics, In the middle of:** runs partly read (1.9's In flight rows)
      and tracks partly read (`track_progress`). **Completed:** runs and
      tracks fully read.
    - **Watch, music, games** add their own rows at 8.8, 9.6 and 10.3:
      shows and franchises, followed artists, games played through. Each
      phase's plan gate names its rows; this page draws them.
  - **Each row**: the medium's glyph, the kind (*series*, *universe*,
    *author*, *shelf*, *run*, *track*), the name, `read / total` in mono, an
    `.emeter` filled with `--ready`, and on *In the middle of* the next thing
    named (2.2d's `follow_next` for books, 1.6's resume pointer for a run).
    *In the middle of* is most recently touched first; *Completed* is most
    recently finished first, with the finish's month (*finished Mar 2026*).
    A row opens its page where one exists (5.9, 5.11, 5.2, the run).
  - **Rows nest** (2026-11-05 intake, D-119): a series under a universe on
    the page sits indented beneath it, and a subseries beneath its series, as
    2.2g's rows do in Now. A row whose parent isn't listed stands on its own.
  - The books and comics dashboards' rollups link here. Empty states are
    calm: *Nothing in the middle. Follow a series as Reading to see it here*
    with *Open the Library* (2.2e).
  - **Not drawn yet.** The mockup gains `/progress` at phone, tablet and
    desktop widths before it is built, and `design/mockups-index.md` lists
    it.
  - **Check:** a series followed `reading` with 2 of 5 read is under *In the
    middle of* and the same series unfollowed is not; a series with 5 of 5
    read is under *Completed* whether followed or not, and a one-book
    series read is not; an author appears only when followed; a shelf
    followed `reading` with 1 of 3 read appears; a run with 3 of 10 read is
    under *In the middle of*, and with 10 of 10 under *Completed*; the
    *Books* chip hides the run; nothing is written; each row's counts equal
    its view's. A series followed `tracking` with 2 of 5 read is under *On
    hold* and not above it, and at 0 of 5 it is on neither; a series under a
    listed universe nests beneath it. Screenshots at 360px and 1280px.

- ☐ 5.13 **Comic series page: every issue of a volume, its runs and its gaps**
  · M. Backlog intake, 2026-10-20 (owner: *a series view: every issue in my
  collection and to-read lists, the runs it's in, other metadata, with gaps*).
  Depends on 3.5, and is better after 4.1. `/comics/series/[key]`, one volume
  (`X-Men (2019)`):
  - Every catalog issue of the volume, in number order, with cover, cover date
    and story title. Beside each, the runs that place it and its read state in
    each, as 3.5's *Your record* draws them.
  - **Gaps.** A number between the volume's first and last in the catalog that
    no issue has is a grey stub (*#13–15 not in any run*). Once 4.1 has
    Metron's issue count for the volume, the numbers after your last are too.
    Coverage is text (*48 of 61 issues in your runs*), never a bar: you measure
    against what you chose, not the catalog (ui.md).
  - The volume's facts: publisher, years (from cover dates), and the runs that
    draw on it.
  - **The series key is open: stop and ask at plan time.** Either parse series
    and volume from the label in a view (the bulk-entry grammar, `Title (Year)
    #N`, where the 302 freeform labels fall out), or store Metron's series id
    per issue from 4.1 (`issues.metron_series_id`, a fact, not derived). Prefer
    the Metron id if 4.1 has landed.
  - The issue sheet's series line and a spine row's label link here.
  - **Check:** a fixture volume with #1–12 and #16–20, placed across two runs,
    renders 17 rows and one gap stub, `#13–15`, each row with its runs and
    their read state. A soft-deleted placement is not listed, freeform labels do
    not appear, and no page render calls Metron.

- ☑ 5.14 **Audiobooks: a queue to listen next** · M. Owner intake, 2026-11-01
  (owner: *audio books has a tracking system: what I'm reading, a queue for
  up next, what I've read*). Depends on 1.23 and 1.9. 1.23 builds two of the
  three: *Listening* is its own group on In flight, and a finished listen is
  a read with `format = audio` and the headphones glyph. What's missing is
  the order you mean to listen in. Nothing here is needed at cutover, but the
  owner pulled it ahead of 1.26 (D-139).
  - **The queue is an order, so it is stored**: proposed
    `listen_queue(book_id PRIMARY KEY, position)`, contiguous from 1, like
    1.10's `run_queue` (data model 2.16), no `user_id` (D-91), in
    `src/db/export-tables.ts`. **Stop and ask at plan time** (a new table).
    Not chosen: a format on `reading_plan` rows, because the plan is periods
    and a word budget, and a listen queue is only an order.
  - *Queue to listen* on the book sheet, the master-list row and the add
    sheet (1.4c), and *Move to…* to reorder (1.10's controls). Setting a
    queued book to *Listening* takes it off the queue and closes the gap;
    Undo puts it back where it was.
  - **The three states on the status screens.** Up next gains *Listen next*,
    in queue order, after the reading plan's levels. In flight already has
    *Listening*. Done gains a *Listened* chip that keeps only books with an
    audio read.
  - **For the plan gate:** whether a book can be on the reading plan and the
    listen queue at once (proposed: yes, they answer different questions);
    whether the books dashboard's *Up next* slot shows the first queued
    listen.
  - **Check (proposed):** `npm test`: queueing three books gives positions
    1–3; setting #2 to *Listening* leaves the other two at 1–2, and its undo
    restores all three in order. In the browser (0.11), Up next lists *Listen
    next* in queue order; Done's *Listened* chip lists only books with an
    audio read; each tab's count equals its rows. The export test passes with
    `listen_queue`.
- ☑ 5.15 **Parked: put a book away on purpose, and review it on a schedule**
  · M. Owner intake, 2026-11-02 (owner: *an on-hold type status for all media
  types: I put an item in it and it doesn't show up in my currently consuming
  feed or in my plan; once a month or quarter I get a notification or email to
  review these items and keep them, move them to the plan or queue, or remove
  them to unlisted*). D-105. Depends on 1.9, 1.17, 1.21, 2.2 (the dashboard
  line) and 2.3 (the review's *Plan…* is the picker). Pulled ahead of 1.26 by
  the owner (D-139). This entry builds Parked
  for books, the review every medium shares, and its reminder. Comics runs are
  5.16; watch, music and games take it in their own phases (8.8, 9.3, 10.1).
  - **What it means:** *not now, but not gone.* It is not Someday (on your
    list, not planned), not Unlisted (in your library, not on your list), not
    DNF (stopped), and not watch's derived *Paused* (untouched for four weeks).
  - **Stored as a status.** Proposed: a `parked` value of
    `book_status.status`, beside 1.21's `unlisted` (no CHECK, no migration),
    added to `SETTABLE_STATUSES`. *Park* sits on the status control, the book
    sheet and the master-list row, for a book that is `to_read`, `reading` or
    `listening` (1.23). **Stop and ask at plan time** (a new status meaning
    and a column): the date it was parked, proposed `book_status.parked_on
    date`, written by `saveBookStatus` on entering `parked` and cleared on
    leaving it. Whether it was parked mid-read is derived: a `started_on`
    (1.17) with no finish since.
  - **Out of the way.** Parking takes the book out of its plan through 1.7's
    helpers (its quarter closes up) and off 5.14's listen queue, in one
    transaction with the status; Undo restores the status, the period and the
    exact position. `to_read_level` reads only `to_read`, so a parked book is
    on no plan rail, capacity sum, dashboard slot or status-screen tab, and in
    none of 2.10b's suggestions; the progress views count it unread, as they
    count Unlisted. Search finds it tagged *Parked* (1.22), and the master
    list gains a *Parked · N* chip.
  - **The review.** `/parked` lists every parked item, books first, then each
    medium's as it lands, oldest parked first, each with *Parked 4 months*.
    Each book row has three verbs, each one write with Undo: **Keep parked**;
    **Plan…** (2.3's picker: a quarter, a year, On deck or Someday), or for a
    book parked mid-read **Pick it back up** (back to `reading`); and
    **Unlisted**. *Done reviewing* records the review, whatever is left
    parked.
  - **When it is due.** A Settings row (2.0), *Review parked items: monthly ·
    quarterly · never*, default quarterly. The review is due when something is
    parked and the last review is older than the cadence. Proposed:
    `reading_settings.parked_review` (with a CHECK) and
    `reading_settings.parked_reviewed_on date`. **Stop and ask at plan time**
    (two columns).
  - **The reminder is in the app** (owner, 2026-11-02). When the review is
    due, the books dashboard's rollup slot (2.2) gains a grey line, *Review 9
    parked →*, with no nudge copy, and the Inbox lists one *Parked review* row
    at its top until it is done. No push notification. The email is 7.6's,
    which carries the same line when it lands.
  - **Not drawn yet.** The mockup gains `/parked`, the *Park* verb on the
    status control and the dashboard line, at phone, tablet and desktop
    widths, before they are built; `design/mockups-index.md` lists them.
  - *From 6.23 (2026-11-24, D-177):* the parked review covers every medium, one
    group each, on one cadence (D-182, frames F1–F4 in
    `design/MR-F-Unbuilt-1.dc.html`). Each medium's own entry adds its group
    (8.8, 9.3, 10.3).
  - **Check (proposed):** `npm test`: parking the 2nd of 3 books in 2027 Q1
    writes `parked`, removes its plan row and leaves Q1 at ordinals 1–2, and
    Undo restores `to_read` at position 2. A parked book is absent from
    `to_read_level`, `plan_period`, the three status-screen tabs and 2.10b's
    suggestions, and present under the master list's *Parked* chip and in
    search tagged *Parked*; a series with one read and one parked book reads
    `1 / 2`. With a monthly cadence, one parked book and a last review 40 days
    ago, the review is due; with nothing parked it is not; *Done reviewing*
    makes it not due. In the browser (0.11), the review's *Plan…* opens 2.3's
    picker, *Unlisted* writes `unlisted` and Undo puts back `parked`, and the
    dashboard line shows only when the review is due. Nothing on the
    dashboard or the review resolves to `--danger`.
- ☐ 5.16 **Parked runs** · S. Owner intake, 2026-11-02; D-105. Depends on
  5.15 (the review), 1.10 and 5.69 (the table). A comics run parks as a book does: it leaves In
  flight, even partly read, and the Up next queue, and comes back in 5.15's
  review.
  - **Stored per run, never on an issue or a placement:** a `parked` row in
    5.69's `run_put_away`, which holds stopped runs too (D-286, in place of the
    `run_parked` table first proposed here). 5.69 comes first and makes the table.
    A run's state stays derived (`run_state`, `run_queue_state`); parked is a
    filter over it, and no read state changes.
  - Parking a queued run deletes its `run_queue` row and closes up the order
    in the same transaction; Undo restores the position (the queue's rule
    that only the user removes a row holds: parking is the user's act). A
    parked run is out of the comics dashboard, the telescope's offers and
    1.9's three tabs; its run page reads *Parked since Mar 2027 · Unpark*.
  - **The review's comics verbs:** **Keep parked**; **Up next** (the end of
    the queue); and **Off the list**, which unparks it unqueued. The run stays
    in the catalog with every read: comics have no Unlisted, because the
    catalog is the list.
  - For the plan gate: whether marking an issue read in a parked run unparks
    it (proposed: yes, with the toast *Unparked Hickman FF* and its Undo).
  - **Check (proposed):** parking queued run #2 of 3 writes one `parked`
    row and leaves the queue at 1–2, and Undo restores it at 2. A partly read
    parked run is on none of 1.9's tabs and is in the review. *Off the list*
    deletes that row and leaves `issue_progress` unchanged. The
    export test passes with `run_put_away`.

- ☑ 5.17 **What you own: physical copies and audiobooks** · M. Owner intake,
  2026-11-05 (owner: *clarify physically owned vs ebook library so I can track
  books I physically own*; asked, the owner chose a per-book toggle, with the
  ownership type in the book's details and a way to view the physical library).
  D-121. Depends on 2.2e, 1.4 and 1.21; 3.5 for the sheet.
  - **Stored as a fact about your copy.** Proposed: `physical_copies(book_id
    PRIMARY KEY → books.id)`, a row meaning you own one, no `user_id` (D-91), in
    `src/db/export-tables.ts`. **Stop and ask at plan time** (a new table). The
    ebook side is derived from `books.calibre_id` (D-90), never stored (hard rule
    2). Formats are not recorded: paperback or hardcover doesn't change anything
    the app does.
  - **The toggle.** *I own a physical copy* in the book's row menu in the
    Library, and on 3.5's sheet. One write with an undo.
  - **In the details.** 3.5's sheet says what you own: *Physical*, *Ebook*,
    *Physical · Ebook*, or nothing. Until 3.5, the Library row's grey sub-line
    says *Physical* for a book with a copy.
  - **The physical library is a filter.** The Library gains an *Owned* filter,
    *Physical · Ebook*, in the URL, combining with every other filter and sort
    (D-110). `/books/list?owned=physical` is the screen, reached by a chip.
  - **Marking many.** *Paste a list* gains a *Physical copy* destination: a
    matched book gets its row, and a new one is created at Unlisted (1.21) with
    its row; one Undo removes what the paste added.
  - It doesn't touch the plan, capacity or status. Comics already have 5.10's
    *Collected*, which stays separate.
  - **Not drawn yet.** The mockup's `blist`, `add` and sheet frames gain these
    before they are built.
  - *Amended 2026-11-08 (D-132), and pulled ahead of 1.26:* audiobooks you
    own are recorded too, and the bullets above read for both formats.
    Proposed: `owned_copies(book_id → books.id, format)`, primary key both,
    `format IN ('physical', 'audio')`, no `user_id`, in
    `src/db/export-tables.ts`, replacing `physical_copies`. **Stop and ask at
    plan time** (a new table). A book can have neither, either or both,
    whatever its status: owning an audiobook is not listening to it (1.23).
    The row menu has two toggles, *I own it on paper* and *I own the
    audiobook*; the sub-line and the sheet say *Physical*, *Audiobook* and
    *Ebook* as they apply; the *Owned* filter is *Physical · Audiobook · Ebook
    · Not owned* (none of the three); *Paste a list* gains a destination for
    each format. 4.4 writes the formats to Calibre's `#owned` column.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    each toggle writes one `owned_copies` row with its format, Undo removes
    it, and the export test passes with the table. *Physical* lists only books
    with a `physical` row, *Audiobook* only books with an `audio` row, *Ebook*
    only books with a `calibre_id`, and *Not owned* only books with none of
    the three; a book with several is in each; a soft-deleted book is in none;
    each combines with a status filter and a sort, and the choice survives a
    reload. Pasting three lines to *Physical copy*, two matched and one new,
    writes three rows and one `unlisted` book, and Undo removes all of it.
    Screenshots at 360px and 1280px.
- ☑ 5.17b **Own it from Search and By hand** · S. *From TASK-094 (5.17,
  PR #268):* the owner chose, at its plan gate, to give *Physical copy* and
  *Audiobook* to *Paste a list* only and to bring them to the other two add
  modes here. Depends on 5.17.
  - **The destinations.** *Add to* keeps the two chips in *Search* and *By
    hand* instead of going back to Someday (`switchTo` in
    `src/components/AddBooks.tsx`). A library result gets its `owned_copies`
    row, whatever its status. A Hardcover result or a typed book that the
    library lacks is created at Unlisted (D-152) with its row. Each result's
    button says *Add to Physical copy*. `addBook` stops throwing on the owned
    destination and goes through `writeDestination`'s owned branch.
    `POST /api/books` accepts it (`parseDestination`'s `{ owned }`), and the
    undo is `undoOwned`, as the paste's is.
  - **The paste check knows what you own.** `bookMatches` (the dry run) says
    which formats a matched book already has, so the review says *Already
    owned on paper* and *Add N books* counts only the rows it will write.
    Today a paste to *Physical copy* counts a book that already has the row,
    and the toast then counts fewer (spec review, PR #268).
  - **While there.** `undoInside` (Someday, On deck, a year or quarter, a
    shelf) refuses a book it created that 4.4's sync has linked since
    (`calibre_id` set), as `undoOwned` does. Removing the book would make the
    sync skip it for good (schema review, PR #268).
  - **Not drawn yet.** The mockup's `add` frame gains a result row's *Add to
    Physical copy* before it is built.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    with *Physical copy* chosen, Search's *Add to Physical copy* on a library
    book with a status writes one `physical` row and changes no status. On a
    Hardcover result, and on a typed book the library lacks, it creates one
    `unlisted` book with its row. Undo removes exactly what each add wrote,
    and leaves a row the book had before. A paste whose matched book already
    has the row counts it as already owned. Undoing an add to Someday whose
    created book has since gained a `calibre_id` answers 409 and changes
    nothing. Screenshots at 360px and 1280px.

- ☑ 5.18 **A Parked book stays out of the plan and the listen queue, through
  every undo** · S. *From TASK-127 and TASK-111 (5.15, PR #304, PR #311;
  schema reviews):* 5.15's invariant is that a Parked book is in no plan
  row and not in `listen_queue`. The forward writes keep it (`saveBookStatus`
  under the status-row lock, `queueListen` refusing a Parked book), but four
  undos can break it. Depends on 5.15.
  - **The listen queue.** `undoInside` (an add's undo) and `undoBookStatus`
    with `prior.status = 'parked'` put a book back to Parked while a
    `listen_queue` row written since (it was To read) stays. `/parked` makes
    this reachable from a screen (TASK-111): *Plan…* or *Unlisted*, then
    *Queue to listen* on that book, then the verb's Undo. `restoreListen` (a
    queue *Remove* undone after the book was parked) queues a Parked book.
    Decide for each whether it takes the book off the queue (under
    `lockListen`) or refuses, and say so in `.claude/rules/schema.md`.
  - **The plan.** `undoMoveIn` (`src/db/writes.ts`) refuses only a book gone
    `unlisted`, so it can put a plan row back under a book parked since:
    refuse `parked` too.
  - **The lock.** `undoBookStatus` reads the book's status and its plan rows;
    check it takes `lockBook` on the book row, as `saveBookStatus` does, so an
    undo of a park racing an add that unparks and plans the same book can't
    leave it in two periods.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: plan a Parked book from the review to 2027 Q1, queue it to
    listen, and undo the plan: the book is `parked` with no `reading_plan` row
    and no `listen_queue` row, or the undo answers 409 and changes nothing.
    The same for an *Unlisted* from the review and its undo. Undoing a queue
    *Remove* after the book was parked leaves it off the queue. Undoing a plan
    move after the book was parked answers 409 and writes no plan row.

- ☑ 5.19 **A series whose id isn't the slug of its name is reachable by hand** · S.
  *From TASK-142 (5.9b, PR #347):* By hand finds a series by the slug of its
  name (`seriesOf` in `createBooks`, `src/db/writes.ts`), but the Calibre sync
  mints `<slug>-x` when two series names share a slug (`freshId`,
  `src/db/calibre-sync.ts`). Such a series can't be reached by typing its name,
  nor by a series page's gap row *Add* (5.9b links to it by name), and an add
  lands in the other series (or makes a new one). Older than 5.9b. Depends on
  5.9b.
  - **Resolve the name, not its slug.** *Series* resolves to the series whose
    name matches (case-insensitively, after the same trimming as the write),
    not to `slug(name)`; two series with one name are told apart by the author
    or are refused with a reason under the field. Decide which, and say so in
    `.claude/rules/schema.md`.
  - **The gap row names the series it came from.** A gap row's link carries
    the series' id as well as its name (`handHref`), and By hand adds to that
    series, so a series with a minted `-x` id is reached from its own page.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: a series *Foo* (id `foo`) and a series *Foo.* (id `foo-x`,
    which slugs to `foo` too), each with a gap at #3. A By hand add opened
    from `foo-x`'s gap row lands the book in `foo-x` at #3 and none in `foo`;
    the same from `foo`'s lands in `foo`. Typing *Foo.* in By hand with no id
    lands the book in `foo-x` and creates no third series. Two series both
    named *Foo*, with no id given, are refused with a reason under *Series*
    or land in the one whose author matches, as the decision recorded in
    `.claude/rules/schema.md` says (the owner picks the branch before this
    is built).

- ☐ 5.20 **To read someday: the series and the books, on one list** · M.
  Owner intake, 2026-12-01, at the
  books cutover (TASK-061): *a bunch of series I want to read at some point;
  I'll probably build this into a feature in the app.* The old To-Read tab
  named about 184 series (*First Law - Joe Abercrombie*, *Bloodsworn Saga -
  John Gwynne*). A series isn't a book, so 1.27's `create` and `link` don't
  fit them, and the owner decided `drop` on every `wishlist_review.csv` row
  before the final load. The lines stay in that file, `reason = series` with
  `raw_entry` as typed, for this entry to start from. Not a cutover gate.
  Depends on 5.9 (series pages) and 1.15 (follows).
  - *Owner intake, 2026-12-04 (D-210):* *some way to mimic my To-Read tab,
    which includes series I want to read at some point (or single books).*
    So the list is the old tab again, on one page: the series you mean to
    start **and** the single books you mean to read someday. The single
    books are Someday's (1.7's derived level, To read with no plan row,
    D-37), so nothing new is stored for them. Someday books of one series
    are one line under the series' name (*Bloodsworn Saga · 3 books*) that
    opens to them in series order; a listed series with no book in the
    Ledger yet reads *No books added yet*. From any line a book can be
    planned (2.3's picker) or started (5.30's verb). **Settled
    (owner, 2026-12-31, D-296):** a page of its own, `/books/to-read`,
    reached from the books nav and from the Library's *To read → Someday*,
    in an order of its own set by hand, as the tab's was. So a line's place
    is stored, a single book's too.
  - **Not drawn yet.** The mockup gains the list, at phone, tablet and
    desktop widths, before it is built; `design/mockups-index.md` lists it.
  - **A series you mean to start, before any book of it is in the Ledger.**
    Add one by its name and author, and see the list on its own: what's
    there, the order you'd take them in if any, and a way to start one
    (book 1 to Someday or a plan level, through the add flows). The
    storage is Claude's choice, approved with its plan (D-296): a `series`
    row with no books and a follow state, or a new table (no `user_id`,
    D-91; in `src/db/export-tables.ts`).
  - **The old list isn't imported** (owner, 2026-12-31, D-296: *no script,
    I can do it by hand*). The owner adds the series they still want from
    `etl/data/wishlist_review.csv` with the page's own *Add a series*.
  - A series already in the Ledger (a book of it there) is followed instead,
    as 1.15's follows do. A series' own entry leaves the list when its first
    book arrives; from then its Someday books hold its line.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: adding *First Law* by Joe Abercrombie
    puts one entry on the list and no `books` row; starting it puts *The
    Blade Itself* at Someday, removes the series' own entry, and lists the
    book under *First Law*. A Someday book with no series is
    listed on its own, two Someday books of one series are one line naming
    the series, and a book planned for 2027-Q1 or On deck is not listed. In
    the browser (0.11) at 390 and 1280px, the series line opens to its books
    in series order, a book's *Plan…* opens 2.3's picker, and axe passes.

- ☑ 5.21 **The quarter and year you're in count only the time left** · S.
  Owner intake, 2026-12-01, at the books cutover (TASK-061): *Planned Q4
  2026 on 12/1 and it still shows 760k left; it should be less since there is
  less time.* `plan_capacity` (`etl/views.sql`) gives a quarter a quarter of
  the year's capacity (45 × 185 × 365 ÷ 4 ≈ 760k) whatever the date, so a
  quarter planned with a month to go offers three months of room, and the
  plan sheet's budget line and *Fits the room left* follow it. Not a cutover
  gate. Depends on 2.1, 2.10b.
  - **The period you're in counts from today.** For the current quarter and
    year, capacity is the days left, today included (the Eastern day, as
    `today()`), × minutes a day × words a minute; a book already read counts
    against none of it. Past periods and later ones are as today. Decide at
    plan time whether the view reads today itself or the caller passes it, as
    `planSuggestions` does; the change amends D-37, so it gets a decisions
    row.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with 45 minutes, 185 words a minute and today 2026-12-01,
    2026-Q4 with nothing planned has 31 × 45 × 185 = 258,075 words of room,
    and 2026 the same; 2027-Q1 has 759,656, as before; a book read on
    2026-11-15 and planned in 2026-Q4 takes nothing from that room, and a
    to-read one of 100,000 words leaves 158,075.

- ☑ 5.22 **The plan opens on the quarter you're in** · S. Owner intake,
  2026-12-01, at the books cutover (TASK-061): *Reorder quarters based on
  current date.* `/books/plan` draws this year's quarters Q1 to Q4, so in
  December three finished quarters come before the one you're planning. Not
  a cutover gate. Depends on 2.3.
  - In the year you're in, the quarter you're in comes first, then the later
    ones; the quarters already over fold into one closed group below them
    (*Earlier this year*), a button that opens them in order. Other years
    are drawn as today.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 390 and 1280px, with today 2026-12-01: the 2026
    plan shows Q4 first and Q1–Q3 behind a closed *Earlier this year*
    button that opens them in order, with `aria-expanded` following; the
    2027 plan shows Q1–Q4 in order; axe passes.

- ☑ 5.23 **The plan sheet finds a book by its series or universe** · S. Owner
  intake, 2026-12-01, at the books cutover (TASK-061): *When planning, search
  author, series, title.* The plan sheet's search (`planSearch`,
  `src/db/queries.ts`, task 2.10c) matches a book's title or author only. Not
  a cutover gate. Depends on 2.10c.
  - It matches the series' and the universe's names too. A match on a series
    lists its books in series order; title matches still come first.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: searching *Stormlight* lists the to-read books of *The
    Stormlight Archive* in position order; *Cosmere* lists the to-read books
    in that universe; a title and an author still match as before; a Read
    book is still not listed.

- ☑ 5.24 **A Library search finds every book** · S. Owner intake, 2026-12-01,
  at the books cutover (TASK-061): *Right now it only searches On deck. I
  should be able to find every book from this screen.* `/books/list` keeps the
  status, To read level, genre and owned filters on `?q=`, so with *To read →
  On deck* chosen a search finds only On deck books. Not a cutover gate.
  Depends on 1.22, 2.2e.
  - Typing a search searches the whole Library: every status, Unlisted and
    Parked included, as a search shows them today. The filter chips stay; one
    tapped with a search in the box narrows its matches. Clearing the search
    puts back the filters it replaced.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 390 and 1280px: on `/books/list` with *To read
    → On deck* chosen, typing the title of a Read book lists it; tapping
    *Read* then keeps it and *To read* drops it; clearing the search shows
    *To read → On deck* again; axe passes.

- ☑ 5.25 **A new shelf opens, and adding to a shelf comes back to it** · S.
  Owner intake, 2026-12-01, at the books cutover (TASK-061): *When creating a
  new shelf, go to that new page. After adding books to a shelf, an easy way
  to get back to it.* *+ New shelf* (`NewShelf.tsx`) refreshes the Shelves
  list after `POST /api/shelves`; a shelf page's *+ Add to shelf* opens Add
  books, which has no way back to the shelf. Not a cutover gate. Depends on
  5.1.
  - Creating a shelf goes to its page. Add books opened from a shelf names
    it and offers *Back to <shelf>* after each add.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 390 and 1280px: *+ New shelf*, a name, *Create*
    lands on `/books/shelves/<id>` with its empty state; *+ Add to shelf*,
    one book added from Search, then *Back to <shelf>* lands on the shelf,
    which lists it; Back from the shelf goes to Shelves; axe passes.

- ☑ 5.26 **Plan a reread** · M. Owner intake, 2026-12-01, at the books cutover
  (TASK-061): *Allow read books to be planned (reread); make it easier to add
  a read book to a future plan from the Library.* *Plan for…*
  (`BookRowMenu.tsx`) is offered on a To read book only, and the plan sheet's
  search and suggestions leave out a Read book. Not a cutover gate. Depends on
  2.3, 1.5.
  - **Stop and ask at plan time:** how a planned reread is stored (`book_status`
    holds one status, and a Read book's must stay Read with its rank); how
    it counts against capacity (`plan_book_words` counts a read book by its
    text reads); how the rail, Status and the dashboard show it; and how
    finishing it writes the second read (`read_events.reread_of`, 1.5) and
    takes it out of the plan.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: a Read book planned in 2027-Q2 is listed there and its words
    count against it once; marking it read again writes a second
    `read_events` row with `reread_of` set and leaves no plan row; its first
    read, finish date and rank are unchanged. In the browser at 390px, *Plan
    for…* is in a Read book's `⋯` in the Library.

- ☑ 5.27 **Say when the quarter you're in won't fit the time left** · M.
  Owner intake, 2026-12-02: *Warning when falling behind in plan.* Nothing
  says so today: the dashboard's *This quarter* strip (2.2) reads *3 of 7
  read · 615k planned · 760k a quarter* whatever the date, and 2.7's amber
  card is for a year planned past its capacity, not for a quarter running
  out of days. Once 5.21 counts only the time left, the numbers exist. Not a
  cutover gate. Depends on 5.21, 2.2, 2.7.
  - **When.** The quarter you're in has more words still to read (its books
    not Read, Stopped or Parked) than your pace reads in its days left, as
    5.21 counts them.
  - **Where and how.** One amber line under the dashboard's *This quarter*
    strip and on the plan page's quarter: what is left against what fits
    (*172k left to read, about 98k fits by 31 Dec*), never red (rule 6), and
    the word *behind* stays off both screens as 2.2 and 2.10b say; the owner
    can lift that at plan time. It offers a choice, because amber clears when
    you decide (`.claude/rules/ui.md`): *Move the rest…* opens 2.7's sheet on
    the quarter (the books past what fits are its last-ranked, D-37), and
    *Keep it* settles it to grey for the rest of the quarter.
  - **Stop and ask at plan time:** where *Keep it* is kept. 2.7's
    `plan_acceptance` is per year, so a quarter's is a new row or a new
    column: a schema change.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with 45 minutes, 185 words a minute and today 2026-12-01,
    2026-Q4 holding 300,000 words to read raises the warning with 258,075
    fitting, and holding 200,000 does not; a Read book in the quarter adds
    nothing to what is left. In the browser (0.11) at 390 and 1280px: the
    line is under the strip and on the plan page's Q4, resolves to
    `--blocked` and never `--danger`, contains no *behind*; *Keep it* turns
    it grey and a reload keeps it grey; *Move the rest…* opens the rebalance
    sheet on 2026-Q4; axe passes.

- ☑ 5.28 **Add a book from Coming out** · S. Owner intake, 2026-12-02: *Add
  to coming out from coming out page.* `/books/releases` has no add control
  once it lists a book, and its empty state's *Add a book* goes to
  `/books/add` on its default destination, so a release date means choosing
  *Coming out* again. Add books already takes a *Coming out* target (5.7,
  `AddBooksButton`'s `target`). Not a cutover gate. Depends on 5.7, 1.4c.
  - The page header gains *Add a book*, opening Add books as a sheet over the
    page with *Coming out* chosen and its date field shown. The empty state's
    *Add a book* opens the same sheet. A book added lists under its group
    without a reload, and the toast's Undo takes it off again.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 390 and 1280px: on `/books/releases` with books
    listed, *Add a book* opens the sheet with *Coming out* pressed and the
    release date field shown; a book added By hand with a date next month
    lists under that month once the sheet closes, and Undo removes it; with
    nothing listed, the empty state's *Add a book* opens the same sheet, not
    `/books/add`; focus returns to the button; axe passes.

- ☑ 5.29 **More than one book in hand: the dashboard shows them all** · S.
  Owner intake, 2026-12-02: *Can I be reading multiple books at once?* You
  can: status is per book, any number can be Reading or Listening, and *In
  flight* lists every one (1.9, 1.23). The books dashboard draws only one:
  Now is `booksInHand`'s first, the most recently started (2.2), and the
  others appear nowhere on it. The comics hero has *Also reading* for this
  (STYLE_GUIDE §14.1, D-40). Not a cutover gate. Depends on 2.2.
  - With two or more in hand, Now gains *Also reading* as the comics hero
    draws it: one row naming the others in `booksInHand`'s order, each a link
    to its book sheet, a Listening one with its headphones glyph, and *All in
    flight* to `/books/status?tab=inflight`. With one, no row is drawn. The
    thumb bar's verbs still act on Now's book.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 390 and 1280px: with two books Reading, started
    1 Dec and 20 Nov, and one Listening, Now is the 1 Dec book and *Also
    reading* names the other two, the Listening one with its glyph; a name
    opens its sheet and Back returns to the dashboard; *All in flight* opens
    In flight; with one book in hand no *Also reading* is drawn; axe passes.

- ☑ 5.30 **Start a book in one tap from the Library** · S. Owner intake,
  2026-12-02: *Ability to set reading very easily for library or search.* A
  Library row's status sits behind its badge: tap it, then *Reading*, then
  Save or Esc on *Started* (1.17b, D-131). Search (6.1) isn't built. Not a
  cutover gate. Depends on 1.17b, 1.22.
  - With a search typed (`?q=`), a To read or Unlisted row shows *Start
    reading* at its end (44px on the phone, as Coming out's *Got it*), and
    every To read and Unlisted row's `⋯` offers *Start reading* and *Start
    listening*. One tap saves the status with today's start and no date
    step; the toast says so and offers *Change date* (the *Started*
    control) and Undo. That is a second way in beside D-131's, which asks
    the date at once: a decisions row at plan time. 6.1's book results carry
    the same verb when it lands.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 390 and 1280px: on `/books/list?q=<a To read
    book's title>`, one tap on its *Start reading* makes the badge
    *reading*, stores today as an exact start, and lists the book under In
    flight → Reading; Undo puts it back To read with no start; *Change date*
    opens *Started* on *Today*; a Read row shows no button; without a
    search, a To read row's `⋯` holds *Start reading* and *Start listening*
    and the second lists it under Listening; axe passes.

- ☐ 5.31 **The plan sheet's search label names what it searches** · S. From
  5.23 (TASK-170, PR #400). The box still reads *Title or author*, and
  `PlanBody`'s doc comment (`src/components/PlanSheet.tsx`) says the same,
  though it now finds a book by its series or universe too. The mockup's
  frame is redrawn in the same PR. Not a cutover gate. Depends on 5.23.
  - *From TASK-294 (5.58, PR #507):* the frames of the whole sheet already
    draw this label; only the frames of today's sheet, above them, still read
    *Title or author*.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 390 and 1280px: on `/books/plan`, *Plan this
    quarter…* shows its search box labelled *Title, author, series or
    universe*; typing a series' name there lists its books under *Matches*;
    axe passes.

- ☑ 5.32 **Show a planned reread in Up next** · S. From 5.26 (TASK-173,
  PR #403, D-206). A planned reread is a Read book with a
  `reading_plan.reread` row: it counts against its quarter and the plan
  page and rail draw it, but the dashboard's *Up next in Qn* shelf
  (`quarterShelf`, which is also *Between books*' offer and what
  `keepGoing` leaves out) and the status screen's Up next tab
  (`booksUpNext`) list `to_read` books only, so a reread planned for the
  quarter you're in is missing from both. Not a cutover gate. Depends on
  5.26.
  - *From TASK-220 (5.39, PR #431):* 5.39 lists a reread On deck through
    `listed_level` (`to_read_level`'s rows plus a Read book's reread On deck);
    the quarter rows here could read it the same way. A Read book set to DNF,
    To read or Unlisted keeps its reread row: hidden but holding an ordinal (a
    reorder of the shown rows can then refuse), and under To read it shows as
    a plain To read book. Taking the reread row out on any move off Read
    belongs with showing rereads here.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: a Read book with a reread planned in the quarter you're in
    is listed by `quarterShelf` and `booksUpNext` at its place in the
    quarter's order, marked a reread, and is not counted in Someday. In the
    browser (0.11) at 390px, the books dashboard's *Up next* and
    `/books/status`' Up next show it tagged *Reread*.

- ☑ 5.33 **Rank On deck** · M. Owner intake, 2026-12-04: *on deck and always
  be ordered* (D-210, **amends D-37**, which left On deck unordered on
  purpose). Once 5.34 makes each quarter's plan from On deck, its order says
  what comes next. Today the dashboard lists On deck by title (`onDeck`) and
  Status → *Up next* by series, then title (4.5b). Not a cutover gate.
  Depends on 1.7, 1.9, 4.5b.
  - **One order, kept like a quarter's.** On deck rows carry
    `reading_plan.ordinal`, contiguous from 1, under the same
    `reading_plan_quarter_order` uniqueness. A book put On deck (the add
    sheet, 2.3's picker, 2.7's *Move it to On deck*, 5.15's review, *Plan
    for…*) joins the end; one that leaves closes the gap, through 1.7's
    helpers, each with an exact Undo. **Stop and ask at plan time** (a
    constraint change, with a down file and the up → down → up test):
    `reading_plan_ordinal_check` allows an ordinal only on a quarter row,
    and would allow one on `on_deck` too, leaving it NULL only on a bare
    year. Also the starting order for the books already On deck: proposed,
    series then title, as Status → *Up next* lists them today.
  - **Reordered where a quarter is.** Status → *Up next*'s On deck group
    gains the quarter's controls (1.9: the drag handle and the ⋯ menu's
    *Move to top · Move up · Move down*). With a
    4.5b genre chip chosen, the rows keep the one order and no reorder
    control shows, because a move within a filtered list is ambiguous. Inside
    each of 4.5b's genre sections, books run by rank.
  - **Read in rank order everywhere it is listed:** the dashboard's On deck
    (2.2), the Library's `sort=plan` (2.2e), 2.10b's *On deck* suggestion
    group, and 5.34's planning step.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: three books put On deck in turn hold ordinals 1–3; moving
    the third to first leaves them at 1–3 in the new order; moving the
    second into 2027-Q1 leaves On deck at 1–2, and Undo puts it back second;
    a bare-year row with an ordinal is still refused; after up → down → up
    On deck is 1…N. `onDeck` returns rank order. In the browser (0.11) at
    390 and 1280px: the Up next tab's On deck group reorders with *Move
    up*, and after a reload the dashboard's On deck lists the new order;
    with a genre chip chosen no reorder control shows; axe passes.

- ☑ 5.34 **Plan one quarter at a time: the next opens two weeks ahead** · M.
  Owner intake, 2026-12-04 (D-210): *plans for future quarters (besides
  current) are closed until a certain point, then I get a notification to
  make the plan.* The owner chose a set number of weeks before the current
  quarter ends (default 2), and a reminder that stays until the plan is
  made. Today 2.3's picker offers every quarter of the next five years. Not
  a cutover gate. Depends on 5.33, 2.0, 2.3, 2.10b and 5.15 (the in-app
  reminder's pattern, D-105).
  - **Which quarters are open:** the quarter you're in, and the next one
    from N weeks before its first day (Eastern days, D-67). With
    N = 2 and today in 2026-Q4, 2027-Q1 opens on 18 Dec. Every later
    quarter is closed; bare years, On deck and Someday stay open. Whether a
    quarter is open is derived from today and the setting, never stored.
  - **Nothing goes into a closed quarter.** Every write that sets a quarter
    goes through one check, and the API refuses a closed quarter with a
    reason: 2.3's picker and Move, 1.4c's add sheet, 2.8's quarter buttons,
    2.7's moves and *Even out the quarters*, 2.10's drag, 2.10b's sheet,
    *Plan for…*. In the picker a closed quarter's chip is `aria-disabled`
    with *Opens 18 Mar*. On the plan page and the rail, a closed quarter
    that holds nothing is a summary row with the same text, and takes no
    drop.
  - **The setting.** A Settings row (2.0): *Open the next quarter: N weeks
    before* (0 means on its first day), default 2. **Stop and ask at plan
    time** (a column): proposed `reading_settings.plan_opens_weeks smallint
    NOT NULL DEFAULT 2`, with a CHECK of 0–12.
  - **The reminder stays until the plan is made.** When the next quarter
    opens, the books dashboard's rollup slot gains a grey line, *Plan Q1
    2027 →*, and the Inbox lists a *Plan Q1 2027* row at its top, as 5.15's
    review does: no push (D-105), no nudge copy, never red. Both open
    2.10b's sheet on that quarter, with the *On deck* group first in 5.33's
    rank. The sheet gains *Done planning*, which records the quarter as
    planned and takes away the line and the row; an empty plan is allowed.
    If the quarter starts unplanned, the line stays. **Stop and ask at plan
    time** (a new table): where *Done planning* is kept. Proposed
    `quarter_planned(period PRIMARY KEY, planned_at)`, like 5.27's
    `quarter_keep`, with no `user_id` (D-91), and in
    `src/db/export-tables.ts`.
  - **Books already in a quarter that is now closed.** **Stop and ask at
    plan time** (moving them rewrites `reading_plan` rows). Proposed: they
    stay where they are, drawn and counted as today, and nothing joins them
    until the quarter opens.
  - **Not drawn yet.** Before they are built, the mockup gains the closed
    chip, the closed summary row, the dashboard line and the Inbox row, at
    phone, tablet and desktop widths; `design/mockups-index.md` lists them.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with N = 2 and today 2026-12-01, 2026-Q4 is open and
    2027-Q1 is closed, opening 2026-12-18; on 2026-12-18, 2027-Q1 is open
    and 2027-Q2 is not; with N = 0, 2027-Q1 opens 2027-01-01. A write
    placing a book in 2027-Q2 is refused with its reason and writes nothing,
    while `2027` and On deck are accepted. With today 2026-12-18 and 2027-Q1
    not planned, the reminder is due; *Done planning* makes it not due, and
    its Undo makes it due again. In the browser (0.11) at 390 and 1280px:
    the picker's 2027-Q2 chip is disabled and reads *Opens 18 Mar*; the
    dashboard line opens the plan sheet on 2027-Q1 with *On deck* first;
    nothing resolves to `--danger`; axe passes.

- ☑ 5.34b **The rebalance sheet draws the quarters that aren't open yet** · S.
  From TASK-212 (5.34, PR #418; D-210, D-211). TASK-211 drew closed quarters
  on the picker, the plan page, the rail and *Place them*, and TASK-212 on
  the planning sheet's year chips. Two places still offer a closed quarter,
  and the server refuses both (TASK-209): the rebalance sheet's *Into the
  next quarter* (while the next quarter is closed) and *Even out the
  quarters* (a year with a closed quarter). Draw them as the picker does:
  `aria-disabled` with *Opens 18 Mar*, from the `opensOn` the sheet's
  payload carries (`closedUntil`, `src/lib/plan-open.ts`). What *Even out
  the quarters* does with a closed quarter (spread over the open ones only,
  or say why it can't) is for the plan to settle with the owner.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with N = 2 and today 2026-12-01, the rebalance sheet's
    *Into the next quarter* is `aria-disabled` and reads *Opens 18 Dec*, and
    pressing it sends no request; on 2026-12-18 it is enabled. No request the
    sheet sends names a quarter that is closed on its day. In the browser
    (0.11) at 390 and 1280px: the disabled option shows its day; nothing
    resolves to `--danger`; axe passes.

- ☑ 5.35 **Close a quarter: carry what you're reading, decide the rest** · M.
  Owner intake, 2026-12-04 (D-210): *automatically move books to next
  quarter at end (or a process to determine if they should be moved,
  definitely currently reading).* The owner chose: a book in hand moves on
  its own, and every other unread book is decided. Today a finished
  quarter's unread books stay in it, folded under *Earlier this year*
  (5.22), and count against nothing current. Not a cutover gate. Depends on
  5.34, 5.33, 5.15 and 5.22.
  - **What carries.** When a quarter ends, its books that are Reading or
    Listening (1.23), and a planned reread being read (5.26), move into the
    next quarter in their old order. Read and Stopped books stay where they
    are: a read book's row says where it was read. **Stop and ask at plan
    time** (it rewrites `reading_plan` rows without a tap, and nothing in
    the app runs on a schedule today): how the move runs. Proposed: the
    first request on or after the new quarter's first Eastern day runs it
    once, in one transaction, and running it again changes nothing; the
    dashboard then says *2 books carried into Q1 2027*, with Undo. The other
    way is a scheduled job. Also whether carried books go to the top of the
    next quarter or its end (proposed: the top, ahead of what was planned
    there, because they are in hand).
  - **What is decided.** Each other book left in the quarter (To read, not
    started) is listed for a choice, each one write with Undo: **Next
    quarter** (joins its end), **On deck** (joins its end, 5.33),
    **Someday** (the plan row goes, the status stays) or **Park** (5.15).
    Until it is decided, a book stays in the old quarter.
  - **Where.** One review, due from the new quarter's first day while any
    such book is left: a rollup-slot line, *Close Q4 2026: 3 books left →*,
    and an Inbox row, as 5.34's reminder has. Both open a sheet listing the
    carried books (each with Undo) and the books to decide. When 5.34's
    *Plan Q1 2027* is due too, the two are one step: the plan sheet opens
    with *Left from Q4* first. A book moved to the next quarter counts
    against it as soon as it moves (5.21, 5.27).
  - **Not drawn yet.** Before they are built, the mockup gains the line,
    the sheet and the *carried* toast at phone, tablet and desktop widths.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with today 2027-01-01, a 2026-Q4 holding Reading A third,
    Listening B fifth, a Read C and To read E and F, and a 2027-Q1 holding
    G and H: running the close puts A, B, G and H in 2027-Q1 at 1–4 and
    leaves C, E and F in 2026-Q4; running it again changes nothing; its Undo
    restores both quarters exactly. The review is due and lists E and F;
    deciding E *Next quarter* puts it fifth in 2027-Q1, F *Someday* removes
    its plan row and leaves it To read, and then the review is not due. In
    the browser (0.11) at 390 and 1280px: the dashboard line opens the
    sheet; each verb's Undo puts the book back in 2026-Q4; nothing resolves
    to `--danger`; axe passes.

- ☐ 5.35b **A planned reread left in a quarter that ended is reviewed too** · S.
  From TASK-214 (5.35, PR #420; D-210). A Read book's planned reread that
  hasn't been started (`status = 'read'`, `reread = true`) in the quarter
  that ended is neither carried (it isn't in hand) nor listed to decide (it
  isn't To read), so it stays there for good, under *Earlier this year*. D-210
  says each other unread book is decided: list it in the review with the same
  verbs, but not *On deck* (it takes no reread, 5.26) and not *Park* (a Read
  book can't be parked); *Next quarter* keeps `reread`, *Someday* takes its
  plan row. Changes `decide` and the due rule in `quarterClose`
  (`src/db/plan-queries.ts`), which TASK-213 built, and `decideLeftover`.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with today 2027-01-01 and a Read book R with a planned reread
    in 2026-Q4 that hasn't started, the review is due and lists R with
    *Next quarter* and *Someday* only; *Next quarter* puts R's reread at the
    end of 2027-Q1 with `reread` kept and its Undo puts it back; *Someday*
    removes its plan row and leaves it Read. In the browser (0.11) at 390 and
    1280px: R's row shows two buttons, each with an Undo; nothing resolves to
    `--danger`; axe passes.

- ☑ 5.36 **Finishing a book puts the next one On deck** · M. Owner intake,
  2026-12-07: *make it suggest books that I will probably plan … next books in
  a series … maybe use On Deck, and automatically add books where I've read
  book one of a series to On deck (or ask to do that)*. Asked, the owner chose
  automatic, after any book of the series, not only book 1 (D-218). Today a
  finish follows the series (2.2h) and its next book shows on the dashboard
  (2.2d), but On deck, the list 5.34 plans each quarter from, is filled only by
  hand. Not a cutover gate. Depends on 2.2h, 2.2d, 5.33.
  - **When.** The finish 2.2h follows on, and only that one: a book set to
    *Read* in the app from *Reading* or *Listening* (`saveBookStatus`). Nothing
    is added by an extract, a load, 4.4's Calibre sync, a past read (1.17c's
    `logPastRead`), a re-date or a DNF.
  - **Which book.** `follow_next`'s book (2.2d) for the narrowest of the book's
    subseries and series that the finish leaves followed `reading`: the first
    live book of it neither read nor DNF, in position order. Never a universe's
    (a universe's later series start fresh, 2.10c). A series or subseries at
    `off` adds nothing.
  - **Only a book nobody has placed.** It joins the end of On deck (5.33's
    rank, through `placeInPlan`, in the finish's transaction) when it is To
    read at Someday, Unlisted, or has no status row; an Unlisted or status-less
    book moves to To read as an add to On deck moves it (1.21). A book already
    in a quarter, a year or On deck, in hand, or Parked (the owner's own *not
    now*, 5.15) is left where it is.
  - **The toast says so.** 2.2h's toast gains one chip, *On deck: The Alloy of
    Law*; tapping it takes the book back off On deck (and back to where it
    was, Unlisted included), with its own Undo, and leaves the follow. The
    finish's Undo undoes the finish, each follow it changed and the On deck
    placement. Where the chip sits among 2.2h's chips on a 360px toast
    (`toastShare`, `src/lib/follow-offer.ts`) is the plan's.
  - **Stop and ask at plan time:** whether a Settings switch turns this off
    (proposed no: the chip and *Not following* are the opt-outs, and a column
    nobody asked to flip is what D-115 ruled out).
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with two books already On deck, finishing book 2 of 4 of an
    unfollowed series puts book 3 On deck at ordinal 3 and never book 4; the
    finish's Undo leaves On deck at 1–2, no follow row and book 2 Reading; the
    chip takes book 3 off and leaves the series `reading`; with book 3 in
    2027-Q1, or Parked, On deck is unchanged; with the series at `off`, On deck
    is unchanged; an Unlisted book 3 goes On deck as To read in the finish's
    transaction and the chip puts it back Unlisted; a subseries' next book is
    chosen over the series'; finishing book 4 of 4, a DNF and a read loaded
    through the ETL add nothing. In the browser (0.11) at 390 and 1280px: the
    chip is reachable by keyboard, nothing resolves to `--danger`, axe passes.

- ☑ 5.37 **The series you were partway through: one review, to On deck** · M.
  Owner intake, 2026-12-07 (D-218), with 5.36. Almost every read so far came
  in through the books cutover's load, and 2.2h follows only a finish in the
  app, so most series you're partway through follow nothing, and neither 5.36
  nor 2.10b's *Next in a series you're reading* will ever offer their next
  book. Asked, the owner chose one review of them all, each accepted or
  skipped, over adding them all or none. Not a cutover gate. Depends on 5.36,
  5.33, 1.15.
  - **What's listed.** Each series with at least one read live book and a next
    book (its first live book neither read nor DNF, in position order, as
    `follow_next` picks one for a follow) that nobody has placed (5.36's rule),
    whose follow
    isn't `off`, and that hasn't been reviewed. A series followed `reading` or
    `tracking` is listed like an unfollowed one. Each row: the series' name
    with its universe (2.2j's line), *read 3 of 6*, the next book's title and
    words, and *On deck* and *Skip*. Derived (proposed function
    `started_series()` in `etl/views.sql`), never stored (hard rule 2).
  - **Grouped by when you last read it** (its books' latest dated finish,
    `book_reads`): *This year*, *Last year*, *Earlier*, *No date*,
    each newest first, because the list may run to a hundred series or more.
  - **On deck** puts the next book at the end of On deck (as 5.36 does,
    Unlisted moved to To read) and sets the series to `reading`, so 2.10b's
    first group and 2.2d's *Keep going* list it from then; **Skip** writes no
    plan or status row. Either takes the row off the list for good, each with
    an exact Undo (1.2).
  - **Where.** An Inbox row, *Series you've started · 84*, while the list has
    rows, like 5.15's review: no push, no nudge copy, never red. **Stop and
    ask at plan time:** a page (proposed `/books/started`, also linked from
    the Series list, 5.9c) or a sheet over the Inbox.
  - **Stop and ask at plan time** (a new table): where a reviewed series is
    kept. Proposed `series_reviewed(series_id PRIMARY KEY, decision, reviewed_on)`,
    `decision` `on_deck` or `skip`, no `user_id` (D-91), in
    `src/db/export-tables.ts`. Not a follow state: the series loaded from the
    sheet are all `tracking` (1.15), so *Tracking* can't mean *reviewed*, and
    `off` would stop 2.2h following the series at your next finish.
  - **Not drawn yet.** The mockup gains the list and the Inbox row at phone,
    tablet and desktop widths before it is built; `design/mockups-index.md`
    lists them.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with series A (book 1 read in 2025, books 2–3 To read), B
    (books 1–2 read, book 3 Unlisted), C (book 1 read, book 2 in 2026-Q4), D
    (books 1–3 read), E (`off`, book 1 read, book 2 To read) and F (`tracking`,
    book 1 read, book 2 To read), the list holds A with book 2, B with book 3
    tagged *Unlisted*, and F, and not C, D or E; A is under *Last year*. *On
    deck* on A puts book 2 at the end of On deck, sets A `reading` and takes A
    off the list; its Undo puts back all three. *Skip* on F writes no plan or
    status row and F stays off the list after a reload; its Undo lists it
    again. In the browser (0.11) at 390 and 1280px: the Inbox row opens the
    list, each button works by keyboard, nothing resolves to `--danger`, axe
    passes.

- ☑ 5.38 **Suggestions from authors you've read lately** · S. Owner intake,
  2026-12-07: *continue authors*; rewritten 2026-12-08 at TASK-219's plan
  gate, where the owner widened it into a *Recommended* list (D-220, which
  **amends D-218**'s two-or-more-or-a-top-ten rule; D-218 amended D-108 for
  this one group). 2.10b's *From authors you're reading* lists only authors
  followed `reading`, and an author is never followed for you (D-117), so the
  group is nearly always empty. Not a cutover gate. Depends on 2.10b, 2.10c.
  - **A new group, *From authors you've read*,** straight after *From authors
    you're reading* (`plan_suggestions` stays one function, a new reason
    `from_read_author`; the groups after it renumber, and *On deck* keeps its
    exemption from the series order). Its authors are those not followed
    `reading` with a live book read (`book_reads`; a listen counts, D-85)
    finished in the **past X years**, counting back from the Eastern day the
    sheet is opened on (D-67); an undated read counts in no window. Followed
    authors stay in group 3 whatever their last read.
  - **X is a setting** (owner): proposed `reading_settings.suggest_author_years`,
    an integer, default 3, set in Settings beside the plan settings. **Stop and
    ask at plan time** (a new column).
  - **Which books:** each author's unread books under 2.10c's series order (the
    first unread of each series, a standalone book earliest published first),
    To read or Unlisted (tagged, 1.22), never Parked; the author read most
    recently first. The reason line says why: *You've read 3 by Joe
    Abercrombie · last in 2025*. **Asked at plan time** (proposed in D-220):
    books with no status row are listed too, as group 3 lists them; and a book
    On deck stays under *On deck*, never this group, so the sheet's *On deck*
    keeps your own picks (D-37).
  - A book shows in one group only, never twice (2.10b); the sheet's
    empty-state line names authors you've read.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with X at 3 and today 2026-12-08, unfollowed author A with a
    read finished 2025-03-01 (book 1 of series S) and books 2 and 3 of S To
    read is listed under *From authors you've read* with book 2, not book 3,
    and the reason *You've read 1 by A · last in 2025*; author B, last read
    2022-06-01, is not listed, and is once X is 5; author W followed `reading`
    is under *From authors you're reading* only; an Unlisted book of A is
    tagged; a Parked book is never listed; A's book On deck stays under *On
    deck*; no book is listed twice. In the browser (0.11) at 390px the group's
    heading and reason line show, Settings saves X, axe passes.

- ☑ 5.38b **The series you've started follow themselves, once** · S. Owner,
  2026-12-08, at TASK-219's plan gate (D-220, **amends D-117**'s *past reads
  are not backfilled* and D-108). A finish in the app follows its series,
  subseries and universe (2.2h), but almost every read came in through the
  books cutover's load, so most of what you're partway through follows
  nothing, and neither the planning sheet nor the dashboard's *Next in* and
  *Or keep going* (2.2d) offers its next book. The owner chose to follow them
  all, with *Not following* still the way out. Not a cutover gate. Depends on
  2.2h, 1.15.
  - **Once, at a Release:** every series, subseries and universe with a live
    book read (`book_reads`) and a live book neither read nor DNF (2.2h's test
    at a finish), and **no follow row**, gets a `reading` follow. A stored
    `off` stays off and a `tracking` follow stays (*On hold*, D-118). Only
    follow rows are written: no book, status, read or plan row. **Stop and ask
    at plan time:** how it runs (proposed a data migration, so Release applies
    it to production once, D-18, writing nothing a second time).
  - On the development copy of production, 2026-12-08: 11 series, 2
    subseries and 3 universes would be followed; 9 series and 3 universes keep
    the `tracking` or `off` you set.
  - Afterwards nothing follows from an extract, a load or 4.4's sync (D-117
    stands): a finish in the app keeps following. 5.37's review stays as built:
    its *On deck* still places the next book (the follow is already there), and
    *Skip* never unfollows. The dashboard isn't changed; its *Next in* and *Or
    keep going* read follows, so they list the series followed here (owner:
    fine).
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with series A (book 1 read, book 2 To read, no follow), B
    (`off`, book 1 read, book 2 To read), C (`tracking`, book 1 read, book 2
    To read), D (books 1–2 read, nothing left), E (nothing read, books To
    read), subseries S1 (book 1 read, book 2 To read, no follow) and universe U
    (one book read, one To read, no follow), the backfill follows A, S1 and U
    `reading` and writes no other follow row; B stays `off` and C `tracking`;
    a second run writes nothing; no `book_status`, `read_events` or
    `reading_plan` row changes; afterwards `plan_suggestions` lists A's book 2
    under *Next in a series you're reading*.

- ☑ 5.38c **Recommended, or by reason: the planning sheet's two views** · M.
  Owner, 2026-12-08, at TASK-219's plan gate (D-220, **amends D-104**'s
  groups as the one view). The owner asked for *a good Recommended list*:
  what you follow, the series and universes you're in the middle of (5.38b
  follows them), authors you've read lately (5.38) and the books you've just
  put On deck, and to keep today's headings too: *I may want either*. Not a
  cutover gate. Depends on 5.38, 5.38b, 5.33, 5.34.
  - **A switch at the top of the sheet**, *Recommended · By reason*, a
    labelled group of two, remembered as a setting (owner): proposed
    `reading_settings.plan_view`, `recommended` or `by_reason`, default
    `recommended`. *By reason* is today's headings.
  - ***Recommended* is one ranked list** of every book in *Next in a series*,
    *Next on a shelf*, *From authors you're reading*, *From authors you've
    read* and *On deck*, each once, ordered by when you last touched its
    source, the most recent first: a series', subseries', universe's, shelf's
    or author's latest read, an On deck book's date added. Ties keep the
    headings' order. Its reason line is the most recent source's. Derived on
    every call, never stored (hard rule 2).
  - **On deck gets a date added** (owner): proposed `reading_plan.added_at`,
    when the row entered its period, written by the plan helpers; a loaded row
    is NULL and sorts last. **Stop and ask at plan time** (two new columns).
    *By reason*'s *On deck* keeps 5.33's rank.
  - ***Coming out*, *Recently added*, *Fits the room left* and *A change of
    genre*** stay headings below in both views; *Left from Q4* (5.35) stays
    first. The mockup draws both views at phone, tablet and desktop before it
    is built.
  - Ranking from reading history and mood is Later (L-14).
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with series S followed `reading` and last read 2026-10-01,
    unfollowed author A last read 2026-06-01 (X at 3), and To read book D put
    On deck on 2026-11-01, *Recommended* lists D, then S's next book, then A's
    book, each once with its reason, and *Coming out* stays its own heading
    below; *By reason* lists them under today's headings; a book placed On deck
    gets `added_at`, and a loaded On deck row has none; the view chosen is kept
    in `reading_settings` and the sheet opens on it after a reload. In the
    browser (0.11) at 390 and 1280px: the switch is a labelled group of two
    that works by keyboard, nothing resolves to `--danger`, axe passes.

- ☑ 5.39 **A reread can go On deck** · S. Owner intake, 2026-12-07: *allow
  rereads On Deck (The Blade Itself, The Lies of Locke Lamora)* (D-218,
  **amends D-206**'s *never On deck*). 5.26 plans a reread in a year or a
  quarter only: `planMove` refuses `on_deck` for a reread
  (`src/db/writes.ts`), and *Plan for…* offers no On deck on a Read book. Not
  a cutover gate. Depends on 5.26, 5.33.
  - **Stored as 5.26's.** A `reading_plan` row at `on_deck` with `reread` set,
    the book still Read with its finish and rank (D-101, D-206). It takes 5.33's
    rank like any On deck book, joining the end, and counts against nothing
    (On deck never does, D-37).
  - **Shown where On deck is.** The dashboard's On deck (2.2), Status → *Up
    next*'s On deck group (5.33's reorder included), the Library's `sort=plan`
    and 2.10b's *On deck* group list it in its rank, tagged **Reread** (grey,
    as 5.26's quarter row). `to_read_level` reads only To read books, so each of
    these reads the `reread` rows beside it.
  - **Moves keep it a reread.** *Plan for…* on a Read book offers *On deck*;
    moving it from On deck into an open quarter or a year keeps `reread`; 5.34's
    planning step offers it from the *On deck* group; *Read again* (5.26) starts
    it and takes it off On deck, closing the gap. 2.7's overage moves still
    leave a reread where it is. Once this lands, 5.35b's review can offer *On
    deck* for a reread too, which its plan gate settles.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with two books On deck, planning Read book R On deck writes one
    row at ordinal 3 with `reread` set and leaves R Read with its rank; `onDeck`
    lists R third, marked a reread; `plan_capacity` is unchanged; with today
    2026-12-20, moving R to 2027-Q1 (open, 5.34) keeps `reread` and leaves On deck at 1–2, and Undo puts it
    back third; *Read again* sets R Reading and leaves no plan row. In the
    browser (0.11) at 390 and 1280px: *Plan for…* in a Read book's `⋯` in the
    Library offers *On deck*, the dashboard's On deck shows R tagged *Reread*,
    axe passes.

- ☑ 5.40 **The Library search finds a series and a universe** · S. Owner
  intake, 2026-12-07: *Library searches series*. The Library's search
  (`listBooks`' `q`, `src/db/queries.ts`) matches a book's title or author
  only, so typing *Stormlight* finds nothing; 5.23 taught the plan sheet's
  search the series' and universe's names, not the Library's. Not a cutover
  gate. Depends on 5.24, 5.23.
  - It matches the series', subseries' and universe's names too, and lists
    every book of what it matched, as 5.24's search lists every book (each
    status, Unlisted and Parked included); the chips narrow it as before.
  - The Library's sort orders the matches, as it orders any search: by default
    *Series* (name, then position, D-110), so a series' books come in order.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: searching *Stormlight* lists every live book of *The
    Stormlight Archive*, a Read one included, in position order under the
    default sort; *Cosmere* lists the books in that universe; a subseries'
    name lists its books; a title and an author match as before; a
    soft-deleted book is not listed. In the browser (0.11) at 390 and 1280px:
    typing a series' name on `/books/list` lists its books, tapping *Read*
    keeps only its read ones, axe passes.

- ☑ 5.41 **Follow the narrowest thing you're reading; what holds it rolls up**
  · M. Owner intake, 2026-12-10 (D-224, **amends D-117**'s three follows at
  a finish and **D-119**'s same-section nesting). On `/progress` the owner
  saw Discworld's subseries without Discworld, no Cosmere, and Stormlight
  kept open by Elsecaller. Each of universe, series and subseries carries its
  own follow, and `progressRows` (`src/db/queries.ts`) lists a level only
  when its own follow is `reading` and nests it only under a parent listed in
  the same section: the sheet loaded Discworld and Cosmere at `tracking`
  (*On hold*, D-118) and 5.38b followed the subseries `reading`. Not a
  cutover gate. Depends on 5.12, 2.2h, 5.38b.
  - **A finish follows only the narrowest level** its book is in that still
    has a live book neither read nor DNF (2.2h's test): the subseries, else
    the series, else the universe (a standalone such as *Warbreaker*). The
    toast's *Now reading* chip names it (D-183), and
    *Follow…* still offers the others. A series or a universe stays
    followable by hand, from its page.
  - **The row is the outermost holder.** Each `/progress` row is the
    outermost thing holding something you follow *Reading*: a universe holds
    its series (the majority rule `progressRows` already uses), a series its
    subseries. What it holds is nested beneath it with its own `read / total`,
    whatever its own follow; a parent's section is the most active of what it
    holds (*In the middle of*, then *On hold*, then *Completed*). Derived from
    the follows beneath it, never from reads (D-108 stands), and never stored
    (hard rule 2). A parent's own follow decides only what it offers next
    (`follow_next`).
  - **Each row names its kind in text**: *Universe*, *Series*, *Series · 6
    subseries*, never on hover alone (design § 10). The mockup draws the
    nested rows at 390, 768 and 1280px before it is built.
  - Follow rows already stored are left as they are; the follow control on
    each page still changes them. **Stop and ask at plan time:** whether a
    parent set *Not following* (`off`) still shows as the row holding a child
    (proposed yes: it is structure, not a suggestion).
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with universe U `tracking` holding series S followed
    `reading` (book 1 read, book 2 To read), and series D `tracking` holding
    subseries W followed `reading` (one book read, one To read),
    `progressRows` lists U under *In the middle of* with S nested beneath it,
    and D with W nested beneath it, and neither S nor W stands alone;
    finishing a book in subseries W2 of series D2 in universe U2, none
    followed, writes a `reading` follow for W2 only; finishing a standalone
    in U2 follows U2; a series followed by hand keeps its follow through a
    finish in its subseries. In the browser (0.11) at 390 and 1280px: each
    row names its kind in text, a nested row sits inside its parent's row,
    axe passes.

- ☑ 5.42 **Or keep going, top down** · S. Owner intake, 2026-12-10 (D-224).
  *Or keep going* (2.2d, `BetweenBooks`) lists one row per *Reading* follow,
  *Next in The Stormlight Archive · 5 of 8 read*, so the universe a series
  sits in isn't named, and two levels that point at one book list it twice.
  Not a cutover gate. Depends on 2.2d, 5.41.
  - Each book is listed once, named by its whole path, outermost first:
    *Next in Cosmere › The Stormlight Archive*; a series in no universe reads
    its own name, as now. Each name links to its page (5.9b); a subseries,
    with no page, stays text. The count is the narrowest level's.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with universe C and series S in it both followed `reading`
    and both next on book X, the keep-going list holds X once with the path
    C › S; a series in no universe is listed with its own name. In the
    browser (0.11) at 390 and 1280px: with nothing in hand, the row reads
    *Next in Cosmere › The Stormlight Archive*, each name opens its page,
    axe passes.

- ☑ 5.43 **Caught up: waiting for the next one** · M. Owner intake,
  2026-12-10 (D-224). A series you have read every book of is either done or
  still being written, and the app tells them apart only by its stated
  total, `book_series.total_books`, which extract reads from the workbook's
  Series tab and nothing in the app can edit: any series since has none.
  Not a cutover gate. Depends on 5.41, 4.2.
  - **Waiting for the next one.** A series followed *Reading* whose every
    main book you have (a whole-number position) is read, and that Hardcover
    doesn't call complete, is listed in a collapsed group, *Waiting for the
    next one*, under *In the middle of*, as *On hold* is (D-118). Derived,
    never stored (hard rule 2).
  - **Completed** is every main book read and Hardcover calling the series
    complete. An unread novella (*Elsecaller*, #2.1) keeps a series out of
    neither; `follow_next` may still offer it.
  - **Hardcover says when it's done.** The Hardcover client reads the
    series' count of main books and whether it is complete, alongside the
    series it already reads per book (`etl/enrich_books.py`, 4.2's backfill),
    refreshed by the sync's backfill (4.4, 4.4d). The workbook's stated total
    stays the fallback where Hardcover has nothing. **Stop and ask at plan
    time:** the fields, checked with a dry run against the API first, and
    the columns (proposed `book_series.hardcover_main_books`,
    `book_series.hardcover_complete`); a series Hardcover calls complete with
    main books not in the Library (proposed *Waiting*, saying how many).
  - A completed series that gains a live book is back under *In the middle
    of* through its follow (5.41), with that book next.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with series S followed `reading` at positions 1, 2, 2.1 and
    3, where 1, 2 and 3 are read and 2.1 is To read, and Hardcover giving 5
    main books, not complete, S is under *Waiting for the next one* and in
    neither *In the middle of* nor *Completed*; with Hardcover giving 3 main
    books, complete, S is *Completed*; with no Hardcover data and a stated
    total of 3, *Completed*; with neither, *Waiting*; a live book added at
    position 4, To read, puts S under *In the middle of* with it next. In the
    browser (0.11) at 390 and 1280px: *Waiting for the next one* is a
    collapsed group under *In the middle of* that opens by keyboard, nothing
    resolves to `--danger`, axe passes.

- ☑ 5.44 **Progress says it's for every medium, and opens on yours** · S.
  Owner intake, 2026-12-10 (D-224, **amends D-109**'s *All* as the nav's
  default). From the books section the nav's *Progress* opens `/progress` on
  *All*, and on the phone nothing says the page is global like Inbox, so its
  *Comics* chip reads as a mistake. The dashboard's own link already opens
  it on Books. Not a cutover gate. Depends on 5.12, 6.25.
  - **Set apart in words.** The desktop sidebar already heads Progress and
    Inbox *Across media* (6.25, D-178); the phone's tab row (`TabRow`'s
    `tabdiv`) and the tablet's rail set them apart only with a bare rule.
    Each names *Across media* in text at its rule, as the mockup draws it at
    390 and 768px before it is built.
  - **Opens on your medium.** The nav's *Progress* opens on the medium you
    came from (the last medium the shell already keeps, so from Inbox too),
    *All* when it keeps none; the chips stay, and the page's heading names
    the medium chosen.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 390, 768 and 1280px: from `/books` the nav's
    *Progress* opens `/progress?medium=books` with *Books* chosen, from
    `/comics` *Comics*, from `/inbox` after a books page *Books*; the
    phone's tab row and the tablet's rail name *Across media* in visible
    text before Inbox and Progress, and the sidebar keeps its heading; the
    page's heading names the chosen medium; axe passes.

- ☑ 5.45 **A book in hand you didn't plan takes room in the quarter you're
  in** · S. Owner intake, 2026-12-10 (D-224). *Or keep going*'s **Start**
  (2.2d) and every other start write no plan row, and `plan_book_words`
  (`etl/views.sql`) counts only books with one, so a book you're reading
  that you never planned takes no room: the days already spent on it come
  out of the quarter's time (5.21, D-203), but the words still ahead of you
  in it don't, and the room left reads larger than it is. Not a cutover
  gate. Depends on 5.21, 1.9b.
  - **Counted where you are.** A book Reading (text; a listen takes no
    reading time, as `plan_book_words` already reads it) with no
    `reading_plan` row in a quarter or a year counts against the quarter
    you're in and its year, in `plan_capacity_on` and `plan_overage_on`:
    its words left (1.9b's `book_position`) where a position is stored,
    else its words as a planned book's are (stated, else estimated from
    pages). Derived, never stored (hard rule 2); nothing is planned for
    you.
  - It takes room ahead of the quarter's ranked books, being read now, so
    the overage (2.7) is still the books ranked last. On deck counts
    against nothing (D-37), so a book started from On deck with no other
    plan row is counted this way. **Stop and ask at plan time:** whether a
    planned book in hand also moves to its words left (proposed no: one
    change at a time), and whether the rail draws the unplanned book
    (proposed a grey row at the top of the quarter you're in).
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with today 2026-11-15, Q4 2026 planned with one To read book
    of 100,000 words, and book U Reading at 40% of 200,000 words with no plan
    row, `plan_capacity_on('2026-11-15')` gives 2026-Q4 and 2026
    `planned_words` 220,000 (100,000 + U's 120,000 left) where they gave
    100,000 before; with U's position cleared, 300,000; with U Listening
    instead, 100,000; with U planned in 2027-Q1, 2026-Q4 is 100,000 and
    2027-Q1 counts U as now; `plan_overage_on` puts U's words ahead of the
    planned book's in the running total; no `reading_plan` row is written.
- ☑ 5.45b **The book in hand you didn't plan is drawn where it takes room**
  · M. From TASK-254 (5.45, PR #470), the plan gate's answer to *whether the
  rail draws the unplanned book* (D-224). 5.45 counts it in the quarter
  you're in (`plan_hand_on`, `etl/views.sql`), so every figure that reads
  `plan_capacity` has its words and its book: the dashboard strip's *1 of 4
  read* and words planned, the planning page's quarter *4 books*, the plan
  rail's footer. No row draws it: `quarterBlocks`, `planRail` and the
  planning page's quarter list read `plan_book_words`, and *Even out*'s
  `even` (the rebalance route) is the rail's books, so its delta line is off
  by that book in the quarter you're in. Not a cutover gate. Depends on 5.45.
  - A grey row at the top of the quarter you're in, on the strip, the rail
    and the quarter list: its words left, first in the running total as
    `plan_overage_on` already counts it, never draggable, never offered to
    move, never ranked; tapping it opens the book. *Even out* counts it in
    the quarter you're in. **Stop and ask at plan time:** whether a book
    finished unplanned in the quarter joins that quarter's *read* count
    (today it leaves the count when it is finished, as it was never planned).
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm run test:e2e`: with this quarter holding One (92k), Two (read, 30k)
    and Three (100k), and the hero Reading with no plan row (146k), the
    dashboard strip draws four blocks, the hero's first, grey and not a
    button, and *1 of 4 read*; the plan rail's column for the quarter lists
    the hero first and it can't be dragged; the planning page's quarter
    lists four rows; *Even out*'s delta line counts the hero's 146k in the
    quarter; nothing writes a `reading_plan` row.
- ☑ 5.46 **A finish puts nothing On deck past a subseries you aren't
  following** · S. From TASK-248 (5.41, PR #458; owner, 2026-12-11, D-226).
  Since 5.41 a finish follows only the narrowest level with a book left, and
  that level set *Not following* (`off`) follows nothing wider (D-226). 5.36's
  `deckNext` (`src/db/writes.ts`) still skips an `off` subseries and puts the
  series' next book On deck, though the finish leaves the series unfollowed,
  and that book may be the next one of the subseries you stepped away from.
  `deckNext` should stop where `followFinish` stops: at the first of the
  subseries and the series with a book left, an `off` one places nothing. A
  series followed `reading` by hand is still the level whose next book goes On
  deck only when the subseries has nothing left (5.36's order). Not a cutover
  gate. Depends on 5.36, 5.41.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with subseries W (books 1 and 2) of series D (books 1 to 4),
    nothing planned, book 1 Reading and W followed `off`, finishing book 1
    places no book On deck and writes no follow; with W not followed, the same
    finish follows W and puts book 2 On deck, as before; with W `off` and book
    2 read, finishing book 1 follows D and puts book 3 On deck.

- ☑ 5.47 **A holder you don't follow isn't a row, and the group lists sort**
  · M. Owner intake, 2026-12-12 (D-227, **amends D-224 (1)** as TASK-249's
  plan gate settled it). The owner set a universe to *Not following* and
  still saw it on `/progress`, holding a series they follow *Reading*: since
  5.41, `progressRows` (`src/db/queries.ts`, its `pulled` step) draws what
  holds a level in the middle whatever its own follow, `off` included. And
  only the Library sorts (2.2e): Progress lists the latest read first, the
  Series and Universes lists in progress first, the Shelves list by name,
  with no way to change any of them. Not a cutover gate. Depends on 5.41,
  5.43, 2.2e.
  - **A holder set *Not following* isn't drawn.** A universe or series whose
    follow is stored `off` is not pulled in as a holder: what it held is a
    root, or nests under the next holder out that is drawn (a subseries under
    its series' universe). A holder with no follow row, or `tracking`, still
    rolls up as 5.41 built. The progress views read `off` as `follow_state`
    NULL, as they read no follow, so the rule reads the follow tables
    themselves. An `off` level is still listed by its own section
    (*Completed* needs no follow, D-109).
  - **Sort the group lists.** `/progress`, `/books/series`,
    `/books/universes` and `/books/shelves` each get a *Sort* dropdown in
    the Library's pattern (`BookSort`, `src/lib/library-sort.ts`). The
    list's order today comes first, by name, as its default (*Recently read*
    on Progress, *In progress first* on Series and Universes, *Name* on
    Shelves), then *Recently read*, *Name* (A–Z), *Most read* (read ÷ total,
    highest first) and *Fewest left* (total less read, fewest first), each
    reversible as the Library's are. Progress sorts each section's rows, and
    a parent's nested rows among themselves. The choice lives in the URL
    (`?sort=`, `?dir=`) beside the list's own parameters (`?medium=`,
    `?show=`); nothing is stored, and each order is worked out in its list's
    query (hard rule 2).
  - The mockup draws the dropdown on the four lists at 390 and 1280px before
    it is built.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with universe U set *Not following* (`off`) holding series S
    followed `reading` (book 1 read, book 2 To read), `progressRows` lists S
    under *In the middle of* as a root and lists no U row; with U `tracking`
    instead, U holds S as 5.41 built; with series D `off` in universe C
    `tracking`, D's subseries W followed `reading` nests under C and no D row
    is listed. `progressRows`, `seriesList`, `universesList` and `shelfList`
    sorted by *Name* list their rows A–Z, by *Fewest left* by total less
    read, ascending, by *Most read* by read ÷ total, descending, and with no
    sort named in today's order. In the browser (0.11) at 390 and 1280px: on
    `/progress`, `/books/series`, `/books/universes` and `/books/shelves`
    the *Sort* dropdown names the list's default first; choosing *Name*
    reorders the rows and puts `sort=name` in the URL; choosing the default
    puts back today's order; axe passes.

- ☑ 5.48 **The book lists sort, as the Library does** · M. Owner intake,
  2026-12-12 (D-227). Status' *In flight* (Reading before Listening, then by
  title) and *Done* (Read before DNF, the latest finish first), an author's
  page (by year) and *Coming out* (*Out now*, a group per month, *No date
  yet*; `wantedReleases`) each have one order. Not a cutover gate. Depends on
  2.2e, 5.47 (the shared dropdown).
  - Each list takes the Library's *Sort* dropdown (`BookSort`) with the
    Library's sorts that apply to it (`SORTS`: series, title, author,
    length, published, finished), less one every row shares (*Author* on an
    author's page). The list's order today comes first, by name, as its
    default: *Reading first*, *Latest finish*, *By year*, *Release date*. Any
    other sort lists the rows as one list, each keeping its date; the default
    puts *Coming out*'s month groups and an author's year groups back. The
    choice lives in the URL beside the tab (`?tab=`); nothing is stored.
  - Not sorted (D-227): *Up next* and *Listen next* (your order), a series
    page (reading order), Top books (your ranks), a shelf's books (your
    order).
  - The mockup draws the dropdown on the four lists at 390 and 1280px before
    it is built.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: `booksInFlight`, `booksDone`, `authorPage` and
    `wantedReleases` sorted by *Title* list A–Z and by *Length* longest
    first, as `libraryOrder` orders them; an author's page offers no
    *Author* sort; with no sort named each returns today's order. In the
    browser (0.11) at 390 and 1280px: on Status' *In flight* and *Done*, an
    author's page and `/books/releases` the *Sort* dropdown names the list's
    default first; choosing *Title* lists the rows A–Z and puts `sort=title`
    in the URL, and *Coming out* then has no month headings; choosing the
    default puts back today's order and its groups; *Up next* has no *Sort*;
    axe passes.

- ☑ 5.49 **Rename a shelf, and delete one** · M. Owner intake, 2026-12-12
  (D-227; **schema approved**: `shelves.deleted_at`). A shelf's name is set
  once, by *+ New shelf* (5.1), and the only delete is that button's own
  undo, refused once the shelf has a book, a description or a follow
  (`dropBareShelf`). Not a cutover gate. Depends on 5.1, 5.1b, 5.25.
  - **Rename.** The shelf page's heading edits in place, as its description
    does (`InlineText`), saving on Enter with an Undo toast. The name is
    stored as `shelfName` writes it, and a name another live shelf of yours
    has, case and spacing aside, is refused with that name (409), changing
    nothing (5.1's rule, in the write). The id stays: it is the slug made at
    creation, never regenerated. Its undo puts the old name back, refused
    (409) when another shelf has taken it since.
  - **Delete.** *Delete shelf*, in the shelf page's own menu, sets
    `shelves.deleted_at` and opens `/books/shelves` with an Undo toast. Its
    `shelf_books` rows (order and notes) and its follow stay, so Undo
    (clearing `deleted_at`) brings the shelf back as it was. Every read of a
    shelf filters `deleted_at IS NULL` (hard rule 4): the Shelves list, the
    shelf page (a 404), Add books' *Shelf…*, a book's shelves,
    `shelf_progress`, `follow_queue` and `progressRows`. A deleted shelf's
    name is free: a new shelf may take it, and the delete's Undo is then
    refused (409) with nothing changed. A new shelf's id never reuses a
    deleted shelf's (the slug check already sees every row).
  - Migration: `shelves.deleted_at timestamptz`, NULL for every shelf there
    is. An added column, so no down file. The export already has `shelves`.
  - The mockup's `shelves` frames (a shelf's page) draw *Rename* and *Delete
    shelf* at 390 and 1280px before it is built.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test` on the test database: renaming shelf *Comfort reads* to
    *Cozy* keeps its id, books, notes and follow, and its Undo puts *Comfort
    reads* back; renaming it to another live shelf's name, case aside, is
    refused with that name and changes nothing; deleting it sets
    `shelves.deleted_at` and keeps its `shelf_books` and `shelf_follows`
    rows, and then `shelfList`, the shelf page's query, the Add books shelf
    list, a book's shelves, `shelf_progress` and `progressRows` leave it out;
    Undo clears `deleted_at` and each lists it again; a new shelf may take a
    deleted shelf's name, and that delete's Undo is then refused (409) with
    nothing changed. In the browser (0.11) at 390 and 1280px: on a shelf's
    page the name edits in place and saves on Enter; *Delete shelf* opens
    `/books/shelves` without it, with an Undo toast; Undo brings it back
    with its books in order; axe passes.

- ☑ 5.50 **Reread a series, a subseries or a universe** · M. Owner intake,
  2026-12-12 (D-227; **schema approved**: the pass's day on
  `series_follows`, `subseries_follows` and `universe_follows`). To reread
  *Harry Potter* or *A Song of Ice and Fire*, the follow has nothing to
  offer: every book is read, so the series is *Completed* (or, still being
  written, *Waiting*, 5.43) with nothing next, and a reread is tracked only
  per book (5.26, 5.39). Not a cutover gate. Depends on 2.2c, 2.2h, 5.43,
  5.47.
  - **Start a pass.** A series, subseries or universe with a live book Read
    offers *Reread* in its follow control (2.2c, wherever that control is).
    Choosing it follows the level *Reading* and stores the Eastern day the
    pass began (D-67) on its follow row. A pass covers every live book in
    the level, an unread one included.
  - **Count the pass.** While a pass is on, a book counts as reread when it
    has a read finished on or after the pass's day (`book_reads`; a listen
    counts, an undated read doesn't). The level's progress view adds the
    pass's count beside `books_read`, NULL with no pass, so a series page's
    own count is unchanged. Progress lists the level under *In the middle
    of*, named *Rereading* in text with the pass's `read / total`, and its
    next book is the first in the level's order not reread in the pass and
    not DNF. Derived, never stored (hard rule 2).
  - **End it.** A pass is over once every live book not DNF has such a
    read, which is derived: the row is then where it would be without the
    pass (*Completed*, or *Waiting*), and the control offers *Reread* again,
    which stores a new day. *Not following* clears the day. **Stop and ask
    at plan time:** the column's name (proposed `reread_from date`, NULL
    with no pass) and whether *On hold* during a pass keeps its day
    (proposed yes: a paused pass).
  - What the pass offers next in *Or keep going* and the plan sheet is
    5.51.
  - The mockup draws *Reread* in the follow control and a *Rereading* row
    on `/progress` at 390 and 1280px before it is built.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with series S of books 1 to 3, each Read with a finish in
    2024, and S followed `tracking`, *Reread* sets S's follow `reading` with
    the pass's day today (Eastern); `series_progress` then gives S's pass 0
    of 3 and `books_read` 3, and `progressRows` lists S under *In the middle
    of* as *Rereading* with book 1 next; book 1 read again today makes the
    pass 1 of 3 with book 2 next; a read of book 2 dated before the pass's
    day, or undated, doesn't count; once all three have a read on or after
    the day, S is *Completed* and not *Rereading*; *Not following* clears
    the day; the same holds for a subseries and a universe. In the browser
    (0.11) at 390 and 1280px: a finished series' page offers *Reread* in its
    follow control, after which `/progress` shows the series as *Rereading ·
    0 of 3* with book 1 next; axe passes.

- ☑ 5.51 **Planning keeps offering what's next in a follow** · M. Owner
  intake, 2026-12-12 (D-227): *while planning, suggest next books in
  follows, and if I pick one, continue suggesting the next book*. The plan
  sheet's *Next in series* (2.10b) takes `follow_next`, the follow's first
  open book, and 2.10c's series order holds back any book with an earlier
  book of its series or subseries still To read. So once book 1 is planned,
  it stays the follow's next, book 2 is held behind it, and the sheet offers
  nothing more from that follow. The sheet fetches its suggestions once,
  when it opens. Not a cutover gate. Depends on 2.10b, 2.10c, 5.38c, 5.50.
  - **A planned book is placed.** For the series order, an earlier book
    planned in the target, in an earlier quarter or year, or On deck no
    longer holds a later one. A bare year counts as after its own quarters
    (the order `/books/status` draws it in), so a book planned in bare 2027
    holds its next book back from 2027-Q2 but not from 2028-Q1. *Next in
    series* then names each follow's first open book not already placed for
    the target. `follow_next` itself, which *Or keep going* reads, is
    unchanged: a planned book you haven't started is still what you would
    start next.
  - **The next one follows the pick.** Placing a *Next in series* or *Next
    on shelf* book in the sheet asks for that follow's next book and lists
    it beneath the placed row, with its own reason, so a series can be
    planned book by book; its Undo takes the later suggestion away again
    while that one isn't placed.
  - **In a reread pass** (5.50), the follow's next book is the pass's: *Or
    keep going* offers it, and its *Start* begins the reread (1.5's *Read
    again*); the plan sheet offers it as a reread, and placing it writes
    5.26's reread row.
  - The mockup draws the plan sheet's next suggestion beneath a placed row
    at 390 and 1280px before it is built.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with series S followed `reading`, books 1 to 3 To read and
    none planned, `plan_suggestions` for 2027-Q1 lists book 1 under *Next in
    series* and not book 2; with book 1 planned in 2027-Q1 it lists book 2;
    with book 1 planned in 2027-Q2 it doesn't list book 2; with book 1 On
    deck it lists book 2; with book 1 planned in bare 2027 it lists book 2
    for 2028-Q1 but not for 2027-Q2; `follow_next` still names book 1 in
    every case. With S in a reread pass (5.50), all three Read and none
    reread, `plan_suggestions` lists book 1 as a reread and `follow_next`
    names book 1. In the browser (0.11) at 390 and 1280px: in the plan
    sheet, placing a *Next in series* book lists that series' next book
    beneath it, and placing that one lists the one after; axe passes.

- ☐ 5.52 **A reread pass carries through a finish and Now** · S. From
  TASK-261 and TASK-262 (5.50, 5.51; PR #477, PR #478; D-227). During a reread pass three
  places still read the follow as if there were no pass. A finish walks
  5.41's levels (`saveBookStatus`) and skips a level with no book neither
  read nor DNF, so rereading a book of a finished series inside a universe
  with unread books follows that universe *Reading*, though the series'
  pass has books left. Now's *Next in* (`booksInHand`'s `next_in`, 5.42)
  takes `follow_queue` but keeps only a To read, Unlisted or no-status
  book, so during a pass it names no next book after a reread. And
  `/progress`'s pass row names its next from `reread_next`, which still
  counts a Parked book, while *Or keep going* and the plan sheet
  (`follow_queue`, 5.51) skip it. Not a cutover gate. Depends on 5.50,
  5.51.
  - **The finish stops at a pass.** A level in a reread pass with a live
    book not DNF and not reread since the pass's day counts as having a
    book left, so the finish's walk stops there and follows nothing wider.
  - **Now names the pass's next.** After a reread finished from Reading,
    Now's *Next in* names the pass's next book, as *Or keep going* does.
  - **The next book goes On deck by itself** (owner, 2026-12-31, D-296), as
    a finish in any series puts it there (5.36): at the end, as a reread
    (5.39), unless a reread of it is already planned. The toast's chip and
    the finish's undo take it off.
  - **One next for a pass.** `reread_next` skips a Parked book, as
    `follow_queue` does, so `/progress` and *Or keep going* name the same
    book.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with series S of books 1 to 3 inside universe U, every book
    of S Read and U with an unread book, S followed `reading` in a pass and
    U not followed, finishing book 1 from Reading (a reread) leaves U with
    no follow row and S `reading`; after book 1's reread, book 2 started
    and finished, `booksInHand` names book 3 as *Next in* S; with book 2 Parked
    in the pass, `reread_next` and `follow_next` both name book 3.

- ☑ 5.53 **Name your copies, and say which one you listened to** · M. Owner
  intake, 2026-12-18: *How to handle owning the full cast edition of the Harry
  Potter audiobooks?* (D-249, **amends D-132 and D-152**). A book holds one
  audiobook copy at most today (`owned_copies`' key is the book and the
  format), so Jim Dale's reading and the full-cast edition can't both be
  recorded. The owner chose one book with several named copies, not a second
  book: *Harry Potter* stays seven books in every count, list and plan. Not a
  cutover gate. Depends on 5.17, 1.23 and 3.5.
  - **A copy has a format and, if you want, a name** (*Full cast*, *Jim
    Dale*, *Folio Society*). Two copies of one format are told apart by name;
    a book with one unnamed copy looks as it does today. **Stop and ask at
    plan time** (schema): proposed `book_copies(id, book_id, format, name,
    state)` in place of `owned_copies`, `state` `own` or `want` (5.54 uses
    *want*), unique on book, format and name (case aside, no name counting as
    one), no `user_id` (D-91), exported. Every `owned_copies` row becomes an
    unnamed `own` row. The migration ships its down file and the up → down →
    up test.
  - **No ISBN is stored** (owner): it finds a book in Search, as today.
  - **Which copy a listen was.** Finishing from Listening, when you own more
    than one audiobook copy of the book, asks which; *Not sure* leaves it
    empty. With one copy nothing is asked. Proposed: a nullable
    `read_events.copy_id`, emptied if the copy is deleted. The book's sheet
    lists it on the read (*Listened · Full cast*). It can be set or changed
    later from *All reads*.
  - **Nothing else counts copies.** A second listen is a reread, as any is
    (1.5, 1.23). Going through the whole full-cast series is 5.50's *Reread*
    on the series. The Library's *Owned* filter, the row's line and Calibre's
    `#owned` (4.4) still read one answer per format, from `own` copies alone.
  - **Not drawn yet.** The mockup gains a book's copies on its sheet, the row
    menu with two audiobook copies, and the finish's question, before they are
    built.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: a book with an unnamed `audio` copy from before the migration
    keeps it, and up → down → up leaves every book with the formats it had.
    *The Sorcerer's Stone* given audiobook copies *Jim Dale* and *Full cast*
    has two copies; a second *full cast* is refused. The Library's *Audiobook*
    filter lists the book once and the sync's `#owned` names `audio` once. A
    finish from Listening with *Full cast* chosen stores that copy on the
    read; its Undo removes the read. Deleting the copy keeps the read with no
    copy, and the delete's Undo puts both back. In the browser (0.11) at 390
    and 1280px: the sheet adds, renames and removes a copy, each with Undo;
    finishing a listen of that book asks which copy, and finishing one with a
    single copy doesn't; axe passes.

- ☑ 5.54 **Collection: the copies you want and the ones you own** · M. Owner
  intake, 2026-12-18: *Track books I want physically and what I actually own
  (new page)* (D-249, **amends D-121**'s *not a page of its own*). Owning is
  recorded since 5.17, but only as a Library filter, and nothing says you want
  a copy. Not a cutover gate. Depends on 5.53, 5.17b and 5.7.
  - **The page.** Proposed `/books/collection`, *Collection* in the books
    nav (the name is asked when it is drawn), with two tabs, *Want · Own*, and
    a *Paper · Audiobook · Both* choice, in the URL. A list, never a
    dashboard: no meter.
  - **Own, by series.** Each series with a copy says how much of it you own
    (*Stormlight Archive · 3 of 5 on paper*) and opens to its books in order,
    the ones you lack shown as gaps with *Want it*. The total is the series'
    live books in the Ledger; it is derived (hard rule 2). Books in no series
    follow, by author.
  - **Want.** The wanted copies, grouped the same way, each with its format,
    its name and, while a book isn't out yet, its release date (5.7).
    **Got it** makes the copy owned, with Undo; *Remove* takes it off the
    list, with Undo.
  - **Wanting a copy isn't wanting to read it.** It changes no status, plan or
    count. A book you want and own in one format at once is allowed when the
    names differ (a nicer edition). A new book added only as a wanted copy
    gets no status (proposed), so it isn't Unlisted, which means a book you
    have; *Got it* then makes it Unlisted, as adding an owned copy does
    (D-152). **Stop and ask at plan time.**
  - **Adding.** Add books' *Add to* gains *Want on paper* and *Want the
    audiobook* beside *Physical copy* and *Audiobook*, in Search, *By hand*
    and *Paste a list*. The book's row menu and sheet gain *I want it on
    paper* and *I want the audiobook*.
  - **Not drawn yet.** The mockup gains the page, both tabs and their empty
    states, and the new destinations, at phone, tablet and desktop widths.
  *From 5.54 (TASK-284, PR #522):* the row menu's and the sheet's *I want it
  on paper* and *I want the audiobook* moved to 5.54b.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with a series of five live books, 1 to 3 owned on paper and 4
    wanted on paper, *Own* on *Paper* answers the series with 3 of 5 and books
    4 and 5 as gaps, 4 marked wanted; *Want* answers book 4 alone. *Got it* on
    4 makes it 4 of 5 and empties *Want*, and Undo restores both. Wanting a
    copy changes no `book_status` or `reading_plan` row, and no wanted copy is
    in the Library's *Physical* filter or in the sync's `#owned`. A Hardcover
    result added to *Want on paper* creates one book with no status and one
    wanted copy, and Undo removes both. In the browser (0.11) at 390 and
    1280px: the page is reached from the books nav, the tab and the format
    survive a reload, *Want it* on a gap moves it to *Want*; axe passes.

- ☐ 5.54b **Want a copy from a book's menu and its sheet** · M. From TASK-284
  (5.54, PR #522), split at its plan gate (D-249). The Collection page, its
  *Want it* on a gap and Add books' *Want* destinations are built; a book you
  have can't be wanted from its own row or sheet. The Library query and
  `bookDetail` answer owned copies alone, so neither can say a copy is wanted
  or offer to stop wanting it. Not a cutover gate. Depends on 5.54.
  - **The row menu and the sheet** offer *I want it on paper* and *I want the
    audiobook*, each gone once you own that format, and *I don't want it on
    paper* (or *the audiobook*) while it is wanted, each with Undo.
  - **The sheet** lists a wanted copy with a grey *Wanted* tag, and *Add a
    copy* gains *I own it · I want it*, which is how you want a nicer edition
    of a book you own.
  - **The Want tab's empty state** gets back *or choose I want it on paper
    from a book's ⋯ in the Library*, which the page leaves out until that
    menu item exists.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: for a book with no copies, *I want it on paper* in the row
    menu writes one wanted paper copy and no `book_status` or `reading_plan`
    row, the menu then offers *I don't want it on paper*, and Undo removes the
    copy; for a book owned on paper the menu offers no *I want it on paper*
    and still offers *I want the audiobook*; the sheet offers the same for the
    audiobook, and *I don't want the audiobook* removes the wanted copy, each
    with Undo; `bookDetail` answers a wanted
    copy with its state, and the Library's *Physical* filter leaves it out;
    *Add a copy* on *I want it* with a name, for a book owned on paper, keeps
    the owned copy and lists the named one as *Wanted*; the empty *Want* tab
    names the Library's ⋯. In the browser (0.11) at 390 and 1280px: a book
    wanted from its row menu is on the Collection's *Want*; axe passes.

- ☑ 5.55 **Add several at once, and a whole series or author** · M. Owner
  intake, 2026-12-18: *allow in search to check multiple at once (ex: search a
  series or author then add all physical)* (D-250, **amends 1.4f**'s ten
  results for this). Search adds one result at a time, and answers ten. Not a
  cutover gate. Depends on 1.4f, 5.17b and 1.4.
  - **Check any results.** Every result, yours or Hardcover's, has a
    checkbox. With one checked, a bar says *Add 4 to Physical copy*. The
    single *Add to …* button stays. The choice survives another search in the
    same sitting, so books from three searches can go in one add.
  - **One add, one Undo.** The checked books are written in one transaction to
    any destination *Add to* offers, reusing a book you have (D-61) and
    creating the rest with Hardcover's details, and one Undo takes it all
    back.
  - **A whole series or author.** Above the results, *Whole series: Discworld*
    and *Everything by Terry Pratchett*, named from the results themselves so
    a search still makes one Hardcover request. Opening one asks Hardcover
    once (cached 7 days, D-62) and lists its books: a series in order, its
    main books first and its novellas and extras under their own heading; an
    author by year. A compilation, a part of a book and a second record of one
    book are left out. Books you have say so, with what you own.
  - **Select all** checks every main book that doesn't have the destination
    yet, and says how many (*38 of 41*). An add takes 100 books at most.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`, with invented Hardcover answers: a series of five main books,
    one novella, one boxed set and a second record of book 2 lists five books
    in order and the novella apart, and neither the boxed set nor the second
    record; asking again makes no request. With book 1 owned on paper and book
    2 in the library unowned, adding all five to *Physical copy* creates three
    books, writes four copies and answers book 1 as already owned; one Undo
    removes the three books and the four copies and leaves books 1 and 2 as
    they were. 101 books is a 400 that writes nothing. In the browser (0.11)
    at 390 and 1280px: two results checked in one search and one in the next
    add together; *Whole series* then *Select all* checks only what isn't
    owned; each checkbox is named for its book and 44px on the phone; axe
    passes.

- ☑ 5.55b **Adding one and adding several save the same** · S. From TASK-287
  (5.55, PR #528). The two adds in Add books' Search differ in two places. Not a
  cutover gate. Depends on 5.55.
  - **The series.** Adding several saves a Hardcover book's series and number; a
    result's own *Add to …* sends neither, so the same book lands in its series
    or not by the button used.
  - **The inbox note.** Opened from a note's *Resolve*, a single add resolves
    the note and its Undo reopens it. Adding several leaves the note open:
    `POST /api/books/bulk { picked }` takes no `note`.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: a Hardcover result in a series added by its own *Add to
    Someday*, and the same result checked and added by the bar, create a book
    with the same series and position; with Add books opened from an inbox note,
    adding two checked books resolves the note in the same transaction, and one
    Undo removes both books and reopens it; an add that is refused leaves the
    note open.

- ☑ 5.56 **Your own title or author on a Hardcover book** · M. Owner intake,
  2026-12-18: *a way to use Hardcover data but change the title or author*
  (D-251, **amends D-87** for a name you typed). An add from Search saves
  Hardcover's title as it is, and once Calibre has the book the sync replaces
  it with Calibre's (`calibre-sync.ts`). Not a cutover gate. Depends on 1.4f,
  4.4 and 3.5.
  - **At the add.** A Hardcover result has *Edit title or author*: two fields,
    filled in, saved with the add. The book keeps its Hardcover id, cover,
    pages and year.
  - **Later.** The book's sheet edits the same two, for any book, with Undo,
    and *Use Hardcover's* or *Use Calibre's* goes back to a source's name.
  - **Yours stays.** No sync, backfill or refresh replaces a name you typed.
    **Stop and ask at plan time** (schema): proposed a mark on `books` for a
    title and for an author typed by you, and
    `book_source_names(book_id, source, title, author, hidden)` for what
    Hardcover and Calibre call it.
  - **It still finds its match.** The sync also matches a Calibre book on the
    name Hardcover gave (`book_source_names`), so your title never makes a
    second book when the real one lands in Calibre. Calibre's id matches first,
    as now.
  - **Told when they differ.** When Calibre's or Hardcover's name differs from
    yours, the book's sheet says so and the Inbox has one row for all of them
    (*2 books are named differently in Calibre*), each with *Keep mine*, which
    hides it, and *Use Calibre's*, both with Undo. A hidden one comes back
    only if the source's name changes again. Grey, never `--danger`.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: adding Hardcover's *Harry Potter and the Philosopher's Stone*
    under *Harry Potter and the Sorcerer's Stone* saves your title with
    Hardcover's id, cover and pages. A sync carrying the book under
    Hardcover's title links its Calibre id to that book, creates none and
    leaves your title. The difference is listed until *Keep mine*, is not
    listed after the next sync with the same name, and is listed again when
    Calibre's title changes. *Use Calibre's* takes Calibre's title, and later
    syncs update it as they do today; its Undo puts yours back. A book whose
    name you never typed follows Calibre as now. In the browser (0.11) at 390
    and 1280px: the title is edited before the add and on the sheet, the
    Inbox row opens the list and goes once it is empty; axe passes.

- ☑ 5.57 **Coming out takes Hardcover's release date, and keeps it current** ·
  M. Owner intake, 2026-12-18: *when adding to coming out from Hardcover, use
  Hardcover release date (and make it clear if one doesn't exist and is
  needed)* (D-252, **amends 5.7**'s typed date). Adding to *Coming out* asks
  you to type a date Hardcover often has. Not a cutover gate. Depends on 5.7,
  5.28, 1.4f and 4.4d.
  - **Filled in at the add.** With *Coming out* chosen, each Hardcover result
    shows its date (*Out 4 May 2027 · Hardcover*), and adding it saves that
    date. You can change it first.
  - **Missing is said plainly.** A result with no date reads *No release date
    on Hardcover*, and its add asks for one: type it, or choose *No date yet*.
    Nothing is saved as undated without that choice. Adding several (5.55)
    names how many have no date before it writes.
  - **Kept current.** After the nightly Calibre sync, each book on Coming out
    with a Hardcover id is asked again at most once a week. A moved date is
    saved and its row says *was 4 Mar*; a missing date is filled in. A date
    you typed is never replaced; when Hardcover's differs, the row says so
    with *Use Hardcover's date*. *Check dates* on the page runs the same thing
    by hand. No page render asks Hardcover.
  - **Stop and ask at plan time** (schema, and how a date is written):
    proposed on `releases` a source (`hardcover` or `hand`), the date before
    the last move and the day it moved. The dates there today count as typed.
    Also asked: what a date Hardcover gives as 1 January or 31 December
    means, since it may stand for a year alone; the plan counts them in a dry
    run first.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`, with invented Hardcover answers: adding a result dated
    2027-05-04 to *Coming out* writes that date with source `hardcover`; a
    date typed over it writes `hand`; a result with no date and no choice is a
    400 that writes nothing. A check that answers 2027-06-01 saves it and
    keeps 2027-05-04 as the old date; one that fills an empty date marks no
    move; a `hand` date is unchanged and the difference is reported; a book
    asked less than 7 days ago makes no request; a 429 stops the run and keeps
    every date. In the browser (0.11) at 390 and 1280px: the date shows before
    the add; the dateless result asks for a date or *No date yet*; a moved
    book's row reads *was 4 May*; nothing resolves to `--danger`; axe passes.
- ☐ 5.57b **A year alone, and an edition's own date** · S. From TASK-293
  (5.57, PR #536). Two ways a Hardcover date on *Coming out* still misleads.
  Not a cutover gate. Depends on 5.57.
  - **The year alone.** Hardcover's 1 January or 31 December reads *2027* on its
    row, but the row sits under *January 2027* or *December 2027*, and under *Out
    now* from that January on. It should have a group of its own year.
  - **An ISBN's edition.** A book added by its ISBN takes that edition's date;
    the weekly check asks for the book's, so a paperback's date can move to the
    hardback's and read as a move.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: a book dated 2027-01-01 by Hardcover is listed under *2027*, after
    every month of 2027, and not under *Out now* on 2027-02-01; the same date
    typed is under *January 2027*; a book added by an ISBN whose edition is dated
    2027-05-04, its book 2026-11-03, keeps 2027-05-04 with no move after a check.

- ☐ 5.57c **A year alone everywhere else** · S. From TASK-324 (5.57b, PR #545).
  *Coming out* reads Hardcover's 1 January or 31 December as the year alone,
  but three other readers still take it as a real day: the Collection's date,
  *Finish this series*' *not out* (`seriesToFinish`) and `plan_suggestions`'
  *Coming out* and *Catch up* reasons. So from 1 January such a book can be out
  there and not on *Coming out*. Not a cutover gate. Depends on 5.57b.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with a book dated 2027-01-01 by Hardcover and today
    2027-02-01, the Collection says *2027*, *Finish this series* counts it as
    not out, and no suggestion reason calls it out or says *1 Jan*; the same
    date typed reads as it does now.

- ☑ 5.58 **Filter the planning sheet by genre, tag, length and what you own** ·
  M. Owner intake, 2026-12-18: *improve planning a quarter; one idea is search
  by genre/tag* (D-253). The sheet finds a book only by its title, author,
  series or universe, so a mood (*something short*, *some horror*) can't be
  looked for. First of the planning entries 5.58 to 5.64. Not a cutover gate.
  Depends on 2.10c, 5.23 and 5.38c.
  - **The filters.** *Genre* (Calibre's, at any level, through
    `book_genre_levels`), *Tag* (`books.subjects`), *Length* (*Short* under
    80k words, *Medium* to 150k, *Long* above; proposed), *Own it* (*Paper ·
    Audiobook · Ebook*), and *Standalone · In a series*. They combine, and
    each choice shows how many To read books it leaves.
  - **They narrow everything on the sheet:** the search's matches and every
    suggestion group. With a filter on and nothing typed, *Everything that
    matches* lists the rest of your To read and Unlisted books under the
    groups, 20 at a time, in series order (2.10c's hold applies, so book 3 of
    an unread series isn't offered).
  - A filter lasts until the sheet closes (proposed); none is stored.
  - **Drawn first, with 5.59 to 5.64.** The seven planning entries share one
    sheet, so the mockup draws it whole, at phone, tablet and desktop widths,
    before any is built: what shows on opening, what is one tap away.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`, with To read books A (`Fantasy.Epic Fantasy`, 60k words, owned
    on paper, standalone), B (`Horror`, 200k, book 1 of a series) and C
    (`Fantasy`, 200k, tag *heist*): *Genre: Fantasy* leaves A and C in the
    suggestions and the matches; adding *Short* leaves A; *Tag: heist* leaves
    C; *Own it: Paper* leaves A; *In a series* leaves B, and not its unread
    book 2. Each choice's count equals the books it leaves. A book of unknown
    length is in no length. In the browser (0.11) at 390 and 1280px: choosing
    a genre with nothing typed lists *Everything that matches*, clearing it
    brings the groups back, placing a filtered book writes one `reading_plan`
    row with Undo; axe passes.

- ☑ 5.59 **Better reasons: catch up, owned and unread, waiting longest, like
  your favourites** · M. Owner intake, 2026-12-18 (D-253). Four suggestion
  groups `plan_suggestions` lacks. Not a cutover gate. Depends on 5.58 and
  5.53.
  - **Catch up before the next one:** a series with a book on Coming out dated
    up to six months after the target ends (proposed) and earlier books
    unread: its next unread book, *Catch up: book 4 is out 4 May · 2 to go*,
    the soonest date first. It is the sheet's first group, since it has a
    date, and it joins *Recommended* too.
  - **Owned and unread:** a To read or Unlisted book you own on paper or as an
    audiobook (5.53's `own` copies; an ebook alone doesn't count, since
    Calibre holds most of the library).
  - **Waiting longest:** To read books by when you added them, the oldest
    first. A book loaded at the cutover has no date, so it reads *On your list
    since before the app* and sorts before every dated one (proposed).
  - **Like your favourites:** unread books sharing an author or a narrowest
    genre with a book in any year's top ten, the reason naming it (*Like
    Piranesi, #2 in 2025*). Rules over your own data, no AI; learning from
    the whole history and mood stays *Later* (L-14).
  - Every group keeps 2.10c's series order, the one-group-per-book rule and
    5.58's filters. Where the other three sit in the order is asked at plan
    time (proposed: after *On deck*).
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`, target 2027-Q1: series S with book 1 read, 2 and 3 To read and
    book 4 on Coming out for 2027-05-04 suggests book 2 under *Catch up*, with
    *2 to go*, and not book 3; with book 4 undated it isn't in that group. A
    To read book owned on paper that no earlier group lists is under *Owned
    and unread*; one only in Calibre isn't; a wanted copy doesn't count.
    *Waiting longest* lists a book with no added date before one added
    2026-12-05. With a Horror book ranked 2nd in 2025, an unread Horror book
    is under *Like your favourites* naming it, and with it ranked 11th it
    isn't. No book is listed twice, and none of the four lists a Read, DNF or
    Parked book.

- ☑ 5.59b **Like your favourites, spread across your favourites** · S. From
  5.59 (TASK-297, PR #521): on the seed all ten rows read *Like Light Bringer,
  #1 in 2026*, since one common genre path matches many To read books and the
  best favourite wins every tie, so the group names a single favourite. Take
  at most two books per favourite, the favourites in turn (best rank, then
  latest year), so ten rows name up to five. Not a cutover gate. Depends on
  5.59.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`, target 2027-Q1: with favourites A (#1 in 2026) and B (#3 in
    2025) and twelve To read books sharing A's genre and three sharing B's,
    *Like your favourites* lists two books naming A, then two naming B, then
    the rest naming A, ten in all; a book past the ten is in a later group, as
    today.

- ☑ 5.60 **A quarter recipe: the mix you want** · M. Owner intake, 2026-12-18
  (D-253). A budget in words says how much fits, not whether the quarter is
  any good. A recipe says the mix: *one long, two short, one reread, one new
  author, one from my shelf*. Not a cutover gate. Depends on 5.58.
  - **A recipe is a short list of slots**, each a kind and a count: a length,
    a genre, *A reread*, *A new author* (none of theirs read), *Owned on
    paper*, *An audiobook*. One recipe, kept until you change it; there is no
    default, and the sheet works as today without one. **Stop and ask at plan
    time** where it is kept (proposed a small table, no `user_id`, exported).
  - **The sheet shows what's filled.** Each slot names the planned book that
    fills it, or reads as open; tapping an open slot sets 5.58's filters to
    it. Which book fills which slot is derived (hard rule 2): slots in the
    recipe's order, books in the quarter's order, a book filling one slot.
  - A recipe never blocks a placement and never reads as a failure: an open
    slot is grey, and nothing says *behind*.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with the recipe *1 long, 2 short, 1 new author* and a 2027-Q1
    holding a 200k and a 50k book by authors you've read and a 60k book by one
    you haven't, in that order, the long slot and both short slots are
    filled and *new author* is open; a second book by an unread author fills
    it; a 60k book fills one slot, never two. Taking the 200k book out of the
    quarter reopens the long slot. The recipe is the same for 2027-Q2, and
    with none saved the sheet draws no slots. In the browser (0.11) at 390 and
    1280px: a recipe is made and changed by keyboard, an open slot sets the
    filters; nothing resolves to `--danger`; axe passes.

- ☑ 5.61 **Draft my quarter** · M. Owner intake, 2026-12-18 (D-253). One tap
  proposes a whole quarter to argue with, instead of a blank one. Not a
  cutover gate. Depends on 5.58, 5.59 and 5.60.
  - **The draft** fills the room left from your suggestions and To read books,
    keeps every book already planned, and follows, in order: the recipe's open
    slots, then *Recommended*'s order, with no more than two books of one
    series and one of one author outside a series (proposed), never over the
    budget. Filters in force hold. Each pick says why it is there.
  - **Yours to change.** Each pick has *Keep*, *Swap* (the next book that fits
    its slot and the room) and *Drop*; *Reshuffle* redraws the ones you
    haven't kept. The total against the budget follows along.
  - **Nothing is saved until *Add these 6*,** one transaction with one Undo. A
    draft is worked out on request and lives only in the open sheet.
  - It drafts an open quarter only (5.34). Rules, not AI.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with 500k of room and a recipe of one long and two short, the
    draft fills those slots first, totals at most 500k, holds no book twice,
    none already planned, Read (but a reread slot's), DNF or Parked, and no
    book whose series has an earlier unread one outside the draft. The same
    seed gives the same draft; another seed with two books kept returns both.
    *Swap* answers a book not in the draft that fits the room. With too few
    books the slot stays open and the draft says so. Drafting writes nothing;
    accepting six writes six plan rows at the quarter's end in the draft's
    order, promoting an Unlisted one, and one Undo restores the quarter and
    the status. A closed quarter is a 409. In the browser (0.11) at 390 and
    1280px: draft, keep two, reshuffle, swap one, accept, Undo; the changes
    are announced; axe passes.

- ☑ 5.62 **Look back before you plan** · M. Owner intake, 2026-12-18 (D-253).
  Planning the next quarter starts without saying how the last one went, so
  the same overfull plan gets made again. Not a cutover gate. Depends on 5.35
  and 2.1.
  - **The card** opens the next quarter's planning, under the *Plan the next
    quarter* reminder's sheet: books and words planned and read, what was
    carried over, the genres read, and the pace: *You read about 31 minutes a
    day; your setting is 45*. It folds away, and stays folded for that
    quarter.
  - **A budget you'll really read.** *Plan at 31 minutes a day* changes the
    reading pace setting (2.0), which every budget reads, with Undo. *Keep 45*
    does nothing. Never red, never *behind*.
  - **What was planned has to be kept.** Closing a quarter (5.35) moves books
    out of it, so the plan as made can't be read back later. **Stop and ask at
    plan time** (schema): proposed, *Done planning* records the books and
    words planned then on its `quarter_planned` row, a fact about that day, as
    2.7's accepted total is. A quarter without one shows what was read only.
  - The pace is the words finished in the quarter over its days and your words
    a minute, derived; a book of unknown length is named as left out.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with 6 books and 600k words recorded at *Done planning* for
    2027-Q1, 4 of them (400k) finished in the quarter and 2 carried, the look
    back for 2027-Q2 says 6 planned, 4 read, 400k of 600k and 2 carried, and
    the minutes a day 400k words come to over 90 days at your words a minute.
    Moving the carried books afterwards changes no figure. A quarter with no
    record answers its reads and no planned figure. Choosing the pace saves it
    and the target's capacity follows; Undo restores it. In the browser (0.11)
    at 390 and 1280px: the card shows first, folds, and stays folded after a
    reload; nothing resolves to `--danger`; axe passes.

- ☑ 5.63 **Finish a series: what's left, and how long it takes** · M. Owner
  intake, 2026-12-18 (D-253). 5.51 plans a series one book at a time; nothing
  says what the rest of it costs. Not a cutover gate. Depends on 5.51 and
  5.61.
  - **From a series' page and from the sheet** (a suggestion's ⋯, and a search
    match's series): *Finish this series* lists its unread books in order with
    their words, the total, and about how many quarters that is at your budget
    if you read nothing else.
  - **One tap plans it.** *Put 2 in Q1 and 3 in 2027*: the first unread books
    that fit the room left go in the open quarter, in order, and the rest in
    the bare year, since a later quarter isn't open yet (5.34). For a fourth
    quarter the rest go in the next year. You can move the line between the
    two first. One transaction, one Undo. A book already planned stays where
    it is and says so, and the sheet names any book that would then be planned
    after a later one of the series.
  - A book of unknown length is listed as that and goes with the rest. A
    series waiting for a book that isn't out (5.43) says so.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: a series of six 100k books, 1 read and 5 planned in bare 2027,
    with 250k of room in 2027-Q1: four books and 400k words are left to plan;
    the offer is 2 and 3 in 2027-Q1 and 4 and 6 in 2027. Accepting writes
    those four rows, leaves 5's as it was, and one Undo removes the four. With
    none of them planned and 2027-Q4 the target, the rest go in 2028. With no
    room, all go in the year. In the
    browser (0.11) at 390 and 1280px: it opens from the series page and from
    the sheet, moving the line by keyboard changes both figures; axe passes.

- ☑ 5.64 **Surprise me** · M. Owner intake, 2026-12-18 (D-253). When every
  choice looks the same, the sheet picks. Not a cutover gate. Depends on 5.58
  and 5.61.
  - *Surprise me* on the planning sheet shows one To read or Unlisted book, at
    random, that fits the filters and the room left and breaks no series
    order, with its cover, its line and why it fits (*62k words · fits the
    180k left · a genre you haven't read this year*). *Put in Q1* places it,
    with Undo; *Another* draws again and doesn't repeat until every fitting
    book has been shown.
  - With nothing that fits, it says which filter or limit to loosen.
  - No animation that motion settings would have to undo; the pick is
    announced.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with three fitting books and one too long for the room, three
    draws in one sitting answer the three, each once, and never the long one;
    a book held by an unread earlier one is never drawn; with a filter that
    leaves none the answer is empty and names the filter; drawing writes
    nothing. In the browser (0.11) at 390px: *Surprise me*, *Another*, *Put in
    Q1*, Undo, by keyboard, with the pick announced; axe passes.

- ☐ 5.65 **A book not out by the quarter's end isn't drafted or drawn for it**
  · S. From 5.64 (TASK-306, PR #540): *Draft my quarter* and *Surprise me* take
  any To read book that fits, one whose release is after the quarter ends
  included, so either can fill Q1 with a book you can't read until Q2. Leave
  such a book out of both, for that quarter only. The sheet's lists and its
  search still show it, and you can still place it by hand. Not a cutover
  gate. Depends on 5.61 and 5.64.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`, target 2027-Q1, with three To read books that fit: one
    released 2027-04-02, one 2027-03-30 and one with no release. Over ten
    seeds the draft and *Surprise me* list the last two and never the first;
    with 2027-Q2 as the target all three can be listed. The first is still in
    the sheet's search, and *Put in Q1* on its row places it.

- ☐ 5.66 **A row's *Put in Q1* never plans a book twice** · S. From 5.64
  (TASK-306, PR #540): an Unlisted book's row on the planning sheet is placed
  through the add (`POST /api/books`), which doesn't look for a plan made
  since the sheet was read. Planned in another quarter meanwhile, in a second
  tab or on the phone, the book ends up in both. *Surprise me* and the draft
  refuse it and name the quarter (`placeMany`, D-267 (5)); the row does the
  same. Not a cutover gate. Depends on 5.64.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with an Unlisted book listed on the sheet for 2027-Q1, then
    placed in 2027-Q2, *Put in Q1* on its row is refused, the row names Q2,
    and the book has one plan row, in Q2. One planned nowhere is placed and
    To read, as today, and its Undo makes it Unlisted again.

- ☐ 5.67 **A status undo never leaves a plan row that disagrees with the book**
  · S. From 5.32 (TASK-314, PR #548). `undoBookStatus` refuses once the book
  has a planned reread again, but not in two cases. (1) A Read book is set to
  To read, planned in another period, then the To read is undone: it is Read
  with a plain row there, which reads as *planned there and read*. (2) A book
  is finished, a reread of it is planned, then the finish is undone: a To read
  or Reading book holds a `reread` row. Refuse both, changing nothing, as
  5.18's undos do. Not a cutover gate. Depends on 5.32.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: a Read book with a reread planned in 2027-Q1 is set to To
    read, then planned in 2027-Q2; undoing the To read is refused and the book
    is still To read with one plan row, in Q2. A To read book is finished and a
    reread planned in 2027-Q2; undoing the finish is refused and the book is
    still Read with that reread. With nothing planned in between, both undos
    work as today.

- ☑ 5.68 **Even out leaves the quarters already over alone** · S. From 5.45b
  (TASK-317, PR #561). *Even out the quarters* spreads the year over all four
  quarters, and since 5.34b it is on only once every quarter is open, so in
  the year you're in that is from the middle of September: it then puts books
  still to read into Q1 and Q2, which are over, where they count against
  nothing you can still read. In that year, spread the books still to read
  over the quarter you're in and the later ones, and leave the rest where it
  is. A later year is as today. **Stop and ask at plan time:** what a book
  left unread in a quarter that is over does (5.35's review decides it;
  proposed: it stays). The same work settles a second gap: with a book in two
  of the year's quarters (read in one, a reread planned in another, 5.26) the
  sheet shows *Even out*'s figures and the write then refuses (409). Say so
  before the press. Not a cutover gate. Depends on 5.45b and 5.34b.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: with today 2026-09-20, N = 2, a minute a day (so 2026 is over)
    and four To read books of 100k, three in 2026-Q3 and one in 2026-Q4,
    *Even out*'s line and the layout it writes put two books, 200k, in each of
    Q3 and Q4 and none in Q1 or Q2, in the same order. With a book in both
    2026-Q3 (read) and 2026-Q4 (a planned reread) on that day, *Even out* is
    `aria-disabled`, its reason says a book is in two of the year's quarters,
    and a press sends no request.

- ☐ 5.69 **Stop a run, and start it again** · M. From the screen audit (batch D:
  SA-12, `docs/review/screen-audit.md`); owner, 2026-12-28, D-286. The mockup
  (`queue`, third frame) draws *Stopped · 3* at the foot of comics' *Done*, *dropped
  at issue 9 of 28*, and nothing stores a stopped run. Depends on 5.5 (the closing
  card) and 1.10 (the queue); 5.16 (parked runs) follows and uses the same table.
  - **Stored per run, never on an issue or a placement.** Proposed
    `run_put_away(run_id PRIMARY KEY → runs, kind IN ('parked', 'stopped'),
    put_away_on date NOT NULL, reason text)`, no `user_id` (D-91), in
    `src/db/export-tables.ts`: one row, so a run is never both. **Stop and ask at
    plan time** (a new table). `run_state` and `run_readiness` don't change, and
    no read state is written.
  - **Stopping** is in the run's `⋯` menu, on a run part read. It asks for a
    reason, with *Skip*, as a book's *Did not finish* does (5.5), takes the run
    off Up next, and offers one Undo that puts all of it back. The run leaves
    *In flight* and the dashboard, and its page says *Stopped Dec 2026 · Start again*.
  - **Reading in it starts it again:** marking any of its issues takes the row
    away in the same transaction, the message says so, and Undo reverses both.
  - **A run that needs it first stays blocked** and says why: its page names the
    stopped run as stopped.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 390 and 1280px: stopping a run read to issue 9 of 28
    with a typed reason takes it off *In flight* and lists it under *Stopped · 1* on
    *Done* as *stopped at issue 9 of 28* with the reason; marking its next issue puts
    it back on *In flight*, and Undo of that mark puts it back under *Stopped*, reason
    kept. A run with it as a hard prerequisite still reads *1 run first*. `npm test`:
    no `issue_progress` row changes on a stop, its Undo or *Start again*, and the
    export test passes with the new table.

---

## Phase 6 — Polish, in any order

**Goal:** Polish, in any order. **Milestones:** M19–M21 (6.2b in M12).

- ☐ 6.1 Global search, `Ctrl+K`, across runs, issues, books, series, events · M.
  The overlay also takes verbs: a `>` prefix lists *Actions on this screen*
  (`> mark through #160`, `> move Piranesi Q3`, `> queue Priest BP top`) above
  *Results*, and results are grouped Comics · Books · Watch. The shortcut shows
  in the sidebar; on the phone the trigger is the 44px search icon.
  *From 1.8b (TASK-015, PR #114):* the thumb bar's and the
  dashboard header's *Search (Ctrl K)* slot is drawn, `aria-disabled`, until this
  lands. Turn on the `search` item in `NAV_ITEMS` and the slot becomes a link
  to it (`SearchVerb` in `ThumbBar.tsx`).
  *From 2.2i (TASK-052, PR #201):* `design/mockups.html` and
  `design/mockups-index.md` still draw and describe the phone bar's Search icon
  where D-113 put Settings' gear. Redraw the bar with the gear (and this
  trigger wherever Search lands on the phone) when this is built.
  *From 6.23 (2026-11-24, D-177):* frame F16 in `design/MR-F-Unbuilt-2.dc.html`
  draws search on the phone: *Search everything*, verbs first, opened from the
  bar (D-178). The bar's button is 6.25's.
  *From 6.25 (TASK-149, PR #356):* the thumb bars' and the desktop headers'
  Search slots are gone (D-178). Search is `SearchButton.tsx`, drawn
  `aria-disabled` in the phone bar, at the tablet rail's foot, above the icon
  rail's switch and as *Search · Ctrl K* under the sidebar's wordmark; Ctrl K
  binds nothing yet. Turning on the `search` item makes each a link (the rail
  and the sidebar skip the item in their foot, so none is drawn twice).
  *From 5.30 (owner intake, 2026-12-02):* a To read or Unlisted book's result
  carries *Start reading*, 5.30's one-tap verb, as its Library row does.

- ☐ 6.2 Stats and year in review — depends on 1.5 and 2.1b · L
  Five charts per product § Metrics: books/year with plan overlaid, genre mix
  planned vs read, track completion (block rows, D-29), reading velocity, publication-decade
  coverage. No streaks. **The provenance line lives here** (D-40, FP-D4): *73 of
  10,834 issues logged…*, small and grey, is the one place the catalogue total
  appears; the dashboards no longer carry it. The dashboards' *2026 so far*
  rollups link here. *From 1.23:* books per year splits read from listened,
  and listens get their own count (books listened per year).

- ☑ 6.2b **True unlock cost** — moved to 2.4/2.6, where the comics dashboard
  needs it. What remains here is the run-list *sort* by unlock cost and by
  leverage, once the views from 2.6 exist · S

- ☐ 6.3 Prereq graph visualization · M

- ☐ 6.4 PWA: manifest, service worker, queued offline writes · M. Drives the
  sync pill from 1.8 (*Offline · 3 marks queued*); a queued write is never
  silent. **Undoing a queued write removes it from the queue** and makes no
  network call (UX-X02, F8). The failure toast is `role="alert"` (*Couldn't
  save #141, kept offline · Retry*); `queued → online` shows *Synced ✓* for 2s,
  the pill's dot cross-fading amber to green. The mockup's `states` gains three
  frames: failed, retrying, undone while queued.
  *From 6.23 (2026-11-24, D-177):* frames F11–F15 in
  `design/MR-F-Unbuilt-2.dc.html` draw the offline strip and sync pill's three
  new states: retrying (amber, with a countdown), failed (a grey ×) and undone
  while queued (MR-D22). They supersede `states`' offline frame.

- ☐ 6.8 Events page with your read-it/skip verdicts · S

- ☐ 6.10 Master list: a *Fits Q2 · 56k* chip and a *Pick one* button (one
  highlighted row with *Another* and *Plan for…*), plus saved views (as 2.9) · S.
  Also product B3 and the route table's `/books/list` row (architecture § Routes and data access): **sort by word
  count** (moved to 2.2e with the Library's other sorts, D-110), and a **series-completion filter** (*complete · in progress · not
  started*, read from `series_progress`, never computed in the app).
  *From TASK-047 (2.2e, PR #194):* the sticky desktop filter
  rail (search, chips and *Sort* in a right column from 1024px, the mockup's
  `blist` desktop frame) is not built: 2.2e puts *Sort* inline beside the status
  filters at every width. The rail goes with this entry's saved views.

- ☐ 6.11 Density toggle in Settings → Appearance: `.app[data-density="compact"]`,
  desktop only, 32px rows, `.chk` min-height 2rem · S. Compact sets `--row-h`
  to 32px (1.8a), a 16px check ring and 13/18 mono labels (STYLE_GUIDE §5).
  *From TASK-045 (2.0, PR #193):* 2.0 builds Settings with *Reading
  pace* and *Data* only (owner, 2026-11-04). This task adds the *Appearance*
  group the mockup draws: the *Light / Dark / System* **Theme** row beside the
  density toggle. `reading_settings.theme` exists (`system`, `light` or
  `dark`) and nothing reads it yet, so the row needs the app to apply it
  (`data-theme` on the root).

- ☐ 6.12 **Reading-session timer** — deferred from 2.1b by D-8 · M. The
  start/stop timer, the **timer chip** in the thumb bars and desktop sidebar
  footer, and the two surfaces gated behind five sessions: the dashboards'
  **Tonight** fit card (*6 issues of Claremont · or the rest of …*, one evening
  ahead only) and *Estimated time to finish* on the run hero and in-flight rows.
  Mockups `session`, `dashextras`. 2.1b already ships after-the-fact entry, so
  this is the convenience, not the capability.

  Two things to settle when it lands (R1-12): a running timer is **a row**
  (`started_at`, nullable `ended_at`), not local state, so starting it on the
  phone and stopping it on the desktop works; and stopping one past a threshold
  (4h is the suggestion) opens the sheet with the minutes editable and
  unconfirmed, so a timer left running overnight cannot silently set
  minutes/day through *Use these*.

- ☐ 6.13 **Better sign-in than one passcode** (D-23) · M. Until then the app
  is protected by `APP_PASSCODE` set to four or more random words (a START-HERE
  Step 14 gate, R2-12). *From TASK-061 (1.26, task/1.26-books-cutover):* no
  longer a gate: the owner's own numeric code stands (D-202, 2026-12-02), so
  until this entry the login is a short code behind 1.11's one-second delay.
  Replace it with username + password (hashed, e.g.
  argon2/bcrypt) or another method chosen when the task starts — decide the
  method with the owner first. Keep what R2-11 fixed (a bad or stale session
  redirects to `/login`; route handlers answer 401), keep 1.11's one-second
  wait on every failed credential (D-36), and keep `GET /api/export`
  behind it. **Check:** a wrong credential is refused and a right one signs in,
  an old `rt_session` cookie is rejected after the switch, and every page and
  route handler still refuses an unsigned request.

- ☐ 6.14 **Sidebar toggle** (UX-N08) · S. 1.8 sets the sidebar's state by width
  (D-33: collapsed 64px at 1024–1279px, 224px from 1280px); this adds the
  toggle that overrides it, desktop only. A button with `aria-expanded`, a
  `--dur-3` width transition over `grid-template-columns: var(--side-w) 1fr` so
  the main column reflows without a jump, and the choice kept in `localStorage`
  (not the database). Collapsed, the sync pill and timer chip are icon-only
  with an `aria-label`. The tablet's navigation rail (768–1023px) has no toggle.
  **Check:** `/comics` at 1280px renders in both states with no horizontal
  overflow, and the choice survives a reload.

- ☐ 6.15 **A favicon** · S. Follow-up from PRs #67 and #69: `/favicon.ico`
  returns 404 on every page load, which shows as a console error in every
  ui-verifier run. Add the icon through the App Router's `app/icon` file
  convention. It stays behind the passcode gate: `/api/health` is the only
  route outside it (CLAUDE.md), and nothing joins it. 6.4's manifest reuses
  the same art.
  **Check:** signed in, the icon route Next emits returns 200, and loading
  `/comics` logs no 404.

- ☑ 6.16 **A malformed request body is a 400, not a 500** · S. Follow-up from
  PR #63, task 1.2: `POST /api/progress/issue` returns 500 on a body that
  isn't JSON, because `req.json()` throws. Every route handler that reads a
  body answers non-JSON, or JSON of the wrong shape, with a 400 and writes
  nothing.
  **Check:** a vitest sends each body-reading route a non-JSON body and gets a
  400, and the row counts of the tables it writes are unchanged.

- ☐ 6.5 Keyboard shortcuts: `j`/`k`/`x`/`/` · S. The keyboard layer (UX-N23):
  a focused-row state on desktop (2px `--brand` ring at half strength on
  `--raise`), a `?` sheet listing `j/k`, `x`, `Shift-x` (range), `/`, `Ctrl K`
  and `g c` / `g b` / `g w`, and the `?` hint beside `Ctrl K` in the sidebar
  footer. **Desktop mark reach** (UX-X03, F6): the header verbs stay (D-25), and
  with a mouse or trackpad (`(hover:hover) and (pointer:fine)`) a spine or queue
  row also reveals a small *Mark read* button on hover or focus, with `x` as its
  shortcut. Phone and tablet are unchanged: their check is already one tap.

- ☐ 6.6 Goodreads and StoryGraph CSV import · M

- ☐ 6.17 **Activity: the reading log as a page** · M. Backlog intake,
  2026-10-20 (owner: *total books read each year, and a past list of read books
  and activity*). The yearly totals exist (`books_by_year`, `/books`' year
  chips) and 6.2 charts them. What has no page is the log itself. Depends on
  1.5 and 1.17.
  - `/activity`: every finished read, latest first, grouped by month under year
    headings, each year with its totals (*2026 · 31 books · 412 issues*).
  - Book rows come from `read_events`, with start, finish and days taken
    (1.17).
  - Comic reads come from `issue_progress`, grouped per run per day: *6 issues
    of Claremont — Uncanny X-Men, #141–146*.
  - Watch events join once Phase 8 exists, and music listens after Phase 9.
  - Filters by medium and year. Undated reads sit at the foot, under *No date*.
  - The sidebar gains *Activity*. Rows come from an `activity_log` view;
    nothing is stored.
  - *From 6.23 (2026-11-24, D-177):* frames F9 and F10 in
    `design/MR-F-Unbuilt-2.dc.html` draw `/activity`: by month under year
    headings with each year's totals, medium chips, and undated reads in one *No
    date* group at the end (MR-Q20). It sits in the tab row after *Progress*
    (D-178).
  - **Check:** a book read in two different years appears in both (D-65); six
    marks in one run on one day render as one row with the range; undated reads
    come last; each year's book total equals `books_by_year`'s.

- 6.7 — removed 2026-10-08 (coverage check; R0 had flagged it): it duplicated
  7.6 word for word. 7.6 keeps the digest, because Phase 7's *after Phase 4*
  framing fits an email about verified releases (CLAUDE-CODE-PROMPTS). The
  number is not reused.

- ☐ 6.18 **Drop `user_id`: the schema is single-user** (D-91) · L. Owner,
  2026-10-27. The 12 tables with a `user_id` (`issue_progress`,
  `edition_progress`, `book_status`, `read_events`, `reading_plan`,
  `reading_settings`, `run_queue`, `shelves`, `inbox`, `series_follows`,
  `author_follows`, `universe_follows`) lose it, and each primary key
  becomes its entity id. `etl/views.sql` drops its `user_id` columns and its
  `CROSS JOIN users`; `currentUserId()`, the app's queries, the ETL's `$OWNER`
  and the test fixtures follow (architecture § 14 goes). Whether `users`
  stays for sign-in (6.13) is decided at the plan gate. Comics read state
  still keys on the placement.
  *From TASK-087 (4.3, PR #274):* `reading_settings.show_covers` has been
  unused since D-156 (*Show covers* is a per-device cookie); this migration
  drops that column too, while `reading_settings` keeps its pace columns.
  *From the architecture review (owner, 2026-12-26, D-282):* **after 6.79 and
  6.80**, so that this change is spread over small modules instead of two very
  large files.
  *From TASK-354 (6.64, PR #649):* with `user_id` gone, a route's own 401 is all
  that keeps a request with a bad session from the rows (today its missing user
  matches none). The range undo, `DELETE /api/progress/range`, has no test for
  that; check the other writes for the same gap.
  **Check:** the migration ships `drizzle/down/<tag>.sql` and passes an
  up → down → up test on the TEST database; a vitest over the fixture data
  shows every view returns the same rows before and after, less the
  `user_id` column; `user_id` appears nowhere in `src/` or `etl/` outside
  `drizzle/`; `npm run test:all` is green.

- ☑ 6.19 **Remove Open Library** (D-94) · S. Owner, 2026-10-28. Once
  Hardcover is in use (1.14b and 1.4f merged and the owner content with
  them). It removes `src/lib/openlibrary.ts` and its tests, the
  `open_library_cache` table, `books.open_library_id` (the *metadata pending*
  test in `src/db/queries.ts` becomes `hardcover_id IS NULL`), the Open
  Library code in `etl/enrich_books.py` and `etl/calibre.py`, the
  `openlibrary` source in `book_details.csv`, `etl/.openlibrary-cache.sqlite`
  from `.gitignore` and git.md's never-commit list, and the Open Library lines
  in architecture § Metadata sources and data model 2.15. Both removals are
  approved (owner, 2026-10-28). Decided `open library` rows in
  `book_review.csv` stay: they are decisions about the workbook's titles.
  *From TASK-040 (1.4f, PR #174):* *Add books* asks Hardcover since 1.4f,
  so Open Library is read by nothing; its arms left the search, the add and
  the screen there. Still naming it as Add books' source, for this task to
  correct with the removal: `docs/01-product.md` (the metadata row, F-15 and
  F-19 in the feature index and F-15's outcome, the 2.15 add table and its
  paragraph), `docs/HANDOFF.md` (the media table, the add rule, the API
  table, the live-API paragraph, the add-surface row), and in
  `design/mockups.html` the `apistates` notes (*Live-API states (Metron,
  TMDB, Open Library)*, *Same three lines on Open Library search*) and the
  shelf-detail note on *+ Add to shelf*. `BookRow.openLibraryId` in
  `src/db/writes.ts` is set by nothing now.
  **Check:** the migration ships `drizzle/down/<tag>.sql` and passes an
  up → down → up test on the TEST database; `open_library`, `openlibrary` and
  `Open Library` appear nowhere in `src/` or `etl/*.py` outside `drizzle/`;
  `npm run test:all` is green.

- ☐ 6.20 **Last backup on Settings** · S. From TASK-045 (2.0,
  PR #193), owner, 2026-11-04. The mockup's *Data* group draws a
  *Last backup* row (*today 04:00*, `ok`); 2.0 leaves it out because the
  nightly dump goes to R2 (D-66) and the app has no read of it. This item adds
  one: a server read of the newest dump's time from R2, with its credential
  named in `docs/SERVICES.md`, shown as a row in Settings → Data. A dump older
  than 36 hours reads *late* in a grey badge, never red (colour rule).
  **Check:** (proposed; the owner agrees it by merging or edits it first)
  test with a fixture listing whose newest dump is 3 hours old: Settings →
  Data shows `Last backup`, the Eastern time of that dump and an `ok` badge;
  with the newest dump 40 hours old it shows the age and a grey `late` badge;
  with no dump or an unreachable bucket it shows `unknown`, and the page still
  renders.

- ☑ 6.21 **Redesign where the book sits, with Claude Design** · M. Owner
  intake, 2026-11-05 (owner: *stacked meters in Now with a subsequent future
  task to redesign it with Claude Design*). D-119. Depends on 2.2g and 5.12.
  2.2g's rows are a working version. This takes them to the design tool with
  real data in place: how universe, author, series and subseries read in Now, on
  the tablet and desktop heroes, and in 5.12's nested rows, including a long
  universe, a book on three levels and a book on none. The result lands as
  `design/*.dc.html` from the design tool, which is what may change those files,
  and the mockup, then the build follows it.
  *From 6.23 (2026-11-18):* the mediums review's part E asks for these frames
  (`docs/design-briefs/2026-11-mediums-review.md`, `bdash`). If the owner picks one
  there, this entry starts from that drawing.
  *From 6.23 (2026-11-24, TASK-126):* standalone Claude Design closes by
  2026-12-14, so "the design tool" here is the
  [Ledger canvas](https://claude.ai/artifact/UYEoW99o3cm13kYGYWpHPH) in
  claude.ai, with the Ledger design system (`docs/04-design.md` § 1, *In
  Claude*). A page drawn there comes into `design/` under its repo name.
  *From 6.23 (2026-11-24, D-177):* the owner took the review's recommendation,
  so this entry starts from frames E1–E6 in `design/MR-E-Review-1.dc.html`: an
  84px mono kind key per level, an indent for each deeper level, and fixed meter
  and count columns (MR-D19, `design/STYLE_GUIDE.md` §17.8).
  **Check:** (proposed; the owner agrees it by merging or edits it first) the
  design tool's frames cover phone, tablet and desktop, light and dark, the owner
  picks one, and Now and `/progress` match it; 2.2g's own Check still passes with
  its row and order assertions rewritten to the chosen drawing.

- ☐ 6.22 **A row's `⋯` menu stays on screen** · S. From TASK-093 (5.17,
  PR #266): on a 360px phone, a Library row near the bottom of the screen
  opens its `⋯` menu (`src/components/Menu.tsx`, absolutely placed under the
  button) past the bottom edge, so its last items, now *I own it on paper*
  and *I own the audiobook*, are off-screen until you scroll. The shared
  `Menu` opens upward when there isn't room below (or scrolls itself into
  view), for every menu that uses it.
  **Check:** (proposed; the owner agrees it by merging or edits it first)
  browser test at 360×780: the `⋯` of the last Library row on screen opens
  with every menu item's box inside the viewport and the first item focused;
  a row at the top still opens downward; arrow keys, Esc and Tab behave as
  before.

- ☑ 6.23 **Design review with Claude Design: the new mediums, and what was
  drawn since the feel pass** · M. Owner, 2026-11-18 (owner: *write a prompt
  to do a design review for the new mediums … also include any other design
  that hasn't been done. Even if development is done, this can be a design
  review of new features added since previous design*). Depends on nothing:
  it can run any time, and 8.7, 9.0, 10.0 and 6.21 draw from it.
  - **Why now.** The feel pass (D-40, 2026-10-05/06) drew comics, books and
    watch on the phone, comics and books on the tablet and desktop, and
    stopped. Since then each task drew its own frames in `design/mockups.html`
    from the feel pass's text, never through the design tool. Watch has three
    open conflicts (8.7) and no tablet or desktop frames. Music (9.0) and games
    (10.0) are not drawn at all, and five media don't fit the phone's media bar.
  - **The prompt** is `docs/design-briefs/2026-11-mediums-review.md`: parts A
    (navigation for five media), B (watch), C (music), D (games), E (a review
    of every frame drawn after 2026-10-06) and F (planned screens nobody has
    drawn: `/progress`, Parked, the listen queue, comics' *Coming out*, the
    prerequisite and volume-map editors, Activity, the offline states). The
    owner runs it in Claude Design. Claude Code checks its inventory against
    `main` first and cuts the roadmap excerpt it attaches.
  - **What comes back is recorded the way the feel pass was:** the review
    page and its PNGs land in `design/` as delivered, along with the style
    guide and token changes. Those paths are protected, so the design tool is
    what changes them. The owner's answers become decisions rows, and each
    entry whose drawing changed gets a note pointing at its section. It draws
    and doesn't build: 9.0's and 10.0's Checks (*the mockup gains each
    screen*) stay with them, and so does `src/app/globals.css` following any
    new token.
  *From 6.23 (2026-11-24, TASK-126):* it runs on the
  [Ledger canvas](https://claude.ai/artifact/UYEoW99o3cm13kYGYWpHPH) in
  claude.ai, not in standalone Claude Design, which closes by 2026-12-14
  (owner, TASK-126 plan revision 1). The canvas is the design tool this entry
  means. The review is its page `Mediums-Review`, delivered into the repo as
  `design/MR-Main.dc.html` (with sixteen boards). The inventory was refreshed at
  `66d3001`: `/progress`, Parked for books and the listen queue were drawn
  since, and moved from part F to part E.
  **Check:** (proposed; the owner agrees it by merging or edits it first) the
  review page and its PNGs are in `design/` as the design tool delivered them,
  covering the prompt's parts A–F at phone, tablet and desktop, light and dark;
  `design/mockups-index.md` gains a section listing each `mockups.html` frame
  the review supersedes and the roadmap entry that redraws it; the decisions
  log records where four and five media sit in the navigation and the answers
  to 8.7's three open questions; and each question the owner answered is a
  decisions row or a *From 6.23* note in the roadmap entry it changes.

- ☑ 6.24 **Built screens follow the mediums review** · M. From 6.23 (TASK-126,
  D-177). The review held most of what was drawn after the feel pass and
  redrew four built screens; the owner accepted each departure. *Remove from
  Listen next* is grey, as *Remove from shelf* is (MR-D16, frame E8). The
  finish toast keeps one *Now reading* chip and *+N · Follow…*, and *Keep
  going?* moves into the *Follow…* sheet, where *Rank it* keeps its row
  (MR-D17, MR-Q19, frame E10; amends 2.2h). The batch and finish sheets'
  steppers sit on `--sunk`, as §9 says (MR-D18, MR-Q18, frame E11). The
  Library at the phone puts *Owned* and *Sort* in dropdown chips on one row
  and draws the genre row (MR-D20, frame E7). Every phone bar's U+26B2 or text
  gear is the drawn icon. The mockup gains the review's 834px frames for
  `bookdetail`, `thisorthat`, `top`, `rebalance`, `moveplan`, `calibre` and
  `settings` (E12–E17). Frames in `design/MR-E-Review-1.dc.html` to `-3`;
  STYLE_GUIDE §17.8.
  **Check:** (proposed; the owner agrees it by merging or edits it first)
  browser test at 360px, light and dark: *Remove from Listen next* resolves to
  no `--danger` colour; finishing a book in a series shows one *Now reading*
  chip and *+N · Follow…*, and *Keep going?* is in the *Follow…* sheet; the
  batch and finish sheets' stepper buttons resolve to `--sunk`; the Library
  shows *Owned* and *Sort* as dropdown chips in one row and the genre row, and
  nothing scrolls sideways; `design/mockups.html`'s `blist`, `status`,
  `finishoffer`, `batch` and `settings` frames are redrawn from the review and
  it gains the six 834px frames.

- ☐ 6.24b **The batch and finish sheets' steppers are typed and held** · S.
  From TASK-144 (6.24, 2 of 4). 6.24 puts both steppers on `--sunk` and leaves
  their behaviour: the batch sheet's *How many issues* and the finish sheet's
  year stepper are still the plain `.stepper` markup (`BatchSheet.tsx`,
  `FinishDate.tsx`), where Settings' `Stepper.tsx` types the number on a tap
  and repeats on a hold (MR-D18's first half, D-123, frame E11). They adopt
  `Stepper` with their own bounds (the batch's 1 to the next-unread count, at
  most 50 (`BATCH_MAX`); the year's `EARLIEST_YEAR` to this year) and keep the
  44px targets in a sheet. While there, look at the finish sheet's *Year
  only* choice: in TASK-144's walk a click on its label text was intercepted
  by the radio input laid over it. From TASK-146 (6.24, 4 of 4): `Stepper.tsx`
  draws no ring while a button is held, where E11 draws a 1.5px `--brand` ring
  on the held button (the mockup's `settings` frame draws it from 6.24); the
  held button gets it, so every stepper shows the repeat.
  **Check:** (proposed; the owner agrees it by merging or edits it first)
  browser test at 360px: on the batch sheet, tapping the number turns it into
  a field, typing 7 and pressing Enter sets *How many issues* to 7 and the
  range line beneath it to the 7th unread issue; holding + for a second
  raises the count by more than one; on the finish sheet's *Year only*, typing
  last year and pressing Enter sets the year to it, and typing next year sets
  it to this year and shows *The highest is* this year; the buttons stay 44px
  and axe reports no new violations.

- ☐ 6.24c **The finish toast keeps to E10's two chip rows and its uppercase mono label** · S.
  From TASK-143 (6.24, 1 of 4), settled by the owner at TASK-146's plan. 6.24
  caps the toast at one *Now reading* chip and *+N · Follow…*, and two things
  still differ from frame E10 (`design/MR-E-Review-2.dc.html`). At 360 to
  412px a long kept chip (*Discworld - Death · subseries ×*) pushes
  *+N · Follow…* onto its own line, so the toast can have three chip rows
  (*Rank it*, the chip, *+N*) where E10's note says two at most; and the
  toast's *Now reading* label is small sentence case, as built since 2.2h,
  where E10 draws an uppercase mono label. Both are `src/components/ToastOffer.tsx`
  and `src/app/globals.css` changes (the chip's width cap or wrap, the label's
  `text-transform` and `--mono`), with `design/mockups.html`'s `finishoffer`
  redrawn beside them if it differs.
  **Check:** (proposed; the owner agrees it by merging or edits it first)
  browser test at 360px and 412px, light and dark: finishing a book whose
  series is *Discworld - Death · subseries* shows the toast with at most two
  chip rows below its title (*Rank it* on one, the *Now reading* chip and
  *+N · Follow…* on the other), the *Now reading* label resolves to uppercase
  IBM Plex Mono, nothing scrolls sideways, and every chip stays 44px.

- ☑ 6.25 **Navigation for four and five media** · M. From 6.23 (TASK-126,
  D-178). The three-media phone bar is at its width limit, so this lands
  before 9.0 adds a fourth medium. On the phone the bar reads *Ledger* · the
  current medium as a 44px button that opens the **Switch medium** sheet, then
  a 44px search button and the gear; the thumb bar's search slot goes, and
  the tab row ends with a divider and the across-media items (*Inbox*,
  *Progress*, and *Activity* once 6.17 builds it). The 834px rail's well lists
  every medium by name; the 1024px icon rail has one switch button with a
  menu; the 1280px sidebar lists every medium with the current one expanded,
  an *Across media* group, and *Search · Ctrl K* under the wordmark, and the
  desktop page headers drop their *Search* verb. Settings → Appearance gains
  *Start on* (*Last used*, or a medium) for what `/` opens (MR-D7). Frames
  A5–A10 in `design/MR-A-Navigation-1.dc.html` and `-2`; STYLE_GUIDE §17.1.
  **Check:** (proposed; the owner agrees it by merging or edits it first)
  browser test, light and dark: at 360px the bar shows the current medium as a
  44px button whose sheet lists every built medium with the current one
  `aria-current`, a 44px search button and the gear, nothing scrolls sideways,
  and no dashboard's thumb bar has a search slot; the tab row ends with a
  divider, *Inbox* and *Progress*; at 834px the rail names every medium; at
  1024px the switch button opens a menu of every medium that arrows, Esc and
  focus return work in; at 1280px the sidebar lists every medium with the
  current one expanded and an *Across media* group; with *Start on* set to
  Books, `/` opens `/books`; axe reports no new violations at each width.

- ☑ 6.26 **The Library's genre row scrolls smoothly, with arrows you can
  hold** · S. Owner intake, 2026-11-24 and 2026-11-25 (*it's choppy; if I hold
  down on the arrow it should scroll smoothly*). The genre row is the one chip
  row that still draws the browser's scrollbar (`.genre-row`, `globals.css`),
  and on Windows that scrollbar's arrows step in jumps.
  - **No native scrollbar**, as `.tabrow` and `.shelf` hide theirs.
  - **Arrows at 768px and up**, one at each end that has more to show: a tap
    scrolls about the row's width, smoothly; a held press scrolls at a steady
    speed until release or the end. Each is a named button (*Scroll genres
    left*, *right*); the chips stay in tab order. Under reduced motion a tap
    jumps the same distance, and a hold steps.
  - **The phone keeps the swipe**, with no arrows (TASK-145 redraws its
    filters). The arrows' script adds JS to `/books/list`: the plan states the
    bytes and keeps the route within its budget.
  - **Check:** (proposed; the owner agrees it by merging or edits it first) in
    the browser (0.11) at 1280px, with more genres than fit: no native
    scrollbar is drawn and there is no left arrow at the start; a tap on the
    right arrow moves `scrollLeft` by about the row's width over several
    frames; holding it for a second moves it further than a tap and it stops on
    release; at the end the right arrow goes. At 360px there are no arrows and
    the row still scrolls by touch. Under reduced motion a tap moves in one
    frame. Axe passes, and `/books/list` stays within its budget.

- ☑ 6.27 **Plainer words on every built screen** · M. Owner intake,
  2026-11-24 (*overall wording review: less fluffy, more direct*). The copy grew
  screen by screen, in the mockups' voice.
  - **Proposed first, changed second.** Every user-facing string on the built
    books and comics screens (headings, empty states, toasts, menus, sheets,
    Settings) is listed in `docs/review/copy-pass.md` with a plainer proposal
    beside it, under rules written at the file's top (say what happens; cut
    asides and adverbs; one sentence where there were two). The owner marks
    each *keep*, *take* or *edit* before any string changes.
  - **Then one change.** The accepted strings change in `src/` and in
    `design/mockups.html` (the copy authority) in the same PR, and the browser
    specs that name a string follow it. The rules go into `docs/04-design.md`
    § 11; `design/STYLE_GUIDE.md` is protected and changes only with the
    owner's permission.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `docs/review/copy-pass.md` lists every changed string with its old and new
    text and the owner's mark; no string marked *keep* changed; every accepted
    string is in `design/mockups.html` where it draws it; the browser suite
    passes; the rules are in `docs/04-design.md` § 11.

- ☐ 6.28 **The Library's genre row: *All genres* and a count on each chip** · S.
  From TASK-145 (6.24, 3 of 4; PR #346). Frame E7 (`design/MR-E-Review-2.dc.html`,
  MR-D20) draws more than 6.24's *Owned* and *Sort* dropdowns: a *Genre ▾*
  dropdown chip, an *All genres* chip that is current while no genre is
  chosen, and a count on each genre chip (*Fantasy · 212*). TASK-145 built the
  two dropdowns and left these out (the task and MR-D20 name only those).
  - ***All genres*** starts the row, current while no genre is chosen, and
    clears the genre (the status, level, owned filter and order stay).
  - **A count on each chip**, from `listCounts` (it already returns each
    genre's books), set apart as the status chips' counts are (`.chip .n`),
    named in words for assistive tech (*Fantasy, 212 books*).
  - ***Genre ▾*** is a question for the plan: the row already holds every
    genre, so a dropdown of them is only worth drawing if E7's reason holds on
    the phone. Draw it or say why not.
  - The chips add bytes to `/books/list` (about forty chips, each with a
    count): the plan states them and keeps the route within its budget.
  - **Check:** (proposed; the owner agrees it by merging or edits it first) in
    the browser (0.11) at 360px, light and dark: with no genre chosen the
    genre row's first chip is *All genres* and is current; choosing a genre
    makes that chip current and *All genres* not, and *All genres* returns the
    URL to no `genre` with the status and order kept; each genre chip reads
    *Name · n* where n is `listCounts`' count for it, and its accessible name
    says the count in words; the row still scrolls by touch and the page does
    not scroll sideways. Axe passes and `/books/list` stays within its budget.

- ☐ 6.29 **Switch medium shows what is in hand** · S. From TASK-148 (6.25, 2 of
  3; PR #354). D-178 and frame A6 (`design/MR-A-Navigation-1.dc.html`) draw
  each row of the phone's *Switch medium* sheet with its medium's Now in a few
  words and a mono count (*Uncanny X-Men #141 is next · 2 runs in flight*, *The
  Fifth Season · reading · 1 book in flight*), so the sheet doubles as a glance
  across everything in hand. TASK-148 drew icon and name only (owner, at its
  plan gate): the lines need each medium's data on every route.
  - **Where the data comes from** is the plan's question: streamed with the
    shell in a `<Suspense>` as `InboxCount` is (one query per medium, outside
    each page's budget like the Inbox count, `docs/02-architecture.md` § 7),
    or read when the sheet opens. Either way it comes from the views the
    dashboards read, and stays fresh after a mark.
  - **A medium with nothing in hand** says so in one grey line (*Nothing in
    flight*); watch says nothing more until 8.7, and music and games join with
    9.0 and 10.0.
  - **Check:** (proposed; the owner agrees it by merging or edits it first) in
    the browser (0.11) at 360px, light and dark: with a comics run and a book
    in flight, the sheet's Comics row reads the run's next issue and *N runs in
    flight* and its Books row the book's title and *N books in flight*, the
    counts in mono and equal to what the dashboards count; with nothing in
    flight a row reads *Nothing in flight*; after a mark on `/comics`, opening
    the sheet shows the new next issue; `test/query-budget.test.ts` passes and
    no page's budget grows; axe passes.

- ☑ 6.30 **The rail and the sidebar follow the last medium on a screen under
  none** · S. From TASK-149 (6.25, 3 of 3; PR #356). On `/inbox`,
  `/progress` and `/settings` the phone's tab row draws the medium you used
  last (2.2i; `ShellFrame`'s `visited ?? cookieMedium`), but the tablet
  rail, the icon rail's switch and the sidebar still draw comics' screens
  (`mediumFor`'s fallback): after a session in books the switch names Comics
  and the sidebar opens Comics. Draw the medium the tab row draws, with none
  current in the well or the media list, and comics only before any medium is
  known, without a flash at hydration (the cookie streams in).
  *From TASK-061 (1.26, PR #391), answered by the owner 2026-12-02:* PR #384
  built this for a visit in the same page load (`ShellFrame`'s `visited`):
  from `/books`, the rail's *Inbox* draws Books. A hard load of `/inbox`
  still draws comics, because the medium cookie streams in after paint and
  swapping the rail then moved the layout (CLS on `/book/[id]`). The Check's
  "after visiting `/books`" means a visit in the same page load: "same page
  load is enough" (owner). Done by PR #384 (`test/e2e/shell.spec.ts`, 6.30).
  - **Check:** (proposed; the owner agrees it by merging or edits it first) in
    the browser (0.11) at 834, 1024 and 1280px: after visiting `/books`,
    `/inbox` shows Books' screens in the rail, the switch reads *Books, switch
    medium* and the sidebar opens Books, with no medium `aria-current`; in a
    fresh context with no medium cookie `/inbox` draws comics' screens as
    today; nothing scrolls sideways; axe passes.

- ☐ 6.31 **The other sideways chip rows draw no browser scrollbar** · S. From
  TASK-163 (6.26, PR #359). Five chip rows borrow `.genre-row` and still draw
  the browser's scrollbar, whose Windows arrows step: the status screen's
  *On deck genre* row (`src/app/books/status/page.tsx`), which can run as long
  as the Library's, *Done by format* there, Progress's *Medium* row and the
  Series and Universes *Show* rows (`.series-chips`, `.prog-chips`). 6.26 hid
  it only under `.genre-wrap`. Hide it on every `.genre-row`, as `.tabrow` and
  `.shelf` do; whether *On deck genre* also gets 6.26's arrows (`GenreRow`) is
  the plan's question.
  - **Check:** (proposed; the owner agrees it by merging or edits it first) in
    the browser (0.11) at 1280px, every `.genre-row` on `/books/status`,
    `/progress`, `/books/series` and `/books/universes` has a computed
    `scrollbar-width` of `none` and `offsetHeight` equal to `clientHeight`; a
    row that overflows still scrolls by touch at 360px; nothing scrolls
    sideways; axe passes.

- ☐ 6.32 **A glyph for every kind of consumption** · M. From TASK-152 (1.17c,
  PR #361; owner, at its plan gate). Only a listen draws a glyph today (the
  headphones, named *Listened*, 1.23): a read on the page has none, so in
  *All reads* and on a row a text read is told by the absence of one. Give
  every kind its own drawn glyph, named in words, wherever a read or its format
  is shown: read, listened, watched (8.x), played (10.x), listened to an album
  (9.x), each joining with its medium. Glyph plus text, never colour alone, in
  the text's own colour.
  - **Check:** (proposed; the owner agrees it by merging or edits it first) in
    the browser (0.11) at 360px, light and dark: a book with a text read and a
    listen lists both under *All reads (2)*, the first with an image named
    *Read* and the second one named *Listened*; the Library row and the badge
    draw the same glyphs; each glyph's colour is the text's (`currentColor`),
    never `--ready`, `--blocked` or `--danger`; axe passes.

- ☐ 6.33 **Esc in *All reads*' pickers closes the picker, not the book sheet** ·
  S. From TASK-152 (1.17c, PR #361). In the book sheet's *Your record*, Esc
  inside one read's *Started* or *Finished* picker (`AllReads`, 1.17b) closes
  the whole sheet: the sheet's own keydown handler takes Esc before the list's
  window listener. TASK-152 fixed it for the status control's date controls and
  *Add a past read* (an `onKeyDown` on the panel that stops it while a control
  is open, as `ClosingCard` does); the read list needs the same.
  - **Check:** (proposed; the owner agrees it by merging or edits it first) in
    the browser (0.11) at 390px: in a Read book's sheet with two reads, *All
    reads (2)* open and read 1's *Started* picker open, Esc closes the picker,
    the sheet stays open and focus is on *Started …, read 1*; a second Esc
    closes the sheet.

- ☐ 6.34 **The `⋯` row menu gets a 44px hit area on the phone** · S. Owner,
  2026-11-30, at 1.31's walk of the Owner checklist (TASK-115), from TASK-076
  (PR #257) and TASK-123 (5.17b, PR #313). The shared `.rowmenu-btn`
  (`ReorderList`, `IssueRow`) is 32px at every width: the comics queue, the
  books Up next quarters, a shelf's list. The UI verifier found no expanded hit
  area. The owner's answer: keep the 32px button and give it a 44px hit area
  below 768px, as the UX floor allows (`docs/04-design.md` § 10, small
  buttons); Top books' own 44px button stays as it is. Whether the *Add to*
  chips (`.addto .chip`, 32px, which TASK-123's AC-5 left without one) take
  the same hit area is the plan's question.
  *From 5.53 (TASK-281, PR #516):* so is whether the finish step's *Save* and
  *Cancel* take it (`BookStatus`, 34px on the phone outside the book's sheet,
  with no larger hit area; in the sheet, and in *All reads*, they are 44px).
  *From 5.54 (TASK-283, PR #520):* the *Add to* chips are answered: they are
  44px below 768px (D-261), so this item no longer has to ask about them.
  - **Check:** (proposed; the owner agrees it by merging or edits it first) in
    the browser (0.11) at 360px: on `/books/status?tab=upnext` and the comics
    queue every `.rowmenu-btn` still draws 32px, and a tap 6px outside each of
    its four edges opens its menu (`document.elementFromPoint` there is the
    button or its hit area); no two rows' hit areas overlap; at 1024px a tap
    6px outside the button opens nothing; axe passes.

- ☐ 6.35 **Progress's loading skeleton draws its chips at the loaded height** ·
  S. From TASK-161 (5.9c, PR #349; found by spec-reviewer), approved by the
  owner at 1.31's walk (TASK-115). `src/app/progress/loading.tsx` draws its
  chips with `sk-chip` alone (1.85rem), but the loaded chips are 44px tall
  below 768px, so the list jumps about 14px on a phone. `sk-chip sk-dd` is the
  fix, as the Series and Library skeletons have it.
  - **Check:** (proposed; the owner agrees it by merging or edits it first) in
    the browser (0.11) at 360px, the `/progress` skeleton's chips are 44px
    tall, as the loaded chips are, and the first list row's top moves by no
    more than 1px when the page replaces the skeleton; axe passes.

- ☑ 6.36 **Top Books has no gap above its list on desktop** · S. Owner,
  2026-12-01, at the books cutover (TASK-061): *Top Books page has weird
  spacing at the top before the list; anything past tablet size.* From
  1024px `/books/top` is a two-column grid (`.top-page`, `globals.css`:
  areas `"head ctl" "list ctl"`, the controls sticky in the second column),
  and space opens between the heading and the list. Find the cause first.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 1024 and 1280px, light and dark: the first list
    row's top is no more than 1.5rem below the heading's bottom, as at
    834px; the controls stay in the right column and stick; axe passes.

- ☑ 6.37 **Covers on the books Done tab** · S. Owner intake, 2026-12-02:
  *Covers on Done page in status.* `/books/status?tab=done` draws its rows
  with `StatusBookRow`, which has no cover, and `booksDone`
  (`src/db/queries.ts`) doesn't read `cover_url`; the Library's rows draw
  `RowCover` (4.3). Depends on 1.9, 4.3b.
  - Each Done row, the years' and *Stopped*'s, draws `RowCover` before its
    text as a Library row does: the small copy (D-192) once it loads, the
    book's initials without one, the placeholder with *Show covers* off.
    The tab can list more than a thousand books, so the covers load lazily
    and the performance budget holds (architecture § 7). In flight and Up
    next keep their rows; say at plan time if they should match.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: `booksDone` returns each book's `cover_url`. In the browser
    (0.11) at 390 and 1280px, light and dark: every Done row, *Stopped*
    included, has a 28×42 cover box before its title, holding the image
    for a book with a cover and its initials for one without; with *Show
    covers* off every box is the placeholder; axe passes.

- ☐ 6.38 **A rail page's right column starts level with its heading** · S.
  Measured at 6.36's browser walk (TASK-178, PR #406). From 1024px, at
  scroll 0, the right column of `/books/top`, `/books/shelves`, a shelf and
  a series starts 72px below the heading's block: its sticky offset,
  `calc(var(--bar-h) + 1rem)` with `--bar-h` 80px, already applies before
  any scrolling. The mockup's desktop frame starts the rail in the same row
  as the h1.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 1024 and 1280px, light and dark: on those four
    pages at scroll 0 the right column's top is within 4px of the heading
    block's top; after scrolling a long page the column is still on screen;
    axe passes.

- ☐ 6.39 **Every loading skeleton draws what its screen draws** · M. Owner,
  at TASK-179's plan gate (6.37, PR #408), 2026-12-04: skeleton blocks before
  loading for all loaded text across the app. Each route's `loading.tsx` is
  meant to be the loaded geometry in `--sunk` (STYLE_GUIDE § 9), and they
  have drifted: audit each against its loaded rows (cover boxes, each line of
  text at its size, controls). 6.35 is `/progress`'s chips. *From TASK-179:*
  `test/e2e/status.spec.ts` › *the loading skeletons hold the tab strip's
  size* read a null `boundingBox` once in a local multi-file run (it passed
  12 repeats, the whole file and CI); if the audit touches it, make it
  measure only a visible strip.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 360 and 1280px, light and dark: for every route
    with a `loading.tsx`, the skeleton's first row is within 4px of the
    loaded first row's top and height, and has a `--sunk` box of the loaded
    cover's size where that row draws a cover; `npm test` fails for a
    `loading.tsx` the comparison doesn't list; axe passes.

- ☑ 6.40 **The screen script prints the whole screen it is asked for** · S.
  From TASK-179 (6.37, PR #408). `scripts/screen.ps1` and `scripts/screen.sh`
  start at the first line holding `data-id="<id>"` and stop at the first
  `</section>`. `design/mockups.html`'s stylesheet names `status`, `follow`,
  `finishoffer` and `thisorthat` before their sections, so those print CSS
  first; `bdash` has sections inside its own, so it is cut after its first.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: for every screen id in `design/mockups.html`, both scripts'
    output starts at that screen's `<section class="screen" data-id="<id>">`
    and ends at that section's own closing tag; an unknown id exits 1.

- ☐ 6.41 **The undo toast leaves the row menu's items tappable on the phone** · S.
  Found at 0.17b (TASK-181, PR #409). At 390px, after an owned toggle from a
  Library row's `⋯`, opening the menu again puts its items under the toast:
  a w390-light trace shows `.toast` in the `data-over-sheet` region taking
  the tap on *I own the audiobook* and *I don't own it on paper*, and each
  waits about 8 s for the toast to expire. D-144 says an open sheet makes
  room for the toast below 1024px. `library-owned.spec.ts`'s once-only toggle
  test paid the 16 s until issue #667's trim, which presses those two items
  by keyboard; this fix makes them clicks again.
  *From 5.53 (TASK-280, PR #513):* the same menu opens downward whatever room
  is under it: at 390×844, on the Library's first row, its last item
  (*Audiobook copies (2)…* or the audiobook's toggle) starts at y 842, below
  the fold, until the page is scrolled. Its items are 36px tall, under the
  phone's 44px.
  *From issue #667's trim:* the desktop has it too. At 1280px, marking a season
  watched from its sheet and opening that sheet again puts the first mark's
  toast over *Mark season 2 watched again* until it expires.
  `watch-detail.spec.ts` presses that button by keyboard; it can be a click
  again once the toast is out of the way.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 390px, with touch: with an owned toggle's toast
    up, the row's `⋯` menu opens and each of its items takes a tap at once
    (no element over it); at 1280px nothing changes; axe passes.

- ☑ 6.42 **A lifted row travels with the pointer** · S. Owner intake,
  2026-12-10 (D-224): *the row should travel with the mouse, like reordering
  a playlist*; widened 2026-12-12 (D-227) to scroll the page. `ReorderList` (1.10), behind On deck, the book quarters, a
  shelf, Top books and the comics queue, moves a lifted row only in whole
  steps, as the pointer passes another row's middle; nothing follows the
  pointer between steps.
  - The lifted row follows the pointer, raised (the style guide's elevation
    and motion tokens), and the others slide aside to open its place; the
    drop settles it there and writes once, as now. Touch, after its long
    press, does the same.
  - With `prefers-reduced-motion`, rows swap in whole steps with no slide,
    as today. Keyboard lifting and the `⋯` moves are unchanged.
  - **The page scrolls under a lifted row** (owner intake, 2026-12-12,
    D-227: *if moving a row, scroll the page*). Carried near the screen's
    top or bottom edge, a lifted row scrolls the page that way (or the
    scrolling list it is in), faster the nearer the edge, and stays under
    the pointer while the page moves, so a row can be carried past the end
    of the screen. Reduced motion still scrolls: the scroll is the move, not
    decoration.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 1280px with a mouse: lifting the first of a
    shelf's three rows and moving the pointer 30px down moves that row's box
    30px (±2) while the others stay put, and moving on past the second row's
    middle slides the second row up into the first place; dropping writes
    one move and Undo puts it back; with reduced motion the row moves only
    in whole steps; with a list taller than the screen, holding the lifted
    row at the screen's bottom edge scrolls the page down with the row still
    under the pointer, and dropping it there writes one move to that place;
    at 390px with touch, the long press lifts the row and it follows the
    finger, and holding it at the bottom edge scrolls the page; axe passes.

- ☐ 6.43 **The tab row holds still while the Inbox count arrives** · S. Found at
  5.53 (TASK-280, PR #513). On the phone and the tablet the tab row's Inbox
  count streams in after the row (`InboxCount`, in a `<Suspense>` with no
  fallback), and *Progress*, beside it, moves 8px to make room. It happens
  whatever the count, 0 included, when the server paints the row first: a
  cold database, and `next dev` nearly every time, where
  `book-detail.spec.ts`'s *opens with no layout shift* fails at w390-light.
  CI's built server sends both together and passes.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 390px, with the count's answer held back 500 ms,
    `/books/list`'s layout shift is 0 when a count of 0, 7 or 12 arrives; the
    count still reads in the tab's name; `book-detail.spec.ts`'s *opens with
    no layout shift* passes under `next dev`.

- ☑ 6.44 **A detail page loaded directly shows its own medium** · S. Found at
  5.53 (TASK-280, PR #513). `mediumOf` (`src/lib/last-medium.ts`) reads a
  path's first segment, so `/book/{id}` has no medium: a fresh load of a
  book's page draws the medium used last, or Comics with none, in the phone
  bar, the rail and the sidebar. Check the other detail routes outside their
  medium's path too.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: `mediumOf("/book/x")` is `books`, and each detail route
    outside `/comics`, `/books` and `/watch` answers its own medium; in the
    browser (0.11) at 390 and 1280px, `/book/{id}` loaded with no
    `ledger_medium` cookie shows *Books* in the bar and the sidebar.

- ☐ 6.45 **A sheet ends inside the window on a laptop** · S. Found at 5.55
  (TASK-287, PR #528). From 1024px `.sheet-host` starts a sheet 6.5rem down and
  `.sheet` may be 90vh tall, so in a window under 1040px tall a long sheet runs
  past the bottom edge and its last row of buttons is cut (23px at 1280×800).
  5.55 capped the Add books sheet alone, with
  `.sheet:has(.addb, .addb-sk)`; give the shared rule the same cap and drop
  that one.
  - **Check:** (proposed; the owner agrees it by merging or edits it first) in
    the browser (0.11) at 1280×800, a sheet whose content is taller than the
    window ends above the window's bottom edge with its last button whole, for
    Add books and one other sheet; at 390px the sheets are as they were.

- ☐ 6.46 **Signing in takes you where the link went, and nowhere else** · S. Found
  at 5.19 (TASK-308, PR #547). `src/proxy.ts` sends a signed-out visit to
  `/login` with `next` set to the path alone, so the link's query is lost: a
  series page's gap row opened signed out lands on Add books with nothing
  filled. `POST /api/login` also takes any `next` that starts with `/`, and
  `//host` is another site: keep the redirect on this one.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: a signed-out `GET /books/add?series=Foo&n=3&id=foo` redirects to
    `/login` with `next` holding the path and the whole query, and a right
    passcode then answers a 303 to that same URL; `next` as `//example.org/x`,
    `/\example.org` and `https://example.org` each answer a 303 to `/`.

- ☑ 6.47 **The Books rail keeps every item on a short window** · S. From the
  code audit (SHR-3, `docs/review/code-audit.md`). From 1024 to 1279px wide the
  rail doesn't scroll, so its last items are cut: Settings is gone in a window
  under about 673px tall, Progress under 617 and Inbox under 575. **Stop and
  ask at plan time:** scrolling the rail clips its tooltips and menus unless
  they are drawn outside it; tighter spacing on a short window changes the drawn
  design (proposed: tighter spacing, targets staying at 44px, and scrolling only
  below that).
  - **Check:** (proposed; the owner agrees it by merging or edits it first) in
    the browser (0.11) at 1024×560 and 1279×560 on `/books`, every rail item
    down to Settings can be brought wholly into view and pressed, by mouse and
    by keyboard, its tooltip isn't clipped, and no target is under 44px; at
    1024×900 the rail is as it was; axe passes.

- ☑ 6.48 **Each books query rule is written once** · S. From the tech debt
  review (batch A: TD-01, TD-02, TD-06, `docs/review/tech-debt.md`). In
  `src/db/queries.ts` the join that finds a Read book's latest read is pasted
  8 times, a book's word count is spelled out in 4 queries beside
  `bookWords()`, and the formats you own in 2 beside `ownedAs()`. A change to
  one of these rules has to find every copy. Nothing on screen changes.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: a test fails when `src/db/queries.ts` holds a second copy of
    the latest-read join, of the words-per-page rule or of the owned-formats
    list (the Library list's own, which its filter shares, aside); every books
    test that was there passes with its expected values unchanged.

- ☑ 6.49 **Each book-write rule is written once** · S. From the tech debt
  review (batch C: TD-04, TD-05, TD-08, `docs/review/tech-debt.md`). In
  `src/db/writes.ts` the match of a title and an author to a book is written
  twice (`sameBooks`, `removedBooks`), so is the test for a book left in a
  series or subseries (`followFinish`, `deckNext`), which must agree, and
  `saveBookStatusIn` takes plan rows out in three near-equal blocks. Nothing on
  screen changes.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: a test fails when `src/db/writes.ts` holds a second copy of the
    title-and-author match, of the "a book left at this level" condition or of
    the step that takes a book's plan rows out and keeps them for the undo;
    the add, follow, On deck, status, reread and Calibre sync tests pass with
    their expected values unchanged.

- ☑ 6.50 **No database code is kept only for its tests** · M. From the tech debt
  review (batch B: TD-03, TD-07, TD-12, TD-19, `docs/review/tech-debt.md`).
  `moveToTop`, `addIssueToRun` and `removeIssueFromRun` have no caller in the
  app, six fields are returned that nothing reads, and 15 values are exported
  for no one. **Stop and ask at plan time:** will a screen ever remove one issue
  from a run? If so `removeIssueFromRun` stays for it (proposed: remove it, and
  write it again with that screen).
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: a test fails for a function exported from `src/db/writes.ts`
    that nothing in `src/` calls (`removeIssueFromRun` aside, if the owner
    keeps it); a removed placement still keeps its read mark and still comes
    back with it, and is restored, never duplicated (R3-06, S-07); the six
    fields TD-12 lists are in no query's or write's answer.

- ☑ 6.51 **Every guard on live data refuses the same values** · M. From the
  tech debt review (TD-49, TD-58, `docs/review/tech-debt.md`). The PowerShell
  loaders refuse unless the live flag is empty, `false`, `0` or `no`; the bash
  ones refuse only on `true`, `1` or `yes`, so a typo lets them replace live
  data. The page-timing script reads env files by hand and misses `true` with a
  comment after it. Nothing on screen changes.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: `load.sh`, `rebuild.sh` and `load-comics.sh`, run for real
    against an address nothing answers at, each refuse on `true`, `on` and
    `ture` and name the flag, and get past the guard on `false`, `0`, `no` and
    empty; the timing script refuses `LEDGER_LIVE=true # note`.

- ☑ 6.52 **Release and backup messages give advice that works** · M. From the
  tech debt review (TD-55, `docs/review/tech-debt.md`). When production's
  database and app disagree, two messages say to rebuild production "before
  cutover". The books cutover is done and that command now refuses. Nothing on
  screen changes.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: no message from `backupSkewProblem` or `releaseProblems` names
    `npm run rebuild`; a database behind its app is told to run Release with
    Dry run unticked; and a migration with the live flag off is still refused,
    saying the repo variable `LEDGER_LIVE` is missing or wrong.

- ☑ 6.53 **A component test waits for its answer, not for a fixed time** · M.
  From the tech debt review (TD-63, `docs/review/tech-debt.md`). Three test
  files send a real request to the test database, sleep for 100 to 500 ms and
  then check. `watch-taps` did the same and failed at random in CI until PR
  #572. Nothing on screen changes.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    with every request in `spine-marks`, `reorder-moves`, `add-issues-run` and
    `watch-taps` held back 600 ms, `npm test` on those four files passes; the
    same delay on the files as they were fails at least one test in each of the
    first three.

- ☑ 6.54 **A detail page reads its data once** · M. From the tech debt review
  (TD-32, `docs/review/tech-debt.md`). The full pages of a book, an issue, a
  film or show, a season and a person run their whole query for the tab's title
  and then again for the page. Nothing on screen changes.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: for each of the five pages, rendering its title and its page in
    one request sends each statement once.

- ☑ 6.55 **The search countdown is written once** · M. From the tech debt
  review (TD-37, `docs/review/tech-debt.md`). When an outside service says to
  wait, the box counts down and then searches once more. That is about 45 lines
  in each of *Search* for books, issues and films, and music search would copy
  it again. Nothing on screen changes.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: the countdown and its one retry are tested once, on
    `useSearch`: it counts down to 0, searches again by itself once, not a
    second time, stops when you search for something else and when the box
    closes; and a test fails when a second `setInterval` countdown is written
    in the three search boxes.

- ☑ 6.56 **What a quarter is, is decided in one place** · M. From the tech
  debt review (TD-21, TD-30, `docs/review/tech-debt.md`). About 23 places test
  for a quarter by hand, with two ranges of years, so one plan route refuses a
  period that another accepts, and year 0 can reach the database, which has
  none. Four routes repeat the same check of where a move starts and ends.
  Nothing on screen changes.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: every plan route, sent `0000-Q1` and `0000`, answers 400 and
    writes nothing; every plan test that was there passes; and a test fails
    when a file under `src/app/api/plan` or `src/db/queries.ts` spells out a
    quarter's pattern itself.

- ☑ 6.57 **The outside clients share their plumbing** · M. From the tech debt
  review (TD-20, `docs/review/tech-debt.md`). Metron, Hardcover, TMDB and
  MusicBrainz each read `Retry-After`, time out and report a failure in their
  own code, and nine routes turn a failure into the same answer by hand.
  Spotify would be a fifth. Nothing on screen changes.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: one test says how a `Retry-After` is read (seconds, missing,
    not a number, below 1, each client's own default) and which status each
    failure answers with; every client's and route's own tests pass with their
    expected values unchanged; and a test fails when a client reads the header
    itself.

- ☑ 6.58 **A plan move is sent by one function** · M. From the tech debt
  review (TD-38, TD-39, `docs/review/tech-debt.md`). Six components each build
  the request that moves a book in the plan, and two undo an add by hand beside
  the shared `undoAdd`, which has since learned to send more. Nothing on screen
  changes.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: a test fails when a component calls `/api/plan` with its own
    `fetch`; the plan picker's, sheet's, rail's and On deck row's tests pass
    with their expected values unchanged.

- ☑ 6.59 **Parked rows and the rebalance sheets are written once** · M. From
  the tech debt review (TD-40, TD-41, `docs/review/tech-debt.md`). The two
  parked rows and the two *Mark watched* buttons repeat their code, and the
  quarter's and the year's rebalance sheets repeat their list and their write.
  Nothing on screen changes.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: the parked, *Mark watched* and rebalance tests pass with their
    expected values unchanged, and a new test shows that both rebalance sheets
    draw their list, save and refuse through the same code.

- ☑ 6.60 **The stylesheet loses what nothing uses** · M. From the tech debt
  review (TD-36, TD-61, `docs/review/tech-debt.md`). Eight classes and five
  colour names are kept for screens that no longer read them (owner,
  2026-12-25: they may go), one browser check looks for a class that is never
  drawn, and the colour checker tests five pairs twice. Nothing on screen
  changes.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm run test:tokens` and `npm test` pass, and a test fails when
    `globals.css` holds `.prov`, `.row.dim`, `.bdg.dg`, `.tag .sq`,
    `.pacecard`, `.capnum`, `.capbar` or `.leg`, or defines `--paper`,
    `--paper-sunk`, `--mark`, `--held` or `--step`.

- ☑ 6.61 **Unused code goes from the app and the scripts** · M. From the tech
  debt review (TD-26, TD-46, TD-50, TD-60, TD-62, `docs/review/tech-debt.md`).
  A few exports, props and one skeleton do nothing for the app, some comments
  describe shipped work as still to come, `etl/volumes.py` would overwrite the
  approved volume map if anyone ran it, and the typecheck accepts Node
  functions newer than the version that runs. Nothing on screen changes.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm run verify`'s chain passes with `THRESHOLD`, `reverseName`,
    `SeasonRowsSkeleton`, `ranEveryProject` and `etl/volumes.py` gone and
    `@types/node` on 22, and a test fails when `.nvmrc` and `@types/node` name
    different majors.

- ☑ 6.62 **"Nothing is red" is one check** · M. From the tech debt review
  (TD-64, `docs/review/tech-debt.md`). Eight browser specs each hold their own
  scan for the danger colour, and about 20 more hold a shorter one that misses
  side borders, outlines and icons. Nothing on screen changes.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    the browser suite: the eight specs use one scan from `test/e2e/helpers.ts`,
    and its own test shows it finds the danger colour as a text, a fill, a side
    border, an outline and an icon, and ignores a border or outline that isn't
    drawn.

- ☑ 6.63 **The music, inbox and watch-add tests catch a break** · M. From the test
  audit (`docs/review/test-audit.md`), agreed by the owner 2026-12-26. Undo can
  delete an album rated since, hiding a mix can overwrite a listened album, and a
  note can be resolved twice, and no test in these files fails. Nothing on screen
  changes.
  Findings, P1: P8-add-undo-film-event, U8-follow-undo-rating,
  U8-follow-undo-state, U8-hide-mixed, U8-listen-today-utc, U8-music-401,
  U8-reopen-link, U8-resolve-twice, U8-undo-hide-some.
  P2: E3-add-retry-noop, P8-watch-future, U8-artist-update,
  U8-follow-list-order, U8-followed-deleted, U8-last-run-order, U8-lucene,
  U8-note-too-long, U8-tracks-removed-album, U8-tracks-update.
  - **Check:** For each finding listed, applying the break named in
    `docs/review/test-audit.md` makes at least one test fail, and every test
    passes without it.

- ☑ 6.64 **The range-marking and issue-progress tests catch a break** · M. From the
  test audit (`docs/review/test-audit.md`), agreed by the owner 2026-12-26. A
  spread can date issues in the wrong order, the range sheet can send no date, and
  a placement of a removed run can be marked, and no test in these files fails.
  Nothing on screen changes.
  Findings, P1: U4-mark-dead-issue, U4-mark-dead-run, U4-range-401,
  U4-rule-scoped, U4-sheet-dates, U4-sheet-spread-from, U4-spread-middle,
  U4-spread-one, U4-spread-order.
  P2: U4-get-order, U4-match-removed, U4-scroll-press.
  - **Check:** For each finding listed, applying the break named in
    `docs/review/test-audit.md` makes at least one test fail, and every test
    passes without it.

- ☑ 6.65 **The browser tests read what a press wrote** · M. From the test audit
  (`docs/review/test-audit.md`), agreed by the owner 2026-12-26. Several specs
  press a button and never read the saved row, so a Park saved as given up, or a
  watch logged on the wrong day, still passes. Nothing on screen changes.
  Findings, P1: E2-park-writes-dnf, E2-start-drops-plan, E3-second-tap,
  E3-shelf-row-edits, E3-title-controls, E3-watched-day.
  P2: E3-year-counts.
  - **Check:** For each finding listed, applying the break named in
    `docs/review/test-audit.md` makes at least one test fail, and every test
    passes without it.

- ☑ 6.66 **The plan and follow tests catch a break** · M. From the test audit
  (`docs/review/test-audit.md`), agreed by the owner 2026-12-26. Undoing one
  accepted year can delete them all, and undoing a batch can delete a book given
  up or noted since, and no test in these files fails. Nothing on screen changes.
  Findings, P1: U2-overage-move-year, U2-undo-accept-year, U2-undo-many-dnf,
  U2-undo-many-notes, U3-started-undo-follow.
  P2: E2-started-deck-front, U2-accept-again-total, U2-accept-fits,
  U2-overage-read-year, U3-started-words.
  - **Check:** For each finding listed, applying the break named in
    `docs/review/test-audit.md` makes at least one test fail, and every test
    passes without it.

- ✅ 6.67 **The add and copy Undo tests catch a break** · S. From the test audit
  (`docs/review/test-audit.md`), agreed by the owner 2026-12-26. Undo can delete a
  book you have since noted or shelved, and no test in these files fails. Nothing
  on screen changes.
  Findings, P1: N1-add-undo-notes, N1-add-undo-shelved, P7-copy-undo-notes.
  P2: N1-add-undo-planned.
  - **Check:** For each finding listed, applying the break named in
    `docs/review/test-audit.md` makes at least one test fail, and every test
    passes without it.

- ☑ 6.68 **The Calibre sync tests catch a break** · S. From the test audit
  (`docs/review/test-audit.md`), agreed by the owner 2026-12-26. The fixtures hold
  one read and one kind of date, so a sync that picks the wrong read or changes
  the precision still passes. Nothing on screen changes.
  Findings, P1: U6-cs-author-change, U6-cs-latestreadid, U6-cs-month-precision.
  P2: U6-cs-owned-wanted, U6-cs-start-after.
  - **Check:** For each finding listed, applying the break named in
    `docs/review/test-audit.md` makes at least one test fail, and every test
    passes without it.

- ✅ 6.69 **A word count reads the same everywhere** · M. From the tech debt
  review (TD-22, `docs/review/tech-debt.md`; owner, 2026-12-26, D-281). A
  million words is `1M` on the plan rail, `1.0M` in the plan picker and
  `1000k` in a list. It is `1M` on every screen but the Settings card, which
  keeps the drawn `3.0M`, and the Rebalance sheet, which keeps `3,585k` (D-283).
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: 1,000,000 words prints `1M`, 1,240,000 `1.2M`, 999,600 `1M`
    and 387,400 `387k` in the plan rail, the plan picker, a list row and a
    status tab's heading; the Settings card still prints `3.0M`; and a test
    fails when a second formatter is written in `src/`.

- ☑ 6.70 **A refused undo says why** · M. From the tech debt review (TD-42,
  `docs/review/tech-debt.md`; owner, 2026-12-26, D-281). When an undo is
  refused the toast says only *Couldn't undo X*, though the route often sent
  the reason. The reason becomes the toast's second line.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: an undo the route refuses shows *Couldn't undo X* and, under
    it, the route's reason; one refused with no reason, or that never reached
    the server, shows the first line alone; and no status code or other
    internal wording is ever shown.

- ☑ 6.71 **The finished copy pass stops pinning its words to files** · S. From
  the tech debt review (TD-66, `docs/review/tech-debt.md`; owner, 2026-12-26,
  D-281). `test/copy-pass.test.ts` holds 129 finished wording changes to the
  exact files they were made in, so moving a message into a shared component
  turns it red. That check and the one that lists screens go. The rules stay
  checked. Nothing on screen changes.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test` passes with a finished message moved to another file, and with a
    screen in `design/mockups-index.md` that `docs/review/copy-pass.md` doesn't
    list; it still fails when a rule is missing from `docs/04-design.md` § 11.

- ☐ 6.72 **The books load goes** · M. From the tech debt review (TD-48,
  `docs/review/tech-debt.md`; owner, 2026-12-26, D-281). About 3,100 lines can
  only refill the development database from the frozen `Books.xlsx`, and `npm
  run db:refresh` does that better. **Waits for the end of the month of running
  both** (START-HERE Step 14). Two parts: first the few helpers the weekly
  Calibre sync needs move to a small module of their own, then the rest goes
  with its tests and docs. The Calibre sync and the comics load stay.
  - **Check:** (proposed; the owner agrees it by merging or edits it first) the
    Calibre sync's tests pass with their expected values unchanged and its dry
    run works with `etl/extract.py` out of reach; `npm run extract:comics` and
    `npm run load:comics` against the test database give the rows they gave
    before; and no npm script, doc or `.claude/` file names a command that is
    gone.

- ☑ 6.73 **The boundaries between modules are checked** · S. From the architecture
  review (AR-1, `docs/review/architecture-review.md`; owner, 2026-12-26, D-282).
  The browser never gets database code, `src/db` never imports the interface, and
  one medium's module doesn't import another's. All three hold only by care today.
  `server-only` goes in `src/db/index.ts`, and one test reads the imports.
  Nothing on screen changes.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: a test fails on a value import from `src/components` to `src/db`
    (`InboxCount.tsx` and `LastRun.tsx` excepted by name), on any import from
    `src/db` to `src/components`, on a circular value import inside `src/db`, and
    on one medium's module importing another's that isn't on its named list; and
    `npm run build` fails when a client component imports `@/db`.

- ☑ 6.74 **A new medium is missed nowhere** · S. From the architecture
  review (AR-5, `docs/review/architecture-review.md`; owner, 2026-12-26, D-282).
  The places that name each medium by a condition (the navigation's Progress link,
  `/progress`'s words and links, the parked review's badges) become lookups with
  one entry per medium, so leaving one out is a type error. Nothing on screen
  changes. **Before TASK-231**, which adds music.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npx tsc --noEmit` fails, naming each lookup, when a medium is added to `MEDIA`
    and nothing else changes; and `npm test` passes with every expected word and
    link unchanged for books, comics and watch.

- ☑ 6.75 **The rating, free-id and whole-number rules have one home** · M. From the architecture
  review (AR-4, TD-11, TD-14, `docs/review/architecture-review.md`; owner, 2026-12-26, D-282).
  Music takes the rating rule from watch's module, the "find a free id" loop is
  written six times, and the database's largest integer is typed out in many
  files. Each moves to a small module of its own. Nothing on screen changes.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: a test fails when a second copy of any of the three rules is written
    in `src/`; no music file imports from a watch module; and the status, shelf,
    franchise, view, artist and add tests pass with their expected values
    unchanged.

- ☑ 6.76 **Moving an item in a list is one function** · M. From the architecture
  review (AR-4, TD-10 in part, `docs/review/architecture-review.md`; owner, 2026-12-26, D-282).
  Book shelves and title shelves repeat the same steps, and a quarter's order does a
  simpler version. One pure function answers the new order; each list keeps its
  own table, lock and undo (data model 2.5e). The run queue and the listen queue
  stay as they are. Nothing on screen changes. **Before TASK-267**, which adds
  artist lists.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: the function's own tests cover the first, last and out-of-range
    places, an item that isn't in the list, and a removed item keeping its place;
    `moveOnShelf`, `moveOnTitleShelf` and `moveInQuarter` all call it; and the
    shelf, title shelf and plan order tests pass with their expected values
    unchanged.

- ☑ 6.77 **Every route reads its body the same way** · M. From the architecture
  review (AR-7, the rest of TD-29, `docs/review/architecture-review.md`; owner, 2026-12-26, D-282).
  `src/lib/api-body.ts` exists (6.16), and 32 routes still define their own
  refusal. They use the shared one. No answer or status code changes. Each undo's
  check then moves beside the type it checks, in `src/db`, after 6.79 (AR-7, step 4).
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: a test fails when a route under `src/app/api` defines its own `bad`
    or body reader, and every route test passes with its expected answers
    unchanged.

- ☑ 6.78 **The browser sends a write one way** · M. From the architecture
  review (AR-7, `docs/review/architecture-review.md`; owner, 2026-12-26, D-282).
  48 files build a JSON request by hand. `franchiseWrite`'s rules (a refusal is an
  answer with its reason; a dropped connection or a server error throws) move to
  `src/lib/send.ts`, and the write hooks and components use it, an area at a time.
  Each hook keeps its own toast, undo and refresh. No message changes.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: `send` answers a 400, 404 and 409 with the route's reason and throws
    on a 500 and on a dropped connection; a test fails when a component outside
    its named list builds a JSON write itself, and that list is empty at the end;
    and the component tests pass with their expected messages unchanged.

- ☑ 6.79 **`writes.ts` is split by subject** · L. From the architecture
  review (AR-2, `docs/review/architecture-review.md`; owner, 2026-12-26, D-282).
  17 modules, in the order and with the names the review gives, one PR at a time.
  A move PR only moves code: `writes.ts` stays as a list of named re-exports until
  the last PR points every importer at the modules and deletes it. The tests that
  read the file as text change first. The last PR updates every document that
  names the file. Nothing on screen changes. After 6.73. What goes where is
  `docs/review/db-split-map.md`.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in each move PR, a script shows that every declaration's text is the same before
    and after (only `export` may differ) and that the exported names are the same;
    at the end `src/db/writes.ts` is gone, no document or `.claude/` file names it
    except as history, 6.73's test finds no circular import, and every suite is
    green with no expected value changed.

- ☑ 6.80 **`queries.ts` is split by subject** · L. From the architecture
  review (AR-3, `docs/review/architecture-review.md`; owner, 2026-12-26, D-282).
  17 modules, the same way as 6.79; the two may take turns, one PR open at a time.
  Reads only. Nothing on screen changes. After 6.73, and after 6.79's first two PRs,
  which prepare the tests both use.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    6.79's, for `src/db/queries.ts`; and the tests that replace `@/db/queries` with
    a stand-in replace the module the screen now reads.

- ☑ 6.81 **The comics mark is written in `src/db`** · S. From the architecture
  review (AR-8, `docs/review/architecture-review.md`; owner, 2026-12-26, D-282).
  `src/app/api/progress/issue/route.ts` writes `issue_progress` itself, the one
  progress write outside `src/db`. It moves to the comics module unchanged. After
  6.79's comics move.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: a test fails when a route under `src/app/api/progress` writes a table
    itself, and the issue-progress route tests pass with their expected answers
    and status codes unchanged.

- ☑ 6.82 **Each medium owns its part of `/progress`** · M. From the architecture
  review (AR-6, `docs/review/architecture-review.md`; owner, 2026-12-26, D-282).
  `progressRows` is one statement of about 385 lines for every medium. It stays one
  statement with one order, built from a piece per medium that lives in that
  medium's module; `parkedReview` the same. Nothing on screen changes. After
  6.80's progress move, and best before TASK-244 adds artists.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: over the test fixtures, `/progress` and the parked review give the same
    rows before and after, in every sort order and both directions; and
    `src/db`'s shared modules import nothing from watch but its pieces.

- ☑ 6.83 **What the split's tests found is cleared up** · S. From TASK-374 (6.79,
  PR #657), whose tests read every `src/db` module for the first time. After 6.79
  and 6.80, so that no move PR changes a function. Two rules are written twice: the
  match of a title and an author to a book (`booksNamed` and `bookMatches`), and the
  join that picks a book's latest read (`latestRead` and the Calibre sync's
  `holdingsFor`). The copies run through different SQL clients (Drizzle and
  postgres.js), so the plan first says whether they can share a fragment. Five
  functions are called by tests alone: `planSuggestions`, `saveAlbumTracks`,
  `saveArtist`, `saveTitle` and `watchViewList`. Each goes, with its tests moved to
  what the app runs, or is kept for a task that will call it.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test`: `test/query-fragments.test.ts` and `test/write-rules.test.ts` find each
    of the two rules in one declaration, or a test runs both copies over the same
    books and gets the same answers; the list of functions nothing calls holds only
    names whose comment gives the task or the owner's answer that keeps them; and
    no test's expected answer changes.

- ☐ 6.84 **A page that can't load, or isn't there, says so and can be tried again** · M.
  From the screen audit (batch A: SA-01, SA-02, SA-92,
  `docs/review/screen-audit.md`). *Try again* on all 27 error pages calls `reset`,
  which draws the failed answer again; Next's guide says `retry`, which asks for a
  new one. The dashboards of comics and books, five more comics and books
  screens, Inbox and Settings have no error page, so Next's own black-and-white
  one replaces the whole app. There is no not-found page either. `retry` goes
  first, as every page added after it copies it.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    `npm test` presses *Try again* on every `error.tsx` under `src/app` and fails
    for one that doesn't call `retry`; it also fails for a page with no error page
    at or above it. In the browser (0.11) at 360 and 1280px, light and dark: with a
    read made to fail, `/comics`, `/books` and `/inbox` each keep the navigation and
    show *Couldn't load …* and *Try again*, which brings the page back once the read
    works; a wrong address, and a run that doesn't exist, show the app's own page
    with one link back; axe passes.

- ☐ 6.85 **Small faults on the comics screens** · M. From the screen audit
  (batch B: SA-03 to SA-08, SA-10, SA-61 to SA-64,
  `docs/review/screen-audit.md`). Eleven, each a line or two of copy or CSS:
  *1 runs*, links too short to tap, an empty list with no way on, a lost space
  before *#2*, a badge on two lines, a pick list that stops at 50 without saying so,
  and the run page's buttons, which sit high, lose the issue number, and offer
  *Mark through…* on a finished run. An unstarted run says *Start* (owner,
  2026-12-26). 2.4 and 2.9 rebuild two of these screens later.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 360, 390 and 1280px: with one run ready, the dashboard
    says *1 run unlocked and waiting*; no link on the dashboard or a run is under
    24px tall; a queued run reads *In Up next · #2*, with its space; *Resume* is
    centred in its button and is never cut while the row has room; the phone bar's
    *Mark* and *In flight*'s *Read* keep the issue number; an unstarted run says
    *Start*; a finished run has no *Mark through…*; axe passes.

- ☐ 6.86 **A button answers to the words on it** · M. From the screen audit
  (batch C: SA-09, SA-59, `docs/review/screen-audit.md`). Someone using voice
  control says what the button shows, and several don't answer to it: *Read next*
  on a run, the read button on an issue, *Finished it* on the books dashboard
  (§ *Later* L-12), and every setting's number, which is named without the number
  (owner, 2026-12-26: *45, edit minutes a day*). A test then holds it on every page,
  so no later button can slip. L-12's other half, the shelf that can't take focus,
  stays there.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 390 and 1280px: axe's `label-content-name-mismatch`
    finds nothing on any page the route test visits, but for the next-issue strip's
    *1 / 8*, excused by name; *Read next* on a run, the read button on an issue and
    *Finished it* each have an accessible name that contains the words shown, before
    and after a press; and *45* in Settings is named *45, edit minutes a day*.

- ☐ 6.87 **Books controls say what is so** · S. From the screen audit (batch E:
  SA-13, SA-14, SA-16, `docs/review/screen-audit.md`). *Move* on a book you're
  reading opens a sheet that can't move it; a book opened from a link shows the
  menu of whichever medium you used last; and a quarter that is over still offers
  its room.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 390 and 1280px: on `/books/plan`, a planned book being
    read or listened to has no *Move*, and a To read book beside it has; `/book/<id>`
    opened directly, with Comics used last, shows the Books menu, and `/` then opens
    Books; with today in Q4, Q1 to Q3's columns say no *room* and Q4's does; axe
    passes.

- ☐ 6.88 **Small faults on the books screens** · M. From the screen audit
  (batch F: SA-15, SA-17 to SA-19, SA-21 to SA-23, SA-67, SA-68, SA-70, SA-71,
  SA-106, SA-107, `docs/review/screen-audit.md`). Thirteen, each a line or two of
  copy or CSS: on Plan, one book called *them*, a year's last days called *a year*,
  *Drop* where nothing is dropped, *Moved* for a first plan, and a cramped strip; in
  the Library, a stray dot, an empty list with no way on and a chosen genre out of
  sight; and on Status and a book, a group that doesn't look like it opens, a status
  said twice, a refused date said to be saved, and *On hold* answered with *Tracking*.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 360, 390 and 1280px: with one book in the year and no
    quarter, Plan's card and button say *it*, not *them*; *Rebalance* offers *Move 4
    books*; a first plan's message is *Planned for Q1 2027*; a Library row with no
    year starts its count with no dot; a filter with no match offers one way back; a
    chosen genre is in view on load; a future day is never *Saved as*; *On hold*'s
    message says *On hold*; and axe passes on each screen.

- ☐ 6.89 **One look for a book's row on Status** · M. From the screen audit
  (batch G: SA-20, SA-24, SA-65, `docs/review/screen-audit.md`; owner,
  2026-12-26). *Up next* draws a quarter's books one way and *On deck*'s another,
  and cuts the first to one line, so three *Harry Potter* books on *Listen next*
  read the same. Both take one look; *On deck*'s is proposed, because it never cuts
  a title. *In flight* gives the title its width on a phone.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 360, 390 and 1280px: on `/books/status`, a quarter's
    row and an *On deck* row draw the cover box, author, place in series and word
    count in the same places and fonts; no title there or on *Listen next* is cut;
    at 390px an *In flight* row has its word count on a line of its own under the
    author, with *Finished* still beside it, and at 1280px it is as today; axe
    passes.

- ☐ 6.90 **The navigation shows where you are, and a loading sheet holds the keyboard** · M.
  From the screen audit (batch H: SA-25, SA-27, SA-52, `docs/review/screen-audit.md`).
  On an upright tablet the rail's last books screens are out of sight with no
  hint, and nothing is marked while you are on one. Nothing is marked on the
  Calibre page at any width. While *Finish this series* loads, Tab leaves the
  sheet and Esc stops working.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11): at 768 × 1024, `/books/collection` and `/books/add` load
    with their own item in view and marked in the rail, and on `/books` the rail
    shows that there are more screens below; on `/settings/calibre`, *Settings* is
    marked at 390, 768 and 1280px; with *Finish this series* still loading, Tab and
    Shift+Tab stay in the sheet, Esc closes it, and focus returns to the control
    that opened it; axe passes.

- ☐ 6.91 **Titles get the width on a phone** · M. From the screen audit (batch I:
  SA-26, SA-36, SA-60, SA-66, SA-80, SA-94, `docs/review/screen-audit.md`; owner,
  2026-12-26 for SA-36 and SA-66). On a phone a date, a badge or a button sits
  beside a title and leaves it as little as 61px, so titles are cut, break inside
  a word or run to eight lines. Below 768px each goes under its title.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 360 and 390px, given a 58-character title on each of
    *Top books*, *Coming out*, a book shelf, a watch shelf, the Library and comics'
    *Ready, not queued*: the title is not cut, has at least 170px, and breaks inside
    no word; the date, count, badge or button is under it, and nothing overlaps; an
    Inbox note keeps its full width while *Books · Comics · Watch* is open under it;
    at 1280px each row is as today; axe passes.

- ☐ 6.92 **Small faults on the books catalog screens** · M. From the screen audit
  (batch J: SA-30, SA-31, SA-32, SA-34, SA-75, SA-77, SA-78, SA-79, SA-81,
  `docs/review/screen-audit.md`; owner, 2026-12-26 for SA-34). Nine small ones:
  a short story that says *0k*, a card with square corners, two links too small
  to tap, two empty panels out of place, advice about paper on the empty
  audiobook list, and a shelf whose books don't open and show an empty box where
  other lists show initials.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 360, 390 and 1280px: a 300-word story says *<1k* on
    *Started*; the *Want* card's heading keeps to the card's rounded corners; the
    link on a book called *It*, and an author's under *Not in a series*, are at
    least 24px both ways; an empty *Coming out* and an empty *Top books* are the
    usual raised panel with a gap above it; *Own* with *Audiobook* chosen and
    nothing in it says how to add an audiobook; on a shelf, a title opens its book
    and a book with no cover shows its initials; axe passes.

- ☐ 6.93 **Every page names itself in the browser tab** · M. From the screen audit
  (batch K: SA-29, `docs/review/screen-audit.md`). Ten books and comics pages say
  only *Ledger*, so tabs, history and a screen reader's page announcement can't
  tell them apart, and one series' page says *Series* where a book's page says the
  book's name. Two tasks: the pages' own names, then the items'.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    a test fails when a page has no title of its own or shares one with another
    page; in the browser (0.11), *Top books*, *Coming out*, *Collection*, the
    Library, Status, Plan and both dashboards each show their own name before
    *Ledger* in the tab, and a run, a series, a universe, an author and a shelf
    show the item's own name.

- ☐ 6.94 **One total for a series** · S. From the screen audit (batch L: SA-33,
  `docs/review/screen-audit.md`; owner, 2026-12-26). *Series you've started*
  counts the books you have and says *read 16 of 31*, where the series' own page
  says *16 / 33* from the total recorded for the series. *Started* uses the series
  page's total.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    given a series with a recorded total of 5, 3 books in the Library and 1 read,
    *Series you've started*, its own page and *Finish this series* all say 1 of 5;
    with no recorded total they all say 1 of 3; and the same series are listed on
    *Started*, in the same groups, as before.

- ☐ 6.95 **Small faults on the watch screens** · M. From the screen audit (batch M:
  SA-37, SA-38, SA-39, SA-42, SA-46, SA-85, SA-87, SA-88, SA-89, SA-91,
  `docs/review/screen-audit.md`; owner, 2026-12-26 for SA-37 and 2026-12-27 for
  SA-91). Ten small ones, among them: the dashboard says nothing is under way
  when eight shows are between seasons, a poster's caption loses the year, and
  undoing a franchise's new name leaves the new name in the field. Two tasks: the
  dashboard and Status, then the sheets and franchises.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 360, 390 and 1280px: with shows in flight and no
    season marked *watching*, the dashboard says *No season under way* with a link
    to the shows in flight, and with none in flight *Nothing under way*; every
    *Up next* caption shows its year; a filter with nothing in it offers *Show all*
    as a button at least 24px tall; *+ New view* has its space; *Checked … ago*
    starts where the rows above it start; undoing a franchise's rename puts the old
    name back in the field; a film's sheet writes one day one way; a franchise's
    page shows no colour code; a failed save reads the same from the season sheet
    and from Status, with one full stop after a name that ends in one; axe passes.

- ☑ 6.96 **Keyboard focus is never behind a bar** · S. From the screen audit (batch
  N: SA-40, SA-55, `docs/review/screen-audit.md`). Tabbing down a long page puts
  the focused button behind the bottom bar, and Shift+Tab up it puts one behind
  the phone's header. The page keeps clear of both when it scrolls to a focused
  control.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 390, 768 and 1280px, on `/watch`, `/watch/list`,
    `/progress`, `/settings` and a run's page: tabbing from the first control to
    the last and back with Shift+Tab, no focused control is covered, wholly or in
    part, by the header, the rail or the bottom bar.

- ☐ 6.97 **Room on Watch's rows, and a status said once** · M. From the screen audit
  (batch O: SA-44, SA-45, SA-86, `docs/review/screen-audit.md`). On a phone a date
  beside a title breaks *Yellowstone* in two, a button beside another leaves it
  65px, and a film's sheet shows its status as a badge above the buttons that
  already say it.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 360 and 390px: on Status's *Up next* the date added is
    under the grey line, and on the dashboard an *Also* row's button is under its
    title, so a 26-letter title breaks inside no word and has at least 170px; a
    film's *Your record* says its status only on the pressed button, and a show's
    as *1 / 2 seasons*; at 1280px the rows are as today; axe passes.

- ☐ 6.98 **Secondary buttons and the status badge have an outline you can see** · S.
  From the screen audit (batch P: SA-41, SA-43, `docs/review/screen-audit.md`;
  owner, 2026-12-26). *+ Add* in the bottom bar and the header, and *Start S1* on
  a poster, have an outline at about 1.5:1, where D-71 says 3:1. The badge that
  opens the status control has none, so nothing says it is a button.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11), light and dark: every secondary and icon button in the
    bottom bar, in a dashboard's header and on *Up next*'s posters, and the status
    badge that opens a control on books' and Watch's rows, has an outline of at
    least 3:1 against what is behind it; a badge that opens nothing has none; axe
    passes.

- ☐ 6.99 **The Calibre page says what is there** · S. From the screen audit (batch Q:
  SA-47, SA-48, SA-49, SA-100, `docs/review/screen-audit.md`). Four faults in its
  words: two colons in a row, a book told to press buttons it doesn't have, three
  lists that stop at 50 without saying so, and *87 comic*. After 4.8 and 4.10,
  which change the same page.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    given a sync run with 51 books waiting, 51 gone and 51 skipped, each list says
    *and 1 more book* under its first 50; a waiting book whose title is another
    author's has one colon; with a near spelling and a second Calibre book both
    waiting, the page gives the advice for each; *Skipped* says *87 comics*, and
    *1 comic* for one.

- ☐ 6.100 **Small faults on the shared screens** · M. From the screen audit (batch R:
  SA-50, SA-51, SA-54, SA-57, SA-98, SA-99, `docs/review/screen-audit.md`). Six
  small ones on Settings, the Inbox and every list with a *Sort*: choosing a sort
  loses the keyboard's place, a notice covers the button you just pressed, an old
  error stays beside a new one, and three controls out of line.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 360, 390 and 1280px: choosing a sort with Enter on
    Progress, the Library and the watch list leaves focus on that list's *Sort*
    button; *Download* is at the row's right edge; no Settings label touches its
    stepper; pressing *+* twice on *Suggest authors read in the past* counts twice
    with no scrolling; every Inbox row's button is 44px tall on a phone; after a
    note fails to save, clearing the box and pressing *Save* shows one message.

- ☐ 6.101 **Settings and Calibre on a tablet, as drawn** · S. From the screen audit
  (batch S: SA-53, `docs/review/screen-audit.md`). The 834px frames of `settings`
  and `calibre` (TASK-146) were never built: Settings is one long column there,
  and Calibre has no way back above its title.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 768 and 834px, `/settings` has *Reading pace* and
    *Appearance* side by side with no sideways scroll, and `/settings/calibre` has
    *‹ Settings* above its title, which opens Settings; at 390 and 1280px both are
    as today; axe passes.

- ☐ 6.102 **The Inbox number counts what waits there** · S. From the screen audit
  (batch T: SA-56, SA-58, `docs/review/screen-audit.md`; owner, 2026-12-26). The
  navigation says *Inbox 0* while the page is headed *Unresolved 3*: it counts
  jotted notes only, and not a plan, a review or a series waiting there. The note
  under the list leaves out Watch.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    given one note, a quarter to plan and a parked review due, the navigation and
    the Inbox's heading both say 3, and with nothing waiting both say 0; the
    dashboards' chip still counts notes only; the line under the list says what
    resolving a watch note does.

- ☐ 6.103 **A book's year is a year** · M. From the screen audit (batch U: SA-69,
  `docs/review/screen-audit.md`). *Gate of the Feral Gods* says *Published 4*. The
  year came from Hardcover that way and nothing checks it; 11 in
  `etl/data/book_details.csv` are like it, and *Published* order puts them all at
  one end. The 11 are corrected, an import reports a year that can't be right, and
  a year before year 1 prints as *700 BC*.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    no book in the file has a year below 100 AD unless it is on a short list of old
    works; an import given a new book with the year 4 leaves the year empty and
    reports the book by name; a book stored as -700 says *Published 700 BC*, and
    *Le Morte d'Arthur* keeps 1485.

- ☐ 6.104 **A failed save in the books catalog reads right** · S. From the screen
  audit (batch V: SA-28, SA-72, SA-76, `docs/review/screen-audit.md`). A failed
  rename says *Rename shelf is as it was*, a dropped connection shows the browser's
  own *Failed to fetch*, and a ranking that didn't save leaves *or* beside one
  book. After 6.78's books part, which changes the same calls.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    with the connection dropped: renaming a shelf says the shelf's own name is as
    it was; *Use Hardcover's date* and *Remove* on *Coming out* say they couldn't
    reach the server; and in *Rank it*, after the last pick, no lone *or* is shown,
    while it saves or once it has failed.

- ☐ 6.105 **A book on *Coming out* says so** · M. From the screen audit (batch W:
  SA-73, SA-74, `docs/review/screen-audit.md`; owner, 2026-12-27). Opened from
  *Coming out*, a book has a *Someday* badge and *To read* pressed, though it is on
  neither. With *Coming out* chosen in Add, a book you already have offers a button
  that does nothing.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    given a book on *Coming out* for 12 Jan 2027, its sheet and its page say *Coming
    out · 12 Jan 2027* where the badge is, with no status pressed; given a book on
    Someday, Add with *Coming out* chosen says *On Someday* and has no *Add to Coming
    out* for it.

- ☐ 6.106 **A button that goes away hands the keyboard's place on** · M. From the
  screen audit (batch X: SA-83, SA-84, SA-93, `docs/review/screen-audit.md`). About
  twenty buttons across the three media leave a list when pressed, and take the
  keyboard's place with them: Tab starts again from the top of the page. Finishing
  a book and removing a title from a shelf already hand it to the next row. Three
  tasks, a medium each, after 6.78, which changes the same files.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11), with the keyboard: after each press below, and after its
    *Undo*, focus is on the next row's same control, or on the list's heading or tab
    when no row is left, and never on nothing. Watch: moving, placing and removing
    in a franchise; marking a season; a view's *Remove*, *Put back* and *Delete*;
    adding a person's other work. Comics: *+ Up next* and *Read next*, and the last
    run off *Your queue*. Shared: the last row of the Inbox and of Parked. Books:
    *Finished it*, *Plan*, *Move*, *Park*, *Got it* and *Want it*, and the last book
    of *Coming out* and *Collection*.

- ☐ 6.107 **A sheet that can't load says so where you pressed** · M. From the screen
  audit (batch Y: SA-96, `docs/review/screen-audit.md`). A sheet's code is fetched
  when you press. With no connection the whole page goes, on some screens the whole
  app with it, and pressing again once you're back online takes it away again until
  you reload. *Move in plan* and *All reads* on a book's page already do it right.
  Two tasks: the way to do it with the shell, Parked, the Library and Add, then the
  rest.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11), on a production build: with no connection, pressing each
    control that opens a sheet for the first time leaves the page as it was, says
    beside the control that it couldn't load, and offers *Retry*; back online,
    pressing it again, or *Retry*, opens the sheet with no reload; a test fails when
    a sheet's code is fetched any other way.

- ☐ 6.108 **Opening a page fresh shows its own grey blocks** · M. From the screen
  audit (batch Z: SA-97, `docs/review/screen-audit.md`). Reload Plan or the watch
  list and the dashboard's big cover is drawn first, because a `loading.tsx` also
  covers every page in the folders below it. Comics avoids it by keeping its
  dashboard in a folder of its own, `comics/(dash)`. Books, Watch, Settings and the
  lists with pages under them get the same. Files move; no screen changes.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    a test finds no `loading.tsx` above another page than its own, anywhere in
    `src/app`; every address opens as before; in the browser (0.11), reloading
    `/books/plan`, `/watch/list` and `/settings/calibre` with the database held
    never draws the dashboard's or Settings' blocks.

- ☐ 6.109 **A series names one next book** · M. From the screen audit (batch AA:
  SA-101, `docs/review/screen-audit.md`; owner, 2026-12-27). *The Dresden Files*
  says *Next: Brief Cases* on Progress and marks *Mike* *Next up* on its own page.
  D-228 put a novella you are past behind the open main books, on Progress alone.
  The series page follows it, and Progress says *main books* where its count leaves
  the novellas out.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    given a series with main books 1 to 3 read, a novella at 1.5 unread and book 4
    unread, Progress and the series' page both name book 4 next; with book 4 read
    too, both name the novella, or both none; a completed or waiting series' count
    on Progress says *main books* when novellas are left out of it, and nothing
    more when it has none.

- ☐ 6.110 **Let a note go** · M. From the screen audit (batch AB: SA-95,
  `docs/review/screen-audit.md`; owner, 2026-12-27). A jotted note can only leave
  the Inbox by adding something, so a typo, or a note you no longer want, stays and
  keeps the count up. A note gets a grey *Remove*, with *Undo*. No new column: a
  note can already be resolved with nothing linked to it.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11) at 360, 390 and 1280px: pressing *Remove* on a note takes
    it off the list and the counts go down by one; *Undo* puts it back in its place
    with its text and kind; after a reload a removed note stays gone and a restored
    one is there; the note's row is still in the table; axe passes.

- ☐ 6.111 **Adding again after an Undo works as it did the first time** · M. From the
  screen audit (batch AC: SA-102, SA-103, SA-104, SA-105,
  `docs/review/screen-audit.md`; owner, 2026-12-27 for SA-103 and SA-105). *Undo* of
  an add takes back what was added, but not the rest: the note it came from is
  forgotten, what you typed is gone, and the run's numbers keep a hole. A searched
  issue from a new series asks *Keep as typed* when nothing was typed. After 6.78
  and 6.79, which change the same files. Two tasks: comics, then Undo in both Adds.
  - **Check:** (proposed; the owner agrees it by merging or edits it first)
    in the browser (0.11), from a note's *Resolve*, in Add issues and in Add books:
    add, press *Undo*, and what you typed or chose is back; add again, and the
    message says *inbox note resolved* and the note is gone from the Inbox; an issue
    added at the end of a 12-issue run, undone and added again is number 13 both
    times; a searched issue from a series not in the catalog asks *Add as a new
    series*, and its row doesn't say *✓ Added* until it is answered.

- ☐ 6.9 **Revisit the theme** — do this near the end, once every screen exists
  and you have lived with it on a phone for a few weeks · M

  **Partly done by Step 3 (D-31, 2026-09-30) and the feel pass (D-40,
  2026-10-05):** the style guide retuned the neutrals and rebuilt dark depth,
  and the owner chose palette 1c *After hours* from three measured candidates,
  keeping the four meanings and the identity hues. What this task still owes is
  the lived-with pass, the CVD check on the eight identity hues and `--brand`
  distance (M-O2). That last one is sharper with 1c: its teal `--brand` sits
  ΔE 6.8 from light `--t6` / `--m-books` and 8.2 dark (`test:tokens` prints it).
  Run the prompt below against `globals.css` as it then stands.

  The v4 palette was inherited from v3 and reconciled rather than designed. It
  works, and it has never been tested against a full app. Once the surfaces are
  all built, put the question properly. Paste this at a fresh session, with
  `design/mockups.html` and `src/app/globals.css` attached:

  > I have a finished single-user reading tracker — comics, books, and a film
  > and TV watchlist. Plain CSS custom properties, no Tailwind, no build step,
  > light and dark, and an Android phone at 360–412px is the primary device.
  > The current palette is attached in `src/app/globals.css` and every screen
  > is in `design/mockups.html`.
  >
  > The colour system carries exactly four meanings and I want to keep the
  > meanings, not the hexes: read/done, where-you-are and the primary action,
  > *held* (a hard prerequisite unread, or a decision I have not made — over
  > capacity, no quarter chosen), and destructive/invalid. Nothing on a
  > dashboard is red. On top of that there are eight identity hues for comic
  > tracks and book genres, which appear as a row's left edge, as tags, as
  > sidebar dots, and as segments of a stacked capacity bar.
  >
  > Give me **three** complete palettes as drop-in `:root` and dark-mode token
  > blocks, using my existing token names. They should differ in temperature and
  > in how much chroma the surfaces carry, not in decoration. For each one:
  >
  > 1. Say in one paragraph what the palette is for and what it refuses to do.
  > 2. Show the four state colours and the eight identity hues rendered on my
  >    real components — a run row, a status badge set, the capacity bar, the
  >    telescope, the plan rail — in both themes.
  > 3. Prove the identity hues are distinguishable: run a CVD check on the eight
  >    as an ordered set, report worst adjacent pair ΔE for deutan, protan and
  >    tritan, and state the contrast of every state colour against both
  >    surfaces. Fix anything under 3:1 rather than telling me about it.
  > 4. Confirm the four state colours do not collide with any identity hue, and
  >    say which pairs are closest.
  > 5. List what you changed from my current palette and why. If a current value
  >    is already the right answer, keep it and say so.
  >
  > Do not give me one real proposal and two strawmen. Also tell me if the
  > honest answer is that the current palette should stay.

  *From 6.23 (2026-11-24, D-177):* two medium accents joined, `--m-music` and
  `--m-games`, measured in `design/STYLE_GUIDE.md` §17.2. Games is ΔE 13.4 from
  `--brand` in light (MR-Q5).

---

## Phase 7 — AI-assisted curation (after Phase 4, not before)

**Goal:** Claude proposes, Metron verifies, you approve. Only after Phase 4. **Milestones:** M22.

Every task here shares one non-negotiable: **the model proposes, Metron
verifies, the user approves.** No AI output reaches `issues` or `runs` without
passing the bulk-entry parser, an existence check, and an explicit accept.

### ☐ 7.1 Proposals table and API plumbing · M
`proposals` table: id, kind, target_id, prompt, raw_response, parsed_json,
status, created_at, decided_at. Server-side Anthropic client, `ANTHROPIC_API_KEY`
in env, never shipped to the browser. Rate limited per user.

**Check:** test asserts a proposal round-trips and that no code path returns the
API key to a client component.

### ☐ 7.2 Verification gate · M
Every proposed issue label goes through the 1.3 parser, then a Metron existence
check. Output classifies each line as `verified`, `unverified`, or `malformed`.
Unverified is shown, never silently dropped.

**Check:** fixture with 10 proposed labels, 3 of them fabricated; assert exactly
3 are flagged unverified and 0 are written.

### ☐ 7.3 Review a run's reading order · M
Ground the prompt with the run record, its current issues, its track siblings,
and its existing prereq edges. Render the response as a diff — insert, remove,
reorder, reclassify — accept per row.

The diff is a table (design §11, *Review tables*), one row per proposed
operation, with columns **Kind** (glyph: `+` insert, `⇅` move or link, `−` remove
or make optional, `?` unverified), **Change**, **Why** (one reason per row),
**Check** (`verified` / `unverified` / `malformed`, from 7.2) and **Decision**
(a `role="radiogroup"`: *Insert · Skip*, *Apply · Skip*, *Make optional · Remove
· Keep*, *Accept anyway · Drop*). Unverified rows default to *Drop*; the sticky
bar counts the accepted writes (*Apply 3 accepted*) and *Discard* writes nothing.
Only *Remove* and *Drop* may use `--danger`.

**Check:** golden test against a fixture run; assert the response parses into
structured operations and that accepting zero rows writes nothing. An unverified
row is pre-set to Drop, and the button count equals the accepted rows.

### ☐ 7.4 Review a block or track · M
Wider scope: gaps between runs, ordering, missing prereq edges, misfiled runs.

**Check:** run against a track with a deliberately removed prereq edge; assert
the edge is proposed.

### ☐ 7.5 Draft a new run from scratch · L
Writer, character, or era in; a full draft run record plus issue list out,
through 7.2 and into the same review table as bulk entry.

**Also owns *Draft why*** (moved from 3.2, R3-17): a button beside the why field on
the run form calls a server route that sends the run record, its issue labels,
tracks and prereq edges to Claude through 7.1's client and `proposals` table, and
fills the field with 2–4 sentences: why it matters, what it is about, the
creators, the legacy. The draft is editable; saving it untouched stores
`why_source = 'claude'`, saving after any edit stores `'hand'`. Never auto-saves,
never overwrites a `hand` why.

**Check:** draft a run whose real composition you can verify by hand; report
what share of proposed issues passed the Metron check. Assert a saved-untouched
why draft stores `claude`, an edited one stores `hand`, and the draft route never
replaces a `hand` why.

### ☐ 7.6 Release digest email · S
Vercel cron plus Resend free tier. Last thing in the backlog, by your call.
When 5.15's parked review is due, the email carries it too: the dashboard's
line, *Review 9 parked*, linking to `/parked` (D-105).

### ☐ 7.7 Catch me up: a recap before a later book in a series · M
Backlog intake, 2026-10-20 (owner: *a summary of the earlier books when I come
back to a series after a while; AI, in real time?*). Depends on 7.1 (the
`proposals` table and the Anthropic client) and 1.17. It writes nothing to the
catalog, so unlike 7.3–7.5 it needs no Metron gate, and it can be pulled
forward once 7.1 lands.

- **When it is offered.** Starting book N of a series (status → Reading, 1.17)
  when the previous book's latest read finished more than six months ago
  (derived) makes the status control and the book sheet offer *Catch me up on
  books 1–3*. The series page (5.9) always offers *Recap so far*.
- **On demand, never on a render.** It is a call the user starts, like an add
  flow's search (ui.md). The answer streams into the sheet as it arrives. It is
  stored in `proposals` with its prompt and response, so reopening costs
  nothing and reads *Recap from 3 Oct · Regenerate*.
- **The spoiler boundary.** The prompt includes only the books before N. It
  asks for the threads that matter going into book N and for nothing from N or
  later.
- **Grounded, and labelled.** The prompt carries each earlier book's title,
  year, Open Library summary (if any; Hardcover's description after D-94)
  and the owner's own notes. The sheet
  labels the text as Claude's recap, which can be wrong about less-known books,
  and offers *This is wrong*, which marks the proposal rejected. Whether to add
  the API's web search tool for grounding is a plan-time question, cost against
  accuracy.

**Check:** with a mocked client, starting book 4 seven months after book 3
offers the recap, and starting it two weeks after does not. The prompt
includes books 1–3 and no summary or text from book 4 or later. A second open
makes no API call, no page render calls Anthropic, and *This is wrong* sets
the proposal's decision.

### ☐ 7.8 Issue context: draft notes for a run's important issues · M
Backlog intake, 2026-10-20 (owner: *more context for the important issues in a
run*, and *retrieve an issue's context on add or when it has none: if it is
special, or why it is in the run*). Depends on 7.1, 7.2 and 4.1
(`issues.summary`). The context is the placement's note
(`run_issues.notes`), because why an issue matters depends on the run: a
tie-in essential to one reading order is skippable in another. What the issue
*is* (Metron's summary) is 4.1's.

- **Drafting.** The run's `⋯` menu offers *Draft issue notes*, and an add can
  offer *Draft notes for the 12 new issues*. Claude proposes a one- or
  two-sentence note for each placement that warrants one (a first appearance;
  an event tie-in and what to know going in; why an optional issue is here)
  and none for the rest. The prompt is grounded in the run's why, its eras, each
  issue's story title, credits and Metron summary, and the run's prerequisites.
- **Provenance, like a why.** Proposed: `run_issues.notes_source`
  (`hand | claude`, the `why_source` rule). A `hand` note is never replaced or
  re-proposed. A `claude` note may be re-proposed for review, never silently.
  **Stop and ask** before adding the column.
- **Review, then write.** The drafts render as 7.3's diff, and each row is
  accepted, edited (which makes it `hand`) or rejected. Nothing is written until
  accepted. A note may name other issues: those labels pass 7.2's
  verification gate before they show as links (CLAUDE.md).
- **Where notes show:** a marker on the spine row with the note on expand
  (3.6b's row), the issue sheet's placement table (3.5), and the run hero's
  next-issue strip, which already reads the placement note (1.6).
- Whether an important issue also needs a visible *key* marker beyond having a
  note is a plan-time question.

**Check:** a golden test against a fixture run parses the response into
per-placement drafts. Accepting one writes its note with `notes_source =
'claude'`, and editing one writes `hand`. A placement with a `hand` note is
not sent for drafting. A draft naming a fabricated issue renders that label
unverified and unlinked.

---

## Phase 8 — Watchlist: film and television

**Goal:** Films, shows, seasons and franchises. Needs only Phase 0, so it can be pulled forward. **Milestones:** M23, M24.

Self-contained. Needs only phase 0, so it can be pulled forward any time —
useful as a change of pace between the heavier comics phases. Three levels:
films and shows, seasons beneath shows, franchises above both. **No episode
tracking.**

### ☑ 8.1 Schema and TMDB client · M
`titles`, `seasons`, `franchises`, `franchise_titles`, `title_status`,
`season_status`, `watch_events`, `shelf_titles`, `shelves.kind`. Plus the
`show_progress` and `franchise_progress` views.

Server-side TMDB client, `TMDB_API_KEY` in env, never shipped to the browser.
`/configuration` fetched once and cached for image base URLs. **TMDB
attribution in the footer** — a condition of the free tier.

Two additions from the audit: `franchises.hue` (nullable, else a deterministic
hash to `--t1..t8`) so a franchise keeps one colour across the dashboard,
franchise page and detail; and dropped-show storage — `title_status` accepts
`kind = 'tv'` only with `status = 'dropped'`, and `show_progress.state` becomes
`unknown | to_watch | watching | watched | dropped`, reading `title_status` first
(DIAGRAMS §8b, data model 2.5b). Update `etl/views.sql` in the same PR.

**From the 2026-10-20 intake** (owner: *streaming host, original network or
streaming original, director, studio, length, episodes and seasons, genre,
lead actors, filterable and obvious when browsing*; D-74). These amend
data model §4.2's draft before anything is built (data model 2.20):

- **Networks and studios.** `titles.networks text[]` (TMDB `networks`: the
  original network or streamer, *HBO*, or *Netflix* for a Netflix original)
  and `titles.studios text[]` (`production_companies`), handled like `genres`:
  short vocabularies filtered by containment, with a GIN index.
- **Credits are rows**, as comics' are (data model 2.12). `people(id,
  tmdb_id UNIQUE, name)` and `title_credits(title_id, person_id, role IN
  ('director', 'creator', 'cast'), ordinal)`, cast capped at the top ten
  billed. They replace the draft's `creators` and `cast_top` arrays, so a
  director page (8.10) and a cast filter are joins.
- **Lengths.** `titles.runtime` is a film's length, or a show's typical episode
  (`episode_run_time`, else the last episode's runtime). `seasons.episode_count`
  comes from the same `/tv/{id}` call. A show's season and episode totals are
  `show_progress` columns, never stored (hard rule 2), so the draft's
  `titles.season_count` is dropped.
- **Waiting for a new season.** `titles.tmdb_status` (*Returning Series ·
  Ended · Canceled · In Production*) is a fact from TMDB. `show_progress.state`
  gains `caught_up`: every known season watched, and the show returning.
- **A show's own rating and note.** For a show, `title_status.status` is NULL
  or `dropped`, and the row may carry `rating` and `notes`. For a film, status
  stays required. This replaces *accepts `kind = 'tv'` only with `status =
  'dropped'`*.

**Stop and ask** at plan time for these, as for every column in this task.
DIAGRAMS §8b's watch ERD still draws the arrays and `season_count`, so it is
redrawn in the same PR.

**Check:** test that a `/search/multi` response parses into `titles` rows for
both a film and a show; that `/tv/{id}` populates the full `seasons` array in
one call; and that no code path returns the API key to a client component. A
show with a `dropped` row reports `dropped` even with seasons watched, and a
`watching` `title_status` row for a show is rejected. A `/tv/{id}` fixture
fills `networks`, `studios` and `tmdb_status`, plus `title_credits` rows for
its creator and cast. `show_progress` counts the show's seasons and sums their
episodes. A returning show with every season watched is `caught_up`, and an
ended one is `watched`. A show's `title_status` row with a rating and a NULL
status is accepted.

### ☑ 8.2 Search and add · M
One search box across films and shows. Results show poster, year, and kind so
`Dune` (1984), `Dune` (2021) and `Dune: Prophecy` are distinguishable. Adding a
show creates its season rows from the same response. Status set at the moment of
adding. Already-tracked titles show status and an Open button, not Add.

First run: the empty watchlist is a full-width TMDB search with three example
queries and the TMDB attribution, never a "no items" message. Each show result
has a *Watched through* stepper (*none · S1 · S2 · S3*) so an already-seen show
is added with its seasons marked; loading, rate-limited and error states match
1.3b, except that the error and empty-result states offer **Save to inbox**, not
*Type it instead*: watch has no freeform path (D-28). The note is a 1.4b capture
row of kind Watch carrying the query. Neutral grey genre chips carry a text label.
The error line is a grey `×` (UX floor), as 1.3b built it; the TMDB error frame
in `design/mockups.html` still draws `⚠` and is redrawn with this task (from
TASK-006, 1.3b, PR #75).

A Watch note's **Resolve** already leads to `/watch/add?q=…&note=…` (1.4b).
This screen reads `?q=` as Search's starting text (searched only when
submitted) and `?note=`, and the add resolves that note in its own transaction
(D-64). `inbox` has no title column yet, so linking the note to the `titles`
row needs one (a schema question for this task's plan) (from TASK-009, 1.4b,
PR #80).

*From 6.23 (2026-11-24, D-177):* frames B25 and B26 in
`design/MR-B2-Watch-screens-2.dc.html` draw search across films and shows with
*Watched through*, and the TMDB error as a grey × with *Save to inbox*. They
supersede `watchadd`.
**Check:** test that adding a show with 2 seasons creates 1 `titles` row and 2
`seasons` rows from a single TMDB call, and that re-adding updates rather than
duplicating. With TMDB mocked to fail, *Save to inbox* writes one inbox row of
kind Watch whose text is the query, and no `titles` row.

### ☑ 8.3 Lists and season progress · M
To-watch, watching, watched, dropped. Show rows display derived progress from
`show_progress` — "2 of 3 seasons" and the next unwatched season — never a
stored status. Inline status, date, and rating at both title and season level.

Every *watched* mark, of a film or a season, also appends a `watch_events` row:
the log, as `read_events` is for books (product § Watch, *rewatch history*).
Marking something already watched as watched again appends a rewatch whose
`rewatch_of` points at the previous event, and leaves the status row as it is.
8.4's detail sheets show that history (coverage check, 2026-10-08).

**Browsing shows the facts, and filters by them** (2026-10-20 intake). Each
row carries, in grey, its year, its network or studio, and its length: a
film's runtime (*2h 49m*), or a show's seasons and episodes (*3 seasons · 28
episodes*, from `show_progress`). A director or creator name sits on the
second line. Filters: film or TV, genre, network, studio, person (a
director, creator or one of the top-billed cast, through `title_credits`),
and length band (*under 2h · 2–3h · over 3h* for films, *one season · 2–4 ·
5+* for shows). Where to watch joins them with 8.9. A show's rating is set at
show level (8.1), and each season keeps its own.

**Saved views, so a filter becomes a collection you name.** The watch list gets
2.9's saved views, the same component and storage, as a third list beside the
run list and the master list. *Save view* names the current filters: *Disney
Animated* is studio *Walt Disney Animation Studios* and film; *DCOM* is network
*Disney Channel* and film; *Nolan* is person *Christopher Nolan*, director.
Views sit in the toolbar row above the controls, and each can be renamed or
deleted. A view stores its filters, never the titles they match, so a title
added later that matches joins it on its own. The examples are the owner's; any
combination of 8.3's filters can be saved.

**When filters don't get it all** (owner, 2026-10-20). A view also holds titles
you add and remove by hand. Its members are the filter's matches, plus its
**additions**, minus its **removals**, so its contents are always *filter ∪
added − removed*:
- *Add to view…* on any title's row or sheet adds it to a view even if no
  filter would match it. That covers a Pixar short in *Disney Animated*, or a
  film Nolan only produced in *Nolan*.
- *Remove from this view* on a matching row hides it there only.
- A view with no filters is entirely hand-picked: *New view* starts empty and
  takes additions. Unlike a shelf, it has no order of its own and no notes; it
  sorts like the list.
- Rows that are there by hand carry a grey *added* tag. Removed titles are
  listed under a collapsed *Removed · 2*, each with *Put back*.

Storage is a plan-gate question (**stop and ask**), because 2.9's views are
stored URLs and a URL is the wrong place for a list of title ids. Proposed:
`watch_views(id, user_id, name, filters jsonb)` and
`watch_view_titles(view_id, title_id, kind IN ('added', 'removed'))`, both in
the export. Membership is computed in the query, never stored.

*From 6.23 (2026-11-24, D-177):* frames B16–B19 in
`design/MR-B2-Watch-screens-1.dc.html` draw the list, saved views with titles
added by hand and a collapsed *Removed*, *Add these to a shelf…*, and the
desktop filter rail. The season is the unit everywhere (D-179).
**Check:** test that marking every season watched flips the show's derived state
to `watched` with nothing written to `title_status`; that marking one of three
gives `watching` with `next_season = 2`; and that a film with no seasons still
reports correctly from `title_status`. Marking a watched film watched again
appends a second `watch_events` row with `rewatch_of` set to the first and
leaves one `title_status` row. The person filter for a director narrows the
list to titles crediting them as director, and the network filter *HBO* to
titles listing HBO. A show row shows its season and episode totals from
`show_progress`. A view saved as studio + film reopens with both filters set,
survives a reload, and includes a matching film added after it was saved;
deleting the view changes no title. A film added to that view by hand appears
in it with an *added* tag, though no filter matches it. A matching film
removed from the view is absent there, still appears on the unfiltered list,
and *Put back* restores it. A view with no filters shows exactly its
additions.

### ☑ 8.4 Detail sheets — film, show, season · M
`/watch/[id]` and `/watch/[id]/season/[n]` as intercepted routes: a sheet over
the list when arrived at from the list, a full page on direct load or refresh.
Show detail includes the season list with per-season status, and every sheet
shows its rewatch history from 8.3's `watch_events`. design §13; mockups "Show detail — seasons".

*From 6.23 (2026-11-24, D-177):* frames B20–B24 in
`design/MR-B2-Watch-screens-1.dc.html` draw the film, show and season sheets,
the season sheet opening in place with *‹ Show*, and a stale *Where to watch*.
The status control's *Dropped* and *Park* fill grey when chosen (MR-D24). They
supersede `titledetail`.

*From 8.4 part 1 (TASK-191, PR #451, D-223):* the routes are
`/watch/title/[id]` and `/watch/title/[id]/season/[n]`, clear of `/watch/add`
and the other watch screens (D-157); `/watch/[id]` redirects a title id to
`/watch/title/[id]`. Re-dating a watch is 8.4b's.
**Check:** test that the back button dismisses the sheet and restores list
scroll position; that a direct visit to `/watch/tv-1396` renders the full page;
and that the sheet renders from cached `titles` and `seasons` with no TMDB call.

### ☐ 8.4b Re-date a watch · S
Depends on 8.4. *From 8.4 part 1 (TASK-191, PR #451, D-223, amending D-214
(2)):* the film and show sheets show each watch's day in *Watch history*, but
a day can't be changed there yet. A history row's day can be edited, the first
watch or a rewatch, on its `watch_events` row, with an Undo toast. A re-date
that moves a watch before or after another re-chains `rewatch_of` and changes
which watch is the first, and the status row's `watched_on` (`title_status` or
`season_status`) follows the first watch, as a book's finish follows its
latest read (D-191). A watch read from the status row alone (a seed or an
import, with no `watch_events` row) gets its row on its first re-date. Once it
exists, the list's status control (`TitleStatus`) can drop its *Watched on*
input or name it for the mark it serves (TASK-187's note). *From 8.4 part 2
(TASK-192, PR #480):* the season sheet draws *Started* and *Finished* as text,
without frame B23's *Change* link, and the show sheet's season rows are links
without B21's 44px tick column (the season sheet's *Mark season N watched* and
the show's *Your record* write a season); re-dating a season's days is this
item's, and the tick column is a separate question for it to settle.
**Check:** test that re-dating a film's rewatch to before its first watch makes
it the *First watch* on the sheet and moves `title_status.watched_on` to its
day; that re-dating a status-only watch writes one `watch_events` row; and that
Undo puts back every row the re-date changed.

### ☑ 8.5 Franchises · M
Create, nest one level, and add titles. Films auto-populate from TMDB
`belongs_to_collection` via `/collection/{id}`; **cross-media franchises are
hand-curated**, since TMDB has no TV equivalent and nothing links films to
shows. Franchise page lists members in release or chronological order with
combined progress.

The franchise page puts the order toggle (*Release · Chronological*) above the
tree it reorders; child rows are links (`<a class="row" href="/watch/[id]">`);
a title with a null `chronology_ordinal` shows in an *unplaced in chronology*
group when Chronological is chosen.

*From 6.23 (2026-11-24, D-177):* frames B28 and B29 in
`design/MR-B2-Watch-screens-2.dc.html` draw *Release · Chronological* and the
*unplaced in chronology* group. They supersede `franchise`.
**Check:** test that adding a film in a TMDB collection offers to create or join
that franchise; that a hand-made franchise accepts both a film and a show; and
that `franchise_progress` counts a fully-watched show as watched via
`show_progress`.

### ☑ 8.7 Watch dashboard · M
`/watch` becomes a dashboard and the list moves to `/watch/list`. Same five
slots as comics and books. Depends on 8.3.

- **Now** — seasons with `season_status = 'watching'`, with a two-rail telescope:
  the series' seasons, and the series' position in its franchise. Two levels, so
  the component drops a rail and keeps the bracket — the same horizontal 2-rail
  geometry as comics' no-block fallback (2.5, design §5). No episode rail — episodes
  are deliberately not tracked.
- **Up next** — five rows from `show_progress` and unwatched films, with a
  film/TV toggle and genre chips. **No period control**: there is no watch plan
  to put anything into, and that absence is a design decision, not an omission
  (design §11).
- **What's reachable** — seasons ready, shows never started, films waiting,
  franchise in progress, title waiting longest.
- **2026 so far** — films, seasons, series finished, ranked.

**The feel pass** (D-40; STYLE_GUIDE §14.1; Feel Review §5) recasts the slots
as comics' are: Now is the only large thing (`--r-hero`), led by a 16:9 still;
Up next is a shelf of posters; Position is the 2-rail telescope card; **Paused**
(FP-D12) lists shows untouched for more than four weeks as grey rows with no
nudge (*Still here when you want them.*), grey because paused has no colour
meaning. A `caught_up` show (8.1) is never *Paused*, because it has nothing to
watch until 8.9 finds a new season. And **2026 so far** is three this-year counts (films, seasons, shows
finished). **Open, stop and ask before building**, because the drawing
conflicts with rules that stand (*from 6.23:* the mediums review's part B
asks the design tool to resolve all three, and 6.23's decisions rows record
the owner's answers): (1) its Now has a one-cell-per-episode strip,
*S4 E3* and *Mark S4 E3 watched*, but the watchlist tracks seasons and never
episodes (`.claude/rules/schema.md`, this phase's header); (2) its shelf has **Reorder**, but
watch has no stored order (no queue table, and no period control by design);
(3) its Position rails read show → season, where this task's are franchise →
series. Until the owner settles them, build the season-level reading: the
current season as the unit, the verb *Mark S4 watched*, and the rails below.

The telecard stripe is the franchise hue (8.1), the coarse rail is headed
**FRANCHISE · release order**, and the unit badge reads *seasons*. The up-next
button says **Start S1** (or `Start S{next_season}`), not a bare *Watch*; a
film's says **Start**. Like comics' *Start* (1.10, R1-08), both navigate — to the
show's next season or the film's detail — and never write; marking is the thumb
bar's job. A show
in Now and the same show's detail must agree on its state — the mockup's Andor
is mid-show (S1 watched, S2 up next) on both.

1.8d's `SeasonRowsSkeleton` was measured against a fixture of the mockup's markup; re-measure it against the season rows drawn here, within 2px at 360px (from TASK-027).

*From 1.8b (TASK-015, PR #114):* until this task, `/watch`
shows 1.8b's empty-state verbs, *Search · Save to inbox*, in the thumb bar and
the desktop header. Give `ThumbBar` (`src/components/ThumbBar.tsx`) its watch
configuration here: slot 1 *Mark S2 watched* (the season-level verb above),
slot 2 *+ Add*, slot 3 search.

*From 6.23 (2026-11-24, D-177):* frames B1–B6 in
`design/MR-B1-Watch-dashboard-1.dc.html` (and B27, the first run) draw `/watch`
at every width. D-179 settles the three conflicts above: the season is the unit
(*Mark S4 watched*), Up next has no Reorder (*All · Film · TV*), and Position
reads franchise → seasons, with the 1-rail variant for a show in no franchise.
Situation is *Paused* (MR-Q7). They supersede `watchlist` and `watchempty`.
**Check:** test that a show with season 1 watched and season 2 watching appears
once in Now and not in Up next; that a show with every season watched appears in
neither; that the genre filter narrows the queue without changing its order; and
that the franchise rail renders 7 of 14 for a seeded Star Wars franchise.
A show untouched for 29 days renders under *Paused* in grey, and one touched
yesterday does not. The feel-pass screenshots.

### ☑ 8.8 Watch status: In flight · Up next · Done · S
`/watch/status`, the 1.9 component with film and TV rows. Depends on 1.9 and
8.3. *From the second 2026-11-02 intake (D-109):* this task also adds watch's
rows to 5.12's `/progress` (shows and franchises in the middle of and
completed), named at its plan gate.

- **In flight**: shows whose `show_progress.state` is `watching`, with next
  season, and films with `title_status = watching`. Below them, *Waiting for
  a new season*: `caught_up` shows (8.1), grey, each with its last season
  watched (*Severance · S2 watched · returning*). They are in flight but have
  nothing to start.
- **Up next**: `to_watch` films and shows, oldest added first, with the
  dashboard's film/TV toggle and genre chips.
- **Done**: `watched`, with show state derived, most recent first. `dropped`
  collapsed under *Stopped*.

*Stopped* holds `dropped` shows and films as `<details class="stopped">`, each
with a grey `dropped` badge. Each tab's empty slate is drawn, with the design §14 copy and one primary action; the mockup gains watch's three (UX-X07,
see 1.9).

**Parked** (5.15, D-105): a film or show can be parked. It is on none of the
three tabs, never under the dashboard's derived *Paused*, and it comes back in
5.15's review (*Keep parked · To watch · Off the watchlist*). Whether it is a
`title_status` value or a row of its own is a question for 8.1's plan gate.

*From 6.23 (2026-11-24, D-177):* frames B7–B15 in
`design/MR-B1-Watch-dashboard-2.dc.html` draw In flight (*Watching*, *Films*,
*Waiting for a new season*: MR-D15), Up next oldest first, Done with *Stopped*,
and each tab's empty slate. A caught-up show with a new season returns to
*Watching* with a toast (MR-Q8). Progress gains franchises and shows (MR-D23,
frame E9), and *Park* joins the one parked review (D-182).
**Check:** a show with 1 of 3 seasons watched is in In flight only; a show with
all seasons watched is in Done with nothing written to `title_status`; a
dropped film appears only under Stopped; the genre filter narrows Up next
without reordering it. A returning show with every season watched is under
*Waiting for a new season*, not in Done.

### ☑ 8.6 Title shelves · S
`shelves.kind = 'titles'` with `shelf_titles`. Same UI as book shelves.
Distinct from franchises: a franchise is a fact about the work, a shelf is your
opinion.

**Custom shelves** (2026-10-20 intake: *Christopher Nolan, Spielberg, Disney
Animated, DCOM, a loosely connected group of films and shows*). A shelf holds
films and shows together, in your order, with 5.1's description and per-title
note (`shelf_titles.note`). The owner's examples are illustrations; any
grouping can be made in the app, in one of two ways:

- **A shelf** (this task): you choose its members and its order, and it changes
  only when you change it. It suits a loose group (a set of films you think
  belong together) and any list in an order of your own.
- **A saved view** (8.3): a named filter that keeps itself current, for a
  group that is a fact (a director's films, a studio's, a network's), with
  titles added or removed by hand where the filter misses or overreaches.

**From a filter to a shelf.** When a saved view's membership is right but you
want your own order or notes, *Add these to a shelf…* on the filtered list (and
on a person page, once 8.10 lands) adds every shown title to a new or existing title
shelf, in the list's order. It is one write with one undo. After that, the
shelf is yours and doesn't follow the filter.

*From 6.23 (2026-11-24, D-177):* frames B30 and B18 in
`design/MR-B2-Watch-screens-*.dc.html` draw watch shelves and *Add these to a
shelf…*.
**Check:** test that a book cannot be added to a title shelf, and vice versa.
A shelf holding a film and a show renders both, in shelf order, each with its
note. *Add these to a shelf…* on a list filtered to three titles adds three
`shelf_titles` rows in list order, Undo removes all three, and a title added
to the catalog afterwards does not join the shelf.

### ☐ 8.6b The shelf picker counts what each shelf already holds · S
*From 8.10 (TASK-206, PR #489; handed over from TASK-202, 8.6, PR #485).*
Frame B18 (`design/MR-B2-Watch-screens-*.dc.html`) draws *Add these to a
shelf…*'s picker with *N of these already on it* beside each shelf, and a
submit that counts only the new titles (*Add 3 to …*). Both need each title
shelf's member ids in `GET /api/watch/shelves`, which neither 8.6 nor 8.10
added: the button counts every title shown, and the toast says afterwards how
many were already on the shelf. The picker (`TitleShelfSheet`) is shared, so
the filtered list and the person page both gain it.
**Check:** with a title shelf holding 2 of 5 listed titles, the picker shows
*2 of these already on it* beside that shelf and its submit reads *Add 3 to
<shelf>*; submitting writes 3 `shelf_titles` rows and Undo removes those 3
only.

### ☑ 8.9 Refresh shows: new seasons and where to watch · M
Backlog intake, 2026-10-20; D-74. Depends on 8.1 and 8.3. Two TMDB facts change
after a title is added: a returning show gains seasons, and where a title
streams moves. Both refresh only when you ask, because no page render calls
TMDB (ui.md). The pattern is 5.8's *Checked 3 days ago · Check now*.

- **New seasons.** *Check for new seasons*, on the watch dashboard and on a
  show's sheet, re-reads `/tv/{id}` for each show that hasn't ended or been
  cancelled. It adds the new `seasons` rows and updates `tmdb_status`. A new
  season turns a `caught_up` show back to `watching` (derived), and the toast
  names it (*Severance S3 is listed*). Existing season rows and every status
  row stay as they are.
- **Where to watch.** `title_providers(title_id, region, provider, kind IN
  ('flatrate', 'free', 'ads', 'rent', 'buy'), fetched_at)`, from
  `/{movie|tv}/{id}/watch/providers`, region US.
  - It is refreshed per title from its sheet (*Check where to watch*), or in
    bulk from the list (*Refresh where to watch · 40 titles*), within TMDB's
    rate. The table goes in `export-tables.ts` (standing rule 7).
  - It shows as provider names with their date (*Netflix · as of 3 Oct*),
    greyed when older than 30 days. The list's *Where to watch* filter uses the
    latest snapshot.
  - JustWatch's attribution sits beside TMDB's in the footer: the data comes
    from JustWatch, and attribution is its condition.
- A daily cron for either refresh is a later option, with 7.6.

*From 6.23 (2026-11-24, D-177):* frames B8 and B22 draw the new-season toast and
*Where to watch* greyed and struck through after 30 days. Both refresh only on
*Check now*, never when a page renders (MR-Q22).
**Check:** with recorded fixtures:
- a show TMDB now lists with 3 seasons, where 2 were stored, gains one
  `seasons` row, keeps its season statuses, and goes from `caught_up` to
  `watching`;
- a provider refresh replaces that title's rows and stamps `fetched_at`;
- the *Netflix* filter shows only titles whose latest snapshot lists Netflix;
- no page render calls TMDB, and the JustWatch attribution renders.

### ☑ 8.10 People: director and cast pages · S
Backlog intake, 2026-10-20 (the owner's shelf ideas *Christopher Nolan* and
*Spielberg*). Depends on 8.1 and 8.3. A director's films are a fact about the
work, so they get a page that keeps itself up to date, not a shelf you
maintain by hand (data model 2.5d).

- `/watch/person/[id]` lists the titles in your watchlist that credit the
  person, grouped by role, in release order, each with its status, and
  `watched / listed` in mono.
- Every director, creator and cast name on a row or a sheet links here.
- *Their other work* is a TMDB search you start
  (`/person/{id}/combined_credits`), each result with *Add*. Opening the page
  never calls TMDB.
- Nothing creates a person page: every credited person has one. To keep a
  person on hand, save 8.3's person filter as a view (*Nolan*), or copy the
  page into a shelf (8.6).
- Studios and networks get 8.3's filters and saved views, not pages.

*From 6.23 (2026-11-24, D-177):* frame B31 in
`design/MR-B2-Watch-screens-2.dc.html` draws the person page.
**Check:** a person credited as director on two listed films and as cast on
one show renders three rows under two roles. A name on a film's sheet links to
the page. Opening the page makes no TMDB call, and *Their other work* makes
one.

### ☐ 8.11 Watching a film series or a shelf · S
Owner, 2026-12-07, at TASK-195's plan gate (8.7, PR #426; D-216 (3)): a film
series (a franchise) or a titles shelf can be *watching*, as a series or a
shelf can be *Reading* in books (2.2c, 2.2h, D-108). You choose it, as a
follow (`tracking` or `watching`); it is never derived from what has been
watched, since a part-seen franchise would then sit in Now for good. A
franchise needs a follow table of its own (`franchise_follows`, no `user_id`,
D-91): a schema change, asked at plan time. A titles shelf can follow through
`shelf_follows` once 8.6 builds title shelves. Now (8.7, `watchNow` in
`src/db/watch-queries.ts`) shows each one followed as *watching* by its next
unwatched title: a franchise's in release order, a shelf's in shelf order.
Depends on 8.5, 8.6 and 8.7.
**Check:** (proposed) test that a franchise followed as *watching* with 3 of 5
films watched appears once in Now, naming its fourth film in release order;
that the same franchise not followed is not in Now; that it leaves Now once its
last title is watched; and that a titles shelf followed as *watching* shows its
first unwatched title in shelf order.

### ☐ 8.12 A film's start, and when and why a title was dropped · S
Owner, 2026-12-15, from the Owner checklist (*From 8.8*, TASK-198, PR #465):
frames B7 and B10 (`design/MR-B1-Watch-dashboard-2.dc.html`) draw a film's
start day (*started 20 Nov*) on In flight, and a drop's month and reason
(*Dropped after S6 · Mar 2026*, a grey reason line) under *Stopped*. Nothing
stores any of the three, so `/watch/status` leaves them out. Store them on
`title_status`, as books keep a start on `book_status` (1.17): a film's start
day, set as it enters *Watching*; the day a film or show is dropped, set as it
enters `dropped` and cleared as it leaves; and an optional reason, typed when
dropping. A schema change and a stored date (Eastern days, D-67), asked at plan
time: the columns, whether each date carries a precision as books' do (D-10),
and whether a show's *after S6* is stored or derived from `season_status`.
Depends on 8.8.
**Check:** (proposed) test that marking a film *Watching* stores today's
Eastern day and In flight shows *started* with it; that dropping a show with a
reason stores the day and the reason, and *Stopped* draws its month and the
reason line; that the drop's Undo clears both; and that a title with none of
the three draws as it does today.

### ☐ 8.13 A season isn't out until it airs · S
From the code audit (VIEW-1, also WAT-2, `docs/review/code-audit.md`). A
season with no air date, or one still ahead, counts as out: a caught-up show
goes back to *Watching*, the toast says the season is out, and its row offers
*Mark S3 watched*, which would store a watch that never happened. When the
season does air, nothing says so. **First, at plan time,** ask TMDB for one
renewed show and look at what it sends for a season that hasn't aired: whether
it is listed at all, and with what date. If it is never listed early, close this
with that answer. Only the air year is kept (`seasons`), so the whole fix needs
the day: **stop and ask** for the column (proposed `seasons.air_date date`,
filled by 8.9's refresh and by an add; NULL when TMDB gives none).
Depends on 8.9.
**Check:** (proposed) test that a caught-up show whose refresh adds a season
airing next month stays caught up, has no *Mark S3 watched* and shows no *is
out* toast; that a season with no air date is the same; that on the Eastern day
it airs the show is back in *Watching* without another refresh; and that a
season you have already marked watched still counts, whatever its date.

---

## Phase 9 — Music

**Goal:** A fourth medium, last (D-75). **Milestones:** M25.

Backlog intake, 2026-10-20; D-75. **After Phase 8, last.** A fourth medium,
shaped like the watchlist: **artist → album → track**, as franchise → title →
season. The catalog comes from MusicBrainz (free, CC0 core data, one request a
second, a real User-Agent): its release groups are albums and its recordings
are songs. Covers come from the Cover Art Archive. It starts empty, like
watch. No playback or scrobbling. The one streaming-service sync is 9.7's:
Spotify says which artists you follow (D-103, amending D-75). Where
MusicBrainz has no artist or album, 9.9 fills it from Spotify, or you type it
(D-246).

The owner asked for three things: artists to listen to, those artists' albums
to listen to, and a ranking of each song for some artists, with which albums
are the favourites read off the ranking.

### ☑ 9.0 Music in the shell, designed · M
The feel pass and the mockups draw no music, and a fourth medium changes rules
that every dashboard shares, so the design comes first (standing rule 6). The
phone media bar is `Comics · Books · Watch` (a UX-floor rule). Settle with the
owner how four fit at 360px, as four tabs or with Music under *More*, along
with the tablet rail, the sidebar and `/`'s redirect.

The screens, phone, tablet and desktop, in the mockup:
- the `/music` dashboard in the five slots: Now (the album you are on), Up
  next (albums from artists you follow), position (the album in its artist's
  discography), situation (artists you want to listen to), and this year;
- `/music/artist/[id]`, the album sheet, and the song ranker (9.4);
- the empty first screen, a search, as watch's is.

*From 6.23 (2026-11-18):* the mediums review's parts A and C draw these in the
design tool first. This entry then draws the mockup's frames from that review,
and the media-bar decision is 6.23's decisions row.

*From 6.23 (2026-11-24, D-177):* the review is in. Music is drawn in
`design/MR-C-Music-1.dc.html` and `-2` (frames C1–C20), and navigation for four
and five media is D-178, which 6.25 builds before this entry. This Check's
mockup frames are drawn from those frames. The accent is `--m-music` (`--t2`'s
values).
**Check:** the mockup gains each screen at phone, tablet and desktop widths,
`design/mockups-index.md` lists them, and the media-bar decision is in the
decisions log.

### ☑ 9.1 Schema and MusicBrainz client · M
Depends on 9.0. **Stop and ask at plan time** (new tables).
- **Catalog:** `artists(id, mbid UNIQUE, name, sort_name, disambiguation)`,
  `albums(id, mbid UNIQUE, artist_id, title, primary_type, secondary_types
  text[], first_release_year, cover_url)` and `tracks(id, recording_mbid,
  album_id, position, title, length_ms)`. An album's tracks come from one
  canonical release of its release group, the earliest official one, chosen
  at add. So a song is a recording, and a recording on several albums is
  still one song for ranking (9.4).
- **Per user:** `artist_follows(user_id, artist_id, state IN ('want',
  'listening'))` (D-43's pattern); `album_status(user_id, album_id, status IN
  ('to_listen', 'listened', 'skipped'), rating, notes)`; and `listen_events`,
  the log, as `read_events` is.
- **Views:** `artist_progress` and `album_progress` (`etl/views.sql`).
- **Client:** server-side, paced at one request a second, with a real
  User-Agent and a cache table like `metron_cache` (D-53).
- Every table goes in `src/db/export-tables.ts`.

**Check:** a recorded release-group fixture parses into albums with their
types, and a release fixture into tracks in position order. The client never
sends two requests within a second, and the export test passes with the new
tables.

### ☑ 9.2 Search and add an artist, with the discography · M
Depends on 9.1.
- Search MusicBrainz artists, with the disambiguation shown (*Genesis (UK rock
  band)*).
- Adding an artist follows them at `want` and adds their release groups.
  Studio albums are on by default; *EPs · Singles · Live · Compilations* are
  toggles. The albums become a to-listen list you can trim, where *Not for me*
  hides one.
- Tracks load when an album is first opened or ranked, never for the whole
  discography at once, to stay inside the request budget.
- Loading, rate-limited and error states are 1.3b's. There is no freeform
  path, as with watch (D-28): when MusicBrainz fails or finds nothing, the
  screen offers *Save to inbox*. The inbox has no Music kind yet: that is a
  schema question for this task's plan.

*From 6.23 (2026-11-24, D-177):* frames C17–C19 in `design/MR-C-Music-2.dc.html`
draw artists with MusicBrainz's disambiguation, trimming the albums on follow,
and the error with *Save to inbox*.

*From the second 2026-12-17 intake (D-246):* 9.9 adds *From Spotify* and *By
hand* beside *Save to inbox* when MusicBrainz has nothing. This entry is built
as written, with no freeform path.
**Check:** adding an artist with 12 release groups creates 12 albums and makes
no recording requests; adding them again updates without duplicating; a
mocked failure offers *Save to inbox*.

### ☐ 9.3 Albums: listened, rated, logged · S
Depends on 9.2. Each album is to listen, listened or skipped, with a date and
a rating. Every listen appends a `listen_events` row, and a relisten links to
the previous one, as 8.3's rewatch does. The artist page lists the
discography by year with each album's status, and `listened / listed` derived.
An album can be parked (5.15, D-105): off To listen until 5.15's review; its
value is asked with `album_status` at 9.1's plan gate.

*From 6.23 (2026-11-24, D-177):* frame C11 in `design/MR-C-Music-2.dc.html`
draws the album sheet. Marking an album listened marks every unmarked track
listened, and skipped tracks stay skipped (MR-Q9). *Park* joins the one parked
review (D-182).

*From the 2026-12-17 intake (D-244):* an album's rating is 0.5 to 5 in half
steps, NULL for none, as watch's is (TASK-186).
**Check:** marking an album listened twice appends two events and leaves one
status row, and `artist_progress` counts the album once.

### ☐ 9.4 Rank an artist's songs · M
Depends on 9.2 (owner: *for specific artists, rank each song*).
- **A ranking is authored, so it is stored:** `song_rankings(user_id,
  artist_id, track_id, ordinal)`, contiguous from 1, like 1.10's queue. It goes
  in the export. Songs can stay unranked.
- **Two ways to build it.**
  - A pairwise *This or that* sorter: pick one of two songs. Binary insertion
    places each new song in about log₂ n picks, so 150 songs is roughly 1,100
    picks over many sittings. Each placed song is written at once, so
    stopping loses only the song in progress.
  - Direct reorder: drag by a handle with a fine pointer, or *Move to…* on
    touch and keyboard.
- A recording on several albums is one song, ranked once (dedupe by recording
  MBID).

*From 6.23 (2026-11-24, D-177):* frames C13–C16 in `design/MR-C-Music-2.dc.html`
draw *This or that* for songs, resuming a half-ranked album, *Move to…* and
handles. There is one ranking across every artist, viewed by artist or year
(MR-Q12).
**Check:** ranking five songs through the sorter, with scripted answers, gives
the expected order in at most 8 picks. Stopping and reopening resumes with the
placed songs kept. Ordinals stay contiguous after a song is unranked.

### ☐ 9.5 Which albums you favour · S
Depends on 9.4. Derived from the ranking in an `album_rank` view, never
stored. Per album: its ranked songs' median rank, how many of them are in your
top 10 and top 25, and how many of its songs are ranked. The artist page can
sort its albums by it.

*From 6.23 (2026-11-24, D-177):* frame C10 in `design/MR-C-Music-2.dc.html`
draws the artist page sorted by *Favourites* (median rank, songs in your top 10,
songs ranked).
**Check:** a fixture ranking in which album A holds ranks 1–3 and album B
ranks 4–8 orders A first. An album with unranked songs counts only its ranked
ones, and says *4 of 11 ranked*.

### ☐ 9.6 Music dashboard and status · M
Depends on 9.0, 9.3 and 1.9. `/music`, in 9.0's design, and `/music/status`
with *In flight · Up next · Done* (ui.md's rule for every medium).
*From the second 2026-11-02 intake (D-109):* it also adds music's rows to
5.12's `/progress` (followed artists in the middle of and completed), named at
its plan gate.
- **In flight:** albums you have started, and artists followed as
  `listening`.
- **Up next:** to-listen albums from followed artists, oldest added first.
- **Done:** listened albums, by year.

Nothing is stored beyond what 9.1 defines.

*From 6.23 (2026-11-24, D-177):* frames C1–C8 in `design/MR-C-Music-1.dc.html`
draw the dashboard, with square covers (MR-D12) and a lens of one cell per track
(MR-D13), Up next's *All · New* (MR-Q10), a grey discography rail (MR-Q11), and
status with *Artists · listening* (MR-D15). Progress gains artists (MR-D23).

*From the 2026-12-17 intake (D-245):* Up next is worked out from what you are
listening to, not from when an album was added, and is still never stored
(MR-Q10). In order: **Continue**, the to-listen albums of each artist followed
as `listening`, in release order, the artist listened to most recently first
(one with no listen yet last); **New**, to-listen albums released in the last 90
days by any artist you follow, not already under Continue, newest first; and
**Start next**, which 9.8 adds. *All · New* stay, *New* showing the New group
alone. A to-listen album of an artist you aren't listening to, and not new, is
in no tab: it waits on the artist page, its artist in a 9.8 list or Someday.

*From the second 2026-12-17 intake (D-247):* once 9.9 lands, *Continue* takes
each artist's albums in the order you set, which is release order until you
move one.
**Check:** an album with one listen is in Done, not Up next; an artist
followed as `listening` with two albums to listen shows in In flight and both
albums in Up next; tab counts equal row counts; the feel-pass screenshots.

### ☐ 9.7 Follow from Spotify: new albums into To listen · M
Owner intake, 2026-11-01 (owner: *followed artists have upcoming albums
automatically added to my "To listen" list; integrate with Spotify*). D-103,
amending D-75's *no streaming-service sync*. Depends on 9.2 and 9.3.

**Spotify says who you follow; MusicBrainz says what is coming.** Spotify's
API lists an album only from its release day, and its February 2026 changes
took `browse/new-releases` away from Development Mode apps. The artists you
follow (`GET /me/following?type=artist`) and an artist's albums
(`GET /artists/{id}/albums`) were not on the removed list. **Read Spotify's
current endpoint list and terms at plan time**: they changed twice in 2026.

- **Follows.** Each artist you follow on Spotify is matched to MusicBrainz
  by the artist's Spotify link in MusicBrainz's URL relations, and followed
  at `want` (9.1). An artist with no such link goes to a review list and is
  never guessed. Unfollowing on Spotify is reported, never applied: a follow
  in the Ledger is yours.
- **What's coming.** For each followed artist, a new release group of the
  types 9.2 keeps (studio albums by default) is added to To listen. One dated
  after today shows *Coming Mar 14* and turns into a plain to-listen album on
  the day. The Spotify album list adds the Spotify link to an album, and it
  adds any album MusicBrainz doesn't have yet, matched on title and date
  first.
- **Automatic means a schedule, and a schedule can't type the passcode.**
  Proposed: a nightly GitHub Actions job, the backup job's pattern, that runs
  the sync script against the database directly, so no new route joins
  `/api/health` outside the gate. It writes production, so **stop and ask at
  plan time**. Not chosen: a Vercel cron route (a second route outside the
  passcode gate); syncing when `/music` opens (no page render calls an API,
  product § Constraints).
- **What the sync added says so:** *Added from your Spotify follows*, with
  9.2's *Not for me*. A hidden album is never re-added.
- **Keys.** One Spotify app with a refresh token from a single sign-in, kept
  as secrets (`SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`,
  `SPOTIFY_REFRESH_TOKEN`), never sent to the browser, and listed in
  `docs/SERVICES.md` in the same PR. Since February 2026, a Development Mode
  app works only while its owner has Spotify Premium: confirm that before
  the plan.

*From 6.23 (2026-11-24, D-177):* frames C20 and C7 draw the review list of
Spotify follows, where nothing is guessed, and *Added from your Spotify
follows*.

*From the second 2026-12-17 intake (D-246):* the job runs **weekly** to start,
not nightly. An album only Spotify has is stored with its Spotify id and its
source, as 9.9's adds are, which answers TASK-246's schema question about
whether to store it. 9.9's refresh re-reads those albums in the same weekly run.
The repo is public, so the Spotify fixtures are answers in Spotify's shape with
invented artists and albums, never captured from the live API.
**Check:** against recorded fixtures: a followed Spotify artist
whose MusicBrainz record links to it becomes one `want` follow, and one with
no link lands in the review list with no follow. A release group dated after
today is added once as to-listen with its date, and a second run adds
nothing. An album hidden with *Not for me* is not re-added. The job exits
non-zero, writing nothing, when a secret is missing, and no Spotify token
reaches a client component.

### ☐ 9.8 Artist lists by genre, Someday, and genres you approve · M
*Owner, 2026-12-17, checking that Phase 9 fits how they listen (D-242, D-243). The Check is a proposal: agreed when merged, or edit it first.*
The owner works through one artist's discography at a time, rating each album
as they go, and keeps the artists to come in ordered lists by genre. Artists
they mean to get to, but not soon, wait in Someday until a list needs
refilling. 9.1's `artist_follows` says only `want` or `listening`: nothing
orders artists, groups them by genre, or tells the next ones from the someday
ones.

- **Genre lists, each in your order** (D-242). A list is named for one of your
  genres (*Metal*, *Hip hop*) and holds followed artists in an authored order,
  contiguous from 1, written only through its helpers, as `listen_queue` is
  (5.14). An artist is on one list at most. Adding to a list joins its end;
  handles with a fine pointer and *Move to…* on touch and keyboard reorder it,
  as 9.4's ranking does.
- **The backlog is the lists together, never stored** (hard rule 2): each list
  in its order, its first artist marked *next*.
- **Starting an artist takes them off their list.** Following them as
  `listening` removes the list row in the same transaction, and its Undo puts
  the artist back where they were, as entering Listening takes a book off
  `listen_queue`.
- **Someday is derived** (D-242): an artist followed at `want` and on no list,
  as books' Someday is a To read book with no plan row (D-37). Following adds an
  artist to it; putting them on a list, starting them or unfollowing takes them
  off. The artists 9.7 follows from Spotify land there.
- **Refill a list from Someday:** a list's *Add from Someday* shows the Someday
  artists carrying that list's genre, then those with no approved genre, and
  the ones picked join the end of the list.
- **Genres: MusicBrainz suggests, you approve** (D-243). Your genres are your
  lists' names; MusicBrainz's are finer (*progressive metal*, *djent*) and only
  suggest. Adding an artist (9.2) reads their MusicBrainz genres through 9.1's
  client and cache, and suggests yours: from your mapping (a MusicBrainz genre →
  one of yours), else a name match (your genre's name is a word of theirs).
  Nothing is stored on the artist until you accept a suggestion or pick a genre
  by hand, as no AI or API label reaches the database without an explicit
  accept. An artist can carry several genres. The MusicBrainz genres on your
  artists that have no mapping are listed in Settings, where you map each one
  once or ignore it.
- **Up next's *Start next*** (D-245): 9.6's Up next gains its third group, the
  next artist of each list, with *Start*. The dashboard's Situation slot
  (*Artists to get into*) reads the backlog: each list's next artist, in list
  order.
- **Design first** (standing rule 6): the lists, the backlog, Someday, *Add from
  Someday*, the genre suggestion and the mapping are drawn in the mockup at
  phone, tablet and desktop before they are built, from frames C1–C20's style
  (`design/MR-C-Music-1.dc.html`, `-2`).
- **Stop and ask at plan time** (new tables: the lists, their artists, an
  artist's approved genres, the mapping). Every table joins
  `src/db/export-tables.ts`; an artist soft-deleted keeps its list row and
  every read filters it out (hard rule 4).

**Check:** with the test database: three artists followed at `want`, two put on
*Metal* in the order B, A. The backlog shows *Metal* with B then A, B marked
*next*; Someday holds C alone. Starting B takes it off *Metal* (A is first,
ordinal 1), and its Undo puts B first again. An artist whose MusicBrainz genre
is *progressive metal*, with the mapping *progressive metal → Metal*, is
suggested *Metal* and has no genre until it is accepted; once accepted,
*Metal*'s *Add from Someday* lists it before an artist with no genre. Moving an
artist on a list keeps the ordinals contiguous, the export test passes with the
new tables, and at 360px the list screen's controls are 44px in both themes
with no axe violation.

### ☐ 9.9 Albums from Spotify or by hand, and in your order · L
*Owner, 2026-12-17, the second music intake (D-246, D-247). The Check is a proposal: agreed when merged, or edit it first.*
Depends on 9.2, 9.3, 9.6, and 9.7's Spotify client and migration (TASK-245).
The owner asked for each artist's albums and EPs when they add the artist,
with the albums and their order editable, and a way to add albums by hand
when nothing comes back, ideally from what Spotify has.

**MusicBrainz stays the main source** (D-246). Its release groups tell an EP
from a single (Spotify's API types are only *album*, *single* and
*compilation*). They group the editions into one album, where Spotify lists
the original, the deluxe and the remaster as three albums. They carry
announced albums with their dates, which Spotify shows only from release day,
and they name a song once across albums for 9.4. Spotify fills in where
MusicBrainz has nothing, and you type in what neither has. **Revisit once 9.2
is in use:** if MusicBrainz often lacks the artists or albums the owner adds,
Spotify becomes the main source, and the types, editions and coming dates are
reworked.

- **When MusicBrainz has nothing.** When search finds no artist, or an
  artist's albums are missing, the screen offers *From Spotify* beside 9.2's
  *Save to inbox*. It lists the artist's albums from Spotify
  (`GET /artists/{id}/albums`, the artist found through Spotify's search, at
  most 10 results since February 2026). One tap adds an album with its title,
  type, release date, cover and tracks, its Spotify id, and *from Spotify* as
  its source. An artist MusicBrainz lacks is added from Spotify the same way.
  *By hand* (title, type, release year; tracks optional) is the last resort.
  The add-flow rules in `.claude/rules/ui.md` and `.claude/rules/schema.md`
  then name music as search plus freeform, in the same PR.
- **A Spotify single can be an EP.** Spotify's app labels some releases EP,
  but its API calls them singles. Proposed: a single of 4 to 6 tracks under 30
  minutes is offered as an EP (Spotify's own rule for its labels; confirm it at
  plan time), and the type can be changed before it is added.
- **Your type, on any album.** An album's type can be changed (a 6-track
  *single* to *EP*), and your type is kept over the source's when the album
  is refreshed. The release types an artist's page shows and counts read it.
- **Which albums are on.** The artist page lists the releases its type
  toggles leave out, and any one of them can be added to To listen on its own
  (one live album, one single) without turning its type on. An album hidden
  with *Not for me* can be brought back.
- **Edit what you added.** An album added by hand or from Spotify can have its
  title, type, date, cover and tracks edited. A MusicBrainz album's details
  stay MusicBrainz's, except its type and its edition.
- **Pick the edition.** The album sheet lists the MusicBrainz releases of the
  album (original, deluxe, remaster), and choosing one loads its tracks and
  cover. A refresh keeps your choice (`albums.release_mbid` holds the earliest
  official release today). Asked at plan time: what happens to track marks and
  ranked songs when the tracks change (proposed: they follow the recording).
- **Your order, per artist.** An artist's to-listen albums start in release
  order and can be reordered with handles under a fine pointer, and with *Move
  to…* on touch and keyboard, as 9.4's ranking and 9.8's lists are. The order is
  stored and contiguous from 1, an album added later joins the end, and Up
  next's *Continue* (9.6, D-245) follows it.
- **The weekly refresh** (D-246). 9.7's job, which runs weekly, also re-reads
  every album sourced from Spotify by its Spotify id:
  - a change to a field you haven't edited is applied and listed in the run's
    summary;
  - a field you edited keeps your value;
  - an album Spotify no longer has is reported, never removed;
  - a refused token fails the run (non-zero), so GitHub's failure email says
    the token needs renewing.
- **Spotify's data is never published** (D-246). The repo is public, so the
  Spotify fixtures are answers in Spotify's shape with invented artists and
  albums, never captured from the live API. The backups go to R2, not the
  repo.
- **Design first** (standing rule 6): *From Spotify*, *By hand*, the type
  change, adding one release, bringing one back, the edition picker and the
  reorder are drawn in the mockup at phone, tablet and desktop before they are
  built, in the style of frames C1–C20 (`design/MR-C-Music-1.dc.html`, `-2`).
- **Stop and ask at plan time** (new columns): your type, the chosen edition,
  the per-artist order, an album's source (MusicBrainz, Spotify or by hand) and
  which of its fields you edited, and what identifies a song with no recording
  MBID for ranking (Spotify's tracks carry an ISRC). Every new table joins
  `src/db/export-tables.ts`, and a migration that drops or retypes a column
  ships its down file.

**Check:** with the test database and invented Spotify fixtures: an artist
MusicBrainz lacks, added from Spotify, has its albums with their Spotify ids
and Spotify as their source, and a 5-track single of 22 minutes is offered as
an EP. A MusicBrainz album whose type is changed to EP keeps it through a
catalog refresh, and so does a chosen edition, whose tracks replace the
album's. Reordering an artist's three to-listen albums to C, A, B makes Up
next's *Continue* read C, A, B, with ordinals 1 to 3. A weekly run whose
fixture renames an album you haven't edited updates it and reports it; one you
renamed keeps your title; an album gone from Spotify is reported and kept; a
refused token exits non-zero, writing nothing. At 360px the reorder's controls
are 44px in both themes, with no axe violation.

---

## Phase 10 — Games

**Goal:** A fifth medium, a planning tool for what to play: search, a queue by
the platform you'll play on, and the games you're waiting for (D-102).
**Milestones:** M26.

Owner intake, 2026-11-01 (owner: *a video games category: search and add to
my queue, metadata by the system I own or will own the game on; categories by
genre (Action, RPG, Survival) but also playing it all the way through versus
playing sporadically, like The Last of Us vs Civilization or Slay the Spire;
mainly a planning tool; and tag games coming out that I'm excited for and see
those release dates*). It needs only Phase 0 and the shell, so like Phase 8 it
can be pulled forward; by default it follows Music. It starts empty, like
watch. Ranking games is *Later* § L-7.

The catalog comes from IGDB (Twitch's games database): free, with a Twitch
developer app's client-credentials token. It has genres, platforms, a release
date per platform and region, and time-to-beat estimates. **Read IGDB's
current terms, attribution rule and rate limit at plan time** (community
reports say four requests a second).

**Two kinds of game, and they end differently.** A game you play *through*
(The Last of Us) is wanted, then playing, then finished or dropped, like a
book. A game you play *in rotation* (Civilization, Slay the Spire) has no
end: it's in rotation or set aside, and it never reaches Done. This is the
owner's own category, separate from IGDB's genres, and it decides which
statuses a game can take.

### ☐ 10.0 Games in the shell, designed · M
Depends on 9.0. A fifth medium changes the phone media bar again (9.0 decides
four). Settle with the owner where Games goes at 360px, on the tablet rail
and in the sidebar, and draw at phone, tablet and desktop:
- the `/games` dashboard in the five slots: Now (what you're playing, and
  what's in rotation), Up next (the queue), position (hours left in the
  game you're on, from its time to beat), situation (coming out), and this
  year;
- `/games/status`, the game sheet, the coming-out list (10.4), *Your
  platforms* in Settings, and the empty first screen, a search, as watch's
  is.

*From 6.23 (2026-11-18):* the mediums review's parts A and D draw these in the
design tool first, and this entry draws the mockup's frames from that review.

*From 6.23 (2026-11-24, D-177):* the review is in. Games are drawn in
`design/MR-D-Games-1.dc.html` and `-2` (frames D1–D18); navigation is D-178,
which 6.25 builds; the accent is `--m-games` (`--t1`'s values). This Check's
mockup frames are drawn from those frames.
**Check:** the mockup gains each screen at phone, tablet and desktop widths,
`design/mockups-index.md` lists them, and where Games sits in the navigation
is in the decisions log.

### ☐ 10.1 Schema and IGDB client · M
Depends on 10.0. **Stop and ask at plan time** (new tables); the plan writes
the next free data model number for the games shape. Proposed:
- **Catalog:** `games(id, igdb_id UNIQUE, name, summary, cover_url,
  first_release_date, date_precision)`, `game_genres(game_id, genre)` (IGDB's
  genres, as 1.18c keeps a book's), `platforms(id, igdb_id UNIQUE, name)` and
  `game_releases(game_id, platform_id, release_date, date_precision, region)`.
  Time to beat, IGDB's *main*, *main + extras* and *completionist*, is a fact
  about the game, so it is columns on `games`.
- **Yours:** `owned_platforms(platform_id PRIMARY KEY, state IN ('own',
  'will_own'))`, set on *Your platforms*: what you own is your state, not a
  fact about the platform (hard rule 3). `game_status(game_id PRIMARY KEY,
  play_style IN ('through', 'rotation'), platform_id, status, rating,
  notes)`, where `through` takes
  `want · playing · finished · dropped` and `rotation` takes `want ·
  in_rotation · set_aside`, a CHECK for each. `play_events`, the log, as
  `read_events` is. No `user_id` (D-91).
- **Parked** (5.15, D-105): either play style can be parked, out of the
  queue and the dashboard until 5.15's review (*Keep parked · Up next ·
  Someday*). Rotation's `set_aside` is close to it; whether the two are one
  value is the owner's call at this plan gate.
- **Client:** server-side, paced to IGDB's limit, a cache table like
  `hardcover_cache`, rebuildable and not exported. Keys `IGDB_CLIENT_ID` and
  `IGDB_CLIENT_SECRET`, never sent to the browser, in `docs/SERVICES.md` in
  the same PR. Every new table except the cache goes in
  `src/db/export-tables.ts`.

*From 6.23 (2026-11-24, D-177):* hours are logged by hand and measured against
the time-to-beat estimate chosen per game, main story by default, with no
account sync (D-181). Covers are 2:3 with IGDB's art cropped (MR-Q23), and a
set-aside rotation game never reaches Done (MR-Q15). Each is a column question
for this entry's plan gate.
**Check (proposed):** a recorded IGDB fixture parses into a `games` row with
its genres, its time to beat, and a `game_releases` row per platform with its
date precision. A `rotation` game set to `finished` is refused, and a
`through` game set to `in_rotation` is refused. The client never exceeds the
rate limit, no code path returns the token to a client component, and the
export test passes with the new tables.

### ☐ 10.2 Search and add, to the queue · M
Depends on 10.1. Search IGDB as 1.22 searches: after 3 characters and a 500 ms
pause, cached. Each result shows its year, its genres and its platforms, yours
first and marked.
- **The platform you'll play on.** Adding a game asks which of your platforms
  you'll play it on, offering those it's out (or coming) on that you own or
  will own. A game on none of yours says so, and can still be added with no
  platform.
- **How you play it.** *Play through* or *In rotation*, asked at add. A
  suggestion is fine (IGDB's 4X, card and roguelike genres lean towards
  rotation), but it is never decided without you.
- **Where it goes:** *Up next* (the queue, below) or *Someday*. An
  unreleased game goes to *Coming out* (10.4).
- **The queue is an order, so it is stored:** `game_queue(game_id PRIMARY KEY,
  position)`, contiguous from 1, like 1.10's (data model 2.16), in the
  export. **Stop and ask at plan time.**
- No freeform path, as with watch (D-28): when IGDB fails or finds nothing,
  *Save to inbox*. The inbox has no Games kind yet: a schema question for the
  plan, as in 9.2.

*From 6.23 (2026-11-24, D-177):* frames D14–D16 in `design/MR-D-Games-2.dc.html`
draw your platforms first, the platform and play-style questions, and the IGDB
error.
**Check (proposed):** adding a game with releases on three platforms, one of
them owned, offers only that one and writes one `games` row, one
`game_status` row with the platform and play style, and a queue position at
the end. Adding it again updates without duplicating. A mocked failure offers
*Save to inbox*.

### ☐ 10.3 Playing, the queue, and played · M
Depends on 10.2 and 1.9. `/games/status`, with *In flight · Up next · Done*
(ui.md's rule for every medium). *From the second 2026-11-02 intake (D-109):*
it also adds games' rows to 5.12's `/progress` (games played through, in the
middle of and completed), named at its plan gate:
- **In flight:** *Playing*, then *In rotation*, as their own groups.
- **Up next:** the queue in your order, with *Move to…*; starting a queued
  game takes it off the queue and closes the gap, and Undo puts it back.
- **Done:** finished games, by year. A rotation game is never here.
- **Planning, derived:** the queue's total time to beat, through games only,
  as text (*9 games · about 140 h*); a rotation game adds nothing, because it
  has no end. A game with no IGDB estimate says *no estimate* and is left out
  of the sum, never counted as zero.

*From 6.23 (2026-11-24, D-177):* frames D3 and D8–D13 draw *Log time*,
*Playing*, *In rotation*, a collapsed *Set aside* (MR-Q15), the queue and its
total, grouping, and the game sheet with grey stop states (MR-D24). Progress
gains game series (MR-D23), and *Park* joins the one parked review (D-182).
**Check (proposed):** finishing a through game appends one `play_events` row
and moves it to Done; a rotation game set aside stays out of Done; starting
queued #2 of 3 leaves positions 1–2, and its undo restores the order; the
queue's hours equal the sum of its through games' estimates and skip one
with none; each tab's count equals its rows.

### ☐ 10.4 Coming out: games you're waiting for · M
Depends on 10.2. Owner: *tag games as coming out that I'm excited for and see
those release dates*.
- **Adding it is the tag.** A wanted game whose release on your platform is
  after today is *coming out*. That is derived from the date in a view,
  never stored as a flag (hard rule 2).
- **The list,** 5.7's pattern: *Out now* (released in the last 30 days), then
  by month, at the precision IGDB gives (*Mar 14 2027*, *Q2 2027*, *2027*,
  *TBA*), with the platform it's out on.
- **Dates move, so the refresh says so.** *Refresh dates* asks IGDB for every
  coming game, at most once a day, and a date that moved says *was Feb
  2027*. On release day the game leaves *Coming out* for Someday, or for the
  end of the queue if you said so when you added it.
- The dashboard's situation slot (10.0) shows the next three to come out.

*From 6.23 (2026-11-24, D-177):* frames D17 and D1s draw *Coming out* at IGDB's
precision, with a moved date marked *was Feb 2027*.
**Check (proposed):** a game dated next month on your platform is listed
under its month, and the same game dated last week is under *Out now*. A
refresh that moves its date from February to May lists it under May with
*was Feb 2027*. A game coming only on a platform you don't own says so. No
page render calls IGDB.

### ☐ 10.5 Games dashboard · M
Depends on 10.0, 10.3 and 10.4. `/games` in 10.0's design, from the views
10.1–10.4 define; nothing new is stored. The UX floor and the feel pass's
rules apply as for every dashboard: no red, every meter fills with
`--ready`.

*From 6.23 (2026-11-24, D-177):* frames D1–D7 in `design/MR-D-Games-1.dc.html`
draw the dashboard, with the time-to-beat bar in Position (MR-D14, D-181) and
*Log time* as the thumb bar's first slot (D-180).
**Check (proposed):** with a fixture of one game playing, two in rotation,
four queued and two coming out, each slot shows them as 10.0 draws; an empty
ledger shows the search; the feel-pass screenshots at each width.

### ☐ 10.6 Game shelves: by platform, by genre, and your own · S
Owner intake, 2026-11-02 (owner: *tracks like shelves: could be based on
system type, genre type, custom, etc.*). D-106. Depends on 10.3 and 5.1. They
are called shelves, not tracks, because *track* is already the comics
grouping (`tracks`). The queue the owner asked for in the same intake is
10.2's `game_queue`.

- **By platform and by genre are views, not shelves** (hard rule 2).
  `/games/status` groups or filters by the platform you'll play on
  (`game_status.platform_id`), by IGDB genre (`game_genres`) and by play
  style, each group with its count. They keep themselves current and store
  nothing.
- **Your own shelves are 5.1's.** `shelves.kind` gains `games`, with
  `shelf_games(shelf_id, game_id, ordinal, note)` carrying a real foreign key
  (data model 2.5e: typed, never polymorphic), in `src/db/export-tables.ts`.
  **Stop and ask at plan time** (a new table and a widened CHECK). The same
  UI as book shelves: create, add from a game's sheet or the add sheet (*New
  shelf…*, B19), reorder, a description and a per-game note.
- **From a view to a shelf.** *Add these to a shelf…* on a filtered list, as
  8.6 does it, adds every shown game in the list's order, one write with one
  Undo. After that the shelf is yours and doesn't follow the filter.
- The mockup gains the games shelves and the grouped status list beside
  10.0's screens, at phone, tablet and desktop widths.

*From 6.23 (2026-11-24, D-177):* frames D18 and D10 draw game shelves, *Your
platforms* in Settings, and the queue grouped by platform.
**Check (proposed):** a game cannot be added to a books or titles shelf, nor
a book to a games shelf. Grouping three games on two platforms renders two
groups counting 2 and 1 and writes nothing. *Add these to a shelf…* on a list
filtered to two games adds two `shelf_games` rows in list order, and Undo
removes both. The export test passes with `shelf_games`.

---

## Later — noted, not scheduled

From the 2026-10-20 intake: ideas worth keeping, not worth a task yet. Each
becomes a task once its open question is answered. None has a **Check:**, and
`/new-task` does not convert them.

- **L-1 Open in Marvel Unlimited.** A link from an issue to read it in the
  Marvel Unlimited app or site. Marvel publishes no reading API, and Metron
  cross-references Comic Vine and the GCD, not Marvel's digital ids. The open
  question is whether an issue's Marvel id can be found, or only a search link
  built from the label. Where the link goes is settled: links to reading
  sources live on the issue sheet and nowhere else (3.5; STYLE_GUIDE §12).
  L-9 asks the same for books and for watch.
- **L-2 League of Comic Geeks ratings.** The owner's issue ratings live there
  (owner: far future). It has no public API. The open questions are whether
  its export carries per-issue ratings that can be matched to labels through
  the bulk-entry parser, and where a per-user issue rating would live (a
  schema question).
- **L-3 Collected editions you haven't listed.** Metron lists collected
  editions (trades, omnibuses) as series of their own, with the issues they
  reprint. That could suggest editions for 5.10's *Collected in* that you
  don't own yet. Research how complete the reprint data is first.
- **L-4 Calibre from Google Drive** (2026-10-26 intake). The owner's Calibre
  library lives on Google Drive, so once 4.4 works by upload, the app could
  fetch `metadata.db` itself, behind a *Sync now* button or a cron that stages
  the same review. It needs the Drive API with the library folder shared
  read-only to a service account (or an OAuth refresh token) and two Vercel
  secrets. The open questions: service account or OAuth; whether Drive's copy
  is current while Calibre is open (Calibre warns against libraries in synced
  folders, so the review should show the file's modified time); and whether
  the file fits a function's memory and time limits.
- **L-5 Editors, illustrators and translators** (2026-10-27, D-90). Calibre
  has `#editor`, `#illustrator` and `#translator`, set on few books today.
  The open question is the schema: a contributor-role table beside
  `books.author_id`, and whether a role shows anywhere but the book sheet.
- **L-6 Ratings kept outside the Ledger** (2026-11-01 intake; owner: *a
  future nice-to-have would be some integration with GitHub to keep star
  rankings of my read books available*). The open questions, in order: where
  they go, either a file in a GitHub repository (a README or a JSON of each
  year's top ten, written by the app or by a scheduled job) or a reading
  service the Ledger already talks to (Hardcover keeps a star rating per
  book); how a rank becomes stars, when the Ledger has a ranking and no star
  scale (D-3); and whether a public copy breaks the cut list's *no public
  pages*, since the repository is public. **2026-11-24 intake** (owner: *star
  ratings, maybe Goodreads integration (star ratings integrated into
  Calibre)*): Calibre has a rating of its own, 0–5 stars, which 4.4's sync
  could read and write as it does `#read`; `book_status.rating` exists and
  nothing draws it. Goodreads closed its public API to new keys in December
  2020, so Goodreads can only be a CSV import or export (6.6).
- **L-7 Rank games** (2026-11-01 intake; owner: *ranking system maybe down
  the line*). Once Phase 10 is in use, a game could be ranked within its year
  as 3.4b ranks books, with the same *This or that* sorter. The open
  question is what's ranked: finished through games only, or rotation games
  too, which have no finish year.
- **L-8 Plan comics runs by year or quarter** (2026-11-02 intake; owner:
  *just books; could do comics at a future date*). 2.10b plans books only.
  The open question is the shape: data model 2.16 says the comics queue never
  gets years, quarters or capacity, so a run plan would be a table of its
  own with a capacity in issues or pages, and it would amend 2.16 and D-37.
- **L-9 Open it where you read or watch it** (second 2026-11-02 intake;
  owner: *like comics can open Marvel Unlimited, watch can open streaming,
  and books can open my ereader if it's installed*). Comics is L-1. For each
  of the others, a link on the item's sheet, next to where L-1 puts the
  comics one (3.5, 8.4; STYLE_GUIDE §12).
  - **Books, Moon+ Reader with Calibre Companion** (owner, 2026-11-02:
    Calibre Companion puts the library's books on the phone, and Moon+
    Reader reads them). A web page can't ask which apps are installed or
    open a file by its path on the phone. Android's `intent:` links can name
    an app and fall back to a web page when it's missing, so *if it's
    installed* works there. The likely tiers, each an open question to test
    on the phone:
    - **Open Moon+ Reader** itself, by its package name, with no book. Most
      likely to work.
    - **Open this book in it.** It needs a file Moon+ can be handed. The
      copy Calibre Companion put on the phone has a local path a web page
      can't reach; a URL to the file (the library on Google Drive, as in
      L-4, or a Calibre content server) might work if Moon+ accepts one.
      Whether Calibre Companion has a link of its own to a book is unknown.
    - **Read progress back.** Moon+ Reader Pro can sync reading positions
      to a cloud folder. If that file carries a book's percentage, the
      Ledger could read it into the Now slot's page count. Check what the
      file holds, and how a book is matched to it (`books.calibre_id`, or
      title and author).
- **L-10 A reader in the app** (second 2026-11-02 intake; owner: *a far far
  future item is to build my own into the app, if that's not too hard*).
  Read a book's EPUB in the Ledger itself, so the page you're on is the
  progress the dashboard shows, with nothing to log. Far future, after L-9.
  - **How hard.** Drawing an EPUB is a solved problem: open-source web
    readers (foliate-js, epub.js, Readium's web toolkit) paginate, theme and
    remember a position. A plain reader (open, page, font size, light and
    dark, resume) is about the size of an M task. The hard parts are around
    it:
    - **The files.** The app has no copy of the books. They would need
      storage the app can serve privately: an upload, or a sync from the
      Calibre library (4.4, L-4), plus the space for it. DRM-locked books
      can't be read at all.
    - **Offline.** Reading on a plane needs the book cached on the phone,
      which needs 6.4's service worker first.
    - **Progress.** A position inside an EPUB isn't a page number. Mapping
      it to `p. 212 of 468`, or to a percentage of the word count, is a
      decision for the data model.
    - **Parity with Moon+ Reader.** Highlights, notes, dictionary, TTS and
      tuned typography are each a project. Without them, the in-app reader
      is for convenience, not a replacement.
  - The open questions: storage and its cost; whether progress is stored as
    a position, a percentage or pages; and whether the reader is worth
    building before L-9 shows how far Moon+ Reader's own sync can go.
  - **Watch, the streaming service.** 8.9 stores where a title streams, but
    TMDB's provider list carries no link into a service's app, only one to
    TMDB's own page for the title. The open question is whether a
    per-service link exists (JustWatch's links aren't in the free data), or
    only the service's search for the title.
- **L-11 Paste a list with more columns** (2026-11-05 intake; owner: *can take
  more data, series etc; do I need this? how often will I paste a list*).
  Probably not. *Paste a list* takes title and author (1.4e). The wishlist is
  settled in extract (D-111), and after cutover books arrive from Calibre (4.4)
  or Add's search, so pasting becomes rare, and Calibre's series replaces a
  pasted one as soon as the book is there (D-90). The open question is whether
  you find yourself pasting series by hand after cutover.
- **L-12 Two dashboard axe findings outside the specs' rule list**
  (2026-11-12, TASK-065's ui-verifier, a full-ruleset run). On the books
  dashboard, `scrollable-region-focusable` on the *Up next* shelf (a full
  shelf scrolls but cannot take focus) and `label-content-name-mismatch` on the
  *Finished it* header button at 1024px and 1280px (its visible text is not
  in its name). Neither involves the plan rail. The open question is whether
  to add both rules to the dashboard spec's list and fix them there, or to
  give the shelf another keyboard route.
- **L-13 Automatic shelves** (2026-11-24 intake; owner: *why are there no
  automatic shelves?*, and 2026-11-25: *put it in later, we can brainstorm
  then*). Shelves are hand-made (5.1). A universe already has its page and
  list (5.11, 5.11b), so they wouldn't be per universe. To brainstorm: which
  rules (owned and unread, added lately, a genre and a length, a Calibre tag);
  whether a rule shelf is a saved Library filter or a shelf with a rule; and
  whether it can be followed (2.2c).
- **L-14 Recommendations from your reading history** (2026-12-08, at
  TASK-219's plan gate; owner: *a future (far future) task to revisit this and
  use reading history, mood, etc. to recommend the books, like a Netflix
  suggested list*). 5.38c ranks *Recommended* by when you last touched each
  source (D-220). To brainstorm: what history says (the authors and genres you
  rank high, D-101; what you finish fast; your DNFs), whether mood is a tag
  you set, how a row still says why (D-104 chose explainable rules over
  AI-written suggestions), and whether Phase 7's proposals plumbing helps.

---
