---
id: TASK-329
title: 6.40 The screen script prints the whole screen it is asked for
status: Done
depends_on: []
size: S
model: sonnet
autonomy: unattended
ui: false
lane: pilot
merge: 2
plan_status: checked
planned_at_commit: 28d71493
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

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: for every screen id in `design/mockups.html`, both scripts'
output starts at that screen's `<section class="screen" data-id="<id>">`
and ends at that section's own closing tag; an unknown id exits 1.
- [x] AC-2: Given `status`, `follow`, `finishoffer` or `thisorthat`, the first line printed is that screen's `<section …>` line, and no line of the stylesheet is printed.
- [x] AC-3: Given an id that only the stylesheet names (a fixture, or an id with no section), both scripts exit 1 with the message that names `design/mockups-index.md`, and print nothing to stdout.
- [x] AC-4: The ids the test checks are read from `design/mockups.html`, so a screen added later is covered with no edit to the test.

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

- `design/mockups-index.md`'s introduction is out of date: it says ~540KB for 40 screens (now 3 MB and 73), and that the scripts look for `data-id="<id>"` (they match the screen's own opening tag after this task). Left out because that file is level 3 and this task merges at 2 → docs/tasks/TASK-309-to-read-someday-mockup-frames.md § Context

## Plan

_Written 2026-12-29 against `28d71493` in lane `pilot`. Both scripts below were tried on a scratch copy outside the repo, on Windows only, and the times are measured there._

### What the code does today

- Both scripts take the first line holding `data-id="<id>"`, in any context, and print to the first `</section>` that starts its line.
- `design/mockups.html` now has 73 screens, not Context's 72. **Five** start wrong, not four: `musicadd` joined `status`, `follow`, `finishoffer` and `thisorthat` (the stylesheet names it on line 1376, its section is on 12664). AC-1 covers it.
- Every screen's opening tag starts its line, as `<section class="screen" data-id="…">` or, for `home`, `<section class="screen on" data-id="home">`. Every line that starts `<section` is a screen; nested ones are indented. The ends are right already.
- `progress` has a `<style>` of its own inside its section. That is part of the screen and must still print.
- In Windows PowerShell 5.1, `Write-Error` prints a wrapped, decorated block, not the message on one line as `screen.sh` does.

### Steps

1. **`test/screen-script.test.ts`**: write the tests under *Test strategy* first, run `node scripts/test-files.mjs test/screen-script.test.ts`, and see them fail for the five ids and the stylesheet-only id.
2. **`scripts/screen.ps1`**:
   - A line is the start only when it is the screen's own opening tag: `$lines[$i].Contains($tag) -and $lines[$i] -cmatch '^<section class="screen[ "]'`, with `` $tag = "data-id=`"$Id`"" `` set before the loop. `Contains` goes first because it is the cheap test. The id is then compared as text and by case, as in the bash twin, not as a pattern.
   - Read the file with `[System.IO.File]::ReadAllLines($path, $utf8)`, not `Get-Content` (37 ms against 103 ms, and the test reads it 73 times). `$utf8 = New-Object System.Text.UTF8Encoding $false` also goes to `[Console]::OutputEncoding`, which stays set before anything is printed. Keep the comment that says why.
   - Replace `Write-Error` with `[Console]::Error.WriteLine("No screen with id '$Id' in design/mockups.html. See design/mockups-index.md.")`, then `exit 1` as now. Same text as `screen.sh`, on one line.
   - The print loop and its `^</section>` stop stay.
3. **`scripts/screen.sh`**: replace the `start`, `offset`, `end` and `sed` lines with one `awk`:

   ```bash
   status=0
   awk -v tag="data-id=\"$id\"" '
     !on && /^<section class="screen[ "]/ && index($0, tag) { on = 1 }
     on { print; if (/^<\/section>/) exit }
     END { if (!on) exit 3 }
   ' "$file" || status=$?
   if [ "$status" -eq 3 ]; then
     echo "No screen with id '$id' in design/mockups.html. See design/mockups-index.md." >&2
     exit 1
   fi
   exit "$status"
   ```

   "Not found" has an exit code of its own, 3, because `awk` also fails when its reader stops early (`screen.sh bdash | head -1`) or the mockup is missing, and neither is an unknown id. Say so in a comment. Keep the comment that the screen's own closing tag starts its line and a nested one is indented. Plain POSIX awk: CI's Ubuntu may have mawk, Git Bash has gawk.
4. In both headers, say the script matches the screen's own opening tag, because the stylesheet names some ids too, and drop the "~288KB" (the file is 3 MB).
5. Run the test file, then the manual check below, then the usual gates.

### Files

| File | Change | Level |
|---|---|---|
| `scripts/screen.ps1` | Start at the screen's own tag; faster read; plain message | 2 |
| `scripts/screen.sh` | The same start, in one `awk` | 2 |
| `test/screen-script.test.ts` | Every id; the four of AC-2; a stylesheet-only id; an unknown id | 1 |

