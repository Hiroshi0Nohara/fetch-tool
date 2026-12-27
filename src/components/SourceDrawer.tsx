"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowDownToLine, ArrowUpRight, Check, Clipboard, File, FileKey, LoaderCircle, LockKeyhole, Save, X } from "lucide-react";
import type { SourceEntry } from "@/lib/sources";
import type { WorkspaceArtifact, WorkspaceItem } from "@/lib/workspace";
import { formatBytes, shortHash, statusLabel } from "@/lib/format";

export function SourceDrawer({
  source,
  item,
  artifacts,
  note,
  busy,
  onClose,
  onRecover,
  onSaveNote,
  onOpenIntake,
  onCopy,
}: {
  source: SourceEntry;
  item?: WorkspaceItem;
  artifacts: WorkspaceArtifact[];
  note: string;
  busy: boolean;
  onClose: () => void;
  onRecover: (id: string) => void;
  onSaveNote: (id: string, note: string) => Promise<void>;
  onOpenIntake: () => void;
  onCopy: (value: string, label: string) => void;
}) {
  const [draft, setDraft] = useState(note);
  const [saving, setSaving] = useState(false);
  useEffect(() => setDraft(note), [note, source.id]);
  useEffect(() => {
    const listener = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [onClose]);

  const save = async () => {
    setSaving(true);
    try { await onSaveNote(source.id, draft); } finally { setSaving(false); }
  };

  return (
    <div className="drawer-layer">
      <motion.button className="drawer-backdrop" aria-label="Close source details" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.aside className="source-drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title" initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 34 }}>
        <div className="drawer-header">
          <div><span className={`status-dot status-${item?.status ?? "located"}`} />{statusLabel(item?.status)}<span className="drawer-index">{source.family} / {source.kind.toUpperCase()}</span></div>
          <button className="icon-button" onClick={onClose} aria-label="Close details"><X size={20} /></button>
        </div>
        <div className="drawer-scroll">
          <p className="drawer-identifier">{source.identifier}</p>
          <h2 id="drawer-title">{source.title}</h2>
          <p className="drawer-authors">{source.authors.join(" · ")}</p>
          <div className="drawer-meta"><span>{source.published}</span><span>{source.version}</span></div>
          <div className="drawer-actions">
            <button className="button button-dark" onClick={() => onRecover(source.id)} disabled={busy}>{busy ? <LoaderCircle className="spin" size={16} /> : <ArrowDownToLine size={16} />}{busy ? "FETCHING" : "RECOVER SOURCE"}</button>
            <a className="button button-outline" href={source.primaryUrl} target="_blank" rel="noreferrer">PRIMARY URL <ArrowUpRight size={16} /></a>
          </div>
          {source.access === "authenticated" && <button className="private-callout" onClick={onOpenIntake}><LockKeyhole size={20} /><span><b>Private repository completion path</b>Use a read-only GitHub token or upload the source ZIP and named files.</span><ArrowUpRight size={18} /></button>}

          <section className="drawer-section"><p className="section-label">ABSTRACT / SCOPE</p><p className="drawer-body-copy">{source.abstract}</p></section>
          <section className="drawer-section"><p className="section-label">WHY THE PRIMARY FILE MATTERS</p><p className="drawer-body-copy">{source.engineeringValue}</p></section>
          <section className="drawer-section resolution-box"><p className="section-label">RESOLUTION OF REPORTED FAILURE</p><p><s>{source.reportedFailure}</s></p><p>{source.resolution}</p></section>
          <div className="tag-row">{source.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>

          <section className="drawer-section">
            <div className="section-title-row"><p className="section-label">MIRRORED FILES / {artifacts.length}</p>{artifacts.length > 0 && <span>{formatBytes(artifacts.reduce((sum, file) => sum + file.byteSize, 0))}</span>}</div>
            {item && <p className="diagnostic">{item.message}</p>}
            <div className="artifact-list">
              {artifacts.map((artifact) => (
                <article className="artifact-row" key={artifact.id}>
                  <div className="artifact-icon">{artifact.provenance === "upload" ? <FileKey size={18} /> : <File size={18} />}</div>
                  <div className="artifact-info"><b>{artifact.path}</b><span>{formatBytes(artifact.byteSize)} · {artifact.contentType} · {artifact.provenance}</span><button onClick={() => onCopy(artifact.sha256, "SHA-256 copied")} title="Copy full SHA-256"><code>{shortHash(artifact.sha256)}</code><Clipboard size={12} /></button></div>
                  <a className="icon-button" href={`/api/artifact/${artifact.id}`} download aria-label={`Download ${artifact.path}`}><ArrowDownToLine size={17} /></a>
                </article>
              ))}
              {!artifacts.length && <div className="empty-files"><File size={24} /><p>No payload mirrored in this run.</p><span>Recovery creates inspectable files here; a URL alone never counts as recovery.</span></div>}
            </div>
          </section>

          <section className="drawer-section notes-section">
            <p className="section-label">ENGINEERING NOTE / PERSISTED IN POSTGRESQL</p>
            <textarea value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Record implementation constraints, equation locations, verification caveats, or follow-up work…" maxLength={20000} />
            <div><span>{draft.length.toLocaleString()} / 20,000</span><button className="button button-dark" onClick={save} disabled={saving || draft === note}>{saving ? <LoaderCircle className="spin" size={15} /> : draft !== note ? <Save size={15} /> : <Check size={15} />}{saving ? "SAVING" : draft === note ? "SAVED" : "SAVE NOTE"}</button></div>
          </section>
        </div>
      </motion.aside>
    </div>
  );
}
