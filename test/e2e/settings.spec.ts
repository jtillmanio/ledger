// @area: shared
// Task 2.0 (F-21, R1-05): Settings in a real browser. One `<h1>`; each stepper a
// named group of real buttons; a press saved once, debounced, and shown again
// after a reload with the *a year* card to match; the bounds `aria-disabled`
// with a written reason; a failed save drawn as the app's failed-write line
// with the value put back; *Export everything* a plain link; Settings current in
// the rail, the sidebar or the phone's gear; the UX floor (axe, contrast, 44px
// rows, 32px buttons, no sideways scroll); the loading state at the loaded
// geometry. Runs at every width, light and dark; the checks that write, or that
// set their own width, run once. The row is the e2e user's, deleted before and
// after each writing test so the screen starts on the defaults.
import { expect, test, type Page } from "@playwright/test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import Loading from "../../src/app/settings/loading";
import { today } from "../../src/lib/finish-date";
import { closedUntil, opensLabel } from "../../src/lib/plan-open";
import { kWords } from "../../src/lib/plan-rail";
import { easternYear, wordsPerYear } from "../../src/lib/settings";
import { formatWords } from "../../src/lib/format";
import { testSql } from "../db";
import {
  FLOOR, computedStyle, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, toastSettled,
  tokenColour,
} from "./helpers";

// Writes or sets its own viewport: runs once, in w390-light.
const ONCE = { tag: "@at-w390-light" };
const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria",
  "target-size", "heading-order", "landmark-one-main", "page-has-heading-one",
];

async function reset(minutes?: number) {
  const sql = testSql();
  try {
    await sql`DELETE FROM reading_settings WHERE user_id = ${E2E_USER}`;
    if (minutes !== undefined) await sql`INSERT INTO reading_settings (user_id, minutes_per_day) VALUES (${E2E_USER}, ${minutes})`;
  } finally {
    await sql.end();
  }
}

async function storedMinutes() {
  const sql = testSql();
  try {
    const [row] = await sql`SELECT minutes_per_day FROM reading_settings WHERE user_id = ${E2E_USER}`;
    return (row?.minutes_per_day ?? null) as number | null;
  } finally {
    await sql.end();
  }
}

const group = (page: Page, name: string) => page.getByRole("group", { name, exact: true });
const output = (page: Page, name: string) => group(page, name).locator("output");
const press = (page: Page, verb: "Increase" | "Decrease", name: string) =>
  page.getByRole("button", { name: `${verb} ${name.toLowerCase()}`, exact: true });

