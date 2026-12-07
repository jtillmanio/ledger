---
id: TASK-186
title: 8.3 Lists and season progress (1 of 5) — status at title and season level, the watch log and rewatches
status: Review
depends_on: [TASK-182]
size: M
model: opus
autonomy: attended
ui: false
plan_status: approved
planned_at_commit: 5650fe85
---

# TASK-186 — 8.3 Lists and season progress (1 of 5) — status at title and season level, the watch log and rewatches

## Goal

You can set a film's or a season's status, date and rating, and a show's rating, and every time you mark something watched it is logged, rewatches included, while a show's own state stays worked out from its seasons.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.3 Lists and season progress (M23). Feature F-51. Its **Check:** is AC-1, verbatim.
- **Split, 1 of 5** (`workflow.splitPolicy: split`: status writes and a log, a list with facts, six filters, saved views with tables of their own, and the views' screen are data, API and UI several times over). This part is the writes. TASK-187 draws the list, TASK-188 the filters, TASK-189 stores saved views, TASK-190 draws them and ticks 8.3.
- **The writes** follow books' (`saveBookStatus`, `undoBookStatus` in `src/db/writes.ts`; `src/components/useBookWrite.ts`): one route for a title or a season (`/api/watch/status`), answering an undo payload. A film takes `to_watch | watching | watched | dropped`, a season `to_watch | watching | watched` (never dropped or parked: `season_status_status_check`, D-213; corrected at the plan gate); a show's own row takes only a rating, notes and `dropped` (2.5b, 2.20: never `watched` or `watching`). A show's rating is set at show level, and each season keeps its own (the entry). Parking is 8.8's (TASK-200).
- **The log** (product § Watch, *rewatch history*): every *watched* mark of a film or a season appends a `watch_events` row; marking something already watched as watched again appends a rewatch whose `rewatch_of` points at the previous event and leaves the status row as it is (as `read_events` is for books, 2.17). Undo removes the event it appended. 8.4's sheets show the history (TASK-191).
- **Dates:** `watched_on` is written as TASK-182's plan settled (proposed: the Eastern day, as books'); confirm at plan time, since it is a date rule.
- Decisions: D-91; data model 2.5b, 2.5c, 2.17, 2.20. Rules: `.claude/rules/schema.md`. Hard rules 2 and 3.
- *From TASK-182 (8.1, PR #421):* `season_status.started_on` exists for 8.7's *Paused* (D-213 (3)): write it, the Eastern day, when a season enters `watching`. `watched_on` and `started_on` are `date` columns holding the Eastern day (D-67), NULL when unknown, with no precision column (D-213 (5)). `title_status` carries `kind` (the title's, by a composite foreign key): write it with the row. A show's row takes only NULL, `dropped` or `parked`.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim; this part proves, with `npm test`: marking every season watched flips the show's derived state to `watched` with nothing written to `title_status`; marking one of three gives `watching` with `next_season = 2`; a film with no seasons reports from `title_status`; marking a watched film watched again appends a second `watch_events` row with `rewatch_of` set to the first and leaves one `title_status` row. TASK-187 to TASK-190 prove the rest, and TASK-190's merge ticks 8.3):
test that marking every season watched flips the show's derived state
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
- [x] AC-2: Given a show, setting its own status to `watching` or `watched` answers 400 and writes nothing; setting `dropped` writes it, and its Undo removes it.
- [x] AC-3: Given a season marked watched, its Undo deletes the `watch_events` row the mark appended and restores the prior `season_status`; given a rewatch, its Undo deletes only the rewatch event.
- [x] AC-4: A rating outside the scale the plan names, or a write for a soft-deleted or missing title, answers 400 or 404 and writes nothing.

## Out of scope

- Any screen (TASK-187 onward).
- Parking (8.8, TASK-200) and the sheets' history (8.4, TASK-191).
- Episode tracking (data model 2.5c).

## Files likely touched

- `src/db/writes.ts` — the title and season writes, their undos, the log
- `src/app/api/watch/status/route.ts` (new) — the route
- `test/watch-status.test.ts` (new) — the Check's data clauses and the ACs

## Verification

- Automated: `test/watch-status.test.ts`; `npm run test:no-e2e`.
- Manual: None beyond the tests: no screen yet.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Re-dating a watch (the first or a rewatch) belongs to the history the sheet shows, not to this write: TASK-191 (8.4) edits a watch's day there; with it, schema-review's open question: a row already `watched` with no `watch_events` row (a seed or import) gives its first rewatch `rewatch_of = NULL`. (approved at plan) → docs/tasks/TASK-191-watch-title-sheets.md § Context
- Candidate decision: a watch rating (film, show, season) is 0.5 to 5 in half steps, `null` clears it; anything else is a 400; the day is set at the mark; a season never takes `dropped`. D-3's ranking-only rule stays books'. (approved at plan) → docs/review/decisions.md § D-214
- This task's Context said a season takes `dropped`; the schema's CHECK (D-213) says never. (approved at plan) → docs/tasks/TASK-186-watch-status-writes.md § Context (fixed in this PR)
- *Watched* on something already watched always appends a rewatch, so a double tap would log two watches: the row's control should make a rewatch deliberate; with it, the route's shape and the rating scale for the inline controls. (schema-reviewer, minor) → docs/tasks/TASK-187-watch-list-rows.md § Context
- A rating- or notes-only write on a title or season with no row creates a bare row (a film's `to_watch`, a show's all-NULL); harmless, `show_progress` reads it as no row, and its undo deletes it. (both reviewers, optional) → not tracked: accepted as is; both reviewers called it optional
- Tests comparing against `today()` could flake across Eastern midnight. (spec-reviewer, test-auditor, minor) → not tracked: the same pattern the books suites use, accepted
- An undo carrying a forged parked row with no parked day was a 500, not a 400. (both reviewers, minor) → not tracked: done in this PR (review fix, `validRow`)

## Plan

Approved 2026-12-07 (owner: "approve", questions 1–3 agreed).

**Steps**

1. `test/watch-status.test.ts` first (TEST database; writes and route handlers called directly): the Check's four data clauses and AC-2…AC-4, each failing before the code.
2. `src/db/watch-writes.ts`: `saveWatchStatus(input)` and `undoWatchStatus(change)`, one transaction each.
   - Target: `titleId` (film or show) or `seasonId`. Lock the live title row (`FOR NO KEY UPDATE`, `deleted_at IS NULL`); a season locks its show. Missing or soft-deleted → null (404).
   - Film: `to_watch | watching | watched | dropped`; the row is written with `kind`; `parked_on` cleared whenever the status changes (the CHECK; parking is 8.8's). A film with no row and no status starts `to_watch`.
   - Show: status only `dropped` or `null` (clear the drop), plus rating and notes; `watching`, `watched`, `to_watch` → `RefusedWatch` (400); `watchedOn` on a show → 400.
   - Season: `to_watch | watching | watched`; entering `watching` stamps `started_on` with today's Eastern day.
   - `watched` from anything else: status, `watched_on` and one appended `watch_events` row whose `rewatch_of` is the item's previous watch (books' order: the latest on or before the new day, an undated watch first).
   - `watched` on something already watched: a rewatch only, appended the same way; status and `watched_on` stay as they are (a rating or notes sent with it are written).
   - Dates: `watchedOn` omitted = today, Eastern (D-67); `null` = unknown; a day after today → 400. Only with `watched`. Re-dating a watch is TASK-191's.
   - Rating: 0.5 to 5 in steps of 0.5, `null` clears it; anything else → 400. `notes`: text or `null`.
   - The change: target, the row before (or null), the row as the write left it (`after`), and the event appended (or null).
   - Undo: refuses (409) unless the row is still `after` and the appended event is still the item's newest; then deletes that event and puts the prior row back, or deletes the row the write created.
3. `src/app/api/watch/status/route.ts`: POST `{ titleId | seasonId, status?, watchedOn?, rating?, notes? }` → `{ ok, change }`; DELETE `{ change }` undoes it. 400 malformed or not allowed, 404 missing or soft-deleted, 409 undo after a change; each writes nothing.
4. `verify.full`, then PR, reviews and audit per `.claude/project/implement-task.md`.

**Files**

- `src/db/watch-writes.ts` (new; not in *Files likely touched*): `writes.ts` is ~4,100 lines and these writes share only `Tx` and `today()` with it (as `calibre-sync.ts`, `backfill.ts`).
- `src/app/api/watch/status/route.ts` (new): the route.
- `test/watch-status.test.ts` (new): the tests.

**Test strategy**

- AC-1: `describe("the Check's data clauses")`: every season watched → show `watched`, no `title_status` row; one of three → `watching`, `next_season = 2`; a film with no seasons reports from `title_status`; a rewatch → two events, the second's `rewatch_of` the first, one `title_status` row.
- AC-2: show at `watching` / `watched` → 400, no rows; `dropped` → written, its undo removes the row.
- AC-3: season watched, undo → event gone, prior `season_status` back; rewatch undo → only the rewatch event gone.
- AC-4: rating 0, 5.5, 4.3, "4" → 400; soft-deleted or missing title, missing season → 404; nothing written.

**Risks:** small: no schema change, no UI, the tables are already in the export. Size: 3 files.

## Review log

_Filled by /implement-task. One line per round._

- Verify R1 PASS | CI R1 PASS (aa15cd3e: check, e2e full 1–10/10, tests, Vercel; Claude PR review: no issues)
- Spec R1 APPROVE (notes: forged parked undo a 500; bare rows; today() at midnight) | Schema R1 APPROVE (minors: the same parked pairing; bare rows; double tap logs a rewatch; a watched row with no event; no rewatch-order test)
- Review fixes (validRow holds parked and parked_on together; rewatch-order test) → Verify R2 PASS | CI R2 PASS (0fad2d5f, every area) | Drift R1 merge as-is (0 behind) | Reviewers not re-run: the fixes touch only the route's undo check and the test file, both answering their own notes
- Audit R1 PASS (0fad2d5f: 19 of 19 fail to load without the implementation, pass with it; restoration OK)
- UI: not run (`ui: false`, no UI files)

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2 (both PASS)
- Review rounds: 1 (spec APPROVE, schema APPROVE; minors fixed)
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
