# Git: branches, commits, PRs

Loaded for every session. Follow these without being asked: GitHub's
`protect-main` ruleset can't see all of them. The switches in
`.claude/kit.json` (`workflow.*`) are the one place they are set; this file
says what they mean here.

## Never commit to `main`

Every change, including a one-line doc fix, goes on a branch and reaches `main`
through a PR. Never `git commit` while `main` is checked out, never
`git push origin main`, never force-push `main`.

Start every piece of work from an up-to-date `main`:

```bash
git switch main
git pull --ff-only
git switch -c <branch>
```

If the working tree already has changes you did not make, leave them alone:
they are the owner's work in progress. Don't stash, reset or commit them.

## Branch names

Lowercase, hyphenated, one purpose per branch.

| Work | Branch |
|---|---|
| A task in `docs/05-roadmap.md` | `task/<id>-<slug>`, e.g. `task/1.3-bulk-entry-parser` |
| A bug outside a task | `fix/<slug>`, e.g. `fix/backup-pg18` |
| A red `main` | `fix/main-<number of its failed CI run>` (D-298) |
| Docs only | `docs/<slug>` |
| Tooling, CI, deps, config | `chore/<slug>` |

Dependabot's own branches (`dependabot/...`) are the one exception.

One task per branch, one branch per PR. A problem that belongs to another
task isn't fixed in this diff: it goes in the PR's Follow-ups and is tracked
per `workflow.followUps` (`.claude/skills/track-follow-ups/classify.md`).
Four kinds of change to other files are allowed on a task branch:

- **Roadmap ticks**, in the close-out or accept commit: this task's items in
  `docs/05-roadmap.md`, and other Done tasks' still open
  (`.claude/skills/sync-roadmap/ticks.md`). Only the mark changes; never an
  item's text or **Check:** line, never an untick.
- **Task list Done ticks**, in the same commits: the `✅` in the Done cell of
  this task's row in `docs/06-tasklist.md`, and of rows whose tasks are all
  Done. Never another cell, an untick or a reorder.
- **Follow-up placements**, in the close-out commit (or a plans PR). Each
  traces to a Follow-ups bullet; none changes another task's acceptance
  criteria or a **Check:** line.
- **Archiving**: `git mv` of other Done task files into
  `docs/tasks/archive/` (`.claude/scripts/archive-done.ps1`), in a close-out,
  accept or plans commit. Never on `main`.

## Staging

Stage by path: `git add <file> <file>`. Never `git add -A`, `git add --all`,
`git add .` or `git commit -a`: they sweep in the owner's unrelated edits, `.env` variants and
scratch files. Run `git status` and `git diff --staged` before every commit and
read what is actually staged. If a file holds both your change and the owner's
uncommitted edits, stage only your hunks (build a patch and
`git apply --cached`; `git add -p` is interactive and unavailable) or ask.

Never commit `.env*`, `seed/`, `etl/.metron-cache.sqlite`,
`etl/.hardcover-cache.sqlite`,
`etl/.fandom-cache.json` or anything under `backups/` (the nightly job owns
it).

## Commit messages

```
<area>: <what the change does, imperative, lowercase>

<Why the change was needed and anything a reader of the diff cannot see:
the failure it fixes, the constraint it respects, what was ruled out.
Wrap at 72. Cite the IDs the docs use (task 1.3, D-18, R2-03).>

Co-Authored-By: ...
```

- Subject at most 72 characters, no trailing period, imperative ("add", not
  "added").
- `<area>` is the task for task work (`task 1.3: parse bulk-entry labels`),
  otherwise the part of the repo: `backup`, `ci`, `etl`, `db`, `views`,
  `ui`, `api`, `docs`, `deps`, `claude`.
- The body explains *why*; skip it only when the subject says everything.
- End with the attribution trailer the session gives you.
- Several commits per branch are fine; the PR is squash-merged, so its title
  and description are what `main` keeps.
- Never `--no-verify`, never `--amend` a commit that is already pushed.

## Test on the branch, before merge

