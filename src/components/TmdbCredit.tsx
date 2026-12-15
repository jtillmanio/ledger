// TMDB's attribution, a condition of its free tier (task 8.1, F-51): at the foot of every /watch
// page, as frames B20 and B24–B27 draw it (design/MR-B2-Watch-screens-1.dc.html, -2). Real text,
// grey with text-safe contrast (--muted). Where to watch is JustWatch's data, which TMDB passes on,
// and attribution is its condition too (task 8.9, TASK-205; D-74): its sentence follows TMDB's, as
// frames B1, B20 and B22 draw it.
export const TMDB_CREDIT =
  "This product uses the TMDB API but is not endorsed or certified by TMDB. Where to watch: JustWatch.";

export function TmdbCredit() {
  return <p className="tmdb-credit">{TMDB_CREDIT}</p>;
}
