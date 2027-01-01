// @area: watch
// Task 8.7, part 2 of 3 (TASK-196, F-53; D-40, D-179, D-180, D-216, FP-D12; frames B1–B6 and B27 in
// design/MR-B1-Watch-dashboard-1.dc.html): /watch as the dashboard in a real browser, on the TEST database. The
// roadmap Check's browser clauses: a show with season 1 watched and season 2 watching is in Now once and not in
// Up next, a show with every season watched in neither, the genre chip narrows Up next without reordering it,
// a show untouched for 29 days is under Paused in grey and one touched yesterday is not (AC-1). Mark S2 watched
// marks the season with an Undo toast (AC-2); Start S3 and a film's Start navigate and write nothing (AC-3); the
// list is /watch/list (AC-4); the floor at every width, light and dark, with the loading and error states
// (AC-5). The reads are test/watch-dashboard.test.ts's (TASK-195). Task 8.7, part 3 of 3 (TASK-197; D-179, MR-D10):
// Position, *Where you are*, reads 7 of 14 for the seeded Star Wars franchise, marks Andor and wears the franchise's
// hue (AC-1, AC-2), draws one rail for a show in no franchise (AC-3), and joins the floor (AC-5). Each test sets
// its own widths and themes, so each runs once, at w390-light.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, type Page } from "@playwright/test";
import WatchError from "../../src/app/watch/error";
import WatchLoading from "../../src/app/watch/loading";
import { today } from "../../src/lib/finish-date";
import { testSql, type TestSql } from "../db";
import { STAR_WARS, daysBefore, film, season, seedStarWars, show } from "../watch-fixtures";
import {
  colouredWith, contrastFailures, expectNoAxeViolations, expectNoDanger, expectNoHorizontalScroll, hydrated, screenshot, tokenColour,
} from "./helpers";

const ONCE = { tag: "@at-w390-light" };
const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria",
  "target-size", "heading-order", "label-content-name-mismatch", "list", "listitem",
];
/** ui.viewports in .claude/kit.json. */
const VIEWPORTS = [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]] as const;

// Fixtures, not the frames' data (D-7).
const ANDOR = "tv-872001";      // season 1 watched, season 2 watching since three days ago: Now
const FINISHED = "tv-872002";   // every season watched, today: neither Now nor Up next
const EXPANSE = "tv-872003";    // season 3 watching, untouched for 29 days: Paused
const LOST = "tv-872004";       // seasons 1 and 2 watched ten days ago, none under way: Up next, Start S3
const ROBOT = "tv-872005";      // season 1 watched yesterday: Up next, not Paused
const DUNE = "movie-872006";    // to watch: Up next, Start
const ARRIVAL = "movie-872007"; // to watch: Up next
const SEEN = "movie-872008";    // watched twice, today: only the year's counts have it
const TITLES = [ANDOR, FINISHED, EXPANSE, LOST, ROBOT, DUNE, ARRIVAL, SEEN];
/** Up next, oldest added first (D-179); the Drama chip leaves Dune out and the rest in that order. */
const UP_NEXT = [LOST, DUNE, ROBOT, ARRIVAL];
const DRAMA = [LOST, ROBOT, ARRIVAL];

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
  const day = today();
  const ago = (n: number) => daysBefore(day, n);
  await db(async (sql) => {
    await show(sql, ANDOR, 2, { name: "Andor", network: "Disney+", year: 2022, added: ago(90), genres: ["Drama"] });
    await season(sql, ANDOR, 1, "watched", { watched: ago(5) });
    await season(sql, ANDOR, 2, "watching", { started: ago(3) });
    await show(sql, FINISHED, 3, { name: "Fleabag", year: 2016, added: ago(80), genres: ["Drama"] });
    for (const n of [1, 2, 3]) await season(sql, FINISHED, n, "watched", { watched: day });
    await show(sql, EXPANSE, 4, { name: "The Expanse", network: "Prime Video", year: 2015, added: ago(70), genres: ["Drama"] });
    await season(sql, EXPANSE, 1, "watched", { watched: ago(60) });
    await season(sql, EXPANSE, 2, "watched", { watched: ago(45) });
    await season(sql, EXPANSE, 3, "watching", { started: ago(29) });
    await show(sql, LOST, 4, { name: "Lost", network: "ABC", year: 2004, added: ago(60), genres: ["Drama"] });
    await season(sql, LOST, 1, "watched", { watched: ago(12) });
    await season(sql, LOST, 2, "watched", { watched: ago(10) });
    await film(sql, DUNE, { name: "Dune: Part Two", year: 2024, added: ago(50), genres: ["Science Fiction"] });
    await show(sql, ROBOT, 4, { name: "Mr. Robot", network: "USA", year: 2015, added: ago(40), genres: ["Drama"] });
    await season(sql, ROBOT, 1, "watched", { watched: ago(1) });
    await film(sql, ARRIVAL, { name: "Arrival", year: 2016, added: ago(20), genres: ["Science Fiction", "Drama"] });
    await film(sql, SEEN, { name: "Paddington 2", year: 2017, added: ago(95), status: "watched", watched: [day, day] });
  });
}

