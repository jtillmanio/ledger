// @vitest-environment happy-dom
// Task 6.84, part 1 of 2 (TASK-389, SA-92): *Try again* on every error page asks for the page again. An
// error page takes Next's `retry`, which renders the segment on the server again; `reset` only redraws
// what the browser already has, so the failed read is still there. The pages are found by themselves: a
// new `error.tsx` is pressed here without being named. The browser half is test/e2e/error-pages.spec.ts.
import { readdirSync } from "node:fs";
import { act, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The prefix first: the entries come back without `src/app/`, so a page at the root would be missed.
const pages = readdirSync("src/app", { recursive: true, encoding: "utf8" })
  .map((entry) => `src/app/${entry.replaceAll("\\", "/")}`)
  .filter((file) => file.endsWith("/error.tsx"))
  .sort();

type ErrorPage = ComponentType<{ error: Error; retry: () => void; reset: () => void }>;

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
    expect(pages).toContain("src/app/parked/error.tsx");
    expect(pages).toContain("src/app/@modal/(.)book/[id]/error.tsx");
  });

  it.each(pages)("%s: Try again asks for the page again", async (file) => {
    const { default: Page } = (await import(`../${file.replace(/\.tsx$/, "")}`)) as { default: ErrorPage };
    const { drawn, retry, reset } = await press(Page);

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
});
