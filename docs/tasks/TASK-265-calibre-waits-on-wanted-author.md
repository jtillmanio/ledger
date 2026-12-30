---
id: TASK-265
title: 4.10 A Calibre book by an author you're waiting on waits for a look
status: Ready
depends_on: [TASK-263]
size: M
model: opus
autonomy: attended
ui: true
lane: calibre
merge: owner
plan_status: none
planned_at_commit:
---

# TASK-265 — 4.10 A Calibre book by an author you're waiting on waits for a look

## Goal

When a book arrives in Calibre by an author whose upcoming book you're waiting for, and its title doesn't match, the sync asks whether it's that book instead of quietly creating a second copy.

## Context

- Roadmap: `docs/05-roadmap.md` § 4.10 (M16). Its **Check:** is AC-1, verbatim. Owner, 2026-12-16 (D-235); not a cutover gate.
- **The gap:** `src/lib/calibre-match.ts` matches by Calibre id, then exact title and author after `cleanKey`; it proposes only a near spelling (same author, `trigramSimilarity` ≥ `SIMILAR_AT` 0.5, or `subtitled`) or the same title under another author. A wanted book whose title changed before release, or arrives as *Title (Series, Book 5)*, is neither, so `planRun` (`src/db/calibre-sync.ts`) plans `create`; the wanted book stays on Coming out under *Out now*.
- **D-235:** in `planRun`, a record planned `create` whose author (any of `rec.authors`, after `cleanKey`) has a wanted book released on or before 30 days after the run's Eastern day (`today()`, `src/lib/finish-date.ts`, D-67) waits instead, kind `maybe wanted` (or similar), proposing the wanted book with the highest `trigramSimilarity` to the record's title, then the earliest `release_date`. A stored `separate` (`calibre_decisions`) creates it, as `separate` already does for proposals. "Wanted" is `wantedReleases`' definition (`src/db/shared-queries.ts`: live, a `releases` row, no `book_status` row); `releases.release_date` is text, compared as text (5.7).
- **The matcher stays pure and unchanged:** `calibre-match.ts` is held to `etl/calibre.py` by `test/fixtures/calibre-match.json`; the extract no longer matters after the books cutover, so the rule lives in the sync's plan only. `loadLedger` reads the wanted books with the Ledger (both the lookup pass and the transaction's pass run `planRun`, so both must see them).
- **Deciding:** `decideCalibrePair` (`src/db/calibre-writes.ts`) and `POST /api/calibre/decide` already take any held Calibre id; the next sync's `mergeInto` path matches the record to the wanted book (`renamed: true`), which then takes the id, Calibre's spelling, and `unlisted` (5.7b) or Read (4.9, TASK-264).
- **The page:** `WAITING_WORDS` (`src/lib/calibre-log.ts`) gains *Maybe the book you're waiting for:*; the decidable kinds (`DECIDABLE`, or wherever TASK-263 moved them) gain it, so the Calibre page offers *Merge* / *Keep separate* and TASK-263's Inbox row counts it as decidable.
- Design: `design/mockups.html` `data-id="calibre"` (the *Waiting* section); `ui.redrawFiles` lists it, so the frame gains one entry of the new kind.
- Size: data (the plan) and UI (one wording, one set entry, the frame). Kept whole: ten files, but the UI part is too small to stand alone, and the sync can't hold a kind the page can't word or decide.
- TASK-264 (4.9) also edits `src/db/calibre-sync.ts`; whichever merges second rebases.
- Decisions: D-35, D-67, D-87, D-89, D-133, D-185, D-235.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): with the test database and today 2026-12-16, a wanted book *Book
Three* by an author, releasing 2026-12-20, and a payload with *The Hollow
Crown* by the same author: the run creates no book for it and lists it under
*Waiting* as *Maybe the book you're waiting for: Book Three*, with *Merge* and
*Keep separate*. *Merge*, then a sync: *Book Three* is renamed *The Hollow
Crown*, takes the Calibre id, is Unlisted and has left Coming out. *Keep
separate*, then a sync: *The Hollow Crown* is created Unlisted and *Book
Three* stays on Coming out. With the wanted book releasing 2027-03-01, or
undated, the first sync creates *The Hollow Crown* as today. 4.8's Inbox row
counts the waiting entry. At 360px axe reports no violation.
- [ ] AC-2: Given two wanted books by that author, both due by 2027-01-15, the entry proposes the one whose title is closer to the record's by trigram similarity; given equal similarity, the earlier release date.
- [ ] AC-3: Given a record that matches, or is a near spelling or same title of, some Ledger book, the result is today's (matched or held under its existing kind), whatever wanted books its author has.
- [ ] AC-4: `test/calibre-match.test.ts` and `test/fixtures/calibre-match.json` pass unchanged (the matcher is untouched).
- [ ] AC-5: `design/mockups.html` `calibre` draws one *Maybe the book you're waiting for* entry in *Waiting*, and `design/mockups-index.md` § `calibre` names it with 4.10.
- [ ] AC-6: The Calibre page with the new entry meets the UX floor (`docs/04-design.md` § 10. The UX floor): the buttons are real buttons named for their books, 44px at 360px, text contrast 4.5:1 in both themes, no `--danger` colour.

## Out of scope

- Matching an author written *Last, First* as *First Last* (D-235: its own question).
- Holding for an undated wanted book or one due later than 30 days.
- Any change to `src/lib/calibre-match.ts` or `etl/calibre.py`.
- 4.9's read handling (TASK-264) and 4.8's Inbox row itself (TASK-263).

## Files likely touched

- `src/db/calibre-sync.ts` — `loadLedger` (the wanted books), `planRun` (the hold), the `Waiting` kind
- `src/lib/calibre-log.ts` — `WAITING_WORDS`
- `src/app/settings/calibre/page.tsx` (or where TASK-263 put the decidable kinds) — the new kind is decidable
- `design/mockups.html`, `design/mockups-index.md` — the `calibre` frame
- `.claude/rules/schema.md` — the held pairs gain D-235's kind
- `test/calibre-sync.test.ts` — AC-1's sync half, AC-2, AC-3
- `test/calibre-page.test.tsx` — the entry's words and buttons
- `test/e2e/calibre-page.spec.ts` — AC-1's browser half, AC-6

## Verification

- Automated: `test/calibre-sync.test.ts` on the test database (AC-1 to AC-3, today pinned); `test/calibre-match.test.ts` unchanged (AC-4); `test/calibre-page.test.tsx`; `test/e2e/calibre-page.spec.ts` at w360 (axe, 44px).
- Manual: in `npm run dev`, give a wanted book a release date this week, add a differently titled book by its author to Calibre, run `npm run calibre:sync` against dev → Settings → Calibre lists *Maybe the book you're waiting for*; *Merge*, sync again → the wanted book carries Calibre's title and is gone from Coming out.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
