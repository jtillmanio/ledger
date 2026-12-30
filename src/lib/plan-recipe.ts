// The quarter recipe (task 5.60, F-65, D-253): the mix you want in a quarter, as slots in order, each a kind and how
// many books of it: *1 long, 2 short, 1 new author*. The recipe is stored (`plan_recipe`); which planned book fills
// which slot is derived here, on every read, never stored (hard rule 2). No database import: the reads
// (`recipeFill`, src/db/plan-recipe-queries.ts) hand `fillRecipe` the quarter's books, TASK-300 hands it a draft, and a component
// can use the words.
import {
  planLengthOf, PLAN_LENGTHS, PLAN_LENGTH_WORDS, PLAN_SLOT_WORDS, PLAN_TEXT_MAX, type PlanFilters, type PlanLength,
} from "./plan-filters";

/** The kinds a slot can be, in the order the screen offers them. */
export const RECIPE_KINDS = ["length", "genre", "reread", "new_author", "owned_paper", "owned_audio"] as const;
export type RecipeKind = (typeof RECIPE_KINDS)[number];

/** A kind as the screen says it; a length or a genre is said by its value instead. */
export const RECIPE_KIND_WORDS: Record<RecipeKind, string> = {
  length: "Length", genre: "Genre", ...PLAN_SLOT_WORDS,
  owned_paper: "Owned on paper", owned_audio: "An audiobook",
};

/** The most books a recipe asks for, all slots together. */
export const RECIPE_MAX_BOOKS = 12;

/**
 * One slot: a kind, its value and how many books. `value` is the length band (5.58's, `PLAN_LENGTHS`) for `length`,
 * Calibre's genre path for `genre` (at any level, D-98), and null for every other kind.
 */
export type RecipeSlot = { kind: RecipeKind; value: string | null; count: number };

/** A slot as the screen names it: *Short*, a genre's name (`names`, by its path), else its kind's words. */
export function slotWord(slot: Pick<RecipeSlot, "kind" | "value">, names: Readonly<Record<string, string>> = {}): string {
  if (slot.kind === "length") return PLAN_LENGTH_WORDS[slot.value as PlanLength];
  if (slot.kind === "genre") return names[slot.value!] ?? slot.value!;
  return RECIPE_KIND_WORDS[slot.kind];
}

/** The filter that lists the books an open slot wants (task 5.60): 5.58's own, or `slot` for the two it has none for. */
export function slotFilters(slot: Pick<RecipeSlot, "kind" | "value">): Partial<PlanFilters> {
  switch (slot.kind) {
    case "length": return { length: slot.value as PlanLength };
    case "genre": return { genre: slot.value };
    case "owned_paper": return { own: "physical" };
    case "owned_audio": return { own: "audio" };
    case "reread":
    case "new_author": return { slot: slot.kind };
  }
}

const LENGTHS = Object.keys(PLAN_LENGTHS) as PlanLength[];
const SLOT_KEYS = ["kind", "value", "count"];

/** A slot's identity, case aside: one recipe lists each once. */
const slotKey = (s: Pick<RecipeSlot, "kind" | "value">) => `${s.kind}:${(s.value ?? "").toLowerCase()}`;

/**
 * The recipe a request's `slots` give, in order, or the 400's message. Each slot is `{ kind, value?, count }`: a known
 * kind; a length's value one of 5.58's bands and a genre's 1 to 200 characters (whether Calibre has it is `saveRecipe`'s
 * check), and no value for any other kind; a whole count from 1. At most 12 books in all, and no slot twice (a genre's
 * case aside). An empty list is no recipe. Anything else, an unknown key included, is an error, so a misspelt slot is
 * never saved as some other one.
 */