/** The number's button, whatever number it says. */
const edit = (page: Page, name: string) =>
  page.getByRole("button", { name: new RegExp(`^\\d+, edit ${name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) });
const field = (page: Page, name: string) => group(page, name).locator("input");

async function open(page: Page) {
  await page.goto("/settings");
  await hydrated(press(page, "Increase", "Minutes a day"));
}

test.afterAll(() => reset());

test("one h1, and the three steppers are named groups of real buttons", FLOOR, async ({ page }) => {
  await open(page);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("h1")).toHaveText("Settings");
  for (const name of ["Minutes a day", "Words a minute", "Words per page"]) {
    const g = group(page, name);
    await expect(g).toHaveCount(1);
    // − , the number (a button named for its row, 2.0b) and +.
    await expect(g.locator("button")).toHaveCount(3);
    await expect(edit(page, name)).toBeVisible();
    await expect(g.locator("[role=button], [disabled]")).toHaveCount(0);
    await expect(press(page, "Decrease", name)).toBeVisible();
    await expect(press(page, "Increase", name)).toBeVisible();
    await expect(g.locator("output")).toHaveCount(1);
  }
});

test("Export everything is a plain a href=/api/export, and the nav has no Export", FLOOR, async ({ page }) => {
  await open(page);
  const link = page.getByRole("link", { name: "Download everything as JSON" });
  await expect(link).toHaveAttribute("href", "/api/export");
  expect(await link.evaluate((a) => a.tagName)).toBe("A");
  await expect(page.getByText("Export everything", { exact: true })).toBeVisible();
  // The nav no longer carries it, so the export is reached from here only.
  await expect(page.locator('.bar a[href="/api/export"], .rail a[href="/api/export"], .side a[href="/api/export"]')).toHaveCount(0);
  await expect(page.getByText(/\d+ rules? · \d+ series/)).toBeVisible();
});

test("Settings is current in the bar that is drawn: the phone's gear, the rail at 768, the sidebar from 1024", FLOOR, async ({ page }) => {
  await open(page);
  const width = page.viewportSize()!.width;
  const bar = width < 768 ? ".bar" : width < 1024 ? ".rail" : ".side";
  const link = page.locator(`${bar} a[href="/settings"]`);
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("aria-current", "page");
  await expect(link).toHaveAccessibleName("Settings");
  // And in no other bar that is on screen.
  for (const other of [".bar", ".rail", ".side"].filter((b) => b !== bar)) {
    await expect(page.locator(`${other} a[href="/settings"]`)).toBeHidden();
  }
});

test("the gear is one tap from a dashboard at 360px, and 44px square", ONCE, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/comics");
  const gear = page.locator('.bar a[href="/settings"]');
  await expect(gear).toBeVisible();
  const box = (await gear.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  await expectNoHorizontalScroll(page);
  await hydrated(gear);
  await gear.click();
  await expect(page).toHaveURL(/\/settings$/);
  // The dashboard's heading stays until Settings has rendered.
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(gear).toHaveAttribute("aria-current", "page");
});

test("fifteen presses of + save 60 once, and a reload shows it and the year figure (AC-2)", ONCE, async ({ page }) => {
  await reset();
  await open(page);
  await expect(output(page, "Minutes a day")).toHaveText("45");
  const saves: string[] = [];
  page.on("request", (r) => { if (r.method() === "PATCH" && r.url().endsWith("/api/settings")) saves.push(r.postData() ?? ""); });
  const up = press(page, "Increase", "Minutes a day");
  for (let n = 0; n < 15; n++) await up.click();
  await expect(output(page, "Minutes a day")).toHaveText("60");
  await expect(page.getByText("At 60 minutes a day")).toBeVisible();
  await expect.poll(storedMinutes).toBe(60);
  expect(saves).toEqual(['{"minutesPerDay":60}']);

  await page.reload();
  await hydrated(press(page, "Increase", "Minutes a day"));
  await expect(output(page, "Minutes a day")).toHaveText("60");
  const year = wordsPerYear({ minutesPerDay: 60, wordsPerMinute: 185 }, easternYear());
  expect(year).toBe(60 * 185 * ((easternYear() % 4 === 0 && easternYear() % 100 !== 0) || easternYear() % 400 === 0 ? 366 : 365));
  await expect(page.locator(".pace-card")).toContainText(`${formatWords(year, "card")} words a year`);
  await expect(page.getByText("At 60 minutes a day")).toBeVisible();
  // The other two settings were not sent, so they are as they were.
  await expect(output(page, "Words a minute")).toHaveText("185");
  await expect(output(page, "Words per page")).toHaveText("275");
});

test("the − at the lower bound is aria-disabled with a written reason, never disabled, and does nothing", ONCE, async ({ page }, info) => {
  await reset(1);
  await open(page);
  const down = press(page, "Decrease", "Minutes a day");
  await expect(down).toHaveAttribute("aria-disabled", "true");
  expect(await down.evaluate((b) => b.hasAttribute("disabled"))).toBe(false);
  const reason = await down.getAttribute("aria-describedby");
  await expect(page.locator(`[id="${reason}"]`)).toHaveText("The lowest is 1");
  await expect(page.locator(`[id="${reason}"]`)).toBeVisible();
  await expect(page.getByText("At 1 minute a day")).toBeVisible();
  await down.focus();
  await expect(down).toBeFocused(); // reachable by keyboard, as a disabled button is not
  // Playwright treats aria-disabled as not enabled and waits; force the press a user could make.
  await down.click({ force: true });
  await expect(output(page, "Minutes a day")).toHaveText("1");
  await page.waitForTimeout(800);
  expect(await storedMinutes()).toBe(1);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "settings-at-bound");
  await reset();
});

test("a failed save raises the failed-write line and puts the value back", ONCE, async ({ page }, info) => {
  await reset();
  await open(page);
  await page.route("**/api/settings", (route) => route.fulfill({ status: 500, contentType: "application/json", body: "{}" }));
  await press(page, "Increase", "Minutes a day").click();
  await expect(output(page, "Minutes a day")).toHaveText("46");
  const toast = page.locator(".toast");
  await expect(toast).toContainText("Couldn't save your reading pace");
  await expect(output(page, "Minutes a day")).toHaveText("45");
  await expect(toast.getByRole("button", { name: "Retry" })).toBeVisible();
  await toastSettled(page);
  await screenshot(page, info, "settings-save-failed");
  expect(await storedMinutes()).toBeNull();

  // Retry sends the value again, and this time it lands.
  await page.unroute("**/api/settings");
  await toast.getByRole("button", { name: "Retry" }).click();
  await expect(output(page, "Minutes a day")).toHaveText("46");
  await expect.poll(storedMinutes).toBe(46);
  await reset();
});

test("a press waiting to be saved is sent when the screen is left", ONCE, async ({ page }) => {
  await reset();
  await open(page);
  await press(page, "Increase", "Words a minute").click();
  await expect(output(page, "Words a minute")).toHaveText("190");
  // Leave through the phone bar's Switch medium sheet (6.25, D-178).
  await page.locator(".bar .medbtn").click();
  await page.getByRole("dialog", { name: "Switch medium" }).getByRole("link", { name: "Comics" }).click();
  await expect(page).toHaveURL(/\/comics$/);
  const sql = testSql();
  try {
    await expect.poll(async () => (await sql`SELECT words_per_minute AS w FROM reading_settings WHERE user_id = ${E2E_USER}`)[0]?.w).toBe(190);
  } finally {
    await sql.end();
  }
  await reset();
});

test("a reload loses no change: a number still being typed, and a press made while an earlier save is in flight (#193, #202)", ONCE, async ({ page }) => {
  await reset(45);
  await open(page);
  await edit(page, "Minutes a day").click();
  await field(page, "Minutes a day").fill("52");
  await page.reload();
  await expect.poll(storedMinutes).toBe(52);

  // The first save waits on its row, so it is still in flight when the second press is made and the page goes.
  await open(page);
  const sql = testSql();
  try {
    await sql.begin(async (tx) => {
      await tx`SELECT 1 FROM reading_settings WHERE user_id = ${E2E_USER} FOR UPDATE`;
      const first = page.waitForRequest((r) => r.url().endsWith("/api/settings") && r.method() === "PATCH");
      await press(page, "Increase", "Minutes a day").click();
      await first;
      await press(page, "Increase", "Minutes a day").click();
      // Not a reload: Settings reads the row too, and a page that needs nothing from the server leaves at once.
      await page.goto("about:blank");
    });
  } finally {
    await sql.end();
  }
  await expect.poll(storedMinutes).toBe(54);
  await reset();
});

test("meets the floor: 44px rows, 32px buttons, contrast in this theme, axe, no sideways scroll", FLOOR, async ({ page }, info) => {
  await open(page);
  for (const name of ["Minutes a day", "Words a minute", "Words per page"]) {
    for (const verb of ["Decrease", "Increase"] as const) {
      const box = (await press(page, verb, name).boundingBox())!;
      expect(box.width, `${verb} ${name} width`).toBeGreaterThanOrEqual(32);
      expect(box.height, `${verb} ${name} height`).toBeGreaterThanOrEqual(32);
    }
    const row = (await page.locator(".frow", { has: group(page, name) }).boundingBox())!;
    expect(row.height, `${name} row`).toBeGreaterThanOrEqual(44);
  }
  // The stepper sits on --sunk (STYLE_GUIDE §9).
  const sunk = await page.evaluate(() => {
    const probe = document.createElement("i");
    probe.style.background = "var(--sunk)";
    document.body.append(probe);
    const c = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return c;
  });
  expect((await computedStyle(page.locator(".stepper").first(), ["background-color"]))["background-color"]).toBe(sunk);
  expect(await contrastFailures(page)).toEqual([]);
  await expectNoAxeViolations(page, AXE);
  await expectNoHorizontalScroll(page);
  await screenshot(page, info, "settings");
});

test("from 1024px pace is on the left and data on the right; below it Data is under pace, at its x", FLOOR, async ({ page }) => {
  await open(page);
  const pace = (await page.getByRole("heading", { name: "Reading pace" }).boundingBox())!;
  const data = (await page.getByRole("heading", { name: "Data" }).boundingBox())!;
  if (page.viewportSize()!.width >= 1024) {
    expect(data.x).toBeGreaterThan(pace.x + 200);
  } else {
    expect(data.y).toBeGreaterThan(pace.y);
    expect(Math.abs(data.x - pace.x)).toBeLessThan(2);
  }
});

test("the loading state draws the loaded rows' size (AC-5)", ONCE, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await open(page);
  const rows = ".settings .group:not(.pace-card) .frow";
  const measure = () => page.locator(rows).evaluateAll((els) =>
    els.map((el) => { const r = el.getBoundingClientRect(); return { width: r.width, height: r.height }; }));
  const loaded = await measure();
  const skeleton = renderToStaticMarkup(createElement(Loading)).replace(/^<main[^>]*>|<\/main>$/g, "");
  // The real loading screen's <main> has no class; the loaded one's `settings` only styles the loaded rows.
  await page.evaluate((html) => { document.querySelector("main")!.innerHTML = html; }, skeleton);
  const sk = await measure();
  expect(sk.length, "how many rows").toBe(loaded.length);
  sk.forEach((s, n) => {
    expect(Math.abs(s.width - loaded[n].width), `row ${n + 1} width`).toBeLessThanOrEqual(2);
    expect(Math.abs(s.height - loaded[n].height), `row ${n + 1} height (skeleton ${s.height}px, loaded ${loaded[n].height}px)`).toBeLessThanOrEqual(2);
  });
  expect(await page.locator("main .sk").count()).toBeGreaterThan(5);
});

// ---- Task 2.0b (D-123): type a setting, and hold to step ---------------------------------------


test("typing: a numeric input with the text selected; Enter commits a value past the maximum with its reason and focus returns to the number (AC-1, AC-2)", ONCE, async ({ page }) => {
  await reset();
  await open(page);
  const saves: string[] = [];
  page.on("request", (r) => { if (r.method() === "PATCH" && r.url().endsWith("/api/settings")) saves.push(r.postData() ?? ""); });
  await edit(page, "Minutes a day").click();
  const input = field(page, "Minutes a day");
  await expect(input).toHaveAttribute("inputmode", "numeric");
  await expect(input).toBeFocused();
  expect(await input.evaluate((el: HTMLInputElement) => el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0))).toBe("45");
  await input.fill("9000");
  await input.press("Enter");
  await expect(edit(page, "Minutes a day")).toBeFocused();
  await expect(output(page, "Minutes a day")).toHaveText("600");
  await expect(page.getByText("The highest is 600")).toBeVisible();
  await expect.poll(storedMinutes).toBe(600);
  expect(saves).toEqual(['{"minutesPerDay":600}']);

  // Esc puts the old value back; leaving the field commits with no Enter and leaves focus where you tapped.
  await edit(page, "Minutes a day").click();
  await field(page, "Minutes a day").fill("20");
  await field(page, "Minutes a day").press("Escape");
  await expect(edit(page, "Minutes a day")).toBeFocused();
  await expect(output(page, "Minutes a day")).toHaveText("600");
  // Off the bound first: the reason line goes when the value leaves it, and the rows below would move under a tap.
  await edit(page, "Minutes a day").click();
  await field(page, "Minutes a day").fill("100");
  await field(page, "Minutes a day").press("Enter");
  await expect(output(page, "Minutes a day")).toHaveText("100");
  await edit(page, "Minutes a day").click();
  await field(page, "Minutes a day").fill("50");
  await edit(page, "Words a minute").click();
  await expect(field(page, "Words a minute")).toBeFocused();
  await expect(output(page, "Minutes a day")).toHaveText("50");
  await field(page, "Words a minute").press("Escape");
  await expect.poll(storedMinutes).toBe(50);
  await reset();
});

test("hold: a press held past a second sends one save with the final value (AC-1, AC-4)", ONCE, async ({ page }) => {
  await reset();
  await open(page);
  const saves: string[] = [];
  page.on("request", (r) => { if (r.method() === "PATCH" && r.url().endsWith("/api/settings")) saves.push(r.postData() ?? ""); });
  const box = (await press(page, "Increase", "Minutes a day").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(1600);
  await page.mouse.up();
  const shown = Number(await output(page, "Minutes a day").textContent());
  expect(shown).toBeGreaterThan(49);
  await expect.poll(storedMinutes).toBe(shown);
  expect(saves).toEqual([`{"minutesPerDay":${shown}}`]);
  await reset();
});

test("the number and its input meet the floor: named, 24px+, same row height open or closed, no text selection, contrast, axe (AC-5)", FLOOR, async ({ page }, info) => {
  await reset();
  await open(page);
  const rowOf = (name: string) => page.locator(".frow", { has: group(page, name) });
  const closed = (await rowOf("Minutes a day").boundingBox())!.height;
  const number = edit(page, "Minutes a day");
  expect((await number.boundingBox())!.height).toBeGreaterThanOrEqual(24);
  const buttonStyle = await computedStyle(press(page, "Increase", "Minutes a day"), ["user-select", "touch-action"]);
  expect(buttonStyle["user-select"]).toBe("none");
  expect(buttonStyle["touch-action"]).toBe("manipulation");
  await number.click();
  const input = field(page, "Minutes a day");
  await expect(input).toBeVisible();
  expect((await input.boundingBox())!.height).toBeGreaterThanOrEqual(24);
  expect(await input.getAttribute("aria-label")).toBe("Minutes a day");
  expect((await rowOf("Minutes a day").boundingBox())!.height).toBe(closed);
  expect(await contrastFailures(page)).toEqual([]);
  // The outline is 3:1 on the stepper's --sunk in this theme (WCAG 1.4.11): the colour is --brand.
  const ring = await computedStyle(input, ["outline-color", "outline-style", "outline-width"]);
  const brand = await page.evaluate(() => {
    const probe = document.createElement("i");
    probe.style.color = "var(--brand)";
    document.body.append(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  });
  expect(ring["outline-color"]).toBe(brand);
  expect(ring["outline-style"]).toBe("solid");
  await expectNoAxeViolations(page, AXE);
  await expectNoHorizontalScroll(page);
  await screenshot(page, info, "settings-typing");
});

test("a key press on + steps once: Enter and Space each add one step, and nothing repeats after (AC-3)", ONCE, async ({ page }) => {
  await reset();
  await open(page);
  const up = press(page, "Increase", "Minutes a day");
  await up.focus();
  await up.press("Enter");
  await expect(output(page, "Minutes a day")).toHaveText("46");
  await up.press("Space");
  await expect(output(page, "Minutes a day")).toHaveText("47");
  await page.waitForTimeout(1200);
  await expect(output(page, "Minutes a day")).toHaveText("47");
  await expect.poll(storedMinutes).toBe(47);
  await reset();
});

// ---- Task 4.3, part 3 of 3 (TASK-087, AC-5): Appearance → Show covers ----

const showCovers = (page: Page) => page.getByRole("switch", { name: "Show covers" });

test("Appearance holds one Show covers switch: 44px, on by default, its state in the knob and not the colour alone, 4.5:1 text, axe clean (AC-4, AC-5)", FLOOR, async ({ page }) => {
  await open(page);
  await expect(page.getByRole("heading", { level: 2, name: "Appearance" })).toBeVisible();
  const sw = showCovers(page);
  await hydrated(sw);
  await expect(sw).toHaveAttribute("aria-checked", "true");
  expect((await sw.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect((await page.locator(".frow", { has: sw }).boundingBox())!.height).toBeGreaterThanOrEqual(44);

  // The knob sits at the other end when it is off: the state is the position, not only the track's colour.
  const knob = () => page.locator('[role="switch"] b').evaluate((el) => getComputedStyle(el, "::after").left);
  expect(await knob()).toBe("17px");
  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "false");
  expect(await knob()).toBe("1px");

  expect(await contrastFailures(page)).toEqual([]);
  await expectNoAxeViolations(page, AXE);
  await expectNoHorizontalScroll(page);
});

test("the switch is keyboard-operable: Space toggles it, and focus stays on it", ONCE, async ({ page }) => {
  await open(page);
  const sw = showCovers(page);
  await hydrated(sw);
  await sw.focus();
  await page.keyboard.press("Space");
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await expect(sw).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(sw).toHaveAttribute("aria-checked", "true");
});

test("Appearance sits above Data at every width: right of pace from 1024px and on a tablet's first row, under it on the phone", FLOOR, async ({ page }) => {
  await open(page);
  const pace = (await page.getByRole("heading", { name: "Reading pace" }).boundingBox())!;
  const appearance = (await page.getByRole("heading", { name: "Appearance" }).boundingBox())!;
  const data = (await page.getByRole("heading", { name: "Data" }).boundingBox())!;
  const width = page.viewportSize()!.width;
  expect(data.y).toBeGreaterThan(appearance.y);
  if (width >= 1024) {
    expect(appearance.x).toBeGreaterThan(pace.x + 200);
    expect(Math.abs(appearance.x - data.x)).toBeLessThan(2);
  } else if (width >= 768) {
    expect(appearance.x).toBeGreaterThan(pace.x + 200);
    expect(Math.abs(appearance.y - pace.y)).toBeLessThan(2);
    expect(Math.abs(data.x - pace.x)).toBeLessThan(2);
  } else {
    expect(appearance.y).toBeGreaterThan(pace.y);
    expect(Math.abs(appearance.x - pace.x)).toBeLessThan(2);
  }
});

// Sets its own viewports and themes: runs once, in w390-light.
test("Settings with Show covers on and off at 360, 834 and 1280px, light and dark (AC-5)", ONCE, async ({ page }, info) => {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const [width, height] of [[360, 780], [834, 1112], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await open(page);
      const sw = showCovers(page);
      await hydrated(sw);
      await expectNoHorizontalScroll(page);
      if ((await sw.getAttribute("aria-checked")) === "false") await sw.click();
      await expect(sw).toHaveAttribute("aria-checked", "true");
      await screenshot(page, info, `settings-appearance-${width}-${colorScheme}`);
      await sw.click();
      await expect(sw).toHaveAttribute("aria-checked", "false");
      await screenshot(page, info, `settings-appearance-off-${width}-${colorScheme}`);
      await page.context().clearCookies({ name: "ledger_covers" });
    }
  }
});

// ---- Task 6.25, part 1 of 3 (TASK-147, MR-D7, D-178): Start on ------------------------------------
// A per-device cookie (`ledger_start`), so nothing here touches the database and nothing needs resetting:
// each test's browser context starts without it.

const startChip = (page: Page, now: "Last used" | "Comics" | "Books" | "Watch" | "Music" = "Last used") =>
  page.getByRole("button", { name: `Start on: ${now}`, exact: true });
const startChoice = (page: Page, name: "Last used" | "Comics" | "Books" | "Watch" | "Music") =>
  group(page, "Start on").getByRole("button", { name, exact: true });

/**
 * axe with the menu open. The menu lies over the rows under it and can leave a sliver of a button showing (*Download* at
 * 412px, with four media), which isn't a target while it is covered: so target-size reads the menu's own row, and the
 * floor test above reads the whole page with nothing open. Every other rule still reads the page.
 */
async function axeWithMenuOpen(page: Page) {
  await expectNoAxeViolations(page, AXE.filter((rule) => rule !== "target-size"));
  await expectNoAxeViolations(page, ["target-size"], '.frow:has([role="group"][aria-label="Start on"])');
}

async function chooseStart(page: Page, from: "Last used" | "Comics" | "Books" | "Watch" | "Music", name: "Last used" | "Comics" | "Books" | "Watch" | "Music") {
  await hydrated(startChip(page, from));
  await startChip(page, from).click();
  await startChoice(page, name).click();
  await expect(startChip(page, name)).toBeVisible();
}

test("Start on: Books makes / open /books, Last used makes it open the medium visited last (TASK-147 AC-1's clause, AC-2, AC-3)", FLOOR, async ({ page }) => {
  await open(page);
  await expect(startChip(page)).toBeVisible();
  await chooseStart(page, "Last used", "Books");
  // Visit comics, so the medium used last is not Books: Start on has to be what sends / to /books.
  await page.goto("/comics");
  await page.goto("/");
  await expect(page).toHaveURL(/\/books$/);

  await page.goto("/settings");
  await chooseStart(page, "Books", "Last used");
  await page.goto("/watch");
  await page.goto("/");
  await expect(page).toHaveURL(/\/watch$/);
  await page.goto("/comics");
  await page.goto("/");
  await expect(page).toHaveURL(/\/comics$/);
});

test("Start on: the choice is on the first paint after a reload, and nothing goes to /api/settings (TASK-147 AC-4)", ONCE, async ({ page }) => {
  const writes: string[] = [];
  page.on("request", (r) => { if (r.method() !== "GET" && r.url().includes("/api/")) writes.push(`${r.method()} ${r.url()}`); });
  await open(page);
  await chooseStart(page, "Last used", "Watch");
  await page.reload();
  // The server drew it: look before hydration has had a chance to set anything.
  await expect(startChip(page, "Watch")).toBeVisible();
  await expect(startChip(page, "Last used")).toHaveCount(0);
  expect(await page.context().cookies().then((c) => c.find((x) => x.name === "ledger_start")?.value)).toBe("watch");
  // Back to Last used removes the cookie rather than storing a word for it.
  await chooseStart(page, "Watch", "Last used");
  expect((await page.context().cookies()).some((c) => c.name === "ledger_start")).toBe(false);
  await page.reload();
  await expect(startChip(page, "Last used")).toBeVisible();
  expect(writes).toEqual([]);
});

test("Start on lists Last used and one choice per built medium, the stored one aria-current (TASK-147 AC-4)", ONCE, async ({ page }) => {
  await open(page);
  await chooseStart(page, "Last used", "Books");
  await startChip(page, "Books").click();
  const list = group(page, "Start on");
  await expect(list.getByRole("button")).toHaveText(["Last used", "Comics", "Books", "Watch", "Music"]);
  await expect(startChoice(page, "Books")).toHaveAttribute("aria-current", "true");
  for (const other of ["Last used", "Comics", "Watch", "Music"] as const) await expect(startChoice(page, other)).not.toHaveAttribute("aria-current", "true");
});

test("Start on meets the floor: a named chip and real buttons at 44px on the phone, 4.5:1 text, axe clean, no sideways scroll (TASK-147 AC-5)", FLOOR, async ({ page }) => {
  await open(page);
  const chip = startChip(page);
  await hydrated(chip);
  const phone = page.viewportSize()!.width < 768;
  const box = (await chip.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(phone ? 44 : 24);
  expect(await chip.evaluate((el) => el.tagName)).toBe("BUTTON");
  await expect(page.getByText("Start on", { exact: true })).toBeVisible();
  await chip.click();
  for (const name of ["Last used", "Comics", "Books", "Watch", "Music"] as const) {
    const b = (await startChoice(page, name).boundingBox())!;
    expect(b.height).toBeGreaterThanOrEqual(phone ? 44 : 36);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
  expect(await contrastFailures(page)).toEqual([]);
  await axeWithMenuOpen(page);
  await expectNoHorizontalScroll(page);
});

// `locator.click()` scrolls a clipped container to reach its target; a finger or a mouse cannot. So this hits each
// choice where a pointer would land (the group clips what overflows it: `.group{overflow:hidden}`), and clicks
// Books at its centre with the mouse.
test("Start on's open menu is not clipped by its group: every choice is what a pointer hits at its centre, and a real click on Books chooses it (TASK-147 AC-5)", FLOOR, async ({ page }) => {
  await open(page);
  await hydrated(startChip(page));
  await startChip(page).click();
  for (const name of ["Last used", "Comics", "Books", "Watch", "Music"] as const) {
    const hit = await startChoice(page, name).evaluate((el) => {
      // Scroll the page as a person would (never the group, which is what is under test), then see what is there.
      const mid = () => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
      if (mid()[1] > innerHeight - 8 || mid()[1] < 8) window.scrollBy(0, mid()[1] - innerHeight / 2);
      const [x, y] = mid();
      const top = document.elementFromPoint(x, y);
      return top === el || el.contains(top) ? "" : `${top?.tagName}.${top?.className} ${top?.textContent?.slice(0, 30)}`;
    });
    expect(hit, `${name} is under the pointer at its centre`).toBe("");
  }
  const box = (await startChoice(page, "Books").boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(startChip(page, "Books")).toBeVisible();
  expect((await page.context().cookies()).find((c) => c.name === "ledger_start")?.value).toBe("books");
});

test("Start on is keyboard-operable: ArrowDown opens it on the current choice, the arrows move, Enter chooses, Esc closes and focus returns to the chip (TASK-147 AC-5)", ONCE, async ({ page }) => {
  await open(page);
  const chip = startChip(page);
  await hydrated(chip);
  await chip.focus();
  await page.keyboard.press("ArrowDown");
  await expect(startChoice(page, "Last used")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(startChoice(page, "Comics")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(group(page, "Start on")).toHaveCount(0);
  await expect(chip).toBeFocused();

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("End");
  await expect(startChoice(page, "Music")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(startChip(page, "Music")).toBeFocused();
  await expect(group(page, "Start on")).toHaveCount(0);
});

// Sets its own viewports and themes: runs once, in w390-light.
test("Start on, open, at every ui.viewports width, light and dark (TASK-147 AC-5)", ONCE, async ({ page }, info) => {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await open(page);
      await hydrated(startChip(page));
      await startChip(page).click();
      await expect(group(page, "Start on")).toBeVisible();
      await expectNoHorizontalScroll(page);
      await axeWithMenuOpen(page);
      await screenshot(page, info, `settings-starton-${width}-${colorScheme}`);
      await page.keyboard.press("Escape");
    }
  }
});

// ---- Task 5.15, part 3 of 4 (TASK-110, D-105): how often the parked review comes due -----------

const cadence = (page: Page) => group(page, "Review parked items");
const choice = (page: Page, name: "Monthly" | "Quarterly" | "Never") => cadence(page).getByRole("button", { name, exact: true });

async function storedCadence() {
  const sql = testSql();
  try {
    const [row] = await sql`SELECT parked_review FROM reading_settings WHERE user_id = ${E2E_USER}`;
    return (row?.parked_review ?? null) as string | null;
  } finally {
    await sql.end();
  }
}

test("Review parked items: Quarterly by default; Monthly saves, raises the Undo toast and survives a reload; a later choice's Undo puts the cadence before back (TASK-110 AC-4)", ONCE, async ({ page }) => {
  await reset();
  await open(page);
  await expect(page.getByRole("heading", { level: 2, name: "Parked" })).toBeVisible();
  await hydrated(choice(page, "Monthly"));
  await expect(choice(page, "Quarterly")).toHaveAttribute("aria-pressed", "true");
  await expect(choice(page, "Monthly")).toHaveAttribute("aria-pressed", "false");
  await expect(choice(page, "Never")).toHaveAttribute("aria-pressed", "false");

  await choice(page, "Monthly").click();
  await expect(choice(page, "Monthly")).toHaveAttribute("aria-pressed", "true");
  const toast = page.locator(".toast");
  await expect(toast).toContainText("Review parked items: Monthly");
  await expect.poll(storedCadence).toBe("monthly");

  await page.reload();
  await hydrated(choice(page, "Monthly"));
  await expect(choice(page, "Monthly")).toHaveAttribute("aria-pressed", "true");
  await expect(choice(page, "Quarterly")).toHaveAttribute("aria-pressed", "false");

  // A choice made after the reload is undone by its own toast: the cadence before comes back.
  await choice(page, "Never").click();
  await expect.poll(storedCadence).toBe("never");
  await toastSettled(page);
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect.poll(storedCadence).toBe("monthly");
  await expect(choice(page, "Monthly")).toHaveAttribute("aria-pressed", "true");
  await reset();
});

test("Review parked items is keyboard-operable: Tab reaches each choice, Enter and Space choose it (TASK-110 AC-5)", ONCE, async ({ page }) => {
  await reset();
  await open(page);
  await hydrated(choice(page, "Monthly"));
  await choice(page, "Quarterly").focus();
  await page.keyboard.press("Shift+Tab");
  await expect(choice(page, "Monthly")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(choice(page, "Monthly")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(storedCadence).toBe("monthly");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(choice(page, "Never")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(choice(page, "Never")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(storedCadence).toBe("never");
  await reset();
});

test("Review parked items meets the floor: a named group of three real buttons, each 24px+ on a 44px row, 4.5:1 text, axe clean, no sideways scroll (TASK-110 AC-5)", FLOOR, async ({ page }) => {
  await open(page);
  await expect(cadence(page).getByRole("button")).toHaveCount(3);
  for (const name of ["Monthly", "Quarterly", "Never"] as const) {
    const box = (await choice(page, name).boundingBox())!;
    expect(box.height, `${name} height`).toBeGreaterThanOrEqual(24);
    expect(box.width, `${name} width`).toBeGreaterThanOrEqual(24);
    expect(await choice(page, name).evaluate((el) => el.tagName)).toBe("BUTTON");
  }
  const row = page.locator(".frow", { has: cadence(page) });
  expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  // Side by side where the row is wide, stacked where it is narrow: either way the control never spills out of its row.
  const rowBox = (await row.boundingBox())!;
  const segBox = (await cadence(page).boundingBox())!;
  expect(segBox.x + segBox.width).toBeLessThanOrEqual(rowBox.x + rowBox.width + 1);
  expect(await contrastFailures(page)).toEqual([]);
  await expectNoAxeViolations(page, AXE);
  await expectNoHorizontalScroll(page);
});

// Sets its own viewports and themes: runs once, in w390-light.
test("Settings with Review parked items at 360 and 1280px, light and dark (TASK-110 AC-5)", ONCE, async ({ page }, info) => {
  await reset();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const [width, height] of [[360, 780], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await open(page);
      await hydrated(choice(page, "Quarterly"));
      await expectNoHorizontalScroll(page);
      await cadence(page).scrollIntoViewIfNeeded();
      await screenshot(page, info, `settings-parked-${width}-${colorScheme}`);
    }
  }
});

// ---- Task 2.0c (TASK-153, F-21): a pace change reaches the plan without a reload ------------------------
// Capacity is derived from the pace on every render (`plan_capacity`, hard rule 2); what went stale was the
// client's router cache. A save that lands drops it (`router.refresh()`), so Plan reached by Back or by the
// nav, and the books dashboard, draw the new figure. One book is planned in this year's own lane so Plan's
// total line carries the year's capacity; it is made under an *e2e-pace-* id and removed after each test.
// A `window` mark a reload would clear proves no page load happened.

const DAY = today();
const YEAR = Number(DAY.slice(0, 4));
const QUARTER = Math.floor((Number(DAY.slice(5, 7)) - 1) / 3) + 1;
const PACE_BOOK = "e2e-pace-lane";

async function planOneBook() {
  const sql = testSql();
  try {
    await sql`DELETE FROM books WHERE id LIKE 'e2e-pace-%'`;
    await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${PACE_BOOK}, 'Pace Lane', 100000, 'stated')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${PACE_BOOK}, 'to_read')`;
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${PACE_BOOK}, ${String(YEAR)}, NULL)`;
  } finally {
    await sql.end();
  }
}

async function dropPaceBooks() {
  const sql = testSql();
  try {
    await sql`DELETE FROM books WHERE id LIKE 'e2e-pace-%'`;
  } finally {
    await sql.end();
  }
}

/** The year's and this quarter's capacity at the stored pace, as the view derives them. */
async function capacity() {
  const sql = testSql();
  try {
    const rows = await sql<{ period: string; capacity: number }[]>`
      SELECT period, capacity FROM plan_capacity
      WHERE user_id = ${E2E_USER} AND period IN (${String(YEAR)}, ${`${YEAR}-Q${QUARTER}`})`;
    const of = (period: string) => Number(rows.find((r) => r.period === period)!.capacity);
    return { year: of(String(YEAR)), quarter: of(`${YEAR}-Q${QUARTER}`) };
  } finally {
    await sql.end();
  }
}

const planTotal = (page: Page) => page.locator(".plan-total");
const navTo = (page: Page, href: string) => page.locator(`a[href="${href}"]:visible`).first().click();
/** A mark on `window` that only a full page load clears. */
const markPage = (page: Page) => page.evaluate(() => { (window as { __kept?: boolean }).__kept = true; });
const pageKept = (page: Page) => page.evaluate(() => (window as { __kept?: boolean }).__kept === true);
/** The refresh a landed save starts: the Settings route fetched again as an RSC payload, not a page load. */
const settingsRefresh = (page: Page) => page.waitForResponse((r) =>
  new URL(r.url()).pathname === "/settings" && r.request().headers()["rsc"] === "1");

/** Plan, then Settings by the nav (a client navigation, so Plan is in the router cache). */
async function planThenSettings(page: Page) {
  await page.goto("/books/plan");
  await expect(planTotal(page)).toContainText(`of ${kWords((await capacity()).year)}`);
  await markPage(page);
  await navTo(page, "/settings");
  await page.waitForURL("**/settings");
  await hydrated(press(page, "Increase", "Minutes a day"));
}

/** Types a value into *Minutes a day* and commits it with Enter. */
async function typeMinutes(page: Page, value: string) {
  await edit(page, "Minutes a day").click();
  await field(page, "Minutes a day").fill(value);
  await field(page, "Minutes a day").press("Enter");
}

test.describe("a pace change reaches the plan without a reload (TASK-153)", () => {
  test.beforeEach(async () => { await reset(); await planOneBook(); });
  test.afterEach(async () => { await dropPaceBooks(); await reset(); });

  test("a pace change reaches Plan by Back and by the nav, and the dashboard, without a reload (TASK-153 AC-1)", ONCE, async ({ page }) => {
    const before = await capacity();
    await planThenSettings(page);
    await expect(output(page, "Minutes a day")).toHaveText("45");

    const saved = page.waitForResponse((r) => r.url().endsWith("/api/settings") && r.request().method() === "PATCH");
    await typeMinutes(page, "90");
    expect((await saved).status()).toBe(200);
    expect(await storedMinutes()).toBe(90);
    const after = await capacity();
    expect(kWords(after.year)).not.toBe(kWords(before.year)); // the two figures differ on screen

    // Back: the browser's own history, served from the router's back/forward cache unless it was dropped.
    await page.goBack();
    await page.waitForURL("**/books/plan");
    await expect(planTotal(page)).toContainText(`of ${kWords(after.year)}`);
    expect(await pageKept(page)).toBe(true);

    // Again from the nav.
    await navTo(page, "/settings");
    await page.waitForURL("**/settings");
    await navTo(page, "/books/plan");
    await page.waitForURL("**/books/plan");
    await expect(planTotal(page)).toContainText(`of ${kWords(after.year)}`);

    // The books dashboard's budget line agrees: this quarter's capacity at 90 minutes.
    await navTo(page, "/books");
    await page.waitForURL(/\/books$/);
    await expect(page.locator(".qfigs > :last-child")).toHaveText(`${kWords(after.quarter)} this quarter`);
    expect(await pageKept(page)).toBe(true);
  });

  test("a pace save that fails leaves Plan's capacity as it was (TASK-153 AC-1)", ONCE, async ({ page }) => {
    const before = await capacity();
    await planThenSettings(page);
    await page.route("**/api/settings", (route) => route.fulfill({ status: 500, contentType: "application/json", body: "{}" }));
    await typeMinutes(page, "90");
    await expect(page.locator(".toast")).toContainText("Couldn't save your reading pace");
    await expect(output(page, "Minutes a day")).toHaveText("45");
    await page.unroute("**/api/settings");

    await page.goBack();
    await page.waitForURL("**/books/plan");
    await expect(planTotal(page)).toContainText(`of ${kWords(before.year)}`);
    await navTo(page, "/books");
    await page.waitForURL(/\/books$/);
    await expect(page.locator(".qfigs > :last-child")).toHaveText(`${kWords(before.quarter)} this quarter`);
    expect(await storedMinutes()).toBeNull();
    expect(await pageKept(page)).toBe(true);
  });

  test("a press still waiting when Settings is left by Back reaches Plan (TASK-153 AC-3)", ONCE, async ({ page }) => {
    const before = await capacity();
    await planThenSettings(page);
    // 45 → 51: six presses well inside the 500 ms wait, then Back at once, before it runs out (the keepalive
    // send). Nothing is asserted between the presses and Back: a check there could outlast the wait.
    const up = press(page, "Increase", "Minutes a day");
    for (let n = 0; n < 6; n++) await up.click();
    await page.goBack();
    await page.waitForURL("**/books/plan");
    await expect.poll(storedMinutes).toBe(51);
    const after = await capacity();
    expect(kWords(after.year)).not.toBe(kWords(before.year));
    await expect(planTotal(page)).toContainText(`of ${kWords(after.year)}`);
    expect(await pageKept(page)).toBe(true);
  });

  // Sets its own viewports: runs once, in w390-light.
  test("the refresh after a save moves nothing on Settings, at 360 and 1280px (TASK-153 AC-4)", ONCE, async ({ page }, info) => {
    const boxes = () => page.evaluate(() => [...document.querySelectorAll(".frow, .pace-card, .stepper")]
      .map((el) => { const r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); }));
    for (const [width, height] of [[360, 780], [1280, 800]]) {
      await reset();
      await page.setViewportSize({ width, height });
      await open(page);
      // Words per page: the card's sentence does not name it, so only the refresh could move anything.
      const refreshed = settingsRefresh(page);
      await press(page, "Increase", "Words per page").click();
      await expect(output(page, "Words per page")).toHaveText("280");
      const drawn = await boxes();
      const scrolled = await page.evaluate(() => window.scrollY);
      await refreshed;
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      expect(await boxes()).toEqual(drawn);
      expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
      await expect(output(page, "Words per page")).toHaveText("280");
      await expectNoHorizontalScroll(page);
      await screenshot(page, info, `settings-pace-saved-${width}`);
    }
  });
});

// ---- Task 5.34, part 3 of 4 (TASK-211, D-210): Open the next quarter, N weeks before ----------------------------
// The row under *Plan*: a stepper 0–12, 2 until you choose. A change saves once, raises the Undo toast, and survives a
// reload; its Undo puts back the weeks before. The picker draws what it is set to: with 0 the next quarter opens on
// its first day, so it is closed until then and reads *Opens 1 Jan* (or the first of its month).

const WEEKS = "Weeks before the next quarter";
const PICK_BOOK = { id: "e2e-st-plan", title: "E2E Settings Plan Book" };

async function storedWeeks() {
  const sql = testSql();
  try {
    const [row] = await sql`SELECT plan_opens_weeks FROM reading_settings WHERE user_id = ${E2E_USER}`;
    return (row?.plan_opens_weeks ?? null) as number | null;
  } finally {
    await sql.end();
  }
}

const opensRow = (page: Page) => page.locator(".frow", { has: group(page, WEEKS) });

test.describe("Open the next quarter (TASK-211)", () => {
  test.beforeEach(async () => { await reset(); });
  test.afterEach(async () => {
    await reset();
    const sql = testSql();
    try { await sql`DELETE FROM books WHERE id = ${PICK_BOOK.id}`; } finally { await sql.end(); }
  });

  test("reads 2 weeks; set to 0 it saves once, survives a reload, and the toast's Undo puts back 2 (AC-4)", ONCE, async ({ page }) => {
    await open(page);
    await expect(page.getByRole("heading", { level: 2, name: "Plan" })).toBeVisible();
    await hydrated(press(page, "Decrease", WEEKS));
    await expect(opensRow(page).locator(".k")).toHaveText("Open the next quarter");
    await expect(opensRow(page)).toContainText("2 weeks before it starts");
    await expect(output(page, WEEKS)).toHaveText("2");

    const saves: string[] = [];
    page.on("request", (r) => { if (r.method() === "PATCH" && r.url().endsWith("/api/settings")) saves.push(r.postData() ?? ""); });
    await press(page, "Decrease", WEEKS).click();
    await press(page, "Decrease", WEEKS).click();
    await expect(output(page, WEEKS)).toHaveText("0");
    await expect(opensRow(page)).toContainText("On its first day");
    await expect(page.getByText("The lowest is 0")).toBeVisible();
    await expect.poll(storedWeeks).toBe(0);
    expect(saves).toEqual(['{"planOpensWeeks":0}']);
    const toast = page.locator(".toast");
    await expect(toast).toContainText("Open the next quarter on its first day");

    await page.reload();
    await hydrated(press(page, "Decrease", WEEKS));
    await expect(output(page, WEEKS)).toHaveText("0");

    // A change after the reload is undone by its own toast: the weeks before come back.
    await press(page, "Increase", WEEKS).click();
    await expect.poll(storedWeeks).toBe(1);
    await toastSettled(page);
    await toast.getByRole("button", { name: "Undo" }).click();
    await expect.poll(storedWeeks).toBe(0);
    await expect(output(page, WEEKS)).toHaveText("0");

    // And from the default: 2 → 0 → Undo → 2.
    await reset();
    await page.reload();
    await hydrated(press(page, "Decrease", WEEKS));
    await press(page, "Decrease", WEEKS).click();
    await press(page, "Decrease", WEEKS).click();
    await expect.poll(storedWeeks).toBe(0);
    await toastSettled(page);
    await toast.getByRole("button", { name: "Undo" }).click();
    await expect.poll(storedWeeks).toBe(2);
    await expect(output(page, WEEKS)).toHaveText("2");
  });

  test("with 0, the picker's next quarter is disabled and reads the first of its month (AC-4)", ONCE, async ({ page }) => {
    const sql = testSql();
    try {
      await sql`INSERT INTO reading_settings (user_id, plan_opens_weeks) VALUES (${E2E_USER}, 0)`;
      await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${PICK_BOOK.id}, ${PICK_BOOK.title}, 100000, 'stated')`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${PICK_BOOK.id}, 'to_read')`;
    } finally {
      await sql.end();
    }
    // The quarter after the one you're in: with 0 weeks it opens on its own first day, so today it is closed.
    const i = YEAR * 4 + QUARTER;
    const next = { year: Math.floor(i / 4), q: (i % 4) + 1 };
    const opens = closedUntil(`${next.year}-Q${next.q}`, DAY, 0);
    expect(opens).toBe(`${next.year}-${String((next.q - 1) * 3 + 1).padStart(2, "0")}-01`);

    await page.goto(`/books/list?q=${encodeURIComponent(PICK_BOOK.title)}`);
    const more = page.getByRole("button", { name: `More for ${PICK_BOOK.title}` });
    await hydrated(more);
    await more.click();
    await page.getByRole("menuitem", { name: "Plan for…" }).click();
    const sheet = page.getByRole("dialog", { name: PICK_BOOK.title });
    await expect(sheet.locator(".pp-sum").first()).toBeVisible();
    await sheet.getByRole("button", { name: new RegExp(`^${next.year}`) }).click();
    const chip = sheet.getByRole("group", { name: `Quarter of ${next.year}` }).getByRole("button", { name: new RegExp(`^Q${next.q}`) });
    await expect(chip).toHaveAttribute("aria-disabled", "true");
    await expect(chip.locator(".pp-sum")).toHaveText(`Opens ${opensLabel(opens!)}`);
    await expect(chip.locator(".pp-sum")).toHaveText(/^Opens 1 (Jan|Apr|Jul|Oct)$/);
  });

  test("meets the floor: a named stepper of real buttons on a 44px row, 4.5:1 text, axe clean, no sideways scroll (AC-6)", FLOOR, async ({ page }) => {
    await open(page);
    await expect(group(page, WEEKS).getByRole("button")).toHaveCount(3);
    for (const b of await group(page, WEEKS).getByRole("button").all()) {
      const box = (await b.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(24);
      expect(box.width).toBeGreaterThanOrEqual(24);
    }
    expect((await opensRow(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // Nothing in the row resolves to --danger at the default (at the bound, with its reason showing, is the next test).
    const danger = await tokenColour(page, "--danger");
    const painted = () => opensRow(page).evaluate((row) => [row, ...row.querySelectorAll("*")].flatMap((el) => {
      const s = getComputedStyle(el);
      return [s.color, s.backgroundColor, s.borderTopColor, s.outlineColor];
    }));
    expect(await painted()).not.toContain(danger);
    expect(await contrastFailures(page)).toEqual([]);
    await expectNoAxeViolations(page, AXE);
    await expectNoHorizontalScroll(page);
  });

  test("at its bound the row says why, and still nothing is red (AC-6)", ONCE, async ({ page }) => {
    const sql = testSql();
    try { await sql`INSERT INTO reading_settings (user_id, plan_opens_weeks) VALUES (${E2E_USER}, 0)`; } finally { await sql.end(); }
    await open(page);
    await expect(press(page, "Decrease", WEEKS)).toHaveAttribute("aria-disabled", "true");
    await expect(press(page, "Decrease", WEEKS)).toHaveAccessibleDescription("The lowest is 0");
    const danger = await tokenColour(page, "--danger");
    const painted = await opensRow(page).evaluate((row) => [row, ...row.querySelectorAll("*")].flatMap((el) => {
      const s = getComputedStyle(el);
      return [s.color, s.backgroundColor, s.borderTopColor, s.outlineColor];
    }));
    expect(painted).not.toContain(danger);
    expect(await contrastFailures(page)).toEqual([]);
  });

  // Sets its own viewports and themes: runs once, in w390-light.
  test("Settings with Open the next quarter at every width, light and dark (AC-6)", ONCE, async ({ page }, info) => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]]) {
        await page.setViewportSize({ width, height });
        await open(page);
        await hydrated(press(page, "Decrease", WEEKS));
        await expectNoHorizontalScroll(page);
        await opensRow(page).scrollIntoViewIfNeeded();
        await screenshot(page, info, `settings-plan-opens-${width}-${colorScheme}`);
      }
    }
  });
});

// ---- Task 5.38, 2 of 2 (TASK-223, D-220): Suggest authors read in the past N years ----------------------------------
// The row under *Open the next quarter*: a stepper 1–20, 3 until you choose. A change saves once and survives a reload,
// and the planning sheet's *From authors you've read* follows it: an author last read four years ago is out at 3 and in
// at 5. The stepper clamps, so a typed 25 commits 20 and a typed 0 at 1 changes nothing: its bound reason is the
// field's error, and no value outside 1–20 is ever sent (what the route refuses is test/settings.test.tsx).

const YEARS = "Years back for authors you've read";
const YEAR_AUTHOR = { author: "e2e-st-yr-author", read: "e2e-st-yr-read", book: "e2e-st-yr-book" };

async function storedYears() {
  const sql = testSql();
  try {
    const [row] = await sql`SELECT suggest_author_years FROM reading_settings WHERE user_id = ${E2E_USER}`;
    return (row?.suggest_author_years ?? null) as number | null;
  } finally {
    await sql.end();
  }
}

const yearsRow = (page: Page) => page.locator(".frow", { has: group(page, YEARS) });

/** The quarter you're in, the one quarter open on every day (task 5.34, D-210): the sheet's quarter here. */
const THIS_QUARTER = `${easternYear()}-Q${Math.floor((Number(today().slice(5, 7)) - 1) / 3) + 1}`;

/**
 * Opens the planning sheet on the quarter you're in and says whether *From authors you've read* holds the fixture's
 * book: the group as the browser draws it, which only draws that book once Settings' years reach back to its read.
 */
async function sheetHoldsFixtureBook(page: Page) {
  // The group and its heading are *By reason*'s (task 5.38c, TASK-226): the sheet is set to open on it.
  const sql = testSql();
  try {
    await sql`INSERT INTO reading_settings (user_id, plan_view) VALUES (${E2E_USER}, 'by_reason')
              ON CONFLICT (user_id) DO UPDATE SET plan_view = 'by_reason'`;
  } finally { await sql.end(); }
  await page.goto(`/books/plan?year=${easternYear()}`);
  const opener = page.locator(`button[data-plan-target="${THIS_QUARTER}"]`).first();
  await hydrated(opener);
  await opener.click();
  const sheet = page.locator('.sheet[role="dialog"], aside.plan-side');
  // Loaded: with nothing else to suggest (at 3 years here) the sheet draws its empty state, not rows.
  await expect(sheet).toBeVisible();
  await expect(sheet.locator(".ps-loading")).toHaveCount(0);
  await expect(sheet.locator("li.ps-row, .ps-empty").first()).toBeVisible();
  const held = await sheet.locator(`section.ps-group[data-reason="from_read_author"] li.ps-row[data-book="${YEAR_AUTHOR.book}"]`).count();
  if (held > 0) {
    await expect(sheet.getByRole("heading", { level: 3, name: "From authors you’ve read" })).toBeVisible();
    await expect(sheet.locator(`li.ps-row[data-book="${YEAR_AUTHOR.book}"] .ps-why`))
      .toHaveText(`You've read 1 by E2E Four Years Author · last in ${Number(today().slice(0, 4)) - 4}`);
  }
  return held > 0;
}

