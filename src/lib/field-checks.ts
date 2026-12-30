import { MAX_ID } from "@/lib/book-add";

/**
 * The checks on one field of what a request sends that several of its checks share (task 6.77, D-282). What a whole
 * undo or request is, is checked beside its type in `src/db`. A field with a rule of its own keeps it there.
 */

/** An object with named fields: not null, not a list. */
export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** An id a request names: 1 to MAX_ID characters. */
export const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= MAX_ID;
/** The object's keys are exactly these. */
export const hasOnly = (o: Record<string, unknown>, ...names: string[]) =>
  Object.keys(o).length === names.length && names.every((k) => k in o);

/** Longer than any note or description on a shelf worth keeping; a cap so a runaway paste is refused, not stored. */
export const MAX_TEXT = 10_000;
export const isText = (v: unknown): v is string => typeof v === "string" && v.length <= MAX_TEXT;
/** A text a change says is stored: NULL, or what a write stores (trimmed, so never empty; at most MAX_TEXT). */
export const isStoredText = (v: unknown): v is string | null => v === null || (isText(v) && v !== "");

/** More books or titles than a shelf will hold: a move's order past this is not one. */
const MAX_ORDER = 5_000;
/** A shelf's books or titles in order, one or more. */
export const isOrder = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.length <= MAX_ORDER && v.every(isId);
/** A removal's order: `before` names each row once, the one taken off among them, and `after` is `before` without it (empty when it was the only one). */
export const isRemovalOrder = (off: string, before: string[], after: unknown): after is string[] =>
  Array.isArray(after) && new Set(before).size === before.length && before.includes(off)
  && after.length === before.length - 1 && before.filter((id) => id !== off).every((id, i) => id === after[i]);
