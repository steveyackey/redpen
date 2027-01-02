#!/usr/bin/env bash
# Run the checks of the editor that matter most in Firefox or in WebKit, the engine of Safari.
#   nix develop .#browsers -c scripts/check-engines.sh path/to/redpen firefox|webkit [check...]
set -euo pipefail
cd "$(dirname "$0")/.."
program=$(realpath "${1:?path/to/redpen}")
export ENGINE=${2:?firefox or webkit}
shift 2
[ $# -gt 0 ] || set -- browsers start phone vault editor fields images links translations code
logs=$(mktemp -d)
trap 'rm -rf "$logs"' EXIT
one() {
  local start=$SECONDS state=ok
  # The cases of this one are written for Playwright's own Firefox.
  if [ "$1" = browsers ]; then node scripts/check-browsers.mjs "$program" "$ENGINE"; else node "scripts/check-$1.mjs" "$program"; fi > "$logs/$1" 2>&1 || state=failed
  echo "$ENGINE $1: $state, $((SECONDS - start)) s"
  [ "$state" = ok ] || { sed 's/^/    /' "$logs/$1"; return 1; }
}
export -f one
export program logs
printf '%s\n' "$@" | xargs -P 3 -I{} bash -c 'one {}'
