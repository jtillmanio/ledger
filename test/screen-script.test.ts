import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// scripts/screen.sh and scripts/screen.ps1 print one screen of
// design/mockups.html. They stopped at the first `</section>`, a nested one on
// the two dashboards, and printed 22 of the books dashboard's 756 lines. A
// screen's own closing tag starts its line; a nested section is indented. The
// PowerShell one also read the file as ANSI and garbled every dash and dot.
const LINES = readFileSync("design/mockups.html", "utf8").split(/\r?\n/);

/** The screen's own lines, by the first closing tag at the start of a line. */
function screen(id: string) {
  const start = LINES.findIndex((l) => l.startsWith('<section class="screen') && l.includes(`data-id="${id}"`));
  const end = LINES.findIndex((l, i) => i > start && l.startsWith("</section>"));
  return LINES.slice(start, end + 1);
}

function works(cmd: string, args: string[]) {
  const r = spawnSync(cmd, args, { encoding: "utf8" });
  return !r.error && r.status === 0;
}

// Windows PowerShell first where there is one: it is what the docs run, and the one that garbled.
const ps = ["powershell.exe", "pwsh"].find((c) => works(c, ["-NoProfile", "-Command", "exit 0"]));
const SCRIPTS = [
  // On Windows a bare `bash` may be the WSL launcher; CI's Linux runner covers the bash twin.
  { name: "screen.sh", cmd: process.platform === "win32" ? undefined : "bash", args: ["scripts/screen.sh"] },
  { name: "screen.ps1", cmd: ps, args: ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "scripts/screen.ps1"] },
];

describe("the screen scripts print a whole screen", () => {
  it("every screen in the mockup ends with a closing tag at the start of its line", () => {
    const opens = LINES.filter((l) => l.startsWith('<section class="screen')).length;
    expect(opens).toBeGreaterThan(0);
    expect(LINES.filter((l) => l.startsWith("</section>")).length).toBe(opens);
  });

  for (const s of SCRIPTS) {
    // The dashboards hold nested sections; `bulk` holds none.
    it.skipIf(!s.cmd).each(["home", "bdash", "bulk"])(`${s.name} %s`, (id) => {
      const r = spawnSync(s.cmd!, [...s.args, id], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
      expect(r.status, r.stderr).toBe(0);
      const out = r.stdout.replace(/\r?\n$/, "").split(/\r?\n/);
      const want = screen(id);
      expect(out.length).toBe(want.length);
      expect(out.find((l, i) => l !== want[i])).toBeUndefined();
    }, 30_000);
  }
});
