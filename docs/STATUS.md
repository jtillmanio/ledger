# Status

**Last regenerated:** 2026-12-02

This is a rollup of `docs/05-roadmap.md`, not a second source of truth. Every
count here comes from counting ☑ vs ☐ entries in that file, and the milestones
are `docs/06-tasklist.md`'s. If this page and the roadmap disagree, the roadmap
wins (D-1): recount and fix this page, don't argue from it.

## Where we are

**129 of 236 roadmap entries done (55%).** **The books cutover is done**
(1.26, TASK-061, 2026-12-02): **the app is the record for books.**
Production had its last full load, `LEDGER_LIVE` is `true` (the repo
variable and `.env.live`), so `npm run rebuild` and the full `load` refuse
against it and Release migrates it, and `Books.xlsx` is archived read-only
with the app's URL at the top. **`Comics.xlsx` is still the record for
comics** until 1.28, the comics cutover: 1.29's comics-only load
(`npm run load:comics`) keeps production's comics in step with it, and the
owner ran it against production on the switch day, leaving every books
table's row count as it was. The Calibre sync (4.4) points at production,
and the switch made its run with the reads held. Once `CALIBRE_SYNC_READS`
is `true` (*In the app, after the load*, step 1), it carries read dates both
ways: from here, Calibre's changes reach the app only through it.

**The month of running both** (D-18, START-HERE Step 14 *The month after*)
follows the switch and is not an entry's box. The owner is rebuilding in the
app what the final load starts empty (START-HERE Step 14 *In the app, after
the load*: the plan, shelves, owned copies, the listen queue, Parked and DNF,
follows), and entering this year's reads by hand, so the year's books on
`/books/status` match the frozen sheet once that is done.

**The cutover was split, books first (D-128, D-129).** Since 2026-11-10
nearly all the books work came before 1.26 (D-139, D-172), and it is built.
The comics cutover (1.28) waits for 3.1 → 3.2 → 3.3 and 5.6 → 5.10, none of
which has a task file yet.

### By milestone

M1–M9 are the MVP, the books cutover; they are START-HERE's sittings under
the same numbers. The milestone numbers are no longer the build order: the
tasklist's *Build order* is (D-129, D-139).

| Milestone | Done / total | Status |
|---|---|---|
| M1 Foundation: tests, CI and the schema | 7 / 7 | Done |
| M2 Read state per run, and a measured app | 5 / 5 | Done |
| M3 Pleasant to use | 3 / 3 | Done |
| M4 Adding a run beats the sheet | 3 / 3 | Done |
| M5 Books end to end | 6 / 6 | Done |
| M6 The real navigation | 8 / 8 | Done |
| M7 Phase 1 complete | 5 / 5 | Done |
| M8 Books load clean | 9 / 9 | Done |
| M9 Captured from cutover on | 23 / 25 | The books cutover (1.26) done 2026-12-02. Open: 1.26b, the owner items that waited for the switch; 0.16, Phase 0's, not a gate |
| M10 Capacity: is the year overcommitted? | 16 / 17 | 2.1b, no task file |
| M11 Editing the plan | 6 / 6 | Done |
| M12 The comics dashboard and the telescope | 1 / 7 | Not started† |
| M13 Editing the catalog | 0 / 7 | Not started; ends in 1.28, the comics cutover |
| M14 The run detail and the detail sheets | 5 / 10 | 3.5c, 3.5d, 3.6 → 3.6b → 3.6c |
| M15 Adding at scale | 0 / 3 | Not started |
| M16 Enrichment and covers | 10 / 12 | 4.1, 4.2b; no task files |
| M17 Book surfaces | 17 / 27 | 1.9b (TASK-167, Draft); 5.7c, 5.19, 5.20; 5.21–5.26 (the switch walk, 2026-12-01); no other task files |
| M18 Comic surfaces | 0 / 7 | Not started; 5.6 → 5.10 are pulled ahead of 1.28 |
| M19 Find and look back | 0 / 6 | Not started |
| M20 Devices and input | 0 / 6 | Not started |
| M21 Hardening and the last pass | 6 / 24 | 6.27 (TASK-166, Ready, its last part); 6.30 (built in PR #384, not ticked: its Check's hard load of a screen under no medium is the owner's question); 6.36 (the switch walk); the rest not started |
| M22 AI-assisted curation | 0 / 8 | Not started |
| M23–M24 Watchlist | 0 / 10 | Not started |
| M25 Music | 0 / 8 | Not started |
| M26 Games | 0 / 7 | Not started |

† M12's one done row is 6.2b, a scope note the roadmap ticks (its work was
absorbed into 2.4 and 2.6).