A PR is mergeable only when everything that can prove the change has run
**against the branch** and passed. `workflow.readyGates` is the enforced list,
in order: `verify.full` on the branch head, CI `check`, the Vercel preview,
Lighthouse, a changed workflow run on the branch, and the owner's preview walk
for UI. "It will show up on `main`" is not a test: a failure found after merge
means reverting `main`. Run every suite that applies, not just the one nearest
the change.

- **Before pushing:** `/verify` and the task's own **Check:** exactly as
  written. A branch that changes only docs, `.claude/`, `backups/` or root
  markdown runs `npm run verify:docs` instead (D-145).
- **The browser suite runs whole only in CI** (D-141): `check` on a PR that is
  ready for review runs `npm run test:e2e:full`, sharded, and that run is the
  gate. Which areas it runs follows the PR's paths (D-173). A PR the owner or
  Claude judges risky (a refactor with no clear area) gets the `e2e:full`
  label before merge.
- **After pushing:** CI green, the preview deployed, Lighthouse green while its
  switch (`LIGHTHOUSE_MODE`, D-158) is on. Claude watches CI in the background
  and fixes a failure on the branch, up to `workflow.maxCiFixRounds` rounds.

**Read `docs/GIT-PR.md` before pushing** for the full checklist: which specs a
PR runs, reviewers, the up → down → up test, Lighthouse budgets, the UI preview
walk, running a changed workflow with `--ref`, and what goes in the PR when
something can only be checked after merge.

## Push and open the PR

```bash
git push -u origin <branch>
gh pr create --base main --title "<same form as a commit subject>" --body-file <file outside the repo>
```

Once the local gates pass, push and open the PR without asking first,
attended or not (owner, 2026-10-09). Pushing to `main`, force-pushing and
merging still never happen without the owner. The PR opens ready for review,
not as a draft (owner, 2026-11-11, D-145): CI checks every project from the
first push and Claude's PR review starts with it. Ready for review is not
ready to merge: the owner merges once the gates above are green. When Claude
stops with a gate still failing, it turns the PR into a draft
(`gh pr ready <n> --undo`) and says why. The body has **What**, **Why**, **How it was
verified** and **Follow-ups** (every bullet ends `→ <path> § <section>` or
`→ not tracked: <reason>`), as `docs/GIT-PR.md` spells out, and ends with the
attribution line the session gives you.

## Merging

The owner merges, with **Squash and merge**. Don't merge your own PR unless
the owner says to for that PR. The three exceptions are a lane task's PR,
Dependabot's small updates and a small fix of a red `main`, which GitHub merges
when the merge gate allows it (`docs/AUTO-MERGE.md`, D-287, D-289, D-298); the session itself still never merges, and
never edits `AUTO_MERGE` or `UPKEEP`, or a task's
`lane` or `merge` outside a lanes PR the owner merges. After a merge, `git switch main`,
`git pull --ff-only`, and delete the local branch.

Merging does not deploy. The owner runs the **Release** workflow (START-HERE
Step 13), which migrates the live database and promotes the build. Never start
it yourself, dry run included, unless the owner says to for that release: it
reads and writes the live database. One exception (owner, 2026-12-30): on a
branch that changes Release, start `npm run release:dry-run` without asking. It
reads the live database and changes nothing live. First read what the branch
changes in `release.yml` and in what its *Plan* step runs: that must still only
read. The command refuses `main` and a `release.yml` that would do more: leave
those to the owner. A lane session never starts one.

A PR can merge while behind `main`. Before merging one that is, run
`npm run drift -- <PR number>`: "merge as-is", or "update first" with the
reason. Rebase a branch on `main` only then; after a rebase, push with
`--force-with-lease`, never `--force`, and only to your own branch, and wait
for `check` again. After a clean rebase a short local check is enough (D-275;
`/verify` § *After a clean rebase*).
`/implement-task` runs `npm run drift` itself at close-out; the owner's check
before merging stays.

## Project notes

- The ruleset `protect-main` guards `main`; `docs/GIT-PR.md` § *The
  protect-main ruleset* says what it requires. Its bypass list is empty on
  purpose, and the deny rules in `.claude/settings.json` stay anyway.
- `--force-with-lease` after a rebase is allowed (`workflow.allowForceWithLease`,
  G-19); plain `--force` is denied.
