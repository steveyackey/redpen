#!/usr/bin/env bash
# sync-blood.sh — put the live components of the guide on components written in Blood into the docs site.
#
# site/blood/ has the files that the guide tells people to copy. This script runs its hooks and copies
# what they make into site/, where it is committed. So building the docs needs neither Blood's
# browser tools nor the network, and a problem with blood-web or SerumUI can't keep the docs from going online.
#
# Usage:
#   scripts/sync-blood.sh           make the files again
#   scripts/sync-blood.sh --check   exit 1 when the committed files are not what site/blood/ makes
#
# Needs Blood 0.0.30, wasm-ld (or its path in BLOOD_WASM_LD), and the network, so it is not part of
# scripts/check.sh. .github/workflows/blood-components.yml runs the check.

set -euo pipefail

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
case "${1:-}" in
  "") CHECK=0 ;;
  --check) CHECK=1 ;;
  *) printf 'Usage: scripts/sync-blood.sh [--check]\n' >&2; exit 2 ;;
esac

cd "$ROOT/site/blood"
blood run islands.main
blood run blood_ui.main
chmod -R u=rwX,go=rX static

MADE="static/islands static/blood-ui templates/partials/blood-ui.html
  templates/components/estimate.html templates/components/switches.html templates/components/particles.html"
stale=0
for path in $MADE; do
  if [ "$CHECK" = 1 ]; then
    diff -rq "$path" "$ROOT/site/$path" >&2 || stale=1
  else
    rm -rf "${ROOT:?}/site/$path"
    mkdir -p "$(dirname "$ROOT/site/$path")"
    cp -R "$path" "$ROOT/site/$path"
  fi
done
if [ "$stale" = 1 ]; then
  printf 'sync-blood: the live components in site/ are not what site/blood/ makes. Run scripts/sync-blood.sh and commit the result.\n' >&2
  exit 1
fi
printf 'Live components are in sync: site/blood/ -> site/static/, site/templates/.\n'
