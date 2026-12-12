// @area: shared
// Task 6.42 (TASK-256; D-224, D-227): a lifted row travels with the pointer. `ReorderList`, the one engine
// behind a shelf, the book quarters, On deck, Top books and the comics queue, carries the lifted row under
// the pointer or finger while the others slide aside (FLIP on the motion tokens); the drop writes once, as
// before, and Undo puts it back. Under reduced motion nothing slides: the row moves in whole steps. Carried
// to the screen's bottom edge, the row scrolls the page and stays under the pointer. Esc mid-drag puts every
// row back with no write, and a later move doesn't lift it again. The handle keeps its name and its 44px.
//
// The shelves, books, runs and the quarter are made here, under `e2e-rd-` ids no other spec uses, and
// removed after the last test; each test starts from the same rows.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { testSql, type TestSql } from "../db";
import { expectNoAxeViolations, hydrated, tokenColour } from "./helpers";

// A mouse drag reads the same at every width: it runs once, at w1280-light.
const MOUSE = { tag: "@at-w1280-light" };
const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-prohibited-attr",
  "aria-valid-attr-value", "aria-hidden-focus", "list", "listitem", "duplicate-id-aria", "target-size",
];

const BOOKS = Array.from({ length: 24 }, (_, i) => {
  const n = String(i + 1).padStart(2, "0");
  return { id: `e2e-rd-${n}`, title: `E2E Rd Book ${n}` };
});
const IDS = BOOKS.map((b) => b.id);
const [B1, B2, B3] = BOOKS;
const THREE = { id: "e2e-rd-three", name: "E2E Rd Three", books: [B1, B2, B3] };
// Taller than the screen at 1280×800 and at 390×844.
const TALL = { id: "e2e-rd-tall", name: "E2E Rd Tall", books: BOOKS };
const SHELVES = [THREE, TALL];
// A books quarter on Status → Up next, and three runs in the comics queue.
const QUARTER = "2027-Q3";
const PLANNED = ["a", "b", "c"].map((k) => ({ id: `e2e-rd-plan-${k}`, title: `E2E Rd Plan ${k.toUpperCase()}` }));
const RUNS = ["1", "2", "3"].map((k) => ({ id: `e2e-rd-run-${k}`, title: `E2E Rd Run ${k}` }));

