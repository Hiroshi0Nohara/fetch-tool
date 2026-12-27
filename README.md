# Source Reliquary — Primary Source Recovery

`fetch-tool` is the repository name; the application is **Source Reliquary**. It is a Next.js workspace for retrieving a fixed catalog of 15 research and engineering sources, recording what actually arrived, and exporting the bytes with checksums and provenance. It is intentionally not an arbitrary-URL fetcher, a search engine, or a substitute-paper generator.

## What it does

- Retrieves cataloged primary artifacts from GitHub, Tor Project, Zenodo, arXiv, and IACR ePrint.
- Records per-source outcomes (`recovered`, `partial`, or `blocked`), diagnostics, origin URLs, byte counts, SHA-256 digests, and whether bytes came from the network or a user upload.
- Persists runs, source notes, and artifact bytes in PostgreSQL so a browser refresh does not erase the ledger.
- Builds a ZIP containing the retrieved files and a manifest, checksums, unresolved-source report, and engineering notes.
- Supports an authenticated retry or direct ZIP/key-file intake for the private `onion-directory` source without pretending an anonymous 404 means the repository does not exist.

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

## Workspace walkthrough

1. The ledger starts with all 15 sources selected. Use the family, text, and outcome filters to narrow what is visible; selection controls what the next recovery run requests.
2. Start recovery and watch source outcomes arrive as a stream. Each source is fetched independently, with up to three sources processed concurrently. A failed retry does not erase an earlier successful mirror for that source in the same run; the ledger records the retry diagnostic and retains the prior artifacts.
3. Open a source to inspect its catalog details, origin, artifacts, and outcome. Add analyst notes when useful; notes are persisted in PostgreSQL and included in exports.
4. Export the current run as a ZIP and inspect `provenance/manifest.json` and `provenance/UNRECOVERED.md` before relying on completeness. A partial archive is still useful, but it is not evidence that every requested source was recovered.
5. For the private source, open **Private completion path** and either retry with a fine-grained GitHub token limited to `Hiroshi0Nohara/personal-files` and **Contents: read**, or upload the project ZIP/key files. No token is needed for other catalog entries.

The 15 catalog IDs are `onion-directory`, `tor-373`, `tor-361`, `zenodo-25393005`, `arxiv-2612-29563`, `arxiv-2612-39540`, `arxiv-2612-40121`, `arxiv-2612-38128`, `arxiv-2612-41375`, `arxiv-2612-39186`, `arxiv-2612-30435`, `arxiv-2612-39255`, `eprint-2026-3179`, `eprint-2026-3160`, and `eprint-2026-3223`. The arXiv `2612.39255` recovery deliberately pins v2; Tor Proposal 373 pins a commit. Catalog metadata describes what a source is expected to contain; it is not itself proof that the upstream artifact was recovered or independently validated.

## Private-source retrieval and uploads

The private GitHub path uses `GITHUB_TOKEN` or `GH_TOKEN` on the server, or accepts a token for the current browser request. Use a fine-grained token with only **Contents: read** access to the required repository. Browser-entered tokens are sent to this app's `/api/recover` endpoint over the connection, are not written to PostgreSQL or the ZIP, and should only be used over HTTPS on a trusted deployment. A token configured in the server environment remains a server secret; never expose it through `NEXT_PUBLIC_*` variables.

Direct intake accepts a ZIP or the five high-leverage files: `server.js`, `src/api.js`, `public/tier10.js`, `public/lib/rend-spec.js`, and `docs/blueprint-conformance.md`. ZIPs are rebuilt without `node_modules`; intake preserves `upload` provenance instead of presenting uploaded bytes as a network mirror. Limits are 100 MB total and 25 uploaded files per request. Uploaded ZIPs and network mirrors are not interchangeable evidence: check each artifact's `provenance` field and origin in the manifest.

## Integrity, limits, and interpretation

- Each network response is limited to 64 MiB and has a 60-second timeout. PDFs and ZIPs are checked for their expected magic bytes, and JSON responses must parse. These checks detect common error pages and corruption; they do not prove that a document is authentic, scientifically sound, or safe to execute.
- Zenodo recovery checks the five downloaded parts against the record's MD5 values and declared sizes, checks the joined ZIP against the expected SHA-256, then validates the ZIP CRC while extracting bundled README files. The MD5 is used to match the publisher's part metadata; SHA-256 is also recorded for stored artifacts.
- Exported `provenance/SHA256SUMS.txt` covers the source payload files in the ZIP. From the extracted archive root, verify them with `sha256sum -c provenance/SHA256SUMS.txt`. The ZIP's own SHA-256 cannot be stored inside itself; the archive endpoint returns it in the `X-Archive-SHA256` response header.
- `provenance/manifest.json` records per-file origin, hash, size, provenance, source outcome, diagnostics, and recovery metadata. `provenance/UNRECOVERED.md` is generated from actual run states; inspect it rather than inferring success from a downloaded ZIP.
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