test.beforeEach(seed);
test.afterAll(clean);

const nowSlot = (page: Page) => page.locator('[data-slot="now"]');
const nextSlot = (page: Page) => page.locator('[data-slot="next"]');
const pausedSlot = (page: Page) => page.locator('[data-slot="situation"]');
const positionSlot = (page: Page) => page.locator('[data-slot="position"]');
/** Up next's cards that are this spec's, in the order drawn. */
const cards = (page: Page) => nextSlot(page).locator(".card").evaluateAll(
  (els, ours) => els.map((el) => el.getAttribute("data-title-id")!).filter((id) => ours.includes(id)), TITLES);
const thumbPrimary = (page: Page) => page.locator(".actionbar > :first-child");
const toast = (page: Page) => page.locator(".toast");

test("a show mid-way is in Now once and not in Up next; a show with every season watched is in neither (AC-1)", ONCE, async ({ page }) => {
  await page.goto("/watch");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Watch");
  await expect(page.locator(".dash-lede")).toHaveText(/^Season 2 of Andor, started \d{1,2} [A-Z][a-z]{2}( \d{4})?\.$/);
  const hero = nowSlot(page);
  await expect(hero.locator(".now-name")).toHaveText("Andor");
  await expect(hero.locator(".watch-unit")).toHaveText("Season S2");
  await expect(hero.locator(".watch-facts")).toHaveText("Disney+ · 8 episodes · 2023");
  await expect(hero.locator(".watch-progress")).toContainText("1 of 2 seasons watched");
  // Once: the hero is Andor, and no Also line repeats it. Its *Where to watch* line also opens its sheet (task 8.9,
  // TASK-205; B1), and Andor's US snapshot has never been taken.
  await expect(hero.locator(`a[href="/watch/title/${ANDOR}"]:not(.where-hero)`)).toHaveCount(1);
  await expect(hero.locator(`a.where-hero[href="/watch/title/${ANDOR}"]`)).toHaveText("Where to watch: Not checked yet");
  await expect(hero.locator(".watch-also-row")).toHaveCount(0);

  expect(await cards(page)).toEqual(UP_NEXT);
  await expect(nextSlot(page).locator(`[data-title-id="${ANDOR}"]`)).toHaveCount(0);
  // Fleabag, every season watched, is nowhere on the dashboard's slots.
  await expect(page.locator(`main [href="/watch/title/${FINISHED}"], main [data-title-id="${FINISHED}"]`)).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("Fleabag");
  // The rollup: three counts, this year's. Today's watches alone make 2 films, 3 seasons and 1 show finished, so the
  // three differ on any day of the year; the other seasons watched count while their day is in this year.
  const day = today();
  const earlier = [5, 60, 45, 12, 10, 1].filter((n) => daysBefore(day, n).slice(0, 4) === day.slice(0, 4)).length;
  await expect(page.locator(".watch-year dt")).toHaveText(["films", "seasons", "show finished"]);
  await expect(page.locator(".watch-year dd")).toHaveText(["2", String(3 + earlier), "1"]);
});

