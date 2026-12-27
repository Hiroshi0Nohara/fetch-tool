import { createHash } from "node:crypto";
import JSZip from "jszip";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { recoveryItems, recoveryRuns, sourceNotes } from "@/db/schema";
import { inBundleScope, parseBundleScope, scopeSources, sourceById, sources, tierSummary } from "@/lib/sources";
import { tiers } from "@/lib/tiers";
import { getRunPayloads, latestRunId } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function cleanPath(path: string): string {
  return path.replace(/\\/g, "/").split("/").filter((part) => part && part !== "." && part !== "..").join("/");
}

export async function GET(request: NextRequest) {
  const scope = parseBundleScope(request.nextUrl.searchParams.get("scope"));
  const scoped = scopeSources(scope);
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
  // Scope is enforced at export time, not just at request time: an extended run
  // re-exported as primary cannot smuggle out-of-scope payloads into the ZIP.
  const files = payloads.filter((file) => {
    if (file.payload === null) return false;
    const source = sourceById.get(file.sourceId);
    return source ? inBundleScope(source, scope) : false;
  });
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
    bundle: {
      scope,
      includedSources: scoped.length,
      excludedSources: sources.length - scoped.length,
      rule: "Only sources inside the declared scope appear below. Out-of-scope catalog entries are not attempted in this bundle and are not reported as failures.",
    },
    run: {
      id: run.id,
      status: run.status,
      startedAt: run.createdAt.toISOString(),
      completedAt: run.completedAt?.toISOString() ?? null,
      requested: scoped.length,
      recovered: items.filter((item) => item.status === "recovered").length,
      partial: items.filter((item) => item.status === "partial").length,
      blocked: items.filter((item) => item.status === "blocked").length,
    },
    totals: {
      catalogSources: scoped.length,
      catalogTotal: sources.length,
      files: files.length,
      recoveredBytes,
      tiers: tiers.length,
      byTier: tierSummary(scope),
    },
    tierLadder: tiers.map((tier) => ({
      tier: tier.id,
      slug: tier.slug,
      name: tier.name,
      prerequisite: tier.prerequisite,
      retrievalProfile: tier.retrievalProfile,
    })),
    integrity: "Every file hash is SHA-256 over the exact bytes stored in this ZIP. ZIP container hashes are supplied separately because an archive cannot contain its own final hash.",
    sources: scoped.map((source) => {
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

  const unresolved = scoped.filter((source) => itemBySource.get(source.id)?.status !== "recovered");
  const unresolvedText = unresolved.length
    ? unresolved.map((source) => {
      const item = itemBySource.get(source.id);
      return `## ${source.identifier}\n\n${source.title}\n\n- Outcome: ${item?.status ?? "unattempted"}\n- Primary URL: ${source.primaryUrl}\n- Diagnostic: ${item?.message ?? "Not included in this recovery run."}\n- Required action: ${source.access === "authenticated" ? "Provide a GitHub token with repository Contents:read access or upload the private directory ZIP/key files." : "Retry the primary endpoint; inspect partial artifacts and diagnostics before relying on the source."}\n`;
    }).join("\n")
    : `All ${scoped.length} sources in the ${scope} scope have a recovered outcome in this run. Individual file hashes and upstream checksum verification remain available in manifest.json.\n`;
  zip.file("provenance/UNRECOVERED.md", `# Unrecovered, partial, or unattempted sources\n\nThis file is generated from actual run outcomes. No substitute or reconstructed paper is presented as a primary source.\n\n${unresolvedText}`);

  const tierLines = tiers.map((tier) => {
    const entries = scoped.filter((source) => source.tier === tier.id);
    const lines = entries.map((source) => {
      const item = itemBySource.get(source.id);
      return `- **${source.identifier}** — ${source.title}\n  - outcome: ${item?.status ?? "unattempted"}; files: ${files.filter((file) => file.sourceId === source.id).length}\n  - why this tier: ${source.tierNote}`;
    });
    return `## Tier ${tier.id} — ${tier.name}\n\nPrerequisite: ${tier.prerequisite}  \nRetrieval profile: ${tier.retrievalProfile}\n\n${lines.join("\n") || "- (no catalog entries at this tier)"}\n`;
  });
  zip.file("provenance/TIERS.md", `# Depth ladder\n\nTiers run from 1 (mainstream) to ${tiers.length} (actual-actual-advanced-hidden-niche). A tier is a claim about distance from the well-trodden path, not about quality or reliability; the ledger keeps depth and trust separate. Every entry states why it sits where it does.\n\n${tierLines.join("\n")}`);

  const attributionLines = scoped
    .filter((source) => files.some((file) => file.sourceId === source.id))
    .map((source) => {
      const sourceFiles = files.filter((file) => file.sourceId === source.id);
      const license = sourceFiles
        .map((file) => (file.metadata as Record<string, unknown> | null)?.license)
        .find((value): value is string => typeof value === "string" && value.length > 0);
      const commit = sourceFiles
        .map((file) => (file.metadata as Record<string, unknown> | null)?.commit)
        .find((value): value is string => typeof value === "string" && value.length > 0);
      return `## ${source.title}\n\n- Identifier: ${source.identifier}\n- Publisher / authors: ${source.authors.join(", ")}\n- Origin: ${source.primaryUrl}\n- License: ${license ?? "see the bundled LICENSE file in this source directory"}\n- Pin: ${commit ?? source.version}\n- Files in this archive: ${sourceFiles.length}\n`;
    });
  zip.file("provenance/ATTRIBUTION.md", `# Attribution and licensing\n\nThis archive redistributes bytes published by third parties. Each source keeps its own license; nothing here relicenses it. Where a repository ships a licence file and the size budget allowed it, that file is included beside the sources so the terms travel with the bytes. If you reuse a payload, follow the upstream terms, not this bundle.\n\n${attributionLines.join("\n") || "No third-party payloads were recovered in this run.\n"}`);

  const noteLines = notes.filter((note) => note.note.trim()).map((note) => {
    const source = sourceById.get(note.sourceId);
    return `## ${source?.identifier ?? note.sourceId}\n\n${note.note}\n\n_Last updated ${note.updatedAt.toISOString()}_\n`;
  });
  zip.file("provenance/ENGINEERING-NOTES.md", noteLines.length ? `# Engineering notes\n\n${noteLines.join("\n")}` : "# Engineering notes\n\nNo analyst notes were saved for this run.\n");

  const readme = `# SOURCE RELIQUARY\n\nPrimary-source recovery bundle\n\nScope: ${scope} (${scoped.length} of ${sources.length} catalog sources)\nRun: ${run.id}\nStarted: ${run.createdAt.toISOString()}\nFiles: ${files.length}\nRecovered bytes: ${recoveredBytes}\nSources in scope with recovered outcome: ${scoped.filter((source) => itemBySource.get(source.id)?.status === "recovered").length}/${scoped.length}\n\n## Contents\n\n- sources/: primary payloads fetched from recorded origins or explicitly uploaded, grouped by catalog ID. Derived joined, filtered, or extracted files identify their transformation in manifest metadata.\n- provenance/manifest.json: catalog metadata, final URLs, outcomes, diagnostics, per-file sizes, hashes, and verification results.\n- provenance/SHA256SUMS.txt: hashes for every primary payload in this archive.\n- provenance/UNRECOVERED.md: unresolved sources and concrete next actions. Its presence does not imply failure; read the generated count.\n- provenance/TIERS.md: the ten-tier depth ladder and the stated reason each catalog entry sits where it does.
- provenance/ATTRIBUTION.md: publisher, origin, licence and pin for every redistributed source.
- provenance/ENGINEERING-NOTES.md: analyst annotations saved in the workspace.\n\n## Verification\n\nRun 'sha256sum -c provenance/SHA256SUMS.txt' from the archive root. Zenodo part MD5 values and the joined archive SHA-256 were checked during recovery; outcomes are embedded in the manifest. PDF and ZIP magic bytes were validated before acceptance.\n\n## Provenance boundary\n\n'network' means bytes fetched from the recorded origin by this application. 'upload' means bytes supplied by the user through private intake. Search snippets, abstracts written for the catalog, and AI summaries are never substituted for a missing primary file. Private credentials are neither written to the database nor included here.\n`;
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
