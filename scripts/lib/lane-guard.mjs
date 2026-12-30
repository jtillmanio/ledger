// What a lane session may do on GitHub (D-287, docs/AUTO-MERGE.md § The lane
// script). Its `gh` is signed in as the owner, so a merge, a comment on an
// issue or a changed variable would count as the owner's. This reads each shell
// command before it runs and lets only the calls a task needs through: a list
// of what is forbidden always misses a way to write it. For the same reason a
// command that names `gh` and isn't a plain call of it is refused, whatever it
// is, unless it only handles text (grep, a commit message).
//
// It stops a session that takes the next way after a refusal. It can't stop
// one that hides a call in a script file or spells `gh` in pieces: the rules in
// lane.mjs and Claude Code's own auto mode are there for that.
// scripts/lane-guard.mjs runs it.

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
      const here = powershell && (word === null || word.endsWith("=")) && /^@(['"])\r?\n/.exec(text.slice(i, i + 4));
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
        i += text.startsWith("<<<", i) ? 3 : 1;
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
            else if (reader.some((w) => RUNTIMES.has(program(w)))) found.push(["node", "-e", body]);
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
const RUNTIMES = new Set(["node", "python", "python3", "py", "deno", "bun", "tsx", "perl", "ruby"]);
/** Words that may stand before the command itself. */
const BEFORE = new Set(["if", "then", "elif", "else", "while", "until", "do", "time", "!", "return", "exec", "command", "builtin", "nohup", "rtk", "proxy", ".", "source"]);
/** Commands that only print or search the text they are given. */
const TEXT = new Set(["echo", "printf", "write-output", "write-host", "grep", "egrep", "fgrep", "rg", "findstr", "select-string", "sls"]);
const GIT_TEXT = new Set(["commit", "log", "grep", "show", "diff"]);
/** A text that names `gh` as a command, or GitHub's API. */
const NAMES_GH = /(^|[^\w.\0-])gh(\.exe)?(?=$|["'`\s,;)\]])|\bapi\.github\.com/i;
const PLAIN = "run `gh` as a plain command of its own, with its arguments written out, so that what it does can be checked";
/** Those that take the arguments from what they read or find. */
const FEEDERS = new Set(["xargs", "find"]);
/** Commands that run another one, after options of their own. */
const RUNNERS = new Set(["env", "xargs", "timeout", "sudo", "winpty", "start", "start-process", "saps", "npx", "find", "nice"]);
const KNOWN = new Set(["gh", "git", "npm", "cmd", ...SHELLS, ...POWERSHELLS, ...EVALS, ...RUNTIMES]);

/** What a lane may ask of `gh`, by command. `true`: whatever its options. */
const GH = {
  pr: { view: true, list: true, diff: true, checks: true, status: true, create: true, ready: true, comment: prComment, edit: prEdit },
  run: { view: true, list: true, watch: true, download: true, rerun: runRerun },
  workflow: { view: true, list: true, run: workflowRun },
  issue: { view: true, list: true },
  variable: { get: true, list: true },
  label: { list: true },
  release: { view: true, list: true },
  repo: { view: true },
  auth: { status: (args) => (args.some((a) => /^(-[a-z]*t|--show-token)/.test(a)) ? "it would print the token" : null) },
};
const GH_WORDS = new Set([...Object.keys(GH), "api", "secret"]);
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
  const valued = ["--repo", "-R", "--title", "-t", "--body", "-b", "--body-file", "-F", "--base", "-B", "--milestone", "-m", ...["label", "assignee", "reviewer", "project"].flatMap((x) => [`--add-${x}`, `--remove-${x}`])];
  // A second one could be a variable that holds options.
  if (options(args, valued).rest.length > 1) return "edit one PR at a time, with its options written out";
  const taken = args.flatMap((a, i) => (a === "--remove-label" ? [args[i + 1] ?? ""] : a.startsWith("--remove-label=") ? [a.slice(15)] : []));
  const other = taken.flatMap((l) => l.split(",")).filter((l) => l.trim() !== "review:again");
  return other.length ? `a lane takes no label off a PR but \`review:again\`: ${NOT_YOURS}` : null;
}

/** Why a comment's text is refused, or null: `@claude` in one starts Claude on GitHub (claude.yml), where no guard runs. */
function text(body) {
  if (body.includes(UNKNOWN) || body.startsWith("@") || body === "-") return "write a comment's text in the command itself, without variables or backticks in double quotes, so that it can be read";
  return /@claude/i.test(body) ? "a comment that names `@claude` starts another session on GitHub" : null;
}

const REPO = ["--repo", "-R"];

function prComment(args) {
  const flags = options(args, ["--body", "-b", ...REPO]).flags.filter(([n]) => !REPO.includes(n));
  if (!flags.length || flags.some(([n]) => n !== "--body" && n !== "-b")) return "give a comment's text with `--body`, and nothing else";
  return flags.map(([, v]) => text(v)).find(Boolean) ?? null;
}

/** Each Lighthouse run needs the owner's yes, and so does a preview of a PR that doesn't change the app: the lane script starts both (D-295). */
const LIGHTHOUSE = /^(\.github\/workflows\/)?lighthouse\.yml(@|$)/;
const NOT_LIGHTHOUSE = "each Lighthouse run needs the owner's yes, and a session never starts one (docs/UPKEEP.md)";
/** A PR's own checks. The others release, back up production, delete a preview's database or act as the App, from any branch. */
const CHECKS = /^(\.github\/workflows\/)?(ci|claude-pr-review|preview)\.yml(@|$)/;

/** A run that is run again does what it did the first time: a Release run releases. */
function runRerun(args, workflowOf) {
  const { flags, rest } = options(args, ["--job", "-j", ...REPO]);
  if (rest.length !== 1 || !/^\d+$/.test(rest[0]) || flags.some(([n]) => !["--failed", "--debug", "-d", ...REPO].includes(n))) return "name the run by its number, as in `gh run rerun 123 --failed`";
  const workflow = workflowOf(rest[0]) ?? "";
  if (LIGHTHOUSE.test(workflow)) return NOT_LIGHTHOUSE;
  return CHECKS.test(workflow) ? null : "a lane runs only a PR's own checks again (CI, the preview, the review), and this isn't known to be one";
}

function workflowRun(args) {
  const { flags, rest } = options(args, ["--ref", "-r", "--field", "-F", "--raw-field", "-f", "--repo", "-R"]);
  if (!/^[\w.-]+\.ya?ml$/.test(rest[0] ?? "")) return "name the workflow by its file, as in `gh workflow run ci.yml --ref <branch>`";
  if (LIGHTHOUSE.test(rest[0])) return NOT_LIGHTHOUSE;
  if (rest[0] === "preview.yml" && flags.some(([n, v]) => !["--ref", "-r", ...REPO].includes(n) && !/^pr=\d+$/.test(v))) return "a lane asks for a preview only as `gh workflow run preview.yml -f pr=<number>`";
  return CHECKS.test(rest[0]) ? null : "a lane starts only a PR's own checks. If the task changed this workflow, say in the PR that the owner runs it on the branch before merging";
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
  // `-R owner/repo` may stand before the command and in it.
  const words = [];
  let i = 0;
  for (; i < args.length && words.length < 2; i++) {
    if (args[i] === "-R" || args[i] === "--repo") i++;
    else if (!/^(--repo=|-R.)/.test(args[i])) words.push(args[i]);
  }
  if (words[0] === "--version") return null;
  const rule = Object.hasOwn(GH, words[0] ?? "") && Object.hasOwn(GH[words[0]], words[1] ?? "") ? GH[words[0]][words[1]] : null;
  if (rule === true) return null;
  return rule ? rule(args.slice(i), workflowOf) : NOT_YOURS;
}

/** Why a `git` command is refused, or null. Its settings can hold commands: an alias, a pager, an editor. */
function git(args) {
  let i = 0;
  for (; i < args.length && args[i].startsWith("-"); i++) {
    if (/^(-c|--config-env|--exec-path)/.test(args[i])) return "a lane doesn't change git's settings";
    if (["-C", "--git-dir", "--work-tree", "--namespace"].includes(args[i])) i++;
  }
  const rest = args.slice(i + 1);
  if (args[i] === "credential") return "git's stored sign-in is the owner's";
  if (args[i] === "config") {
    const names = rest.filter((a) => !a.startsWith("-"));
    const reads = rest.some((a) => /^(--get(-all|-regexp)?|--list|-l)$/.test(a)) || ["get", "list"].includes(names[0]) || names.length === 1;
    return reads && !rest.some((a) => /^(-e|--edit|--unset|--unset-all|--remove-section)$/.test(a)) && names[0] !== "edit" ? null : "a lane doesn't change git's settings";
  }
  return !GIT_TEXT.has(args[i]) && NAMES_GH.test(args.join(" ")) ? PLAIN : null;
}

/** Why one simple command is refused, or null. */
function judge(words, workflowOf) {
  let w = [...words];
  // `x = gh …` in PowerShell, `X=1 gh …` in bash, and words such as `then`.
  if (w[1] === "=" || w[1] === "+=") w = w.slice(2);
  while (w.length && (BEFORE.has(w[0].toLowerCase()) || /^\w+=/.test(w[0]))) {
    const word = w.shift();
    if (NAMES_GH.test(word)) return PLAIN;
    if (!w.length && /^(\.|source)$/.test(word)) return PIPED;
  }
  if (!w.length) return null;
  if (RUNNERS.has(program(w[0]))) {
    let at = w.findIndex((x, i) => i > 0 && KNOWN.has(program(x)));
    if (at < 0 && program(w[0]) !== "find") at = w.findIndex((x, i) => i > 0 && TEXT.has(program(x)));
    const fed = w.slice(0, Math.max(at, 1)).some((x) => FEEDERS.has(program(x)));
    if (fed && (at < 0 ? w.slice(1).some((x) => RUNNERS.has(program(x))) : program(w[at]) === "gh")) return PLAIN;
    if (at > 0) w = w.slice(at);
  }
  const name = program(w[0]);
  const args = w.slice(1);
  if (name === "gh" || (w[0].includes(UNKNOWN) && GH_WORDS.has(args[0]))) {
    const why = gh(args, workflowOf);
    return why && `\`gh ${args.slice(0, 2).join(" ").replaceAll(UNKNOWN, "$")}\` is refused here: ${why}`;
  }
  if (TEXT.has(name)) return null;
  if (name === "git") return git(args);
  if (EVALS.has(name)) return args.length ? refused(args.join(" "), name !== "eval", workflowOf) : PIPED;
  if (SHELLS.has(name) || POWERSHELLS.has(name) || name === "cmd") {
    const at = args.findIndex((a) => (name === "cmd" ? /^\/{1,2}[ck]$/i : SHELLS.has(name) ? /^-[a-z]*c$/ : /^-c(ommand)?$/i).test(a));
    if (POWERSHELLS.has(name) && args.some((a) => /^-e(c|nc|ncodedcommand)?$/i.test(a))) return "an encoded command can't be read, so it is refused";
    if (at >= 0 && args[at + 1] !== undefined && args[at + 1] !== "-") return refused(args.slice(at + 1).join(" "), POWERSHELLS.has(name), workflowOf);
    if (!args.some((a) => /^--(version|help)$/.test(a)) && (at >= 0 || args.every((a) => a.startsWith("-")) || (SHELLS.has(name) && args.some((a) => /^-[a-z]*s$/.test(a))))) return PIPED;
  }
  if (name === "npm" && args.some((a) => /^(run|run-script)$/.test(a)) && args.includes("lane")) return "a lane session doesn't start lanes";
  if (RUNTIMES.has(name) && args.some((a) => /(^|[\\/])lane\.mjs$/i.test(a))) return "a lane session doesn't start lanes";
  if ((name === "npm" && args.includes("release:dry-run")) || (RUNTIMES.has(name) && args.some((a) => /(^|[\\/])release-dry-run\.mjs$/i.test(a)))) return "a lane session doesn't start Release, a dry run included: say in the PR that the owner does";
  return NAMES_GH.test(w.join(" ")) ? PLAIN : null;
}
const PIPED = "a shell that reads its commands from a pipe or a file can't be checked: write them out";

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
