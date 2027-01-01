// @area: books
// Task 5.22 (TASK-169): the plan opens on the quarter you're in. In the year you're in, the quarter you're
// in comes first, then the later ones; the quarters already over fold under *Earlier this year*, a closed
// button that opens them in order, with aria-expanded following and focus staying on it. Next year is
// Q1–Q4 as before. The server's clock can't be fixed from a browser run, so this reads the real Eastern day
// (today()); test/plan-page.test.tsx renders the page at 2026-12-01, 2027-05-10 and 2027-02-10, the roadmap
// Check's day and AC-2's two cases. In Q1 nothing is over and no button is drawn, which this checks too.
//
// One book is made in this year's Q1 under an *e2e-pq-* id, so a quarter opened inside the group has a row
// to show, and is removed after each test.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { today } from "../../src/lib/finish-date";
import { closedUntil, opensLabel } from "../../src/lib/plan-open";
import { testSql } from "../db";
import { expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot } from "./helpers";

// Sets its own viewport: runs once, in w390-light.
const ONCE = { tag: "@at-w390-light" };

const AXE = [
  "button-name", "link-name", "target-size", "color-contrast", "aria-allowed-attr", "aria-valid-attr-value", "aria-hidden-focus",
  "duplicate-id-aria", "heading-order", "landmark-unique", "list", "listitem",
];

const DAY = today();
const THIS_YEAR = Number(DAY.slice(0, 4));
const THIS_QUARTER = Math.floor((Number(DAY.slice(5, 7)) - 1) / 3) + 1;
const NEXT_YEAR = THIS_YEAR + 1;
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const period = (y: number, n: number) => `${y}-Q${n}`;
const BOOK = { id: "e2e-pq-earlier", title: "Earlier Quarter Book" };
/** A book planned in next year's Q2 before it closed (task 5.34: it stays where it is). */
const HELD = { id: "e2e-pq-held", title: "Held Over Quarter Book" };

async function withSql<T>(work: (sql: ReturnType<typeof testSql>) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

const clean = () => withSql(async (sql) => { await sql`DELETE FROM books WHERE id LIKE 'e2e-pq-%'`; });
test.beforeEach(clean);
test.afterEach(clean);

async function seedQ1() {
  await withSql(async (sql) => {
    await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${BOOK.id}, ${BOOK.title}, 90000, 'stated')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${BOOK.id}, 'to_read')`;
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${BOOK.id}, ${period(THIS_YEAR, 1)}, 1)`;
  });
}

async function open(page: Page, url: string) {
  await page.goto(url);
  // The loading skeletons stream first and are swapped out: the page is what is left when none is busy.
  await page.locator('.planrail[role="group"]').waitFor();
  await expect(page.locator("main[aria-busy]")).toHaveCount(0);
  // The header's Plan Y… is on every year's page; an open quarter may not be (an empty one not open yet is a row, task 5.34).
  await hydrated(page.locator(".plan-head-acts button").first());
}

/** The quarters in the order the page draws them: those ahead, then those inside *Earlier this year*. */
async function drawn(page: Page) {
  return page.locator(".plan-quarters [data-period]").evaluateAll((els) => ({
    ahead: els.filter((el) => !el.closest(".plan-earlier")).map((el) => el.getAttribute("data-period")),
    earlier: els.filter((el) => el.closest(".plan-earlier")).map((el) => el.getAttribute("data-period")),
  }));
}

