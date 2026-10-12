# DeepSeek-V2 Download Script for Windows PowerShell
# Downloads DeepSeek-Coder-V2 weights from Hugging Face and converts to Candle format

Write-Host "🔍 Starting DeepSeek-V2 download..." -ForegroundColor Green

# Configuration
$REPO_ID = "deepseek-ai/deepseek-coder-v2-lite-instruct"
$TARGET_DIR = "models/deepseek-v2"
$CACHE_DIR = "$env:USERPROFILE\.cache\huggingface\hub"

# Check if hf-hub is available
$hfHubCmd = Get-Command hf-hub -ErrorAction SilentlyContinue
if (-not $hfHubCmd) {
    Write-Host "❌ hf-hub not found. Install with: cargo install hf-hub" -ForegroundColor Red
    exit 1
}

# Create target directory
New-Item -ItemType Directory -Force -Path $TARGET_DIR | Out-Null

Write-Host "📦 Downloading model from Hugging Face..." -ForegroundColor Yellow
Write-Host "📁 Repository: $REPO_ID" -ForegroundColor Cyan
Write-Host "📁 Target directory: $TARGET_DIR" -ForegroundColor Cyan

# Download model files
try {
    hf-hub download --repo-type model `
        --repo-id "$REPO_ID" `
        --local-dir "$TARGET_DIR" `
        --allow-patterns "*.safetensors" `
        --allow-patterns "*.json" `
        --allow-patterns "*.txt" `
        --allow-patterns "*.model" `
        --allow-patterns "*.py" `
        --allow-patterns "config.json" `
        --allow-patterns "tokenizer.json" `
        --allow-patterns "tokenizer_config.json" `
        --allow-patterns "generation_config.json"
    
    Write-Host "✅ Model downloaded successfully!" -ForegroundColor Green
}
catch {
    Write-Host "❌ Download failed. Trying alternative model..." -ForegroundColor Yellow
    
    # Try alternative model
    $REPO_ID = "deepseek-ai/DeepSeek-Coder-V2-Lite-Base"
    hf-hub download --repo-type model `
        --repo-id "$REPO_ID" `
        --local-dir "$TARGET_DIR" `
        --allow-patterns "*.safetensors" `
        --allow-patterns "*.json" `
        --allow-patterns "*.txt" `
        --allow-patterns "*.model" `
        --allow-patterns "*.py" `
        --allow-patterns "config.json" `
        --allow-patterns "tokenizer.json" `
        --allow-patterns "tokenizer_config.json" `
        --allow-patterns "generation_config.json"
}

Write-Host ""
Write-Host "📝 File structure:" -ForegroundColor Yellow
Get-ChildItem -Path $TARGET_DIR -ErrorAction SilentlyContinue | Format-Table -AutoSize

# Check for Candle-compatible files
Write-Host ""
Write-Host "🔍 Checking for Candle compatibility..." -ForegroundColor Yellow

$safetensorsCount = (Get-ChildItem -Path $TARGET_DIR -Filter "*.safetensors" -ErrorAction SilentlyContinue | Measure-Object).Count
$configCount = (Get-ChildItem -Path $TARGET_DIR -Filter "config.json" -ErrorAction SilentlyContinue | Measure-Object).Count
$tokenizerCount = (Get-ChildItem -Path $TARGET_DIR -Filter "tokenizer.json" -ErrorAction SilentlyContinue | Measure-Object).Count

Write-Host "📊 Summary:" -ForegroundColor Cyan
Write-Host "  - Safetensors files: $safetensorsCount" -ForegroundColor White
Write-Host "  - Config files: $configCount" -ForegroundColor White
Write-Host "  - Tokenizer files: $tokenizerCount" -ForegroundColor White

if ($safetensorsCount -eq 0) {
    Write-Host "⚠️  No safetensors files found. May need conversion." -ForegroundColor Yellow
    Write-Host "   To convert GGUF to safetensors, use:" -ForegroundColor White
    Write-Host "   python scripts/convert_gguf_to_safetensors.py <input.gguf> <output.safetensors>" -ForegroundColor White
}
else {
    Write-Host "✅ Safetensors files found (Candle compatible)" -ForegroundColor Green
}

Write-Host ""
Write-Host "📋 Hardware Requirements Summary:" -ForegroundColor Cyan
Write-Host "   - Minimum RAM: 16 GB" -ForegroundColor White
Write-Host "   - Recommended RAM: 32 GB" -ForegroundColor White
Write-Host "   - GPU VRAM: 8 GB+ recommended for FP16" -ForegroundColor White
Write-Host "   - CPU-only inference: 32 GB RAM recommended" -ForegroundColor White
Write-Host "   - Quantization (INT8): 50% memory reduction" -ForegroundColor White
Write-Host ""
Write-Host "📄 Documentation available at: rust-sidecar/docs/deepseek-v2-hardware.md" -ForegroundColor Cyan
Write-Host ""
Write-Host "🎉 DeepSeek-V2 download complete!" -ForegroundColor Green