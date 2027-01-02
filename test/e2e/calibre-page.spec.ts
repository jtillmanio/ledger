// @area: books
// Task 4.4 part 3 (D-133): the *Calibre* page and the books dashboard's stale-sync line in a real
// browser. The page lists the sync runs newest first and opens the newest; a run's details show each
// change by book; *Not in Calibre* lists a book with no Calibre id and Settings links to the page.
// The dashboard says *Calibre last synced N days ago* at 8 days and not at 7 or 6, in --muted and
// never --danger, and links to the page. The UX floor (design § 10): the empty, loading and error
// states drawn, named controls, 44px summaries, contrast in both themes, axe, no sideways scroll, and
// the screenshots at 360, 834 and 1280px light and dark and the dashboard's line at every feel-pass
// width with reduced motion and reduced transparency (D-40). Task 4.6 (D-87, D-89): the newest run's
// waiting near spelling carries *Merge* and *Keep separate*; a press reads *Merged* or *Kept separate*,
// both buttons stay, and a failed press is a grey line that leaves the entry waiting.
//
// The log is the whole table, so each test seeds its own runs and deletes every `calibre_syncs` row
// after, and the e2e suite runs one worker: no other spec's dashboard meets a stale run.
import { expect, test, type Page } from "@playwright/test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import CalibreError from "../../src/app/settings/calibre/error";
import Loading from "../../src/app/settings/calibre/loading";
import type { SyncReport } from "../../src/db/calibre-sync";
import { today } from "../../src/lib/finish-date";
import { testSql, type TestSql } from "../db";
import {
  FLOOR, computedStyle, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, tokenColour,
} from "./helpers";

test.describe.configure({ mode: "serial" });

// Sets its own viewport and theme: runs once, in w390-light.
const ONCE = { tag: "@at-w390-light" };
const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria",
  "target-size", "heading-order", "landmark-one-main", "page-has-heading-one", "list", "listitem",
];

const LOOSE = "E2E Calibre Loose Book";
/**
 * A moment `n` Eastern days ago at noon-ish Eastern (17:00Z is 12 or 1 p.m. there): its Eastern day is today − n.
 * Today is read when the run is seeded, not when the spec loads: a worker that loads at 23:58 Eastern and seeds after
 * midnight would otherwise write a run a day older than the page counts it (main's CI, 2026-12-09: "9 days ago").
 */
const daysAgo = (n: number) => new Date(Date.parse(`${today()}T17:00:00Z`) - n * 86_400_000).toISOString();

const report = (over: Partial<SyncReport> = {}): SyncReport => ({
  in: [], out: [], waiting: [], gone: [], skipped: [], skippedColumns: [], notes: [], ...over,
});
const NOTHING = report();
const CHANGED = report({
  in: [{
    kind: "updated", calibreId: 9001, bookId: "e2e-cal-b1", title: "E2E Calibre Renamed",
    changes: [{ field: "title", from: "E2E Calibre Old Name", to: "E2E Calibre Renamed" }, { field: "word count", from: 90000, to: 112000 }],
  }],
  out: [{ calibreId: 9001, bookId: "e2e-cal-b1", title: "E2E Calibre Renamed", column: "#date_read", from: "2026-03-01", to: "2026-03-17" }],
  waiting: [{ kind: "near spelling", calibreId: 9002, title: "E2E Calibre Piranesi!", author: "E2E Susanna Clarke", bookId: "e2e-cal-b2", bookTitle: "E2E Calibre Piranesi" }],
});
/** The newest run in the decide tests: a near spelling to decide, and a second Calibre book that has no answer in the app. */
const WAITING = report({
  waiting: [
    { kind: "near spelling", calibreId: 9002, title: "E2E Calibre Piranesi!", author: "E2E Susanna Clarke", bookId: "e2e-cal-b2", bookTitle: "E2E Calibre Piranesi" },
    { kind: "two calibre books", calibreId: 9007, title: "E2E Calibre Elantris", author: "E2E Brandon Sanderson", bookId: "e2e-cal-b7", bookTitle: "E2E Calibre Elantris" },
  ],
});
const FRESH = report({
  in: [{ kind: "created", calibreId: 9003, bookId: "e2e-cal-b3", title: "E2E Calibre Gideon", changes: [{ field: "status", from: null, to: "unlisted" }] }],
  gone: [{ bookId: "e2e-cal-b4", title: "E2E Calibre Vanished", calibreId: 9004 }],
  skippedColumns: ["#date_read"],
  skipped: [{ reason: "comic", calibreId: 9005, title: "E2E Calibre Saga #1" }],
});

