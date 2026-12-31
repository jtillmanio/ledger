// @area: shared
// Task 1.9: the status screens in a real browser, comics and books. The tab in
// the URL and the arrow keys, one underline, counts that are the rows, the
// resume button named for its target, a quarter's keyboard reorder that never
// leaves the quarter, the bare-year lane (amber with Place them since 2.8), the
// level filter behind *Someday*, Stopped, the dashboard's links and the six
// empty slates. Runs at every width, light and dark; the checks that write or
// set their own state run once. This file seeds its own runs and books and
// removes them; the empty slates are checked first, on the seed alone.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import BooksLoading from "../../src/app/books/status/loading";
import ComicsLoading from "../../src/app/comics/status/loading";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { testSql, type TestSql } from "../db";
import { today } from "../../src/lib/finish-date";
import {
  E2E_BOOK_COUNT, E2E_RUN_ID, FEEL, FLOOR, computedStyle, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, toastSettled, tokenColour,
} from "./helpers";

// Writes or sets its own state: runs once, in w390-light.
const ONCE = { tag: "@at-w390-light" };
const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-required-children", "aria-required-parent", "aria-valid-attr-value", "aria-hidden-focus",
  "list", "listitem", "landmark-unique", "duplicate-id-aria", "target-size", "heading-order",
];

async function db<T>(fn: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

async function floor(page: Page) {
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
}

const tab = (page: Page, name: string) => page.getByRole("tab", { name: new RegExp(`^${name}`) });
const panel = (page: Page) => page.getByRole("tabpanel");

/** The number printed on a tab. */
async function counted(page: Page, name: string) {
  return Number(await tab(page, name).locator(".n").textContent());
}

async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByRole("tablist", { name: "Status" })).toBeVisible();
}

