// Task 4.4, part 2 of 3 (TASK-082, D-133), made nightly by task 4.4d
// (TASK-255, D-224): scripts/calibre-sync-schedule.ps1 registers one daily
// Task Scheduler run of the Calibre sync that starts when the PC is next on
// after a missed start, and a second registration replaces it. Against
// test/fixtures/fake-schtasks.ps1, never the real scheduler; under pwsh (CI's
// Linux runner) or Windows PowerShell.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const works = (cmd: string) => {
  const r = spawnSync(cmd, ["-NoProfile", "-Command", "exit 0"], { encoding: "utf8" });
  return !r.error && r.status === 0;
};
const ps = ["pwsh", "powershell.exe"].find(works);
const SCRIPT = resolve("scripts/calibre-sync-schedule.ps1");
const FAKE = resolve("test/fixtures/fake-schtasks.ps1");
// A cold pwsh on the CI runner has taken over 5s on its own.
const SPAWN_TIMEOUT = 30_000;

let dir = "";
let state = "";
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ledger-schtasks-"));
  state = join(dir, "tasks.json");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function schedule(...args: string[]) {
  const r = spawnSync(ps!, ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", SCRIPT, "-Schtasks", FAKE, ...args], {
    encoding: "utf8", env: { ...process.env, FAKE_SCHTASKS_STATE: state },
  });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

type Task = { schedule: string; time: string; startWhenAvailable: boolean; run: string };
const tasks = (): Record<string, Task> => (existsSync(state) ? JSON.parse(readFileSync(state, "utf8").replace(/^﻿/, "")) : {});

describe.skipIf(!ps)("scripts/calibre-sync-schedule.ps1", () => {
  it("registers one nightly task at 03:00 that starts when available after a missed start, and runs the sync", () => {
    const r = schedule();
    expect(r.status, r.out).toBe(0);
    const all = tasks();
    expect(Object.keys(all)).toEqual(["Ledger Calibre sync"]);
    const task = all["Ledger Calibre sync"];
    expect([task.schedule, task.time, task.startWhenAvailable]).toEqual(["DAILY", "03:00", true]);
    // It runs this script's -Run, which runs `npm run calibre:sync` and nothing else.
    expect(task.run).toMatch(/^powershell\.exe -NoProfile -ExecutionPolicy Bypass -File "?.*calibre-sync-schedule\.ps1"? -Run$/);
  }, SPAWN_TIMEOUT);

  it("-Time 21:30 asks for 21:30, and a second registration replaces the first", () => {
    expect(schedule().status).toBe(0);
    const second = schedule("-Time", "21:30");
    expect(second.status, second.out).toBe(0);
    const all = tasks();
    expect(Object.keys(all)).toEqual(["Ledger Calibre sync"]);
    const task = all["Ledger Calibre sync"];
    expect([task.schedule, task.time, task.startWhenAvailable]).toEqual(["DAILY", "21:30", true]);
  }, SPAWN_TIMEOUT);

  it("-Day is no longer a parameter: it fails and registers nothing", () => {
    const r = schedule("-Day", "WED");
    expect(r.status).not.toBe(0);
    expect(r.out.replace(/\s+/g, " ")).toMatch(/A parameter cannot be found that matches parameter name 'Day'/);
    expect(existsSync(state)).toBe(false);
  }, SPAWN_TIMEOUT);

  it("the script's help says nightly, not weekly", () => {
    const r = spawnSync(ps!, ["-NoProfile", "-Command", `Get-Help -Full '${SCRIPT.replace(/'/g, "''")}' | Out-String -Width 200`], { encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toMatch(/nightly/);
    expect(r.stdout).not.toMatch(/weekly/i);
  }, SPAWN_TIMEOUT);

  it("-Run runs npm run calibre:sync in the repo (shown with -WhatIf)", () => {
    const r = spawnSync(ps!, ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", SCRIPT, "-Run", "-WhatIf"], { encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout.replace(/\s+/g, " ")).toMatch(/What if: Performing the operation "npm run calibre:sync" on target ".+"/);
  }, SPAWN_TIMEOUT);

  // -Run hands the sync to cmd.exe, so this one needs Windows. A fake npm first
  // on PATH stands in for the sync; LOCALAPPDATA in the temp folder holds the log.
  it.runIf(process.platform === "win32")("-Run appends the run to the log and exits with the sync's exit code", () => {
    writeFileSync(join(dir, "npm.cmd"), "@echo fake sync %*\r\n@exit /b 7\r\n");
    // Windows names it Path; a second PATH key beside it would be ambiguous.
    const pathKey = Object.keys(process.env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
    const r = spawnSync(ps!, ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", SCRIPT, "-Run"], {
      encoding: "utf8", env: { ...process.env, LOCALAPPDATA: dir, [pathKey]: `${dir}${delimiter}${process.env[pathKey] ?? ""}` },
    });
    expect(r.status, `${r.stdout}${r.stderr}`).toBe(7);
    const log = readFileSync(join(dir, "Ledger", "calibre-sync.log"), "utf8").replace(/^﻿/, "");
    expect(log).toMatch(/^=== \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2} npm run calibre:sync\r?\n/);
    expect(log).toMatch(/fake sync run calibre:sync/);
  }, SPAWN_TIMEOUT);

  it("-WhatIf registers nothing", () => {
    const r = schedule("-WhatIf");
    expect(r.status, r.out).toBe(0);
    expect(r.out).toMatch(/What if/);
    expect(existsSync(state)).toBe(false);
  }, SPAWN_TIMEOUT);
});
