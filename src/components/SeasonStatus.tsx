"use client";

import { ratedWords, RatingSelect, useWatchWrite } from "@/components/WatchWrite";
import { dayWhen } from "@/lib/format";

/** A season takes three statuses, never dropped or parked: a show is (`season_status` CHECK, D-213, D-214 (3)). */
const CHOICES = [
  { status: "to_watch", label: "To watch", words: "to watch" },
  { status: "watching", label: "Watching", words: "watching" },
  { status: "watched", label: "Watched", words: "watched" },
] as const;

/** A day as a row says it (`2 Nov`, `3 Mar 2025` outside this year; an Eastern day, D-67). */
const day = (on: string) => dayWhen(on, "exact") ?? on;

/**
 * A season's record and the one verb the sheet is for (task 8.4, TASK-192; F-29, frame B23): the status as
 * a segmented row, *Started* and *Finished* as the status row keeps them, your rating and note, then (`children`, the
 * watch history the server drew) the caption and the footer's *Mark season N watched*. Every write is
 * `useWatchWrite`'s: `POST /api/watch/status` for this season (a Watched mark appends one `watch_events` row, stamped
 * today), the page read again in place, an Undo in the toast. Once watched the footer logs a rewatch
 * (*Mark season N watched again*), as the list's control's *Watched again* does; re-dating is 8.4b's.
 */
export default function SeasonStatus({ seasonId, number, showName, status, startedOn, watchedOn, rating, notes, as, children }: {
  seasonId: string;
  number: number;
  showName: string;
  status: string;
  startedOn: string | null;
  watchedOn: string | null;
  rating: number | null;
  notes: string | null;
  as: "sheet" | "page";
  /** The watch history, drawn by the server between the record and the footer. */
  children: React.ReactNode;
}) {
  const { write, saving, refused } = useWatchWrite();
  const H = as === "sheet" ? "h3" : "h2";
  const label = `${showName} S${number}`;
  const watched = status === "watched";

  return (
    <>
      <H className="s">Your record</H>
      <div className="group detail-record">
        <div className="frow detail-status">
          <span className="k">Status</span>
          <div className="opts status-group" role="group" aria-label={`Status of ${showName} season ${number}`}>
            {CHOICES.map((c) => (
              <button key={c.status} type="button" className="opt" aria-pressed={status === c.status}
                aria-disabled={saving || undefined}
                onClick={() => {
                  if (status === c.status) return;
                  void write({ seasonId }, { status: c.status }, `${label}: ${c.words}`);
                }}>
                {c.label}
              </button>
            ))}
          </div>
        </div>
        <div className="frow">
          <span className="k">Started</span>
          <span className={`v ${startedOn ? "mono" : "plain muted"}`}>{startedOn ? day(startedOn) : "Not yet"}</span>
        </div>
        <div className="frow">
          <span className="k">Finished</span>
          <span className={`v ${watched && watchedOn ? "mono" : "plain muted"}`}>
            {watched ? (watchedOn ? day(watchedOn) : "Day unknown") : "Not yet"}
          </span>
        </div>
        <div className="frow">
          <span className="k">Rating</span>
          <RatingSelect label={label} value={rating} disabled={saving} quiet
            onChange={(r) => void write({ seasonId }, { rating: r }, `${label}: ${ratedWords(r)}`)} />
        </div>
        {notes && <div className="frow detail-notes"><span className="k">Notes</span><p className="lede">{notes}</p></div>}
      </div>
      {/* Always drawn, so a reason that appears is announced. */}
      <p className="small muted sheet-reason" aria-live="polite">{refused}</p>

      {children}

      <p className="lede season-caption">The season is the unit: no episode is tracked. <i>Watched</i> stamps today.</p>
      <div className="season-foot">
        <button type="button" className="btn pri l w" aria-disabled={saving || undefined}
          onClick={() => void write({ seasonId }, { status: "watched", ...(watched && { rewatch: true }) }, `${label}: ${watched ? "watched again" : "watched"}`)}>
          Mark season {number} watched{watched ? " again" : ""}
        </button>
      </div>
    </>
  );
}
