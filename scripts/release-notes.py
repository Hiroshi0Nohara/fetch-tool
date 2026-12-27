#!/usr/bin/env python3
"""Generate release notes from a Source Reliquary bundle.

Every line comes from the archive's own manifest, so a published release cannot
claim more than the run recorded.
"""
import json
import os
import sys
import zipfile

zip_path, notes_path, sha, stamp, asset_mode = sys.argv[1:6]
with zipfile.ZipFile(zip_path) as archive:
    manifest = json.loads(archive.read("provenance/manifest.json"))
    tiers_md = archive.read("provenance/TIERS.md").decode("utf-8")
    unrecovered = archive.read("provenance/UNRECOVERED.md").decode("utf-8")

run = manifest["run"]
bundle = manifest.get("bundle", {})
scope = bundle.get("scope", "unknown")
sources = manifest["sources"]
recovered = [s for s in sources if s["outcome"] == "recovered"]
blocked = [s for s in sources if s["outcome"] != "recovered"]

lines = []
lines.append("## Source Reliquary bundle")
lines.append("")
lines.append(f"Recovery run `{run['id']}`, exported {stamp}.")
lines.append("")
lines.append(f"**Bundle scope: `{scope}`** — {bundle.get('includedSources', '?')} source(s) in scope, {bundle.get('excludedSources', '?')} catalogued source(s) deliberately excluded and therefore not reported as failures.")
lines.append("")
lines.append(f"- Sources in scope: **{manifest['totals']['catalogSources']}** of {manifest['totals'].get('catalogTotal', manifest['totals']['catalogSources'])} catalogued, across **{manifest['totals']['tiers']} depth tiers**")
lines.append(f"- Recovered: **{run['recovered']}** · partial: **{run['partial']}** · blocked: **{run['blocked']}**")
lines.append(f"- Files in archive: **{manifest['totals']['files']}** · payload bytes: **{manifest['totals']['recoveredBytes']}**")
lines.append(f"- ZIP SHA-256: `{sha}` (a matching `.sha256` sidecar is published beside the ZIP)")
lines.append("")
lines.append("### What is inside")
lines.append("")
lines.append("- `sources/<catalog-id>/…` — recovered payloads only, grouped by catalog id")
lines.append("- `provenance/manifest.json` — per-file origin, SHA-256, Git object hash, pin, outcome, diagnostic")
lines.append("- `provenance/SHA256SUMS.txt` — verify from the archive root with `sha256sum -c`")
lines.append("- `provenance/TIERS.md` — the 1→10 depth ladder and why each entry sits where it does")
lines.append("- `provenance/ATTRIBUTION.md` — publisher, licence and pin for every redistributed source")
lines.append("- `provenance/UNRECOVERED.md` — honest list of what did not arrive and what would fix it")
lines.append("")
lines.append("### Recovered sources")
lines.append("")
for source in recovered:
    files = len(source["artifacts"])
    lines.append(f"- T{source['tier']} · `{source['id']}` — {source['title']} ({files} file{'s' if files != 1 else ''})")
lines.append("")
if blocked:
    lines.append("### Not recovered in this run")
    lines.append("")
    for source in blocked:
        diagnostic = str(source["diagnostic"]).replace("\n", " ")[:220]
        lines.append(f"- T{source['tier']} · `{source['id']}` — outcome `{source['outcome']}`: {diagnostic}")
    lines.append("")
    lines.append("A blocked source is reported, never substituted. The archive is a record of what the recovering host could actually reach at run time; it is not evidence that an unreachable source does not exist.")
    lines.append("")
if asset_mode == "repo":
    asset_name = zip_path.split("/")[-1]
    lines.append("### Where the bundle is attached")
    lines.append("")
    lines.append(f"GitHub's release-asset upload endpoint (`uploads.github.com`) was not reachable from the recovering host, so the bundle is committed to this repository instead: `releases/{asset_name}` (plus `releases/{asset_name}.sha256`). This release is tagged on that commit, so its own auto-generated **Source code (zip)** / **Source code (tar.gz)** downloads contain the bundle. The notes state this explicitly rather than implying an attached asset that does not exist.")
    lines.append("")
lines.append("### Verification")
lines.append("")
lines.append("```bash")
lines.append(f"sha256sum {zip_path.split('/')[-1]}   # compare with the value above")
lines.append("unzip -q source-reliquary-*.zip -d reliquary && cd reliquary")
lines.append("sha256sum -c provenance/SHA256SUMS.txt")
lines.append("```")
lines.append("")
lines.append("Every GitHub payload was checked against its Git object hash, so each pinned file reproduces the object the API advertised. That is an integrity claim about the bytes, not an endorsement of the code or a claim that any paper is correct.")
lines.append("")
lines.append("<details><summary>Depth ladder in this bundle</summary>")
lines.append("")
lines.append(tiers_md.strip())
lines.append("")
lines.append("</details>")
lines.append("")
extra_path = os.environ.get("NOTES_EXTRA")
if extra_path and os.path.exists(extra_path):
    lines.append("")
    lines.append(open(extra_path, encoding="utf-8").read().strip())
    lines.append("")

open(notes_path, "w", encoding="utf-8").write("\n".join(lines))