export function parseRecipe(input: unknown): { slots: RecipeSlot[] } | { error: string } {
  if (!Array.isArray(input)) return { error: "slots is a list" };
  const slots: RecipeSlot[] = [];
  const seen = new Set<string>();
  let books = 0;
  for (const [i, raw] of input.entries()) {
    const at = `slot ${i + 1}`;
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { error: `${at} is { kind, value, count }` };
    const extra = Object.keys(raw).find((k) => !SLOT_KEYS.includes(k));
    if (extra) return { error: `${at}: ${extra} is not part of a slot` };
    const { kind, value, count } = raw as Record<string, unknown>;
    if (typeof kind !== "string" || !(RECIPE_KINDS as readonly string[]).includes(kind)) {
      return { error: `${at}: kind is one of ${RECIPE_KINDS.join(", ")}` };
    }
    if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > RECIPE_MAX_BOOKS) {
      return { error: `${at}: count is a whole number from 1 to ${RECIPE_MAX_BOOKS}` };
    }
    let v: string | null = null;
    if (kind === "length") {
      if (typeof value !== "string" || !(LENGTHS as string[]).includes(value)) {
        return { error: `${at}: a length is ${LENGTHS.join(", ")}` };
      }
      v = value;
    } else if (kind === "genre") {
      if (typeof value !== "string" || value.trim() === "" || value.trim().length > PLAN_TEXT_MAX) {
        return { error: `${at}: a genre is 1 to ${PLAN_TEXT_MAX} characters` };
      }
      v = value.trim();
    } else if (value !== undefined && value !== null) {
      return { error: `${at}: ${kind} has no value` };
    }
    const slot: RecipeSlot = { kind: kind as RecipeKind, value: v, count };
    if (seen.has(slotKey(slot))) return { error: `${at} is already in the recipe` };
    seen.add(slotKey(slot));
    books += count;
    slots.push(slot);
  }
  if (books > RECIPE_MAX_BOOKS) return { error: `a recipe is at most ${RECIPE_MAX_BOOKS} books` };
  return { slots };
}

/** True when two recipes are the same slots in the same order, each value exactly. */
export function sameRecipe(a: readonly RecipeSlot[], b: readonly RecipeSlot[]): boolean {
  return a.length === b.length
    && a.every((s, i) => s.kind === b[i].kind && s.value === b[i].value && s.count === b[i].count);
}

/** What a slot needs to know of a planned book. */
export type RecipeBook = {
  id: string;
  /** Its words as `plan_book_words` counts them; null when unknown, which is in no length. */
  words: number | null;
  /** Every genre it is under, each a whole path at each level (`book_genre_levels`, D-98): `Fantasy`, `Fantasy.Epic Fantasy`. */
  genres: string[];
  /** Its row is a planned reread (task 5.26, D-206). */
  reread: boolean;
  /** Nothing by its author was read before the quarter; a book with no author is never new. */
  newAuthor: boolean;
  /** You own it on paper, or as an audiobook: an `own` copy, never a wanted one (5.58's rule, D-249). */
  ownedPaper: boolean;
  ownedAudio: boolean;
};

/** Whether `book` meets `slot`. */
export function meetsSlot(slot: Pick<RecipeSlot, "kind" | "value">, book: RecipeBook): boolean {
  switch (slot.kind) {
    case "length": return planLengthOf(book.words) === slot.value;
    case "genre": {
      const genre = (slot.value ?? "").toLowerCase();
      return book.genres.some((g) => g.toLowerCase() === genre);
    }
    case "reread": return book.reread;
    case "new_author": return book.newAuthor;
    case "owned_paper": return book.ownedPaper;
    case "owned_audio": return book.ownedAudio;
  }
}

/** A slot as filled: its place in the recipe (from 1), the books filling it, and how many places are still open. */
export type FilledSlot<B extends RecipeBook = RecipeBook> = RecipeSlot & { position: number; books: B[]; open: number };

/**
 * Which book fills which slot (task 5.60): the slots in the recipe's order, each taking the first books, in the
 * quarter's order, that meet it and fill no other slot, up to its count. A book fills one slot at most. Greedy, as the
 * roadmap says: a book an earlier slot takes is never moved to free a later one. No recipe, no slots.
 */
export function fillRecipe<B extends RecipeBook>(slots: readonly RecipeSlot[], books: readonly B[]): FilledSlot<B>[] {
  const used = new Set<string>();
  return slots.map((slot, i) => {
    const filling: B[] = [];
    for (const book of books) {
      if (filling.length === slot.count) break;
      if (used.has(book.id) || !meetsSlot(slot, book)) continue;
      used.add(book.id);
      filling.push(book);
    }
    return { ...slot, position: i + 1, books: filling, open: slot.count - filling.length };
  });
}
