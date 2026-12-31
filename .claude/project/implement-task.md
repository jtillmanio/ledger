# implement-task: Ledger

- **Keep the task file current: a session compacts at about 250k tokens.** Write
  each phase's result, decision and open point into the task file (the Review
  log, the Plan) as it happens, not at close-out. After a compaction, re-read
  the task file and `git diff` against the base before going on, and re-read a
  rule or an acceptance criterion rather than work from the summary.
- **A lane session follows `docs/AUTO-MERGE.md`; read it first.** You are in
  one only when the lane script's prompt says so and `gh variable get
  AUTO_MERGE` prints `on`. Then, and only then:
  - *Setup:* the worktree and the branch are ready. Make neither.
  - *Plan gate:* the owner's approval of the lane stands for the approval of a
    level 1 to 3 plan. An agent that didn't write the plan checks it, and it is
    saved as `plan_status: checked`, which `--unattended` accepts here as it
    does `approved`. With no plan yet, write it and have it checked, then
    build. Level 4 and `merge: owner` still need `approved`.
  - *A stale plan* (Phase 0, "stop and report `plan stale`"): in a lane, don't
    stop yet. Have it checked again first, as `docs/AUTO-MERGE.md` § *How a
    lane runs* says under **The plan** (D-297). It holds: log it, move
    `planned_at_commit`, build. It has to change: outcome `question`.
  - *Close-out:* the task is set to `Done`, not `Review`, before
    `archive-done.ps1` runs, also when only the owner can merge it: their merge
    accepts it. Every check left to them goes in the PR body under *Manual
    verification (owner)*, with its expected result, or "None": the issue that
    asks for the merge shows that part.
  - *After the last push:* end the session. The lane script watches CI, the
    review and the merge, and starts you again with what to fix. That replaces
    every "watch CI" and Phase 7 wait below; the reviewers and the test audit
    still run before the close-out.
  - *Review:* after a push that changes code, add `review:again`. Resolve a
    thread only after fixing it.
  - *The PR's body* also has **Judgment calls**: what you decided that the owner
    might have decided otherwise, or "None".
  - *Questions, and Blocked:* end with the outcome `question` or `blocked`. The
    lane script asks the owner. Never write on an issue yourself.
  - Never merge, never turn on auto-merge, never remove `hold` or
    `unreviewed`.
- **Read `.claude/kit.json` once, by key.** The Read tool refuses it whole; its
  hint prints `workflow`, `verify`, `testAudit` and `ui`, all this skill uses.
- **A schema rule marked [notes]** has its full text in `docs/schema-notes.md`:
  read that section when the plan touches it.

- **Verification (D-97, D-141): one local chain; the browser suite is CI's.**
  `verify.full` is `npx tsc --noEmit`, `npm run lint`, `npm run test:no-e2e`.
  No local run of the whole browser suite and no local build: CI runs both,
  every project on ten shards (balanced by recorded time, D-167), in about 8 minutes.
  - Before the first run, check cheaply: run the test files the task added or
    changed (`node scripts/test-files.mjs <files>`; vitest, SQL and Python as
    they are, browser specs in `w390-light` and `w360-light`, where each test
    runs once: behaviour there, `@floor` and `@feel` here, 0.17; add
    `-- -g "<fragment>"` for some tests, `-- --project=<p>` for a test tagged
    `@at-<p>`). A spec that sets its own viewport and theme (the three-width,
    two-theme screenshot tests) covers the widths in its one project. A task
    that changes `test/e2e/helpers.ts` runs `test/e2e/harness.spec.ts` too.
    And grep `test/`, `etl/test_*.py` and `etl/test_views.sql` for every
    table, column, view, function, CLI flag, command line and file name the
    diff adds, renames or removes: some tests pin a list (the catalog columns
    in `etl/test_views.sql`, the auditor's command in `test/e2e-guard.test.ts`)
    and fail only in the full suites.
  - Then run `verify.full` until it passes; every later round (after a CI,
    audit or review fix, and the Phase 7 gate when code changed) runs it
    again, with the touched specs (w390-light and w360-light) when the fix
    touched UI or a spec.
  - Record each round in the Review log: `Verify R1 PASS | CI R1 FAIL
    (status.spec.ts:82, w768-light) → fixed | Verify R2 PASS | CI R2 PASS`.
- **Run the chain yourself, in the background; don't delegate it to
  test-runner.** One shell command with `run_in_background`, all output to a
  log in the session temp folder, e.g. (Bash)
  `{ npx tsc --noEmit && npm run lint && npm run test:no-e2e; } > <temp>/verify-r1.log 2>&1`.
  Don't poll it. When it reports, read the log's last 60 lines, then only the
  failing step's part (`.claude/project/test-runner.md` says how each tool
  reports a failure and where the location is). The test-runner agent spent
  most of its tokens waiting on the suite.
- **Push the PR at the end of Phase 3, without asking, ready for review
  (D-145).** In attended mode too, as soon as `verify.full` and the touched
  specs have passed and the checkpoint commit is made, push the task branch
  and open the PR with `gh pr create` **without `--draft`** (skip the "Push
  and open a draft PR?" question; owner, 2026-10-09, 2026-11-10 and
  2026-11-11; `.claude/rules/git.md` § *Push and open the PR*: the local gates
  have passed by then). A PR that is ready for review runs every project from
  its first push, so it needs no `e2e:full` label, and Claude's PR review
  starts alongside CI. Phase 7's `gh pr ready` is then already done: skip it.
  Don't wait for the test audit, the reviews or the close-out. Write the
  body's **What**, **Why** and **How it was verified** now and mark
  **Follow-ups** as pending; at close-out, push the close-out commit and
  rewrite the body with `gh pr edit <n> --body-file`. The Phase 7 gates are
  judged on the close-out head; CI skips the browser suite there when only
  docs changed since a run that passed every project (D-145), and the gate
  reads that run. The floor is unchanged: never push to or merge into
  `main`, never force-push (the one exception is `--force-with-lease` to
  this task's branch after a drift rebase, below), never start Release.
- **Check drift at close-out, and rebase on main when it says so (owner,
  2026-11-20).** After the close-out commit and before pushing it, run
  `npm run drift` on the task branch (it fetches `origin/main` itself;
  `scripts/branch-drift.mjs`, `.claude/rules/git.md` § *Merging*).
  - **Exit 0, "merge as-is"**: push the close-out as usual.
  - **Exit 1, "update first"**: `git rebase origin/main`. Then run the short
    check of `/verify` § *After a clean rebase* (D-275), or `verify.full` and
    the touched specs when that section says the short one doesn't apply. Push
    with `git push --force-with-lease origin <task-branch>`: never `--force`,
    never a branch that isn't this task's (`workflow.allowForceWithLease`).
    CI runs again on the rebased head, and that run is the gate: it stands for
    the `verify.full` ready gate after a short check. Record it in the Review
    log: `Drift R1 update first (behind 6; both changed src/lib/plan.ts) →
    rebased | short check PASS | CI R3 PASS`.
  - **No `CI` run on a pushed head means the PR conflicts with `main`**:
    GitHub starts none (Vercel and *Preview* still run). Check with
    `gh pr view <n> --json mergeable`, and rebase then rather than wait for
    close-out.
  - **Before rebasing**, `git status --porcelain` must show nothing but
    files git ignores: changes that aren't this task's are the owner's work,
    so don't stash or commit them; stop and ask.
  - **A conflict**: resolve it only where both sides' intent is plain from
    their diffs (this task's own files, a list both sides appended to), then
    `git rebase --continue`. Otherwise `git rebase --abort` and stop: ask
    (attended) or go to the Blocked path (unattended). A migration on each
    side (drift names it) always stops: the branch's migration is
    regenerated after main's, under `.claude/rules/schema.md`, and that is
    the owner's call.
  - **Exit 2** (it can't tell: a failed fetch, an unknown ref): say so in the
    PR's **How it was verified** and carry on; the owner runs
    `npm run drift -- <n>` before merging.
  - **Phase 7, before reporting the gates green**: run `npm run drift` once
    more. If main moved while CI ran and it now says "update first", rebase
    and push again as above, at most once; after that, report it and leave
    the call to the owner's drift check at merge.
- **No separate "link follow-ups" commit (D-145).** The PR exists from
  Phase 3, so at close-out write `PR #<n>` straight into every placement where
  the kit would write the branch name (`track-follow-ups/classify.md`), in the
  close-out commit itself. Every push to a task branch is a CI run; this one
  only renamed a link.
