import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { screenRanges } from "../scripts/lib/mockups-index.mjs";

// scripts/screen.sh and scripts/screen.ps1 print one screen of
// design/mockups.html. They stopped at the first `</section>`, a nested one on
// the two dashboards, and printed 22 of the books dashboard's 756 lines. A
// screen's own closing tag starts its line; a nested section is indented. The
// PowerShell one also read the file as ANSI and garbled every dash and dot.
// They started at the first line holding `data-id="<id>"` too, which for the
// ids the stylesheet names was CSS, so a start is the screen's own opening tag.
const MOCKUP = readFileSync("design/mockups.html", "utf8");
const LINES = MOCKUP.split(/\r?\n/);
const OPENING = /^<section class="screen[ "]/;

/** Every screen's id, from the mockup itself, so a new screen is covered. */
const IDS = LINES.flatMap((l) => /^<section class="screen[ "][^>]*\bdata-id="([^"]+)"/.exec(l)?.[1] ?? []);

const startOf = (id: string) => LINES.findIndex((l) => OPENING.test(l) && l.includes(`data-id="${id}"`));
const endOf = (start: number) => LINES.findIndex((l, i) => i > start && l.startsWith("</section>"));

/** The screen's own lines, from its opening tag to the first closing tag at the start of a line. */
function screen(id: string) {
  const start = startOf(id);
  return LINES.slice(start, endOf(start) + 1);
}

const unknown = (id: string) => `No screen with id '${id}' in design/mockups.html. See design/mockups-index.md.`;

const lines = (out: string) => out.replace(/\r?\n$/, "").split(/\r?\n/);

function works(cmd: string, args: string[]) {
  const r = spawnSync(cmd, args, { encoding: "utf8" });
  return !r.error && r.status === 0;
}

// Windows PowerShell first where there is one: it is what the docs run, and the one that garbled.
const ps = ["powershell.exe", "pwsh"].find((c) => works(c, ["-NoProfile", "-Command", "exit 0"]));
const PS_FLAGS = ["-NoProfile", "-ExecutionPolicy", "Bypass"];
const SCRIPTS = [
  // On Windows a bare `bash` may be the WSL launcher; CI's Linux runner covers the bash twin.
  {
    name: "screen.sh",
    cmd: process.platform === "win32" ? undefined : "bash",
    one: ["scripts/screen.sh"],
    all: ["-c", 'for id in $SCREEN_IDS; do echo "@@ $id"; bash scripts/screen.sh "$id"; done'],
  },
  {
    name: "screen.ps1",
    cmd: ps,
    one: [...PS_FLAGS, "-File", "scripts/screen.ps1"],
    // The encoding before the first line written: 5.1 garbles the dashes if
    // output has started before the script sets it.
    all: [
      ...PS_FLAGS,
      "-Command",
      "[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false; " +
        "foreach ($id in $env:SCREEN_IDS -split ' ') { Write-Output ('@@ ' + $id); & ./scripts/screen.ps1 $id }",
    ],
  },
];

