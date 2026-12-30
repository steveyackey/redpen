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
# Earlier versions of pages go here, and not into the folder of whoever runs this.
export XDG_STATE_HOME="$WORK/state"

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

echo "== hooks"
HOOKED="hooks site"
cp -r "$SITE" "$HOOKED"
printf '@echo off\r\n> "static\\%%~2.txt" echo [%%~1]\r\n' > "$HOOKED/make.cmd"
printf 'echo "[$1]" > "static/$2.txt"\n' > "$HOOKED/make.sh"
printf '@echo off\r\n> "%%~1\\after.txt" echo after\r\n' > "$HOOKED/after.cmd"
echo 'echo after > "$1/after.txt"' > "$HOOKED/after.sh"
case "$(uname -s)" in MINGW*|MSYS*) RUN=./make.cmd AFTER=./after.cmd ;; *) RUN='sh make.sh' AFTER='sh after.sh' ;; esac
cp "$HOOKED/site.yaml" plain.yaml
printf '\nhooks:\n  before_build:\n    - %s "two  words" "made by a hook"\n  after_build:\n    - %s {output}\n' "$RUN" "$AFTER" >> "$HOOKED/site.yaml"
MADE="$HOOKED/public/made by a hook.txt"
if "$BIN" build "$HOOKED" < /dev/null 2> refused.log; then fail "a hook nobody allowed did not stop the build"; fi
grep -q -e '--hooks' refused.log || fail "the refusal does not name --hooks"
[ ! -e "$HOOKED/static/made by a hook.txt" ] || fail "a hook ran without a yes"
"$BIN" build "$HOOKED" --hooks > /dev/null
[ "$(tr -d '\r' < "$MADE")" = "[two  words]" ] || fail "the hook got other words: $(cat "$MADE")"
grep -q '"after.txt"' "$HOOKED/public/.redpen-manifest.json" || fail "the file of an after_build hook is not in the manifest"
cp "$HOOKED/site.yaml" hooked.yaml
printf '\nhooks:\n  before_build: no-such-program-here\n' | cat plain.yaml - > "$HOOKED/site.yaml"
if "$BIN" build "$HOOKED" --hooks > /dev/null 2> refused.log; then fail "a missing program did not stop the build"; fi
grep -q 'there is no program' refused.log || fail "a missing program is not named: $(cat refused.log)"
[ -e "$HOOKED/public/after.txt" ] || fail "a build that failed before it began changed the output"
"$BIN" build "$SITE" -o "$HOOKED/public" > /dev/null
[ ! -e "$HOOKED/public/after.txt" ] || fail "the file of a hook that is gone stayed"
cp hooked.yaml "$HOOKED/site.yaml"
rm "$HOOKED/static/made by a hook.txt"
start serve "$HOOKED" --hooks
wait_for_hook() { for _ in $(seq 1 50); do [ "$(status "$URL/made%20by%20a%20hook.txt")" = 200 ] && return; sleep 0.2; done; cat server.log >&2; fail "the preview did not run the hook $1"; }
wait_for_hook "at the start"
rm "$HOOKED/static/made by a hook.txt"
echo "More text." >> "$HOOKED/content/pages/about.md"
sleep 1
wait_for_hook "after a change"
stop

# A signal ends redpen and its hook. Sites are large enough for redpen to work with several threads.
case "$(uname -s)" in MINGW*|MSYS*) ;; *)
  echo "== signals"
  cp -r "$SITE" many
  for n in $(seq 60); do printf -- '---\ntitle: "Post %s"\ndate: "2026-01-01"\n---\n\nText.\n' "$n" > "many/content/posts/p$n.md"; done
  echo '(for i in $(seq 1200); do echo x >> beat; sleep 0.05; done) & sleep 60' > many/slow.sh
  signal() {
    local name=$1 sig=$2 key=$3 port=$4 pid; shift 4
    cp -r many "$name"
    printf '\nhooks:\n  %s: sh slow.sh\n' "$key" >> "$name/site.yaml"
    "$BIN" "$1" "$name" --hooks "${@:2}" ${port:+-p "$port"} > "$name.log" 2>&1 &
    pid=$!
    for _ in $(seq 100); do [ -s "$name/beat" ] && break; sleep 0.1; done
    [ -s "$name/beat" ] || { cat "$name.log" >&2; echo "smoke: $name: the hook did not start" >&2; kill "$pid"; return 1; }
    kill "-$sig" "$pid"
    for _ in $(seq 100); do kill -0 "$pid" 2> /dev/null || break; sleep 0.1; done
    if kill -0 "$pid" 2> /dev/null; then echo "smoke: $name: redpen runs on after $sig" >&2; kill "$pid"; return 1; fi
    wait "$pid" || true
    local before; before=$(wc -c < "$name/beat"); sleep 0.5
    [ "$before" = "$(wc -c < "$name/beat")" ] || { echo "smoke: $name: the hook runs on after $sig" >&2; return 1; }
  }
  jobs=()
  signal before-int INT before_build "" build & jobs+=($!)
  signal after-int INT after_build "" build & jobs+=($!)
  signal after-term TERM after_build "" build & jobs+=($!)
  signal after-hup HUP after_build "" build & jobs+=($!)
  signal serve-int INT before_build $((PORT + 1)) serve & jobs+=($!)
  signal serve-term TERM before_build $((PORT + 2)) serve & jobs+=($!)
  signal serve-hup HUP before_build $((PORT + 3)) serve & jobs+=($!)
  signal edit-hup HUP before_build $((PORT + 4)) edit --no-open & jobs+=($!)
  for job in "${jobs[@]}"; do wait "$job" || fail "a hook outlived redpen"; done ;;
