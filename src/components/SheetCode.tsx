"use client";

import { useEffect, useRef, useState, type ComponentType, type RefObject } from "react";

/**
 * Code that is fetched when a control is pressed, and can be asked for again (6.107). `lazy` and `next/dynamic`
 * remember a failed fetch until the page is reloaded and throw it at the page, so with no connection one press took
 * the whole page away. Use this in their place for every sheet (test/lazy-imports.test.ts holds it):
 *
 *     const FollowSheet = sheetCode(() => import("@/components/FollowSheet"));
 *     {open && <FollowSheet … onFail={() => { setOpen(null); setFailed(open); }} />}
 *     {failed && <LoadFailed what="Follow" to={failed} onRetry={() => show(failed)} />}
 *
 * `onFail` closes what the press opened and draws `LoadFailed` beside the control; drawing the sheet again fetches
 * again. Inside a `Sheet`, close through `useSheetClose()`, or Back has a dead press. `Loading` is drawn until the
 * code is here; the next time it is drawn at once.
 */
export function sheetCode<P extends object>(fetchCode: () => Promise<{ default: ComponentType<P> }>, Loading?: ComponentType) {
  let here: ComponentType<P> | null = null;
  let coming: Promise<ComponentType<P>> | null = null;

  /** One fetch at a time. Only a failed one is forgotten: the bundler asks the network again for it. */
  const load = () => coming ??= fetchCode().then((m) => (here = m.default), (e) => { coming = null; throw e; });

  function Code({ onFail, ...props }: P & { onFail: () => void }) {
    const [Body, setBody] = useState(() => here);
    const fail = useRef(onFail);
    useEffect(() => { fail.current = onFail; });
    useEffect(() => {
      if (Body) return;
      let live = true;
      load().then((code) => { if (live) setBody(() => code); }, () => { if (live) fail.current(); });
      return () => { live = false; };
    }, [Body]);
    return Body ? <Body {...props as unknown as P} /> : Loading ? <Loading /> : null;
  }
  /** Fetches ahead of the press. A failure is the press's to say. */
  Code.preload = () => void load().catch(() => {});
  return Code;
}

/** Once, as the line is drawn: it may be under a bar, or past the end of a sheet that has lost its place. */
const intoView = (el: HTMLElement | null) => el?.scrollIntoView?.({ block: "nearest" });

/**
 * The line beside a control whose sheet couldn't load: neutral, a grey ×, never red. It brings itself into view.
 * *Retry* puts focus on the control (`to`, or a ref to it, read at the click) before the line goes, then opens again.
 */
export function LoadFailed({ what, to, onRetry }: {
  what: string; to: HTMLElement | RefObject<HTMLElement | null>; onRetry: () => void;
}) {
  const retry = () => {
    ("current" in to ? to.current : to)?.focus();
    onRetry();
  };
  return (
    <span ref={intoView} className="load-failed" role="status">
      <span><span aria-hidden="true">×</span> Couldn&apos;t load {what}.</span>
      <button type="button" className="btn sec sm" onClick={retry}>Retry</button>
    </span>
  );
}
