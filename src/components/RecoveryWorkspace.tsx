"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  ArrowDownToLine,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleDashed,
  Clipboard,
  Download,
  File,
  FileArchive,
  Files,
  Filter,
  Fingerprint,
  FolderSearch,
  KeyRound,
  List,
  LoaderCircle,
  LockKeyhole,
  PackageCheck,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { Hero, PipelineScene, Reveal } from "@/components/Scenes";
import { SourceDrawer } from "@/components/SourceDrawer";
import { IntakeDialog } from "@/components/IntakeDialog";
import { parseBundleScope, scopeSources, sources, sourceById, type BundleScope, type SourceEntry } from "@/lib/sources";
import { tiers, tierDefinition } from "@/lib/tiers";
import type { SourceRecovery } from "@/lib/recovery";
import type { WorkspaceItem, WorkspaceState } from "@/lib/workspace";
import { formatBytes, shortHash, statusLabel } from "@/lib/format";

const families = ["All", "Code", "Tor", "Evidence", "Cryptography", "Retrieval", "Algorithms"] as const;
type FamilyFilter = (typeof families)[number];
type Toast = { id: number; text: string; tone: "success" | "error" | "info" };

interface ActiveRun { id: string; total: number; done: number; ids: string[] }
interface ExportReceipt { hash: string; bytes: number; at: string }