async function withSql<T>(work: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

/** Replaces the whole log with these runs, oldest first. */
const seedRuns = (...runs: [string, SyncReport][]) => withSql(async (sql) => {
  await sql`DELETE FROM calibre_syncs`;
  for (const [at, r] of runs) await sql`INSERT INTO calibre_syncs (ran_at, report) VALUES (${at}, ${sql.json(r as never)})`;
});

const threeRuns = () => seedRuns([daysAgo(20), NOTHING], [daysAgo(10), CHANGED], [daysAgo(1), FRESH]);

const clean = () => withSql(async (sql) => {
  await sql`DELETE FROM calibre_syncs`;
  await sql`DELETE FROM calibre_decisions`;
  await sql`DELETE FROM books WHERE id LIKE 'e2e-cal-%'`;
  await sql`DELETE FROM authors WHERE id LIKE 'e2e-cal-%'`;
});

test.beforeEach(clean);
test.afterAll(clean);

const looseBook = () => withSql(async (sql) => {
  await sql`INSERT INTO books (id, title) VALUES ('e2e-cal-loose', ${LOOSE})`;
});

async function open(page: Page, path = "/settings/calibre") {
  await page.goto(path);
  await expect(page.locator("h1").first()).toBeVisible();
}

/** React has hydrated the page's navigation: markup swapped in before then is thrown away when it does. */
const hydratedShell = (page: Page) =>
  hydrated(page.locator('.bar a[href="/settings"], .rail a[href="/settings"], .side a[href="/settings"]').locator("visible=true").first());

const summaries = (page: Page) => page.locator(".calibre .crun > summary");

test("lists the runs newest first with counts, the newest open, and each change by book (AC-1, AC-2)", async ({ page }) => {
  await threeRuns();
  await open(page);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("h1")).toHaveText("Calibre");
  const runs = page.locator(".cruns > .crun");
  await expect(runs).toHaveCount(3);
  // Newest first: the day-old run's counts, then the ten-day-old, then the twenty-day-old.
  await expect(runs.nth(0).locator("summary .ccounts")).toHaveText("1 in · 0 out · 0 waiting");
  await expect(runs.nth(1).locator("summary .ccounts")).toHaveText("1 in · 1 out · 1 waiting");
  await expect(runs.nth(2).locator("summary .ccounts")).toHaveText("0 in · 0 out · 0 waiting");
  await expect(runs.nth(0).locator("summary .cwhen")).toHaveText(/ · \d{1,2}:\d{2} (AM|PM)$/);
  // The newest is open, the others closed.
  await expect(runs.nth(0)).toHaveAttribute("open", "");
  await expect(runs.nth(1)).not.toHaveAttribute("open", "");
  await expect(runs.nth(0)).toContainText("E2E Calibre Gideon");
  await expect(runs.nth(0)).toContainText("E2E Calibre Vanished");
  await expect(runs.nth(0)).toContainText("Skipped columns (missing, or held until books move to Ledger)");
  // Opening the second shows what came in and went out by book, and what waits.
  await runs.nth(1).locator("summary").click();
  await expect(runs.nth(1)).toContainText("E2E Calibre Renamed");
  await expect(runs.nth(1)).toContainText("E2E Calibre Old Name");
  await expect(runs.nth(1)).toContainText("112000");
  await expect(runs.nth(1)).toContainText("Date read");
  await expect(runs.nth(1)).toContainText("17 Mar");
  await expect(runs.nth(1)).toContainText("E2E Calibre Piranesi!");
  // The run that changed nothing says so.
  await runs.nth(2).locator("summary").click();
  await expect(runs.nth(2)).toContainText("Nothing changed.");
});

test("a run's details open and close from the keyboard with a named summary", FLOOR, async ({ page }) => {
  await threeRuns();
  await open(page);
  const back = page.locator("main").getByRole("link", { name: /Settings$/ });
  expect((await back.boundingBox())!.height, "the Settings link").toBeGreaterThanOrEqual(page.viewportSize()!.width < 768 ? 44 : 24);
  const second = summaries(page).nth(1);
  await second.focus();
  await expect(second).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".cruns > .crun").nth(1)).toHaveAttribute("open", "");
  await page.keyboard.press("Enter");
  await expect(page.locator(".cruns > .crun").nth(1)).not.toHaveAttribute("open", "");
});