/** The sheet's suggestions for the quarter you're in: the books *From authors you've read* lists. */
async function readAuthorIds(page: Page) {
  const quarter = THIS_QUARTER;
  const res = await page.request.get(`/api/plan/suggestions?target=${quarter}`);
  const all = (await res.json()).suggestions as { id: string; reason: string }[];
  return all.filter((s) => s.reason === "from_read_author").map((s) => s.id);
}

test.describe("Suggest authors read in the past (TASK-223)", () => {
  test.beforeEach(async () => { await reset(); });
  test.afterEach(async () => {
    await reset();
    const sql = testSql();
    try {
      await sql`DELETE FROM books WHERE id IN (${YEAR_AUTHOR.read}, ${YEAR_AUTHOR.book})`;
      await sql`DELETE FROM authors WHERE id = ${YEAR_AUTHOR.author}`;
    } finally { await sql.end(); }
  });

  test("reads 3 years; typing 5 saves one value, survives a reload, and an author read four years ago joins the sheet's group (AC-3)", ONCE, async ({ page }) => {
    const sql = testSql();
    try {
      // An unfollowed author with one book read four years ago and one To read: past 3 years, within 5.
      await sql`INSERT INTO authors (id, name) VALUES (${YEAR_AUTHOR.author}, 'E2E Four Years Author')`;
      await sql`INSERT INTO books (id, title, author_id) VALUES
        (${YEAR_AUTHOR.read}, 'E2E Four Years Read', ${YEAR_AUTHOR.author}), (${YEAR_AUTHOR.book}, 'E2E Four Years Book', ${YEAR_AUTHOR.author})`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES
        (${E2E_USER}, ${YEAR_AUTHOR.read}, 'read'), (${E2E_USER}, ${YEAR_AUTHOR.book}, 'to_read')`;
      await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision)
        VALUES (${E2E_USER}, ${YEAR_AUTHOR.read}, (${today()}::date - interval '4 years')::date, 'exact')`;
    } finally { await sql.end(); }

    await open(page);
    await expect(page.getByRole("heading", { level: 2, name: "Plan" })).toBeVisible();
    await hydrated(press(page, "Decrease", YEARS));
    await expect(yearsRow(page).locator(".k")).toHaveText("Suggest authors read in the past");
    await expect(yearsRow(page)).toContainText("3 years");
    await expect(output(page, YEARS)).toHaveText("3");
    // Read four years ago, past the 3-year window: not listed.
    expect(await readAuthorIds(page)).not.toContain(YEAR_AUTHOR.book);
    expect(await sheetHoldsFixtureBook(page), "at 3 years the sheet's group lacks the author read four years ago").toBe(false);
    await open(page);
    await hydrated(press(page, "Decrease", YEARS));

    const saves: string[] = [];
    page.on("request", (r) => { if (r.method() === "PATCH" && r.url().endsWith("/api/settings")) saves.push(r.postData() ?? ""); });
    await edit(page, YEARS).click();
    await field(page, YEARS).fill("5");
    await field(page, YEARS).press("Enter");
    await expect(output(page, YEARS)).toHaveText("5");
    await expect(yearsRow(page)).toContainText("5 years");
    await expect.poll(storedYears).toBe(5);
    expect(saves).toEqual(['{"suggestAuthorYears":5}']);
    await expect(page.locator(".toast")).toContainText("Suggest authors read in the past 5 years");

    await page.reload();
    await hydrated(press(page, "Decrease", YEARS));
    await expect(output(page, YEARS)).toHaveText("5");
    // At 5 the same book is in the group, in the data and in the sheet the browser draws, with its reason line.
    expect(await readAuthorIds(page)).toContain(YEAR_AUTHOR.book);
    expect(await sheetHoldsFixtureBook(page), "at 5 years the sheet's group holds the author read four years ago").toBe(true);
  });

  test("a value outside 1–20 shows the field's reason and saves nothing out of range (AC-3)", ONCE, async ({ page }) => {
    const saves: string[] = [];
    page.on("request", (r) => { if (r.method() === "PATCH" && r.url().endsWith("/api/settings")) saves.push(r.postData() ?? ""); });
    await open(page);
    await hydrated(press(page, "Decrease", YEARS));

    // 25 commits the highest, 20, and says so.
    await edit(page, YEARS).click();
    await field(page, YEARS).fill("25");
    await field(page, YEARS).press("Enter");
    await expect(output(page, YEARS)).toHaveText("20");
    await expect(page.getByText("The highest is 20")).toBeVisible();
    await expect.poll(storedYears).toBe(20);

    // 0 settles on the lowest, 1, with its reason, and 0 is never sent.
    await edit(page, YEARS).click();
    await field(page, YEARS).fill("0");
    await field(page, YEARS).press("Enter");
    await expect(output(page, YEARS)).toHaveText("1");
    await expect(page.getByText("The lowest is 1")).toBeVisible();
    await expect.poll(storedYears).toBe(1);

    // Typed again at the bound, 0 changes nothing and sends nothing.
    await edit(page, YEARS).click();
    await field(page, YEARS).fill("0");
    await field(page, YEARS).press("Enter");
    await expect(output(page, YEARS)).toHaveText("1");
    await page.waitForTimeout(700);
    expect(saves).toEqual(['{"suggestAuthorYears":20}', '{"suggestAuthorYears":1}']);
    for (const body of saves) {
      const n = JSON.parse(body).suggestAuthorYears as number;
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(20);
    }
  });

  test("meets the floor: a visible label, a named stepper of real buttons on a 44px row, 4.5:1 text, axe clean, no sideways scroll (AC-6)", FLOOR, async ({ page }) => {
    await open(page);
    await expect(yearsRow(page).locator(".k")).toBeVisible();
    await expect(group(page, YEARS).getByRole("button")).toHaveCount(3);
    for (const b of await group(page, YEARS).getByRole("button").all()) {
      const box = (await b.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(24);
      expect(box.width).toBeGreaterThanOrEqual(24);
    }
    expect((await yearsRow(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // Nothing in the row resolves to --danger at the default (at the bound is the next test).
    const danger = await tokenColour(page, "--danger");
    const painted = () => yearsRow(page).evaluate((row) => [row, ...row.querySelectorAll("*")].flatMap((el) => {
      const s = getComputedStyle(el);
      return [s.color, s.backgroundColor, s.borderTopColor, s.outlineColor];
    }));
    expect(await painted()).not.toContain(danger);
    expect(await contrastFailures(page)).toEqual([]);
    await expectNoAxeViolations(page, AXE);
    await expectNoHorizontalScroll(page);
  });

  test("at 1 the row says why, and still nothing is red (AC-6)", ONCE, async ({ page }) => {
    const sql = testSql();
    try { await sql`INSERT INTO reading_settings (user_id, suggest_author_years) VALUES (${E2E_USER}, 1)`; } finally { await sql.end(); }
    await open(page);
    await expect(yearsRow(page)).toContainText("1 year");
    await expect(press(page, "Decrease", YEARS)).toHaveAttribute("aria-disabled", "true");
    await expect(press(page, "Decrease", YEARS)).toHaveAccessibleDescription("The lowest is 1");
    const danger = await tokenColour(page, "--danger");
    const painted = await yearsRow(page).evaluate((row) => [row, ...row.querySelectorAll("*")].flatMap((el) => {
      const s = getComputedStyle(el);
      return [s.color, s.backgroundColor, s.borderTopColor, s.outlineColor];
    }));
    expect(painted).not.toContain(danger);
    expect(await contrastFailures(page)).toEqual([]);
  });

  // Sets its own viewports and themes: runs once, in w390-light.
  test("Settings with Suggest authors read in the past at every width, light and dark (AC-6)", ONCE, async ({ page }, info) => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]]) {
        await page.setViewportSize({ width, height });
        await open(page);
        await hydrated(press(page, "Decrease", YEARS));
        await expectNoHorizontalScroll(page);
        expect(await contrastFailures(page), `${width}px ${colorScheme}`).toEqual([]);
        await yearsRow(page).scrollIntoViewIfNeeded();
        await screenshot(page, info, `settings-suggest-years-${width}-${colorScheme}`);
      }
    }
  });
});

