// @area: shared
// Task 6.98 (TASK-410; D-71; SA-41, SA-43): in a real browser on the TEST database, every secondary and icon button
// in the bottom bar, in a dashboard's header and on *Up next*'s posters, and the status badge that opens a control
// on books' and Watch's rows, has an outline of at least 3:1 against what is behind it, light and dark, at every
// width (AC-1, AC-2, AC-5); a badge that opens nothing has no outline; no row grows (AC-3); and an open badge, a
// closed one and a focused one can be told apart (AC-4). The rules themselves are test/control-states.test.ts.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { today } from "../../src/lib/finish-date";
import { testSql, type TestSql } from "../db";
import { daysBefore, film, season, show } from "../watch-fixtures";
import {
  E2E_RUN_ID,
  contrastFailures,
  expectNoAxeViolations,
  expectNoHorizontalScroll,
  hydrated,
  screenshot,
  tokenColour,
} from "./helpers";

// Every test sets its own sizes and themes: once, in w390-light.
const ONCE = { tag: "@at-w390-light" };
const AXE = [
  "nested-interactive", "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role",
  "aria-prohibited-attr", "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria",
  "target-size", "heading-order", "label", "label-content-name-mismatch", "select-name", "list", "listitem",
];
/** ui.viewports in .claude/kit.json. */
const VIEWPORTS = [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]] as const;
const SCHEMES = ["light", "dark"] as const;

const RUN = { id: "e2e-outline-run", issue: "e2e-outline-issue" };
const TO_READ = { id: "e2e-outline-to-read", title: "E2E Quilloutline To Read" };
const READING = { id: "e2e-outline-reading", title: "E2E Quilloutline Reading" };
const READ = { id: "e2e-outline-read", title: "E2E Quilloutline Read" };
const AGAIN = { id: "e2e-outline-again", title: "E2E Quilloutline Read Twice" };
const BOOKS = [TO_READ, READING, READ, AGAIN];
const SHOW = "tv-883001";
const FILM = "movie-883002";
const FILM_TWO = "movie-883003";
const SEEN = "movie-883004";
const DROPPED = "movie-883005";
const TITLES = [SHOW, FILM, FILM_TWO, SEEN, DROPPED];
const LIBRARY = "/books/list?q=quilloutline";
const WATCH_LIST = "/watch/list";

async function db<T>(fn: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

/** A book's status, reads and plan rows go with it; a run's placement and queue row with it; a title's seasons and
 * status rows with it. */
const clean = () => db(async (sql) => {
  await sql`DELETE FROM runs WHERE id = ${RUN.id}`;
  await sql`DELETE FROM issues WHERE id = ${RUN.issue}`;
  await sql`DELETE FROM books WHERE id = ANY(${BOOKS.map((b) => b.id)}::text[])`;
  await sql`DELETE FROM titles WHERE id = ANY(${TITLES}::text[])`;
});

test.beforeAll(async () => {
  await clean();
  await db(async (sql) => {
    await sql`INSERT INTO runs (id, title) VALUES (${RUN.id}, 'E2E Outline Run')`;
    await sql`INSERT INTO issues (id, label) VALUES (${RUN.issue}, 'E2E Outline (2001) #1')`;
    await sql`INSERT INTO run_issues (run_id, sequence, issue_id) VALUES (${RUN.id}, 1, ${RUN.issue})`;
    await sql`INSERT INTO run_queue (user_id, run_id, ordinal) VALUES (${E2E_USER}, ${RUN.id}, 1)`;

    for (const b of BOOKS) await sql`INSERT INTO books (id, title) VALUES (${b.id}, ${b.title})`;
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${TO_READ.id}, 'to_read')`;
    await sql`INSERT INTO book_status (user_id, book_id, status, started_on, started_on_precision)
      VALUES (${E2E_USER}, ${READING.id}, 'reading', ${today()}, 'exact')`;
    for (const b of [READ, AGAIN]) {
      await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
        VALUES (${E2E_USER}, ${b.id}, 'read', '2025-06-01', 'exact')`;
      await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision)
        VALUES (${E2E_USER}, ${b.id}, '2025-06-01', 'exact')`;
    }
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal, reread) VALUES (${E2E_USER}, ${AGAIN.id}, 'on_deck',
      (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = 'on_deck'), true)`;

    const now = today();
    await show(sql, SHOW, 2, { name: "E2E Outline Show" });
    await season(sql, SHOW, 1, "watched", { watched: daysBefore(now, 10) });
    await season(sql, SHOW, 2, "watching", { started: daysBefore(now, 3) });
    await film(sql, FILM, { name: "E2E Outline Film", status: "to_watch" });
    await film(sql, FILM_TWO, { name: "E2E Outline Second Film", status: "to_watch" });
    await film(sql, SEEN, { name: "E2E Outline Seen Film", status: "watched", watched: [daysBefore(now, 20)] });
    await film(sql, DROPPED, { name: "E2E Outline Dropped Film", status: "dropped" });
  });
});
test.afterAll(clean);

