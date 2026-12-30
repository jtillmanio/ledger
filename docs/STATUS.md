# Status

**Last regenerated:** 2026-12-30

This is a rollup of `docs/05-roadmap.md`, not a second source of truth. Every
count here comes from counting ☑ vs ☐ entries in that file, and the milestones
are `docs/06-tasklist.md`'s. If this page and the roadmap disagree, the roadmap
wins (D-1): recount and fix this page, don't argue from it.

## Where we are

**240 of 386 roadmap entries done (62%).** **The books cutover is done**
(1.26, TASK-061, 2026-12-02): **the app is the record for books.**
`LEDGER_LIVE` is `true` (the repo variable and `.env.live`), so
`npm run rebuild` and the full `load` refuse against production and Release
migrates it, and `Books.xlsx` is archived read-only. The Calibre sync (4.4)
points at production, and Calibre's changes reach the app only through it.
**`Comics.xlsx` is still the record for comics** until 1.28, the comics
cutover: 1.29's comics-only load (`npm run load:comics`) keeps production's
comics in step with it.

**The month of running both** (D-18, START-HERE Step 14 *The month after*)
began with the switch on 2026-12-02 and is not an entry's box.

**The cutover was split, books first (D-128, D-129).** The comics cutover
(1.28) waits for 3.1 → 3.2 → 3.3 and 5.6 → 5.10, none of which has a task file
yet.

**Watch is mostly built, and music has started** (Phases 8 and 9, pulled
forward). Films and shows can be searched, added, marked, shelved and followed
by franchise; music can search MusicBrainz, follow artists and add them.

### By milestone

M1–M9 are the MVP, the books cutover; they are START-HERE's sittings under
the same numbers. The milestone numbers are no longer the build order: the
tasklist's *Build order* is (D-129, D-139), and the tasks that are ready are
built in lanes (*What's next*).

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
| M9 Captured from cutover on | 28 / 32 | The books cutover (1.26) done 2026-12-02. Open, none a gate: 1.26b, the owner items that waited for the switch; 0.16, 0.18, 0.22 |
| M10 Capacity: is the year overcommitted? | 16 / 17 | 2.1b, no task file |
| M11 Editing the plan | 6 / 6 | Done |
| M12 The comics dashboard and the telescope | 1 / 7 | Not started† |
| M13 Editing the catalog | 0 / 8 | Not started; 1.28, the comics cutover, then 1.28b, which removes the comics load |
| M14 The run detail and the detail sheets | 5 / 10 | 3.5c, 3.5d, 3.6 → 3.6b → 3.6c |
| M15 Adding at scale | 0 / 3 | Not started |
| M16 Enrichment and covers | 11 / 17 | 4.8, 4.9, 4.10 ready; 4.1, 4.2b, 4.7, no task files |
| M17 Book surfaces | 69 / 80 | 5.7d, 5.20, 5.31, 5.35b, 5.52, 5.54b, 5.57b, 5.57c, 5.65–5.67, all ready |
| M18 Comic surfaces | 0 / 8 | 5.69 ready; the rest not started, 5.6 → 5.10 pulled ahead of 1.28 |
| M19 Find and look back | 0 / 6 | Not started |
| M20 Devices and input | 0 / 6 | Not started |
| M21 Hardening and the last pass | 45 / 99 | 6.80, the split of `queries.ts`, under way; most of the rest ready |
| M22 AI-assisted curation | 0 / 8 | Not started |
| M23 Watchlist: search, seasons, franchises | 5 / 6 | 8.4b, no task file |
| M24 Watch, every day | 5 / 9 | 8.6b, 8.12, 8.13 ready; 8.11, no task file |
| M25 Music | 3 / 10 | 9.0–9.2 done; 9.3 under way, then 9.4–9.9, all ready |
| M26 Games | 0 / 7 | Not started |

† M12's one done row is 6.2b, a scope note the roadmap ticks (its work was
absorbed into 2.4 and 2.6).

The milestones add up to 385: 6.28 is in the roadmap but in no milestone.

### By phase

