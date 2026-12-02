import fs from "node:fs/promises";
import { mediaFile } from "@/lib/knowledge";

export const dynamic = "force-dynamic";

/** A picture from a knowledge-base page. Open without a session, but only with the signature we issued. */
export async function GET(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const sig = new URL(request.url).searchParams.get("s") ?? "";
  const media = await mediaFile(token, sig).catch(() => null);
  if (!media) return new Response("not found", { status: 404 });
  return new Response(new Uint8Array(await fs.readFile(media.file)), {
    headers: { "Content-Type": media.type, "Cache-Control": "private, max-age=86400" },
  });
}
