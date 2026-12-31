// @area: watch
// Task 8.8, part 1 of 3 (TASK-198; F-12; D-177, D-179, MR-D15; frames B7–B15 in
// design/MR-B1-Watch-dashboard-2.dc.html): /watch/status in a real browser, on the TEST database. The roadmap
// Check's clauses: a show with 1 of 3 seasons watched is in In flight only, with S2 next; a show with every season
// watched is in Done with nothing written to title_status; a returning one is under *Waiting for a new season*,
// grey, not in Done; a dropped film is only under the collapsed *Stopped*, its badge grey; the genre chip narrows
// Up next without reordering it (AC-1, AC-2, AC-3). *Mark S2 watched* marks with an Undo (AC-2's verb). The floor
// at every width, light and dark, with every tab's empty slate, the loading and the error state drawn (AC-4,
// AC-5). The reads are test/watch-status-tabs.test.ts's. Each test sets its own widths and themes, so each runs
// once, at w390-light.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, type Locator, type Page } from "@playwright/test";
import WatchError from "../../src/app/watch/error";
import StatusLoading from "../../src/app/watch/status/loading";
import WatchStatusPanel from "../../src/components/WatchStatusPanel";
import { today } from "../../src/lib/finish-date";
import { testSql, type TestSql } from "../db";
import { daysBefore, film, season, show } from "../watch-fixtures";
import { contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, tokenColour } from "./helpers";

const ONCE = { tag: "@at-w390-light" };
const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria",
  "target-size", "heading-order", "label-content-name-mismatch", "list", "listitem", "aria-required-children",
  "aria-required-parent",
];
/** ui.viewports in .claude/kit.json. */
const VIEWPORTS = [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]] as const;

// Fixtures, not the frames' data (D-7).
const ANDOR = "tv-873001";       // season 1 of 3 watched: In flight, Watching, S2 next
const FLEABAG = "tv-873002";     // every season watched, ended: Done
const SEVERANCE = "tv-873003";   // every season out watched, returning: Waiting for a new season
const TENET = "movie-873004";    // dropped: Stopped
const SINNERS = "movie-873005";  // being watched: Films
const LOST = "tv-873006";        // nothing started: Up next
const DUNE = "movie-873007";     // to watch: Up next
const ARRIVAL = "movie-873008";  // to watch: Up next
const TITLES = [ANDOR, FLEABAG, SEVERANCE, TENET, SINNERS, LOST, DUNE, ARRIVAL];
/** Up next, oldest added first (D-179); Drama leaves Dune out and the rest in that order. */
const UP_NEXT = [LOST, DUNE, ARRIVAL];
const DRAMA = [LOST, ARRIVAL];

