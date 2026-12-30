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
| 3 | Claude jobs in the lane script: cleanup and docs | Built 2026-12-30. Each still needs its first run, which the owner starts |
| 4 | The other five Claude jobs | Not started. Waits for PR 3's two to have each run well once |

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

Run by the lane script between two tasks (D-293). Cleanup and the docs check are
built; the others are PR 4.

| Job | When | What | PR |
|---|---|---|---|
| Cleanup | Every 2 weeks | What the scripts found, in one small PR | 3 |
| Docs check | Every 30 days | Docs that no longer match the code, `docs/STATUS.md` first | 3 |
| Technical debt and weak tests | Monthly | Only code changed since the last run, at most 5 new tasks | 4 |
| Speed of CI and local development | Monthly, or after a reported slowdown | One PR, with times before and after. Actions can't measure the PC, so local times come from the lanes' logs. Start with CI's `tests` job: its median went from 3.0 to 7.5 minutes in the nine weeks to 2026-12-29 | 4 |
| Lane review | Monthly | Where lanes got stuck, needed fix rounds or used the most tokens, with proposed changes | 4 |
| App speed | Monthly | The slowest pages (the Lighthouse workflow, on a preview) and queries (on the test database). Never production | 4 |
| Architecture | Every 3 months | Proposals only, no code | 4 |

### When one starts

A lane that is running looks at each gap between two tasks, and starts the most
overdue job when all of this holds. With no lane running, nothing starts.

- `UPKEEP` and `AUTO_MERGE` are `on`, `main` is green and fewer than 8 merged PRs
  wait for the owner's look.
- Its days are up since its last start, and fewer than two jobs started in the
  last seven days.
- Its last PR isn't open any more.
- No other lane is running, and the lane wasn't started with `--one`.
- Cleanup has an entry it may take.
- **The owner has started it by hand once, and that went well**: its PR merged, or
  it found nothing to change. Until then it never starts by itself.

By hand, only the due date, the weekly cap and the first run don't count:

```powershell
npm run lane -- --job docs              # one job alone, while no lane runs
npm run lane -- split --job docs        # the lane does the job first, then its tasks
npm run lane -- --job docs --dry-run    # whether it would start, and all its session would be told
npm run lane                            # the lanes, and below them what each job waits for
```

A dry run fetches `main` and writes nothing else, on the PC or on GitHub.

### What happens then

A job gets its own branch (`chore/upkeep-cleanup-<date>`, `docs/upkeep-check-<date>`)
and goes through a task's steps: CI, the review, rounds of fixes, questions in a
`needs-you` issue. It ends in one of these ways:

- **One PR, which the owner merges.** An issue asks for it. The lane goes on with its
  tasks meanwhile. Closing the PR is a no, and nobody asks why.
- **Nothing worth a PR.** No PR and no issue.
- **`UPKEEP` turned off.** A session that is running finishes its turn. After that the
  job gets no other, and its branch and PR stay as they are.

The lane script checks the PR's files itself. It sends a PR back when cleanup
deletes a test the owner hasn't answered about, or touches `src/db` too early or the
schema, the views or a migration at all, and when the docs check changes anything
but docs, or a decision, a task, a **Check:** or a tick.

When each job ran, and how it ended, is in `.claude/state/upkeep.json` on the PC.
If that file is lost, each job needs a first run by hand again.

**App speed needs the owner's go for each Lighthouse run** (D-158): every run
uses the Vercel account's CPU allowance.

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
- New tasks arrive in a PR the owner merges. A job never sets a task's `lane` or
  `merge` any other way.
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

**PR 4: the other five Claude jobs.**

**Done, for each PR:** its tests would have failed before the change, CI is
green, this file is up to date, and the owner has been told in plain English what
now happens by itself, what they still do, and how to turn it off. Then stop: the
owner merges, and starts the next one in a new session with "Continue
docs/UPKEEP.md with PR 4".
