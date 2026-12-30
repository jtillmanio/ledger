# Ledger

A private tracker for four media types.

| | |
|---|---|
| **Comics** | 10,138 issues placed 10,761 times across 258 runs (2026-09-23 extract), with a prerequisite graph 21 levels deep and creator credits from Metron |
| **Books** | 1,478 titles with per-year planning, word-count capacity budgeting, and series completion |
| **Film & TV** | TMDB-backed watchlist — franchises, shows, seasons. Starts empty |
| **Music** | Albums by the artists you follow, from MusicBrainz. Just started (Phase 9) |

Replaces two Google Sheets that outgrew being spreadsheets: the comics workbook
was a three-table relational schema simulated with `COUNTIFS`, and its
dependency graph needed a recursive CTE that Sheets couldn't provide.

---

## Where to start

**New here, or resuming in a fresh conversation? → [HANDOFF.md](docs/HANDOFF.md)**
**Ready to build? → [START-HERE.md](docs/START-HERE.md)**

Every other document is reference. None of them need reading front to back.

| Document | Its one job | Read it when |
|---|---|---|
| **[START-HERE.md](docs/START-HERE.md)** | **The linear runbook.** Unzip → install → migrate → deploy → build → cut over. Every command, in order | You're doing the work. This is the only doc you read top to bottom |
| **[HANDOFF.md](docs/HANDOFF.md)** | **Full project context.** Objectives, every decision and why, data findings, what's open | Starting a new chat, or you forgot why something is the way it is |
| **[CLAUDE-CODE.md](docs/CLAUDE-CODE.md)** | **Technique, not sequence.** How to drive Claude Code — the loop, hygiene, prompts, review standards | Before your first build session, then by section |
| **[01-product.md](docs/01-product.md)** | **Scope and rationale.** The brief, the feature index (F-nn) with its MVP cut, metrics, and what's deliberately out | Deciding what to build |
| **[02-architecture.md](docs/02-architecture.md)** | **The system.** Stack, routes, environments, testing, metadata sources, the performance budget | Questioning a structural decision |
| **[03-data-model.md](docs/03-data-model.md)** | **The reasoning.** Why the schema looks like this (decisions 2.1–2.21), the views, what's proposed | Touching a table or a view |
| **[04-design.md](docs/04-design.md)** | **How it looks.** The styling blueprint index, the UX floor, the telescope, the plan rail, the interface rules | Building any screen |
| **[05-roadmap.md](docs/05-roadmap.md)** | **The backlog.** Phases 0–10, every entry with a pass/fail check; the status source of truth | Every build session. One task at a time |
| **[06-tasklist.md](docs/06-tasklist.md)** | **The build order.** Milestones M1–M26: which roadmap entries, in what order, and why | Picking the next sitting |
| **[design/mockups.html](design/mockups.html)** | **40 annotated screens.** Authoritative for layout and copy | Building any screen. Open it in a browser |
| **[Ledger canvas](https://claude.ai/artifact/UYEoW99o3cm13kYGYWpHPH)** and **[Ledger design system](https://claude.ai/artifact/2rUye3qEeu2arnmh85vFFj)** | **Where designs are drawn now.** Private claude.ai pages. The canvas holds the drawings (the feel pass and the specs); the design system holds the colours, fonts and rules a new drawing starts from. `design/` stays the record (D-1) | Drawing or reviewing a screen. Signed in to claude.ai; see [04-design.md](docs/04-design.md) § 1 |
| **[DIAGRAMS.md](docs/DIAGRAMS.md)** | **Visual reference.** ERDs, derived layer, runtime, validation pipeline | Orienting to the schema or a data flow |
| **[CLAUDE.md](CLAUDE.md)** | **Session context.** Auto-loaded by Claude Code | Never directly — it loads itself |

**No command appears in two documents.** Anything sequential lives in
`docs/START-HERE.md`.

---

## What's in the box

```
CLAUDE.md          auto-loaded session context

docs/
  START-HERE.md    the runbook — start here to build
  HANDOFF.md       full project context — start here in a new chat
  CLAUDE-CODE.md   how to drive Claude Code (+ CLAUDE-CODE-PROMPTS.md)
  01-product.md      brief, feature index, metrics, cut list
  02-architecture.md stack, routes, environments, testing, metadata sources
  03-data-model.md   schema rationale, views, proposed additions
  04-design.md       styling blueprint, UX floor, interface rules
  05-roadmap.md      phases 0–10, every entry with an acceptance check
  06-tasklist.md     milestones M1–M26 in build order, coverage
  DIAGRAMS.md        11 Mermaid diagrams
  archive/           the superseded TASKS, FEATURES, ARCHITECTURE, DESIGN
  review/            audits, findings, the decisions log

design/
  mockups.html     40 annotated screens, phone + desktop, light + dark

etl/
  extract.py       Sheets export + sidecar CSVs -> normalized CSVs, with an unresolved report
  enrich_comics.py Metron backfill: dates, covers, label proposals, story titles, credits
  views.sql        every formula column from the workbook, as Postgres views
  load.ps1         psql loader for Windows, idempotent
  load.sh          the same loader for WSL, Git Bash, macOS, Linux
  data/            workbook exports (Comics.xlsx, Books.xlsx) and sidecar CSVs:
                   volume_map, cover_dates, issue_details, issue_credits,
                   label_review, why_review
  rebuild.ps1      drop, migrate, extract, load, verify — until cutover (+ rebuild.sh)

src/
  db/schema.ts     every table; catalog and progress apart, one user (D-91)
  db/*-queries.ts  every read the UI performs, one module per subject
  db/*-writes.ts   every insert and update, one module per subject
  app/             the pages and API: comics, books, watch, music, shared screens

.claude/           /verify skill, schema-reviewer subagent
.github/workflows/ CI and nightly pg_dump backup
```

---

## Stack

Next.js 16 · Postgres on Neon · Drizzle · Vercel Hobby · plain CSS.
**$0/month.**

## Quick start

The full version with verification steps is `docs/START-HERE.md`. The short form:

```powershell
Copy-Item .env.example .env; notepad .env
npm install
npm run rebuild -- -Yes      # migrate, extract, load, verify
npm run dev
```

macOS, Linux, or WSL: `py` → `python3`, and `npm run rebuild` → `bash etl/rebuild.sh --yes`.

## Three things not to get wrong

1. **The app is the record for books** since the books cutover (1.26,
   2026-12-02); `Comics.xlsx` is still the record for comics, until 1.28. Never
   set `LEDGER_LIVE` back to `false` in `.env.live`: it is what keeps a rebuild
   or a full load off production.
2. **Do not cut over from Sheets before Phase 1 finishes.** Bulk entry has to
   exist, or adding a run is slower than the spreadsheet.
3. **Never let a deploy auto-migrate.** There is no undo.
