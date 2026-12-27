## Source Reliquary bundle

Full-catalog recovery run `a517bc7a-cb24-476f-96ae-aeec49a0c9d7`, exported 20261227T173156Z.

- Catalog sources: **36** across **10 depth tiers**
- Recovered: **21** · partial: **0** · blocked: **15**
- Files in archive: **389** · payload bytes: **3678538**
- ZIP SHA-256: `b3bad56e2420ca263df903b613b55bbf123a4b7a943168663bb536105a1e29b7` (a matching `.sha256` sidecar is published beside the ZIP)

### What is inside

- `sources/<catalog-id>/…` — recovered payloads only, grouped by catalog id
- `provenance/manifest.json` — per-file origin, SHA-256, Git object hash, pin, outcome, diagnostic
- `provenance/SHA256SUMS.txt` — verify from the archive root with `sha256sum -c`
- `provenance/TIERS.md` — the 1→10 depth ladder and why each entry sits where it does
- `provenance/ATTRIBUTION.md` — publisher, licence and pin for every redistributed source
- `provenance/UNRECOVERED.md` — honest list of what did not arrive and what would fix it

### Recovered sources

- T5 · `gh-torspec` — Tor specification corpus (tor-spec, rend-spec-v3, dir-spec, padding, guard, srv, cert, path) (17 files)
- T5 · `gh-libsignal` — libsignal — double-ratchet session, sender keys and protocol stores (17 files)
- T6 · `gh-circl` — CIRCL — OPRF (RFC 9497), HPKE (RFC 9180), X-Wing hybrid KEM and ML-DSA internals (25 files)
- T6 · `gh-liboqs` — liboqs — post-quantum KEM and signature provider layer (21 files)
- T7 · `gh-kyber` — CRYSTALS-Kyber reference implementation (ML-KEM lineage) (21 files)
- T7 · `gh-pqclean` — PQClean — clean, portable post-quantum implementations (4 files)
- T7 · `gh-emp-tool` — EMP toolkit — authenticated garbling primitives (16 files)
- T8 · `gh-dpf` — Distributed point functions and the PIR service built on them (21 files)
- T8 · `gh-private-retrieval` — Private retrieval client bindings and PIR protocol surface (19 files)
- T8 · `gh-mp-spdz` — MP-SPDZ — multi-party computation protocol zoo (21 files)
- T8 · `gh-iden3-circuits` — iden3 circom circuits — identity, query and nullifier constructions (23 files)
- T9 · `gh-nova` — Nova — folding schemes for recursive SNARKs (19 files)
- T9 · `gh-spartan` — Spartan — transparent zkSNARK without a trusted setup (17 files)
- T9 · `gh-arkworks-snark` — arkworks — zkSNARK construction library and R1CS relations (11 files)
- T10 · `gh-orchard` — Orchard — halo2 shielded-value circuit and bundle format (19 files)
- T10 · `gh-jasmin` — Jasmin — verified, constant-time assembly from a high-level language (19 files)
- T10 · `gh-fiat-crypto` — fiat-crypto — proved-correct field arithmetic, plus the folklore of crypto defects (15 files)
- T1 · `gh-graphrag` — GraphRAG — production graph-based retrieval pipeline (21 files)
- T2 · `gh-colbert` — ColBERT — late-interaction multi-vector retrieval (21 files)
- T3 · `gh-anserini` — Anserini — Lucene-based IR toolkit with reproducible baselines (21 files)
- T3 · `gh-pisa` — PISA — performant indexing and search engine internals (21 files)

### Not recovered in this run

