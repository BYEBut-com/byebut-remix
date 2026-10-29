#!/bin/bash
# Railway CLI setup is disabled for the local-first workflow.
echo "La configuracion de Railway esta deshabilitada para este flujo local." >&2
exit 1

# Railway CLI Setup Script
# Este script automatiza el setup inicial de Railway CLI

set -e

echo "🚀 Setting up Railway CLI for ByeBut deployment..."

# Check if Railway CLI is installed
if ! command -v railway &> /dev/null; then
    echo "📦 Installing Railway CLI..."
    npm install -g @railway/cli
fi

# Check if token is provided
if [ -z "$RAILWAY_TOKEN" ]; then
    echo "❌ RAILWAY_TOKEN environment variable is required"
    echo "Please set it with: export RAILWAY_TOKEN=your_token_here"
    exit 1
fi

# Login to Railway
echo "🔐 Logging in to Railway..."
railway login --token "$RAILWAY_TOKEN"

echo "✅ Railway CLI setup complete!"
echo ""
echo "Next steps:"
echo "1. Run: bash scripts/railway-deploy.sh"
echo "2. This will deploy both byebut-remix and rust-sidecar services"
