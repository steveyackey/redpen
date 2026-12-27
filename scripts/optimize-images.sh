#!/usr/bin/env bash
# optimize-images.sh — resize and convert raster images for the web.
#
# For every .jpg/.jpeg/.png under DIR (default: static/images, then static):
#   1. resize in place when wider than MAX_WIDTH (ImageMagick `magick`/`convert`)
#   2. emit .webp (cwebp) and .avif (avifenc) next to each original
#   3. losslessly optimize the original (oxipng for PNG, jpegoptim for JPEG)
#
# Existing derivatives newer than their source are skipped, so re-running is
# cheap and idempotent. Use --force to regenerate everything.
#
# Usage: scripts/optimize-images.sh [OPTIONS] [DIR]
# Run with --help for options.

set -euo pipefail

MAX_WIDTH=1600
QUALITY=82
AVIF_QUALITY=60
AVIF_SPEED=6
MAKE_WEBP=1
MAKE_AVIF=1
RESIZE=1
OPTIMIZE_ORIGINALS=1
FORCE=0
DRY_RUN=0
DIR=""

usage() {
  cat <<'EOF'
Usage: scripts/optimize-images.sh [OPTIONS] [DIR]

Resize and convert raster images (JPEG, PNG) for the web. Writes .webp and
.avif derivatives next to each original and optimizes the originals in place.
Safe to re-run: derivatives newer than their source are skipped.

Arguments:
  DIR                    Directory to scan (default: static/images if it
                         exists, otherwise static)

Options:
  -w, --max-width N      Maximum width in pixels; larger images are resized
                         in place (default: 1600; 0 disables resizing)
  -q, --quality N        WebP and JPEG quality, 1-100 (default: 82)
      --avif-quality N   AVIF quality, 1-100 (default: 60)
      --avif-speed N     AVIF encoder speed, 0-10 (default: 6)
      --no-webp          Do not create .webp files
      --no-avif          Do not create .avif files
      --no-resize        Do not resize originals
      --no-optimize      Do not optimize originals in place
      --force            Regenerate derivatives even when they look current
  -n, --dry-run          Print what would happen without changing files
  -h, --help             Show this help

Tools (optional, detected on PATH):
  magick or convert (ImageMagick)  resize originals
  cwebp (libwebp)                  WebP derivatives
  avifenc (libavif)                AVIF derivatives
  oxipng, pngquant                 PNG optimization (oxipng preferred)
  jpegoptim                        JPEG optimization

Missing tools are skipped with a message; available tools still run.
Inside the project dev shell (`nix develop`) all of them are provided.

Examples:
  scripts/optimize-images.sh
  scripts/optimize-images.sh --max-width 1200 static/images
  scripts/optimize-images.sh --no-avif --force examples/blog/static/images
EOF
}

die() { printf 'optimize-images: %s\n' "$1" >&2; exit 1; }
note() { printf '%s\n' "$1"; }
warn() { printf 'optimize-images: %s\n' "$1" >&2; }

is_uint() { case "$1" in ''|*[!0-9]*) return 1 ;; *) return 0 ;; esac; }

while [ $# -gt 0 ]; do
  case "$1" in
    -h|--help) usage; exit 0 ;;
    -w|--max-width)
      [ $# -ge 2 ] || die "--max-width needs a value"
      MAX_WIDTH=$2; shift 2 ;;
    --max-width=*) MAX_WIDTH=${1#*=}; shift ;;
    -q|--quality)
      [ $# -ge 2 ] || die "--quality needs a value"
      QUALITY=$2; shift 2 ;;
    --quality=*) QUALITY=${1#*=}; shift ;;
    --avif-quality)
      [ $# -ge 2 ] || die "--avif-quality needs a value"
      AVIF_QUALITY=$2; shift 2 ;;
    --avif-quality=*) AVIF_QUALITY=${1#*=}; shift ;;
    --avif-speed)
      [ $# -ge 2 ] || die "--avif-speed needs a value"
      AVIF_SPEED=$2; shift 2 ;;
    --avif-speed=*) AVIF_SPEED=${1#*=}; shift ;;
    --no-webp) MAKE_WEBP=0; shift ;;
    --no-avif) MAKE_AVIF=0; shift ;;
    --no-resize) RESIZE=0; shift ;;
    --no-optimize) OPTIMIZE_ORIGINALS=0; shift ;;
    --force) FORCE=1; shift ;;
    -n|--dry-run) DRY_RUN=1; shift ;;
    --) shift; break ;;
    -*) die "unknown option: $1 (try --help)" ;;
    *)
      [ -z "$DIR" ] || die "only one directory may be given"
      DIR=$1; shift ;;
  esac
