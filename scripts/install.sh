#!/bin/sh
# Install the latest redpen release binary for this machine.
# Usage: curl -fsSL https://github.com/steveyackey/redpen/releases/latest/download/install.sh | sh
#
# Settings, as environment variables:
#   REDPEN_INSTALL_DIR  where redpen goes (default: ~/.local/bin)
#   REDPEN_VERSION      a release such as v1.2.3 (default: the latest)
set -eu

if [ "$#" -gt 0 ]; then
  case "$1" in
    -h|--help)
      cat <<'EOF'
Install the latest redpen release for this machine.

Usage: curl -fsSL https://use-redpen.dev/install.sh | sh

Settings, as environment variables:
  REDPEN_INSTALL_DIR  where redpen goes (default: ~/.local/bin)
  REDPEN_VERSION      a release such as v1.2.3 (default: the latest)
EOF
      exit 0 ;;
    *) printf 'install: unknown argument: %s (try --help); nothing was installed\n' "$1" >&2; exit 2 ;;
  esac
fi

REPO="steveyackey/redpen"
INSTALL_DIR="${REDPEN_INSTALL_DIR:-$HOME/.local/bin}"
BIN="redpen"

os=$(uname -s)
arch=$(uname -m)
case "$os" in
  Linux)
    case "$arch" in
      x86_64|amd64) asset="redpen-linux-x86_64.tar.gz" ;;
      aarch64|arm64) asset="redpen-linux-aarch64.tar.gz" ;;
      *) printf 'install: unsupported Linux architecture: %s\n' "$arch" >&2; exit 1 ;;
    esac
    ;;
  Darwin)
    case "$arch" in
      arm64|aarch64) asset="redpen-macos-arm64.tar.gz" ;;
      *) printf 'install: there is no redpen build for Intel Macs yet; the Docker image works there: ghcr.io/steveyackey/redpen\n' >&2; exit 1 ;;
    esac
    ;;
  *)
    printf 'install: unsupported OS: %s (Linux and macOS arm64 are supported)\n' "$os" >&2
    exit 1
    ;;
esac

if [ "${REDPEN_VERSION:-}" != "" ]; then
  tag="$REDPEN_VERSION"
  case "$tag" in v*) ;; *) tag="v$tag" ;; esac
else
  # This address leads to the page of the latest release. The API of GitHub would say it too, but it refuses
  # to answer when many people ask from one network.
  page=$(curl -fsSLI -o /dev/null -w '%{url_effective}' "https://github.com/$REPO/releases/latest") || page=""
  tag=${page##*/}
  case "$tag" in
    v[0-9]*) ;;
    *) printf 'install: could not find out the latest redpen release; try again, or set REDPEN_VERSION to one, such as v1.2.3\n' >&2; exit 1 ;;
  esac
fi

base="https://github.com/$REPO/releases/download/$tag"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/redpen-install.XXXXXX")
trap 'rm -rf "$tmp"' EXIT

for file in "$asset" "$asset.sha256"; do
  if ! curl -fsSL -o "$tmp/$file" "$base/$file"; then
    printf 'install: could not download %s of %s; set REDPEN_VERSION to use another release\n' "$file" "$tag" >&2
    exit 1
  fi
done

expected=$(awk '{print $1}' "$tmp/$asset.sha256")
if command -v sha256sum >/dev/null 2>&1; then
  actual=$(sha256sum "$tmp/$asset" | awk '{print $1}')
else
  actual=$(shasum -a 256 "$tmp/$asset" | awk '{print $1}')
fi
if [ "$expected" != "$actual" ]; then
  printf 'install: checksum mismatch for %s\n' "$asset" >&2
  exit 1
fi

tar -xzf "$tmp/$asset" -C "$tmp" "$BIN"
mkdir -p "$INSTALL_DIR"
cp "$tmp/$BIN" "$INSTALL_DIR/$BIN.new"
chmod 755 "$INSTALL_DIR/$BIN.new"
mv -f "$INSTALL_DIR/$BIN.new" "$INSTALL_DIR/$BIN"

printf 'installed %s (%s) to %s/%s\n' "$BIN" "$tag" "$INSTALL_DIR" "$BIN"
case ":$PATH:" in
  *":$INSTALL_DIR:"*) ;;
  *) printf 'note: add %s to your PATH to run `%s`\n' "$INSTALL_DIR" "$BIN" ;;
esac
printf 'update later with: %s update\n' "$BIN"