### By phase

| Phase | Done / total | Status |
|---|---|---|
| 0 — Foundation | 21 / 22 | Open: 0.16, not a gate |
| 1 — Daily use | 47 / 50 | 1.26 (books cutover) done 2026-12-02. Open: 1.26b; 1.9b; 1.28 (comics cutover) later |
| 2 — The pace engine | 23 / 30 | Open: 2.1b; the comics dashboard and telescope (2.4, 2.5, 2.5b, 2.6, 2.9, 2.12) |
| 3 — Editing | 5 / 19 | 3.4, 3.4b, 3.4c, 3.5, 3.5b done; 3.1–3.3 before 1.28 |
| 4 — Enrichment | 10 / 12 | Open: 4.1, 4.2b |
| 5 — Remaining surfaces | 16 / 32 | Open for books: 5.7c, 5.19–5.26; for comics: 5.2, 5.4, 5.6, 5.8, 5.10, 5.13, 5.16 (5.6 and 5.10 before 1.28) |
| 6 — Polish | 7 / 38 | Open: 6.27's last part (TASK-166); 6.30 (built, not ticked); 6.24b, 6.24c, 6.29, 6.31–6.36; the rest not started |
| 7 — AI-assisted curation | 0 / 8 | Not started |
| 8 — Watchlist (film/TV) | 0 / 10 | Not started |
| 9 — Music | 0 / 8 | Not started |
| 10 — Games | 0 / 7 | Not started |

The roadmap's *Later* section (L-1…L-13) holds ideas with no **Check:** and
is not counted.

## What's next

**The month after the books cutover** (START-HERE Step 14 *The month
after*): the owner finishes *In the app, after the load* and the minimum
test of the books screens in production, and does 1.26b's four owner items.
A merge reaches the live app only through Release, which now migrates the
live database (`LEDGER_LIVE` is `true`).

**Ready:** 6.27's last part (TASK-166). **Draft:** 1.9b (TASK-167).

**From the switch walk (2026-12-01), no task files yet:** 5.21–5.26 and
6.36 (`docs/06-tasklist.md` M17 and M21), the books fixes the owner found
walking production.

**Books first (D-129):** 2.1b, 3.5c, the walk's entries above, 5.7c, 5.19,
5.20, 4.1, 4.2b and Phase 6. **Then comics:** M12, M13 with 5.6 → 5.10
pulled ahead and 1.28 at its end, then 3.6 → 3.6b → 3.6c (M14) and M15.

Questions left for plan gates:

- **2.1b**: `sessions` (a new table), when it is converted.
- **6.30**: whether a hard load of a screen under no medium (`/inbox`
  opened fresh after a session in books) draws the last medium from its
  cookie. PR #384 draws it after a visit in the same page load only, since
  the cookie arrives after paint and moved the layout (CLS).

START-HERE Step 14 is the books cutover, and Step 14b the comics cutover.

