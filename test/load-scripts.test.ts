import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Task 1.12: extract writes seed/volume_rules.csv, and the load and rebuild
// twins (PowerShell and bash) must each load and count it. Neither script can
// run here (they aim at the development database), so the text is checked.
const root = join(__dirname, "..");
const read = (name: string) => readFileSync(join(root, "etl", name), "utf8");

const COPY = /\\+copy volume_rules\(series,run_id,issue_from,issue_to,year\) FROM '[^']*volume_rules\.csv' CSV HEADER/;

describe.each(["load.ps1", "load.sh"])("%s", (name) => {
  const text = read(name);

  it("copies volume_rules after runs, with the table's columns in order", () => {
    expect(text).toMatch(COPY);
    const runs = text.search(/\\+copy runs\(/);
    expect(runs).toBeGreaterThan(-1);
    expect(text.search(COPY)).toBeGreaterThan(runs);
  });

  it("truncates volume_rules with the other catalog tables", () => {
    const truncate = /TRUNCATE[\s\S]*?RESTART IDENTITY CASCADE;/.exec(text)![0];
    expect(truncate).toMatch(/\bvolume_rules\b/);
  });

  it("still refuses against production before it touches the database", () => {
    const guard = text.search(/LEDGER_LIVE/);
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(text.search(/psql/));
  });
});

// Task 1.15: universes and the three follow tables. A universe is a target of
// books.universe_id, so it loads before books; each follow loads after its
// target and after the owner's users row, with $OWNER bound like the other
// per-user CSVs.
const FOLLOWS = [
  ["series_follows", "series_id", /\\+copy book_series\b/],
  ["author_follows", "author_id", /\\+copy authors\b/],
  ["universe_follows", "universe_id", /\\+copy book_universes\b/],
] as const;

describe.each(["load.ps1", "load.sh"])("%s, task 1.15", (name) => {
  const text = read(name);
  const at = (re: RegExp) => {
    const i = text.search(re);
    expect(i, String(re)).toBeGreaterThan(-1);
    return i;
  };

  it("truncates the four tables with the others", () => {
    const truncate = /TRUNCATE[\s\S]*?RESTART IDENTITY CASCADE;/.exec(text)![0];
    for (const t of ["book_universes", "series_follows", "author_follows", "universe_follows"]) {
      expect(truncate).toMatch(new RegExp(`\\b${t}\\b`));
    }
  });

  it("copies book_universes before books, and books with universe_id", () => {
    const universes = at(/\\+copy book_universes FROM '[^']*book_universes\.csv' CSV HEADER/);
    expect(universes).toBeLessThan(at(/\\+copy books\(/));
    expect(text).toMatch(/\\+copy books\([^)]*\buniverse_id\b[^)]*\) FROM '[^']*books\.csv'/);
  });

  it.each(FOLLOWS)("copies %s after its target from the bound CSV", (table, column, target) => {
    const copy = at(new RegExp(`\\\\+copy ${table}\\(user_id,${column},state\\) FROM '[^']*(tmp|Path)[^']*/${table}\\.csv' CSV HEADER`));
    expect(copy).toBeGreaterThan(at(target));
    expect(copy).toBeGreaterThan(at(/INSERT INTO users/));
    const bind = /(?:foreach \(\$f in @\(|for f in )([^);]*)/.exec(text)![1];
    expect(bind).toContain(table);
  });
});

// Task 1.18: Calibre's reads (D-73, D-87) are the first
// read_events extract writes. Each loads after its book and the owner's users
// row, from the bound CSV, without its id: the serial numbers them.
describe.each(["load.ps1", "load.sh"])("%s, task 1.18", (name) => {
  const text = read(name);
  const at = (re: RegExp) => {
    const i = text.search(re);
    expect(i, String(re)).toBeGreaterThan(-1);
    return i;
  };

  it("truncates read_events with the others", () => {
    const truncate = /TRUNCATE[\s\S]*?RESTART IDENTITY CASCADE;/.exec(text)![0];
    expect(truncate).toMatch(/\bread_events\b/);
  });

  it("copies read_events after books and the owner, from the bound CSV", () => {
    const copy = at(/\\+copy read_events\(user_id,book_id,finished_on,finished_on_precision,year_rank\) FROM '[^']*(tmp|Path)[^']*\/read_events\.csv' CSV HEADER/);
    expect(copy).toBeGreaterThan(at(/\\+copy books\(/));
    expect(copy).toBeGreaterThan(at(/INSERT INTO users/));
    const bind = /(?:foreach \(\$f in @\(|for f in )([^);]*)/.exec(text)![1];
    expect(bind).toContain("read_events");
  });
});

// Task 1.18b (D-90): Calibre's subseries are a table books point at, so it
// loads after its series and before books; books carry Calibre's id and the
// universe and subseries positions.
describe.each(["load.ps1", "load.sh"])("%s, task 1.18b", (name) => {
  const text = read(name);
  const at = (re: RegExp) => {
    const i = text.search(re);
    expect(i, String(re)).toBeGreaterThan(-1);
    return i;
  };

  it("truncates book_subseries with the others", () => {
    const truncate = /TRUNCATE[\s\S]*?RESTART IDENTITY CASCADE;/.exec(text)![0];
    expect(truncate).toMatch(/\bbook_subseries\b/);
  });

  it("copies book_subseries after book_series and before books", () => {
    const copy = at(/\\+copy book_subseries\(id,name,series_id\) FROM '[^']*book_subseries\.csv' CSV HEADER/);
    expect(copy).toBeGreaterThan(at(/\\+copy book_series\b/));
    expect(copy).toBeLessThan(at(/\\+copy books\(/));
  });

  it("copies books with the four new columns, in the seed header's order", () => {
    expect(text).toMatch(/\\+copy books\([^)]*,universe_id,universe_position,subseries_id,subseries_position,calibre_id\) FROM '[^']*books\.csv'/);
  });
});

describe.each(["rebuild.ps1", "rebuild.sh"])("%s, task 1.18b", (name) => {
  it("counts book_subseries against the seed", () => {
    expect(read(name)).toMatch(/\bbook_subseries\b/);
  });
});

// Task 1.18c (D-90): Calibre's genres are rows that point at a book, so they
// load after books.
describe.each(["load.ps1", "load.sh"])("%s, task 1.18c", (name) => {
  const text = read(name);
  const at = (re: RegExp) => {
    const i = text.search(re);
    expect(i, String(re)).toBeGreaterThan(-1);
    return i;
  };

  it("truncates book_genres with the others", () => {
    const truncate = /TRUNCATE[\s\S]*?RESTART IDENTITY CASCADE;/.exec(text)![0];
    expect(truncate).toMatch(/\bbook_genres\b/);
  });

  it("copies book_genres after books", () => {
    const copy = at(/\\+copy book_genres\(book_id,genre\) FROM '[^']*book_genres\.csv' CSV HEADER/);
    expect(copy).toBeGreaterThan(at(/\\+copy books\(/));
  });
});

describe.each(["rebuild.ps1", "rebuild.sh"])("%s, task 1.18c", (name) => {
  it("counts book_genres against the seed", () => {
    expect(read(name)).toMatch(/\bbook_genres\b/);
  });
});

// Task 1.14b (D-94): Hardcover's id rides in seed/books.csv into
// books.hardcover_id. \copy names its columns, so the list must be the seed
// header extract writes (BOOK_COLUMNS), in its order.
describe.each(["load.ps1", "load.sh"])("%s, task 1.14b", (name) => {
  it("copies books with extract's BOOK_COLUMNS, hardcover_id among them", () => {
    const columns = /^BOOK_COLUMNS = \[([^\]]*)\]/m.exec(read("extract.py"))![1].match(/"(\w+)"/g)!
      .map((c) => c.slice(1, -1));
    expect(columns).toContain("hardcover_id");
    const copy = /\\+copy books\(([^)]*)\) FROM '[^']*books\.csv'/.exec(read(name))![1].split(",");
    expect(copy).toEqual(columns);
  });
});

// Task 1.18: every extract folds in the Calibre sidecar (one since D-87).
// rebuild.ps1 runs `npm run extract`; rebuild.sh spells the arguments out.
describe("the Calibre sidecar reaches extract", () => {
  const extract = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts.extract as string;
  it.each([["npm run extract", extract], ["rebuild.sh", read("rebuild.sh")]])("%s passes it", (_, text) => {
    expect(text).toMatch(/--calibre-books etl\/data\/calibre_books\.csv/);
    expect(text).toMatch(/--calibre-missing etl\/data\/calibre_missing\.csv/);
    expect(text).not.toMatch(/--calibre-(review|reads)\b/);
  });
});

// Task 1.20: every extract holds the books Hardcover doesn't know for review.
describe("the hold review file reaches extract", () => {
  const extract = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts.extract as string;
  it.each([["npm run extract", extract], ["rebuild.sh", read("rebuild.sh")]])("%s passes it", (_, text) => {
    expect(text).toMatch(/--book-hold etl\/data\/book_hold\.csv/);
  });
});

// Task 1.27 (D-111): every extract settles the old To-Read tab through its
// review file, and with the table dropped no script loads, truncates or counts it.
describe("the To-Read review file reaches extract", () => {
  const extract = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts.extract as string;
  it.each([["npm run extract", extract], ["rebuild.sh", read("rebuild.sh")]])("%s passes it", (_, text) => {
    expect(text).toMatch(/--wishlist-review etl\/data\/wishlist_review\.csv/);
  });
});

describe.each(["load.ps1", "load.sh", "rebuild.ps1", "rebuild.sh"])("%s after the wishlist table went", (name) => {
  it("names no wishlist table", () => {
    // The table, not the `--wishlist-review` flag rebuild.sh passes.
    expect(read(name)).not.toMatch(/\bwishlist\b(?!-)/);
  });
});

describe.each(["rebuild.ps1", "rebuild.sh"])("%s", (name) => {
  it("counts read_events against the seed", () => {
    expect(read(name)).toMatch(/\bread_events\b/);
  });

  it("counts volume_rules against the seed", () => {
    expect(read(name)).toMatch(/\bvolume_rules\b/);
  });

  it.each(["book_universes", "series_follows", "author_follows", "universe_follows"])(
    "counts %s against the seed", (table) => {
      expect(read(name)).toMatch(new RegExp(`\\b${table}\\b`));
    });
});

// Task 1.29 (D-128): the comics-only load. test/comics-load.test.ts runs both
// twins; these read their text, so a twin drifting from the other, or a
// CASCADE creeping in, fails without a database.
const COMICS_TRUNCATED = ["issue_progress", "edition_progress", "run_queue", "run_tracks", "event_runs",
  "prereqs", "issue_credits", "creators", "events", "editions", "volume_rules"];
const COMICS_DELETED = ["run_issues", "eras", "issues", "runs", "blocks", "tracks"];

/** The transaction's statements, comments dropped, in a form both twins share. */
function statements(text: string) {
  const body = /^BEGIN;$([\s\S]*?)^COMMIT;$/m.exec(text)![1];
  return body.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("--"))
    .join("\n")
    .replace(/\\\\copy/g, "\\copy")
    .replace(/'[^']*\/(\w+\.csv)'/g, "'$1'")
    .replace(/VALUES \([^)]*\)\n\s*ON CONFLICT/, "VALUES (owner) ON CONFLICT")
    .replace(/[ \t]+/g, " ");
}