test("the genre chip narrows Up next without reordering it, and All · Film · TV narrows it by kind (AC-1)", ONCE, async ({ page }) => {
  await page.goto("/watch");
  expect(await cards(page)).toEqual(UP_NEXT);
  const genre = page.getByRole("group", { name: "Genre" });
  await genre.getByRole("link", { name: "Drama", exact: true }).click();
  await expect(page).toHaveURL(/\/watch\?genre=Drama$/);
  await expect(genre.getByRole("link", { name: "Drama", exact: true })).toHaveAttribute("aria-current", "true");
  await expect.poll(() => cards(page)).toEqual(DRAMA);
  // The chip again takes it off.
  await genre.getByRole("link", { name: "Drama", exact: true }).click();
  await expect(page).toHaveURL(/\/watch$/);
  await expect.poll(() => cards(page)).toEqual(UP_NEXT);

  const kinds = page.getByRole("group", { name: "Film or TV" });
  await expect(kinds.getByRole("link")).toHaveText(["All", "Film", "TV"]);
  await kinds.getByRole("link", { name: "TV", exact: true }).click();
  await expect(page).toHaveURL(/\/watch\?kind=tv$/);
  await expect.poll(() => cards(page)).toEqual([LOST, ROBOT]);
  await kinds.getByRole("link", { name: "Film", exact: true }).click();
  await expect.poll(() => cards(page)).toEqual([DUNE, ARRIVAL]);
  // No stored order, so no Reorder (D-179).
  await expect(nextSlot(page).getByRole("link", { name: "Reorder" })).toHaveCount(0);
});

test("a show untouched for 29 days is under Paused in grey, and one touched yesterday is not (AC-1)", ONCE, async ({ page }) => {
  await page.goto("/watch");
  const paused = pausedSlot(page);
  await expect(paused.getByRole("heading", { name: "Paused" })).toBeVisible();
  await expect(paused.locator(`.paused-row[data-title-id="${EXPANSE}"]`)).toHaveCount(1);
  await expect(paused.locator(`.paused-row[data-title-id="${EXPANSE}"] .paused-sub`)).toHaveText(/^S3 · last watched \d{1,2} [A-Z][a-z]{2}( \d{4})?$/);
  await expect(paused.locator(`[data-title-id="${ROBOT}"]`)).toHaveCount(0);
  await expect(paused).toContainText("Still here when you want them.");
  // Paused is in neither Now nor Up next (D-216 (2)), and Mr. Robot, touched yesterday, is waiting in Up next.
  await expect(nowSlot(page)).not.toContainText("The Expanse");
  await expect(nextSlot(page).locator(`[data-title-id="${EXPANSE}"]`)).toHaveCount(0);
  await expect(nextSlot(page).locator(`[data-title-id="${ROBOT}"]`)).toHaveCount(1);
  // Grey: no colour with a meaning anywhere in the slot, in either theme, and no nudge (no verb at all).
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const token of ["--ready", "--blocked", "--danger", "--brand"]) {
      expect(await colouredWith(page, '[data-slot="situation"]', token), `${scheme} ${token}`).toEqual([]);
    }
  }
  await expect(paused.getByRole("button")).toHaveCount(0);
});

test("Mark S2 watched marks Andor's season 2 with an Undo toast, and Undo puts it back (AC-2)", ONCE, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/watch");
  const verb = thumbPrimary(page);
  await expect(verb).toHaveText("Mark S2 watched");
  await hydrated(verb);
  await verb.click();
  await expect(toast(page)).toContainText("Andor S2 watched");
  await expect.poll(() => db((sql) => sql`SELECT status FROM season_status WHERE season_id = ${`${ANDOR}-s2`}`))
    .toEqual([{ status: "watched" }]);
  // Andor is finished: it leaves Now, and Up next's first is the bar's verb.
  await expect(nowSlot(page).locator(".now-name")).toHaveText("Nothing under way");
  await expect(thumbPrimary(page)).toHaveText("Start S3");

  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => db((sql) => sql`SELECT status FROM season_status WHERE season_id = ${`${ANDOR}-s2`}`))
    .toEqual([{ status: "watching" }]);
  expect(await db((sql) => sql`SELECT count(*)::int AS n FROM watch_events WHERE season_id = ${`${ANDOR}-s2`}`)).toEqual([{ n: 0 }]);
  await expect(nowSlot(page).locator(".now-name")).toHaveText("Andor");
  await expect(thumbPrimary(page)).toHaveText("Mark S2 watched");
});

