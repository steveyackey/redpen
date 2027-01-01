#!/usr/bin/env bash
# Remake the clip of the editor on the home page, from the current redpen. Look at the result before you commit it.
# Needs Google Chrome, Node 22+ and Nix (for redpen and ffmpeg).
#
#   scripts/hero/clip.sh                  build redpen, record the editor, write site/static/hero/editor.*
#   REDPEN=path/to/redpen CHROME=path/to/chrome scripts/hero/clip.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
if [[ -z "${IMAGE_TOOLS:-}" ]]; then
  export IMAGE_TOOLS=1
  exec nix shell nixpkgs#ffmpeg-headless nixpkgs#libavif nixpkgs#libwebp -c "$0" "$@"
fi
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
redpen="${REDPEN:-}"
if [[ -z "$redpen" ]]; then nix build -o "$work/result"; redpen="$work/result/bin/redpen"; fi
mkdir "$work/frames"
node scripts/hero/clip.mjs "$redpen" "$work/frames"

out=site/static/hero
# H.264 plays everywhere, and can be uploaded anywhere.
ffmpeg -v error -y -f concat -i "$work/frames/frames.txt" -vf "fps=20,scale=1920:-2:flags=lanczos,format=yuv420p" \
  -c:v libx264 -preset veryslow -tune animation -crf 23 -movflags +faststart -an -map_metadata -1 "$out/editor.mp4"
# The picture before it plays: the finished card beside its form.
cwebp -quiet -q 82 -sharp_yuv "$work/frames/poster.png" -o "$out/editor.webp"
ls -l "$out"/editor.*
