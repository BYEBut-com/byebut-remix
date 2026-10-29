#!/bin/bash
# Git Pre-Push Hook for ByeBut Zero-Touch Autonomous Development Loop
# This hook runs automation agents before allowing git push

set -e

echo "🚀 Running ByeBut Zero-Touch Autonomous Development Loop pre-push validation..."

# Get the rust-sidecar directory
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}")" && pwd )"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
RUST_SIDECAR="$PROJECT_ROOT/rust-sidecar"

# Check if rust-sidecar exists
if [ ! -d "$RUST_SIDECAR" ]; then
    echo "⚠️  Warning: rust-sidecar not found, skipping validation"
    exit 0
fi

cd "$RUST_SIDECAR"

# Run the automation test
echo "🔍 Running automation validation..."
cargo test --test test_automation_loop -- --nocapture

# Check the result
if [ $? -eq 0 ]; then
    echo "✅ All validations passed. Push allowed."
    exit 0
else
    echo "❌ Validation failed. Push blocked."
    echo "   Fix the issues before pushing."
    exit 1
fi
