---
id: TASK-167
title: 1.9b Where you are in a book: words left on In flight
status: Draft
depends_on: []
size: M
model: opus
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-167 — 1.9b Where you are in a book: words left on In flight

## Goal

A book you're reading remembers how far into it you are, and its In flight row shows the words you have left instead of the whole word count.

## Context

- Roadmap: `docs/05-roadmap.md` § 1.9b (its **Check** is AC-1, verbatim; the Check is still *proposed*: the owner agrees it by merging or edits it first).
- Owner, 2026-11-30, at 1.31's walk of the Owner checklist (TASK-115): "create a task for this", answering *Books' reading position* (from TASK-017, 1.9, PR #117) under *Decisions waiting on you* in `docs/OWNER-CHECKLIST.md`.
- Roadmap 1.9's Books In flight column says *with words left*; its *From TASK-017* note says `book_status` holds no reading position, so In flight shows the word count.
- **Open question for the plan:** where the position lives: a page or a percent on `book_status`, or a log of reading sessions (which 6.12's timer would also write). Either is a schema change: stop and ask before adding a column (CLAUDE.md). Read state lives on a progress table, never on `books` (hard rule 3), with no `user_id` (D-91); words left is derived in `etl/views.sql`, never stored (hard rule 2).
- **Open question for the plan:** whether a listen (1.23) gets a position in minutes here too.
- Schema and UI together: under `workflow.splitPolicy` `split`, the plan may split this into the position (schema, its write) and the In flight row.
- Rules: `.claude/rules/schema.md`, `.claude/rules/ui.md`; the UX floor (`docs/04-design.md` § 10).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first) in the browser (0.11) at 390px, light and dark: a book Reading with a word count, its position set to 40% through the app, shows words left equal to 60% of its word count on its In flight row (`/books/status?tab=inflight`), and after the position moves to 75% it shows 25%; the position survives a reload; a Reading book with no position still shows its word count; axe passes.

## Out of scope

- 6.12's reading-session timer, even if the position becomes a session log.
- Any position for comics: a run's resume pointer (1.6) already says where you are.

## Files likely touched

- `src/db/schema.ts`, a `drizzle/` migration: the position (after the owner's yes)
- `etl/views.sql`: words left, derived
- `src/app/books/status/page.tsx`: the In flight row
- the control that sets the position (the plan decides where)
- `test/e2e/…`: AC-1

## Verification

- Automated: a browser spec for AC-1 at 390px, light and dark; a vitest for the derived words left.
- Manual: set a Reading book's position, reload → expected: its In flight row shows the words left.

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
