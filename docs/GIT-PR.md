# Testing on the branch and opening the PR

The detail behind `.claude/rules/git.md` § *Test on the branch* and
§ *Push and open the PR*, kept out of the rules file so it doesn't load into
every session. Read it before pushing a branch or writing a PR body. Where the
two disagree, `git.md` wins and the disagreement is a bug to fix.

## Test on the branch, before merge

A PR is mergeable only when everything that can prove the change has run
**against the branch** and passed. `workflow.readyGates` is the enforced list,
in order: `verify.full` on the branch head, CI `check`, the full browser suite,
the Vercel preview, Lighthouse, a changed workflow run on the branch, and the
owner's preview walk for UI. Claude opens its PRs ready for review (D-145), so
CI checks every project from the first push (a draft checks the core projects
until it gets the `e2e:full` label, D-80). Claude watches that run in the
background rather than waiting on it, and fixes a failure on the branch
(`gh run view <id> --log-failed`, reproduced locally in the failing project)
and pushes again. Every push to `main` always gets the full suite.

Which specs a PR runs follows the paths it changed (D-173, roadmap 0.15;
`scripts/lib/ci-scope.mjs`):

| The PR changes | The browser suite runs |
|---|---|
| Only one medium's routes, components (the map names them) and specs, besides docs and unit tests | That medium's specs at every project their tags say (D-161), plus the `@critical` set at the critical projects (`E2E_CRITICAL`: the core projects but w360-light) |
| Several media's own files | Each of those media, plus the critical set |
| A medium's file that a spec of another area imports | That area too |
| Only shared specs | The shared specs, plus the critical set |
| Anything shared or unmapped: `src/db/`, `src/lib/`, `etl/views.sql`, a shared component, `globals.css`, `src/proxy.ts`, `package.json` or the lockfile, the Next or Playwright config, `test/e2e/helpers.ts`, `.github/`, a path the map doesn't name | Every area |
| Only docs, `.claude/`, `backups/` or root markdown | Nothing: the suite and the build are skipped |

A push to `main`, the nightly run on `main` (08:00 UTC) and a PR labelled
`e2e:full` or from a branch `fix/main-<run>` (D-298) run every area. The scope job's log and summary name the areas and
the paths that chose them, and each shard's name carries them
(`e2e full comics 3/10`; `e2e full 3/10` is every area). A PR the owner or
Claude judges risky, such as a refactor with no clear area, gets `e2e:full`
before merge: a failure found only on `main` means reverting it. A failed
nightly emails the owner, and Release refuses that commit until it is green.

A later push that adds only docs (a close-out, an accept) skips the browser
suite and the build when an earlier run on the branch passed every area it
needs now and nothing else differs, the base included (D-145): the scope
job's log names that run. A run that covered only some areas never counts as
a full pass.
The `e2e-budget` job (D-161, D-277) then fails a PR that itself adds more than
1 minute of browser-suite time; its summary lists the costliest new tests. A PR
that ran only some areas (0.15) is judged by them: each area against main's
tests of that area, the growth named by area. Tag each new test for what it
checks (untagged behaviour, `FLOOR`, `FEEL`) before asking for more: the
owner's `e2e-growth` label accepts the growth for one PR. Claude asks for it
only once `e2e-budget` has failed on the PR's growth, in the PR body under
**E2E growth** with the reason: never in advance, and it never adds the label
itself. A shard past 6 minutes is a warning that needs no label: the suite's
size is `main`'s, and the nightly run opens an issue when it stays over.
Claude tells the owner the PR is done only when every gate it can check has
passed, and lists the owner's gates in its report; when it stops with one
failing, it turns the PR into a draft (`gh pr ready <n> --undo`).
"It will show up on `main`" is not a test:
a failure found after merge means reverting `main`. Run every suite that
applies, not just the one nearest the change.

Before pushing, locally:

- `/verify`: typecheck, lint, `npm run test:no-e2e` (tokens, migration
  checks, test-db reset, vitest, SQL view tests, ETL unittests), and the
  browser specs the branch added or changed in w390-light and w360-light (each test once, 0.17)
  (`node scripts/test-files.mjs <specs>`). The whole browser suite and the
  build run only in CI (D-141): its every-project run is the gate.
- A branch that changes only docs, `.claude/`, `backups/` or root markdown
  runs `npm run verify:docs` instead of `/verify` (D-145): every vitest,
  unittest or SQL test that names a changed file (some pin what a doc says),
  and the task-file parse when a task file changed. It exits 2 and runs
  nothing when the branch changes anything else.
