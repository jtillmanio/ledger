// TMDB's attribution, a condition of its free tier (task 8.1, F-51): at the foot of every /watch
// page, as frames B20 and B24–B27 draw it (design/MR-B2-Watch-screens-1.dc.html, -2). Real text,
// grey with text-safe contrast (--muted). 8.9 adds JustWatch's sentence beside it (TASK-205).
export const TMDB_CREDIT = "This product uses the TMDB API but is not endorsed or certified by TMDB.";

export function TmdbCredit() {
  return <p className="tmdb-credit">{TMDB_CREDIT}</p>;
}
