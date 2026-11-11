#!/usr/bin/env bash
# Descarga manual de modelos Ollama forzando IPv4 (el IPv6 del host está roto
# y los blobs de R2/Cloudflare cuelgan). Replica el layout de ~/.ollama/models.
set -u
OLLAMA_DIR="$HOME/.ollama/models"
BLOBS="$OLLAMA_DIR/blobs"
REG="https://registry.ollama.ai/v2/library"

pull_model() {
  local name="$1" tag="$2"
  local mdir="$OLLAMA_DIR/manifests/registry.ollama.ai/library/$name"
  mkdir -p "$mdir" "$BLOBS"
  local manifest="$mdir/$tag"
  [ -s "$manifest" ] || curl -4 -sf -H "Accept: application/vnd.docker.distribution.manifest.v2+json" \
    "$REG/$name/manifests/$tag" -o "$manifest" || { echo "FAIL manifest $name:$tag"; return 1; }
  # extraer digests sha256:... del manifest
  grep -oE 'sha256:[a-f0-9]{64}' "$manifest" | sort -u | while read -r digest; do
    local hex="${digest#sha256:}"
    local out="$BLOBS/sha256-$hex"
    if [ -s "$out" ]; then echo "skip $hex"; continue; fi
    echo "downloading ${hex:0:12}... ($(date +%H:%M:%S))"
    for try in 1 2 3 4 5; do
      curl -4 -sfL --retry 3 -C - "$REG/$name/blobs/$digest" -o "$out" && break
      echo "retry $try for $hex"; sleep 5
    done
    [ -s "$out" ] || { echo "FAIL blob $hex"; return 1; }
  done
  echo "DONE $name:$tag"
}

pull_model "qwen2.5-coder" "7b"
pull_model "qwen2.5-coder" "14b"
echo "ALL_DONE"
