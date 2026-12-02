import { NextResponse } from "next/server";
import {
  isValidCollection,
  readCollection,
  writeCollection,
} from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ collection: string }> }
) {
  const { collection } = await context.params;
  if (!isValidCollection(collection)) {
    return NextResponse.json(
      { error: `Unknown collection: ${collection}` },
      { status: 400 }
    );
  }

  try {
    const data = await readCollection(collection);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: `Failed to read ${collection}`, detail: String(err) },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ collection: string }> }
) {
  const { collection } = await context.params;
  if (!isValidCollection(collection)) {
    return NextResponse.json(
      { error: `Unknown collection: ${collection}` },
      { status: 400 }
    );
  }

  try {
    const body = await request.json();
    const saved = await writeCollection(collection, body);
    return NextResponse.json({ ok: true, data: saved });
  } catch (err) {
    return NextResponse.json(
      { error: `Failed to save ${collection}`, detail: String(err) },
      { status: 500 }
    );
  }
}
