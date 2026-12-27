import { createHash } from "node:crypto";
import JSZip from "jszip";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { recoveryItems, recoveryRuns, sourceNotes } from "@/db/schema";
import { sourceById, sources } from "@/lib/sources";
import { getRunPayloads, latestRunId } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function cleanPath(path: string): string {
  return path.replace(/\\/g, "/").split("/").filter((part) => part && part !== "." && part !== "..").join("/");
}

export async function GET(request: NextRequest) {
  const runId = request.nextUrl.searchParams.get("run") ?? await latestRunId();
  if (!runId) return Response.json({ error: "No recovery run exists yet. Start recovery before exporting." }, { status: 409 });
  const [run] = await db.select().from(recoveryRuns).where(eq(recoveryRuns.id, runId)).limit(1);
  if (!run) return Response.json({ error: "Recovery run not found" }, { status: 404 });
  const [items, payloads, notes] = await Promise.all([
    db.select().from(recoveryItems).where(eq(recoveryItems.runId, runId)),
    getRunPayloads(runId),
    db.select().from(sourceNotes),
  ]);
  const itemBySource = new Map(items.map((item) => [item.sourceId, item]));
  const files = payloads.filter((file) => file.payload !== null);
  const zip = new JSZip();
  const checksums: string[] = [];
  let recoveredBytes = 0;

  for (const file of files) {
    const payload = Buffer.from(file.payload!);
    const path = cleanPath(`sources/${file.sourceId}/${file.path}`);
    const compressed = /\.(pdf|zip|gz|xz|png|jpe?g|webp|mp4)$/i.test(path);
    zip.file(path, payload, {
      compression: compressed ? "STORE" : "DEFLATE",
      date: file.createdAt,
    });
    checksums.push(`${file.sha256}  ${path}`);
    recoveredBytes += file.byteSize;
  }

  const manifest = {
    format: "source-reliquary/v1",
    generatedAt: new Date().toISOString(),
    run: {
      id: run.id,
      status: run.status,
      startedAt: run.createdAt.toISOString(),
      completedAt: run.completedAt?.toISOString() ?? null,
      requested: run.total,
      recovered: items.filter((item) => item.status === "recovered").length,
      partial: items.filter((item) => item.status === "partial").length,
      blocked: items.filter((item) => item.status === "blocked").length,
    },
    totals: { catalogSources: sources.length, files: files.length, recoveredBytes },
    integrity: "Every file hash is SHA-256 over the exact bytes stored in this ZIP. ZIP container hashes are supplied separately because an archive cannot contain its own final hash.",
    sources: sources.map((source) => {
      const item = itemBySource.get(source.id);
      return {
        ...source,
        outcome: item?.status ?? "unattempted",
        diagnostic: item?.message ?? "Not included in this recovery run.",
        artifacts: files.filter((file) => file.sourceId === source.id).map((file) => ({
          path: cleanPath(`sources/${file.sourceId}/${file.path}`),
          originUrl: file.originUrl,
          contentType: file.contentType,
          bytes: file.byteSize,
          sha256: file.sha256,
          provenance: file.provenance,
          metadata: file.metadata,
          mirroredAt: file.createdAt.toISOString(),
        })),
      };
    }),
  };
  zip.file("provenance/manifest.json", JSON.stringify(manifest, null, 2));
  zip.file("provenance/SHA256SUMS.txt", `${checksums.sort().join("\n")}\n`);

  const unresolved = sources.filter((source) => itemBySource.get(source.id)?.status !== "recovered");
  const unresolvedText = unresolved.length
    ? unresolved.map((source) => {
      const item = itemBySource.get(source.id);
      return `## ${source.identifier}\n\n${source.title}\n\n- Outcome: ${item?.status ?? "unattempted"}\n- Primary URL: ${source.primaryUrl}\n- Diagnostic: ${item?.message ?? "Not included in this recovery run."}\n- Required action: ${source.access === "authenticated" ? "Provide a GitHub token with repository Contents:read access or upload the private directory ZIP/key files." : "Retry the primary endpoint; inspect partial artifacts and diagnostics before relying on the source."}\n`;
    }).join("\n")
    : "All 15 catalog sources have a recovered outcome in this run. Individual file hashes and upstream checksum verification remain available in manifest.json.\n";
  zip.file("provenance/UNRECOVERED.md", `# Unrecovered, partial, or unattempted sources\n\nThis file is generated from actual run outcomes. No substitute or reconstructed paper is presented as a primary source.\n\n${unresolvedText}`);

  const noteLines = notes.filter((note) => note.note.trim()).map((note) => {
    const source = sourceById.get(note.sourceId);
    return `## ${source?.identifier ?? note.sourceId}\n\n${note.note}\n\n_Last updated ${note.updatedAt.toISOString()}_\n`;
  });
  zip.file("provenance/ENGINEERING-NOTES.md", noteLines.length ? `# Engineering notes\n\n${noteLines.join("\n")}` : "# Engineering notes\n\nNo analyst notes were saved for this run.\n");

  const readme = `# SOURCE RELIQUARY\n\nPrimary-source recovery bundle\n\nRun: ${run.id}\nStarted: ${run.createdAt.toISOString()}\nFiles: ${files.length}\nRecovered bytes: ${recoveredBytes}\nCatalog sources with recovered outcome: ${items.filter((item) => item.status === "recovered").length}/${sources.length}\n\n## Contents\n\n- sources/: primary payloads fetched from recorded origins or explicitly uploaded, grouped by catalog ID. Derived joined, filtered, or extracted files identify their transformation in manifest metadata.\n- provenance/manifest.json: catalog metadata, final URLs, outcomes, diagnostics, per-file sizes, hashes, and verification results.\n- provenance/SHA256SUMS.txt: hashes for every primary payload in this archive.\n- provenance/UNRECOVERED.md: unresolved sources and concrete next actions. Its presence does not imply failure; read the generated count.\n- provenance/ENGINEERING-NOTES.md: analyst annotations saved in the workspace.\n\n## Verification\n\nRun 'sha256sum -c provenance/SHA256SUMS.txt' from the archive root. Zenodo part MD5 values and the joined archive SHA-256 were checked during recovery; outcomes are embedded in the manifest. PDF and ZIP magic bytes were validated before acceptance.\n\n## Provenance boundary\n\n'network' means bytes fetched from the recorded origin by this application. 'upload' means bytes supplied by the user through private intake. Search snippets, abstracts written for the catalog, and AI summaries are never substituted for a missing primary file. Private credentials are neither written to the database nor included here.\n`;
  zip.file("README.md", readme);

  const archive = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
    streamFiles: true,
  });
  const archiveSha256 = createHash("sha256").update(archive).digest("hex");
  const requestedFilename = request.nextUrl.searchParams.get("filename");
  const downloadFilename = requestedFilename && /^[a-zA-Z0-9._-]+\.zip$/.test(requestedFilename)
    ? requestedFilename
    : `source-reliquary-${run.id.slice(0, 8)}.zip`;
  return new Response(new Uint8Array(archive), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Length": String(archive.byteLength),
      "Content-Disposition": `attachment; filename="${downloadFilename}"`,
      "X-Archive-SHA256": archiveSha256,
      "Cache-Control": "no-store",
    },
  });
}
