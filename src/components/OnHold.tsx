"use client";

import { useState } from "react";

/**
 * A collapsed group under *In the middle of* with its count: *On hold* (task 5.12, D-118), the things followed
 * *Tracking* that are part-read, and *Waiting for the next one* (task 5.43, D-224), the series followed *Reading*
 * you have caught up on. A real button with `aria-expanded` opens it; the rows come from the server as `children`,
 * so closed they are `hidden`, not absent, and not read as part of the page. `id` names its head and rows
 * (`hold-head`, `hold-rows`), so two groups on one page never share an id.
 */
export default function OnHold({ count, children, name = "On hold", id = "hold" }: {
  count: number; children: React.ReactNode; name?: string; id?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className="prog-hold" aria-labelledby={`${id}-head`} data-hold={open ? "open" : "closed"}>
      <h2 id={`${id}-head`} className="group-head">
        <button type="button" className="prog-hold-btn" aria-expanded={open} aria-controls={`${id}-rows`}
                onClick={() => setOpen((o) => !o)}>
          <span className="prog-hold-chev" aria-hidden="true">&#8250;</span>
          {name} <span className="mono n">{count}</span>
        </button>
      </h2>
      <div id={`${id}-rows`} hidden={!open}>{children}</div>
    </section>
  );
}
