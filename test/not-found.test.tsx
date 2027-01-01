// Task 6.84 (TASK-390, SA-02): the app's own page for an address with nothing at it. It is drawn inside the
// layout, so the navigation is the layout's; the page itself is one <main>, one heading and one way on, to `/`,
// which opens the medium last used. The status and the look are test/e2e/error-pages.spec.ts.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import NotFound from "../src/app/not-found";

const markup = renderToStaticMarkup(createElement(NotFound));
const count = (tag: string) => markup.match(new RegExp(`<${tag}[\\s>]`, "g"))?.length ?? 0;

describe("the not-found page", () => {
  it("has one main, one heading and one link, which opens a dashboard", () => {
    expect([count("main"), count("h1"), count("a"), count("button")]).toEqual([1, 1, 1, 0]);
    expect(markup).toContain('href="/"');
  });

  it("says plainly what happened", () => {
    expect(markup).toContain("<h1>Page not found</h1>");
    expect(markup).toContain("Nothing at this address");
    expect(markup).toContain("Go to the dashboard");
  });
});
