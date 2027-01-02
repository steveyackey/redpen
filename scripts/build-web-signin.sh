#!/usr/bin/env bash
# build-web-signin.sh — put the sign-in of the editor for browsers together, a Cloudflare Worker written in Blood.
#
# Usage:
#   scripts/build-web-signin.sh OUT     write the folder that wrangler deploys to OUT
#
# The editor itself goes in OUT/web: scripts/build-web-editor.sh OUT/web. Needs blood, git, and the network.
set -euo pipefail

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
[ $# -eq 1 ] || { printf 'Usage: scripts/build-web-signin.sh OUT\n' >&2; exit 2; }
mkdir -p "$1"
OUT=$(CDPATH= cd -- "$1" && pwd)
cd "$ROOT/web/signin"

WASM_LD=${WASM_LD:-$(nix build --accept-flake-config --no-link --print-out-paths --inputs-from "$ROOT" nixpkgs#llvmPackages_21.lld)/bin/wasm-ld}
blood pkg fetch
BLOOD_WASM_LD=$WASM_LD blood build signin.bw_worker_call -o "$OUT/signin.wasm" --emit cdylib --target wasm32-unknown-unknown --opt z --lto full

# The JavaScript around it comes from the same commit of blood-web as the Blood packages.
REV=$(sed -n 's/.*rev: "\([0-9a-f]*\)".*/\1/p' package.blood | sort -u)
[ "$(printf '%s\n' "$REV" | wc -l)" -eq 1 ] || { printf 'error: package.blood names more than one commit of blood-web\n' >&2; exit 1; }
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
git -C "$TMP" init -q
git -C "$TMP" fetch -q --depth 1 https://github.com/anomalyco/blood-web.git "$REV"
git -C "$TMP" show FETCH_HEAD:js/blood-worker.min.js > "$OUT/blood-worker.min.js"
cp worker.js git.js wrangler.toml "$OUT"
printf 'the sign-in is in %s\n' "$OUT"
