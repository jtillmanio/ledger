"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { comesBack, HandOn, HandOnButton, type HandOnTo } from "@/components/HandOn";
import Menu from "@/components/Menu";
import { useUndo } from "@/components/Undo";
import { releasesCall } from "@/components/releasesCall";
import { useBookWrite } from "@/components/useBookWrite";

/** The rows' two controls; with no row left, the page's heading takes focus (6.106). */
const GOT: HandOnTo = { kind: "rel-got", rest: ["h1"] };
const MORE: HandOnTo = { kind: "rel-more", rest: ["h1"] };

/**
 * A *Coming out* row, its **Got it** and its `⋯` (task 5.7, D-35; task 5.7b, D-185). The row's text is the
 * page's (server-rendered, passed as `children`); this adds the verbs. *Got it* writes `to_read` for a book that
 * has no status row yet (it moves to Someday, off this list), through `useBookWrite` as the Library's controls do,
 * so the toast's Undo is the server's own account of what it changed and leaves no status row behind. The `⋯`,
 * named *More for <title>*, holds *Remove*, grey and never `--danger` (6.24, D-177): it soft-deletes the book
 * (`DELETE /api/releases`), and the toast's Undo brings it back (`POST … restore`). Either way the row hides on
 * save with no reload (`router.refresh` follows and the server's list agrees), and an Undo shows it again. After a
 * press made with the keyboard, focus goes to the same control on the next row, and an Undo brings it back
 * (6.106, `HandOn`). A refused or failed save keeps the row and says so in a neutral line, never red. *Got it* is named for the book (label in name): 44px on a phone row, 32px from the tablet up;
 * the `⋯` is 44px at every width (globals.css `.rel-got`).
 */
export default function GotIt({ bookId, title, children }: { bookId: string; title: string; children: React.ReactNode }) {
  const write = useBookWrite();
  const router = useRouter();
  const { push } = useUndo();
  const [gone, setGone] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const gotId = `${GOT.kind}:${bookId}`;
  const moreId = `${MORE.kind}:${bookId}`;

  async function got() {
    if (saving) return;
    setSaving(true);
    setProblem(null);
    try {
      const done = await write({
        bookId, status: "to_read", name: title, was: "to_read", detail: "Was coming out",
        onSaved: () => setGone(true),
        onUndone: () => { comesBack(gotId); setGone(false); },
      });
      if ("refused" in done) setProblem(`Not saved: ${done.refused}.`);
    } catch {
      setProblem("Couldn't save that.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (saving) return;
    setSaving(true);
    setProblem(null);
    try {
      await releasesCall("DELETE", { bookId });
      setGone(true);
      router.refresh();
      push({
        label: `Removed ${title} from Coming out`,
        undo: async () => {
          await releasesCall("POST", { bookId, restore: true });
          comesBack(moreId);
          setGone(false);
          router.refresh();
        },
      });
    } catch (e) {
      setProblem(`Not removed: ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  }

  if (gone) return null;
  return (
    <article data-book={bookId} className="row book-row rel-row">
      {children}
      <span className="rel-got">
        <span className="rel-verbs">
          <HandOnButton focusId={gotId} to={GOT} className="btn sm rel-got-btn" aria-label={`Got it: ${title}`}
            aria-disabled={saving || undefined} onClick={() => void got()}>
            Got it
          </HandOnButton>
          <HandOn focusId={moreId} to={MORE}>
            <Menu label={`More for ${title}`} className="row-more-btn" items={[{ label: "Remove", onSelect: () => void remove() }]}>
              ⋯
            </Menu>
          </HandOn>
        </span>
        {/* On the page before its words, so they are announced; `sr-only` while empty, so it takes no room. */}
        <span className={problem ? "row-sub" : "sr-only"} role="status">{problem}</span>
      </span>
    </article>
  );
}
