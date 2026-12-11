"use client";

import { useId, useRef, useState } from "react";
import Sheet, { useSheetClose } from "@/components/Sheet";
import type { ViewName } from "@/components/WatchViews";

/**
 * The saved views' two sheets (task 8.3, TASK-190), loaded only when one opens (`WatchViews`). Each is the shared
 * `Sheet`: labelled by its heading, which takes focus; Esc, Back and Cancel close it; focus goes back to the chip or
 * the ⋯ that opened it (R1-11).
 */

/**
 * *Save view*, *New view* and *Rename…*: one name field. `onName` writes and answers null once it is done (the
 * sheet closes), or the route's reason a name can't be used, which sits under the field, marked invalid (a
 * validation failure, so its line may be red: the UX floor, as *New shelf*'s is).
 */
export function NameSheet({ heading, submit, initial, opener, onClose, onName }: {
  heading: string; submit: string; initial: string; opener: HTMLElement; onClose: () => void;
  onName: (name: string) => Promise<string | null>;
}) {
  return (
    <Sheet heading={heading} opener={opener} onClose={onClose}>
      <NameForm submit={submit} initial={initial} onName={onName} />
    </Sheet>
  );
}

function NameForm({ submit, initial, onName }: { submit: string; initial: string; onName: (name: string) => Promise<string | null> }) {
  const close = useSheetClose();
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const [why, setWhy] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(name: string) {
    setBusy(true);
    try {
      const refused = await onName(name);
      if (refused) {
        setWhy(refused);
        field.current?.focus();
      } else close();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="view-name"
      onSubmit={(e) => {
        e.preventDefault();
        const name = field.current?.value.trim() ?? "";
        if (!name) {
          setWhy("Give the view a name.");
          field.current?.focus();
          return;
        }
        if (!busy) void save(name);
      }}
    >
      <label htmlFor={`${id}-name`} className="add-label">View name</label>
      <input
        ref={field} id={`${id}-name`} name="name" type="text" className="txt" autoComplete="off" maxLength={300}
        defaultValue={initial} aria-invalid={why ? true : undefined} aria-describedby={why ? `${id}-why` : undefined}
        onChange={() => { if (why) setWhy(null); }}
      />
      {why && <p id={`${id}-why`} className="field-err" role="alert"><span aria-hidden="true">!</span> {why}</p>}
      <div className="btnrow">
        <button type="button" className="btn sec" onClick={close}>Cancel</button>
        <button type="submit" className="btn" aria-disabled={busy ? true : undefined}>{submit}</button>
      </div>
    </form>
  );
}

/** *Add to view…*: the views to add a title to, each a button; choosing one closes the sheet and writes. */
export function PickViewSheet({ title, views, opener, onClose, onPick }: {
  title: string; views: ViewName[]; opener: HTMLElement; onClose: () => void; onPick: (view: ViewName) => void;
}) {
  return (
    <Sheet heading={`Add ${title} to a view`} opener={opener} onClose={onClose}>
      <PickList views={views} onPick={onPick} />
    </Sheet>
  );
}

function PickList({ views, onPick }: { views: ViewName[]; onPick: (view: ViewName) => void }) {
  const close = useSheetClose();
  return (
    <>
      <ul className="view-picks">
        {views.map((v) => (
          <li key={v.id}>
            <button type="button" className="view-pick" onClick={() => { close(); onPick(v); }}>{v.name}</button>
          </li>
        ))}
      </ul>
      <div className="btnrow">
        <button type="button" className="btn sec" onClick={close}>Cancel</button>
      </div>
    </>
  );
}
