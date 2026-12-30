// The Collection page's address (task 5.54, TASK-284, D-249; mockup `collection`): its tab, *Want · Own*, and its
// format, *Paper · Audiobook · Both*, are in the URL, so a reload and Back keep them, and so is the page of 50
// (`COLLECTION_PAGE`). It opens on *Want* and *Both*; anything it doesn't know is the default, never an error.
// Pure, so the server page and the tests read it alike.
import type { CopyState, OwnedFormat } from "@/db/book-copy-writes";

export const COLLECTION_PATH = "/books/collection";

export type CollectionFormat = OwnedFormat | "both";

/** A format as the URL spells it: *paper*, as the page says it, for the `physical` a copy stores. */
const WORD: Record<CollectionFormat, string> = { physical: "paper", audio: "audio", both: "both" };
const FROM_WORD = new Map<string, CollectionFormat>([["paper", "physical"], ["audio", "audio"], ["both", "both"]]);

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** `?tab=`, `?format=` and `?page=` as the page reads them. */
export function parseCollection(q: { tab?: string | string[]; format?: string | string[]; page?: string | string[] }): {
  tab: CopyState; format: CollectionFormat; page: number;
} {
  const tab = one(q.tab) === "own" ? "own" : "want";
  const format = FROM_WORD.get(one(q.format) ?? "") ?? "both";
  const n = Number(one(q.page));
  return { tab, format, page: Number.isInteger(n) && n > 1 ? n : 1 };
}

/** The address of a tab in a format, on a page; the defaults (*Want*, *Both*, the first page) are left out. */
export function collectionHref(tab: CopyState, format: CollectionFormat, page = 1): string {
  const q = new URLSearchParams();
  if (tab !== "want") q.set("tab", tab);
  if (format !== "both") q.set("format", WORD[format]);
  if (page > 1) q.set("page", String(page));
  const s = q.toString();
  return s ? `${COLLECTION_PATH}?${s}` : COLLECTION_PATH;
}
