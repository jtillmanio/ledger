---
id: TASK-349
title: 6.60 The stylesheet loses what nothing uses
status: Ready
depends_on: []
size: M
model: opus
autonomy: attended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-349 — 6.60 The stylesheet loses what nothing uses

## Goal

The stylesheet and the colour checker hold only what the app draws. Nothing looks different.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.60 (M21). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- Findings: `docs/review/tech-debt.md` § TD-36, TD-61. Line numbers there are at `4841daae`: find each place by name.
- *Owner, 2026-12-25:* marked Ready, and to be built from Claude's own plan, on a branch off the tech debt branch. The plan is in the PR.
- `src/app/globals.css`; `scripts/check-tokens.mjs` (`ALIASES`, `PAIRS`, `FILLS`); `test/e2e/covers.spec.ts:263`.
- `docs/04-design.md` and `.claude/rules/ui.md` say the names stay: change those lines.
- Other classes that look unused belong to open telescope and dashboard entries (2.4, 2.5b, 2.6, 2.12): leave them.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm run test:tokens` and `npm test` pass, and a test fails when `globals.css`
holds `.prov`, `.row.dim`, `.bdg.dg`, `.tag .sq`, `.pacecard`, `.capnum`,
`.capbar` or `.leg`, or defines `--paper`, `--paper-sunk`, `--mark`, `--held`
or `--step`.
- [ ] AC-2: Every pair the checker tests today is still tested, once.

## Out of scope

- Joining rules that share a body.

## Files likely touched

- `src/app/globals.css`
- `scripts/check-tokens.mjs`, `test/check-tokens.test.ts`
- `docs/04-design.md`, `.claude/rules/ui.md`
- `test/e2e/covers.spec.ts`

## Verification

- Automated: the new or changed tests fail on the code before this task; `npm test`.
- Manual: none needed beyond reading the PR, unless its plan says otherwise.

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
