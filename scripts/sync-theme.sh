#!/usr/bin/env bash
# sync-theme.sh — keep the canonical theme and the example copies in sync.
#
# theme/ is canonical:
#   - theme/static/style.css is the readable stylesheet
#   - theme/templates/partials/styles.html is its minified form inside <style>
#   - examples/blog and examples/docs carry exact copies of theme/templates and
#     of every file under theme/static (examples may add their own static files)
#
# Usage:
#   scripts/sync-theme.sh           regenerate styles.html and sync examples
#   scripts/sync-theme.sh --check   verify everything is in sync (exit 1 on drift)

set -euo pipefail

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
THEME="$ROOT/theme"
EXAMPLES="examples/blog examples/docs"
CHECK=0

usage() {
  cat <<'EOF'
Usage: scripts/sync-theme.sh [--check]

Regenerate theme/templates/partials/styles.html from theme/static/style.css
and copy theme/templates + theme/static into examples/blog and examples/docs.

Options:
  --check   Verify the generated CSS partial and example copies are in sync;
            exit 1 and list drift if anything differs
  -h, --help  Show this help
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --check) CHECK=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) printf 'sync-theme: unknown option: %s (try --help)\n' "$1" >&2; exit 2 ;;
  esac
done

TMP=$(mktemp -d "${TMPDIR:-/tmp}/redpen-theme.XXXXXX")
trap 'rm -rf "$TMP"' EXIT

# Minify CSS with the same rules the theme has always used: strip comments,
# collapse whitespace, remove spaces around punctuation, drop final semicolons.
minify_css() {
  local src=$1 css_out=$2 html_out=$3
  if command -v perl >/dev/null 2>&1; then
    perl -0pe 's{/\*.*?\*/}{}gs; s/\s+/ /g; s/ *([{};,>]) */$1/g; s/;}/}/g; s/: /:/g; s/^\s+//g' "$src" > "$css_out"
  elif command -v python3 >/dev/null 2>&1; then
    python3 - "$src" "$css_out" <<'PY'
import re, sys
src = open(sys.argv[1], encoding="utf-8").read()
css = re.sub(r"/\*.*?\*/", "", src, flags=re.S)
css = re.sub(r"\s+", " ", css)
css = re.sub(r" *([{};,>]) *", r"\1", css)
css = css.replace(";}", "}").replace(": ", ":").lstrip()
open(sys.argv[2], "w", encoding="utf-8").write(css)
PY
  else
    printf 'sync-theme: perl or python3 is required to minify CSS\n' >&2
    exit 1
  fi
  { printf '<style>'; cat "$css_out"; printf '</style>\n'; } > "$html_out"
}

minify_css "$THEME/static/style.css" "$TMP/style.min.css" "$TMP/styles.html"
expected_styles="$TMP/styles.html"

drift=0
report() {
  printf 'drift: %s\n' "$1" >&2
  drift=1
}

if [ "$CHECK" -eq 1 ]; then
  if ! cmp -s "$expected_styles" "$THEME/templates/partials/styles.html"; then
    report "theme/templates/partials/styles.html is out of date with theme/static/style.css"
  fi
  for ex in $EXAMPLES; do
    if [ ! -d "$ROOT/$ex" ]; then
      report "$ex does not exist"
      continue
    fi
    if ! diff -r "$THEME/templates" "$ROOT/$ex/templates" >/dev/null 2>&1; then
      report "$ex/templates differs from theme/templates"
    fi
    while IFS= read -r -d '' f; do
      rel=${f#"$THEME/static/"}
      if ! cmp -s "$f" "$ROOT/$ex/static/$rel"; then
        report "$ex/static/$rel differs from theme/static/$rel"
      fi
    done < <(find "$THEME/static" -type f -print0)
  done
  if [ "$drift" -ne 0 ]; then
    printf 'Theme is out of sync. Run scripts/sync-theme.sh to update the copies.\n' >&2
    exit 1
  fi
  printf 'Theme is in sync: theme/, examples/blog, examples/docs.\n'
  exit 0
fi

# Regenerate the minified inline stylesheet partial.
cp "$expected_styles" "$THEME/templates/partials/styles.html"

for ex in $EXAMPLES; do
  mkdir -p "$ROOT/$ex/templates" "$ROOT/$ex/static"
  rm -rf "$ROOT/$ex/templates"
  cp -R "$THEME/templates" "$ROOT/$ex/templates"
  cp -R "$THEME/static/." "$ROOT/$ex/static/"
done

printf 'Synced theme/templates + theme/static into: %s\n' "$EXAMPLES"
