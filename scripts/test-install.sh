#!/bin/sh
# Test how install.sh treats arguments: it explains itself or refuses, and installs nothing.
# A stand-in for curl fails the test, so nothing is downloaded.
set -eu
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/redpen-test-install.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
fail() { printf 'test-install: %s\n' "$*" >&2; exit 1; }

mkdir "$tmp/bin"
printf '#!/bin/sh\necho called > "%s/downloaded"\nexit 1\n' "$tmp" > "$tmp/bin/curl"
chmod 755 "$tmp/bin/curl"
run() { HOME="$tmp/home" REDPEN_INSTALL_DIR="$tmp/dir" PATH="$tmp/bin:$PATH" sh "$@"; }

for flag in --help -h; do
  run "$here/install.sh" "$flag" | grep -q '^Usage: ' || fail "$flag does not explain the installer"
done
run -s -- --help < "$here/install.sh" | grep -q '^Usage: ' || fail "--help does not work through a pipe"
status=0
said=$(run "$here/install.sh" --nonsense 2>&1) || status=$?
[ "$status" = 2 ] || fail "an unknown argument exited with $status"
case "$said" in *"unknown argument: --nonsense"*) ;; *) fail "an unknown argument says: $said" ;; esac
[ ! -e "$tmp/downloaded" ] && [ ! -e "$tmp/dir" ] && [ ! -e "$tmp/home" ] || fail "something was downloaded or installed"
printf 'install.sh ok\n'
