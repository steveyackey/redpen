#!/usr/bin/env bash
# Fast validation gate for redpen: sync checks, Blood check/test/lint, and
# fresh example builds + audits in temporary directories.
#
# Usage:
#   scripts/check.sh           run everything
#   scripts/check.sh --quick   skip building/auditing the example sites
#   scripts/check.sh -h        show help
#
# Runs inside the Nix dev shell; if `blood` is not on PATH, it re-execs itself
# through `nix develop -c`.

set -euo pipefail

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT"

QUICK=0
usage() {
  cat <<'EOF'
Usage: scripts/check.sh [--quick]

Fast gate for the redpen repository:
  1. scripts/sync-skill.sh --check
  2. scripts/sync-theme.sh --check
  3. scripts/sync-editor.sh --check
  4. scripts/sync-history.sh --check, and a test of that check (needs the release tags)
  5. scripts/check-versions.sh
  6. scripts/test-install.sh (what the installer does with arguments)
  7. the stylesheets use their tokens (needs node)
  8. blood check
  9. blood test
 10. blood lint
 11. build + audit examples/blog, examples/docs, and site/ into temp dirs (unless --quick)
 12. check that the search page and `redpen search` rank alike (needs node; unless --quick)

Options:
  --quick     skip the example builds/audits
  -h, --help  show this help
EOF
}

for arg in "$@"; do
  case "$arg" in
    --quick) QUICK=1 ;;
    -h|--help) usage; exit 0 ;;
    *) printf 'check: unknown option: %s (try --help)\n' "$arg" >&2; exit 2 ;;
  esac
done

if ! command -v blood >/dev/null 2>&1; then
  if command -v nix >/dev/null 2>&1; then
    exec nix develop -c "$ROOT/scripts/check.sh" "$@"
  fi
  printf 'check: blood is not on PATH; run inside `nix develop`\n' >&2
  exit 2
fi

step() { printf '==> %s\n' "$1"; }

step "sync-skill --check"
scripts/sync-skill.sh --check

step "sync-theme --check"
scripts/sync-theme.sh --check

step "sync-editor --check"
scripts/sync-editor.sh --check

step "sync-history --check"
scripts/sync-history.sh --check
scripts/test-history.sh

step "versions"
scripts/check-versions.sh

step "installer arguments"
scripts/test-install.sh

if command -v node >/dev/null 2>&1; then
  step "design tokens"
  node scripts/check-design.mjs - styles
fi

step "blood check"
blood check

step "blood test"
blood test

step "blood lint"
blood lint

if [ "$QUICK" -eq 0 ]; then
  TMP=$(mktemp -d "${TMPDIR:-/tmp}/redpen-check.XXXXXX")
  trap 'rm -rf "$TMP"' EXIT
  for example in examples/blog examples/docs site; do
    name=$(basename "$example")
    out="$TMP/$name"
    step "build + audit $example"
    blood run -- build "$example" -o "$out" >/dev/null
    # The blog shows every Markdown feature, bare links included, so warnings may stay there.
    if [ "$name" = blog ]; then strict=""; else strict="--strict"; fi
    blood run -- audit "$example" -o "$out" $strict
  done
  if command -v node >/dev/null 2>&1; then
    step "links in the Markdown copies"
    node scripts/check-copies.mjs "$TMP/blog" "$TMP/docs" "$TMP/site"
    step "search order: browser vs redpen search"
    blood build -o "$TMP/redpen" >/dev/null
    node scripts/check-search.mjs site "$TMP/site" "$TMP/redpen"
  fi
fi

printf 'check ok\n'