esac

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
# The 404 page of the first releases, which had a plain link, exactly as src/history_embed.blood has it.
printf '%s' '{% extends "base.html" %}
{% block title %}Page not found · {{ site.title }}{% endblock %}
{% block content %}
<section class="not-found">
<p class="code">404</p>
<h1>Page not found</h1>
<p>{{ page.description }}</p>
<p><a href="/">Go home</a></p>
</section>
{% endblock %}' > 404.old
cp 404.old "$SITE/templates/404.html"
"$BIN" update-theme "$SITE" | grep -q "run .redpen update-theme .* --apply" || fail "the old 404 page was not found"
"$BIN" update-theme "$SITE" --apply > theme.txt || fail "the theme was not updated: $(cat theme.txt)"
grep -q 'class="button"' "$SITE/templates/404.html" || fail "the 404 page is not the new one"
cmp 404.old "$SITE"/.redpen-trash/theme-before-*/templates/404.html || fail "the old 404 page is not in the trash"
printf '<!-- mine -->' >> "$SITE/templates/404.html"
cp "$SITE/templates/404.html" 404.mine
"$BIN" update-theme "$SITE" --apply > /dev/null
cmp "$SITE/templates/404.html" 404.mine || fail "an edited template changed"
windows_lines() { awk 'NR > 1 { printf "\r\n" } { printf "%s", $0 }' "$1"; }
# The command for the patch works as it is printed, and the patch keeps the edit and Windows line ends.
windows_lines 404.old > "$SITE/templates/404.html"
printf '<!-- mine -->\r\n' >> "$SITE/templates/404.html"
"$BIN" update-theme "$SITE" -o "new look" > theme.txt || fail "the new versions were not written: $(cat theme.txt)"
apply=$(grep -o 'git apply .*' theme.txt | tr -d '\r') || fail "no command for the patch: $(cat theme.txt)"
(cd "$SITE" && eval "$apply") || fail "this does not work: $apply"
grep -q 'class="button"' "$SITE/templates/404.html" && grep -q 'mine' "$SITE/templates/404.html" || fail "the patch did not keep the edit"
crlf() { [ "$(tr -cd '\r' < "$1" | wc -c)" -eq "$(tr -cd '\n' < "$1" | wc -c)" ]; }
crlf "$SITE/templates/404.html" || fail "the patch mixed the line ends"
# An update keeps them too, and tries itself in a temporary directory of any name, which it leaves empty.
windows_lines 404.old > "$SITE/templates/404.html"
mkdir "temp café dir"
temp="$PWD/temp café dir"
case "$(uname -s)" in MINGW*|MSYS*) temp=$(cygpath -w "$temp") ;; esac
TEMP=$temp TMP=$temp TMPDIR=$temp "$BIN" update-theme "$SITE" --apply > theme.txt || fail "the theme was not updated: $(cat theme.txt)"
grep -q 'class="button"' "$SITE/templates/404.html" && crlf "$SITE/templates/404.html" || fail "the 404 page is not the new one with its own line ends"
[ -z "$(ls -A "temp café dir")" ] || fail "update-theme left files in the temporary directory"