test("an Also line's own mark marks its season, with Undo (AC-2)", ONCE, async ({ page }) => {
  // Mr. Robot's season 2 started today: it leads Now, and Andor is its Also line.
  await db((sql) => sql`INSERT INTO season_status (season_id, status, started_on) VALUES (${`${ROBOT}-s2`}, 'watching', ${today()})`);
  await page.goto("/watch");
  await expect(nowSlot(page).locator(".now-name")).toHaveText("Mr. Robot");
  const also = nowSlot(page).getByRole("button", { name: "Mark S2 watched, Andor" });
  await hydrated(also);
  await also.click();
  await expect(toast(page)).toContainText("Andor S2 watched");
  await expect.poll(() => db((sql) => sql`SELECT status FROM season_status WHERE season_id = ${`${ANDOR}-s2`}`))
    .toEqual([{ status: "watched" }]);
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => db((sql) => sql`SELECT status FROM season_status WHERE season_id = ${`${ANDOR}-s2`}`))
    .toEqual([{ status: "watching" }]);
});

test("an Also line marked with the keyboard hands focus to the page's heading, and Undo returns it (6.106, AC-1)", ONCE, async ({ page }) => {
  await db((sql) => sql`INSERT INTO season_status (season_id, status, started_on) VALUES (${`${ROBOT}-s2`}, 'watching', ${today()})`);
  await page.goto("/watch");
  await expect(nowSlot(page).locator(".now-name")).toHaveText("Mr. Robot");
  const also = nowSlot(page).getByRole("button", { name: "Mark S2 watched, Andor" });
  await hydrated(also);
  await also.focus();
  await page.keyboard.press("Enter");
  // Andor's two seasons are watched, so its line goes, and there is no other.
  await expect(also).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(also).toBeFocused();
});

// The bar below 1024px and the page header from there draw the same verb: each hands on for itself.
for (const [width, verbs] of [[390, ".actionbar"], [1280, ".headverbs"]] as const) {
  test(`marking the last title in Now from ${verbs} with the keyboard goes to the heading, and Undo returns (6.106, AC-1)`, ONCE, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/watch");
    const mark = page.locator(verbs).getByRole("button", { name: "Mark S2 watched" });
    await hydrated(mark);
    await mark.focus();
    await page.keyboard.press("Enter");
    await expect(nowSlot(page).locator(".now-name")).toHaveText("Nothing under way");
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    await page.keyboard.press("Control+z");
    await expect(mark).toBeFocused();
  });
}

