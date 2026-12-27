# Published bundles

This directory holds Source Reliquary ZIP bundles exactly as they were published,
plus the SHA-256 sidecar written at export time.

A bundle here is not a claim that every catalogued source was retrieved. Read
`provenance/UNRECOVERED.md` inside the archive: it is generated from the recorded
run and lists what did not arrive, with the transport or access diagnostic that
stopped it.

Regenerate a bundle against a running instance with:

```bash
npm run release:reliquary           # export only
npm run release:reliquary:publish   # export and publish
```

Why the ZIP lives in Git rather than only as a release asset: GitHub's release
asset upload endpoint is `uploads.github.com`, which some recovery hosts cannot
reach even when `github.com` and `api.github.com` are reachable. `ASSET_MODE=repo`
commits the bundle and tags that commit, so the release's own source archives
contain it. `ASSET_MODE=upload` (the default) attaches the ZIP directly when that
endpoint is available.