- The task's own **Check:** from `docs/05-roadmap.md`, exactly as written.
- Schema or query changes: the `schema-reviewer` subagent (CLAUDE-CODE.md §3,
  phase 4). Phases 1 and 3 also get the adversarial review pass (standing
  rule 5, `docs/06-tasklist.md`).
- Migrations that drop or retype a column: the up → down → up test.
- Anything else the change touches that has a test path: an ETL script's
  `--dry-run`, `npm run sidecars` after a sidecar change, and, once they
  exist, the e2e and axe runs a task names. `test/perf.test.ts` (in `npm test`)
  holds the Lighthouse job's gate, comment and route list to account (task 0.10).

After pushing, on GitHub:

- CI (`gh pr checks <n> --watch`) is green, and so is **Preview**
  (`preview.yml`, D-290), which asks Vercel for a deployment only when the app
  changed. After a docs-only push it links to the earlier build, which serves the
  same app. A yellow one that names Vercel's daily limit needs nothing: the
  workflow asks again when a CI run ends, and each half hour while a lane runs. To
  ask now: `gh workflow run preview.yml`. A red one is a failed build, or the
  workflow's own fault: its log says which, and re-running it asks again.
- **Lighthouse** (`.github/workflows/lighthouse.yml`, task 0.10) runs on that
  preview once it deploys and is green, and its PR comment shows nothing over
  budget. **Only while its switch is on** (D-158): the repo variable
  `LIGHTHOUSE_MODE` set to `on`; unset or anything else is off, and the gate is
  skipped (say so in the PR). It measures each route with one Lighthouse
  load (RSC prefetches blocked) and one tap run (task 0.14); before 0.14 a
  measured deploy, three of each, spent about 22 s of the Vercel account's
  4 h a month of Active CPU. The owner runs it by hand with
  `gh workflow run lighthouse.yml --ref <branch>` (that branch head's preview,
  reported on its PR), `-f url=<deployment>` or `-f dry_run=true` (plan only;
  it prints what an automatic run would decide);
  Claude never flips the switch or dispatches a run unasked, and a lane's session
  never dispatches one at all (D-295). An automatic run
  waits 5 minutes after the preview deploys and measures only if its commit is
  still the PR's head, so a burst of pushes gets one measurement and the gate
  reads the last push's run; and once the UTC month's automatic measured runs
  reach the repo variable `LIGHTHOUSE_MONTHLY_CAP` (default 100 when unset) it
  stops and its PR comment says the cap was reached: then the gate needs a hand
  run (task 0.14b). A hand run is exempt from both: it neither waits nor is
  capped. It fails on a route handler requested during a load or prefetch,
  growth over main's last measured run past D-142's limits (JS by more than
  3,000 bytes, document + RSC by more than 10% and 1,500 bytes, requests by
  more than 3; task 0.13), bytes or requests over the ceilings in
  `scripts/perf/budget.json`, CLS of 0.1 or more, or an accessibility score
  under the recorded one. A new page, at any depth, adds its route to
  `scripts/perf/routes.mjs` and its budget in the same PR, or is listed as
  unmeasured with a reason in `test/perf.test.ts` (task 0.14c).
- **Perf growth** (task 0.13, D-142). When the Lighthouse comment lists growth
  that fails the job and the growth is the point of the PR (a feature that
  needs the code, not an accident to trim first), the PR body gets a
  **Perf growth** section: each route and number the comment names, and why
  the growth is worth it. Only the owner adds the `perf-growth` label that
  accepts it: Claude asks for it there, and Claude never adds the label, even
  to turn its own PR green. Adding or removing
  the label re-runs the head's last report on the numbers it already measured
  (the `rejudge` job): no new push, no page loaded, nothing counted against
  `LIGHTHOUSE_MONTHLY_CAP`. A PR whose growth the label accepted needs nothing
  else; a ceiling it passes is raised only with a decision (D-n), never in the
  feature's PR.
