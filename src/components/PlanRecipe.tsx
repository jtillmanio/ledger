"use client";

import { useEffect, useId, useRef, useState } from "react";
import ChipMenu, { type ButtonChoice } from "@/components/ChipMenu";
import Menu, { type MenuItem } from "@/components/Menu";
import Stepper from "@/components/Stepper";
import { useUndo } from "@/components/Undo";
import type { PlanFilterChoices } from "@/db/plan-pick-queries";
import type { RecipeFillBook } from "@/db/plan-recipe-queries";
import { PLAN_LENGTH_WORDS, PLAN_LENGTHS, type PlanFilters, type PlanLength } from "@/lib/plan-filters";
import {
  type FilledSlot, RECIPE_KIND_WORDS, RECIPE_MAX_BOOKS, type RecipeKind, type RecipeSlot, sameRecipe, slotFilters, slotWord,
} from "@/lib/plan-recipe";
import { undoError } from "@/lib/undo-refusal";

/** `GET /api/plan/recipe`'s answer: the recipe, the quarter's fill of it, and each genre slot's name. */
type Recipe = { slots: RecipeSlot[]; fill: FilledSlot<RecipeFillBook>[]; names: Record<string, string> };

/** The kinds the editor adds with one press; a length is three of them, and a genre is picked from a menu. */
const PLAIN_KINDS = ["reread", "new_author", "owned_paper", "owned_audio"] as const satisfies readonly RecipeKind[];
const LENGTHS = Object.keys(PLAN_LENGTHS) as PlanLength[];

const slotKey = (s: Pick<RecipeSlot, "kind" | "value">) => `${s.kind}:${(s.value ?? "").toLowerCase()}`;

