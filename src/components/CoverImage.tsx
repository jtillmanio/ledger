"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { coverSrc, coversServerSnapshot, coversSnapshot, subscribeCovers } from "@/lib/covers";

/**
 * The one component that may draw a cover's `<img>` (task 4.3, F-33). The server HTML is always the
 * placeholder box (`placeholder` classes, `children` inside it, no `<img>`): the server can't see
 * `prefers-reduced-data`. After hydration, when *Show covers* is on and the device isn't asking for reduced
 * data, the image is drawn inside that same box, transparent, and the box stays the placeholder until the
 * image has loaded; then the box takes the `box` classes and the image shows (a fade on `--dur-2`, none under
 * reduced motion; task 4.3b). With covers off, or data reduced, no image is ever requested (not hidden:
 * absent). An image that fails to load leaves the placeholder. One box throughout, so nothing moves.
 *
 * The image asked for is the small one, twice `width` (`coverSrc`, D-192), and no referrer goes with it.
 */
export default function CoverImage({ url, width, height, box, placeholder, children }: {
  url: string;
  /** The box's CSS width in px; `height` the same. The browser reserves them, and the image asked is 2 × width. */
  width: number;
  height: number;
  /** The classes of the box once the image has loaded (`cv rcv`). */
  box: string;
  /** The classes of the box until then, and of the placeholder (`cv rcv none`). */
  placeholder: string;
  /** What the placeholder holds (a row's issue number or initials). */
  children?: ReactNode;
}) {
  const allowed = useSyncExternalStore(subscribeCovers, coversSnapshot, coversServerSnapshot);
  const [broken, setBroken] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  if (!allowed || broken === url) return <span className={placeholder} aria-hidden="true">{children}</span>;
  return (
    <span className={loaded === url ? box : placeholder} aria-hidden="true">
      {children}
      {/* eslint-disable-next-line @next/next/no-img-element -- a small copy from wsrv.nl or Fandom (D-192) */}
      <img src={coverSrc(url, width)} alt="" width={width} height={height} loading="lazy" decoding="async"
        referrerPolicy="no-referrer"
        // An image the browser already had can finish before React listens for `load`.
        ref={(img) => { if (img?.complete && img.naturalWidth > 0) setLoaded(url); }}
        onLoad={() => setLoaded(url)} onError={() => setBroken(url)} />
    </span>
  );
}
