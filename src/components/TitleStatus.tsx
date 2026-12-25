"use client";

import { useId, useState } from "react";
import { localToday } from "@/components/FinishDate";
import { ratedWords, RatingSelect, useWatchWrite } from "@/components/WatchWrite";
import type { ListSeason } from "@/db/watch-queries";
import { titleParkable } from "@/lib/parked";

/** A film's choices, books' order (`BookStatus`): *Dropped* is the grey stop, not a warning (MR-D24). */
const FILM_CHOICES = [
  { status: "to_watch", label: "To watch" },
  { status: "watching", label: "Watching" },
  { status: "watched", label: "Watched" },
  { status: "dropped", label: "Dropped" },
] as const;

/** A season's: never dropped or parked, a show is (D-213, D-214 (3)). */
const SEASON_CHOICES = FILM_CHOICES.slice(0, 3);

/** *Park* (task 8.8, TASK-200, D-105): after *Dropped*, grey like it (MR-D24), offered while parkable or parked. */
const PARK = { status: "parked", label: "Park" } as const;

/** The badge's words: a film's stored status, or a show's state derived in show_progress (2.20). */
const WORDS: Record<string, string> = {
  to_watch: "to watch", watching: "watching", watched: "watched", dropped: "dropped", parked: "parked",
  caught_up: "caught up", unknown: "no seasons yet",
};

/** States drawn as the grey badge, as a Read or DNF book's is: done with, or put down. */
const GREY = new Set(["watched", "caught_up", "dropped", "parked"]);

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
 * - **Park** (task 8.8, TASK-200, D-105): after *Dropped*, grey as it is (MR-D24), on a film or show To watch or
 *   Watching (`titleParkable`), and pressed while parked. A film leaves it by any other status; a show's second
 *   press takes it back, as *Dropped*'s does. A parked title leaves every tab and slot until the review (`/parked`).
 * - **The day**: *Watched on* (today, never after; cleared, unknown) goes with each Watched mark made from the
 *   open control (D-214 (2)); re-dating a watch is the history sheet's (8.4).
 * - **The rating**: 0.5 to 5 in half steps, *—* clears it.
 *
 * Every write is `useWatchWrite`'s (`POST /api/watch/status`, TASK-186), then the list is read again in place (no
 * reload), and the toast's Undo sends the server's own account of the change back. A write that fails says so in
 * the toast with *Retry*; one the server refuses shows its reason under the control.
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
  const { write, saving, refused } = useWatchWrite();
  const [open, setOpen] = useState(expanded);
  /** The day typed: null until it is (today, whatever day it is by then), `""` once cleared. */
  const [day, setDay] = useState<string | null>(null);
  const panelId = useId();
  const dayId = useId();
  const reasonId = useId();

  /** The day a Watched mark sends: left out for today (the server's Eastern today), `null` when cleared. */
  const watchedDay = (): { watchedOn?: string | null } => (day === null || day === localToday() ? {} : { watchedOn: day === "" ? null : day });

  const badge = WORDS[status] ?? status.replace(/_/g, " ");
  // *Park* while it can be parked (`titleParkable`, the server's TITLE_PARKS_FROM) or is: pressed, it shows why.
  const parkOffered = titleParkable(status) || status === "parked";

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
                {(parkOffered ? [...FILM_CHOICES, PARK] : FILM_CHOICES).map((c) => (
                  <button key={c.status} type="button" className={`opt${c.status === "dropped" || c.status === "parked" ? " dnf" : ""}`}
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
                    onClick={() => void write({ titleId }, { status: "watched", rewatch: true, ...watchedDay() }, `${name}: watched again`)}>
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
                          onClick={() => void write({ seasonId: s.id }, { status: "watched", rewatch: true, ...watchedDay() },
                            `${label}: watched again`)}>
                          Watched again
                        </button>
                      )}
                    </div>
                    <RatingSelect label={label} value={s.rating} disabled={saving}
                      onChange={(r) => void write({ seasonId: s.id }, { rating: r }, `${label}: ${ratedWords(r)}`)} />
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
                {parkOffered && (
                  <button type="button" className="opt dnf" aria-pressed={status === "parked"} aria-disabled={saving || undefined}
                    onClick={() => void write({ titleId }, { status: status === "parked" ? null : "parked" },
                      status === "parked" ? `${name}: not parked` : `${name}: parked`)}>
                    {PARK.label}
                  </button>
                )}
              </div>
            )}
            <RatingSelect label={name} value={rating} disabled={saving}
              onChange={(r) => void write({ titleId }, { rating: r }, `${name}: ${ratedWords(r)}`)} />
            <span className="title-day">
              <label htmlFor={dayId}>Watched on</label>
              <input id={dayId} type="date" value={day ?? localToday()} max={localToday()} aria-describedby={reasonId}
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

const dayFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** `2026-04-02` → *2 Apr 2026*: the day as stored, an Eastern day (D-67), read in UTC so it never shifts. */
function dayWords(day: string): string {
  return dayFormat.format(new Date(`${day}T00:00:00Z`));
}
