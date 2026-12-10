"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { localToday } from "@/components/FinishDate";
import { useUndo } from "@/components/Undo";
import type { ListSeason } from "@/db/watch-queries";

/** A film's choices, books' order (`BookStatus`): *Dropped* is the grey stop, not a warning (MR-D24). */
const FILM_CHOICES = [
  { status: "to_watch", label: "To watch" },
  { status: "watching", label: "Watching" },
  { status: "watched", label: "Watched" },
  { status: "dropped", label: "Dropped" },
] as const;

/** A season's: never dropped or parked, a show is (D-213, D-214 (3)). */
const SEASON_CHOICES = FILM_CHOICES.slice(0, 3);

/** The badge's words: a film's stored status, or a show's state derived in show_progress (2.20). */
const WORDS: Record<string, string> = {
  to_watch: "to watch", watching: "watching", watched: "watched", dropped: "dropped", parked: "parked",
  caught_up: "caught up", unknown: "no seasons yet",
};

/** States drawn as the grey badge, as a Read or DNF book's is: done with, or put down. */
const GREY = new Set(["watched", "caught_up", "dropped", "parked"]);

/** 0.5 to 5 in half steps (D-214 (1)). */
const RATINGS = Array.from({ length: 10 }, (_, i) => (i + 1) / 2);

type Body = { titleId: string } | { seasonId: string };

/**
 * A film's or show's status, day and rating, in place on the watch list (task 8.3, TASK-187; F-51). Shaped like
 * books' control (`BookStatus`): collapsed, the row carries its status as a badge, which is the button that
 * opens it; a show's badge is its derived state, never a stored one.
 *
 * - **A film**: *To watch · Watching · Watched · Dropped*, the current one `aria-pressed`, each saved at once.
 *   Once watched, *Watched* stays pressed and does nothing; *Watched again* beside it logs the rewatch, so a
 *   second tap never logs a second watch by accident (TASK-186's note, roadmap 8.3).
 * - **A show**: one line per season (the season is the unit, D-179), each with *To watch · Watching · Watched*,
 *   *Watched again* once watched, and its own rating; then the show's own *Dropped*, which a second press takes
 *   back (a show's row stores only `dropped`, 2.20), and the show's rating.
 * - **The day**: *Watched on* (today, never after; cleared, unknown) goes with each Watched mark made from the
 *   open control (D-214 (2)); re-dating a watch is the history sheet's (8.4).
 * - **The rating**: 0.5 to 5 in half steps, *—* clears it.
 *
 * Every write is `POST /api/watch/status` (TASK-186), then the list is read again in place (no reload), and the
 * toast's Undo sends the server's own account of the change back (`DELETE { change }`). A write that fails says
 * so in the toast with *Retry*; one the server refuses shows its reason under the control.
 */
