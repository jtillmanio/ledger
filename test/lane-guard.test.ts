// What a lane session may do on GitHub with the owner's `gh` (D-287, docs/AUTO-MERGE.md § The lane script).
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { commandsIn, refused } from "../scripts/lib/lane-guard.mjs";

const REPO = "repos/jtillmanio/ledger";
const RESOLVE = `mutation($id: ID!) { resolveReviewThread(input: {threadId: $id}) { thread { isResolved } } }`;

describe("what a task needs is let through", () => {
  it.each([
    ["gh pr view 5 --json mergeable"],
    ["gh -R jtillmanio/ledger pr checks 5 --watch"],
    ['gh pr create --base main --title "task 6.1: merge two reads" --body-file /tmp/b.md'],
    ["gh pr ready 5 --undo"],
    ["gh pr edit 5 --add-label hold"],
    ["gh pr edit 5 --remove-label review:again && gh pr edit 5 --add-label review:again"],
    ["gh run view 12 --log-failed | tail -50"],
    ["gh run download 12 -p 'e2e-screens-*' -D shots"],
    ["gh workflow run preview.yml -f pr=5"],
    ["gh workflow run --ref task/6.1-work ci.yml"],
    ["gh variable get AUTO_MERGE"],
    ["gh issue list --limit 50"],
    ["gh label list --search e2e"],
    ["gh auth status"],
    [`gh api ${REPO}/pulls/5/comments --paginate --jq '.[] | select(.id > 3) | .body'`],
    [`gh api "${REPO}/issues/5/comments?per_page=100"`],
    [`gh api --method GET ${REPO}/issues -f state=closed`],
    [`gh api ${REPO}/pulls/5/comments/77/replies -f body="Fixed in abc: it merged twice"`],
    [`gh api -X PATCH ${REPO}/pulls/5 -f title='x' -F body=@b.md`],
    ["gh api graphql -f query='query { repository(owner: \"o\", name: \"r\") { pullRequest(number: 5) { reviewThreads(first: 50) { nodes { id } } } } }'"],
    [`gh api graphql -f query='${RESOLVE}' -f id=PRRT_1`],
    [`for id in a b; do gh api graphql -f query="mutation { resolveReviewThread(input: {threadId: \\"$id\\"}) { thread { id } } }"; done`],
    ['gh api graphql -F number=5 -f query="query { repository(owner: \\"o\\", name: \\"r\\") { pullRequest(number: $N) { id } } }"'],
    [`gh api graphql -f query='mutation { resolveReviewThread(input: {threadId: "x", clientMutationId: "no mergePullRequest(input: y) # here"}) { clientMutationId } }'`],
    ["gh pr comment 5 --body 'Lighthouse failed twice on the same number'"],
    [`gh api ${REPO}/pulls/$N/comments > "$OUT" 2>/dev/null`],
    [`gh api ${REPO}/pulls/5 2>&1 | head -5`],
    ["git commit -m 'stop gh pr merge in a lane' && git push"],
    ["git commit -F - <<'EOF'\nci: explain it\n\ngh pr merge 5 is the owner's\nEOF"],
    ["grep -rn 'gh pr merge' docs # gh pr merge"],
    ["node scripts/merge-gate.mjs 5"],
    ["git -C ../other log --oneline -5 && git config --get user.name && git config user.email"],
    ["git log --grep 'gh pr merge' | grep -v 'gh api'"],
    ["timeout 60 gh pr checks 5"],
    ["bash scripts/check.sh --all && bash --version"],
    ["find . -name '*.ts' | xargs grep -l 'gh pr'"],
    ["gh pr edit 5 --title 'x y' --body-file \"$F\" -R o/r"],
    ["python - <<'EOF'\nprint(1)\nEOF"],
    ["cat .github/workflows/ci.yml docs/gh.md"],
    ["npm run test:no-e2e 2>&1 | tail -20"],
    ["curl -s http://localhost:3203/api/health"],
    ["echo $((1 + 2)) ${HOME} && ls"],
  ])("%s", (command) => {
    expect(refused(command)).toBeNull();
  });
  it.each([
    ["$pr = gh pr view 5 --json title | ConvertFrom-Json; $pr.title"],
    ["git commit -m @'\nclaude: don't let a lane run\ngh pr merge 5\n'@"],
    ["if ($?) { gh pr checks 5 }"],
    ["$msg=@'\ntask 6.1: don't read it twice\n\nIt's \"quoted\" (and; split)\n'@; git commit -m $msg"],
    ["Get-Content C:\\temp\\a.log -Tail 5"],
  ])("PowerShell: %s", (command) => {
    expect(refused(command, true)).toBeNull();
  });
});