for (const [width, height] of [[390, 844], [1280, 800]]) {
  test(`at ${width}px this year opens on the quarter you're in, the ones over behind a closed Earlier this year (AC-1, AC-2, AC-4)`, ONCE, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await open(page, "/books/plan");
    const before = range(1, THIS_QUARTER - 1).map((n) => period(THIS_YEAR, n));
    expect(await drawn(page)).toEqual({ ahead: range(THIS_QUARTER, 4).map((n) => period(THIS_YEAR, n)), earlier: before });
    await expect(page.locator(".plan-open")).toHaveAttribute("data-period", period(THIS_YEAR, THIS_QUARTER));

    const earlier = page.getByRole("button", { name: "Earlier this year" });
    if (THIS_QUARTER === 1) {
      // Nothing of this year is over yet: no group is drawn.
      await expect(earlier).toHaveCount(0);
      await expectNoAxeViolations(page, AXE, "main");
      return;
    }

    // Closed on load: the quarters over are not shown, and the button says so.
    await expect(earlier).toHaveAttribute("aria-expanded", "false");
    for (const p of before) await expect(page.locator(`button.plan-sum[data-period="${p}"]`)).toBeHidden();
    expect((await earlier.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expectNoAxeViolations(page, AXE, "main");
    await expectNoHorizontalScroll(page);

    // Opening it shows them in order, and focus stays on the button.
    await earlier.click();
    await expect(earlier).toHaveAttribute("aria-expanded", "true");
    await expect(earlier).toBeFocused();
    // A useId id is not always a valid CSS #id: match it as an attribute.
    const shown = page.locator(`[id="${await earlier.getAttribute("aria-controls")}"] button.plan-sum`);
    await expect(shown).toHaveCount(before.length);
    for (const [i, p] of before.entries()) {
      await expect(shown.nth(i)).toBeVisible();
      await expect(shown.nth(i)).toHaveAttribute("data-period", p);
    }
    await expectNoAxeViolations(page, AXE, "main");
    await expectNoHorizontalScroll(page);
    await screenshot(page, info, `plan-earlier-open-${width}`);

    // From the keyboard it closes again, focus still on it.
    await earlier.press("Enter");
    await expect(earlier).toHaveAttribute("aria-expanded", "false");
    await expect(earlier).toBeFocused();
    for (const p of before) await expect(page.locator(`button.plan-sum[data-period="${p}"]`)).toBeHidden();
    await screenshot(page, info, `plan-earlier-closed-${width}`);
  });

  // Task 5.34, part 3 of 4 (TASK-211, AC-1, AC-3): next year's quarters not open yet are drawn closed. One holding
  // nothing is a row reading *Opens …* with nothing to press; one holding a book planned before lists it, with no Plan
  // this quarter…. Q3 is closed on every day (12 weeks at most is under a quarter); Q1 is open in its last two weeks.
  test(`at ${width}px next year is Q1–Q4 in order, with no Earlier this year, and each quarter not open yet drawn closed (AC-1; TASK-211 AC-1, AC-3)`, ONCE, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await withSql(async (sql) => {
      await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${HELD.id}, ${HELD.title}, 90000, 'stated')`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${HELD.id}, 'to_read')`;
      await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${HELD.id}, ${period(NEXT_YEAR, 2)},
        (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${period(NEXT_YEAR, 2)}))`;
    });
    await open(page, `/books/plan?year=${NEXT_YEAR}`);
    expect(await drawn(page)).toEqual({ ahead: range(1, 4).map((n) => period(NEXT_YEAR, n)), earlier: [] });
    await expect(page.getByRole("button", { name: "Earlier this year" })).toHaveCount(0);

    const weeks = await withSql(async (sql) =>
      (await sql<{ w: number }[]>`SELECT plan_opens_weeks AS w FROM reading_settings WHERE user_id = ${E2E_USER}`)[0]?.w ?? 2);
    const q3 = period(NEXT_YEAR, 3);
    const opens = closedUntil(q3, DAY, weeks)!;
    // An empty Q3 is a row reading Opens …: not a button, no Plan this quarter…, and Suggest never names it.
    const row = page.locator(`.plan-sum-row[data-closed="true"]:has([data-period="${q3}"])`);
    await expect(row).toHaveText(`Q3 ${NEXT_YEAR}Opens ${opensLabel(opens)}`);
    await expect(row.locator("button, a")).toHaveCount(0);
    await expect(page.locator(`button.plan-this[data-plan-target="${q3}"]`)).toHaveCount(0);
    await expect(page.locator(`button.plan-suggest[data-plan-target="${q3}"]`)).toHaveCount(0);
    // Q2 holds a book planned before it closed: its row opens to list it, with Opens … where Plan this quarter… was.
    const q2 = period(NEXT_YEAR, 2);
    const sum = page.locator(`button.plan-sum[data-period="${q2}"]`);
    await sum.click();
    const opened = page.locator(`.plan-open[data-period="${q2}"]`);
    await expect(opened.locator(".plan-row .row-title")).toContainText([HELD.title]);
    await expect(opened.locator("button.plan-this")).toHaveCount(0);
    await expect(opened.locator(".plan-this-closed")).toHaveText(`Opens ${opensLabel(closedUntil(q2, DAY, weeks)!)}`);

    // Grey, never red; axe finds nothing; no sideways scroll.
    const danger = await page.evaluate(() => {
      const probe = document.createElement("i");
      probe.style.color = "var(--danger)";
      document.body.append(probe);
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    });
    const painted = await page.locator(".plan-quarters, .plan-quarters *, .planrail, .planrail *").evaluateAll((els) =>
      els.flatMap((el) => { const s = getComputedStyle(el); return [s.color, s.backgroundColor, s.borderTopColor]; }));
    expect(painted).not.toContain(danger);
    await expectNoAxeViolations(page, AXE, "main");
    await expectNoHorizontalScroll(page);
    await screenshot(page, info, `plan-closed-quarters-${width}`);
  });
}

test("a quarter inside Earlier this year opens as any quarter row does (AC-3)", ONCE, async ({ page }) => {
  test.skip(THIS_QUARTER === 1, "in Q1 no quarter of this year is over");
  await seedQ1();
  await open(page, "/books/plan");
  // On load the quarter you're in is the one open.
  await expect(page.locator(".plan-open")).toHaveAttribute("data-period", period(THIS_YEAR, THIS_QUARTER));

  const earlier = page.getByRole("button", { name: "Earlier this year" });
  await earlier.click();
  const q1 = page.locator(`button.plan-sum[data-period="${period(THIS_YEAR, 1)}"]`);
  await expect(q1).toContainText("1 book");
  await q1.click();

  // Q1 opens in place, inside the group: its heading takes focus, its row has Move, and it offers Plan this quarter….
  const opened = page.locator(`.plan-earlier .plan-open[data-period="${period(THIS_YEAR, 1)}"]`);
  await expect(opened).toBeVisible();
  await expect(opened.locator("h2")).toBeFocused();
  await expect(opened.locator(".plan-row .row-title")).toHaveText([BOOK.title]);
  await expect(opened.getByRole("button", { name: `Move ${BOOK.title}` })).toBeVisible();
  await expect(opened.locator("button.plan-this")).toHaveAttribute("data-plan-target", period(THIS_YEAR, 1));
  // The quarter you're in is a summary row now, first among those ahead.
  await expect(page.locator(`button.plan-sum[data-period="${period(THIS_YEAR, THIS_QUARTER)}"]`)).toHaveAttribute("aria-expanded", "false");
  expect((await drawn(page)).ahead[0]).toBe(period(THIS_YEAR, THIS_QUARTER));
  await expect(earlier).toHaveAttribute("aria-expanded", "true");
  await expectNoAxeViolations(page, AXE, "main");
});

// The UX floor's screenshots (AC-4): the page at each ui.viewports width, the group closed, then open.
test("screenshots at every viewport width, Earlier this year closed and open (AC-4)", ONCE, async ({ page }, info) => {
  await open(page, "/books/plan");
  const earlier = page.getByRole("button", { name: "Earlier this year" });
  for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    await expectNoHorizontalScroll(page);
    await screenshot(page, info, `plan-quarters-${width}`);
    if (THIS_QUARTER > 1) {
      if (width < 1024) expect((await earlier.boundingBox())!.height, `${width}px`).toBeGreaterThanOrEqual(44);
      await earlier.click();
      await expect(earlier).toHaveAttribute("aria-expanded", "true");
      await screenshot(page, info, `plan-quarters-${width}-open`);
      await earlier.click();
      await expect(earlier).toHaveAttribute("aria-expanded", "false");
    }
  }
});

// --- 6.106 (TASK-420): with the keyboard, a book moved out of a quarter hands focus on; Undo gives it back ---

const MOVED = [
  { id: "e2e-pq-move-1", title: "Moved Book One" },
  { id: "e2e-pq-move-2", title: "Moved Book Two" },
  { id: "e2e-pq-move-3", title: "Moved Book Three" },
];
const [ONE, TWO, THREE] = MOVED.map((b) => b.title);
/** Next year's Q3: not open on any day, so it lists only what was planned there before. */
const LATER = period(NEXT_YEAR, 3);

const planIn = (books: typeof MOVED, into: string) => withSql(async (sql) => {
  for (const b of books) {
    await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${b.id}, ${b.title}, 90000, 'stated')`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${b.id}, 'to_read')`;
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${b.id}, ${into},
      (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${into}))`;
  }
});