test.describe("the empty slates (AC-4)", () => {
  test("comics: all three, each with one primary action", FEEL, async ({ page }, info) => {
    // Every live run goes out of sight for this test and comes back after it.
    const live = await db(async (sql) => (await sql`SELECT id FROM runs WHERE deleted_at IS NULL`).map((r) => r.id as string));
    await db((sql) => sql`UPDATE runs SET deleted_at = now() WHERE id = ANY(${live})`);
    try {
      await open(page, "/comics/status");
      await expect(page.getByRole("heading", { level: 1, name: "Runs by status" })).toBeVisible();
      for (const [name, title, action] of [
        ["In flight", "Nothing in flight.", "Browse all runs"],
        ["Up next", "Nothing queued.", "Browse all runs"],
        ["Done", "Nothing finished yet.", "Go to In flight"],
      ] as const) {
        await tab(page, name).click();
        await expect(tab(page, name)).toHaveAttribute("aria-selected", "true");
        await expect(tab(page, name).locator(".n")).toHaveText("0");
        await expect(panel(page).locator(".slate b")).toHaveText(title);
        await expect(panel(page).locator(".slate .btn")).toHaveCount(1);
        await expect(panel(page).locator(".slate .btn")).toHaveText(action);
        await floor(page);
        await screenshot(page, info, `comics-empty-${name.replace(" ", "-").toLowerCase()}`);
      }
    } finally {
      await db((sql) => sql`UPDATE runs SET deleted_at = NULL WHERE id = ANY(${live})`);
    }
  });

  test("books: all three, with the design §14 copy; Plan a book opens Add books on this quarter (task 2.3)", FEEL, async ({ page }, info) => {
    await open(page, "/books/status");
    await expect(page.getByRole("heading", { level: 1, name: "Books by status" })).toBeVisible();
    for (const [name, title, body, action] of [
      ["In flight", "Nothing in flight.", "Books you start land here.", "Open To read"],
      ["Up next", "Nothing planned.", "Only books you add to the plan appear here.", "Plan a book"],
      ["Done", "Nothing finished yet.", "Finished books land here, by year.", "Go to In flight"],
    ] as const) {
      await tab(page, name).click();
      await expect(tab(page, name)).toHaveAttribute("aria-selected", "true");
      await expect(tab(page, name).locator(".n")).toHaveText("0");
      await expect(panel(page).locator(".slate")).toHaveText(`${title}${body}${action}`);
      await expect(panel(page).locator(".slate .btn")).toHaveCount(1);
      await expect(panel(page).locator(".slate .btn")).toHaveText(action);
      await floor(page);
      await screenshot(page, info, `books-empty-${name.replace(" ", "-").toLowerCase()}`);
    }
    await tab(page, "Up next").click();
    const add = panel(page).getByRole("button", { name: "Plan a book" });
    await expect(panel(page).getByRole("button", { name: "Add a book" })).toHaveCount(0);
    await hydrated(add);
    await add.click();
    const sheet = page.getByRole("dialog", { name: "Add books" });
    await expect(sheet).toBeVisible();
    // Add to is this quarter, on the Eastern day, chosen: the picker's chip reads it, pressed.
    const day = today();
    const quarter = `Q${Math.floor((Number(day.slice(5, 7)) - 1) / 3) + 1} ${day.slice(0, 4)}`;
    const chip = sheet.getByRole("button", { name: quarter, exact: true });
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    await expect(sheet.getByRole("button", { name: "Someday", exact: true })).toHaveAttribute("aria-pressed", "false");

    // The picker is a step in this same dialog (never a second one); it takes the heading and gives it back.
    await chip.click();
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await expect(page.getByRole("dialog", { name: "Year or quarter" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Year or quarter" })).toBeFocused();
    await page.getByRole("button", { name: "‹ Add books" }).click();
    await expect(sheet).toBeVisible();
    await expect(chip).toBeFocused();
  });
});

test.describe("the tabs (AC-2)", () => {
  test("the tab is in the URL and survives a reload; an unknown tab opens In flight", async ({ page }) => {
    await open(page, "/comics/status?tab=done");
    await expect(tab(page, "Done")).toHaveAttribute("aria-selected", "true");
    await page.reload();
    await expect(tab(page, "Done")).toHaveAttribute("aria-selected", "true");
    await open(page, "/books/status?tab=nonsense");
    await expect(tab(page, "In flight")).toHaveAttribute("aria-selected", "true");
    // Links in a tablist, in this order and under these names, one underline.
    await expect(page.getByRole("tablist", { name: "Status" }).getByRole("tab")).toHaveText([/^In flight/, /^Up next/, /^Done/]);
    await expect(page.locator(".tabs a[role=tab]")).toHaveCount(3);
    await expect(page.locator(".tabs .tab-ink")).toHaveCount(1);
  });

  test("the arrow keys, Home and End move along the strip and open the tab", async ({ page }) => {
    await open(page, "/comics/status");
    const strip = (name: string) => tab(page, name);
    await hydrated(strip("In flight"));
    await strip("In flight").focus();
    await page.keyboard.press("ArrowRight");
    await expect(strip("Up next")).toBeFocused();
    await expect(page).toHaveURL(/\?tab=next$/);
    await page.keyboard.press("End");
    await expect(strip("Done")).toBeFocused();
    await expect(page).toHaveURL(/\?tab=done$/);
    await page.keyboard.press("ArrowRight");
    await expect(strip("In flight")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(strip("Done")).toBeFocused();
    await page.keyboard.press("Home");
    await expect(strip("In flight")).toBeFocused();
    await expect(strip("In flight")).toHaveAttribute("aria-selected", "true");
  });

  test("44px tabs; the underline sits under the selected tab", FLOOR, async ({ page }) => {
    await open(page, "/comics/status?tab=next");
    for (const name of ["In flight", "Up next", "Done"]) {
      expect((await tab(page, name).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await expect.poll(async () => {
      const ink = (await page.locator(".tab-ink").boundingBox())!;
      const sel = (await tab(page, "Up next").boundingBox())!;
      return [Math.round(ink.x - sel.x) + 0, Math.round(ink.width - sel.width) + 0, ink.height];
    }).toEqual([0, 0, 2]);
    // A tab's count is its tab's colour, never an opacity.
    const colour = (n: string) => computedStyle(tab(page, n).locator(".n"), ["color", "opacity"]);
    const own = (n: string) => computedStyle(tab(page, n), ["color"]);
    for (const n of ["In flight", "Up next"]) {
      expect((await colour(n)).opacity).toBe("1");
      expect((await colour(n)).color).toBe((await own(n)).color);
    }
  });
});

// Sets its own viewport and the motion preference: runs once, in w390-light.
test("the loading skeletons hold the tab strip's size; the underline's slide is off under reduced motion (AC-6)", ONCE, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const strip = async () => (await page.locator(".tabs, .sk-tabs").first().boundingBox())!;
  for (const [path, loading] of [["/comics/status", ComicsLoading], ["/books/status", BooksLoading]] as const) {
    await open(page, path);
    const loaded = await strip();
    await page.evaluate((h) => { document.querySelector("main")!.outerHTML = h; }, renderToStaticMarkup(createElement(loading)));
    const skeleton = await strip();
    expect(Math.abs(skeleton.height - loaded.height), `${path} height`).toBeLessThanOrEqual(2);
    expect(Math.abs(skeleton.width - loaded.width), `${path} width`).toBeLessThanOrEqual(2);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "/comics/status");
  await expect(page.locator(".tab-ink")).toHaveCSS("transition-duration", "0s");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.locator(".tab-ink")).toHaveCSS("transition-duration", "0.15s");
});

test.describe("comics", () => {
  const ids = { mid: "e2e-st-mid", done: "e2e-st-done", q1: "e2e-st-q1", q2: "e2e-st-q2", held: "e2e-st-held", pre: "e2e-st-pre" };
  const all = Object.values(ids);

  test.beforeAll(async () => {
    await db(async (sql) => {
      for (const [key, id] of Object.entries(ids)) {
        await sql`INSERT INTO runs (id, title) VALUES (${id}, ${`E2E St ${key}`}) ON CONFLICT DO NOTHING`;
        const n = key === "mid" ? 10 : key === "done" ? 2 : 1;
        for (let i = 1; i <= n; i++) {
          await sql`INSERT INTO issues (id, label) VALUES (${`${id}-${i}`}, ${`E2E St ${key} (2002) #${i}`}) ON CONFLICT DO NOTHING`;
          await sql`INSERT INTO run_issues (run_id, sequence, issue_id) VALUES (${id}, ${i}, ${`${id}-${i}`}) ON CONFLICT (run_id, issue_id) DO NOTHING`;
        }
      }
      await sql`INSERT INTO prereqs (run_id, prereq_run_id, type) VALUES (${ids.held}, ${ids.pre}, 'hard') ON CONFLICT DO NOTHING`;
      await sql`INSERT INTO issue_progress (user_id, placement_id, completed_at, completed_at_precision)
                SELECT ${E2E_USER}, id, now() - interval '3 days', 'exact' FROM run_issues
                WHERE (run_id = ${ids.mid} AND sequence <= 3) OR run_id = ${ids.done}`;
      // The started run is queued too: it must stay out of Up next.
      for (const [i, id] of [ids.q2, ids.mid, ids.held, ids.q1].entries()) {
        await sql`INSERT INTO run_queue (user_id, run_id, ordinal) VALUES (${E2E_USER}, ${id}, ${i + 1})`;
      }
    });
  });

  test.afterAll(async () => {
    await db((sql) => sql`DELETE FROM runs WHERE id = ANY(${all})`);
    await db((sql) => sql`DELETE FROM issues WHERE id LIKE 'e2e-st-%'`);
  });

  test("In flight: started runs with a meter and a button named for the target, in full", FEEL, async ({ page }, info) => {
    await open(page, "/comics/status");
    await expect(panel(page).locator("article.row .row-title")).toContainText(["E2E Run", "E2E St mid"]);
    const read = panel(page).getByRole("link", { name: "Read E2E St mid (2002) #4" });
    await expect(read).toHaveAttribute("href", `/comics/${ids.mid}#p-4`);
    await expect(read).toHaveAttribute("title", "E2E St mid (2002) #4");
    await expect(panel(page).getByRole("link", { name: "Read E2E Comic (2000) #4" }))
      .toHaveAttribute("href", `/comics/${E2E_RUN_ID}#p-4`);
    // The started run is queued and still not in Up next; its queue row is intact.
    await expect(panel(page).locator(".meter i").first()).toBeVisible();
    await expect(panel(page).getByText("E2E St mid", { exact: true })).toHaveCount(1);
    await floor(page);
    await screenshot(page, info, "comics-in-flight");
  });

  test("Up next: the queue in order without the started run, then Ready, not queued; counts are the rows", FEEL, async ({ page }, info) => {
    await open(page, "/comics/status?tab=next");
    await expect(panel(page).locator("li.qrow .qtitle")).toHaveText(["E2E St q2", "E2E St held", "E2E St q1"]);
    // The blocked, queued run keeps its amber badge; the unqueued blocked run would be in neither list.
    await expect(panel(page).locator("li.qrow").filter({ hasText: "E2E St held" }).locator(".bdg.bl")).toContainText("1 run first");
    const ready = panel(page).locator("#ready article.row .row-title");
    await expect(ready).toContainText(["E2E Long Run", "E2E St pre"]);
    await expect(ready.filter({ hasText: "E2E St mid" })).toHaveCount(0);
    expect(await counted(page, "Up next")).toBe(3 + (await ready.count()));
    expect(await counted(page, "Up next")).toBe(await panel(page).locator("li.qrow, #ready article.row").count());
    await floor(page);
    await screenshot(page, info, "comics-up-next");
  });

  test("Done: a run with every placement read, newest first", FEEL, async ({ page }, info) => {
    await open(page, "/comics/status?tab=done");
    await expect(panel(page).locator("article.row .row-title")).toHaveText(["E2E St done"]);
    // When it was read: its span since task 1.17 (*Read Mar–Sep 2026*, one month alone *Read Nov 2026*).
    await expect(panel(page).locator("article.row .row-sub")).toContainText(/^Read (~?[A-Z][a-z]{2}–)?~?[A-Z][a-z]{2} \d{4}/);
    expect(await counted(page, "Done")).toBe(await panel(page).locator("article.row").count());
    await floor(page);
    await screenshot(page, info, "comics-done");
  });

  test("every tab's count is its row count", async ({ page }) => {
    await open(page, "/comics/status");
    expect(await counted(page, "In flight")).toBe(await panel(page).locator("article.row").count());
  });

  test("the dashboard links to the matching tab, with N computed (AC-5)", async ({ page }) => {
    await page.goto("/comics");
    await expect(page.getByRole("heading", { level: 2, name: "Up next" })).toBeVisible();
    const flying = page.getByRole("link", { name: /^All \d+$/ }).first();
    await expect(flying).toHaveAttribute("href", "/comics/status?tab=inflight");
    const ready = page.locator("#ready-head").locator("xpath=..").getByRole("link", { name: /^All \d+$/ });
    await expect(ready).toHaveAttribute("href", "/comics/status?tab=next#ready");
    const n = Number((await ready.textContent())!.replace("All ", ""));
    await expect(page.getByRole("heading", { level: 2, name: "Up next" }).getByRole("link"))
      .toHaveAttribute("href", "/comics/status?tab=next");
    // N is what the tab it opens counts under Ready, not queued.
    await page.goto("/comics/status?tab=next");
    expect(Number(await page.locator("#ready-head .n").textContent())).toBe(n);
  });
});

test.describe("books", () => {
  const prefix = "e2e-st-b-";
  const books: [string, string, string, string | null, [string, number | null] | null][] = [
    // id, title, status, finished_on, [period, ordinal]
    ["read-new", "E2E Done New", "read", "2026-08-01", null],
    ["read-old", "E2E Done Old", "read", "2024-02-01", null],
    ["read-none", "E2E Done Undated", "read", null, null],
    ["quit", "E2E Stopped", "dnf", "2026-03-01", null],
    ["now", "E2E Reading Now", "reading", null, null],
    ["a", "E2E Plan A", "to_read", null, ["2027-Q1", 1]],
    ["b", "E2E Plan B", "to_read", null, ["2027-Q1", 2]],
    ["c", "E2E Plan C", "to_read", null, ["2027-Q1", 3]],
    ["q2", "E2E Plan Q2", "to_read", null, ["2027-Q2", 1]],
    ["year", "E2E Plan Year", "to_read", null, ["2027", null]],
    ["deck", "E2E Plan Deck", "to_read", null, ["on_deck", null]],
    ["s1", "E2E Someday One", "to_read", null, null],
    ["s2", "E2E Someday Two", "to_read", null, null],
  ];

  test.beforeAll(async () => {
    await db(async (sql) => {
      for (const [id, title, status, finished, plan] of books) {
        await sql`INSERT INTO books (id, title) VALUES (${prefix + id}, ${title})`;
        await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
                  VALUES (${E2E_USER}, ${prefix + id}, ${status}, ${finished}, ${finished ? "exact" : "none"})`;
        if (plan) {
          await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${prefix + id}, ${plan[0]},
            ${plan[0] === "on_deck" ? sql`(SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = 'on_deck')` : plan[1]})`;
        }
      }
    });
  });

  test.afterAll(async () => {
    await db((sql) => sql`DELETE FROM books WHERE id LIKE ${prefix + "%"}`);
  });

  const order = (period: string) => db(async (sql) =>
    (await sql`SELECT book_id, ordinal FROM reading_plan WHERE user_id = ${E2E_USER} AND period = ${period} ORDER BY ordinal`)
      .map((r) => `${(r.book_id as string).slice(prefix.length)}:${r.ordinal}`));

  test("In flight: what you are reading", FEEL, async ({ page }, info) => {
    await open(page, "/books/status");
    await expect(panel(page).locator("article.row .row-title")).toHaveText(["E2E Reading Now"]);
    expect(await counted(page, "In flight")).toBe(1);
    await floor(page);
    await screenshot(page, info, "books-in-flight");
  });

  test("Up next: quarters in order, the 2027 lane after them, amber with Place them and no handle, then On deck, then Someday", FEEL, async ({ page }, info) => {
    await open(page, "/books/status?tab=next");
    await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText([
      /^2027 · Q1\s*3 books$/, /^2027 · Q2\s*1 book$/, /^2027 · no quarter yet\s*1 book$/, /^On deck\s*1 book$/,
    ]);
    await expect(page.locator('ol[aria-label="Q1 2027"] .qtitle')).toHaveText(["E2E Plan A", "E2E Plan B", "E2E Plan C"]);

    const lane = panel(page).locator('section[data-plan="year"]');
    await expect(lane.locator(".row-title")).toHaveText(["E2E Plan Year"]);
    // No handle and no link but the title's to its book (task 3.5): the lane has no order (D-37); 2.8's Place
    // them and the status control (1.17b) are its buttons.
    await expect(lane.locator("a:not(.book-link), .drag")).toHaveCount(0);
    await expect(lane.locator(".row-title a.book-link")).toHaveAttribute("href", /^\/book\/[^/]+$/);
    await expect(lane.getByRole("button")).toHaveText(["Place them", "Status: to read"]);
    // Amber since 2.8 (1.9 drew it grey): the head resolves to --blocked, as the browser computes it; the book rows don't.
    const blocked = await tokenColour(page, "--blocked");
    expect((await computedStyle(lane.getByRole("heading", { level: 2 }), ["color"])).color).toBe(blocked);
    await expect(lane.locator(".lane-place .bdg")).toHaveText("1 unplaced");
    const { color, "background-color": bg } = await computedStyle(lane.locator(".row-title").first(), ["color", "background-color"]);
    expect([color, bg]).not.toContain(blocked);

    // The tab's count is its book rows; Someday is a row of its own, counted in words.
    expect(await counted(page, "Up next")).toBe(6);
    expect(await counted(page, "Up next")).toBe(await panel(page).locator("li.qrow, .plan-rows article.row").count());
    const someday = panel(page).getByRole("link", { name: /^Someday · 2 books/ });
    await expect(someday).toHaveAttribute("href", "/books/list?status=to_read&level=someday");
    await floor(page);
    await screenshot(page, info, "books-up-next");
  });

  test("the keyboard (Space, Down, Space) moves a book one place in its quarter and writes it", ONCE, async ({ page }) => {
    await open(page, "/books/status?tab=next");
    const handle = page.locator('ol[aria-label="Q1 2027"] .drag').first();
    await hydrated(handle);
    await expect(handle).toHaveAccessibleName("Reorder E2E Plan A, position 1 of 3 in Q1 2027");
    await handle.focus();
    await page.keyboard.press("Space");
    await expect(handle).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Space");
    await expect.poll(() => order("2027-Q1")).toEqual(["b:1", "a:2", "c:3"]);
    await expect(page.locator('ol[aria-label="Q1 2027"] .qtitle')).toHaveText(["E2E Plan B", "E2E Plan A", "E2E Plan C"]);
    // Put it back so the next test finds the seed as it was.
    await db((sql) => sql`UPDATE reading_plan SET ordinal = CASE book_id WHEN ${prefix + "a"} THEN 1 WHEN ${prefix + "b"} THEN 2 ELSE 3 END
                          WHERE user_id = ${E2E_USER} AND period = '2027-Q1'`);
  });

  test("a lift never carries a row into another quarter", ONCE, async ({ page }) => {
    await open(page, "/books/status?tab=next");
    const last = page.locator('ol[aria-label="Q1 2027"] .drag').last();
    await hydrated(last);
    await last.focus();
    await page.keyboard.press("Space");
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Space");
    await expect(page.locator('ol[aria-label="Q1 2027"] .qtitle')).toHaveText(["E2E Plan A", "E2E Plan B", "E2E Plan C"]);
    await expect(page.locator('ol[aria-label="Q2 2027"] .qtitle')).toHaveText(["E2E Plan Q2"]);
    expect(await order("2027-Q1")).toEqual(["a:1", "b:2", "c:3"]);
    expect(await order("2027-Q2")).toEqual(["q2:1"]);
  });

  test("Someday opens the master list at that level; the chips filter by level (AC-3)", async ({ page }) => {
    await open(page, "/books/status?tab=next");
    await page.getByRole("link", { name: /^Someday · 2 books/ }).click();
    await expect(page).toHaveURL(/\/books\/list\?status=to_read&level=someday$/);
    const titles = page.locator("article.book-row .row-title");
    await expect(titles).toHaveText(["E2E Someday One", "E2E Someday Two"]);
    const chips = page.getByRole("group", { name: "To read level" });
    await expect(chips.getByRole("link")).toHaveText(["All", "Quarter", "Year", "On deck", "Someday"]);
    await expect(chips.getByRole("link", { name: "Someday" })).toHaveAttribute("aria-current", "true");

    for (const [name, level, expected] of [
      ["Quarter", "quarter", ["E2E Plan A", "E2E Plan B", "E2E Plan C", "E2E Plan Q2"]],
      ["Year", "year", ["E2E Plan Year"]],
      ["On deck", "on_deck", ["E2E Plan Deck"]],
    ] as const) {
      await chips.getByRole("link", { name, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`level=${level}$`));
      await expect(titles).toHaveText(expected);
    }
    await chips.getByRole("link", { name: "All" }).click();
    // Every to-read book: the eight seeded here, and the seed's own (no status row, so listed as to read).
    await expect(titles).toHaveCount(8 + E2E_BOOK_COUNT);
  });

  test("Done: by year, the undated last; DNF appears only under a collapsed Stopped", FEEL, async ({ page }, info) => {
    await open(page, "/books/status?tab=done");
    await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText([/^2026\s*1$/, /^2024\s*1$/, /^No year\s*1$/]);
    await expect(panel(page).locator("section .rows article.row .row-title")).toHaveText(["E2E Done New", "E2E Done Old", "E2E Done Undated"]);
    const stopped = panel(page).locator("details.stopped");
    await expect(stopped.locator("summary")).toHaveText(/^Stopped\s*1$/);
    expect(await stopped.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
    await expect(panel(page).getByText("E2E Stopped")).toBeHidden();
    // Stopped is counted: 3 read + 1 stopped.
    expect(await counted(page, "Done")).toBe(4);
    await floor(page);
    await stopped.locator("summary").click();
    await expect(stopped.getByText("E2E Stopped")).toBeVisible();
    await floor(page);
    await screenshot(page, info, "books-done");
    // A stopped book is on no other tab.
    await open(page, "/books/status?tab=next");
    await expect(page.getByText("E2E Stopped")).toHaveCount(0);
  });
});

// Task 2.2f: Finished on an In flight row. Own books, own serial describe; the
// browser suite runs one file at a time, so nothing else sees them.
test.describe("Finished on In flight (2.2f)", () => {
  test.describe.configure({ mode: "serial" });
  const prefix = "e2e-fin-";
  const LONG = "E2E Fin A Very Long Title That Goes On And On Without Any Spaces Pneumonoultramicroscopicsilicovolcanoconiosis";
  const seed: [string, string, string][] = [
    // id, title, status
    ["a", "E2E Fin Alpha", "reading"],
    ["b", "E2E Fin Beta", "reading"],
    ["c", "E2E Fin Gamma Listening", "listening"],
    ["next", "E2E Fin Up Next", "to_read"],
    ["done", "E2E Fin Done", "read"],
    ["long", LONG, "reading"],
  ];
  const finish = (page: Page, title: string) => page.getByRole("button", { name: `Finished ${title}`, exact: true });
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());

  const reads = (id: string) => db(async (sql) =>
    [...await sql`SELECT format, finished_on::text AS finished_on, finished_on_precision AS precision, started_on::text AS started_on
              FROM read_events WHERE user_id = ${E2E_USER} AND book_id = ${prefix + id} ORDER BY id`]
      .map((r) => ({ ...r })));
  const status = (id: string) => db(async (sql) => {
    const [row] = await sql`SELECT status, started_on::text AS started_on, finished_on::text AS finished_on FROM book_status
                            WHERE user_id = ${E2E_USER} AND book_id = ${prefix + id}`;
    return { ...row };
  });

  async function reseed() {
    await db(async (sql) => {
      await sql`DELETE FROM books WHERE id LIKE ${prefix + "%"}`;
      await sql`DELETE FROM authors WHERE id = ${prefix + "author"}`;
      // One author with an unread book, so the finish has something to offer (Keep going?).
      await sql`INSERT INTO authors (id, name) VALUES (${prefix + "author"}, 'E2E Fin Author')`;
      for (const [id, title, st] of seed) {
        const going = st === "reading" || st === "listening";
        await sql`INSERT INTO books (id, title, author_id) VALUES (${prefix + id}, ${title}, ${prefix + "author"})`;
        await sql`INSERT INTO book_status (user_id, book_id, status, started_on, started_on_precision, finished_on, finished_on_precision)
                  VALUES (${E2E_USER}, ${prefix + id}, ${st}, ${going ? "2026-01-15" : null}, ${going ? "exact" : "none"},
                          ${st === "read" ? "2025-05-05" : null}, ${st === "read" ? "exact" : "none"})`;
      }
    });
  }

  test.beforeEach(reseed);
  test.afterAll(async () => {
    await db((sql) => sql`DELETE FROM books WHERE id LIKE ${prefix + "%"}`);
    await db((sql) => sql`DELETE FROM authors WHERE id = ${prefix + "author"}`);
  });

  test("AC-3: a button named Finished <title> on Reading and Listening rows only", ONCE, async ({ page }) => {
    await open(page, "/books/status");
    await expect(panel(page).getByRole("button", { name: /^Finished / })).toHaveCount(4);
    for (const title of ["E2E Fin Alpha", "E2E Fin Beta", "E2E Fin Gamma Listening"]) await expect(finish(page, title)).toBeVisible();
    // Nothing else on the row is a Finished button: its other button is the status control (1.17b).
    await expect(panel(page).locator("article.row").first().getByRole("button", { name: /^Finished / })).toHaveCount(1);
    await open(page, "/books/status?tab=next");
    await expect(page.getByRole("button", { name: /^Finished / })).toHaveCount(0);
    await open(page, "/books/status?tab=done");
    await expect(page.getByRole("button", { name: /^Finished / })).toHaveCount(0);
  });

  test("AC-1/AC-2: a Reading row finishes today, exact, start kept; the offer is behind +1 · Follow…; Undo restores it", ONCE, async ({ page }, info) => {
    await open(page, "/books/status");
    const button = finish(page, "E2E Fin Alpha");
    await hydrated(button);
    expect(await counted(page, "In flight")).toBe(4);
    await button.click();
    // No date control opens.
    await expect(page.getByRole("group", { name: /^Finished/ })).toHaveCount(0);
    const toast = page.locator(".toast");
    await expect(toast).toContainText("E2E Fin Alpha: read");
    const words = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "America/New_York" });
    await expect(toast).toContainText(`Finished ${words.format(new Date())}`);
    // The author is offered (Keep going?), in the Follow… sheet behind +1 since the toast was capped (6.24, MR-D17).
    await expect(toast.getByRole("button", { name: "+1 · Follow…" })).toBeVisible();
    await expect(finish(page, "E2E Fin Alpha")).toHaveCount(0);
    expect(await reads("a")).toEqual([{ format: "text", finished_on: today(), precision: "exact", started_on: "2026-01-15" }]);
    expect((await status("a")).status).toBe("read");
    await expect.poll(() => counted(page, "In flight")).toBe(3);
    await expect.poll(() => counted(page, "Done")).toBe(2);
    await toastSettled(page);
    await floor(page);
    // Nothing on the row or its button resolves to --danger.
    const danger = await tokenColour(page, "--danger");
    for (const el of [finish(page, "E2E Fin Beta"), panel(page).locator("article.row").first()]) {
      const { color, "background-color": bg, "border-top-color": border } = await computedStyle(el, ["color", "background-color", "border-top-color"]);
      expect([color, bg, border]).not.toContain(danger);
    }
    await screenshot(page, info, "books-in-flight-finished");

    await toast.getByRole("button", { name: "Undo" }).click();
    // A mouse press, so no focus moves (6.106): the row is back.
    await expect(finish(page, "E2E Fin Alpha")).toBeVisible();
    await expect(finish(page, "E2E Fin Alpha")).not.toBeFocused();
    expect(await reads("a")).toEqual([]);
    expect(await status("a")).toEqual({ status: "reading", started_on: "2026-01-15", finished_on: null });
    await expect.poll(() => counted(page, "In flight")).toBe(4);
  });

  test("AC-1: a Listening row logs an audio read", ONCE, async ({ page }) => {
    await open(page, "/books/status");
    await hydrated(finish(page, "E2E Fin Gamma Listening"));
    await finish(page, "E2E Fin Gamma Listening").click();
    await expect(page.locator(".toast")).toContainText("E2E Fin Gamma Listening: read");
    expect((await reads("c")).map((r) => r.format)).toEqual(["audio"]);
  });

  test("AC-4: by keyboard focus goes to the next row, else the previous one; F6 reaches the toast", ONCE, async ({ page }) => {
    // Order on the page: Reading (LONG, Alpha, Beta), then Listening (Gamma).
    await open(page, "/books/status");
    await hydrated(finish(page, "E2E Fin Alpha"));
    await finish(page, "E2E Fin Alpha").focus();
    await page.keyboard.press("Enter");
    await expect(finish(page, "E2E Fin Beta")).toBeFocused();
    // F6 into the toast, and F6 back out.
    await page.keyboard.press("F6");
    await expect(page.locator(".toast").getByRole("button").first()).toBeFocused();
    await page.keyboard.press("F6");
    await expect(finish(page, "E2E Fin Beta")).toBeFocused();
    // Beta is the last of Reading: the next Finished is Gamma's, in Listening.
    await page.keyboard.press("Enter");
    await expect(finish(page, "E2E Fin Gamma Listening")).toBeFocused();
    // Gamma is the last on the page: focus goes to the previous row's.
    await page.keyboard.press("Enter");
    await expect(finish(page, LONG)).toBeFocused();
  });

  test("AC-4: Undo puts focus on the restored row's Finished", ONCE, async ({ page }) => {
    await open(page, "/books/status");
    await hydrated(finish(page, "E2E Fin Alpha"));
    await finish(page, "E2E Fin Alpha").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".toast")).toContainText("E2E Fin Alpha: read");
    await page.keyboard.press("Control+z");
    await expect(finish(page, "E2E Fin Alpha")).toBeFocused();
  });

  test("AC-4: a refused write offers Retry, keeps the row, writes no read; Retry saves", ONCE, async ({ page }) => {
    await open(page, "/books/status");
    await hydrated(finish(page, "E2E Fin Alpha"));
    await page.route("**/api/progress/book", (route) => route.abort());
    await finish(page, "E2E Fin Alpha").click();
    await expect(page.locator(".toast")).toContainText("Couldn't finish E2E Fin Alpha.");
    await expect(page.locator(".toast")).not.toContainText("Nothing changed");
    await expect(finish(page, "E2E Fin Alpha")).toBeVisible();
    expect(await reads("a")).toEqual([]);
    await page.unroute("**/api/progress/book");
    await page.locator(".toast").getByRole("button", { name: "Retry" }).click();
    await expect(page.locator(".toast")).toContainText("E2E Fin Alpha: read");
    expect(await reads("a")).toHaveLength(1);
  });

  test("AC-4: a 400 shows the server's reason with Retry, and writes nothing", ONCE, async ({ page }) => {
    await open(page, "/books/status");
    await hydrated(finish(page, "E2E Fin Alpha"));
    await page.route("**/api/progress/book", (route) => route.fulfill({ status: 400, json: { error: "it is not allowed" } }));
    await finish(page, "E2E Fin Alpha").click();
    await expect(page.locator(".toast")).toContainText("Not saved: it is not allowed.");
    await expect(page.locator(".toast").getByRole("button", { name: "Retry" })).toBeVisible();
    await expect(finish(page, "E2E Fin Alpha")).toBeVisible();
    expect(await reads("a")).toEqual([]);
  });

  test("AC-5: the button is at least 24px tall; a long title stays inside the row at 360", FLOOR, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await open(page, "/books/status");
    expect((await finish(page, "E2E Fin Alpha").boundingBox())!.height).toBeGreaterThanOrEqual(24);
    await expectNoHorizontalScroll(page);
    const row = panel(page).locator("article.row").filter({ hasText: "Pneumonoultra" });
    const r = (await row.boundingBox())!;
    const b = (await finish(page, LONG).boundingBox())!;
    expect(b.x + b.width).toBeLessThanOrEqual(r.x + r.width + 1);
    await floor(page);
  });

  test("AC-5: finishing the last book shows Nothing in flight.", ONCE, async ({ page }) => {
    await db((sql) => sql`UPDATE book_status SET status = 'to_read' WHERE user_id = ${E2E_USER} AND book_id IN (${prefix + "b"}, ${prefix + "c"}, ${prefix + "long"})`);
    await open(page, "/books/status");
    await hydrated(finish(page, "E2E Fin Alpha"));
    await finish(page, "E2E Fin Alpha").focus();
    await page.keyboard.press("Enter");
    await expect(panel(page).locator(".slate b")).toHaveText("Nothing in flight.");
    await expect(tab(page, "In flight")).toBeFocused();
    await expect(tab(page, "In flight").locator(".n")).toHaveText("0");
  });
});

