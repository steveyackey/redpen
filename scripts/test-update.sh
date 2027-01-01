#!/usr/bin/env bash
# Test `redpen update` from the download to `--undo`, with two real programs: the given one, and one
# built from the same source with the next version. A stand-in for curl hands out the "release", so
# nothing uses the network. The parts that need no second program are in scripts/smoke.sh and the unit tests.
# Usage: scripts/test-update.sh path/to/redpen   (needs blood, git with the release tags, and Linux)
set -euo pipefail

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
BUILT=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
WORK=$(mktemp -d "${TMPDIR:-/tmp}/redpen-test-update.XXXXXX")
trap 'chmod -R u+w "$WORK" 2> /dev/null || true; rm -rf "$WORK"' EXIT
fail() { printf 'test-update: %s\n' "$1" >&2; for f in "$WORK"/out "$WORK"/err; do [ ! -s "$f" ] || { echo "--- $(basename "$f")"; cat "$f"; } >&2; done; exit 1; }

FROM=$(sed -n 's/.*CLI_VERSION: str = "\(.*\)".*/\1/p' "$ROOT/src/cli.blood")
MINOR=${FROM#*.}
TO="${FROM%%.*}.$((${MINOR%%.*} + 1)).0"
case "$(uname -m)" in aarch64|arm64) ASSET=redpen-linux-aarch64.tar.gz ;; *) ASSET=redpen-linux-x86_64.tar.gz ;; esac

# The next release.
mkdir -p "$WORK/next/scripts" "$WORK/release" "$WORK/new" "$WORK/bin" "$WORK/tmp" "$WORK/fake"
cp -r "$ROOT/src" "$ROOT/package.blood" "$ROOT/package.lock" "$ROOT/flake.nix" "$WORK/next/"
mkdir "$WORK/next/site" && cp "$ROOT/site/site.yaml" "$WORK/next/site/"
cp "$ROOT/scripts/set-version.sh" "$WORK/next/scripts/"
(cd "$WORK/next" && scripts/set-version.sh "$TO" && blood build -o "$WORK/new/redpen") > "$WORK/out" 2>&1 || fail "the next version was not built"
[ "$("$WORK/new/redpen" --version | grep -o "$TO")" = "$TO" ] || fail "the next version does not say $TO"

# release FILE: publish FILE as the program of the next release, with its checksum.
release() {
  rm -rf "$WORK/pack" && mkdir "$WORK/pack" && cp "$1" "$WORK/pack/redpen" && chmod 755 "$WORK/pack/redpen"
  tar -czf "$WORK/release/$ASSET" -C "$WORK/pack" redpen
  (cd "$WORK/release" && sha256sum "$ASSET" > "$ASSET.sha256")
}
cat > "$WORK/fake/curl" <<EOF
#!/bin/sh
[ ! -e "$WORK/offline" ] || { echo "curl: (6) Could not resolve host" >&2; exit 6; }
to=/dev/stdout
for a in "\$@"; do case "\$a" in -I|-IL) head=\$a ;; esac; [ "\$last" != -o ] || to=\$a; last=\$a; done
echo "\$last" >> "$WORK/asked"
file="$WORK/release/\$(basename "\$last")"
case "\$last" in
  https://github.com/steveyackey/redpen/releases/latest) printf 'https://github.com/steveyackey/redpen/releases/tag/v$TO'; exit 0 ;;
  https://github.com/steveyackey/redpen/releases/download/v$TO/*)
    # A file leads to a storage that answers only downloads.
    [ "\$head" != -IL ] || { echo "curl: (22) The requested URL returned error: 401" >&2; exit 22; }
    [ ! -e "$WORK/busy" ] || { echo "curl: (22) The requested URL returned error: 429" >&2; exit 22; }
    [ ! -e "\$file" ] || { [ -n "\$head" ] || cat "\$file" > "\$to"; exit 0; }
    echo "curl: (22) The requested URL returned error: 404" >&2; exit 22 ;;
esac
# Also what the API of GitHub says when many people ask from one network.
echo "curl: (22) The requested URL returned error: 403" >&2; exit 22
EOF
chmod 755 "$WORK/fake/curl"

# The 404 page of the first releases, exactly as src/history_embed.blood has it.
printf '%s' '{% extends "base.html" %}
{% block title %}Page not found · {{ site.title }}{% endblock %}
{% block content %}
<section class="not-found">
<p class="code">404</p>
<h1>Page not found</h1>
<p>{{ page.description }}</p>
<p><a href="/">Go home</a></p>
</section>
{% endblock %}' > "$WORK/404.old"
EDITED=templates/partials/icon.html