const bookRow = (page: Page, title: string) => page.locator(".rows .row.book-row").filter({ hasText: title });
const titleRow = (page: Page, id: string) => page.locator(`.title-row[data-title-id="${id}"]`);

/**
 * What the browser drew around `control`: its top border, and that colour over the backgrounds of everything above
 * it (never its own fill), composited over the page, as a contrast ratio. `shadow` is its box-shadow, with the same
 * ratio for the colour in it. Throws on a background image, so nothing passes unmeasured.
 */
const measure = (control: Locator) => control.evaluate((el) => {
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  type Rgb = [number, number, number];
  type Rgba = [number, number, number, number];
  const parse = (css: string): Rgba => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return a === 0 ? [0, 0, 0, 0] : [(r * 255) / a, (g * 255) / a, (b * 255) / a, a / 255];
  };
  const over = (top: Rgba, under: Rgb): Rgb =>
    [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])) as Rgb;
  const lum = (c: Rgb) => {
    const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: Rgb, b: Rgb) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  const root = parse(getComputedStyle(document.documentElement).backgroundColor);
  const body = parse(getComputedStyle(document.body).backgroundColor);
  const chain: Element[] = [];
  for (let n = el.parentElement; n; n = n.parentElement) chain.unshift(n);
  let behind = over(body, over(root, [255, 255, 255]));
  for (const n of chain) {
    const cs = getComputedStyle(n);
    if (cs.backgroundImage !== "none") throw new Error(`a background image behind the control: ${n.className}`);
    behind = over(parse(cs.backgroundColor), behind);
  }
  const cs = getComputedStyle(el);
  const against = (css: string) => ratio(over(parse(css), behind), behind);
  const shadowColour = cs.boxShadow.match(/^(rgba?\([^)]*\)|color\([^)]*\))/)?.[0];
  return {
    width: parseFloat(cs.borderTopWidth),
    style: cs.borderTopStyle,
    ratio: against(cs.borderTopColor),
    outline: cs.outlineStyle,
    shadow: cs.boxShadow,
    shadowRatio: shadowColour ? against(shadowColour) : null,
  };
});

type Control = { what: string; at: Locator; name: RegExp };

/** The bar's secondary button below 1024px, the header's from there up. */
const verb = (page: Page, width: number) =>
  page.locator(width < 1024 ? ".actionbar .btn.sec:visible" : ".headverbs .btn.sec:visible");