- T10 · `onion-directory` — outcome `blocked`: Required: repository zipball: HTTP 403 Forbidden
- T6 · `tor-373` — outcome `blocked`: Required: raw proposal: transport failure reaching gitlab.torproject.org [ECONNRESET]: fetch failed — the document's existence is not disproven | Optional: commit metadata: transport failure reaching gitlab.torproject.or
- T5 · `tor-361` — outcome `blocked`: Required: raw proposal: transport failure reaching gitlab.torproject.org [ECONNRESET]: fetch failed — the document's existence is not disproven | Optional: rendered specification: transport failure reaching spec.torproje
- T4 · `zenodo-25393005` — outcome `blocked`: Required: record manifest: transport failure reaching zenodo.org [ECONNRESET]: fetch failed — the document's existence is not disproven
- T9 · `arxiv-2612-29563` — outcome `blocked`: Required: PDF: transport failure reaching arxiv.org [ECONNRESET]: fetch failed — the document's existence is not disproven | Optional: abstract: transport failure reaching arxiv.org [ECONNRESET]: fetch failed — the docum
- T9 · `arxiv-2612-39540` — outcome `blocked`: Required: PDF: transport failure reaching arxiv.org [ECONNRESET]: fetch failed — the document's existence is not disproven | Optional: abstract: transport failure reaching arxiv.org [ECONNRESET]: fetch failed — the docum
- T1 · `arxiv-2612-40121` — outcome `blocked`: Required: PDF: transport failure reaching arxiv.org [ECONNRESET]: fetch failed — the document's existence is not disproven | Optional: abstract: transport failure reaching arxiv.org [ECONNRESET]: fetch failed — the docum
- T10 · `arxiv-2612-38128` — outcome `blocked`: Required: PDF: transport failure reaching arxiv.org [ECONNRESET]: fetch failed — the document's existence is not disproven | Optional: abstract: transport failure reaching arxiv.org [ECONNRESET]: fetch failed — the docum
- T4 · `arxiv-2612-41375` — outcome `blocked`: Required: PDF: transport failure reaching arxiv.org [ECONNRESET]: fetch failed — the document's existence is not disproven | Optional: abstract: transport failure reaching arxiv.org [ECONNRESET]: fetch failed — the docum
- T3 · `arxiv-2612-39186` — outcome `blocked`: Required: PDF: transport failure reaching arxiv.org [ECONNRESET]: fetch failed — the document's existence is not disproven | Optional: abstract: transport failure reaching arxiv.org [ECONNRESET]: fetch failed — the docum
- T2 · `arxiv-2612-30435` — outcome `blocked`: Required: PDF: transport failure reaching arxiv.org [ECONNRESET]: fetch failed — the document's existence is not disproven | Optional: abstract: transport failure reaching arxiv.org [ECONNRESET]: fetch failed — the docum
- T2 · `arxiv-2612-39255` — outcome `blocked`: Required: PDF: transport failure reaching arxiv.org [ECONNRESET]: fetch failed — the document's existence is not disproven | Optional: abstract: transport failure reaching arxiv.org [ECONNRESET]: fetch failed — the docum
- T8 · `eprint-2026-3179` — outcome `blocked`: Required: PDF: transport failure reaching eprint.iacr.org [ECONNRESET]: fetch failed — the document's existence is not disproven | Optional: record: transport failure reaching eprint.iacr.org [ECONNRESET]: fetch failed —
- T8 · `eprint-2026-3160` — outcome `blocked`: Required: PDF: transport failure reaching eprint.iacr.org [ECONNRESET]: fetch failed — the document's existence is not disproven | Optional: record: transport failure reaching eprint.iacr.org [ECONNRESET]: fetch failed —
- T7 · `eprint-2026-3223` — outcome `blocked`: Required: PDF: transport failure reaching eprint.iacr.org [ECONNRESET]: fetch failed — the document's existence is not disproven | Optional: record: transport failure reaching eprint.iacr.org [ECONNRESET]: fetch failed —

A blocked source is reported, never substituted. The archive is a record of what the recovering host could actually reach at run time; it is not evidence that an unreachable source does not exist.

### Where the bundle is attached

GitHub's release-asset upload endpoint (`uploads.github.com`) was not reachable from the recovering host, so the bundle is committed to this repository instead: `releases/source-reliquary-20261227T173156Z.zip` (plus `releases/source-reliquary-20261227T173156Z.zip.sha256`). This release is tagged on that commit, so its own auto-generated **Source code (zip)** / **Source code (tar.gz)** downloads contain the bundle. The notes state this explicitly rather than implying an attached asset that does not exist.

### Verification

```bash
sha256sum source-reliquary-20261227T173156Z.zip   # compare with the value above
unzip -q source-reliquary-*.zip -d reliquary && cd reliquary
sha256sum -c provenance/SHA256SUMS.txt
```

