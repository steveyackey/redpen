#!/usr/bin/env bash
# Fail when package.blood, flake.nix, src/cli.blood, .release-please-manifest.json, site/site.yaml and the newest entry of the changelog disagree on version.
set -euo pipefail

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT"

pkg=$(sed -n 's/^[[:space:]]*version: "\([^"]*\)".*/\1/p' package.blood | head -n 1)
cli=$(sed -n 's/.*CLI_VERSION: str = "\([^"]*\)".*/\1/p' src/cli.blood | head -n 1)
flake_versions=$(sed -n 's/^[[:space:]]*version = "\([^"]*\)".*/\1/p' flake.nix | sort -u)

if [ -z "$pkg" ] || [ -z "$cli" ] || [ -z "$flake_versions" ]; then
  printf 'check-versions: could not read versions (package=%s cli=%s flake=%s)\n' "$pkg" "$cli" "$flake_versions" >&2
  exit 1
fi
flake_count=$(sed -n 's/^[[:space:]]*version = "\([^"]*\)".*/\1/p' flake.nix | wc -l | tr -d ' ')
flake_unique=$(printf '%s\n' "$flake_versions" | wc -l | tr -d ' ')
if [ "$flake_count" -lt 2 ] || [ "$flake_unique" -ne 1 ] || [ "$pkg" != "$cli" ] || [ "$pkg" != "$flake_versions" ]; then
  printf 'check-versions: mismatch package.blood=%s cli=%s flake=%s\n' "$pkg" "$cli" "$flake_versions" >&2
  exit 1
fi
released=$(sed -n 's/.*"\.": "\([^"]*\)".*/\1/p' .release-please-manifest.json)
if [ "$released" != "$pkg" ]; then
  printf 'check-versions: mismatch package.blood=%s .release-please-manifest.json=%s\n' "$pkg" "$released" >&2
  exit 1
fi
docs=$(sed -n 's/^redpen: \([^ ]*\) # x-release-please-version$/\1/p' site/site.yaml)
if [ "$docs" != "$pkg" ]; then
  printf 'check-versions: mismatch package.blood=%s site/site.yaml=%s\n' "$pkg" "$docs" >&2
  exit 1
fi
changelog=site/content/docs/reference/changelog.md
newest=$(sed -n 's/^##* \[\{0,1\}\([0-9][0-9.]*\).*/\1/p' "$changelog" | head -n 1)
if [ "$newest" != "$pkg" ]; then
  printf 'check-versions: mismatch package.blood=%s %s=%s\n' "$pkg" "$changelog" "$newest" >&2
  exit 1
fi
printf 'versions ok: %s\n' "$pkg"
