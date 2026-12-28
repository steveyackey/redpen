#!/usr/bin/env bash
# Check a redpen image against the native binary: same output, right file owner, exit codes.
# Usage: scripts/docker-smoke.sh IMAGE BINARY
set -euo pipefail
image=$1
binary=$(cd "$(dirname "$2")" && pwd)/$(basename "$2")
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
in_image() { local dir=$1; shift; docker run --rm -v "$dir:/site" "$image" "$@"; }
fail() { echo "docker smoke test: $*" >&2; exit 1; }
mine() { [ -z "$(find "$1" ! -user "$(id -un)")" ] || fail "$1 has files of another user"; }

[ "$(docker run --rm "$image" --version)" = "$("$binary" --version)" ] || fail "versions differ"

for check in "" --check; do
  status=0
  said=$(docker run --rm "$image" update $check 2>&1) || status=$?
  case "$status:$said" in 1:*"docker pull ghcr.io/steveyackey/redpen"*) ;; *) fail "update $check exited with $status: $said" ;; esac
done

mkdir "$tmp/empty"
in_image "$tmp/empty" new my-site >/dev/null
[ -f "$tmp/empty/my-site/site.yaml" ] || fail "new did not create a site"
mine "$tmp/empty"

# New files take the date of the zone in TZ. These two zones are always a calendar day or more apart.
for zone in Pacific/Kiritimati Pacific/Pago_Pago; do
  docker run --rm -e TZ="$zone" -v "$tmp/empty/my-site:/site" "$image" new post "$zone" --json >"$tmp/post.json"
  grep -q "\"date\":\"$(TZ="$zone" date +%F)\"" "$tmp/post.json" || fail "TZ=$zone gave $(cat "$tmp/post.json")"
done
rm "$tmp/empty/my-site/content/posts/pacific-"*

cp -R "$root/examples/blog" "$tmp/blog"
cp -R "$root/examples/docs" "$tmp/docs"
mv "$tmp/empty/my-site" "$tmp/new"
for site in blog docs new; do
  rm -rf "$tmp/$site/public"
  in_image "$tmp/$site" check >/dev/null
  in_image "$tmp/$site" build --json | grep -q '"ok":true' || fail "$site did not build"
  in_image "$tmp/$site" audit --json | grep -q '"ok":true' || fail "$site failed the audit"
  mine "$tmp/$site/public"
  mv "$tmp/$site/public" "$tmp/$site-image"
  (cd "$tmp/$site" && "$binary" build -o "$tmp/$site-native" >/dev/null)
  git diff --no-index --stat --exit-code "$tmp/$site-image" "$tmp/$site-native" || fail "$site differs from the native build"
done

# Any other user works too, without a home directory.
mkdir -m 777 "$tmp/open"
chmod 755 "$tmp"
docker run --rm --user 4242:4242 -v "$tmp/blog:/site:ro" -v "$tmp/open:/out" "$image" build -o /out/site >/dev/null || fail "--user failed"
docker run --rm --user 4242:4242 -v "$tmp/open:/out" "$image" sh -c 'rm -rf /out/site'

status=0
said=$(docker run --rm -v "$tmp/blog:/site:ro" "$image" build 2>&1) || status=$?
[ "$status" = 1 ] && [ -n "$said" ] || fail "a read-only site exited with $status: $said"
echo "read-only site: $said"
status=0
in_image "$tmp/blog" build --nonsense >/dev/null 2>&1 || status=$?
[ "$status" = 2 ] || fail "a wrong option exited with $status"
[ "$(docker run --rm "$image" sh -c 'echo shell')" = shell ] || fail "no shell for CI"
# The editor: a sign-in for everything, files of the right owner, and a prompt end.
box=$(docker run -d -p 127.0.0.1::8080 -v "$tmp/new:/site" "$image" edit)
trap 'docker rm -f "$box" >/dev/null 2>&1 || true; rm -rf "$tmp"' EXIT
at=http://${DOCKER_SMOKE_HOST:-127.0.0.1}:$(docker port "$box" 8080 | head -n 1 | sed 's/.*://')
for _ in $(seq 50); do curl -s -o /dev/null "$at/" && break; sleep 0.1; done
status_of() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
for path in / /_redpen/edit /_redpen/api/site /style.css; do
  [ "$(status_of "$at$path")" = 401 ] || fail "$path answered without a sign-in"
done
link=$(docker logs "$box" 2>&1 | grep -o '/_redpen/sign-in?token=[0-9a-f]*' | head -n 1)
[ "$(status_of -c "$tmp/jar" "$at$link")" = 200 ] || fail "the sign-in link does not work"
[ "$(status_of -b "$tmp/jar" "$at/")" = 200 ] || fail "no page after signing in"
curl -sf -b "$tmp/jar" -H 'X-Redpen-Edit: 1' --data-binary "@$root/site/static/apple-touch-icon.png" "$at/_redpen/api/upload?name=smoke.png" >/dev/null || fail "the upload failed"
[ -n "$(find "$tmp/new/static" -name '*smoke*')" ] || fail "the upload is not in the site"
mine "$tmp/new"
started=$SECONDS
docker stop "$box" >/dev/null
[ $((SECONDS - started)) -lt 5 ] || fail "docker stop had to kill the editor"
[ "$(docker inspect -f '{{.State.ExitCode}}' "$box")" = 0 ] || fail "the editor did not end cleanly"
echo "docker smoke test passed: $image"