// Task 1.17b (D-131): the status control on the status screens. Own books under `e2e-ctl-`, reseeded before
// each test and removed after the last. The tests that only open the control run at every width, light and
// dark, for the floor and the feel-pass screenshots; the ones that write run once.
test.describe("the status control on the status screens (1.17b)", () => {
  test.describe.configure({ mode: "serial" });
  const prefix = "e2e-ctl-";
  const FLIGHT = "E2E Ctl Flight";
  const QUARTER = "E2E Ctl Quarter";
  const LANE = "E2E Ctl Lane";
  const DECK = "E2E Ctl Deck";
  const TWICE = "E2E Ctl Twice";
  const ONCE_READ = "E2E Ctl Once";
  const QUIT = "E2E Ctl Quit";
  const todayEastern = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  const daysAgo = (n: number) => new Date(Date.parse(`${todayEastern()}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

  async function reseed() {
    await db(async (sql) => {
      await sql`DELETE FROM books WHERE id LIKE ${prefix + "%"}`;
      const book = (id: string, title: string) => sql`INSERT INTO books (id, title) VALUES (${prefix + id}, ${title})`;
      await book("flight", FLIGHT);
      await sql`INSERT INTO book_status (user_id, book_id, status, started_on, started_on_precision)
                VALUES (${E2E_USER}, ${prefix + "flight"}, 'reading', '2026-10-01', 'exact')`;
      for (const [id, title, period, ordinal] of [
        ["quarter", QUARTER, "2027-Q1", 1], ["lane", LANE, "2027", null], ["deck", DECK, "on_deck", null],
      ] as const) {
        await book(id, title);
        await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${prefix + id}, 'to_read')`;
        await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${prefix + id}, ${period},
          ${period === "on_deck" ? sql`(SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = 'on_deck')` : ordinal})`;
      }
      // Read twice: a text read, then a listen, whose finish the status holds in step.
      await book("twice", TWICE);
      await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
                VALUES (${E2E_USER}, ${prefix + "twice"}, 'read', '2025-03-19', 'exact')`;
      await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, started_on, started_on_precision, format)
                VALUES (${E2E_USER}, ${prefix + "twice"}, '2022-07-01', 'approximate', '2022-06-03', 'exact', 'text'),
                       (${E2E_USER}, ${prefix + "twice"}, '2025-03-19', 'exact', '2025-03-02', 'exact', 'audio')`;
      await book("once", ONCE_READ);
      await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
                VALUES (${E2E_USER}, ${prefix + "once"}, 'read', '2024-05-05', 'exact')`;
      await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, started_on, started_on_precision)
                VALUES (${E2E_USER}, ${prefix + "once"}, '2024-05-05', 'exact', '2024-04-20', 'exact')`;
      await book("quit", QUIT);
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${prefix + "quit"}, 'dnf')`;
    });
  }
  test.beforeEach(reseed);
  test.afterAll(() => db((sql) => sql`DELETE FROM books WHERE id LIKE ${prefix + "%"}`));

  const row = (page: Page, title: string) => page.locator("article.row, li.qrow").filter({ hasText: title });
  const toggle = (page: Page, title: string) => row(page, title).locator(".status-toggle");
  const state = (id: string) => db(async (sql) => {
    const [r] = await sql`SELECT status, started_on::text AS started_on, started_on_precision AS sp, finished_on::text AS finished_on
                          FROM book_status WHERE user_id = ${E2E_USER} AND book_id = ${prefix + id}`;
    return { ...r };
  });
  const reads = (id: string) => db(async (sql) =>
    [...await sql`SELECT started_on::text AS started_on, finished_on::text AS finished_on, format
                  FROM read_events WHERE user_id = ${E2E_USER} AND book_id = ${prefix + id} ORDER BY id`].map((r) => ({ ...r })));
  /** Opens a row's control (its badge) once React has hold of it. */
  async function expand(page: Page, title: string) {
    const t = toggle(page, title);
    await hydrated(t);
    await t.click();
    await expect(row(page, title).getByRole("group", { name: `Status of ${title}` })).toBeVisible();
    return row(page, title);
  }
  /** Nothing inside `scope` resolves to --danger. */
  async function expectNoDanger(page: Page, scope: ReturnType<Page["locator"]>) {
    const danger = await tokenColour(page, "--danger");
    const hits = await scope.locator("*").evaluateAll((els, d) => els.filter((el) => {
      const cs = getComputedStyle(el);
      return [cs.color, cs.backgroundColor, cs.borderTopColor].includes(d);
    }).map((el) => `${el.tagName.toLowerCase()}.${el.className}`), danger);
    expect(hits, "nothing resolves to --danger").toEqual([]);
  }
  /** On a phone the pickers' options are 44px. */
  async function expectOptions44(page: Page, scope: ReturnType<Page["locator"]>) {
    if (page.viewportSize()!.width >= 768) return;
    for (const radio of await scope.getByRole("radio").all()) {
      expect((await radio.locator("xpath=..").boundingBox())!.height, "a picker option").toBeGreaterThanOrEqual(44);
    }
  }

  test("AC-5: every tab's rows carry the control, the quarter's too; the year lane gains no handle", ONCE, async ({ page }) => {
    await open(page, "/books/status");
    await expect(toggle(page, FLIGHT)).toHaveText("Status: reading");
    // Finished (2.2f) is still there beside it.
    await expect(page.getByRole("button", { name: `Finished ${FLIGHT}`, exact: true })).toBeVisible();

    await open(page, "/books/status?tab=next");
    await expect(page.locator(`ol[aria-label="Q1 2027"]`).locator(".status-toggle")).toHaveText("Status: to read");
    await expect(page.locator(`ol[aria-label="Q1 2027"] .drag`)).toHaveCount(1);
    const lane = panel(page).locator('section[data-plan="year"]');
    await expect(lane.locator(".status-toggle")).toHaveText("Status: to read");
    // No handle; the one link is the title's to its book (task 3.5).
    await expect(lane.locator("a:not(.book-link), .drag")).toHaveCount(0);
    await expect(panel(page).locator('section[data-plan="on_deck"] .status-toggle')).toHaveText("Status: to read");

    await open(page, "/books/status?tab=done");
    await expect(toggle(page, TWICE)).toHaveText(/^Status: read /);
    // A book with a listen has the one headphones glyph its row draws by the title, not a second by the badge.
    await expect(row(page, TWICE).locator('svg[role="img"].listen')).toHaveCount(1);
    await expect(toggle(page, ONCE_READ)).toHaveText(/^Status: read /);
    await panel(page).locator("details.stopped summary").click();
    await expect(toggle(page, QUIT)).toHaveText("Status: DNF");
  });

  test("AC-6: the control open on In flight, Up next and Done meets the floor; focus returns to what opened it", FEEL, async ({ page }, info) => {
    // In flight: the date line's Started opens the picker.
    await open(page, "/books/status");
    const flight = await expand(page, FLIGHT);
    const started = flight.getByRole("button", { name: /^Started / });
    await started.click();
    const group = flight.getByRole("group", { name: "Started" });
    await expect(group.getByRole("radio", { name: "Today" })).toBeVisible();
    await expectOptions44(page, group);
    await expectNoDanger(page, flight);
    await floor(page);
    await screenshot(page, info, "books-in-flight-control");
    await page.keyboard.press("Escape");
    await expect(group).toHaveCount(0);
    await expect(started).toBeFocused();

    // Up next: a quarter row, where Read asks both dates.
    await open(page, "/books/status?tab=next");
    const quarter = await expand(page, QUARTER);
    const read = quarter.getByRole("button", { name: "Read", exact: true });
    await read.click();
    await expect(quarter.getByRole("group", { name: "Started" })).toBeVisible();
    await expect(quarter.getByRole("group", { name: "Finished" })).toBeVisible();
    await expectOptions44(page, quarter.getByRole("group", { name: "Finished" }));
    await expectNoDanger(page, quarter);
    await floor(page);
    await screenshot(page, info, "books-up-next-control");
    await page.keyboard.press("Escape");
    await expect(read).toBeFocused();
    await expect(quarter.getByRole("group", { name: "Started" })).toHaveCount(0);

    // Done: All reads (2), with one date's picker open.
    await open(page, "/books/status?tab=done");
    const twice = await expand(page, TWICE);
    await twice.getByRole("button", { name: "All reads (2)" }).click();
    const list = twice.getByRole("list", { name: `All reads of ${TWICE}` });
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await expect(list.getByRole("img", { name: "Listened" })).toHaveCount(1);
    const first = list.getByRole("button", { name: "Started 3 June 2022, read 1" });
    await first.click();
    await expectOptions44(page, list.getByRole("group", { name: "Started" }));
    await expectNoDanger(page, twice);
    await floor(page);
    await screenshot(page, info, "books-done-all-reads");
    await page.keyboard.press("Escape");
    await expect(first).toBeFocused();
  });

  test("AC-6: with reduced transparency the glass is solid --surface and the control open on every tab holds, at 390 and 1280", ONCE, async ({ page, context }, info) => {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
    for (const [width, glass] of [[390, ".bar"], [1280, ".side"]] as const) {
      await page.setViewportSize({ width, height: 900 });
      for (const [path, title, name] of [
        ["/books/status", FLIGHT, "in-flight"], ["/books/status?tab=next", QUARTER, "up-next"], ["/books/status?tab=done", TWICE, "done"],
      ] as const) {
        await open(page, path);
        const opened = await expand(page, title);
        await opened.getByRole("button", { name: "Read", exact: true }).click();
        await expect(opened.getByRole("group", { name: "Finished" })).toBeVisible();
        const surface = await tokenColour(page, "--surface");
        await expect.poll(() => page.locator(glass).first().evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(surface);
        expect(await page.locator(glass).first().evaluate((el) => getComputedStyle(el).backdropFilter)).toBe("none");
        await expectNoHorizontalScroll(page);
        await screenshot(page, info, `books-${name}-control-reduced-transparency-${width}`);
      }
    }
  });

  test("AC-1: Reading from Up next opens Started on Today; an earlier day writes started_on, exact; one Undo restores to_read", ONCE, async ({ page }) => {
    await open(page, "/books/status?tab=next");
    const quarter = await expand(page, QUARTER);
    await quarter.getByRole("button", { name: "Reading", exact: true }).click();
    const group = quarter.getByRole("group", { name: "Started" });
    await expect(group.getByRole("radio", { name: "Today" })).toBeChecked();
    // The row stays while the question is open, even though Reading takes it off Up next.
    await expect.poll(() => state("quarter")).toMatchObject({ status: "reading", started_on: todayEastern(), sp: "exact" });
    await expect(toggle(page, QUARTER)).toBeVisible();

    const day = daysAgo(3);
    await group.getByRole("radio", { name: "Pick a date" }).check();
    await quarter.getByLabel("Started on").fill(day);
    await quarter.getByRole("button", { name: "Save" }).click();
    await expect.poll(() => state("quarter")).toMatchObject({ status: "reading", started_on: day, sp: "exact" });
    // One toast, one Undo: the status change's.
    const undo = page.locator(".toast").getByRole("button", { name: "Undo" });
    await expect(undo).toHaveCount(1);
    await undo.click();
    await expect.poll(() => state("quarter")).toMatchObject({ status: "to_read", started_on: null, sp: "none" });
  });

  test("AC-1: Read from In flight opens both; a start after the finish is refused and writes nothing; confirming writes one read with both dates", ONCE, async ({ page }) => {
    const posts: string[] = [];
    page.on("request", (r) => { if (r.method() === "POST" && r.url().includes("/api/progress/")) posts.push(r.url()); });
    await open(page, "/books/status");
    const flight = await expand(page, FLIGHT);
    await flight.getByRole("button", { name: "Read", exact: true }).click();
    const startGroup = flight.getByRole("group", { name: "Started" });
    const finishGroup = flight.getByRole("group", { name: "Finished" });
    await expect(startGroup.getByRole("radio", { name: "Pick a date" })).toBeChecked();
    await expect(flight.getByLabel("Started on")).toHaveValue("2026-10-01");
    await expect(finishGroup.getByRole("radio", { name: "Today" })).toBeChecked();

    await finishGroup.getByRole("radio", { name: "Pick a date" }).check();
    await flight.getByLabel("Finished on").fill("2026-09-20");
    const reason = flight.locator(".sheet-reason").first();
    await expect(reason).toHaveText("That's after the day you finished.");
    await expect(reason).toHaveAttribute("aria-live", "polite");
    const save = flight.getByRole("button", { name: "Save" });
    await expect(save).toHaveAttribute("aria-disabled", "true");
    const { color } = await computedStyle(reason, ["color"]);
    expect(color).not.toBe(await tokenColour(page, "--danger"));
    await save.click({ force: true });
    expect(posts).toEqual([]);
    expect((await state("flight")).status).toBe("reading");
    expect(await reads("flight")).toEqual([]);

    await flight.getByLabel("Finished on").fill("2026-10-10");
    await expect(reason).toHaveText("");
    await save.click();
    await expect.poll(() => reads("flight")).toEqual([{ started_on: "2026-10-01", finished_on: "2026-10-10", format: "text" }]);
    expect((await state("flight")).status).toBe("read");
    await expect(toggle(page, FLIGHT)).toHaveCount(0);
  });

  test("AC-1: All reads (2): re-dating the first changes only its row; the second changes its row and book_status", ONCE, async ({ page }) => {
    await open(page, "/books/status?tab=done");
    const twice = await expand(page, TWICE);
    // The date line: one All reads button, and the once-read book has none.
    await expect(twice.getByRole("button", { name: "All reads (2)" })).toHaveAttribute("aria-expanded", "false");
    await twice.getByRole("button", { name: "All reads (2)" }).click();
    const list = twice.getByRole("list", { name: `All reads of ${TWICE}` });

    await list.getByRole("button", { name: "Started 3 June 2022, read 1" }).click();
    await list.getByRole("radio", { name: "Pick a date" }).check();
    await list.getByLabel("Started on").fill("2022-06-10");
    await list.getByRole("button", { name: "Save" }).click();
    await expect.poll(() => reads("twice")).toEqual([
      { started_on: "2022-06-10", finished_on: "2022-07-01", format: "text" },
      { started_on: "2025-03-02", finished_on: "2025-03-19", format: "audio" },
    ]);
    expect((await state("twice")).finished_on).toBe("2025-03-19");

    await list.getByRole("button", { name: "Finished 19 March 2025, read 2" }).click();
    await list.getByRole("radio", { name: "Pick a date" }).check();
    await list.getByLabel("Finished on").fill("2025-03-25");
    await list.getByRole("button", { name: "Save" }).click();
    await expect.poll(() => reads("twice")).toEqual([
      { started_on: "2022-06-10", finished_on: "2022-07-01", format: "text" },
      { started_on: "2025-03-02", finished_on: "2025-03-25", format: "audio" },
    ]);
    expect((await state("twice")).finished_on).toBe("2025-03-25");

    // A book read once lists no All reads.
    await expand(page, ONCE_READ);
    await expect(row(page, ONCE_READ).getByRole("button", { name: /^All reads/ })).toHaveCount(0);
  });
});

