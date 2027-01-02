# Lanes, releases and What's new: the plan

Six changes the owner asked for on 2027-01-02, checked against the code that day.
Each part is built on its own, one session each, in this order. A session works
from this file: it checks its part against the code again, gives a short plan, and
waits for the owner's go before writing code.

| Part | What | Needs | Status |
|---|---|---|---|
| 1 | Two new comments on the Lanes issue: `stop after task` and `job <name>` | – | Not started |
| 2 | `unreviewed` only on PRs worth a look | – | Not started |
| 3 | A release once a day, with a rollback | 2 | Not started |
| 4 | A *What's new* page, with the app's history | – | Not started |
| 5 | Lanes start again after the PC restarts | – | Not started |
| 6 | Fewer full test runs on the PC, and limits in the lane review | – | Not started |

Parts 1, 2, 3, 5 and 6 change rules, scripts or workflows, so the owner merges
them. Each adds its decision to `docs/review/decisions.md` and updates the docs it
makes wrong, in the same PR. Parts 1, 5 and 6 can be built beside a running lane, in
a worktree of their own: a running lane keeps the version it started with.

## Part 1: comments that steer a lane

**What the owner gets.** Two comments on the Lanes issue, from the phone:

- `stop after task`: the task in hand is finished, merged or handed to the owner.
  Then the lane ends, and a `--next` run with it. With no task in hand it ends at
  once. Today `stop` ends after the session in hand, which can be mid-task, and
  `--one` only works when it is chosen at the start.
- `job debt`, or another upkeep job's name: the job runs at the next gap between two
  tasks. It counts as a start by hand, so it also does for a job's first run. Today
  the lane has to be stopped for that.

**How.**

- `scripts/lib/lane.mjs`: `stopWords` ignores a comment of three words today, so the
  new one needs its own reader, as `job <name>` does. Only the owner's comments
  count, and never the lane's own comment.
- `scripts/lib/lane-runner.mjs`, `turn()`: the check goes where `--one` is checked,
  after the tasks in hand. `mustStop()` must not act on it. The reason has to match
  `isStop`, or a `--next` run goes on with the next lane.
- `scripts/lib/lane-order.mjs`: a `stop after task` that lands while one lane hands
  over to another ends the run too.
- `nextJob()` takes a job asked for by comment before one that is due. A comment
  counts once: the newest one handled is kept in `.claude/state/upkeep.json`. It
  counts for 7 days, so one written while no lane runs still works.
- A job that can't start says why in the lane's comment. A red `main` and the limit of
  8 hold it up, as they do a task.

**Tests** (`test/lane.test.ts`, `lane-runner.test.ts`, `lane-order.test.ts`,
`upkeep-jobs.test.ts`): the lane ends after the merge and not before it; it also ends
when the task in hand turns into a question; a `--next` run doesn't start another
lane; a job comment starts its job once; someone else's comment does nothing; plain
`stop` works as before.

**Docs:** `LANES.md`, `AUTO-MERGE.md`, `UPKEEP.md`.

## Part 2: `unreviewed` only where a look helps

**What the owner gets.** The label means one thing: *look at this before it goes
live*. Everything else merges without it and is listed in the morning digest, with
the reason no look was needed.

| PR | Label |
|---|---|
| Level 4, a fix of a red `main`, a new page, or a change to `design/mockups.html` | Always |
| Another level 3 PR | When spec-reviewer says it is worth a look, or nobody said |
| Level 1 or 2, and Dependabot's small updates | Never |

All 35 PRs that had merged themselves by 2027-01-02 got the label. 14 were level 2. Of
the 21 at level 3, two changed the mockups, and 10 changed neither them nor the CSS.

**How.**

- spec-reviewer didn't write the code, so it decides. Its project file
  (`.claude/project/spec-reviewer.md`) gets one more line of output: *Owner's look:
  needed* or *not needed*, with the reason. Needed: something looks different, moves,
  is worded differently in a way the task didn't spell out, or works differently. Not
  needed: a keyboard, screen reader or tab title fix, or a change with no visible
  effect. In doubt: needed.
- The session copies that line into the PR's description, under **Owner's look**. The
  merge gate reads it there. A missing or unclear part counts as needed.
