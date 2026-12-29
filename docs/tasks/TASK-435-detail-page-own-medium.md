---
id: TASK-435
title: 6.44 A detail page loaded directly shows its own medium
status: Ready
depends_on: []
size: S
model: sonnet
autonomy: unattended
ui: true
lane: pilot
merge: 2
plan_status: none
planned_at_commit:
---

# TASK-435 — 6.44 A detail page loaded directly shows its own medium

## Goal

Opening a link to a book shows the books navigation, whatever you looked at last.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.44 (M21). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The function:** `mediumOf` (`src/lib/last-medium.ts`) reads the path's first segment. The bars, `ShellFrame.tsx` and `items.ts` all ask it, so one change reaches them all.
- **The other detail routes**, checked on `main` at `43e31874`: every one is under `/comics`, `/books`, `/watch` or `/music` but `/book/[id]`. The pages that span media (`/inbox`, `/parked`, `/progress`, `/settings`) have no medium, on purpose.
- **It changes the cookie too:** `src/proxy.ts` writes `ledger_medium` from the same function, so opening a book now makes Books the medium used last. That is what the cookie means (R1-13); a prefetch still writes nothing.
- A book's sheet opened over another screen has the path `/book/{id}` as well: over a comics page the bars turn to Books while it is open.
- Rules: `.claude/rules/ui.md`; D-178.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: `mediumOf("/book/x")` is `books`, and each detail route
outside `/comics`, `/books` and `/watch` answers its own medium; in the
browser (0.11) at 390 and 1280px, `/book/{id}` loaded with no
`ledger_medium` cookie shows *Books* in the bar and the sidebar.
- [ ] AC-2: `mediumOf` answers null for `/inbox`, `/parked`, `/progress`, `/settings`, `/settings/calibre`, `/bookish/x` and `/`.
- [ ] AC-3: Given `ledger_medium=comics`, a visit to `/book/{id}` answers with the cookie set to `books`; a request with a prefetch header sets nothing.
- [ ] AC-4: A test walks `src/app` and fails when a detail route outside every medium's path has no medium.
- [ ] AC-5: The bar, the rail and the sidebar on `/book/{id}` meet the UX floor (`docs/04-design.md` § 10): the current item is marked and named; screenshots at each `ui.viewports` width.

## Out of scope

- Which screen is marked inside Books for a book's page, beyond what `currentItem` does today.
- *Start on* (6.25).

## Files likely touched

- `src/lib/last-medium.ts`
- `test/nav-items.test.tsx`, `test/e2e/shell.spec.ts`

## Verification

- Automated: `mediumOf`'s cases and the route walk under `npm test`; the two widths in `test/e2e/shell.spec.ts`.
- Manual: clear the site's cookies but the session's, open a book's link → expected: *Books* in the bar.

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
