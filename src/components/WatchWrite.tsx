"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useUndo } from "@/components/Undo";

/** What a status write names: a film's or show's title, or one season. */
export type WatchTarget = { titleId: string } | { seasonId: string };

/** 0.5 to 5 in half steps (D-214 (1)). */
const RATINGS = Array.from({ length: 10 }, (_, i) => (i + 1) / 2);

/**
 * The one write path of every watch status control (task 8.3, TASK-187; lifted out of `TitleStatus` for the season
 * sheet's control, task 8.4, TASK-192): `POST /api/watch/status` (TASK-186), then the page is read again in place
 * (no reload), and the toast's Undo sends the server's own account of the change back (`DELETE { change }`). A
 * write that fails says so in the toast with *Retry*; one the server refuses (a 400) sets `refused`, its reason,
 * for the control to show. `saving` is true while a write or the re-read is under way: a second one waits.
 */
export function useWatchWrite() {
  const router = useRouter();
  const { push, fail } = useUndo();
  const [busy, setBusy] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [refused, setRefused] = useState<string | null>(null);
  const saving = busy || refreshing;

  const refresh = () => startRefresh(() => router.refresh());

  async function write(target: WatchTarget, fields: Record<string, unknown>, label: string) {
    if (saving) return;
    setRefused(null);
    setBusy(true);
    try {
      const res = await fetch("/api/watch/status", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...target, ...fields }),
      });
      if (res.status === 400) {
        const { error } = (await res.json()) as { error?: string };
        setRefused(error ? `That wasn't saved: ${error}.` : "That wasn't saved.");
        return;
      }
      if (!res.ok) throw new Error(`status ${res.status}`);
      const { change } = (await res.json()) as { change: { appended: number | null } };
      refresh();
      // Already watched (a mark sent twice): nothing was written, and the first mark's Undo is the one to keep.
      if (fields.status === "watched" && change.appended === null) return;
      push({
        label,
        undo: async () => {
          const back = await fetch("/api/watch/status", {
            method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ change }),
          });
          if (!back.ok) throw new Error(back.status === 409 ? "it has changed since" : "undo failed");
          refresh();
        },
      });
    } catch {
      fail({ label: `${label} didn't save`, retry: () => void write(target, fields, label) });
    } finally {
      setBusy(false);
    }
  }

  return { write, saving, refused, setRefused };
}

/** The toast's words for a rating write: *rated 4.5*, or *rating cleared*. */
export const ratedWords = (r: number | null) => (r === null ? "rating cleared" : `rated ${r}`);

/** A rating select, *—* for none: its name says whose. `quiet` keeps the label for screen readers only, where a row's own key says *Rating*. */
export function RatingSelect({ label, value, disabled, onChange, quiet = false }: {
  label: string; value: number | null; disabled: boolean; onChange: (r: number | null) => void; quiet?: boolean;
}) {
  const id = useId();
  return (
    <span className="title-rating">
      <label htmlFor={id} className={quiet ? "sr-only" : undefined}>Rating<span className="sr-only"> for {label}</span></label>
      <select id={id} value={value === null ? "" : String(value)} aria-disabled={disabled || undefined}
        onChange={(e) => {
          if (disabled) return;
          const v = e.currentTarget.value;
          onChange(v === "" ? null : Number(v));
        }}>
        <option value="">—</option>
        {RATINGS.map((r) => <option key={r} value={String(r)}>{r}</option>)}
      </select>
    </span>
  );
}
