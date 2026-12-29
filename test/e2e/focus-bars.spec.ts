// @area: shared
// Task 6.96 (TASK-408): keyboard focus is never behind a bar. Each page the Check names is walked with Tab and
// back with Shift+Tab, and every focused control's box is compared with the bars'. Every test sets its own
// viewport, so each runs once. The windows are short so that every page scrolls.
import { expect, test, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { markRead, testSql, type TestSql } from "../db";
import { film, show } from "../watch-fixtures";
import { hydrated } from "./helpers";

const ONCE = { tag: "@at-w390-light" };
const SIZES = [[390, 700], [768, 700], [1280, 600]] as const;
const BARS = ".bar, .pagehead, .rail, .side, .actionbar, .season-foot, .sync-strip";

// Ids no other spec uses.
const FILMS = Array.from({ length: 12 }, (_, i) => `movie-${984080 + i}`);
const SHOW = "tv-984099";
/** Twelve runs of the same 24 issues, the first read once in each: the first run is the page walked. */
const RUNS = Array.from({ length: 12 }, (_, i) => `focus-run-${i + 1}`);
/** Fourteen runs of one unread issue each, so the status screen's *ready* list is long. */
const READY = Array.from({ length: 14 }, (_, i) => `focus-ready-${i + 1}`);
const SHARED = Array.from({ length: 24 }, (_, i) => `focus-issue-${i + 1}`);
const ALONE = READY.map((_, i) => `focus-ready-issue-${i + 1}`);
const RUN = `/comics/${RUNS[0]}`;

async function db<T>(fn: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

async function clean(sql: TestSql) {
  const runs = [...RUNS, ...READY];
  await sql`DELETE FROM issue_progress WHERE placement_id IN (SELECT id FROM run_issues WHERE run_id = ANY(${runs}::text[]))`;
  await sql`DELETE FROM run_issues WHERE run_id = ANY(${runs}::text[])`;
  await sql`DELETE FROM issues WHERE id = ANY(${[...SHARED, ...ALONE]}::text[])`;
  await sql`DELETE FROM runs WHERE id = ANY(${runs}::text[])`;
  await sql`DELETE FROM titles WHERE id = ANY(${[...FILMS, SHOW]}::text[])`;
}

test.beforeAll(() => db(async (sql) => {
  await clean(sql);
  for (const [i, id] of FILMS.entries()) {
    await film(sql, id, { name: `Focus Film ${i + 1}`, year: 2000 + i, added: "2026-01-05", genres: ["Drama"] });
  }
  await show(sql, SHOW, 3, { name: "Focus Show", year: 2020, added: "2026-01-05", genres: ["Drama"] });
  for (const [i, id] of SHARED.entries()) await sql`INSERT INTO issues (id, label) VALUES (${id}, ${`Focus Comic (2000) #${i + 1}`})`;
  for (const [i, id] of RUNS.entries()) {
    await sql`INSERT INTO runs (id, title) VALUES (${id}, ${`Focus Run ${i + 1}`})`;
    for (const [n, issue] of SHARED.entries()) await sql`INSERT INTO run_issues (run_id, sequence, issue_id) VALUES (${id}, ${n + 1}, ${issue})`;
    await markRead(sql, E2E_USER, id, SHARED[0]);
  }
  for (const [i, id] of READY.entries()) {
    await sql`INSERT INTO issues (id, label) VALUES (${ALONE[i]}, ${`Focus Ready ${i + 1} (2000) #1`})`;
    await sql`INSERT INTO runs (id, title) VALUES (${id}, ${`Focus Ready ${i + 1}`})`;
    await sql`INSERT INTO run_issues (run_id, sequence, issue_id) VALUES (${id}, 1, ${ALONE[i]})`;
  }
}));
test.afterAll(() => db(clean));

/** `ready` must match something drawn: the page's own, so a control in a bar or a hidden one won't do. */
async function open(page: Page, url: string, ready = "main :is(a[href], button):visible") {
  await page.goto(url);
  await hydrated(page.locator(ready).first());
}

/** Press `key` until focus leaves the page or comes round: what took focus, and which of it a bar covered. */
async function walk(page: Page, key: "Tab" | "Shift+Tab") {
  await page.evaluate(() => { (window as unknown as { walked: WeakSet<Element> }).walked = new WeakSet(); });
  const seen: string[] = [];
  const covered: string[] = [];
  for (let i = 0; i < 400; i++) {
    await page.keyboard.press(key);
    const at = await page.evaluate((selector) => {
      const { walked } = window as unknown as { walked: WeakSet<Element> };
      const el = document.activeElement;
      if (!el || el === document.body || el.tagName === "NEXTJS-PORTAL") return "outside";
      if (walked.has(el)) return "again";
      walked.add(el);
      const words = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40);
      const name = `${el.tagName.toLowerCase()}.${el.getAttribute("class") ?? ""} "${words}"`;
      const bars = [...document.querySelectorAll(selector)]
        .filter((bar) => /sticky|fixed/.test(getComputedStyle(bar).position) && bar.getClientRects().length > 0);
      if (bars.some((bar) => bar.contains(el))) return { name, failure: null };
      // The box and its focus ring: 2px wide, 2px away.
      const r = el.getBoundingClientRect();
      const [top, bottom, left, right] = [r.top - 4, r.bottom + 4, r.left - 4, r.right + 4];
      const hit = bars.find((bar) => {
        const b = bar.getBoundingClientRect();
        return left < b.right && right > b.left && top < b.bottom && bottom > b.top;
      });
      const where = `at ${Math.round(r.top)}–${Math.round(r.bottom)} of ${innerHeight}`;
      const failure = hit ? `${name} ${where}, behind .${hit.getAttribute("class")}`
        : top < 0 || bottom > innerHeight ? `${name} ${where}, past the window` : null;
      return { name, failure };
    }, BARS);
    if (at === "again" || (at === "outside" && seen.length > 0)) break;
    if (at === "outside") continue;
    seen.push(at.name);
    if (at.failure) covered.push(at.failure);
  }
  return { seen, covered };
}

const scrolls = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight > innerHeight);