/** Every screen's printed lines, by id, from one process: one per screen would slow `npm test`. */
function printAll(cmd: string, args: string[]) {
  const r = spawnSync(cmd, args, {
    encoding: "utf8",
    env: { ...process.env, SCREEN_IDS: IDS.join(" ") },
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.error) throw r.error;
  return new Map(
    r.stdout
      .split(/^@@ /m)
      .slice(1)
      .map((chunk) => {
        const [id, ...rest] = lines(chunk);
        return [id, rest] as const;
      }),
  );
}

// The stylesheet names two ids before any section; `styled` has no section.
const FIXTURE = [
  "<style>",
  '  [data-id="styled"] { color: inherit; }',
  '  [data-id="home"] { color: inherit; }',
  "</style>",
  '<section class="screen on" data-id="home">',
  "  <section>",
  "  </section>",
  "</section>",
  '<section class="screen" data-id="after">',
  "</section>",
];

let fixture: string;

beforeAll(() => {
  fixture = mkdtempSync(join(tmpdir(), "screen-script-"));
  mkdirSync(join(fixture, "scripts"));
  mkdirSync(join(fixture, "design"));
  // Both scripts find the mockup from their own folder.
  for (const f of ["screen.sh", "screen.ps1"]) copyFileSync(join("scripts", f), join(fixture, "scripts", f));
  writeFileSync(join(fixture, "design", "mockups.html"), FIXTURE.join("\n") + "\n");
});

afterAll(() => rmSync(fixture, { recursive: true, force: true }));

describe("the screen scripts print a whole screen", () => {
  it("every screen in the mockup ends with a closing tag at the start of its line", () => {
    const opens = LINES.filter((l) => OPENING.test(l)).length;
    expect(opens).toBeGreaterThan(0);
    expect(LINES.filter((l) => l.startsWith("</section>")).length).toBe(opens);
  });

  // A screen written another way fails here rather than being left out of IDS.
  it("the ids come from the mockup, and every section at the start of a line is a screen", () => {
    expect(IDS.length).toBeGreaterThan(0);
    expect(new Set(IDS).size).toBe(IDS.length);
    expect(IDS.length).toBe(LINES.filter((l) => l.startsWith("<section")).length);
    const ranges = screenRanges(MOCKUP);
    expect(ranges.size).toBe(IDS.length); // an indented screen would be in neither list
    expect(IDS.map((id) => `${startOf(id) + 1}–${endOf(startOf(id)) + 1}`)).toEqual(IDS.map((id) => ranges.get(id)));
  });

  for (const s of SCRIPTS) {
    describe.skipIf(!s.cmd)(s.name, () => {
      let printed: Map<string, string[]>;
      beforeAll(() => {
        printed = printAll(s.cmd!, s.all);
      }, 60_000);

      it(`${s.name} prints every screen from its own opening tag to its own closing tag`, () => {
        const wrong = IDS.filter((id) => printed.get(id)?.join("\n") !== screen(id).join("\n"));
        expect(wrong).toEqual([]);
      });

      it.each(["status", "follow", "finishoffer", "thisorthat"])(`${s.name} prints no stylesheet before %s`, (id) => {
        const css = new Set(LINES.slice(0, LINES.findIndex((l) => l.includes("</style>"))).filter((l) => l.trim()));
        const out = printed.get(id) ?? [];
        expect(out[0]).toBe(LINES[startOf(id)]);
        expect(out[0]).toMatch(/^<section /);
        expect(out.filter((l) => css.has(l))).toEqual([]);
      });

      const inFixture = (id: string) =>
        spawnSync(s.cmd!, [...s.one.slice(0, -1), join(fixture, s.one.at(-1)!), id], { encoding: "utf8" });

      it.each([
        ["an id only the stylesheet names", "styled"],
        ["an unknown id", "nope"],
      ])(`${s.name} refuses %s`, (_, id) => {
        const r = inFixture(id);
        expect(r.status).toBe(1);
        expect(r.stdout).toBe("");
        expect(r.stderr.trim()).toBe(unknown(id));
      }, 30_000);

      it(`${s.name} prints the fixture's home screen whole`, () => {
        const r = inFixture("home");
        expect(r.status, r.stderr).toBe(0);
        expect(lines(r.stdout)).toEqual(FIXTURE.slice(4, 8));
      }, 30_000);
    });
  }

  // `awk` fails when its reader stops early too, which is not an unknown id.
  // `bdash` outgrows a pipe's buffer, so it is cut every time.
  it.skipIf(!SCRIPTS[0].cmd)("screen.sh cut short by its reader says nothing about an unknown id", () => {
    const r = spawnSync("bash", ["-c", "bash scripts/screen.sh bdash | head -1"], { encoding: "utf8" });
    expect(r.stdout.trimEnd()).toBe(LINES[startOf("bdash")]);
    expect(r.stderr).not.toContain("No screen with id");
  });
});