- **Ready for review is not "ready to merge".** The owner reads the checks
  before merging. When Claude stops without the gates green (past
  `workflow.maxCiFixRounds`, an `ownerFix`, Blocked), it turns the PR back
  into a draft with `gh pr ready <n> --undo` and says why, so a red PR never
  looks finished.
- **Watch CI from the first push, and fix what fails (owner, 2026-11-10).**
  Watch each run in the background (`gh run watch <id> --exit-status`,
  `run_in_background`) while the audit and reviews go on; don't sit on it.
  When it fails, act on it straight away, whatever phase you are in:
  1. Read the failure where it lives: `gh run view <id> --log-failed`, and
     for a browser failure the merged HTML report in the run's `e2e-report`
     artifact (`gh run download <id> -n e2e-report`). Note the spec, the line,
     the test and every project it failed in.
  2. Reproduce it locally in one failing project:
     `node scripts/test-files.mjs <spec> -- --project=<p> -g "<fragment>"`
     (`next dev`), or `npm run test:e2e:build -- <spec> --project=<p> -g "<fragment>"`
     when it looks like it needs a build (`next start`, as CI serves).
     If it won't reproduce, read the trace in the report before calling it
     a flake. A flake that comes from a test reading something that moves (a
     transition, a toast, a reload) gets the test fixed; a rerun alone is
     not a fix.
  3. Fix it on the branch, run `verify.full` and the reproduced test, commit,
     push, and watch the new run.
  Each push that answers a red run counts toward `workflow.maxCiFixRounds`
  (4), with Phase 7's rounds. Past it, stop: turn the PR into a draft
  (`gh pr ready <n> --undo`) and report
  what still fails and what you tried. If the fix needs the owner (a gate's
  `ownerFix`, a secret, a Neon branch), stop and say so rather than loop.