describe.each(["load-comics.ps1", "load-comics.sh"])("%s, task 1.29", (name) => {
  const text = read(name);
  const sqlText = statements(text);

  it("cascades into nothing", () => {
    expect(sqlText).not.toMatch(/\bCASCADE\b/i);
  });

  it("truncates and deletes only the comics, and only comic reads from read_events", () => {
    const truncate = /TRUNCATE ([^;]*?) RESTART IDENTITY;/.exec(sqlText)![1].split(/,\s*/);
    expect(truncate).toEqual(COMICS_TRUNCATED);
    const deletes = [...sqlText.matchAll(/^DELETE FROM (\w+)(.*);$/gm)].map((m) => [m[1], m[2].trim()]);
    expect(deletes).toEqual([["read_events", "WHERE placement_id IS NOT NULL"], ...COMICS_DELETED.map((t) => [t, ""])]);
    // The one other write: an inbox note's run link, put back.
    expect([...sqlText.matchAll(/^(?:UPDATE|INSERT INTO) (\w+)/gm)].map((m) => m[1])).toEqual(["users", "inbox"]);
  });

  it("copies each comics table with load's own \\copy line, and no books file", () => {
    const own = statements(read(name === "load-comics.ps1" ? "load.ps1" : "load.sh")).split("\n");
    const copies = sqlText.split("\n").filter((l) => l.startsWith("\\copy"));
    expect(copies).toHaveLength(15);
    for (const c of copies) expect(own).toContain(c);
    expect(sqlText).not.toMatch(/\b(books|book_\w+|authors|reading_plan|\w+_follows|shelves|shelf_\w+|releases|external_lists)\.csv/);
  });

  it("refuses on LEDGER_COMICS_LIVE before it reads the database settings, asks or connects", () => {
    const guard = text.search(/LEDGER_COMICS_LIVE:?-?\w*\}?"? *\| *tr|"\$env:LEDGER_COMICS_LIVE"/);
    expect(guard).toBeGreaterThan(-1);
    for (const later of [/DATABASE_URL:\?|"DATABASE_URL", "OWNER_ID"/, /Read-Host|read -r/, /psql (\$dbUrl|"\$DATABASE_URL")/]) {
      expect(text.search(later), String(later)).toBeGreaterThan(guard);
    }
    expect(text).not.toMatch(/\$env:LEDGER_LIVE\b|\$\{LEDGER_LIVE\b/);
  });
});

describe("the comics-only load's twins", () => {
  it("run the same statements in the same order", () => {
    expect(statements(read("load-comics.sh"))).toEqual(statements(read("load-comics.ps1")));
  });
});

// AC-6: the guard asks before the comics load and denies it aimed at .env.live,
// as guard-destructive.ps1 decides (case-insensitive; a deny wins).
describe("destructiveGuard, task 1.29", () => {
  const rules = JSON.parse(readFileSync(join(root, ".claude", "kit.json"), "utf8")).destructiveGuard.commands as
    { pattern: string; decision: string }[];
  const decide = (command: string) => {
    const hits = rules.filter((r) => new RegExp(r.pattern, "i").test(command)).map((r) => r.decision);
    return hits.includes("deny") ? "deny" : hits.length ? "ask" : "allow";
  };

  it.each([
    "npm run load:comics",
    "npm run load:comics -- -Yes",
    "npm run load:comics:bash",
    ".\\etl\\load-comics.ps1",
    "powershell -NoProfile -ExecutionPolicy Bypass -File etl/load-comics.ps1 -Yes",
    "bash etl/load-comics.sh --yes",
  ])("asks before %s", (command) => {
    expect(decide(command)).toBe("ask");
  });

  it.each([
    "npm run load:comics -- -EnvFile .env.live",
    ".\\etl\\load-comics.ps1 -EnvFile .env.live",
    ".\\etl\\load-comics.ps1 seed -Yes -EnvFile:.env.live",
    "ENV_FILE=.env.live bash etl/load-comics.sh",
    "ENV_FILE=.env.live npm run load:comics:bash",
  ])("denies %s", (command) => {
    expect(decide(command)).toBe("deny");
  });

  it("leaves the comics-only extract alone: it writes seed/, no database", () => {
    expect(decide("npm run extract:comics")).toBe("allow");
  });
});

describe("the comics-only commands are documented, task 1.29", () => {
  const doc = (path: string) => readFileSync(join(root, path), "utf8");
  it.each(["CLAUDE.md", "docs/COMMANDS.md", "docs/START-HERE.md"])("%s names extract:comics and load:comics", (path) => {
    expect(doc(path)).toContain("npm run extract:comics");
    expect(doc(path)).toContain("npm run load:comics");
  });

  it("START-HERE's Step 14 names the commands where it said they would arrive", () => {
    const step = /### Until Step 14b: comics from the sheet[\s\S]*?(?=\n## )/.exec(doc("docs/START-HERE.md"))![0];
    expect(step).toContain("npm run load:comics");
    expect(step).not.toMatch(/once 1\.29 is built/);
  });

  it("npm scripts point at the twins and the flag", () => {
    const scripts = JSON.parse(doc("package.json")).scripts;
    expect(scripts["extract:comics"]).toMatch(/--comics-only/);
    expect(scripts["extract:comics"]).not.toMatch(/--books\b|--book-|--calibre-|--wishlist-/);
    expect(scripts["load:comics"]).toMatch(/etl\/load-comics\.ps1/);
    expect(scripts["load:comics:bash"]).toMatch(/etl\/load-comics\.sh/);
  });
});

describe("the seed CSV header", () => {
  it("is the table's column order, which the \\copy lists", () => {
    const extract = read("extract.py");
    expect(extract).toContain('["series", "run_id", "issue_from", "issue_to", "year"]');
    const schema = readFileSync(join(root, "src", "db", "schema.ts"), "utf8");
    const table = /pgTable\("volume_rules"[\s\S]*?\}\);/.exec(schema)![0];
    const columns = [...table.matchAll(/^\s+\w+: \w+\("(\w+)"/gm)].map((m) => m[1]).filter((c) => c !== "id");
    expect(columns).toEqual(["series", "run_id", "issue_from", "issue_to", "year"]);
  });
});

// The code audit (docs/review/code-audit.md, SCR-2, SCR-3): run for real, against an address nothing answers at and
// from an env file written here, so no database is reached whatever the guard does.
describe("the PowerShell loaders, run in a window that goes on being used", () => {
  const ps = ["pwsh", "powershell.exe"].find((c) => {
    const r = spawnSync(c, ["-NoProfile", "-Command", "exit 0"]);
    return !r.error && r.status === 0;
  });
  const NOWHERE = "postgresql://nobody:nothing@127.0.0.1:1/none";

  it.skipIf(!ps).each([
    ["load.ps1", "LEDGER_LIVE", "true   # since the cutover"],
    ["load-comics.ps1", "LEDGER_COMICS_LIVE", "true   # since the cutover"],
    ["rebuild.ps1", "LEDGER_LIVE", "true   # since the cutover"],
    ["load.ps1", "LEDGER_LIVE", "ture"],
  ])("%s refuses on %s=%s, and puts the window's own variables back", (script, flag, value) => {
    const file = join(mkdtempSync(join(tmpdir(), "ledger-load-env-")), "test.env");
    writeFileSync(file, `DATABASE_URL=${NOWHERE}\nOWNER_ID=owner\n${flag}=${value}\n`);
    const env: NodeJS.ProcessEnv = { ...process.env };
    for (const k of Object.keys(env)) if (/^(DATABASE_URL|TEST_DATABASE_URL|OWNER_ID|OWNER_NAME|ENV_FILE|LEDGER_\w+)$/i.test(k)) delete env[k];
    const r = spawnSync(ps!, ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command",
      `try { & '${join(root, "etl", script)}' -EnvFile '${file}' } catch { "refused: $($_.Exception.Message)" }; "after=[$env:DATABASE_URL][$env:OWNER_ID][$env:${flag}]"`,
    ], { encoding: "utf8", cwd: root, input: "", env: { ...env, DATABASE_URL: "the-one-before" } });
    expect(r.stdout).toMatch(new RegExp(`refused: ${flag} is true in`));
    expect(r.stdout).toContain("after=[the-one-before][][]");
  }, 60_000);

  it("rebuild.ps1 extracts into the folder it loads from (SCR-6)", () => {
    expect(read("rebuild.ps1")).toContain("npm.cmd run extract -- --out $Seed");
  });

  it("load.sh stops when the views fail (SCR-5)", () => {
    expect(read("load.sh")).toMatch(/psql "\$DATABASE_URL" -v ON_ERROR_STOP=1 -f etl\/views\.sql/);
  });
});

