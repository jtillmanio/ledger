// @area: shared
// The helpers prove themselves (task 0.11): each one is shown to fail on a page
// built to fail it, and to pass once the page is fixed, so a green run of any
// later spec means something. The fixtures are loaded with setContent: nothing
// of them ships in the app.
import { expect, test } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { E2E_RUN_ID, FLOOR, atRest, colouredWith, computedStyle, contrastFailures, expectNoAxeViolations, expectNoDanger, expectNoHorizontalScroll, screenshot } from "./helpers";

const fixture = (name: string) => readFileSync(join(__dirname, "fixtures", name), "utf8");

test("axe fails on button-name for an unnamed button", FLOOR, async ({ page }) => {
  await page.setContent(fixture("unnamed-button.html"));
  await expect(expectNoAxeViolations(page, ["button-name"])).rejects.toThrow(/button-name[\s\S]*button/);

  // The same page with the button named passes, so the failure is the button's.
  await page.locator("button").evaluate((b) => b.setAttribute("aria-label", "Mark read"));
  await expectNoAxeViolations(page, ["button-name"]);
});

test("axe refuses an empty rule list and a rule id axe does not know", FLOOR, async ({ page }) => {
  await page.setContent(fixture("unnamed-button.html"));
  await expect(expectNoAxeViolations(page, [])).rejects.toThrow(/needs the rules/);
  await expect(expectNoAxeViolations(page, ["buton-name"])).rejects.toThrow(/unknown rule `buton-name`/);
});

test("axe checks in the page itself: no blank page opens for a run, in either theme (0.19)", FLOOR, async ({ page }) => {
  // @axe-core/playwright's default finishes every run in a new blank page, about 310 ms each, twice for a
  // check that names color-contrast (TASK-257); legacy mode runs axe.run() in the page instead.
  await page.setContent(fixture("unnamed-button.html"));
  let opened = 0;
  page.context().on("page", () => { opened += 1; });
  await expect(expectNoAxeViolations(page, ["button-name"])).rejects.toThrow(/button-name/);
  await expectNoAxeViolations(page, ["color-contrast"]);
  expect(opened, "pages opened by axe").toBe(0);
});

test("axe goes into a document once, however many runs it gets, and into the next document again (#667)", FLOOR, async ({ page }) => {
  // The library puts its 600 KB into the page twice a run, four times for a contrast check. Its source sets
  // window.axe, so each time it goes in shows here.
  await page.setContent(fixture("unnamed-button.html"));
  await page.evaluate(() => {
    const w = window as unknown as { loads: number };
    let axe: unknown;
    w.loads = 0;
    Object.defineProperty(window, "axe", { configurable: true, get: () => axe, set: (v) => { axe = v; w.loads += 1; } });
  });
  const loads = () => page.evaluate(() => (window as unknown as { loads: number }).loads);
  await expect(expectNoAxeViolations(page, ["button-name"])).rejects.toThrow(/button-name/);
  const first = await loads();
  expect(first).toBeGreaterThan(0);
  await expect(expectNoAxeViolations(page, ["button-name", "color-contrast"])).rejects.toThrow(/button-name/);
  expect(await loads(), "axe loaded again into a document that holds it").toBe(first);

  // A new document has none: it is loaded there, and still finds what is wrong.
  await page.goto("about:blank");
  await page.setContent(fixture("unnamed-button.html"));
  expect(await page.evaluate(() => "axe" in window)).toBe(false);
  await expect(expectNoAxeViolations(page, ["button-name"])).rejects.toThrow(/button-name/);
});

test("axe reads a fading element once it has faded in, and still fails what is faint at rest (#667)", FLOOR, async ({ page }) => {
  await page.setContent(fixture("unnamed-button.html"));
  await expectNoAxeViolations(page, ["color-contrast"]); // axe is in the page, so the next run starts at once
  const fade = (to: number) => page.evaluate((end) => {
    const p = document.createElement("p");
    p.textContent = "Marked read";
    p.style.cssText = "color:#111111;background:#ffffff";
    document.body.append(p);
    p.animate([{ opacity: 0.1 }, { opacity: 0.1, offset: 0.9 }, { opacity: end }], { duration: 600, fill: "forwards" });
  }, to);
  await fade(1);
  await expectNoAxeViolations(page, ["color-contrast"]);
  await fade(0.3);
  await expect(expectNoAxeViolations(page, ["color-contrast"])).rejects.toThrow(/color-contrast/);
});