done
[ $# -eq 0 ] || { [ -z "$DIR" ] || die "only one directory may be given"; DIR=$1; }

is_uint "$MAX_WIDTH" || die "--max-width must be a non-negative integer"
is_uint "$QUALITY" || die "--quality must be an integer from 1 to 100"
is_uint "$AVIF_QUALITY" || die "--avif-quality must be an integer from 1 to 100"
is_uint "$AVIF_SPEED" || die "--avif-speed must be an integer from 0 to 10"
[ "$QUALITY" -ge 1 ] && [ "$QUALITY" -le 100 ] || die "--quality must be between 1 and 100"
[ "$AVIF_QUALITY" -ge 1 ] && [ "$AVIF_QUALITY" -le 100 ] || die "--avif-quality must be between 1 and 100"
[ "$AVIF_SPEED" -le 10 ] || die "--avif-speed must be between 0 and 10"

if [ -z "$DIR" ]; then
  if [ -d static/images ]; then DIR=static/images
  elif [ -d static ]; then DIR=static
  else die "no directory given and neither static/images nor static exists"
  fi
fi
[ -d "$DIR" ] || die "not a directory: $DIR"

# --- tool detection ---------------------------------------------------------
MAGICK=""
if command -v magick >/dev/null 2>&1; then MAGICK="magick"
elif command -v convert >/dev/null 2>&1; then MAGICK="convert"
fi
CWEBP=""; command -v cwebp >/dev/null 2>&1 && CWEBP="cwebp" || true
AVIFENC=""; command -v avifenc >/dev/null 2>&1 && AVIFENC="avifenc" || true
OXIPNG=""; command -v oxipng >/dev/null 2>&1 && OXIPNG="oxipng" || true
PNGQUANT=""; command -v pngquant >/dev/null 2>&1 && PNGQUANT="pngquant" || true
JPEGOPTIM=""; command -v jpegoptim >/dev/null 2>&1 && JPEGOPTIM="jpegoptim" || true

[ -n "$MAGICK" ] || { [ "$RESIZE" -eq 1 ] && warn "ImageMagick (magick/convert) not found: skipping resizing"; }
if [ "$MAKE_WEBP" -eq 1 ] && [ -z "$CWEBP" ]; then
  if [ -n "$MAGICK" ]; then warn "cwebp not found: falling back to $MAGICK for WebP"
  else warn "cwebp not found: skipping WebP derivatives"; MAKE_WEBP=0
  fi
fi
if [ "$MAKE_AVIF" -eq 1 ] && [ -z "$AVIFENC" ]; then
  if [ -n "$MAGICK" ]; then warn "avifenc not found: falling back to $MAGICK for AVIF"
  else warn "avifenc not found: skipping AVIF derivatives"; MAKE_AVIF=0
  fi
fi
if [ "$OPTIMIZE_ORIGINALS" -eq 1 ] && [ -z "$OXIPNG" ] && [ -z "$PNGQUANT" ] && [ -z "$JPEGOPTIM" ]; then
  warn "oxipng/pngquant/jpegoptim not found: skipping in-place optimization"
  OPTIMIZE_ORIGINALS=0
fi

# --- helpers ----------------------------------------------------------------
CREATED=0
UPDATED=0
SKIPPED=0
FAILED=0

is_current() {
  # is_current SRC OUT — true when OUT exists, is newer than SRC, and not --force
  [ "$FORCE" -eq 0 ] && [ -f "$2" ] && [ ! "$2" -ot "$1" ]
}

image_width() {
  [ -n "$MAGICK" ] || { printf '0'; return; }
  if [ "$MAGICK" = "magick" ]; then
    "$MAGICK" identify -format '%w' "$1" 2>/dev/null || printf '0'
  elif command -v identify >/dev/null 2>&1; then
    identify -format '%w' "$1" 2>/dev/null || printf '0'
  else
    printf '0'
  fi
}

resize_if_needed() {
  local file=$1 w
  [ "$RESIZE" -eq 1 ] && [ -n "$MAGICK" ] && [ "$MAX_WIDTH" -gt 0 ] || return 0
  w=$(image_width "$file")
  is_uint "$w" || w=0
  [ "$w" -gt "$MAX_WIDTH" ] || return 0
  if [ "$DRY_RUN" -eq 1 ]; then
    note "  resize  $file (${w}px -> ${MAX_WIDTH}px)"
    return 0
  fi
  local tmp="${file}.tmp-opt.$$"
  case "$file" in
    *.jpg|*.JPG|*.jpeg|*.JPEG)
      "$MAGICK" "$file" -resize "${MAX_WIDTH}x>" -strip -quality "$QUALITY" "$tmp" ;;
    *)
      "$MAGICK" "$file" -resize "${MAX_WIDTH}x>" -strip "$tmp" ;;
  esac
  if [ -s "$tmp" ]; then
    mv -f "$tmp" "$file"
    note "  resize  $file (${w}px -> ${MAX_WIDTH}px)"
  else
    rm -f "$tmp"
    warn "resize failed: $file"
    FAILED=$((FAILED + 1))
  fi
}

