// Whether a Dependabot pull request holds only small, settled updates, as pure
// functions (D-289). The rules are docs/AUTO-MERGE.md § Dependency updates;
// scripts/lib/merge-gate.mjs adds the ones every pull request has to pass, and
// scripts/merge-gate.mjs feeds both the real pull request.
//
// It reads what the lockfile says changed, never what Dependabot says it did.
// Anything it can't read is the owner's.

/** How old a release has to be. A bad one is usually found and pulled within days. */
export const RELEASE_AGE_DAYS = 7;
/** The two files a small update changes. scripts/perf has its own pair, which is the owner's: a new Lighthouse moves its numbers. */
export const DEPENDENCY_FILES = ["package.json", "package-lock.json"];
/** What the app runs on. .github/dependabot.yml groups the same names, so that they don't hold up the rest. */
export const OWNER_PACKAGES = ["next", "@next/*", "eslint-config-next", "react", "react-dom", "drizzle-orm", "drizzle-kit", "postgres"];

const DEPENDABOT = { login: "dependabot[bot]", id: 49699333 };
const REGISTRY = "https://registry.npmjs.org/";
const DAY = 86_400_000;

const matches = (pattern, name) => (pattern.endsWith("/*") ? name.startsWith(pattern.slice(0, -1)) : pattern === name);

/** Whether an account, as GitHub's API gives it, is Dependabot. */
export function isDependabot(user) {
  return user?.login === DEPENDABOT.login && user.id === DEPENDABOT.id && user.type === "Bot";
}

/**
 * Why a pull request's commits aren't Dependabot's alone. The author's name
 * proves nothing: a rebase by hand keeps it (#390). GitHub signs what
 * Dependabot commits, and nobody else can sign as GitHub.
 */
export function notDependabots(commits) {
  if (commits.length === 0) return ["its commits can't be read"];
  return commits
    .filter((c) => !(isDependabot(c.author) && c.committer?.login === "web-flow" && c.commit?.verification?.verified === true))
    .map((c) => `someone other than Dependabot pushed ${c.sha.slice(0, 8)}`);
}

/** `[major, minor, patch]` of a plain release, or null: a pre-release or a tag is nothing to merge unseen. */
function parts(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version ?? "");
  return m && m.slice(1).map(Number);
}

/** Whether a package named in package.json went up by a minor or a patch. Below 1.0 a minor may break things, so there it takes a patch. */
function smallStep(from, to) {
  const [a, b] = [parts(from), parts(to)];
  if (!a || !b || a[0] !== b[0] || (a[0] === 0 && a[1] !== b[1])) return false;
  return b[1] > a[1] || (b[1] === a[1] && b[2] >= a[2]);
}

