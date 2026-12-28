// Calls GitHub's API through the `gh` CLI, for the scripts that run in Actions
// (GH_TOKEN) and on the PC (gh's own login) alike: the merge gate, the lane
// issues and the lane script (D-287).
import { spawnSync } from "node:child_process";

const MAX = 256 * 1024 * 1024;

/** Runs a command and returns its result, whatever its exit code. Throws only when it can't start. */
export function run(cmd, args, options = {}) {
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: MAX, windowsHide: true, ...options });
  if (r.error) throw new Error(`${cmd}: ${r.error.message}`);
  return r;
}

/** A GitHub API call: `body` is sent as JSON, `token` replaces the default one. */
export function api(path, { method = "GET", body, token } = {}) {
  const r = run("gh", ["api", "--method", method, path, ...(body ? ["--input", "-"] : [])], {
    input: body ? JSON.stringify(body) : undefined,
    env: token ? { ...process.env, GH_TOKEN: token } : process.env,
  });
  if (r.status !== 0) throw new Error(`${method} ${path}: ${r.stderr.trim() || r.stdout.trim()}`);
  return r.stdout.trim() ? JSON.parse(r.stdout) : null;
}

/** Every page of a list, by page number. `key` names the list inside an object answer. */
export function pages(path, key) {
  const all = [];
  for (let page = 1; ; page++) {
    const answer = api(`${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`);
    const list = key ? answer[key] : answer;
    all.push(...list);
    if (list.length < 100) return all;
  }
}

/** `owner/name`: Actions says it, and on the PC the checkout's remote does. */
export function repoName() {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY;
  const r = run("gh", ["repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"]);
  if (r.status !== 0) throw new Error(`gh repo view: ${r.stderr.trim()}`);
  return r.stdout.trim();
}
