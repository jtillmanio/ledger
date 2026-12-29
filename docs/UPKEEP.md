# Upkeep

Scheduled jobs that keep the code, CI and docs healthy without the owner having
to ask (D-289). This is the whole plan, checked against the repo on 2026-12-29.
It is built as four PRs, one session each. A session works from this file: it
checks its own PR's part again, gives a short plan, and waits for the owner's go
before writing code.

| PR | What | Status |
|---|---|---|
| 1 | This plan, and Dependabot's small updates merging themselves | Built 2026-12-29; works once merged and `UPKEEP` is `on` |
| 2 | The weekly scripts and the **Upkeep** issue | Not started |
| 3 | Claude jobs in the lane script: cleanup and docs | Not started. Waits for the `pilot` lane to end |
| 4 | The other five Claude jobs | Not started. Waits for PR 3's two to have each run well once |

## The switch

The repo variable `UPKEEP`: `on` or `off`, and unset is off. Only the owner
changes it. Upkeep merges nothing unless `AUTO_MERGE` is `on` too.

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

- **Unused things:** consider knip, with a baseline of accepted findings.
  Next.js route files, scripts run by hand and the Python in `etl/` will look
  unused when they aren't.
- **Environment variables:** compare names only, and only report them: some are
  used only in Vercel or GitHub. Never read any `.env` file. `docs/SERVICES.md`
  lists the names. The tracked `.env.example` holds names too, but Claude's
  permissions block it with the rest: ask the owner in PR 2 whether the script
  may read it.
- **Known security holes in packages:** no job. Dependabot alerts and security
  updates already do this.

## Claude jobs

Run by the lane script between two tasks. At most two a week, the most overdue
first.

| Job | When | What | PR |
|---|---|---|---|
| Cleanup | Every 2 weeks | What the scripts found, in one small PR | 3 |
| Docs check | Monthly | Docs that no longer match the code. `docs/STATUS.md` was last updated 2026-12-02 | 3 |
| Technical debt and weak tests | Monthly | Only code changed since the last run, at most 5 new tasks | 4 |
| Speed of CI and local development | Monthly, or after a reported slowdown | One PR, with times before and after. Actions can't measure the PC, so local times come from the lanes' logs | 4 |
| Lane review | Monthly | Where lanes got stuck, needed fix rounds or used the most tokens, with proposed changes | 4 |
| App speed | Monthly | The slowest pages (the Lighthouse workflow, on a preview) and queries (on the test database). Never production | 4 |
| Architecture | Every 3 months | Proposals only, no code | 4 |

**App speed needs the owner's go for each Lighthouse run** (D-158): every run
uses the Vercel account's CPU allowance.

## Safety rules

- The owner merges everything here, except Dependabot's small updates.
- The cleanup job may merge itself later. After the owner has merged its first
  two PRs, propose a merge gate rule for it: only deletions, only level 1 and 2
  paths, never a test.
- Deleting a test always waits for the owner, with what else covers the same
  behaviour.
- Cleanup leaves `src/db` alone until the `split` lane is finished: that lane
  moves nearly everything there.
- New tasks arrive in a PR the owner merges. A job never sets a task's `lane` or
  `merge` any other way.
- The repo is public. No secret or personal detail goes in an issue or PR. An
  unfixed security finding is never written up in public: tell the owner
  privately.
- Merging is not deploying. Release stays the owner's.

## The PRs

**PR 2: the weekly scripts.** One **Upkeep** issue, updated in place, not a new
one each week. Run the workflow on the branch before it merges.

**PR 3: Claude jobs in the lane script.** What is due, the caps, the skip rule, a
dry run, and a way to start one job by hand. Only the cleanup and docs jobs.
Start it after the `pilot` lane has ended: it changes the script that lane runs
on.

**PR 4: the other five Claude jobs.**

**Done, for each PR:** its tests would have failed before the change, CI is
green, this file is up to date, and the owner has been told in plain English what
now happens by itself, what they still do, and how to turn it off. Then stop: the
owner merges, and starts the next one in a new session with "Continue
docs/UPKEEP.md with PR 2".
