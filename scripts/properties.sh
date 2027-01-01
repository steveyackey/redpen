#!/usr/bin/env bash
# Many new cases of each property test, for the nightly run (.github/workflows/properties.yml).
#
#   scripts/properties.sh START [COUNT]    COUNT cases (5000) from the seed START
#
# Tests with @tag("slow") get one case for every 20 of the others. The cases run optimized, a part of
# them on each processor, and in rounds, so the log shows how far a run came. A case that takes over
# 20 seconds fails with its test and seed, which can take a few minutes to find. After MINUTES (40)
# no new round starts: the run fails, and names the slowest tests.
set -euo pipefail

case "${1:-}" in -h|--help) sed -n '2,9p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;; esac
start="${1:-}" count="${2:-5000}" minutes="${MINUTES:-40}"
for number in "$start" "$count" "$minutes"; do
  [[ "$number" =~ ^[0-9]{1,18}$ ]] || { echo "usage: scripts/properties.sh START [COUNT]" >&2; exit 2; }
done
start=$((10#$start)) count=$((10#$count)) minutes=$((10#$minutes))
cd "$(dirname "$0")/.."

logs=$(mktemp -d "${TMPDIR:-/tmp}/redpen-properties.XXXXXX")
trap 'rm -rf "$logs"' EXIT
jobs=$(nproc 2>/dev/null || echo 4)
export BLOOD_TEST_TIMEOUT_MS=20000

slowest() { sed -n '/^slowest tests/,$p' "$logs/0" 2>/dev/null | sed -n '2,11p'; }

# The parts read the store without its lock, and only `blood check` tells it about edited sources.
blood check || exit 1

# What failed, each with its seed and the command that repeats it, without the tests that passed.
failures() {
  awk '
    /^slowest tests|^(ok )?listed=/ { exit }
    /^[^ ].* \(depth / { name = $0; bad = 0; next }
    name != "" && /^  (fail|timeout) / { bad = 1; print name }
    bad
  ' "$1"
}

# cases SEED COUNT FLAG...: run them, a part on each processor, because Blood runs one after another.
cases() {
  local seed="$1" left="$2" i n bad=0 pids=()
  shift 2
  rm -f "$logs"/*
  for ((i = 0; i < jobs && left > 0; i++)); do
    n=$(((left + jobs - i - 1) / (jobs - i)))
    # Without the lock on the store, they don't wait for each other.
    blood --read-only-store test --release --seeds "$seed:$n" --slowest 10 "$@" >"$logs/$i" 2>&1 &
    pids+=("$!") seed=$((seed + n)) left=$((left - n))
  done
  for i in "${pids[@]}"; do wait "$i" || bad=1; done
  return "$bad"
}

# rounds NAME COUNT SIZE FLAG...: COUNT cases of the tests that FLAG picks, SIZE at a time. A failed
# round doesn't stop the next one, so one broken test doesn't hide what the others find.
rounds() {
  local name="$1" total="$2" size="$3" at=0 bad=0 n begin found log
  shift 3
  # Build them once, for all parts. A case that fails here fails again below.
  if ! blood test --release --seeds "$start:1" "$@" >"$logs/0" 2>&1 && [ -z "$(failures "$logs/0")" ]; then
    printf '%s: FAILED before the first case\n' "$name"
    grep -v ': not a seeded test$' "$logs/0" || true
    return 1
  fi
  while [ "$at" -lt "$total" ]; do
    if [ "$SECONDS" -ge $((minutes * 60)) ]; then
      printf '%s: OUT OF TIME after %s of %s cases. The slowest tests of the last round:\n' "$name" "$at" "$total"
      slowest
      return 1
    fi
    n=$((total - at < size ? total - at : size)) begin=$SECONDS
    printf '%s: seeds %s:%s ... ' "$name" "$((start + at))" "$n"
    if cases "$((start + at))" "$n" "$@"; then
      printf 'passed (%s s)\n' "$((SECONDS - begin))"
    else
      bad=1
      printf 'FAILED (%s s)\n' "$((SECONDS - begin))"
      for log in "$logs"/*; do
        if tail -n 40 "$log" | grep -q '^ok listed='; then continue; fi
        found=$(failures "$log")
        # Not a case, so the next round would say the same.
        if [ -z "$found" ]; then grep -v ': not a seeded test$' "$log" || true; return 1; fi
        printf '%s\n' "$found"
      done
    fi
    at=$((at + n))
  done
  printf '%s: %s cases of each. The slowest tests of the last round:\n' "$name" "$total"
  slowest
  return "$bad"
}

failed=0
rounds "slow tests" "$(((count + 19) / 20))" 50 --tag slow || failed=1
rounds "all other tests" "$count" 250 --skip-tag slow || failed=1
exit "$failed"
