import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { artifacts, recoveryItems, recoveryRuns, sourceNotes } from "@/db/schema";
import type { RecoveredArtifact, SourceRecovery } from "@/lib/recovery";

export interface WorkspaceItem {
  sourceId: string;
  status: string;
  message: string;
  artifactCount: number;
  byteSize: number;
}

export interface WorkspaceArtifact {
  id: string;
  sourceId: string;
  path: string;
  originUrl: string;
  contentType: string;
  byteSize: number;
  sha256: string;
  provenance: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface WorkspaceRun {
  id: string;
  status: string;
  total: number;
  recovered: number;
  partial: number;
  blocked: number;
  createdAt: string;
  completedAt: string | null;
  items: WorkspaceItem[];
  artifacts: WorkspaceArtifact[];
}

export interface WorkspaceState {
  run: WorkspaceRun | null;
  notes: Record<string, string>;
  databaseReady: boolean;
}

export async function createRun(total: number): Promise<string> {
  const [run] = await db.insert(recoveryRuns).values({ total, status: "running" }).returning({ id: recoveryRuns.id });
  return run.id;
}

export async function saveRecoveryResult(runId: string, result: SourceRecovery): Promise<void> {
  const byteSize = result.artifacts.reduce((sum, artifact) => sum + artifact.byteSize, 0);
  await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(recoveryItems).where(and(eq(recoveryItems.runId, runId), eq(recoveryItems.sourceId, result.sourceId))).limit(1);
    const retainPreviousMirror = result.artifacts.length === 0 && Boolean(existing && existing.artifactCount > 0);
    const effectiveStatus = retainPreviousMirror ? existing?.status ?? result.status : result.status;
    const effectiveMessage = retainPreviousMirror
      ? `Latest retry failed: ${result.message} Previous ${existing?.artifactCount ?? 0}-file mirror retained.`
      : result.message;
    const effectiveCount = retainPreviousMirror ? existing?.artifactCount ?? 0 : result.artifacts.length;
    const effectiveBytes = retainPreviousMirror ? existing?.byteSize ?? 0 : byteSize;
    if (!retainPreviousMirror) {
      await tx.delete(artifacts).where(and(eq(artifacts.runId, runId), eq(artifacts.sourceId, result.sourceId)));
    }
    await tx
      .insert(recoveryItems)
      .values({
        runId,
        sourceId: result.sourceId,
        status: effectiveStatus,
        message: effectiveMessage,
        artifactCount: effectiveCount,
        byteSize: effectiveBytes,
      })
      .onConflictDoUpdate({
        target: [recoveryItems.runId, recoveryItems.sourceId],
        set: {
          status: effectiveStatus,
          message: effectiveMessage,
          artifactCount: effectiveCount,
          byteSize: effectiveBytes,
          createdAt: new Date(),
        },
      });
    if (result.artifacts.length && !retainPreviousMirror) {
      await tx.insert(artifacts).values(result.artifacts.map((artifact) => ({
        runId,
        sourceId: artifact.sourceId,
        path: artifact.path,
        originUrl: artifact.originUrl,
        contentType: artifact.contentType,
        byteSize: artifact.byteSize,
        sha256: artifact.sha256,
        payload: artifact.payload,
        provenance: artifact.provenance,
        metadata: artifact.metadata,
      })));
    }
  });
}

export async function recountRun(runId: string, complete = true): Promise<void> {
  const items = await db.select().from(recoveryItems).where(eq(recoveryItems.runId, runId));
  await db.update(recoveryRuns).set({
    status: complete ? "complete" : "running",
    recovered: items.filter((item) => item.status === "recovered").length,
    partial: items.filter((item) => item.status === "partial").length,
    blocked: items.filter((item) => item.status === "blocked").length,
    completedAt: complete ? new Date() : null,
  }).where(eq(recoveryRuns.id, runId));
}

export async function latestRunId(): Promise<string | null> {
  const [run] = await db.select({ id: recoveryRuns.id }).from(recoveryRuns).orderBy(desc(recoveryRuns.createdAt)).limit(1);
  return run?.id ?? null;
}

export async function getWorkspaceState(runId?: string): Promise<WorkspaceState> {
  try {
    const id = runId ?? await latestRunId();
    const notes = await db.select().from(sourceNotes);
    if (!id) return { run: null, notes: Object.fromEntries(notes.map((note) => [note.sourceId, note.note])), databaseReady: true };
    const [run] = await db.select().from(recoveryRuns).where(eq(recoveryRuns.id, id)).limit(1);
    if (!run) return { run: null, notes: Object.fromEntries(notes.map((note) => [note.sourceId, note.note])), databaseReady: true };
    const [items, files] = await Promise.all([
      db.select().from(recoveryItems).where(eq(recoveryItems.runId, id)),
      db.select({
        id: artifacts.id,
        sourceId: artifacts.sourceId,
        path: artifacts.path,
        originUrl: artifacts.originUrl,
        contentType: artifacts.contentType,
        byteSize: artifacts.byteSize,
        sha256: artifacts.sha256,
        provenance: artifacts.provenance,
        metadata: artifacts.metadata,
        createdAt: artifacts.createdAt,
      }).from(artifacts).where(eq(artifacts.runId, id)),
    ]);
    return {
      run: {
        id: run.id,
        status: run.status,
        total: run.total,
        recovered: run.recovered,
        partial: run.partial,
        blocked: run.blocked,
        createdAt: run.createdAt.toISOString(),
        completedAt: run.completedAt?.toISOString() ?? null,
        items: items.map((item) => ({
          sourceId: item.sourceId,
          status: item.status,
          message: item.message,
          artifactCount: item.artifactCount,
          byteSize: item.byteSize,
        })),
        artifacts: files.map((file) => ({
          ...file,
          metadata: file.metadata ?? {},
          createdAt: file.createdAt.toISOString(),
        })),
      },
      notes: Object.fromEntries(notes.map((note) => [note.sourceId, note.note])),
      databaseReady: true,
    };
  } catch {
    return { run: null, notes: {}, databaseReady: false };
  }
}

export async function saveNote(sourceId: string, note: string): Promise<void> {
  await db.insert(sourceNotes).values({ sourceId, note, updatedAt: new Date() }).onConflictDoUpdate({
    target: sourceNotes.sourceId,
    set: { note, updatedAt: new Date() },
  });
}

export async function saveUploadedArtifacts(
  sourceId: string,
  uploaded: RecoveredArtifact[],
  message: string,
): Promise<string> {
  let runId = await latestRunId();
  if (!runId) runId = await createRun(1);
  await saveRecoveryResult(runId, { sourceId, status: "recovered", message, artifacts: uploaded });
  await recountRun(runId, true);
  return runId;
}

export async function getRunPayloads(runId: string) {
  return db.select({
    sourceId: artifacts.sourceId,
    path: artifacts.path,
    originUrl: artifacts.originUrl,
    contentType: artifacts.contentType,
    byteSize: artifacts.byteSize,
    sha256: artifacts.sha256,
    payload: artifacts.payload,
    provenance: artifacts.provenance,
    metadata: artifacts.metadata,
    createdAt: artifacts.createdAt,
  }).from(artifacts).where(eq(artifacts.runId, runId));
}