# An update of the site without the network, and its way back.
echo "== update"
native() { case "$(uname -s)" in MINGW*|MSYS*) cygpath -m "$1" ;; *) printf '%s' "$1" ;; esac; }
offline() { HTTPS_PROXY=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9 "$BIN" update "$@" < /dev/null; }
cp 404.old "$SITE/templates/404.html"
grep -v '^redpen: ' "$SITE/site.yaml" > site.old
cp site.old "$SITE/site.yaml"
offline "$SITE" --check > update.txt || fail "update --check: $(cat update.txt)"
grep -q "site.yaml says redpen: " update.txt && cmp "$SITE/templates/404.html" 404.old && cmp "$SITE/site.yaml" site.old || fail "update --check: $(cat update.txt)"
offline "$SITE" --yes > update.txt || fail "the site was not updated: $(cat update.txt)"
grep -q 'class="button"' "$SITE/templates/404.html" && grep -q '^redpen: ' "$SITE/site.yaml" || fail "the site is not the new one: $(cat update.txt)"
offline "$SITE" --undo > update.txt || fail "the update was not undone: $(cat update.txt)"
cmp "$SITE/templates/404.html" 404.old && cmp "$SITE/site.yaml" site.old || fail "the undo left something"
# What a new program does with the one that started it, which runs until the end.
mkdir prog
cp "$BIN" prog/redpen.exe
prog/redpen.exe serve "$SITE" -p "$PORT" > server.log 2>&1 &
SERVER=$!
for _ in $(seq 1 50); do curl -s -o /dev/null "$URL/" && break; sleep 0.2; done
task() { printf '{"root":"%s","program":"%s","from":"0.0.1","tag":"v0.0.2","before":"","json":false,"check":false,"yes":true}' "$(native "$PWD/$SITE")" "$(native "$PWD/prog/redpen.exe")" > task.json; }
task
"$BIN" update --continue task.json > update.txt || fail "the hand-over failed: $(cat update.txt)"
grep -q "Updated this site" update.txt && grep -q 'class="button"' "$SITE/templates/404.html" && cmp prog/redpen.exe "$BIN" || fail "the hand-over: $(cat update.txt)"
stop
"$BIN" update --continue task.json > update.txt || fail "the second hand-over failed: $(cat update.txt)"
[ "$(ls prog)" = redpen.exe ] || fail "left beside the program: $(ls prog)"

# Links are named and not followed, on Windows too, where a junction needs no rights.
link() { case "$(uname -s)" in MINGW*|MSYS*) (cd "$SITE" && cmd //c "mklink /J $1 ..\\$2" > /dev/null) ;; *) ln -s "$PWD/$2" "$SITE/$1" ;; esac; }
unlink() { case "$(uname -s)" in MINGW*|MSYS*) (cd "$SITE" && cmd //c "rmdir $1") ;; *) rm "$SITE/$1" ;; esac; }
cp 404.old "$SITE/templates/404.html"
mv "$SITE/templates" shared
link templates shared
"$BIN" update-theme "$SITE" --apply > theme.txt || fail "a link stops update-theme: $(cat theme.txt)"
grep -q "templates is a link" theme.txt || fail "the link is not named: $(cat theme.txt)"
cmp shared/404.html 404.old || fail "update-theme wrote through a link"
unlink templates
mv shared "$SITE/templates"
mv "$SITE/.redpen-trash" trash.away
mkdir elsewhere
link .redpen-trash elsewhere
"$BIN" update-theme "$SITE" --apply > theme.txt 2>&1 && fail "the old versions went through a link"
[ -z "$(ls -A elsewhere)" ] && cmp "$SITE/templates/404.html" 404.old || fail "update-theme wrote although its trash is a link"
unlink .redpen-trash
mv trash.away "$SITE/.redpen-trash"
mv "$SITE/static" static.away
link static nowhere
"$BIN" update-theme "$SITE" > theme.txt || fail "a link that leads nowhere stops update-theme: $(cat theme.txt)"
grep -q "static is a link that leads nowhere" theme.txt || fail "the link that leads nowhere is not named: $(cat theme.txt)"
unlink static
mv static.away "$SITE/static"
case "$(uname -s)" in MINGW*|MSYS*)
  (cd "$SITE/templates" && attrib +R 404.html)
  "$BIN" update-theme "$SITE" --apply > theme.txt && code=0 || code=$?
  (cd "$SITE/templates" && attrib -R 404.html)
  [ "$code" = 0 ] && grep -q "templates/404.html is read-only" theme.txt || fail "a read-only file is not named: $(cat theme.txt)"
  cmp "$SITE/templates/404.html" 404.old || fail "a read-only file was changed"
  # A program that has the file open lets others read it, not replace it.
  powershell.exe -NoProfile -Command "\$f = [IO.File]::Open('$(cygpath -w "$SITE/templates/404.html")', 'Open', 'Read', 'Read'); New-Item held | Out-Null; while (Test-Path held) { Start-Sleep -Milliseconds 50 }; \$f.Close()" &
  holder=$!
  for _ in $(seq 1 600); do [ -e held ] && break; sleep 0.1; done
  [ -e held ] || { kill "$holder"; fail "the file was not held open"; }
  "$BIN" update-theme "$SITE" --apply > theme.txt 2>&1 && code=0 || code=$?
  rm held
  wait "$holder"
  [ "$code" = 1 ] && grep -q "nothing was changed" theme.txt || fail "an open file: $(cat theme.txt)"
  cmp "$SITE/templates/404.html" 404.old || fail "an open file was changed" ;;
esac

# What cannot be read or written is named, and the list still comes. Root may do everything, and Windows has other rules, checked above.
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
