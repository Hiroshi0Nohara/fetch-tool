import { NextRequest } from "next/server";
import { isSourceId } from "@/lib/sources";
import { saveNote } from "@/lib/workspace";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { sourceId?: unknown; note?: unknown };
    if (typeof body.sourceId !== "string" || !isSourceId(body.sourceId)) throw new Error("Unknown source");
    if (typeof body.note !== "string" || body.note.length > 20_000) throw new Error("Note must be at most 20,000 characters");
    await saveNote(body.sourceId, body.note);
    return Response.json({ ok: true, sourceId: body.sourceId, note: body.note });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not save note" }, { status: 400 });
  }
}
