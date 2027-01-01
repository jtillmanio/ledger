// @vitest-environment happy-dom
// Task 6.84, both parts (TASK-389, TASK-390; SA-92, SA-01): *Try again* on every error page asks for the page
// again, and every page has an error page at or above it. An error page takes Next's `retry`, which renders
// the segment on the server again; `reset` only redraws what the browser already has, so the failed read is
// still there. The files are found by themselves: a new `error.tsx` is pressed here without being named, and a
// new page with none above it fails. The browser half is test/e2e/error-pages.spec.ts.
import { readdirSync } from "node:fs";
import { act, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The prefix first: the entries come back without `src/app/`, so a file at the root would be missed.
const everything = readdirSync("src/app", { recursive: true, encoding: "utf8" })
  .map((entry) => `src/app/${entry.replaceAll("\\", "/")}`)
  .sort();
const named = (name: string) => everything.filter((file) => file.endsWith(`/${name}`));
const errorPages = named("error.tsx");
const pages = named("page.tsx");

/** The pages with no error page in their own folder or in any folder above it, up to `src/app`. */
function uncovered(allPages: string[], allErrorPages: string[]) {
  const guarded = allErrorPages.map((file) => file.slice(0, -"error.tsx".length));
  return allPages.filter((page) => !guarded.some((folder) => page.startsWith(folder)));
}

// Sign-in is outside the app: no navigation to keep, and its page reads nothing.
const EXCUSED = ["src/app/login/page.tsx"];

type ErrorPage = ComponentType<{ error: Error; retry: () => void; reset: () => void }>;

const load = async (file: string) =>
  ((await import(`../${file.replace(/\.tsx$/, "")}`)) as { default: ErrorPage }).default;

/** Draws the page, presses its *Try again*, and says what it drew and which of the two it called. */
async function press(Page: ErrorPage) {
  const retry = vi.fn();
  const reset = vi.fn();
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<Page error={new Error("x")} retry={retry} reset={reset} />));
  const drawn = host.cloneNode(true) as HTMLDivElement;
  const again = [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Try again");
  await act(async () => again?.click());
  act(() => root.unmount());
  host.remove();
  return { drawn, retry: retry.mock.calls.length, reset: reset.mock.calls.length };
}

describe("every error page", () => {
  it("finds the error pages by itself", () => {
    expect(errorPages).toContain("src/app/parked/error.tsx");
    expect(errorPages).toContain("src/app/@modal/(.)book/[id]/error.tsx");
  });

  it.each(errorPages)("%s: Try again asks for the page again", async (file) => {
    const { drawn, retry, reset } = await press(await load(file));

    expect({ retry, reset }).toEqual({ retry: 1, reset: 0 });
    // The line: one alert, a grey × that assistive tech skips, then what couldn't be done.
    const alerts = drawn.querySelectorAll('[role="alert"]');
    expect(alerts).toHaveLength(1);
    expect(alerts[0].querySelector('span[aria-hidden="true"]')?.textContent).toBe("×");
    expect(alerts[0].textContent?.trim()).toMatch(/^×\s*Couldn['’]t /);
    // The way out: one real button, the app's second button.
    const buttons = drawn.querySelectorAll("button");
    expect(buttons).toHaveLength(1);
    expect(buttons[0].textContent?.trim()).toBe("Try again");
    expect(buttons[0].getAttribute("type")).toBe("button");
    expect([...buttons[0].classList]).toEqual(expect.arrayContaining(["btn", "sec"]));
  });

  it("a page that calls reset is caught", async () => {
    const Old = ({ reset }: { reset: () => void }) => <button type="button" onClick={reset}>Try again</button>;
    expect(await press(Old)).toMatchObject({ retry: 0, reset: 1 });
  });

  // The line names what didn't load. Settings has no browser test: nothing in its reads can be made to fail.
  it.each([
    ["comics", "Comics"],
    ["books", "Books"],
    ["inbox", "Inbox"],
    ["settings", "Settings"],
  ])("%s says what didn't load", async (folder, heading) => {
    const { drawn } = await press(await load(`src/app/${folder}/error.tsx`));

    expect(drawn.querySelector("main h1")?.textContent).toBe(heading);
    expect(drawn.querySelector('[role="alert"]')?.textContent).toBe(`× Couldn't load your ${folder}.`);
  });
});

describe("every page", () => {
  it("finds the pages by itself", () => {
    expect(pages).toContain("src/app/comics/(dash)/page.tsx");
    expect(pages).toContain("src/app/@modal/(.)book/[id]/page.tsx");
  });

  it("every page has an error page at or above it, but sign-in", () => {
    expect(uncovered(pages, errorPages)).toEqual(EXCUSED);
  });

  it("a page with no error page above it is caught", () => {
    const made = ["src/app/x/page.tsx", "src/app/y/z/page.tsx", "src/app/yy/page.tsx"];
    // `yy` only starts the same as `y`: its folder is its own.
    expect(uncovered(made, ["src/app/y/error.tsx"])).toEqual(["src/app/x/page.tsx", "src/app/yy/page.tsx"]);
  });
});