export default function TitleStatus({ titleId, kind, name, status, rating, watchedOn, seasons, expanded = false }: {
  titleId: string;
  kind: "movie" | "tv";
  name: string;
  /** A film's `title_status` (`to_watch` with no row), or a show's `show_progress` state. */
  status: string;
  rating: number | null;
  /** A film's first watch day; shown once watched. */
  watchedOn: string | null;
  seasons: ListSeason[];
  /** Open on first render, as the sheet draws it (task 8.4), the badge still closing it. */
  expanded?: boolean;
}) {
  const router = useRouter();
  const { push, fail } = useUndo();
  const [open, setOpen] = useState(expanded);
  const [busy, setBusy] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [refused, setRefused] = useState<string | null>(null);
  const [day, setDay] = useState(localToday);
  const panelId = useId();
  const dayId = useId();
  const reasonId = useId();
  const saving = busy || refreshing;

  const refresh = () => startRefresh(() => router.refresh());

  /** The day a Watched mark sends: left out for today (the server's Eastern today), `null` when cleared. */
  const watchedDay = (): { watchedOn?: string | null } => (day === localToday() ? {} : { watchedOn: day === "" ? null : day });

  async function write(target: Body, fields: Record<string, unknown>, label: string) {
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
      const { change } = (await res.json()) as { change: unknown };
      refresh();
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

  const badge = WORDS[status] ?? status.replace(/_/g, " ");
  const rated = (r: number | null) => (r === null ? "rating cleared" : `rated ${r}`);

  return (
    <>
      <span className="status-line">
        <button type="button" className={`bdg status-toggle${GREY.has(status) ? " dn" : ""}`}
          aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => setOpen((o) => !o)}>
          <span className="sr-only">Status of {name}: </span>{badge}
        </button>
      </span>
      {open && (
        <div id={panelId} className="title-panel" aria-busy={saving || undefined}>
          {kind === "movie" ? (
            <>
              <div className="opts status-group" role="group" aria-label={`Status of ${name}`}>
                {FILM_CHOICES.map((c) => (
                  <button key={c.status} type="button" className={`opt${c.status === "dropped" ? " dnf" : ""}`}
                    aria-pressed={status === c.status} aria-disabled={saving || undefined}
                    onClick={() => {
                      if (status === c.status) return;
                      void write({ titleId }, { status: c.status, ...(c.status === "watched" ? watchedDay() : {}) },
                        `${name}: ${WORDS[c.status]}`);
                    }}>
                    {c.label}
                  </button>
                ))}
              </div>
              {status === "watched" && (
                <p className="date-line">
                  <span className="small muted">{watchedOn ? `Watched ${dayWords(watchedOn)}` : "Watched, day unknown"}</span>
                  <button type="button" className="btn sec sm" aria-disabled={saving || undefined}
                    onClick={() => void write({ titleId }, { status: "watched", ...watchedDay() }, `${name}: watched again`)}>
                    Watched again
                  </button>
                </p>
              )}
            </>
          ) : (
            <ul className="season-lines" aria-label={`Seasons of ${name}`}>
              {seasons.map((s) => {
                const label = `${name} S${s.number}`;
                return (
                  <li key={s.id} className="season-line">
                    <span className="season-name">
                      S{s.number}
                      {(s.episodes !== null || s.air_year !== null) && (
                        <span className="small muted"> · {[s.episodes !== null ? `${s.episodes} ep` : null, s.air_year]
                          .filter((p) => p !== null).join(" · ")}</span>
                      )}
                    </span>
                    <div className="opts status-group" role="group" aria-label={`Status of ${label}`}>
                      {SEASON_CHOICES.map((c) => (
                        <button key={c.status} type="button" className="opt" aria-pressed={s.status === c.status}
                          aria-disabled={saving || undefined}
                          onClick={() => {
                            if (s.status === c.status) return;
                            void write({ seasonId: s.id },
                              { status: c.status, ...(c.status === "watched" ? watchedDay() : {}) },
                              `${label}: ${WORDS[c.status]}`);
                          }}>
                          {c.label}
                        </button>
                      ))}
                      {s.status === "watched" && (
                        <button type="button" className="opt" aria-disabled={saving || undefined}
                          onClick={() => void write({ seasonId: s.id }, { status: "watched", ...watchedDay() },
                            `${label}: watched again`)}>
                          Watched again
                        </button>
                      )}
                    </div>
                    <Rating label={label} value={s.rating} disabled={saving}
                      onChange={(r) => void write({ seasonId: s.id }, { rating: r }, `${label}: ${rated(r)}`)} />
                  </li>
                );
              })}
            </ul>
          )}
          <div className="title-whole">
            {kind === "tv" && (
              <div className="opts status-group" role="group" aria-label={`${name} as a whole`}>
                <button type="button" className="opt dnf" aria-pressed={status === "dropped"} aria-disabled={saving || undefined}
                  onClick={() => void write({ titleId }, { status: status === "dropped" ? null : "dropped" },
                    status === "dropped" ? `${name}: not dropped` : `${name}: dropped`)}>
                  Dropped
                </button>
              </div>
            )}
            <Rating label={name} value={rating} disabled={saving}
              onChange={(r) => void write({ titleId }, { rating: r }, `${name}: ${rated(r)}`)} />
            <span className="title-day">
              <label htmlFor={dayId}>Watched on</label>
              <input id={dayId} type="date" value={day} max={localToday()} aria-describedby={reasonId}
                onChange={(e) => setDay(e.currentTarget.value)} />
            </span>
          </div>
          {/* Always drawn while open, so a reason that appears is announced. */}
          <p id={reasonId} className="small muted sheet-reason" aria-live="polite">
            {refused ?? (day === "" ? "A Watched mark logs no day." : null)}
          </p>
        </div>
      )}
    </>
  );
}

/** A rating select, *—* for none: its name says whose. */
function Rating({ label, value, disabled, onChange }: {
  label: string; value: number | null; disabled: boolean; onChange: (r: number | null) => void;
}) {
  const id = useId();
  return (
    <span className="title-rating">
      <label htmlFor={id}>Rating<span className="sr-only"> for {label}</span></label>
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

const dayFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** `2026-04-02` → *2 Apr 2026*: the day as stored, an Eastern day (D-67), read in UTC so it never shifts. */
function dayWords(day: string): string {
  return dayFormat.format(new Date(`${day}T00:00:00Z`));
}
