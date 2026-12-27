import { createHash } from "node:crypto";
import JSZip from "jszip";
import {
  sourceById,
  TOR_373_COMMIT,
  ZENODO_JOINED_SHA256,
  type SourceEntry,
} from "@/lib/sources";

export type RecoveryStatus = "recovered" | "partial" | "blocked";

export interface RecoveredArtifact {
  sourceId: string;
  path: string;
  originUrl: string;
  contentType: string;
  payload: Buffer;
  byteSize: number;
  sha256: string;
  provenance: "network" | "upload";
  metadata: Record<string, unknown>;
}

export interface SourceRecovery {
  sourceId: string;
  status: RecoveryStatus;
  message: string;
  artifacts: RecoveredArtifact[];
}

const USER_AGENT = "SourceReliquary/1.0 (+primary-source research mirroring)";
const MAX_FILE_BYTES = 64 * 1024 * 1024;

type ExpectedFile = "pdf" | "zip" | "text" | "json" | "any";

function digest(algorithm: string, payload: Buffer): string {
  return createHash(algorithm).update(payload).digest("hex");
}

function safePath(path: string): string {
  return path
    .replace(/\\/g, "/")
    .split("/")
    .filter((part) => part && part !== "." && part !== "..")
    .join("/");
}

function makeArtifact(
  sourceId: string,
  path: string,
  originUrl: string,
  contentType: string,
  payload: Buffer,
  metadata: Record<string, unknown> = {},
): RecoveredArtifact {
  return {
    sourceId,
    path: safePath(path),
    originUrl,
    contentType,
    payload,
    byteSize: payload.byteLength,
    sha256: digest("sha256", payload),
    provenance: "network",
    metadata,
  };
}