async function putRecipe(body: { slots: RecipeSlot[]; expect?: RecipeSlot[] }) {
  const res = await fetch("/api/plan/recipe", {
    method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  // Only an undo (`expect`) can be refused with a reason the toast shows (task 6.70).
  if (!res.ok) throw await undoError(res);
  return res.json() as Promise<{ before: RecipeSlot[]; after: RecipeSlot[] }>;
}

/**
 * The quarter recipe on the planning sheet (task 5.60, TASK-299, F-65, D-253; mockup `plan`): the mix you want, as
 * slots by the budget line. A filled slot names its book; an open one is a button that puts its filter in force
 * (`onSlot`, alone, never merged). *Make a recipe* or *Change recipe* opens the editor in the recipe's place. Read
 * from `GET /api/plan/recipe` when the sheet opens and again whenever `read` changes (a placement or an Undo), the
 * old slots standing while the new load and a late answer dropped. A quarter's sheet only.
 *
 * While a draft is open (task 5.61) it says how much of the mix is *drafted* and draws the slots the draft leaves open;
 * the books listed are still the planned ones, since the draft's picks name their own slots.
 */
export default function PlanRecipe({ target, read, onSlot, drafted = null, onChanged }: {
  target: string;
  /** Changes whenever the quarter may have: the recipe is read again. */
  read: string;
  onSlot: (filters: Partial<PlanFilters>, genreName: string | null) => void;
  /** The places an open draft leaves in each slot, by the slot's position. */
  drafted?: ReadonlyMap<number, number> | null;
  /** The recipe was saved, or its Undo put it back. */
  onChanged?: () => void;
}) {
  const headingId = useId();
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);

  useEffect(() => {
    // The effect's own cleanup drops a late answer.
    let live = true;
    fetch(`/api/plan/recipe?period=${target}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("recipe failed"))))
      .then((body: Recipe) => { if (live) { setRecipe(body); setFailed(false); } })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [target, read, attempt]);

  // Closing the editor gives focus back to the button that opens it.
  useEffect(() => {
    if (!refocus.current || editing) return;
    refocus.current = false;
    opener.current?.focus();
  });

  const again = () => setAttempt((a) => a + 1);

  if (editing && recipe) {
    return (
      <Editor target={target} saved={recipe.slots} names={recipe.names} onSaved={() => { again(); onChanged?.(); }}
        onClose={() => { refocus.current = true; setEditing(false); }} />
    );
  }

  const error = failed && (
    <div className="ps-error">
      <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> Couldn’t load your recipe.</p>
      <button type="button" className="btn sec sm" onClick={() => { setFailed(false); again(); }}>Try again</button>
    </div>
  );
  if (!recipe) {
    return (
      <div className="pr">
        {error || (
          <div className="pr-loading">
            <span className="sr-only" role="status">Loading your recipe</span>
            <span className="sk pr-sk" aria-hidden="true" />
          </div>
        )}
      </div>
    );
  }

  const { names } = recipe;
  const fill = drafted ? recipe.fill.map((s) => ({ ...s, open: drafted.get(s.position) ?? s.open })) : recipe.fill;
  const wanted = fill.reduce((n, s) => n + s.count, 0);
  const left = fill.reduce((n, s) => n + s.open, 0);
  const books = fill.flatMap((s) => s.books.map((b) => ({ id: b.id, line: `${slotWord(s, names)}: ${b.title}` })));
  const openSlots = fill.filter((s) => s.open > 0);
  const openEditor = (
    <button ref={opener} type="button" className="btn sm pf-quiet pr-change" onClick={() => setEditing(true)}>
      {fill.length === 0 ? "Make a recipe" : "Change recipe"}
    </button>
  );

  return (
    <div className="pr">
      {error}
      {/* One head for both states, so *Make a recipe* stays the same button (and keeps focus) as it reads *Change*. */}
      <div className="pr-head">
        {fill.length === 0
          ? <p className="pr-small">No recipe yet. Say the mix you want, like one long and two short.</p>
          : <h3 id={headingId} className="pr-k">Your recipe <span className="n">{wanted - left} of {wanted} {drafted ? "drafted" : "filled"}</span></h3>}
        {openEditor}
      </div>
      {books.length > 0 && (
        <ul className="pr-filled" aria-label="Filled slots">
          {books.map((b) => <li key={b.id}><span className="ok" aria-hidden="true">✓</span> {b.line}</li>)}
        </ul>
      )}
      {openSlots.length > 0 && (
        <div className="pr-slots" role="group" aria-label="Open slots">
          {openSlots.map((s) => (
            <button key={slotKey(s)} type="button" className="chip pr-slot"
              onClick={() => onSlot(slotFilters(s), s.kind === "genre" ? names[s.value!] ?? null : null)}>
              {slotWord(s, names)}{s.open > 1 && ` · ${s.open} open`}
              <span className="sr-only">, open: show books that fill it</span>
            </button>
          ))}
        </div>
      )}
      {/* Always in the tree while there is a recipe, so filling the last slot is heard. */}
      {fill.length > 0 && <p className="pr-done" role="status" aria-live="polite">{left === 0 && !drafted ? "The mix is complete." : ""}</p>}
    </div>
  );
}

/** Where focus goes once the editor has redrawn: a row's `⋯`, the first chip, or nowhere. */
type FocusTo = { row: number } | "chip" | null;

/**
 * The recipe's editor, in the recipe's place (mockup `plan`): a row a slot, with its count and a `⋯` to move or
 * remove it, *Add a slot* below, and one *Save recipe*. Nothing is written until then, so nothing here is red. A
 * failed save keeps the draft. Esc closes the editor alone, unless a menu or a count's field took it first.
 */
function Editor({ target, saved, names, onSaved, onClose }: {
  target: string; saved: RecipeSlot[]; names: Record<string, string>; onSaved: () => void; onClose: () => void;
}) {
  const { push } = useUndo();
  const whyId = useId();
  const genreWhyId = useId();
  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusTo = useRef<FocusTo>(null);
  const [draft, setDraft] = useState<RecipeSlot[]>(saved);
  // A genre added here is named by the choice made.
  const [added, setAdded] = useState<Record<string, string>>({});
  const [genres, setGenres] = useState<PlanFilterChoices["genres"] | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [find, setFind] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const allNames = { ...names, ...added };
  const total = draft.reduce((n, s) => n + s.count, 0);
  const full = total >= RECIPE_MAX_BOOKS;

  useEffect(() => { heading.current?.focus(); }, []);

  useEffect(() => {
    let live = true;
    fetch(`/api/plan/filters?target=${target}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("genres failed"))))
      .then((body: PlanFilterChoices) => { if (live) setGenres(body.genres); })
      .catch(() => { if (live) setGenres("failed"); });
    return () => { live = false; };
  }, [target, attempt]);

  useEffect(() => {
    const to = focusTo.current;
    if (!to) return;
    focusTo.current = null;
    const el = to === "chip" ? root.current?.querySelector<HTMLElement>(".pr-add button")
      : root.current?.querySelectorAll<HTMLElement>(".pr-row .menubtn")[to.row];
    el?.focus();
  });

  function add(kind: RecipeKind, value: string | null = null) {
    if (full) return;
    setDraft((d) => [...d, { kind, value, count: 1 }]);
  }
  function move(from: number, to: number) {
    focusTo.current = { row: to };
    setDraft((d) => {
      const next = [...d];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });
  }
  function remove(at: number) {
    focusTo.current = at < draft.length - 1 ? { row: at } : "chip";
    setDraft((d) => d.filter((_, i) => i !== at));
  }

  async function save() {
    if (busy) return;
    if (sameRecipe(draft, saved)) return onClose();
    setBusy(true);
    setFailed(false);
    try {
      const { before, after } = await putRecipe({ slots: draft });
      push({
        label: "Recipe saved",
        undo: async () => {
          await putRecipe({ slots: before, expect: after });
          onSaved();
        },
      });
      onSaved();
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  const used = new Set(draft.map(slotKey));
  const chips: { kind: RecipeKind; value: string | null; word: string }[] = [
    ...LENGTHS.map((l) => ({ kind: "length" as const, value: l, word: PLAN_LENGTH_WORDS[l] })),
    ...PLAIN_KINDS.map((k) => ({ kind: k, value: null, word: RECIPE_KIND_WORDS[k] })),
  ].filter((c) => !used.has(slotKey(c)));
  const genreChip = chips.findIndex((c) => c.kind !== "length");
  const before = genreChip < 0 ? chips : chips.slice(0, genreChip);
  const after = genreChip < 0 ? [] : chips.slice(genreChip);
  const found = find.trim().toLowerCase();
  const genreChoices: ButtonChoice[] = (Array.isArray(genres) ? genres : [])
    .filter((g) => !used.has(slotKey({ kind: "genre", value: g.genre })) && g.genre.toLowerCase().includes(found))
    .map((g) => ({
      key: g.genre, label: g.name, depth: g.depth, current: false,
      onSelect: () => {
        setAdded((a) => ({ ...a, [g.genre]: g.name }));
        setFind("");
        add("genre", g.genre);
      },
    }));

  const chip = (c: (typeof chips)[number]) => (
    <button key={slotKey(c)} type="button" className="chip" aria-disabled={full || undefined}
      aria-describedby={full ? whyId : undefined} onClick={() => add(c.kind, c.value)}>
      {c.word}
    </button>
  );

  return (
    <div ref={root} className="pr pr-editor" role="region" aria-label="Change your recipe"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        // Never the sheet's: a count's field has already put its old value back.
        e.stopPropagation();
        if (e.defaultPrevented) return;
        e.preventDefault();
        onClose();
      }}>
      <h3 ref={heading} className="pr-k" tabIndex={-1}>
        Your recipe <span className="n">{total} {total === 1 ? "book" : "books"}</span>
      </h3>
      {draft.length > 0 && (
        <ol>
          {draft.map((s, i) => {
            const word = slotWord(s, allNames);
            const items: MenuItem[] = [
              ...(i > 0 ? [{ label: "Move to top", onSelect: () => move(i, 0) }, { label: "Move up", onSelect: () => move(i, i - 1) }] : []),
              ...(i < draft.length - 1 ? [{ label: "Move down", onSelect: () => move(i, i + 1) }] : []),
              { label: "Remove", onSelect: () => remove(i) },
            ];
            return (
              <li key={slotKey(s)} className="pr-row">
                <span className="pr-word">{word}</span>
                <Stepper label={word} value={s.count} min={1} max={s.count + Math.max(0, RECIPE_MAX_BOOKS - total)} step={1}
                  onChange={(count) => setDraft((d) => d.map((x) => (slotKey(x) === slotKey(s) ? { ...x, count } : x)))} />
                <Menu label={`Move or remove: ${word}`} className="menubtn" items={items}>⋯</Menu>
              </li>
            );
          })}
        </ol>
      )}
      {draft.some((s) => s.kind === "reread") && (
        <p className="pr-small">A finished reread leaves the quarter, so its slot opens again.</p>
      )}
      <h4 className="pr-k">Add a slot</h4>
      <div className="pr-add">
        {before.map(chip)}
        {full || !Array.isArray(genres) ? (
          <button type="button" className="chip" aria-disabled="true" aria-describedby={full ? whyId : genreWhyId}>
            A genre…
          </button>
        ) : (
          <ChipMenu text="A genre…" group="Genre" choices={genreChoices}
            find={{ label: "Find a genre", value: find, onChange: setFind }} />
        )}
        {after.map(chip)}
      </div>
      {genres === null && <span id={genreWhyId} className="sr-only">Loading the genres</span>}
      {genres === "failed" && (
        <div className="ps-error">
          <p id={genreWhyId} className="neutral-error small" role="alert"><span aria-hidden="true">×</span> Couldn’t load the genres.</p>
          <button type="button" className="btn sec sm" onClick={() => { setGenres(null); setAttempt((a) => a + 1); }}>Try again</button>
        </div>
      )}
      {full && <p id={whyId} className="pr-small">{RECIPE_MAX_BOOKS} books is the most a recipe holds. Take one off to add another.</p>}
      <p className="pr-small">One recipe for every quarter, up to {RECIPE_MAX_BOOKS} books. Earlier slots are filled first.</p>
      {failed && (
        <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> Couldn’t save the recipe.</p>
      )}
      <div className="pr-foot">
        <button type="button" className="btn sec" onClick={onClose}>Cancel</button>
        <button type="button" className="btn" aria-disabled={busy || undefined} onClick={() => void save()}>Save recipe</button>
      </div>
    </div>
  );
}
