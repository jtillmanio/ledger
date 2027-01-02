"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import BookSearch, { pickKey, type Outcome, type Pick } from "@/components/BookSearch";
import ByHand, { type ByHandHandle, type HandRefused, type HandTyped } from "@/components/ByHand";
import ChoiceBar from "@/components/ChoiceBar";
import PasteBooks, { AFTER_ADD } from "@/components/PasteBooks";
import type { Name } from "@/components/NameFields";
import type { PickerBook, Verb } from "@/components/PlanPicker";
import ReleaseDate, { dateFieldId, focusDate } from "@/components/ReleaseDate";
import Sheet, { useSheetClose } from "@/components/Sheet";
import { LoadFailed, sheetCode } from "@/components/SheetCode";
import { useUndo } from "@/components/Undo";
import type { BookMatchAnswer } from "@/app/api/books/match/route";
import type { AddBookResult, AddedEntry, HandItem, PickedResult } from "@/db/book-add-writes";
import type { ReleaseDay } from "@/db/book-release-writes";
import type { Destination } from "@/db/plan-writes";
import {
  COMING_OUT, destinationOf, MAX_PICKED, movedFrom, OWNED_CHOICES, OWNED_HAVE, OWNED_NAMES, shelfLabel, targetName, undoAdd,
  WANT_HAVE, WANT_NAMES, type HandStart, type Target,
} from "@/lib/book-add";
import { authorList, hadWords, renamed, renamedChoice, type Chosen, type NamedBook, type TypedName, hardcoverItem } from "@/lib/book-choice";
import { MAX_FIELD } from "@/lib/book-parse";
import type { HardcoverBook } from "@/lib/hardcover";
import { collectionHref } from "@/lib/collection";
import { useQueueListen } from "@/lib/listen-queue";
import { NO_RELEASE, releaseOf, releaseWords, type ReleaseValue } from "@/lib/release-date";
import { send } from "@/lib/send";

// Loaded on the first *Year or quarter…*, as the Library row's *Plan for…* loads it: every page with an
// Add button carries Add books, and none of them should carry the picker until it opens (perf budget).
const PlanPickerBody = sheetCode(async () => ({ default: (await import("@/components/PlanPicker")).PlanPickerBody }));

type Mode = "search" | "paste" | "hand";
type Shelf = { id: string; name: string };
type Picker =
  | { phase: "closed" }
  | { phase: "loading" }
  | { phase: "failed" }
  | { phase: "open"; shelves: Shelf[] };

type Added = Extract<AddBookResult, { ok: true }>;

/** A shelf's page (task 5.1). */
const shelfHref = (id: string) => `/books/shelves/${encodeURIComponent(id)}`;

/** The plan picker, opened for Add books' *Year or quarter…* chip or for one result (task 2.3). */
type Step = { what: "target" } | { what: "pick"; pick: Pick; words: number | null };
type Opened = { what: Step; opener: HTMLElement };

/** The picker inside its own sheet (the full page): it leaves through the sheet's close, which pops its history entry. */
function InSheet({ build }: { build: (leave: () => void) => React.ReactNode }) {
  return <>{build(useSheetClose())}</>;
}

/** A plan end the picker chose, as an Add books target. */
const targetOf = (to: string): Target => (to === "someday" ? { kind: "someday" } : to === "on_deck" ? { kind: "on_deck" } : { kind: "period", period: to });

const STATUS: Record<string, string> = {
  to_read: "on your to-read list", reading: "reading", listening: "listening", read: "read", dnf: "did not finish",
  // A book you have but haven't listed (task 1.21): *Coming out* leaves it as it is, and says so (task 5.7).
  unlisted: "Unlisted",
};