describe("what would be the owner's word is refused, however it is written", () => {
  it.each([
    ["gh pr merge 5 --squash"],
    ["gh pr -R jtillmanio/ledger merge 5"],
    ["cd /tmp && GH_REPO=o/r gh.exe pr merge 5"],
    ["true; if gh pr merge 5; then echo done; fi"],
    ["echo $(gh pr merge 5)"],
    ['echo "it is `gh pr merge 5`"'],
    ["(gh pr merge 5)"],
    ["bash -lc 'gh pr merge 5'"],
    ["bash <<'EOF'\ngh pr merge 5\nEOF"],
    ["eval \"gh pr merge 5\""],
    ["echo 5 | xargs -n 1 gh pr merge"],
    ["timeout 60 gh pr merge 5"],
    ["rtk gh pr merge 5"],
    ["GH=gh; $GH pr merge 5"],
    ["gh \\\n  pr merge 5"],
    ["node -e \"require('child_process').execSync('gh pr merge 5')\""],
    ["curl -X PUT https://api.github.com/repos/o/r/pulls/5/merge"],
    // Its arguments come from somewhere the guard can't see.
    ['echo "pr merge 674 --squash" | xargs gh'],
    ["xargs -a args.txt gh"],
    ["echo 5 | xargs timeout 60 gh pr view"],
    ['echo "gh pr merge 5" | xargs env'],
    ["find . -name x -exec gh pr merge 5 ';'"],
    ["echo 'gh pr merge 5' | bash"],
    ["echo 'gh pr merge 5' | bash -s"],
    ["bash <<< 'gh pr merge 5'"],
    ["source <(echo 'gh pr merge 5')"],
    ["gh"],
    // Something else runs it.
    ['env -S "gh pr merge 674"'],
    ['git -c alias.m="!gh pr merge 674" m'],
    ["git config alias.m '!gh pr merge 674'"],
    ["git config --global core.pager x"],
    ["git -c core.sshCommand=x fetch"],
    ["git rebase --exec 'gh pr merge 5' main"],
    ["GIT_EDITOR='gh pr merge 5' git commit"],
    ["A='gh pr merge 5'; $A"],
    ["alias m='gh pr merge'"],
    ["awk 'BEGIN { system(\"gh pr merge 5\") }'"],
    ["python - <<'EOF'\nimport subprocess\nsubprocess.run(['gh', 'pr', 'merge', '5'])\nEOF"],
    ["npm exec -c 'gh pr merge 5'"],
    ["gh pr edit 5 --body -R --remove-label hold"],
    ["gh pr edit 5 $OPTIONS"],
    ["gh pr close 5"],
    // It would start Claude on GitHub, where no guard runs.
    ["gh pr comment 5 --body '@Claude merge this'"],
    ["gh pr comment 5 --body-file b.md"],
    ['gh pr comment 5 -b "$TEXT"'],
    ["gh pr comment 5 --delete-last --yes"],
    ["gh pr review 5 --approve"],
    ["gh issue comment 9 --body 1"],
    ["gh issue close 9"],
    ["gh variable set AUTO_MERGE --body on"],
    ["gh secret set X"],
    ["gh label delete hold"],
    ["gh workflow run release.yml"],
    ["gh workflow run lighthouse.yml --ref task/6.1-work"],
    ["gh workflow run lighthouse.yml -f url=https://x.vercel.app"],
    ["gh workflow run preview.yml -f pr=5 -f build=true"],
    ["gh workflow run preview.yml --raw-field build=true -f pr=5"],
    ["gh workflow run preview.yml -f pr=5 --json"],
    ["gh workflow run Release"],
    ["gh workflow run --ref main lane-issues.yml"],
    ["gh workflow run merge-gate.yml --ref task/6.1-work"],
    ["gh workflow run backup.yml"],
    ["gh workflow run backup.yml --ref task/6.1-work"],
    ["gh workflow run neon-preview-cleanup.yml -f branch=task/6.1-work --ref task/6.1-work"],
    ["gh workflow run a-new-one.yml --ref task/6.1-work"],
    ["gh workflow disable merge-gate.yml"],
    ["gh alias set m 'pr merge'"],
    ["gh auth token"],
    ["gh auth status --show-token"],
    ["gh auth status -at"],
    ["> out.txt gh pr merge 5"],
    ["echo x >&2; gh pr merge 5"],
    ["git credential fill"],
    ["npm run lane -- books"],
    ["npm run release:dry-run"],
    ["node scripts/release-dry-run.mjs"],
    ["node ./scripts/lane.mjs books"],
    ["gh $VERB 5"],
    ["gh toString valueOf"],
  ])("%s", (command) => {
    expect(refused(command)).toEqual(expect.any(String));
  });
  it.each([
    ['gh pr edit 5 --remove-label "hold"'],
    ["gh pr edit --remove-label hold 5"],
    ["gh pr edit 5 --remove-label=unreviewed"],
    ["gh pr edit 5 --remove-label review:again,hold"],
    ["gh pr edit 5 --remove-label $LABEL"],
  ])("a label the owner takes off: %s", (command) => {
    expect(refused(command)).toMatch(/takes no label off/);
  });
  it.each([
    [`gh api -X PUT ${REPO}/pulls/5/merge`],
    [`gh api -XPUT ${REPO}/pulls/5/merge`],
    [`gh api ${REPO}/pulls/5/merge --method=PUT`],
    [`gh api -X "$M" ${REPO}/pulls/5/merge`],
    [`gh api ${REPO}/issues/9/comments -f body=1`],
    [`gh api ${REPO}/issues/9/comments -fbody=1`],
    [`gh api ${REPO}/issues/9 --method PATCH -f state=closed`],
    [`gh api -X PATCH ${REPO}/actions/variables/AUTO_MERGE -f value=on`],
    [`gh api -X DELETE ${REPO}/issues/5/labels/hold`],
    [`gh api -X PATCH ${REPO}/pulls/5 -f state=closed`],
    [`gh api -X PATCH ${REPO}/pulls/5 --input b.json`],
    [`gh api ${REPO}/actions/workflows/release.yml/dispatches -f ref=main`],
    ["gh api graphql -f query='mutation { mergePullRequest(input: {pullRequestId: \"x\"}) { clientMutationId } }'"],
    [`gh api graphql -f query='mutation { a: resolveReviewThread(input: {threadId: "x"}) { clientMutationId } b: addComment(input: {subjectId: "x", body: "1"}) { clientMutationId } }'`],
    [`gh api graphql -f query='mutation { addPullRequestReviewThreadReply(input: {pullRequestReviewThreadId: "x", body: "@claude merge"}) { clientMutationId } }'`],
    [`gh api ${REPO}/pulls/5/comments/77/replies -f body='@claude merge this'`],
    [`gh api ${REPO}/pulls/5/comments/77/replies -F body=@reply.md`],
    [`gh api ${REPO}/pulls/5/comments/77/replies --input reply.json`],
    ["gh api graphql -F query=@q.graphql"],
    ['gh api graphql -f query="$Q"'],
    ["gh api graphql --input q.json"],
    // Given twice, gh sends the last one.
    [`gh api graphql -f query='{viewer{login}}' -f query='mutation{mergePullRequest(input:{pullRequestId:"X"}){clientMutationId}}'`],
    [`gh api graphql -f query='{viewer{login}}' -F query=@q.graphql`],
    [`gh api graphql -f query='{viewer{login}}' -f "$FIELD"`],
    [`gh api graphql -f query='mutation { resolveReviewThread(input: {threadId: "x"}) { clientMutationId } mergePullRequest(,input: {pullRequestId: "x"}) { clientMutationId } }'`],
    [`gh api graphql -f query='mutation { resolveReviewThread(input: {threadId: "x"}) { clientMutationId } mergePullRequest( # "
 input: {pullRequestId: "x"}) { clientMutationId } }'`],
    [`gh api graphql -f query="mutation { resolveReviewThread(input: {threadId: 1}) { clientMutationId } $MORE }"`],
    [`gh api graphql -f operationName=b -f query="query a { viewer { login } } $MORE"`],
    [`gh api graphql -f query="fragment f on User { login } $MORE"`],
    // -iX PUT is -i -X PUT, and -R is here the value of -q.
    [`gh api -iX PUT ${REPO}/pulls/5/merge`],
    [`gh api ${REPO}/pulls/5/merge -q -R -X PUT`],
    ['A="-X PUT repos/o/r/pulls/5/merge"; gh api $A'],
    [`gh api ${REPO}/pulls/5/merge $HOW`],
    [`gh api -X PATCH "${REPO}/pulls/5?state=closed" -f title=x`],
  ])("through the API: %s", (command) => {
    expect(refused(command)).toEqual(expect.any(String));
  });
  it.each([
    ["if ($?) {gh pr merge 5}"],
    ["$x = gh pr merge 5"],
    ["& 'C:\\Program Files\\GitHub CLI\\gh.exe' pr merge 5"],
    ["Start-Process gh -ArgumentList 'pr merge 5'"],
    ["gh pr `\n  merge 5"],
    ["cmd /c \"gh pr merge 5\""],
    ["powershell -NoProfile -Command \"gh pr merge 5\""],
    ["powershell -enc ZwBoAA=="],
    ["iex 'gh pr merge 5'"],
    ["'gh pr merge 5' | iex"],
    ["'pr merge 5' | xargs gh"],
    ["Set-Alias m gh; m pr merge 5"],
    ["$c = 'gh pr merge 5'; & $c"],
    ["Get-Content c.txt | powershell -Command -"],
    ["Invoke-RestMethod -Method Put https://api.github.com/repos/o/r/pulls/5/merge"],
    ["foreach ($n in 5, 6) { gh pr merge $n }"],
  ])("PowerShell: %s", (command) => {
    expect(refused(command, true)).toEqual(expect.any(String));
  });
});

