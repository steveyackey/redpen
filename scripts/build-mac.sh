#!/usr/bin/env bash
# Build redpen-macos-arm64.tar.gz and its checksum on Linux, so a release does not wait for a Mac.
# Usage: nix develop .#mac -c scripts/build-mac.sh
#
# Clang compiles for macOS on any system. Only linking needs a list of what the Mac system library
# offers, and zig brings its own. redpen uses no other library.
set -euo pipefail

ASSET=redpen-macos-arm64.tar.gz
MACOS=15.0
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export ZIG_GLOBAL_CACHE_DIR="$work/zig" ZIG_LOCAL_CACHE_DIR="$work/zig"

blood pkg fetch
# Run the program itself, without the wrapper that gives it the compiler of Nix.
blood=$(grep -o '/nix/store/[^ ]*/libexec/blood/blood' "$(command -v blood)" | tail -n 1)

mkdir "$work/bin"
cat > "$work/bin/clang" <<EOF
#!/usr/bin/env bash
case " \$* " in *" -c "* | *" --version "* | *" -v "* | *" -E "* | *" -print"*) exec $(command -v clang) "\$@" ;; esac
args=()
while [ "\$#" -gt 0 ]; do
  # The order of functions in the program, which zig can't set: -Xlinker -order_file -Xlinker FILE.
  if [ "\$1 \${2-}" = "-Xlinker -order_file" ]; then shift 4 || exit 1; continue; fi
  case "\$1" in --target=* | -mcpu=* | -fuse-ld=* | -F/* | --) ;; *) args+=("\$1") ;; esac
  shift
done
exec $(command -v zig) cc -target aarch64-macos.$MACOS "\${args[@]}"
EOF
chmod +x "$work/bin/clang"

mkdir -p dist
rm -f dist/redpen "$ASSET" "$ASSET.sha256"
env -u NIX_CFLAGS_COMPILE -u NIX_LDFLAGS BLOOD_CC="$work/bin/clang" BLOOD_TOOLCHAIN=local \
  "$blood" build redpen.main --release --target aarch64-apple-darwin -o dist/redpen
chmod 755 dist/redpen

# A program without a signature is stopped by macOS, and one that needs a file of this machine too.
python3 - dist/redpen $MACOS <<'PY'
import re, struct, sys
data, want = open(sys.argv[1], "rb").read(), sys.argv[2]
magic, cpu, _, kind, count, _, _, _ = struct.unpack_from("<8I", data)
assert (magic, cpu, kind) == (0xFEEDFACF, 0x0100000C, 2), "not an arm64 program for macOS"
at, libraries, oldest, signed = 32, [], None, False
for _ in range(count):
    command, size = struct.unpack_from("<2I", data, at)
    if command & 0x7FFFFFFF in (0xC, 0x18, 0x1F):
        start = at + struct.unpack_from("<I", data, at + 8)[0]
        libraries.append(data[start:data.index(b"\0", start)].decode())
    elif command == 0x32:
        version = struct.unpack_from("<I", data, at + 12)[0]
        oldest = f"{version >> 16}.{version >> 8 & 255}"
    elif command == 0x1D:
        signed = True
    at += size
assert libraries == ["/usr/lib/libSystem.B.dylib"], f"needs {libraries}"
assert oldest == want, f"made for macOS {oldest}, not {want}"
assert signed, "no signature"
assert not re.search(rb"/nix/store/[0-9a-z]{32}-", data), "names a file in /nix/store"
print(f"macOS {oldest} arm64, signed, needs only {libraries[0]}")
PY

tar -czf "$ASSET" -C dist redpen
sha256sum "$ASSET" > "$ASSET.sha256"
cat "$ASSET.sha256"