async function fetchBuffer(
  url: string,
  expected: ExpectedFile,
  token?: string,
): Promise<{ payload: Buffer; contentType: string; finalUrl: string }> {
  const headers: Record<string, string> = {
    "User-Agent": USER_AGENT,
    Accept:
      expected === "pdf"
        ? "application/pdf,application/octet-stream;q=0.9,*/*;q=0.1"
        : expected === "json"
          ? "application/json"
          : "*/*",
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(url, {
    headers,
    redirect: "follow",
    cache: "no-store",
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) {
    const suffix = response.status === 404 && url.includes("github") && !token
      ? " (a private GitHub repository also returns 404 anonymously)"
      : "";
    throw new Error(`HTTP ${response.status} ${response.statusText}${suffix}`);
  }
  const declaredLength = Number(response.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_FILE_BYTES) {
    throw new Error(`Response exceeds the ${MAX_FILE_BYTES / 1024 / 1024} MB safety limit`);
  }
  const payload = Buffer.from(await response.arrayBuffer());
  if (payload.byteLength > MAX_FILE_BYTES) {
    throw new Error(`Response exceeds the ${MAX_FILE_BYTES / 1024 / 1024} MB safety limit`);
  }
  if (payload.byteLength === 0) throw new Error("Empty response body");

  const prefix = payload.subarray(0, 8).toString("ascii");
  const contentType = response.headers.get("content-type")?.split(";")[0] ?? "application/octet-stream";
  if (expected === "pdf" && !prefix.startsWith("%PDF-")) {
    throw new Error(`Expected PDF magic bytes, received ${contentType}; possible challenge or error page`);
  }
  if (expected === "zip" && !prefix.startsWith("PK")) {
    throw new Error(`Expected ZIP magic bytes, received ${contentType}`);
  }
  if (expected === "json") {
    try {
      JSON.parse(payload.toString("utf8"));
    } catch {
      throw new Error(`Expected JSON, received ${contentType}`);
    }
  }
  return { payload, contentType, finalUrl: response.url || url };
}

class Attempts {
  readonly artifacts: RecoveredArtifact[] = [];
  readonly requiredFailures: string[] = [];
  readonly optionalFailures: string[] = [];
  readonly notes: string[] = [];

  constructor(private readonly sourceId: string) {}

  async fetch(
    label: string,
    path: string,
    url: string,
    expected: ExpectedFile,
    options: { required?: boolean; token?: string; metadata?: Record<string, unknown> } = {},
  ): Promise<RecoveredArtifact | null> {
    try {
      const result = await fetchBuffer(url, expected, options.token);
      const artifact = makeArtifact(
        this.sourceId,
        path,
        url,
        result.contentType,
        result.payload,
        { finalUrl: result.finalUrl, ...options.metadata },
      );
      this.artifacts.push(artifact);
      return artifact;
    } catch (error) {
      const message = `${label}: ${error instanceof Error ? error.message : String(error)}`;
      if (options.required === false) this.optionalFailures.push(message);
      else this.requiredFailures.push(message);
      return null;
    }
  }

  result(source: SourceEntry): SourceRecovery {
    const successCount = this.artifacts.length;
    const status: RecoveryStatus = this.requiredFailures.length === 0 && successCount > 0
      ? "recovered"
      : successCount > 0
        ? "partial"
        : "blocked";
    const details = [...this.notes];
    if (this.requiredFailures.length) details.push(`Required: ${this.requiredFailures.join("; ")}`);
    if (this.optionalFailures.length) details.push(`Optional: ${this.optionalFailures.join("; ")}`);
    if (!details.length) details.push(`${successCount} primary file${successCount === 1 ? "" : "s"} mirrored and SHA-256 hashed.`);
    return {
      sourceId: source.id,
      status,
      message: details.join(" | "),
      artifacts: this.artifacts,
    };
  }
}

function arxivVersion(source: SourceEntry): string {
  return source.id === "arxiv-2612-39255" ? "v2" : "v1";
}

async function recoverArxiv(source: SourceEntry): Promise<SourceRecovery> {
  const attempts = new Attempts(source.id);
  const identifier = source.identifier.replace("arXiv:", "").replace("v2", "");
  const version = arxivVersion(source);
  await attempts.fetch(
    "PDF",
    `${identifier}${version}.pdf`,
    `https://arxiv.org/pdf/${identifier}${version}`,
    "pdf",
    { metadata: { identifier, version, host: "arxiv.org" } },
  );
  await attempts.fetch(
    "abstract",
    "abstract.html",
    `https://arxiv.org/abs/${identifier}${version}`,
    "text",
    { required: false },
  );
  return attempts.result(source);
}

async function recoverEprint(source: SourceEntry): Promise<SourceRecovery> {
  const attempts = new Attempts(source.id);
  const identifier = source.identifier.replace("IACR ePrint ", "");
  await attempts.fetch(
    "PDF",
    `eprint-${identifier.replace("/", "-")}.pdf`,
    `https://eprint.iacr.org/${identifier}.pdf`,
    "pdf",
    { metadata: { identifier, license: "CC-BY", host: "eprint.iacr.org" } },
  );
  await attempts.fetch(
    "record",
    "record.html",
    `https://eprint.iacr.org/${identifier}`,
    "text",
    { required: false },
  );
  return attempts.result(source);
}

async function recoverTor(source: SourceEntry): Promise<SourceRecovery> {
  const attempts = new Attempts(source.id);
  if (source.id === "tor-373") {
    await attempts.fetch(
      "raw proposal",
      "373-ntor-next.md",
      `https://gitlab.torproject.org/api/v4/projects/543/repository/files/proposals%2F373-ntor-next.md/raw?ref=${TOR_373_COMMIT}`,
      "text",
      { metadata: { commit: TOR_373_COMMIT, mergeRequest: 575 } },
    );
    await attempts.fetch(
      "commit metadata",
      "commit.json",
      `https://gitlab.torproject.org/api/v4/projects/543/repository/commits/${TOR_373_COMMIT}`,
      "json",
      { required: false },
    );
  } else {
    await attempts.fetch(
      "raw proposal",
      "361-oasic.md",
      "https://gitlab.torproject.org/api/v4/projects/543/repository/files/proposals%2F361-oasic.md/raw?ref=main",
      "text",
      { metadata: { ref: "main", proposal: 361 } },
    );
    await attempts.fetch(
      "rendered specification",
      "361-oasic.html",
      "https://spec.torproject.org/proposals/361-oasic.html",
      "text",
      { required: false },
    );
  }
  return attempts.result(source);
}

interface ZenodoFile {
  key: string;
  size: number;
  checksum: string;
  links: { self: string };
}

interface ZenodoRecord {
  id: number;
  doi: string;
  files: ZenodoFile[];
  metadata?: { license?: { id?: string }; title?: string };
}

async function recoverZenodo(source: SourceEntry): Promise<SourceRecovery> {
  const attempts = new Attempts(source.id);
  const recordArtifact = await attempts.fetch(
    "record manifest",
    "zenodo-record-25393005.json",
    "https://zenodo.org/api/records/25393005",
    "json",
  );
  if (!recordArtifact) return attempts.result(source);

  let record: ZenodoRecord;
  try {
    record = JSON.parse(recordArtifact.payload.toString("utf8")) as ZenodoRecord;
    if (!Array.isArray(record.files) || record.files.length !== 5) {
      throw new Error(`Expected five files, found ${record.files?.length ?? 0}`);
    }
  } catch (error) {
    attempts.requiredFailures.push(`Manifest schema: ${error instanceof Error ? error.message : String(error)}`);
    return attempts.result(source);
  }

  const files = [...record.files].sort((a, b) => a.key.localeCompare(b.key));
  const parts: Buffer[] = [];
  for (const file of files) {
    const part = await attempts.fetch("data part", file.key, file.links.self, "any", {
      metadata: { expectedMd5: file.checksum.replace(/^md5:/, ""), declaredSize: file.size },
    });
    if (!part) continue;
    const actualMd5 = digest("md5", part.payload);
    const expectedMd5 = file.checksum.replace(/^md5:/, "");
    if (actualMd5 !== expectedMd5 || part.payload.byteLength !== file.size) {
      attempts.requiredFailures.push(`${file.key}: checksum or declared size mismatch`);
      part.metadata.verified = false;
    } else {
      part.metadata.verified = true;
      attempts.notes.push(`${file.key} MD5 verified`);
    }
    parts.push(part.payload);
  }

  if (parts.length === files.length) {
    const joined = Buffer.concat(parts);
    const actualSha256 = digest("sha256", joined);
    const verified = actualSha256 === ZENODO_JOINED_SHA256;
    const joinedArtifact = makeArtifact(
      source.id,
      "entity-graph-retrieval-code-data.zip",
      "https://zenodo.org/api/records/25393005 (five verified parts joined in key order)",
      "application/zip",
      joined,
      { expectedSha256: ZENODO_JOINED_SHA256, actualSha256, verified, partCount: parts.length },
    );
    attempts.artifacts.push(joinedArtifact);
    if (!verified) attempts.requiredFailures.push("Joined archive SHA-256 does not match the record description");
    else attempts.notes.push("Joined archive SHA-256 verified against the author record");

    try {
      const inner = await JSZip.loadAsync(joined, { checkCRC32: true });
      const readmes = Object.values(inner.files).filter((file) => !file.dir && /(^|\/)README(\.txt|\.md)?$/i.test(file.name));
      for (const readme of readmes) {
        const payload = await readme.async("nodebuffer");
        attempts.artifacts.push(makeArtifact(
          source.id,
          `extracted/${readme.name}`,
          `${recordArtifact.originUrl} → ${joinedArtifact.path} → ${readme.name}`,
          "text/plain",
          payload,
          { extractedFrom: joinedArtifact.path, crc32Checked: true },
        ));
      }
      attempts.notes.push(`${readmes.length} bundled README file${readmes.length === 1 ? "" : "s"} extracted with CRC checks`);
    } catch (error) {
      attempts.requiredFailures.push(`Joined ZIP validation: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return attempts.result(source);
}

const ONION_KEY_FILES = [
  "server.js",
  "src/api.js",
  "public/tier10.js",
  "public/lib/rend-spec.js",
  "docs/blueprint-conformance.md",
];

async function recoverOnionDirectory(source: SourceEntry, token?: string): Promise<SourceRecovery> {
  const attempts = new Attempts(source.id);
  const zip = await attempts.fetch(
    "repository zipball",
    "repository.zip",
    "https://api.github.com/repos/Hiroshi0Nohara/personal-files/zipball/main",
    "zip",
    { token, metadata: { repository: "Hiroshi0Nohara/personal-files", ref: "main", excludes: ["node_modules"] } },
  );
  if (!zip) {
    if (!token) attempts.notes.push("Supply a GitHub token with Contents: read access, or upload the directory ZIP/key files. No credential was sent or stored.");
    return attempts.result(source);
  }

  try {
    const outer = await JSZip.loadAsync(zip.payload);
    const filtered = new JSZip();
    const selected = Object.values(outer.files).filter((file) => {
      const normalized = file.name.replace(/\\/g, "/");
      return !file.dir && normalized.includes("/onion-directory/") && !normalized.includes("/node_modules/");
    });
    if (!selected.length) throw new Error("The repository downloaded, but no onion-directory files were present on main");

    const relativePaths = new Map<string, string>();
    for (const file of selected) {
      const normalized = file.name.replace(/\\/g, "/");
      const relative = normalized.split("/onion-directory/")[1];
      if (!relative) continue;
      const payload = await file.async("nodebuffer");
      filtered.file(relative, payload);
      relativePaths.set(relative, relative);
    }
    const filteredPayload = await filtered.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
    const originalZipSha256 = zip.sha256;
    zip.path = "onion-directory.zip";
    zip.payload = filteredPayload;
    zip.byteSize = filteredPayload.byteLength;
    zip.sha256 = digest("sha256", filteredPayload);
    zip.metadata = { ...zip.metadata, filteredFileCount: relativePaths.size, originalZipSha256, transformation: "Rebuilt from the network zipball with only onion-directory paths retained and node_modules excluded" };

    for (const keyFile of ONION_KEY_FILES) {
      if (!relativePaths.has(keyFile)) {
        attempts.optionalFailures.push(`Key file not found in mirrored tree: ${keyFile}`);
        continue;
      }
      const payload = await filtered.file(keyFile)!.async("nodebuffer");
      attempts.artifacts.push(makeArtifact(
        source.id,
        `key-files/${keyFile}`,
        `${zip.originUrl} → onion-directory/${keyFile}`,
        "text/plain",
        payload,
        { extractedFrom: "onion-directory.zip", highLeverage: true },
      ));
    }
    attempts.notes.push(`${relativePaths.size} files mirrored; node_modules excluded`);
  } catch (error) {
    attempts.requiredFailures.push(`Repository ZIP processing: ${error instanceof Error ? error.message : String(error)}`);
  }
  return attempts.result(source);
}

export async function recoverOne(sourceId: string, token?: string): Promise<SourceRecovery> {
  const source = sourceById.get(sourceId);
  if (!source) throw new Error(`Unknown source: ${sourceId}`);
  try {
    if (source.kind === "arxiv") return await recoverArxiv(source);
    if (source.kind === "eprint") return await recoverEprint(source);
    if (source.kind === "tor") return await recoverTor(source);
    if (source.kind === "zenodo") return await recoverZenodo(source);
    return await recoverOnionDirectory(source, token);
  } catch (error) {
    return {
      sourceId,
      status: "blocked",
      message: error instanceof Error ? error.message : String(error),
      artifacts: [],
    };
  }
}

export async function recoverMany(
  sourceIds: string[],
  token: string | undefined,
  onResult: (result: SourceRecovery) => Promise<void>,
): Promise<SourceRecovery[]> {
  const results = new Array<SourceRecovery>(sourceIds.length);
  let cursor = 0;
  const worker = async () => {
    while (cursor < sourceIds.length) {
      const index = cursor++;
      const result = await recoverOne(sourceIds[index], token);
      results[index] = result;
      await onResult(result);
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, sourceIds.length) }, worker));
  return results;
}
