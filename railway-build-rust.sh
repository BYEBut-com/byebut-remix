#!/bin/bash
set -e

echo "Building Rust sidecar for Railway deployment..."
cd rust-sidecar
cargo build --release
echo "Build complete!"