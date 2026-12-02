import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const COOKIE_NAME = "haoceanlab_session";

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function middleware(request: NextRequest) {
  const passcode = process.env.HAOCEANLAB_PASSCODE;
  // Local-first ergonomics: if no passcode is set, allow direct access.
  if (!passcode) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  if (
    pathname.startsWith("/login") ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/health") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/bg/") ||
    pathname.startsWith("/fonts/") ||
    // Knowledge-base pictures: the route itself checks an HMAC signature.
    pathname.startsWith("/api/knowledge/media/") ||
    // Avatar and cartoon images only (not the /me page): the Paseo plugin loads them without a session.
    /^\/me\/(hao|avatar)-[a-z]+\.png$/.test(pathname) ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  const expected = await sha256Hex(`haoceanlab::${passcode}`);
  const actual = request.cookies.get(COOKIE_NAME)?.value;
  if (actual === expected) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
