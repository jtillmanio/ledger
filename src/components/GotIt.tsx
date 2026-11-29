"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Menu from "@/components/Menu";
import { useUndo } from "@/components/Undo";
import { useBookWrite } from "@/components/useBookWrite";

/** One call to `/api/releases` (task 5.7b): *Remove* or its undo. Throws on anything but 2xx, with the server's words. */
async function releasesCall(method: "DELETE" | "POST", body: object): Promise<void> {
  const res = await fetch("/api/releases", {
    method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  if (!res.ok) {
    const { error } = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(error ?? "the server refused it");
  }
}

/**
 * A *Coming out* row, its **Got it** and its `⋯` (task 5.7, D-35; task 5.7b, D-185). The row's text is the
 * page's (server-rendered, passed as `children`); this adds the verbs. *Got it* writes `to_read` for a book that
 * has no status row yet (it moves to Someday, off this list), through `useBookWrite` as the Library's controls do,
 * so the toast's Undo is the server's own account of what it changed and leaves no status row behind. The `⋯`,
 * named *More for <title>*, holds *Remove*, grey and never `--danger` (6.24, D-177): it soft-deletes the book
 * (`DELETE /api/releases`), and the toast's Undo brings it back (`POST … restore`). Either way the row hides on
 * save with no reload (`router.refresh` follows and the server's list agrees), focus moving to the same control
 * on the next row, and an Undo shows it again. A refused or failed save keeps the row and says so in a neutral
 * line, never red. *Got it* is named for the book (label in name): 44px on a phone row, 32px from the tablet up;
 * the `⋯` is 44px at every width (globals.css `.rel-got`).
 */
export default function GotIt({ bookId, title, children }: { bookId: string; title: string; children: React.ReactNode }) {
  const write = useBookWrite();
  const router = useRouter();
  const { push } = useUndo();
  const [gone, setGone] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const row = useRef<HTMLElement>(null);

  /**
   * The control of the same kind (`selector`) on the row next to one about to leave, else the one before, else the
   * page's heading: focus never falls to the body.
   */
  function handOffFocus(selector: string) {
    const all = [...document.querySelectorAll<HTMLButtonElement>(`.rel-row ${selector}`)];
    const mine = row.current?.querySelector<HTMLButtonElement>(selector);
    const at = mine ? all.indexOf(mine) : -1;
    const next = all[at + 1] ?? all[at - 1];
    (next ?? document.querySelector<HTMLElement>("h1"))?.focus();
  }

  async function got() {
    if (saving) return;
    setSaving(true);
    setProblem(null);
    try {
      const done = await write({
        bookId, status: "to_read", name: title, was: "to_read", detail: "Was coming out",
        onSaved: () => { handOffFocus(".rel-got-btn"); setGone(true); },
        onUndone: () => setGone(false),
      });
      if ("refused" in done) setProblem(`Not saved: ${done.refused}.`);
    } catch {
      setProblem("Couldn't save that. Nothing changed.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (saving) return;
    setSaving(true);
    setProblem(null);
    try {
      await releasesCall("DELETE", { bookId });
      handOffFocus(".row-more-btn");
      setGone(true);
      router.refresh();
      push({
        label: `Removed ${title} from Coming out`,
        undo: async () => {
          await releasesCall("POST", { bookId, restore: true });
          setGone(false);
          router.refresh();
        },
      });
    } catch (e) {
      setProblem(`Not removed: ${e instanceof Error ? e.message : "couldn't reach the server"}`);
    } finally {
      setSaving(false);
    }
  }

  if (gone) return null;
  return (
    <article ref={row} className="row book-row rel-row">
      {children}
      <span className="rel-got">
        <span className="rel-verbs">
          <button type="button" className="btn sm rel-got-btn" aria-label={`Got it: ${title}`} aria-disabled={saving || undefined}
            onClick={() => void got()}>
            Got it
          </button>
          <Menu label={`More for ${title}`} className="row-more-btn" items={[{ label: "Remove", onSelect: () => void remove() }]}>
            ⋯
          </Menu>
        </span>
        {problem && <span className="row-sub" role="status">{problem}</span>}
      </span>
    </article>
  );
}
