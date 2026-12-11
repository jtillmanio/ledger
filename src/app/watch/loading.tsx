import { Bar, LoadingMain, ShelfSkeleton } from "@/components/Skeleton";

// Painted the moment a tap lands (task 0.9). The watch dashboard's own geometry (task 8.7, TASK-196): the title
// and lede, Now's hero (the 16:9 still and its lines, in the loaded hero's boxes: `watch-hero`, `watch-band`,
// `watch-still`), the Up next shelf, and the side column's *2026 so far*. The list has its own boundary,
// /watch/list/loading.tsx; the TMDB search of the first run paints in this one's place.
export default function Loading() {
  return (
    <LoadingMain>
      <Bar w="6rem" className="sk-h1" />
      <Bar w="55%" className="sk-line" />
      <div className="dash-cols">
        <div className="dash-main">
          <section className="now-hero watch-hero sk-now" aria-hidden="true">
            <div className="watch-band">
              <span className="watch-still"><span className="sk sk-fill" /></span>
              <div className="watch-body">
                <Bar w="5rem" className="sk-now-kick" />
                <Bar w="70%" className="sk-now-name" />
                <Bar w="55%" className="sk-now-by" />
                <Bar w="65%" className="sk-now-by" />
              </div>
            </div>
          </section>
          <ShelfSkeleton cards={4} />
        </div>
        <aside className="dash-side" aria-hidden="true">
          <div className="year-so-far watch-year">
            <Bar w="7rem" className="sk-head" />
            <Bar w="80%" className="sk-line" />
          </div>
        </aside>
      </div>
    </LoadingMain>
  );
}
