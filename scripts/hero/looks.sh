#!/usr/bin/env bash
# Remake the pictures of the four looks on the home page (site/static/looks) from the current redpen.
# Needs Chrome, Node 22+ and Nix (for the image tools). Look at the result before you commit it.
#
#   scripts/hero/looks.sh                          build redpen and take the pictures
#   REDPEN=path/to/redpen scripts/hero/looks.sh    use this redpen (CHROME=path for another browser)
set -euo pipefail
cd "$(dirname "$0")/../.."
if [[ -z "${IMAGE_TOOLS:-}" ]]; then
  export IMAGE_TOOLS=1
  exec nix shell nixpkgs#libavif nixpkgs#libwebp nixpkgs#imagemagick -c "$0" "$@"
fi
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
redpen="${REDPEN:-}"
if [[ -z "$redpen" ]]; then nix build -o "$work/result"; redpen="$work/result/bin/redpen"; fi
node scripts/hero/looks.mjs "$redpen" "$work"
out=site/static/looks
mkdir -p "$out"
for file in "$work"/*.png; do
  name="$(basename "$file" .png)"
  for width in 800 1600; do
    magick "$file" -resize "${width}x" "$work/scaled.png"
    avifenc -q 60 --qalpha 80 -s 4 -y 444 "$work/scaled.png" "$out/$name-$width.avif" > /dev/null
    cwebp -quiet -q 80 -sharp_yuv "$work/scaled.png" -o "$out/$name-$width.webp"
  done
done
ls -l "$out"
