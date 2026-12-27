# One-click installer — current Windows 11 (26H2-class)

Double-click **`Install-SourceReliquary.cmd`**. That is the whole installation
procedure. It installs per-user, needs no administrator rights and creates no
Windows service, registry key or scheduled task.

It resolves the **newest code available at the moment you run it** — current
Node.js LTS, current portable PostgreSQL binaries, and the newest published
application release — rather than shipping anything frozen into this folder. A
copy of this installer from six months ago therefore still installs current
software; the only pinned thing is the repository it reads.

## What it does

1. **Preflight** — checks the Windows build, 64-bit, free space and GitHub
   reachability, and reports whether the shell is elevated (it does not need to be).
2. **Resolve** — reads `nodejs.org/dist/index.json` for the newest LTS, probes
   EnterpriseDB for the newest portable PostgreSQL binaries, and reads the newest
   GitHub release of `Hiroshi0Nohara/fetch-tool`.
3. **Node.js** — unpacks the official portable zip into
   `%LOCALAPPDATA%\SourceReliquary\node`. No MSI, no PATH surgery, no elevation.
4. **PostgreSQL** — unpacks the portable binaries, `initdb`s a private cluster in
   `%LOCALAPPDATA%\SourceReliquary\pgdata` on port **55432** (so it cannot collide
   with a database you already run), generates a random password, and creates the
   `source_reliquary` database.
5. **Application** — downloads the resolved source archive, `npm ci`,
   `drizzle-kit push`, `next build`.
6. **Server** — starts `next start` on <http://127.0.0.1:3000>, waits for
   `/api/health`, and writes `Start-SourceReliquary.cmd` for later.
7. **Bundle** — requests the ZIP for the selected scope, saves it into your
   **Downloads** folder, verifies its SHA-256 against the server's own
   `X-Archive-SHA256` receipt, writes the `.sha256` sidecar, and opens Explorer
   with the file selected.

Everything lands inside `%LOCALAPPDATA%\SourceReliquary`:

```
node\        portable Node.js LTS
pgsql\       portable PostgreSQL binaries
pgdata\      the private cluster (delete with -Uninstall)
app\         the application source, .env.local, build output
logs\        postgres.log, app.out.log, app.err.log
```

## Options

| Option | Meaning |
| --- | --- |
| `-Scope primary` | **Default.** Only the original fifteen requested sources. Nothing from the extended corpus is mixed in. |
| `-Scope extended` | Only the deep-tier public-repository corpus. |
| `-Scope all` | Every catalogued source. |
| `-ReleaseTag latest` | **Default.** Resolve the newest GitHub release at run time. |
| `-ReleaseTag <tag>` | Pin a tag, e.g. `reliquary-2026.12.27`. `main` follows the default branch head. |
| `-DryRun` | Print every URL and path it would use, change nothing. |
| `-DatabaseUrl <url>` | Use an existing PostgreSQL instead of installing one (implies `-SkipDatabase`). |
| `-SkipDatabase` | Do not install PostgreSQL (requires `-DatabaseUrl`). |
| `-PostgresPackage <file>` | Pin the exact EnterpriseDB binaries zip, e.g. `postgresql-18.4-1-windows-x64-binaries.zip`, when HTTP probing is blocked by a proxy. |
| `-AppPort` / `-DbPort` | Change ports (defaults 3000 / 55432). |
| `-GitHubToken <pat>` | Raises the GitHub API rate limit and enables the private `onion-directory` path. Written to `.env.local` only. |
| `-NoBundle` | Install and start, but do not download a ZIP. |
| `-NoStart` | Install and build, but do not start the server. |
| `-Uninstall` | Stop PostgreSQL and the server, delete the install directory. |

Examples:

```powershell
.\Install-SourceReliquary.cmd -DryRun
.\Install-SourceReliquary.cmd -Scope extended
.\Install-SourceReliquary.cmd -Uninstall
```

## About the fifteen

`-Scope primary` recovers exactly fifteen sources: the private `onion-directory`
tree, Tor proposals 373 and 361, the Zenodo record and its five data parts, eight
arXiv papers, and three IACR ePrint papers. That requires this machine to reach
`github.com`, `api.github.com`, `gitlab.torproject.org`, `spec.torproject.org`,
`zenodo.org`, `arxiv.org` and `eprint.iacr.org`.

If your network blocks some of those hosts, the bundle is still produced — but
`provenance/UNRECOVERED.md` will name each blocked host and the socket error that
stopped it, and the manifest will record the outcome as `blocked` rather than
pretending the document does not exist. Nothing is ever substituted with a
summary, a snippet or a reconstructed PDF.

## Troubleshooting

- **SmartScreen/Defender**: the `.cmd` is unsigned. Choose **More info → Run anyway**.
  You can also audit `install.ps1` first — it is plain PowerShell, and `-DryRun`
  shows its full plan.
- **Execution policy**: the `.cmd` already passes `-ExecutionPolicy Bypass` for its
  single child process. If you run `install.ps1` yourself instead, use
  `powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1`.
- **TLS interception** (corporate proxy, some AV): Node will then fail every
  retrieval with `fetch failed` while browsers still work. Set
  `NODE_EXTRA_CA_CERTS` to the proxy's root certificate before starting the app;
  `Start-SourceReliquary.cmd` shows where to add it.
- **Port already in use**: re-run with `-AppPort 3100 -DbPort 55433`.
- **A blocked EnterpriseDB probe**: pass `-PostgresPackage postgresql-18.4-1-windows-x64-binaries.zip`
  (or whatever your proxy allows) directly.
- **Install log**: the console prints the transcript path under
  `%TEMP%\source-reliquary-install-*.log`; server logs live in the `logs` folder.

## Security posture

The server binds to `127.0.0.1` and authenticates nobody, by design: the app has
no user model. Do not expose the port to a LAN or the internet. PostgreSQL listens
on `127.0.0.1` only, with a random password stored in `app\.env.local` (untracked).
`-Uninstall` removes the cluster, the code, the logs and the launcher.