async function db<T>(fn: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

// Cascades to the seasons, their status rows, the status rows and the log.
const clean = () => db((sql) => sql`DELETE FROM titles WHERE id = ANY(${TITLES}::text[])`);

async function seed() {
  await clean();
  const ago = (n: number) => daysBefore(today(), n);
  await db(async (sql) => {
    await show(sql, ANDOR, 3, { name: "Andor", network: "Disney+", year: 2022, added: ago(400), genres: ["Drama"] });
    await season(sql, ANDOR, 1, "watched", { watched: ago(5) });
    await show(sql, FLEABAG, 2, { name: "Fleabag", year: 2016, added: ago(390), genres: ["Comedy"] });
    await season(sql, FLEABAG, 1, "watched", { watched: ago(40) });
    await season(sql, FLEABAG, 2, "watched", { watched: ago(30) });
    await show(sql, SEVERANCE, 2, { name: "Severance", network: "Apple TV+", tmdbStatus: "Returning Series", added: ago(380), genres: ["Drama"] });
    await season(sql, SEVERANCE, 1, "watched", { watched: ago(60) });
    await season(sql, SEVERANCE, 2, "watched", { watched: ago(50) });
    await film(sql, TENET, { name: "Tenet", status: "dropped", year: 2020, added: ago(370), genres: ["Thriller"] });
    await film(sql, SINNERS, { name: "Sinners", status: "watching", year: 2025, added: ago(360), genres: ["Drama"] });
    await show(sql, LOST, 6, { name: "Lost", network: "ABC", year: 2004, added: ago(300), genres: ["Drama"] });
    await film(sql, DUNE, { name: "Dune: Part Two", year: 2024, added: ago(200), genres: ["Science Fiction"] });
    await film(sql, ARRIVAL, { name: "Arrival", year: 2016, added: ago(100), genres: ["Science Fiction", "Drama"] });
  });
}

test.beforeEach(seed);
test.afterAll(clean);

const panel = (page: Page) => page.getByRole("tabpanel");
const row = (page: Page, id: string) => panel(page).locator(`.watch-status-row[data-title-id="${id}"]`);
/** This spec's rows in `scope`, in the order drawn. */
const ours = (page: Page, scope: string) => page.locator(`${scope} .watch-status-row`).evaluateAll(
  (els, mine) => els.map((el) => el.getAttribute("data-title-id")!).filter((id) => mine.includes(id)), TITLES);

test("the Check: In flight only, Waiting not Done, Done with nothing written, Stopped only, and the genre narrows Up next in order (AC-1, AC-2, AC-3)", ONCE, async ({ page }) => {
  await page.goto("/watch/status");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Watch by status");
  const tabs = page.getByRole("tab");
  await expect(tabs).toHaveText([/^In flight \d+$/, /^Up next \d+$/, /^Done \d+$/]);
  await expect(tabs.first()).toHaveAttribute("aria-selected", "true");

  // In flight: Andor under Watching with its next season; Sinners under Films; Severance waiting, grey, no verb.
  expect(await ours(page, '[data-flight="watching"]')).toEqual([ANDOR]);
  await expect(row(page, ANDOR).locator(".row-sub")).toHaveText("S2 next · 1 of 3 seasons · Disney+");
  await expect(row(page, ANDOR).getByRole("button", { name: "Mark S2 watched, Andor" })).toHaveText("Mark S2 watched");
  expect(await ours(page, '[data-flight="films"]')).toEqual([SINNERS]);
  expect(await ours(page, '[data-flight="waiting"]')).toEqual([SEVERANCE]);
  const severance = row(page, SEVERANCE);
  await expect(severance.locator(".row-sub")).toHaveText("S2 watched · returning");
  await expect(severance.locator(".bdg.dn")).toHaveText("returning");
  await expect(severance.getByRole("button")).toHaveCount(0);
  for (const token of ["--ready", "--blocked", "--danger", "--brand"]) {
    const hit = await tokenColour(page, token);
    expect(await severance.evaluate((el, c) => [...el.querySelectorAll("*")].some((n) => getComputedStyle(n).color === c), hit), token).toBe(false);
  }
  expect(await ours(page, "[role=tabpanel]")).toEqual([ANDOR, SINNERS, SEVERANCE]);

  // Up next: to watch, oldest added first; the genre chip narrows it without reordering; Andor is not in it.
  await tabs.nth(1).click();
  await expect(page).toHaveURL(/\/watch\/status\?tab=next$/);
  await expect.poll(() => ours(page, "[role=tabpanel]")).toEqual(UP_NEXT);
  await expect(row(page, LOST).locator(".row-sub")).toHaveText("Show · ABC · 2004 · 6 seasons");
  await expect(row(page, LOST).getByRole("link", { name: "Start S1, Lost" })).toHaveText("Start S1");
  await expect(row(page, DUNE).locator(".row-meta")).toHaveText(/^added [A-Z][a-z]{2} \d{4}$/);
  const genre = page.getByRole("group", { name: "Genre" });
  await genre.getByRole("link", { name: "Drama", exact: true }).click();
  await expect(page).toHaveURL(/\/watch\/status\?tab=next&genre=Drama$/);
  await expect(genre.getByRole("link", { name: "Drama", exact: true })).toHaveAttribute("aria-current", "true");
  await expect.poll(() => ours(page, "[role=tabpanel]")).toEqual(DRAMA);
  await page.getByRole("group", { name: "Film or TV" }).getByRole("link", { name: "Film", exact: true }).click();
  await expect.poll(() => ours(page, "[role=tabpanel]")).toEqual([DUNE, ARRIVAL]);

  // Done: Fleabag, with nothing written to title_status; neither Severance nor Andor; Tenet only under Stopped.
  await page.goto("/watch/status?tab=done");
  await expect(row(page, FLEABAG)).toBeVisible();
  await expect(row(page, FLEABAG).locator(".row-sub")).toHaveText(/^S2 · watched \d{1,2} [A-Z][a-z]{2}( \d{4})?$/);
  expect(await db((sql) => sql`SELECT count(*)::int AS n FROM title_status WHERE title_id = ${FLEABAG}`)).toEqual([{ n: 0 }]);
  await expect(panel(page).locator(`[data-title-id="${SEVERANCE}"], [data-title-id="${ANDOR}"]`)).toHaveCount(0);
  const stopped = panel(page).locator("details.stopped");
  await expect(stopped).not.toHaveAttribute("open");
  await expect(row(page, TENET)).toBeHidden();
  expect(await ours(page, "[role=tabpanel] section")).toEqual([FLEABAG]);
  await stopped.locator("summary").click();
  await expect(row(page, TENET)).toBeVisible();
  await expect(row(page, TENET).locator(".bdg.dn")).toHaveText("dropped");
  expect(await ours(page, "details.stopped")).toEqual([TENET]);
});

test("Mark S2 watched marks Andor's season 2 with an Undo toast, and Undo puts it back (AC-2)", ONCE, async ({ page }) => {
  await page.goto("/watch/status");
  const mark = row(page, ANDOR).getByRole("button", { name: "Mark S2 watched, Andor" });
  await hydrated(mark);
  await mark.click();
  await expect(page.locator(".toast")).toContainText("Andor S2 watched");
  await expect.poll(() => db((sql) => sql`SELECT status FROM season_status WHERE season_id = ${`${ANDOR}-s2`}`))
    .toEqual([{ status: "watched" }]);
  await expect(row(page, ANDOR).locator(".row-sub")).toHaveText("S3 next · 2 of 3 seasons · Disney+");
  await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
  // Season 2 had no status row: Undo leaves it unwatched, and its watch is out of the log.
  await expect.poll(() => db((sql) => sql`SELECT count(*)::int AS n FROM season_status
    WHERE season_id = ${`${ANDOR}-s2`} AND status = 'watched'`)).toEqual([{ n: 0 }]);
  expect(await db((sql) => sql`SELECT count(*)::int AS n FROM watch_events WHERE season_id = ${`${ANDOR}-s2`}`)).toEqual([{ n: 0 }]);
  await expect(row(page, ANDOR).locator(".row-sub")).toHaveText("S2 next · 1 of 3 seasons · Disney+");
});

// 6.106 (TASK-418): with the keyboard, a row that leaves hands focus to the next row's mark, else the one before,
// else the tab; Undo gives it back.

const markAndor = (page: Page, n: number) => row(page, ANDOR).getByRole("button", { name: `Mark S${n} watched, Andor` });
const markSinners = (page: Page) => row(page, SINNERS).getByRole("button", { name: "Mark watched, Sinners" });

/** A press made with the keyboard: `locator.click()` is a mouse press, which moves no focus. */
async function press(page: Page, button: Locator) {
  await hydrated(button);
  await button.focus();
  await page.keyboard.press("Enter");
}

test("marking a season keeps focus on the row's button, and a row that leaves hands it to the row before; Undo returns it (6.106, AC-1)", ONCE, async ({ page }) => {
  await page.goto("/watch/status");
  await press(page, markAndor(page, 2));
  await expect(markAndor(page, 3)).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(markAndor(page, 2)).toBeFocused();

  // Sinners leaves. The row after it, Severance, has no button, so focus goes to the one before.
  await press(page, markSinners(page));
  await expect(row(page, SINNERS)).toHaveCount(0);
  await expect(markAndor(page, 2)).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(markSinners(page)).toBeFocused();
});

test("the last button on In flight hands focus to the tab (6.106, AC-1)", ONCE, async ({ page }) => {
  await db((sql) => sql`DELETE FROM titles WHERE id = ${ANDOR}`);
  await page.goto("/watch/status");
  await press(page, markSinners(page));
  await expect(row(page, SINNERS)).toHaveCount(0);
  await expect(page.getByRole("tab", { name: /^In flight/ })).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(markSinners(page)).toBeFocused();
});

test("a held Enter marks one row only (6.106)", ONCE, async ({ page }) => {
  let posts = 0;
  page.on("request", (r) => { if (r.method() === "POST" && r.url().includes("/api/watch/status")) posts++; });
  await page.goto("/watch/status");
  await hydrated(markSinners(page));
  await markSinners(page).focus();
  await page.keyboard.down("Enter");
  await expect(row(page, SINNERS)).toHaveCount(0);
  // Still held: Playwright sends this as a repeat, onto the row focus moved to.
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(markAndor(page, 2)).toBeFocused();
  expect(posts).toBe(1);
});

test("a refused mark leaves focus on the button pressed (6.106, AC-3)", ONCE, async ({ page }) => {
  await page.goto("/watch/status");
  await page.route("**/api/watch/status", (route) => route.abort());
  await press(page, markSinners(page));
  await expect(page.locator(".toast")).toContainText("Sinners");
  await expect(page.locator(".toast").getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(markSinners(page)).toBeFocused();
});

test("a mouse press on a row that leaves scrolls nothing and shows no focus ring (6.106, AC-4)", ONCE, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 400 });
  await page.goto("/watch/status");
  await hydrated(markSinners(page));
  // A long tail, so losing a row can't move the page by itself.
  await page.addStyleTag({ content: "main{padding-bottom:1200px}" });
  await markSinners(page).evaluate((el) => el.scrollIntoView({ block: "center" }));
  const at = await page.evaluate(() => scrollY);
  await markSinners(page).click();
  await expect(row(page, SINNERS)).toHaveCount(0);
  expect(await page.evaluate(() => scrollY)).toBe(at);
  // Nothing takes focus, so nothing can show a ring.
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  expect(await page.evaluate(() => document.querySelector(":focus-visible")?.outerHTML ?? null)).toBeNull();
});