test("Settings links to the Calibre page, and a book with no Calibre id is listed under Not in Calibre (AC-4)", async ({ page }) => {
  await looseBook();
  await open(page, "/settings");
  const link = page.getByRole("link", { name: /Calibre/ });
  await expect(link).toHaveAttribute("href", "/settings/calibre");
  await expect(link).toContainText("Not synced yet");
  await hydrated(link);
  await link.click();
  await expect(page).toHaveURL(/\/settings\/calibre$/);
  await expect(page.getByRole("heading", { level: 1, name: "Calibre" })).toBeVisible();
  const missing = page.locator('[data-section="not-in-calibre"]');
  await expect(missing).not.toHaveAttribute("open", "");
  await missing.locator("summary").click();
  await expect(missing).toContainText(LOOSE);
});

test("Settings says when it last synced", async ({ page }) => {
  await threeRuns();
  await open(page, "/settings");
  await expect(page.getByRole("link", { name: /Calibre/ })).toContainText(/Last synced \d{1,2} [A-Z][a-z]{2}/);
});

test("before any run: one panel, one line, no button, and the floor holds (AC-5)", FLOOR, async ({ page }, info) => {
  await open(page);
  const panel = page.locator(".cempty");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("No sync yet.");
  await expect(panel).toContainText("npm run calibre:sync");
  await expect(page.locator("main button")).toHaveCount(0);
  await expect(page.locator(".cruns")).toHaveCount(0);
  expect(await contrastFailures(page)).toEqual([]);
  await expectNoAxeViolations(page, AXE);
  await expectNoHorizontalScroll(page);
  await screenshot(page, info, "calibre-empty");
});

test("meets the floor with runs: 44px summaries, contrast in this theme, axe, no sideways scroll (AC-5)", FLOOR, async ({ page }, info) => {
  await threeRuns();
  await looseBook();
  await open(page);
  await page.locator(".cruns > .crun").nth(1).locator("summary").click();
  await page.locator('[data-section="not-in-calibre"] summary').click();
  const boxes = await summaries(page).evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
  expect(boxes.length).toBe(4);
  for (const box of boxes) {
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
  expect(await contrastFailures(page)).toEqual([]);
  await expectNoAxeViolations(page, AXE);
  await expectNoHorizontalScroll(page);
  await screenshot(page, info, "calibre-runs");
});

test("the Settings row is a 44px link with a name, and its link text has contrast (AC-4, AC-5)", FLOOR, async ({ page }) => {
  await open(page, "/settings");
  const box = (await page.getByRole("link", { name: /Calibre/ }).boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(await contrastFailures(page)).toEqual([]);
  await expectNoAxeViolations(page, AXE);
  await expectNoHorizontalScroll(page);
});

test("the loading state draws the loaded rows' size (AC-5)", ONCE, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await threeRuns();
  await looseBook();
  await open(page);
  await hydratedShell(page);
  // *Named differently* is a client list of its own: it hydrates after the shell, and would throw the skeleton away.
  await hydrated(page.locator("#named-differently"));
  const rows = ".calibre .crun > summary";
  const measure = (selector: string) => page.locator(selector).evaluateAll((els) =>
    els.map((el) => { const r = el.getBoundingClientRect(); return { width: r.width, height: r.height }; }));
  const loaded = await measure(rows);
  const skeleton = renderToStaticMarkup(createElement(Loading)).replace(/^<main[^>]*>|<\/main>$/g, "");
  await page.evaluate((html) => { document.querySelector("main")!.innerHTML = html; }, skeleton);
  const sk = await measure("main .crun .csum");
  expect(sk.length, "how many rows").toBe(loaded.length);
  sk.forEach((s, n) => {
    expect(Math.abs(s.width - loaded[n].width), `row ${n + 1} width`).toBeLessThanOrEqual(2);
    expect(Math.abs(s.height - loaded[n].height), `row ${n + 1} height (skeleton ${s.height}px, loaded ${loaded[n].height}px)`).toBeLessThanOrEqual(2);
  });
  expect(await page.locator("main .sk").count()).toBeGreaterThan(5);
  // 6.101: the back line's bar holds its place above the title on a tablet, and the phone has none.
  const bar = page.locator("main .cal-tablet .sk");
  await expect(bar).toBeHidden();
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(bar).toBeVisible();
  expect((await bar.boundingBox())!.y).toBeLessThan((await page.locator("main .sk-h1").boundingBox())!.y);
});

test("6.101: on a tablet ‹ Settings is above the title and opens Settings; elsewhere it is in the line under it", ONCE, async ({ page }) => {
  await threeRuns();
  await open(page);
  // A role query skips what `display:none` hides, so one is all there is.
  const links = page.locator("main").getByRole("link", { name: /Settings$/ });
  const lede = page.locator(".calibre .lede");
  for (const [width, height] of [[390, 844], [1280, 800], [768, 1024], [834, 1112]]) {
    const tablet = width >= 768 && width < 1024;
    await page.setViewportSize({ width, height });
    await expect(links, `${width}px`).toHaveCount(1);
    await expect(links, `${width}px`).toHaveAccessibleName(tablet ? "‹ Settings" : "Settings");
    const link = (await links.boundingBox())!;
    const title = (await page.locator("h1").boundingBox())!;
    if (tablet) expect(link.y + link.height, `${width}px: above the title`).toBeLessThanOrEqual(title.y);
    else expect(link.y, `${width}px: under the title`).toBeGreaterThan(title.y);
    await expect(lede, `${width}px`).toHaveText(tablet ? "Every sync run, newest first." : "Settings · every sync run, newest first", { useInnerText: true });
    await expectNoHorizontalScroll(page);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      expect(await contrastFailures(page), `${width}px ${colorScheme}`).toEqual([]);
      await expectNoAxeViolations(page, AXE);
    }
  }
  await page.setViewportSize({ width: 768, height: 1024 });
  await hydrated(links);
  await links.click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
});