BIN=$WORK/bin/redpen
SITE="$WORK/my site"
run() { code=0; TMPDIR="$WORK/tmp" PATH="$WORK/fake:$PATH" "$BIN" update "$@" > "$WORK/out" 2> "$WORK/err" < /dev/null || code=$?; }
# answer WORD ARGS...: run in a terminal, and answer the question.
answer() {
  local word=$1; shift; code=0
  printf '%s\n' "$word" | TMPDIR="$WORK/tmp" PATH="$WORK/fake:$PATH" SHELL=/bin/sh script -qec "'$BIN' update $*" /dev/null > "$WORK/out" 2> "$WORK/err" || code=$?
}
says() { grep -qF -- "$1" "$WORK/out" "$WORK/err" || fail "it does not say: $1"; }
# A site of the program that is installed, with one template from an older release, and an edited one.
fresh() {
  rm -rf "$SITE" "$WORK/asked"
  cp "$BUILT" "$BIN"
  "$BIN" new "$SITE" > /dev/null
  cp "$WORK/404.old" "$SITE/templates/404.html"
  { git -C "$ROOT" show "v0.17.0:theme/$EDITED"; echo '<!-- mine -->'; } > "$SITE/$EDITED"
  rm -rf "$WORK/was" && cp -r "$SITE" "$WORK/was"
}
same_site() { diff -r -x .redpen-trash "$SITE" "$WORK/was" > "$WORK/err" || fail "$1: the site changed"; }
same_program() { cmp -s "$BIN" "$BUILT" || fail "$1: the program changed"; }
no_leftovers() {
  [ "$(ls -A "$WORK/bin")" = redpen ] || fail "$1: left beside the program: $(ls -A "$WORK/bin")"
  [ -z "$(ls -A "$WORK/tmp")" ] || fail "$1: left in the temporary folder: $(ls -A "$WORK/tmp")"
}
untouched() { same_site "$1"; same_program "$1"; [ ! -e "$SITE/.redpen-trash/last-update.json" ] || fail "$1: there is a record"; no_leftovers "$1"; }
updated() {
  cmp -s "$BIN" "$WORK/new/redpen" || fail "$1: the program is not the new one"
  grep -qx "redpen: $TO" "$SITE/site.yaml" || fail "$1: site.yaml does not say $TO"
  ! cmp -s "$SITE/templates/404.html" "$WORK/was/templates/404.html" || fail "$1: the 404 page is the old one"
  cmp -s "$SITE/$EDITED" "$WORK/was/$EDITED" || fail "$1: an edited template changed"
  no_leftovers "$1"
}

echo "== look, no, yes, undo"
release "$WORK/new/redpen"
fresh
run "$SITE" --check
[ "$code" = 0 ] || fail "--check exits with $code"
says "redpen $FROM -> $TO"; says "site.yaml says redpen: $TO instead of $FROM"; says "An older redpen may not build this site then"; says "$EDITED, because you edited it"
untouched "--check"
run "$SITE" --check --json
[ "$(wc -l < "$WORK/out")" = 1 ] && [ ! -s "$WORK/err" ] || fail "--json prints more than one line"
says '"update_available":true'; says "\"latest\":\"$TO\""; says '"path":"templates/404.html"'
untouched "--check --json"
for word in n '' nonsense; do answer "$word" "'$SITE'"; [ "$code" = 0 ] || fail "a no exits with $code"; says "Update redpen and this site? [y/N]"; says "Nothing was changed"; untouched "the answer '$word'"; done
answer y "'$SITE'"
[ "$code" = 0 ] || fail "a yes exits with $code"
says "Updated redpen $FROM -> $TO"; says "Updated this site"
updated "a yes"
"$BIN" build "$SITE" -o "$WORK/public" > /dev/null || fail "the updated site does not build"
run "$SITE" --yes
says "up to date"; updated "a second update"
run "$SITE" --undo
[ "$code" = 0 ] || fail "--undo exits with $code"
same_site "--undo"; no_leftovers "--undo"

echo "== only the program, where nobody can answer"
fresh; run "$SITE"
[ "$code" = 0 ] && cmp -s "$BIN" "$WORK/new/redpen" || fail "the program was not updated"
says "redpen update --yes"; same_site "no terminal"; no_leftovers "no terminal"
fresh; code=0
(cd "$SITE" && TMPDIR="$WORK/tmp" PATH="$WORK/fake:$PATH" "$BIN" update --json) > "$WORK/out" 2> "$WORK/err" < /dev/null || code=$?
[ "$code" = 0 ] || fail "--json exits with $code"
says "\"from\":\"$FROM\""; says "\"to\":\"$TO\""; says '"updated":true'; same_site "--json alone"; no_leftovers "--json alone"
fresh; run "$SITE" --yes --json
[ "$code" = 0 ] && [ "$(wc -l < "$WORK/out")" = 1 ] || fail "--yes --json exits with $code"
says "\"from\":\"$FROM\""; says '"updated":true'; updated "--yes --json"

echo "== downloads that are not right"
for how in "--yes" "" "--check"; do
  fresh; rm -f "$WORK/ran"
  printf '#!/bin/sh\necho ran >> "%s/ran"\n' "$WORK" > "$WORK/bad"
  release "$WORK/bad"
  printf '%064d  %s\n' 0 "$ASSET" > "$WORK/release/$ASSET.sha256"
  run "$SITE" $how
  [ "$code" = 1 ] || fail "a wrong checksum exits with $code"
  says "checksum"; untouched "a wrong checksum"
  [ ! -e "$WORK/ran" ] || fail "a program with a wrong checksum ran"
