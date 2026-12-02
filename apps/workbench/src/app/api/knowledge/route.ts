import { NextResponse } from "next/server";
import { kbTree } from "@/lib/knowledge";

export const dynamic = "force-dynamic";

/** GET /api/knowledge — the Feishu knowledge base's page tree (cached 10 min; ?refresh=1 to reload). */
export async function GET(request: Request) {
  try {
    const refresh = new URL(request.url).searchParams.has("refresh");
    return NextResponse.json({ ok: true, ...(await kbTree(refresh)) });
  } catch (err) {
    return NextResponse.json({ ok: false, message: err instanceof Error ? err.message : String(err) }, { status: 502 });
  }
}