test("Start S3 opens Lost's season 3 and writes nothing; a film's Start opens its sheet (AC-3)", ONCE, async ({ page }) => {
  const writes: string[] = [];
  page.on("request", (r) => { if (r.method() !== "GET") writes.push(`${r.method()} ${r.url()}`); });
  const before = await db((sql) => sql`SELECT season_id, status FROM season_status ss JOIN seasons s ON s.id = ss.season_id
    WHERE s.title_id = ANY(${TITLES}::text[]) ORDER BY season_id`);

  // A phone: Start S3 opens the season's own sheet over the dashboard (task 8.4, TASK-192), never the show's.
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/watch");
  const start = nextSlot(page).getByRole("link", { name: "Start S3, Lost" });
  await expect(start).toHaveText("Start S3");
  await hydrated(start);
  await start.click();
  await expect(page).toHaveURL(new RegExp(`/watch/title/${LOST}/season/3$`));
  const season = page.getByRole("dialog");
  await expect(season.getByRole("heading", { level: 2, name: "Season 3" })).toBeVisible();
  // The sheet opened on the season, so ‹ Lost is a push (one hop): the show's sheet, in the same dialog.
  const back = season.getByRole("link", { name: "Back to Lost" });
  await expect(back).toHaveAttribute("href", `/watch/title/${LOST}`);
  await back.click();
  await expect(page).toHaveURL(new RegExp(`/watch/title/${LOST}$`));
  await expect(season.getByRole("heading", { level: 2, name: "Lost" })).toBeVisible();
  // A close from there is one step to the dashboard, past both entries the sheet made.
  await page.keyboard.press("Escape");
  await expect(season).toBeHidden();
  await expect(page).toHaveURL(/\/watch$/);

  await page.goto("/watch");
  const dune = nextSlot(page).getByRole("link", { name: "Start, Dune: Part Two" });
  await expect(dune).toHaveText("Start");
  await hydrated(dune);
  await dune.click();
  await expect(page).toHaveURL(new RegExp(`/watch/title/${DUNE}$`));
  await expect(page.getByRole("heading", { name: "Dune: Part Two" })).toBeVisible();

  expect(writes).toEqual([]);
  expect(await db((sql) => sql`SELECT season_id, status FROM season_status ss JOIN seasons s ON s.id = ss.season_id
    WHERE s.title_id = ANY(${TITLES}::text[]) ORDER BY season_id`)).toEqual(before);
  expect(await db((sql) => sql`SELECT count(*)::int AS n FROM title_status WHERE title_id = ${DUNE}`)).toEqual([{ n: 0 }]);
});

// The seeded franchise's ids (test/watch-fixtures.ts): its films and shows, gone with the franchise after the test.
const STAR_WARS_TITLES = [...Array.from({ length: 12 }, (_, i) => `movie-${9001 + i}`), "tv-9011", STAR_WARS.andor, "tv-9014"];
const cleanStarWars = () => db(async (sql) => {
  await sql`DELETE FROM franchises WHERE id = ${STAR_WARS.id}`;
  await sql`DELETE FROM titles WHERE id = ANY(${STAR_WARS_TITLES}::text[])`;
});

