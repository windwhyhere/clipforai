#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$ROOT/dist"
OUT="$ROOT/dist/clipforai-extension.zip"
rm -f "$OUT"
(cd "$ROOT/extension" && zip -r -q "$OUT" .)
echo "Packaged Chrome Web Store zip: $OUT"
