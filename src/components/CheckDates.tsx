"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { DatesChecked } from "@/db/backfill";
import { CHECK_FAILED, checkedDatesWords } from "@/lib/release-date";
import { checkedWords } from "@/lib/watch-seasons";

/**
 * *Check dates* on Coming out (task 5.57, D-252): when Hardcover was last asked, and a button that asks now
 * (`POST /api/releases/check`), each book at most once a week. While it asks, the line says so; then what changed, a
 * wait Hardcover asked for, or that it failed, in grey, announced. The page refreshes to show the dates it saved.
 */
export default function CheckDates({ checkedAt, now }: { checkedAt: string | null; now: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);

  async function check() {
    if (busy) return;
    setBusy(true);
    setSaid("Asking Hardcover…");
    try {
      const res = await fetch("/api/releases/check", { method: "POST" });
      const done = (await res.json().catch(() => null)) as DatesChecked | null;
      if (res.status === 503) setSaid("Hardcover isn't set up here, so dates can't be checked.");
      else if (!res.ok || !done || done.status === "refused") setSaid(CHECK_FAILED);
      else {
        setSaid(checkedDatesWords(done));
        router.refresh();
      }
    } catch {
      setSaid(CHECK_FAILED);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rel-check">
      <p className="rel-check-line">
        {checkedAt ? `Dates ${checkedWords(checkedAt, new Date(now)).toLowerCase()}` : "Dates not checked yet"}
        <button type="button" className="btn sec sm" aria-busy={busy || undefined} aria-disabled={busy || undefined}
          onClick={() => void check()}>
          Check dates
        </button>
      </p>
      <p className="small rel-check-msg" role="status">{said}</p>
    </div>
  );
}
