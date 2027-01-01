"use client";

import type { ReactNode } from "react";
import { HandOnButton, type HandOnTo } from "@/components/HandOn";
import type { ReviewRow } from "@/lib/bulk-review";

/** *Drop* goes with its row: the next row's *Drop* takes focus, else the table's heading. */
const DROP: HandOnTo = { kind: "review-drop", rest: ["#review-head"] };

const GLYPH = { ok: "✓", choice: "!", error: "×" } as const;
const NAME = { ok: "OK", choice: "Needs a choice", error: "Error" } as const;
const TONE = { ok: "ok", choice: "wn", error: "er" } as const;

/** What the table draws of a row: the issue review's rows, and the book review's (task 1.4). */
export type ReviewTableRow = Pick<ReviewRow, "key" | "line" | "kind" | "text" | "why" | "check" | "groups" | "invalid"> & Partial<Pick<ReviewRow, "rule">>;

/**
 * The review table (design §11, *Review tables*), shared by both halves of
 * Add issues (1.3c, 1.3b) and by Add books' *Paste a list* (1.4): per line, the
 * kind glyph, the parsed line, one line of why, the check, and the decision as
 * a radiogroup. Stacked, as the mockup draws it at every width. Glyph and text,
 * never colour alone; a line that failed its check marks its decision
 * `aria-invalid` and points at the why.
 *
 * *Paste a list* (1.4e) passes `cells`, which draws the line as editable
 * Title and Author cells in place of the parsed text.
 *
 * Add issues' *Search* (6.111) passes `onDrop`: *Drop* there takes the row
 * away, so it is a button. As a radio, an arrow key passing over it would.
 */
export default function ReviewTable<R extends ReviewTableRow = ReviewTableRow>({ rows, checking, onChoose, onDrop, cells }: {
  rows: R[];
  /** The catalog check is out: an unverified check may still change. */
  checking: boolean;
  onChoose: (group: string, option: string) => void;
  /** Takes the row out of the table: *Drop* is then a button, one a row. */
  onDrop?: (row: R) => void;
  cells?: (row: R) => ReactNode;
}) {
  return (
    <ol className="group review" aria-label="Review">
      {rows.map((row) => {
        const whyId = `why-${row.line}`;
        return (
          <li key={row.key} className="vrow" data-kind={row.kind}>
            <span className={`vd ${TONE[row.kind]}`} role="img" aria-label={NAME[row.kind]}>{GLYPH[row.kind]}</span>
            <div className="vbody">
              <div className="vhead">
                {cells ? cells(row) : <span className="vl">{row.text}</span>}
                <span className="vcheck mono">{checking && row.check === "unverified" ? "checking…" : row.check}</span>
              </div>
              {row.why && <div className="vm" id={whyId}>{row.why}</div>}
              {row.groups.map((g, i) => {
                const options = onDrop ? g.options.filter((o) => !o.destructive) : g.options;
                const radios = options.length > 0 && (
                  <div key={g.key} role="radiogroup" className="opts" aria-label={`${g.name}, line ${row.line}`}
                    aria-invalid={row.invalid || undefined} aria-describedby={row.why ? whyId : undefined}>
                    {options.map((o) => (
                      <label key={o.id} className={`opt${o.destructive ? " no" : ""}`}>
                        <input type="radio" name={g.key} value={o.id} checked={g.choice === o.id}
                          onChange={() => onChoose(g.key, o.id)} />
                        {o.label}
                      </label>
                    ))}
                  </div>
                );
                if (!onDrop) return radios;
                // The same box with and without Drop: an answer that asks a second question keeps its radio, and focus.
                return (
                  <div key={g.key} className="opts">
                    {radios}
                    {i === row.groups.length - 1 && (
                      <HandOnButton focusId={`drop:${row.key}`} to={DROP} className="opt" aria-label={`Drop ${row.text}`}
                        onClick={() => onDrop(row)}>Drop</HandOnButton>
                    )}
                  </div>
                );
              })}
              {row.rule && (
                <button type="button" role="switch" aria-checked={row.rule.on} className="switch"
                  onClick={() => onChoose(row.rule!.key, row.rule!.on ? "off" : `year:${row.rule!.year}`)}>
                  <b aria-hidden="true" />
                  Always use {row.rule.year} for {row.rule.series}
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
