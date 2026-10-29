#!/bin/bash
# BYEBUT PROPRIETARY - TRADE SECRET
# CHRONOS Build Optimization Script

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORKSPACE_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

# Check if prediction sidecar is running
if ! curl -s http://127.0.0.1:8087/health > /dev/null 2>&1; then
    echo "❌ Prediction sidecar not running. Please start it first:"
    echo "   cd rust-prediction-sidecar && cargo run"
    exit 1
fi

# Parse Cargo.toml for dependencies
parse_cargo_deps() {
    local cargo_toml="$1"
    grep -A 1000 '^\[dependencies\]' "$cargo_toml" | \
        grep -E '^\w+\s*=' | \
        sed 's/ = .*$//' | \
        head -10
}

# Get current workspace
if [ -z "$1" ]; then
    CARGO_DIR="$WORKSPACE_ROOT"
else
    CARGO_DIR="$1"
fi

if [ ! -f "$CARGO_DIR/Cargo.toml" ]; then
    echo "❌ Cargo.toml not found in $CARGO_DIR"
    exit 1
fi

echo "🚀 CHRONOS Build Optimization"
echo "📁 Workspace: $CARGO_DIR"
echo ""

# Parse dependencies
DEPS=$(parse_cargo_deps "$CARGO_DIR/Cargo.toml")
echo "📦 Dependencies detected:"
echo "$DEPS"
echo ""

# Prepare CHRONOS request
MANIFEST_DEPS="[]"
for dep in $DEPS; do
    if [ -n "$MANIFEST_DEPS" ] && [ "$MANIFEST_DEPS" != "[]" ]; then
        MANIFEST_DEPS="$MANIFEST_DEPS,"
    fi
    MANIFEST_DEPS="$MANIFEST_DEPS{\"name\":\"$dep\",\"version\":\"^1.0\",\"source\":\"cargo\"}"
done

# Call CHRONOS orchestrate endpoint
echo "🔬 Analyzing dependencies with CHRONOS..."
RESPONSE=$(curl -s -X POST http://127.0.0.1:8087/api/v1/predictions/chronos/orchestrate \
    -H "Content-Type: application/json" \
    -d "{
        \"manifest_deps\": $MANIFEST_DEPS,
        \"conflict_pairs\": [],
        \"crates\": [\"rust-shared-modules\", \"rust-sidecar-core\"],
        \"dag_dependencies\": {
            \"rust-sidecar-core\": [\"rust-shared-modules\"]
        }
    }")

echo ""
echo "📊 CHRONOS Analysis Result:"
echo "$RESPONSE" | jq '.' 2>/dev/null || echo "$RESPONSE"
echo ""

# Extract optimization recommendations
if command -v jq &> /dev/null; then
    OPTIMIZATION=$(echo "$RESPONSE" | jq -r '.optimization')
    echo "⚡ Build Optimization:"
    echo "   - Total stages: $(echo "$OPTIMIZATION" | jq -r '.total_stages')"
    echo "   - Estimated duration: $(echo "$OPTIMIZATION" | jq -r '.estimated_duration_ms')ms"
    echo "   - Speedup: $(echo "$OPTIMIZATION" | jq -r '.speedup_factor')x"
    echo ""

    BICC_CACHE=$(echo "$RESPONSE" | jq -r '.cache_manifest[]')
    if [ -n "$BICC_CACHE" ]; then
        echo "💾 BICC Cache Entries:"
        echo "$RESPONSE" | jq -r '.cache_manifest[]'
    fi
fi

echo ""
echo "✅ CHRONOS analysis complete"
echo ""
echo "💡 Recommended next steps:"
echo "   1. Review conflicts detected (if any)"
echo "   2. Apply BICC cache to accelerate builds"
echo "   3. Use parallel build stages based on DAG"
