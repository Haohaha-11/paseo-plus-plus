import { NextResponse } from "next/server";
import { feishuProjects } from "@/lib/feishuProjects";

export const dynamic = "force-dynamic";

/** GET /api/projects/feishu — 《我的Projects》 mirrored from Feishu (?refresh=1 to re-read now). */
export async function GET(request: Request) {
  return NextResponse.json(await feishuProjects(new URL(request.url).searchParams.has("refresh")));
}