test("Position: the franchise rail renders 7 of 14 for a seeded Star Wars franchise, marks Andor, and carries the franchise's hue (TASK-197 AC-1, AC-2, AC-5)", ONCE, async ({ page }, info) => {
  // Star Wars' Andor alone in Now: this spec's own Andor goes, so the hero is the seeded one.
  await clean();
  await cleanStarWars();
  await db((sql) => seedStarWars(sql, today()));
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/watch");
    await expect(nowSlot(page).locator(".now-name")).toHaveText("Andor");
    const card = positionSlot(page).locator(".pos-card");
    await expect(positionSlot(page).getByRole("heading", { level: 2 })).toHaveText("Where you are");
    await expect(card).toHaveAttribute("data-rails", "2");
    await expect(card.locator(".pos-kick")).toHaveText("Franchise · release order");
    await expect(card.locator(".pos-unit")).toHaveText("seasons");
    // The ladder: the count as text, never the fill alone.
    await expect(card.locator(".pos-ladder li")).toHaveText([
      "FRANCHISE Star Wars · 7 of 14 watched", "SHOW Andor · season 2 of 2",
    ]);
    // The coarse rail: 14 titles in release order, a screen reader's list; 7 watched; Andor the head, half filled.
    const fran = card.getByRole("list", { name: "Star Wars in release order" });
    await expect(fran.getByRole("listitem")).toHaveCount(STAR_WARS.total);
    await expect(fran.locator(".pos-cell.r")).toHaveCount(STAR_WARS.watched);
    await expect(fran.locator("[data-head]")).toHaveCount(1);
    const head = fran.getByRole("listitem").nth(12);
    await expect(head).toHaveAttribute("data-head", "true");
    await expect(head).toHaveText("Andor, watching now, 1 of 2 seasons watched");
    await expect(fran.getByRole("listitem").first()).toHaveText("A New Hope, watched");
    await expect(fran.getByRole("listitem").nth(6)).toHaveText("The Force Awakens, not watched");
    // Laid out by allocate() once measured: a film one unit, Andor two, The Mandalorian three.
    await expect(fran).toHaveAttribute("data-measured", "");
    const w = async (n: number) => (await fran.getByRole("listitem").nth(n).boundingBox())!.width;
    const [film1, mando, andor] = [await w(0), await w(10), await w(12)];
    expect(andor).toBeGreaterThan(film1 + 1);
    expect(mando).toBeGreaterThan(andor + 1);
    const fill = (await head.locator("i").boundingBox())!;
    expect(Math.abs(fill.width - andor / 2)).toBeLessThanOrEqual(1);
    // The bracket runs from Andor's cell down to the whole show rail.
    await expect(card.locator(".pos-bracket polygon")).toHaveCount(1);
    // The show rail: its seasons, S1 watched, S2 under way.
    const seasons = card.getByRole("list", { name: "Andor, its seasons" }).getByRole("listitem");
    await expect(seasons).toHaveText(["S1Season 1, watched", "S2Season 2, watching"]);
    await expect(seasons.nth(0)).toHaveClass(/\br\b/);
    await expect(seasons.nth(1)).toHaveAttribute("data-head", "true");
    // The stripe and the swatch are the franchise's hue (hue 3: --t3), the same colour the franchise has everywhere.
    const hue = await tokenColour(page, "--t3");
    for (const part of [".pos-stripe", ".pos-swatch"]) {
      expect(await card.locator(part).evaluate((el) => getComputedStyle(el).backgroundColor), part).toBe(hue);
    }
    // The floor, with the two rails drawn: axe and contrast in both themes, then the card at every width.
    await expectNoAxeViolations(page, AXE);
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      expect(await contrastFailures(page), `390px ${scheme}`).toEqual([]);
    }
    await page.emulateMedia({ colorScheme: "light" });
    // Reduced motion has nothing to stop: no part of the card animates or transitions, in either preference.
    const moving = () => card.evaluate((root) => [root, ...root.querySelectorAll("*")].filter((el) => {
      const cs = getComputedStyle(el);
      return cs.animationName !== "none" || cs.transitionDuration.split(",").some((d) => parseFloat(d) > 0);
    }).map((el) => `${el.tagName.toLowerCase()}.${el.getAttribute("class") ?? ""}`));
    expect(await moving()).toEqual([]);
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(await moving()).toEqual([]);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    for (const [width, height] of VIEWPORTS) {
      await page.setViewportSize({ width, height });
      await expectNoHorizontalScroll(page);
      await expect.poll(async () => Math.round((await fran.boundingBox())!.width) - Math.round(
        (await card.getByRole("list", { name: "Andor, its seasons" }).boundingBox())!.width), { message: `rails at ${width}px` }).toBe(0);
      await screenshot(page, info, `watch-position-franchise-${width}`);
    }
  } finally {
    await cleanStarWars();
  }
});

test("Position: a show in no franchise draws one rail of its seasons and no franchise heading (TASK-197 AC-3)", ONCE, async ({ page }) => {
  await page.goto("/watch");
  const card = positionSlot(page).locator(".pos-card");
  await expect(card).toHaveAttribute("data-rails", "1");
  await expect(card.locator(".pos-rail")).toHaveCount(1);
  await expect(card.locator('[data-rail="fran"], .pos-bracket, .pos-stripe, .pos-swatch')).toHaveCount(0);
  await expect(card).not.toContainText("Franchise");
  await expect(card.locator(".pos-kick")).toHaveText("Andor · seasons");
  await expect(card.getByRole("list", { name: "Andor, its seasons" }).getByRole("listitem"))
    .toHaveText(["S1Season 1, watched", "S2Season 2, watching"]);
  await expect(card.locator(".pos-ladder li")).toHaveText(["SHOW Andor · season 2 of 2", "FRAN In no franchise"]);
  // The kick already says *seasons*: the badge isn't read twice. At 360px the ladder's count stays on one line.
  await expect(card.locator(".pos-unit")).toHaveAttribute("aria-hidden", "true");
  await page.setViewportSize({ width: 360, height: 780 });
  for (const count of await card.locator(".pos-ladder .mono").all()) {
    // A long name (Breaking Bad at 360px) wrapped *season 1 of / 5*; the count is never broken.
    expect(await count.evaluate((el) => getComputedStyle(el).whiteSpace), await count.innerText()).toBe("nowrap");
    // One line: an inline box over two lines spans both (the ladder's line is 18px).
    expect((await count.boundingBox())!.height, await count.innerText()).toBeLessThan(24);
  }
  // Position follows Up next (now → next → position, D-179), and the situation follows it.
  const order = await page.locator("[data-slot]").evaluateAll((els) => els.map((el) => el.getAttribute("data-slot")));
  expect(order.slice(0, 3)).toEqual(["now", "next", "position"]);
});