test("6.101: at a fractional width too, as zoom gives, only one of the two back links is drawn", ONCE, async ({ page }) => {
  await open(page);
  // A viewport here is whole pixels, so the two rules' queries are read: one must be the other negated.
  const media = await page.evaluate(() => {
    const found: Record<string, string> = {};
    const walk = (rules: CSSRuleList, query: string) => {
      for (const rule of rules) {
        if (rule instanceof CSSStyleRule) found[rule.selectorText] = query;
        else if (rule instanceof CSSGroupingRule) walk(rule.cssRules, rule instanceof CSSMediaRule ? rule.media.mediaText : query);
      }
    };
    for (const sheet of document.styleSheets) walk(sheet.cssRules, "");
    return { tablet: found[".cal-tablet"], inline: found[".cal-inline"] };
  });
  expect(media.inline).toContain("768px");
  expect(media.tablet).toBe(`not all and ${media.inline}`);
});

test("the error state: a neutral line with a grey ×, a named Try again button, nothing red (AC-5)", ONCE, async ({ page }, info) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await open(page);
  await hydratedShell(page);
  await hydrated(page.locator("#named-differently"));
  const error = renderToStaticMarkup(createElement(CalibreError, { error: new Error("x"), retry: () => {} })).replace(/^<main[^>]*>|<\/main>$/g, "");
  await page.evaluate((html) => { document.querySelector("main")!.innerHTML = html; }, error);
  const line = page.locator(".cerror");
  await expect(line).toContainText("Couldn’t read the sync log.");
  const button = page.getByRole("button", { name: "Try again" });
  await expect(button).toBeVisible();
  expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const danger = await tokenColour(page, "--danger");
  const colours = await page.locator(".cerror, .cerror *").evaluateAll((els) =>
    els.flatMap((el) => { const s = getComputedStyle(el); return [s.color, s.backgroundColor, s.borderTopColor]; }));
  expect(colours).not.toContain(danger);
  expect(await contrastFailures(page)).toEqual([]);
  await expectNoAxeViolations(page, AXE);
  await screenshot(page, info, "calibre-error");
  // 6.101: a log that can't be read has the tablet's way back too.
  const back = page.locator("main").getByRole("link", { name: /Settings$/ });
  await expect(back).toHaveCount(0);
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(back).toHaveAccessibleName("‹ Settings");
  await expect(back).toHaveAttribute("href", "/settings");
  expect((await back.boundingBox())!.y).toBeLessThan((await page.locator("h1").boundingBox())!.y);
});

// ---- deciding a waiting near spelling (task 4.6) ------------------------------------------------

const MERGE_NAME = 'Merge "E2E Calibre Piranesi!" into E2E Calibre Piranesi';
const SEPARATE_NAME = 'Keep "E2E Calibre Piranesi!" separate';

const waitingBooks = () => withSql(async (sql) => {
  await sql`INSERT INTO books (id, title) VALUES ('e2e-cal-b2', 'E2E Calibre Piranesi'), ('e2e-cal-b7', 'E2E Calibre Elantris')`;
});
const decisionRows = () => withSql((sql) => sql`SELECT calibre_id, decision, book_id FROM calibre_decisions`);
const logOf = () => withSql((sql) => sql`SELECT report::text AS report FROM calibre_syncs ORDER BY id`);

