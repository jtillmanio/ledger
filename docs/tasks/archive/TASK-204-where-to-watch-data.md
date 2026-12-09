---
id: TASK-204
title: 8.9 Refresh shows (2 of 3) — where to watch: the providers snapshot and its refresh
status: Done
depends_on: [TASK-183]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 9fb2aec9
---

# TASK-204 — 8.9 Refresh shows (2 of 3) — where to watch: the providers snapshot and its refresh

## Goal

Where each film or show streams, rents or sells in the US is kept as a dated snapshot, refreshed per title or in bulk only when you ask.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.9 Refresh shows: new seasons and where to watch (M24). Feature F-54. Its **Check:** is AC-1, verbatim.
- D-74 (reverses *Out: where-to-stream availability*). **Split, 2 of 3.**
- **Stop and ask at plan time** for the table: `title_providers(title_id, region, provider, kind IN ('flatrate', 'free', 'ads', 'rent', 'buy'), fetched_at)`, region US, primary key `(title_id, region, provider, kind)` (`docs/03-data-model.md` § 4.2). It goes in `src/db/export-tables.ts` (the entry; hard rule 7). No `user_id` (D-91).
- **From** `/{movie|tv}/{id}/watch/providers` (a call added to `src/lib/tmdb.ts`; JustWatch's data). A refresh replaces the title's rows for the region in one transaction and stamps `fetched_at`. Per title (*Check where to watch*) or in bulk (*Refresh where to watch · 40 titles*), within TMDB's rate; a bulk refresh reports how many it did and stops cleanly at the rate.
- Decisions: D-74, D-91; data model 2.20. Rules: `.claude/rules/schema.md`.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, with recorded fixtures: a provider refresh replaces that title's rows and stamps `fetched_at`. TASK-203 proves new seasons, TASK-205 the filter and the attribution; TASK-205's merge ticks 8.9):
with recorded fixtures:
  - a show TMDB now lists with 3 seasons, where 2 were stored, gains one
    `seasons` row, keeps its season statuses, and goes from `caught_up` to
    `watching`;
  - a provider refresh replaces that title's rows and stamps `fetched_at`;
  - the *Netflix* filter shows only titles whose latest snapshot lists Netflix;
  - no page render calls TMDB, and the JustWatch attribution renders.
