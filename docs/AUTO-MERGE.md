# Lanes and auto-merge

How a lane of tasks runs without the owner watching, and which PRs merge
themselves (D-287). This file is the one home of these rules. `CLAUDE.md`,
`.claude/rules/git.md` and `.claude/project/` point here. The owner's short guide
to running a lane is [LANES.md](LANES.md).

Three kinds of PR can merge themselves: a lane's task, which is most of this
file, a small dependency update ([Dependency updates](#dependency-updates),
D-289), and a small fix of a red `main` ([A red main](#a-red-main), D-298).

**None of the lane rules apply unless both are true:**

- the repo variable `AUTO_MERGE` is `on` (`gh variable get AUTO_MERGE`). Unset
  or `off`: the owner merges everything. `report`: the merge gate says what it
  would have done and merges nothing.
- the session was started by the lane script, which says so in its prompt. In
  every other session, attended or dispatched, the usual rules hold: the owner
  approves the plan, merges, and says "accepted".

Only the owner changes `AUTO_MERGE`. The merge gate is
`.github/workflows/merge-gate.yml` and `scripts/merge-gate.mjs`; its rules are
code in `scripts/lib/merge-gate.mjs` and `scripts/lib/dependency-gate.mjs`,
and a change here changes that file and its test in the same PR. The lane script is `scripts/lane.mjs`
(§ The lane script).

## Words

- **Lane:** tasks run one after another because they touch the same files.
  A task names its lane in its front matter.
- **Merge gate:** the GitHub workflow that decides whether a PR merges itself.
  A session never merges, and never asks GitHub to.
- **Level:** how much a PR could break, read from the paths it changes.

## Task fields

| Field | Values | Meaning |
|---|---|---|
| `lane` | empty, or a short name (`music`) | The lane the task runs in. Empty: no lane takes it |
| `merge` | `owner` (the default), `1`, `2`, `3`, `4` | The highest level at which this task's PR merges itself. Missing or empty means `owner` |

The owner approves both by merging the PR that sets them (a *lanes PR*). The
gate reads them from `main`, never from the PR's own branch, so a session
can't grant itself a merge.

## Levels

A PR's level is the highest level of any path it changes. A path that no row
names is *Owner merges*.

| Level | Paths |
|---|---|
| 1: tests and docs | `test/**`, `etl/test_*`, `docs/**` except the docs listed under *Owner merges* |
| 2: code with no screen | `src/lib/**`, `src/db/**` except `schema.ts`, `src/app/api/**`, and the scripts that only print something for a session (`screen`, `task`, `mockups-index`) |
| 3: screens | The rest of `src/app/**`, `src/components/**`, `public/**`, `design/mockups.html`, `design/mockups-index.md` |
| 4: the database | `src/db/schema.ts`, `drizzle/**`, `etl/views.sql`, and only when the owner approved the plan (`plan_status: approved` on `main`). A migration only adds: tables, columns, indexes, constraints. `etl/views.sql` may gain or change views, functions that don't write, indexes and comments; anything else in it (a `DO` block, an `UPDATE`) is the owner's, since Release runs the whole file on the live database |

**Owner merges**, whatever the task's `merge` says:

- A migration that drops, renames or retypes anything, or that changes existing
  rows (a backfill).
- A change to what a stored date, a read or a ranking means, or to how one is
  written.
- `etl/**` except its tests and `etl/views.sql`; `seed/**`; `backups/**`.
- Sign-in: `src/proxy.ts`, `src/lib/auth.ts`, `src/app/login/**`,
  `src/app/api/login/**`.
- Dependencies and config: `package.json`, the lockfile, every config file in
  the root. The one exception is a small update from Dependabot
  ([Dependency updates](#dependency-updates)).
- `.github/**`, and every script level 2 doesn't name.
- The rules: `CLAUDE.md`, `.claude/**`, this file, `docs/GIT-PR.md`,
  `docs/review/decisions.md`, any **Check:**, any task's acceptance criteria,
  `lane` or `merge`, an approved plan, and the status of any task but the PR's
  own.
- A PR that doesn't finish exactly one task, named in its title (a small
  update from Dependabot and a fix of a red `main` finish none).
- A new outside service or key. The owner sets the key up first; after that the
  task's usual level applies.
- Any PR with the label `hold`.

Paths can't show the first two and the new service. The plan check and
spec-reviewer look for them, and the session adds `hold` when one applies.

**A screen with no approved drawing** waits for the owner before any code: the
session draws the mockup and opens a `needs-you` issue. Once the drawing is
approved, the build is level 3.

## What the merge gate checks

All of these, on the PR's head commit:

1. The task on `main` is `Ready`, is in a lane and has a `merge` level, and the PR's level
   is not above it.
2. No `hold` label, and the PR isn't a draft.
3. `check` and `Preview` are green, and so is every check that ran. (Vercel's
   own status doesn't count: `Preview` speaks for it.)
4. Claude's PR review ran on the code as it is now. A clean rebase or a push of
   only docs keeps it. The review doesn't rerun by itself, so after a push that
   changes code the session adds `review:again`.
5. Every review thread is resolved. A session resolves a thread only after
   fixing what it says. If it disagrees, it leaves the thread open and asks.
6. The branch is close enough to `main` (`npm run drift` says "merge as-is").
7. `main`'s newest finished CI run passed, or this PR has shown that `main` is
   green with it ([A red main](#a-red-main)). A failed run that is run again
   counts as unfinished, and no older run stands in for it.
8. Fewer than **8** self-merged PRs are waiting for the owner's look.

Then it labels the PR `unreviewed` and merges exactly the commit it checked, so
a push that lands in between stops the merge. That is why it doesn't use
GitHub's own auto-merge, which would merge whatever the head is by then. It
merges with a GitHub App's token: the default Actions token's merges start no CI
run on `main`, and Release refuses a commit without one. The label goes on with
the default token for the same reason turned round: it must not start CI.

A check it can't read counts as failed.

It looks at every open PR when CI or Claude's review finishes, and every 15
minutes, and writes its verdict to the PR's `merge-gate` check. To see the
verdicts without changing anything: `node scripts/merge-gate.mjs`, or with a PR
number.

## Dependency updates

Dependabot's weekly PR of small updates merges itself while `AUTO_MERGE` and
`UPKEEP` are both `on` (D-289). Only the owner changes `UPKEEP`; unset is off.
No task or lane is involved. The gate reads what the lockfile says changed, not
what Dependabot says it did, and all of this has to hold:

- **Dependabot wrote every commit**, and GitHub signed it as Dependabot's. The
  author's name isn't enough: a rebase by hand keeps it.
- **Only versions in `package.json` and `package-lock.json` change**, the ones
  in the root. Nothing is added to `package.json` or taken out.
- **Every step is a minor or a patch**, for indirect packages too. For a package
  `package.json` names, a minor below 1.0 counts as a major. No pre-releases.
- **Nothing new runs a script when it is installed.**
- **Every new version comes from npm's registry, is the file npm has for it, and
  is at least 7 days old.** A younger one waits, and merges once it is old
  enough. Dependabot's own `cooldown` isn't enough: it skips security updates.
- Points 2, 3, 5, 6, 7 and 8 above, as for any PR. It gets the `unreviewed` label
  too, so it is in the digest and counts toward the 8.

**Claude doesn't review it.** GitHub gives a run that Dependabot starts none of
the repo's secrets, so the review job is green with nothing reviewed. The rules
above stand in for it.

**Always the owner's:** a major version; Next.js (with `eslint-config-next`),
React, Drizzle and the database driver; GitHub Actions; `scripts/perf`, since a
new Lighthouse moves its numbers. `.github/dependabot.yml` puts what the app
runs on in a PR of its own, so that it doesn't hold up the rest.

**When it says "it needs main first":** Dependabot rebases by itself only on a
conflict. Comment `@dependabot rebase` on the PR. Don't rebase it by hand: then
the commits are no longer Dependabot's, and the owner merges it.

## A red main

While CI fails on `main`, no lane starts a task, and most PRs can't merge
(D-298). Two kinds still can:

- **A PR that shows `main` is green with it.** It holds `main`'s newest commit,
  and every browser test passed on its own head, with every other check. That is
  what `main` will be after the merge. All its other rules still hold. A PR that
  ran only some areas, or leaned on an earlier run (D-145), shows nothing.
- **The fix.** A PR from a branch `fix/main-<number of the failed run>` finishes
  no task, so it has its own limits. While `main` is red it merges itself when it
  passes as above, Claude has reviewed it, its level is 1 or 2, and it takes no
  test out, skips none and drops no assertion. Anything else is the owner's
  to merge. CI runs everything on each push to such a branch.

A running lane does this by itself, one step at a time:

1. It runs the failed jobs on `main` once more, in case it was a one-off.
2. It then looks at its PR in hand. If that is ready and passed every browser
   test, the lane rebases it on `main`, since it may hold the fix. If a check
   fails there, the PR's session fixes it, as always.
3. Otherwise a session on Opus finds the cause and opens the fix, before any
   other work. If another running lane is already on it, or such a PR is open, the
   lane leaves it to that one.
4. It tells the owner and waits when no change here can fix it, when the fix was
   closed, or when two fixes in a row left `main` red.

## The lanes

Which tasks a lane holds is in their front matter. `npm run lane -- --next`
takes the lanes in this order (D-299, [The lane script](#the-lane-script)):

1. `send`: how the browser sends a write, and what a button does after it
2. `shell`: the navigation, shared screens and loading skeletons
3. `books`
4. `calibre`
5. `comics`
6. `watch`
7. `music`

**To change the order, merge a small PR that moves the lines.** The script reads
this list from `main` each time a lane ends, so nothing has to be started again.
Each line starts with its number and the lane's name in backticks. A test checks
that every name is a lane with tasks.

Why one lane comes before another:

- `split`, which took `writes.ts` and `queries.ts` apart, came before every lane
  that changes `src/db/`: it moved nearly every function there. It is done.
- `send` comes before `books`, `comics` and `watch`: it changes the same
  buttons.
- `pilot` came before all others. Its TASK-428 stops two worktrees set up at once
  from sharing a test database. It is done.
- A new task gets its lane from the files it changes, in the next lanes PR. A new
  lane gets its line in the list in the same PR.

## How a lane runs

1. Take the lane's next task that is `Ready`, with every dependency `Done` on
   `origin/main`. Only one lane at a time may hold a level 4 task: two
   migrations made side by side clash.
2. Run it through `/implement-task`, to a merged PR, in the lane's own worktree
   (`.claude/worktrees/lane-<lane>`). A lane keeps one worktree for all its
   tasks, with one test database.
3. A task that builds on the one before it, on the same model, may share its
   session, three at most. After that, start a new one.
4. Finish each task by writing what the next one needs (files, patterns,
   traps) in that task's Context, headed `*From PR #<n>*`.

**The plan.** The owner approves the lane, not each plan, for levels 1 to 3:

- The session plans against `main` as it is now, then gives the plan to an
  agent that didn't write it. That agent checks that every acceptance criterion
  has a test, the files fit the task, the level is within `merge`, and nothing
  on the *Owner merges* list is hidden in it.
- When it passes, the session writes the plan into the task file with
  `plan_status: checked`. Never `approved`: only the owner's own approval is
  that.
- It stops and asks when the plan needs a file well outside the task, a higher
  level, a schema change, or a choice the task leaves open.
- A task on another model than Opus is planned on Opus in a session of its own,
  and built by a new session on its own model from the plan alone.
- A level 4 task, and one with `merge: owner`, keeps the usual gate: the owner
  approves its plan first. The session opens a PR that changes only the task
  file and sets `plan_status: approved`. The merge gate leaves that PR to the
  owner, so merging it is the approval. A drawing is approved the same way.
- **An approved plan is checked again when the code under it has moved, not
  approved again** (D-297). The plan is behind when a file it lists has changed
  since `planned_at_commit`, or a *From* note was added to the task since. The
  session then gives the plan, those changes and those notes to an agent on
  Opus that didn't write the plan. The agent asks whether every step can still
  be done as written, and whether the plan would still do what the owner
  approved.
  - **It holds:** the session writes one line in the Review log (the old and new
    commit, what changed, why the plan holds), moves `planned_at_commit` to the
    commit checked, and builds without asking. Lines that moved, a renamed
    helper and another task's unrelated edit are no reason to stop.
  - **It has to change:** the session stops with the outcome `question`. That
    is so when behaviour, a choice the plan made, the schema, the level or an
    acceptance criterion would differ, or a file well outside the plan is
    needed. When in doubt, it asks.
  - A `checked` plan is checked again the same way. One that no longer holds is
    rewritten and checked as a new one, since the owner never approved it.

**Done.** Every lane task is set to `Done` in its close-out commit, so it is
`Done` on `main` exactly when it has merged, and the next task can start. That
goes for one the owner has to merge too: their merge accepts it, and no
"accepted" is awaited. What is left for them to check by hand is in the PR's
*Manual verification (owner)* part, and the issue that asks for the merge shows
it. Something found wrong later becomes a new task.

**The owner's look comes later.** `unreviewed` stays on the merged PR until the
owner removes it. Claude never removes it. The owner looks before running
Release, at the screens above all: this replaces the preview walk for level 3.
A correction becomes a task at the front of its lane: the lane's next task gets
it in `depends_on`.

**A lane stops when:**

- `main` is red: it then fixes that first ([A red main](#a-red-main))
- 8 self-merged PRs are `unreviewed`
- a task is Blocked, and every other task in the lane depends on it

In a `--next` run another lane goes on where one can
([The lane script](#the-lane-script)).

**A usage limit is a wait, not a stop.** The worktree and its commits stay. The
lane goes on after the reset, in the same session if it can be resumed, else in
a new one that works from the task file and the commits.

**So is Vercel's limit of 100 deployments a day.** `Preview` then stays yellow and
says so. Its workflow asks Vercel again whenever a CI run ends, and a running lane
starts it each half hour, since GitHub's own timer can be hours late (D-290). The
lane starts no session for it. Previews stop at 90, which leaves Release
room for its build (D-292).

## Asking the owner

A lane asks by opening a GitHub issue with the label `needs-you`, assigned to
the owner, from the GitHub App. GitHub doesn't notify you about what your own
account does, and Claude's `gh` is the owner's account.

| Ask at once | Leave for the daily digest |
|---|---|
| A question, or a Blocked task | What merged, with its screenshots |
| A mockup or a level 4 plan to approve | Follow-ups and judgment calls |
| A PR only the owner can merge, once it is ready | Waits for a usage limit under a day |
| `main` is red and the lane can't fix it, or 8 PRs are `unreviewed` | |
| A weekly usage limit has stopped a lane | |

- An issue says what is blocked and what that holds up, asks one question with
  numbered options and a recommendation, and links the PR, preview or mockup.
- **The repo is public, so the issue is too.** No keys, no connection strings,
  no personal details, nothing from `.env`. A text that looks like it holds one
  is refused (`leaks` in `scripts/lib/lane-issues.mjs`).
- Only a reply from the owner's account counts, whatever any other comment
  says. The issue is locked, so only people with write access can comment.
- **A session never comments on an issue or closes one.** Its `gh` is the
  owner's account, so its comment would read as the owner's answer.
- Closing an issue without a reply skips the task.
- While one task waits, the lane takes another that doesn't depend on it.

`.github/workflows/lane-issues.yml` opens the issues, so the App's key stays on
GitHub: the lane script starts it with the text. It also looks at the **Lanes**
issue (label `lanes`) on a timer. The timer is set to every half hour, but GitHub
can start it hours late (on 2026-12-29 it ran twice all day):

- Each lane keeps one comment there: the task in hand, its status (planning,
  building, running its checks, waiting for CI and review, fixing CI, waiting
  for you, for the usage limit or for Vercel's, waiting for its turn in a
  `--next` run, ended), the last sentences its
  session wrote, and what the lane does next. It is edited in place, at most once
  a minute, so it notifies nobody. A sentence that looks like it holds something
  private is left out.
- A lane that says `running` and hasn't checked in for **2 hours** gets a
  `needs-you` issue on the timer's next run: the PC is off or offline, or the
  script died.
- The digest is a comment there, soon after **8:00** New York time: a running
  lane starts it. With no lane running it waits for the timer, and a run after
  11:00 leaves it to the next morning. It holds what merged itself since the last one, with the **Judgment calls** and
  **Follow-ups** parts of each PR's description, so a lane's PR has a **Judgment
  calls** part: what the session decided that the owner might have decided
  otherwise, or "None". No news, no digest.
- The owner stops the lanes by commenting `stop` there, or `stop music` for one.
  Both end a `--next` run when `music` is the lane it is in. Naming another lane
  leaves that one out until the run is started again.

## The lane script

```powershell
npm run lane                       # every lane, its tasks and what each waits for
npm run lane -- music              # runs the lane until it is done or stopped
npm run lane -- music --account 2  # on the second subscription
npm run lane -- music --one        # stops after one task
npm run lane -- music --dry-run    # what it would start
npm run lane -- --next --account 2 # the lanes in the order above, one after another, in one window
npm run lane -- --next --dry-run   # that order, how each lane stands and what would start
npm run lane -- --job docs         # one upkeep job (docs/UPKEEP.md), with no lane running
```

**`--next` runs the lanes in order** (D-299, `scripts/lib/lane-order.mjs`):

- It starts the first lane on [the list](#the-lanes) that has work it can do, and
  the next one when that lane has none left. A lane in the middle of a task goes
  first, wherever it is on the list.
- **A lane that waits only for the owner is left** while another has work. Its
  tasks keep their state, branch and open question, so nothing is asked twice.
  Once the owner has answered or merged, the run goes back to it, before the
  lanes after it on the list. It changes lanes between two tasks, never during one.
- **A lane whose tasks can't start** says why on the Lanes issue and is tried again
  after the others.
- With no work in any lane, it waits in one of them and looks every two minutes.
  It ends when nothing is left at all, and says so in an issue.
- **While 8 self-merged PRs are `unreviewed`** no lane starts a task, so a lane with
  an answered task goes before one without.
- **A stop ends the whole run:** `stop`, `stop` with the name of the lane it is in,
  Ctrl+C, or `AUTO_MERGE` no longer `on`. One that comes while a lane hands over to
  the next counts too.
- A task the owner skipped stays skipped until the run is started again.
- Before each lane it runs `git pull --ff-only` in the main folder, when that is on
  `main`, and starts the lane as a new process: a merged change to the lane script
  counts from the next lane on. If it can't pull, it says so and goes on with what
  is there. What picks the lanes is read once, when the run starts.
- A list that can't be read stops it from starting. During a run the last good
  order stays. The owner gets an issue about that, about a name on the list with no
  tasks, and about a lane that holds a task and isn't on the list.
- At most one upkeep job is open over all its lanes.

- **One lane per account, one terminal per lane.** The PC has to stay on and
  online. Stop it any time with Ctrl+C or a restart: the same command goes on
  from where it was. A skipped task is tried again then.
- **The terminal says the same as the Lanes issue**, a line for each step:
  `02:49  TASK-408 · Fixing CI (round 1 of 6) · It reproduces locally.`
- **Waiting costs no tokens.** A session ends once its PR is open. The script
  asks GitHub every two minutes, and starts the session again only with
  something to do: a failed check, an open thread, an answer. While its own
  local checks run, a session says `waiting`, which asks nobody anything, and
  goes on when they finish. After 90 minutes the script ends it and starts it
  again.
- **It does by itself** what needs no judgment: a clean rebase, and
  `review:again` when the review is stale or failed (each hour, six times).
  After such a rebase nothing runs on the PC: CI runs every suite on the
  result, and the merge gate waits for it.
- **It asks the owner** when a PR isn't through after 6 rounds of fixes, a
  session failed four times in a row, or a PR that may merge hasn't for 45
  minutes.
- Sessions run in auto mode with the account's and the project's permissions,
  and are also refused what would speak or decide for the owner: issues, repo
  variables, merging, starting Release. The account's own hooks and claude.ai
  connectors are off.
- **A hook reads each shell command first** (`scripts/lib/lane-guard.mjs`) and
  lets only the `gh` calls a task needs through. A command that names `gh`
  without being a plain call of it is refused too (`xargs gh`, a git alias),
  unless it only handles text. No comment may name `@claude`, which would start
  a session on GitHub. It can't see a call in a script file, or one that spells
  `gh` in pieces: against that stand the session's rules and auto mode's check.
- **A reply can't merge a PR.** To `1` or `merge` on the issue that asks for it, the
  lane answers with the link and starts no session.
- **A session starts only a PR's own checks** (CI, Claude's review, the preview), and
  only those again. Never Lighthouse: each run takes the owner's yes (D-158), and the
  lane script starts it (`docs/UPKEEP.md` § *App speed*). When a task changed another workflow, its
  PR says that the owner runs it on the branch before merging.
- **No command waits for approval.** One that would ask, from the guard hook or
  an `ask` rule, is refused, and the session goes on without it. If the task
  can't do without it, the lane asks in an issue.
- **Between two tasks it can run an upkeep job** (`docs/UPKEEP.md` § *Claude jobs*,
  D-293, D-295) when one is due. The merge gate leaves its PR to the owner, since it
  finishes no task.
- Its notes and each session's log are in `.claude/state/lanes/`, on the PC only. A
  log is deleted after 30 days. Its numbers stay, in the lane's `numbers.json`: time,
  usage, and how long the local checks took.

## When something merged that shouldn't have

Revert it with a PR, the newest first when later tasks built on it. Nothing is
live until Release runs. To stop everything, set `AUTO_MERGE` to `off`. To stop
only the dependency updates and the other upkeep, set `UPKEEP` to `off`.
