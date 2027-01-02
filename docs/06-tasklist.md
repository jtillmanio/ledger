# 06 — Task list: Ledger

_The build plan beneath [05-roadmap.md](05-roadmap.md), in the shape `/milestones`
writes: each milestone is a demoable increment, made of roadmap entries in the
order they are built. The roadmap stays the source of truth (D-1): its
checkboxes for status, its **Check:** lines for acceptance. This file says which
entries make up each milestone, in what order, and why._

_The kit runs in roadmap mode (`workflow.roadmap` in `.claude/kit.json`), so a
milestone is converted into task files by roadmap ID, one sitting at a time:
`/new-task 1.10 1.9`. `/new-task` writes each new task's ID into its row's `#`
cell here (`1.4e → TASK-037`, `.claude/project/new-task.md`). A row's **Done**
cell is ✅ once every task its `#` cell names is Done, or when its Notes say it
was done another way; `/implement-task` and `/sync-roadmap` fill it. The
roadmap's box is still the status (D-1), and `docs/STATUS.md` rolls them up by
milestone._

## Scope

| Milestones | Scope | Roadmap phases | Entries |
|---|---|---|---|
| M1–M9 | **MVP: the books cutover** (1.26, D-128). Every MVP feature in [01-product.md § Feature index](01-product.md#feature-index) | 0, 1 (but 1.28), and 2.11a, plus what 1.25 names for `Books.xlsx` and the owner pulled ahead | 69 |
| M10–M15 | **Next:** the pace engine, the comics dashboard, editing, and the comics cutover (1.28, in M13) | 2, 3, and 1.28 | 50 |
| M16–M26 | **Later:** enrichment, the remaining surfaces, polish, AI curation, watch, music and games | 4–10, and 6.2b in M12 | 94 |

- **M1–M9 are START-HERE's sittings under one numbering.** M1 and M2 are
  sittings 1–2 (Phase 0) with the Phase 0 work that came after them; M3–M9 are
  sittings 3–9, the same tasks in the same order. *Sitting 7* and *M7* name the
  same thing.
- **Cutover is two entries** (D-128). 1.26 (START-HERE Step 14), the last
  entry of M9, cuts the **books** over: the final full load, `LEDGER_LIVE`,
  `Books.xlsx` archived, then a month running both. Its gate is M1–M9 plus
  every open entry 1.25's parity audit names for `Books.xlsx`, wherever that
  entry's milestone is (D-95), and the entries the owner pulled ahead on
  2026-11-08: 1.14c, 1.17b, 1.29, 4.4 and 5.17, and on 2026-11-10 the rest
  of the books work but 2.1b, 3.5 and the read-only pages (D-139): 2.2j,
  2.2k, 2.7, 2.8, 2.10, 2.10b, 3.4b, 4.2, 4.5, 4.5b, 5.1, 5.5, 5.14 and
  5.15; and on 2026-11-23 (D-172): 0.13, 0.14c, 0.15, 4.4b, 4.6, 5.18, 6.19,
  6.21 and 6.23. 1.28, the last entry of M13,
  cuts the **comics** over, after 3.1–3.3 and 5.6 → 5.10; until then
  `Comics.xlsx` stays the comics record and 1.29's comics-only load refreshes
  production from it. Cutting over before M9 defeats the migration (HANDOFF
  §10).
- **Build order: books first** (D-129, D-139, D-172). M9 to 1.26, with what it pulls
  ahead, which is now nearly all the books work; then the books entries left
  after it, 2.1b and 3.5; then the comics: M12, M13 (ending in 1.28, with 5.6 → 5.10 pulled
  ahead from M18), the rest of M14 (3.6 → 3.6b → 3.6c) and M15; then Later in
  its order. Milestone numbers stay, since sittings and decisions cite them,
  so the numbers are no longer the build order. *Next and Later* below still
  holds.
- **Sizing.** The kit's guideline is 3–8 tasks a milestone and 3–6 milestones
  to an MVP. This MVP has nine because the sittings came first and decisions
  cite them; M9 has two because sitting 9 does.
- **Runs in parallel.** M8 needs only M1, so it can be built any time before
  the final load. M23–M24 (watch) need only Phase 0 and can be pulled forward
  as a change of pace; so can M26 (games), once its design (10.0) settles
  the navigation.
- **Next and Later milestones are a rough plan.** Each is reshaped when the
  milestone before it closes, and every schema proposal in them is asked at its
  task's plan gate (CLAUDE.md, *Stop and ask*).
- **Unscheduled:** L-1 to L-11 ([05-roadmap.md § Later](05-roadmap.md#later--noted-not-scheduled)), each behind an open question.

## Coverage

| Check | Result |
|---|---|
| MVP features in an MVP milestone | 33 MVP features: 21 in M1–M9 (F-01–F-20, F-58); 12 sit in later milestones with their MVP entries pulled ahead of 1.26: F-73 (D-132), and F-23, F-31, F-33, F-34, F-59, F-60, F-65, F-66, F-68, F-74 and F-75 (D-139) |
| Next and Later features scheduled | 19/19 Next, 34/34 Later |
| Roadmap entries in exactly one milestone | 219/219 (6.84 to 6.111 placed in M21 and 5.69 in M18 2026-12-28, from the screen audit, and not in this total; 6.83 placed in M21 2026-12-27, from TASK-374, and not in this total; 6.73 to 6.82 placed in M21 2026-12-26, from the architecture review, and not in this total; 6.69 to 6.72 placed in M21 and 1.28b in M13 2026-12-26, from the tech debt review's close-out, and not in this total; 6.63 to 6.68 placed in M21 2026-12-26, from the test audit, and not in this total; 6.51 to 6.62 placed in M21 2026-12-25, from the tech debt review, and not in this total; 6.48, 6.49 and 6.50 placed in M21 2026-12-25, from the tech debt review, and not in this total; 5.68 placed in M17 2026-12-24, from TASK-317, and not in this total; 6.46 placed in M21 2026-12-23, from TASK-308, and not in this total; 5.67 placed in M17 2026-12-23, from TASK-314, and not in this total; 5.57c placed in M17 2026-12-23, from TASK-324, and not in this total; 5.7d placed in M17 2026-12-23, from TASK-307, and not in this total; 5.65 and 5.66 placed in M17 2026-12-23, from TASK-306, and not in this total; 5.57b placed in M17 2026-12-23, from TASK-293, and not in this total; 5.55b placed in M17 and 6.45 in M21 2026-12-22, from TASK-287, and not in this total; 5.54b placed in M17 2026-12-21, from TASK-284, and not in this total; 6.43 and 6.44 placed in M21 2026-12-19, from TASK-280, and not in this total; 5.53–5.64 placed in M17 2026-12-18, from the owner's intake (D-249 to D-253), and not in this total; 5.52 placed in M17 2026-12-13, from TASK-262, and not in this total; 5.45b placed in M17 2026-12-12, from TASK-254, and not in this total; 5.47–5.51 placed in M17 2026-12-12, from the owner's intake (D-227), and not in this total; 4.7 placed in M16 2026-12-11, from TASK-251, and not in this total; 5.46 placed in M17 2026-12-11, from TASK-248, and not in this total; 5.41–5.45 placed in M17, 4.4d in M16 and 6.42 in M21 2026-12-10, from the owner's intake (D-224), and not in this total; 5.36–5.40 placed in M17 2026-12-07, from the owner's intake (D-218), and not in this total; 5.35b placed in M17 2026-12-07, from TASK-214, and 5.34b in M17 2026-12-06, from TASK-212, and not in this total; 5.33, 5.34 and 5.35 placed in M17 2026-12-04, from the owner's intake (D-210), and not in this total; 6.39 and 6.40 placed in M21 2026-12-04, from TASK-179, and not in this total; 6.41 placed in M21 2026-12-04, from TASK-181, and not in this total; 6.38 placed in M21 2026-12-04, from TASK-178, and not in this total, which is of 2026-12-01; 1.31's five placed 2026-12-01, from TASK-115: 1.26b in M9, 4.2b in M16, 1.9b in M17, 6.34 and 6.35 in M21; 5.7c added to M17 2026-11-29, from TASK-159; recounted 2026-11-25, when the 2026-11-24 intake's eleven entries were placed: 0.14f in M9, 2.0c in M10, 2.10c in M11, 4.3b and 4.4c in M16, 1.17c, 5.7b, 5.9c and 5.11b in M17, 6.26 and 6.27 in M21). 1.24 keeps its row, done another way, with no entry |
| Roadmap entries serving a feature | 219/219 (6.84 to 6.109 and 6.111 mapped to F-45, 6.110 to F-16 and 5.69 to F-66 2026-12-28, from the screen audit, and not in this total; 6.83 mapped to F-45 2026-12-27, from TASK-374, and not in this total; 6.73 to 6.82 mapped to F-45 2026-12-26, from the architecture review, and not in this total; 6.69 to 6.72 mapped to F-45 and 1.28b to F-02 2026-12-26, from the tech debt review's close-out, and not in this total; 6.63 to 6.68 mapped to F-45 2026-12-26, from the test audit, and not in this total; 6.51 to 6.62 mapped to F-45 2026-12-25, from the tech debt review, and not in this total; 6.48, 6.49 and 6.50 mapped to F-45 2026-12-25, from the tech debt review, and not in this total; 5.68 mapped to F-23 2026-12-24, from TASK-317, and not in this total; 6.46 mapped to F-01 2026-12-23, from TASK-308, and not in this total; 5.67 mapped to F-23 2026-12-23, from TASK-314, and not in this total; 5.57c mapped to F-37 2026-12-23, from TASK-324, and not in this total; 5.7d mapped to F-37 2026-12-23, from TASK-307, and not in this total; 5.65 and 5.66 mapped to F-65 2026-12-23, from TASK-306, and not in this total; 5.57b mapped to F-37 2026-12-23, from TASK-293, and not in this total; 5.55b mapped to F-15 and 6.45 to F-05 2026-12-22, from TASK-287, and not in this total; 5.54b mapped to F-73 2026-12-21, from TASK-284, and not in this total; 6.43 and 6.44 mapped to F-05 2026-12-19, from TASK-280, and not in this total; 5.53 and 5.54 mapped to F-73 (5.53 to F-58 too), 5.55 and 5.56 to F-15, 5.57 to F-37 and 5.58–5.64 to F-65 2026-12-18, from the owner's intake (D-249 to D-253), and not in this total; 5.52 mapped to F-68 2026-12-13, from TASK-262, and not in this total; 5.45b mapped to F-21 2026-12-12, from TASK-254, and not in this total; 5.47 mapped to F-69, 5.48 to F-70, 5.49 to F-34, 5.50 to F-68 and 5.51 to F-65 2026-12-12, from the owner's intake (D-227), and not in this total; 4.7 mapped to F-33 2026-12-11, from TASK-251, and not in this total; 5.46 mapped to F-68 2026-12-11, from TASK-248, and not in this total; 5.41, 5.43 and 5.44 mapped to F-69, 5.42 to F-68, 5.45 to F-21, 4.4d to F-33 and 6.42 to F-12 2026-12-10, from the owner's intake (D-224), and not in this total; 5.38b and 5.38c mapped to F-65 2026-12-08, from TASK-219's plan gate (D-220), and not in this total; 5.36 and 5.37 mapped to F-68, 5.38 to F-65, 5.39 to F-23 and 5.40 to F-70 2026-12-07, from the owner's intake (D-218), and not in this total; 5.35b mapped to F-23 2026-12-07, from TASK-214, and 5.34b to F-23 2026-12-06, from TASK-212, and not in this total; 5.33 mapped to F-18, and 5.34 and 5.35 to F-23, 2026-12-04, from the owner's intake (D-210), and not in this total; 6.39 mapped to F-44 and 6.40 to F-03 2026-12-04, from TASK-179, and not in this total; 6.41 mapped to F-45 2026-12-04, from TASK-181, and not in this total; 6.38 mapped to F-44 2026-12-04, from TASK-178, and not in this total, which is of 2026-12-01; 1.31's five mapped 2026-12-01, from TASK-115: 1.26b to F-02, 1.9b to F-12, 4.2b to F-33, 6.34 to F-45, 6.35 to F-44; 5.7c mapped to F-37 2026-11-29, from TASK-159; recounted 2026-11-25, when the 2026-11-24 intake's eleven entries were mapped to their features) |
| MVP screens built by a task | `spine`, `range`, `batch`, `bulk`, `addsearch`, `apistates`, `add`, `blist`, `capture`, `queue`, `status`, `moveplan` (levels only), and the shell around `home`, `bdash` and `watchlist` (1.8); the dashboards' contents are M10 and M12 |
| Tables | 45/45 built (`src/db/schema.ts`, migrations through `0035`; recounted 2026-11-24, after 6.19 dropped `open_library_cache`), each in *Entities → tasks* with what made it; every proposed table has its entry (below) |

### Features → milestones

| Feature | Priority | Roadmap entries | Milestones |
|---|---|---|---|
| F-01 Private sign-in | MVP (then Later) | 1.11, 6.46 | M7, M21 |
| F-02 Both workbooks migrated, rebuildable until cutover | MVP (then Next) | 0.3, 0.4, 0.5, 0.6, 0.7, 1.25, 1.29, 1.26, 1.28, 1.28b, 1.27, 1.31, 1.26b | M1, M9, M13 |
| F-03 Tested, released by hand, backed up | MVP | 0.1, 0.2, 0.11, 0.12, 0.15, 0.16, 0.17, 0.17b, 6.20, 6.40 | M1, M6, M2, M9, M21 |
| F-04 Fast on a phone | MVP | 0.9, 0.10, 1.8d, 1.30, 0.13, 0.14, 0.14b, 0.14c, 0.14d, 0.14e, 0.14f | M2, M6, M9 |
| F-05 One shell for three media | MVP (then Later) | 1.8a, 1.8c, 1.8, 1.8e, 1.8b, 6.25, 6.43, 6.44, 6.45, 6.47 | M6, M21 |
| F-06 Mark an issue read, in this run | MVP | 0.8a, 0.8b, 1.2 | M2, M3 |
| F-07 Mark a range, adopt prior reads | MVP | 1.1 | M3 |
| F-08 Resume where I stopped | MVP | 1.6 | M3 |
| F-09 Add issues by typing them | MVP | 1.3, 1.3c, 1.19 | M4, M9 |
| F-10 Add issues from a Metron search | MVP | 1.3b | M4 |
| F-11 An Up next queue for comics | MVP | 1.10 | M7 |
| F-12 In flight · Up next · Done | MVP (then Later) | 1.9, 2.2f, 8.8, 1.9b, 6.37, 6.42 | M7, M10, M17, M21, M24 |
| F-13 The volume map | MVP (then Next) | 1.12, 3.9 | M7, M13 |
| F-14 A prerequisite graph without cycles | MVP (then Next) | 2.11a, 3.3 | M7, M13 |
| F-15 Add books by search, paste or hand | MVP | 1.4, 1.4c, 1.4e, 1.22, 1.4f, 5.55, 5.55b, 5.56 | M5, M9, M17 |
| F-16 Quick-capture inbox | MVP (1.4b), then Later (6.110) | 1.4b, 6.110 | M5 (then M21) |
| F-17 A dated reading log | MVP | 1.5, 1.16, 1.17, 1.17b, 1.17c, 5.30 | M5, M9, M17 |
| F-18 To-read levels | MVP | 1.7, 1.4d, 1.21, 5.33 | M6, M5, M8, M17 |
| F-19 A clean, enriched book catalog | MVP | 1.13, 1.14, 1.18, 1.20, 1.14c, 1.14b, 1.18b, 1.18c, 6.19 | M8, M9, M21 |
| F-20 Follow series, authors and universes | MVP (then Later) | 1.15, 5.11, 5.12, 5.11b | M8, M17 |
| F-21 The pace engine | Next (then Later) | 2.0, 2.0b, 2.0c, 2.1, 2.1b, 6.12, 5.27, 5.45, 5.45b | M10, M17, M20 |
| F-22 Books dashboard and the plan rail | Next | 2.2, 2.2b, 2.2k, 5.29 | M10, M17 |
| F-23 Plan editing and rebalance | MVP (D-139) | 2.3, 2.7, 2.8, 2.10, 5.21, 5.22, 5.26, 5.34, 5.34b, 5.35, 5.35b, 5.39, 5.67, 5.68 | M11, M17 |
| F-24 Comics dashboard and the telescope | Next | 2.5, 2.5b, 2.4 | M12 |
| F-25 Unlock cost, leverage and the frontier | Next | 2.6, 6.2b | M12 |
| F-26 Run list by track and block | Next | 2.9 | M12 |
| F-27 Run and block completion | Next | 2.12 | M12 |
| F-28 Edit the catalog in place | Next | 3.1, 3.2, 3.7, 3.8 | M13 |
| F-29 Detail sheets | Next (then Later) | 3.5, 8.4, 3.5b, 3.5c, 3.5d | M14, M23 |
| F-30 Eras and spine v2 | Next | 3.6, 3.6b, 3.6c | M14 |
| F-31 Ratings, notes and DNF | MVP (3.4, 5.5; D-139), then Later (5.4) | 3.4, 5.4, 5.5 | M14, M18, M17 |
| F-32 Adding at scale | Next | 3.10, 3.11, 3.12 | M15 |
| F-33 Metadata backfill and covers | MVP (4.2, 4.4; D-133, D-139), then Later (4.1, 4.3) | 4.1, 4.2, 4.3, 4.3b, 4.4, 4.4b, 4.6, 4.6b, 4.2b, 4.4d, 4.7, 4.8, 4.9, 4.10 | M16 |
| F-34 Shelves with context | MVP (5.1, D-139), then Later (8.6) | 5.1, 8.6, 5.1b, 5.25, 5.49 | M17, M24 |
| F-35 Tracks page | Later | 5.2 | M18 |
| F-36 Editions: collected in | Later | 5.6, 5.10 | M18 |
| F-37 Coming out | Later | 5.7, 5.7b, 5.7c, 5.7d, 5.8, 5.28, 5.57, 5.57b, 5.57c | M17, M18 |
| F-38 Series pages | Later | 5.9, 5.9b, 5.9c, 5.13, 5.19, 5.20 | M17, M18 |
| F-39 Search and the verb palette | Later | 6.1 | M19 |
| F-40 Stats and the activity log | Later | 6.2, 6.17 | M19 |
| F-41 Offline and the keyboard | Later | 6.4, 6.5 | M20 |
| F-42 Prerequisite graph and events | Later | 6.3, 6.8 | M19 |
| F-43 Choosing from the master list | Later | 6.10 | M19 |
| F-44 Appearance | Later | 6.11, 6.14, 6.15, 6.9, 6.23, 6.24, 6.24b, 6.24c, 6.26, 6.27, 6.31, 6.32, 6.33, 6.35, 6.38, 6.39 | M20, M21 |
| F-45 Hardening | Later | 6.13, 6.16, 6.18, 6.22, 6.34, 6.41, 6.48, 6.49, 6.50, 6.51, 6.52, 6.53, 6.54, 6.55, 6.56, 6.57, 6.58, 6.59, 6.60, 6.61, 6.62, 6.63, 6.64, 6.65, 6.66, 6.67, 6.68, 6.69, 6.70, 6.71, 6.72, 6.73, 6.74, 6.75, 6.76, 6.77, 6.78, 6.79, 6.80, 6.81, 6.82, 6.83, 6.84, 6.85, 6.86, 6.87, 6.88, 6.89, 6.90, 6.91, 6.92, 6.93, 6.94, 6.95, 6.96, 6.97, 6.98, 6.99, 6.100, 6.101, 6.102, 6.103, 6.104, 6.105, 6.106, 6.107, 6.108, 6.109, 6.111 | M21 |
| F-46 Import from Goodreads or StoryGraph | Later | 6.6 | M21 |
| F-47 AI review and drafting | Later | 7.1, 7.2, 7.3, 7.4, 7.5 | M22 |
| F-48 Release digest email | Later | 7.6 | M22 |
| F-49 Catch me up | Later | 7.7 | M22 |
| F-50 Issue context | Later | 7.8 | M22 |
| F-51 Watchlist: search, add, seasons | Later | 8.1, 8.2, 8.3 | M23 |
| F-52 Franchises | Later | 8.5 | M23 |
| F-53 Watch dashboard | Later | 8.7 | M24 |
| F-54 New seasons, where to watch, people | Later | 8.9, 8.10, 8.13 | M24 |
| F-55 Artists and albums | Later | 9.0, 9.1, 9.2, 9.3, 9.8, 9.9 | M25 |
| F-56 Song ranking and favourite albums | Later | 9.4, 9.5 | M25 |
| F-57 Music dashboard and status | Later | 9.6 | M25 |
| F-58 Audiobooks | MVP | 1.23, 4.4c, 5.53 | M9, M16, M17 |
| F-59 A queue to listen next | MVP (D-139) | 5.14 | M17 |
| F-60 Rank a book as I finish it, and every year's top ten | MVP (D-139) | 3.4b, 3.4c, 6.36 | M14, M21 |
| F-61 New albums from the artists I follow on Spotify | Later | 9.7 | M25 |
| F-62 Games: search, a queue, by my platforms | Later | 10.0, 10.1, 10.2, 10.3 | M26 |
| F-63 Games coming out | Later | 10.4 | M26 |
| F-64 Games dashboard | Later | 10.5 | M26 |
| F-65 Plan a year or a quarter, with suggestions | MVP (D-139) | 2.10b, 2.10c, 5.23, 5.31, 5.38, 5.38b, 5.38c, 5.51, 5.58, 5.59, 5.59b, 5.60, 5.61, 5.62, 5.63, 5.64, 5.65, 5.66 | M11, M17 |
| F-66 Parked, and its review | MVP (5.15, D-139), then Later (5.16, 8.8, 9.3, 10.1) | 5.15, 5.16, 8.8, 9.3, 10.1, 5.18, 5.69 | M17, M18 (then M24–M26) |
| F-67 Game shelves | Later | 10.6 | M26 |
| F-68 Follow what I'm reading, and see what's next in it | MVP (D-139) | 2.2c, 2.2h, 2.2d, 2.10b, 5.36, 5.37, 5.42, 5.46, 5.50, 5.52 | M10, M11, M17 |
| F-69 In the middle of, and completed | Later | 5.12, 8.8, 9.6, 10.3, 5.41, 5.43, 5.44, 5.47 | M17 (then M24–M26) |
| F-70 The Library, sorted | Next | 2.2e, 5.24, 5.40, 5.48 | M10, M17 |
| F-71 Every screen from a phone | Next | 2.2i | M10 |
| F-72 Where the book sits | Next (then Later) | 2.2g, 6.21 | M10, M21 |
| F-73 What I own, and what I want: physical copies and audiobooks | MVP (D-132) | 5.17, 5.17b, 5.53, 5.54, 5.54b | M17, pulled ahead of 1.26 |
| F-74 On deck by genre | MVP (D-139) | 4.5b, 4.5 | M16 |
| F-75 The universe and series on every book row | MVP (D-139) | 2.2j, 2.2l | M10 |

### Entities → tasks

| Tables | Created by |
|---|---|
| `users`, `tracks`, `runs`, `run_tracks`, `prereqs`, `events`, `editions`, `edition_progress`, `issues`, `issue_progress`, `books`, `authors`, `book_series`, `book_status`, `reading_plan`, `releases`, `wishlist`, `external_lists`, `event_tracks` | v1, before the roadmap (migration `0000`); reshaped by 0.4, 0.7, 0.8a, 1.5 and 1.7; `event_tracks` renamed `event_runs` (`0001`); `wishlist` dropped by 1.27 (`0019`, D-111) |
| `blocks` | migration `0002` (ahead of 0.3) |
| `run_issues`, `creators`, `issue_credits` | 0.7 (`0003`) |
| `eras`, `reading_settings`, `shelves`, `shelf_books`, `volume_rules` | 0.3 (`0005`); `volume_rules` is loaded by 1.12, `eras` edited by 3.6, `reading_settings` by 2.0, shelves by 5.1, `shelves.deleted_at` by 5.49 (approved, D-227) |
| `metron_cache`, `open_library_cache` | 1.3b (`0008`), 1.4c (`0009`); `open_library_cache` dropped by 6.19 (`0035`) |
| `book_subseries` | 1.18b (`0016`) |
| `book_genres` | 1.18c (`0017`) |
| `hardcover_cache` | 1.14b (`0018`) |
| `plan_acceptance` | 2.7 (`0025`) |
| `calibre_syncs`, `calibre_decisions` | 4.4 (`0029`) |
| `inbox` | 1.4b (`0010`) |
| `read_events` | 1.5 (`0011`) |
| `run_queue` | 1.10 (`0014`) |
| `book_universes`, `series_follows`, `author_follows`, `universe_follows` | 1.15 (`0015`); the reread pass's day on `series_follows` and `universe_follows` by 5.50 (approved, D-227) |
| `sessions` | 2.1b (proposed) |
| `edition_issues` | 5.6 (proposed) |
| `proposals` | 7.1 (proposed) |
| `titles`, `seasons`, `franchises`, `franchise_titles`, `title_status`, `season_status`, `watch_events`, `people`, `title_credits` | 8.1 (proposed; the draft is data model §4.2) |
| `shelf_titles` | 8.6 (proposed) |
| `title_providers` | 8.9 (proposed) |
| `artists`, `albums`, `tracks` (music), `artist_follows`, `album_status`, `listen_events`, song rankings | 9.1, 9.4 (proposed) |
| Music's genre lists, an artist's approved genres, the MusicBrainz genre mapping | 9.8 (proposed) |
| An album's own type, chosen edition, per-artist order, source and edited fields; a song with no recording MBID | 9.9 (proposed) |
| `listen_queue` | 5.14 (`0032`) |
| `games`, `game_genres`, `platforms`, `game_releases`, `owned_platforms`, `game_status`, `play_events`, the IGDB cache; `game_queue` | 10.1; 10.2 (proposed) |
| `run_put_away` | 5.69 (proposed; 5.16 uses it too, D-286) |
| `shelf_games` | 10.6 (proposed) |
| `shelf_follows` | 2.2c (approved 2026-11-04; built: TASK-048, migration 0022) |
| `subseries_follows` | 2.2h (`0023`); the reread pass's day by 5.50 (approved, D-227) |
| `owned_copies` | 5.17 (`0028`; replaces the proposed `physical_copies`, D-132); replaced by 5.53's `book_copies` (`0057`) |
| `book_copies` (replaces `owned_copies`), `read_events.copy_id` | 5.53 (`0057`, D-249, D-255) |
| `book_source_names`, the marks for a name you typed | 5.56 (proposed, D-251) |
| `quarter_planned.books`, `words`, `carried` | 5.62 (`0058`, D-253, D-256) |
| A release date's source and last move; the quarter recipe | 5.57, 5.60 (proposed, D-252, D-253) |

Views are in `etl/views.sql` and listed in data model §3; each new one lands
with the task that first reads it.

---

# MVP: cutover

## M1: Foundation: tests, CI and the schema — MVP

**Goal:** Every later check has a runner and CI, and the schema holds what Phase 1 writes.  
**Demo at exit:** `npm run test:all` is green locally and in CI's `check`; `npm run rebuild` loads both workbooks with one issue per comic.  
**Features:** F-03, F-02  
**Depends on:** —  
**Order:** Sitting 1 (0.2 → 0.3 → 0.4 → 0.5), with 0.1 first because it blocks every other task, and 0.6 and 0.7 landed before the first load.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
| ✅ | 0.1 | Test harness | S | Done in M1, before task files | — |
| ✅ | 0.2 | CI | S | Done in M1, before task files | — |
| ✅ | 0.3 | Schema additions | M | Done in M1, before task files | — |
| ✅ | 0.4 | Soft-delete everywhere | S | Done in M1, before task files | — |
| ✅ | 0.5 | Volume-year normalization | S | Done in M1, before task files | — |
| ✅ | 0.6 | Derived run span, cover dates, reviewed whys | M | Done in M1, before task files | — |
| ✅ | 0.7 | One issue per comic, credits, story titles, label review | M | Done in M1, before task files | — |

## M2: Read state per run, and a measured app — MVP

**Goal:** Read state belongs to the placement, and every preview is measured.  
**Demo at exit:** An issue read in one run is unread in another and carries a grey *read in …* hint; each PR's preview gets one Lighthouse comment.  
**Features:** F-06, F-04, F-03  
**Depends on:** M1  
**Order:** Sitting 2 (0.8a → 0.8b), then 0.9 and 0.10, added when the owner found navigation slow (0.10 needs 0.9's routes and runner), and 0.12.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
| ✅ | 0.8a | Read state per run — schema, ETL and views | M | Done in M2, before task files | — |
| ✅ | 0.8b | Read state per run — the spine | S | Done in M2, before task files | 0.8a |
| ✅ | 0.9 | Page performance — measure, find the cause, fix it | M | Done in M2, before task files | — |
| ✅ | 0.10 | Lighthouse on every preview | M | Done in M2, before task files | 0.9 |
| ✅ | 0.12 → TASK-035 | A redeploy of a skipped preview builds | S |  | — |

## M3: Pleasant to use — MVP

**Goal:** The app becomes pleasant to use.  
**Demo at exit:** Mark a range on `hickman-krakoa`, undo it in one step, and resume the run from its next issue.  
**Features:** F-06, F-07, F-08  
**Depends on:** M2 (0.8a)  
**Order:** Sitting 3: 1.2 → 1.1 → 1.6. 1.1's check asserts undo, and 1.1 must not carry its own (R3-10).

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
| ✅ | 1.2 → TASK-001 | Undo | S |  | — |
| ✅ | 1.1 → TASK-002 | Range marking | M |  | 0.8a, 1.2 |
| ✅ | 1.6 → TASK-003 | Resume pointer | S |  | — |

## M4: Adding a run beats the sheet — MVP

**Goal:** Adding a run is faster than the sheet.  
**Demo at exit:** Paste a run's labels, or search Metron, and add them through one review table.  
**Features:** F-09, F-10  
**Depends on:** M2  
**Order:** Sitting 4: 1.3 → 1.3c → 1.3b. 1.3c's review table takes the parser's output; 1.3b's Metron results go through the same review and insert. The long one.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
| ✅ | 1.3 → TASK-004 | Bulk issue entry — parser and validation | M |  | — |
| ✅ | 1.3c → TASK-005 | Bulk issue entry — review table and insert | M |  | 1.3 |
| ✅ | 1.3b → TASK-006 | Add issues from a Metron search | M |  | — |

## M5: Books end to end — MVP

**Goal:** Books work end to end.  
**Demo at exit:** Add a book by search, paste or hand to a destination, finish it with a date, and jot a note in the inbox and resolve it.  
**Features:** F-15, F-16, F-18, F-17  
**Depends on:** M2  
**Order:** Sitting 5: 1.4 → 1.4c → 1.4b → 1.4d → 1.5 → 1.16. Resolving an inbox note (1.4b) routes into the add flows; 1.4d promotes the wishlist through 1.4's paste review, once, after the final load (D-39; since D-111, 1.27 settles it in extract instead, and removes the screen); 1.5 must land before real rereads overwrite history; 1.16 reinterprets the dates 1.5 adds, and lands before the final load.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
| ✅ | 1.4 → TASK-007 | Books bulk entry | M |  | — |
| ✅ | 1.4c → TASK-008 | Add a book by search or by hand, to a destination | M |  | — |
| ✅ | 1.4b → TASK-009 | Quick-capture inbox | S |  | — |
| ✅ | 1.4d → TASK-024 | Promote the wishlist into Someday | S |  | 1.4 |
| ✅ | 1.5 → TASK-010 | Dated reading log | M |  | — |
| ✅ | 1.16 → TASK-025 | Dates in `America/New_York` | M |  | 1.5 |

## M6: The real navigation — MVP

**Goal:** The real navigation.  
**Demo at exit:** The shell at 360, 768, 1024 and 1280px: the media bar, the tablet rail and the sidebar, every route reachable, `/` opening the last medium.  
**Features:** F-18, F-05, F-03, F-04  
**Depends on:** M5  
**Order:** Sitting 6: 1.7 → 1.8a → 0.11 → 1.8c → 1.8 → 1.8e → 1.8d → 1.8b. 1.8a's tokens come before the first UI task; 0.11's harness runs 1.8's computed-style check and 1.8d's axe run; 1.8c moves the routes the nav links to; 1.8e redraws the tablet frames 1.8 drew in outline and needs only 1.8; 1.8d's axe run covers the finished chrome; 1.8b was split out of 1.8 (R3-12).

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
| ✅ | 1.7 → TASK-011 | One period column on `reading_plan` | M |  | — |
| ✅ | 1.8a → TASK-012 | Design tokens and control states | M |  | — |
| ✅ | 0.11 → TASK-013 | Browser test harness — Playwright and axe | M |  | — |
| ✅ | 1.8c → TASK-026 | Dashboard routes and the `/` redirect | M |  | 0.11 |
| ✅ | 1.8 → TASK-014 | App shell | L |  | 1.8a |
| ✅ | 1.8e → TASK-028 | Tablet frames to the feel pass | S |  | 1.8 |
| ✅ | 1.8d → TASK-027 | Failed writes, skeletons and row markup | M |  | 1.8 |
| ✅ | 1.8b → TASK-015 | Thumb bar and contrast | S |  | 1.8, 1.8d |

## M7: Phase 1 complete — MVP

**Goal:** Phase 1 complete.  
**Demo at exit:** Queue runs and reorder them; the status screens for comics and books; extract lists the prerequisite cycles for your audit.  
**Features:** F-11, F-12, F-14, F-13, F-01  
**Depends on:** M6  
**Order:** Sitting 7: 1.10 → 1.9 → 2.11a → 1.12 → 1.11. 1.9's Up next tab reads the queue; 2.11a is numbered in Phase 2 but built here, before cutover (D-20), and so is 1.11 (D-36); 1.12 must land before Step 14's final load, the last time `load` runs.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
| ✅ | 1.10 → TASK-016 | Comics Up next queue | M |  | 0.8a |
| ✅ | 1.9 → TASK-017 | Status screens: In flight · Up next · Done | M |  | 0.8a, 1.8, 1.10 |
| ✅ | 2.11a → TASK-018 | Prerequisite cycle check | S |  | — |
| ✅ | 1.12 → TASK-019 | Load the volume map into `volume_rules` | S |  | — |
| ✅ | 1.11 → TASK-020 | Slow down failed sign-ins | S |  | — |

## M8: Books load clean — MVP

**Goal:** Books load clean.  
**Demo at exit:** Books load with covers, page counts and real word counts. Answer `book_review.csv` between 1.13 and 1.14, and 1.18's `calibre` near spellings in the same file (Calibre is the source of truth for the rest, D-87); Calibre's other books wait at *Unlisted*.  
**Features:** F-18, F-19, F-20  
**Depends on:** M1  
**Order:** Sitting 8: 1.13 → 1.14 → 1.15 → 1.21 → 1.18 → 1.18b → 1.18c → 1.14b → 1.20 (the 2026-10-08 book-ingest review; 1.20 from the owner, 2026-10-26, holds books Hardcover doesn't know for review; 1.21 from the 2026-10-26 books intake; 1.18b and 1.18c from 1.18's review, D-90; 1.14b from the switch to Hardcover, D-94). 1.14's proposals join 1.13's review file; 1.15 seeds from the series and author names 1.13's review fixed; 1.21 defines the *Unlisted* level that 1.18 creates Calibre's other books at (D-83, D-86); 1.18 reports where Calibre and 1.14's Open Library answers disagree (D-73, D-87) and can be re-run until cutover; 1.14b replaces 1.14's Open Library details with Hardcover's, by Calibre's ISBNs, once the owner has filled the missing ones in Calibre. All nine change what `load` puts in, so they land before the final load. They don't depend on M3–M7 and can be built earlier, leaving time to answer the reviews.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
| ✅ | 1.13 → TASK-021 | Book extract — one book per title and author, a merge review, no workbook reads | M |  | — |
| ✅ | 1.14 → TASK-022 | Open Library details for the workbook's books | M |  | 1.13 |
| ✅ | 1.15 → TASK-023 | Track series, authors and universes | M |  | 1.13 |
| ✅ | 1.21 → TASK-029 | Unlisted: the books you have but haven't put on your list | S |  | — |
| ✅ | 1.18 → TASK-030 | Calibre: word counts, series, tags and reads for the books | M |  | 1.14, 1.15, 1.21 |
| ✅ | 1.18b → TASK-032 | Calibre: universes, subseries, page counts and the Calibre id | M |  | 1.18 |
| ✅ | 1.18c → TASK-033 | Calibre genres | M |  | 1.18b |
| ✅ | 1.14b → TASK-034 | Hardcover details for the books, by ISBN | M |  | 1.18b |
| ✅ | 1.20 → TASK-031 | Hold books with no Open Library match for review | M |  | 1.14b |

## M9: Captured from cutover on — MVP

**Goal:** Captured from cutover on.  
**Demo at exit:** Paste a list as title and author in their own cells; search as you type, with each result's source; set a book to *Reading* and its start date is kept; listen to a book and finish it, and it counts as a read with the headphones glyph; re-date a read, start to finish; then the last full load, and `Books.xlsx` archived read-only with the app as the record for books.  
**Features:** F-02, F-09, F-15, F-17, F-19, F-58  
**Depends on:** M5, M8 (1.21)  
**Order:** Sitting 9: 1.25 → 1.4e → 1.4f → 1.19 → 1.22 → 1.17 → 1.23 → 1.27 → the entries 1.25 pulls ahead → 1.26. 1.25, the Sheets parity audit (D-95), goes first and can run any time, even before M8 closes: every open entry it names is built before 1.26, so its list sets how long this milestone is, and 1.26, the switch itself, comes last. Then four fixes to screens already in daily use (1.4f searches Hardcover instead of Open Library, D-94, before 1.22 tags each result's source; 1.19 turns on 1.8's comics *Add*, from 1.8b's plan; 1.22 from the 2026-10-26 books intake), then start dates and audiobooks, which like 1.5 must land before real reading accumulates and before cutover. 1.23 follows 1.17 because both change `book_status` and `read_events`. 1.27 settles the old wishlist in extract, so the final load carries it (D-111, which removed 1.24): its review sidecar is the owner's to decide, and 1.26 waits until no row is undecided. **Pulled ahead by 1.25** (`docs/cutover-parity.md`), each keeping its row in its own milestone and built before 1.26: 2.0 → 2.1 → 2.2 → 2.2b (M10) and 2.3 (M11), the year and quarter word-count budget the To-Read tabs hold (2.1b is not pulled ahead: 2.2 ships without its *sittings* line until 2.1b lands); 3.4 (M14), top books per year; 5.7 (M17), books coming out. **Split 2026-11-08 (D-128):** 1.26 is now the books cutover, so 3.1 → 3.2 → 3.3 and 5.6 → 5.10, the comics uses, gate 1.28 in M13 instead. **Pulled ahead by the owner the same day,** each built before 1.26: 1.14c (page counts from Hardcover, D-130) and 1.17b (dates asked when they happen, D-131), with rows here; 1.29, the comics-only load that keeps production's comics in step with `Comics.xlsx` once `LEDGER_LIVE` is on (D-128), with a row here; 5.17 (M17), what you own (D-132); and 4.4 (M16), the two-way Calibre sync, which replaces extract for books from 1.26 on (D-133). Proposed order for them: 1.14c → 1.17b → 5.17 → 4.4 (it writes 5.17's formats to Calibre) → 1.29 → 1.26. 2.2's text gives its hero 2.4's geometry and its *Plan* 2.4's hover rule, and 2.4 is not pulled ahead (owner, 2026-10-29): 2.2's plan builds what it borrows rather than waiting for 2.4. **Pulled ahead by the owner on 2026-11-10 (D-139),** each keeping its row in its own milestone: 2.2j and 2.2k (M10); 2.7, 2.8, 2.10 and 2.10b (M11); 3.4b (M14); 4.2, 4.5 and 4.5b (M16, with 4.5 because 4.5b needs it); 5.1, 5.5, 5.14 and 5.15 (M17; 5.5 builds the closing card 5.4 reuses later). Proposed order for everything still open before the switch: 1.17b → 2.2j → 2.2k → 2.3 → 2.7 → 2.8 → 2.10 → 2.10b → 3.4 → 3.4b → 5.5 → 5.1 → 5.14 → 5.15 → 5.7 → 5.17 → 4.5 → 4.5b → 4.4 → 4.2 → 1.29 → 1.26. 2.3's picker comes before the plan actions that use it and before 5.15's review; 3.4b changes the column 3.4 writes; 4.4 writes 5.17's formats to Calibre; 1.29 can go any time and 1.26 is last. **Performance (owner, 2026-11-10):** 1.30 brings the Library and Now back under their JS budgets, then 0.13 (D-142) gates each preview on what its PR adds, so budgets stop being raised in feature PRs. Neither gates 1.26; both go when a sitting has room, 1.30 first.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
| ✅ | 1.25 → TASK-036 | Sheets parity audit | S |  | — |
| ✅ | 1.4e → TASK-037 | Paste a list: title and author in their own cells | S |  | — |
| ✅ | 1.4f → TASK-040 | Add books searches Hardcover | M |  | — |
| ✅ | 1.19 → TASK-038 | Comics Add remembers the last run | S |  | 1.8, 1.3c |
| ✅ | 1.22 → TASK-041 | Search as you type, and where each result comes from | M |  | 1.21, 1.4f |
| ✅ | 1.24 | Wishlist accept promotes an Unlisted book to Someday | S | _Done another way: removed 2026-11-02, replaced by 1.27 (D-111); TASK-042 closed unmerged, PR #182_ | — |
| ✅ | 1.17 → TASK-039 | Started and finished: a start date for books, a derived span for runs | M |  | — |
| ✅ | 1.23 → TASK-043 | Audiobooks: listening, and a listen that counts as a read | M |  | 1.5, 1.17 |
| ✅ | 1.27 → TASK-044 | Extract resolves the wishlist, before cutover | M |  | 1.18, 1.21 |
| ✅ | 1.14c → TASK-057 | Page counts from Hardcover, word counts from Calibre | S | _Owner, 2026-11-08 (D-130)_ | 1.14b |
| ✅ | 1.17b → TASK-058, TASK-059 | Dates when you start and finish, and on every read | M | _Owner, 2026-11-08 (D-131)_ | 1.17, 1.23 |
| ✅ | 1.29 → TASK-060 | Refresh production's comics from `Comics.xlsx`, books untouched | M | _Owner, 2026-11-08 (D-128)_ | — |
| ✅ | 1.30 → TASK-073 | Bring the Library and Now back under their JS budgets | M | _Owner, 2026-11-10 (PR #222)_ | 1.17b |
| ✅ | 0.13 → TASK-133 | Gate a preview on what its PR adds, not on a ceiling it must raise | M | _Owner, 2026-11-10 (D-142); Phase 0's, listed here beside 1.30; pulled ahead of 1.26 (D-172)_ | 1.30, 0.14c |
| ✅ | 0.14 → TASK-112 | A measured deploy costs a third of what it did | M | _Owner, 2026-11-17 (D-158); Phase 0's, listed here beside 0.13; pulled ahead of 1.26 (D-172)_ | — |
| ✅ | 0.14b → TASK-113 | Automatic runs are debounced and capped | M | _Owner, 2026-11-17 (D-158); Phase 0's, listed here beside 0.13; not a cutover gate_ | 0.14 |
|  | 0.14d | A plan-only run is never main's baseline | S | _From TASK-113 (PR #317); Phase 0's, listed here beside 0.14b; not a cutover gate_ | 0.14b |
| ✅ | 0.14c → TASK-114 | Every page is measured | M | _Owner, 2026-11-17; Phase 0's, listed here beside 0.13; pulled ahead of 1.26 with 0.13, which builds on it (D-172); budgets from a hand run while the switch is off (owner, 2026-11-23)_ | 0.14b |
| ✅ | 0.14e → TASK-138 | Series, author and universe pages are measured | S | _From TASK-114 (PR #319); Phase 0's, listed here beside 0.14c; not a cutover gate; budgets from a measured run, automatic or by hand_ | 0.14c |
| ✅ | 0.14f → TASK-150 | The books screens that wait a second are timed and explained | S | _Owner intake, 2026-11-24; Phase 0's, listed here beside 0.14e; not a cutover gate; Check proposed_ | 0.14c |
| ✅ | 0.15 → TASK-134, TASK-135, TASK-136 | The browser suite runs by area, with a critical set always | L | _Owner, 2026-11-20 (PR #308; amends D-80, D-141, D-161); Phase 0's, listed here beside 0.13; not a cutover gate_ | — |
|  | 0.16 | An area run takes the shards its plan needs | S | _From TASK-136 (PR #329; D-174); Phase 0's, listed here beside 0.15; not a cutover gate; Check proposed_ | 0.15 |
| ✅ | 0.17 → TASK-180 | The floor runs once per phone layout | S | _Owner, 2026-12-04 (amends D-161, D-167); Phase 0's, listed here beside 0.16; not a cutover gate; Check proposed_ | 0.15 |
| ✅ | 0.17b → TASK-181 | The heaviest floor tests stop repeating their flows | M | _From 0.17 (owner, 2026-12-04); Phase 0's, listed here beside 0.17; not a cutover gate; Check proposed_ | 0.17 |
|  | 0.18 | `next dev` leaves nothing untracked in the tree | S | _From 5.38 (TASK-223, PR #446); Phase 0's, listed here beside 0.17b; not a cutover gate; Check proposed_ | — |
| ✅ | 0.19 → TASK-257 | The browser suite is back under its ceiling | M | _From 8.7 (TASK-196, PR #457); Phase 0's, listed here beside 0.18; not a cutover gate; Check proposed_ | 0.17b |
| ✅ | 0.20 → TASK-327 | A test's reset leaves no files behind | M | _Owner, 2026-12-23; Phase 0's, listed here beside 0.19; not a cutover gate; Check proposed_ | — |
| ✅ | 0.20b → TASK-328 | Test files that need no database run in parallel | S | _From 0.20 (owner, 2026-12-23); Phase 0's, listed here beside 0.20; not a cutover gate; Check proposed_ | 0.20 |
| ✅ | 0.21 → TASK-428 | Two worktrees set up at once never share a test database | S | _From 6.79 (TASK-374, PR #657); Phase 0's, listed here beside 0.20b; not a cutover gate; Check proposed_ | — |
|  | 0.22 | A filter-count test fits its time limit on a busy PC | S | _From 0.21 (TASK-428, PR #690); Phase 0's, listed here beside 0.21; not a cutover gate; Check proposed_ | — |
| ✅ | 1.31 → TASK-115 | Settle the Owner checklist before the books cutover | S | _Owner, 2026-11-14 (from TASK-084, PR #255); Check proposed_ | — |
| ✅ | 1.26 → TASK-061 | Cut the books over from the Sheets | M | _The books cutover since 2026-11-08 (D-128)_ | 1.25, 1.14c, 1.17b, 1.29, 1.31, and every open entry 1.25 names for `Books.xlsx`, with 4.4 and 5.17 (D-132, D-133) and what D-139 and D-172 pulled ahead |
|  | 1.26b | After the books cutover: the owner items that waited | S | _Owner, 2026-11-30, at 1.31's walk (from TASK-115); after the switch; Check proposed_ | 1.26 |

# Next

## M10: Capacity: is the year overcommitted? — Next

**Goal:** Answer "is 2027 overcommitted" from the real reading rate.  
**Demo at exit:** Settings take minutes a day and words a minute; a logged session recalculates them; the Library sorts by length; finishing a book follows its series, and In flight can finish it; a tab row reaches every screen on a phone; the books dashboard shows the book in hand, the next book of what you're reading, and the quarter against 760k, and the plan rail draws the year.  
**Features:** F-21, F-22, F-68, F-70, F-71, F-72, F-75  
**Depends on:** M9 but 1.26, which waits on 2.2b (D-95), 2.2j and 2.2k (D-139); 2.1b, the one row left after 1.26, comes first after it (D-129)  
**Order:** 2.0 → 2.1 → 2.1b → 2.2e → 2.2c → 2.2i → 2.0b → 2.2f → 2.2h → 2.2 → 2.2d → 2.2g → 2.2j → 2.2b: the phone's tab row (2.2i) needs nothing and goes early; 2.2h lands before 2.2d so `follow_next` can read followed subseries; settings feed capacity; the Library gets its own nav item before `/books` stops being the list; the follows exist before the dashboard reads them; the dashboard reads capacity, and the rail is the dashboard's; 2.2j's row line can go any time after 2.2.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
| ✅ | 2.0 → TASK-045 | Settings | S |  | — |
| ✅ | 2.0b → TASK-053 | Type a setting, and hold to step | S |  | 2.0 |
| ✅ | 2.0c → TASK-153 | A pace change reaches the plan without a reload | S | _Owner intake, 2026-11-24; Check proposed_ | 2.0, 2.10 |
| ✅ | 2.1 → TASK-046 | Capacity view | M |  | 1.7, 2.0 |
|  | 2.1b | Reading sessions — after-the-fact entry | S |  | 2.0 |
| ✅ | 2.2 → TASK-049 | Books dashboard | M |  | 1.7, 1.8, 2.1 |
| ✅ | 2.2b → TASK-051 | The plan rail | M |  | 2.2 |
| ✅ | 2.2c → TASK-048 | Follow what you're reading: the control, and an offer when you finish | M |  | 1.15, 1.5 |
| ✅ | 2.2d → TASK-050 | Next in what you're reading, on the dashboard | M |  | 2.2, 2.2c |
| ✅ | 2.2e → TASK-047 | Library: its own page, sorted as well as filtered | S |  | — |
| ✅ | 2.2f → TASK-054 | Finish a book from In flight | S |  | 1.9, 1.5, 2.2c |
| ✅ | 2.2g → TASK-056 | Where the book sits, in Now | M |  | 2.2, 2.2h |
| ✅ | 2.2h → TASK-055 | Finishing a book follows it | M |  | 2.2c |
| ✅ | 2.2i → TASK-052 | Every screen from a phone: the tab row | M |  | 1.8 |
| ✅ | 2.2j → TASK-062 | The universe and series on a book's row | S | _Pulled ahead of 1.26 (D-139)_ | 2.2 |
| ✅ | 2.2k → TASK-116 | The books page scrolls sideways with a full Up next shelf | S | _Pulled ahead of 1.26 (D-139)_ | 2.2 |
| ✅ | 2.2l → TASK-117 | The universe and series on Add books' search results and the plan sheet | M |  | 2.2j |

## M11: Editing the plan — Next

**Goal:** Act on what the plan rail shows.  
**Demo at exit:** Move a book between periods, rebalance an over-full year or accept it as a stretch year, place the unquartered, and fill a quarter from suggestions.  
**Features:** F-23, F-65  
**Depends on:** M10  
**Order:** 2.3 → 2.7 → 2.8 → 2.10 → 2.10b: the picker first, then the actions that use it, then the full-size plan page, then planning a period from it. The whole milestone is built before 1.26: 2.3 by 1.25, the rest by the owner (D-139).

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
| ✅ | 2.3 → TASK-063, TASK-064, TASK-065 | Plan editor | M |  | 1.7, 2.1 |
| ✅ | 2.7 → TASK-066, TASK-067 | Rebalance, and accepting an overage | M | _Pulled ahead of 1.26 (D-139)_ | — |
| ✅ | 2.8 → TASK-068 | Place the unquartered | M | _Pulled ahead of 1.26 (D-139)_ | — |
| ✅ | 2.10 → TASK-069, TASK-070 | Plan page as the full-size rail | M | _Pulled ahead of 1.26 (D-139)_ | 1.7, 2.1, 2.2 |
| ✅ | 2.10b → TASK-071, TASK-072 | Plan a year or a quarter, with suggestions | M | _Pulled ahead of 1.26 (D-139)_ | 2.3, 2.10, 1.15, 1.21, 2.2c, 2.2d |
| ✅ | 2.10c → TASK-154, TASK-155 | Suggestions keep series order, and the sheet can search | M | _Owner intake, 2026-11-24; Check proposed_ | 2.10b, 1.22 |

## M12: The comics dashboard and the telescope — Next

**Goal:** Where am I, drawn; what does a run really cost.  
**Demo at exit:** The comics dashboard with the telescope, the Up next shelf and *Ready when you are*; the run list grouped track → block with `costs N · opens N`; finishing a run shows what it opened.  
**Features:** F-24, F-25, F-26, F-27  
**Depends on:** M7 (1.10), M6 (1.8b)  
**Order:** 2.5 → 2.5b → 2.6 → 2.4 → 2.9 → 2.12. 2.4 draws 2.5b's telescope and 2.6's cost; 2.9 and 2.12 read 2.6's views. 2.4's *Coming out* line waits for 5.8 (M18). 6.2b is the scope note that moved unlock cost here.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
|  | 2.5 | The telescope | M |  | — |
|  | 2.5b | The telescope — SVG and ladder | M |  | 2.5, 0.8a |
|  | 2.6 | Unlock cost, leverage and the frontier | M |  | — |
|  | 2.4 | Comics dashboard | L |  | 1.6, 1.8, 1.8b, 1.10, 2.5b, 2.6 |
|  | 2.9 | Run list, grouped track → block | M |  | 2.6 |
|  | 2.12 | Run and block completion | M |  | 1.8b, 2.5b, 2.6 |
|  | 6.2b | True unlock cost | S |  | — |

## M13: Editing the catalog — Next

**Goal:** Maintain the catalog in the app.  
**Demo at exit:** Edit a field inline, create a run with its tracks and prerequisites, assign and name blocks, archive and restore, edit the volume map.  
**Features:** F-28, F-14, F-13  
**Depends on:** M12 (2.9)  
**Order:** 3.1 → 3.2 → 3.3 → 3.7 → 3.8 → 3.9 → 1.28: 3.1's field is the pattern the rest reuse; 3.8 reorders 2.9's grouped run list. 1.28, the comics cutover (D-128), comes last, after 5.6 → 5.10, pulled ahead from M18 (`docs/cutover-parity.md`); 3.7–3.9 don't gate it, so it may move up once 3.3 and 5.10 are done.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
|  | 3.1 | Inline field editing | M |  | — |
|  | 3.2 | Create and edit runs | M |  | — |
|  | 3.3 | Prereq editor | M |  | — |
|  | 3.7 | Archive and restore | S |  | 0.4 |
|  | 3.8 | Blocks: assign, order, name | M |  | 2.9 |
|  | 3.9 | Volume map editor | S |  | 1.12 |
|  | 1.28 | Cut the comics over from the Sheets | S | _Owner, 2026-11-08 (D-128)_ | 1.26, 1.29, 3.1, 3.2, 3.3, 5.10 |
|  | 1.28b | Remove the comics load | M | _From the tech debt review (TD-51, D-281); after the comics month of running both; Check proposed_ | 1.28 |

## M14: The run detail and the detail sheets — Next

**Goal:** The run detail and the detail sheets.  
**Demo at exit:** Open a book or an issue as a sheet over its list and dismiss it with Back; rate a book, rank it in its year as you finish it, and open a past year's top ten; section a run into eras, with ordinals, release dates and read rows hidden.  
**Features:** F-29, F-31, F-60, F-30  
**Depends on:** Cutover, but 3.4 and 3.4b, which are built before it (1.25, D-139)  
**Order:** 3.4 → 3.4b → 3.5 → 3.6 → 3.6b → 3.6c. 3.4b changes the column 3.4 writes, so it follows it. Books first (D-129, D-139): 3.4 and 3.4b are built before 1.26, and 3.5 right after it; 3.6 → 3.6c wait for the comics.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
| ✅ | 3.5 → TASK-078, TASK-079, TASK-080 | Detail sheets — books and issues | M |  | — |
| ✅ | 3.5b → TASK-118, TASK-119, TASK-120 | The book sheet's own writes | M | _Split from TASK-079 (PR #275)_ | 3.5 |
|  | 3.5c | The book sheet follows its own writes | S | _From TASK-119 (PR #318)_ | 3.5b |
|  | 3.5d | The cover morphs into the sheet's hero | S | _From TASK-080 (PR #334)_ | 3.5 |
| ✅ | 3.4 → TASK-074 | Book ratings and top-books reorder | S |  | — |
| ✅ | 3.4b → TASK-075, TASK-076, TASK-091, TASK-077 | Rank a book when you finish it, and every year's top ten | M | _Pulled ahead of 1.26 (D-139)_ | 3.4, 1.5 |
| ✅ | 3.4c → TASK-121 | A re-dated read leaves its old year's ranking | S | _From TASK-077 (PR #260)_ | 3.4b |
|  | 3.6 | Eras on the run detail | M |  | — |
|  | 3.6b | Spine rows — ordinal gutter and release dates | S |  | 0.8b |
|  | 3.6c | Hide read in this run | S |  | 0.8a |

## M15: Adding at scale — Next

**Goal:** Adding at scale.  
**Demo at exit:** Add a whole volume from its issue list, arrange the new issues as you add them, and preview an issue before adding it.  
**Features:** F-32  
**Depends on:** M4, M13 (3.2)  
**Order:** 3.10 → 3.11 → 3.12: 3.11's *Arrange* step follows 3.10's series browser into 1.3c's review.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
|  | 3.10 | Add from a series' issue list | M |  | 1.3b, 1.3c, 3.2 |
|  | 3.11 | Arrange issues in the reading order | M |  | 1.3c, 3.10 |
|  | 3.12 | Issue previews in Add issues | S |  | 1.3b |

# Later

## M16: Enrichment and covers — Later

**Goal:** Metadata below every label, and real covers.  
**Demo at exit:** After cutover, Metron and Hardcover fill the catalog without touching a hand value; covers show on spine rows and dashboards.  
**Features:** F-33, F-74, F-58  
**Depends on:** Cutover, but 4.4, 4.2, 4.5 and 4.5b, which are built before it (D-133, D-139)  
**Order:** 4.4 → 4.1 → 4.2 → 4.3. A prerequisite for M22. 4.4 is pulled ahead of 1.26 (D-133): from the books cutover it is the only way Calibre's changes come in, and it needs nothing else in this milestone. 4.2, 4.5 and 4.5b are pulled ahead too (D-139); 4.5 (from 1.18c) needs only 1.18c, and 4.5b needs 4.5. 4.1 and 4.3 come after the switch.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
| ✅ | 4.4 → TASK-081, TASK-082, TASK-083 | Sync with Calibre, both ways: one command, by hand or weekly | M | _Pulled ahead of 1.26 (D-133)_ | 1.18, 1.21, 1.14c, 5.17 |
| ✅ | 4.4b → TASK-128 | A year-only Calibre date isn't rewritten every sync | S | _From TASK-082, TASK-083 (PR #267, PR #270), 2026-11-23; pulled ahead of 1.26 (D-172): before the owner turns `CALIBRE_SYNC_READS` on; Check proposed_ | 4.4 |
| ✅ | 4.4c → TASK-157, TASK-158 | A listen's date in Calibre, and a date changed on either side | M | _Owner intake, 2026-11-24 (D-184); takes Calibre's dates only once `CALIBRE_SYNC_READS` is on; Check proposed_ | 4.4b, 1.17b |
| ✅ | 4.4d → TASK-255 | The Calibre sync runs nightly | S | _Owner intake, 2026-12-10 (D-224, amends D-133); not a cutover gate; Check proposed_ | 4.4 |
| ✅ | 4.6 → TASK-129 | Decide a waiting Calibre near spelling on the Calibre page | S | _From TASK-083 (PR #270); pulled ahead of 1.26 (D-172); Check proposed_ | 4.4 |
| ✅ | 4.6b → TASK-139 | Flag a book the sync created under a new author | S | _From TASK-129 (PR #326); Check proposed_ | 4.6 |
|  | 4.1 | Metron backfill | M |  | — |
| ✅ | 4.2 → TASK-084 | Open Library and Hardcover backfill | M | _Pulled ahead of 1.26 (D-139)_ | — |
|  | 4.2b | A title-only search after a miss, and authors without _Jr._ | S | _Owner, 2026-11-30, at 1.31's walk (from TASK-115; D-194); not a cutover gate; Check proposed_ | 4.2 |
|  | 4.7 | A Hardcover match is the book, not its adaptation or a part of it | S | _From TASK-251 (PR #467), 2026-12-11; not a cutover gate; Check proposed_ | 4.2 |
|  | 4.8 → TASK-263 | A Calibre book waiting for a decision shows in the Inbox | M | _Owner, 2026-12-16; not a cutover gate; Check proposed_ | 4.6, 5.15 |
|  | 4.9 → TASK-264 | A book the sync matches for the first time keeps Calibre's read | S | _Owner, 2026-12-16 (D-234); not a cutover gate; Check proposed_ | 4.4c, 5.7b |
|  | 4.10 → TASK-265 | A Calibre book by an author you're waiting on waits for a look | M | _Owner, 2026-12-16 (D-235); not a cutover gate; Check proposed_ | 4.6, 4.8, 5.7 |
| ✅ | 4.3 → TASK-085, TASK-086, TASK-087 | Covers in the UI | S |  | — |
| ✅ | 4.3b → TASK-156 | Covers load small, behind their placeholder | S | _Owner intake, 2026-11-24; Check proposed_ | 4.3 |
| ✅ | 4.5 → TASK-088, TASK-089 | Calibre's genres on every screen | M | _Pulled ahead of 1.26 (D-139)_ | 1.18c |
| ✅ | 4.5b → TASK-090 | On deck by genre | S | _Pulled ahead of 1.26 (D-139)_ | 4.5, 1.9 |

## M17: Book surfaces — Later

**Goal:** The remaining book surfaces.  
**Demo at exit:** Shelves with notes, DNF with a reason, books coming out, a page per series, author and universe pages, the *In the middle of · Completed* page, a queue of audiobooks to listen next, a book parked, then reviewed back into the plan, and what you own on paper or as an audiobook, as a filter. Later intake adds the To-Read tab as one list, a ranked On deck, the next quarter opening two weeks ahead with a reminder to plan it, and a quarter closed at its end. The 2026-12-07 intake adds a finish putting the series' next book On deck, one review of the series started before the app, suggestions from authors you've read, a reread On deck, and a Library search that finds a series. The 2026-12-12 intake adds sorting on every list not in your own order, a shelf renamed and deleted, a whole series reread as a pass, and the plan sheet offering a series book by book. The 2026-12-18 intake adds named copies and a Collection page of the ones you want and own, several books added at once, your own titles, release dates from Hardcover, and a quarter planned with filters, a recipe, a draft and a look back.
**Features:** F-34, F-31, F-37, F-38, F-20, F-59, F-66, F-69, F-73, F-17, F-12, F-23, F-65, F-70, F-21, F-22, F-18, F-68  
**Depends on:** M7 (1.9), M8 (1.15), M9 (1.23), M10 (2.2c, 2.2d), M11 (2.3)  
**Order:** 5.1 → 5.5 → 5.7 → 5.9 → 5.11 → 5.12 → 5.14 → 5.15 → 5.17: 5.11 builds on 5.9's series page and places 2.2c's follow control there, and 5.12 opens rows on 5.9's and 5.11's pages. 5.14 needs only 1.23 and 1.9, so it can go first. 5.15 after 5.14, because parking takes a book off the listen queue. 5.7 (by 1.25), 5.17 (by the owner, D-132), and 5.1, 5.5, 5.14 and 5.15 (by the owner, D-139) are pulled ahead of 1.26; 5.9, 5.11 and 5.12 come after it. 5.33 → 5.34 → 5.35 (D-210) go in that order: 5.34 plans a quarter from 5.33's ranked On deck, and 5.35's review shares 5.34's reminder and plan sheet. 5.36 → 5.37 (D-218): the review puts a book On deck with 5.36's write and its rule for which book is next; 5.38, 5.39 and 5.40 stand alone. 5.47 → 5.48 (D-227): 5.48 reuses the dropdown 5.47 shares out, and 5.47 waits for 5.43, which changes `progressRows` too. 5.50 → 5.51 → 5.52: 5.51 offers the pass 5.50 stores, and 5.52 carries it through the finish and Now. 5.49 stands alone. 5.53 → 5.54 (D-249): the page lists 5.53's copies. 5.55, 5.56 and 5.57 stand alone, but 5.57's add screen comes after 5.55's, which it changes. 5.58 → 5.59 → 5.60 → 5.61 → 5.63 and 5.64 (D-253): 5.58 draws the whole planning sheet first and its filters feed the rest, 5.59 also waits for 5.53's copies, and 5.63 and 5.64 reuse 5.61's batch placement and seeded pick; 5.62 needs only 5.58's frames.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
| ✅ | 5.1 → TASK-095, TASK-096, TASK-097 | Shelves (books only): create, add items, reorder | M | _Pulled ahead of 1.26 (D-139)_ | — |
| ✅ | 5.1b → TASK-124 | Take a book off a shelf | M | _Owner, 2026-11-18 (for TASK-119, 3.5b's Shelves Edit); Check proposed_ | 5.1 |
| ✅ | 5.5 → TASK-098 | DNF with a reason field | S | _Pulled ahead of 1.26 (D-139); builds the closing card 5.4 reuses_ | — |
| ✅ | 5.7 → TASK-099, TASK-100 | Books coming out | M |  | 1.4c, 1.8 |
| ✅ | 5.7b → TASK-159, TASK-160 | Coming out lets a book go: Remove, and Calibre having it | S | _Owner intake, 2026-11-24 (D-185); Check proposed_ | 5.7, 4.4 |
| ✅ | 5.7c → TASK-307 | A book removed from Coming out comes back, never twice | S | _From TASK-159 (PR #364); Check proposed_ | 5.7b |
|  | 5.7d → TASK-429 | Two cases where a removed book still isn't brought back | S | _From TASK-307 (PR #542); not a cutover gate; Check proposed_ | 5.7c |
| ✅ | 5.9 → TASK-101, TASK-102, TASK-125 | Series page from `series_progress` | M |  | — |
| ✅ | 5.9b → TASK-140, TASK-141, TASK-142 | Every other place line links its names | M | _From TASK-125 (PR #330); Check proposed_ | 5.9, 5.11 |
| ✅ | 5.9c → TASK-161 | The Series list opens on what you've started | S | _Owner intake, 2026-11-24; Check proposed_ | 5.9 |
| ✅ | 5.11 → TASK-103 | Author and universe pages, and the follow control | M |  | 1.15, 5.9 |
| ✅ | 5.11b → TASK-162 | Universes: every universe in one list | S | _Owner intake, 2026-11-24; Check proposed_ | 5.11, 5.9c |
| ✅ | 5.12 → TASK-104, TASK-105 | In the middle of, and completed: one page for every medium | M |  | 1.9, 1.15, 2.2c, 2.2d |
| ✅ | 5.14 → TASK-106, TASK-107 | Audiobooks: a queue to listen next | M | _Pulled ahead of 1.26 (D-139)_ | 1.23, 1.9 |
| ✅ | 5.15 → TASK-108, TASK-109, TASK-110, TASK-127, TASK-111 | Parked: put a book away, and review it on a schedule | M | _Pulled ahead of 1.26 (D-139)_ | 1.9, 1.17, 1.21, 2.2, 2.3 |
| ✅ | 5.17 → TASK-092, TASK-093, TASK-094 | What you own: physical copies and audiobooks | M | _Pulled ahead of 1.26 (D-132)_ | 2.2e, 1.4, 1.21 |
| ✅ | 5.17b → TASK-122, TASK-123 | Own it from Search and By hand | S | _From TASK-094 (PR #268)_ | 5.17 |
| ✅ | 5.18 → TASK-130 | A Parked book stays out of the plan and the listen queue, through every undo | S | _From TASK-127 and TASK-111 (PR #304, PR #311); pulled ahead of 1.26 (D-172); Check proposed_ | 5.15 |
| ✅ | 5.19 → TASK-308 | A series whose id isn't the slug of its name is reachable by hand | S | _From TASK-142 (PR #347); Check proposed_ | 5.9b |
|  | 5.20 → TASK-309, TASK-310, TASK-311 | To read someday: the series and the books, on one list | M | _Owner intake, 2026-12-01, at 1.26 (TASK-061), widened 2026-12-04 (D-210); not a cutover gate; Check proposed_ | 5.9, 1.15 |
| ✅ | 5.21 → TASK-168 | The quarter and year you're in count only the time left | S | _Owner intake, 2026-12-01, at 1.26 (TASK-061); not a cutover gate; Check proposed_ | 2.1, 2.10b |
| ✅ | 5.22 → TASK-169 | The plan opens on the quarter you're in | S | _Owner intake, 2026-12-01, at 1.26 (TASK-061); not a cutover gate; Check proposed_ | 2.3 |
| ✅ | 5.23 → TASK-170 | The plan sheet finds a book by its series or universe | S | _Owner intake, 2026-12-01, at 1.26 (TASK-061); not a cutover gate; Check proposed_ | 2.10c |
| ✅ | 5.24 → TASK-171 | A Library search finds every book | S | _Owner intake, 2026-12-01, at 1.26 (TASK-061); not a cutover gate; Check proposed_ | 1.22, 2.2e |
| ✅ | 5.25 → TASK-172 | A new shelf opens, and adding to a shelf comes back to it | S | _Owner intake, 2026-12-01, at 1.26 (TASK-061); not a cutover gate; Check proposed_ | 5.1 |
| ✅ | 5.26 → TASK-173 | Plan a reread | M | _Owner intake, 2026-12-01, at 1.26 (TASK-061); not a cutover gate; Check proposed_ | 2.3, 1.5 |
| ✅ | 5.27 → TASK-174 | Say when the quarter you're in won't fit the time left | M | _Owner intake, 2026-12-02; not a cutover gate; Check proposed_ | 5.21, 2.2, 2.7 |
| ✅ | 5.28 → TASK-175 | Add a book from Coming out | S | _Owner intake, 2026-12-02; not a cutover gate; Check proposed_ | 5.7, 1.4c |
| ✅ | 5.29 → TASK-176 | More than one book in hand: the dashboard shows them all | S | _Owner intake, 2026-12-02; not a cutover gate; Check proposed_ | 2.2 |
| ✅ | 5.30 → TASK-177 | Start a book in one tap from the Library | S | _Owner intake, 2026-12-02; not a cutover gate; Check proposed_ | 1.17b, 1.22 |
|  | 5.31 → TASK-313 | The plan sheet's search label names what it searches | S | _From TASK-170 (5.23, PR #400); Check proposed_ | 5.23 |
| ✅ | 5.32 → TASK-314 | Show a planned reread in Up next | S | _From TASK-173 (5.26, PR #403); Check proposed_ | 5.26 |
| ✅ | 5.33 → TASK-207, TASK-208 | Rank On deck | M | _Owner intake, 2026-12-04 (D-210, amends D-37); not a cutover gate; Check proposed_ | 1.7, 1.9, 4.5b |
| ✅ | 5.34 → TASK-209, TASK-210, TASK-211, TASK-212 | Plan one quarter at a time: the next opens two weeks ahead | M | _Owner intake, 2026-12-04 (D-210); not a cutover gate; Check proposed_ | 5.33, 2.0, 2.3, 2.10b, 5.15 |
| ✅ | 5.34b → TASK-315 | The rebalance sheet draws the quarters that aren't open yet | S | _From TASK-212 (PR #418); not a cutover gate; Check proposed_ | 5.34, 2.7 |
| ✅ | 5.35 → TASK-213, TASK-214 | Close a quarter: carry what you're reading, decide the rest | M | _Owner intake, 2026-12-04 (D-210); not a cutover gate; Check proposed_ | 5.34, 5.33, 5.15, 5.22 |
|  | 5.35b → TASK-316 | A planned reread left in a quarter that ended is reviewed too | S | _From TASK-214 (PR #420); not a cutover gate; Check proposed_ | 5.35 |
| ✅ | 5.36 → TASK-215, TASK-216 | Finishing a book puts the next one On deck | M | _Owner intake, 2026-12-07 (D-218); not a cutover gate; Check proposed_ | 2.2h, 2.2d, 5.33 |
| ✅ | 5.37 → TASK-217, TASK-218 | The series you were partway through: one review, to On deck | M | _Owner intake, 2026-12-07 (D-218); not a cutover gate; Check proposed_ | 5.36, 5.33, 1.15 |
| ✅ | 5.38 → TASK-219, TASK-223 | Suggestions from authors you've read lately | S | _Owner intake, 2026-12-07 (D-218); rewritten 2026-12-08 (D-220); not a cutover gate; Check proposed_ | 2.10b, 2.10c |
| ✅ | 5.38b → TASK-224 | The series you've started follow themselves, once | S | _Owner, 2026-12-08, at TASK-219's plan gate (D-220); not a cutover gate; Check proposed_ | 2.2h, 1.15 |
| ✅ | 5.38c → TASK-225, TASK-226 | Recommended, or by reason: the planning sheet's two views | M | _Owner, 2026-12-08, at TASK-219's plan gate (D-220); not a cutover gate; Check proposed_ | 5.38, 5.38b, 5.33, 5.34 |
| ✅ | 5.39 → TASK-220, TASK-221 | A reread can go On deck | S | _Owner intake, 2026-12-07 (D-218); not a cutover gate; Check proposed_ | 5.26, 5.33 |
| ✅ | 5.40 → TASK-222 | The Library search finds a series and a universe | S | _Owner intake, 2026-12-07 (D-218); not a cutover gate; Check proposed_ | 5.24, 5.23 |
| ✅ | 5.41 → TASK-248, TASK-249 | Follow the narrowest thing you're reading; what holds it rolls up | M | _Owner intake, 2026-12-10 (D-224, amends D-117, D-119); not a cutover gate; Check proposed_ | 5.12, 2.2h, 5.38b |
| ✅ | 5.42 → TASK-250 | Or keep going, top down | S | _Owner intake, 2026-12-10 (D-224); not a cutover gate; Check proposed_ | 2.2d, 5.41 |
| ✅ | 5.43 → TASK-251, TASK-252 | Caught up: waiting for the next one | M | _Owner intake, 2026-12-10 (D-224); not a cutover gate; Check proposed_ | 5.41, 4.2 |
| ✅ | 5.44 → TASK-253 | Progress says it's for every medium, and opens on yours | S | _Owner intake, 2026-12-10 (D-224, amends D-109); not a cutover gate; Check proposed_ | 5.12, 6.25 |
| ✅ | 5.45 → TASK-254 | A book in hand you didn't plan takes room in the quarter you're in | S | _Owner intake, 2026-12-10 (D-224); not a cutover gate; Check proposed_ | 5.21, 1.9b |
| ✅ | 5.45b → TASK-317, TASK-318 | The book in hand you didn't plan is drawn where it takes room | M | _From TASK-254 (PR #470; D-224); not a cutover gate; Check proposed_ | 5.45 |
| ✅ | 5.46 → TASK-319 | A finish puts nothing On deck past a subseries you aren't following | S | _From TASK-248 (PR #458; D-226); not a cutover gate; Check proposed_ | 5.36, 5.41 |
| ✅ | 5.47 → TASK-258 | A holder you don't follow isn't a row, and the group lists sort | M | _Owner intake, 2026-12-12 (D-227, amends D-224 (1)); not a cutover gate; Check proposed_ | 5.41, 5.43, 2.2e |
| ✅ | 5.48 → TASK-259 | The book lists sort, as the Library does | M | _Owner intake, 2026-12-12 (D-227); not a cutover gate; Check proposed_ | 2.2e, 5.47 |
| ✅ | 5.49 → TASK-260 | Rename a shelf, and delete one | M | _Owner intake, 2026-12-12 (D-227; schema approved); not a cutover gate; Check proposed_ | 5.1, 5.1b, 5.25 |
| ✅ | 5.50 → TASK-261 | Reread a series, a subseries or a universe | M | _Owner intake, 2026-12-12 (D-227; schema approved); not a cutover gate; Check proposed_ | 2.2c, 2.2h, 5.43, 5.47 |
| ✅ | 5.51 → TASK-262 | Planning keeps offering what's next in a follow | M | _Owner intake, 2026-12-12 (D-227); not a cutover gate; Check proposed_ | 2.10b, 2.10c, 5.38c, 5.50 |
|  | 5.52 → TASK-320 | A reread pass carries through a finish and Now | S | _From TASK-261 and TASK-262 (PR #477, PR #478; D-227); not a cutover gate; Check proposed_ | 5.50, 5.51 |
| ✅ | 5.53 → TASK-278, TASK-279, TASK-280, TASK-281 | Name your copies, and say which one you listened to | M | _Owner intake, 2026-12-18 (D-249, amends D-132); not a cutover gate; Check proposed_ | 5.17, 1.23, 3.5 |
| ✅ | 5.54 → TASK-282, TASK-283, TASK-284 | Collection: the copies you want and the ones you own | M | _Owner intake, 2026-12-18 (D-249, amends D-121); not a cutover gate; Check proposed_ | 5.53, 5.17b, 5.7 |
|  | 5.54b → TASK-321, TASK-322 | Want a copy from a book's menu and its sheet | M | _From TASK-284 (PR #522; D-249); not a cutover gate; Check proposed_ | 5.54 |
| ✅ | 5.55 → TASK-285, TASK-286, TASK-287 | Add several at once, and a whole series or author | M | _Owner intake, 2026-12-18 (D-250, amends 1.4f); not a cutover gate; Check proposed_ | 1.4f, 5.17b, 1.4 |
| ✅ | 5.55b → TASK-323 | Adding one and adding several save the same | S | _From TASK-287 (PR #528); not a cutover gate; Check proposed_ | 5.55 |
| ✅ | 5.56 → TASK-288, TASK-289, TASK-290 | Your own title or author on a Hardcover book | M | _Owner intake, 2026-12-18 (D-251, amends D-87); not a cutover gate; Check proposed_ | 1.4f, 4.4, 3.5 |
| ✅ | 5.57 → TASK-291, TASK-292, TASK-293 | Coming out takes Hardcover's release date, and keeps it current | M | _Owner intake, 2026-12-18 (D-252); not a cutover gate; Check proposed_ | 5.7, 5.28, 1.4f, 4.4d |
|  | 5.57b → TASK-324, TASK-325 | A year alone, and an edition's own date | S | _From TASK-293 (PR #536); not a cutover gate; Check proposed_ | 5.57 |
|  | 5.57c → TASK-430 | A year alone everywhere else | S | _From TASK-324 (PR #545); not a cutover gate; Check proposed_ | 5.57b |
| ✅ | 5.58 → TASK-294, TASK-295, TASK-296 | Filter the planning sheet by genre, tag, length and what you own | M | _Owner intake, 2026-12-18 (D-253); not a cutover gate; Check proposed_ | 2.10c, 5.23, 5.38c |
| ✅ | 5.59 → TASK-297 | Better reasons: catch up, owned and unread, waiting longest, like your favourites | M | _Owner intake, 2026-12-18 (D-253); not a cutover gate; Check proposed_ | 5.58, 5.53 |
| ✅ | 5.59b → TASK-326 | Like your favourites, spread across your favourites | S | _From TASK-297 (PR #521); not a cutover gate; Check proposed_ | 5.59 |
| ✅ | 5.60 → TASK-298, TASK-299 | A quarter recipe: the mix you want | M | _Owner intake, 2026-12-18 (D-253); not a cutover gate; Check proposed_ | 5.58 |
| ✅ | 5.61 → TASK-300, TASK-301 | Draft my quarter | M | _Owner intake, 2026-12-18 (D-253); not a cutover gate; Check proposed_ | 5.58, 5.59, 5.60 |
| ✅ | 5.62 → TASK-302, TASK-303 | Look back before you plan | M | _Owner intake, 2026-12-18 (D-253); not a cutover gate; Check proposed_ | 5.35, 2.1, 5.58 (its frames) |
| ✅ | 5.63 → TASK-304, TASK-305 | Finish a series: what's left, and how long it takes | M | _Owner intake, 2026-12-18 (D-253); not a cutover gate; Check proposed_ | 5.51, 5.61 |
| ✅ | 5.64 → TASK-306 | Surprise me | M | _Owner intake, 2026-12-18 (D-253); not a cutover gate; Check proposed_ | 5.58, 5.61 |
|  | 5.65 → TASK-431 | A book not out by the quarter's end isn't drafted or drawn for it | S | _From TASK-306 (PR #540); not a cutover gate; Check proposed_ | 5.61, 5.64 |
|  | 5.66 → TASK-432 | A row's *Put in Q1* never plans a book twice | S | _From TASK-306 (PR #540); not a cutover gate; Check proposed_ | 5.64 |
|  | 5.67 → TASK-433 | A status undo never leaves a plan row that disagrees with the book | S | _From TASK-314 (PR #548); not a cutover gate; Check proposed_ | 5.32 |
| ✅ | 5.68 | *Even out* leaves the quarters already over alone | S | _From TASK-317 (PR #561); not a cutover gate; Check proposed_ | 5.45b, 5.34b |
| ✅ | 1.17c → TASK-151, TASK-152 | Log a past read of a book already read | S | _Owner intake, 2026-11-24; Phase 1's, listed here with the book surfaces; not a cutover gate; Check proposed_ | 1.17b |
| ✅ | 1.9b → TASK-167 | Where you are in a book: words left on In flight | M | _Owner, 2026-11-30, at 1.31's walk (from TASK-115); Phase 1's, listed here with the book surfaces; not a cutover gate; Check proposed_ | 1.9 |

## M18: Comic surfaces — Later

**Goal:** The remaining comic surfaces.  
**Demo at exit:** The tracks page, a rating when a run is finished, *Collected in*, new issues for the runs you follow, a page per comic volume with its gaps, and a run parked and reviewed.  
**Features:** F-35, F-31, F-36, F-37, F-38, F-66  
**Depends on:** M14 (3.5), M16 (4.1), M17 (5.7)  
**Order:** 5.2 → 5.4 → 5.6 → 5.8 → 5.10 → 5.13 → 5.69 → 5.16: 5.10 reads 5.6's parsed editions; 5.8 follows 5.7's release pattern; 5.16 joins 5.15's review and uses 5.69's table. 5.6 → 5.10 are pulled ahead of 1.28, the comics cutover (D-128).

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
|  | 5.2 | Tracks page from `track_progress` | S |  | — |
|  | 5.4 | Ratings and post-read notes on runs | S | _Reuses 5.5's closing card (D-139)_ | — |
|  | 5.6 | `edition_issues` parser: issue text into join rows | M |  | — |
|  | 5.8 | Comic issues coming out, for the runs you follow | M |  | 1.3b, 1.3c, 5.7 |
|  | 5.10 | Editions: collected and read | M |  | 5.6 |
|  | 5.13 | Comic series page: every issue of a volume, its runs and its gaps | M |  | 3.5, 4.1 |
|  | 5.69 → TASK-394, TASK-395 | Stop a run, and start it again | M | _From the screen audit (batch D: SA-12), as the owner chose (D-286); Check proposed_ | 5.5, 1.10 |
|  | 5.16 | Parked runs | S |  | 5.15, 1.10, 5.69 |

## M19: Find and look back — Later

**Goal:** Find anything, and look back.  
**Demo at exit:** `Ctrl+K` across everything; stats and the activity log; the prerequisite graph; events with verdicts; *Pick one* on the master list.  
**Features:** F-39, F-40, F-42, F-43  
**Depends on:** M10 (2.1b)  
**Order:** Any order (Phase 6). 6.2 needs 1.5 and 2.1b; 6.17 needs 1.17.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
|  | 6.1 | Global search, `Ctrl+K`, across runs, issues, books, series, events | M |  | — |
|  | 6.2 | Stats and year in review | L |  | 1.5, 2.1b |
|  | 6.17 | Activity: the reading log as a page | M |  | 1.5, 1.17 |
|  | 6.3 | Prereq graph visualization | M |  | — |
|  | 6.8 | Events page with your read-it/skip verdicts | S |  | — |
|  | 6.10 | Master list: *Fits Q2 · 56k*, *Pick one* and saved views | S |  | — |

## M20: Devices and input — Later

**Goal:** Every device and input.  
**Demo at exit:** Marks queue offline and sync; `j`/`k`/`x`/`/` on the desktop; compact density; the session timer; the sidebar toggle; a favicon.  
**Features:** F-41, F-44, F-21  
**Depends on:** Cutover  
**Order:** Any order (Phase 6).

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
|  | 6.4 | PWA: manifest, service worker, queued offline writes | M |  | — |
|  | 6.5 | Keyboard shortcuts: `j`/`k`/`x`/`/` | S |  | — |
|  | 6.11 | Density toggle in Settings → Appearance | S |  | — |
|  | 6.12 | Reading-session timer | M |  | — |
|  | 6.14 | Sidebar toggle (UX-N08) | S |  | — |
|  | 6.15 | A favicon | S |  | — |

## M21: Hardening and the last pass — Later

**Goal:** Hardening and the last pass.  
**Demo at exit:** A malformed body answers 400; a sign-in stronger than one passcode; a Goodreads or StoryGraph import; the theme revisited once every screen exists.  
**Features:** F-45, F-46, F-44, F-72, F-05, F-60, F-12  
**Depends on:** M19, M20  
**Order:** 6.9 last: it is a pass over every finished screen. From the screen audit: 6.84 and 6.107 first, since both are about losing the page; 6.108 before or with 6.39; 6.99 after 4.8 and 4.10; 6.104, 6.106 and 6.111 after 6.78, and 6.111 after 6.79. 6.19, 6.21 and 6.23 are pulled ahead of 1.26 (D-172). 6.24 and 6.25 follow 6.23's review (D-177, D-178); 6.25 lands before 9.0 adds a fourth medium. From the architecture review (D-282): 6.73 first; 6.74 before TASK-231 and 6.76 before TASK-267; 6.79 and 6.80 one PR at a time, and before 6.18.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
| ✅ | 6.16 → TASK-341 | A malformed request body is a 400, not a 500 | S | _With TD-29 of the tech debt review_ | — |
|  | 6.13 | Better sign-in than one passcode (D-23) | M |  | — |
|  | 6.6 | Goodreads and StoryGraph CSV import | M |  | — |
|  | 6.18 | Drop `user_id`: the schema is single-user | L |  | 6.79, 6.80 |
| ✅ | 6.19 → TASK-131, TASK-132 | Remove Open Library | S | _Pulled ahead of 1.26 (D-172)_ | 1.14b, 1.4f |
|  | 6.20 | Last backup on Settings (proposed, from TASK-045) | S |  | 2.0 |
| ✅ | 6.21 → TASK-137 | Redesign where the book sits, with Claude Design | M | _Pulled ahead of 1.26 (D-172)_ | 2.2g, 5.12, 6.23 |
| ✅ | 6.23 → TASK-126 | Design review with Claude Design: the new mediums, and what was drawn since the feel pass | M | _Owner, 2026-11-18; runs any time, ahead of 8.7, 9.0 and 10.0; pulled ahead of 1.26 with 6.21, which starts from its drawing (D-172); Check proposed_ | — |
|  | 6.22 | A row's `⋯` menu stays on screen | S | _From TASK-093 (PR #266); placed in M21 by the 2026-11-23 coverage recount; Check proposed_ | — |
| ✅ | 6.24 → TASK-143, TASK-144, TASK-145, TASK-146 | Built screens follow the mediums review | M | _From TASK-126 (6.23, D-177); placed in M21 by the 2026-11-24 coverage recount; Check proposed_ | 6.23 |
|  | 6.24b | The batch and finish sheets' steppers are typed and held | S | _From TASK-144 (6.24, PR #345); Check proposed_ | 6.24 |
|  | 6.24c | The finish toast keeps to E10's two chip rows and its uppercase mono label | S | _From TASK-143 (6.24, PR #340), settled at TASK-146's plan; Check proposed_ | 6.24 |
| ✅ | 6.25 → TASK-147, TASK-148, TASK-149 | Navigation for four and five media | M | _From TASK-126 (6.23, D-178); before 9.0; placed in M21 by the 2026-11-24 coverage recount; Check proposed_ | 6.23 |
| ✅ | 6.26 → TASK-163 | The Library's genre row scrolls smoothly, with arrows you can hold | S | _Owner intake, 2026-11-24; after TASK-145 (6.24), which redraws the phone's filters; Check proposed_ | 4.5 |
| ✅ | 6.27 → TASK-164, TASK-165, TASK-166 | Plainer words on every built screen | M | _Owner intake, 2026-11-24; before 6.9, which passes over the finished screens; Check proposed_ | — |
|  | 6.29 | Switch medium shows what is in hand | S | _From TASK-148 (6.25, PR #354); Check proposed_ | 6.25 |
| ✅ | 6.30 | The rail and the sidebar follow the last medium on a screen under none | S | _From TASK-149 (6.25, PR #356); Check proposed_ | 6.25 |
|  | 6.31 | The other sideways chip rows draw no browser scrollbar | S | _From TASK-163 (6.26, PR #359); Check proposed_ | 6.26 |
|  | 6.32 | A glyph for every kind of consumption | M | _From TASK-152 (1.17c, PR #361); owner, at its plan gate; Check proposed_ | 1.17c |
|  | 6.33 | Esc in _All reads_' pickers closes the picker, not the book sheet | S | _From TASK-152 (1.17c, PR #361); Check proposed_ | 1.17b |
|  | 6.34 | The `⋯` row menu gets a 44px hit area on the phone | S | _Owner, 2026-11-30, at 1.31's walk (from TASK-115); Check proposed_ | — |
|  | 6.35 | Progress's loading skeleton draws its chips at the loaded height | S | _Owner, 2026-11-30, at 1.31's walk (from TASK-115); Check proposed_ | — |
| ✅ | 6.36 → TASK-178 | Top Books has no gap above its list on desktop | S | _Owner, 2026-12-01, at 1.26's walk (TASK-061); Check proposed_ | — |
| ✅ | 6.37 → TASK-179 | Covers on the books Done tab | S | _Owner intake, 2026-12-02; Check proposed_ | 1.9, 4.3b |
|  | 6.38 | A rail page's right column starts level with its heading | S | _From TASK-178 (6.36, PR #406); Check proposed_ | — |
|  | 6.39 → TASK-330, TASK-331, TASK-332 | Every loading skeleton draws what its screen draws | M | _Owner, 2026-12-04, at TASK-179's plan gate (6.37, PR #408); Check proposed_ | — |
| ✅ | 6.40 → TASK-329 | The screen script prints the whole screen it is asked for | S | _From TASK-179 (6.37, PR #408); Check proposed_ | — |
|  | 6.41 | The undo toast leaves the row menu's items tappable on the phone | S | _From TASK-181 (0.17b, PR #409); Check proposed_ | — |
| ✅ | 6.42 → TASK-256 | A lifted row travels with the pointer | S | _Owner intake, 2026-12-10 (D-224), widened 2026-12-12 to scroll the page (D-227); Check proposed_ | 1.10 |
|  | 6.43 → TASK-434 | The tab row holds still while the Inbox count arrives | S | _From TASK-280 (5.53, PR #513); Check proposed_ | — |
| ✅ | 6.44 → TASK-435 | A detail page loaded directly shows its own medium | S | _From TASK-280 (5.53, PR #513); Check proposed_ | — |
|  | 6.45 → TASK-436 | A sheet ends inside the window on a laptop | S | _From TASK-287 (5.55, PR #528); Check proposed_ | — |
|  | 6.46 → TASK-437 | Signing in takes you where the link went, and nowhere else | S | _From TASK-308 (5.19, PR #547); Check proposed_ | — |
| ✅ | 6.47 → TASK-438 | The Books rail keeps every item on a short window | S | _From the code audit (SHR-3); layout asked at plan time; Check proposed_ | — |
| ✅ | 6.48 → TASK-333 | Each books query rule is written once | S | _From the tech debt review (batch A); Check proposed_ | — |
| ✅ | 6.49 → TASK-334 | Each book-write rule is written once | S | _From the tech debt review (batch C); Check proposed_ | — |
| ✅ | 6.50 → TASK-335, TASK-336 | No database code is kept only for its tests | M | _From the tech debt review (batch B); one question at plan time; Check proposed_ | 6.48, 6.49 |
| ✅ | 6.51 → TASK-337 | Every guard on live data refuses the same values | M | _From the tech debt review (TD-49, TD-58); Check proposed_ | — |
| ✅ | 6.52 → TASK-338 | Release and backup messages give advice that works | M | _From the tech debt review (TD-55); Check proposed_ | — |
| ✅ | 6.53 → TASK-339 | A component test waits for its answer, not for a fixed time | M | _From the tech debt review (TD-63); Check proposed_ | — |
| ✅ | 6.54 → TASK-340 | A detail page reads its data once | M | _From the tech debt review (TD-32); Check proposed_ | — |
| ✅ | 6.55 → TASK-342 | The search countdown is written once | M | _From the tech debt review (TD-37); Check proposed_ | — |
| ✅ | 6.56 → TASK-343, TASK-344 | What a quarter is, is decided in one place | M | _From the tech debt review (TD-21, TD-30); Check proposed_ | — |
| ✅ | 6.57 → TASK-345, TASK-346 | The outside clients share their plumbing | M | _From the tech debt review (TD-20); Check proposed_ | — |
| ✅ | 6.58 → TASK-347 | A plan move is sent by one function | M | _From the tech debt review (TD-38, TD-39); Check proposed_ | — |
| ✅ | 6.59 → TASK-348 | Parked rows and the rebalance sheets are written once | M | _From the tech debt review (TD-40, TD-41); Check proposed_ | — |
| ✅ | 6.60 → TASK-349 | The stylesheet loses what nothing uses | M | _From the tech debt review (TD-36, TD-61); Check proposed_ | — |
| ✅ | 6.61 → TASK-350, TASK-351 | Unused code goes from the app and the scripts | M | _From the tech debt review (TD-26, TD-46, TD-50, TD-60, TD-62); Check proposed_ | — |
| ✅ | 6.62 → TASK-352 | "Nothing is red" is one check | M | _From the tech debt review (TD-64); Check proposed_ | — |
| ✅ | 6.63 → TASK-353 | The music, inbox and watch-add tests catch a break | M | _From the test audit (9 P1, 10 P2); Check agreed by the owner 2026-12-26_ | — |
| ✅ | 6.64 → TASK-354 | The range-marking and issue-progress tests catch a break | M | _From the test audit (9 P1, 3 P2); Check agreed by the owner 2026-12-26_ | — |
| ✅ | 6.65 → TASK-355 | The browser tests read what a press wrote | M | _From the test audit (6 P1, 1 P2); Check agreed by the owner 2026-12-26_ | — |
| ✅ | 6.66 → TASK-356 | The plan and follow tests catch a break | M | _From the test audit (5 P1, 5 P2); Check agreed by the owner 2026-12-26_ | — |
| ✅ | 6.67 → TASK-357 | The add and copy Undo tests catch a break | S | _From the test audit (3 P1, 1 P2); Check agreed by the owner 2026-12-26_ | — |
| ✅ | 6.68 → TASK-358 | The Calibre sync tests catch a break | S | _From the test audit (3 P1, 2 P2); Check agreed by the owner 2026-12-26_ | — |
| ✅ | 6.69 → TASK-359 | A word count reads the same everywhere | M | _From the tech debt review (TD-22, D-281); Check proposed_ | — |
| ✅ | 6.70 → TASK-360 | A refused undo says why | M | _From the tech debt review (TD-42, D-281); Check proposed_ | — |
| ✅ | 6.71 → TASK-361 | The finished copy pass stops pinning its words to files | S | _From the tech debt review (TD-66, D-281); Check proposed_ | — |
|  | 6.72 → TASK-439, TASK-440 | The books load goes | M | _From the tech debt review (TD-48, D-281); waits for the end of the books month of running both; Check proposed_ | — |
| ✅ | 6.73 → TASK-364 | The boundaries between modules are checked | S | _From the architecture review (AR-1, D-282); Check proposed_ | — |
| ✅ | 6.74 → TASK-362 | A new medium is missed nowhere | S | _From the architecture review (AR-5, D-282); before TASK-231; Check proposed_ | — |
| ✅ | 6.75 → TASK-365, TASK-366 | The rating, free-id and whole-number rules have one home | M | _From the architecture review (AR-4, D-282); Check proposed_ | — |
| ✅ | 6.76 → TASK-363 | Moving an item in a list is one function | M | _From the architecture review (AR-4, D-282); before TASK-267; Check proposed_ | — |
| ✅ | 6.77 → TASK-367, TASK-368, TASK-369 | Every route reads its body the same way | M | _From the architecture review (AR-7, D-282); Check proposed_ | — |
| ✅ | 6.78 → TASK-370, TASK-371, TASK-372, TASK-373 | The browser sends a write one way | M | _From the architecture review (AR-7, D-282); Check proposed_ | — |
| ✅ | 6.79 → TASK-374, TASK-375, TASK-376, TASK-377, TASK-378, TASK-379, TASK-380 | `writes.ts` is split by subject | L | _From the architecture review (AR-2, D-282); before 6.18; Check proposed_ | 6.73 |
| ✅ | 6.80 → TASK-381, TASK-382, TASK-383, TASK-384, TASK-385 | `queries.ts` is split by subject | L | _From the architecture review (AR-3, D-282); before 6.18; Check proposed_ | 6.73 |
| ✅ | 6.81 → TASK-386 | The comics mark is written in `src/db` | S | _From the architecture review (AR-8, D-282); Check proposed_ | 6.79 |
| ✅ | 6.82 → TASK-387, TASK-388 | Each medium owns its part of `/progress` | M | _From the architecture review (AR-6, D-282); best before TASK-244; Check proposed_ | 6.80 |
| ✅ | 6.83 → TASK-441 | What the split's tests found is cleared up | S | _From 6.79 (TASK-374, PR #657); Check proposed_ | 6.79, 6.80 |
| ✅ | 6.84 → TASK-389, TASK-390 | A page that can't load, or isn't there, says so and can be tried again | M | _From the screen audit (batch A: SA-01, SA-02, SA-92); Check proposed_ | — |
|  | 6.85 → TASK-391, TASK-392 | Small faults on the comics screens | M | _From the screen audit (batch B: SA-03 to SA-08, SA-10, SA-61 to SA-64); Check proposed_ | — |
| ✅ | 6.86 → TASK-393 | A button answers to the words on it | M | _From the screen audit (batch C: SA-09, SA-59) and L-12's name half; Check proposed_ | — |
|  | 6.87 → TASK-396 | Books controls say what is so | S | _From the screen audit (batch E: SA-13, SA-14, SA-16); Check proposed_ | — |
|  | 6.88 → TASK-397, TASK-398 | Small faults on the books screens | M | _From the screen audit (batch F: SA-15, SA-17 to SA-19, SA-21 to SA-23, SA-67, SA-68, SA-70, SA-71, SA-106, SA-107); Check proposed_ | — |
|  | 6.89 → TASK-399 | One look for a book's row on Status | M | _From the screen audit (batch G: SA-20, SA-24, SA-65); Check proposed_ | — |
| ✅ | 6.90 → TASK-400 | The navigation shows where you are, and a loading sheet holds the keyboard | M | _From the screen audit (batch H: SA-25, SA-27, SA-52); Check proposed_ | — |
|  | 6.91 → TASK-401 | Titles get the width on a phone | M | _From the screen audit (batch I: SA-26, SA-36, SA-60, SA-66, SA-80, SA-94); Check proposed_ | — |
|  | 6.92 → TASK-402 | Small faults on the books catalog screens | M | _From the screen audit (batch J: SA-30 to SA-32, SA-34, SA-75, SA-77 to SA-79, SA-81); Check proposed_ | — |
| ✅ | 6.93 → TASK-403, TASK-404 | Every page names itself in the browser tab | M | _From the screen audit (batch K: SA-29); Check proposed_ | — |
|  | 6.94 → TASK-405 | One total for a series | S | _From the screen audit (batch L: SA-33); Check proposed_ | — |
|  | 6.95 → TASK-406, TASK-407 | Small faults on the watch screens | M | _From the screen audit (batch M: SA-37 to SA-39, SA-42, SA-46, SA-85, SA-87 to SA-89, SA-91); Check proposed_ | — |
| ✅ | 6.96 → TASK-408 | Keyboard focus is never behind a bar | S | _From the screen audit (batch N: SA-40, SA-55); Check proposed_ | — |
|  | 6.97 → TASK-409 | Room on Watch's rows, and a status said once | M | _From the screen audit (batch O: SA-44, SA-45, SA-86); Check proposed_ | — |
| ✅ | 6.98 → TASK-410 | Secondary buttons and the status badge have an outline you can see | S | _From the screen audit (batch P: SA-41, SA-43); Check proposed_ | — |
|  | 6.99 → TASK-411 | The Calibre page says what is there | S | _From the screen audit (batch Q: SA-47 to SA-49, SA-100); Check proposed_ | 4.8, 4.10 |
| ✅ | 6.100 → TASK-412 | Small faults on the shared screens | M | _From the screen audit (batch R: SA-50, SA-51, SA-54, SA-57, SA-98, SA-99); Check proposed_ | — |
| ✅ | 6.101 → TASK-413 | Settings and Calibre on a tablet, as drawn | S | _From the screen audit (batch S: SA-53); Check proposed_ | — |
|  | 6.102 → TASK-414 | The Inbox number counts what waits there | S | _From the screen audit (batch T: SA-56, SA-58); Check proposed_ | — |
|  | 6.103 → TASK-415 | A book's year is a year | M | _From the screen audit (batch U: SA-69); Check proposed_ | — |
| ✅ | 6.104 → TASK-416 | A failed save in the books catalog reads right | S | _From the screen audit (batch V: SA-28, SA-72, SA-76); Check proposed_ | 6.78 |
|  | 6.105 → TASK-417 | A book on *Coming out* says so | M | _From the screen audit (batch W: SA-73, SA-74); Check proposed_ | — |
| ✅ | 6.106 → TASK-418, TASK-419, TASK-420 | A button that goes away hands the keyboard's place on | M | _From the screen audit (batch X: SA-83, SA-84, SA-93); Check proposed_ | 6.78 |
| ✅ | 6.107 → TASK-421, TASK-422 | A sheet that can't load says so where you pressed | M | _From the screen audit (batch Y: SA-96); Check proposed_ | — |
|  | 6.108 → TASK-423 | Opening a page fresh shows its own grey blocks | M | _From the screen audit (batch Z: SA-97); Check proposed_ | — |
|  | 6.109 → TASK-424 | A series names one next book | M | _From the screen audit (batch AA: SA-101); Check proposed_ | — |
|  | 6.110 → TASK-425 | Let a note go | M | _From the screen audit (batch AB: SA-95), as the owner chose; Check proposed_ | — |
| ✅ | 6.111 → TASK-426, TASK-427 | Adding again after an Undo works as it did the first time | M | _From the screen audit (batch AC: SA-102 to SA-105); Check proposed_ | 6.78, 6.79 |
|  | 6.9 | Revisit the theme | M |  | — |

## M22: AI-assisted curation — Later

**Goal:** Claude proposes, Metron verifies, you approve.  
**Demo at exit:** Review a run's reading order as a diff and accept rows one at a time; draft a run; a recap before a later book; drafted issue context.  
**Features:** F-47, F-48, F-49, F-50  
**Depends on:** M16 (Phase 4)  
**Order:** 7.1 → 7.2 first: the proposals table and the verification gate every later task goes through.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
|  | 7.1 | Proposals table and API plumbing | M |  | — |
|  | 7.2 | Verification gate | M |  | — |
|  | 7.3 | Review a run's reading order | M |  | — |
|  | 7.4 | Review a block or track | M |  | — |
|  | 7.5 | Draft a new run from scratch | L |  | — |
|  | 7.6 | Release digest email | S |  | — |
|  | 7.7 | Catch me up: a recap before a later book in a series | M |  | 7.1 |
|  | 7.8 | Issue context: draft notes for a run's important issues | M |  | 7.1, 7.2, 4.1 |

## M23: Watchlist: search, seasons, franchises — Later

**Goal:** Films, shows and seasons.  
**Demo at exit:** Search TMDB, add a show with its seasons, track it by season, open its detail sheet, and see it in a franchise.  
**Features:** F-51, F-29, F-52  
**Depends on:** M1–M2 only (Phase 0): can be pulled forward any time  
**Order:** 8.1 → 8.2 → 8.3 → 8.4 → 8.5.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
| ✅ | 8.1 → TASK-182, TASK-183 | Schema and TMDB client | M |  | — |
| ✅ | 8.2 → TASK-184, TASK-185 | Search and add | M |  | — |
| ✅ | 8.3 → TASK-186, TASK-187, TASK-188, TASK-189, TASK-190 | Lists and season progress | M |  | — |
| ✅ | 8.4 → TASK-191, TASK-192 | Detail sheets — film, show, season | M |  | — |
|  | 8.4b | Re-date a watch | S | _From TASK-191 (PR #451, D-223); Check proposed_ | 8.4 |
| ✅ | 8.5 → TASK-193, TASK-194 | Franchises | M |  | — |

## M24: Watch, every day — Later

**Goal:** Watch, every day.  
**Demo at exit:** The watch dashboard and status tabs, title shelves, a new season found when you ask with where to watch it, and a page per director or actor.  
**Features:** F-53, F-12, F-34, F-54  
**Depends on:** M23, M7 (1.9)  
**Order:** 8.7 → 8.8 → 8.6 → 8.9 → 8.10 → 8.11.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
| ✅ | 8.7 → TASK-195, TASK-196, TASK-197 | Watch dashboard | M |  | 8.3 |
| ✅ | 8.8 → TASK-198, TASK-199, TASK-200 | Watch status: In flight · Up next · Done | S |  | 1.9, 8.3 |
| ✅ | 8.6 → TASK-201, TASK-202 | Title shelves | S |  | — |
|  | 8.6b → TASK-442 | The shelf picker counts what each shelf already holds | S | _From TASK-206 (PR #489; handed over from TASK-202); Check proposed_ | 8.6 |
| ✅ | 8.9 → TASK-203, TASK-204, TASK-205 | Refresh shows: new seasons and where to watch | M |  | 8.1, 8.3 |
| ✅ | 8.10 → TASK-206 | People: director and cast pages | S |  | 8.1, 8.3 |
|  | 8.11 | Watching a film series or a shelf | S | _Owner, 2026-12-07, at TASK-195's plan gate (D-216); Check proposed_ | 8.5, 8.6, 8.7 |
|  | 8.12 → TASK-443, TASK-444 | A film's start, and when and why a title was dropped | S | _Owner, 2026-12-15, from the Owner checklist (TASK-198, PR #465); schema asked at plan time; Check proposed_ | 8.8 |
|  | 8.13 → TASK-445, TASK-446 | A season isn't out until it airs | S | _From the code audit (VIEW-1); one TMDB answer first, schema asked at plan time; Check proposed_ | 8.9 |

## M25: Music — Later

**Goal:** A fourth medium, last (D-75).  
**Demo at exit:** Follow an artist, mark albums listened, rank an artist's songs with *This or that*, see the music dashboard, and find a coming album from an artist you follow on Spotify already on To listen.  
**Features:** F-55, F-56, F-57, F-61  
**Depends on:** M24 (after Phase 8)  
**Order:** 9.0 first: a fourth medium changes the phone media bar every screen shares, so it is designed before it is built. 9.7 last: it adds to 9.2's lists through 9.3's statuses. 9.8 after 9.6: it adds Up next's third group (D-245); it may land before 9.7, whose follows then land in its Someday. 9.9 after 9.7's Spotify client and migration (TASK-245): it adds from Spotify, and its weekly refresh runs in 9.7's job.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
| ✅ | 9.0 → TASK-227 | Music in the shell, designed | M |  | 6.25 |
| ✅ | 9.1 → TASK-228, TASK-229 | Schema and MusicBrainz client | M |  | 9.0 |
| ✅ | 9.2 → TASK-230, TASK-231 | Search and add an artist, with the discography | M |  | 9.1, 6.74 |
|  | 9.3 → TASK-232, TASK-233, TASK-234 | Albums: listened, rated, logged | S |  | 9.2 |
|  | 9.4 → TASK-235, TASK-236, TASK-237 | Rank an artist's songs | M |  | 9.2 |
|  | 9.5 → TASK-238, TASK-239 | Which albums you favour | S |  | 9.4 |
|  | 9.6 → TASK-240, TASK-241, TASK-242, TASK-243, TASK-244 | Music dashboard and status | M |  | 9.0, 9.3, 1.9 |
|  | 9.7 → TASK-245, TASK-246, TASK-247 | Follow from Spotify: new albums into To listen | M |  | 9.2, 9.3 |
|  | 9.8 → TASK-266, TASK-267, TASK-268, TASK-269, TASK-270, TASK-271 | Artist lists by genre, Someday, and genres you approve | M | _Owner, 2026-12-17 (D-242, D-243); Check proposed_ | 9.2, 9.6, 6.76 |
|  | 9.9 → TASK-272, TASK-273, TASK-274, TASK-275, TASK-276, TASK-277 | Albums from Spotify or by hand, and in your order | L | _Owner, 2026-12-17, the second music intake (D-246, D-247); Check proposed_ | 9.2, 9.3, 9.6, 9.7 (TASK-245) |

## M26: Games — Later

**Goal:** A fifth medium, a planning tool for what to play (D-102).  
**Demo at exit:** Set your platforms, add a game for the one you'll play it on as *play through* or *in rotation*, order the queue and see its hours, see the games you're waiting for by release date, the games dashboard, and shelves by platform, by genre and your own.  
**Features:** F-62, F-63, F-64, F-67  
**Depends on:** M25 by default; needs only M1–M2 (Phase 0) and 9.0's navigation, so it can be pulled forward  
**Order:** 10.0 first, for 9.0's reason: a fifth medium changes the navigation every screen shares. Then 10.1 → 10.2 → 10.3 → 10.4 → 10.5 → 10.6.

| Done | # | Task | Size | Notes | Depends on |
|---|---|---|---|---|---|
|  | 10.0 | Games in the shell, designed | M |  | 9.0 |
|  | 10.1 | Schema and IGDB client | M |  | 10.0 |
|  | 10.2 | Search and add, to the queue | M |  | 10.1 |
|  | 10.3 | Playing, the queue, and played | M |  | 10.2, 1.9 |
|  | 10.4 | Coming out: games you're waiting for | M |  | 10.2 |
|  | 10.5 | Games dashboard | M |  | 10.0, 10.3, 10.4 |
|  | 10.6 | Game shelves: by platform, by genre, and your own | S |  | 10.3, 5.1 |

---

## Standing rules for every task

1. Plan mode first if the task touches more than two files. Skip it if you could
   describe the diff in one sentence.
2. No task merges without a test that would have failed before it.
3. Migrations are forward-only and reversible; never edit a migration that has
   been applied to production.
4. Never touch `etl/extract.py` output format without re-running it against both
   workbooks and diffing the CSVs.
5. Run an adversarial review before merging anything in Phase 1 or 3 — a
   subagent that sees only the diff and the task's acceptance criteria. Tell it
   to report gaps affecting correctness, not style preferences.
6. A UI task meets the UX floor (design §10, [04-design.md](04-design.md)), and if it changes what a
   screen looks like it changes `design/mockups.html` and
   `design/mockups-index.md` in the same PR. Anything the mockup cannot show yet
   is listed under *Not shown* in the index rather than silently skipped.
7. A task that creates a table adds it to `GET /api/export`
   (`src/db/export-tables.ts`) in the same PR, user-scoped if it has a `user_id`;
   `test/export-tables.test.ts` fails otherwise (D-17, S-12). `users` stays out.
8. A task's manual check walks the UI: it says what to tap from a dashboard, not
   a URL to type. A screen a check needs that can't be reached by tapping is a
   defect in the task (D-120).
