"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useRef, useState } from "react";
import { comesBack, HandOn, HandOnButton, useArrival, type HandOnTo } from "@/components/HandOn";
import Menu, { type MenuItem } from "@/components/Menu";
import { LoadFailed, sheetCode } from "@/components/SheetCode";
import { useUndo } from "@/components/Undo";
import type { ViewChange } from "@/db/watch-view-writes";
import { WATCH_LIST_PATH, watchFilterHref, watchViewHref, type WatchFilter } from "@/lib/watch-filters";
import { send } from "@/lib/send";
import { refusedUndo } from "@/lib/undo-refusal";

// The name field and the view picker load when one opens, as the toast's offer does (`ToastOffer`): the list's
// own JS stays near its ceiling (docs/02-architecture.md, the perf budget).
const NameSheet = sheetCode(async () => ({ default: (await import("@/components/WatchViewSheets")).NameSheet }));
const PickViewSheet = sheetCode(async () => ({ default: (await import("@/components/WatchViewSheets")).PickViewSheet }));

/** A view as the toolbar row and the row menus know it: its id and name (its filters are the page's). */
export type ViewName = { id: string; name: string };

type Views = { views: ViewName[]; current: ViewName | null };
const ViewsContext = createContext<Views>({ views: [], current: null });

/**
 * The saved views a row's ⋯ offers and the view open now (task 8.3, TASK-190): the page draws the rows on the
 * server, so their menus read the views from here rather than each carrying the list.
 */
export function WatchViewsProvider({ views, current, children }: Views & { children: React.ReactNode }) {
  return <ViewsContext.Provider value={{ views, current }}>{children}</ViewsContext.Provider>;
}

/** What a view write answers (TASK-189's routes). */
type Made = { change: ViewChange };

/** Puts back what a view write did (`POST /api/watch/views { undo }`): throws when it couldn't, so the toast says so. */
async function undoChange(change: ViewChange) {
  const back = await send("/api/watch/views", "POST", { undo: change });
  if (!back.ok) throw refusedUndo(back);
}

const viewPath = (id: string) => `/api/watch/views/${encodeURIComponent(id)}`;

/** The open view's chip: where focus goes when a view's last row leaves (6.106). */
const CHIP = '.view-chips [aria-current="true"]';
const MORE: HandOnTo = { kind: "row-more", rest: [CHIP] };
const PUT_BACK: HandOnTo = { kind: "put-back", rest: [CHIP] };

/** Whether the page shows that view now. */
const showing = (id: string) =>
  typeof window !== "undefined" && new URLSearchParams(window.location.search).get("view") === id;

type Sheet =
  | { kind: "save" | "new"; opener: HTMLElement }
  | { kind: "rename"; view: ViewName; opener: HTMLElement };

/**
 * The toolbar row above the controls (task 8.3, TASK-190; frame B16): *All*, then each saved view by name, as links
 * (the open one `aria-current`), so a view opens, reloads and goes Back like any page. *+ Save view* names the
 * list's filters when they narrow it and no view is open; otherwise *+ New view* makes one with none, which holds
 * only what is added to it (the roadmap's *New view starts empty*). The open view has a ⋯ with *Rename…* and
 * *Delete view*. Every write pushes its Undo; a refused name says why under the field (409, TASK-189).
 */
