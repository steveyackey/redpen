#!/usr/bin/env bash
# Build redpen-windows-x86_64.zip and its checksum. Runs in Git Bash on Windows, after
# .github/actions/blood-windows.
set -euo pipefail

ASSET=redpen-windows-x86_64.zip
blood pkg fetch
mkdir -p dist
blood build redpen.main --release -o dist/redpen.exe
dist/redpen.exe --version

readobj=$(command -v llvm-readobj || echo "/c/Program Files/LLVM/bin/llvm-readobj.exe")
imports=$("$readobj" --coff-imports dist/redpen.exe | sed -n 's/^ *Name: *//p')
printf '%s\n' "$imports"
if grep -qiE '^(vcruntime|msvcp|libomp)' <<<"$imports"; then
  echo "redpen.exe needs a library that Windows does not ship" >&2
  exit 1
fi

rm -f "$ASSET"
(cd dist && 7z a -tzip -mx=9 "../$ASSET" redpen.exe > /dev/null)
sha256sum "$ASSET" | sed 's/ \*/  /' > "$ASSET.sha256"
cat "$ASSET.sha256"
ls -l dist/redpen.exe "$ASSET"
