---
id: TASK-389
title: 6.84 A page that can't load, or isn't there, says so and can be tried again (1 of 2) — *Try again* asks again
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

# TASK-389 — 6.84 A page that can't load, or isn't there, says so and can be tried again (1 of 2) — *Try again* asks again

## Goal

When a page couldn't read its data, pressing *Try again* asks for it again, and the page comes back as soon as the data can be read.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.84 (M21; screen audit, batch A). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 1 of 2** (`workflow.splitPolicy: split`: 27 files change here, by one word each). TASK-390 adds the pages that are missing and ticks 6.84.
- **The finding:** SA-92, `docs/review/screen-audit.md` § *Every screen*. Checked on `main` at `ef0dad9f`: all 27 `error.tsx` files under `src/app` take `reset`, none takes `retry`.
- **Next's guide:** `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md` § *retry* and § *reset*. `retry` has been stable since 16.3; check the installed version first.
- **Five test files hand these pages a `reset`** and change with them: `test/calibre-page.test.tsx`, `test/collection-page.test.tsx`, `test/e2e/calibre-page.spec.ts`, `test/e2e/parked-review.spec.ts`, `test/e2e/progress.spec.ts`. Grep for others.
- Two of the 27 are sheets' (`src/app/@modal/`): there *Try again* has to bring the sheet back, not the page behind it.
- `retry` needs the connection as well as the database. With no connection it fails the same way and the page stays (SA-96 is roadmap 6.107).
- TASK-231 and TASK-311 (Ready) each add an `error.tsx`: whichever lands later uses `retry`.
- Rules: `.claude/rules/ui.md`; UX floor `docs/04-design.md` § 10.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves the first half of its `npm test` sentence, TASK-390 the rest):
(proposed; the owner agrees it by merging or edits it first)
`npm test` presses *Try again* on every `error.tsx` under `src/app` and fails
for one that doesn't call `retry`; it also fails for a page with no error page
at or above it. In the browser (0.11) at 360 and 1280px, light and dark: with a
read made to fail, `/comics`, `/books` and `/inbox` each keep the navigation and
show *Couldn't load …* and *Try again*, which brings the page back once the read
works; a wrong address, and a run that doesn't exist, show the app's own page
with one link back; axe passes.
- [ ] AC-2: `npm test` finds every `error.tsx` under `src/app` by itself, presses its *Try again* and sees `retry` called once and `reset` never. A new `error.tsx` that calls `reset` fails it, naming the file.
- [ ] AC-3: Given `/parked` whose read failed, when the read works again and *Try again* is pressed, then the list is drawn without a browser reload (seen in a browser, on a build or in `npm run dev`).
- [ ] AC-4: The words, the grey `×` and the button's look are unchanged on all 27 pages, and the button still meets the UX floor (`docs/04-design.md` § 10): a real button, 24px or taller, focus ring visible.

## Out of scope

- New error or not-found pages (TASK-390).
- Where focus goes once the page is back (roadmap 6.106).
- Sheets whose code can't be fetched (roadmap 6.107).
- One shared error component for all 27, unless the plan shows it is the smaller change.

## Files likely touched

- every `error.tsx` under `src/app` (27)
- a vitest file that finds and presses them (new, or in `test/loading-states.test.tsx`)
- the five test files named in Context

## Verification

- Automated: the vitest test over every `error.tsx`; the five changed test files.
- Manual: in `npm run dev`, make Parked's read throw, open it, take the change out and press *Try again* → expected: the list.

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