async function openWaiting(page: Page) {
  await waitingBooks();
  await seedRuns([daysAgo(10), CHANGED], [daysAgo(1), WAITING]);
  await open(page);
  const merge = page.getByRole("button", { name: MERGE_NAME });
  const separate = page.getByRole("button", { name: SEPARATE_NAME });
  await hydrated(merge);
  return { merge, separate, status: page.locator(".cdecided") };
}

test("pressing Keep separate then Merge reads Kept separate then Merged, both buttons stay, and the log is untouched (AC-1, AC-3, AC-4)", async ({ page }) => {
  const { merge, separate, status } = await openWaiting(page);
  const before = await logOf();
  await expect(status).toHaveText("");
  await expect(merge).toHaveAttribute("aria-pressed", "false");
  await separate.click();
  await expect(status).toHaveText("Kept separate");
  await expect(separate).toHaveAttribute("aria-pressed", "true");
  await expect(merge).toHaveAttribute("aria-pressed", "false");
  expect(await decisionRows()).toEqual([{ calibre_id: 9002, decision: "separate", book_id: null }]);
  // The answer is stored, not remembered by the page: a reload reads it back.
  await page.reload();
  await expect(page.locator(".cdecided")).toHaveText("Kept separate");
  const again = page.getByRole("button", { name: MERGE_NAME });
  await hydrated(again);
  await again.click();
  await expect(page.locator(".cdecided")).toHaveText("Merged");
  await expect(page.getByRole("button", { name: SEPARATE_NAME })).toHaveAttribute("aria-pressed", "false");
  expect(await decisionRows()).toEqual([{ calibre_id: 9002, decision: "merge", book_id: "e2e-cal-b2" }]);
  expect(await logOf()).toEqual(before);
  // Only the near spelling has buttons: the second Calibre book is mended in Calibre, and the older run is text.
  await expect(page.locator(".cdecide")).toHaveCount(1);
  await expect(page.getByRole("button", { name: /^(Merge|Keep)/ })).toHaveCount(2);
});

test("a press that fails says so in a grey line and leaves the entry waiting (AC-4)", async ({ page }) => {
  const { merge, status } = await openWaiting(page);
  await page.route("**/api/calibre/decide", (route) => route.fulfill({ status: 400, contentType: "application/json", body: '{"error":"no such book to merge into"}' }));
  await merge.click();
  const alert = page.locator(".cdecide [role=alert]");
  await expect(alert).toContainText("Couldn't save that. It is still waiting.");
  await expect(status).toHaveText("");
  await expect(merge).toHaveAttribute("aria-pressed", "false");
  expect(await decisionRows()).toEqual([]);
  const danger = await tokenColour(page, "--danger");
  const colours = await alert.evaluate((el) => [el, ...el.querySelectorAll("*")].flatMap((e) => {
    const cs = getComputedStyle(e); return [cs.color, cs.backgroundColor, cs.borderTopColor];
  }));
  expect(colours).not.toContain(danger);
  // The next press tries again and clears the line.
  await page.unroute("**/api/calibre/decide");
  await merge.click();
  await expect(status).toHaveText("Merged");
  await expect(alert).toHaveCount(0);
});

test("a press in flight disables both buttons and says it is saving (AC-5)", async ({ page }) => {
  const { merge, separate, status } = await openWaiting(page);
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/calibre/decide", async (route) => { await held; await route.continue(); });
  await separate.click();
  await expect(separate).toHaveAttribute("aria-busy", "true");
  await expect(separate).toHaveAttribute("aria-disabled", "true");
  await expect(merge).toHaveAttribute("aria-disabled", "true");
  await expect(status).toHaveText("Saving…");
  release();
  await expect(status).toHaveText("Kept separate");
  await expect(separate).not.toHaveAttribute("aria-busy", "true");
  await expect(merge).not.toHaveAttribute("aria-disabled", "true");
});