// Task 4.5b (D-124): On deck by genre, and the Library's genre chip that keeps the filter. Own books under
// E2E genre names, own describe (the project runs one worker, in file order), removed after the last test.
test.describe("On deck by genre (4.5b)", () => {
  const prefix = "e2e-deck-";
  const FANTASY = "E2E Fantasy";
  const SCIFI = "E2E Sci-Fi";
  // id, title, its Calibre genre paths. Put On deck in this order, which is their rank (task 5.33), so each
  // genre section lists Both first.
  const books: [string, string, string[]][] = [
    ["both", "E2E Deck Both", [SCIFI, `${FANTASY}.E2E Epic Fantasy`]],
    ["fan", "E2E Deck Fantasy One", [`${FANTASY}.E2E Epic Fantasy`]],
    ["sci", "E2E Deck Sci-Fi One", [SCIFI]],
    ["none", "E2E Deck No Genre", []],
  ];

  const clean = () => db(async (sql) => {
    const ids = books.map(([id]) => prefix + id);
    await sql`DELETE FROM book_genres WHERE book_id = ANY(${ids}::text[])`;
    await sql`DELETE FROM reading_plan WHERE book_id = ANY(${ids}::text[])`;
    await sql`DELETE FROM book_status WHERE book_id = ANY(${ids}::text[])`;
    await sql`DELETE FROM books WHERE id = ANY(${ids}::text[])`;
  });

  test.beforeAll(async () => {
    await clean();
    await db(async (sql) => {
      for (const [id, title, genres] of books) {
        await sql`INSERT INTO books (id, title) VALUES (${prefix + id}, ${title})`;
        await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${prefix + id}, 'to_read')`;
        await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${prefix + id}, 'on_deck', (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = 'on_deck'))`;
        for (const g of genres) await sql`INSERT INTO book_genres (book_id, genre) VALUES (${prefix + id}, ${g})`;
      }
    });
  });
  test.afterAll(clean);

  const chips = (page: Page) => page.getByRole("group", { name: "On deck genre" });
  const chip = (page: Page, name: string) => chips(page).getByRole("link", { name, exact: true });
  const deck = (page: Page) => page.locator('section[data-plan="on_deck"]');
  const sections = (page: Page) => deck(page).locator("[data-deck-genre]");
  const titles = (section: Locator) => section.locator(".row-title");
  /** The distinct books every row on the panel draws: what the tab counts. */
  const distinctRows = (page: Page) => panel(page).locator(".row-title, .qtitle").evaluateAll((els) => new Set(els.map((e) => e.textContent)).size);

  async function openDeck(page: Page, path = "/books/status?tab=next") {
    await open(page, path);
    await expect(chip(page, FANTASY)).toBeVisible();
  }

  test("a Fantasy and a Sci-Fi section, the book in both in each, then No genre; the tab counts it once (AC-1, AC-2)", async ({ page }) => {
    await openDeck(page);
    await expect(deck(page).getByRole("heading", { level: 2 })).toHaveText(/^On deck\s*4 books$/);
    await expect(deck(page).getByRole("heading", { level: 3 })).toHaveText([
      /^E2E Fantasy\s*2 books$/, /^E2E Sci-Fi\s*2 books$/, /^No genre\s*1 book$/,
    ]);
    // By rank (task 5.33): the order they were put On deck in, inside each section.
    await expect(titles(sections(page).nth(0))).toHaveText(["E2E Deck Both", "E2E Deck Fantasy One"]);
    await expect(titles(sections(page).nth(1))).toHaveText(["E2E Deck Both", "E2E Deck Sci-Fi One"]);
    await expect(titles(sections(page).nth(2))).toHaveText(["E2E Deck No Genre"]);
    // The book in both is two rows and one count.
    expect(await counted(page, "Up next")).toBe(await distinctRows(page));
    // No genre has no chip; All and the genres do, and only one is current.
    await expect(chip(page, "No genre")).toHaveCount(0);
    await expect(chip(page, "All")).toHaveAttribute("aria-current", "true");
    await expect(chips(page).locator("a[aria-current]")).toHaveCount(1);
  });

  test("the Fantasy chip leaves only Fantasy, is in the URL, survives a reload and writes nothing (AC-1, AC-3)", async ({ page }) => {
    await openDeck(page);
    const before = await counted(page, "Up next");
    const rows = () => db(async (sql) => ({
      plan: (await sql`SELECT count(*)::int AS n FROM reading_plan`)[0].n,
      status: (await sql`SELECT count(*)::int AS n FROM book_status`)[0].n,
      genres: (await sql`SELECT count(*)::int AS n FROM book_genres`)[0].n,
    }));
    const was = await rows();
    const writes: string[] = [];
    page.on("request", (r) => { if (!["GET", "HEAD", "OPTIONS"].includes(r.method())) writes.push(`${r.method()} ${r.url()}`); });

    await chip(page, FANTASY).click();
    await expect(page).toHaveURL(/tab=next&genre=E2E\+Fantasy/);
    await expect(chip(page, FANTASY)).toHaveAttribute("aria-current", "true");
    await expect(sections(page)).toHaveCount(1);
    await expect(titles(sections(page))).toHaveText(["E2E Deck Both", "E2E Deck Fantasy One"]);
    await expect(deck(page).getByRole("heading", { level: 2 })).toHaveText(/^On deck\s*2 books$/);
    // The tab counts what it draws: Sci-Fi One and No genre are hidden.
    expect(await counted(page, "Up next")).toBe(before - 2);

    await page.reload();
    await expect(chip(page, FANTASY)).toHaveAttribute("aria-current", "true");
    await expect(titles(sections(page))).toHaveText(["E2E Deck Both", "E2E Deck Fantasy One"]);

    // All clears it, the other chip swaps it.
    await chip(page, "All").click();
    await expect(sections(page)).toHaveCount(3);
    await chip(page, SCIFI).click();
    await expect(titles(sections(page))).toHaveText(["E2E Deck Both", "E2E Deck Sci-Fi One"]);

    expect(writes).toEqual([]);
    expect(await rows()).toEqual(was);
  });

  test("in the Library, To read · On deck then a genre chip lists only that genre's On deck books (AC-1, AC-4)", async ({ page }) => {
    await page.goto("/books/list");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Library");
    await page.getByRole("link", { name: "To read", exact: true }).click();
    await page.getByRole("link", { name: "On deck", exact: true }).click();
    await expect(page).toHaveURL(/status=to_read&level=on_deck/);
    await page.getByRole("group", { name: "Genre" }).getByRole("link", { name: FANTASY, exact: true }).click();
    await expect(page).toHaveURL(/status=to_read&level=on_deck&genre=E2E\+Fantasy/);
    await expect(page.locator(".book-row .row-title")).toHaveText(["E2E Deck Both", "E2E Deck Fantasy One"]);
    await expect(page.getByRole("link", { name: "To read", exact: true })).toHaveAttribute("aria-current", "true");
  });

  test("the chips are named links, 44px on the phone, in a row that never widens the page; the sections are headings (AC-5)", FEEL, async ({ page }, info) => {
    await openDeck(page);
    const width = page.viewportSize()!.width;
    const links = chips(page).getByRole("link");
    await expect(links).toHaveText(["All", FANTASY, SCIFI]);
    const tall = width < 768 ? 44 : 24;
    for (const box of await links.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect))) {
      expect(box.height, `chip height at ${width}px`).toBeGreaterThanOrEqual(tall);
    }
    await floor(page);
    await screenshot(page, info, "books-up-next-genres");
    await chip(page, FANTASY).click();
    await expect(sections(page)).toHaveCount(1);
    await floor(page);
    await screenshot(page, info, "books-up-next-genre-chosen");
  });

  // Sets its own viewports and themes: runs once, in w390-light.
  test("360, 834 and 1280px, light and dark: no sideways page scroll, text 4.5:1, axe (AC-1, AC-5)", ONCE, async ({ page }, info) => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      for (const [width, height] of [[360, 780], [834, 1112], [1280, 800]]) {
        await page.setViewportSize({ width, height });
        await openDeck(page, "/books/status?tab=next&genre=E2E%20Fantasy");
        await floor(page);
        await screenshot(page, info, `books-up-next-genre-${width}-${colorScheme}`);
      }
    }
  });
});


