# Source Reliquary — Primary Source Recovery

`fetch-tool` is the repository name; the application is **Source Reliquary**. It is a Next.js workspace for retrieving a fixed catalog of 15 research and engineering sources, recording what actually arrived, and exporting the bytes with checksums and provenance. It is intentionally not an arbitrary-URL fetcher, a search engine, or a substitute-paper generator.

## Bundle scopes: the primary fifteen first

A bundle declares its scope, and the scope is enforced at export time, not just at
request time — an extended run re-exported as `primary` cannot smuggle
out-of-scope payloads into the ZIP.

| Scope | Contents |
| --- | --- |
| `primary` (**default**) | Exactly the original fifteen requested sources. This is what "the fifteen it downloads" means, and nothing from the extended corpus is mixed in. |
| `extended` | Only the deep-tier public-repository corpus. |
| `all` | Every catalogued source. |

`GET /api/download?scope=primary|extended|all`, `GET /api/archive?run=<id>&scope=…`,
the scope switch beside the one-click ZIP button, and `SCOPE=…` for the release
script all use the same resolution. Out-of-scope entries are excluded and are not
reported as failures; the manifest records `bundle.scope`, `includedSources` and
`excludedSources` so a partial bundle can never be mistaken for the whole catalog.

## One-click install on current Windows

`installer/windows/` contains a per-user, no-admin, no-service installer for
current Windows 11 (26H2-class): double-click `Install-SourceReliquary.cmd`, or run
`install.ps1 -DryRun` to see the exact URLs and paths first. It resolves current
software at run time (newest Node.js LTS, newest portable PostgreSQL binaries,
newest published release of this repository), initialises a private PostgreSQL
cluster on port 55432, applies the schema, builds, starts the server, downloads
the `primary` bundle, verifies its SHA-256 against the server's own receipt, and
opens Explorer on the file. See `installer/windows/README.md` for options,
troubleshooting and the security posture.

## The depth ladder

The catalog is organised as a ten-tier ladder from **mainstream** to **actual-actual-advanced-hidden-niche**. A tier is a claim about how far a source sits from the well-trodden path — not about quality. Every entry carries a `tierNote` explaining its placement, the UI can filter by tier, and `provenance/TIERS.md` in every export restates the ladder and every placement.

| Tier | Name | What tends to be true |
| --- | --- | --- |
| 1 | Mainstream | Indexed everywhere, tutorials exist, summarisable without distortion |
| 2 | Mainstream-Niche | One subfield's vocabulary needed |
| 3 | Mainstream-Hidden | Snippets exist; operative detail only in the tree or paper body |
| 4 | Mainstream-Actual-Hidden-Niche | The record is indexed, the value is in artifacts nobody summarises |
| 5 | Mainstream-Advanced | Primary specifications, long, routinely mis-summarised |
| 6 | Mainstream-Advanced-Niche | Reference code and parameter tables |
| 7 | Mainstream-Advanced-Hidden-Niche | Constant-time/garbling-level code and negative results |
| 8 | Mainstream-Actual-Advanced-Hidden-Niche | Primitive internals where only source is ground truth |
| 9 | Actual-Advanced-Hidden-Niche | Research-grade constructions without a tutorial layer |
| 10 | Actual-Actual-Advanced-Hidden-Niche | Frontier constructions fused with deployed or verified artifacts |

## What it does

- Retrieves cataloged primary artifacts from GitHub, Tor Project, Zenodo, arXiv, and IACR ePrint.
- Records per-source outcomes (`recovered`, `partial`, or `blocked`), diagnostics, origin URLs, byte counts, SHA-256 digests, and whether bytes came from the network or a user upload.
- Persists runs, source notes, and artifact bytes in PostgreSQL so a browser refresh does not erase the ledger.
- Builds a ZIP containing the retrieved files and a manifest, checksums, unresolved-source report, and engineering notes.
- Supports an authenticated retry or direct ZIP/key-file intake for the private `onion-directory` source without pretending an anonymous 404 means the repository does not exist.
- Reclaims public GitHub repositories through the REST API at a resolved pin: the latest release tag when one exists, otherwise the default-branch head. Every blob is verified against its **Git object hash**, so the received bytes must reproduce the object the API advertised. Tags, commits, commit dates and licences are written into `pin-receipt.json` and the manifest.

## Requirements

- Node.js 20.9 or later and npm (Next.js 16 requirement).
- A reachable PostgreSQL database.
- Outbound HTTPS access from the app host to the cataloged providers for network retrieval. Private GitHub recovery additionally requires a read-only token.

## Install and run locally

```bash
git clone https://github.com/Hiroshi0Nohara/fetch-tool.git
cd fetch-tool
npm install
```

Create a PostgreSQL database, for example:

```bash
createdb app_db
```

The app requires `DATABASE_URL` at runtime. Create `.env.local` in the project root (keep it untracked) and set it to your database connection string:

```dotenv
DATABASE_URL=postgresql://postgres:YOUR_LOCAL_PASSWORD@127.0.0.1:5432/app_db
# Optional; enables private GitHub retrieval without entering a token in the browser.
# GITHUB_TOKEN=github_pat_...
```