**Every preview can measure itself** (0.10), while the repo variable
`LIGHTHOUSE_MODE` is `on` (D-158). It is unset today, so only a hand run
(`gh workflow run lighthouse.yml --ref <branch>`, the owner's call)
measures. When on, an automatic run waits 300 seconds and measures only if its
commit is still the PR's head and the month's automatic runs are under the cap
(0.14b, D-170). A load blocks the RSC prefetches and measures each route once
(0.14, D-160). It fails only on what holds still: a route handler requested
during a load, bytes or requests over `scripts/perf/budget.json`, CLS of 0.1 or
more, accessibility under 100. `docs/02-architecture.md` § Performance budget
holds the budget; 0.13 (TASK-133) made it a gate on growth over main.

**The browser suite** runs whole only in CI (D-141): every width, light and
dark, in ten balanced shards (D-143, D-167), with a per-shard ceiling and a
growth limit (D-161). Since 0.15 (TASK-134–136) a PR runs only the areas its
paths can break, plus a critical set (D-173).

**The feel pass is adopted (D-40, palette 1c After hours)** and its tokens
shipped with 1.8a: `globals.css` carries the measured palette, the
self-hosted fonts (IBM Plex Sans, Plex Mono, Newsreader) and D-71's control
outlines, and `test:tokens` checks them. It beats `mockups.html` on layout and
copy where it draws. 6.23 (TASK-126) took the screens drawn since back to the
design tool and drew watch, music and games for the first time; 6.24 and 6.25
bring the built screens and the navigation in line with it (D-177, D-178).

## What's actually built

- `etl/extract.py`, `etl/enrich_comics.py`, `etl/enrich_books.py`
  (Hardcover), `etl/calibre.py`, `etl/calibre_sync.py` (the two-way sync,
  4.4), `etl/volumes.py`, `etl/fandom_titles.py`, `etl/check_sidecars.py`,
  `etl/check_role_outliers.py`, `etl/rebuild.ps1`/`.sh`, `etl/load.ps1`/`.sh`,
  the comics-only `etl/load-comics.ps1`/`.sh` (1.29), and `etl/views.sql`
- `src/db/schema.ts` (46 tables, migrations through `0036_calibre_sync_reads`),
  `src/db/queries.ts`, `src/db/writes.ts`, `src/db/calibre-sync.ts`,
  `src/db/backfill.ts`
- Pages: `/comics`, `/comics/runs`, `/comics/status`, `/comics/[runId]`,
  `/comics/[runId]/add`, `/comics/[runId]/issue/[issueId]` (and the issue
  sheet over the run); `/books`, `/books/list`, `/books/status`,
  `/books/add`, `/books/plan`, `/books/top`, `/books/releases`,
  `/books/shelves`, `/books/shelves/[id]`, `/books/series`,
  `/books/series/[id]`, `/books/authors/[id]`, `/books/universes`,
  `/books/universes/[id]`;
  `/book/[id]` (and the book sheet over any list); `/progress`, `/parked`,
  `/inbox`, `/settings`, `/settings/calibre`, `/watch` (the shell and an empty
  slate), `/login`; `/` is a route handler that redirects to the last medium
  touched
- Route handlers: `/api/progress/{issue,range,book}` and
  `/api/progress/book/{note,rank,read}`, `/api/runs/[runId]/issues`,
  `/api/metron/search`, `/api/books`, `/api/books/{bulk,search,owned,backfill}`,
  `/api/plan`, `/api/plan/{rebalance,search,suggestions}`, `/api/queue`,
  `/api/listen-queue`, `/api/parked/review`, `/api/shelves`,
  `/api/shelves/[id]`, `/api/follows`, `/api/releases`,
  `/api/calibre/{sync,decide}`, `/api/settings`,
  `/api/inbox`, `/api/export`, `/api/login`, `/api/health`
- `.github/workflows/`: CI, nightly backup to Cloudflare R2 (D-66), Release,
  Lighthouse on previews (D-158, D-170), Neon preview-branch cleanup, the
  preview link, and the `@claude` and PR-review runs
- Claude Code starter kit 2.9.0, customized: `.claude/kit.json`, the skills,
  the test-runner, test-auditor, spec-reviewer, ui-verifier and
  `schema-reviewer` agents, and the protected-path and post-edit hooks

## Open (non-blocking) decisions

Settled 2026-09-20 (`docs/review/decisions.md` D-3). Every default below is
already accepted and in effect, and nothing here blocks work. Revisit one
only if you want to reconsider it:

- Rating scale — default: top-10 ranking only, no star scale
- Collapse finished eras on runs over 100 issues — default: yes, with a count
- Top-books list cap — default: capped at 10
- Franchise ordering — default: release order

Asked at a plan gate when the task arrives (data model § 4.1): the schema
additions 2.1b (`sessions`), 4.1, 5.6 (`edition_issues`), 7.8 and 8.1
propose; where 8.3's saved views keep their hand-added and removed titles;
5.13's series key; 9.0's media bar with a fourth medium.

## Where the detail lives

| Question | Document |
|---|---|
| What exactly does task N.N require to pass? | `docs/05-roadmap.md` (print one entry with `scripts/task.ps1 <id>`) |
| Which tasks make up a milestone, and in what order? | `docs/06-tasklist.md` |
| What does cutover wait for? | `docs/cutover-parity.md` |
| Why does the schema look like this? | `docs/03-data-model.md` |
| How is the system built and run? | `docs/02-architecture.md` |
| What's in scope / out of scope? | `docs/01-product.md` |
| Full project narrative, decisions, migration findings | `docs/HANDOFF.md` |
| Layout and copy for every screen | `design/mockups.html` |
| Tokens, type, telescope and plan-rail geometry, component states, the UX floor | `docs/04-design.md` → `design/STYLE_GUIDE.md`, `design/tokens.css` |
| Human runbook — setup, migration, deploy steps | `docs/START-HERE.md` |