Every GitHub payload was checked against its Git object hash, so each pinned file reproduces the object the API advertised. That is an integrity claim about the bytes, not an endorsement of the code or a claim that any paper is correct.

<details><summary>Depth ladder in this bundle</summary>

# Depth ladder

Tiers run from 1 (mainstream) to 10 (actual-actual-advanced-hidden-niche). A tier is a claim about distance from the well-trodden path, not about quality or reliability; the ledger keeps depth and trust separate. Every entry states why it sits where it does.

## Tier 1 — Mainstream

Prerequisite: General engineering literacy.  
Retrieval profile: Indexed by every major search engine and summarised by tutorials.

- **arXiv:2612.40121** — GraphRAG Without a Graph Database: Dual-Index Triplet Retrieval on a Standard Search Engine
  - outcome: blocked; files: 0
  - why this tier: A plainly documented negative-result study that is easy to find and easy to summarise correctly.
- **microsoft/graphrag · latest release** — GraphRAG — production graph-based retrieval pipeline
  - outcome: recovered; files: 21
  - why this tier: Mainstream: prominently indexed, tutorial coverage everywhere, summarisable without distortion.

## Tier 2 — Mainstream-Niche

Prerequisite: One specialised subfield.  
Retrieval profile: Indexed, but results assume subfield vocabulary and rarely appear on page one.

- **arXiv:2612.30435** — Cross Encoders for Natural Logic: Data and Models
  - outcome: blocked; files: 0
  - why this tier: Subfield-specific NLP content: findable with natural-logic vocabulary, opaque without it.
- **arXiv:2612.39255v2** — From Static Compression to Query-Adaptive Representation for Efficient Visual Document Retrieval
  - outcome: blocked; files: 0
  - why this tier: Findable within multi-vector retrieval circles, and the corrected v2 conclusion is invisible to anyone reading v1 summaries.
- **stanford-futuredata/ColBERT · latest release** — ColBERT — late-interaction multi-vector retrieval
  - outcome: recovered; files: 21
  - why this tier: Mainstream-niche: famous within IR, effectively invisible outside it, and summarised imprecisely elsewhere.

## Tier 3 — Mainstream-Hidden

Prerequisite: Subfield vocabulary plus the will to read a repository.  
Retrieval profile: Search snippets exist; the operative detail lives only in the tree or the paper body.

- **arXiv:2612.39186** — Taming the Wild Evolution: Aligning Multi-Modal Temporal Knowledge Graphs
  - outcome: blocked; files: 0
  - why this tier: The method name and headline number are indexed, while entropy gating and selective invocation live only in the body.
- **castorini/anserini · default branch** — Anserini — Lucene-based IR toolkit with reproducible baselines
  - outcome: recovered; files: 21
  - why this tier: Mainstream-hidden: search snippets show the name; the usable content is the pipeline and regression detail inside the tree.
- **pisa-engine/pisa · latest release** — PISA — performant indexing and search engine internals
  - outcome: recovered; files: 21
  - why this tier: Mainstream-hidden: an engine known by name to specialists, with its real content in headers and format docs.

## Tier 4 — Mainstream-Actual-Hidden-Niche

Prerequisite: Subfield vocabulary plus reproduction habits.  
Retrieval profile: Indexed only as a record; the value is in artifacts (data, runs, notebooks) that no summary contains.

- **Zenodo 25393005 · DOI 10.5281/zenodo.25393005** — Code and data for: Title Anchors Help, Tested Co-occurrence Edges Do Not
  - outcome: blocked; files: 0
  - why this tier: The record is indexed, but the usable content is pre-registered run artifacts that exist only as downloadable parts.
- **arXiv:2612.41375** — Compressed Planning for In-Place Interval Relocation: Unit Write Amplification and Bounded-Scratch Parallelism
  - outcome: blocked; files: 0
  - why this tier: An algorithms paper whose practical value is in plan-size bounds and a linked C11 implementation, i.e. artifacts rather than headline claims.

## Tier 5 — Mainstream-Advanced

Prerequisite: Protocol or system design experience.  
Retrieval profile: Primary specifications, readable but long, and routinely summarised incorrectly.