export function ViewsRow({ views, current, filter, filtered }: {
  views: ViewName[]; current: ViewName | null; filter: WatchFilter; filtered: boolean;
}) {
  const router = useRouter();
  const undo = useUndo();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  /** What was pressed, once the name field couldn't load. */
  const [failed, setFailed] = useState<Sheet | null>(null);
  const saving = filtered && !current;
  function open(next: Sheet) {
    setFailed(null);
    setSheet(next);
  }
  // The line goes once its control offers something else: another view's ⋯, or the other of *Save view* and *New view*.
  const missed = failed?.opener.isConnected
    && (failed.kind === "rename" ? current?.id === failed.view.id : failed.kind === (saving ? "save" : "new"))
    ? failed : null;
  const onFail = () => { setFailed(sheet); setSheet(null); };
  // *Delete view* takes its ⋯ away: focus ends on *All*, and its Undo on the view's ⋯.
  const row = useRef<HTMLDivElement>(null);
  useArrival(current ? `view:${current.id}` : "views:all", row, current ? ".view-more" : '[aria-current="true"]');

  /** *Save view* or *New view*: answers the refusal's words for the field, or null once it is made. */
  async function create(name: string, filters: WatchFilter): Promise<string | null> {
    try {
      const res = await send<Made>("/api/watch/views", "POST", { name, filters });
      if (!res.ok) {
        if (res.error !== null && (res.status === 409 || res.status === 400)) return res.error;
        throw new Error(String(res.status));
      }
      const { change } = res.body;
      if (change.kind !== "create") throw new Error("not a create");
      const view = change.view;
      const back = current ? watchViewHref(current.id) : watchFilterHref(filter);
      undo.push({
        label: `${saving ? "Saved" : "Made"} ${view.name}`,
        detail: saving ? "a saved view" : "a new view, empty",
        undo: async () => {
          await undoChange(change);
          if (showing(view.id)) router.replace(back);
          else router.refresh();
        },
      });
      return afterSheet(() => router.push(watchViewHref(view.id)));
    } catch {
      undo.fail({ label: `Couldn't make ${name}.`, retry: () => void create(name, filters) });
      return null;
    }
  }

  async function rename(view: ViewName, name: string): Promise<string | null> {
    if (name === view.name) return null;
    try {
      const res = await send<Made>(viewPath(view.id), "PATCH", { name });
      if (!res.ok) {
        if (res.error !== null && (res.status === 409 || res.status === 400)) return res.error;
        throw new Error(String(res.status));
      }
      const { change } = res.body;
      const after = change.kind === "rename" ? change.after : name;
      undo.push({
        label: `Renamed ${view.name} to ${after}`,
        undo: async () => {
          await undoChange(change);
          router.refresh();
        },
      });
      router.refresh();
      return null;
    } catch {
      undo.fail({ label: `Couldn't rename ${view.name}.`, retry: () => void rename(view, name) });
      return null;
    }
  }

  async function remove(view: ViewName) {
    try {
      // The route reads no body.
      const res = await send<Made>(viewPath(view.id), "DELETE", {});
      if (!res.ok) throw new Error(String(res.status));
      const { change } = res.body;
      undo.push({
        label: `Deleted ${view.name}`,
        detail: "no title changed",
        undo: async () => {
          await undoChange(change);
          comesBack(`view:${view.id}`);
          router.push(watchViewHref(view.id));
        },
      });
      comesBack("views:all");
      router.push(WATCH_LIST_PATH);
    } catch {
      undo.fail({ label: `Couldn't delete ${view.name}.`, retry: () => void remove(view) });
    }
  }

  const options: MenuItem[] = current ? [
    { label: "Rename…", onSelect: (opener) => open({ kind: "rename", view: current, opener }) },
    { label: "Delete view", onSelect: () => void remove(current), danger: true },
  ] : [];

  return (
    <div ref={row} className="chips view-chips" role="group" aria-label="Saved views">
      {/* All is the list as filtered now; from a view, the whole list. */}
      <Link href={current ? WATCH_LIST_PATH : watchFilterHref(filter)} prefetch={false} className="chip"
        aria-current={current ? undefined : "true"}>All</Link>
      {views.map((v) => (
        <Link key={v.id} href={watchViewHref(v.id)} prefetch={false} className="chip"
          aria-current={v.id === current?.id ? "true" : undefined}>{v.name}</Link>
      ))}
      {current && (
        <Menu label={`Options for ${current.name}`} className="chip view-more" items={options}>
          <span aria-hidden="true">⋯</span>
        </Menu>
      )}
      <button type="button" className="chip view-add"
        onClick={(e) => open({ kind: saving ? "save" : "new", opener: e.currentTarget })}>
        <span aria-hidden="true">+ </span>{saving ? "Save view" : "New view"}
      </button>
      {sheet && (sheet.kind === "rename" ? (
        <NameSheet heading={`Rename ${sheet.view.name}`} submit="Rename" initial={sheet.view.name}
          opener={sheet.opener} onClose={() => setSheet(null)} onName={(name) => rename(sheet.view, name)} onFail={onFail} />
      ) : (
        <NameSheet heading={sheet.kind === "save" ? "Save view" : "New view"} submit={sheet.kind === "save" ? "Save" : "Create"}
          initial="" opener={sheet.opener} onClose={() => setSheet(null)}
          onName={(name) => create(name, sheet.kind === "save" ? filter : {})} onFail={onFail} />
      ))}
      {missed && <LoadFailed what="the name field" to={missed.opener} onRetry={() => open(missed)} />}
    </div>
  );
}

