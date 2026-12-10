import { SheetHeading } from "@/components/RouteSheet";
import { Bar } from "@/components/Skeleton";

/**
 * A film's or show's detail while it loads (task 8.4, TASK-191; UX floor, STYLE_GUIDE § 9): the hero's poster
 * box and lines, then About, Details, *Your record* and *Watch history* at their loaded places, in `--sunk`. Its
 * heading says *Loading* to a screen reader, and in a sheet takes focus until the title's arrives. Apart from
 * `TitleDetail`, which reads TMDB's image base from a server-only module, so the loading files stay light.
 */
export default function TitleDetailSkeleton({ as }: { as: "sheet" | "page" }) {
  const H = as === "sheet" ? "h3" : "h2";
  const rows = (n: number) => Array.from({ length: n }, (_, i) => (
    <div key={i} className="frow"><Bar w="4.5rem" className="sk-sub" /><Bar w={`${40 + ((i * 17) % 30)}%`} className="sk-sub" /></div>
  ));
  return (
    <div className="detail title-detail" data-detail={as} aria-busy="true">
      <div className="detail-hero">
        <span className="detail-cover cv sk" aria-hidden="true" />
        <div className="detail-meta">
          <SheetHeading className="detail-title"><span className="sr-only">Loading</span><Bar w="70%" className="sk-title" /></SheetHeading>
          <Bar w="45%" className="sk-sub" />
          <Bar w="55%" className="sk-sub" />
        </div>
      </div>
      <H className="s">About</H>
      <div className="group detail-about" aria-hidden="true">
        <div className="detail-summary">{["100%", "96%", "60%"].map((w) => <Bar key={w} w={w} className="sk-text" />)}</div>
      </div>
      <H className="s">Details</H>
      <div className="group" aria-hidden="true">{rows(4)}</div>
      <H className="s">Your record</H>
      <div className="group" aria-hidden="true">{rows(1)}</div>
      <H className="s">Watch history</H>
      <div className="group" aria-hidden="true">{rows(1)}</div>
    </div>
  );
}
