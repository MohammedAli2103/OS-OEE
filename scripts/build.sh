#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENGINE_DIR="$ROOT_DIR/engine"
OUT_BIN="$ENGINE_DIR/sync_engine"

if [[ "${OS:-}" == "Windows_NT" ]] || [[ "$(uname -s)" == MINGW* ]] || [[ "$(uname -s)" == MSYS* ]]; then
  OUT_BIN="$ENGINE_DIR/sync_engine.exe"
fi

echo "Building C synchronization engine -> $OUT_BIN"
gcc -Wall -Wextra -O2 -pthread \
  "$ENGINE_DIR/main.c" \
  "$ENGINE_DIR/synchronization.c" \
  -o "$OUT_BIN" \
  -lpthread

echo "Build complete: $OUT_BIN"