// --- Task 5.9b, 2 of 3 (TASK-141; F-38, D-134): the status rows and Listen next link a book's names ---------------

test.describe("place links on the status rows and Listen next (5.9b)", () => {
  test.describe.configure({ mode: "serial" });
  const prefix = "e2e-pl-";
  const ids = { au: prefix + "au", un: prefix + "un", se: prefix + "se" };
  const SERIAL_LINKS = [
    ["Pl Author", `/books/authors/${ids.au}`], ["Pl World", `/books/universes/${ids.un}`], ["Pl Cycle", `/books/series/${ids.se}`],
  ];
  // [id, title, status]: a serial book and a standalone on In flight, in Done, and on the listen queue.
  const BOOKS = [
    ["flight-s", "E2E Pl Flight Serial", "reading"], ["flight-o", "E2E Pl Flight Lone", "reading"],
    ["done-s", "E2E Pl Done Serial", "read"], ["done-o", "E2E Pl Done Lone", "read"],
    ["listen-s", "E2E Pl Listen Serial", "to_read"], ["listen-o", "E2E Pl Listen Lone", "to_read"],
  ] as const;

  const clean = () => db(async (sql) => {
    await sql`DELETE FROM listen_queue WHERE book_id LIKE ${prefix + "%"}`;
    await sql`DELETE FROM books WHERE id LIKE ${prefix + "%"}`;
    await sql`DELETE FROM book_series WHERE id = ${ids.se}`;
    await sql`DELETE FROM book_universes WHERE id = ${ids.un}`;
    await sql`DELETE FROM authors WHERE id = ${ids.au}`;
  });
  const status = (id: string) => db(async (sql) =>
    (await sql`SELECT status FROM book_status WHERE user_id = ${E2E_USER} AND book_id = ${prefix + id}`)[0]?.status as string);

  test.beforeAll(async () => {
    await clean();
    await db(async (sql) => {
      await sql`INSERT INTO authors (id, name) VALUES (${ids.au}, 'Pl Author')`;
      await sql`INSERT INTO book_universes (id, name) VALUES (${ids.un}, 'Pl World')`;
      await sql`INSERT INTO book_series (id, name, author_id) VALUES (${ids.se}, 'Pl Cycle', ${ids.au})`;
      for (const [id, title, st] of BOOKS) {
        const serial = id.endsWith("-s");
        await sql`INSERT INTO books (id, title, author_id, series_id, series_position, universe_id)
                  VALUES (${prefix + id}, ${title}, ${ids.au}, ${serial ? ids.se : null}, ${serial ? 2 : null}, ${serial ? ids.un : null})`;
        await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
                  VALUES (${E2E_USER}, ${prefix + id}, ${st}, ${st === "read" ? "2026-03-02" : null}, ${st === "read" ? "exact" : "none"})`;
      }
      const [{ n }] = await sql`SELECT COALESCE(max(position), 0)::int AS n FROM listen_queue`;
      await sql`INSERT INTO listen_queue (book_id, position) VALUES (${prefix + "listen-s"}, ${n + 1}), (${prefix + "listen-o"}, ${n + 2})`;
    });
  });
  test.afterAll(clean);

  const line = (page: Page, title: string) =>
    page.locator("article.row, li.qrow").filter({ hasText: title }).locator(".row-sub, .qplace");
  const linksOf = (l: Locator) => l.getByRole("link").evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute("href")]));

  for (const [name, path, serial, lone] of [
    ["In flight", "/books/status", "E2E Pl Flight Serial", "E2E Pl Flight Lone"],
    ["Done", "/books/status?tab=done", "E2E Pl Done Serial", "E2E Pl Done Lone"],
    ["Listen next", "/books/status?tab=next", "E2E Pl Listen Serial", "E2E Pl Listen Lone"],
  ] as const) {
    test(`${name}: a book links its author, universe and series, the series named by itself; a standalone links its author only (AC-1, AC-2, AC-4)`, FEEL, async ({ page }, info) => {
      await page.goto(path);
      // Visible first: a streamed page holds its content in a hidden node until it swaps in.
      await expect(line(page, serial)).toBeVisible();
      await expect(line(page, serial)).toHaveText("Pl Author · Pl World · Pl Cycle #2");
      expect(await linksOf(line(page, serial))).toEqual(SERIAL_LINKS);
      await expect(line(page, serial).getByRole("link", { name: "Pl Cycle", exact: true })).toBeVisible();
      await expect(line(page, lone)).toHaveText("Pl Author");
      expect(await linksOf(line(page, lone))).toEqual([["Pl Author", `/books/authors/${ids.au}`]]);
      for (const link of await line(page, serial).getByRole("link").all()) {
        expect((await link.boundingBox())!.height, "each place link is 24px or more").toBeGreaterThanOrEqual(24);
      }
      await floor(page);
      await screenshot(page, info, `5.9b-status-${name.toLowerCase().replace(" ", "-")}-links`);
    });
  }

  test("AC-3: a place link on a status row opens its page and neither opens the row's status control nor changes its status", ONCE, async ({ page }) => {
    await page.goto("/books/status");
    const row = page.locator("article.row").filter({ hasText: "E2E Pl Flight Serial" });
    await expect(row).toBeVisible();
    await hydrated(row.locator(".status-toggle"));
    await row.locator(".row-sub").getByRole("link", { name: "Pl Cycle", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/books/series/${ids.se}$`));
    expect(await status("flight-s")).toBe("reading");
    await page.goBack();
    await expect(row).toBeVisible();
    await expect(row.getByRole("group", { name: "Status of E2E Pl Flight Serial" })).toHaveCount(0);
  });

  test("AC-3: a place link on a Listen next row opens its page and leaves the queue as it was", ONCE, async ({ page }) => {
    await page.goto("/books/status?tab=next");
    const row = page.locator("li.qrow").filter({ hasText: "E2E Pl Listen Serial" });
    await expect(row).toBeVisible();
    await hydrated(row.getByRole("button", { name: /^Reorder / }));
    await row.locator(".qplace").getByRole("link", { name: "Pl World", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/books/universes/${ids.un}`));
    expect(await status("listen-s")).toBe("to_read");
    const queue = await db(async (sql) => (await sql`SELECT book_id FROM listen_queue WHERE book_id LIKE ${prefix + "%"} ORDER BY position`).map((r) => r.book_id));
    expect(queue).toEqual([prefix + "listen-s", prefix + "listen-o"]);
  });
});

// Task 5.33, part 2 (TASK-208, D-210): On deck is reordered on Up next the way a quarter is, and every
// screen that lists it shows that order. With no genre chip chosen each On deck list carries the quarter's
// handle and ⋯ menu (*Move to top · Move up · Move down*, PATCH /api/plan with period on_deck, TASK-207);
// with a chip chosen the rows keep the one order and no reorder control shows. Inside each genre section the
// books run by rank. Own books, removed after the last test; every test writes or sets its own viewport and
// theme, so each runs once, in w390-light, and walks the widths it needs itself.
test.describe("On deck ranked (5.33)", () => {
  /** `ui.viewports` in `.claude/kit.json`: every width the floor is checked at. */
  const VIEWPORTS = [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]] as const;

  const P = "e2e-odr-";
  const FANTASY = "E2E Odr Fantasy";
  const SCIFI = "E2E Odr Sci-Fi";
  type Seed = { id: string; title: string; genres: string[] };
  // Titles that sort against the rank (Z, Y, X), so a list by title would read C, B, A.
  const A: Seed = { id: `${P}a`, title: "E2E Odr Zeta A", genres: [] };
  const B: Seed = { id: `${P}b`, title: "E2E Odr Yotta B", genres: [] };
  const C: Seed = { id: `${P}c`, title: "E2E Odr Xeno C", genres: [] };

  const clean = () => db(async (sql) => {
    await sql`DELETE FROM book_genres WHERE book_id LIKE ${P + "%"}`;
    await sql`DELETE FROM books WHERE id LIKE ${P + "%"}`;
  });

  /** A, B and C On deck at ranks 1–3 after any other On deck book, each with `genres` (by id) as its Calibre genres. */
  async function seed(genres: Record<string, string[]> = {}) {
    await clean();
    await db(async (sql) => {
      for (const b of [A, B, C]) {
        await sql`INSERT INTO books (id, title) VALUES (${b.id}, ${b.title})`;
        await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${b.id}, 'to_read')`;
        await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${b.id}, 'on_deck',
          (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = 'on_deck'))`;
        for (const g of genres[b.id] ?? []) await sql`INSERT INTO book_genres (book_id, genre) VALUES (${b.id}, ${g})`;
      }
    });
  }

  /** Our three in stored rank order, each with its place among them. */
  const stored = () => db(async (sql) =>
    (await sql`SELECT book_id FROM reading_plan WHERE user_id = ${E2E_USER} AND period = 'on_deck' AND book_id LIKE ${P + "%"} ORDER BY ordinal`)
      .map((r) => r.book_id as string));

  /** Puts A, B and C back at the end of On deck in that order, keeping the ordinals contiguous. */
  const rerank = () => db(async (sql) => {
    const [{ base }] = await sql`SELECT COALESCE(MIN(ordinal), 1) AS base FROM reading_plan
                                 WHERE user_id = ${E2E_USER} AND period = 'on_deck' AND book_id LIKE ${P + "%"}`;
    await sql.begin(async (tx) => {
      for (const [i, b] of [A, B, C].entries()) {
        await tx`UPDATE reading_plan SET ordinal = ${Number(base) + i} WHERE user_id = ${E2E_USER} AND period = 'on_deck' AND book_id = ${b.id}`;
      }
    });
  });

  const deck = (page: Page) => page.locator('section[data-plan="on_deck"]');
  /** The titles On deck draws, in order, among our three. */
  const deckTitles = (scope: Locator) => scope.locator(".qtitle, .row-title")
    .evaluateAll((els, p) => els.map((e) => e.textContent!.trim()).filter((t) => t.startsWith(p)), "E2E Odr ");
  const toast = (page: Page) => page.locator(".toast-region");
  const more = (page: Page, b: Seed) => deck(page).getByRole("button", { name: new RegExp(`^More for ${b.title}`) });

  async function openNext(page: Page, path = "/books/status?tab=next") {
    await page.goto(path);
    await expect(page.getByRole("tablist", { name: "Status" })).toBeVisible();
    await expect(deck(page)).toBeVisible();
  }

  test.describe("On deck ranked on Up next (no genres)", () => {
    test.describe.configure({ mode: "serial" });
    test.beforeAll(() => seed());
    test.afterAll(clean);
    test.beforeEach(rerank);

    test("AC-1, AC-2, AC-4: at 390 and 1280, Move up on B lists B, A, C; Undo puts A, B, C back; a reload and the dashboard keep the saved order", ONCE, async ({ page }) => {
      for (const [width, height] of [[390, 844], [1280, 800]] as const) {
        await rerank();
        await page.setViewportSize({ width, height });
        await openNext(page);
        expect(await deckTitles(deck(page))).toEqual([A.title, B.title, C.title]);

        // Every row has the quarter's handle, named for its book and On deck, and its ⋯ menu.
        for (const b of [A, B, C]) {
          await expect(deck(page).getByRole("button", { name: new RegExp(`^Reorder ${b.title}, position \\d of \\d+ in On deck$`) })).toHaveCount(1);
        }
        const menuB = more(page, B);
        await hydrated(menuB);
        await menuB.click();
        const menu = page.getByRole("menu", { name: new RegExp(`^More for ${B.title}`) });
        await expect(menu.getByRole("menuitem")).toHaveText(["Move to top", "Move up", "Move down"]);
        await menu.getByRole("menuitem", { name: "Move up" }).click();
        await expect.poll(async () => deckTitles(deck(page))).toEqual([B.title, A.title, C.title]);
        await expect.poll(stored).toEqual([B.id, A.id, C.id]);

        // The toast's Undo puts the order back, on screen and stored.
        await toastSettled(page);
        await toast(page).getByRole("button", { name: "Undo" }).click();
        await expect.poll(async () => deckTitles(deck(page))).toEqual([A.title, B.title, C.title]);
        await expect.poll(stored).toEqual([A.id, B.id, C.id]);

        // Move up again; a reload keeps it, and so does the books dashboard's On deck.
        await hydrated(more(page, B));
        await more(page, B).click();
        await page.getByRole("menu", { name: new RegExp(`^More for ${B.title}`) }).getByRole("menuitem", { name: "Move up" }).click();
        await expect.poll(stored).toEqual([B.id, A.id, C.id]);
        await page.reload();
        await expect(deck(page)).toBeVisible();
        expect(await deckTitles(deck(page))).toEqual([B.title, A.title, C.title]);

        await page.goto("/books");
        const side = page.locator('[data-slot="situation"]');
        await expect(side.getByRole("heading", { name: "On deck" })).toBeVisible();
        await expect.poll(async () => deckTitles(side)).toEqual([B.title, A.title, C.title]);
        await page.reload();
        await expect.poll(async () => deckTitles(side)).toEqual([B.title, A.title, C.title]);
      }
    });

    test("AC-6: every handle and menu item is a real control named for its book and On deck, at least 24px, 44px on a phone row", ONCE, async ({ page }) => {
      for (const [width, height] of [[390, 844], [1280, 800]] as const) {
        await page.setViewportSize({ width, height });
        await openNext(page);
        const min = width < 768 ? 44 : 24;
        for (const [i, b] of [A, B, C].entries()) {
          const handle = deck(page).getByRole("button", { name: new RegExp(`^Reorder ${b.title},`) });
          await expect(handle).toHaveAccessibleName(new RegExp(`^Reorder ${b.title}, position ${(await indexOf(page, b)) + 1} of \\d+ in On deck$`));
          const hb = (await handle.boundingBox())!;
          expect(Math.min(hb.width, hb.height), `${b.title} handle at ${width}`).toBeGreaterThanOrEqual(min);
          const m = more(page, b);
          await expect(m).toHaveAccessibleName(new RegExp(`^More for ${b.title}`));
          await m.scrollIntoViewIfNeeded();
          const mb = (await m.boundingBox())!;
          expect(Math.min(mb.width, mb.height), `${b.title} ⋯ at ${width}`).toBeGreaterThanOrEqual(min);
          if (i === 1) {
            await hydrated(m);
            await m.click();
            const items = page.getByRole("menu", { name: new RegExp(`^More for ${b.title}`) }).getByRole("menuitem");
            for (const it of await items.all()) expect((await it.boundingBox())!.height).toBeGreaterThanOrEqual(24);
            await page.keyboard.press("Escape");
          }
        }
      }
    });

    test("AC-6: under reduced motion the keyboard lift runs no animation, and the move is written", ONCE, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await openNext(page);
      const handle = deck(page).getByRole("button", { name: new RegExp(`^Reorder ${A.title},`) });
      await hydrated(handle);
      await handle.focus();
      await page.keyboard.press("Space");
      await expect(handle).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.press("ArrowDown");
      expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running"
        && !(a as CSSAnimation).animationName?.startsWith("toast")).length)).toBe(0);
      expect(await page.evaluate(() => getComputedStyle(document.querySelector('section[data-plan="on_deck"] .qrow')!).transitionDuration))
        .toMatch(/^0s(, 0s)*$/);
      await page.keyboard.press("Space");
      await expect.poll(stored).toEqual([B.id, A.id, C.id]);
    });

    test("AC-6: the On deck group holds the floor at every ui.viewports width, light and dark", ONCE, async ({ page }, info) => {
      // Each scheme in turn as the page's own, so every axe rule runs in dark too, not only the colour check the
      // helpers repeat in the other theme.
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        for (const [width, height] of VIEWPORTS) {
          await page.setViewportSize({ width, height });
          await openNext(page);
          await hydrated(more(page, A));
          await expectNoHorizontalScroll(page);
          await expectNoAxeViolations(page, AXE);
          expect(await contrastFailures(page), `on deck ${width} ${colorScheme}`).toEqual([]);
          await deck(page).scrollIntoViewIfNeeded();
          await screenshot(page, info, `on-deck-rank-${width}-${colorScheme}`);
        }
      }
    });
  });

  /** B's place among the handles On deck draws (other specs' On deck books may come first). */
  async function indexOf(page: Page, b: Seed) {
    const names = await deck(page).locator("button.drag").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label") ?? ""));
    return names.findIndex((n) => n.startsWith(`Reorder ${b.title},`));
  }

  test.describe("On deck ranked inside genre sections (AC-3)", () => {
    test.describe.configure({ mode: "serial" });
    // A (Fantasy), B (Sci-Fi), C (Fantasy) at ranks 1–3.
    test.beforeAll(() => seed({ [A.id]: [FANTASY], [B.id]: [SCIFI], [C.id]: [FANTASY] }));
    test.afterAll(clean);
    test.beforeEach(rerank);

    const section = (page: Page, genre: string) => deck(page).locator(`[data-deck-genre="${genre}"]`);
    const chip = (page: Page, name: string) => page.getByRole("group", { name: "On deck genre" }).getByRole("link", { name, exact: true });

    test("with All, each section runs by rank and carries the controls; a move inside Fantasy keeps Sci-Fi as it was", ONCE, async ({ page }) => {
      await openNext(page);
      expect(await deckTitles(section(page, FANTASY))).toEqual([A.title, C.title]);
      expect(await deckTitles(section(page, SCIFI))).toEqual([B.title]);
      await expect(section(page, FANTASY).getByRole("button", { name: `Reorder ${C.title}, position 2 of 2 in On deck, ${FANTASY}` })).toHaveCount(1);
      // B is Sci-Fi's only book: its handle stays, but there is nowhere to move it, so no ⋯ (an empty menu, ui-verifier R1).
      await expect(section(page, SCIFI).getByRole("button", { name: `Reorder ${B.title}, position 1 of 1 in On deck, ${SCIFI}` })).toHaveCount(1);
      await hydrated(section(page, SCIFI).locator("button.drag"));
      await expect(section(page, SCIFI).getByRole("button", { name: /^More for / })).toHaveCount(0);

      // Move up on C inside Fantasy: C takes A's rank, so it now leads On deck; B stays between in rank, Sci-Fi unchanged.
      const m = section(page, FANTASY).getByRole("button", { name: new RegExp(`^More for ${C.title}`) });
      await hydrated(m);
      await m.click();
      await page.getByRole("menu", { name: new RegExp(`^More for ${C.title}`) }).getByRole("menuitem", { name: "Move up" }).click();
      await expect.poll(stored).toEqual([C.id, A.id, B.id]);
      await expect.poll(async () => deckTitles(section(page, FANTASY))).toEqual([C.title, A.title]);
      expect(await deckTitles(section(page, SCIFI))).toEqual([B.title]);
    });

    test("with the Fantasy chip, at 390 and 1280, A then C and no handle or reorder menu", ONCE, async ({ page }) => {
      for (const [width, height] of [[390, 844], [1280, 800]] as const) {
        await page.setViewportSize({ width, height });
        await openNext(page);
        await chip(page, FANTASY).click();
        await expect(page).toHaveURL(/genre=E2E\+Odr\+Fantasy/);
        await expect(chip(page, FANTASY)).toHaveAttribute("aria-current", "true");
        await expect.poll(async () => deckTitles(deck(page))).toEqual([A.title, C.title]);
        await expect(deck(page).locator("button.drag")).toHaveCount(0);
        await expect(deck(page).getByRole("button", { name: /^More for / })).toHaveCount(0);
        await expect(deck(page).locator("ol.queue")).toHaveCount(0);
        await expectNoAxeViolations(page, AXE);
      }
    });
  });
});

// Task 5.48 (TASK-259, D-227 (2)): *In flight* and *Done* take the Library's *Sort*, their own order first. Own books,
// own describe: the titles don't sort as the default does, so *Title* is seen to reorder.
test.describe("the book tabs' Sort (5.48)", () => {
  const prefix = "e2e-st-so-";
  const books: [string, string, string, string | null][] = [
    // id, title, status, finished_on
    ["zulu", "E2E So Zulu", "reading", null],
    ["mike", "E2E So Mike", "reading", null],
    ["alpha", "E2E So Alpha", "listening", null],
    ["yankee", "E2E So Yankee", "read", "2026-05-01"],
    ["bravo", "E2E So Bravo", "read", "2024-03-01"],
    ["kilo", "E2E So Kilo", "read", null],
    ["echo", "E2E So Echo", "dnf", "2025-01-01"],
  ];
  test.beforeAll(() => db(async (sql) => {
    for (const [id, title, status, finished] of books) {
      await sql`INSERT INTO books (id, title) VALUES (${prefix + id}, ${title})`;
      await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
                VALUES (${E2E_USER}, ${prefix + id}, ${status}, ${finished}, ${finished ? "exact" : "none"})`;
    }
  }));
  test.afterAll(() => db((sql) => sql`DELETE FROM books WHERE id LIKE ${prefix + "%"}`));

  const titles = (page: Page) => panel(page).locator("section .rows article.row .row-title");
  const sortChip = (page: Page) => panel(page).getByRole("group", { name: "Order" }).getByRole("button");
  const menu = (page: Page) => panel(page).getByRole("group", { name: "Sort" });
  /** Whatever in the panel resolves to --danger (a list of books is no error): its markup, empty when none. */
  const dangerIn = async (page: Page) => {
    const danger = await tokenColour(page, "--danger");
    return panel(page).evaluate((root, d) => [...root.querySelectorAll("*")].filter((el) => {
      const s = getComputedStyle(el);
      return [s.color, s.backgroundColor, s.borderTopColor].includes(d);
    }).map((el) => el.outerHTML.slice(0, 80)), danger);
  };

  test("Sort names the tab's own order first; Title lists one list A–Z with sort=title in the URL; the default puts the groups back; a sort stays on its tab, the Listened chip keeps it; Up next has none (5.48 AC-1, AC-2, AC-3)",
    { tag: ["@at-w390-light", "@at-w1280-light"] }, async ({ page }, info) => {
      await open(page, "/books/status?tab=done");
      const sort = sortChip(page);
      await expect(sort).toHaveText("Sort: Latest finish");
      await expect(sort).toHaveAccessibleName("Sort: Latest finish");
      if ((page.viewportSize()?.width ?? 0) < 768) expect((await sort.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText([/^2026/, /^2024/, /^No year/]);
      await expect(titles(page)).toHaveText(["E2E So Yankee", "E2E So Bravo", "E2E So Kilo"]);
      // The floor before the panel opens: open, it covers the rows under it, whose targets axe then counts as crowded.
      await floor(page);

      // By keyboard: Enter opens it on the current choice, the default, listed first.
      await hydrated(sort);
      await sort.focus();
      await page.keyboard.press("Enter");
      await expect(menu(page).getByRole("link").first()).toHaveText("Latest finish");
      await expect(menu(page).getByRole("link", { name: "Latest finish" })).toBeFocused();
      await screenshot(page, info, "books-done-sort-open");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      await expect(menu(page).getByRole("link", { name: "Title" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\?tab=done&sort=title$/);
      await expect(sort).toHaveAccessibleName("Sort: Title, A–Z");
      // One list, no year headings, A–Z; Stopped still folded under it.
      await expect(panel(page).getByRole("heading", { level: 2 })).toHaveCount(0);
      await expect(titles(page)).toHaveText(["E2E So Bravo", "E2E So Kilo", "E2E So Yankee"]);
      await expect(panel(page).locator("details.stopped summary")).toHaveText(/^Stopped\s*1$/);
      await floor(page);
      expect(await dangerIn(page)).toEqual([]);
      // The Listened chip keeps the sort (AC-2).
      await expect(panel(page).getByRole("link", { name: "Listened" })).toHaveAttribute("href", "/books/status?tab=done&format=audio&sort=title");

      // The default puts the year groups back.
      await sort.click();
      await menu(page).getByRole("link", { name: "Latest finish" }).click();
      await expect(page).toHaveURL(/\?tab=done&sort=latest-finish$/);
      await expect(sort).toHaveText("Sort: Latest finish");
      await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText([/^2026/, /^2024/, /^No year/]);

      // A sort belongs to its tab: In flight opens on its own default (AC-2).
      await page.goto("/books/status?tab=done&sort=title");
      await tab(page, "In flight").click();
      await expect(page).toHaveURL(/\?tab=inflight$/);
      await expect(sortChip(page)).toHaveText("Sort: Reading first");
      await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText([/^Reading/, /^Listening/]);
      await expect(titles(page)).toHaveText(["E2E So Mike", "E2E So Zulu", "E2E So Alpha"]);
      await hydrated(sortChip(page));
      await sortChip(page).click();
      await menu(page).getByRole("link", { name: "Title" }).click();
      await expect(page).toHaveURL(/\?tab=inflight&sort=title$/);
      await expect(panel(page).getByRole("heading", { level: 2 })).toHaveCount(0);
      await expect(titles(page)).toHaveText(["E2E So Alpha", "E2E So Mike", "E2E So Zulu"]);
      await floor(page);

      // Up next is your order: no Sort.
      await tab(page, "Up next").click();
      await expect(page).toHaveURL(/\?tab=next$/);
      await expect(panel(page).getByRole("group", { name: "Order" })).toHaveCount(0);
    });
});