- **Not a label for the session to set.** Every label added with the owner's account
  starts CI again, and its pending `check` would block the merge.
- `scripts/lib/merge-gate.mjs` gets the rule as a function of its own;
  `scripts/merge-gate.mjs` adds the label only when it says so.
- The digest (`scripts/lib/lane-issues.mjs`) lists the two kinds apart.
- The limit of 8 stays and counts only labelled PRs. So the lanes stop less often, and
  a wrong *not needed* is caught by the digest, not by the limit.

**Tests** (`test/merge-gate.test.ts`, `lane-issues.test.ts`): each row of the table; a
missing part gives the label; *not needed* can't override the first row.

**Docs:** `AUTO-MERGE.md`, `LANES.md`, `.claude/project/implement-task.md`.

## Part 3: a release once a day

**What the owner gets.** What merged goes live the next morning by itself, when nothing
in it needs them. Release by hand stays as it is.

**When it releases.** All of this, or it does nothing that day:

- The repo variable `AUTO_RELEASE` is `on`. Only the owner changes it. Unset is off,
  and `report` only says what it would do. It starts on `report` for a few days.
- No merged PR has the label `unreviewed`.
- No migration is waiting, and `etl/views.sql` hasn't changed since the live version.
  Those stay the owner's, since a rollback of the app doesn't undo them.
- There is something to release.
- No issue about a failed automatic release is open. Closing it is the go to try again.
- Everything Release checks today: CI on `main`, a build that stays staged, and so on.

When it is held up for 3 days in a row, the digest says by what.

**How.**

- A new workflow, `release-daily.yml`, that only starts `release.yml` with an input
  `automatic`. **Never a `schedule` in `release.yml` itself:** a scheduled run has no
  inputs, and `!inputs.dry_run` is then true, so it would be a real release.
- It tries at about 5:40, 7:40 and 9:40 New York time in winter, since GitHub's timer can be hours
  late. The first that releases is that day's. They come after the nightly CI run,
  which Release waits for.
- The conditions are checked in Release's own *Plan* step (`scripts/release.mjs`,
  `scripts/lib/release.mjs`), on the commit it is about to release, so nothing can merge
  between the check and the release. Held up is a green run that says why, not a
  failure. `release.yml` needs read access to PRs for the label.
- **Rollback, for releases by hand too.** Before promoting, Release notes the build that
  is live. When the smoke test finds the new build live but its health check failing,
  and this release migrated nothing and changed no views, it promotes the old build
  again and checks that one. In every other case it leaves things alone and says what
  to do, as today. Look up first how Vercel treats promoting an older build, and what
  its rollback call does to later promotions.
- A failed automatic release opens a `needs-you` issue through `lane-issues.yml`.
  GitHub emails nobody about a run that a workflow started.

**What it doesn't catch.** `/api/health` checks the database and the views, not each
page. A page that breaks on real data still shows only when someone opens it.

**Cost.** One of Vercel's 100 deployments a day. 10 are already kept free for Release.

**Tests** (`test/release.test.ts`): each condition alone holds it up; nothing to release
ends green; when it rolls back and when it must not; `release.yml` has no `schedule`.
Then a dry run on the branch. The rollback itself can only be tried for real: once, by
the owner's choice, before `AUTO_RELEASE` goes to `on`.

**Docs:** `CLAUDE.md` and `.claude/rules/git.md` (*Release is run by hand*),
`START-HERE.md` Step 13 (*a migration only the owner starts* stays true),
`AUTO-MERGE.md`, `LANES.md`, `UPKEEP.md`, `GIT-PR.md` where it names Release.

## Part 4: What's new

**What the owner gets.** A page in the app, opened from Settings, with what changed in
plain words, newest first, by month and by area (Books, Comics, Watch, Music,
Everywhere). It goes back to the start of the project, 2026-09-29.

**How.**

- The entries are one list in `src/lib/whats-new.ts`: a date, an area, and one or two
  sentences. They are part of the build, so the live app shows only what is live.
  No table, and no query.
- A task that changes something the owner would notice adds its entry at close-out.
  Others write *What's new: none* in the PR. spec-reviewer checks that one of the two is
  there. The same goes for PRs outside a lane.
- An entry says what you can do now or what no longer goes wrong. No task numbers, file
  names or technical words. The repo is public, so nothing private either.