test("at rest means its animation has ended, seen at the end and not at the next poll (#667)", FLOOR, async ({ page }) => {
  await page.setContent('<div class="sheet">Sheet</div>');
  const box = page.locator(".sheet");
  await box.evaluate((el) => {
    const own = el.getAnimations.bind(el);
    const w = window as unknown as { looks: number };
    w.looks = 0;
    el.getAnimations = (options) => { w.looks += 1; return own(options); };
    el.animate([{ transform: "translateY(40px)" }, { transform: "none" }], { duration: 600 });
  });
  await atRest(box);
  expect(await page.evaluate(() => document.getAnimations().length), "still moving").toBe(0);
  // One look to find what to wait for and one to check it is over; a poll alone looks again and again.
  expect(await page.evaluate(() => (window as unknown as { looks: number }).looks)).toBe(2);
});

// The fixture is built to overflow at 360px.
test("no-scroll fails on a page that overflows at 360px", { tag: ["@at-w360-light", "@at-w360-dark"] }, async ({ page }) => {
  await page.setContent(fixture("overflow-360.html"));
  await expect(expectNoHorizontalScroll(page)).rejects.toThrow(/horizontal scroll[\s\S]*viewport 360px/);

  await page.locator("#wide").evaluate((el) => { el.style.width = "100%"; });
  await expectNoHorizontalScroll(page);
});

// A pressed chip measured while its colour still moves read 1.35:1 in TASK-064's
// first full run; the same check passed once the transition ended. The helper
// waits for every transition and animation that ends, and not for one that loops.
test("contrast is measured once transitions end, without waiting on a looping animation", FLOOR, async ({ page }) => {
  await page.setContent(fixture("transition-contrast.html"));
  await page.locator(".chip").evaluate((el) => {
    el.classList.add("on");
    void getComputedStyle(el).backgroundColor; // start the transition now
  });
  const started = Date.now();
  expect(await contrastFailures(page)).toEqual([]);
  // It waited for the 1.2s transition, and the infinite spinner didn't hold it.
  expect(Date.now() - started).toBeGreaterThanOrEqual(900);
  expect(Date.now() - started).toBeLessThan(5_000);
});

// 0.17b: the toast's countdown bar shrinks for 8s and carries no text, so the
// helper doesn't wait on it; it held every contrast check with a toast up to
// the 3s cap (about 150s of main's suite).
test("contrast doesn't wait on the toast's 8s countdown, and still waits for a transition", FLOOR, async ({ page }) => {
  await page.setContent(fixture("transition-contrast.html"));
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.textContent = "@keyframes toast-count{from{transform:scaleX(1)}to{transform:scaleX(0)}}"
      + ".toast-count{display:block;height:2px;background:#111111;animation:toast-count 8s linear forwards}";
    document.head.append(style);
    const bar = document.createElement("i");
    bar.className = "toast-count";
    document.body.append(bar);
  });
  expect(await page.evaluate(() => document.getAnimations().map((a) => (a as CSSAnimation).animationName)))
    .toContain("toast-count");
  await page.locator(".chip").evaluate((el) => {
    el.classList.add("on");
    void getComputedStyle(el).backgroundColor; // start the transition now
  });
  const started = Date.now();
  expect(await contrastFailures(page)).toEqual([]);
  // It waited for the 1.2s transition, and neither the countdown nor the spinner held it to the 3s cap.
  expect(Date.now() - started).toBeGreaterThanOrEqual(900);
  expect(Date.now() - started).toBeLessThan(2_500);
});