/**
 * Add books (task 1.4c; mockups `add`, `shelves`, `apistates`): *Search ·
 * Paste a list · By hand*, Search first, then **Add to**, which names where a
 * book goes before you look for it. Someday is the default; *On deck* (task
 * 1.7) puts a to-read book next in line, with no year; a shelf is chosen
 * through *Shelf…*, or arrives chosen from a shelf's *+ Add to shelf*, which
 * names it on Add to's chip; once a book has gone onto that shelf, *Back to
 * <shelf>* under Add to goes back to it (task 5.25). *New shelf…* ends the shelves (task 5.1): a *Shelf name* field, and the
 * add makes the shelf in its own write, one Undo removing both; from then on
 * Add to is that shelf. A name in use is refused, the reason under the field. *Coming
 * out* (task 5.7; Search and By hand) adds a book you're waiting for, with its
 * release date or *No date yet*, to `/books/releases`. By hand has one date field;
 * on Search each result has its own date, Hardcover's until you choose another
 * (task 5.57, D-252), held here by result key, so a result and the choice bar agree.
 * A copy is the second row, *Or a copy* (task 5.54, mockup `add`): *Physical copy*, *Audiobook*, *Want on paper*, *Want the
 * audiobook*. It is still one choice across both rows, in every mode. *Year or quarter…* (2.3) opens the plan picker, which sets the target (a year, a
 * quarter, On deck or Someday); a result's own *Year or quarter…* opens it for that
 * one book and adds it there. In a sheet the picker is a step swapped inside the same
 * sheet (D-34: never two), heading and focus moving to it, *‹ Add books* back; on
 * the full page it is a sheet of its own. If its code can't load (6.107), the step closes and a line says so where it
 * was pressed, under Add to or in the result.
 *
 * A result that is a book (a library one, or a Hardcover one once added) also
 * offers *Queue to listen* (task 5.14), a second write with its own toast: one
 * toast at a time, so it commits the add, and the add's undo never meets a book
 * it queued.
 *
 * Every result, and every row of a series' or author's list, can be checked
 * (task 5.55, TASK-287, D-250). The choice is held here, so it lasts across
 * searches, lists, modes and destinations while the sheet is open, and
 * `ChoiceBar` adds all of it in one request (`POST /api/books/bulk`, 100 at
 * most) with one toast and one Undo. A failed add keeps the choice.
 *
 * A Hardcover result's title and author can be yours (task 5.56): the name is held
 * here by Hardcover id, so it goes with that book however it is added, its button,
 * its picker or its checkbox, a list's too, and Hardcover's own is sent beside it.
 *
 * Every add is one transaction on the server and pushes one undo onto the
 * app's stack (task 1.2, R1-09). A book you already have is reused, and the
 * toast says so. In a sheet (`close` given) the page behind refreshes after
 * each add; on the full page, *Paste a list* goes on to To read as before.
 *
 * Opened from an inbox note's **Resolve** (task 1.4b), Search starts with the
 * note's text in it, and the first Search or By hand add that goes through,
 * one book or the checked ones (task 5.55b), resolves the note in its own
 * transaction, into the first book checked; undoing that add reopens it.
 *
 * *Undo* leaves you where you were before the add (6.111): the note comes back,
 * and so do *By hand*'s fields or the ticks, if the same way of adding is open
 * and you haven't started on something new. A hidden line says so.
 */
