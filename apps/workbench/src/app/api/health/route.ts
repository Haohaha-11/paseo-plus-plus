import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    service: "Haoceanlab",
    status: "ok",
    authProtected: Boolean(process.env.HAOCEANLAB_PASSCODE),
    githubTokenConfigured: Boolean(process.env.GITHUB_TOKEN),
    feishuConfigured: Boolean(
      process.env.FEISHU_APP_ID && process.env.FEISHU_APP_SECRET
    ),
    timestamp: new Date().toISOString(),
  });
}
