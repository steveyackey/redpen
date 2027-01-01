#!/usr/bin/env bash
# Fast validation gate for redpen: sync checks, Blood check/test/lint, and
# fresh example builds + audits in temporary directories. Steps that don't need
# each other run side by side. When one fails, the others beside it still finish and show their results.
#
# Usage:
#   scripts/check.sh           run everything
#   scripts/check.sh --quick   skip building/auditing the example sites
#   scripts/check.sh -h        show help
#
# Runs inside the Nix dev shell; if `blood` is not on PATH, it re-execs itself
# through `nix develop -c`.

set -euo pipefail

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT"

QUICK=0
usage() {
  cat <<'EOF'
Usage: scripts/check.sh [--quick]

Fast gate for the redpen repository. First, side by side:
  - scripts/sync-skill.sh, sync-theme.sh and sync-editor.sh with --check
  - scripts/sync-history.sh --check, and a test of that check (needs the release tags)
  - scripts/check-versions.sh
  - scripts/test-install.sh (how the installer treats arguments, and what it installs)
  - scripts/test-action.sh (the GitHub action: which version it installs, and when it stops)
  - the stylesheets use their tokens (needs node)
  - blood check, lint, and test, one after another, then 200 fixed cases of each property test
Then, unless --quick:
  - scripts/smoke.sh (serve, edit, hooks, and updates in a built program)
  - scripts/test-update.sh (redpen update with a second program)
  - scripts/check-old-sites.sh (the sites of all release tags still work)
  - build + audit examples/blog, examples/docs, and site/ into temp dirs
  - check the links in the Markdown copies (needs node)
  - check that the search page and `redpen search` rank alike (needs node)
  - run the files of the guides on scheduled posts and code docs (needs node)
  - ask the API of the example on the docs site what its pages say (needs node)

Options:
  --quick     skip the example builds/audits
  -h, --help  show this help
EOF
}

for arg in "$@"; do
  case "$arg" in
    --quick) QUICK=1 ;;
    -h|--help) usage; exit 0 ;;
    *) printf 'check: unknown option: %s (try --help)\n' "$arg" >&2; exit 2 ;;
  esac
done

if ! command -v blood >/dev/null 2>&1; then
  if command -v nix >/dev/null 2>&1; then
    exec nix develop -c "$ROOT/scripts/check.sh" "$@"
  fi
  printf 'check: blood is not on PATH; run inside `nix develop`\n' >&2
  exit 2
fi

TMP=$(mktemp -d "${TMPDIR:-/tmp}/redpen-check.XXXXXX")
names=() pids=()
finish() {
  # After Ctrl-C, stop only what is still running.
  for pid in ${pids[@]+"${pids[@]}"}; do kill "$pid" 2>/dev/null || true; done
  rm -rf "$TMP"
}
trap finish EXIT
trap 'exit 130' INT TERM

# start NAME COMMAND...: run a step in the background.
start() {
  local log="$TMP/log.${#names[@]}"
  names+=("$1")
  shift
  (
    begin=$SECONDS code=0
    "$@" >"$log" 2>&1 || code=$?
    printf '%s\n' "$((SECONDS - begin))" >"$log.time"
    exit "$code"
  ) &
  pids+=("$!")
}

# finish_steps: wait for the steps, and show the last line of each, or all lines of one that failed.
finish_steps() {
  local i failed=0
  for i in "${!pids[@]}"; do
    if wait "${pids[$i]}"; then
      printf '==> %s (%s s)\n' "${names[$i]}" "$(cat "$TMP/log.$i.time")"
      tail -n 1 "$TMP/log.$i"
    else
      failed=1
      printf '==> %s: FAILED\n' "${names[$i]}"
      grep -v ': not a seeded test$' "$TMP/log.$i" || true
    fi
  done
  names=() pids=()
  if [ "$failed" -ne 0 ]; then printf 'check: FAILED, see above\n' >&2; exit 1; fi
}

# `set -e` is off in the functions that start runs, so join their commands with &&.

# One Blood command after another: two that read changed sources at once can stop each other with
# "source was superseded by a newer owner".
blood_steps() {
  blood check && blood lint &&
    { [ "$QUICK" -eq 1 ] || blood build -o "$TMP/redpen"; } &&
    # The second run has the same cases every time. The nightly workflow looks at new ones.
    blood test && blood test --seeds 1:200
}

# site NAME DIR [--strict]
site() {
  "$TMP/redpen" build "$2" -o "$TMP/$1" >/dev/null &&
    "$TMP/redpen" audit "$2" -o "$TMP/$1" ${3:+"$3"}
}

NODE=0
if command -v node >/dev/null 2>&1; then NODE=1; fi

start "sync-skill --check" scripts/sync-skill.sh --check
start "sync-theme --check" scripts/sync-theme.sh --check
start "sync-editor --check" scripts/sync-editor.sh --check
start "sync-history --check" scripts/sync-history.sh --check
start "sync-history: the check fails when it has to" scripts/test-history.sh
start "versions" scripts/check-versions.sh
start "installer" scripts/test-install.sh
start "GitHub action" scripts/test-action.sh
if [ "$NODE" -eq 1 ]; then start "design tokens" node scripts/check-design.mjs - styles; fi
start "blood check, lint, build, and test" blood_steps
finish_steps

if [ "$QUICK" -eq 0 ]; then
  # The blog shows every Markdown feature, bare links included, so warnings may stay there.
  start "smoke: serve, edit, and hooks over HTTP" scripts/smoke.sh "$TMP/redpen"
  start "update: from the download to the undo" scripts/test-update.sh "$TMP/redpen"
  start "sites of all earlier releases" scripts/check-old-sites.sh "$TMP/redpen"
  start "build + audit examples/blog" site blog examples/blog
  start "build + audit examples/docs" site docs examples/docs --strict
  start "build + audit site" site site site --strict
  finish_steps
  if [ "$NODE" -eq 1 ]; then
    start "links in the Markdown copies" node scripts/check-copies.mjs "$TMP/blog" "$TMP/docs" "$TMP/site"
    start "search order: browser vs redpen search" node scripts/check-search.mjs site "$TMP/site" "$TMP/redpen"
    start "the files in the guides on deploying and scheduled posts" node scripts/check-timer.mjs "$TMP/redpen"
    start "the script in the guide on code docs" node scripts/check-code-docs.mjs "$TMP/redpen"
    start "the API of the example on the docs site" node scripts/check-example-api.mjs "$TMP/site"
    finish_steps
  fi
fi

printf 'check ok\n'
