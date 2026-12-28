#!/usr/bin/env bash
# Collect what docker/Dockerfile copies: the Linux binaries of a release, checked against their
# SHA-256, and the entrypoint. Needs gh.
# Usage: scripts/docker-context.sh TAG DIR
set -euo pipefail
tag=$1
dir=$2
[[ $tag =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "not a release tag: $tag" >&2; exit 1; }
root=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$dir"
cp "$root/docker/entrypoint.sh" "$dir/"
cd "$dir"
for pair in x86_64:amd64 aarch64:arm64; do
  asset=redpen-linux-${pair%%:*}.tar.gz
  gh release download "$tag" --repo steveyackey/redpen --pattern "$asset" --pattern "$asset.sha256" --clobber
  if command -v sha256sum >/dev/null; then sha256sum -c "$asset.sha256"; else shasum -a 256 -c "$asset.sha256"; fi
  mkdir -p "${pair##*:}"
  tar -xzf "$asset" -C "${pair##*:}" redpen
  rm "$asset" "$asset.sha256"
done
