"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { ArrowRight, FileArchive, FileUp, LoaderCircle, LockKeyhole, ShieldCheck, X } from "lucide-react";

export function IntakeDialog({
  busy,
  uploadBusy,
  onClose,
  onRecover,
  onUpload,
}: {
  busy: boolean;
  uploadBusy: boolean;
  onClose: () => void;
  onRecover: (token: string) => void;
  onUpload: (files: File[]) => Promise<void>;
}) {
  const [token, setToken] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const listener = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [onClose]);

  return (
    <div className="modal-layer">
      <motion.button className="modal-backdrop" onClick={onClose} aria-label="Close private intake" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.div className="intake-modal" role="dialog" aria-modal="true" aria-labelledby="intake-title" initial={{ opacity: 0, y: 36, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 24, scale: 0.98 }} transition={{ duration: 0.28 }}>
        <div className="modal-header"><div><LockKeyhole size={22} /><span>PRIVATE COMPLETION PATH</span></div><button className="icon-button" onClick={onClose} aria-label="Close"><X size={20} /></button></div>
        <div className="intake-content">
          <p className="eyebrow">ONION-DIRECTORY / AUTHENTICATED</p>
          <h2 id="intake-title">Complete the last artifact<br /><em>without faking access.</em></h2>
          <p className="modal-intro">GitHub returns the same 404 for an unknown and a private repository. Choose either genuine completion route. The ledger will preserve exactly which route supplied the bytes.</p>
          <section className="intake-option">
            <div className="intake-option-number">01</div><div className="intake-option-body"><h3>Read-only GitHub retrieval</h3><p>Use a fine-grained token limited to <code>Hiroshi0Nohara/personal-files</code> with <b>Contents: Read</b>. The token is held only in this tab, sent to the recovery route over HTTPS, and never saved in PostgreSQL or the ZIP.</p><label className="field-label" htmlFor="github-token">GITHUB TOKEN</label><input id="github-token" type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} placeholder="github_pat_…" /><button className="button button-dark" disabled={!token.trim() || busy} onClick={() => onRecover(token.trim())}>{busy ? <LoaderCircle className="spin" size={16} /> : <ArrowRight size={16} />}{busy ? "AUTHENTICATING + FETCHING" : "RETRY PRIVATE MIRROR"}</button></div>
          </section>
          <div className="intake-divider"><span>OR</span></div>
          <section className="intake-option">
            <div className="intake-option-number">02</div><div className="intake-option-body"><h3>Direct source intake</h3><p>Upload a ZIP of <code>onion-directory/</code> or any of the five named key files. Archives are rebuilt without <code>node_modules</code>; uploaded provenance stays explicit.</p><button className="upload-zone" onClick={() => inputRef.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); setFiles(Array.from(event.dataTransfer.files)); }}><FileUp size={28} /><b>DROP SOURCE FILES OR BROWSE</b><span>ZIP · JS · MD / 100 MB maximum</span></button><input ref={inputRef} hidden type="file" multiple accept=".zip,.js,.md,.txt" onChange={(event) => setFiles(Array.from(event.target.files ?? []))} />
            {files.length > 0 && <div className="selected-files">{files.map((file) => <span key={`${file.name}-${file.size}`}><FileArchive size={14} />{file.name}<small>{(file.size / 1024).toFixed(0)} KB</small></span>)}</div>}
            <button className="button button-acid" disabled={!files.length || uploadBusy} onClick={() => onUpload(files)}>{uploadBusy ? <LoaderCircle className="spin" size={16} /> : <ShieldCheck size={16} />}{uploadBusy ? "SANITIZING + HASHING" : "ACCEPT PRIVATE UPLOAD"}</button></div>
          </section>
        </div>
      </motion.div>
    </div>
  );
}