// Task 6.51 (TD-49): the bash twins hold to the PowerShell rule, anything but empty, false, 0 or no refuses. Run for
// real as above: the env file names an address nothing answers at, the seed folder doesn't exist, and nobody says yes.
describe("the bash loaders refuse the same values", () => {
  // On Windows a bare `bash` may be the WSL launcher, which can't read a Windows path: use the one Git ships.
  const bash = ["bash", join(spawnSync("git", ["--exec-path"], { encoding: "utf8" }).stdout?.trim() ?? "", "../../../bin/bash.exe")]
    .slice(process.platform === "win32" ? 1 : 0)
    .find((c) => spawnSync(c, ["-c", "exit 0"]).status === 0);
  const SCRIPTS = [
    ["load.sh", "LEDGER_LIVE", /no-such-seed\/issue_progress\.csv/],
    ["rebuild.sh", "LEDGER_LIVE", /This DROPS every table in 127\.0\.0\.1/],
    ["load-comics.sh", "LEDGER_COMICS_LIVE", /missing \S*no-such-seed\/tracks\.csv/],
  ] as const;

  /** What the script says with the env file's flag set to `value` as typed there, after `before`; null leaves the line
   * out. `shell` is what the window itself has set. */
  function run(script: string, flag: string, value: string | null, { before = "", shell = {} }: { before?: string; shell?: Record<string, string> } = {}) {
    const dir = mkdtempSync(join(tmpdir(), "ledger-load-env-")).replaceAll("\\", "/");
    const line = value === null ? "" : `${before}${flag}=${value}\n`;
    writeFileSync(`${dir}/test.env`, `DATABASE_URL=postgresql://nobody:nothing@127.0.0.1:1/none\nOWNER_ID=owner\n${line}`);
    const env: NodeJS.ProcessEnv = { ...process.env };
    for (const k of Object.keys(env)) if (/^(DATABASE_URL|TEST_DATABASE_URL|OWNER_ID|OWNER_NAME|ENV_FILE|LEDGER_\w+)$/i.test(k)) delete env[k];
    const r = spawnSync(bash!, [`etl/${script}`, `${dir}/no-such-seed`],
      { encoding: "utf8", cwd: root, input: "", env: { ...env, ...shell, ENV_FILE: `${dir}/test.env` } });
    return { status: r.status, out: `${r.stdout}\n${r.stderr}` };
  }

  describe.each(SCRIPTS)("%s", (script, flag, next) => {
    it.skipIf(!bash).each(["true", "on", "ture", "1", "YES", "true # since the cutover", '"n o"', " true"])(`refuses on ${flag}=%s, naming it`, (value) => {
      const r = run(script, flag, value);
      expect(r.out).toContain(`${flag} is true`);
      expect(r.out).toContain("Nothing was changed.");
      expect(r.out).not.toMatch(next);
      expect(r.status).toBe(1);
    });

    it.skipIf(!bash).each([["an export line", "true", { before: "export " }], ["an export line with a space after its =", " true", { before: "export " }],
      ["the window alone", null, { shell: { [flag]: "on" } }]] as const)("refuses on %s", (_where, value, more) => {
      const r = run(script, flag, value, more);
      expect(r.out).toContain(`${flag} is true`);
      expect(r.out).not.toMatch(next);
      expect(r.status).toBe(1);
    });

    // The last two are what a Windows editor leaves: a carriage return, and a space inside quotes.
    it.skipIf(!bash).each(["false", "0", "no", "False", "", null, "false\r", '"false "'])("gets past the guard on %j", (value) => {
      const r = run(script, flag, value);
      expect(r.out).not.toContain(`${flag} is true`);
      expect(r.out).toMatch(next);
      expect(r.status).not.toBe(0);
    });
  });
});