Before applying the schema, make `drizzle.config.json`'s `dbCredentials.url` point to the same database. That config currently contains a local development URL (`postgresql://postgres:postgres@127.0.0.1:5432/app_db`); Drizzle Kit reads this config URL, not `DATABASE_URL` from `.env.local`. Do not put real credentials in a committed config file.

```bash
npx drizzle-kit push
npm run dev
```

Open <http://localhost:3000>. The PostgreSQL schema can be applied again after schema changes with `npx drizzle-kit push`.

For production, build and start the Node.js app with the same `DATABASE_URL` configured in the hosting environment:

```bash
npm run build
npm start
```

`npm run lint` and `npm run typecheck` are also available. The project does not define a test script.

`scripts/release-reliquary.sh` drives the end-to-end release flow described below; it needs a running instance, `curl`, `python3`, and — for publishing — an authenticated `gh`.

## Workspace walkthrough

1. The ledger starts with all 15 sources selected. Use the family, text, and outcome filters to narrow what is visible; selection controls what the next recovery run requests.
2. Start recovery and watch source outcomes arrive as a stream. Each source is fetched independently, with up to three sources processed concurrently. A failed retry does not erase an earlier successful mirror for that source in the same run; the ledger records the retry diagnostic and retains the prior artifacts.
3. Open a source to inspect its catalog details, origin, artifacts, and outcome. Add analyst notes when useful; notes are persisted in PostgreSQL and included in exports.
4. Export the current run as a ZIP and inspect `provenance/manifest.json` and `provenance/UNRECOVERED.md` before relying on completeness. A partial archive is still useful, but it is not evidence that every requested source was recovered.
5. For the private source, open **Private completion path** and either retry with a fine-grained GitHub token limited to `Hiroshi0Nohara/personal-files` and **Contents: read**, or upload the project ZIP/key files. No token is needed for other catalog entries.

The catalog has 36 entries across the ten tiers. The original fifteen are `onion-directory`, `tor-373`, `tor-361`, `zenodo-25393005`, `arxiv-2612-29563`, `arxiv-2612-39540`, `arxiv-2612-40121`, `arxiv-2612-38128`, `arxiv-2612-41375`, `arxiv-2612-39186`, `arxiv-2612-30435`, `arxiv-2612-39255`, `eprint-2026-3179`, `eprint-2026-3160`, and `eprint-2026-3223`. The twenty-one public-repository entries are `gh-torspec`, `gh-libsignal`, `gh-circl`, `gh-liboqs`, `gh-kyber`, `gh-pqclean`, `gh-emp-tool`, `gh-dpf`, `gh-private-retrieval`, `gh-mp-spdz`, `gh-iden3-circuits`, `gh-nova`, `gh-spartan`, `gh-arkworks-snark`, `gh-orchard`, `gh-jasmin`, `gh-fiat-crypto`, `gh-graphrag`, `gh-colbert`, `gh-anserini`, and `gh-pisa`. The arXiv `2612.39255` recovery deliberately pins v2; Tor Proposal 373 pins a commit; each public repository pins the release tag or commit recorded in its `pin-receipt.json`. Catalog metadata describes what a source is expected to contain; it is not itself proof that the upstream artifact was recovered or independently validated.

## Egress, TLS and honesty about blocked sources

The recoverer can only retrieve what its host can reach. When a transport failure occurs, the diagnostic names the host and the underlying socket error and states explicitly that the document's existence is not disproven — a blocked egress path must never be recorded as a withdrawn or fabricated source.

Two environment details bite in practice:

- A TLS-intercepting proxy is common in sandboxes and CI. Node's bundled CA store will reject the interception certificate while `curl` succeeds, and every retrieval then fails with `fetch failed`. Point `NODE_EXTRA_CA_CERTS` at the host bundle (for example `NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt`) when the platform requires it.
- Private GitHub App installation tokens cannot read repositories outside their installation. A `403 Resource not accessible by integration` is a token-scope fact, not a missing repository.

## Releasing the bundle

`scripts/release-reliquary.sh` performs the whole release path against a running instance: health check, full-catalog recovery, archive download, SHA-256 comparison against the server's `X-Archive-SHA256` receipt, a manifest summary, and optional GitHub release creation via `gh`.

```bash
npm run release:reliquary                      # primary fifteen, releases/source-reliquary-primary-<stamp>.zip
SCOPE=extended npm run release:reliquary       # the deep-tier corpus instead
SCOPE=all npm run release:reliquary            # everything
npm run release:reliquary:publish              # additionally create or update the GitHub release
ASSET_MODE=repo TAG=reliquary-2026.12.27.1 npm run release:reliquary:publish
```

`SCOPE` defaults to `primary`. `ASSET_MODE=upload` attaches the ZIP as a release
asset; `ASSET_MODE=repo` commits it under `releases/` and tags that commit, for
hosts whose egress allows `github.com` but not `uploads.github.com`.

