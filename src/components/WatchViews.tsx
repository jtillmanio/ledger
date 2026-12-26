"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, lazy, Suspense, useContext, useState } from "react";
import Menu, { type MenuItem } from "@/components/Menu";
import { useUndo } from "@/components/Undo";
import type { ViewChange } from "@/db/watch-view-writes";
import { WATCH_LIST_PATH, watchFilterHref, watchViewHref, type WatchFilter } from "@/lib/watch-filters";
import { undoError } from "@/lib/undo-refusal";

// The name field and the view picker load when one opens, as the toast's offer does (`ToastOffer`): the list's
// own JS stays near its ceiling (docs/02-architecture.md, the perf budget).
const NameSheet = lazy(() => import("@/components/WatchViewSheets").then((m) => ({ default: m.NameSheet })));
const PickViewSheet = lazy(() => import("@/components/WatchViewSheets").then((m) => ({ default: m.PickViewSheet })));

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

/** What a view write answers (TASK-189's routes), or why it was refused. */
type Answer = { ok: true; change: ViewChange } | { ok: false; status: number; error: string };

async function send(url: string, method: "POST" | "PATCH" | "DELETE", body?: unknown): Promise<Answer> {
  const res = await fetch(url, {
    method, headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({})) as { change?: ViewChange; error?: string };
  if (res.ok && json.change) return { ok: true, change: json.change };
  return { ok: false, status: res.status, error: json.error ?? `${method} ${url} ${res.status}` };
}

/** Puts back what a view write did (`POST /api/watch/views { undo }`): throws when it couldn't, so the toast says so. */
async function undoChange(change: ViewChange) {
  const res = await fetch("/api/watch/views", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ undo: change }),
  });
  if (!res.ok) throw await undoError(res);
}

const viewPath = (id: string) => `/api/watch/views/${encodeURIComponent(id)}`;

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
  const saving = filtered && !current;

  /** *Save view* or *New view*: answers the refusal's words for the field, or null once it is made. */
  async function create(name: string, filters: WatchFilter): Promise<string | null> {
    try {
      const made = await send("/api/watch/views", "POST", { name, filters });
      if (!made.ok) {
        if (made.status === 409 || made.status === 400) return made.error;
        throw new Error(made.error);
      }
      if (made.change.kind !== "create") throw new Error("not a create");
      const view = made.change.view;
      const back = current ? watchViewHref(current.id) : watchFilterHref(filter);
      undo.push({
        label: `${saving ? "Saved" : "Made"} ${view.name}`,
        detail: saving ? "a saved view" : "a new view, empty",
        undo: async () => {
          await undoChange(made.change);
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
      const done = await send(viewPath(view.id), "PATCH", { name });
      if (!done.ok) {
        if (done.status === 409 || done.status === 400) return done.error;
        throw new Error(done.error);
      }
      const after = done.change.kind === "rename" ? done.change.after : name;
      undo.push({
        label: `Renamed ${view.name} to ${after}`,
        undo: async () => {
          await undoChange(done.change);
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
      const done = await send(viewPath(view.id), "DELETE");
      if (!done.ok) throw new Error(done.error);
      undo.push({
        label: `Deleted ${view.name}`,
        detail: "no title changed",
        undo: async () => {
          await undoChange(done.change);
          router.push(watchViewHref(view.id));
        },
      });
      router.push(WATCH_LIST_PATH);
    } catch {
      undo.fail({ label: `Couldn't delete ${view.name}.`, retry: () => void remove(view) });
    }
  }

  const options: MenuItem[] = current ? [
    { label: "Rename…", onSelect: (opener) => setSheet({ kind: "rename", view: current, opener }) },
    { label: "Delete view", onSelect: () => void remove(current), danger: true },
  ] : [];

  return (
    <div className="chips view-chips" role="group" aria-label="Saved views">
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
        onClick={(e) => setSheet({ kind: saving ? "save" : "new", opener: e.currentTarget })}>
        <span aria-hidden="true">+ </span>{saving ? "Save view" : "New view"}
      </button>
      {sheet && (
        <Suspense fallback={null}>
          {sheet.kind === "rename" ? (
            <NameSheet heading={`Rename ${sheet.view.name}`} submit="Rename" initial={sheet.view.name}
              opener={sheet.opener} onClose={() => setSheet(null)} onName={(name) => rename(sheet.view, name)} />
          ) : (
            <NameSheet heading={sheet.kind === "save" ? "Save view" : "New view"} submit={sheet.kind === "save" ? "Save" : "Create"}
              initial="" opener={sheet.opener} onClose={() => setSheet(null)}
              onName={(name) => create(name, sheet.kind === "save" ? filter : {})} />
          )}
        </Suspense>
      )}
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
  return async function write(view: ViewName, titleId: string, verb: "add" | "remove" | "putBack", label: string, failed: string) {
    const go = async (): Promise<void> => {
      try {
        const done = await send(viewPath(view.id), "PATCH", { titleId, [verb]: true });
        if (!done.ok) throw new Error(done.error);
        undo.push({
          label,
          undo: async () => {
            await undoChange(done.change);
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
  const others = views.filter((v) => v.id !== current?.id);
  const items: MenuItem[] = [
    ...(others.length ? [{ label: "Add to view…", onSelect: (opener: HTMLButtonElement) => setPicking(opener) }] : []),
    ...(current ? [{
      label: "Remove from this view",
      onSelect: () => void write(current, titleId, "remove", `Removed ${name} from ${current.name}`, `Couldn't remove ${name} from ${current.name}.`),
    }] : []),
  ];
  if (!items.length) return null;
  return (
    <span className="row-more">
      <Menu label={`More for ${name}`} className="row-more-btn" items={items}>⋯</Menu>
      {picking && (
        <Suspense fallback={null}>
          <PickViewSheet title={name} views={others} opener={picking} onClose={() => setPicking(null)}
            onPick={(view) => void write(view, titleId, "add", `Added ${name} to ${view.name}`, `Couldn't add ${name} to ${view.name}.`)} />
        </Suspense>
      )}
    </span>
  );
}

/** *Put back* on a title under *Removed from this view* (frame B17): it is a member again. */
export function PutBack({ titleId, name }: { titleId: string; name: string }) {
  const { current } = useContext(ViewsContext);
  const write = useTitleWrite();
  if (!current) return null;
  return (
    <button type="button" className="btn sec put-back" aria-label={`Put back, ${name}`}
      onClick={() => void write(current, titleId, "putBack", `Put ${name} back in ${current.name}`, `Couldn't put ${name} back.`)}>
      Put back
    </button>
  );
}