| Phase | Done / total | Status |
|---|---|---|
| 0 — Foundation | 27 / 30 | Open: 0.16, 0.18, 0.22, not gates |
| 1 — Daily use | 48 / 51 | 1.26 (books cutover) done 2026-12-02. Open: 1.26b; 1.28 (comics cutover) and 1.28b later |
| 2 — The pace engine | 23 / 30 | Open: 2.1b; the comics dashboard and telescope (2.4, 2.5, 2.5b, 2.6, 2.9, 2.12) |
| 3 — Editing | 5 / 19 | 3.4, 3.4b, 3.4c, 3.5, 3.5b done; 3.1–3.3 before 1.28 |
| 4 — Enrichment | 11 / 17 | Open: 4.1, 4.2b, 4.7–4.10 |
| 5 — Remaining surfaces | 67 / 86 | Open for books: 5.7d, 5.20, 5.31, 5.35b, 5.52, 5.54b, 5.57b, 5.57c, 5.65–5.67; for comics: 5.2, 5.4, 5.6, 5.8, 5.10, 5.13, 5.16, 5.69 (5.6 and 5.10 before 1.28) |
| 6 — Polish | 46 / 113 | 6.80 under way; the rest as M19–M21 |
| 7 — AI-assisted curation | 0 / 8 | Not started |
| 8 — Watchlist (film/TV) | 10 / 15 | Open: 8.4b, 8.6b, 8.11–8.13 |
| 9 — Music | 3 / 10 | Open: 9.3 (under way) to 9.9 |
| 10 — Games | 0 / 7 | Not started |

The roadmap's *Later* section holds ideas with no **Check:** and is not
counted.

## What's next

**The tasks that are ready are built in lanes** (`docs/AUTO-MERGE.md`, D-287):
a script on the owner's PC plans, builds and checks one task after another, and
GitHub merges a PR when the merge gate allows it. A merge reaches the live app
only through Release, which migrates the live database.

**Under way:** the `split` lane, which takes `queries.ts` apart (6.80, two of
its five tasks merged). It comes before every lane that changes `src/db/`.
**After it:** `shell` and `send`, then `books`, `calibre`, `comics` and
`watch`, with `music` beside them (`docs/AUTO-MERGE.md` § The lanes).
106 tasks are Ready.

**No task files yet:** 2.1b and 3.5c for books; for comics M12, M13 with
5.6 → 5.10 pulled ahead and 1.28 near its end, then 3.6 → 3.6b → 3.6c (M14)
and M15.

**Upkeep** (`docs/UPKEEP.md`, D-289) keeps code, CI and docs healthy: a weekly
check, Dependabot's small updates, and cleanup and docs jobs between a lane's
tasks.

Questions left for plan gates:

- **2.1b**: `sessions` (a new table), when it is converted.

START-HERE Step 14 is the books cutover, and Step 14b the comics cutover.

**Every preview can measure itself** (0.10), while the repo variable
`LIGHTHOUSE_MODE` is `on` (D-158). It is unset today, so only a hand run
(`gh workflow run lighthouse.yml --ref <branch>`, the owner's call)
measures. `docs/02-architecture.md` § Performance budget holds what a run
checks and the budget; 0.13 (TASK-133) made it a gate on growth over main.

**The browser suite** runs whole only in CI (D-141): every width, light and
dark, in ten balanced shards (D-143, D-167), with a growth limit
on each PR (D-161) and a nightly watch on the whole suite's time (D-277). Since 0.15 (TASK-134–136) a PR runs only the areas its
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
  4.4), `etl/fandom_titles.py`, `etl/check_sidecars.py`,
  `etl/check_role_outliers.py`, `etl/rebuild.ps1`/`.sh`, `etl/load.ps1`/`.sh`,
  the comics-only `etl/load-comics.ps1`/`.sh` (1.29), and `etl/views.sql`
- `src/db/schema.ts` (73 tables, migrations through `0061_release_source`),
  the reads in `src/db/*-queries.ts` (and what 6.80 hasn't moved yet in
  `src/db/queries.ts`), the writes in `src/db/*-writes.ts`,
  `src/db/calibre-sync.ts`, `src/db/backfill.ts`
