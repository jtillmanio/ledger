// Painted the moment a tap lands (task 0.9): Settings' loaded geometry in --sunk, the three
// stepper rows and the card, Parked's row and Plan's two rows, the Appearance row, then the data rows, so nothing jumps when
// the values arrive.
export default function Loading() {
  return (
    <main aria-busy="true">
      <span className="sr-only" role="status">Loading</span>
      <div className="settings-2up">
        <span className="sk sk-h1" style={{ width: "8rem" }} />
        <div className="set-pace">
          <span className="sk sk-line sk-head" style={{ width: "7rem" }} />
          <div className="group" aria-hidden="true">
            {[7, 7.5, 7].map((w, n) => (
              <div key={n} className="frow">
                <span className="sk sk-title" style={{ width: `${w}rem` }} />
                <span className="sk sk-stepper" />
              </div>
            ))}
          </div>
          <div className="group pace-card" aria-hidden="true">
            <div className="frow sk-card">
              <span className="sk sk-title" style={{ width: "100%" }} />
              <span className="sk sk-title" style={{ width: "70%" }} />
            </div>
          </div>
        </div>
        <div>
          {/* Parked (5.15, TASK-110): one row, Review parked items, with its three-way control. */}
          <span className="sk sk-line sk-head" style={{ width: "4rem" }} />
          <div className="group" aria-hidden="true">
            {/* .frow-choice stacks it where the row is narrow, as the loaded row does. */}
            <div className="frow frow-choice">
              <span className="kv"><span className="sk sk-k" style={{ width: "8rem" }} /></span>
              <span className="sk sk-seg" />
            </div>
          </div>
        </div>
        <div>
          {/* Plan (5.34, TASK-211; 5.38, TASK-223): two rows, each its name and a line under it, with its stepper.
              Suggest authors read in the past is the longer name, which wraps to two lines beside the stepper on a phone. */}
          <span className="sk sk-line sk-head" style={{ width: "3rem" }} />
          <div className="group" aria-hidden="true">
            {[[10, 8], [9, 6, 8]].map((lines, n) => (
              <div key={n} className="frow">
                <span className="kv">
                  {lines.map((w, i) => <span key={i} className="sk sk-k" style={{ width: `${w}rem` }} />)}
                </span>
                <span className="sk sk-stepper" />
              </div>
            ))}
          </div>
        </div>
        <div className="set-look set-right" aria-hidden="true">
          {/* Appearance (4.3, 6.25): Show covers with its 44px switch, then Start on with its 44px chip. */}
          <span className="sk sk-line sk-head" style={{ width: "6rem" }} />
          <div className="group" aria-hidden="true">
            <div className="frow">
              <span className="sk sk-title" style={{ width: "6rem" }} />
              <span className="sk sk-stepper" style={{ width: "36px", height: "44px" }} />
            </div>
            <div className="frow">
              <span className="sk sk-title" style={{ width: "5rem" }} />
              <span className="sk sk-stepper" style={{ width: "6.5rem", height: "44px" }} />
            </div>
          </div>
        </div>
        <div className="set-right">
          <span className="sk sk-line sk-head" style={{ width: "4rem" }} />
          <div className="group" aria-hidden="true">
            {/* Volume map has a line and no button; Export everything has its Download. */}
            <div className="frow">
              <span className="sk sk-val" style={{ width: "6rem" }} />
              <span className="sk sk-val" style={{ width: "7rem", marginLeft: "auto" }} />
            </div>
            {/* Calibre (4.4) has two lines and a chevron: the row's height is the two lines'. */}
            <div className="frow">
              <span className="kv">
                <span className="sk sk-k" style={{ width: "5rem" }} />
                <span className="sk sk-k" style={{ width: "8rem" }} />
              </span>
            </div>
            <div className="frow">
              <span className="kv">
                <span className="sk sk-k" style={{ width: "9rem" }} />
                <span className="sk sk-k" style={{ width: "7rem" }} />
              </span>
              <span className="sk sk-btn" style={{ marginLeft: "auto" }} />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