// D-161: no dark project runs the floor, so the floor's own checks find a
// failure only dark has, from a light project, and leave the page as it was.
test("contrast, axe and the screenshot check the other theme in place, then switch back", FLOOR, async ({ page }, testInfo) => {
  await page.setContent(fixture("dark-only-contrast.html"));
  const own = await page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches);
  expect(own).toBe(false); // no project that runs the floor is dark (D-161)

  const failures = await contrastFailures(page);
  expect(failures).toHaveLength(1);
  expect(failures[0]).toMatch(/^dark: p "Readable in light, not in dark" 1\.\d+:1/);
  await expect(expectNoAxeViolations(page, ["color-contrast"])).rejects.toThrow(/dark: color-contrast/);

  const file = await screenshot(page, testInfo, "dark-only");
  expect(existsSync(file)).toBe(true);
  expect(existsSync(file.replace(/\.png$/, ".dark.png"))).toBe(true);

  // Back in its own theme afterwards, so what the test reads next is light: at
  // once, with no 2s transition left running back to it, and transitions on again.
  expect(await page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches)).toBe(false);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  expect(await computedStyle(page.locator("p"), ["color", "transition-duration"])).toEqual({ color: "rgb(17, 17, 17)", "transition-duration": "2s, 2s" });

  // A root that sets data-theme no longer follows the media query: nothing to switch.
  await page.locator("html").evaluate((el) => el.setAttribute("data-theme", "light"));
  expect(await contrastFailures(page)).toEqual([]);
});

test("a test pinned to a project checks only that project's theme", { tag: "@at-w390-light" }, async ({ page }, testInfo) => {
  await page.setContent(fixture("dark-only-contrast.html"));
  expect(await contrastFailures(page)).toEqual([]);
  await expectNoAxeViolations(page, ["color-contrast"]);
  const file = await screenshot(page, testInfo, "dark-only-pinned");
  expect(existsSync(file.replace(/\.png$/, ".dark.png"))).toBe(false);
});

test("the red check finds --danger however it is drawn, and only where it is drawn (6.62)", FLOOR, async ({ page }) => {
  await page.setContent(`<style>:root { --danger: rgb(179, 38, 30); color: rgb(0, 0, 0); }</style>
    <main>
      <p class="text" style="color: var(--danger)">Text</p>
      <p class="fill" style="background: var(--danger)">Fill</p>
      <p class="side" style="border-left: 2px solid var(--danger)">Side border</p>
      <p class="ring" style="outline: 2px solid var(--danger)">Outline</p>
      <svg class="icon" width="20" height="20"><path class="solid" d="M0 0h9v9z" style="fill: var(--danger)" />
        <path class="line" d="M0 0h9" style="stroke: var(--danger)" /></svg>
      <p class="calm" style="border: 0 solid var(--danger); outline: 0 none var(--danger)">Not drawn</p>
      <p class="gone" style="display: none; color: var(--danger)">Not shown</p>
    </main>`);
  // An svg's className is an object, so its parts are told apart by their property.
  expect(await colouredWith(page, "main", "--danger")).toEqual([
    "p.text color", "p.fill background-color", "p.side border-left-color", "p.ring outline-color",
    "path.[object SVGAnimatedString] fill", "path.[object SVGAnimatedString] stroke",
  ]);
  await expect(expectNoDanger(page)).rejects.toThrow(/p\.side border-left-color/);
  expect(await colouredWith(page, ".calm", "--danger"), "scope keeps to its own part of the page").toEqual([]);

  await page.locator(".text, .fill, .side, .ring, .icon").evaluateAll((els) => els.forEach((el) => el.remove()));
  await expectNoDanger(page);
});

test("the helpers work together", FLOOR, async ({ page }, testInfo) => {
  await page.goto(`/comics/${E2E_RUN_ID}`);

  await expectNoAxeViolations(page, ["button-name", "document-title"]);

  // The theme follows the project's colorScheme, and body paints the --page token.
  const dark = await page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches);
  expect(dark).toBe(testInfo.project.name.endsWith("dark"));
  const token = await page.evaluate(() => {
    const probe = document.createElement("div");
    probe.style.backgroundColor = "var(--page)";
    document.body.append(probe);
    const resolved = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return resolved;
  });
  const body = await computedStyle(page.locator("body"), ["background-color", "margin-top"]);
  expect(body["background-color"]).toBe(token);
  expect(body["margin-top"]).toBe("0px");
  // Custom properties read too, as the stylesheet wrote them.
  const { "--page": pageToken } = await computedStyle(page.locator("html"), ["--page"]);
  expect(pageToken).toMatch(/^#[0-9a-f]{6}$/i);

  await expectNoHorizontalScroll(page);

  const file = await screenshot(page, testInfo, "helpers-probe");
  expect(existsSync(file)).toBe(true);
});
