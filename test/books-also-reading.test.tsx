// @vitest-environment happy-dom
// Task 5.29 (TASK-176; STYLE_GUIDE §14.1, D-40): with more than one book in hand, Now names the others in one
// *Also reading* row. `AlsoReading` draws them in the order it is given (booksInHand's, after the hero: the
// page passes `hand.slice(1)`, so no extra read, AC-3), each title a link to its book's sheet, a Listening one
// with the headphones glyph inside its link (glyph plus text, 1.23), then *All in flight* to In flight. Given
// none, it draws nothing. The browser half is test/e2e/books-dashboard.spec.ts › more than one in hand.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AlsoReading } from "@/components/BooksNow";

type Other = { id: string; title: string; status: "reading" | "listening" };

function render(books: Other[]) {
  const html = renderToStaticMarkup(createElement(AlsoReading, { books }));
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const links = [...doc.querySelectorAll("a")].map((a) => ({
    href: a.getAttribute("href"),
    text: a.textContent?.trim(),
    glyph: a.querySelector('svg[role="img"]')?.getAttribute("aria-label") ?? null,
  }));
  return { html, doc, links };
}

describe("Also reading (5.29)", () => {
  it("names the others in the order given, each a link to its sheet, then All in flight to In flight (AC-1, AC-3)", () => {
    const { doc, links } = render([
      { id: "nov-20", title: "The Twentieth", status: "reading" },
      { id: "ear", title: "The Listen", status: "listening" },
    ]);
    expect(doc.querySelector(".now-also-kick")?.textContent).toBe("Also reading");
    expect(links).toEqual([
      { href: "/book/nov-20", text: "The Twentieth", glyph: null },
      { href: "/book/ear", text: "The Listen", glyph: "Listening" },
      { href: "/books/status?tab=inflight", text: "All in flight", glyph: null },
    ]);
  });

  it("keeps the order it is given, whatever the titles (AC-3)", () => {
    const { links } = render([
      { id: "z", title: "Zeta", status: "reading" },
      { id: "a", title: "Alpha", status: "reading" },
      { id: "m", title: "Mu", status: "listening" },
    ]);
    expect(links.map((l) => l.text)).toEqual(["Zeta", "Alpha", "Mu", "All in flight"]);
  });

  it("draws nothing with no other book in hand (AC-1)", () => {
    expect(render([]).html).toBe("");
  });
});
