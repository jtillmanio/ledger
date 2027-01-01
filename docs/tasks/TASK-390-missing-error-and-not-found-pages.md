---
id: TASK-390
title: 6.84 A page that can't load, or isn't there, says so and can be tried again (2 of 2) — the error and not-found pages that are missing
status: Ready
depends_on: [TASK-389]
size: M
model: sonnet
autonomy: attended
ui: true
lane: shell
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-390 — 6.84 A page that can't load, or isn't there, says so and can be tried again (2 of 2) — the error and not-found pages that are missing

## Goal

A dashboard that can't read its data, or an address that doesn't exist, keeps the app around it and says plainly what happened, with one way on.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.84 (M21; screen audit, batch A). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Split, 2 of 2.** TASK-389 makes *Try again* work; this part copies the result and ticks 6.84.
- **The findings:** SA-01 and SA-02, `docs/review/screen-audit.md` § *All comics screens*. Checked on `main` at `ef0dad9f`: no `not-found.tsx`, no `global-error.tsx`, and no `error.tsx` at `src/app/`, `comics/`, `books/`, `inbox/` or `settings/`.
- **Pages with no error page at or above them:** `/comics`, `/comics/runs`, `/comics/[runId]`, its `add`, `/comics/status`; `/books`, `/books/list`, `/books/status`, `/books/add`; `/inbox`, `/settings`. `/login` is outside the app and may be left out by name.
- **Proposed, for the plan gate:** an `error.tsx` each in `comics/`, `books/`, `inbox/` and `settings/`, so the line names what didn't load (*Couldn't load your comics.*), and none at the root. Copy `src/app/progress/error.tsx`.
- **The navigation survives on its own** once an error page sits below the layout: `InboxCount` and `LastRun` (`src/components/nav/`) catch a failed read and draw nothing. The audit saw it go because nothing below the layout caught the page's failure.
- **One not-found page** at `src/app/not-found.tsx` also answers every `notFound()` (a run, book, title or shelf that was removed). It is an empty slate (`src/components/EmptySlate.tsx`): a title, one line, one link to `/`, which opens the medium last used. Four sheets under `src/app/@modal/` call `notFound()` as well: the plan says what is drawn there.
- Nothing in `design/mockups.html` draws either page: they follow § 10's *The states look the same everywhere*.
- The browser tests of an error page so far draw it by hand into a loaded page. AC-1 needs a read that fails: one that takes a table away from the shared test database would break specs running beside it. Settle how at the plan gate.
- **Browser time:** a PR fails for adding more than 1 minute (D-277).
- Rules: `.claude/rules/ui.md`; Hard rule 6 (nothing red).
- *Settled in the lanes PR, so don't ask again:* an `error.tsx` each in `comics/`, `books/`, `inbox/` and `settings/`, none at the root. Neither page needs a drawing: they follow § 10 and the components named above. How the test makes a read fail is the plan's to choose, never by changing a table other specs read.
- *From TASK-389 (6.84, PR #756):* every `error.tsx` now takes `retry`. Start a new one from `src/app/progress/error.tsx`. `test/error-pages.test.tsx` finds it by itself, and AC-1's list of pages with no error page goes in that file. `test/e2e/error-pages.spec.ts` (`// @area: shared`) shows how to make a real read fail through the spec's own row. A new browser spec also needs a line in `test/e2e/shard-times.json`, or the shard-balance test fails.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test` presses *Try again* on every `error.tsx` under `src/app` and fails
for one that doesn't call `retry`; it also fails for a page with no error page
at or above it. In the browser (0.11) at 360 and 1280px, light and dark: with a
read made to fail, `/comics`, `/books` and `/inbox` each keep the navigation and
show *Couldn't load …* and *Try again*, which brings the page back once the read
works; a wrong address, and a run that doesn't exist, show the app's own page
with one link back; axe passes.
- [ ] AC-2: `npm test` lists every `page.tsx` under `src/app` with no `error.tsx` at or above it, and passes only when that list is empty but for pages excused by name.
- [ ] AC-3: Given a wrong address inside comics (`/comics/nope`) and one outside every medium (`/nope`), then each answers 404 with the app's navigation, one `<h1>`, a `<main>`, and one link that opens a dashboard.
- [ ] AC-4: Given `/comics` whose read fails, then the thumb bar or sidebar is still there and its *Books* link works.
- [ ] AC-5: The new pages meet the UX floor (`docs/04-design.md` § 10): the page's own background in both themes, text contrast, a real button or link 24px or taller, nothing red; screenshots at each `ui.viewports` width.

## Out of scope

- *Try again* on the 27 pages that exist (TASK-389).
- Which loading blocks show first (roadmap 6.108).
- Sheets whose code can't be fetched (roadmap 6.107).

## Files likely touched

- `src/app/not-found.tsx` (new)
- `src/app/comics/error.tsx`, `src/app/books/error.tsx`, `src/app/inbox/error.tsx`, `src/app/settings/error.tsx` (new)
- TASK-389's vitest file, and one browser spec

## Verification

- Automated: the vitest list of pages without an error page; the browser spec with axe at 360 and 1280px.
- Manual: in `npm run dev`, open `/comics/nope` on a phone width → expected: the app's page and one link back.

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
