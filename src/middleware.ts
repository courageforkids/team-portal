import { NextResponse, type NextRequest } from "next/server";

/** Matches SESSION_DAYS in src/server/auth.ts (middleware can't import server-only code). */
const KEEP_SIGNED_IN_DAYS = 365;

const PUBLIC = ["/api/v1", "/login", "/forgot-password", "/reset-password", "/invite", "/api/cron", "/api/calendar", "/api/health", "/launch", "/12days"];

/** Fast redirect for signed-out visitors. Real authorization happens on the server for every request. */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(p + "/"))) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.next();
  const token = req.cookies.get("cfk_session")?.value;
  if (!token) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + req.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  const res = NextResponse.next();
  // Keep the browser's copy of the sign-in alive too. The server renews the session itself, but the cookie
  // kept its original expiry, which signed people out a month after their first sign-in.
  const page = req.headers.get("sec-fetch-dest") === "document" || (req.headers.get("accept") ?? "").includes("text/html");
  if (req.method === "GET" && page) {
    res.cookies.set("cfk_session", token, {
      httpOnly: true, sameSite: "lax", path: "/", maxAge: KEEP_SIGNED_IN_DAYS * 86400,
      secure: process.env.NODE_ENV === "production" && !process.env.INSECURE_COOKIES,
    });
  }
  return res;
}
export const config = { matcher: ["/((?!_next/static|_next/image|icon.png|apple-icon.png|logo.png|robots.txt|manifest.webmanifest|sw.js).*)"] };