// ---- Task 6.100: the Settings screen's small faults ------------------------------------------------------------

/** `ui.viewports` in .claude/kit.json. */
const VIEWPORTS = [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]] as const;

/** Each row with a stepper or a button: how far its control ends from the row's edge, and how far its words end short of it. */
const rowControls = (page: Page) => page.locator(".settings .frow").evaluateAll((rows) => rows.flatMap((row) => {
  const control = row.querySelector(".stepper, .btn");
  if (!control) return [];
  const box = control.getBoundingClientRect();
  const label = row.firstElementChild!;
  // The words, not their boxes: a Range on each text node.
  const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
  let words = 0;
  while (walker.nextNode()) {
    if (!walker.currentNode.textContent?.trim()) continue;
    const range = document.createRange();
    range.selectNodeContents(walker.currentNode);
    words = Math.max(words, ...[...range.getClientRects()].map((r) => r.right));
  }
  const edge = row.getBoundingClientRect().right - parseFloat(getComputedStyle(row).paddingRight);
  return [{ name: label.textContent ?? "", short: edge - box.right, gap: box.left - words }];
}));

test("6.100: each Settings row's control is at its right edge, clear of its label", ONCE, async ({ page }) => {
  test.setTimeout(180_000);
  try {
    for (const years of [3, 20]) {
      await reset();
      const sql = testSql();
      try { await sql`INSERT INTO reading_settings (user_id, suggest_author_years) VALUES (${E2E_USER}, ${years})`; } finally { await sql.end(); }
      for (const [width, height] of VIEWPORTS) {
        await page.setViewportSize({ width, height });
        await open(page);
        if (years === 20) await expect(yearsRow(page)).toContainText("The highest is 20");
        const rows = await rowControls(page);
        expect(rows.length, `${width}px rows`).toBeGreaterThanOrEqual(6);
        expect(rows.some((r) => r.name.includes("Export everything")), "the Download row is one").toBe(true);
        for (const r of rows) {
          expect(Math.abs(r.short), `${r.name}: control at the edge, ${width}px, ${years} years`).toBeLessThanOrEqual(1);
          expect(r.gap, `${r.name}: words clear of the control, ${width}px, ${years} years`).toBeGreaterThanOrEqual(11.5);
        }
        await expectNoHorizontalScroll(page);
      }
    }
  } finally {
    await reset();
  }
});

