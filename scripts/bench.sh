#!/usr/bin/env bash
# End-to-end build benchmark with optional A/B comparison.
#
#   scripts/bench.sh                          time the working tree
#   scripts/bench.sh --base-ref main          compare it with a git ref
#   scripts/bench.sh --base OLD --bin NEW     compare two existing binaries
#   scripts/bench.sh --path /docs-site        compare a site at the top of its domain with one under a path
#
# Options: --sizes "100 400 1600", --profiles "blog docs cards", --samples N, --json
#
# Fixtures are deterministic and use the real theme. Each sample is a clean build
# timed by redpen itself (duration_ns), so process startup is excluded. A and B
# samples are interleaved so machine drift hits both. With a base, outputs are
# compared too: a speedup that changes the site is reported as "differs".
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
bin="" base="" base_ref="" samples=7 sizes="100 400 1600" profiles="blog docs cards" path="" json=0

die() { echo "error: $*" >&2; exit 2; }
while [ $# -gt 0 ]; do
  case "$1" in
    --json) json=1; shift; continue ;;
    -h|--help) sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    --bin|--base|--base-ref|--sizes|--profiles|--samples|--path) [ $# -ge 2 ] || die "missing value for $1" ;;
    *) die "unknown option $1" ;;
  esac
  case "$1" in
    --bin) bin="$2" ;; --base) base="$2" ;; --base-ref) base_ref="$2" ;;
    --sizes) sizes="$2" ;; --profiles) profiles="$2" ;; --samples) samples="$2" ;; --path) path="$2" ;;
  esac
  shift 2
done
case "$samples" in ''|*[!0-9]*|0) die "--samples must be a positive integer" ;; esac

if { [ -z "$bin" ] || [ -n "$base_ref" ]; } && ! command -v blood >/dev/null 2>&1; then
  exec nix develop "$repo" -c "$0" ${bin:+--bin "$bin"} ${base:+--base "$base"} ${base_ref:+--base-ref "$base_ref"} \
    ${path:+--path "$path"} --sizes "$sizes" --profiles "$profiles" --samples "$samples" $([ "$json" = 1 ] && echo --json)
fi

work="$(mktemp -d "${TMPDIR:-/tmp}/redpen-bench.XXXXXX")"
trap 'rm -rf "$work"' EXIT

if [ -z "$bin" ]; then
  bin="$work/redpen-new"
  (cd "$repo" && blood build redpen.main -o "$bin" >/dev/null)
fi
if [ -n "$base_ref" ]; then
  mkdir "$work/base-src"
  git -C "$repo" archive "$base_ref" | tar -x -C "$work/base-src"
  base="$work/redpen-base"
  (cd "$work/base-src" && blood build redpen.main -o "$base" >/dev/null)
fi

[ -z "$path" ] || base="${base:-$bin}"

# address PATH SITE: publish the fixture under PATH
address() { sed "s|^base_url:.*|base_url: https://example.com$1|" "$2/site.yaml" > "$work/site.yaml" && cp "$work/site.yaml" "$2/site.yaml"; }

