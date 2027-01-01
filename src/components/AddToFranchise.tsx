"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LoadFailed, sheetCode } from "@/components/SheetCode";
import { useUndo } from "@/components/Undo";
import { franchiseUrl, undoFranchiseChange } from "@/lib/franchise-client";
import { send } from "@/lib/send";

const FranchiseSheet = sheetCode(() => import("@/components/FranchiseSheet"));

/**
 * *Add to franchise…* on a film's or a show's sheet (task 8.5, TASK-194; F-52): the button and the picker it
 * opens (`FranchiseSheet`, loaded only when it opens). A hand-made franchise holds films and shows together, so
 * the same button is on both. The write is `PATCH /api/watch/franchises/<id> { titleId, add: true }`: the title
 * joins at its place in release order, unplaced in story order, and one already in it adds no second row (the
 * toast says so). One toast, one Undo, which puts the franchise's titles back as they were (D-231). The sheet's
 * *Franchises* row then reads again (`router.refresh`).
 */
export default function AddToFranchise({ titleId, name, className = "btn sec sm" }: { titleId: string; name: string; className?: string }) {
  const router = useRouter();
  const undo = useUndo();
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  /** The button, once the picker couldn't load. */
  const [failed, setFailed] = useState<HTMLElement | null>(null);

  function open(from: HTMLElement) {
    setFailed(null);
    setOpener(from);
  }

  /** Answers the route's refusal, or null once it is done or has failed and said so in a toast. */
  async function add(franchise: { id: string; name: string }): Promise<{ refused: string } | null> {
    try {
      const res = await send(franchiseUrl(franchise.id), "PATCH", { titleId, add: true });
      if (!res.ok) return { refused: res.error ?? "Couldn't add it there." };
      const change = res.body.change as { before?: unknown[]; after?: unknown[] } | undefined;
      const already = change?.before && change.after && change.before.length === change.after.length;
      undo.push({
        label: already ? `${name} is already in ${franchise.name}` : `Added ${name} to ${franchise.name}`,
        undo: async () => { await undoFranchiseChange(res.body.change); router.refresh(); },
      });
      router.refresh();
      return null;
    } catch {
      undo.fail({ label: `Couldn't add ${name} to ${franchise.name}. Nothing changed.`, retry: () => void add(franchise) });
      return null;
    }
  }

  return (
    <>
      <button type="button" className={className} onClick={(e) => open(e.currentTarget)}>Add to franchise…</button>
      {failed && <LoadFailed what="your franchises" to={failed} onRetry={() => open(failed)} />}
      {opener && (
        <FranchiseSheet name={name} opener={opener} onClose={() => setOpener(null)} add={add}
          onFail={() => { setFailed(opener); setOpener(null); }} />
      )}
    </>
  );
}
