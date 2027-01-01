#!/bin/sh
# Make _web/redpen.wasm. Needs blood, and wasm-ld of LLVM 21 or newer: WASM_LD says where it is.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
tools=$(mktemp -d)
trap 'rm -rf "$tools"' EXIT
# The three functions that JavaScript provides are not there when redpen is linked. As a flag in
# package.blood this would break the normal build.
printf '#!/bin/sh\nexec %s --allow-undefined "$@"\n' "${WASM_LD:-$(command -v wasm-ld)}" > "$tools/wasm-ld"
chmod +x "$tools/wasm-ld"
cd "$here/../.."
BLOOD_WASM_LD="$tools/wasm-ld" blood build redpen --target wasm32-unknown-unknown --emit cdylib --release --opt z -o "$here/_web/redpen.wasm"
