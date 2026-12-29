---
id: TASK-329
title: 6.40 The screen script prints the whole screen it is asked for
status: Ready
depends_on: []
size: S
model: sonnet
autonomy: unattended
ui: false
lane: pilot
merge: 2
plan_status: none
planned_at_commit:
---

# TASK-329 — 6.40 The screen script prints the whole screen it is asked for

## Goal

Asking for any mockup screen by its id prints that screen, all of it and nothing before it.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.40 (M21; from TASK-179, PR #408). Feature F-03. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Half of it is done.** PR #551 fixed where a screen ends: both scripts now stop at the first `</section>` that starts its line, so `bdash` and `home` print whole. `test/screen-script.test.ts` came with it.
- **What is left** (`screen.sh` run on the ids 2026-12-25; `screen.ps1` finds its start the same way): both scripts start at the first line that holds `data-id="<id>"`. The mockup's stylesheet names `status`, `follow`, `finishoffer` and `thisorthat` before their sections, so those four print CSS first. The other 68 start right.
- **`home` is `<section class="screen on" data-id="home">`**, the one screen with a second class. The Check's opening tag means the screen's own `<section>`, whatever other class it carries.
- **Every id, not a sample.** The test runs three ids today and starts a process for each. 72 PowerShell starts per run would slow `npm test` for everyone: read the ids from the mockup and print them all from one process per script.
- On Windows the test skips `screen.sh` (a bare `bash` may be the WSL launcher), so CI's Linux run is its gate. Run it by hand in Git Bash too.
- Architecture: `docs/02-architecture.md` § 8. Testing strategy. `scripts/lib/mockups-index.mjs` (`screenRanges`) already finds each screen's lines, and is a second opinion for the test.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: for every screen id in `design/mockups.html`, both scripts'
output starts at that screen's `<section class="screen" data-id="<id>">`
and ends at that section's own closing tag; an unknown id exits 1.
- [ ] AC-2: Given `status`, `follow`, `finishoffer` or `thisorthat`, the first line printed is that screen's `<section …>` line, and no line of the stylesheet is printed.
- [ ] AC-3: Given an id that only the stylesheet names (a fixture, or an id with no section), both scripts exit 1 with the message that names `design/mockups-index.md`, and print nothing to stdout.
- [ ] AC-4: The ids the test checks are read from `design/mockups.html`, so a screen added later is covered with no edit to the test.

## Out of scope

- Any change to `design/mockups.html` or the ids in it.
- `scripts/task.ps1` and `npm run mockups:index`.

## Files likely touched

- `scripts/screen.ps1`, `scripts/screen.sh`: match the screen's own opening tag
- `test/screen-script.test.ts`: every id, the four that failed, the unknown id

## Verification

- Automated: `test/screen-script.test.ts`.
- Manual: `powershell -NoProfile -File scripts/screen.ps1 status`, then the same with `scripts/screen.sh` in Git Bash → expected: each starts at `<section class="screen" data-id="status">` and ends at `</section>`.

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