const PAGES: { slug: string; path: string; controls: (page: Page, width: number) => Control[] }[] = [
  {
    slug: "comics", path: "/comics",
    controls: (page, width) => [
      { what: "+ batch", at: verb(page, width), name: /batch/ },
      { what: "Start on Up next", at: page.locator(".shelf .start:visible"), name: /^Start / },
    ],
  },
  {
    slug: "run", path: `/comics/${E2E_RUN_ID}`,
    controls: (page) => [
      { what: "Mark through", at: page.locator(".actionbar .btn.sec:visible"), name: /^Mark through/ },
      { what: "Add issues", at: page.locator(".actionbar .iconbtn:visible"), name: /^Add issues$/ },
    ],
  },
  {
    slug: "books", path: "/books",
    controls: (page, width) => [
      { what: "finished", at: verb(page, width), name: new RegExp(`^Finished.*${READING.title}$`) },
      { what: "the reading book's badge", at: page.locator(".status-toggle:visible"), name: /^Status: / },
    ],
  },
  {
    slug: "watch", path: "/watch",
    controls: (page, width) => [
      { what: "+ Add", at: verb(page, width), name: /Add$/ },
      ...[FILM, FILM_TWO].map((id) => ({
        what: `Start on ${id}`, at: page.locator(`.watch-shelf [data-title-id="${id}"] .start`), name: /E2E Outline/,
      })),
    ],
  },
  {
    slug: "library", path: LIBRARY,
    controls: (page) => BOOKS.map((b) => ({
      what: `the badge of ${b.title}`, name: /^Status: /,
      // "…Read" is the start of "…Read Twice": the row is the one whose title ends there.
      at: page.locator(".rows .row.book-row")
        .filter({ has: page.getByText(b.title, { exact: true }) }).locator(".status-toggle"),
    })),
  },
  {
    slug: "watch-list", path: WATCH_LIST,
    controls: (page) => [SHOW, FILM, FILM_TWO, SEEN].map((id) => ({
      what: `the badge of ${id}`, at: titleRow(page, id).locator(".status-toggle"), name: /^Status of E2E Outline/,
    })),
  },
];

for (const p of PAGES) {
  test(`${p.path}: each control has an outline of 3:1 or more at every width, light and dark (AC-1, AC-2, AC-5)`, ONCE, async ({ page }, info) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto(p.path);
    for (const [width, height] of VIEWPORTS) {
      await page.setViewportSize({ width, height });
      for (const colorScheme of SCHEMES) {
        // Reduced motion: .btn fades its border colour, so a read just after the switch could be the other theme's.
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        const here = `${width}px ${colorScheme}`;
        for (const c of p.controls(page, width)) {
          await expect(c.at, `${c.what} at ${here}`).toHaveCount(1);
          await expect(c.at, `${c.what} at ${here}`).toBeVisible();
          await expect(c.at, `${c.what} at ${here}`).toHaveAccessibleName(c.name);
          await expect(c.at).not.toHaveAttribute("aria-disabled", "true");
          const drawn = await measure(c.at);
          expect(drawn.width, `${c.what} border width at ${here}`).toBeGreaterThanOrEqual(1);
          expect(drawn.style, `${c.what} border style at ${here}`).toBe("solid");
          expect(drawn.ratio, `${c.what} outline contrast at ${here}`).toBeGreaterThanOrEqual(3);
        }
        await expectNoHorizontalScroll(page);
        await screenshot(page, info, `outline-${p.slug}-${width}-${colorScheme}`);
        if (width === 360 || width === 1280) {
          expect(await contrastFailures(page), here).toEqual([]);
          // The run page's next-issue strip is excused from this rule by routes.spec.ts (*4 / 12*, named *4 of 12*),
          // which runs it on the rest of that page.
          await expectNoAxeViolations(page,
            p.slug === "run" ? AXE.filter((rule) => rule !== "label-content-name-mismatch") : AXE);
        }
      }
    }
  });
}

test("a badge that opens nothing has no outline (AC-1)", ONCE, async ({ page }) => {
  const badges: [string, () => Promise<Locator>][] = [
    [`${LIBRARY}&sort=plan`, async () => page.locator(".bdg.plan-reread").first()],
    ["/watch/status?tab=done", async () => {
      await page.locator("details.stopped summary").click();
      return page.locator("details.stopped").locator(".bdg", { hasText: "dropped" }).first();
    }],
  ];
  for (const [path, find] of badges) {
    for (const colorScheme of SCHEMES) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto(path);
      const badge = await find();
      await expect(badge).toBeVisible();
      await expect(badge).toHaveClass(/\bdn\b/);
      await expect(badge).not.toHaveClass(/status-toggle/);
      const drawn = await measure(badge);
      expect(drawn.width, `${path} ${colorScheme}`).toBe(0);
      expect(drawn.outline, `${path} ${colorScheme}`).toBe("none");
      // In dark a grey surface keeps its --rule hairline (STYLE_GUIDE §4.1): decoration, not a control's outline.
      if (colorScheme === "light") expect(drawn.shadow, path).toBe("none");
      else expect(drawn.shadowRatio, path).toBeLessThan(3);
    }
  }
});