make_webp() {
  local file=$1 out="${1%.*}.webp"
  [ "$MAKE_WEBP" -eq 1 ] || return 0
  if is_current "$file" "$out"; then return 0; fi
  if [ "$DRY_RUN" -eq 1 ]; then note "  webp    $out"; return 0; fi
  if [ -n "$CWEBP" ]; then
    if "$CWEBP" -quiet -q "$QUALITY" "$file" -o "$out" 2>/dev/null; then
      CREATED=$((CREATED + 1)); note "  webp    $out"
    else
      warn "webp failed: $file"; FAILED=$((FAILED + 1))
    fi
  else
    if "$MAGICK" "$file" -quality "$QUALITY" "$out" 2>/dev/null; then
      CREATED=$((CREATED + 1)); note "  webp    $out"
    else
      warn "webp failed: $file"; FAILED=$((FAILED + 1))
    fi
  fi
}

make_avif() {
  local file=$1 out="${1%.*}.avif"
  [ "$MAKE_AVIF" -eq 1 ] || return 0
  if is_current "$file" "$out"; then return 0; fi
  if [ "$DRY_RUN" -eq 1 ]; then note "  avif    $out"; return 0; fi
  if [ -n "$AVIFENC" ]; then
    if "$AVIFENC" -s "$AVIF_SPEED" -q "$AVIF_QUALITY" "$file" "$out" >/dev/null 2>&1; then
      CREATED=$((CREATED + 1)); note "  avif    $out"
    else
      rm -f "$out"
      warn "avif failed: $file"; FAILED=$((FAILED + 1))
    fi
  else
    if "$MAGICK" "$file" -quality "$AVIF_QUALITY" "$out" 2>/dev/null; then
      CREATED=$((CREATED + 1)); note "  avif    $out"
    else
      warn "avif failed: $file"; FAILED=$((FAILED + 1))
    fi
  fi
}

optimize_original() {
  local file=$1
  [ "$OPTIMIZE_ORIGINALS" -eq 1 ] || return 0
  case "$file" in
    *.png|*.PNG)
      if [ -n "$OXIPNG" ]; then
        if [ "$DRY_RUN" -eq 1 ]; then note "  png     $file"; return 0; fi
        "$OXIPNG" -q -o 2 --strip safe "$file" >/dev/null 2>&1 || warn "oxipng failed: $file"
      elif [ -n "$PNGQUANT" ]; then
        if [ "$DRY_RUN" -eq 1 ]; then note "  png     $file (pngquant)"; return 0; fi
        local tmp="${file%.*}.opt-$$.png"
        # --skip-if-larger exits 98 when the result would not be smaller and
        # 99 when it cannot meet the minimum quality; both leave no output.
        if "$PNGQUANT" --quality=65-90 --strip --skip-if-larger --force --output "$tmp" "$file" >/dev/null 2>&1; then
          [ -s "$tmp" ] && mv -f "$tmp" "$file"
        else
          rm -f "$tmp"
        fi
      fi
      ;;
    *.jpg|*.JPG|*.jpeg|*.JPEG)
      [ -n "$JPEGOPTIM" ] || return 0
      if [ "$DRY_RUN" -eq 1 ]; then note "  jpeg    $file"; return 0; fi
      "$JPEGOPTIM" --strip-all --all-progressive -q "$file" >/dev/null 2>&1 || warn "jpegoptim failed: $file"
      ;;
  esac
}

process_file() {
  local file=$1
  local before=0 after=0
  before=$(wc -c < "$file" | tr -d ' ')
  # Finalize the original before deriving from it, so derivatives always have
  # a newer mtime than their source and the next run can skip them.
  resize_if_needed "$file"
  optimize_original "$file"
  make_webp "$file"
  make_avif "$file"
  if [ "$DRY_RUN" -eq 0 ]; then
    after=$(wc -c < "$file" | tr -d ' ')
    if [ "$after" -lt "$before" ]; then
      UPDATED=$((UPDATED + 1))
      note "  saved   $file ($(( (before - after) / 1024 )) KiB)"
    else
      SKIPPED=$((SKIPPED + 1))
    fi
  fi
}

# --- main loop --------------------------------------------------------------
note "Optimizing images in $DIR (max width ${MAX_WIDTH}px, quality ${QUALITY})"
COUNT=0
while IFS= read -r -d '' file; do
  COUNT=$((COUNT + 1))
  process_file "$file"
done < <(find "$DIR" -type f \( -iname '*.png' -o -iname '*.jpg' -o -iname '*.jpeg' \) -print0)

if [ "$COUNT" -eq 0 ]; then
  note "No PNG or JPEG images found in $DIR."
  exit 0
fi

if [ "$DRY_RUN" -eq 1 ]; then
  note "Dry run: $COUNT image(s) scanned; no files changed."
else
  note "Done: $COUNT image(s) scanned, $CREATED derivative(s) written, $UPDATED original(s) changed, $SKIPPED unchanged."
fi
[ "$FAILED" -eq 0 ] || { warn "$FAILED step(s) failed"; exit 1; }