- **The history:** about 40 to 60 entries, from the Done tasks and merged PRs, with
  related ones put together. Refactors, tests and tooling are left out.
- Two open PRs that both add an entry touch the same file, so the later one may need a
  rebase. With one lane at a time that is rare.

**Steps.** `/new-task` turns this into a roadmap entry with two tasks:

1. The drawing, the page and the rule for later tasks. The owner approves the drawing
   before any code, as for every new screen.
2. The history. The owner reads the text and merges it (`merge: owner`).

The first changes rules files too, so the owner merges both.

**Tests:** the list is in order, every entry has a real date and a known area, and none
holds a task, PR or decision number; the page joins `test/pages.ts` and the browser
specs for Settings.

## Part 5: lanes come back after a restart

**What the owner gets.** After the PC restarts and they sign in, the lanes window opens
again and carries on. Nobody has to notice that it stopped.

**How.**

- A script like `scripts/calibre-sync-schedule.ps1` adds one Windows task that runs at
  sign-in. The owner runs it once, and it has a way to remove the task again.
- It starts the lanes only when they were cut off: a lane's record says it was running,
  its process is gone, and it last checked in less than 3 days ago. After `stop`,
  Ctrl+C or a finished run it does nothing.
- It uses the same command as before: the same lane or `--next`, and the same
  subscription. So the command has to be kept in the lane's record.
- It opens a normal window, so the owner sees it and can stop it.

It can't start before someone signs in. A PC that stays off is still reported by the
issue after 2 hours.

**Tests:** cut off starts it; stopped, finished or too old doesn't; the real Task
Scheduler is never touched, as in `test/calibre-sync-schedule.test.ts`.

**Docs:** `LANES.md`, `COMMANDS.md`, `OWNER-CHECKLIST.md` for the one-time step.

## Part 6: fewer full test runs, and a better lane review

**Fewer full runs.** Lanes ran the full suite on the PC 69 times for 41 tasks, 9.8 of
68.7 session hours. CI runs the same suite on every push. The proposal, for lane
sessions only (`.claude/project/implement-task.md`):

- The full suite runs once, before the first push.
- After a later fix: typecheck, lint, the migration check, and the tests that cover what
  changed. CI's full run is the gate, as it already is after a clean rebase (D-275).
- Still the full suite after a change to a migration, `src/db/schema.ts`, `etl/` or the
  test setup.

It saves at most 4 hours over 41 tasks, about 6 minutes each. The risk is a failure that
shows up in CI instead and costs a round of fixes. So it is a trial: the next lane review
compares the rounds before and after, and it goes back if CI fails more often.

**No separate efficiency audit.** `speed` covers CI and the PC, `app` covers queries and
pages, and `lanes` covers what lanes use. The `lanes` job also gets: previews per day
against the 90 allowed, hours lost waiting for a limit, and how often CI failed after a
short check. All of it comes from GitHub and the lanes' own numbers. Vercel's CPU use and
Neon's limits need keys that only GitHub holds, so they stay a look by hand.

**Tests:** `test/lane-digest.test.ts` for the new numbers.

## What the owner does

1. Answers the questions below, and merges this plan.
2. Starts each part in a new session: *build part 1 of docs/LANES-PLAN.md*.
3. After part 1: comments `job debt`, then `job lanes`, and later the other first runs.
   `cleanup` waits until the weekly check finds something.
4. After part 3: sets `AUTO_RELEASE` to `report`, reads what it says for a few days,
   then sets it to `on`.
5. After part 5: runs its script once.

## Questions for the owner

1. **May a daily release go out without you, when nothing in it needs your look?**
   Recommended: yes, with migrations and view changes still yours.
2. **May spec-reviewer decide that a screen change needs no look?** Recommended: yes,
   with the digest listing each one. The other choice is to label every level 3 PR, and
   then few days have nothing waiting, so the daily release seldom runs.
3. **Is the shorter check after a fix worth a trial?** Recommended: yes, but it is the
   smallest gain here, and the one to drop if any.

**Done, for each part:** its tests would have failed before the change, CI is green, the
table above is up to date, and the owner has been told in plain English what now happens
by itself, what they still do, and how to turn it off.