test("the outline is drawn inside the badge: no row grows at 390px (AC-3)", ONCE, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const lists = [
    { path: LIBRARY, height: 24, rows: () => BOOKS.map((b) => page.locator(".rows .row.book-row")
      .filter({ has: page.getByText(b.title, { exact: true }) })) },
    { path: WATCH_LIST, height: 44, rows: () => [SHOW, FILM, FILM_TWO, SEEN].map((id) => titleRow(page, id)) },
  ];
  for (const list of lists) {
    await page.goto(list.path);
    const read = async () => {
      const out: { row: number; width: number; height: number }[] = [];
      for (const row of list.rows()) {
        const badge = (await row.locator(".status-toggle").boundingBox())!;
        out.push({ row: (await row.boundingBox())!.height, width: badge.width, height: badge.height });
      }
      return out;
    };
    await hydrated(list.rows()[0].locator(".status-toggle"));
    await page.evaluate(() => document.fonts.ready);
    const now = await read();
    // The box as it was before 6.98: no border, and `.bdg`'s own padding.
    await page.addStyleTag({
      content: ".status-toggle{border:0 !important;padding:.1875rem .4375rem !important}"
        + "@media (max-width:767px){.title-row .status-toggle{padding-inline:.75rem !important}}",
    });
    const before = await read();
    for (const [i, box] of now.entries()) {
      for (const key of ["row", "width", "height"] as const) {
        expect(Math.abs(box[key] - before[i][key]), `${list.path} row ${i + 1} ${key}`).toBeLessThanOrEqual(0.1);
      }
      expect(box.height, `${list.path} badge ${i + 1}`).toBeCloseTo(list.height, 0);
    }
  }
});

/** WCAG contrast of two opaque `rgb(…)` colours. */
function contrast(a: string, b: string) {
  const lum = (css: string) => {
    const [r, g, bl] = css.match(/[\d.]+/g)!.slice(0, 3).map((v) => {
      const s = Number(v) / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const look = (badge: Locator) => badge.evaluate((el) => {
  const cs = getComputedStyle(el);
  return { border: cs.borderTopColor, outline: cs.outlineStyle, ring: `${cs.outlineWidth} ${cs.outlineColor}`, offset: cs.outlineOffset };
});

test("an open badge, a closed one and a focused one can be told apart, light and dark (AC-4)", ONCE, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const badges = [
    { path: LIBRARY, badge: () => bookRow(page, TO_READ.title).locator(".status-toggle") },
    { path: WATCH_LIST, badge: () => titleRow(page, FILM).locator(".status-toggle") },
  ];
  for (const { path, badge } of badges) {
    for (const colorScheme of SCHEMES) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto(path);
      const toggle = badge();
      await hydrated(toggle);
      const here = `${path} ${colorScheme}`;
      const [edge, ink, brand] = await Promise.all(["--faint-deco", "--ink", "--brand"].map((t) => tokenColour(page, t)));
      const ring = `2px ${brand}`;
      const tabTo = async () => {
        await toggle.focus();
        await page.keyboard.press("Shift+Tab");
        await page.keyboard.press("Tab");
        await expect(toggle).toBeFocused();
      };

      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      const closed = await look(toggle);
      expect(closed.border, `closed ${here}`).toBe(edge);
      expect(closed.outline, `closed ${here}`).toBe("none");

      await tabTo();
      const focused = await look(toggle);
      expect(focused.border, `focused ${here}`).toBe(edge);
      expect([focused.outline, focused.ring, focused.offset], `focused ${here}`).toEqual(["solid", ring, "2px"]);

      await page.keyboard.press("Enter");
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await toggle.blur();
      const open = await look(toggle);
      expect(open.border, `open ${here}`).toBe(ink);
      expect(open.outline, `open ${here}`).toBe("none");
      expect(contrast(open.border, closed.border), `open against closed ${here}`).toBeGreaterThanOrEqual(3);

      await tabTo();
      const both = await look(toggle);
      expect(both.border, `open and focused ${here}`).toBe(ink);
      expect([both.outline, both.ring, both.offset], `open and focused ${here}`).toEqual(["solid", ring, "2px"]);
    }
  }
});
