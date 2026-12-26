"use client";

import { useEffect, useRef, useState } from "react";

/** A search starts once the query is this long (D-84). */
export const MIN_CHARS = 3;
/** …and typing has paused this long (D-84). */
export const PAUSE_MS = 500;

export type SearchState<T> =
  | { phase: "idle" }
  | { phase: "loading"; q: string }
  | { phase: "failed"; q: string }
  | { phase: "answered"; q: string; answer: T };

type Options<T> = {
  /** The box's starting text (an inbox note's, task 1.4b): searched only once it is typed in or submitted. */
  initialQuery?: string;
  /**
   * The seconds a rate-limited answer asks to wait, or null for any other. While they count down (`left`), typing
   * changes the text and searches nothing, and Enter does nothing; at 0 the query is searched again, once.
   */
  waitOf?: (answer: T) => number | null;
  /** The shortest query a pause searches (`MIN_CHARS`); the plan sheet's box, your own books only, takes 2 (task 2.10c). */
  minChars?: number;
  /** A request starts, by any route. */
  onSearch?: (q: string) => void;
  /** The answer to the newest query, never a late one. */
  onAnswer?: (answer: T, q: string) => void;
};

/**
 * The search every box shares (task 1.22, D-84): it searches once the query is
 * at least 3 characters and typing has paused for 500 ms, and Enter searches at
 * once, whatever its length. Under 3 characters the results clear and nothing
 * is sent. A newer query aborts the older one's request, and an answer to an
 * older query that arrives anyway is dropped. A pause on the query already
 * shown asks nothing again. `run` searches a query now: *Try again*, a rerun
 * after an insert. A service that says it is busy is waited out here too
 * (`waitOf`, task 6.55): any search, or the box closing, ends the countdown.
 *
 * The fetcher gets the trimmed query and the request's `AbortSignal`.
 */
export function useSearch<T>(fetcher: (q: string, signal: AbortSignal) => Promise<T>, options: Options<T> = {}) {
  const { initialQuery = "", minChars = MIN_CHARS } = options;
  const [q, setQ] = useState(initialQuery);
  const [state, setState] = useState<SearchState<T>>({ phase: "idle" });
  const latest = useRef({ fetcher, options });
  const controller = useRef<AbortController | null>(null);
  const seq = useRef(0);
  const pause = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The query loading or answered: a pause on it again asks nothing. */
  const shown = useRef<string | null>(null);
  /** Seconds left of a rate-limited wait; 0 when there is none. */
  const [left, setLeft] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    latest.current = { fetcher, options };
  });
  useEffect(() => () => {
    if (pause.current) clearTimeout(pause.current);
    if (timer.current) clearInterval(timer.current);
    controller.current?.abort();
  }, []);

  function cancelPause() {
    if (pause.current) clearTimeout(pause.current);
    pause.current = null;
  }

  function stopTimer() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  }

  /** The service's wait, counted down each second; at 0 the query is searched again, unless this was that retry. */
  function countDown(seconds: number, query: string, retried: boolean) {
    const until = Date.now() + seconds * 1000;
    setLeft(seconds);
    timer.current = setInterval(() => {
      const n = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setLeft(n);
      if (n > 0) return;
      stopTimer();
      if (!retried) void run(query, true);
    }, 1000);
  }

  async function run(query: string, retry = false) {
    cancelPause();
    stopTimer();
    setLeft(0);
    controller.current?.abort();
    const c = new AbortController();
    controller.current = c;
    const id = ++seq.current;
    shown.current = query;
    setState({ phase: "loading", q: query });
    latest.current.options.onSearch?.(query);
    try {
      const answer = await latest.current.fetcher(query, c.signal);
      if (id !== seq.current) return;
      setState({ phase: "answered", q: query, answer });
      latest.current.options.onAnswer?.(answer, query);
      const seconds = latest.current.options.waitOf?.(answer) ?? null;
      if (seconds !== null) countDown(seconds, query, retry);
    } catch {
      if (id !== seq.current) return;
      shown.current = null;
      setState({ phase: "failed", q: query });
    }
  }

  function clear() {
    cancelPause();
    controller.current?.abort();
    controller.current = null;
    seq.current++;
    shown.current = null;
    setState({ phase: "idle" });
  }

  /** The box's onChange. */
  function change(text: string) {
    setQ(text);
    cancelPause();
    if (left > 0) return;
    const query = text.trim();
    if (query.length < minChars) {
      if (shown.current !== null || controller.current) clear();
      return;
    }
    if (query === shown.current) return;
    pause.current = setTimeout(() => void run(query), PAUSE_MS);
  }

  /** The form's submit (Enter): false when there is nothing to search, so the box can take focus. */
  function submit(): boolean {
    const query = q.trim();
    if (!query) return false;
    if (left === 0) void run(query);
    return true;
  }

  return { q, state, left, change, submit, run: (query: string) => void run(query) };
}