- **Tor Proposal 361** — Onion Association SANs In Certificates (OASIC)
  - outcome: blocked; files: 0
  - why this tier: A formally published proposal whose operative content is the wire encoding table, which summaries routinely paraphrase incorrectly.
- **torproject/torspec · latest default-branch commit** — Tor specification corpus (tor-spec, rend-spec-v3, dir-spec, padding, guard, srv, cert, path)
  - outcome: recovered; files: 17
  - why this tier: Published specifications: findable, but only usable after sustained reading, and routinely summarised into something the text does not say.
- **signalapp/libsignal · latest release** — libsignal — double-ratchet session, sender keys and protocol stores
  - outcome: recovered; files: 17
  - why this tier: Widely known name, advanced content: the operative knowledge is in ratchet edge-case handling rather than in any overview article.

## Tier 6 — Mainstream-Advanced-Niche

Prerequisite: Cryptographic or protocol implementation experience.  
Retrieval profile: Reference code and parameter tables; snippets omit the constants that decide correctness.

- **Tor Proposal 373 · 449bdb58** — A terser ntor variant for integration with small PQ NIKEs
  - outcome: blocked; files: 0
  - why this tier: A draft proposal circulated through a merge request; search engines index the discussion, not the handshake fields that decide interoperability.
- **cloudflare/circl · latest release** — CIRCL — OPRF (RFC 9497), HPKE (RFC 9180), X-Wing hybrid KEM and ML-DSA internals
  - outcome: recovered; files: 25
  - why this tier: Advanced-niche: standardised primitives whose real interface is the source tree, since snippets omit the label and suite wiring that decides interoperability.
- **open-quantum-safe/liboqs · latest release** — liboqs — post-quantum KEM and signature provider layer
  - outcome: recovered; files: 21
  - why this tier: Advanced-niche: standardised algorithms, but the decision knowledge is in provider selection and version pinning rather than in any article.

## Tier 7 — Mainstream-Advanced-Hidden-Niche

Prerequisite: Implementation experience plus constant-time or leakage awareness.  
Retrieval profile: Constant-time code, garbling stacks and negative results; almost never summarised accurately.

- **IACR ePrint 2026/3223** — AESOP: Post-Quantum Oblivious PRFs from NIST Assumptions
  - outcome: blocked; files: 0
  - why this tier: Post-quantum OPRF built from authenticated garbling; correctness depends on bucketing and leaky-AND parameters that summaries omit.
- **pq-crystals/kyber · default branch** — CRYSTALS-Kyber reference implementation (ML-KEM lineage)
  - outcome: recovered; files: 21
  - why this tier: Hidden behind standardisation: the reference tree is the only place the sampling and reduction details are unambiguous, and it is almost never quoted verbatim.
- **PQClean/PQClean · default branch** — PQClean — clean, portable post-quantum implementations
  - outcome: recovered; files: 4
  - why this tier: Advanced-hidden-niche: the value is test vectors and clean-room structure that no summary reproduces.
- **emp-toolkit/emp-tool · latest release** — EMP toolkit — authenticated garbling primitives
  - outcome: recovered; files: 16
  - why this tier: Advanced-hidden-niche: label-level code that leaks or preserves security by one line, and that no tutorial covers accurately.

## Tier 8 — Mainstream-Actual-Advanced-Hidden-Niche

Prerequisite: Ability to rebuild an exotic primitive from its specification and code.  
Retrieval profile: Primitive internals (DPF, PIR services, MPC runtimes) where the only usable ground truth is source.

- **IACR ePrint 2026/3179** — Nearly Optimal Information-Theoretic PIR with Client Preprocessing
  - outcome: blocked; files: 0
  - why this tier: The construction only becomes usable once hint-bank epochs, pool replacement and dummy-query behaviour are read from the paper together.
- **IACR ePrint 2026/3160** — Loki: Updatable Anonymous Credentials from Dynamic zkSNARKs
  - outcome: blocked; files: 0
  - why this tier: Updatable anonymous credentials with DFA witness layout and a Dynark update optimisation: implementation-grade detail throughout.