test("the buttons are real, named, 44px on the phone, focusable and visibly focused; contrast, axe and no sideways scroll (AC-4, AC-5)", FLOOR, async ({ page }, info) => {
  const { merge, separate, status } = await openWaiting(page);
  const floor = page.viewportSize()!.width < 768 ? 44 : 24;
  for (const button of [merge, separate]) {
    expect(await button.evaluate((el) => el.tagName)).toBe("BUTTON");
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(floor);
    expect(box.width).toBeGreaterThanOrEqual(floor);
  }
  await merge.focus();
  await expect(merge).toBeFocused();
  const outline = await computedStyle(merge, ["outline-style", "outline-width"]);
  expect(outline["outline-style"], "a visible focus ring").not.toBe("none");
  expect(Number.parseFloat(outline["outline-width"])).toBeGreaterThan(0);
  await expectNoHorizontalScroll(page);
  expect(await contrastFailures(page)).toEqual([]);
  await expectNoAxeViolations(page, AXE);
  await separate.click();
  await expect(status).toHaveText("Kept separate");
  expect(await contrastFailures(page)).toEqual([]);
  await expectNoAxeViolations(page, AXE);
  await expectNoHorizontalScroll(page);
  await screenshot(page, info, "calibre-decide");
});

test("the waiting entries at 360, 834 and 1280px, light and dark, undecided and decided (AC-5)", ONCE, async ({ page }, info) => {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const [width, height] of [[360, 780], [834, 1112], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await clean();
      const { merge, separate, status } = await openWaiting(page);
      await expectNoHorizontalScroll(page);
      expect(await contrastFailures(page), `${width}px ${colorScheme} waiting`).toEqual([]);
      await screenshot(page, info, `calibre-waiting-${width}-${colorScheme}`);
      await separate.click();
      await expect(status).toHaveText("Kept separate");
      await expect(merge).toHaveAttribute("aria-pressed", "false");
      await expectNoHorizontalScroll(page);
      expect(await contrastFailures(page), `${width}px ${colorScheme} decided`).toEqual([]);
      await expectNoAxeViolations(page, AXE);
      await screenshot(page, info, `calibre-decided-${width}-${colorScheme}`);
    }
  }
});

// ---- the dashboard's line ----------------------------------------------------------------------

test("at 8 days the books dashboard says Calibre last synced 8 days ago, in --muted, and it links to the page (AC-3)", FLOOR, async ({ page }) => {
  await seedRuns([daysAgo(8), NOTHING]);
  await open(page, "/books");
  const line = page.locator(".sync-line");
  await expect(line).toHaveCount(1);
  await expect(line).toHaveText("Calibre last synced 8 days ago");
  const link = line.getByRole("link", { name: "Calibre last synced 8 days ago" });
  await expect(link).toHaveAttribute("href", "/settings/calibre");
  const muted = await tokenColour(page, "--muted");
  const danger = await tokenColour(page, "--danger");
  const style = await computedStyle(link, ["color"]);
  expect(style.color).toBe(muted);
  expect(style.color).not.toBe(danger);
  // 44px on the phone, 24px elsewhere (design § 10); the line itself stays where it was.
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(page.viewportSize()!.width < 768 ? 44 : 24);
  await hydrated(link);
  await link.click();
  await expect(page).toHaveURL(/\/settings\/calibre$/);
});

test("at 7 days and at 6 days, and before any run, the dashboard has no such line (AC-1, AC-3)", async ({ page }) => {
  for (const days of [7, 6]) {
    await seedRuns([daysAgo(days), NOTHING]);
    await open(page, "/books");
    await expect(page.locator("h1")).toHaveText("Books");
    await expect(page.getByText(/Calibre last synced/)).toHaveCount(0);
  }
  await clean();
  await open(page, "/books");
  await expect(page.getByText(/Calibre last synced/)).toHaveCount(0);
});

test("the line passes contrast and axe, and nothing red (AC-3, AC-5)", FLOOR, async ({ page }) => {
  await seedRuns([daysAgo(9), NOTHING]);
  await open(page, "/books");
  await expect(page.locator(".sync-line")).toBeVisible();
  expect(await contrastFailures(page)).toEqual([]);
  await expectNoAxeViolations(page, AXE.filter((r) => r !== "list" && r !== "listitem"));
  await expectNoHorizontalScroll(page);
});

// ---- a new author (task 4.6b) -------------------------------------------------------------------

/** A run that created two books: Gideon under an author the run created, the second under one the Ledger knew. */
const NEW_AUTHOR = report({
  in: [
    { kind: "created", calibreId: 9003, bookId: "e2e-cal-b3", title: "E2E Calibre Gideon", newAuthor: true, changes: [{ field: "status", from: null, to: "unlisted" }] },
    { kind: "created", calibreId: 9006, bookId: "e2e-cal-b6", title: "E2E Calibre Fifth Season", newAuthor: false, changes: [{ field: "status", from: null, to: "unlisted" }] },
  ],
});
const newAuthorBooks = () => withSql(async (sql) => {
  await sql`INSERT INTO authors (id, name) VALUES ('e2e-cal-a1', 'E2E Tamsyn Muir'), ('e2e-cal-a2', 'E2E N. K. Jemisin')`;
  await sql`INSERT INTO books (id, title, author_id, calibre_id) VALUES
    ('e2e-cal-b3', 'E2E Calibre Gideon', 'e2e-cal-a1', 9003), ('e2e-cal-b6', 'E2E Calibre Fifth Season', 'e2e-cal-a2', 9006)`;
});

