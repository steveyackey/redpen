#!/usr/bin/env bash
# build-web-editor.sh — put the editor for browsers together: the files of web/ and redpen as WebAssembly.
#
# Usage:
#   scripts/build-web-editor.sh OUT     write the folder that goes on the web to OUT
#
# Needs blood, and wasm-ld of LLVM 21 or newer: WASM_LD says where, or else Nix gets it.
set -euo pipefail

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
[ $# -eq 1 ] || { printf 'Usage: scripts/build-web-editor.sh OUT\n' >&2; exit 2; }
mkdir -p "$1"
OUT=$(CDPATH= cd -- "$1" && pwd)
cd "$ROOT"

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
WASM_LD=${WASM_LD:-$(nix build --accept-flake-config --no-link --print-out-paths --inputs-from . nixpkgs#llvmPackages_21.lld)/bin/wasm-ld}
# JavaScript provides three functions that are missing when redpen is linked. As a flag in package.blood, this
# would break the normal build.
printf '#!/bin/sh\nexec "%s" --allow-undefined "$@"\n' "$WASM_LD" > "$TMP/wasm-ld"
chmod +x "$TMP/wasm-ld"
BLOOD_WASM_LD="$TMP/wasm-ld" blood build redpen --target wasm32-unknown-unknown --emit cdylib --release --opt z -o "$TMP/redpen.wasm"

cp -R web/_web web/index.html web/_headers "$OUT"
# The pen and the icon are those of the website.
cp site/static/pen.svg site/static/favicon.svg "$OUT/_web"
cp "$TMP/redpen.wasm" "$OUT/_web/redpen.wasm"
# The browser takes a new version when this name changes.
BUILD=$(cat web/sw.js "$OUT"/_web/* "$OUT/_headers" | (sha256sum 2>/dev/null || shasum -a 256) | cut -c1-16)
SUMS=
# Without the page itself: Cloudflare may add to it, and the editor must work then too.
for name in start.css start.js pen.svg favicon.svg edit.js redpen.wasm; do
  SUMS="$SUMS'/_web/$name': 'sha256-$(openssl dgst -sha256 -binary "$OUT/_web/$name" | openssl base64 -A)', "
done
sed "s/^const BUILD = .*/const BUILD = '$BUILD';/; s|^const SUMS = .*|const SUMS = { $SUMS};|" web/sw.js > "$OUT/sw.js"
printf 'the editor for browsers is in %s\n' "$OUT"