/** A press made with the keyboard: `locator.click()` is a mouse press, which moves no focus. */
async function press(page: Page, button: Locator) {
  await hydrated(button);
  await button.focus();
  await page.keyboard.press("Enter");
}

const move = (page: Page, title: string) => page.getByRole("button", { name: `Move ${title}`, exact: true });

/** *Move* on a row, all by the keyboard, through its sheet: to Someday, or to the quarter you're in. */
async function moveByKeys(page: Page, title: string, to: "someday" | "now") {
  await press(page, move(page, title));
  const sheet = page.getByRole("dialog", { name: title });
  if (to === "someday") {
    await press(page, sheet.getByRole("button", { name: "Someday", exact: true }));
    await press(page, sheet.getByRole("button", { name: "Move to Someday", exact: true }));
  } else {
    await press(page, sheet.getByRole("button", { name: new RegExp(`^${THIS_YEAR}`) }));
    await press(page, sheet.getByRole("group", { name: `Quarter of ${THIS_YEAR}` })
      .getByRole("button", { name: new RegExp(`^Q${THIS_QUARTER}`) }));
    await press(page, sheet.getByRole("button", { name: `Move to Q${THIS_QUARTER} ${THIS_YEAR}`, exact: true }));
  }
  await expect(sheet).toHaveCount(0);
}

