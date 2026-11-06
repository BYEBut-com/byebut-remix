#!/usr/bin/env bash
# build_training_dataset.sh — Merge canonical training datasets into a single
# JSONL for Ollama fine-tuning of byebut-mistral.
#
# Source of truth: .agents/training/canonical/ (see MANIFEST.md there)
# Output: ai_predictor/byebut_canonical_merged.jsonl (gitignored artifact)
#
# Usage: ./scripts/build_training_dataset.sh [output_path]
set -euo pipefail
cd "$(dirname "$0")/.."

OUT="${1:-ai_predictor/byebut_canonical_merged.jsonl}"
SRC=".agents/training/canonical"

if [ ! -d "$SRC" ]; then
  echo "ERROR: $SRC not found" >&2
  exit 1
fi

# Merge all canonical JSONL files. ai_predictor datasets are intentionally
# excluded - they are predictor-local (referenced by relative path in code).
find "$SRC" -name '*.jsonl' -type f | sort | while read -r f; do
  cat "$f"
done > "$OUT"

LINES=$(wc -l < "$OUT")
echo "[OK] Merged dataset -> $OUT ($LINES examples)"
echo "[INFO] Next steps (see docs/TRAINING_LOOP.md):"
echo "  1. ollama create byebut-mistral -f ai_predictor/Modelfile"
echo "  2. Verify: curl http://localhost:11434/api/generate -d '{\"model\":\"byebut-mistral\",\"prompt\":\"...\"}'"
