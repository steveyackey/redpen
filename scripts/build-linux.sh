#!/usr/bin/env bash
# Build redpen-linux-x86_64.tar.gz or redpen-linux-aarch64.tar.gz, for the machine it runs on, and its checksum.
# Usage: nix develop .#release -c scripts/build-linux.sh
#
# It uses the Clang, linker, and C library of the system, not those of Nix, so that the program runs
# elsewhere too. GLIBC is the oldest C library that it has to start with: 2.34 is the one of the
# machines that build sites at Vercel (Amazon Linux 2023), and older than that of Ubuntu 22.04.
set -euo pipefail

ASSET=redpen-linux-$(uname -m).tar.gz
GLIBC=2.34

blood pkg fetch
# Run the program itself, without the wrapper that gives it the compiler of Nix.
blood=$(grep -o '/nix/store/[^ ]*/libexec/blood/blood' "$(command -v blood)" | tail -n 1)

mkdir -p dist
rm -f dist/redpen "$ASSET" "$ASSET.sha256"
# Without the search paths of the Nix shell, Clang finds the C library of the system.
# BLOOD_NO_RELR: otherwise the linker packs addresses in a way that glibc reads only from 2.36 on.
env -u NIX_CFLAGS_COMPILE -u NIX_LDFLAGS -u NIX_LD -u NIX_LD_LIBRARY_PATH \
  -u CPATH -u C_INCLUDE_PATH -u CPLUS_INCLUDE_PATH -u LIBRARY_PATH \
  -u LD_LIBRARY_PATH -u PKG_CONFIG_PATH \
  BLOOD_CC=/usr/bin/clang BLOOD_TOOLCHAIN=local BLOOD_NO_RELR=1 \
  "$blood" build redpen.main --release -o dist/redpen
chmod 755 dist/redpen

if readelf -dlW dist/redpen | grep '/nix/store/'; then
  echo "build-linux: the program needs files of Nix" >&2
  exit 1
fi
# What it asks of the C library: numbers up to GLIBC, and no name such as GLIBC_ABI_DT_RELR.
needs=$(readelf -VW dist/redpen | grep -oE 'GLIBC_[A-Za-z0-9_.]+' | sed 's/^GLIBC_//' | sort -uV)
newest=$(printf '%s\n' "$needs" | tail -n 1)
if printf '%s\n' "$needs" | grep -q '[^0-9.]' || [ "$(printf '%s\n' "$newest" "$GLIBC" | sort -V | tail -n 1)" != "$GLIBC" ]; then
  echo "build-linux: the program has to start with glibc $GLIBC, but it needs:" $needs >&2
  exit 1
fi
dist/redpen --version

tar -czf "$ASSET" -C dist redpen
sha256sum "$ASSET" > "$ASSET.sha256"
echo "$ASSET needs glibc $newest or later"