/** Down with Tab from a fresh page, then back up with Shift+Tab. */
async function bothWays(page: Page, at: string, keys: ("Tab" | "Shift+Tab")[] = ["Tab", "Shift+Tab"]) {
  expect(await scrolls(page), `${at}: the page scrolls`).toBe(true);
  for (const key of keys) {
    const { seen, covered } = await walk(page, key);
    expect.soft(covered, `${at}, ${key}: controls behind a bar`).toEqual([]);
    expect(seen.length, `${at}, ${key}: controls seen`).toBeGreaterThan(20);
  }
}

for (const url of ["/watch", "/watch/list", "/progress", "/settings", RUN]) {
  test(`${url}: Tab to the last control and Shift+Tab back, none is behind a bar (AC-1, AC-2)`, ONCE, async ({ page }) => {
    test.setTimeout(90_000);
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      await open(page, url);
      await bothWays(page, `${width}px`);
    }
  });
}

test("at 360px the whole focus ring shows (AC-5)", ONCE, async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 360, height: 780 });
  for (const url of ["/watch/list", RUN]) {
    await open(page, url);
    await bothWays(page, url);
  }
  // A test browser has no inset to emulate, so read the rule it would apply to one.
  const padding = await page.evaluate(() => [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules])
    .flatMap((rule) => rule instanceof CSSStyleRule && rule.selectorText === ":root"
      ? [rule.style.getPropertyValue("scroll-padding-bottom")] : [])
    .join(""));
  expect(padding).toContain("env(safe-area-inset-bottom");
});

test("offline, the strip under the header hides no focused control", ONCE, async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await open(page, "/watch/list");
  await context.setOffline(true);
  try {
    await expect(page.locator(".sync-strip")).toHaveText("offline");
    // Upwards only: the strip is at the top.
    await bothWays(page, "offline", ["Shift+Tab"]);
  } finally {
    await context.setOffline(false);
  }
});

test("a season's page: no control is behind its own button (Goal)", ONCE, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await open(page, `/watch/title/${SHOW}/season/1`, ".season-foot .btn");
  expect(await scrolls(page)).toBe(true);
  const statuses = await page.locator(".status-group .opt").allTextContents();
  expect(statuses.length).toBeGreaterThan(1);
  for (const key of ["Tab", "Shift+Tab"] as const) {
    const { seen, covered } = await walk(page, key);
    expect.soft(covered, `${key}: controls behind a bar`).toEqual([]);
    for (const status of statuses) expect(seen.some((name) => name.endsWith(`"${status}"`)), `${key} reaches ${status}`).toBe(true);
  }
});

const topOf = (page: Page, selector: string) => page.locator(selector).evaluate((el) => el.getBoundingClientRect().top);

