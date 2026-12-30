#!/usr/bin/env bash
# The promise until 1.0: a site from an earlier release builds, passes `check` and `audit`, and keeps its
# addresses, and so it does after `redpen update`, `redpen new version`, and `redpen new translation`. This takes
# examples/* and site/ from every release tag and tries the given redpen on them. It also finds settings and template values that the docs name and src/promise_tests.blood does not hold.
#
# Usage: scripts/check-old-sites.sh path/to/redpen [--save]   (needs the release tags)
#   --save   add the addresses of releases that scripts/old-sites.txt does not have yet
#
# Each line of scripts/old-sites.txt: the site, the first and the last release that has the address, and the
# address. A release that is not in there yet is named, and is no failure.
set -euo pipefail

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
BIN=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
SAVE=${2:-}
SAVED=$ROOT/scripts/old-sites.txt
WORK=$(mktemp -d "${TMPDIR:-/tmp}/redpen-old-sites.XXXXXX")
trap 'rm -rf "$WORK"' EXIT
export LC_ALL=C BIN WORK ROOT
cd "$ROOT"

git tag --list 'v[0-9]*' --sort=v:refname > "$WORK/tags"
[ -s "$WORK/tags" ] || { echo "old sites: there are no release tags; run: git fetch --tags origin" >&2; exit 1; }
for tag in $(cat "$WORK/tags"); do
  git ls-tree "$tag" examples/ site | awk -v tag="$tag" '$2 == "tree" { print $3, $4, tag }'
done > "$WORK/sites"

# addresses DIR: the files of a build, and the sources in its _redirects. Names with a hash change with the
# content, and nobody links to them.
addresses() {
  (
    cd "$1"
    find . -type f | sed 's|^\./||' | grep -vE '\.[0-9a-f]{10}\.'
    if [ -e _redirects ]; then awk '/^\// { print "_redirects:" $1 }' _redirects; fi
  ) | sort -u
}

# without_menu FILE: a page without its language menu, and without the links in <head> to its translations.
without_menu() {
  perl -0777 -pe 's{<style>\n\.language-menu \{.*?</style>\n<details class="language-menu">.*?</details>\n\n}{\n}s; s{^(.*?</head>)}{$1 =~ s/<link rel="alternate" hreflang="[^"]*" href="[^"]*">//gr}se' "$1"
}

# Sites that did not change between releases are tried once.
try() {
  local tree=$1 dir=$WORK/$1
  mkdir -p "$dir/site"
  git archive "$tree" | tar -xf - -C "$dir/site"
  for step in "check" "build -o $dir/out" "audit -o $dir/out"; do
    # shellcheck disable=SC2086
    "$BIN" $step "$dir/site" > "$dir/log" 2>&1 || { echo "${step%% *}: $(tail -n 5 "$dir/log")" > "$dir/failed"; return 0; }
  done
  addresses "$dir/out" > "$dir/addresses"
  # Updated, it works too, and an address that is gone was named. There is no network here.
  HTTPS_PROXY=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9 "$BIN" update "$dir/site" --yes --json > "$dir/log" 2>&1 &&
    "$BIN" build "$dir/site" -o "$dir/new" >> "$dir/log" 2>&1 && "$BIN" audit "$dir/site" -o "$dir/new" >> "$dir/log" 2>&1 ||
    { echo "update: $(tail -n 5 "$dir/log")" > "$dir/failed"; return 0; }
  addresses "$dir/new" > "$dir/after"
  comm -23 "$dir/addresses" "$dir/after" | while read -r path; do
    path=${path#_redirects:/}
    grep -qF "\"/${path%index.html}\"" "$dir/log" || echo "update: /$path is gone, and it does not say so" > "$dir/failed"
  done
  # Nothing about the pages there were changes, except for the language menu and the links in <head> that templates since 0.24.0 add.
  # Sites with the same ones are tried once.
  if mkdir "$WORK/languages-$(git rev-parse "$tree:templates")" 2> /dev/null; then
    rm -rf "$dir/site" && mkdir "$dir/site" && git archive "$tree" | tar -xf - -C "$dir/site"
    "$BIN" new translation ar "$dir/site" > "$dir/log" 2>&1 || { echo "new translation: $(cat "$dir/log")" > "$dir/failed"; return 0; }
    for kind in docs posts pages; do
      (cd "$dir/site" && find "content/$kind" -name '*.md' 2> /dev/null | sort | awk 'NR % 2 == 0') | while read -r page; do
        "$BIN" new translation ar "$page" "$dir/site" > "$dir/log" 2>&1 || echo "new translation $page: $(cat "$dir/log")" > "$dir/failed"
        sed 's/^draft: true$/draft: false/' "$dir/site/content/translations/ar/${page#content/}" > "$dir/page" && mv "$dir/page" "$dir/site/content/translations/ar/${page#content/}"
      done
    done
    for step in "check" "build -o $dir/both" "audit -o $dir/both"; do
      # shellcheck disable=SC2086
      "$BIN" $step "$dir/site" > "$dir/log" 2>&1 || { echo "with a language, ${step%% *}: $(tail -n 5 "$dir/log")" > "$dir/failed"; return 0; }
    done
    local as_before=cat
    if git cat-file -e "$tree:templates/partials/language-menu.html" 2> /dev/null; then as_before=without_menu; fi
    (cd "$dir/out" && find . -type f) | sort | while read -r path; do
      case $path in ./sitemap*.xml | ./_redirects | ./_headers | ./robots.txt | ./llms.txt | ./.redpen*) continue ;; esac
      $as_before "$dir/both/$path" | cmp -s "$dir/out/$path" - || echo "new translation: ${path#.} is not what it was"
    done > "$dir/lost"
    if [ -s "$dir/lost" ]; then head -n 5 "$dir/lost" > "$dir/failed"; fi
  fi
  # The same with versions of the docs.
  if [ -n "$(git ls-tree "$tree:content/docs" 2> /dev/null)" ] && mkdir "$WORK/templates-$(git rev-parse "$tree:templates")" 2> /dev/null; then
    rm -rf "$dir/site" && mkdir "$dir/site" && git archive "$tree" | tar -xf - -C "$dir/site"
    grep -q '^page_script:' "$dir/site/site.yaml" || echo 'page_script: true' >> "$dir/site/site.yaml"
    for step in "new version 9.9 --from 9.8" "check" "build -o $dir/old" "audit -o $dir/old"; do
      # shellcheck disable=SC2086
      "$BIN" $step "$dir/site" > "$dir/log" 2>&1 || { echo "with versions, ${step%% *}: $(tail -n 5 "$dir/log")" > "$dir/failed"; return 0; }
    done
    addresses "$dir/old" > "$dir/versions"
    comm -23 "$dir/addresses" "$dir/versions" | sed 's|.*|new version: /& is gone|' > "$dir/lost"
    if [ -s "$dir/lost" ]; then head -n 5 "$dir/lost" > "$dir/failed"; fi
  fi
}
export -f try addresses without_menu
cut -d' ' -f1 "$WORK/sites" | sort -u | xargs -P 4 -I{} bash -c 'try {}'