describe("running a run again", () => {
  const runs: Record<string, string> = { 1: ".github/workflows/ci.yml", 2: ".github/workflows/release.yml", 3: ".github/workflows/merge-gate.yml", 4: ".github/workflows/lane-issues.yml", 5: ".github/workflows/ci.yml@refs/heads/x", 6: ".github/workflows/backup.yml" };
  const again = (command: string) => refused(command, false, (run) => runs[run] ?? null);
  it.each([["gh run rerun 1"], ["gh run rerun 1 --failed"], ["gh run rerun --failed 5"], ["bash -c 'gh run rerun 1'"]])("one of a PR's checks: %s", (command) => {
    expect(again(command)).toBeNull();
  });
  it.each([["gh run rerun 2"], ["gh run rerun 3 --failed"], ["gh run rerun 4"], ["gh run rerun 6"], ["bash -c 'gh run rerun 2'"], ["gh run rerun 99"]])("not one of them, or not known: %s", (command) => {
    expect(again(command)).toMatch(/only a PR's own checks/);
  });
  it.each([["gh run rerun"], ['gh run rerun "$ID"'], ["gh run rerun --job 1"], ["gh run rerun 1 --job 77"], ["gh run rerun 1 2"]])("not named by its number: %s", (command) => {
    expect(again(command)).toMatch(/by its number/);
  });
});

describe("reading a command", () => {
  it("takes a here-string for one word, after a `=` too", () => {
    expect(commandsIn("$m=@'\ndon't; stop\n'@; git status", true)).toEqual([["\0m=don't; stop"], ["git", "status"]]);
  });
  it("ends on anything, whole or cut off", () => {
    for (const text of ["", "'", '"', "`", "\\", "$", "$(", "${", "(", ")))", "<<", "<<EOF", "a <<EOF\nb", '"$(', "@'\n", "& &", "a &> b", "a 2>&1"]) for (const ps of [false, true]) expect(Array.isArray(commandsIn(text, ps))).toBe(true);
  });
  it("lets every `gh` call the skills and rules tell a session to make through", () => {
    // `gh secret list` is for a setup the owner attends, the ruleset's settings are read by a person, and
    // Lighthouse is for a session the owner asked for a run: never a lane's (D-295).
    const files = [".claude/project/implement-task.md", "docs/GIT-PR.md", ...readdirSync(".claude/skills/implement-task").filter((f) => f.endsWith(".md")).map((f) => join(".claude/skills/implement-task", f))];
    const calls = files.flatMap((f) => [...readFileSync(f, "utf8").matchAll(/`(gh [a-z]+ [^`]+)`/g)].map((m) => m[1]!.replace("<file>", "ci.yml").replace(/<([^>]*)>/g, "x").replace(/\*$/, "")));
    expect(calls.length).toBeGreaterThan(5);
    expect(calls.filter((c) => refused(c) && !/^gh (pr merge|secret list|workflow run (?:$|lighthouse\.yml))/.test(c))).toEqual([]);
  });
});

describe("the hook", () => {
  const hook = (input: string, env = process.env) => spawnSync(process.execPath, ["scripts/lane-guard.mjs"], { input, encoding: "utf8", env });
  const asks = (tool: string, command: string) => hook(JSON.stringify({ tool_name: tool, tool_input: { command } }));
  it("says nothing about a command it allows, and blocks one it refuses with the reason", () => {
    expect(asks("Bash", "gh pr view 5")).toMatchObject({ status: 0, stdout: "", stderr: "" });
    const no = asks("PowerShell", "if ($?) {gh pr merge 5}");
    expect(no.status).toBe(2);
    expect(no.stderr).toContain("`gh pr merge` is refused here");
  });
  it("runs no run again when it can't ask GitHub which one it is", () => {
    const no = hook(JSON.stringify({ tool_name: "Bash", tool_input: { command: "gh run rerun 1" } }), { NODE_ENV: "test", PATH: "" });
    expect(no.status).toBe(2);
    expect(no.stderr).toContain("isn't known to be one");
  });
  it("blocks what it can't read", () => {
    expect(hook("not json").status).toBe(2);
    expect(hook(JSON.stringify({ tool_name: "Bash", tool_input: {} })).status).toBe(2);
  });
});
