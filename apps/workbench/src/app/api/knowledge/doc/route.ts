import { NextResponse } from "next/server";
import { kbDoc } from "@/lib/knowledge";

export const dynamic = "force-dynamic";

/** GET /api/knowledge/doc?token=<node token> — one page rendered to HTML. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  try {
    return NextResponse.json({ ok: true, ...(await kbDoc(params.get("token") ?? "", params.has("refresh"))) });
  } catch (err) {
    return NextResponse.json({ ok: false, message: err instanceof Error ? err.message : String(err) }, { status: 502 });
  }
}
