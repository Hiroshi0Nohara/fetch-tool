import { createHash } from "node:crypto";
import JSZip from "jszip";
import { NextRequest } from "next/server";
import type { RecoveredArtifact } from "@/lib/recovery";
import { getWorkspaceState, saveUploadedArtifacts } from "@/lib/workspace";

export const runtime = "nodejs";
export const maxDuration = 300;

const KEY_FILES = ["server.js", "src/api.js", "public/tier10.js", "public/lib/rend-spec.js", "docs/blueprint-conformance.md"];
const KEY_FILE_BY_BASENAME: Record<string, string> = {
  "server.js": "server.js",
  "api.js": "src/api.js",
  "tier10.js": "public/tier10.js",
  "rend-spec.js": "public/lib/rend-spec.js",
  "blueprint-conformance.md": "docs/blueprint-conformance.md",
};
const MAX_BYTES = 100 * 1024 * 1024;

function uploaded(path: string, originUrl: string, contentType: string, payload: Buffer, metadata: Record<string, unknown>): RecoveredArtifact {
  return {
    sourceId: "onion-directory",
    path,
    originUrl,
    contentType: contentType || "application/octet-stream",
    payload,
    byteSize: payload.byteLength,
    sha256: createHash("sha256").update(payload).digest("hex"),
    provenance: "upload",
    metadata,
  };
}

export async function POST(request: NextRequest) {
  try {
    const form = await request.formData();
    const files = form.getAll("files").filter((value): value is File => value instanceof File);
    if (!files.length) throw new Error("Choose a repository ZIP or at least one key file");
    if (files.length > 25) throw new Error("At most 25 files can be uploaded at once");
    const total = files.reduce((sum, file) => sum + file.size, 0);
    if (total > MAX_BYTES) throw new Error("Upload exceeds the 100 MB limit");

    const output: RecoveredArtifact[] = [];
    const foundKeys = new Set<string>();
    for (const file of files) {
      const original = Buffer.from(await file.arrayBuffer());
      const originalSha256 = createHash("sha256").update(original).digest("hex");
      if (/\.zip$/i.test(file.name)) {
        if (!original.subarray(0, 2).toString("ascii").startsWith("PK")) throw new Error(`${file.name} is not a valid ZIP`);
        const input = await JSZip.loadAsync(original);
        const clean = new JSZip();
        const entries = Object.values(input.files).filter((entry) => !entry.dir && !entry.name.includes("/node_modules/") && !entry.name.startsWith("node_modules/"));
        if (!entries.length) throw new Error(`${file.name} contains no recoverable source files`);
        for (const entry of entries) {
          const parts = entry.name.replace(/\\/g, "/").split("/").filter((part) => part && part !== ".." && part !== ".");
          const onionIndex = parts.lastIndexOf("onion-directory");
          const relative = (onionIndex >= 0 ? parts.slice(onionIndex + 1) : parts).join("/");
          if (!relative) continue;
          const payload = await entry.async("nodebuffer");
          clean.file(relative, payload);
          const key = KEY_FILES.find((candidate) => candidate === relative || relative.endsWith(`/${candidate}`));
          if (key && !foundKeys.has(key)) {
            foundKeys.add(key);
            output.push(uploaded(`key-files/${key}`, `upload:${file.name} → ${entry.name}`, "text/plain", payload, {
              originalName: file.name,
              originalSha256,
              extractedFrom: entry.name,
            }));
          }
        }
        const payload = await clean.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
        output.unshift(uploaded("onion-directory-upload.zip", `upload:${file.name}`, "application/zip", payload, {
          originalName: file.name,
          originalSha256,
          nodeModulesExcluded: true,
          fileCount: entries.length,
        }));
      } else {
        const normalized = file.name.replace(/\\/g, "/").replace(/^\.?\//, "");
        const webkitPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath?.replace(/\\/g, "/") ?? normalized;
        const key = KEY_FILES.find((candidate) => normalized === candidate || webkitPath.endsWith(`/${candidate}`) || normalized.endsWith(`/${candidate}`)) ?? KEY_FILE_BY_BASENAME[normalized.split("/").pop() ?? normalized];
        if (!key || foundKeys.has(key)) continue;
        foundKeys.add(key);
        output.push(uploaded(`key-files/${key}`, `upload:${file.name}`, file.type || "text/plain", original, { originalName: file.name, originalSha256 }));
      }
    }
    if (!output.length) throw new Error("No onion-directory source or named key files were found in the upload");
    const message = `${output.length} uploaded artifact${output.length === 1 ? "" : "s"} accepted; node_modules excluded. Provenance is user upload, not network retrieval. ${foundKeys.size}/5 high-leverage key files present.`;
    const runId = await saveUploadedArtifacts("onion-directory", output, message);
    const state = await getWorkspaceState(runId);
    return Response.json({ ok: true, runId, message, state });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Upload failed" }, { status: 400 });
  }
}