/** Next year's plan with its Q3 opened. */
async function openLater(page: Page) {
  await open(page, `/books/plan?year=${NEXT_YEAR}`);
  await page.locator(`button.plan-sum[data-period="${LATER}"]`).click();
  await expect(page.locator(`.plan-open[data-period="${LATER}"] .plan-row`)).not.toHaveCount(0);
}

test("6.106 AC-3, AC-1: a moved book hands focus to the next Move in the quarter it left, then the one before, then the heading; Undo returns it", ONCE, async ({ page }) => {
  await planIn(MOVED, LATER);
  await openLater(page);

  await moveByKeys(page, ONE, "now");
  await expect(move(page, TWO)).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(move(page, ONE)).toBeFocused();

  await moveByKeys(page, THREE, "someday");
  await expect(move(page, TWO)).toBeFocused();
  await moveByKeys(page, TWO, "someday");
  await expect(move(page, ONE)).toBeFocused();
  // The last one out: a quarter not open yet is then a plain row with no heading of its own.
  await moveByKeys(page, ONE, "someday");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(move(page, ONE)).toBeFocused();
});

test("6.106 AC-1: the last book of the quarter you're in hands focus to its heading, and Undo returns it", ONCE, async ({ page }) => {
  await planIn(MOVED.slice(0, 1), period(THIS_YEAR, THIS_QUARTER));
  await open(page, "/books/plan");
  await moveByKeys(page, ONE, "someday");
  await expect(page.locator(".plan-open h2")).toBeFocused();
  // Undo by the other route: F6 to the toast's Undo (D-116).
  await page.keyboard.press("F6");
  await expect(page.locator(".toast button:focus")).toHaveText("Undo");
  await page.keyboard.press("Enter");
  await expect(move(page, ONE)).toBeFocused();
});

test("6.106 AC-3: the next Move keeps focus when the move, or the page read after it, answers late", ONCE, async ({ page }) => {
  await planIn(MOVED, LATER);
  await openLater(page);
  const late = () => new Promise((resolve) => setTimeout(resolve, 400));

  await page.route("**/api/plan", async (route) => {
    if (route.request().method() === "POST") await late();
    await route.continue();
  });
  await moveByKeys(page, ONE, "now");
  await expect(move(page, TWO)).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(move(page, ONE)).toBeFocused();
  await page.unroute("**/api/plan");

  await page.route((url) => url.pathname === "/books/plan", async (route) => {
    if (route.request().headers().rsc) await late();
    await route.continue();
  });
  await moveByKeys(page, ONE, "now");
  await expect(move(page, TWO)).toBeFocused();
});

test("6.106 AC-6: the Move focus is handed to, at every width, light and dark", ONCE, async ({ page }, info) => {
  for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]]) {
    await clean();
    await planIn(MOVED, LATER);
    await page.setViewportSize({ width, height });
    await openLater(page);
    // From 1024px the window holds the whole page: a full-page shot of a taller one redraws the rail (TASK-419).
    if (width >= 1024) {
      await page.setViewportSize({ width, height: await page.evaluate(() => document.documentElement.scrollHeight + 200) });
    }
    await moveByKeys(page, ONE, "someday");
    await expect(move(page, TWO)).toBeFocused();
    await expect(move(page, TWO)).not.toHaveCSS("box-shadow", "none");
    await screenshot(page, info, `6.106-plan-handed-on-${width}`);
  }
});
