"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { NameGone, NameRefused, sendName } from "@/components/sendName";
import { useUndo } from "@/components/Undo";
import { callsIt, SOURCES, type SourceLine } from "@/lib/source-names";

const KEEP = "/api/books/name/keep";

/**
 * What one source calls a book whose name is yours (task 5.56, TASK-290, D-251), on its sheet and in the Calibre page's
 * list: *Calibre calls this “…”*, in grey, with *Keep mine*, which hides it until Calibre's name changes, and *Use
 * Calibre's*, which gives the book that name (both, when title and author differ). Each has an Undo and refreshes the
 * page. A refusal or a failed press says so under the line, in grey, and leaves it.
 *
 * `onAnswered` runs once a press has saved, before the line goes, so its owner can move focus and hide it: `authorId` is
 * the book's author after *Use Calibre's*, absent for *Keep mine*. It answers how to put the line back, for the Undo.
 */
export default function SourceNameLine({ line, onAnswered }: {
  line: SourceLine;
  onAnswered: (line: SourceLine, authorId?: string | null) => () => void;
}) {
  const router = useRouter();
  const { push } = useUndo();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { bookId, title, source, theirs } = line;
  const name = SOURCES[source];
  const field = theirs.title === undefined ? "author" : theirs.author === undefined ? "title" : "both";

  async function answer(how: "keep" | "use") {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      let putBack: () => void;
      let undo: () => Promise<unknown>;
      if (how === "keep") {
        await sendName("POST", { bookId, source, ...theirs }, KEEP);
        putBack = onAnswered(line);
        undo = () => sendName("DELETE", { bookId, source }, KEEP);
      } else {
        const change = await sendName("POST", { bookId, use: source, field });
        putBack = onAnswered(line, change?.now.authorId ?? null);
        undo = () => sendName("DELETE", { change });
      }
      router.refresh();
      push({
        label: how === "keep" ? "Kept your name" : `Using ${name}'s ${field === "both" ? "title and author" : field}`,
        detail: how === "keep" ? title : theirs.title ?? title,
        undo: async () => {
          await undo();
          putBack();
          router.refresh();
        },
      });
    } catch (e) {
      // The app's own words when it said no. What it has now may not be what this line shows, so read it again.
      const said = e instanceof NameRefused || e instanceof NameGone;
      setProblem(said ? e.message : "That didn't save. Check your connection and try again.");
      if (e instanceof NameGone) router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="source-line" data-source={source}>
      <span className="source-says">{callsIt(line)}</span>
      <span className="source-verbs">
        <button type="button" className="btn sec sm" aria-disabled={busy || undefined} aria-label={`Keep mine, not ${name}'s: ${title}`}
          onClick={() => void answer("keep")}>Keep mine</button>
        <button type="button" className="btn sec sm" aria-disabled={busy || undefined} aria-label={`Use ${name}'s: ${title}`}
          onClick={() => void answer("use")}>Use {name}&apos;s</button>
      </span>
      {problem && <p className="neutral-error" role="alert"><span aria-hidden="true">×</span> {problem}</p>}
    </div>
  );
}