const VIEWPORTS = [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]] as const;

test("marks new author beside the first book's author, not the second's: grey text, contrast and axe at 360px, every width light and dark (AC-1, AC-4)", ONCE, async ({ page }, info) => {
  await seedRuns([daysAgo(1), NEW_AUTHOR]);
  await newAuthorBooks();
  const book = (title: string) => page.locator(".cruns .cbooks li").filter({ hasText: title });
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const [width, height] of VIEWPORTS) {
      const at = `${width}px ${colorScheme}`;
      await page.setViewportSize({ width, height });
      await open(page);
      const mark = book("E2E Calibre Gideon").locator('[data-mark="new-author"]');
      await expect(mark, at).toBeVisible();
      await expect(mark, at).toHaveText("· new author");
      // Beside its author: the author's name comes straight before it.
      expect(await mark.evaluate((el) => el.previousElementSibling?.textContent?.trim()), at).toBe("· E2E Tamsyn Muir");
      await expect(book("E2E Calibre Fifth Season"), at).toContainText("E2E N. K. Jemisin");
      await expect(book("E2E Calibre Fifth Season").locator('[data-mark="new-author"]'), at).toHaveCount(0);
      // Its colour is the muted token: grey, never --danger, no hue of its own.
      const style = await computedStyle(mark, ["color"]);
      expect(style.color, at).toBe(await tokenColour(page, "--muted"));
      expect(style.color, at).not.toBe(await tokenColour(page, "--danger"));
      if (width === 360) {
        expect(await contrastFailures(page), at).toEqual([]);
        await expectNoAxeViolations(page, AXE);
      }
      await expectNoHorizontalScroll(page);
      await screenshot(page, info, `calibre-new-author-${width}-${colorScheme}`);
    }
  }
});

// ---- told when a source's name differs (task 5.56, TASK-290, D-251) -------------------------------

const MINE = { id: "e2e-cal-mine", title: "E2E Calibre Sorcerer's Stone", theirs: "E2E Calibre Philosopher's Stone" };
/** A book you named, that Calibre calls something else, and Hardcover too when asked. */
const nameBook = (hardcover = false) => withSql(async (sql) => {
  await sql`INSERT INTO books (id, title, title_by_hand) VALUES (${MINE.id}, ${MINE.title}, true)`;
  await sql`INSERT INTO book_source_names (book_id, source, title, author) VALUES (${MINE.id}, 'calibre', ${MINE.theirs}, '')`;
  if (hardcover) await sql`INSERT INTO book_source_names (book_id, source, title, author) VALUES (${MINE.id}, 'hardcover', 'E2E Calibre Hardcover Stone', '')`;
});
const namesRow = (page: Page) => page.locator("li.names-review");
const waitingCount = async (page: Page) => Number(await page.locator("h2", { hasText: "Unresolved" }).locator(".more").textContent());

