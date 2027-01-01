"use client";

import { useState } from "react";
import { LoadFailed, sheetCode } from "@/components/SheetCode";
import { useUndo } from "@/components/Undo";
import type { Send } from "@/components/TitleShelfSheet";
import { send } from "@/lib/send";
import { TITLE_SHELVES_API, titlesWord } from "@/lib/title-shelves";
import { refusedUndo } from "@/lib/undo-refusal";

const TitleShelfSheet = sheetCode(() => import("@/components/TitleShelfSheet"));

/** What the add answers (TASK-201): the change its Undo sends back, and the ids on the shelf already. */
type Added = { change: { shelfId: string; name: string; created: boolean; added: string[] }; already?: string[] };

/**
 * Put titles on a title shelf (task 8.6, TASK-202; F-34, D-229; frames B16 and B18,
 * design/MR-B2-Watch-screens-1.dc.html): the button and the picker it opens (`TitleShelfSheet`).
 *
 * - On the watch list, filtered or in a saved view, it is *Add these N to a shelf…* under the rows, and `titleIds`
 *   is every title the list shows, in its order (`one` unset).
 * - On a title's sheet it is *Add to shelf…*, and `one` is the title's name.
 *
 * The write is `POST /api/watch/shelves` `{ titleIds, shelfId | newShelf }` (TASK-201): the titles join the end of
 * the shelf in the order sent, one write, and the shelf never follows the filter (D-229 (4)). A title already on
 * the shelf stays where it is; the toast says how many were. One toast, one Undo (`PATCH { undo: change }`), which
 * takes them all off again, and a shelf the add made with them.
 */
export default function AddToTitleShelf({ titleIds, one, className = "btn sec add-these" }: {
  titleIds: string[]; one?: string; className?: string;
}) {
  const undo = useUndo();
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  /** The button, once the picker couldn't load. */
  const [missed, setMissed] = useState<HTMLElement | null>(null);
  const open = (from: HTMLElement) => {
    setMissed(null);
    setOpener(from);
  };
  const n = titleIds.length;
  // A filter can leave one title shown: *Add this one…*, never *Add these 1…*.
  const label = one ? "Add to shelf…" : n === 1 ? "Add this one to a shelf…" : `Add these ${n} to a shelf…`;
  const heading = one ? `Add ${one} to a shelf` : `Add ${titlesWord(n)} to a shelf`;
  const caption = one
    ? `${one} joins the end of the shelf you pick. A shelf is yours: it changes only when you change it.`
    : n === 1
      ? "The 1 title shown joins the end of the shelf you pick, or stays where it is if it's already on it. "
        + "A shelf is yours: unlike a saved view, it won't follow this filter."
      : `The ${titlesWord(n)} shown join the end of the shelf you pick, in this order. Titles already on it stay `
        + "where they are. A shelf is yours: unlike a saved view, it won't follow this filter.";

  const add: Send = async (to) => {
    try {
      const res = await send<Added>(TITLE_SHELVES_API, "POST", { titleIds, ...to });
      if (!res.ok) {
        if (res.status === 409 && res.body.reason === "taken") return { refused: res.error ?? "That name can't be used." };
        return failed(to);
      }
      const { change, already = [] } = res.body;
      const added = change.added.length;
      undo.push({
        label: added > 0 ? `Added ${titlesWord(added)} to ${change.name}` : `Nothing added to ${change.name}`,
        detail: already.length > 0 ? `${already.length} already on it` : change.created ? "a new shelf" : undefined,
        undo: async () => {
          const back = await send(TITLE_SHELVES_API, "PATCH", { undo: change });
          if (!back.ok) throw refusedUndo(back);
        },
      });
      return null;
    } catch {
      return failed(to);
    }
  };

  /** Any failure but a name in use: the picker closes and the toast says so, with *Retry* (R1-07). */
  function failed(to: { shelfId: string } | { newShelf: string }): null {
    undo.fail({ label: "Couldn't add to the shelf. Nothing changed.", retry: () => void add(to) });
    return null;
  }

  return (
    <>
      <button type="button" className={className} onClick={(e) => open(e.currentTarget)}>{label}</button>
      {missed && <LoadFailed what="your shelves" to={missed} onRetry={() => open(missed)} />}
      {opener && (
        <TitleShelfSheet heading={heading} caption={caption} count={n} opener={opener}
          onClose={() => setOpener(null)} send={add} onFail={() => { setMissed(opener); setOpener(null); }} />
      )}
    </>
  );
}