done
printf 'no program' > "$WORK/bad"; release "$WORK/bad"
fresh; run "$SITE" --yes
[ "$code" = 1 ] || fail "a new program that does not start exits with $code"
says "nothing was changed"; untouched "a new program that does not start"
printf '#!/bin/sh\nexit 3\n' > "$WORK/bad"; release "$WORK/bad"
fresh; run "$SITE" --yes
[ "$code" = 3 ] || fail "a new program that fails exits with $code"
untouched "a new program that fails"
release "$WORK/new/redpen"
touch "$WORK/offline"
fresh; run "$SITE" --yes
[ "$code" = 0 ] || fail "without the network, it exits with $code"
says "Could not look for a newer redpen"; says "Updated this site"; same_program "offline"; no_leftovers "offline"
fresh; run "$SITE"
[ "$code" = 1 ] || fail "without the network and a terminal, it exits with $code"
untouched "offline without a terminal"
rm "$WORK/offline"
fresh; mv "$WORK/fake/curl" "$WORK/curl"
code=0; mkdir -p "$WORK/none"; TMPDIR="$WORK/tmp" PATH="$WORK/none" "$BIN" update "$SITE" --yes > "$WORK/out" 2> "$WORK/err" || code=$?
mv "$WORK/curl" "$WORK/fake/curl"
[ "$code" = 0 ] || fail "without curl, it exits with $code"
says "Could not look for a newer redpen"; says "Updated this site"
# The files for Windows come after the others, and the checksum may be last.
mv "$WORK/release/$ASSET.sha256" "$WORK/sum"
fresh; run "$SITE" --check --json
[ "$code" = 0 ] || fail "--check of a release without its files exits with $code"
says '"update_available":true'; untouched "a release without its files"
run "$SITE" --yes
[ "$code" = 0 ] || fail "a release without its files exits with $code"
says "is not there yet"; says "Updated this site"; same_program "a release without its files"
mv "$WORK/sum" "$WORK/release/$ASSET.sha256"
touch "$WORK/busy"
fresh; run "$SITE" --yes
[ "$code" = 0 ] || fail "with a busy GitHub, it exits with $code"
says "failed: curl: (22) The requested URL returned error: 429"; says "Updated this site"; same_program "a busy GitHub"
! grep -q "not there yet" "$WORK/out" "$WORK/err" || fail "a busy GitHub reads as a release without its files"
rm "$WORK/busy"

echo "== stopped at the question"
mkfifo "$WORK/keys"
# stopped HOW: ask in a terminal, and end redpen with Ctrl+C or with a signal to the first program alone.
# A shell lets what it starts in the background ignore Ctrl+C, so perl switches that off.
stopped() {
  fresh
  # Without this, the loop below can find the question of the program before, and stop one that is not there yet.
  : > "$WORK/out"
  (TMPDIR="$WORK/tmp" PATH="$WORK/fake:$PATH" SHELL=/bin/sh perl -e '$SIG{INT} = "DEFAULT"; exec @ARGV' script -qec "'$BIN' update '$SITE'" /dev/null < "$WORK/keys" > "$WORK/out" 2> "$WORK/err") &
  terminal=$!
  exec 3> "$WORK/keys"
  for _ in $(seq 600); do grep -q 'y/N' "$WORK/out" 2> /dev/null && break; sleep 0.1; done
  says "[y/N]"
  if [ "$1" = Ctrl+C ]; then printf '\003' >&3; else kill "-$1" "$(pgrep -xf "$BIN update $SITE")"; fi
  wait "$terminal" || true
  exec 3>&-
  untouched "$1"
}
for how in Ctrl+C TERM HUP; do stopped "$how"; done

echo "== sites that can't be updated"
fresh
printf '\nhooks:\n  before_build: touch "%s/hooked"\n  after_build: touch "%s/hooked"\n' "$WORK" "$WORK" >> "$SITE/site.yaml"
run "$SITE" --yes --json
[ "$code" = 0 ] || fail "a site with hooks exits with $code"
says '"hooks_not_run":true'
[ ! -e "$WORK/hooked" ] || fail "the update ran a hook"
updated "a site with hooks"
fresh
printf '{%% extends "base.html" %%}{%% block content %%}{{ nothing.here.at.all | nofilter }}{%% endblock %%}' > "$SITE/templates/page.html"
rm -rf "$WORK/was" && cp -r "$SITE" "$WORK/was"
run "$SITE" --yes
[ "$code" = 1 ] || fail "a site that does not build exits with $code"
says "the site does not build now"; untouched "a site that does not build"
# A folder where the record has to go: the program is new by then, and has to be put back.
fresh
mkdir -p "$SITE/.redpen-trash/last-update.json/x"
run "$SITE" --yes
[ "$code" = 1 ] || fail "a write that fails exits with $code"
says "nothing was changed"; same_site "a write that fails"; same_program "a write that fails"; no_leftovers "a write that fails"

echo "test-update ok"