export default function AddBooks({ initial, close, onHeading, query = "", note = null, hand: start = null }: {
  initial: Target;
  /** Closes the sheet this is in; absent on the full page. */
  close?: () => void;
  /** The sheet's heading, told when the plan picker step takes it and gives it back. */
  onHeading?: (heading: string) => void;
  /** Search's starting text. */
  query?: string;
  /** The inbox note this add resolves. */
  note?: number | null;
  /** A series page's gap row (task 5.9b): opens on *By hand* with *Series* and *#* filled, focus on its first empty field. */
  hand?: HandStart | null;
}) {
  const level = close ? 3 : 2;
  /** The shelf a shelf's *+ Add to shelf* opened this on (task 5.1), the one *Back to <shelf>* goes to (5.25). */
  const home = initial.kind === "shelf" ? initial : null;
  /** An add has gone onto `home` (task 5.25): *Back to <shelf>* is offered from then on. */
  const [homed, setHomed] = useState(false);
  const [target, setTarget] = useState<Target>(initial);
  const [noteId, setNoteId] = useState(note);
  const [mode, setMode] = useState<Mode>(start ? "hand" : "search");
  const [picker, setPicker] = useState<Picker>({ phase: "closed" });
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  /** Where a result went when its own *Year or quarter…* sent it somewhere other than `target`. */
  const [wheres, setWheres] = useState<Record<string, Target>>({});
  /** The book each added result became (task 5.14), for its *Queue to listen*. */
  const [added, setAdded] = useState<Record<string, string>>({});
  const [step, setStep] = useState<Opened | null>(null);
  /** The step whose picker couldn't load. */
  const [missed, setMissed] = useState<Opened | null>(null);
  const stepped = useRef(false);
  const lastOpener = useRef<HTMLElement | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  /** Why a new shelf's name can't be used (task 5.1): under the name field. */
  const [why, setWhy] = useState<string | null>(null);
  const nameField = useRef<HTMLInputElement>(null);
  /** What is checked (task 5.55), in the order it was. */
  const [chosen, setChosen] = useState<Chosen[]>([]);
  /** The titles and authors you typed over Hardcover's (task 5.56), by Hardcover id. */
  const [names, setNames] = useState<Record<number, TypedName>>({});
  /** `chosen` as it is now, for an add that answers after more was checked. */
  const checkedNow = useRef(chosen);
  useEffect(() => { checkedNow.current = chosen; }, [chosen]);
  /** `mode` and *By hand*'s form as they are now, for an *Undo* that answers later (6.111). */
  const modeNow = useRef(mode);
  useEffect(() => { modeNow.current = mode; }, [mode]);
  const handForm = useRef<ByHandHandle>(null);
  /** What came back by *Undo* (6.111), said once. */
  const [said, setSaid] = useState("");
  const [sending, setSending] = useState(false);
  /** One tap sends once, however fast the next one comes. */
  const inFlight = useRef(false);
  const [chosenError, setChosenError] = useState<string | null>(null);
  /** Bumped by an add of several and by its undo: an open list asks again what you have. */
  const [revision, setRevision] = useState(0);
  // *Add it by hand* carries the search over: a new key remounts the form with it. A gap row's link (task 5.9b)
  // starts it with the series and the number instead, and it takes focus once, on mount.
  const [hand, setHand] = useState<HandStart & { key: number; title: string }>(
    { key: 0, title: "", series: start?.series ?? "", position: start?.position ?? "", seriesId: start?.seriesId });
  /** The dates chosen for results and checked books (task 5.57), by key, and the result whose field is open. */
  const [releases, setReleases] = useState<Record<string, ReleaseValue>>({});
  const [dating, setDating] = useState<{ key: string; refused: boolean } | null>(null);
  const dateBook = (key: string, value: ReleaseValue) => setReleases((now) => ({ ...now, [key]: value }));

  /** Opens a result's date field, or none. One left blank chose nothing, so its book has Hardcover's date again. */
  function openDate(next: { key: string; refused: boolean } | null) {
    const left = dating?.key;
    if (left !== undefined && left !== next?.key) {
      setReleases((now) => (now[left] && !releaseOf(now[left])
        ? Object.fromEntries(Object.entries(now).filter(([k]) => k !== left)) : now));
    }
    setDating(next);
  }

  /** *By hand*'s date for *Coming out* (task 5.7), kept while you switch destinations; `releaseError` is the refusal under it. */
  const [release, setRelease] = useState<ReleaseValue>(NO_RELEASE);
  const [releaseError, setReleaseError] = useState(false);
  const router = useRouter();
  const { push, notify } = useUndo();
  const queueListen = useQueueListen();

  function choose(next: Target) {
    setTarget(next);
    // A result says what happened to it on the way to *that* destination.
    setOutcomes({});
    setWheres({});
    setWhy(null);
    setChosenError(null);
    setMissed(null);
    openDate(null);
    setPicker({ phase: "closed" });
  }

  /** *New shelf…* (task 5.1): the picker stays open with it chosen, and its name field takes focus. */
  function chooseNew() {
    if (target.kind !== "new_shelf") {
      setTarget({ kind: "new_shelf", name: "" });
      setOutcomes({});
      setWheres({});
    }
    setWhy(null);
    // The field mounts with the choice; it takes focus once it is there.
    requestAnimationFrame(() => nameField.current?.focus());
  }

  /** The reason a new shelf's name can't be used, under its field, which takes focus. */
  function refuse(reason: string) {
    setWhy(reason);
    nameField.current?.focus();
  }

  /** True, saying why, when `goes` is a new shelf with no name yet: then nothing is sent. */
  function unnamed(goes: Target) {
    if (goes.kind !== "new_shelf" || shelfLabel(goes.name)) return false;
    refuse("Give the shelf a name.");
    return true;
  }

  /** The add made its shelf (task 5.1): Add to is that shelf from now on, and an open picker lists it. */
  function made(shelf: { id: string; name: string }) {
    setTarget({ kind: "shelf", shelfId: shelf.id, name: shelf.name });
    setPicker((p) => (p.phase === "open" ? { ...p, shelves: [...p.shelves, shelf] } : p));
  }

  /** Its undo removed the shelf: when Add to is still that shelf, it is *New shelf…* again, with the same name. */
  function unmade(shelf: { id: string; name: string }) {
    setTarget((t) => (t.kind === "shelf" && t.shelfId === shelf.id ? { kind: "new_shelf", name: shelf.name } : t));
    setPicker((p) => (p.phase === "open" ? { ...p, shelves: p.shelves.filter((s) => s.id !== shelf.id) } : p));
  }

  /**
   * A format you own is Add to's in every mode (task 5.17 for *Paste a list*, 5.17b for Search and By hand), so
   * switching keeps it. *Coming out* is Search's and By hand's alone (task 5.7): leaving for *Paste a list*
   * goes back to Someday.
   */
  function switchTo(next: Mode) {
    setMode(next);
    if (next === "paste" && target.kind === "release") choose({ kind: "someday" });
  }

  const stepHeading = (what: Step) => (what.what === "target" ? "Year or quarter" : what.pick.book.title);

  function openStep(what: Step, opener: HTMLElement) {
    lastOpener.current = opener;
    setMissed(null);
    setStep({ what, opener });
    onHeading?.(stepHeading(what));
  }

  function closeStep() {
    setStep(null);
    onHeading?.("Add books");
  }

  // In a sheet the picker is a step in the same dialog: its heading takes focus, as the sheet's does on
  // open, and leaving it puts focus back on the control that opened it.
  useEffect(() => {
    if (!close) return;
    if (step) {
      document.querySelector<HTMLElement>(".sheet h2")?.focus();
    } else if (stepped.current) {
      lastOpener.current?.focus();
    }
    stepped.current = step !== null;
  }, [step, close]);

  async function openPicker() {
    if (picker.phase !== "closed" && picker.phase !== "failed") {
      setPicker({ phase: "closed" });
      return;
    }
    setPicker({ phase: "loading" });
    try {
      const res = await fetch("/api/shelves");
      if (!res.ok) throw new Error(String(res.status));
      const { shelves } = await res.json() as { shelves: Shelf[] };
      setPicker({ phase: "open", shelves });
    } catch {
      setPicker({ phase: "failed" });
    }
  }

  /**
   * The add's toast: one undo entry when it wrote anything, else what it found. Its undo clears the result's *Added*,
   * gives the note back, and calls `back` to fill the form again (6.111).
   */
  function tell(
    result: Added, key: string | undefined, goes: Target, shelf: { id: string; name: string } | null, day: ReleaseDay | null,
    back?: () => void,
  ) {
    const { title, reused, status, created, added, bookId, note: resolved, got, has, moved } = result;
    const fromNote = resolved == null ? "" : " · inbox note resolved";
    const where = targetName(goes);
    // *out 4 May 2027*, or *no date yet* (task 5.57).
    const dated = day ? ` · ${releaseWords(day).replace(/^./, (c) => c.toLowerCase())}` : "";
    if (created.length + added.length === 0) {
      // A book with a release keeps it, and one with a status isn't wanted: either way nothing was written (task 5.7).
      // A format you own it in already is said as that (task 5.17b), not as the book's status: it has its copy. A copy
      // you want says what it found, the copy you own or the one you want (task 5.54).
      const kept = goes.kind === "shelf" || (goes.kind === "release" && status === null) ? `already on ${where}`
        : goes.kind === "owned" ? OWNED_HAVE[goes.format]
          : goes.kind === "want" ? (has === "own" ? OWNED_HAVE : WANT_HAVE)[goes.format] : STATUS[status ?? ""] ?? "kept as it was";
      notify("Already in your library", `${title} · ${kept}${fromNote}`);
      return;
    }
    const entry: AddedEntry = {
      destination: result.destination, created, added, statused: result.statused, promoted: result.promoted,
      unparked: result.unparked, ...(shelf && { newShelf: true }), ...(got && { got }), ...(moved && { moved }),
      ...(result.restored && { restored: result.restored }),
    };
    const reopen = resolved == null ? undefined : { id: resolved, bookId };
    push({
      label: `Added to ${where}`,
      detail: `${title}${moved ? ` · was ${movedFrom(moved[0])}` : reused ? " · already in your library" : ""}${dated}${shelf ? " · new shelf" : ""}${fromNote}`,
      undo: async () => {
        await undoAdd(entry, reopen);
        // The result is addable again, whatever level it went to (task 1.7's reset, kept by task 2.3).
        if (key) {
          setOutcomes((o) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key)));
          setAdded((a) => Object.fromEntries(Object.entries(a).filter(([k]) => k !== key)));
        }
        if (shelf) unmade(shelf);
        if (resolved != null) setNoteId(resolved);
        back?.();
        router.refresh();
      },
    });
  }

  /**
   * One add. `goes` is where it goes: the Add to target, or the level a result's own picker chose. `day` is
   * *Coming out*'s date for it, which the caller has made sure of; null for every other destination. A series the add
   * can't tell from another of its name (task 5.19) is `unsure`'s to say when given, else said as a failure is.
   */
  async function addOne(
    item: unknown, day: ReleaseDay | null, key?: string, goes: Target = target, unsure: (why: string) => void = setFailed,
    back?: () => void,
  ): Promise<Added | null> {
    setFailed(null);
    setSaid("");
    // A new shelf needs its name (task 5.1): said under its field, sending nothing.
    if (unnamed(goes)) return null;
    try {
      const res = await send<Added>("/api/books", "POST", {
        item, destination: destinationOf(goes, day?.date, day?.source), ...(noteId !== null && { note: noteId }),
      });
      if (!res.ok) {
        if (res.status !== 409) throw new Error(String(res.status));
        // A new shelf's name in use (task 5.1) is the field's to say; nothing was written.
        if (res.body.reason === "taken" && res.error) refuse(res.error);
        else if (res.body.reason === "series" && res.error) unsure(res.error);
        else setFailed("That book or shelf no longer exists. Search again.");
        return null;
      }
      const result = res.body;
      // A note is resolved once: later adds here are plain adds, until its *Undo* gives it back (6.111). Only the add
      // that resolved it forgets it: a result's button and the bar can be out together, both with the note.
      if (result.note != null) setNoteId(null);
      // The add made its shelf (task 5.1): named as the write stores it.
      const shelf = result.newShelf && goes.kind === "new_shelf" && result.destination.kind === "shelf"
        ? { id: result.destination.shelfId, name: shelfLabel(goes.name) } : null;
      tell(result, key, goes, shelf, day, back);
      if (shelf) made(shelf);
      if (home && result.destination.kind === "shelf" && result.destination.shelfId === home.shelfId) setHomed(true);
      router.refresh();
      return result;
    } catch {
      setFailed("Couldn't add it.");
      return null;
    }
  }

  async function addPick(pick: Pick, goes: Target = target) {
    const key = pickKey(pick);
    const day = goes.kind === "release" ? releaseOf(releases[key], pick.kind === "hardcover" ? pick.book.releaseDate : null) : null;
    if (day === undefined) {
      // No date to send, and no *No date yet*: its field opens, and says so when it was open already (task 5.57).
      openDate({ key, refused: dating?.key === key });
      focusDate(dateFieldId(key));
      return false;
    }
    setBusy(key);
    const item = pick.kind === "library" ? { use: pick.book.id } : { hardcover: hardcoverItem(pick.book) };
    const result = await addOne(item, day, key, goes);
    setBusy(null);
    if (result) {
      setDating((now) => (now?.key === key ? null : now));
      setWheres((w) => ({ ...w, [key]: goes }));
      setAdded((a) => ({ ...a, [key]: result.bookId }));
      setOutcomes((o) => ({ ...o, [key]: result.added.length ? "added" : "there" }));
    }
    return result !== null;
  }

  /**
   * *Done* on a result's name (task 5.56): the book is that from now on, checked or not. Hardcover's own name typed
   * back is no name of yours. Then your library is asked whether you have it by that name (AC-2); an answer that
   * doesn't come changes nothing, since the add itself reuses your book.
   */
  async function nameResult(book: HardcoverBook, name: Name) {
    const id = book.hardcoverId;
    const to = renamed<NamedBook>(book, name);
    // An author you left alone, Hardcover's or your library's spelling of it, is never marked yours.
    const typed: TypedName = { title: to.title, author: to.authors[0], mine: null, spelling: to.hardcoverAuthor === undefined };
    setNames((now) => ({ ...now, [id]: typed }));
    setChosenError(null);
    setChosen((now) => now.map((c) => (c.key === `hc:${id}` ? renamedChoice(c, typed) : c)));
    try {
      const res = await send<BookMatchAnswer>("/api/books/match", "POST", { title: to.title, authors: to.authors });
      if (!res.ok) return;
      const { book: mine, author } = res.body;
      // One left alone takes your library's spelling too, so the add finds your book.
      const found: TypedName = { ...typed, author: author ?? typed.author, mine };
      // Typed over again while this was out: that name asks for itself.
      setNames((now) => (now[id] === typed ? { ...now, [id]: found } : now));
      // The author as your library spells them, which is what the add saves.
      if (author) {
        setChosen((now) => now.map((c) => (c.key === `hc:${id}` && "hardcover" in c.item && c.item.hardcover.title === typed.title
          && c.item.hardcover.authors[0] === typed.author ? renamedChoice(c, found) : c)));
      }
    } catch {
      // Left as it is.
    }
  }

  /** Checks what isn't checked yet, as far as an add takes. */
  function check(books: Chosen[]) {
    setChosenError(null);
    setChosen((now) => {
      const next = [...now];
      for (const book of books) {
        if (next.length < MAX_PICKED && !next.some((c) => c.key === book.key)) {
          next.push("hardcover" in book.item ? renamedChoice(book, names[book.item.hardcover.hardcoverId]) : book);
        }
      }
      return next;
    });
  }

  function uncheck(keys: string[]) {
    setChosenError(null);
    setChosen((now) => now.filter((c) => !keys.includes(c.key)));
  }

  /** The bar is about to go with the control that has focus: to the open list's heading, else the search field. */
  const leaveBar = () => (document.querySelector<HTMLElement>(".pane-search .wl-head") ?? document.getElementById("book-q"))?.focus();

  /** Every checked book, in one write (task 5.55): one toast, whose Undo takes the whole add back. */
  async function addChosen() {
    if (inFlight.current || chosen.length === 0) return;
    const goes = target;
    const sent = chosen;
    // Each book's own day (task 5.57). The bar asks for the ones without; nothing goes while one is missing.
    const days = sent.map((c) => (goes.kind === "release" ? releaseOf(releases[c.key], c.releaseDate) : null));
    if (days.includes(undefined) || unnamed(goes)) return;
    inFlight.current = true;
    setSending(true);
    setChosenError(null);
    setFailed(null);
    setSaid("");
    try {
      const res = await send<Extract<PickedResult, { ok: true }>>("/api/books/bulk", "POST", {
        picked: sent.map((c, i) => {
          const day = days[i];
          return day ? { ...c.item, releaseDate: day.date, ...(day.source && { releaseSource: day.source }) } : c.item;
        }),
        destination: destinationOf(goes),
        ...(noteId !== null && { note: noteId }),
      });
      if (!res.ok) {
        if (res.status !== 409 && res.status !== 400) throw new Error(String(res.status));
        // A new shelf's name in use is the field's to say (task 5.1); the rest is the route's own words.
        if (res.body.reason === "taken" && res.error) refuse(res.error);
        else setChosenError(res.error ?? "Couldn't add them.");
        return;
      }
      // A note is resolved once, as in `addOne`.
      if (res.body.note != null) setNoteId(null);
      addedSeveral(res.body, sent, goes);
    } catch {
      setChosenError("Couldn't add them.");
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  /** What an add of several does once written: what it sent unchecked, its results marked, one toast. */
  function addedSeveral(result: Extract<PickedResult, { ok: true }>, sent: Chosen[], goes: Target) {
    const written = new Set([...result.created, ...result.added]);
    const kept = new Set(result.books.map((b) => b.bookId).filter((id) => !written.has(id))).size;
    const had = kept > 0 ? `${kept} ${hadWords(goes)}` : "";
    const fromNote = result.note == null ? "" : "inbox note resolved";
    const shelf = result.newShelf && goes.kind === "new_shelf" && result.destination.kind === "shelf"
      ? { id: result.destination.shelfId, name: shelfLabel(goes.name) } : null;
    const marks = sent.flatMap((c, i) => (result.books[i] ? [{ key: c.key, bookId: result.books[i].bookId }] : []));
    // A book checked while the add was out stays checked: only what was sent goes.
    const gone = new Set(sent.map((c) => c.key));
    if (checkedNow.current.every((c) => gone.has(c.key))) leaveBar();
    uncheck([...gone]);
    setOutcomes((o) => ({ ...o, ...Object.fromEntries(marks.map((m) => [m.key, written.has(m.bookId) ? "added" : "there"])) }));
    setWheres((w) => ({ ...w, ...Object.fromEntries(marks.map((m) => [m.key, goes])) }));
    setAdded((a) => ({ ...a, ...Object.fromEntries(marks.map((m) => [m.key, m.bookId])) }));
    if (written.size === 0) {
      notify("Already in your library", [had, fromNote].filter(Boolean).join(" · "));
    } else {
      const { destination, created, added: wrote, statused, promoted, unparked, moved, got, dates, restored } = result;
      const entry: AddedEntry = {
        destination, created, added: wrote, statused, promoted, unparked,
        ...(moved && { moved }), ...(shelf && { newShelf: true }), ...(got && { got }), ...(dates && { dates }), ...(restored && { restored }),
      };
      const reopen = result.note == null ? undefined : { id: result.note, bookId: result.books[0].bookId };
      push({
        label: `Added ${written.size} to ${targetName(goes)}`,
        detail: [had, moved && `${moved.length} moved from another place in your plan`, shelf && "new shelf", fromNote].filter(Boolean).join(" · "),
        undo: async () => {
          await undoAdd(entry, reopen);
          const keys = new Set(marks.map((m) => m.key));
          const others = <T,>(of: Record<string, T>) => Object.fromEntries(Object.entries(of).filter(([k]) => !keys.has(k)));
          setOutcomes(others);
          setAdded(others);
          if (shelf) unmade(shelf);
          if (result.note != null) setNoteId(result.note);
          // The ticks come back if nothing else has been checked since (6.111).
          if (modeNow.current === "search" && checkedNow.current.length === 0) {
            setChosen(sent);
            setSaid(sent.length === 1 ? "Your checked book is back." : `Your ${sent.length} checked books are back.`);
          }
          setRevision((r) => r + 1);
          router.refresh();
        },
      });
    }
    if (shelf) made(shelf);
    if (home && result.destination.kind === "shelf" && result.destination.shelfId === home.shelfId) setHomed(true);
    setRevision((r) => r + 1);
    router.refresh();
  }

  /** The picker's confirm: set the Add to target, or add one result there. Answers an error line, or null. */
  async function planned(what: Step, to: string, leave: () => void): Promise<string | null> {
    if (what.what === "target") {
      choose(targetOf(to));
      leave();
      return null;
    }
    if (!(await addPick(what.pick, targetOf(to)))) return "Couldn't add it.";
    leave();
    return null;
  }

  async function addByHand(item: HandItem, typed: HandTyped): Promise<boolean | HandRefused> {
    // *Coming out* needs its date, or *No date yet*: refused under the field, with focus there, sending nothing.
    const day = target.kind === "release" ? releaseOf(release) : null;
    setReleaseError(day === undefined);
    if (day === undefined) {
      document.getElementById(dateFieldId())?.focus();
      return false;
    }
    let refused: HandRefused | null = null;
    // Its *Undo* fills the fields again (6.111), if *By hand* is open and nothing has been typed since.
    const back = () => {
      if (modeNow.current === "hand" && handForm.current?.putBack(typed)) setSaid("What you typed is back.");
    };
    const result = await addOne({ hand: item }, day, undefined, target, (why) => { refused = { series: why }; }, back);
    return refused ?? result !== null;
  }

  function byHand(title: string) {
    setHand((h) => ({ key: h.key + 1, title, series: "", position: "" }));
    switchTo("hand");
    // The form mounts with the switch; its title takes focus once it is there.
    requestAnimationFrame(() => document.getElementById("hand-title")?.focus());
  }

  /** A paste went through, to `went`: Add to's destination, or the shelf a new shelf became (task 5.1). */
  function pasted(went: Destination) {
    if (close) {
      close();
      router.refresh();
    } else {
      // A format you own lands on the Library's Owned filter for it (task 5.17), where an Unlisted book shows too (D-152).
      // A shelf's books land on its page (task 5.1), where they joined the end of its order; the shelf this was
      // opened from takes Add books' place in the history, as *Back to <shelf>* does (task 5.25).
      if (home && went.kind === "shelf" && went.shelfId === home.shelfId) router.replace(shelfHref(went.shelfId));
      // A copy you want lands on the Collection's *Want*, in its format (task 5.54, TASK-284).
      else router.push(went.kind === "shelf" ? shelfHref(went.shelfId)
        : went.kind === "owned" ? `/books/list?owned=${went.format}` : went.kind === "want" ? collectionHref("want", went.format) : AFTER_ADD);
    }
  }

  // Opened from a shelf's *+ Add to shelf* (task 5.1), Cancel goes back to that shelf, in Add books' place in the
  // history (task 5.25); otherwise to the Library.
  const cancel = (label: string) => (close
    ? <button type="button" className="btn sec" onClick={close}>{label}</button>
    : <Link prefetch={false} replace={home !== null} href={home ? shelfHref(home.shelfId) : "/books/list"} className="btn sec">{label}</Link>);

  // The plan picker for the open step: Add to's *Year or quarter…* sets the target, a result's adds that book.
  const pickerBody = (leave: () => void) => {
    if (!step) return null;
    const { what } = step;
    const verb: Verb = what.what === "target" ? "Choose" : "Add";
    const book: PickerBook = what.what === "target"
      ? { author: null, words: null, estimated: false }
      : {
        author: what.pick.kind === "library" ? what.pick.book.author : authorList(what.pick.book.authors),
        // A library pick says where it belongs, as its row does; a Hardcover result has no universe and stays as it was.
        ...(what.pick.kind === "library"
          ? { universe: what.pick.book.universe, series: what.pick.book.series, series_position: what.pick.book.series_position }
          : {}),
        words: what.words, estimated: what.pick.kind === "hardcover" || what.pick.book.word_count === null,
      };
    return (
      <PlanPickerBody book={book} verb={verb} onConfirm={(to) => planned(what, to, leave)} onCancel={leave}
        onFail={() => { setMissed(step); leave(); }} />
    );
  };
  const line = missed && !step && (
    <LoadFailed what="the plan picker" to={missed.opener} onRetry={() => openStep(missed.what, missed.opener)} />
  );

  return (
    <>
    {/* Outside `.addb`, which is hidden while the sheet shows the plan picker: a hidden live region isn't read. */}
    <p className="sr-only" role="status">{said}</p>
    <div className="addb" data-mode={mode} hidden={step !== null && close !== undefined}>
      {!close && <h1 className="t">Add books</h1>}
      {/* The add surface opens on its segmented control (ui.md, mockup `add`); Add to comes next. */}
      <div className="seg" role="group" aria-label="Add by">
        <button type="button" aria-pressed={mode === "search"} onClick={() => switchTo("search")}>Search</button>
        <button type="button" aria-pressed={mode === "paste"} onClick={() => switchTo("paste")}>Paste a list</button>
        <button type="button" aria-pressed={mode === "hand"} onClick={() => switchTo("hand")}>By hand</button>
      </div>
      <div className="addto" role="group" aria-labelledby="addto-label">
        <span id="addto-label" className="addto-k">Add to</span>
        <button type="button" className="chip" aria-pressed={target.kind === "someday"}
          onClick={() => choose({ kind: "someday" })}>Someday</button>
        <button type="button" className="chip" aria-pressed={target.kind === "on_deck"}
          onClick={() => choose({ kind: "on_deck" })}>On deck</button>
        <button type="button" className="chip" aria-pressed={target.kind === "period"} aria-haspopup="dialog"
          onClick={(e) => openStep({ what: "target" }, e.currentTarget)}>
          {target.kind === "period" ? targetName(target) : "Year or quarter…"}
        </button>
        <button type="button" className="chip" aria-pressed={target.kind === "shelf" || target.kind === "new_shelf"}
          aria-expanded={picker.phase !== "closed"} aria-controls="addto-shelves" onClick={openPicker}>
          {target.kind === "shelf" ? target.name : "Shelf…"}
        </button>
        {/* A book you're waiting for (task 5.7, D-35): one book and one date, so not *Paste a list*'s (owner, TASK-100). */}
        {mode !== "paste" && (
          <button type="button" className="chip" aria-pressed={target.kind === "release"}
            onClick={() => choose({ kind: "release" })}>{COMING_OUT}</button>
        )}
      </div>
      {missed?.what.what === "target" && line}
      {/* A copy (tasks 5.17, 5.17b, 5.54; D-132, D-249), in every mode: what you own, which marks each book (a new one
          Unlisted), and what you want, which writes a wanted copy and no status. It is one choice with the row above. */}
      <div className="addto addto-copy" role="group" aria-labelledby="addto-copy-label">
        <span id="addto-copy-label" className="addto-k">Or a copy</span>
        {OWNED_CHOICES.map((format) => (
          <button key={format} type="button" className="chip"
            aria-pressed={target.kind === "owned" && target.format === format}
            onClick={() => choose({ kind: "owned", format })}>{OWNED_NAMES[format]}</button>
        ))}
        {OWNED_CHOICES.map((format) => (
          <button key={`want-${format}`} type="button" className="chip"
            aria-pressed={target.kind === "want" && target.format === format}
            onClick={() => choose({ kind: "want", format })}>{WANT_NAMES[format]}</button>
        ))}
      </div>
      <div id="addto-shelves" role="status" aria-live="polite">
        {picker.phase === "loading" && <p className="small muted addto-pick">Loading your shelves…</p>}
        {picker.phase === "failed" && (
          <p className="neutral-error addto-pick">
            <span aria-hidden="true">×</span> Couldn&apos;t load your shelves.{" "}
            <button type="button" className="linkbtn" onClick={openPicker}>Try again</button>
          </p>
        )}
        {picker.phase === "open" && (
          <>
            {picker.shelves.length === 0 && <p className="small muted addto-pick">No shelves yet. You can still add to Someday.</p>}
            {/* *New shelf…* ends the list (task 5.1), there too when you have none. */}
            <div className="addto addto-pick" role="group" aria-label="Your shelves">
              {picker.shelves.map((s) => (
                <button key={s.id} type="button" className="chip"
                  aria-pressed={target.kind === "shelf" && target.shelfId === s.id}
                  onClick={() => choose({ kind: "shelf", shelfId: s.id, name: s.name })}>{s.name}</button>
              ))}
              <button type="button" className="chip" aria-pressed={target.kind === "new_shelf"} onClick={chooseNew}>
                New shelf…
              </button>
            </div>
          </>
        )}
      </div>
      {/* The new shelf's name, outside the picker's live region: typing is not a status. */}
      {target.kind === "new_shelf" && (
        <div className="hfield addto-name">
          <label htmlFor="addto-new-name" className="add-label">Shelf name</label>
          <input ref={nameField} id="addto-new-name" type="text" className="txt" autoComplete="off" spellCheck={false}
            maxLength={MAX_FIELD} value={target.name}
            aria-invalid={why ? true : undefined} aria-describedby={why ? "addto-new-why" : undefined}
            onChange={(e) => {
              setTarget({ kind: "new_shelf", name: e.target.value });
              setWhy(null);
            }} />
          {/* A name in use is a validation failure, so its line may be red (UX floor), as By hand's is. */}
          {why && <p id="addto-new-why" className="field-err" role="alert"><span aria-hidden="true">!</span> {why}</p>}
        </div>
      )}

      {/* By hand's one date; on Search each result has its own (task 5.57). */}
      {target.kind === "release" && mode === "hand" && (
        <ReleaseDate value={release} error={releaseError}
          onChange={(next) => { setRelease(next); setReleaseError(false); }} />
      )}

      {failed && <p className="neutral-error add-failed" role="alert"><span aria-hidden="true">×</span> {failed}</p>}

      {/* Back to the shelf this was opened from (task 5.25), once a book has gone onto it: a link that takes Add
          books' place in the history, so Back from the shelf is Shelves (owner, TASK-172's plan gate). */}
      {home && homed && !close && (
        <p className="add-back">
          <Link prefetch={false} replace href={shelfHref(home.shelfId)} className="btn sec">
            <span aria-hidden="true">‹</span> Back to {home.name}
          </Link>
        </p>
      )}

      {/* Search shows *Or paste a list* under its results, as the mockup draws it (beside them on the
          full page from 1024px); Paste a list is the paste alone, By hand the form alone. Search and
          Paste stay mounted, so what you found or pasted is still there when you come back. */}
      <div className="add-2up">
        <div>
          <div className="pane pane-search" hidden={mode !== "search"}>
            <BookSearch level={level} target={target} outcomes={outcomes} wheres={wheres} busy={busy}
              onAdd={(pick) => void addPick(pick)} onPlan={(pick, words, opener) => openStep({ what: "pick", pick, words }, opener)}
              onByHand={byHand} initialQuery={query} added={added} onListen={(id, title) => void queueListen(id, title)}
              chosen={new Set(chosen.map((c) => c.key))} full={chosen.length >= MAX_PICKED} revision={revision}
              onCheck={(book, on) => (on ? check([book]) : uncheck([book.key]))} onCheckAll={check} onUncheck={uncheck}
              under={missed?.what.what === "pick" ? { key: pickKey(missed.what.pick), to: missed.opener, line } : null}
              names={names} onName={(book, name) => void nameResult(book, name)}
              releases={releases} onRelease={dateBook} dating={dating}
              onDating={(key) => openDate(key === null ? null : { key, refused: false })} />
            {chosen.length > 0 && (
              <ChoiceBar chosen={chosen} target={target} releases={releases} onRelease={dateBook} busy={sending} error={chosenError} onAdd={() => void addChosen()}
                onRemove={(key) => { if (chosen.length === 1) leaveBar(); uncheck([key]); }}
                onClear={() => { leaveBar(); uncheck(chosen.map((c) => c.key)); }} />
            )}
          </div>
          <div className="pane pane-hand" hidden={mode !== "hand"}>
            <ByHand key={hand.key} ref={handForm} target={target} title={hand.title} series={hand.series} seriesId={hand.seriesId} position={hand.position}
              focusFirstEmpty={start !== null && hand.key === 0} onSubmit={addByHand} cancel={cancel("Cancel")} />
          </div>
        </div>
        <div className="pane pane-paste" hidden={mode === "hand"}>
          <PasteBooks level={level} target={target} cancel={cancel("Cancel")} onAdded={pasted}
            hold={() => unnamed(target)} refused={refuse} />
        </div>
      </div>
    </div>
    {step && (close ? (
      <div className="pp-step">
        <div className="btnrow"><button type="button" className="btn sec sm pp-back" onClick={closeStep}>‹ Add books</button></div>
        {pickerBody(closeStep)}
      </div>
    ) : (
      <Sheet heading={stepHeading(step.what)} opener={step.opener} onClose={closeStep}>
        <InSheet build={pickerBody} />
      </Sheet>
    ))}
    </>
  );
}
