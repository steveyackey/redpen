#!/bin/sh
# Test install.sh without the network: how it treats arguments, and what it installs.
# Stand-ins for curl fail when nothing may be downloaded, and hand out a "release" when something may.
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

# A release v9.8.7 behind the addresses that the installer may use. The API of GitHub refuses, as it does when
# many people ask from one network.
mkdir "$tmp/release" "$tmp/pack"
printf '#!/bin/sh\necho redpen 9.8.7\n' > "$tmp/pack/redpen"
tar -czf "$tmp/release/program" -C "$tmp/pack" redpen
if command -v sha256sum >/dev/null 2>&1; then sha256sum "$tmp/release/program"; else shasum -a 256 "$tmp/release/program"; fi > "$tmp/release/sum"
cat > "$tmp/bin/curl" <<EOF
#!/bin/sh
for a in "\$@"; do [ "\$last" != -o ] || to=\$a; last=\$a; done
echo "\$last" >> "$tmp/asked"
[ ! -e "$tmp/offline" ] || exit 6
case "\$last" in
  https://github.com/steveyackey/redpen/releases/latest) printf 'https://github.com/steveyackey/redpen/releases/tag/v9.8.7' ;;
  https://github.com/steveyackey/redpen/releases/download/v*.sha256) cat "$tmp/release/sum" > "\$to" ;;
  https://github.com/steveyackey/redpen/releases/download/v*) cat "$tmp/release/program" > "\$to" ;;
  *) echo 'curl: (22) The requested URL returned error: 403' >&2; exit 22 ;;
esac
EOF
# installs WHAT PATTERN: the installer works, and downloads from an address like PATTERN.
installs() {
  rm -rf "$tmp/dir" "$tmp/asked"
  said=$(run "$here/install.sh" 2>&1) || fail "$1: $said"
  [ "$("$tmp/dir/redpen")" = 'redpen 9.8.7' ] || fail "$1: the program is not there"
  grep -q "$2" "$tmp/asked" || fail "$1: it asked for $(cat "$tmp/asked")"
}
# refuses WHAT WORDS: the installer fails with WORDS, and installs nothing.
refuses() {
  rm -rf "$tmp/dir"; status=0
  said=$(run "$here/install.sh" 2>&1) || status=$?
  [ "$status" = 1 ] && [ ! -e "$tmp/dir" ] || fail "$1: exit code $status: $said"
  case "$said" in *"$2"*) ;; *) fail "$1 says: $said" ;; esac
}
installs 'the latest release' '/releases/download/v9\.8\.7/redpen-'
export REDPEN_VERSION=1.2.3
installs 'a release by its number' '/releases/download/v1\.2\.3/redpen-'
grep -q latest "$tmp/asked" && fail 'it looks for the latest release although it was given one'
unset REDPEN_VERSION
touch "$tmp/offline"
refuses 'no network' 'could not find out the latest redpen release'
rm "$tmp/offline"
printf '%064d  redpen\n' 0 > "$tmp/release/sum"
refuses 'a wrong checksum' 'checksum mismatch'
printf 'install.sh ok\n'