test.describe("6.100: Suggest authors read in the past under the Undo notice", () => {
  test.beforeEach(async () => { await reset(); });
  test.afterEach(async () => { await reset(); });

  test("6.100: + twice counts twice under the notice, and Undo puts the number back", ONCE, async ({ page }) => {
    test.setTimeout(180_000);
    const plus = press(page, "Increase", YEARS);
    const toast = page.locator(".toast");
    /** Whether a pointer at the middle of + would hit +. */
    const hit = () => plus.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    });
    /** Presses where + is, with no scrolling of the test's own: `locator.click()` would scroll by itself. */
    const pressPlus = async () => {
      const box = (await plus.boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    };
    for (const [width, height] of VIEWPORTS) {
      await reset();
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
      await open(page);
      await hydrated(plus);
      if (width === 390 || width === 1280) {
        for (const colorScheme of ["light", "dark"] as const) {
          await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
          await expectNoAxeViolations(page, AXE);
          expect(await contrastFailures(page), `${width}px ${colorScheme}`).toEqual([]);
        }
        await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
      }
      const box = (await plus.boundingBox())!;
      const middle = box.y + box.height / 2;
      if (middle < 0 || middle > height) await plus.scrollIntoViewIfNeeded();

      await pressPlus();
      await expect(toast).toContainText("past 4 years");
      await toastSettled(page);
      await expect.poll(hit, `${width}px: + is clear of the notice`).toBe(true);

      await pressPlus();
      await expect(output(page, YEARS)).toHaveText("5");
      await expect.poll(storedYears).toBe(5);
      await expect(toast).toContainText("past 5 years");
      const undo = toast.getByRole("button", { name: "Undo" });
      await expect(undo).toBeVisible();

      // Hovered, the notice holds its 8 seconds while both themes are read.
      await toast.hover();
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        if (width === 390 || width === 1280) {
          await expectNoAxeViolations(page, AXE, ".suggest-years-row");
          await expectNoAxeViolations(page, AXE, ".toast");
          expect(await contrastFailures(page), `${width}px ${colorScheme}, notice up`).toEqual([]);
        }
        await screenshot(page, test.info(), `settings-notice-${width}-${colorScheme}`);
      }
      await undo.click();
      await expect(output(page, YEARS)).toHaveText("4");
      await expect.poll(storedYears).toBe(4);
    }
  });
});

