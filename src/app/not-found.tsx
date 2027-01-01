import type { Metadata } from "next";

import EmptySlate from "@/components/EmptySlate";

export const metadata: Metadata = { title: "Page not found · Ledger" };

/**
 * The app's not-found page (task 6.84, SA-02): for a wrong address and for every `notFound()`. The layout draws
 * the navigation around it. Nothing is read, so it says nothing about what was there.
 */
export default function NotFound() {
  return (
    <main>
      <h1>Page not found</h1>
      <EmptySlate title="Nothing at this address" href="/" label="Go to the dashboard">
        It may be mistyped, or what it showed was removed.
      </EmptySlate>
    </main>
  );
}
