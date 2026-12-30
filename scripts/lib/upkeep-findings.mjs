// What the weekly upkeep run looks for (D-291, docs/UPKEEP.md): things nothing
// uses, and a clear slowdown of CI. Pure: scripts/upkeep.mjs reads the files,
// runs knip and asks GitHub; test/upkeep.test.ts feeds fixtures.
//
// A finding is { kind, name, where, note }. It is known by kind and name, never
// by its file: moving a function to another file is not news.
import ts from "typescript";

const word = (name) => new RegExp(`(?<![\\w-])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w-])`);
export const keyOf = (f) => `${f.kind} ${f.name}`;

// ── Unused code and packages: knip's two runs ──────────────────────────────

const KNIP_KINDS = {
  files: "file", exports: "export", nsExports: "export", enumMembers: "export", namespaceMembers: "export", types: "type", nsTypes: "type",
  dependencies: "package", devDependencies: "package", optionalPeerDependencies: "package",
  unlisted: "package not in package.json", unresolved: "import that leads nowhere", binaries: "command not in package.json",
};

const parse = (file, text) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

/** The names a file only passes on: `export { name } from "./other"`. */
function passedOn(file, text) {
  return parse(file, text).statements.flatMap((s) => (ts.isExportDeclaration(s) && s.moduleSpecifier && s.exportClause && ts.isNamedExports(s.exportClause) ? s.exportClause.elements.map((e) => e.name.text) : []));
}

/**
 * `all` and `production` are knip's JSON reports: with the tests, and of what the app and the scripts run.
 * `files` maps a path to its text. A name only tests import through a list that passes it on isn't a finding: what
 * counts is the file that declares it, where knip reports it too if the app never uses it.
 */
export function knipFindings(all, production, files = {}) {
  const found = new Map();
  const lists = new Map();
  const isPassedOn = (file, name) => {
    if (!lists.has(file)) lists.set(file, file in files ? passedOn(file, files[file]) : []);
    return lists.get(file).includes(name);
  };
  const add = (report, note) => {
    for (const issue of report.issues) {
      for (const [type, kind] of Object.entries(KNIP_KINDS)) {
        for (const { name } of issue[type] ?? []) {
          if (note && isPassedOn(issue.file, name)) continue;
          const key = `${kind} ${name}`;
          const f = found.get(key) ?? { kind, name, where: [], note };
          if (kind !== "file" && !f.where.includes(issue.file)) f.where.push(issue.file);
          found.set(key, f);
        }
      }
    }
  };
  add(all, "");
  add(production, "only tests use it");
  return [...found.values()];
}

// ── Routes: knip counts every route file as used ───────────────────────────

const ROUTE = /^src\/app\/(?:.*\/)?(?:page\.tsx|route\.ts)$/;
const segments = (path) => path.split("/").filter(Boolean);

/** The address a route file answers at, `[id]` kept. Null for an intercepted one, which shares another page's address. */
function address(file) {
  const parts = segments(file).slice(2, -1);
  if (parts.some((s) => /^\(\.+\)/.test(s))) return null;
  return `/${parts.filter((s) => !/^(\(.*\)|@.*)$/.test(s)).join("/")}`;
}

const isCode = (file) => /\.(ts|tsx|mjs)$/.test(file);
/** The name a value is read by: `API`, or the `api` of `routes.api`. */
const readAs = (e) => (ts.isIdentifier(e) ? e.text : ts.isPropertyAccessExpression(e) ? e.name.text : null);

/** Every address that stands under a name (`const API = "/api/x"`, `{ api: "/api/x" }`), by that name. */
function namedAddresses(trees) {
  const named = new Map();
  const visit = (node) => {
    if ((ts.isVariableDeclaration(node) || ts.isPropertyAssignment(node)) && ts.isIdentifier(node.name) && node.initializer && ts.isStringLiteralLike(node.initializer) && node.initializer.text.startsWith("/")) {
      named.set(node.name.text, [...(named.get(node.name.text) ?? []), node.initializer.text]);
    }
    ts.forEachChild(node, visit);
  };
  for (const tree of trees) visit(tree);
  return named;
}