test("a # address puts its target below the header, and not far below (AC-3)", ONCE, async ({ page }) => {
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.goto("about:blank"); // the next one is a fresh load, not a jump inside the page
    await open(page, `${RUN}#p-12`, "#p-12");
    // The phone's header covers the top 108px; from 768px nothing on this page does.
    const [foot, slack] = width < 768 ? [108, 40] : [0, 100];
    await expect.poll(() => topOf(page, "#p-12"), `${width}px`).toBeLessThan(foot + slack);
    expect(await topOf(page, "#p-12"), `${width}px`).toBeGreaterThanOrEqual(foot);
  }
  // A target with no scroll margin of its own.
  await page.setViewportSize({ width: 390, height: 700 });
  await open(page, "/comics/status?tab=next", "#ready a[href]");
  await page.evaluate(() => { location.hash = "#ready"; });
  await expect.poll(() => topOf(page, "#ready")).toBeLessThan(148);
  expect(await topOf(page, "#ready")).toBeGreaterThanOrEqual(108);
});

const scrollY = (page: Page) => page.evaluate(() => window.scrollY);
const scrollTo = (page: Page, top: number) => page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), top);
/** Two frames on: a scroll a click or a focus caused has happened by then. */
const settle = (page: Page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

test("a tap on a control in view scrolls nothing (AC-4)", ONCE, async ({ page }) => {
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await open(page, RUN, "#p-12");
    // Nothing is written: the click stops before anything hears it.
    await page.evaluate(() => document.addEventListener("click", (e) => { e.preventDefault(); e.stopImmediatePropagation(); }, true));
    await scrollTo(page, 500);
    const points = await page.evaluate((selector) => {
      const bars = [...document.querySelectorAll(selector)]
        .filter((bar) => /sticky|fixed/.test(getComputedStyle(bar).position) && bar.getClientRects().length > 0);
      const inView = [...document.querySelectorAll("main :is(a[href], button, input, select, textarea)")].flatMap((el) => {
        const r = el.getBoundingClientRect();
        if (!r.width || r.top < 0 || r.bottom > innerHeight || bars.some((bar) => {
          const b = bar.getBoundingClientRect();
          return bar.contains(el) || (r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top);
        })) return [];
        const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
        return el.contains(document.elementFromPoint(x, y)) ? [{ x, y }] : [];
      });
      return [inView[0], inView[inView.length - 1]];
    }, BARS);
    for (const point of points) {
      await page.mouse.click(point.x, point.y);
      await settle(page);
      expect(await scrollY(page), `${width}px, a click at ${Math.round(point.y)}`).toBe(500);
    }
  }
});

/** The page is where it was, give or take the pixel a sheet's opening can round away; the fault moves it far. */
const stays = async (page: Page, at: number, why: string) => expect(Math.abs(await scrollY(page) - at), why).toBeLessThanOrEqual(2);

test("a control in a bar scrolls nothing either (AC-4)", ONCE, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await open(page, "/watch/list", ".bar .medbtn");
  await scrollTo(page, 300);
  const medium = (await page.locator(".bar .medbtn").boundingBox())!;
  await page.mouse.click(medium.x + medium.width / 2, medium.y + medium.height / 2);
  await expect(page.getByRole("dialog")).toBeVisible();
  await settle(page);
  await stays(page, 300, "the sheet opening");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await settle(page);
  await stays(page, 300, "focus going back");

  await page.setViewportSize({ width: 1280, height: 600 });
  await open(page, "/watch/list", ".headverbs .btn");
  await scrollTo(page, 300);
  await page.locator(".headverbs .btn").first().focus();
  await settle(page);
  await stays(page, 300, "a page header verb");

  await page.setViewportSize({ width: 1280, height: 500 });
  await open(page, "/books/add", ".seg button");
  await page.getByRole("button", { name: "By hand", exact: true }).click();
  const verb = page.locator(".byhand .add-bar .btn").first();
  await expect(verb).toBeVisible();
  expect(await scrolls(page)).toBe(true);
  await settle(page);
  const before = await scrollY(page);
  await verb.focus();
  await settle(page);
  await stays(page, before, "the bar at the form's foot");

  // A season page's own button, stuck to the window's foot.
  await page.setViewportSize({ width: 390, height: 500 });
  await open(page, `/watch/title/${SHOW}/season/1`, ".season-foot .btn");
  await scrollTo(page, 40);
  await page.locator(".season-foot .btn").focus();
  await settle(page);
  await stays(page, 40, "the season's own button");
});

test("By hand's error clears the bar without a jump", ONCE, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await open(page, "/books/add", ".seg button");
  await page.getByRole("button", { name: "By hand", exact: true }).click();
  await page.locator(".byhand .add-bar").evaluate((el) => el.closest("form")!.requestSubmit());
  const reason = page.locator(".byhand .field-err").first();
  await expect(reason).toBeVisible();
  await settle(page);
  const gap = (await page.locator(".byhand .add-bar").boundingBox())!.y - await reason.evaluate((el) => el.getBoundingClientRect().bottom);
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThanOrEqual(30);
});