- **google/distributed_point_functions · latest tag** — Distributed point functions and the PIR service built on them
  - outcome: recovered; files: 21
  - why this tier: Actual-advanced-hidden-niche: primitive internals plus a deployed service, with no tutorial bridge between them.
- **google/private-retrieval · default branch** — Private retrieval client bindings and PIR protocol surface
  - outcome: recovered; files: 19
  - why this tier: Actual-advanced-hidden-niche: the security-relevant boundary is visible only in the API surface, not in prose.
- **data61/MP-SPDZ · latest release** — MP-SPDZ — multi-party computation protocol zoo
  - outcome: recovered; files: 21
  - why this tier: Actual-advanced-hidden-niche: comparative protocol internals that exist only as a large runtime.
- **iden3/circuits · default branch** — iden3 circom circuits — identity, query and nullifier constructions
  - outcome: recovered; files: 23
  - why this tier: Actual-advanced-hidden-niche: constraint systems are the specification, and no prose version of them exists.

## Tier 9 — Actual-Advanced-Hidden-Niche

Prerequisite: Research-grade reading plus proof-engineering skills.  
Retrieval profile: New constructions and their reference provers; no tutorial layer exists yet.

- **arXiv:2612.29563** — SNARKUNSAT: Verifiable UNSAT at Scale
  - outcome: blocked; files: 0
  - why this tier: A new certification construction whose meaning depends on RAP row layout and the stated Lean soundness scope; no tutorial layer exists.
- **arXiv:2612.39540** — Efficient One-Way Private Set Union Secure Against Malicious Senders from Symmetric-Key Techniques
  - outcome: blocked; files: 0
  - why this tier: A malicious-sender-secure PSU construction where the security claim hinges on the simulation argument in the body, not the abstract.
- **microsoft/Nova · default branch** — Nova — folding schemes for recursive SNARKs
  - outcome: recovered; files: 19
  - why this tier: Actual-advanced-hidden-niche: research-grade construction whose semantics live in the prover code, with no tutorial layer.
- **microsoft/Spartan · latest release** — Spartan — transparent zkSNARK without a trusted setup
  - outcome: recovered; files: 17
  - why this tier: Actual-advanced-hidden-niche: proof-system internals that cannot be learned from abstracts.
- **arkworks-rs/snark · latest release** — arkworks — zkSNARK construction library and R1CS relations
  - outcome: recovered; files: 11
  - why this tier: Actual-advanced-hidden-niche: comparable proof-system interfaces, discoverable only by reading crate structure.

## Tier 10 — Actual-Actual-Advanced-Hidden-Niche

Prerequisite: Research reading, verification tooling and deployment judgement together.  
Retrieval profile: Frontier constructions fused with the deployed or verified artifacts that constrain them.

- **Hiroshi0Nohara/personal-files · main/onion-directory** — onion-directory source tree
  - outcome: blocked; files: 0
  - why this tier: The live private implementation is the only artifact that can settle line-by-line behaviour questions, and it is not publicly reconstructable from any indexed source.
- **arXiv:2612.38128** — Verifiable Disclosure Necessity for Tool-Using Agents via Zero-Knowledge Proofs
  - outcome: blocked; files: 0
  - why this tier: Negative disclosure claims over a private workflow graph: the contribution is a fixpoint certificate whose scope must be read from the paper and cannot be summarised without overstating it.
- **zcash/orchard · default branch** — Orchard — halo2 shielded-value circuit and bundle format
  - outcome: recovered; files: 19
  - why this tier: Actual-actual-advanced-hidden-niche: frontier proof system fused with deployed format constraints; nothing above the source is trustworthy.
- **jasmin-lang/jasmin · latest release** — Jasmin — verified, constant-time assembly from a high-level language
  - outcome: recovered; files: 19
  - why this tier: Actual-actual-advanced-hidden-niche: verified compilation for crypto, where the guarantee is the artifact and no summary can substitute for the checker.
- **mit-plv/fiat-crypto · default branch** — fiat-crypto — proved-correct field arithmetic, plus the folklore of crypto defects
  - outcome: recovered; files: 15
  - why this tier: Actual-actual-advanced-hidden-niche: the defect folklore alone is worth more than most published guidance, and it is not indexed as guidance at all.

</details>
