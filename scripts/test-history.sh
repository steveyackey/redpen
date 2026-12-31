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

# The release pull request, and the time until its merge has a tag: a version whose commit is known.
git reset -q
git config user.name test && git config user.email test@example.com
release() { sed -i.bak "s/^\( *version: \)\"[^\"]*\"/\1\"$1\"/" package.blood; git add src theme scripts package.blood; git commit -qm "chore(release): $1" > /dev/null; }
last=$(git tag -l 'v[0-9]*' | sort -V | tail -n 1)
release "${last#v}" || true
git tag -f "$last" > /dev/null
release 99.0.0
check --check || fail "the release pull request fails: $(cat out.txt)"
git commit -q --allow-empty -m "docs: something later"
check --check || fail "a commit after the release, before its tag, fails: $(cat out.txt)"
check && fail "a history without the current version was written"
grep -q "git fetch --tags" out.txt || fail "the message does not say how to get the tag"
grep -qF "git tag v99.0.0 $(git rev-parse HEAD~1)" out.txt || fail "the message does not say how to write the history before the tag"
release 99.0.1
check --check && fail "the tags of two releases are missing, and the check passes"
grep -qF "$(git rev-parse HEAD)" out.txt || fail "the message does not name the commit of the release"
git tag v99.0.0 HEAD~2 && git tag v99.0.1
check --check || fail "the check fails with the tags of all releases: $(cat out.txt)"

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
