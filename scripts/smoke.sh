#!/usr/bin/env bash
# Exercise a built redpen over HTTP: serve a built site, then edit one and save a page.
# Usage: scripts/smoke.sh path/to/redpen   (needs curl; runs on Linux, macOS and Git Bash)
set -euo pipefail

BIN=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
WORK=$(mktemp -d "${TMPDIR:-/tmp}/redpen-smoke.XXXXXX")
PORT=${REDPEN_SMOKE_PORT:-48731}
SERVER=""
stop() { if [ -n "$SERVER" ]; then kill "$SERVER" 2>/dev/null || true; wait "$SERVER" 2>/dev/null || true; SERVER=""; fi; }
trap 'stop; rm -rf "$WORK"' EXIT
cd "$WORK"

fail() { printf 'smoke: %s\n' "$1" >&2; exit 1; }
start() {
  "$BIN" "$@" -p "$PORT" > server.log 2>&1 &
  SERVER=$!
  for _ in $(seq 1 50); do curl -s -o /dev/null "http://127.0.0.1:$PORT/" && return; sleep 0.2; done
  cat server.log >&2; fail "the server did not start: $*"
}
status() { curl -s -o body.txt -w '%{http_code}' --path-as-is "$@"; }
expect() { local want=$1; shift; local got; got=$(status "$@"); [ "$got" = "$want" ] || { head -c 400 body.txt >&2; fail "expected $want, got $got: $*"; }; }

SITE="café site"
"$BIN" new "$SITE" > /dev/null
"$BIN" build "$SITE" > /dev/null
"$BIN" audit "$SITE"
echo secret > secret.txt

echo "== serve"
start serve "$SITE"
URL="http://127.0.0.1:$PORT"
expect 200 "$URL/"
expect 200 "$URL/about/"
for path in /../secret.txt /..%2f..%2fsecret.txt /..%5c..%5csecret.txt /%5c%5chost%5cshare; do
  code=$(status "$URL$path")
  case "$code" in 400|403|404) ;; *) fail "$path answered $code" ;; esac
done
case "$(uname -s)" in MINGW*|MSYS*)
  for path in /C:/Windows/win.ini /C%3a%5cWindows%5cwin.ini /con /nul /index.html::%24DATA /index.html. /index.html%20; do
    code=$(status "$URL$path")
    case "$code" in 400|403|404) ;; *) fail "$path answered $code" ;; esac
  done ;;
esac
stop

echo "== edit"
start edit "$SITE" --no-open
API="$URL/_redpen/api"
APP=(-H "X-Redpen-Edit: 1" -H "Origin: $URL")
PAGE=content/pages/about.md
expect 200 "$URL/_redpen/edit"
expect 200 "${APP[@]}" "$API/doc?path=$PAGE"
hash=$(sed -E 's/.*"hash": *"([0-9a-f]+)".*/\1/' body.txt)
save() { printf '{"path":"%s","base":"%s","source":"---\\ntitle: About\\n---\\n\\nSaved over HTTP: café.\\n"}' "$1" "$2"; }
save "$PAGE" "$hash" > save.json
expect 403 -X POST --data-binary @save.json "$API/save"
expect 403 -X POST -H "X-Redpen-Edit: 1" -H "Origin: http://evil.test" --data-binary @save.json "$API/save"
expect 200 -X POST "${APP[@]}" --data-binary @save.json "$API/save"
grep -q "Saved over HTTP: café." "$SITE/$PAGE" || fail "the page was not saved"
expect 409 -X POST "${APP[@]}" --data-binary @save.json "$API/save"
expect 200 "$URL/about/"
grep -q "Saved over HTTP: café." body.txt || fail "the preview does not show the saved page"
for bad in 'content/pages/../../../x.md' 'content/pages/..\\..\\x.md' 'C:/x.md'; do
  save "$bad" "$hash" > save.json
  expect 403 -X POST "${APP[@]}" --data-binary @save.json "$API/save"
done

# A change on disk reaches the page without a request to the editor.
printf -- '---\r\ntitle: About\r\n---\r\n\r\nChanged on disk.\r\n' > "$SITE/$PAGE"
for _ in $(seq 1 25); do status "$URL/about/" > /dev/null; grep -q "Changed on disk" body.txt && break; sleep 0.2; done
grep -q "Changed on disk" body.txt || fail "a change on disk was not noticed"

printf '\x89PNG' > dot.png
expect 200 -X POST "${APP[@]}" --data-binary @dot.png "$API/upload?name=con.png"
printf '{"path":"%s"}' "$PAGE" > trash.json
expect 200 -X POST "${APP[@]}" --data-binary @trash.json "$API/trash"
[ ! -e "$SITE/$PAGE" ] || fail "the page was not moved to the trash"
from=$(sed -E 's/.*"path": *"([^"]+)".*/\1/' body.txt)
printf '{"path":"%s","from":"%s"}' "$PAGE" "$from" > restore.json
expect 200 -X POST "${APP[@]}" --data-binary @restore.json "$API/restore"
[ -e "$SITE/$PAGE" ] || fail "the page was not restored"

