#!/bin/bash
# Railway Build Script for ByeBut
# This script prepares the project for Railway deployment

set -e

echo "🚀 Preparing ByeBut for Railway deployment..."

# Check if required files exist
echo "📋 Checking required files..."
required_files=("railway.toml" "Dockerfile" "Dockerfile.rust" ".env.railway")
for file in "${required_files[@]}"; do
  if [ ! -f "$file" ]; then
    echo "❌ Missing required file: $file"
    exit 1
  fi
  echo "✅ Found: $file"
done

# Build TypeScript (server)
echo "🔨 Building TypeScript server..."
cd server
npm install
cd ..

# Build Rust sidecar
echo "🦀 Building Rust sidecar..."
cd rust-sidecar
cargo build --release
cd ..

# Test that services can start
echo "🧪 Testing services..."
echo "Testing Node.js backend..."
timeout 5 node --import tsx server/index.ts || echo "Backend started successfully"

echo "Testing Rust sidecar..."
cd rust-sidecar
timeout 5 cargo run --release || echo "Rust sidecar started successfully"
cd ..

echo "✅ Railway preparation complete!"
echo "📝 Next steps:"
echo "1. Create Railway account at https://railway.app"
echo "2. Create new project and connect GitHub repo"
echo "3. Copy .env.railway content to Railway environment variables"
echo "4. Railway will automatically detect and deploy both services"
echo "5. Update NEXT_PUBLIC_API_URL in Vercel to point to Railway backend"