/** Puts `markup` in place of `selector` once the page has hydrated: a state the shared database can't produce. */
async function swap(page: Page, selector: string, markup: string) {
  await hydrated(page.getByRole("tab").first());
  await page.evaluate(([sel, m]) => { document.querySelector(sel)!.outerHTML = m; }, [selector, markup] as const);
}

const EMPTY = {
  inFlight: { watching: [], films: [], waiting: [] }, next: { rows: [], genres: [] }, done: { done: [], stopped: [] },
  filter: {}, imageBase: "https://image.tmdb.org/t/p/",
};

test("the floor at every width, light and dark: real tabs, named controls at size, axe and contrast clean, nothing --danger; every tab's empty slate, the loading and the error state (AC-4, AC-5)", ONCE, async ({ page }, info) => {
  const danger = async () => {
    const hit = await tokenColour(page, "--danger");
    return page.evaluate((c) => [...document.querySelectorAll("main, main *")].filter((el) => {
      const cs = getComputedStyle(el);
      return [cs.color, cs.backgroundColor, cs.borderTopColor].includes(c) && cs.display !== "none";
    }).map((el) => el.className), hit);
  };
  for (const [width, height] of VIEWPORTS) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: "light" });
    for (const tab of ["inflight", "next", "done"] as const) {
      await page.goto(`/watch/status?tab=${tab}`);
      await hydrated(page.getByRole("tab", { selected: true }));
      if (tab === "done") await page.locator("details.stopped summary").click();
      await expect(page.getByRole("tab")).toHaveCount(3);
      await expect(page.getByRole("tab", { selected: true })).toHaveAttribute("aria-controls", "status-panel");
      // Every control in main is a real button or link with a name, 44px on a phone and 24px from 768 (a title's
      // link in its text, 24px everywhere: the floor for a link in text).
      const min = width < 768 ? 44 : 24;
      const controls = await page.locator("main").locator("button, a, summary").evaluateAll((els) => els
        .filter((el) => el.getClientRects().length > 0)
        .map((el) => ({
          name: (el.getAttribute("aria-label") ?? el.textContent ?? "").trim(),
          height: el.getBoundingClientRect().height,
          text: el.matches(".book-link, [role=tab]"),
        })));
      expect(controls.length, `${tab} at ${width}px`).toBeGreaterThan(3);
      for (const c of controls) {
        expect(c.name, `a control on ${tab} at ${width}px has a name`).not.toBe("");
        expect(c.height, `${c.name} on ${tab} at ${width}px`).toBeGreaterThanOrEqual(c.text ? 24 : min);
      }
      if (tab === "next") {
        for (const chip of await page.getByRole("group", { name: "Genre" }).getByRole("link").all()) {
          expect((await chip.boundingBox())!.height, `a genre chip at ${width}px`).toBeGreaterThanOrEqual(24);
        }
      }
      await expectNoHorizontalScroll(page);
      expect(await danger(), `${tab} at ${width}px`).toEqual([]);
      if (width === 360 || width === 768 || width === 1280) {
        await expectNoAxeViolations(page, AXE);
        expect(await contrastFailures(page), `${tab} at ${width}px`).toEqual([]);
      }
      // `screenshot` writes the dark theme beside the light one.
      await screenshot(page, info, `watch-status-${tab}-${width}`);
    }
  }

  // Each tab's empty slate: one title, its reason, one primary action (B11–B13), clean in both themes.
  for (const [width, height] of [[360, 780], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    for (const tab of ["inflight", "next", "done"] as const) {
      await page.goto(`/watch/status?tab=${tab}`);
      await swap(page, "#status-panel", `<div id="status-panel" role="tabpanel" aria-labelledby="tab-${tab}">${
        renderToStaticMarkup(createElement(WatchStatusPanel, { ...EMPTY, tab }))}</div>`);
      await expect(panel(page).locator(".slate")).toHaveCount(1);
      await expect(panel(page).locator(".slate .btn")).toHaveCount(1);
      await expectNoAxeViolations(page, AXE);
      expect(await contrastFailures(page), `${tab} empty at ${width}px`).toEqual([]);
      await screenshot(page, info, `watch-status-${tab}-empty-${width}`);
    }

    // The loading skeleton, and the watch segment's error state: a neutral line and a real Try again, never red.
    await page.goto("/watch/status");
    await swap(page, "main", renderToStaticMarkup(createElement(StatusLoading)));
    await expect(page.locator("main[aria-busy=true] .sk-tabs")).toBeVisible();
    await screenshot(page, info, `watch-status-loading-${width}`);
    await page.goto("/watch/status");
    await swap(page, "main", renderToStaticMarkup(WatchError({ error: new Error("boom"), reset: () => {} })));
    await expect(page.locator("main").getByRole("alert")).toHaveText("× Couldn't load your films and shows.");
    await expect(page.getByRole("button", { name: "Try again", exact: true })).toBeVisible();
    expect(await danger(), `error at ${width}px`).toEqual([]);
    await screenshot(page, info, `watch-status-error-${width}`);
  }
});
