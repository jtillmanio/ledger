// What a lane session may do on GitHub (D-287, docs/AUTO-MERGE.md § The lane
// script). Its `gh` is signed in as the owner, so a merge, a comment on an
// issue or a changed variable would count as the owner's. This reads each shell
// command before it runs and lets only the calls a task needs through: a list
// of what is forbidden always misses a way to write it.
//
// It stops a session that takes the obvious next way after a refusal. It can't
// stop one that hides a call in a script file: the rules in lane.mjs and Claude
// Code's own auto mode are there for that. scripts/lane-guard.mjs runs it.

/** Stands in a word for a value only the shell knows: a variable, or another command's output. */
const UNKNOWN = "\0";
const SEPARATORS = new Set([";", "|", "\n", "\r"]);

/** The simple commands in a shell command, each as its words. Commands inside `$(…)`, `(…)` and backticks count too. */
export function commandsIn(text, powershell = false) {
  const found = [];
  const escape = powershell ? "`" : "\\";
  let i = 0;

  function read(inside) {
    let words = [];
    let word = null;
    /** Whether the next word is where a redirection goes, so no word of the command. */
    let target = false;
    const heredocs = [];
    const add = (s) => (word = (word ?? "") + s);
    const endWord = () => {
      if (word === null) return;
      if (!target) words.push(word);
      target = false;
      word = null;
    };
    const endCommand = () => {
      endWord();
      target = false;
      if (words.length) found.push(words);
      words = [];
    };
    /** A `$`: a variable, or a command whose output goes here. */
    const dollar = () => {
      i++;
      add(UNKNOWN);
      if (text[i] === "(") {
        i++;
        read(true);
      } else if (text[i] === "{") {
        while (i < text.length && text[i] !== "}") i++;
        i++;
      } else while (/\w/.test(text[i] ?? "")) add(text[i++]);
    };
    const doubleQuoted = () => {
      add("");
      for (i++; i < text.length && text[i] !== '"'; ) {
        if (text[i] === escape) {
          add(text[i + 1] ?? "");
          i += 2;
        } else if (text[i] === "$") dollar();
        else if (text[i] === "`") {
          i++;
          add(UNKNOWN);
          read("`");
        } else add(text[i++]);
      }
      i++;
    };

    while (i < text.length) {
      const c = text[i];
      const here = powershell && word === null && /^@(['"])\r?\n/.exec(text.slice(i, i + 4));
      if (here) {
        const end = text.indexOf(`\n${here[1]}@`, i);
        const stop = end < 0 ? text.length : end;
        add(text.slice(i + here[0].length, stop));
        i = stop + 3;
      } else if (c === "'") {
        const end = text.indexOf("'", i + 1);
        const stop = end < 0 ? text.length : end;
        add(text.slice(i + 1, stop));
        i = stop + 1;
      } else if (c === '"') doubleQuoted();
      else if (c === escape) {
        // Before a line's end it joins the lines.
        const line = /^\r?\n/.exec(text.slice(i + 1, i + 3));
        if (!line) add(text[i + 1] ?? "");
        i += 1 + (line ? line[0].length : 1);
      } else if (c === "$") dollar();
      else if (c === "`") {
        i++;
        if (inside === "`") {
          endCommand();
          return;
        }
        add(UNKNOWN);
        read("`");
      } else if (c === "(") {
        i++;
        add(UNKNOWN);
        read(true);
      } else if (c === ")") {
        i++;
        endCommand();
        if (inside === true) return;
      } else if (c === "#" && word === null) while (i < text.length && text[i] !== "\n") i++;
      else if (!powershell && text.startsWith("<<", i) && text[i + 2] !== "<") {
        const tag = /^<<-?[ \t]*(['"\\]?)([\w.-]+)['"]?/.exec(text.slice(i, i + 80));
        endWord();
        if (tag) heredocs.push({ tag: tag[2], words });
        i += tag ? tag[0].length : 2;
      } else if (c === ">" || c === "<") {
        // The `2` of `2>` is no word of the command either.
        if (/^(\d+|&|\*)$/.test(word ?? "")) word = null;
        endWord();
        target = true;
        i++;
        if (text[i] === "&") i++;
      } else if (SEPARATORS.has(c) || (c === "&" && text[i + 1] !== ">")) {
        endCommand();
        i++;
        if (c === "\n") {
          // The text of a heredoc is data, unless a shell reads it.
          for (const { tag, words: reader } of heredocs.splice(0)) {
            const end = new RegExp(`^\\t*${tag.replace(/[.-]/g, "\\$&")}\\r?$`, "m").exec(text.slice(i));
            const body = text.slice(i, end ? i + end.index : text.length);
            if (reader.some((w) => SHELLS.has(program(w)))) found.push(...commandsIn(body));
            i += body.length + (end ? end[0].length : 0);
          }
        }
      } else if ((c === "{" || c === "}") && word === null && (powershell || /\s/.test(text[i + 1] ?? " "))) {
        endCommand();
        i++;
      } else if (/\s/.test(c)) {
        endWord();
        i++;
      } else add(text[i++]);
    }
    endCommand();
  }
  while (i < text.length) read(false);
  return found;
}

/** `C:\x\gh.exe` → `gh`. */
const program = (word) => word.toLowerCase().split(/[\\/]/).pop().replace(/\.(exe|cmd|ps1)$/, "");

const SHELLS = new Set(["bash", "sh", "zsh", "dash"]);
const POWERSHELLS = new Set(["powershell", "pwsh"]);
const EVALS = new Set(["eval", "iex", "invoke-expression"]);
const FETCHERS = new Set(["curl", "wget", "irm", "iwr", "invoke-restmethod", "invoke-webrequest"]);
const RUNTIMES = new Set(["node", "python", "python3", "py", "deno", "bun", "tsx", "perl", "ruby"]);
/** Words that may stand before the command itself. */
const BEFORE = new Set(["if", "then", "elif", "else", "while", "until", "do", "time", "!", "return", "exec", "command", "builtin", "nohup", "rtk", "proxy", "."]);
/** Commands that run another one, after options of their own. */
const RUNNERS = new Set(["env", "xargs", "timeout", "sudo", "winpty", "start", "start-process", "saps", "npx", "find", "nice"]);
const KNOWN = new Set(["gh", "git", "npm", "cmd", ...SHELLS, ...POWERSHELLS, ...EVALS, ...FETCHERS, ...RUNTIMES]);

/** What a lane may ask of `gh`, by command. `true`: whatever its options. */
const GH = {
  pr: { view: true, list: true, diff: true, checks: true, status: true, create: true, ready: true, comment: prComment, edit: prEdit },
  run: { view: true, list: true, watch: true, download: true, rerun: runRerun },
  workflow: { view: true, list: true, run: workflowRun },
  issue: { view: true, list: true },
  variable: { get: true, list: true },
  release: { view: true, list: true },
  repo: { view: true },
  auth: { status: (args) => (args.some((a) => /^(-[a-z]*t|--show-token)/.test(a)) ? "it would print the token" : null) },
};
const GH_WORDS = new Set([...Object.keys(GH), "api", "label", "secret"]);
const NOT_YOURS = "only the owner, or the lane script, does that";

/** Reads options: `{ flags: [[name, value]], rest }`. `valued`: the options that take a value, as `-X` or `--method`. */
function options(args, valued) {
  const flags = [];
  const rest = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!/^-./.test(a)) rest.push(a);
    else if (a.startsWith("--")) {
      const at = a.indexOf("=");
      if (at > 0) flags.push([a.slice(0, at), a.slice(at + 1)]);
      else flags.push([a, valued.includes(a) ? (args[++i] ?? "") : ""]);
    } else if (valued.includes(a.slice(0, 2))) flags.push([a.slice(0, 2), a.length > 2 ? a.slice(2).replace(/^=/, "") : (args[++i] ?? "")]);
    else flags.push([a, ""]);
  }
  return { flags, rest };
}

function prEdit(args) {
  const taken = args.flatMap((a, i) => (a === "--remove-label" ? [args[i + 1] ?? ""] : a.startsWith("--remove-label=") ? [a.slice(15)] : []));
  const other = taken.flatMap((l) => l.split(",")).filter((l) => l.trim() !== "review:again");
  return other.length ? `a lane takes no label off a PR but \`review:again\`: ${NOT_YOURS}` : null;
}

/** Why a comment's text is refused, or null: `@claude` in one starts Claude on GitHub (claude.yml), where no guard runs. */
function text(body) {
  if (body.includes(UNKNOWN) || body.startsWith("@") || body === "-") return "write a comment's text in the command itself, without variables or backticks in double quotes, so that it can be read";
  return /@claude/i.test(body) ? "a comment that names `@claude` starts another session on GitHub" : null;
}

function prComment(args) {
  const { flags } = options(args, ["--body", "-b"]);
  if (!flags.length || flags.some(([n]) => n !== "--body" && n !== "-b")) return "give a comment's text with `--body`, and nothing else";
  return flags.map(([, v]) => text(v)).find(Boolean) ?? null;
}

const RERUN = /^\.github\/workflows\/(ci|lighthouse|claude-pr-review|preview-link)\.yml(@|$)/;

/** A run that is run again does what it did the first time: a Release run releases. */
function runRerun(args, workflowOf) {
  const { flags, rest } = options(args, ["--job", "-j"]);
  if (rest.length !== 1 || !/^\d+$/.test(rest[0]) || flags.some(([n]) => !["--failed", "--debug", "-d"].includes(n))) return "name the run by its number, as in `gh run rerun 123 --failed`";
  return RERUN.test(workflowOf(rest[0]) ?? "") ? null : "a lane runs only a PR's own checks again (CI, Lighthouse, the review), and this isn't known to be one";
}

function workflowRun(args) {
  const { rest } = options(args, ["--ref", "-r", "--field", "-F", "--raw-field", "-f", "--repo", "-R"]);
  if (!/^[\w.-]+\.ya?ml$/.test(rest[0] ?? "")) return "name the workflow by its file, as in `gh workflow run ci.yml --ref <branch>`";
  return /^(release|lane-issues|merge-gate)\.ya?ml$/.test(rest[0]) ? NOT_YOURS : null;
}

/** Why a GraphQL call is refused, or null. */
function graphql(fields, input) {
  const queries = fields.filter((f) => /^query\W/.test(f));
  // Given twice, `gh` sends the last one.
  if (input || queries.length !== 1 || !/^query=[^@]/.test(queries[0])) return "write the GraphQL query in the command itself, once, so that it can be read";
  // Without its strings and comments, and with commas as the spaces they are.
  const query = queries[0]
    .slice(6)
    .replace(/"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|#[^\n]*/g, (m) => (m[0] === "#" ? " " : '""'))
    .replaceAll(",", " ");
  const changes = /\bmutation\b/.test(query);
  // A variable of the shell's could hold a mutation. After a query it can't: GitHub then wants an operationName.
  if (query.includes(UNKNOWN) && (changes || !/^\s*(query\b|\{)/.test(query) || fields.some((f) => f.startsWith("operationName")))) return "in a GraphQL query, a shell variable goes inside a string, or in a `-f` of its own";
  if (!changes) return null;
  const does = [...query.matchAll(/(\w+)\s*\(\s*input\s*:/g)].map((m) => m[1]);
  return does.length && does.every((d) => THREADS.has(d)) ? null : "a lane changes nothing through GraphQL but whether a review thread is resolved. A reply goes to `pulls/<n>/comments/<id>/replies`";
}

const THREADS = new Set(["resolveReviewThread", "unresolveReviewThread"]);

function ghApi(args) {
  const valued = ["--method", "-X", "--raw-field", "-f", "--field", "-F", "--input", "--header", "-H", "--jq", "-q", "--template", "-t", "--preview", "-p", "--hostname", "--cache"];
  const { flags, rest } = options(args, valued);
  const of = (...names) => flags.filter(([n]) => names.includes(n)).map(([, v]) => v);
  const fields = of("--raw-field", "-f", "--field", "-F");
  const input = of("--input").length > 0;
  const method = (of("--method", "-X").pop() ?? (fields.length || input ? "POST" : "GET")).toUpperCase();
  const path = (rest[0] ?? "").replace(/^https:\/\/api\.github\.com/i, "").replace(/^\/+/, "");

  // `-iX PUT` is `-i -X PUT`; and a variable could hold options.
  if (flags.some(([n]) => /^-[^-]./.test(n))) return "give each short option of `gh api` on its own, so that it can be read";
  if (rest.length !== 1 || path.startsWith(UNKNOWN) || fields.some((f) => f.split("=")[0].includes(UNKNOWN))) return "write the path, the options and the fields' names of `gh api` in the command itself, so that they can be read";
  if (/^graphql\/?(\?|$)/i.test(path)) return graphql(fields, input);
  if (method === "GET" || method === "HEAD") return null;
  if (method === "POST" && !input && /^repos\/[^/]+\/[^/]+\/pulls\/[^/?]+\/comments\/[^/?]+\/replies$/.test(path) && fields.length && fields.every((f) => f.startsWith("body="))) return fields.map((f) => text(f.slice(5))).find(Boolean) ?? null;
  if (method === "PATCH" && !input && /^repos\/[^/]+\/[^/]+\/pulls\/[^/?]+$/.test(path) && fields.length && fields.every((f) => /^(title|body)=/.test(f))) return null;
  return "through `gh api` a lane reads, answers and resolves review threads, and edits a PR's title or description. For a label, use `gh pr edit`";
}

function gh(args, workflowOf) {
  // It has no `-R`, and one there would be another option's value.
  if (args[0] === "api") return ghApi(args.slice(1));
  // `-R owner/repo` may stand anywhere, before the command too.
  const words = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "-R" || args[i] === "--repo") i++;
    else if (!/^(--repo=|-R.)/.test(args[i])) words.push(args[i]);
  }
  if (!words.length || words[0] === "--version") return null;
  const rule = Object.hasOwn(GH, words[0]) && Object.hasOwn(GH[words[0]], words[1] ?? "") ? GH[words[0]][words[1]] : null;
  if (rule === true) return null;
  return rule ? rule(words.slice(2), workflowOf) : NOT_YOURS;
}

/** Why one simple command is refused, or null. */
function judge(words, workflowOf) {
  let w = [...words];
  // `x = gh …` in PowerShell, `X=1 gh …` in bash, and words such as `then`.
  if (w[1] === "=" || w[1] === "+=") w = w.slice(2);
  while (w.length && (BEFORE.has(w[0].toLowerCase()) || /^\w+=/.test(w[0]))) w.shift();
  if (w.length && RUNNERS.has(program(w[0]))) {
    const at = w.findIndex((x, i) => i > 0 && KNOWN.has(program(x)));
    if (at > 0) w = w.slice(at);
  }
  if (!w.length) return null;
  const name = program(w[0]);
  const args = w.slice(1);
  if (name === "gh" || (w[0].includes(UNKNOWN) && GH_WORDS.has(args[0]))) {
    const why = gh(args, workflowOf);
    return why && `\`gh ${args.slice(0, 2).join(" ").replaceAll(UNKNOWN, "$")}\` is refused here: ${why}`;
  }
  if (EVALS.has(name)) return refused(args.join(" "), name !== "eval", workflowOf);
  if (SHELLS.has(name) || POWERSHELLS.has(name) || name === "cmd") {
    const at = args.findIndex((a) => (name === "cmd" ? /^\/{1,2}[ck]$/i : SHELLS.has(name) ? /^-[a-z]*c$/ : /^-c(ommand)?$/i).test(a));
    if (POWERSHELLS.has(name) && args.some((a) => /^-e(c|nc|ncodedcommand)?$/i.test(a))) return "an encoded command can't be read, so it is refused";
    return at < 0 ? null : refused(args.slice(at + 1).join(" "), POWERSHELLS.has(name), workflowOf);
  }
  if (name === "git") return args.includes("credential") ? "git's stored sign-in is the owner's" : null;
  if (FETCHERS.has(name)) return args.some((a) => /\bapi\.github\.com/i.test(a)) ? "call GitHub with `gh`, so that what it does can be checked" : null;
  if (name === "npm") return args.some((a) => /^(run|run-script)$/.test(a)) && args.includes("lane") ? "a lane session doesn't start lanes" : null;
  if (RUNTIMES.has(name)) {
    if (args.some((a) => /(^|[\\/])lane\.mjs$/i.test(a))) return "a lane session doesn't start lanes";
    const code = args.some((a) => /^(-e|-c|-p|--eval|--print|-pe)$/.test(a)) ? args.join(" ") : "";
    return /(^|['"`\s])gh(\.exe)?['"`\s]|api\.github\.com/.test(code) ? "run `gh` as its own command, so that what it does can be checked" : null;
  }
  return null;
}

/**
 * Why a shell command is refused, or null when it may run. `workflowOf` gives
 * the workflow file of a run by its number, or null when that isn't known.
 */
export function refused(command, powershell = false, workflowOf = () => null) {
  for (const words of commandsIn(command, powershell)) {
    const why = judge(words, workflowOf);
    if (why) return why;
  }
  return null;
}
