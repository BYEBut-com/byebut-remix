#!/bin/bash
# DeepSeek-V2 Download Script for Linux/macOS
# Downloads DeepSeek-Coder-V2 weights from Hugging Face and converts to Candle format

set -e

echo "🔍 Starting DeepSeek-V2 download..."

# Configuration
MODEL_NAME="deepseek-ai/deepseek-coder-v2-lite-instruct"
TARGET_DIR="models/deepseek-v2"
REPO_ID="deepseek-ai/deepseek-coder-v2-lite-instruct"
CACHE_DIR="~/.cache/huggingface/hub"

# Check if hf-hub is available
if ! command -v hf-hub &> /dev/null; then
    echo "❌ hf-hub not found. Install with: cargo install hf-hub"
    exit 1
fi

# Create target directory
mkdir -p "$TARGET_DIR"

echo "📦 Downloading model from Hugging Face..."
echo "📁 Repository: $REPO_ID"
echo "📁 Target directory: $TARGET_DIR"

# Download model files
hf-hub download --repo-type model \
    --repo-id "$REPO_ID" \
    --local-dir "$TARGET_DIR" \
    --allow-patterns "*.safetensors" \
    --allow-patterns "*.json" \
    --allow-patterns "*.txt" \
    --allow-patterns "*.model" \
    --allow-patterns "*.py" \
    --allow-patterns "config.json" \
    --allow-patterns "tokenizer.json" \
    --allow-patterns "tokenizer_config.json" \
    --allow-patterns "generation_config.json"

# Check if download was successful
if [ $? -ne 0 ]; then
    echo "❌ Download failed. Trying alternative model..."
    
    # Try alternative model
    REPO_ID="deepseek-ai/DeepSeek-Coder-V2-Lite-Base"
    hf-hub download --repo-type model \
        --repo-id "$REPO_ID" \
        --local-dir "$TARGET_DIR" \
        --allow-patterns "*.safetensors" \
        --allow-patterns "*.json" \
        --allow-patterns "*.txt" \
        --allow-patterns "*.model" \
        --allow-patterns "*.py" \
        --allow-patterns "config.json" \
        --allow-patterns "tokenizer.json" \
        --allow-patterns "tokenizer_config.json" \
        --allow-patterns "generation_config.json"
fi

echo "✅ Model downloaded successfully!"
echo ""
echo "📝 File structure:"
ls -la "$TARGET_DIR/" || echo "No files found"

# Check for Candle-compatible files
echo ""
echo "🔍 Checking for Candle compatibility..."

SAFETENSORS_COUNT=$(find "$TARGET_DIR" -name "*.safetensors" -type f | wc -l)
CONFIG_COUNT=$(find "$TARGET_DIR" -name "config.json" -type f | wc -l)
TOKENIZER_COUNT=$(find "$TARGET_DIR" -name "tokenizer.json" -type f | wc -l)

echo "📊 Summary:"
echo "  - Safetensors files: $SAFETENSORS_COUNT"
echo "  - Config files: $CONFIG_COUNT"
echo "  - Tokenizer files: $TOKENIZER_COUNT"

if [ "$SAFETENSORS_COUNT" -eq 0 ]; then
    echo "⚠️  No safetensors files found. May need conversion."
    echo "   To convert GGUF to safetensors, use:"
    echo "   python scripts/convert_gguf_to_safetensors.py <input.gguf> <output.safetensors>"
else
    echo "✅ Safetensors files found (Candle compatible)"
fi

echo ""
echo "📋 Hardware Requirements Summary:"
echo "   - Minimum RAM: 16 GB"
echo "   - Recommended RAM: 32 GB"
echo "   - GPU VRAM: 8 GB+ recommended for FP16"
echo "   - CPU-only inference: 32 GB RAM recommended"
echo "   - Quantization (INT8): 50% memory reduction"
echo ""
echo "📄 Documentation available at: rust-sidecar/docs/deepseek-v2-hardware.md"
echo ""
echo "🎉 DeepSeek-V2 download complete!"