The release notes are generated from the recorded run, including blocked sources and their diagnostics. A published bundle therefore doubles as a statement of what the recovering host could actually reach, not a claim of completeness.

## Private-source retrieval and uploads

The private GitHub path uses `GITHUB_TOKEN` or `GH_TOKEN` on the server, or accepts a token for the current browser request. Use a fine-grained token with only **Contents: read** access to the required repository. Browser-entered tokens are sent to this app's `/api/recover` endpoint over the connection, are not written to PostgreSQL or the ZIP, and should only be used over HTTPS on a trusted deployment. A token configured in the server environment remains a server secret; never expose it through `NEXT_PUBLIC_*` variables.

Direct intake accepts a ZIP or the five high-leverage files: `server.js`, `src/api.js`, `public/tier10.js`, `public/lib/rend-spec.js`, and `docs/blueprint-conformance.md`. ZIPs are rebuilt without `node_modules`; intake preserves `upload` provenance instead of presenting uploaded bytes as a network mirror. Limits are 100 MB total and 25 uploaded files per request. Uploaded ZIPs and network mirrors are not interchangeable evidence: check each artifact's `provenance` field and origin in the manifest.

## Integrity, limits, and interpretation

- Each network response is limited to 64 MiB and has a 60-second timeout. PDFs and ZIPs are checked for their expected magic bytes, and JSON responses must parse. These checks detect common error pages and corruption; they do not prove that a document is authentic, scientifically sound, or safe to execute.
- Zenodo recovery checks the five downloaded parts against the record's MD5 values and declared sizes, checks the joined ZIP against the expected SHA-256, then validates the ZIP CRC while extracting bundled README files. The MD5 is used to match the publisher's part metadata; SHA-256 is also recorded for stored artifacts.
- Exported `provenance/SHA256SUMS.txt` covers the source payload files in the ZIP. From the extracted archive root, verify them with `sha256sum -c provenance/SHA256SUMS.txt`. The ZIP's own SHA-256 cannot be stored inside itself; the archive endpoint returns it in the `X-Archive-SHA256` response header.
- `provenance/manifest.json` records per-file origin, hash, size, provenance, source outcome, diagnostics, tier, tier reasoning, and recovery metadata, plus the tier ladder and per-tier counts. `provenance/TIERS.md` restates the ladder with every placement; `provenance/ATTRIBUTION.md` carries publisher, licence and pin for each redistributed source. `provenance/UNRECOVERED.md` is generated from actual run states; inspect it rather than inferring success from a downloaded ZIP.
- Redistributed third-party bytes keep their own licences. Where a repository ships a licence file and the per-source size budget allowed it, that file travels inside the source directory. This bundle relicenses nothing.
- A missing private source is reported as unresolved. Search snippets, catalog abstracts, and reconstructed content are never substituted for its primary bytes.

## API reference

All paths are relative to the app origin.

| Method and path | Behavior |
| --- | --- |
| `GET /api/health` | Checks database connectivity; returns `{ "ok": true }` on success. |
| `GET /api/state` or `GET /api/state?run=<id>` | Returns the latest or requested workspace run, notes, artifacts, and database readiness. |
| `POST /api/recover` | JSON body: `{ "sourceIds": ["tor-373"], "token": "..." }`. Optional `runId` updates that run. Streams newline-delimited JSON events (`run`, `source`, `done`, or `error`). Select 1–15 known IDs. |
| `POST /api/intake` | `multipart/form-data` with one or more files under the `files` field; accepts a ZIP or recognized key files for `onion-directory`. |
| `GET /api/archive?run=<id>` | Downloads the ZIP for a run; omit `run` to use the latest run. Optional `filename` must be a `.zip` filename using letters, digits, dot, underscore, or hyphen. |
| `GET /api/download` | Runs recovery for the full catalog using a server-configured GitHub token, then redirects to the resulting archive. |
| `POST /api/notes` | JSON body: `{ "sourceId": "tor-373", "note": "..." }`; note limit is 20,000 characters. |

## Deployment and data-handling notes

This app has no built-in user authentication or authorization around its workspace/API routes. Do **not** expose an instance containing private artifacts or credentials directly to the public internet. Put it behind an authenticated access layer and HTTPS, restrict network access, and use a database dedicated to this app. The app persists artifact payloads in PostgreSQL (`bytea`) and notes as ordinary database text; application-level encryption and automatic retention cleanup are not implemented. Set database backups, access controls, retention, and deletion policies accordingly. Anyone able to reach an unprotected instance may be able to trigger retrieval, submit uploads or notes, and export stored artifacts.

## Project map

- `src/lib/sources.ts` — fixed catalog, identifiers, origins, and metadata.
- `src/lib/recovery.ts` — provider-specific retrieval, response checks, hashing, and concurrency.
- `src/lib/workspace.ts` and `src/db/schema.ts` — PostgreSQL persistence and run state.
- `src/app/api/` — recovery, intake, state, health, notes, artifact, download, and archive routes.
- `src/components/` — recovery ledger, source details, and private intake UI.