failed=0
while read -r tree site tag; do
  if [ -e "$WORK/$tree/failed" ]; then failed=1; echo "$site of $tag: $(cat "$WORK/$tree/failed")" >&2; continue; fi
  sed "s|^|$site $tag |" "$WORK/$tree/addresses"
done < "$WORK/sites" > "$WORK/now"

# lost: the saved addresses that are not there now.
awk 'FILENAME == ARGV[1] { at[$1] = ++n; tag[n] = $1; next }
     FILENAME == ARGV[2] { site = $1; t = $2; $1 = $2 = ""; now[site, t, substr($0, 3)] = 1; next }
     /^#/ { next }
     { site = $1; from = at[$2]; to = at[$3]; $1 = $2 = $3 = ""; path = substr($0, 4)
       for (i = from; i <= to; i++) if (i && !((site, tag[i], path) in now)) { print site " of " tag[i] " has lost /" path; next } }' \
  "$WORK/tags" "$WORK/now" "$SAVED" > "$WORK/lost"
if [ -s "$WORK/lost" ]; then failed=1; cat "$WORK/lost" >&2; fi

# What the docs name: the keys in the tables, and the values on `site` and `page`.
{
  awk -F'|' '/^## / { on = /settings|Directories|Content|Search|Look/ } on && /^\| `/ { print $2 }' site/content/docs/reference/site-config.md
  awk -F'|' '/^#/ { on = /site|page|Post|Docs-only|Docs nav|Search/ } on && /^\| `[a-z_`, ]+\|/ { print $2 }' site/content/docs/reference/template-context.md
  awk -F'|' '/^\| `[a-z_`, ]+\|/ { print $2 }' site/content/docs/reference/frontmatter.md
} | grep -oE '`[a-z_]+`' | tr -d '`' | sort -u > "$WORK/named"
[ "$(wc -l < "$WORK/named")" -gt 100 ] || { failed=1; echo "the tables in the docs can't be read any more; see the end of scripts/check-old-sites.sh" >&2; }
sed 's/\\n/ /g' src/promise_tests.blood > "$WORK/held"
for name in $(cat "$WORK/named"); do
  grep -qE "(^|[^a-z_])$name([^a-z_]|\$)" "$WORK/held" || { failed=1; echo "the docs name \`$name\`, and src/promise_tests.blood does not have it" >&2; }
done
[ "$failed" = 0 ] || { echo "old sites: FAILED. A site of an earlier release has to work until 1.0" >&2; exit 1; }

last=$(tail -n 1 "$WORK/tags")
have=$(sed -n '1s/^# Up to \(v[^ ]*\)\..*/\1/p' "$SAVED")
if [ "$SAVE" = --save ]; then
  # An address in releases one after another is one line.
  {
    echo "# Up to $last. Written by scripts/check-old-sites.sh --save, which only adds. See there."
    awk 'FILENAME == ARGV[1] { at[$1] = ++n; tag[n] = $1; next }
         { key = $1 " " substr($0, length($1) + length($2) + 3); i = at[$2]
           if (key in end && end[key] == i - 1) end[key] = i
           else { if (key in end) show(key); start[key] = i; end[key] = i } }
         function show(k,  s) { s = index(k, " "); print substr(k, 1, s - 1), tag[start[k]], tag[end[k]], substr(k, s + 1) }
         END { for (k in end) show(k) }' "$WORK/tags" "$WORK/now" | sort -k1,1 -k4 -k2,2
  } > "$SAVED"
elif [ "$have" != "$last" ]; then
  echo "note: $last is not in scripts/old-sites.txt yet; add it with: scripts/check-old-sites.sh $1 --save"
fi
echo "old sites ok: $(wc -l < "$WORK/sites" | tr -d ' ') sites of $(wc -l < "$WORK/tags" | tr -d ' ') releases"
