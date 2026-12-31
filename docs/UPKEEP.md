# Upkeep

Scheduled jobs that keep the code, CI and docs healthy without the owner having
to ask (D-289). This is the whole plan, checked against the repo on 2026-12-29.
It is built as four PRs, one session each. A session works from this file: it
checks its own PR's part again, gives a short plan, and waits for the owner's go
before writing code.

| PR | What | Status |
|---|---|---|
| 1 | This plan, and Dependabot's small updates merging themselves | Merged 2026-12-29 (#694) |
| 2 | The weekly scripts and the **Upkeep** issue | Merged 2026-12-29 (#701); runs every Monday |
| 3 | Claude jobs in the lane script: cleanup and docs | Merged 2026-12-30 (#714). The docs check has run well once (#718). Cleanup waits for its first run, which the owner starts |
| 4 | The other five Claude jobs | Built 2026-12-30. Each still needs its first run, which the owner starts |

## The switch

The repo variable `UPKEEP`: `on` or `off`, and unset is off. Only the owner
changes it. Upkeep merges nothing unless `AUTO_MERGE` is `on` too. The weekly
check merges nothing, so it needs only `UPKEEP`. The Claude jobs merge nothing
either, but a lane runs them, and a lane needs `AUTO_MERGE`.

```powershell
gh variable set UPKEEP --body on    # off stops it
```

## Principles

- Look on a schedule, open work only when something is worth fixing. No findings
  means no PR and no issue.
- Report only what is new since last time. The big audits were all done in late
  December 2026. Never report again what they, the roadmap or an open task
  already hold: `docs/review/tech-debt.md`, `code-audit.md`, `test-audit.md`,
  `architecture-review.md` and `screen-audit.md`.
- Every job has a cap, and skips its turn while its last PR still waits for the
  owner.
- Extend what exists before adding something new. `e2e-watch` in `ci.yml`
  already watches the browser suite's time every night (D-277), and the nightly
  backup already tests a restore.
- One lane runs at a time for now, so upkeep never runs Claude beside a lane.
  (`docs/AUTO-MERGE.md` § *The lanes* still describes two side by side.)

## Script jobs

GitHub Actions, no Claude usage, work with the PC off.

| Job | When | What | PR |
|---|---|---|---|
| Dependabot | Weekly | Small updates merge themselves: `docs/AUTO-MERGE.md` § *Dependency updates* | 1 |
| Unused things | Weekly | Dead code, unused routes, packages and environment variables. New ones only | 2 |
| CI speed | Weekly | Only a clear slowdown against recent weeks, not one slow run. The browser suite's own time is `e2e-watch`'s | 2 |

### The weekly check

`.github/workflows/upkeep.yml` runs `scripts/upkeep.mjs` every Monday at 11:17
UTC (D-291). It keeps one **Upkeep** issue up to date and never opens a second:

- Something new: a comment with only that, which notifies the owner, and the
  issue's text lists everything still open. Nothing new: it does nothing.
- An entry leaves the text when it is fixed or accepted. With none left the issue
  closes, and the same one opens again for the next finding.
- The owner can close it to put it away. It stays closed until something new.
- The issue is locked, so only people with write access can comment, and a text
  that looks like it holds something private is not posted (the run fails).

`npm run upkeep` on the PC says the same and posts nothing. To run the real one by
hand: `gh workflow run upkeep.yml`.

- **Unused code and packages:** knip (`knip.jsonc`), run twice: once with the
  tests, once on what the app and the scripts run, which finds code only tests
  keep alive.
- **Pages and routes:** knip counts every Next.js route file as used, so the
  script looks for an address in the code that leads to each one.
- **Scripts and the Python in `etl/`:** one that no command, workflow, doc or other
  script names.
- **Environment variables:** names only. A name in `docs/SERVICES.md` or
  `.env.example` that no code reads, and one the app, `etl/` or a workflow reads
  that `docs/SERVICES.md` lacks. From `.env.example` it takes what stands before
  each `=` (the owner allowed that file, 2026-12-29). It opens no other `.env`
  file. It can't see what is set in Vercel or GitHub.
- **CI speed:** each week's median over 12 of `main`'s green runs. It reports a week
  at least 25% **and** a minute slower than the median of the four before it, for
  the `tests` job and for a browser shard's time around its tests. A slowdown that
  stays becomes the new normal after a few weeks and leaves the issue.

**What it leaves out:** what an open task or roadmap entry names, what a review in
`docs/review/` calls unused, and what `scripts/upkeep-baseline.json` accepts. The
run's log lists each with what holds it. To accept a finding, add its name there
with a reason. Names count, not files, so moving a function is not news.

- **Known security holes in packages:** no job. Dependabot alerts and security
  updates already do this.

## Claude jobs

Run by the lane script between two tasks (D-293, D-295). The first two are PR 3's,
the others PR 4's. `--job` takes the name in the first column.

| Job | When | What its PR holds |
|---|---|---|
| `cleanup` | Every 14 days | What the scripts found, in one small PR |
| `docs`: docs check | Every 30 days | Docs that no longer match the code, `docs/STATUS.md` first |
| `debt`: technical debt and weak tests | Every 30 days | At most 5 new tasks, from the code that changed since its last good run |
| `speed`: speed of CI and local development | Every 30 days, or from 14 when the weekly check reports a slowdown | One improvement, with times before and after. GitHub can't measure the PC, so local times come from the lanes' logs |
| `lanes`: lane review | Every 30 days | A part in `docs/review/lane-review.md`: where lanes got stuck, what took rounds of fixes and what used the most, with at most 5 proposed changes |
| `app`: app speed | Every 30 days | A part in `docs/review/app-speed.md` on the slowest queries and pages, and at most 5 new tasks |
| `architecture` | Every 90 days | A part in `docs/review/architecture-review.md`: at most 5 proposals, no code and no tasks |

Each looks first at what the reviews in `docs/review/`, the roadmap and the open tasks
hold, and leaves that out. It also gets the follow-ups of its own last PR that ended
`→ not tracked`, so nothing it noticed is lost.

### When one starts

A lane that is running looks at each gap between two tasks, and starts the most
overdue job when all of this holds. With no lane running, nothing starts.

- `UPKEEP` and `AUTO_MERGE` are `on`, `main` is green and fewer than 8 merged PRs
  wait for the owner's look.
- Its days are up since its last start, and fewer than two jobs started in the
  last seven days, all seven counted together.
- Its last PR isn't open any more.
- No other lane is running, and the lane wasn't started with `--one`. In a `--next`
  run (D-299), no other lane holds a job either.
- Cleanup has an entry it may take.
- **The owner has started it by hand once, and that went well**: its PR merged, or
  it found nothing to change. Until then it never starts by itself.

By hand, only the due date, the weekly cap and the first run don't count:

```powershell
npm run lane -- --job docs              # one job alone, while no lane runs
npm run lane -- split --job docs        # the lane does the job first, then its tasks
npm run lane -- --job docs --dry-run    # whether it would start, and all its session would be told; works beside a lane
npm run lane                            # the lanes, and below them what each job waits for
```

A dry run fetches `main` and writes nothing else, on the PC or on GitHub.

### What happens then

A job gets its own branch (`chore/upkeep-cleanup-<date>`, `docs/upkeep-debt-<date>`)
and goes through a task's steps: CI, the review, rounds of fixes, questions in a
`needs-you` issue. It ends in one of these ways:

- **One PR, which the owner merges.** An issue asks for it. The lane goes on with its
  tasks meanwhile. Closing the PR is a no, and nobody asks why. A reply there is a
  change to make. A reply can't merge it: `1` or `merge` gets the link back.
- **Nothing worth a PR.** No PR and no issue.
- **`UPKEEP` turned off.** A session that is running finishes its turn. After that the
  job gets no other, and its branch and PR stay as they are.

The lane script checks the PR's files itself, and sends it back when it does what the
job may not:

| Job | Sent back when it |
|---|---|
| Cleanup | deletes a test the owner hasn't answered about, touches `src/db` too early, or the schema, the views or a migration at all |
| Docs check | changes anything but docs, or a decision, a review, a task, a **Check:** or a tick |
| Debt, app speed | does more than add tasks (for app speed, its report too), brings more than 5, or changes a line, a tick or a task that exists |
| Speed | touches the app, the ETL, `.claude/`, or what decides or runs a merge, a lane, a preview, a backup or Release; or deletes a test the owner hasn't answered about |
| Lane review, architecture | changes any file but its own report |

A new task carries the `lane` and `merge` the job proposes. It counts from the owner's
merge, and the PR's table shows both. Replying with a task's name leaves it out.

When each job ran, and how it ended, is in `.claude/state/upkeep.json` on the PC.
If that file is lost, each job needs a first run by hand again.

The speed job's PR goes back to its session once, when CI has finished on it, to put
the times after beside the times before.

### App speed

- **Queries** cost nothing outside the PC. `npm run perf:queries` fills the
  worktree's own test database with made-up data at the library's size
  (`test/library.ts`), times every query of each page (`test/pages.ts`) and empties it
  again. That shows which query is slow and how it grows, not the exact time in
  production. `-- --explain /books` adds a page's query plans.
- **Pages** need the owner's go for each Lighthouse run (D-158): every run uses the
  Vercel account's CPU allowance. The job's PR comes with the numbers of earlier runs.
  Replying `measure` in its issue is the go for one run: the lane script has a preview
  of that PR built (one of Vercel's 100 deployments a day), runs Lighthouse on it, and
  has the session put the times in the report. Without room for a preview that day it
  measures nothing and says so.
- **Never production.** The lane gives Lighthouse only the address of the PR's own
  preview, and the workflow refuses production's.
- No session can start Lighthouse: the hook on its commands refuses it.

## Safety rules

- The owner merges everything here, except Dependabot's small updates.
- The cleanup job may merge itself later. After the owner has merged its first
  two PRs, propose a merge gate rule for it: only deletions, only level 1 and 2
  paths, never a test.
- Deleting a test always waits for the owner, with what else covers the same
  behaviour.
- The cleanup job takes its work from the Upkeep issue's text, never from a
  comment. The lane script reads the text, without the comments, and refuses it when
  anyone but the workflow edited it last.
- Cleanup leaves `src/db` alone until every task of the `split` lane is Done: that
  lane moves nearly everything there.
- Cleanup only removes. What is missing (a package, a command) and what
  `.env.example` names it leaves to the owner.
- New tasks arrive in a PR the owner merges, at most 5 in each. A job never sets a
  task's `lane` or `merge` any other way.
- The numbers about the lanes hold task names, counts, times and shares, never what a
  session said or ran, since they reach a public PR.
- The repo is public. No secret or personal detail goes in an issue or PR. An
  unfixed security finding is never written up in public: tell the owner
  privately. A job's session writes it to a file that git ignores, the lane script
  moves that to `.claude/state/lanes/` on the PC, and an issue says only that a note
  is there.
- Merging is not deploying. Release stays the owner's.

## The PRs

**PR 2: the weekly scripts.** One **Upkeep** issue, updated in place, not a new
one each week. Run the workflow on the branch before it merges.

**PR 3: Claude jobs in the lane script.** What is due, the caps, the skip rule, a
dry run, and a way to start one job by hand. Only the cleanup and docs jobs. It
changes the script every lane runs on, but it can be built beside a running lane, in
a worktree of its own (owner, 2026-12-29): a lane keeps the version it started with.
Start no real job while a lane runs. Stop the lane before the merge, then pull `main`
and start it again.

**PR 4: the other five Claude jobs.** What each PR may hold, checked by the script;
`npm run perf:queries`; `measure`; and the lanes' numbers, kept when their logs go.

**Done, for each PR:** its tests would have failed before the change, CI is
green, this file is up to date, and the owner has been told in plain English what
now happens by itself, what they still do, and how to turn it off. Then stop: the
owner merges. PR 4 is the last one.