- **After the push: reviewers, then the audit, then ui-verifier.** Start
  spec-reviewer and (when it applies) schema-reviewer together in the
  background on the pushed commit; they read files and git. The test-auditor
  runs when they have reported, because it swaps pre-task files into the
  tree they read; ui-verifier runs after the auditor has put the tree back.
  CI runs alongside all of it. A fix any of them forces goes through
  *Review round 2* below and is pushed like a CI fix.
- **ui-verifier runs against the development database without asking.** The
  dev server (`npm run dev`) reads `.env` `DATABASE_URL`. The owner allows the
  ticks, unticks and undos a UI check makes there, as long as it leaves the data
  as it found it (CLAUDE.md, *Stop and ask before*). Production is never touched.
- **ui-verifier walks two widths; CI's screenshots show the rest (D-275).**
  Tell it to walk the steps at phone-390 and desktop-1280, and add a width only
  where the change has a layout of its own there (a media query, the tablet
  rail). For the other `ui.viewports`, once the branch's CI run has passed,
  `gh run download <run id> -p 'e2e-screens-*' -D <temp>/ci-screens` and look at
  the changed screens yourself: every `screenshot()` a spec takes is there for
  each width it ran at, light and dark, for 7 days. A changed screen or state
  with no screenshot at a width gets one from ui-verifier. The two together are
  what an AC asking for screenshots at each `ui.viewports` width needs.
  - **It signs in from `.ui-passcode`** (gitignored, copied into a worktree by
    `worktreeCopyFiles`), because a deny rule keeps `.env` from Claude. If the
    file is missing or refused, don't look for another way to it. Use CI's
    screenshots, and for a step no spec covers a throwaway
    `test/e2e/zz-tmp-<n>.spec.ts`, run with `node scripts/test-files.mjs` (it
    signs in with the suite's own passcode, on the test database) and deleted
    after. Say in the PR that ui-verifier didn't run and the check wasn't
    independent.
- **Before Phase 2, check the model (attended only).** Compare the task's
  `model:` front matter with the model this session runs on (the system prompt
  names it). If they differ, stop before writing any code and say:
  "TASK-### is `model: <x>`; this session is <y>. Run `/clear`, `/model <x>`,
  then `/implement-task TASK-###`." The plan is already saved in the task file,
  so the new session skips Phase 1. Carry on only if the owner says to. The
  check matters most for `sonnet` tasks in an Opus session: implementing on
  Sonnet is the cheaper path the field exists for. Unattended sessions skip it:
  `dispatch-approved.ps1` already starts them on the task's model.
- **Review round 2 re-reads only what changed (D-97).** Re-run a reviewer that
  returned anything but APPROVE, and one whose files the fixes touched
  (spec-reviewer: any; schema-reviewer: migrations, `src/db/`, `etl/`, views,
  queries; ui-verifier: UI files). Give it the fixes' diff
  (`git diff <commit it reviewed>..HEAD`) and its round-1 findings, not the
  whole task again. A reviewer whose files nothing touched since it approved
  isn't re-run; say so in the Review log. The close-out follow-ups check is
  unchanged.
- **Planning: pick up the open test-audit findings (owner, 2026-12-26).** For
  each source file in the plan, `grep -n "<path>" docs/review/test-audit.md`.
  Take a P1 or P2 when its break is in a function the plan changes, its entry
  has no `- Fixed:` line, and no other open task lists it (grep the ID in
  `docs/tasks/TASK-*.md`). Line numbers there have moved: find the place from
  its block in `docs/review/test-audit-breaks.md`.
  - The plan lists each one with its test, under *Test-audit findings*, or says
    "none". They are in scope without an acceptance criterion of their own.
  - Write the test, make the break, see the test fail, restore the file. Then
    add `- Fixed: PR #<n>, <test file> "<test name>"` to the entry.
  - If the change removes the code a finding is about, the line is
    `- Fixed: PR #<n>, code removed`.
  - More than about five on one plan: take the P1s, and ask the owner about the
    rest at plan approval.
  - P3s are optional. A finding in the same file but in code the plan doesn't
    change stays open.
