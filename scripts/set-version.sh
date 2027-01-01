#!/usr/bin/env bash
# Bump the redpen version everywhere it is tracked. release-please does this for a release, by the
# x-release-please-version comments; this script is for tests.
set -euo pipefail

V="${1:-}"
if ! printf '%s\n' "$V" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$'; then
  printf 'set-version: expected a SemVer version, got: %s\n' "$V" >&2
  exit 2
fi

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT"

V="$V" perl -pi -e 's/(version:\s*")[^"]+(")/${1}$ENV{V}$2/' package.blood
V="$V" perl -pi -e 's/(^[[:space:]]*version = ")[^"]+(";)/${1}$ENV{V}$2/' flake.nix
V="$V" perl -pi -e 's/(pub const CLI_VERSION: str = ")[^"]+(")/${1}$ENV{V}$2/' src/cli.blood
V="$V" perl -pi -e 's/^(redpen: )\S+/${1}$ENV{V}/' site/site.yaml

printf 'set-version: redpen -> %s\n' "$V"
