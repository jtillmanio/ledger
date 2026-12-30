import type { OwnedBookCopy } from "@/db/book-detail-queries";

/** One of your audiobook copies, as a listen names it. */
export type Audiobook = OwnedBookCopy;

/** Is there anything to ask? Only with two audiobook copies or more (task 5.53). */
export const asksWhich = (copies: readonly Audiobook[]) => copies.length > 1;

/** The copy held, or null (*Not sure*) once it is no longer one of yours: what is shown chosen, and what is sent. */
export const stillYours = (copies: readonly Audiobook[], copyId: number | null) =>
  (copies.some((c) => c.id === copyId) ? copyId : null);

/** A listen's copy in words: its name, *no name* for one without, *not sure* for none, or one no longer yours. */
export function copyWords(copies: readonly Audiobook[], copyId: number | null): string {
  const copy = copies.find((c) => c.id === copyId);
  return copy ? copy.name ?? "no name" : "not sure";
}

/**
 * *Which one did you listen to?* (task 5.53, D-249; mockup `blist`): *Not sure*, then your audiobook copies by name
 * (*No name* for one without), as named radio inputs in the pickers' shape. It is the third question of a finish
 * from Listening, and *Add a past read* and *All reads* ask it too. It never blocks a save: *Not sure* stores no
 * copy. A copy that has gone since reads as *Not sure*. The caller holds the value, and draws it only when
 * there is something to ask (`asksWhich`).
 */
export default function WhichCopy({ copies, value, onChange, name, legend = "Which one did you listen to?" }: {
  copies: readonly Audiobook[]; value: number | null; onChange: (copyId: number | null) => void; name: string; legend?: string;
}) {
  const chosen = stillYours(copies, value);
  return (
    <div className="finish which-copy">
      <fieldset className="opts">
        <legend className="finish-legend">{legend}</legend>
        {[{ id: null, name: "Not sure" }, ...copies].map((c) => (
          <label key={c.id ?? "none"} className="opt">
            <input type="radio" name={name} value={c.id ?? ""} checked={chosen === c.id} onChange={() => onChange(c.id)} />
            <span>{c.name ?? "No name"}</span>
          </label>
        ))}
      </fieldset>
    </div>
  );
}