# A folder that leads out of the site is not followed, and a read-only file stops a change to several.
mkdir outside
printf -- '---\ntitle: Outside\n---\n\nOutside.\n' > outside/out.md
printf -- '---\ntitle: Second\n---\n\nSecond.\n' > "$SITE/content/pages/second.md"
cp "$SITE/$PAGE" page.before
case "$(uname -s)" in
  MINGW*|MSYS*) (cd "$SITE/content/pages" && cmd //c 'mklink /J linked ..\..\..\outside' > /dev/null && attrib +R about.md) ;;
  *) ln -s "$PWD/outside" "$SITE/content/pages/linked"; chmod a-w "$SITE/$PAGE" ;;
esac
[ -e "$SITE/content/pages/linked/out.md" ] || fail "the link was not made"
for action in save trash move address; do
  printf '{"path":"content/pages/linked/out.md","base":"","source":"x","to":"content/pages/in.md","slug":"in"}' > linked.json
  expect 403 -X POST "${APP[@]}" --data-binary @linked.json "$API/$action"
done
printf '{"path":"content/pages/second.md","to":"content/pages/linked/second.md"}' > linked.json
expect 403 -X POST "${APP[@]}" --data-binary @linked.json "$API/move"
[ "$(ls outside)" = out.md ] && grep -q "Outside." outside/out.md || fail "a file outside the site changed"
printf '{"action":"unpublish","paths":["content/pages/second.md","%s"]}' "$PAGE" > many.json
expect 403 -X POST "${APP[@]}" --data-binary @many.json "$API/many"
cmp "$SITE/$PAGE" page.before || fail "a read-only page changed"
case "$(uname -s)" in MINGW*|MSYS*) (cd "$SITE/content/pages" && attrib -R about.md && cmd //c 'rmdir linked') ;; *) chmod u+w "$SITE/$PAGE"; rm "$SITE/content/pages/linked" ;; esac
stop

# The theme: a new site is up to date, and an older file is told from an edited one.
"$BIN" update-theme "$SITE" | grep -q "up to date" || fail "a new site is not up to date"
# The 404 page of the first releases had a plain link.
sed 's/ class="button"//' "$SITE/templates/404.html" > 404.old
cp 404.old "$SITE/templates/404.html"
"$BIN" update-theme "$SITE" | grep -q "run .redpen update-theme .* --apply" || fail "the old 404 page was not found"
"$BIN" update-theme "$SITE" --apply > theme.txt || fail "the theme was not updated: $(cat theme.txt)"
grep -q 'class="button"' "$SITE/templates/404.html" || fail "the 404 page is not the new one"
cmp 404.old "$SITE"/.redpen-trash/theme-before-*/templates/404.html || fail "the old 404 page is not in the trash"
printf '<!-- mine -->' >> "$SITE/templates/404.html"
cp "$SITE/templates/404.html" 404.mine
"$BIN" update-theme "$SITE" --apply > /dev/null
cmp "$SITE/templates/404.html" 404.mine || fail "an edited template changed"
# What cannot be read or written is named, and the list still comes. Root may do everything, and Windows has other rules.
case "$(uname -s)-$(id -u)" in MINGW*|MSYS*|*-0) ;; *)
  cp 404.old "$SITE/templates/404.html"
  chmod 555 "$SITE/templates"
  "$BIN" update-theme "$SITE" --apply > theme.txt && code=0 || code=$?
  chmod 755 "$SITE/templates"
  [ "$code" = 0 ] || fail "a read-only directory stops update-theme"
  grep -q "the directory templates is read-only" theme.txt || fail "a read-only directory is not named: $(cat theme.txt)"
  printf 'x' > "$SITE/templates/mine.html"
  for closed in templates/mine.html templates/partials; do
    chmod 000 "$SITE/$closed"
    "$BIN" update-theme "$SITE" > theme.txt && code=0 || code=$?
    "$BIN" update-theme "$SITE" --apply > /dev/null 2> theme.err && applied=0 || applied=$?
    chmod 755 "$SITE/$closed"
    [ "$code" = 0 ] || fail "$closed stops update-theme when it cannot be read"
    [ "$applied" = 1 ] || fail "the theme was updated though $closed cannot be read"
    grep -q "templates/404.html" theme.txt && grep -q "Fix this first: .*$closed" theme.txt || fail "the list without $closed: $(cat theme.txt)"
    grep -q "fix this first: .*$closed" theme.err || fail "the error without $closed: $(cat theme.err)"
  done
  cmp "$SITE/templates/404.html" 404.old || fail "the theme was updated though a template cannot be read" ;;
esac
echo "smoke ok"
