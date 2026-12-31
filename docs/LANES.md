# Running lanes: the owner's guide

How to start, follow and stop a lane, and what it needs from you. The rules
behind it are in [AUTO-MERGE.md](AUTO-MERGE.md), which wins if the two disagree.

**A lane** is a list of related tasks that a script works through by itself. For
each task it starts a Claude session, waits for CI and the review, and moves on
once the PR has merged. Most PRs merge themselves. The rest wait for you.

## Commands

Run these in a terminal, in the main project folder with `main` checked out. You
don't need a Claude chat.

| To | Run |
|---|---|
| See every lane and its tasks | `npm run lane` |
| See what a lane would do next | `npm run lane -- split --dry-run` |
| Get the newest version of the script first | `git pull --ff-only` |
| Start a lane, or carry on with one that stopped | `npm run lane -- split` |
| The same, on your second subscription | `npm run lane -- split --account 2` |
| Do one task and stop | `npm run lane -- split --one` |
| See what an upkeep job would do | `npm run lane -- --job docs --dry-run` |
| Do one upkeep job, with no lane running | `npm run lane -- --job docs`, or another name from the list below |
| Do one first, then the lane's tasks | `npm run lane -- split --job docs` |
| See which merged branches and worktrees can go | `npm run prune:merged` |
| Delete them | `npm run prune:merged -- --apply` |

Each lane needs its own terminal window, and each subscription runs one lane at a
time. Leave the window open and the PC on, plugged in and online.

**Upkeep jobs** ([UPKEEP.md](UPKEEP.md)) look after the code, CI and docs. You start
each one by hand the first time. Once that has gone well, a running lane starts it when
it is due, between two tasks, and asks you to merge its PR. At most two start in a week.

| Name | What you get | How often |
|---|---|---|
| `cleanup` | Unused code removed | 14 days |
| `docs` | Docs that match the code again | 30 days |
| `debt` | At most 5 new tasks for messy code and weak tests | 30 days |
| `speed` | One thing made faster in CI or on the PC, with times before and after | 30 days, sooner after a slowdown |
| `lanes` | A report on where lanes lose time, with proposed changes | 30 days |
| `app` | A report on the slowest queries and pages, and at most 5 new tasks | 30 days |
| `architecture` | Proposals for the app's structure | 90 days |

## Following along

- **The window** prints a line for each step.
- **The Lanes issue** on GitHub shows the same: the task in hand, its status, the
  latest steps and what comes next.
- **A digest** arrives there soon after 8:00 each morning if anything merged
  itself, with the choices the sessions made that you might have made differently.
  It needs a lane running at that time; otherwise it may come a day later.

## What you do, from your phone or PC

| When | Do this |
|---|---|
| An issue asks a question | Reply in that issue. The number of an option is enough |
| An issue asks you to merge a PR | Do the checks it lists, look at the PR and merge it. That accepts the task too. No reply needed: a reply can't merge it |
| That PR brings new tasks | Merging it approves them, with the lane and merge level its table shows. Reply with a task's name to leave it out |
| That PR is the `app` job's | Reply `measure` if you want the pages timed too. Each time uses one Vercel deployment and some of its CPU allowance |
| That PR holds a plan | Merging it approves the plan, and the lane starts building |
| You want something changed first | Reply in the issue, not on the PR: the lane reads only the issue |
| You don't want the task done now | Close the issue without a reply. The task is skipped until the lane is next started |
| A PR merged itself | Look when it suits you, then remove its `unreviewed` label. At 8 of them, no new task starts |
| Something merged that is wrong | Ask for a fix in a Claude chat |

Look at the merged PRs before you run **Release**. Nothing is live until you do.

## Stopping

| To | Do this |
|---|---|
| Stop one lane from your phone | Comment `stop split` on the Lanes issue. It stops after the session in hand |
| Stop every lane | Comment `stop` there |
| Stop at once | Press Ctrl+C in its window |
| Keep one PR from merging itself | Add the label `hold` to it |
| Turn off all self-merging | On GitHub: Settings → Secrets and variables → Actions → Variables, set `AUTO_MERGE` to `off`. Lanes stop too |
| Turn off upkeep, and keep the lanes | In the same place, set `UPKEEP` to `off`. That stops Dependabot's own merges and the weekly check too |

Stopping loses no work. The same command carries on from there.

## When something looks wrong

- **The PC restarted or was off.** Nothing starts again by itself. Run the lane's
  command again. After 2 hours without a sign of life you also get an issue, but
  GitHub can be hours late with it.
- **It says it waits for the usage limit.** Leave it. It carries on when the limit
  resets.
- **It says it waits for Vercel's daily limit.** Leave it. Vercel allows 100
  deployments a day, and previews may use 90 of them. A PR that changes the app can't merge until there is room again,
  and a running lane asks for its preview each half hour. One that changes only docs, tests or
  tooling needs no room.
- **It says it waits for `main` to be green.** CI failed on `main`. Leave it: the lane
  runs the failed part again, and then fixes it. A small fix merges itself. You get an
  issue if the fix is yours to merge, or if the lane can't fix it: then ask in a Claude
  chat. With no lane running, nothing fixes it by itself.
- **You merged a change to the lane script.** A running lane keeps the old version.
  Stop it, pull `main` and start it again, best while it waits for CI or for you.

## What still needs a Claude chat

- Turning roadmap entries into tasks (`/new-task`), and giving them a lane. You
  approve lanes and merge levels by merging that PR.
- Choosing between designs, and planning what comes next.
- Fixing something that merged, or the workflow itself.