test("/watch/list is the list, with its filters, and every link to it goes there (AC-4)", ONCE, async ({ page }) => {
  await page.goto("/watch");
  // The nav's List item, and Up next's *All N*, open /watch/list.
  await expect(page.locator(`a[href="/watch/list"]:visible`).first()).toBeVisible();
  await nextSlot(page).getByRole("link", { name: /^Oldest added first · All \d+$/ }).click();
  await expect(page).toHaveURL(/\/watch\/list$/);
  await expect(page.locator(`.title-row[data-title-id="${LOST}"]`)).toBeVisible();
  await expect(page.locator(".watch-filters")).toBeVisible();
  // Every filter link stays on the list.
  const hrefs = await page.locator(".watch-filters a").evaluateAll((els) => els.map((el) => el.getAttribute("href")!));
  expect(hrefs.length).toBeGreaterThan(2);
  for (const href of hrefs) expect(href).toMatch(/^\/watch\/list(\?|$)/);
  await page.getByRole("group", { name: "Film or TV" }).getByRole("link", { name: "TV", exact: true }).click();
  await expect(page).toHaveURL(/\/watch\/list\?kind=tv$/);
  await expect(page.locator(`.title-row[data-title-id="${DUNE}"]`)).toHaveCount(0);
});

test("the dashboard meets the floor at every width, light and dark: named verbs, 44px in the bar, axe and contrast clean, nothing --danger (AC-5)", ONCE, async ({ page }, info) => {
  // Mr. Robot under way too, so the hero has an Also line to measure.
  await db((sql) => sql`INSERT INTO season_status (season_id, status, started_on) VALUES (${`${ROBOT}-s2`}, 'watching', ${today()})`);
  for (const [width, height] of VIEWPORTS) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/watch");
    await hydrated(page.getByRole("button", { name: "Mark S2 watched, Andor" }));
    const desk = width >= 1024;
    // The verbs: the bottom bar below 1024px, the header from it (D-33); each named, the bar's 44px.
    const verbs = page.locator(desk ? ".headverbs > *" : ".actionbar > *");
    // The header is the bar reversed, primary last (D-25, STYLE_GUIDE §14.6).
    await expect(verbs).toHaveText(desk ? ["+ Add", "Mark S2 watched"] : ["Mark S2 watched", "+ Add"]);
    for (const v of await verbs.all()) {
      const box = (await v.boundingBox())!;
      if (!desk) expect(box.height, `bar verb at ${width}px`).toBeGreaterThanOrEqual(44);
      expect(["BUTTON", "A"]).toContain(await v.evaluate((el) => el.tagName));
    }
    // Every control in main is a real button or link with a name, and none is under the floor's size.
    const min = width < 768 ? 44 : 24;
    const controls = await page.locator("main").locator("button, a").evaluateAll((els) => els
      .filter((el) => el.getClientRects().length > 0)
      .map((el) => ({
        name: (el.getAttribute("aria-label") ?? el.textContent ?? "").trim(),
        height: el.getBoundingClientRect().height,
        // A title's name, in its text (the hero's, a card's, an Also line's, a Paused row's): 24px, the floor for a link in text.
        text: el.matches(".card-link, .now-name a, .watch-also-name, .paused-name, .pos-name, .tmdb-credit a"),
      })));
    expect(controls.length).toBeGreaterThan(10);
    for (const c of controls) {
      expect(c.name, `a control at ${width}px has a name`).not.toBe("");
      expect(c.height, `${c.name} at ${width}px`).toBeGreaterThanOrEqual(c.text ? 24 : min);
    }
    await expectNoHorizontalScroll(page);
    await expectNoDanger(page);
    if (width === 360 || width === 768 || width === 1280) {
      await expectNoAxeViolations(page, AXE);
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        expect(await contrastFailures(page), `${width}px ${scheme}`).toEqual([]);
        await expectNoDanger(page);
      }
      await page.emulateMedia({ colorScheme: "light" });
      await page.reload();
      await expect(nowSlot(page).locator(".now-name")).toHaveText("Mr. Robot");
    }
    // `screenshot` writes the dark theme beside the light one.
    await screenshot(page, info, `watch-dashboard-${width}`);
  }
});

