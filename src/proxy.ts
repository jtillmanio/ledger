import { NextResponse, type NextRequest } from "next/server";
import { MEDIUM_COOKIE, MEDIUM_MAX_AGE, mediumOf } from "@/lib/last-medium";

// The passcode gate (Next 16 renamed middleware to proxy; it runs on Node).
// Presence check only: the signature is verified in lib/auth, where every
// page and route handler reads the session.
export function proxy(req: NextRequest) {
  if (req.cookies.has("rt_session")) {
    const res = NextResponse.next();
    // The last-touched medium (R1-13). Written here because a server
    // component can't set a cookie; `/` reads it (src/app/route.ts).
    const medium = mediumOf(req.nextUrl.pathname);
    if (medium) {
      res.cookies.set(MEDIUM_COOKIE, medium, {
        httpOnly: true, sameSite: "lax", path: "/", maxAge: MEDIUM_MAX_AGE,
      });
    }
    return res;
  }
  // A write gets the answer lib/auth gives a route handler. fetch() follows a redirect to the sign-in page,
  // whose 200 reads as saved. A GET still redirects: Settings' export is a link.
  if (req.nextUrl.pathname.startsWith("/api/") && req.method !== "GET" && req.method !== "HEAD") {
    return NextResponse.json({ error: "not signed in" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.searchParams.set("next", req.nextUrl.pathname);
  return NextResponse.redirect(url);
}

// api/health is Release's smoke test and returns no data (app/api/health).
// favicon.ico and robots.txt are static files in public/ (task 0.14): every
// browser and crawler asks for them, so they never redirect to /login.
//
// A <Link> prefetch is not a visit, and Next hides its headers from proxy(), so
// the matcher is the only place to tell them apart. Without this, the nav's
// prefetch of /books from /comics would write ledger_medium=books for someone
// who never went there. The pages still verify the session (lib/auth), so a
// prefetch skips only the presence check, never the signature check.
export const config = {
  matcher: [
    {
      source: "/((?!login|api/login|api/health|_next|favicon.ico|robots.txt).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "next-router-segment-prefetch" },
      ],
    },
  ],
};
