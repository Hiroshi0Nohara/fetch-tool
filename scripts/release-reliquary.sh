#!/usr/bin/env bash
# Run a full recovery against a live Source Reliquary instance, save the ZIP,
# verify it against the server's own SHA-256 receipt, and optionally publish it
# as a GitHub release asset.
#
# Usage:
#   scripts/release-reliquary.sh                 # export only
#   scripts/release-reliquary.sh --publish       # export and create a GitHub release
#   BASE_URL=... TAG=... scripts/release-reliquary.sh --publish
#   SCOPE=primary|extended|all (default primary: the original fifteen sources)
#
# ASSET_MODE controls how the bundle reaches the release:
#   upload (default) — attach the ZIP as a release asset (needs uploads.github.com)
#   repo             — commit the ZIP into releases/ and tag that commit, for hosts
#                      whose egress allows github.com but blocks uploads.github.com.
#                      The release then carries the bundle inside its own source
#                      archive, and the notes say so instead of implying an asset.
#
# The script never invents outcomes: the release notes it writes are derived from
# the run recorded in PostgreSQL, including blocked sources.
set -euo pipefail

BASE_URL="${BASE_URL:-http://127.0.0.1:3000}"
SCOPE="${SCOPE:-primary}"
REPO_SLUG="${REPO_SLUG:-Hiroshi0Nohara/fetch-tool}"
OUT_DIR="${OUT_DIR:-releases}"
ASSET_MODE="${ASSET_MODE:-upload}"
PUBLISH=0
for arg in "$@"; do
  case "$arg" in
    --publish) PUBLISH=1 ;;
    *) echo "unknown argument: $arg" >&2; exit 2 ;;
  esac
done

command -v curl >/dev/null || { echo "curl is required" >&2; exit 1; }
command -v python3 >/dev/null || { echo "python3 is required" >&2; exit 1; }

echo "== health =="
health="$(curl -fsS --max-time 30 "$BASE_URL/api/health")"
echo "$health"
case "$health" in
  *'"ok":true'*) ;;
  *) echo "database is not ready; apply the Drizzle schema first" >&2; exit 1 ;;
esac

mkdir -p "$OUT_DIR"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

echo "== running recovery (scope: $SCOPE) — this performs live network retrieval =="
curl -fsS -L --max-time 900 \
  -D "$work/headers.txt" \
  -o "$work/bundle.zip" \
  "$BASE_URL/api/download?scope=$SCOPE"

header_sha="$(grep -i '^x-archive-sha256:' "$work/headers.txt" | tr -d '\r' | awk '{print $2}' | tail -1)"
file_sha="$(sha256sum "$work/bundle.zip" | awk '{print $1}')"
echo "server receipt : ${header_sha:-<missing>}"
echo "local sha256   : $file_sha"
if [ -n "$header_sha" ] && [ "$header_sha" != "$file_sha" ]; then
  echo "archive hash does not match the server receipt; refusing to publish" >&2
  exit 1
fi

name="source-reliquary-${SCOPE}-${stamp}.zip"
cp "$work/bundle.zip" "$OUT_DIR/$name"
printf '%s  %s\n' "$file_sha" "$name" > "$OUT_DIR/$name.sha256"

echo "== extracting manifest summary =="
python3 - "$OUT_DIR/$name" <<'PY'
import json, sys, zipfile

path = sys.argv[1]
with zipfile.ZipFile(path) as archive:
    manifest = json.loads(archive.read("provenance/manifest.json"))
    names = archive.namelist()

run = manifest["run"]
bundle = manifest.get("bundle", {})
print(f"scope={bundle.get('scope', 'unknown')}  included={bundle.get('includedSources')}  excluded={bundle.get('excludedSources')}")
print(f"run {run['id']}  status={run['status']}  requested={run['requested']}")
print(f"recovered={run['recovered']} partial={run['partial']} blocked={run['blocked']}")
print(f"files={manifest['totals']['files']} bytes={manifest['totals']['recoveredBytes']}")
print(f"tiers={manifest['totals'].get('tiers')}  catalog={manifest['totals']['catalogSources']}")
print("provenance entries:", ", ".join(sorted(n for n in names if n.startswith("provenance/"))))
PY

if [ "$PUBLISH" -eq 1 ]; then
  command -v gh >/dev/null || { echo "gh is required for --publish" >&2; exit 1; }
  tag="${TAG:-reliquary-$(date -u +%Y.%m.%d)}"
  notes="$work/notes.md"
  python3 scripts/release-notes.py "$OUT_DIR/$name" "$notes" "$file_sha" "$stamp" "$ASSET_MODE"
  echo "== publishing GitHub release $tag (asset mode: $ASSET_MODE) =="
  if [ "$ASSET_MODE" = "repo" ]; then
    git add -f "$OUT_DIR/$name" "$OUT_DIR/$name.sha256" "$OUT_DIR/README.md" 2>/dev/null || true
    if git diff --cached --quiet; then
      echo "nothing new to commit for the bundle" >&2
    else
      git commit -m "release: publish Source Reliquary bundle $stamp" >/dev/null
    fi
    git push origin HEAD
    if git rev-parse -q --verify "refs/tags/$tag" >/dev/null; then
      echo "tag $tag already exists locally" >&2
    else
      git tag -a "$tag" -m "Source Reliquary bundle $stamp ($file_sha)"
      git push origin "$tag"
    fi
  fi
  if gh release view "$tag" --repo "$REPO_SLUG" >/dev/null 2>&1; then
    if [ "$ASSET_MODE" = "upload" ]; then
      gh release upload "$tag" "$OUT_DIR/$name" "$OUT_DIR/$name.sha256" --repo "$REPO_SLUG" --clobber
    else
      gh release edit "$tag" --repo "$REPO_SLUG" --notes-file "$work/notes.md"
    fi
  elif [ "$ASSET_MODE" = "upload" ]; then
    gh release create "$tag" "$OUT_DIR/$name" "$OUT_DIR/$name.sha256" \
      --repo "$REPO_SLUG" \
      --title "Source Reliquary bundle · $stamp" \
      --notes-file "$work/notes.md"
  else
    gh release create "$tag" \
      --repo "$REPO_SLUG" \
      --title "Source Reliquary bundle · $stamp" \
      --notes-file "$work/notes.md" \
      --verify-tag
  fi
  echo "release: $(gh release view "$tag" --repo "$REPO_SLUG" --json url --jq .url)"
fi

echo "== done =="
echo "archive: $OUT_DIR/$name"
echo "sha256 : $file_sha"
