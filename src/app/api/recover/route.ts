import { NextRequest } from "next/server";
import { isSourceId, sources } from "@/lib/sources";
import { recoverMany } from "@/lib/recovery";
import { createRun, recountRun, saveRecoveryResult } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: NextRequest) {
  let sourceIds: string[];
  let token: string | undefined;
  let requestedRunId: string | undefined;
  try {
    const body = await request.json() as { sourceIds?: unknown; token?: unknown; runId?: unknown };
    if (!Array.isArray(body.sourceIds)) throw new Error("sourceIds must be an array");
    sourceIds = [...new Set(body.sourceIds.filter((id): id is string => typeof id === "string" && isSourceId(id)))];
    if (!sourceIds.length || sourceIds.length > sources.length) throw new Error(`Select between 1 and ${sources.length} valid sources`);
    if (body.token !== undefined && typeof body.token !== "string") throw new Error("token must be a string");
    token = typeof body.token === "string" && body.token.trim() ? body.token.trim() : undefined;
    if (token && token.length > 500) throw new Error("Token is unexpectedly long");
    if (body.runId !== undefined && typeof body.runId !== "string") throw new Error("runId must be a string");
    requestedRunId = typeof body.runId === "string" && body.runId ? body.runId : undefined;
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Invalid request" }, { status: 400 });
  }

  token = token ?? process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  const runId = requestedRunId ?? await createRun(sourceIds.length);
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      send({ type: "run", runId, total: sourceIds.length });
      try {
        const results = await recoverMany(sourceIds, token, async (result) => {
          await saveRecoveryResult(runId, result);
          await recountRun(runId, false);
          send({
            type: "source",
            runId,
            result: {
              ...result,
              artifacts: result.artifacts.map(({ payload: _payload, ...artifact }) => artifact),
            },
          });
        });
        await recountRun(runId, true);
        send({
          type: "done",
          runId,
          summary: {
            recovered: results.filter((result) => result.status === "recovered").length,
            partial: results.filter((result) => result.status === "partial").length,
            blocked: results.filter((result) => result.status === "blocked").length,
            bytes: results.flatMap((result) => result.artifacts).reduce((sum, artifact) => sum + artifact.byteSize, 0),
          },
        });
      } catch (error) {
        await recountRun(runId, true);
        send({ type: "error", runId, error: error instanceof Error ? error.message : String(error) });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