// ---- Task 6.101: Settings on a tablet, as drawn ----------------------------------------------------------------

const GROUPS = ["Reading pace", "Parked", "Plan", "Appearance", "Data"] as const;

/** Settings' headings and the card under each, the pace card and the box they stand in. */
const layout = (page: Page) => page.evaluate(() => {
  const box = (el: Element) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, bottom: r.bottom }; };
  return {
    all: box(document.querySelector(".settings-2up")!),
    pace: box(document.querySelector(".settings-2up .pace-card")!),
    at: Object.fromEntries([...document.querySelectorAll(".settings-2up h2")]
      .map((h) => [h.textContent!, { head: box(h), group: box(h.nextElementSibling!) }])),
  };
});

test("6.101: on a tablet Reading pace and Appearance share a row, and Parked, Plan and Data have the width below", ONCE, async ({ page }) => {
  await open(page);
  for (const [width, height] of [[768, 1024], [834, 1112]]) {
    await page.setViewportSize({ width, height });
    const { all, pace, at } = await layout(page);
    expect(Math.abs(at.Appearance.head.y - at["Reading pace"].head.y), `${width}px: one row`).toBeLessThanOrEqual(1);
    expect(at.Appearance.head.x - at["Reading pace"].head.x, `${width}px: two columns`).toBeGreaterThan(200);
    let above = pace.bottom;
    for (const name of ["Parked", "Plan", "Data"]) {
      expect(at[name].head.y, `${width}px: ${name} comes below`).toBeGreaterThan(above);
      expect(Math.abs(at[name].head.x - at["Reading pace"].head.x), `${width}px: ${name} at the left`).toBeLessThanOrEqual(1);
      expect(Math.abs(at[name].group.width - all.width), `${width}px: ${name} takes the width`).toBeLessThanOrEqual(1);
      above = at[name].group.bottom;
    }
    await expectNoHorizontalScroll(page);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      expect(await contrastFailures(page), `${width}px ${colorScheme}`).toEqual([]);
      await expectNoAxeViolations(page, AXE);
    }
  }
});