/** Puts `markup` where the page's <main> is: a state the shared database can't produce on demand. */
async function swapMain(page: Page, markup: string) {
  // After hydration: a swap before it is a mismatch, and React draws its own tree over it. Up next's first Start
  // is drawn at every width (the thumb bar is hidden from 1024px).
  await hydrated(nextSlot(page).locator(".start").first());
  await page.evaluate((m) => { document.querySelector("main")!.outerHTML = m; }, markup);
}

test("the loading skeleton holds the hero's still and the shelf at their loaded size, and stops moving under reduced motion (AC-5)", ONCE, async ({ page }, info) => {
  for (const [width, height] of [[360, 780], [768, 1024], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/watch");
    await expect(nowSlot(page).locator(".watch-still")).toBeVisible();
    const loaded = (await nowSlot(page).locator(".watch-still").boundingBox())!;
    await swapMain(page, renderToStaticMarkup(createElement(WatchLoading)));
    await expect(page.locator("main[aria-busy=true]")).toBeVisible();
    const sk = (await page.locator(".sk-now .watch-still").boundingBox())!;
    expect(Math.abs(sk.width - loaded.width), `still width at ${width}px`).toBeLessThanOrEqual(2);
    expect(Math.abs(sk.height - loaded.height), `still height at ${width}px`).toBeLessThanOrEqual(2);
    await expect(page.locator("main .shelf .card").first()).toBeVisible();
    await screenshot(page, info, `watch-dashboard-loading-${width}`);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/watch");
  await swapMain(page, renderToStaticMarkup(createElement(WatchLoading)));
  const moving = await page.locator("main .sk").evaluateAll((els) => els.map((el) => getComputedStyle(el).animationName).filter((n) => n !== "none"));
  expect(moving).toEqual([]);
});

test("the error state: a neutral line and a real Try again, never red (AC-5)", ONCE, async ({ page }, info) => {
  for (const [width, height] of [[360, 780], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/watch");
    await swapMain(page, renderToStaticMarkup(WatchError({ error: new Error("boom"), retry: () => {} })));
    await expect(page.locator("main").getByRole("alert")).toHaveText("× Couldn't load your films and shows.");
    await expect(page.getByRole("button", { name: "Try again", exact: true })).toBeVisible();
    await expectNoAxeViolations(page, AXE);
    expect(await contrastFailures(page), `${width}px`).toEqual([]);
    await expectNoDanger(page);
    await screenshot(page, info, `watch-dashboard-error-${width}`);
  }
});

test("with nothing tracked, /watch is the first run (B27): the search at full width and Save to inbox, never a no-items slate (AC-5)", ONCE, async ({ page }, info) => {
  await clean();
  const tracked = await db((sql) => sql`SELECT count(*)::int AS n FROM titles WHERE deleted_at IS NULL`);
  test.skip(tracked[0].n > 0, "another fixture tracks a title, so this database can't show the first run");
  for (const [width, height] of [[360, 780], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/watch");
    await expect(page.getByRole("searchbox", { name: "Find a film or a show" })).toBeVisible();
    await expect(page.getByText("Films and shows, by the season.")).toBeVisible();
    await expect(page.locator('[data-slot="now"], [data-slot="next"]')).toHaveCount(0);
    await expect(page.locator(width < 1024 ? ".actionbar > *" : ".headverbs > *")).toHaveText(["Save to inbox"]);
    await screenshot(page, info, `watch-dashboard-first-run-${width}`);
  }
});
