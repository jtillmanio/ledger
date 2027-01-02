"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { Choice } from "@/lib/library-sort";

/**
 * A dropdown chip (task 6.24, MR-D20, frame E7): a chip that names its current choice (*Owned: Any*) and opens a
 * short list of links, one per choice, the current one marked `aria-current`. A disclosure of links, not a
 * `role="menu"`: every choice is a plain navigation, so the URL carries it and a reload keeps it (the Library's
 * filters are all links). The list is drawn only while it is open, so it is not in the page's HTML.
 *
 * Enter, Space and ArrowDown open it and put focus on the current choice; the arrows, Home and End move between
 * choices and Tab walks them as links; Esc closes it and returns focus to the chip; a click or tap outside, or
 * Tab past the last choice, closes it too. Every choice, link or button, closes the list and returns focus to the
 * chip, which stays when the page behind it changes (6.100, SA-54). `name` is the chip's name for assistive tech when its text isn't enough
 * (*Sort: Length, longest first*); the list is a group named `group` (*Sort*).
 *
 * A choice that is not a navigation (task 6.25, *Start on*: a setting, no URL) is a button with `onSelect` in
 * place of an `href`; it calls `onSelect` too. It is keyed, marked and moved between exactly as a link is.
 *
 * A button choice can carry more (task 5.58, the planning sheet's filters): a `key` of its own (two genres can
 * share a name on different paths), the `count` of books it leaves, and a `depth` it is indented by (a sub-genre).
 * The chip can carry the same count and a `data-on` mark while a choice is in force, and the menu a find field above
 * its choices (`find`), controlled by the caller, which narrows `choices` itself: ArrowDown in it goes to the first
 * choice, ArrowUp from the first choice comes back to it, and its own keys (the arrows sideways, Home, End) are the
 * text's. Esc in it closes the menu and nothing else.
 */
export type ButtonChoice = {
  label: string; onSelect: () => void; current: boolean; divider?: boolean;
  key?: string; count?: number; depth?: number;
};

export type MenuFind = { label: string; value: string; onChange: (text: string) => void };

export default function ChipMenu({ text, name, group, choices, align = "start", count, active = false, find, countNoun }: {
  text: string; name?: string; group: string; choices: (Choice | ButtonChoice)[]; align?: "start" | "end";
  /** A count shown beside the chip's text, and on each choice that has one. */
  count?: number;
  /** A choice is in force: the chip reads as chosen. */
  active?: boolean;
  find?: MenuFind;
  /** What a count counts, said to a screen reader after it (*books*). */
  countNoun?: string;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const wrap = useRef<HTMLSpanElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const opts = wrap.current?.querySelectorAll<HTMLElement>(".chipmenu .opt");
    (wrap.current?.querySelector<HTMLElement>('.chipmenu .opt[aria-current="true"]') ?? opts?.[0])?.focus();
    function away(e: PointerEvent) {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  function onListKeyDown(e: React.KeyboardEvent) {
    const all = [...(wrap.current?.querySelectorAll<HTMLElement>(".chipmenu .opt") ?? [])];
    const field = wrap.current?.querySelector<HTMLElement>(".chipmenu .find");
    const inField = field !== null && document.activeElement === field;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (inField) {
      // The field's own keys are the text's; only ArrowDown leaves it, for the first choice.
      if (e.key === "ArrowDown") {
        e.preventDefault();
        all[0]?.focus();
      }
      return;
    }
    const at = all.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (e.key === "ArrowUp" && at === 0 && field) field.focus();
      else all[(at + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus();
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      (e.key === "Home" ? all[0] : all.at(-1))?.focus();
    } else if (e.key === "Tab" && at === (e.shiftKey ? 0 : all.length - 1)) {
      // Tab past the last choice (or Shift+Tab back out of the first) leaves the dropdown: close it, and let focus go on.
      setOpen(false);
    }
  }

  const counted = (n: number) => (
    <span className="n">{n}{countNoun && <span className="sr-only"> {countNoun}</span>}</span>
  );

  return (
    <span ref={wrap} className="menu-wrap">
      <button ref={trigger} type="button" className="chip dd" aria-expanded={open} aria-controls={open ? id : undefined}
        aria-label={name} data-on={active || undefined} onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => { if (e.key === "ArrowDown" && !open) { e.preventDefault(); setOpen(true); } }}>
        {text}
        {count !== undefined && counted(count)}
        <svg className="caret" aria-hidden="true" viewBox="0 0 24 24" width="14" height="14"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <div id={id} className={`menu chipmenu${align === "end" ? " end" : ""}`} role="group" aria-label={group} onKeyDown={onListKeyDown}>
          {find && (
            <input type="search" className="txt find" aria-label={find.label} autoComplete="off" spellCheck={false}
              enterKeyHint="search" value={find.value} onChange={(e) => find.onChange(e.target.value)} />
          )}
          {choices.map((c) => "href" in c ? (
            <Link key={c.label} prefetch={false} href={c.href} className={c.divider ? "opt div" : "opt"}
              aria-current={c.current || undefined} onClick={close}>
              {c.label}
            </Link>
          ) : (
            <button key={c.key ?? c.label} type="button" className={c.divider ? "opt div" : "opt"}
              aria-current={c.current || undefined} data-depth={c.depth || undefined}
              style={c.depth ? { "--depth": c.depth } as React.CSSProperties : undefined}
              onClick={() => { close(); c.onSelect(); }}>
              {c.label}
              {c.count !== undefined && counted(c.count)}
            </button>
          ))}
        </div>
      )}
    </span>
  );
}
