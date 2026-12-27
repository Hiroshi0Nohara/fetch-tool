"use client";

import { useRef, type ReactNode } from "react";
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";
import { ArrowDown, ArrowRight, Check, FileArchive, Fingerprint, Package, ScanSearch, ShieldCheck } from "lucide-react";
import { sources } from "@/lib/sources";
import { tiers } from "@/lib/tiers";

export function Hero({
  onRecover,
  busy,
  recovered,
  fileCount,
  hasRun,
}: {
  onRecover: () => void;
  busy: boolean;
  recovered: number;
  fileCount: number;
  hasRun: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const titleY = useTransform(scrollYProgress, [0, 1], [0, 170]);
  const titleScale = useTransform(scrollYProgress, [0, 1], [1, 0.86]);
  const sceneRotate = useTransform(scrollYProgress, [0, 1], [0, -11]);
  const sceneY = useTransform(scrollYProgress, [0, 1], [0, -110]);
  const shade = useTransform(scrollYProgress, [0, 0.9], [0.12, 0.82]);

  return (
    <section ref={ref} className="hero" aria-labelledby="hero-title">
      <motion.div className="hero-shade" style={{ opacity: shade }} />
      <div className="hero-grid" aria-hidden="true" />
      <div className="hero-orbit hero-orbit-a" aria-hidden="true" />
      <div className="hero-orbit hero-orbit-b" aria-hidden="true" />
      <header className="site-header">
        <a className="brand" href="#top" aria-label="Source Reliquary home">
          <span className="brand-mark">SR</span>
          <span>SOURCE<br />RELIQUARY</span>
        </a>
        <div className="header-center"><span className="live-dot" /> PRIMARY SOURCE RECOVERY / 2026</div>
        <a className="header-export" href="/api/download">
          {hasRun ? "FRESH PRIMARY 15 ZIP" : "PRIMARY 15 ZIP"}<ArrowDown size={15} />
        </a>
      </header>

      <motion.div className="hero-copy" style={{ y: titleY, scale: titleScale }}>
        <motion.p className="eyebrow hero-enter" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.65, delay: 0.15 }}>
          {sources.length} ARTIFACTS <span>/</span> {sources.filter((source) => source.kind === "arxiv" || source.kind === "eprint").length} PAPERS <span>/</span> {sources.filter((source) => source.kind === "github-public").length} PINNED TREES <span>/</span> {tiers.length} TIERS
        </motion.p>
        <h1 id="hero-title" className="hero-title" aria-label="Every lead accounted for">
          <span className="title-mask"><motion.span initial={{ y: "110%" }} animate={{ y: 0 }} transition={{ duration: 0.9, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}>EVERY LEAD.</motion.span></span>
          <span className="title-mask title-serif"><motion.span initial={{ y: "110%" }} animate={{ y: 0 }} transition={{ duration: 0.9, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}>accounted for.</motion.span></span>
        </h1>
        <motion.div className="hero-bottom" initial={{ opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.62 }}>
          <p className="hero-deck">A forensically honest retrieval bundle for the frontier work your fetcher missed. Exact PDFs, raw protocol drafts, reproducibility data, checksums—and an explicit access boundary for what is private.</p>
          <div className="hero-actions">
            <button className="button button-acid" onClick={onRecover} disabled={busy}>
              <ScanSearch size={18} />{busy ? "RECOVERY RUNNING" : "BEGIN FULL RECOVERY"}<ArrowRight size={18} />
            </button>
            <a className="text-link direct-download" href="/api/download?scope=primary"><FileArchive size={16} /> DIRECT ZIP / PRIMARY 15</a>
            <a className="text-link" href="#workspace">OPEN THE LEDGER <ArrowDown size={16} /></a>
          </div>
        </motion.div>
      </motion.div>

      <motion.div className="hero-scene" style={{ rotate: sceneRotate, y: sceneY }} aria-hidden="true">
        <motion.div className="document-sheet sheet-back" initial={{ opacity: 0, x: 80, rotate: 16 }} animate={{ opacity: 1, x: 0, rotate: 9 }} transition={{ duration: 1, delay: 0.45 }}>
          <span>IACR / 2026</span><b>3179</b><i>IT—PIR</i>
        </motion.div>
        <motion.div className="document-sheet sheet-mid" initial={{ opacity: 0, x: 80, rotate: -12 }} animate={{ opacity: 1, x: 0, rotate: -5 }} transition={{ duration: 1, delay: 0.55 }}>
          <span>TORSPEC / DRAFT</span><b>373</b><i>NTOR—NEXT</i>
        </motion.div>
        <motion.div className="document-sheet sheet-front" initial={{ opacity: 0, y: 100, rotate: 8 }} animate={{ opacity: 1, y: 0, rotate: 2 }} transition={{ duration: 1, delay: 0.65 }}>
          <div className="sheet-top"><Fingerprint size={20} /><span>RECOVERY MANIFEST</span></div>
          <strong>{String(recovered).padStart(2, "0")}<small>/{sources.length}</small></strong>
          <div className="sheet-rule" />
          <p>PRIMARY SOURCES<br />RECOVERED</p>
          <div className="sheet-meta"><span>{fileCount} FILES</span><span>SHA—256</span></div>
        </motion.div>
        <div className="scene-stamp"><ShieldCheck size={18} /> NO SYNTHETIC SUBSTITUTES</div>
      </motion.div>
      <div className="hero-scroll-cue"><span>SCROLL TO DECOMPRESS</span><i /></div>
    </section>
  );
}

const stages = [
  { number: "01", title: "Resolve", text: "Expand truncated refs and pin exact versions.", icon: ScanSearch },
  { number: "02", title: "Mirror", text: "Fetch primary bytes—not snippets or summaries.", icon: ArrowDown },
  { number: "03", title: "Verify", text: "Validate file signatures and upstream checksums.", icon: Fingerprint },
  { number: "04", title: "Bundle", text: "Package sources, diagnostics, notes, and hashes.", icon: Package },
];

function PipelineCard({ index, progress }: { index: number; progress: MotionValue<number> }) {
  const stage = stages[index];
  const starts = [
    { x: "-31vw", y: "-19vh", r: -13 },
    { x: "29vw", y: "-17vh", r: 11 },
    { x: "-27vw", y: "19vh", r: 9 },
    { x: "31vw", y: "18vh", r: -10 },
  ];
  const row = ["-31.5vw", "-10.5vw", "10.5vw", "31.5vw"];
  const x = useTransform(progress, [0, 0.58, 1], [starts[index].x, row[index], "0vw"]);
  const y = useTransform(progress, [0, 0.58, 1], [starts[index].y, "4vh", "3vh"]);
  const rotate = useTransform(progress, [0, 0.58, 1], [starts[index].r, 0, index % 2 ? 4 : -4]);
  const opacity = useTransform(progress, [0, 0.78, 1], [1, 1, 0.08]);
  const scale = useTransform(progress, [0, 0.58, 1], [0.9, 1, 0.64]);
  const Icon = stage.icon;
  return (
    <motion.article className="pipeline-card" style={{ x, y, rotate, opacity, scale }}>
      <div className="pipeline-card-top"><span>{stage.number}</span><Icon size={21} /></div>
      <h3>{stage.title}</h3><p>{stage.text}</p>
    </motion.article>
  );
}

export function PipelineScene() {
  const ref = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const packageScale = useTransform(scrollYProgress, [0.68, 0.94], [0.55, 1]);
  const packageOpacity = useTransform(scrollYProgress, [0.7, 0.9], [0, 1]);
  const packageRotate = useTransform(scrollYProgress, [0.7, 1], [-12, 0]);
  const lineScale = useTransform(scrollYProgress, [0.15, 0.62], [0, 1]);

  if (reduced) {
    return <section className="pipeline-static"><p className="eyebrow">RECOVERY PROTOCOL</p><h2>From lead to evidence.</h2><div>{stages.map((stage) => <article key={stage.number}><span>{stage.number}</span><h3>{stage.title}</h3><p>{stage.text}</p></article>)}</div></section>;
  }

  return (
    <section ref={ref} className="pipeline-scene" aria-label="Recovery protocol">
      <div className="pipeline-sticky">
        <div className="pipeline-heading"><p className="eyebrow">RECOVERY PROTOCOL / SCROLL TO ASSEMBLE</p><h2>From lead to <em>evidence.</em></h2></div>
        <motion.div className="pipeline-line" style={{ scaleX: lineScale }} />
        {stages.map((stage, index) => <PipelineCard key={stage.number} index={index} progress={scrollYProgress} />)}
        <motion.div className="pipeline-package" style={{ scale: packageScale, opacity: packageOpacity, rotate: packageRotate }}>
          <FileArchive size={44} strokeWidth={1.2} /><span>SOURCE—RELIQUARY.ZIP</span><strong><Check size={18} /> VERIFIED MANIFEST</strong>
        </motion.div>
        <div className="pipeline-caption">RESOLVE <i /> FETCH <i /> HASH <i /> EXPORT</div>
      </div>
    </section>
  );
}

export function Reveal({ children, className = "", delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return <motion.div className={className} initial={{ opacity: 0, y: 46, rotateX: 7 }} whileInView={{ opacity: 1, y: 0, rotateX: 0 }} viewport={{ once: true, amount: 0.14 }} transition={{ duration: 0.75, delay, ease: [0.16, 1, 0.3, 1] }}>{children}</motion.div>;
}