/**
 * Every address a file's strings spell, `*` for each value filled in. One that starts with a value takes each address
 * that value's name has; if it has none, it stays `*…` and is matched by its end. Comments don't count as use.
 */
function addresses(text, tree, named) {
  const found = [];
  if (tree) {
    const visit = (node) => {
      if (ts.isStringLiteralLike(node)) found.push(node.text);
      else if (ts.isTemplateExpression(node)) {
        const starts = node.head.text === "" ? (named.get(readAs(node.templateSpans[0].expression)) ?? ["*"]) : [`${node.head.text}*`];
        const rest = node.templateSpans.map((s, i) => (i ? "*" : "") + s.literal.text).join("");
        found.push(...starts.map((s) => s + rest));
      }
      ts.forEachChild(node, visit);
    };
    visit(tree);
  } else {
    found.push(...withoutComments(text).split(/["'\s]+/));
  }
  return found.flatMap((s) => s.match(/^\*\/[^\s?#]*/)?.[0] ?? s.match(/\/[a-z][^\s?#"'`]*/)?.[0] ?? []);
}

const withoutComments = (text) => text.split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*|#)/.test(l)).join("\n");

/** Pages and routes no string in the code leads to. `files` maps a path to its text. */
export function routeFindings(files) {
  const trees = Object.fromEntries(Object.entries(files).filter(([f]) => isCode(f)).map(([f, text]) => [f, parse(f, text)]));
  const named = namedAddresses(Object.values(trees));
  const spelled = Object.entries(files).flatMap(([file, text]) => addresses(text, trees[file], named).map((a) => ({ file, parts: segments(a) })));
  const same = (route, parts) => route.length === parts.length && route.every((part, i) => part.startsWith("[") || parts[i] === part || parts[i].includes("*"));
  return Object.keys(files).filter((f) => ROUTE.test(f)).flatMap((file) => {
    const name = address(file);
    if (name === null || name === "/") return [];
    const route = segments(name);
    const used = spelled.some(({ file: by, parts }) => {
      if (by === file) return false;
      // `${href(id)}/season/${n}`: its end has to name a part of the route, or `${a}/${b}` would name them all.
      if (parts[0] === "*") {
        const end = route.slice(1 - parts.length);
        return parts.length <= route.length && same(end, parts.slice(1)) && end.some((part, i) => part === parts[i + 1]);
      }
      return parts[0] === route[0] && same(route, parts);
    });
    return used ? [] : [{ kind: "route", name, where: [file], note: "" }];
  });
}

// ── Scripts run by hand, and the Python in etl/ ────────────────────────────

const SCRIPT = /^(?:scripts|scripts\/perf|etl)\/([^/]+)\.(?:mjs|ps1|sh|py)$/;

/**
 * Scripts that no other file names. `files` holds everything that could name
 * one (code, workflows, package.json, the kit, the docs that list commands),
 * and not its own tests or the history in docs/tasks and docs/review.
 */
export function scriptFindings(files) {
  return Object.keys(files).flatMap((file) => {
    const stem = file.match(SCRIPT)?.[1];
    if (!stem || /^test_/.test(stem)) return [];
    // etl/*.py import each other without the extension.
    const names = [word(file.split("/").at(-1)), ...(file.endsWith(".py") ? [new RegExp(`^\\s*(?:import|from) ${stem}\\b`, "m")] : [])];
    return Object.entries(files).some(([f, text]) => f !== file && names.some((n) => n.test(text))) ? [] : [{ kind: "script", name: file, where: [], note: "nothing names it" }];
  });
}

// ── Environment variables: names only ──────────────────────────────────────

/** The names an env template holds: what stands before each `=`, and nothing after it. */
export const templateNames = (text) => [...text.matchAll(/^\s*#?\s*([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]);
/** The names in the first column of docs/SERVICES.md's key table. */
export function documentedNames(services) {
  const rows = services.split("\n");
  const start = rows.findIndex((l) => /^\| Key \| What it's for/.test(l));
  if (start === -1) throw new Error("docs/SERVICES.md has no table that starts `| Key | What it's for`");
  const end = rows.findIndex((l, i) => i > start && !l.startsWith("|"));
  return rows.slice(start, end === -1 ? undefined : end).flatMap((l) => [...l.split("|")[1].matchAll(/`([A-Z][A-Z0-9_]+)`/g)].map((m) => m[1]));
}

// Set by GitHub, Vercel, Next.js or Node. A `secrets.` or `vars.` name is always the owner's.
const PLATFORM = /^(?:GITHUB|RUNNER|NEXT|NODE|VERCEL_GIT)_|^(?:VERCEL|VERCEL_ENV|CI|PATH)$/;

/** `files` is the code that can read a variable: the app, the scripts, etl/ and the workflows, without tests. */
export function envFindings({ services, template, files }) {
  const documented = new Set(documentedNames(services));
  const listed = new Set([...documented, ...templateNames(template)]);
  const code = Object.entries(files).map(([file, text]) => [file, withoutComments(text)]);
  const unused = [...listed].filter((n) => !code.some(([, text]) => word(n).test(text)))
    .map((name) => ({ kind: "environment variable", name, where: [documented.has(name) ? "docs/SERVICES.md" : ".env.example"], note: "no code reads it" }));
  const read = new Map();
  for (const [file, text] of code) {
    // What a script reads for itself is in its own header; these are the ones someone has to set.
    const own = /^(src|etl)\//.test(file) ? [...text.matchAll(/process\.env\.([A-Z][A-Z0-9_]+)|environ(?:\.get\(|\[)["']([A-Z][A-Z0-9_]+)/g)].map((m) => m[1] ?? m[2]).filter((n) => !PLATFORM.test(n)) : [];
    const set = [...text.matchAll(/\b(?:secrets|vars)\.([A-Z][A-Z0-9_]+)/g)].map((m) => m[1]).filter((n) => n !== "GITHUB_TOKEN");
    for (const n of new Set([...own, ...set])) read.set(n, [...(read.get(n) ?? []), file]);
  }
  const missing = [...read].filter(([n]) => !documented.has(n))
    .map(([name, where]) => ({ kind: "environment variable", name, where, note: "not in docs/SERVICES.md" }));
  return [...unused, ...missing];
}

// ── What is already known ──────────────────────────────────────────────────

const REVIEWS = /^docs\/review\/(?:tech-debt|code-audit|test-audit|architecture-review|screen-audit)\.md$/;
const TASK = /^docs\/tasks\/TASK-[^/]+\.md$/;
const UNUSED = /unused|not used|dead code|by tests|tests alone|no callers?\b|nothing (?:\S+ ){0,3}(?:calls?|reads?|uses?)\b|never (?:called|read|used)/i;

/** The entries of the roadmap that are still to do. */
function openEntries(text) {
  let open = false;
  return text.split("\n").filter((l) => {
    const mark = l.match(/^(?:#{2,4}|-) (\S) /)?.[1];
    if (/^[☐☑◐]$/.test(mark ?? "")) open = mark !== "☑";
    else if (/^#{1,3} /.test(l)) open = false;
    return open;
  }).join("\n");
}

/**
 * The text of each document that can already hold a finding. An open task or
 * roadmap entry holds what it names: that work will use or remove it. A review
 * names nearly everything, so only its passages about unused things count.
 */
function holders(docs) {
  return Object.entries(docs).flatMap(([file, text]) => {
    if (TASK.test(file)) return /^status:\s*Done\b/m.test(text) ? [] : [[file, text]];
    if (file === "docs/05-roadmap.md") return [[file, openEntries(text)]];
    if (REVIEWS.test(file)) return [[file, text.split(/\n(?=\s*(?:\n|[-|#]|\d+\. ))/).filter((p) => UNUSED.test(p)).join("\n")]];
    return [];
  }).map(([file, text]) => [file, [...text.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]).join("\n")]);
}

/**
 * Splits findings into what is new and what someone already knows of: the
 * baseline (scripts/upkeep-baseline.json: groups of { why, <kind>: [names] })
 * and the documents. `gone` are baseline names no longer found, which can go
 * from the file.
 */
export function sortFindings(findings, { baseline, docs }) {
  const accepted = new Map(baseline.flatMap(({ why, ...kinds }) => Object.entries(kinds).flatMap(([kind, names]) => names.map((name) => [keyOf({ kind, name }), why]))));
  const spans = holders(docs);
  const fresh = [], known = [];
  for (const f of findings) {
    const by = accepted.get(keyOf(f)) ?? spans.find(([, text]) => word(f.name).test(text))?.[0];
    if (by) known.push({ ...f, by });
    else fresh.push(f);
  }
  const keys = new Set(findings.map(keyOf));
  return { fresh, known, gone: [...accepted.keys()].filter((k) => !keys.has(k)) };
}

// ── CI speed ───────────────────────────────────────────────────────────────

/** This week, and the weeks it is compared with. */
export const WEEKS = 5;
/** Runs read for a week, spread over it, and the fewest that say anything. */
export const RUNS_A_WEEK = 12;
const MIN_RUNS = 5, MIN_WEEKS = 3;
// Both have to hold. The same job swings by a third from one run to the next, but a week's median by under a tenth
// (nine weeks to 2026-12-29).
const SLOWER_BY = 0.25, SLOWER_SECONDS = 60;

export function median(values) {
  const v = [...values].sort((a, b) => a - b), mid = v.length >> 1;
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}
/** At most `n` of a list, spread evenly over it. */
export const spread = (list, n) => (list.length <= n ? list : Array.from({ length: n }, (_, i) => list[Math.floor((i * list.length) / n)]));

const seconds = (x) => (Date.parse(x.completed_at) - Date.parse(x.started_at)) / 1000;

/**
 * One CI run's times in seconds, from its jobs: the `tests` job with its steps,
 * and what a browser shard takes around its tests. The browser suite's own
 * time is e2e-watch's (D-277), so a shard without that step says nothing.
 */
export function runTimes(jobs) {
  const tests = jobs.find((j) => j.name === "tests" && j.conclusion === "success");
  const setups = jobs.filter((j) => /^e2e .*\d+\/\d+$/.test(j.name) && j.conclusion === "success").flatMap((j) => {
    const suite = j.steps.find((s) => s.name.includes("npm run test:e2e"));
    return suite ? [seconds(j) - seconds(suite)] : [];
  });
  return {
    ...(tests && { tests: seconds(tests), steps: Object.fromEntries(tests.steps.filter((s) => s.completed_at).map((s) => [s.name.replace(/^Run /, ""), seconds(s)])) }),
    ...(setups.length && { setup: median(setups) }),
  };
}

const minutes = (s) => `${(s / 60).toFixed(1)} min`;

/** Slowdowns of the newest week against the ones before it. `weeks` holds each week's runTimes, newest first. */
export function slowdowns(weeks) {
  /** The newest week's median and the median of the earlier weeks' medians, or null when either says too little. */
  const compare = (read) => {
    const [now, ...before] = weeks.map((runs) => runs.map(read).filter((s) => s !== undefined)).map((v) => (v.length >= MIN_RUNS ? median(v) : null));
    const weekly = before.filter((m) => m !== null);
    return now === null || now === undefined || weekly.length < MIN_WEEKS ? null : { now, was: median(weekly) };
  };
  return [["tests", "CI's `tests` job"], ["setup", "the setup of a browser shard in CI"]].flatMap(([key, name]) => {
    const c = compare((r) => r[key]);
    if (!c || c.now - c.was < SLOWER_SECONDS || c.now < c.was * (1 + SLOWER_BY)) return [];
    const steps = key !== "tests" ? [] : [...new Set(weeks[0].flatMap((r) => Object.keys(r.steps ?? {})))].flatMap((step) => {
      const s = compare((r) => r.steps?.[step]);
      return s && s.now - s.was >= 10 ? [{ step, by: s.now - s.was }] : [];
    }).sort((a, b) => b.by - a.by).slice(0, 3);
    return [{
      kind: "slowdown", name, where: [],
      note: `${minutes(c.now)} this week, ${minutes(c.was)} over the ${WEEKS - 1} weeks before (+${Math.round((c.now / c.was - 1) * 100)}%)${steps.length ? `. Most of it: ${steps.map((s) => `\`${s.step}\` +${Math.round(s.by)} s`).join(", ")}` : ""}`,
    }];
  });
}
