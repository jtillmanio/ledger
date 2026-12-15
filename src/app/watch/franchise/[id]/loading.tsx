import { Bar, LoadingMain } from "@/components/Skeleton";

// Painted the moment a tap lands (task 0.9): a franchise page's loaded geometry in --sunk (task 8.5, TASK-194),
// so nothing jumps when it arrives. The way back and the name; the progress with its meter; the toggle; then
// rows as `FranchiseTree` draws them: cover, title and facts line, the status.
export default function Loading() {
  return (
    <LoadingMain>
      <div className="shelf-page franchise-page" aria-hidden="true">
        <div className="shelf-head">
          <p className="shelf-back"><Bar w="5.5rem" className="sk-line" /></p>
          <Bar w="11rem" className="sk-h1" />
        </div>
        <div className="shelf-side">
          <Bar w="12rem" className="sk-line" />
          <span className="meter"><i style={{ width: 0 }} /></span>
        </div>
        <div className="shelf-main">
          <div className="fr-controls"><Bar w="12rem" className="sk-shelfopts" /></div>
          <div className="group fr-group">
            <ol className="fr-list">
              {Array.from({ length: 5 }, (_, i) => (
                <li key={i} className="row fr-row">
                  <span className="cv rcv" />
                  <div className="rb row-text">
                    <span className="rh"><span className="rt"><Bar w={`${8 + (i % 3) * 2}rem`} className="sk-rt" /></span></span>
                    <span className="rs"><Bar w="6rem" className="sk-rs" /></span>
                  </div>
                  <Bar w="4.5rem" className="sk-rs" />
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </LoadingMain>
  );
}