- [x] AC-2: Given a title with a stored Netflix row from 40 days ago and a fixture now listing Max (`flatrate`) and Apple TV (`rent`), a refresh leaves exactly those two rows with today's `fetched_at`.
- [x] AC-3: Given a fixture with no US providers, the refresh leaves the title no provider rows and a record that it was checked (how an empty answer is recorded is the plan's).
- [x] AC-4: `title_providers` carries no `user_id` and is in `src/db/export-tables.ts`.

## Out of scope

- Showing providers, the *Where to watch* filter and JustWatch's attribution (TASK-205).
- Regions other than the US.

## Files likely touched

- `src/db/schema.ts`, `drizzle/0043_*` — the table, if approved
- `src/db/export-tables.ts`
- `src/lib/tmdb.ts` — `/watch/providers`
- `src/db/writes.ts`, `src/app/api/watch/providers/route.ts` (new) — per title and bulk
- `test/where-to-watch.test.ts` (new), `test/fixtures/tmdb-providers-*.json` (new)

## Verification

- Automated: `test/where-to-watch.test.ts`, `test/export-tables.test.ts`.
- Manual: None beyond the tests: no screen yet.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- TASK-205 needs the route's shapes, the check table as the snapshot's date (an empty snapshot is dated too), and the soft-delete filter on every reader of `title_providers` (schema review R1) → docs/tasks/TASK-205-where-to-watch-screen.md § Context
- Candidate decision: each refresh is recorded in `title_provider_checks`, not a `titles` column or a sentinel row; an answer with no `results` empties nothing → docs/OWNER-CHECKLIST.md § Approvals from follow-ups (queued; `workflow.decisions` is `propose`)
- The single-title refresh still lets a failed save throw (a title hard-deleted mid-refresh answers 500, writing nothing; schema review R2) → not tracked: the app only soft-deletes, so only a hand `DELETE` races it, and nothing is written
- `docs/06-tasklist.md`'s entity table still says `title_providers | 8.9 (proposed)` → not tracked: its `(proposed)` markers lag for 8.1 and 8.6 too (built in 0043); a `/milestones --coverage` pass refreshes the table as a whole

## Plan

Approved by the owner 2026-12-09 ("approve plan with recommendations"): the table as data model § 4.2,
and the recommended record of a check, a second table rather than a `titles` column.

**Steps**
1. Schema: `title_providers(title_id → titles ON DELETE CASCADE, region DEFAULT 'US', provider, kind
   CHECK IN ('flatrate', 'free', 'ads', 'rent', 'buy'), fetched_at NOT NULL, PK (title_id, region,
   provider, kind))` as § 4.2, and `title_provider_checks(title_id → titles ON DELETE CASCADE, region
   DEFAULT 'US', fetched_at NOT NULL, PK (title_id, region))`: when a title's snapshot was last taken,
   written on every refresh, so an empty answer is recorded (AC-3). No `user_id` (D-91). Chosen over
   a `titles.providers_fetched_at` column: `titles` stays TMDB's detail read (its own `fetched_at`),
   the record carries the region as the rows do, and TASK-205 reads one date per snapshot.
   Migration `0049_title_providers` (0048 until the rebase on 5.38c's migration) (`npm run db:generate`); it only adds tables, so no down file.
2. `src/db/export-tables.ts`: both in `CATALOG_TABLES`. The table lists pinned in
   `test/watch-schema.test.ts` and `test/comics-load.test.ts` (every table is placed) gain both.
3. `src/lib/tmdb.ts`: `toProviders(body, region)` parses `results[region]` into `{ provider, kind }`
   rows (the five kinds only, each pair once, provider by name), and `readProviders(kind, tmdbId)`
   reads `/{movie|tv}/{id}/watch/providers`, answering TMDB's failures as `readTitle` does.
4. `src/db/watch-providers.ts` (new; the watch writes live in their own modules, not `writes.ts`):
   `saveProviders(titleId, region, rows)` deletes the title's rows for the region, inserts the new
   ones and upserts its check, all stamped with one `now()`, in one transaction.
   `refreshProviders(titleIds)` reads the live titles (`deleted_at IS NULL`), asks TMDB ten at a
   time (TMDB allows about 50 a second), saves each answer, and stops at the first 429: it answers
   `{ refreshed, failed, remaining, retryIn? }`. A failed or rate-limited title keeps its old rows.
5. `src/app/api/watch/providers/route.ts` (new), POST inside the gate, never a render:
   `{ titleId }` → `{ ok, titleId, fetchedAt, providers }`, or 404 (no such live title) and TMDB's
   failures through `failureStatus` (429 with `Retry-After`, 404, 502, 503), writing nothing;
   `{ titleIds }` (1–50) → `{ ok, total, refreshed, failed, remaining, retryIn? }`.
6. Docs: `docs/03-data-model.md` § 4.1's 8.9 row and § 4.2's note say what was built.

**Files**: `src/db/schema.ts`; `drizzle/0049_title_providers.sql` + `drizzle/meta/*` (generated);
`src/db/export-tables.ts`; `src/lib/tmdb.ts`; `src/db/watch-providers.ts` (new, not in the list:
replaces `writes.ts`); `src/app/api/watch/providers/route.ts` (new); `test/where-to-watch.test.ts`,
`test/fixtures/tmdb-providers-max-appletv.json`, `test/fixtures/tmdb-providers-none.json` (new);
`test/watch-schema.test.ts`, `test/comics-load.test.ts` (pinned table lists; not in the list);
`docs/03-data-model.md` (not in the list).

**Test strategy** (`test/where-to-watch.test.ts`, TMDB a stubbed fetch, TEST database)
- AC-1 (provider line): "a provider refresh replaces that title's rows and stamps fetched_at".
- AC-2: "a Netflix row from 40 days ago becomes exactly Max (flatrate) and Apple TV (rent), today".
- AC-3: "an answer with no US providers leaves no rows and a check stamped today".
- AC-4: "title_providers has no user_id and is exported" (information_schema + `CATALOG_TABLES`);
  `test/export-tables.test.ts` already fails on a table left out.
- Also: a TMDB failure leaves the old rows and check as they were; a bulk refresh stops at the first
  429 and reports how many it did and which remain; a soft-deleted title is not refreshed; the parse
  keeps only the five kinds and each pair once.

**Risks**: a bulk refresh of 50 within one function's time (10 in parallel, 10 s timeout each); TMDB's
providers answer has no `US` key when a title streams nowhere (AC-3's fixture).

**Size**: 12 files counting generated meta, tests and fixtures; schema and API, no UI; already a third
of a split, so kept whole.

## Review log

_Filled by /implement-task. One line per round._

Verify R1 PASS | CI R1 PASS | Spec R1 APPROVE | Schema R1 APPROVE (3 MINOR: 1 fixed, 1 accepted as sound by reading, 1 to TASK-205) | Verify R2 PASS | Audit R1 PASS | Schema R2 APPROVE | Spec R2 APPROVE

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 2
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