test("6.101: the phone and the desktop are as they were", ONCE, async ({ page }) => {
  await open(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const phone = (await layout(page)).at;
  GROUPS.slice(1).forEach((name, n) => {
    expect(phone[name].head.y, `390px: ${name} is under ${GROUPS[n]}`).toBeGreaterThan(phone[GROUPS[n]].group.bottom);
    expect(Math.abs(phone[name].head.x - phone["Reading pace"].head.x), `390px: ${name}'s x`).toBeLessThanOrEqual(1);
  });
  for (const [width, height] of [[1024, 768], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    const { pace, at } = await layout(page);
    const left = at["Reading pace"].head.x;
    for (const name of ["Parked", "Plan"]) expect(Math.abs(at[name].head.x - left), `${width}px: ${name} on the left`).toBeLessThanOrEqual(1);
    expect(at.Appearance.head.x - left, `${width}px: Appearance on the right`).toBeGreaterThan(200);
    expect(Math.abs(at.Data.head.x - at.Appearance.head.x), `${width}px: Data under Appearance`).toBeLessThanOrEqual(1);
    expect(at.Appearance.head.y, `${width}px: Appearance is level with the title`).toBeLessThan(at["Reading pace"].head.y);
    // Neither column waits for the other.
    expect(Math.abs(at.Data.head.y - at.Appearance.group.bottom - 24), `${width}px: Data follows Appearance`).toBeLessThanOrEqual(1);
    expect(Math.abs(at.Parked.head.y - pace.bottom - 24), `${width}px: Parked follows the pace card`).toBeLessThanOrEqual(1);
  }
});

test("6.101: at 768px every label is whole and no control is cut", ONCE, async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await open(page);
  const found = await page.locator(".settings .frow").evaluateAll((rows) => {
    const faults: string[] = [];
    const count = { labels: 0, steppers: 0, segs: 0, segButtons: 0, switches: 0, chips: 0, buttons: 0 };
    const kinds = {
      steppers: ".stepper", segs: ".seg", segButtons: ".seg button", switches: ".switch", chips: ".chip", buttons: ".btn",
    } as const;
    for (const row of rows) {
      const box = row.getBoundingClientRect();
      const inside = (r: DOMRect) => r.left >= box.left - 1 && r.right <= box.right + 1 && r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
      const control = row.querySelector(".stepper, .seg, .switch, .chip, .btn, .set-chev");
      for (const label of row.querySelectorAll<HTMLElement>(".k")) {
        count.labels++;
        if (getComputedStyle(label).display !== "inline" && label.scrollWidth > label.clientWidth) faults.push(`${label.textContent}: cut`);
        const range = document.createRange();
        range.selectNodeContents(label);
        for (const r of range.getClientRects()) {
          if (!inside(r)) faults.push(`${label.textContent}: outside its row`);
          if (control && r.right > control.getBoundingClientRect().left + 1) faults.push(`${label.textContent}: under its control`);
        }
      }
      for (const [kind, selector] of Object.entries(kinds) as [keyof typeof kinds, string][]) {
        for (const el of row.querySelectorAll<HTMLElement>(selector)) {
          count[kind]++;
          const name = el.getAttribute("aria-label") ?? el.textContent;
          if (!inside(el.getBoundingClientRect())) faults.push(`${kind} ${name}: outside its row`);
          if (kind === "segButtons" && el.scrollWidth > el.clientWidth) faults.push(`${kind} ${name}: cut`);
        }
      }
    }
    return { faults, count };
  });
  expect(found.faults).toEqual([]);
  expect(found.count.labels).toBeGreaterThanOrEqual(10);
  expect(found.count).toMatchObject({ steppers: 5, segs: 1, segButtons: 3, switches: 1, chips: 1, buttons: 1 });
});

/** The heading the focused element stands under, by its place in the document; null once focus has left Settings. */
const focusedGroup = (page: Page) => page.evaluate(() => {
  const el = document.activeElement!;
  if (!el.closest(".settings-2up")) return null;
  const before = [...document.querySelectorAll(".settings-2up h2")]
    .filter((h) => h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
  return before.at(-1)?.textContent ?? null;
});

test("6.101: Tab goes through Settings as you see it", ONCE, async ({ page }) => {
  await open(page);
  const tablet = ["Reading pace", "Appearance", "Parked", "Plan", "Data"];
  for (const [width, height, order] of [
    [768, 1024, tablet], [834, 1112, tablet], [390, 844, [...GROUPS]], [1280, 800, [...GROUPS]],
  ] as const) {
    await page.setViewportSize({ width, height });
    await press(page, "Decrease", "Minutes a day").focus();
    const seen: string[] = [];
    let at = await focusedGroup(page);
    for (let n = 0; at !== null && n < 40; n++) {
      if (seen.at(-1) !== at) seen.push(at);
      await page.keyboard.press("Tab");
      at = await focusedGroup(page);
    }
    expect(at, `${width}px: focus left Settings`).toBeNull();
    expect(seen, `${width}px`).toEqual(order);
  }

  await page.setViewportSize({ width: 768, height: 1024 });
  await showCovers(page).focus();
  await page.keyboard.press("Shift+Tab");
  expect(await focusedGroup(page)).toBe("Reading pace");
});

test("6.101: the skeleton's groups stand in the loaded columns", ONCE, async ({ page }) => {
  const skeleton = renderToStaticMarkup(createElement(Loading)).replace(/^<main[^>]*>|<\/main>$/g, "");
  for (const [width, height] of [[768, 1024], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    await open(page);
    const measure = () => page.locator(".settings-2up .group").evaluateAll((els) =>
      els.map((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width }; }));
    const loaded = await measure();
    // The real loading screen's <main> has no class, so a rule that needs `.settings` must fail here.
    await page.evaluate((html) => { const main = document.querySelector("main")!; main.className = ""; main.innerHTML = html; }, skeleton);
    const sk = await measure();
    expect(sk.length, `${width}px: how many groups`).toBe(loaded.length);
    sk.forEach((s, n) => {
      expect(Math.abs(s.x - loaded[n].x), `${width}px: group ${n + 1} x`).toBeLessThanOrEqual(2);
      expect(Math.abs(s.width - loaded[n].width), `${width}px: group ${n + 1} width`).toBeLessThanOrEqual(2);
    });
    // Pace's two groups, Parked, Plan, then Appearance: on a tablet the first and the fifth share a row.
    if (width === 768) expect(Math.abs(sk[4].y - sk[0].y), "768px: Appearance beside pace").toBeLessThanOrEqual(2);
  }
});

test("a setting's number is named with its value, and the name follows a step (6.86)", ONCE, async ({ page }) => {
  await reset();
  await open(page);
  await expect(page.getByRole("button", { name: "45, edit minutes a day", exact: true })).toBeVisible();
  const shown: number[] = [];
  for (const row of ["Minutes a day", "Words a minute", "Words per page", WEEKS, YEARS]) {
    const number = group(page, row).locator("button.val");
    const before = await output(page, row).innerText();
    await expect(number).toHaveAccessibleName(`${before}, edit ${row.toLowerCase()}`);
    // By keyboard: the Undo notice can cover the last row's + at 390px, and a covered click fails.
    await press(page, "Increase", row).focus();
    await page.keyboard.press("Enter");
    await expect(output(page, row)).not.toHaveText(before);
    const after = await output(page, row).innerText();
    await expect(number).toHaveText(after);
    await expect(number).toHaveAccessibleName(`${after}, edit ${row.toLowerCase()}`);
    shown.push(Number(after));
  }
  // The five save on three separate timers: wait for all of them, or a late save puts the row back for the next test.
  const sql = testSql();
  try {
    await expect.poll(async () => {
      const [r] = await sql`SELECT minutes_per_day, words_per_minute, words_per_page, plan_opens_weeks, suggest_author_years
                            FROM reading_settings WHERE user_id = ${E2E_USER}`;
      return r ? [r.minutes_per_day, r.words_per_minute, r.words_per_page, r.plan_opens_weeks, r.suggest_author_years] : null;
    }).toEqual(shown);
  } finally {
    await sql.end();
  }
  await reset();
});