async function db<T>(work: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

const clean = () => db(async (sql) => {
  await sql`DELETE FROM shelves WHERE id = ANY(${SHELVES.map((s) => s.id)}::text[])`;
  await sql`DELETE FROM run_queue WHERE run_id = ANY(${RUNS.map((r) => r.id)}::text[])`;
  await sql`DELETE FROM runs WHERE id = ANY(${RUNS.map((r) => r.id)}::text[])`;
  await sql`DELETE FROM issues WHERE id = ANY(${RUNS.map((r) => `${r.id}-1`)}::text[])`;
  await sql`DELETE FROM books WHERE id = ANY(${[...IDS, ...PLANNED.map((b) => b.id)]}::text[])`;
});

test.beforeAll(async () => {
  await clean();
  await db(async (sql) => {
    for (const b of [...BOOKS, ...PLANNED]) {
      await sql`INSERT INTO books (id, title) VALUES (${b.id}, ${b.title})`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${b.id}, 'to_read')`;
    }
    for (const r of RUNS) {
      await sql`INSERT INTO runs (id, title) VALUES (${r.id}, ${r.title})`;
      await sql`INSERT INTO issues (id, label) VALUES (${`${r.id}-1`}, ${`E2E Rd Comic #${r.id.slice(-1)}`})`;
      await sql`INSERT INTO run_issues (run_id, sequence, issue_id) VALUES (${r.id}, 1, ${`${r.id}-1`})`;
    }
  });
});
test.afterAll(clean);

// Every test starts from the same order: each shelf as listed, the quarter A B C, the queue 1 2 3.
test.beforeEach(async () => {
  await db(async (sql) => {
    await sql`DELETE FROM shelves WHERE id = ANY(${SHELVES.map((s) => s.id)}::text[])`;
    for (const s of SHELVES) {
      await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES (${s.id}, ${s.name}, ${E2E_USER}, 'books')`;
      for (const [i, b] of s.books.entries()) {
        await sql`INSERT INTO shelf_books (shelf_id, book_id, ordinal) VALUES (${s.id}, ${b.id}, ${i + 1})`;
      }
    }
    await sql`DELETE FROM reading_plan WHERE book_id = ANY(${PLANNED.map((b) => b.id)}::text[])`;
    for (const [i, b] of PLANNED.entries()) {
      await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${b.id}, ${QUARTER}, ${i + 1})`;
    }
    await sql`DELETE FROM run_queue WHERE user_id = ${E2E_USER}`;
    for (const [i, r] of RUNS.entries()) {
      await sql`INSERT INTO run_queue (user_id, run_id, ordinal) VALUES (${E2E_USER}, ${r.id}, ${i + 1})`;
    }
  });
});
test.afterEach(() => db((sql) => sql`DELETE FROM run_queue WHERE user_id = ${E2E_USER}`));

const stored = (shelf: string) => db(async (sql) =>
  (await sql<{ book_id: string }[]>`SELECT book_id FROM shelf_books WHERE shelf_id = ${shelf} ORDER BY ordinal, book_id`)
    .map((r) => r.book_id));

const rowOf = (list: Locator, title: string) => list.locator("> li").filter({ has: list.page().locator(".qtitle", { hasText: title }) });
const top = async (l: Locator) => (await l.boundingBox())!.y;

async function openShelf(page: Page, shelf: { id: string }) {
  await page.goto(`/books/shelves/${shelf.id}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

/** Counts the PATCHes sent to a path from here on: a drop writes once. */
function writes(page: Page, path: string) {
  const seen = { n: 0 };
  page.on("request", (r) => {
    if (r.method() === "PATCH" && new URL(r.url()).pathname.startsWith(path)) seen.n++;
  });
  return seen;
}

/** Presses the mouse on a row's handle, at its middle; answers where. */
async function press(page: Page, row: Locator) {
  const handle = row.locator(".drag");
  await hydrated(handle);
  const b = (await handle.boundingBox())!;
  const at = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  return at;
}

/** Counts the transform transitions that start on a row's `<li>` (the slide). */
async function countSlides(list: Locator) {
  await list.evaluate((ol) => {
    (window as unknown as { slides: string[] }).slides = [];
    ol.addEventListener("transitionrun", (e) => {
      const ev = e as TransitionEvent;
      const li = (ev.target as HTMLElement).closest("li");
      if (li && ev.propertyName === "transform" && li === ev.target) {
        (window as unknown as { slides: string[] }).slides.push(li.querySelector(".qtitle")?.textContent ?? "");
      }
    });
  });
  return () => list.page().evaluate(() => (window as unknown as { slides: string[] }).slides);
}

/** A synthetic touch on the handle or the window, as queue.spec's long press does. */
function touch(handle: Locator, type: string, x: number, y: number, on: "handle" | "window") {
  return handle.evaluate((el, a) => {
    const ev = new PointerEvent(a.type, { bubbles: true, pointerId: 9, pointerType: "touch", isPrimary: true, clientX: a.x, clientY: a.y });
    (a.on === "window" ? window : el).dispatchEvent(ev);
  }, { type, x, y, on });
}

test("the lifted row follows the mouse while the others stay put, the second slides up as the pointer passes its middle, the drop writes once and Undo puts it back; axe passes (Check, AC-1)", MOUSE, async ({ page }) => {
  await openShelf(page, THREE);
  const list = page.locator(".shelf-books ol.queue");
  const [r1, r2, r3] = [B1, B2, B3].map((b) => rowOf(list, b.title));
  const [y1, y2, y3] = [await top(r1), await top(r2), await top(r3)];
  const h2 = (await r2.boundingBox())!.height;
  const slides = await countSlides(list);
  const sent = writes(page, `/api/shelves/${THREE.id}`);

  const at = await press(page, r1);
  await page.mouse.move(at.x, at.y + 30, { steps: 6 });
  await expect(r1).toHaveAttribute("data-lifted", "true");
  await expect.poll(async () => Math.abs((await top(r1)) - y1 - 30)).toBeLessThanOrEqual(2);
  expect(await top(r2)).toBeCloseTo(y2, 0);
  expect(await top(r3)).toBeCloseTo(y3, 0);
  await expectNoAxeViolations(page, AXE);

  // On past the second row's middle: the second slides up into the first place, the lifted row still under the pointer.
  const py = y2 + h2 * 0.75;
  await page.mouse.move(at.x, py, { steps: 6 });
  await expect(list.locator(".qtitle")).toHaveText([B2, B1, B3].map((b) => b.title));
  await expect.poll(slides).toContain(B2.title);
  await expect.poll(async () => Math.abs((await top(r2)) - y1)).toBeLessThanOrEqual(1);
  const lifted = (await r1.boundingBox())!;
  expect(py).toBeGreaterThanOrEqual(lifted.y);
  expect(py).toBeLessThanOrEqual(lifted.y + lifted.height);

  await page.mouse.up();
  await expect.poll(() => stored(THREE.id)).toEqual([B2, B1, B3].map((b) => b.id));
  await expect(page.locator(".toast")).toContainText(`Moved ${B1.title}`);
  expect(sent.n).toBe(1);
  await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => stored(THREE.id)).toEqual([B1, B2, B3].map((b) => b.id));
  await expect(list.locator(".qtitle")).toHaveText([B1, B2, B3].map((b) => b.title));
});

test("under reduced motion the lifted row moves only in whole steps, nothing slides and no row has a transition (Check, AC-1, AC-4)", MOUSE, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openShelf(page, THREE);
  const list = page.locator(".shelf-books ol.queue");
  const [r1, r2] = [B1, B2].map((b) => rowOf(list, b.title));
  const [y1, y2] = [await top(r1), await top(r2)];
  const h2 = (await r2.boundingBox())!.height;
  const slides = await countSlides(list);

  const at = await press(page, r1);
  await page.mouse.move(at.x, at.y + 30, { steps: 6 });
  await expect(r1).toHaveAttribute("data-lifted", "true");
  expect(await top(r1)).toBeCloseTo(y1, 0);
  const durations = await list.locator("> li").evaluateAll((lis) => lis.map((li) => getComputedStyle(li).transitionDuration));
  expect(durations.flatMap((d) => d.split(/,\s*/)).filter((d) => d !== "0s")).toEqual([]);

  // Past the second row's middle: one whole step, the second row in the first place at once.
  await page.mouse.move(at.x, y2 + h2 * 0.75, { steps: 6 });
  await expect(list.locator(".qtitle")).toHaveText([B2, B1, B3].map((b) => b.title));
  expect(await top(r2)).toBeCloseTo(y1, 0);
  expect(await top(r1)).toBeCloseTo(y1 + h2, 0);
  await page.mouse.up();
  await expect.poll(() => stored(THREE.id)).toEqual([B2, B1, B3].map((b) => b.id));
  expect(await slides()).toEqual([]);
});

test("held at the screen's bottom edge, the lifted row scrolls the page and stays under the pointer; the drop writes one move to the place shown (Check, AC-1)", MOUSE, async ({ page }) => {
  await openShelf(page, TALL);
  const list = page.locator(".shelf-books ol.queue");
  const r1 = rowOf(list, B1.title);
  const sent = writes(page, `/api/shelves/${TALL.id}`);
  const height = page.viewportSize()!.height;
  expect(await list.evaluate((ol) => ol.getBoundingClientRect().bottom)).toBeGreaterThan(height * 1.5);
  expect(await page.evaluate(() => scrollY)).toBe(0);

  const at = await press(page, r1);
  const py = height - 30;
  await page.mouse.move(at.x, py, { steps: 10 });
  await expect(r1).toHaveAttribute("data-lifted", "true");
  // The page moves while the pointer holds still, and the row stays under it.
  await expect.poll(() => page.evaluate(() => scrollY), { timeout: 5_000 }).toBeGreaterThan(150);
  const box = (await r1.boundingBox())!;
  expect(py).toBeGreaterThanOrEqual(box.y);
  expect(py).toBeLessThanOrEqual(box.y + box.height);

  // Held on, the scroll stops once the list's end is on screen, short of the page's end, with the row
  // (now last) still under the pointer: it never leaves the pointer for the page below the list.
  const settled = async () => {
    const a = await page.evaluate(() => scrollY);
    await page.waitForTimeout(250);
    return a === (await page.evaluate(() => scrollY));
  };
  await expect.poll(settled, { timeout: 10_000 }).toBe(true);
  expect(await page.evaluate(() => scrollY)).toBeLessThan(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight - 1));
  const end = (await r1.boundingBox())!;
  expect(py).toBeGreaterThanOrEqual(end.y);
  expect(py).toBeLessThanOrEqual(end.y + end.height);

  await page.mouse.up();
  await expect(r1).not.toHaveAttribute("data-lifted");
  const shown = await list.locator(".qtitle").allTextContents();
  expect(shown.indexOf(B1.title)).toBe(BOOKS.length - 1);
  const byTitle = new Map(BOOKS.map((b) => [b.title, b.id]));
  await expect.poll(() => stored(TALL.id)).toEqual(shown.map((t) => byTitle.get(t)));
  await expect(page.locator(".toast")).toContainText(`Moved ${B1.title}`);
  expect(sent.n).toBe(1);
});

test("a mouse let go before its lift reaches the screen leaves nothing lifted and scrolls nothing (PR #472 review)", MOUSE, async ({ page }) => {
  await openShelf(page, TALL);
  const list = page.locator(".shelf-books ol.queue");
  const handle = rowOf(list, B1.title).locator(".drag");
  await hydrated(handle);
  const b = (await handle.boundingBox())!;
  // Down, a move into the bottom edge band and up, in one task: React hasn't drawn the lift when the up comes.
  await handle.evaluate((el, at) => {
    const ev = (type: string, y: number) => new PointerEvent(type, { bubbles: true, pointerId: 11, pointerType: "mouse", isPrimary: true, button: 0, clientX: at.x, clientY: y });
    el.dispatchEvent(ev("pointerdown", at.y));
    window.dispatchEvent(ev("pointermove", innerHeight - 10));
    window.dispatchEvent(ev("pointerup", innerHeight - 10));
  }, { x: b.x + b.width / 2, y: b.y + b.height / 2 });
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await expect(list.locator("li[data-lifted]")).toHaveCount(0);
});

test("at 390px with touch, the long press lifts the row, it follows the finger, and held at the bottom edge it scrolls the page (Check, AC-1)", { tag: "@at-w390-touch" }, async ({ page }) => {
  await openShelf(page, TALL);
  const list = page.locator(".shelf-books ol.queue");
  const r1 = rowOf(list, B1.title);
  const handle = r1.locator(".drag");
  await hydrated(handle);
  const y1 = await top(r1);
  const b = (await handle.boundingBox())!;
  const x = b.x + b.width / 2;
  const y = b.y + b.height / 2;

  await touch(handle, "pointerdown", x, y, "handle");
  await expect(r1).toHaveAttribute("data-lifted", "true");
  await touch(handle, "pointermove", x, y + 30, "window");
  await expect.poll(async () => Math.abs((await top(r1)) - y1 - 30)).toBeLessThanOrEqual(2);

  const height = page.viewportSize()!.height;
  await touch(handle, "pointermove", x, height - 30, "window");
  await expect.poll(() => page.evaluate(() => scrollY), { timeout: 5_000 }).toBeGreaterThan(100);
  await touch(handle, "pointerup", x, height - 30, "window");
  await expect(r1).not.toHaveAttribute("data-lifted");
});

test("the same lift follows the mouse on the comics Up next queue and on a books quarter (AC-2)", MOUSE, async ({ page }) => {
  for (const { url, list, title } of [
    { url: "/comics/status?tab=next", list: page.locator("ol.queue").filter({ hasText: RUNS[0].title }), title: RUNS[0].title },
    { url: "/books/status?tab=next", list: page.locator('ol[aria-label="Q3 2027"]'), title: PLANNED[0].title },
  ]) {
    await page.goto(url);
    const row = rowOf(list, title);
    await expect(row).toBeVisible();
    const y1 = await top(row);
    const at = await press(page, row);
    await page.mouse.move(at.x, at.y + 30, { steps: 6 });
    await expect(row).toHaveAttribute("data-lifted", "true");
    await expect.poll(async () => Math.abs((await top(row)) - y1 - 30)).toBeLessThanOrEqual(2);
    // Esc puts it back with no write.
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(row).not.toHaveAttribute("data-lifted");
  }
});

test("dropped outside the list's box, the row lands where it last showed; Esc mid-drag puts every row back with no write, and a later move lifts nothing (AC-3)", MOUSE, async ({ page }) => {
  await openShelf(page, THREE);
  const list = page.locator(".shelf-books ol.queue");
  const [r1, r2] = [B1, B2].map((b) => rowOf(list, b.title));
  const box = (await list.boundingBox())!;
  const y2 = await top(r2);
  const h2 = (await r2.boundingBox())!.height;
  const sent = writes(page, `/api/shelves/${THREE.id}`);

  const at = await press(page, r1);
  await page.mouse.move(at.x, y2 + h2 * 0.75, { steps: 6 });
  await expect(list.locator(".qtitle")).toHaveText([B2, B1, B3].map((b) => b.title));
  await page.mouse.move(box.x - 40, y2 + h2 * 0.75, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => stored(THREE.id)).toEqual([B2, B1, B3].map((b) => b.id));
  await expect.poll(() => sent.n).toBe(1);

  // Esc mid-drag: every row back, no write; moving on with the button still down lifts nothing.
  const first = rowOf(list, B2.title);
  const from = await press(page, first);
  const y3 = await top(rowOf(list, B3.title));
  await page.mouse.move(from.x, y3 + h2 * 0.75, { steps: 6 });
  await expect(list.locator(".qtitle")).toHaveText([B1, B3, B2].map((b) => b.title));
  await page.keyboard.press("Escape");
  await expect(list.locator(".qtitle")).toHaveText([B2, B1, B3].map((b) => b.title));
  await expect(list.locator("li[data-lifted]")).toHaveCount(0);
  await page.mouse.move(from.x, from.y + 120, { steps: 6 });
  await expect(list.locator("li[data-lifted]")).toHaveCount(0);
  await expect(list.locator(".qtitle")).toHaveText([B2, B1, B3].map((b) => b.title));
  await page.mouse.up();
  await page.waitForTimeout(300);
  expect(sent.n).toBe(1);
  expect(await stored(THREE.id)).toEqual([B2, B1, B3].map((b) => b.id));
});

test("on the phone the handle keeps its name and its 44px target, and nothing resolves to --danger while a row is lifted (AC-4)", { tag: "@at-w390-light" }, async ({ page }) => {
  await openShelf(page, THREE);
  const list = page.locator(".shelf-books ol.queue");
  const r1 = rowOf(list, B1.title);
  const handle = r1.locator(".drag");
  await expect(handle).toHaveAccessibleName(`Reorder ${B1.title}, position 1 of 3`);
  const b = (await handle.boundingBox())!;
  expect(b.width).toBeGreaterThanOrEqual(44);
  expect(b.height).toBeGreaterThanOrEqual(44);

  const at = await press(page, r1);
  await page.mouse.move(at.x, at.y + 30, { steps: 6 });
  await expect(r1).toHaveAttribute("data-lifted", "true");
  await expect(handle).toHaveAccessibleName(`Reorder ${B1.title}, position 1 of 3`);
  const danger = await tokenColour(page, "--danger");
  const red = await page.locator("main").evaluate((main, d) => [...main.querySelectorAll("*")].filter((el) => {
    const s = getComputedStyle(el);
    return [s.color, s.backgroundColor, s.borderTopColor].includes(d);
  }).map((el) => el.outerHTML.slice(0, 80)), danger);
  expect(red).toEqual([]);
  await page.keyboard.press("Escape");
  await page.mouse.up();
});
