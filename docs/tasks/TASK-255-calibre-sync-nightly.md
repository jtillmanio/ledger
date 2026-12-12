---
id: TASK-255
title: 4.4d The Calibre sync runs nightly
status: Review
depends_on: []
size: S
model: sonnet
autonomy: unattended
ui: false
plan_status: approved
planned_at_commit: 7a11472a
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

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
`npm test` (`test/calibre-sync-schedule.test.ts`, the scheduler faked as
now): registering asks for a daily run at 03:00 set to start when available
after a missed start, `-Time 21:30` asks for 21:30, registering twice leaves
one task, and `-WhatIf` registers nothing; the real scheduler is never
touched by the test.
- [x] AC-2: `-Day` is no longer a parameter: passing it fails with PowerShell's unknown-parameter error, and the script's help says *nightly*.
- [x] AC-3: `-Run` still appends `=== <time> npm run calibre:sync` to the log and exits with the sync's exit code (the test's existing case still passes).
- [x] AC-4: `docs/COMMANDS.md`, `docs/START-HERE.md` and `docs/OWNER-CHECKLIST.md` name the nightly run, and the checklist has an unticked item to re-run the script once.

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

- `docs/01-product.md` says the sync runs "by hand or weekly" (the brief's Calibre line and B42's row), wrong since D-224 (5): say nightly → docs/01-product.md § Product brief, § The owner's list (approved at plan)
- The dashboard's stale-sync threshold (`STALE_DAYS = 7`, `src/lib/calibre-log.ts`) stays at 7 days with a nightly run: owner, at the plan gate (2026-12-12), so a weekend with the PC off isn't flagged → not tracked: accepted as is by the owner
- `etl/calibre_sync.py`'s docstring said the sync runs "once a week" (spec-reviewer R1) → not tracked: done in this PR (plan revision, owner 2026-12-12)
- The owner re-registers the task once on the PC to replace the weekly one → docs/OWNER-CHECKLIST.md § Actions from follow-ups
- `.claude/rules/schema.md` already says the backfill runs "nightly once 4.4d is built", true once this merges → not tracked: nothing to change

## Plan

Approved 2026-12-12 (owner: "approve"; keep 7 days; battery settings left at the defaults, the PC is a desktop).

**Approach:** `schtasks /Create /XML`, not `Register-ScheduledTask`: CI runs the test under pwsh on Linux, which has no ScheduledTasks module, and the XML keeps the `-Schtasks` fake, so the real scheduler is never touched by a test.

1. `test/fixtures/fake-schtasks.ps1`: answer `/Create /TN <n> /XML <file> /F` (refuse `/XML` with `/SC`, as schtasks does); read the XML and record `schedule` (`DAILY` from a `ScheduleByDay` with `DaysInterval` 1), `time` (`StartBoundary`'s HH:mm), `startWhenAvailable`, `run` (`Command` + `Arguments`). A name already there without `/F` is still refused.
2. Tests first, `test/calibre-sync-schedule.test.ts`, each seen failing for the expected reason:
   - AC-1: the default registration asks for DAILY 03:00 with start-when-available; `-Time 21:30` asks for 21:30; registering twice leaves one task running `…calibre-sync-schedule.ps1 -Run`; `-WhatIf registers nothing` kept.
   - AC-2: `-Day WED` fails with PowerShell's unknown-parameter error ("parameter name 'Day'") and registers nothing; `Get-Help` on the script says *nightly*, never *weekly*.
   - AC-3: the existing `-Run -WhatIf` case kept; a new Windows-only case puts a fake `npm.cmd` (exit 7) first on PATH and `LOCALAPPDATA` in a temp folder: `-Run` appends `=== <time> npm run calibre:sync` to the log and exits 7 (a regression guard; it passes before the change too).
3. `scripts/calibre-sync-schedule.ps1`: drop `-Day`, `-Time` defaults to `03:00`; build the task XML (a daily `CalendarTrigger` whose `StartBoundary` is the next occurrence of `-Time`, so registering in the evening doesn't start a catch-up run; `StartWhenAvailable`; an interactive, least-privilege principal as schtasks makes now; the same `-Run` action); write it as a UTF-16 temp file, `schtasks /Create /TN … /XML … /F`, delete the file; help and messages say nightly.
4. AC-4: `docs/COMMANDS.md`, START-HERE (the two weekly-task mentions in the Calibre lines) say nightly; `docs/OWNER-CHECKLIST.md` § Actions from follow-ups gets an unticked item to re-run the script once, with the `schtasks /Query` check. The ticked items that say weekly stay (they record what was done).

**Files:** `scripts/calibre-sync-schedule.ps1`, `test/calibre-sync-schedule.test.ts`, `test/fixtures/fake-schtasks.ps1` (not in *Files likely touched*: the XML route needs it), `docs/COMMANDS.md`, `docs/START-HERE.md`, `docs/OWNER-CHECKLIST.md`; at close-out `docs/01-product.md` (approved follow-up). No schema, no UI.

**Risks:** schtasks' XML encoding (UTF-16 file and declaration); a real `/XML` registration can't be tested here, so the owner's manual `schtasks /Query` check is the proof.

**Revision 1 (owner, 2026-12-12, at close-out):** `etl/calibre_sync.py`'s docstring says nightly, not "once a week" (a comment only; spec-reviewer R1 found it).

## Review log

- Verify R1 FAIL(1: `test/owner-checklist.test.ts`, the new open box lacked *after the switch:*) → fixed | Verify R2 PASS (every test naming the checklist; the fix was that one doc line) | CI R1 PASS (run 49017206621: `tests` ran `test/calibre-sync-schedule.test.ts` under Linux pwsh, 6 passed and the Windows-only case skipped; e2e full 10/10; Vercel preview deployed) | Claude PR review: no issues
- Spec R1 APPROVE (noted the `etl/calibre_sync.py` docstring → revision 1) | Audit R1 PASS (4 tests discriminating, 3 guards by design) | Schema: not run, the only `etl/` change is a docstring | UI: n/a (no UI)
- Revision 1: `etl/test_calibre_sync.py` 30 tests PASS

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (the `etl/calibre_sync.py` docstring)
