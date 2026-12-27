import { NextRequest, NextResponse } from "next/server";
import { recoverMany } from "@/lib/recovery";
import { parseBundleScope, scopeSources, sources } from "@/lib/sources";
import { createRun, recountRun, saveRecoveryResult } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * One-click, browser-friendly bundle delivery.
 *
 * The request performs a fresh recovery for the requested bundle scope,
 * persists the evidence run, then
 * redirects to the immutable archive endpoint for that run. The final
 * response has Content-Disposition: attachment, so a normal <a href> is
 * sufficient and the ZIP is downloaded by the visitor's browser.
 */
export async function GET(request: NextRequest) {
  const scope = parseBundleScope(request.nextUrl.searchParams.get("scope"));
  const requested = scopeSources(scope);
  const runId = await createRun(requested.length);
  try {
    const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
    await recoverMany(
      requested.map((source) => source.id),
      token,
      async (result) => {
        await saveRecoveryResult(runId, result);
        await recountRun(runId, false);
      },
    );
    await recountRun(runId, true);
    const archiveUrl = new URL("/api/archive", request.url);
    archiveUrl.searchParams.set("run", runId);
    archiveUrl.searchParams.set("scope", scope);
    archiveUrl.searchParams.set("filename", `source-reliquary-${scope}.zip`);
    return NextResponse.redirect(archiveUrl, 303);
  } catch (error) {
    await recountRun(runId, true);
    return Response.json({
      error: error instanceof Error ? error.message : "The recovery bundle could not be created",
      runId,
      partialArchive: `/api/archive?run=${runId}&scope=${scope}`,
    }, { status: 500 });
  }
}