- **A docs- or tests-only PR has neither gate.** A PR that changes only
  backups, docs, design, tests (`test/`, `vitest.config.ts`,
  `playwright.config.ts`), tooling in `scripts/`, CI or Claude config (`needsBuild` in
  `scripts/lib/release.mjs`) gets no Vercel build, from its first push, and
  Lighthouse's `plan` measures nothing on it. The same holds for a later push of
  only those files, such as a CI fix round that touches only tests: **Preview**
  links the earlier build. Its `check` still runs: without the
  browser suite and the build when only docs changed, with them when tests did
  (`scripts/lib/ci-scope.mjs`). A PR that changes
  `lighthouse.yml` is always measured. To build one again with a changed
  environment variable, Redeploy its preview on Vercel (START-HERE 10e).
- UI changes: open the Vercel preview at 360–412px and walk the changed screen
  and its states against `design/mockups.html`. Say what you looked at.
- A changed workflow runs on the branch before merge:
  `gh workflow run <file> --ref <branch>`, then `gh run watch <id> --exit-status`.
  A workflow with only a `schedule` trigger gets `workflow_dispatch` so it can
  be run. If the run has side effects (the backup commits a dump to the branch),
  say so in the PR. Workflows triggered by `pull_request` are tested by the PR
  itself. For `release.yml` and its scripts, use `npm run release:dry-run`
  (`.claude/rules/git.md` § *Merging*).

Tests only ever touch `TEST_DATABASE_URL`. If it is not set locally, say which
suites ran locally and which ran only in CI. Never point a test at
`DATABASE_URL` to get it to run.

Something that truly can't run before merge (a Neon-only behaviour, the
production deploy) is named in the PR under **How it was verified**, with the
exact check to run straight after merge. That is the exception, and it needs a
reason.

A test suite added by a task goes into `npm run test:all` (or CI) and into the
list in the same PR, so the next branch runs it too.

Tick the task's checkbox in `docs/05-roadmap.md` in the same PR.

## Push and open the PR

```bash
git push -u origin <branch>
gh pr create --base main --title "<same form as a commit subject>" --body-file <file outside the repo>
```

Once the local gates in *Test on the branch* pass, push and open the PR
without asking first, attended or not (owner, 2026-10-09). The owner reviews
the PR, not a prompt before it exists. Pushing to `main`, force-pushing and
merging still never happen without the owner.

The PR opens ready for review (owner, 2026-11-11, D-145), which starts the
full browser suite and Claude's PR review at once; a `[BLOCKED]` PR opens as a
draft. The review covers the PR as it was then: after a later push that changes
code, add the label `review:again` to have it reviewed again (D-278). Ready for
review is not ready to merge: the owner merges once the gates in *Test on the
branch* are green. A lane task's PR can merge itself, and so can Dependabot's
small updates and a small fix of a red `main`: [AUTO-MERGE.md](AUTO-MERGE.md)
says when.

The PR body has these sections:

- **What**: the change in a few bullets.
- **Why**: the problem, with task, decision and review IDs.
- **How it was verified**: each suite and check from *Test on the branch*, run
  where (locally, CI, a workflow run on the branch with its link, the preview),
  and what it returned. Anything that could only be checked after merge, and why.
- **Follow-ups**: anything noticed and deliberately left out. Every bullet
  ends `→ <path> § <section>` or `→ not tracked: <reason>`.

End it with the attribution line the session gives you. Then watch CI with
`gh pr checks <n> --watch` and fix a red check on the same branch with a new
commit. Tell the owner the PR is ready only once every check in *Test on the
branch* has passed.

## The protect-main ruleset

`main` is protected by the repository ruleset `protect-main` (2026-11-20,
possible since the repo went public): no deletion, no force push, linear
history, a PR with squash as the only merge method and every review thread
resolved, and the `check` and `Preview` checks green, both from GitHub Actions. Its
bypass list is empty on purpose: Claude runs `gh` as the owner, so an admin
bypass would be Claude's too. Branches need not be up to date with `main`
(`.claude/rules/git.md` § *Merging*). Keep the `Bash(...)` and
`PowerShell(...)` deny rules in `.claude/settings.json` anyway: they stop
Claude before GitHub has to.

`npm run drift -- <PR number>` says "update first" for a conflict, a file both
sides changed, a migration on each side, or a dependency bump or shared code on
`main`. `/implement-task` runs it at close-out, before the close-out push, and
rebases when it says so (owner, 2026-11-20; the ready gate "Up to date enough
with main", `.claude/project/implement-task.md` § *Check drift at close-out*).
The owner's drift check before merging stays: `main` can move after close-out.
A merged Dependabot bump is not live until Release runs. To bring a Dependabot
PR up to date, comment `@dependabot rebase` on it: after a rebase by hand it no
longer merges itself.