test("the Inbox's Book names row opens the list; Keep mine on the last empties it and the row goes; Undo brings both back (5.56 AC-1, TASK-290 AC-3)", { tag: ["@at-w390-light", "@at-w1280-light"] }, async ({ page }) => {
  await nameBook();
  await open(page, "/inbox");
  await expect(namesRow(page)).toContainText("1 book is named differently in Calibre");
  const before = await waitingCount(page);
  await expectNoAxeViolations(page, AXE);
  const review = namesRow(page).getByRole("link", { name: "Review books named differently" });
  await hydrated(review);
  await review.click();
  await expect(page).toHaveURL(/\/settings\/calibre#named-differently$/);
  const heading = page.getByRole("heading", { name: /^Named differently/ });
  await expect(heading).toBeInViewport();
  const line = page.locator(`li[data-book="${MINE.id}"]`);
  await expect(line).toContainText(`Calibre calls this “${MINE.theirs}”`);
  await expectNoAxeViolations(page, AXE);

  const keep = line.getByRole("button", { name: `Keep mine, not Calibre's: ${MINE.title}` });
  await hydrated(keep);
  await keep.click();
  await expect(line).toHaveCount(0);
  await expect(page.getByText("No book is named differently.")).toBeVisible();
  await expect(heading).toBeFocused();
  await open(page, "/inbox");
  await expect(namesRow(page)).toHaveCount(0);
  expect(await waitingCount(page)).toBe(before - 1);

  // Kept and undone without leaving the page: the row is back.
  await withSql((sql) => sql`UPDATE book_source_names SET hidden = false WHERE book_id = ${MINE.id}`);
  await open(page);
  await hydrated(keep);
  await keep.click();
  await expect(line).toHaveCount(0);
  await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
  await expect(line).toBeVisible();
  await open(page, "/inbox");
  await expect(namesRow(page)).toBeVisible();
  expect(await waitingCount(page)).toBe(before);
});

test("the row, the list and the sheet's lines meet the UX floor at every width, light and dark: 44px verbs, grey, contrast, axe, screenshots (TASK-290 AC-5)", ONCE, async ({ page }, info) => {
  await nameBook(true);
  for (const [name, path, scope] of [
    ["inbox", "/inbox", ".names-review"], ["list", "/settings/calibre#named-differently", ".names"], ["sheet", `/book/${MINE.id}`, ".detail"],
  ] as const) {
    await open(page, path);
    const at = page.locator(scope);
    await hydratedShell(page);
    if (name !== "inbox") {
      await expect(at.locator(".source-line")).toHaveCount(2);
      // Streamed in hidden first: shown and live before anything is measured.
      await expect(at.locator(".source-line").last()).toBeVisible();
      await hydrated(at.locator(".source-line button").last());
    }
    for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]] as const) {
      const where = `${name} ${width}px`;
      await page.setViewportSize({ width, height });
      const controls = name === "inbox" ? at.locator("a") : at.locator(".source-line button");
      expect(await controls.count(), where).toBe(name === "inbox" ? 1 : 4);
      for (const c of await controls.all()) {
        const box = (await c.boundingBox())!;
        expect(Math.min(box.width, box.height), where).toBeGreaterThanOrEqual(width < 768 ? 44 : 24);
        const style = await computedStyle(c, ["background-color", "color", "border-color"]);
        for (const token of ["--danger", "--danger-soft"]) expect(Object.values(style), where).not.toContain(await tokenColour(page, token));
      }
      await expectNoHorizontalScroll(page);
      await controls.first().scrollIntoViewIfNeeded();
      // This test is pinned to one project, so contrast is read in each theme here.
      for (const colorScheme of ["dark", "light"] as const) {
        await page.emulateMedia({ colorScheme });
        if (name !== "inbox") {
          expect((await computedStyle(at.locator(".source-says").first(), ["color"])).color, where).toBe(await tokenColour(page, "--muted"));
        }
        expect(await contrastFailures(page), `${where} ${colorScheme}`).toEqual([]);
        await expectNoAxeViolations(page, colorScheme === "dark" ? ["color-contrast"] : AXE, scope);
        await screenshot(page, info, `source-names-${name}-${width}-${colorScheme}`);
      }
    }
  }
});

// ---- the screenshots ---------------------------------------------------------------------------

test("the page at 360, 834 and 1280px, light and dark, empty and with runs (AC-5)", ONCE, async ({ page }, info) => {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const [width, height] of [[360, 780], [834, 1112], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await clean();
      await open(page);
      await expect(page.locator(".cempty")).toBeVisible();
      expect(await contrastFailures(page), `${width}px ${colorScheme} empty`).toEqual([]);
      await screenshot(page, info, `calibre-empty-${width}-${colorScheme}`);

      await threeRuns();
      await looseBook();
      await open(page);
      await page.locator(".cruns > .crun").nth(1).locator("summary").click();
      await expectNoHorizontalScroll(page);
      expect(await contrastFailures(page), `${width}px ${colorScheme} runs`).toEqual([]);
      await expectNoAxeViolations(page, AXE);
      await screenshot(page, info, `calibre-runs-${width}-${colorScheme}`);
    }
  }
});

test("the dashboard with the line at every feel-pass width, light and dark, with reduced motion and reduced transparency (D-40, AC-5)", ONCE, async ({ page, context }, info) => {
  await seedRuns([daysAgo(8), NOTHING]);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    for (const [width, height] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await open(page, "/books");
      await expect(page.locator(".sync-line")).toHaveText("Calibre last synced 8 days ago");
      await expectNoHorizontalScroll(page);
      expect(await contrastFailures(page), `${width}px ${colorScheme}`).toEqual([]);
      await screenshot(page, info, `books-sync-line-${width}-${colorScheme}`);
    }
  }
});
