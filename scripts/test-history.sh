#!/usr/bin/env bash
# Prove that scripts/sync-history.sh --check fails when it has to: a missing release tag, a file
# that changed without a sync, and a history without one of the releases. Works in a temporary clone.
set -euo pipefail

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
fail() { printf 'test-history: %s\n' "$1" >&2; exit 1; }

git clone -q --shared --no-checkout "$ROOT" "$TMP/repo"
cd "$TMP/repo"
cp -R "$ROOT/src" "$ROOT/theme" "$ROOT/scripts" "$ROOT/package.blood" .
check() { scripts/sync-history.sh "$@" > out.txt 2>&1; }

check --check || fail "a history in sync fails: $(cat out.txt)"
check --check-newest || fail "the newest versions fail: $(cat out.txt)"

version=$(sed -n 's/^[[:space:]]*version: "\([^"]*\)".*/\1/p' package.blood | head -n 1)
git tag -d "v$version" > /dev/null
check --check && fail "the tag of the current version is missing, and the check passes"
grep -q "git fetch --tags" out.txt || fail "the message does not say how to get the tag"
commit=$(git log -1 --format=%h --fixed-strings --grep="chore(release): $version")
grep -qF "git tag v$version $commit && git push origin v$version" out.txt || fail "the message does not say how to create the tag"
check && fail "a history without the current version was written"
git fetch -q --tags origin

printf '<!-- new -->\n' >> theme/templates/404.html
for mode in --check --check-newest; do
  check "$mode" && fail "a template changed without a sync, and $mode passes"
  grep -q "scripts/sync-history.sh" out.txt || fail "the message of $mode does not say what to run"
done
check || fail "the sync failed: $(cat out.txt)"
check --check || fail "the check fails after a sync: $(cat out.txt)"

cp "$ROOT/theme/templates/404.html" theme/templates/404.html
cp "$ROOT/src/history_embed.blood" src/history_embed.blood
sed -i.bak '/^starter templates\/404.html 0.1.0 /d' src/history_embed.blood
cmp -s src/history_embed.blood src/history_embed.blood.bak && fail "the oldest 404 page is not where this test expects it"
check --check && fail "a version of an old release is missing, and the check passes"
echo "history checks ok"
