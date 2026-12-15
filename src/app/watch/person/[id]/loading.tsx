import { Bar, LoadingMain } from "@/components/Skeleton";

// Painted the moment a tap on a name lands (task 0.9): a person page's loaded geometry in --sunk (task 8.10,
// TASK-206; frame B31), so nothing jumps when it arrives. The way back, the name, the lede and the figure; one role's
// head and its rows as the page draws them: the cover, the title and its line, the status badge.
export default function Loading() {
  return (
    <LoadingMain>
      <div className="book-page person-page" aria-hidden="true">
        <p className="shelf-back"><Bar w="5rem" className="sk-line" /></p>
        <Bar w="12rem" className="sk-h1" />
        <Bar w="16rem" className="sk-line" />
        <Bar w="6rem" className="sk-line" />
        <div className="person-role-head"><Bar w="5rem" className="sk-line" /></div>
        <ul className="group person-titles">
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i} className="row person-row">
              <span className="cv" />
              <div className="rb">
                <span className="rt"><Bar w={`${8 + (i % 3)}rem`} className="sk-in" /></span>
                <span className="row-sub"><Bar w="5rem" className="sk-in" /></span>
              </div>
              <Bar w="4.5rem" className="sk-in" />
            </li>
          ))}
        </ul>
      </div>
    </LoadingMain>
  );
}
