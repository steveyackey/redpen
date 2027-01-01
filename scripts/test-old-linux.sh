#!/usr/bin/env bash
# Run a built Linux program on the oldest systems that it has to work on.
# Usage: scripts/test-old-linux.sh path/to/redpen. It needs Docker.
set -euo pipefail

bin=$(realpath "$1")
root=$(cd "$(dirname "$0")/.." && pwd)

# What a host does, on the system of the machines that build sites at Vercel.
docker run --rm -v "$bin:/usr/local/bin/redpen:ro" public.ecr.aws/amazonlinux/amazonlinux:2023 \
  sh -ec 'redpen new /site && cd /site && redpen build && redpen audit'
# Serving, editing, and hooks, on Ubuntu 22.04, which builds sites at Cloudflare Pages.
docker run --rm -v "$bin:/usr/local/bin/redpen:ro" -v "$root/scripts:/scripts:ro" buildpack-deps:jammy-scm \
  bash /scripts/smoke.sh /usr/local/bin/redpen
echo "old systems ok"
