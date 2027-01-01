#!/usr/bin/env bash
# What action.yml runs: install the redpen that site.yaml names, and build the site.
# Works in the Bash of GitHub's Linux, Mac (3.2), and Windows runners.
#
# From action.yml: SITE, HOOKS, BUILD. From GitHub: RUNNER_TEMP, RUNNER_OS, GITHUB_PATH.
set -euo pipefail

here=$(CDPATH= cd -- "$(dirname -- "${0//\\//}")" && pwd)
releases=https://github.com/steveyackey/redpen/releases

# The message also shows at the top of the run, where nobody has to look for it in the log.
fail() { printf '::error title=redpen::%s\n' "$*"; exit 1; }

# A typo such as `hooks: yes` must not quietly mean no.
for pair in "hooks=$HOOKS" "build=$BUILD"; do
  case "${pair#*=}" in true|false) ;; *) fail "\`${pair%%=*}\` must be true or false, not \`${pair#*=}\`" ;; esac
done
[ "$BUILD$HOOKS" != falsetrue ] || fail "\`hooks: true\` does nothing with \`build: false\`. Remove it here, and add --hooks to your own \`redpen build\`"

yaml="$SITE/site.yaml"
[ -f "$yaml" ] || fail "there is no $yaml. Name the folder of your site with \`site:\`, and run actions/checkout before this step"

# The same line that src/version_line.blood reads: the name may be in quotes, and so may the version.
bom=$(printf '\357\273\277')
key="^(redpen|\"redpen\"|'redpen')[[:blank:]]*:"
lines=$(tr -d '\r' < "$yaml" | LC_ALL=C sed "1s/^$bom//" | grep -E "$key" || true)
[ -n "$lines" ] || fail "$yaml doesn't say which redpen builds it. Run \`redpen update\` in the site and commit site.yaml, or add a line such as \`redpen: 0.38.0\`"
version=$(printf '%s\n' "$lines" | sed -E -e "s/$key[[:blank:]]*//" -e 's/[[:blank:]]+(#.*)?$//' -e "s/^\"(.*)\"\$/\\1/" -e "s/^'(.*)'\$/\\1/")
# Two lines don't match either.
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "\`redpen\` in $yaml must be there once, with a full version such as 0.38.0 on the same line. It says: ${lines//$'\n'/ and }"

# The installers compare the download with the checksum of the release.
export REDPEN_VERSION="v$version" REDPEN_INSTALL_DIR="$RUNNER_TEMP/redpen-$version"
bin=$REDPEN_INSTALL_DIR/redpen
if [ "$RUNNER_OS" = Windows ]; then
  bin=$bin.exe
  install() { powershell -NoProfile -ExecutionPolicy Bypass -File "$(cygpath -w "$here/install.ps1")"; }
else
  install() { sh "$here/install.sh"; }
fi
install || fail "redpen $version, which $yaml names, could not be installed. The log of this step says why. These are all releases: $releases"
said=$("$bin" --version) || fail "redpen $version does not start on this machine"
[ "$said" = "redpen $version" ] || fail "the program of release $version says that it is \`$said\`"
printf '%s\n' "$REDPEN_INSTALL_DIR" >> "$GITHUB_PATH"

[ "$BUILD" = true ] || exit 0
build=("$bin" build "$SITE")
hint=
if [ "$HOOKS" = true ]; then build+=(--hooks)
else hint=" If it wants to run programs, see whether you trust them, and add \`hooks: true\` to this step"; fi
"${build[@]}" || fail "redpen could not build the site. The log of this step says why.$hint"
