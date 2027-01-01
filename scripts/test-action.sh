#!/usr/bin/env bash
# Test action.sh without the network: which version it reads, when it stops, and what it builds.
# A stand-in for curl hands out a "release" 9.8.7, whose redpen writes down how it was called.
# .github/workflows/action.yml runs the real thing on GitHub's machines.
set -euo pipefail
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/redpen-test-action.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
fail() { printf 'test-action: %s\n' "$*" >&2; exit 1; }

mkdir "$tmp/bin" "$tmp/pack" "$tmp/site"
cat > "$tmp/pack/redpen" <<END
#!/bin/sh
if [ "\$1" = --version ]; then cat "$tmp/says"; exit; fi
echo "\$*" >> "$tmp/calls"
[ ! -e "$tmp/broken" ]
END
chmod 755 "$tmp/pack/redpen"
tar -czf "$tmp/program" -C "$tmp/pack" redpen
cat > "$tmp/bin/curl" <<END
#!/bin/sh
for a in "\$@"; do [ "\$last" != -o ] || to=\$a; last=\$a; done
echo "\$last" >> "$tmp/asked"
case "\$last" in
  */releases/download/v9.8.7/*.sha256) cat "$tmp/sum" > "\$to" ;;
  */releases/download/v9.8.7/*) cat "$tmp/program" > "\$to" ;;
  *) echo 'curl: (22) The requested URL returned error: 404' >&2; exit 22 ;;
esac
END
chmod 755 "$tmp/bin/curl"
sum() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1"; else shasum -a 256 "$1"; fi; }

# act [NAME=VALUE...]: run the action in $tmp with these inputs. Sets said and status.
act() {
  rm -rf "$tmp/temp" "$tmp/calls" "$tmp/asked" "$tmp/path"
  mkdir "$tmp/temp"
  status=0
  said=$(cd "$tmp" && env PATH="$tmp/bin:$PATH" RUNNER_OS=Linux RUNNER_TEMP="$tmp/temp" GITHUB_PATH="$tmp/path" \
    SITE=site HOOKS=false BUILD=true "$@" bash "$here/action.sh" 2>&1) || status=$?
}
# builds WHAT CALL [INPUTS]: the action installs 9.8.7 and then calls redpen with CALL, or not when it is empty.
builds() {
  local what=$1 call=$2; shift 2
  act "$@"
  [ "$status" = 0 ] || fail "$what: $said"
  [ "$(cat "$tmp/calls" 2>/dev/null || true)" = "$call" ] || fail "$what: redpen was called with: $(cat "$tmp/calls" 2>/dev/null)"
  [ "$("$(cat "$tmp/path")/redpen" --version)" = 'redpen 9.8.7' ] || fail "$what: redpen is not on the PATH of later steps"
}
# refuses WHAT WORDS [INPUTS]: the action fails with an error that has WORDS, and no later step finds a redpen.
refuses() {
  local what=$1 words=$2; shift 2
  act "$@"
  [ "$status" = 1 ] && [ ! -e "$tmp/path" ] && [ ! -e "$tmp/calls" ] || fail "$what: exit code $status: $said"
  grep -F '::error title=redpen::' <<< "$said" | grep -qF -- "$words" || fail "$what says: $said"
}
site() { printf "$1" > "$tmp/site/site.yaml"; }

sum "$tmp/program" > "$tmp/sum"
echo 'redpen 9.8.7' > "$tmp/says"

for line in 'redpen: 9.8.7' 'redpen:   "9.8.7"' "redpen: '9.8.7' # a note" '"redpen" : 9.8.7' "'redpen': 9.8.7  " 'redpen: 9.8.7\t# a note' '\357\273\277redpen: 9.8.7'; do
  for end in '' '\n' '\r\n'; do
    site "$line$end"; builds "the line $line" 'build site'
  done
done
site '# redpen: 1.1.1\ntitle: "redpen: 2.2.2"\nmy_redpen: 3.3.3\nx:\n  redpen: 4.4.4\nredpen: 9.8.7\n'
builds 'other lines with the name' 'build site'
builds 'hooks' 'build site --hooks' HOOKS=true
builds 'only the install' '' BUILD=false
mkdir "$tmp/my site" && cp "$tmp/site/site.yaml" "$tmp/my site"
builds 'a folder with a space' 'build my site' SITE='my site'
cp "$tmp/site/site.yaml" "$tmp"
builds 'the folder itself' 'build .' SITE=.

refuses 'no site.yaml' 'there is no nowhere/site.yaml' SITE=nowhere
refuses 'a wrong hooks' '`hooks` must be true or false, not `yes`' HOOKS=yes
refuses 'a wrong build' '`build` must be true or false, not ``' BUILD=
refuses 'hooks without a build' '`hooks: true` does nothing' HOOKS=true BUILD=false
[ ! -e "$tmp/asked" ] || fail 'it downloads before it looks at its inputs'

site 'title: x\n'; refuses 'no version' "doesn't say which redpen builds it"
[ ! -e "$tmp/asked" ] || fail 'it downloads something without a version'
for line in 'redpen:' 'redpen: latest' 'redpen: 9.8' 'redpen: v9.8.7' 'redpen: 9.8.7/../v1.1.1' 'redpen: 9.8.7#x' 'redpen: 9.8.7\nredpen: 9.8.7'; do
  site "$line\n"; refuses "the line $line" 'with a full version such as'
  [ ! -e "$tmp/asked" ] || fail "it downloads something for the line $line"
done
site 'redpen: 9.9.9\n'; refuses 'a release that does not exist' 'redpen 9.9.9, which site/site.yaml names, could not be installed'

site 'redpen: 9.8.7\n'
printf '%064d  redpen\n' 0 > "$tmp/sum"
refuses 'a wrong checksum' 'could not be installed'
case "$said" in *'checksum mismatch'*) ;; *) fail "a wrong checksum says: $said" ;; esac
sum "$tmp/program" > "$tmp/sum"
echo 'redpen 9.8.6' > "$tmp/says"
refuses 'another program than the release says' 'says that it is `redpen 9.8.6`'
echo 'redpen 9.8.7' > "$tmp/says"
touch "$tmp/broken"; act
[ "$status" = 1 ] && grep -q '^::error title=redpen::redpen could not build the site' <<< "$said" || fail "a failed build: exit code $status: $said"
printf 'action.sh ok\n'
