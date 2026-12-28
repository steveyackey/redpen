#!/usr/bin/env bash
# Remake the home page picture, the share image, and the README picture from the current redpen.
# Needs Google Chrome, Node 22+ and Nix (for the image tools). Look at the result before you commit it.
#
#   scripts/hero/shoot.sh                 build redpen, take the screenshots, compose, write site/static/hero
#   REDPEN=path/to/redpen scripts/hero/shoot.sh
#   PORT=8971 scripts/hero/shoot.sh       use other ports (six in a row)
#   LAYOUT=layered scripts/hero/shoot.sh  use the other composition (see compose.html)
set -euo pipefail
cd "$(dirname "$0")/../.."
if [[ -z "${IMAGE_TOOLS:-}" ]]; then
  export IMAGE_TOOLS=1
  exec nix shell nixpkgs#libavif nixpkgs#libwebp nixpkgs#imagemagick -c "$0" "$@"
fi
work="${WORK:-$(mktemp -d)}"
redpen="${REDPEN:-}"
if [[ -z "$redpen" ]]; then nix build -o "$work/result"; redpen="$work/result/bin/redpen"; fi
chrome="${CHROME_PATH:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
node scripts/hero/shoot.mjs "$redpen" "$chrome" "$work" "$@"

out=site/static/hero
mkdir -p "$out"
encode() { # source, name, width
  magick "$work/$1.png" -resize "$3x" "$work/$2-$3.png"
  avifenc -q 62 --qalpha 80 -s 3 -y 444 "$work/$2-$3.png" "$out/$2-$3.avif" > /dev/null
  cwebp -quiet -q 82 -sharp_yuv "$work/$2-$3.png" -o "$out/$2-$3.webp"
}
layout="${LAYOUT:-runaway}"
for width in 900 1350 1800; do encode "hero-$layout" blog "$width"; done
for width in 720 1080; do encode hero-phone blog-phone "$width"; done
# The component form, for the section about the editor: the page and the panel, and closer for phones.
magick "$work/component.png" -crop 2742x1230+618+0 +repage "$work/component-wide.png"
magick "$work/component.png" -crop 1290x1230+2070+0 +repage "$work/component-close.png"
for width in 900 1350; do encode component-wide form "$width"; done
for width in 720 1080; do encode component-close form-phone "$width"; done
magick "$work/hero-share.png" -resize 1200x630 -quality 90 site/static/redpen-share-2.jpg
# The editor without the tilt, for the README.
magick "$work/editor.png" -resize 1800x "$work/editor-dark.png"
cwebp -quiet -q 86 -sharp_yuv "$work/editor-dark.png" -o docs/screenshots/editor-dark.webp
ls -l "$out" site/static/redpen-share-2.jpg docs/screenshots/editor-dark.webp