/**
 * Runs `go` once the closing sheet's history entry has been popped, or a new URL would be popped with it
 * (`RunChip`'s rule). Answers null, the name sheet's "made".
 */
function afterSheet(go: () => void): null {
  let done = false;
  const once = () => {
    if (done) return;
    done = true;
    go();
  };
  window.addEventListener("popstate", () => setTimeout(once, 0), { once: true });
  setTimeout(once, 400);
  return null;
}

/** A title write in a view: *Add to view…*, *Remove from this view*, *Put back* (PATCH, TASK-189). */
function useTitleWrite() {
  const router = useRouter();
  const undo = useUndo();
  /** `back`: the id of the control that left with its row, which the Undo gives focus back to. */
  return async function write(view: ViewName, titleId: string, verb: "add" | "remove" | "putBack", label: string, failed: string,
    back: string | null) {
    const go = async (): Promise<void> => {
      try {
        const res = await send<Made>(viewPath(view.id), "PATCH", { titleId, [verb]: true });
        if (!res.ok) throw new Error(String(res.status));
        const { change } = res.body;
        undo.push({
          label,
          undo: async () => {
            await undoChange(change);
            if (back) comesBack(back);
            router.refresh();
          },
        });
        router.refresh();
      } catch {
        undo.fail({ label: failed, retry: () => void go() });
      }
    };
    await go();
  };
}

/**
 * A title row's ⋯ on the watch list (task 8.3, TASK-190; frame B16's `more`): *Add to view…* opens a sheet of the
 * other views, and adds the title to the one chosen, though no filter matches it (a grey *added* tag there); in a
 * view, *Remove from this view* hides it there only (a title added by hand that no filter matches is simply taken
 * out, TASK-189). Draws nothing when it has nothing to offer.
 */
export function TitleViewMenu({ titleId, name }: { titleId: string; name: string }) {
  const { views, current } = useContext(ViewsContext);
  const write = useTitleWrite();
  const [picking, setPicking] = useState<HTMLElement | null>(null);
  /** The row's ⋯, once the view picker couldn't load. */
  const [failed, setFailed] = useState<HTMLElement | null>(null);
  const pick = (from: HTMLElement) => {
    setFailed(null);
    setPicking(from);
  };
  const others = views.filter((v) => v.id !== current?.id);
  // *Remove* takes the row, and the ⋯ with it: the menu has focus on the ⋯ as it runs the item.
  const focusId = `more:${current?.id ?? "list"}:${titleId}`;
  const items: MenuItem[] = [
    ...(others.length ? [{ label: "Add to view…", onSelect: (opener: HTMLButtonElement) => pick(opener) }] : []),
    ...(current ? [{
      label: "Remove from this view",
      onSelect: () => void write(current, titleId, "remove", `Removed ${name} from ${current.name}`, `Couldn't remove ${name} from ${current.name}.`, focusId),
    }] : []),
  ];
  if (!items.length) return null;
  return (
    <>
      <HandOn focusId={focusId} to={MORE} className="row-more">
        <Menu label={`More for ${name}`} className="row-more-btn" items={items}>⋯</Menu>
        {picking && (
          <PickViewSheet title={name} views={others} opener={picking} onClose={() => setPicking(null)}
            onPick={(view) => void write(view, titleId, "add", `Added ${name} to ${view.name}`, `Couldn't add ${name} to ${view.name}.`, null)}
            onFail={() => { setFailed(picking); setPicking(null); }} />
        )}
      </HandOn>
      {/* Beside the ⋯, not in it: `.row-more` is absolute. */}
      {failed && others.length > 0 && <LoadFailed what="your views" to={failed} onRetry={() => pick(failed)} />}
    </>
  );
}

/** *Put back* on a title under *Removed from this view* (frame B17): it is a member again. */
export function PutBack({ titleId, name }: { titleId: string; name: string }) {
  const { current } = useContext(ViewsContext);
  const write = useTitleWrite();
  if (!current) return null;
  const focusId = `put-back:${current.id}:${titleId}`;
  return (
    <HandOnButton focusId={focusId} to={PUT_BACK} className="btn sec put-back" aria-label={`Put back, ${name}`}
      onClick={() => void write(current, titleId, "putBack", `Put ${name} back in ${current.name}`, `Couldn't put ${name} back.`, focusId)}>
      Put back
    </HandOnButton>
  );
}
