---
id: TASK-255
title: 4.4d The Calibre sync runs nightly
status: Ready
depends_on: []
size: S
model: sonnet
autonomy: unattended
ui: false
plan_status: none
planned_at_commit:
---

# TASK-255 — 4.4d The Calibre sync runs nightly

## Goal

The scheduled Calibre sync runs every night, and a night the PC was asleep or off is made up as soon as it's on again.

## Context

- Roadmap: `docs/05-roadmap.md` § 4.4d The Calibre sync runs nightly (M16; owner intake 2026-12-10). D-224 (5), **amends D-133**'s *once a week*. Depends on 4.4 (done). Feature F-33. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Today:** `scripts/calibre-sync-schedule.ps1` registers one Task Scheduler task, *Ledger Calibre sync*, with `schtasks /Create /SC WEEKLY /D <Day> /ST <Time> /F` (default Sunday 09:00), running itself with `-Run` (`npm run calibre:sync`, logged to `%LOCALAPPDATA%\Ledger\calibre-sync.log`). `-Shortcut` adds the desktop shortcut; `-WhatIf` does nothing; `-Schtasks` names a fake for the test (`test/calibre-sync-schedule.test.ts`), which never touches the real scheduler. The owner's PC shows the task Ready, last run 2026-12-06 09:00 (result 0), next 2026-12-13.
- **The change:** daily at `-Time` (default `03:00`), `-Day` removed, and a missed start runs when the PC is next available. `schtasks /SC DAILY` has no *start when available*, so the plan picks: `schtasks /Create /XML` with `<StartWhenAvailable>true</StartWhenAvailable>` (keeps the `-Schtasks` fake), or `Register-ScheduledTask` with `New-ScheduledTaskSettingsSet -StartWhenAvailable` (needs its own fake). Registering again replaces the task; nothing else runs in the background (D-133 stands).
- **The owner re-registers once:** an Owner checklist item (`docs/OWNER-CHECKLIST.md`), and `docs/COMMANDS.md` and `docs/START-HERE.md` say nightly where they say weekly. The settings' *Last synced* and the dashboard's stale-sync line (*Calibre last synced 9 days ago*, `bdash`) need no change; whether the stale threshold should tighten is a question for the plan.
- Decisions: D-224, D-133. `docs/SERVICES.md` unchanged (no key).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
`npm test` (`test/calibre-sync-schedule.test.ts`, the scheduler faked as
now): registering asks for a daily run at 03:00 set to start when available
after a missed start, `-Time 21:30` asks for 21:30, registering twice leaves
one task, and `-WhatIf` registers nothing; the real scheduler is never
touched by the test.
- [ ] AC-2: `-Day` is no longer a parameter: passing it fails with PowerShell's unknown-parameter error, and the script's help says *nightly*.
- [ ] AC-3: `-Run` still appends `=== <time> npm run calibre:sync` to the log and exits with the sync's exit code (the test's existing case still passes).
- [ ] AC-4: `docs/COMMANDS.md`, `docs/START-HERE.md` and `docs/OWNER-CHECKLIST.md` name the nightly run, and the checklist has an unticked item to re-run the script once.

## Out of scope

- Running the sync anywhere but the owner's PC, or exposing Calibre's server (D-133).
- Changing what a sync reads or writes.
- Running the script against the real Task Scheduler (the owner does that, per the checklist).

## Files likely touched

- `scripts/calibre-sync-schedule.ps1`: daily, start when available, no `-Day`
- `test/calibre-sync-schedule.test.ts`: AC-1 to AC-3
- `docs/COMMANDS.md`, `docs/START-HERE.md`, `docs/OWNER-CHECKLIST.md`: AC-4

## Verification

- Automated: `test/calibre-sync-schedule.test.ts`.
- Manual (owner, after merge): run `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/calibre-sync-schedule.ps1`, then `schtasks /Query /TN "Ledger Calibre sync" /V /FO LIST` → *Schedule Type: Daily*, *Start Time: 3:00:00 AM*.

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
