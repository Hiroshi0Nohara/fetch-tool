import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { artifacts } from "@/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const [artifact] = await db.select().from(artifacts).where(eq(artifacts.id, id)).limit(1);
  if (!artifact?.payload) return Response.json({ error: "Artifact not found" }, { status: 404 });
  const inline = request.nextUrl.searchParams.get("inline") === "1";
  const filename = artifact.path.split("/").pop()?.replace(/[^a-zA-Z0-9._-]/g, "-") ?? "artifact.bin";
  return new Response(new Uint8Array(artifact.payload), {
    headers: {
      "Content-Type": artifact.contentType,
      "Content-Length": String(artifact.byteSize),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`,
      "X-Artifact-SHA256": artifact.sha256,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