At close-out also `docs/05-roadmap.md` (6.40's tick), `docs/06-tasklist.md` (its Done cell), this file, the Follow-ups placement, `docs/tasks/INDEX.md` (generated by `build-index.ps1`) and any archive moves: all level 1. **Don't touch `design/mockups-index.md`**: it is level 3, above this task's `merge: 2`. No file is outside "Files likely touched". Nothing on the *Owner merges* list applies.

### Test strategy

All in `test/screen-script.test.ts`. It must not name the test database, so that it stays in vitest's `no-database` project.

Set-up:

- Ids: from the lines of `design/mockups.html` that match `/^<section class="screen[ "][^>]*\bdata-id="([^"]+)"/`. No list of ids for AC-1 or AC-4.
- `screen(id)`, the expected lines: from that tag to the first later line that starts `</section>`. Tighten the existing helper to `^<section class="screen[ "]`.
- Per script, a `describe.skipIf(!s.cmd)` with a `beforeAll` (timeout 60 s: 5.1 took 7 to 11 s alone) that prints **all** ids from **one** spawned process, a line `@@ <id>` before each, and splits stdout on `/^@@ /m` into a `Map` of id to lines. Take one final `\r?\n` off each chunk before splitting it on `/\r?\n/`, or every screen ends with an extra empty line. Pass the ids in an environment variable, `SCREEN_IDS`, joined by spaces, so nothing needs quoting. `maxBuffer: 64 * 1024 * 1024` (the output is 3 MB).
  - PowerShell: `-NoProfile -ExecutionPolicy Bypass -Command`, with `[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false; foreach ($id in $env:SCREEN_IDS -split ' ') { Write-Output ('@@ ' + $id); & ./scripts/screen.ps1 $id }`. **The encoding must be set before the first `@@` line.** Without it 5.1 garbled every dash and dot in about one run in four, because output had started before the script set it.
  - bash: `-c 'for id in $SCREEN_IDS; do echo "@@ $id"; bash scripts/screen.sh "$id"; done'`.
- A fixture for AC-3: a `mkdtempSync` folder holding copies of the two real scripts in `scripts/` and a small `design/mockups.html`. Both scripts find the mockup from their own folder, so they need no new option. The fixture has a stylesheet that names `styled` and `home`, a `<section class="screen on" data-id="home">` with an indented nested `<section>`, a second screen after it, and no section for `styled`. Run it as the docs do, one process per call (`-File <copy>`, `bash <copy>`). Remove the folder in `afterAll`.

| AC | Test | Fails before the change? |
|---|---|---|
| AC-4 | `the ids come from the mockup, and every section at the start of a line is a screen`: ids are not empty and unique, their count equals the count of lines starting `<section`, and each id's range equals `screenRanges(mockup)` from `scripts/lib/mockups-index.mjs` (`start–end`, counted from 1, with an en dash) | No: it guards the test's own list, so a screen written another way fails here and isn't skipped |
| AC-1 | `<script> prints every screen from its own opening tag to its own closing tag`: the ids whose printed lines differ from `screen(id)`, or that printed nothing, equal `[]` | Yes, naming the five |
| AC-2 | `<script> prints no stylesheet before <id>`, for the AC's four ids: the first line is that screen's `<section` line, and no non-blank line printed is one of the mockup's lines up to its first `</style>` | Yes, all four |
| AC-3 | `<script> refuses an id only the stylesheet names` (fixture, `styled`): status 1, stdout `""`, `stderr.trim()` exactly the message | Yes: exits 0 and prints CSS |
| AC-1, last clause | `<script> refuses an unknown id` (fixture, `nope`): the same three | `screen.ps1` yes (its message is decorated); `screen.sh` no, it already did this |
| The fixture itself | `<script> prints the fixture's home screen whole`: status 0 and exactly that section's lines, nested one included | Yes: it starts in the stylesheet |
| A reader that stops early | `screen.sh cut short by its reader says nothing about an unknown id` (bash only, real mockup): `bash -c 'bash scripts/screen.sh bdash \| head -1'` prints `bdash`'s opening tag, and stderr doesn't contain `No screen with id`. `bdash` because its 199 KB outgrow a pipe's buffer, so it is cut every time | No: it guards the new `awk` |

Keep the existing test that every screen ends with a closing tag at the start of its line. The three per-id tests (`home`, `bdash`, `bulk`) go: the AC-1 test covers them.

Where each runs: `screen.ps1` on Windows in 5.1 and in CI in `pwsh`; `screen.sh` in CI only (a bare `bash` on Windows may be the WSL launcher). So by hand, in Git Bash from the repo root, before pushing:

```bash
grep -E '^<section class="screen[ "]' design/mockups.html | grep -oE 'data-id="[^"]+"' | cut -d'"' -f2 |
  while read -r id; do scripts/screen.sh "$id" | sed -n '1p;$p' | tr -d '\n'; echo; done |
  grep -cE '^<section class="screen[ "][^>]*></section>$'
```

Expected: `73` (or `grep -c '^<section' design/mockups.html`, if a screen was added since). Then the task's Manual line for `status` in both shells, and `scripts/screen.sh nope; echo $?` → the message and `1`.

### Test-audit findings

None: `docs/review/test-audit.md` lists nothing on either script.

### Risks and open questions

- The PowerShell half adds about 8 s to `npm test` on Windows (2 s today), alongside the other `no-database` files. That is the cost of every id; a process per id would be nearer 50 s.
- AC-1 quotes the tag as `class="screen"`. `home` also has `on`; Context says that counts, and the plan follows it.
- Not tried: mawk and `pwsh` 7, which this PC doesn't have. CI's Linux run is their first proof.
- No open question. Size: 3 files, no schema, no UI.

### Plan check

2026-12-29, by an agent that didn't write the plan: CHANGES, one should-fix and two nits, all settled above (the exit code 3 and its test, the final line break, the close-out list). It built both scripts and the tests from the plan in a scratch folder: they pass on the new scripts and fail on today's as the table says. It didn't run the exit-3 test, added after; the corrected `awk` was run by hand, `bdash | head -1` eight times with no false message.

## Review log

_Filled by /implement-task. One line per round._

Verify R1 PASS | Drift R1 update first (behind 4; `src/app/globals.css`, `test/e2e/helpers.ts`) → rebased, no conflict | Short check PASS | PR #685 | Spec R1 APPROVE | Audit R1 PASS (`screen.sh`'s tests are skipped on Windows: checked by hand, old and new) → one assertion added to the AC-4 test (an indented screen tag) | Verify R2 PASS

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