/** Keys in a fixed order, so that two objects compare by what they hold. */
const stable = (value) =>
  JSON.stringify(value, (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const same = (a, b) => stable(a) === stable(b);

const KINDS = ["dependencies", "devDependencies"];
const without = (object, keys) => Object.fromEntries(Object.entries(object).filter(([k]) => !keys.includes(k)));

/** What package.json's change does besides moving a version up by a small step, and the packages that take a bigger one. */
function manifestProblems(before, after) {
  const problems = [];
  const bigger = new Set();
  if (!same(without(before, KINDS), without(after, KINDS))) problems.push("`package.json` changes more than versions");
  for (const kind of KINDS) {
    const [was, now] = [before[kind] ?? {}, after[kind] ?? {}];
    for (const name of new Set([...Object.keys(was), ...Object.keys(now)])) {
      if (was[name] === now[name]) continue;
      if (!(name in was)) problems.push(`it adds ${name}`);
      else if (!(name in now)) problems.push(`it takes out ${name}`);
      else {
        const [, sign, from] = /^([\^~]?)(.*)$/.exec(was[name]);
        if (!now[name].startsWith(sign) || !smallStep(from, now[name].slice(sign.length))) {
          bigger.add(name);
          problems.push(`${name} goes from ${was[name]} to ${now[name]}, which isn't a minor or patch update`);
        }
      }
    }
  }
  return { problems, bigger };
}

const entryName = (path, entry) => entry.name ?? path.split("node_modules/").pop();
const major = (version) => version.split(".")[0];

/**
 * What the lockfile's change does: `releases`, each version it didn't hold
 * before, once, and `problems`. A package that only moves to another folder is
 * no new release.
 *   direct  the paths of the packages package.json names
 *   bigger  the packages package.json's own change already reported
 */
function lockChange(before, after, direct, bigger) {
  const problems = [];
  if (!same(without(before, ["packages"]), without(after, ["packages"]))) problems.push("`package-lock.json` changes more than packages");
  const old = Object.entries(before.packages ?? {}).filter(([path]) => path);
  const held = new Map(old.map(([path, e]) => [`${entryName(path, e)}@${e.version}`, e]));
  const majors = new Map();
  for (const [path, e] of old) {
    const name = entryName(path, e);
    majors.set(name, (majors.get(name) ?? new Set()).add(major(e.version ?? "")));
  }

  const releases = new Map();
  for (const [path, e] of Object.entries(after.packages ?? {})) {
    if (!path) continue;
    const name = entryName(path, e);
    const id = `${name}@${e.version}`;
    if (e.link || !e.resolved?.startsWith(`${REGISTRY}${name}/-/`) || !e.integrity) {
      if (!same(before.packages?.[path], e)) problems.push(`${id} doesn't come from npm's registry`);
      continue;
    }
    const was = before.packages?.[path];
    if (direct.has(path) && !bigger.has(name) && was && was.version !== e.version && !smallStep(was.version, e.version)) problems.push(`${name} goes from ${was.version} to ${e.version}, which isn't a minor or patch update`);
    const known = held.get(id);
    if (known) {
      if (known.integrity !== e.integrity || known.resolved !== e.resolved || Boolean(known.hasInstallScript) !== Boolean(e.hasInstallScript)) problems.push(`${id} is the same version with other contents`);
      continue;
    }
    if (releases.has(id)) continue;
    releases.set(id, { id, name, version: e.version, integrity: e.integrity });
    if (!parts(e.version)) problems.push(`${id} is a pre-release`);
    if (!direct.has(path) && majors.has(name) && !majors.get(name).has(major(e.version))) problems.push(`${id} is a new major version`);
    if (e.hasInstallScript) problems.push(`${id} runs a script when it is installed`);
  }
  return { problems, releases: [...releases.values()] };
}

const parse = (text) => {
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
};

/**
 * What a pull request does to the dependencies: `{ problems, releases }`. Any
 * problem makes it the owner's. `releases` are the versions it brings in, as
 * `{ id, name, version, integrity }`: npm says how old each one is.
 *   files     paths it changes
 *   manifest  package.json as { before, after } text; lock  the same for the lockfile
 */
export function dependencyChange({ files, manifest, lock }) {
  const others = files.filter((f) => !DEPENDENCY_FILES.includes(f));
  if (others.length) return { problems: others.slice(0, 5).map((f) => `it changes \`${f}\`, not only \`package.json\` and its lockfile`), releases: [] };
  const [m, l] = [manifest, lock].map(({ before, after }) => ({ before: parse(before), after: parse(after) }));
  if (!m.before || !m.after || !l.before || !l.after) return { problems: ["`package.json` or its lockfile can't be read"], releases: [] };

  const { problems, bigger } = manifestProblems(m.before, m.after);
  const root = l.after.packages?.[""];
  if (!KINDS.every((k) => same(root?.[k] ?? {}, m.after[k] ?? {}))) problems.push("the lockfile and `package.json` don't agree");
  const direct = new Set(KINDS.flatMap((k) => Object.keys(m.after[k] ?? {})).map((name) => `node_modules/${name}`));
  const change = lockChange(l.before, l.after, direct, bigger);
  problems.push(...change.problems);
  if (change.releases.length === 0) problems.push("it brings in no new version");
  const owners = OWNER_PACKAGES.filter((pattern) => change.releases.some((r) => matches(pattern, r.name)));
  if (owners.length) problems.push(`it updates ${owners.join(", ")}, which the app runs on`);
  return { problems, releases: change.releases };
}

/**
 * What npm's registry says against the releases: `{ owner, wait }`. A young one
 * waits, and merges by itself once it is old enough.
 *   published  release id -> { time, integrity } from the registry, or null when it couldn't be read
 *   now        milliseconds
 */
export function releaseProblems(releases, published, now) {
  const owner = [];
  const wait = [];
  let youngest = null;
  for (const { id, integrity } of releases) {
    const there = published.get(id);
    const time = Date.parse(there?.time ?? "");
    if (!there || Number.isNaN(time)) wait.push(`npm didn't say when ${id} was released`);
    else if (there.integrity !== integrity) owner.push(`${id} isn't the file npm has for it`);
    else if (now - time < RELEASE_AGE_DAYS * DAY && !(youngest?.time > time)) youngest = { id, time };
  }
  if (youngest) wait.push(`${youngest.id} is less than ${RELEASE_AGE_DAYS} days old: it can merge from ${new Date(youngest.time + RELEASE_AGE_DAYS * DAY).toISOString().slice(0, 16).replace("T", " ")} UTC`);
  return { owner, wait: wait.length > 5 ? [...wait.slice(0, 5), `and ${wait.length - 5} more`] : wait };
}
