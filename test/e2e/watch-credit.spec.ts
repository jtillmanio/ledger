// @area: watch
// Task 8.1, part 2 of 2 (TASK-183, F-51; D-28): TMDB's attribution, a condition of its free tier, at the foot
// of /watch in a real browser, as frames B20 and B24–B27 draw it (design/MR-B2-Watch-screens-1.dc.html, -2):
// the last text in the page's main, real text, grey (--muted) under a --line rule, with text-safe contrast in
// light and dark (AC-4, AC-5). FLOOR runs it once per layout: 360, 768, 1024 and 1280. And the browser half of
// the key guard: no script the page loads names TMDB_API_KEY or TMDB's API host, which only src/lib/tmdb.ts
// holds (the source half is test/tmdb.test.ts).
import { expect, test } from "@playwright/test";
import {
  computedStyle, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, FLOOR, screenshot, tokenColour,
} from "./helpers";

const CREDIT = "This product uses the TMDB API but is not endorsed or certified by TMDB. Where to watch: JustWatch.";
const AXE = ["color-contrast", "landmark-unique", "link-name", "button-name", "target-size"];

test("the TMDB attribution is the foot of /watch: real grey text under a rule, legible in both themes", FLOOR, async ({ page }, testInfo) => {
  await page.goto("/watch");
  const credit = page.locator("main p.tmdb-credit");
  await expect(credit).toHaveText(CREDIT);
  await expect(credit).toBeVisible();

  // The foot: nothing in main follows it, and it is text, not an image of text.
  expect(await credit.evaluate((el) => el.nextElementSibling === null && el.parentElement?.tagName === "MAIN")).toBe(true);
  expect(await credit.evaluate((el) => el.querySelector("img, svg") === null)).toBe(true);

  // Grey: --muted for the text, a --line rule above it; the caption's 12px.
  const style = await computedStyle(credit, ["color", "border-top-color", "border-top-style", "font-size"]);
  expect(style.color).toBe(await tokenColour(page, "--muted"));
  expect(style["border-top-color"]).toBe(await tokenColour(page, "--line"));
  expect(style["border-top-style"]).toBe("solid");
  expect(style["font-size"]).toBe("12px");

  // A footer: its rule runs the width of the page's column, as the content above it does, not p's 66ch measure.
  const widths = await credit.evaluate((el) => {
    const main = el.parentElement!;
    const cs = getComputedStyle(main);
    const column = main.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return { credit: Math.round(el.getBoundingClientRect().width), column: Math.round(column) };
  });
  expect(widths.credit).toBe(widths.column);

  // Above the fixed thumb bar once scrolled to the end, never under it.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const box = await credit.boundingBox();
  const bar = page.locator(".actionbar.thumb");
  const barBox = (await bar.count()) && (await bar.first().isVisible()) ? await bar.first().boundingBox() : null;
  if (box && barBox) expect(box.y + box.height).toBeLessThanOrEqual(barBox.y);

  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await expectNoHorizontalScroll(page);
  await screenshot(page, testInfo, "watch-credit");
});

test("no script /watch loads names TMDB_API_KEY or TMDB's API host", async ({ page }) => {
  const scripts: Promise<string>[] = [];
  page.on("response", (res) => {
    if (res.request().resourceType() === "script") scripts.push(res.text().catch(() => ""));
  });
  const html = await (await page.goto("/watch"))!.text();
  await expect(page.locator("main p.tmdb-credit")).toBeVisible();
  await page.waitForLoadState("networkidle");
  const bodies = await Promise.all(scripts);
  expect(bodies.length).toBeGreaterThan(0);
  for (const text of [html, ...bodies]) {
    expect(text).not.toContain("TMDB_API_KEY");
    expect(text).not.toContain("api.themoviedb.org");
  }
});
