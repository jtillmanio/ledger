"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useUndo } from "@/components/Undo";

const SAVE_AFTER_MS = 500;

async function patch(body: object) {
  const res = await fetch("/api/settings", {
    method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body), keepalive: true,
  });
  if (!res.ok) throw new Error(`settings PATCH ${res.status}`);
}

/** The settings' own steppers: whole numbers by name. */
type Numbers<K extends string> = Record<K, number>;

/**
 * How a setting drawn as a stepper is saved (tasks 2.0, 2.0b, 5.34, 5.38), one copy for *Reading pace*, *Open the next
 * quarter* and *Suggest authors*. `change` shows the value at once; one save goes out 500 ms after the last change,
 * with only the fields that changed. Saves go out one at a time, so an older answer never lands over a newer one. A
 * save that lands drops the router cache; one that fails puts its fields back and raises the failed-write line with Retry.
 *
 * **As the page goes** nothing can wait its turn: script stops, and a request not yet made never is. So `pagehide`,
 * and a tab hidden (a phone's app switch, which may be the last thing it hears), send whatever isn't on its way yet
 * at once, beside a save still in flight; `keepalive` lets both finish. A typed number is committed by the stepper's
 * own `pagehide`, after this one's and while the document still reads *visible*, so a change from then until
 * `pageshow` is sent at once too. Leaving for another screen keeps the queue: script runs on.
 *
 * With two saves out, each field follows the newest save that carries it: an older answer changes nothing, and an
 * older failure says nothing about a field a newer save has.
 */
export function useSettingsSave<K extends string>(initial: Numbers<K>, { failed, onSaved }: {
  /** The failed-write line. */
  failed: string;
  /** A save landed: what it sent, and those fields as they were stored before. */
  onSaved?: (sent: Partial<Numbers<K>>, prior: Partial<Numbers<K>>) => void;
}) {
  const router = useRouter();
  const undo = useUndo();
  const [values, setValues] = useState(initial);
  const latest = useRef(initial);
  const saved = useRef(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const gone = useRef(false);
  const leaving = useRef(false);
  const count = useRef(0);
  /** Each field on its way: the newest save that carries it, and the value it sent. */
  const flying = useRef<Partial<Record<K, { save: number; value: number }>>>({});
  /** The newest save of each field to have landed. */
  const landed = useRef<Partial<Record<K, number>>>({});

  function show(next: Partial<Numbers<K>>) {
    latest.current = { ...latest.current, ...next };
    setValues(latest.current);
  }

  const pick = (from: Numbers<K>, keys: K[]) => Object.fromEntries(keys.map((k) => [k, from[k]])) as Partial<Numbers<K>>;

  /** What the server holds once every save on its way has landed. */
  const due = (k: K) => flying.current[k]?.value ?? saved.current[k];
  /** The fields whose value is neither stored nor on its way. */
  const unsent = () => (Object.keys(latest.current) as K[]).filter((k) => latest.current[k] !== due(k));

  /** Sends what is unsent, in the same tick: the request is made before this returns. */
  async function send() {
    const keys = unsent();
    if (keys.length === 0) return;
    const save = ++count.current;
    const body = pick(latest.current, keys);
    const prior = Object.fromEntries(keys.map((k) => [k, due(k)])) as Partial<Numbers<K>>;
    for (const k of keys) flying.current[k] = { save, value: latest.current[k] };
    /** The fields no newer save carries, now settled. */
    const settle = () => {
      const mine = keys.filter((k) => flying.current[k]?.save === save);
      for (const k of mine) delete flying.current[k];
      return mine;
    };
    try {
      await patch(body);
    } catch {
      const mine = settle().filter((k) => (landed.current[k] ?? 0) < save);
      if (mine.length === 0) return;
      const retry = pick(body as Numbers<K>, mine);
      show(pick(saved.current, mine.filter((k) => latest.current[k] === body[k])));
      undo.fail({ label: failed, retry: () => { show(retry); saveInTurn(); } });
      return;
    }
    settle();
    const newest = keys.filter((k) => (landed.current[k] ?? 0) < save);
    for (const k of newest) landed.current[k] = save;
    saved.current = { ...saved.current, ...pick(body as Numbers<K>, newest) };
    router.refresh();
    onSaved?.(body, prior);
  }

  function stopTimer() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }

  function saveInTurn() {
    stopTimer();
    queue.current = queue.current.then(send);
  }

  function saveNow() {
    stopTimer();
    queue.current = Promise.all([queue.current, send()]);
  }

  function change(next: Partial<Numbers<K>>) {
    show(next);
    stopTimer();
    if (leaving.current || document.visibilityState === "hidden") saveNow();
    else if (gone.current) saveInTurn();
    else timer.current = setTimeout(saveInTurn, SAVE_AFTER_MS);
  }

  /** Puts fields back to `prior` and saves that: an Undo. Throws when it can't be saved, as an undo should. */
  async function restore(prior: Partial<Numbers<K>>) {
    await patch(prior);
    saved.current = { ...saved.current, ...prior };
    show(prior);
    router.refresh();
  }

  useEffect(() => {
    gone.current = false;
    const onHide = () => { leaving.current = true; saveNow(); };
    // Back brought the page back from the browser's own cache, script and all.
    const onShow = () => { leaving.current = false; };
    const onVisibility = () => { if (document.visibilityState === "hidden") saveNow(); };
    window.addEventListener("pagehide", onHide);
    window.addEventListener("pageshow", onShow);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      gone.current = true;
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("pageshow", onShow);
      document.removeEventListener("visibilitychange", onVisibility);
      if (timer.current) saveInTurn();
    };
    // the saves only read refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { values, change, restore };
}