export function RecoveryWorkspace({ initialState }: { initialState: WorkspaceState }) {
  const [workspace, setWorkspace] = useState(initialState);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(sources.map((source) => source.id)));
  const [liveItems, setLiveItems] = useState<Record<string, WorkspaceItem>>({});
  const [activeRun, setActiveRun] = useState<ActiveRun | null>(null);
  const [search, setSearch] = useState("");
  const [family, setFamily] = useState<FamilyFilter>("All");
  const [outcome, setOutcome] = useState("all");
  const [tier, setTier] = useState<number | "all">("all");
  const [bundleScope, setBundleScope] = useState<BundleScope>("primary");
  const [tab, setTab] = useState<"ledger" | "files">("ledger");
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [receipt, setReceipt] = useState<ExportReceipt | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  const notify = useCallback((text: string, tone: Toast["tone"] = "info") => setToast({ id: Date.now(), text, tone }), []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("source-reliquary-settings") ?? "{}") as { family?: FamilyFilter; tab?: "ledger" | "files"; outcome?: string; tier?: number | "all"; bundleScope?: string; receipt?: ExportReceipt };
      if (saved.family && families.includes(saved.family)) setFamily(saved.family);
      if (saved.tab) setTab(saved.tab);
      if (saved.outcome) setOutcome(saved.outcome);
      if (saved.tier) setTier(saved.tier);
      if (saved.bundleScope) setBundleScope(parseBundleScope(saved.bundleScope));
      if (saved.receipt) setReceipt(saved.receipt);
    } catch { /* Ignore malformed local preferences. */ }
    setSettingsLoaded(true);
  }, []);
  useEffect(() => {
    if (settingsLoaded) localStorage.setItem("source-reliquary-settings", JSON.stringify({ family, tab, outcome, tier, bundleScope, receipt }));
  }, [family, tab, outcome, tier, bundleScope, receipt, settingsLoaded]);

  const refresh = useCallback(async (runId?: string) => {
    const response = await fetch(`/api/state${runId ? `?run=${runId}` : ""}`, { cache: "no-store" });
    if (!response.ok) throw new Error("Could not refresh workspace state");
    const state = await response.json() as WorkspaceState;
    setWorkspace(state);
    return state;
  }, []);

  const recover = useCallback(async (ids: string[], token?: string) => {
    if (!ids.length) { notify("Select at least one source first.", "error"); return; }
    if (activeRun) { notify("A recovery run is already in progress.", "info"); return; }
    setLiveItems({});
    setActiveRun({ id: workspace.run?.id ?? "", total: ids.length, done: 0, ids });
    let encounteredError = false;
    let currentRunId = workspace.run?.id ?? "";
    try {
      const response = await fetch("/api/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceIds: ids, token, runId: workspace.run?.id }),
      });
      if (!response.ok || !response.body) {
        const body = await response.json().catch(() => ({ error: `HTTP ${response.status}` })) as { error?: string };
        throw new Error(body.error ?? "Recovery request failed");
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let runId = workspace.run?.id ?? "";
      const handle = async (line: string) => {
        if (!line.trim()) return;
        const event = JSON.parse(line) as { type: string; runId?: string; result?: SourceRecovery; summary?: { recovered: number; partial: number; blocked: number; bytes: number }; error?: string };
        if (event.runId) {
          runId = event.runId;
          currentRunId = event.runId;
          setActiveRun((current) => current ? { ...current, id: runId } : current);
        }
        if (event.type === "source" && event.result) {
          const result = event.result;
          setLiveItems((current) => ({ ...current, [result.sourceId]: {
            sourceId: result.sourceId,
            status: result.status,
            message: result.message,
            artifactCount: result.artifacts.length,
            byteSize: result.artifacts.reduce((sum, artifact) => sum + artifact.byteSize, 0),
          } }));
          setActiveRun((current) => current ? { ...current, done: current.done + 1 } : current);
        }
        if (event.type === "error") throw new Error(event.error ?? "Recovery stream failed");
        if (event.type === "done" && event.summary) {
          const summary = event.summary;
          notify(`${summary.recovered} recovered · ${summary.partial} partial · ${summary.blocked} blocked · ${formatBytes(summary.bytes)} mirrored.`, summary.blocked ? "info" : "success");
        }
      };
      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) await handle(line);
        if (done) break;
      }
      if (buffer.trim()) await handle(buffer);
      await refresh(runId);
    } catch (error) {
      encounteredError = true;
      notify(error instanceof Error ? error.message : String(error), "error");
      try { await refresh(currentRunId || undefined); } catch { /* Keep the diagnostic toast. */ }
    } finally {
      setActiveRun(null);
      setLiveItems({});
      if (!encounteredError) setIntakeOpen(false);
    }
  }, [activeRun, workspace.run?.id, notify, refresh]);

  const exportZip = useCallback(async () => {
    if (!workspace.run) { notify("Start a recovery run before exporting.", "error"); return; }
    if (!workspace.run.artifacts.length) { notify("There are no mirrored payloads to package yet.", "error"); return; }
    setExporting(true);
    notify("Packaging exact source bytes and provenance manifests…", "info");
    try {
      const response = await fetch(`/api/archive?run=${workspace.run.id}&scope=${bundleScope}`);
      if (!response.ok) {
        const body = await response.json().catch(() => ({ error: `HTTP ${response.status}` })) as { error?: string };
        throw new Error(body.error ?? "Archive generation failed");
      }
      const blob = await response.blob();
      const hash = response.headers.get("x-archive-sha256") ?? "unavailable";
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `source-reliquary-${bundleScope}-${workspace.run.id.slice(0, 8)}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      const nextReceipt = { hash, bytes: blob.size, at: new Date().toISOString() };
      setReceipt(nextReceipt);
      notify(`ZIP exported · ${formatBytes(blob.size)} · SHA-256 ${shortHash(hash)}`, "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), "error");
    } finally { setExporting(false); }
  }, [workspace.run, bundleScope, notify]);

  const saveNote = useCallback(async (sourceId: string, note: string) => {
    const response = await fetch("/api/notes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sourceId, note }) });
    if (!response.ok) {
      notify("Note could not be saved. Your draft remains in the editor.", "error");
      throw new Error("Note could not be saved");
    }
    setWorkspace((current) => ({ ...current, notes: { ...current.notes, [sourceId]: note } }));
    notify("Engineering note saved to PostgreSQL.", "success");
  }, [notify]);

  const upload = useCallback(async (files: File[]) => {
    setUploadBusy(true);
    try {
      const form = new FormData();
      files.forEach((file) => form.append("files", file, file.name));
      const response = await fetch("/api/intake", { method: "POST", body: form });
      const body = await response.json() as { error?: string; message?: string; state?: WorkspaceState };
      if (!response.ok || !body.state) throw new Error(body.error ?? "Upload failed");
      setWorkspace(body.state);
      setIntakeOpen(false);
      notify(body.message ?? "Private source upload accepted.", "success");
    } catch (error) { notify(error instanceof Error ? error.message : String(error), "error"); }
    finally { setUploadBusy(false); }
  }, [notify]);

  const copy = useCallback(async (value: string, label: string) => {
    try { await navigator.clipboard.writeText(value); notify(label, "success"); }
    catch { notify("Clipboard access was denied.", "error"); }
  }, [notify]);

  const persistedItems = Object.fromEntries(workspace.run?.items.map((item) => [item.sourceId, item]) ?? []);
  const currentItems = activeRun ? { ...persistedItems, ...liveItems } : persistedItems;
  const getItem = (id: string) => currentItems[id] as WorkspaceItem | undefined;
  const items = Object.values(currentItems) as WorkspaceItem[];
  const recovered = items.filter((item) => item.status === "recovered").length;
  const partial = items.filter((item) => item.status === "partial").length;
  const blocked = items.filter((item) => item.status === "blocked").length;
  const files = workspace.run?.artifacts ?? [];
  const mirroredBytes = files.reduce((sum, file) => sum + file.byteSize, 0);

  const filteredSources = useMemo(() => sources.filter((source) => {
    const item = getItem(source.id);
    const haystack = `${source.identifier} ${source.title} ${source.authors.join(" ")} ${source.tags.join(" ")}`.toLowerCase();
    if (search && !haystack.includes(search.toLowerCase())) return false;
    if (family !== "All" && source.family !== family) return false;
    if (tier !== "all" && source.tier !== tier) return false;
    if (outcome === "unattempted" && item) return false;
    if (["recovered", "partial", "blocked"].includes(outcome) && item?.status !== outcome) return false;
    if (outcome === "authenticated" && source.access !== "authenticated") return false;
    return true;
  // getItem intentionally derives from the current run maps.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [search, family, outcome, tier, currentItems]);

  const filteredFiles = files.filter((file) => {
    if (!search) return true;
    const source = sourceById.get(file.sourceId);
    return `${file.path} ${source?.title ?? ""} ${file.sha256}`.toLowerCase().includes(search.toLowerCase());
  });
  const drawerSource = drawerId ? sourceById.get(drawerId) : undefined;
  const allVisibleSelected = filteredSources.length > 0 && filteredSources.every((source) => selected.has(source.id));
  const toggleSource = (id: string) => setSelected((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const openSource = (source: SourceEntry) => setDrawerId(source.id);

  return (
    <MotionConfig reducedMotion="user">
      <main id="top">
        <Hero onRecover={() => recover(sources.map((source) => source.id))} busy={Boolean(activeRun)} recovered={recovered} fileCount={files.length} hasRun={Boolean(workspace.run && files.length)} />
        <div className="trust-strip"><span>BYTE-LEVEL MIRRORS</span><i /><span>SHA-256 PROVENANCE</span><i /><span>UPSTREAM CHECKSUM VERIFICATION</span><i /><span>NO SYNTHETIC SUBSTITUTES</span></div>
        <PipelineScene />

        <section id="workspace" className="workspace-section">
          <Reveal className="workspace-heading">
            <div><p className="eyebrow dark">THE RECOVERY LEDGER / LIVE STATE</p><h2>{sources.length} sources, ten tiers.<br /><em>Nothing hand-waved.</em></h2></div>
            <p>“Located” means a real primary endpoint was identified. “Mirrored” means its bytes were fetched, validated, hashed, and saved. Only mirrored payloads enter the source bundle.</p>
          </Reveal>

          {!workspace.databaseReady && <div className="database-warning"><ShieldAlert size={18} /> Database schema is not ready. Apply the Drizzle schema before starting a durable recovery run.</div>}
          <AnimatePresence>
            {activeRun && <motion.div className="run-progress" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
              <div className="run-progress-top"><span><LoaderCircle className="spin" size={17} /> RECOVERY IN PROGRESS</span><b>{activeRun.done} / {activeRun.total} SOURCES SETTLED</b></div>
              <div className="progress-track"><motion.i animate={{ width: `${Math.max(3, (activeRun.done / activeRun.total) * 100)}%` }} /></div>
              <p>Results stream only after each source has been fetched and committed. Partial and blocked states remain visible; the run never reports a universal success.</p>
            </motion.div>}
          </AnimatePresence>

          <Reveal className="metrics-grid">
            <article><span>01 / MIRRORED</span><strong>{String(recovered).padStart(2, "0")}<small>/{sources.length}</small></strong><p>{partial} partial · {blocked} needs access</p></article>
            <article><span>02 / PAYLOAD FILES</span><strong>{String(files.length).padStart(2, "0")}</strong><p>Exact source and metadata files</p></article>
            <article><span>03 / RECOVERED DATA</span><strong>{formatBytes(mirroredBytes)}</strong><p>Stored in PostgreSQL bytea fields</p></article>
            <article className="metric-integrity"><span>04 / INTEGRITY MODEL</span><strong>SHA<small>—256</small></strong><p><ShieldCheck size={15} /> Per-file provenance ledger</p></article>
          </Reveal>

          <Reveal className="recovery-console">
            <div className="console-topbar">
              <div className="selection-controls">
                <button className="button button-dark" disabled={Boolean(activeRun) || !selected.size} onClick={() => recover([...selected])}>{activeRun ? <LoaderCircle className="spin" size={16} /> : <RotateCcw size={16} />}{activeRun ? "RUNNING" : `RECOVER SELECTED / ${selected.size}`}</button>
                <button className="button button-outline" disabled={Boolean(activeRun)} onClick={() => recover(sources.filter((source) => source.access === "public").map((source) => source.id))}>PUBLIC CORPUS / {sources.filter((source) => source.access === "public").length}</button>
                <button className="button button-outline private-button" onClick={() => setIntakeOpen(true)}><KeyRound size={16} /> PRIVATE INTAKE</button>
              </div>
                <div className="export-actions">
                  <div className="scope-switch" role="group" aria-label="Bundle scope">
                    {([["primary", "PRIMARY 15"], ["extended", "EXTENDED"], ["all", "ALL"]] as const).map(([value, label]) => (
                      <button key={value} className={bundleScope === value ? "active" : ""} onClick={() => setBundleScope(value)} title={value === "primary" ? "Only the original fifteen requested sources" : value === "extended" ? "Only the deep-tier public-repository corpus" : "Every catalogued source"}>{label}<span>{scopeSources(value).length}</span></button>
                    ))}
                  </div>
                  <a className="button button-direct" href={`/api/download?scope=${bundleScope}`}><FileArchive size={17} /> ONE-CLICK ZIP <ArrowDownToLine size={17} /></a>
                  <button className="button button-export" disabled={exporting || !files.length || Boolean(activeRun)} onClick={exportZip}>{exporting ? <LoaderCircle className="spin" size={17} /> : <PackageCheck size={17} />}{exporting ? "PACKAGING…" : `EXPORT ${bundleScope.toUpperCase()}`}<ArrowDownToLine size={17} /></button>
                </div>
            </div>
            <div className="download-note"><FileArchive size={16} /><p><b>ONE-CLICK ZIP</b> runs a fresh recovery for the selected scope and saves <code>source-reliquary-{bundleScope}.zip</code> through your browser. <b>PRIMARY 15</b> is the original request: exactly fifteen sources, nothing else. Broader scopes add the deep-tier repository corpus and never replace the primary fifteen. Keep the tab open while the request runs.</p></div>
            <div className="filter-bar">
              <label className="search-field"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title, author, mechanism, hash…" aria-label="Search source catalog" />{search && <button onClick={() => setSearch("")} aria-label="Clear search"><X size={15} /></button>}</label>
              <label className="outcome-filter"><Filter size={15} /><select value={outcome} onChange={(event) => setOutcome(event.target.value)} aria-label="Filter by outcome"><option value="all">All outcomes</option><option value="recovered">Mirrored</option><option value="partial">Partial</option><option value="blocked">Needs access</option><option value="unattempted">Not yet mirrored</option><option value="authenticated">Authenticated source</option></select></label>
              <div className="view-switch"><button className={tab === "ledger" ? "active" : ""} onClick={() => setTab("ledger")}><List size={15} /> LEDGER</button><button className={tab === "files" ? "active" : ""} onClick={() => setTab("files")}><Files size={15} /> FILES / {files.length}</button></div>
            </div>
            <div className="family-filters">{families.map((item) => <button key={item} className={family === item ? "active" : ""} onClick={() => setFamily(item)}>{item}<span>{item === "All" ? sources.length : sources.filter((source) => source.family === item).length}</span></button>)}</div>
            <div className="tier-filters" role="group" aria-label="Filter by depth tier">
              <span className="tier-filters-label">DEPTH LADDER</span>
              <button className={tier === "all" ? "active" : ""} onClick={() => setTier("all")}>ALL<span>{sources.length}</span></button>
              {tiers.map((definition) => {
                const count = sources.filter((source) => source.tier === definition.id).length;
                return <button key={definition.id} className={tier === definition.id ? "active" : ""} onClick={() => setTier(definition.id)} title={`Tier ${definition.id} — ${definition.name}: ${definition.retrievalProfile}`}>T{definition.id}<span>{count}</span></button>;
              })}
            </div>
            {tier !== "all" && <p className="tier-note"><b>TIER {tier} / {tierDefinition(tier).name}</b> {tierDefinition(tier).prerequisite} · {tierDefinition(tier).retrievalProfile}</p>}

            <AnimatePresence mode="wait" initial={false}>
              {tab === "ledger" ? <motion.div key="ledger" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
                <div className="ledger-head"><button onClick={() => setSelected(allVisibleSelected ? new Set() : new Set(filteredSources.map((source) => source.id)))} aria-label={allVisibleSelected ? "Deselect visible sources" : "Select visible sources"}><span className={`checkbox ${allVisibleSelected ? "checked" : ""}`}>{allVisibleSelected && <Check size={12} />}</span></button><span>SOURCE / IDENTIFIER</span><span>CLASS</span><span>OUTCOME</span><span>FILES</span><span /></div>
                <div className="source-ledger">
                  {filteredSources.map((source, index) => {
                    const item = getItem(source.id);
                    const sourceFiles = files.filter((file) => file.sourceId === source.id);
                    const status = activeRun?.ids.includes(source.id) && !liveItems[source.id] ? "running" : item?.status;
                    return <motion.article layout className="source-row" key={source.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index * 0.025, 0.3) }}>
                      <button className="row-check" onClick={() => toggleSource(source.id)} aria-label={`${selected.has(source.id) ? "Deselect" : "Select"} ${source.identifier}`}><span className={`checkbox ${selected.has(source.id) ? "checked" : ""}`}>{selected.has(source.id) && <Check size={12} />}</span></button>
                      <button className="source-name" onClick={() => openSource(source)}><span className="source-id"><b className="tier-badge" title={`Tier ${source.tier} — ${tierDefinition(source.tier).name}: ${source.tierNote}`}>T{source.tier}</b>{source.identifier}{source.highLeverage && <b>HIGH LEVERAGE</b>}</span><strong>{source.title}</strong><small>{source.authors.slice(0, 3).join(" · ")}{source.authors.length > 3 ? ` +${source.authors.length - 3}` : ""}</small></button>
                      <div className="source-class"><span>{source.family}</span><small>{source.kind.toUpperCase()} / {source.version}</small></div>
                      <div className={`source-outcome outcome-${status ?? "located"}`}>{status === "running" ? <LoaderCircle className="spin" size={14} /> : source.access === "authenticated" && !item ? <LockKeyhole size={14} /> : item?.status === "recovered" ? <CheckCircle2 size={14} /> : <CircleDashed size={14} />}<span>{statusLabel(status)}</span><small>{item ? `${item.artifactCount} artifacts` : source.access === "public" ? "Endpoint resolved" : "Token or upload"}</small></div>
                      <div className="source-files"><b>{sourceFiles.length || item?.artifactCount || 0}</b><span>{formatBytes(sourceFiles.reduce((sum, file) => sum + file.byteSize, 0) || item?.byteSize || 0)}</span></div>
                      <button className="row-open" onClick={() => openSource(source)} aria-label={`Inspect ${source.identifier}`}><ChevronRight size={19} /></button>
                    </motion.article>;
                  })}
                  {!filteredSources.length && <div className="empty-state"><FolderSearch size={32} /><h3>No sources match these filters.</h3><button onClick={() => { setSearch(""); setFamily("All"); setOutcome("all"); setTier("all"); }}>RESET FILTERS</button></div>}
                </div>
              </motion.div> : <motion.div key="files" className="files-view" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
                {filteredFiles.map((file) => {
                  const source = sourceById.get(file.sourceId);
                  return <article className="file-line" key={file.id}><div className="file-line-icon"><File size={20} /></div><div className="file-line-name"><span>{source?.identifier}</span><b>{file.path}</b><small>{file.contentType} · {file.provenance} · {formatBytes(file.byteSize)}</small></div><button className="file-hash" onClick={() => copy(file.sha256, "Full SHA-256 copied")}><Fingerprint size={14} /><code>{shortHash(file.sha256)}</code><Clipboard size={13} /></button><a className="button button-outline" href={`/api/artifact/${file.id}`} download><Download size={15} /> DOWNLOAD</a></article>;
                })}
                {!filteredFiles.length && <div className="empty-state"><Files size={32} /><h3>No mirrored files to show.</h3><p>Run recovery or change the search query. Source URLs alone are never listed as files.</p></div>}
              </motion.div>}
            </AnimatePresence>
          </Reveal>

          <Reveal className="export-manifest">
            <div className="export-manifest-icon"><FileArchive size={50} strokeWidth={1} /></div>
            <div><p className="eyebrow dark">THE DELIVERABLE</p><h3>One ZIP. Every byte explained.</h3><p>Primary payloads sit beside a machine-readable manifest, per-file SHA-256 sums, unresolved-source diagnostics, and your engineering notes. The archive never inflates a snippet into a recovered paper.</p></div>
            <div className="manifest-contents"><span><Check size={14} /> sources/</span><span><Check size={14} /> provenance/manifest.json</span><span><Check size={14} /> provenance/SHA256SUMS.txt</span><span><Check size={14} /> provenance/UNRECOVERED.md</span><span><Check size={14} /> provenance/TIERS.md</span><span><Check size={14} /> provenance/ATTRIBUTION.md</span><span><Check size={14} /> provenance/ENGINEERING-NOTES.md</span></div>
            <div className="export-receipt">{receipt ? <><span>LAST EXPORT / {new Date(receipt.at).toLocaleString()}</span><b>{formatBytes(receipt.bytes)}</b><button onClick={() => copy(receipt.hash, "Archive SHA-256 copied")}><code>{shortHash(receipt.hash)}</code><Clipboard size={14} /></button></> : <><span>EXPORT RECEIPT</span><b>Not yet packaged</b><p>The ZIP container hash appears here after a real download.</p></>}<button className="button button-acid" disabled={exporting || !files.length || Boolean(activeRun)} onClick={exportZip}>{exporting ? "BUILDING ARCHIVE" : "DOWNLOAD COMPLETE BUNDLE"}<ArrowRight size={17} /></button></div>
          </Reveal>
        </section>

        <section className="proof-section">
          <Reveal className="proof-heading"><p className="eyebrow">PROVENANCE IS A FEATURE</p><h2>What this bundle<br /><em>refuses to claim.</em></h2></Reveal>
          <div className="proof-grid">
            <Reveal delay={0.05}><article><span>01</span><Fingerprint size={25} /><h3>Indexed is not mirrored.</h3><p>A search result can establish that an identifier exists. It cannot supply exact equations, wire layouts, proofs, or algorithms. Those claims are reserved for downloaded primary files.</p></article></Reveal>
            <Reveal delay={0.1}><article><span>02</span><ShieldCheck size={25} /><h3>Verified has a scope.</h3><p>PDF magic bytes establish file type, not scientific validity. Zenodo MD5/SHA-256 checks establish upstream integrity, not correctness of the authors’ experiments.</p></article></Reveal>
            <Reveal delay={0.15}><article><span>03</span><LockKeyhole size={25} /><h3>Private remains private.</h3><p>No attempt is made to bypass repository authorization. A token must genuinely grant access, and direct uploads are labeled as user-supplied rather than network-recovered.</p></article></Reveal>
            <Reveal delay={0.2}><article><span>04</span><ShieldAlert size={25} /><h3>Drafts remain drafts.</h3><p>Tor 373 is pinned to MR 575’s exact commit. QCR is pinned to v2. Neither is silently promoted to deployed consensus, peer-reviewed truth, or a different version.</p></article></Reveal>
          </div>
        </section>

        <footer className="site-footer"><div className="brand footer-brand"><span className="brand-mark">SR</span><span>SOURCE<br />RELIQUARY</span></div><p>{sources.length} catalogued artifacts · {sources.filter((source) => source.access === "public").length} public recovery paths · {sources.filter((source) => source.access === "authenticated").length} authenticated completion path · {tiers.length} depth tiers<br />Primary bytes, durable provenance, and honest unresolved states.</p><a href="#top">RETURN TO TOP <ArrowRight size={15} /></a></footer>

        <AnimatePresence>{drawerSource && <SourceDrawer key={drawerSource.id} source={drawerSource} item={getItem(drawerSource.id)} artifacts={files.filter((file) => file.sourceId === drawerSource.id)} note={workspace.notes[drawerSource.id] ?? ""} busy={Boolean(activeRun)} onClose={() => setDrawerId(null)} onRecover={(id) => recover([id])} onSaveNote={saveNote} onOpenIntake={() => setIntakeOpen(true)} onCopy={copy} />}</AnimatePresence>
        <AnimatePresence>{intakeOpen && <IntakeDialog busy={Boolean(activeRun)} uploadBusy={uploadBusy} onClose={() => setIntakeOpen(false)} onRecover={(token) => recover(["onion-directory"], token)} onUpload={upload} />}</AnimatePresence>
        <AnimatePresence>{toast && <motion.div key={toast.id} className={`toast toast-${toast.tone}`} role="status" initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12 }}><span>{toast.tone === "success" ? <CheckCircle2 size={18} /> : toast.tone === "error" ? <ShieldAlert size={18} /> : <CircleDashed size={18} />}</span><p>{toast.text}</p><button onClick={() => setToast(null)} aria-label="Dismiss notification"><X size={16} /></button></motion.div>}</AnimatePresence>
      </main>
    </MotionConfig>
  );
}
