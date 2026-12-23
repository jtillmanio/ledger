"use client";

import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { releasesCall } from "@/components/releasesCall";
import { useUndo } from "@/components/Undo";

/**
 * A Coming out row whose date you typed, when Hardcover's differs (task 5.57, D-252): *Hardcover says 1 Jun 2027* and
 * *Use Hardcover's date*, which saves it as Hardcover's, so later checks keep it current. Undo puts yours back, typed.
 * The refresh takes this line away and may move the row to another month, so focus goes to the row's *Got it*. A save
 * that fails says so in grey, and the line stays.
 */
export default function HardcoverDate({ bookId, title, yours, theirs, words }: {
  bookId: string; title: string; yours: string; theirs: string;
  /** Hardcover's date as the row says a date. */
  words: string;
}) {
  const router = useRouter();
  const { push } = useUndo();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const taken = useRef(false);

  useLayoutEffect(() => {
    const mine = button.current;
    return () => {
      if (!taken.current || document.activeElement !== mine) return;
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>(`.rel-row[data-book="${CSS.escape(bookId)}"] .rel-got-btn`)?.focus();
      });
    };
  }, [bookId]);

  async function use() {
    if (saving || taken.current) return;
    setSaving(true);
    setProblem(null);
    const [mine, hardcovers] = [{ date: yours, source: "hand" }, { date: theirs, source: "hardcover" }];
    try {
      await releasesCall("PATCH", { bookId, from: mine, to: hardcovers });
      taken.current = true;
      router.refresh();
      push({
        label: "Using Hardcover's date", detail: `${title} · ${words}`,
        undo: async () => {
          await releasesCall("PATCH", { bookId, from: hardcovers, to: mine });
          taken.current = false;
          router.refresh();
        },
      });
    } catch (e) {
      setProblem(`Not saved: ${e instanceof Error ? e.message : "couldn't reach the server"}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <span className="row-sub rel-theirs">
      <span>Hardcover says {words}</span>
      <button ref={button} type="button" className="btn sec sm" aria-label={`Use Hardcover's date: ${title}`}
        aria-disabled={saving || undefined} onClick={() => void use()}>
        Use Hardcover&apos;s date
      </button>
      <span role="status">{problem}</span>
    </span>
  );
}