- Pages, comics: `/comics`, `/comics/runs`, `/comics/status`,
  `/comics/[runId]`, `/comics/[runId]/add`, `/comics/[runId]/issue/[issueId]`
  (and the issue sheet over the run)
- Pages, books: `/books`, `/books/list`, `/books/status`, `/books/add`,
  `/books/plan`, `/books/top`, `/books/releases`, `/books/collection`,
  `/books/started`, `/books/shelves`, `/books/shelves/[id]`, `/books/series`,
  `/books/series/[id]`, `/books/authors/[id]`, `/books/universes`,
  `/books/universes/[id]`; `/book/[id]` (and the book sheet over any list)
- Pages, watch: `/watch`, `/watch/list`, `/watch/status`, `/watch/add`,
  `/watch/shelves`, `/watch/shelves/[id]`, `/watch/franchises`,
  `/watch/franchise/[id]`, `/watch/person/[id]`, `/watch/title/[id]` and
  `/watch/title/[id]/season/[n]` (and their sheets); `/watch/[id]` and
  `/watch/[id]/season/[n]` redirect to them
- Pages, music: `/music` (the search, until 9.6 makes it the dashboard),
  `/music/add`
- Pages, shared: `/progress`, `/parked`, `/inbox`, `/settings`,
  `/settings/calibre`, `/login`; `/` is a route handler that redirects to the
  last medium touched, or to the one *Start on* names
- Route handlers, comics and books: `/api/progress/{issue,range,book}` and
  `/api/progress/book/{note,position,rank,read}`,
  `/api/runs/[runId]/issues`, `/api/metron/search`, `/api/queue`, `/api/books`,
  `/api/books/{backfill,bulk,match,name,name/keep,owned,search,search/list,started}`,
  `/api/plan`, `/api/plan/{close,decked,draft,filters,look-back,planned,rebalance,recipe,search,series,suggestions,surprise}`,
  `/api/listen-queue`, `/api/shelves`, `/api/shelves/[id]`, `/api/follows`,
  `/api/releases`, `/api/releases/check`, `/api/calibre/{sync,decide}`
- Route handlers, watch and music:
  `/api/watch/{people,person/[id],providers,search,seasons,status,titles}`,
  `/api/watch/{franchises,shelves,views}` and each one's `/[id]`,
  `/api/music/{artists,not-for-me,search,status,tracks}`
- Route handlers, shared: `/api/parked/{review,watch}`, `/api/settings`,
  `/api/inbox`, `/api/export`, `/api/login`, `/api/health`
- `.github/workflows/`: CI, nightly backup to Cloudflare R2 (D-66), Release,
  Lighthouse on previews (D-158, D-170), Neon preview-branch cleanup, the
  preview link, the `@claude` and PR-review runs, the merge gate and the
  lanes' issues (D-287), and the weekly upkeep check (D-289)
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
additions 2.1b (`sessions`), 4.1, 5.6 (`edition_issues`) and 7.8 propose;
5.13's series key.

## Where the detail lives

| Question | Document |
|---|---|
| What exactly does task N.N require to pass? | `docs/05-roadmap.md` (print one entry with `scripts/task.ps1 <id>`) |
| Which tasks make up a milestone, and in what order? | `docs/06-tasklist.md` |
| Which tasks are ready, and in which lane? | `docs/tasks/`, `docs/AUTO-MERGE.md` § The lanes |
| What does cutover wait for? | `docs/cutover-parity.md` |
| Why does the schema look like this? | `docs/03-data-model.md` |
| How is the system built and run? | `docs/02-architecture.md` |
| What's in scope / out of scope? | `docs/01-product.md` |
| Full project narrative, decisions, migration findings | `docs/HANDOFF.md` |
| Layout and copy for every screen | `design/mockups.html` |
| Tokens, type, telescope and plan-rail geometry, component states, the UX floor | `docs/04-design.md` → `design/STYLE_GUIDE.md`, `design/tokens.css` |
| Human runbook — setup, migration, deploy steps | `docs/START-HERE.md` |