# generate PROFILE SIZE DIR
generate() {
  mkdir -p "$3/content/posts" "$3/content/pages" "$3/content/docs"
  cp -R "$repo/theme/templates" "$repo/theme/static" "$3/"
  printf 'title: Bench\ndescription: Benchmark site\nbase_url: https://example.com\nauthor: Bench\n' > "$3/site.yaml"
  printf -- '---\ntitle: Bench\ndescription: Home\n---\nWelcome.\n' > "$3/content/pages/index.md"
  awk -v profile="$1" -v n="$2" -v dir="$3/content" '
    function body(i,   s, k) {
      s = "Intro for document " i " with **bold**, a [link](/about/) and `code`.\n\n"
      for (k = 1; k <= 4; k++) {
        s = s "## Section " k " of " i "\n\n"
        s = s "The quick brown fox jumps over the lazy dog while document " i " explains topic " (i * k) % 97 ".\n\n"
        s = s "- first item\n- second item with `inline`\n- third item\n\n"
      }
      s = s "```js title=\"example-" i ".js\"\nconst n = " i ";\nfunction f(x) { return x + n; }\n```\n\n"
      s = s "{{< callout type=\"tip\" title=\"Note\" >}}\nRemember **this** about " i ".\n{{< /callout >}}\n"
      return s
    }
    BEGIN {
      if (profile == "cards") {
        f = dir "/pages/cards.md"
        printf "---\ntitle: Cards\ndescription: Cards\n---\n{{< cards >}}\n" > f
        for (i = 0; i < n; i++) printf "{{< card title=\"Card %d\" >}}\nBody %d\n{{< /card >}}\n", i, i > f
        printf "{{< /cards >}}\n" > f
        exit
      }
      for (i = 0; i < n; i++) {
        if (profile == "blog") {
          f = sprintf("%s/posts/%04d-%02d-%02d-post-%d.md", dir, 2010 + int(i / 336), 1 + int(i / 28) % 12, 1 + i % 28, i)
          printf "---\ntitle: Post %d\ndate: %04d-%02d-%02d\ndescription: Summary %d\ntags: [tag-%d, topic-%d, all]\n---\n", i, 2010 + int(i / 336), 1 + int(i / 28) % 12, 1 + i % 28, i, i % 20, i % 7 > f
        } else {
          sec = dir "/docs/section-" int(i / 20)
          if (i % 20 == 0) system("mkdir -p " sec)
          f = sec "/page-" i ".md"
          printf "---\ntitle: Page %d\ndescription: Summary %d\norder: %d\n---\n", i, i, i % 20 > f
        }
        printf "%s", body(i) > f
        close(f)
      }
    }'
}

# build_ns BIN SITE OUT: one clean build, printing its duration in nanoseconds
build_ns() {
  rm -rf "$3"
  "$1" build "$2" -o "$3" --json > "$work/build.json" || { cat "$work/build.json" >&2; exit 1; }
  sed -n 's/.*"duration_ns":\([0-9]*\).*/\1/p' "$work/build.json"
}

# summarize FILE: "median min max" in milliseconds
summarize() {
  sort -n "$1" | awk '{ v[NR] = $1 / 1e6 } END {
    m = NR % 2 ? v[(NR + 1) / 2] : (v[NR / 2] + v[NR / 2 + 1]) / 2
    printf "%.2f %.2f %.2f", m, v[1], v[NR] }'
}

[ "$json" = 1 ] || printf '%-7s %6s  %-26s %-26s %8s  %s\n' profile size "${base:+base ms (min-max)}" "new ms (min-max)" speedup output
rows=""
for profile in $profiles; do
  case "$profile" in blog|docs|cards) ;; *) die "unknown profile $profile" ;; esac
  for size in $sizes; do
    site="$work/$profile-$size"
    generate "$profile" "$size" "$site"
    : > "$work/a"; : > "$work/b"
    build_ns "$bin" "$site" "$work/out-b" > /dev/null
    for _ in $(seq "$samples"); do
      [ -z "$path" ] || address "" "$site"
      [ -z "$base" ] || build_ns "$base" "$site" "$work/out-a" >> "$work/a"
      [ -z "$path" ] || address "$path" "$site"
      build_ns "$bin" "$site" "$work/out-b" >> "$work/b"
    done
    read -r bm bl bh <<< "$(summarize "$work/b")"
    if [ -n "$base" ]; then
      read -r am al ah <<< "$(summarize "$work/a")"
      speedup="$(awk -v a="$am" -v b="$bm" 'BEGIN { printf "%.2f", a / b }')"
      if diff -rq "$work/out-a" "$work/out-b" > /dev/null; then same=same; else same=differs; fi
      row="{\"profile\":\"$profile\",\"size\":$size,\"base_ms\":$am,\"new_ms\":$bm,\"new_min_ms\":$bl,\"speedup\":$speedup,\"output\":\"$same\"}"
      [ "$json" = 1 ] || printf '%-7s %6s  %-26s %-26s %7sx  %s\n' "$profile" "$size" "$am ($al-$ah)" "$bm ($bl-$bh)" "$speedup" "$same"
    else
      row="{\"profile\":\"$profile\",\"size\":$size,\"new_ms\":$bm,\"new_min_ms\":$bl}"
      [ "$json" = 1 ] || printf '%-7s %6s  %-26s %-26s %8s  %s\n' "$profile" "$size" "" "$bm ($bl-$bh)" - -
    fi
    rows="$rows${rows:+,}$row"
    rm -rf "$site"
  done
done
[ "$json" = 0 ] || printf '{"samples":%s,"results":[%s]}\n' "$samples" "$rows"
