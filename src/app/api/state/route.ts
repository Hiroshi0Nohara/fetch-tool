import { NextRequest } from "next/server";
import { getWorkspaceState } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const runId = request.nextUrl.searchParams.get("run") ?? undefined;
  const state = await getWorkspaceState(runId);
  return Response.json(state, { headers: { "Cache-Control": "no-store" } });
}
