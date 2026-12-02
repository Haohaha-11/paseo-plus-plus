import crypto from "node:crypto";
import { NextResponse } from "next/server";

const COOKIE_NAME = "haoceanlab_session";

function hashPasscode(passcode: string) {
  return crypto
    .createHash("sha256")
    .update(`haoceanlab::${passcode}`)
    .digest("hex");
}

export async function POST(request: Request) {
  const expected = process.env.HAOCEANLAB_PASSCODE;
  if (!expected) {
    return NextResponse.json({ ok: true, mode: "open-local" });
  }

  const body = (await request.json().catch(() => ({}))) as { passcode?: string };
  if (!body.passcode || body.passcode !== expected) {
    return NextResponse.json({ ok: false, error: "口令不正确" }, { status: 401 });
  }

  const isHttps =
    request.headers.get("x-forwarded-proto") === "https" ||
    request.url.startsWith("https://");

  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_NAME, hashPasscode(expected), {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE_NAME);
  return res;
}
