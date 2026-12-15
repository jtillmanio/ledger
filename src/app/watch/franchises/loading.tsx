import { Bar, LoadingMain } from "@/components/Skeleton";

// Painted the moment a tap lands (task 0.9): watch Franchises' loaded geometry in --sunk (task 8.5, TASK-194), so
// nothing jumps when the franchises arrive. The title and its line, then rows as the page draws them: the name and
// its count, the line under it, the meter; the rail's New franchise at 1024px and up.
export default function Loading() {
  return (
    <LoadingMain>
      <div className="shelves-page franchises-page" aria-hidden="true">
        <div className="shelves-head">
          <Bar w="8rem" className="sk-h1" /><Bar w="14rem" className="sk-line" />
        </div>
        <ul className="group shelf-rows shelves-list">
          {Array.from({ length: 3 }, (_, i) => (
            <li key={i} className="row shelf-row fr-index-row">
              <div className="rb">
                {/* Each bar sits in the line the loaded text sits in, so the line, not the bar, sets the height. */}
                <span className="rh"><span className="rt"><Bar w={`${8 + (i % 3) * 2}rem`} className="sk-rt" /></span></span>
                <div className="rs"><Bar w="10rem" className="sk-rs" /></div>
                <span className="meter"><i style={{ width: 0 }} /></span>
              </div>
              <span className="chev" />
            </li>
          ))}
        </ul>
        <div className="shelves-aside"><Bar w="100%" className="sk-shelfbtn" /></div>
      </div>
    </LoadingMain>
  );
}
