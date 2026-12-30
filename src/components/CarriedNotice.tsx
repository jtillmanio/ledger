"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useUndo } from "@/components/Undo";
import type { PlanMove } from "@/db/plan-writes";
import { carriedLine } from "@/lib/quarter-close";
import { undoError } from "@/lib/undo-refusal";

/**
 * The carried notice (task 5.35, TASK-214, D-210; mockup `bdash`): when a page's render has just carried the books in hand
 * from the quarter that ended into the one you're in, the undo toast says so once, *2 books carried into Q1 2027*.
 * Its Undo is `DELETE /api/plan/close { moves }`, the carry's own (TASK-213), and then the same page loads with `?carry=off`,
 * so the refresh it makes doesn't carry them again. The toast is the notice and not a line that stays: the carry's `moves`
 * exist only in the render that ran it, and it is not drawn again once it has run. Draws nothing itself.
 */
export default function CarriedNotice({ into, moves }: { into: string; moves: PlanMove[] }) {
  const router = useRouter();
  const { push } = useUndo();
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    push({
      label: carriedLine(moves.length, into),
      undo: async () => {
        const res = await fetch("/api/plan/close", {
          method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ moves }),
        });
        if (!res.ok) throw await undoError(res);
        const url = new URL(window.location.href);
        url.searchParams.set("carry", "off");
        router.replace(`${url.pathname}${url.search}`);
      },
    });
  }, [push, router, into, moves]);
  return null;
}
