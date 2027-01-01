---
id: TASK-423
title: 6.108 Opening a page fresh shows its own grey blocks
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
lane: shell
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-423 — 6.108 Opening a page fresh shows its own grey blocks

## Goal

A reload or a bookmark shows the shape of the page you asked for from the first moment.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.108 (M21; screen audit, batch Z). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The finding**, SA-97 in `docs/review/screen-audit.md` § *Every screen*, checked on `main` at `ef0dad9f`: these `loading.tsx` files cover pages below them: `books/`, `watch/`, `settings/`, `books/series/`, `books/shelves/`, `books/universes/` and `watch/shelves/`.
- **Pattern to follow:** `src/app/comics/(dash)/`, a route group that holds the dashboard's `page.tsx` and `loading.tsx`, so the address is unchanged (1.8c). `test/loading-states.test.tsx` holds it for comics alone; make it walk `src/app`.
- **More than eight files, on purpose:** each is moved with `git mv` and only its import paths change. Splitting it would leave half the app on the old rule.
- **An `error.tsx` is the other way round:** one above a page is wanted. Leave `watch/error.tsx` and the like where they are, and `books/error.tsx` and `settings/error.tsx` once TASK-390 adds them.
- *From TASK-390 (6.84, PR #757):* `src/app/comics/[runId]/layout.tsx` answers 404 for a run that doesn't exist only because it sits above every loading boundary on that path. Moving `[runId]/loading.tsx` into a group under it is fine; a `loading.tsx` at `src/app/comics/` or `src/app/` would put the status back to 200. `test/e2e/error-pages.spec.ts` checks the status.
- What else names these paths: tests that import a page, `test/ci-scope.test.ts` and its map of paths to areas, the intercepted routes in `@modal/`, and links in the docs.
- Before or with TASK-330 to TASK-332, which compare each skeleton with its screen and import these files.
- Read the route groups and `loading.js` pages in `node_modules/next/dist/docs/` first.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
a test finds no `loading.tsx` above another page than its own, anywhere in
`src/app`; every address opens as before; in the browser (0.11), reloading
`/books/plan`, `/watch/list` and `/settings/calibre` with the database held
never draws the dashboard's or Settings' blocks.
- [ ] AC-2: The walk names the file and the page it covers, and fails on `main` for the seven above.
- [ ] AC-3: `npm run build` lists the same routes as before the change.
- [ ] AC-4: Going from one page to another inside the app still shows the new page's blocks, and a book or film still opens as a sheet over its list.
- [ ] AC-5: The loading states meet the UX floor (`docs/04-design.md` § 10): skeletons at the loaded size; screenshots at each `ui.viewports` width.

## Out of scope

- What any skeleton draws (roadmap 6.39).
- Missing `loading.tsx`, `error.tsx` or `not-found.tsx` files (TASK-390).

## Files likely touched

- `src/app/books/`, `src/app/watch/`, `src/app/settings/`: `page.tsx` and `loading.tsx` into `(dash)` or a like-named group; the four lists the same
- `test/loading-states.test.tsx`, and tests that import a moved page

## Verification

- Automated: `test/loading-states.test.tsx`, `test/ci-scope.test.ts`, `test/e2e/routes.spec.ts`, `npm run build`.
- Manual: reload `/books/plan` on a slow connection → expected: Plan's blocks, never the big cover.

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
