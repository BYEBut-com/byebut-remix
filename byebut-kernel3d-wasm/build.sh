#!/bin/bash
# Build byebut-kernel3d-wasm to WebAssembly
set -e

echo "🔧 Building byebut-kernel3d-wasm..."
cargo build --release --target wasm32-unknown-unknown

echo "📦 Running wasm-bindgen..."
wasm-bindgen target/wasm32-unknown-unknown/release/byebut_kernel3d_wasm.wasm \
  --out-dir pkg \
  --target web \
  --no-typescript

echo "✅ Build complete: pkg/byebut_kernel3d_wasm.js + pkg/byebut_kernel3d_wasm_bg.wasm"
echo "📊 WASM size: $(du -h pkg/byebut_kernel3d_wasm_bg.wasm | cut -f1)"
